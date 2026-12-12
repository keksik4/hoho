import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { api } from '../../api/http.ts';
import { imageOrigins, market, publicProduct, PriceBook } from '../../api/market.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import { loadSite } from '../../api/site.ts';
import { closeOnSignal, TraceBus } from '../../api/trace.ts';
import type { Result } from '../../shared/shop.ts';
import type { TraceStep } from '../../shared/trace.ts';

const bytes = Buffer.from([0, 1, 2, 3, 5, 8, 13, 21, 34, 55]);
async function site(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'encore-media-'));
  t.after(() => rmSync(dir, { recursive: true }));
  for (const name of ['index.html', 'część.mp3', 'model.glb', 'scene.gltf']) writeFileSync(join(dir, name), bytes);
  writeFileSync(join(dir, 'empty.mp3'), '');
  const server = createServer(loadSite(dir));
  t.after(() => server.close());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
}

if (process.argv[2] === '--sse-probe') {
  // The child owns its loopback port and in-memory store. No credentials or model calls.
  const registry = new Registry(':memory:');
  const service = shop(registry, async () => assert.fail('Unexpected model request'));
  const server = api(registry, service);
  closeOnSignal(server, service.traces, () => {
    registry.close();
    process.send?.('released');
  });
  server.listen(0, '127.0.0.1', () => process.send?.((server.address() as AddressInfo).port));
} else {
  test('strona dopuszcza obrazy tylko z lokalnych danych i jawnych domen katalogu', async t => {
    const root = await site(t);
    const page = await fetch(root + '/', { method: 'HEAD' });
    const policy = page.headers.get('content-security-policy')?.split('; ');
    assert.ok(policy?.includes("default-src 'self'"));
    assert.deepEqual(policy?.filter(d => d.startsWith('img-src ')),
      [["img-src 'self' data:", ...new Set(imageOrigins)].join(' ')]);
    assert.ok(imageOrigins.every(origin => /^https:\/\/[a-z0-9.-]+$/.test(origin)));
  });

  test('ślad rozdziela liczbę zbadanych ofert od pasujących cen i nie obiecuje dostawy', () => {
    const bus = new TraceBus();
    const actor = { space: 'demo', user: 'max', digest: 'local' } as const;
    const steps: TraceStep[] = [];
    bus.watch(actor, { send: step => steps.push(step), close: () => {} });
    function finish(reason: string, data: Pick<Result, 'catalog' | 'product'>) {
      steps.length = 0;
      bus.start(actor, 'assist').finish({
        ...data, decision: 'review', explanation: '', signals: [],
        evidence: { id: 'example', time: '', action: 'assist', decision: 'review', reason, writes: 0 },
      });
      return steps.filter(step => step.source === 'store');
    }
    const item = market[0]!;
    const offer = (store: string, priceGrosz: number) => ({ ...item.offers[0]!, store, priceGrosz, shippingGrosz: 500 });
    const sources = [{ store: 'A', count: 15 }, { store: 'B', count: 2 }];
    const offers = [offer('A', 9000), offer('B', 12000), offer('A', 8000)];
    const stores = finish('CATALOG_MATCH', { catalog: { sources, total: 1, items: [{ ...item, offers }], limitGrosz: 10000 } });
    assert.deepEqual(stores.map(s => s.label), ['A', 'B']);
    assert.match(stores[0]!.value, /15 ofert .*85\s*zł/);
    assert.match(stores[1]!.value, /2 oferty/);
    assert.doesNotMatch(JSON.stringify(steps), /12[05]\s*zł|https:/);
    assert.equal(steps.at(-1)?.status, 'pass');
    const { shippingGrosz: _, ...unconfirmed } = offer('A', 7500);
    const partial = finish('CATALOG_MATCH', { catalog: {
      sources, total: 1, items: [{ ...item, offers: [unconfirmed, { ...offer('B', 7500), shippingGrosz: 0 }] }],
    } });
    assert.deepEqual(partial.map(s => s.status), ['warn', 'pass']);
    assert.match(partial[0]!.value, /dostawa do sprawdzenia/);
    assert.doesNotMatch(partial[0]!.value, /odbiór|darmowa/);
    finish('NO_MATCH', { catalog: { sources, total: 0, items: [] } });
    assert.equal(steps.at(-1)?.status, 'warn');
    const product = publicProduct(item.id, new PriceBook())!;
    const checkout = finish('CONSENT_REQUIRED', { product });
    assert.equal(checkout.length, product.deals.length);
    for (const [i, deal] of product.deals.entries()) {
      const description = checkout[i]!.value;
      assert.match(description, deal.fulfilment === 'unknown' ? /dostawa do sprawdzenia/ : /dostawa/);
      assert.doesNotMatch(description, /demo|dzień|dni/);
    }
    bus.close();
  });

  test('MP3 i GLB obsługują zakres domknięty, otwarty i końcowy bez zmiany bajtów', async t => {
    const root = await site(t);
    for (const [file, type] of [['część.mp3', 'audio/mpeg'], ['model.glb', 'model/gltf-binary']] as const) {
      const url = root + '/' + file + '?v=1';
      for (const [range, first, last] of [
        ['bytes=0-0', 0, 0], ['bytes=2-6', 2, 6], ['bytes=7-', 7, 9], ['bytes=-2', 8, 9],
        ['bytes=4-90', 4, 9], ['bytes=-100', 0, 9],
      ] as const) {
        const reply = await fetch(url, { headers: { range } });
        assert.equal(reply.status, 206);
        assert.equal(reply.headers.get('content-type'), type);
        assert.equal(reply.headers.get('content-range'), 'bytes ' + first + '-' + last + '/10');
        assert.equal(reply.headers.get('content-length'), String(last - first + 1));
        assert.equal(reply.headers.get('accept-ranges'), 'bytes');
        assert.equal(reply.headers.get('x-content-type-options'), 'nosniff');
        assert.deepEqual(Buffer.from(await reply.arrayBuffer()), bytes.subarray(first, last + 1));
      }
      const head = await fetch(url, { method: 'HEAD', headers: { range: 'bytes=1-2' } });
      assert.equal(head.status, 200);
      assert.equal(head.headers.get('content-type'), type);
      assert.equal(head.headers.get('accept-ranges'), 'bytes');
      assert.equal(head.headers.get('content-length'), '10');
      assert.equal(head.body, null);
    }
  });

  test('niedostępny fragment zwraca rozmiar, pozostałe zasoby zachowują pełną treść', async t => {
    const root = await site(t);
    for (const [file, range, size] of [
      ['model.glb', 'bytes=10-', 10], ['model.glb', 'bytes=5-3', 10],
      ['część.mp3', 'bytes=-0', 10], ['empty.mp3', 'bytes=0-', 0],
    ] as const) {
      const response = await fetch(root + '/' + file, { headers: { range } });
      assert.equal(response.status, 416);
      assert.equal(response.headers.get('content-range'), 'bytes */' + size);
      assert.equal(await response.text(), '');
    }
    for (const [file, headers] of [
      ['/', { range: 'bytes=1-2' }], ['/model.glb', { range: 'bytes=1-2,4-5' }],
      ['/model.glb', { range: 'bytes=1-2', 'if-range': '"old"' }], ['/część.mp3', { range: 'items=1-2' }],
      ['/scene.gltf', {}],
    ] as const) {
      const reply = await fetch(root + file, { headers });
      assert.equal(reply.status, 200);
      assert.equal(reply.headers.get('content-range'), null);
      if (file === '/scene.gltf') assert.equal(reply.headers.get('content-type'), 'model/gltf+json');
      assert.deepEqual(Buffer.from(await reply.arrayBuffer()), bytes);
    }
  });

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    test(signal + ' kończy SSE wszystkich sesji i zamyka proces bez zrywania odpowiedzi', async t => {
      const child = fork(new URL(import.meta.url), ['--sse-probe'], { execArgv: [], env: {}, silent: true });
      t.after(() => {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      });
      const timeout = AbortSignal.timeout(5000);
      const [port] = await once(child, 'message', { signal: timeout });
      const url = 'http://127.0.0.1:' + port + '/api/';
      const streams: Response[] = [];
      for (let i = 0; i < 2; i++) {
        const session = await fetch(url + 'state', { signal: timeout });
        const cookie = session.headers.get('set-cookie')?.split(';')[0];
        assert.ok(cookie);
        await session.arrayBuffer();
        const stream = await fetch(url + 'trace', { headers: { cookie }, signal: timeout });
        assert.equal(stream.status, 200);
        streams.push(stream);
      }
      const released = once(child, 'message', { signal: timeout });
      const exit = once(child, 'exit', { signal: timeout });
      assert.ok(child.kill(signal));
      const [bodies, cleanup, status] = await Promise.all([Promise.all(streams.map(s => s.text())), released, exit]);
      assert.deepEqual(bodies, [': connected\n\n', ': connected\n\n']);
      assert.equal(cleanup[0], 'released');
      assert.deepEqual(status, [0, null]);
    });
  }
}
