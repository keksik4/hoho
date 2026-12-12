import { strict as assert } from 'node:assert';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test, { type TestContext } from 'node:test';
import type { Analyzer, Assessment } from '../../api/claude.ts';
import { api } from '../../api/http.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import { giftInterests, type RequestBody, type Result } from '../../shared/shop.ts';
import type { TraceStep } from '../../shared/trace.ts';

const recommend: Assessment = { action: 'buy', productId: 'unknown', recommendation: 'proceed', concerns: [] };
const buy: RequestBody = { message: 'Kup słuchawki', intent: { kind: 'buy', productId: 'headphones', limitGrosz: 40_000 } };
const inspiration = (index = 0, message = 'Pomysł na prezent'): RequestBody => ({
  message, intent: { kind: 'assist', inspiration: { interests: [giftInterests[index]!], limitGrosz: 50_000 + index } },
});

function setup(t: TestContext, analyze: Analyzer) {
  const registry = new Registry(':memory:');
  t.after(() => registry.close());
  const { session: actor, token } = registry.open();
  return { registry, actor, token, app: shop(registry, analyze) };
}

test('osiem równoległych POST zachowuje zgodę, osobne wyniki, audyt i kompletne przebiegi SSE',
  { timeout: 8000 }, async t => {
    const entered = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    let active = 0;
    const { registry, actor, token, app } = setup(t, async ({ intent }) => {
      if (intent.kind === 'assist') {
        if (++active === 8) entered.resolve();
        await release.promise;
      }
      return recommend;
    });
    const proposal = (await app.ask(actor, buy)).proposal!;
    const before = app.snapshot(actor);
    const server = api(registry, app);
    t.after(() => {
      release.resolve();
      server.closeAllConnections();
      server.close();
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
    const cookie = 'encore_session=' + token;
    const stream = await fetch(base + '/api/trace', { headers: { cookie } });
    assert.equal(stream.status, 200);
    const body = stream.text();
    const post = (i: number) => fetch(base + '/api/agent', {
      method: 'POST', headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify(inspiration(i, 'Prywatny opis prezentu')),
    });
    const batch = Array.from({ length: 8 }, (_, i) => post(i));
    await entered.promise;
    const ninth = await post(0);
    assert.equal(ninth.status, 429);
    await ninth.text();
    assert.equal(active, 8);
    release.resolve();
    const answers = await Promise.all(batch.map(async (response, i) => {
      const reply = await response;
      assert.equal(reply.status, 200);
      const result = await reply.json() as Result;
      assert.equal(result.catalog?.limitGrosz, 50_000 + i);
      assert.ok(result.catalog?.items.length);
      assert.equal(result.evidence.writes, 0);
      assert.equal(result.proposal, undefined);
      return result.evidence.id;
    }));
    app.traces.disconnect(actor);
    const raw = await body;
    assert.ok(!raw.includes(token) && !raw.includes(proposal.id) && !raw.includes('Prywatny opis'));
    const steps = raw.split('\n').filter(line => line.startsWith('data: ')).map(line => JSON.parse(line.slice(6)) as TraceStep);
    const runs = Map.groupBy(steps, s => s.runId);
    assert.equal(runs.size, 8);
    for (const events of runs.values()) {
      assert.equal(events[0]?.phase, 'start');
      assert.equal(events.at(-1)?.phase, 'finish');
      assert.equal(events.at(-1)?.status, 'pass');
      assert.deepEqual(events.map(s => s.seq), events.map((_, i) => i + 1));
    }
    const after = app.snapshot(actor);
    assert.deepEqual(after.wallet, before.wallet);
    assert.deepEqual(after.approvedOfferIds, before.approvedOfferIds);
    assert.deepEqual(after.receipts, before.receipts);
    assert.equal(new Set(answers).size, 8);
    assert.deepEqual(new Set(after.events.slice(0, 8).map(e => e.id)), new Set(answers));
    assert.equal(after.events.length, before.events.length + 8);
    assert.equal(app.resolve(actor, proposal.id, 'confirm', 'visa').evidence.writes, 1);
    assert.equal(app.resolve(actor, proposal.id, 'confirm', 'visa').evidence.writes, 0);
  });

test('model nie zmienia odczytu w zakup, przekazanie, potwierdzenie biletu ani anulowanie zgody', async t => {
  let assessment = recommend;
  const { app, actor, registry } = setup(t, async () => assessment);
  const original = (await app.ask(actor, buy)).proposal!;
  const before = app.snapshot(actor);
  for (const [action, message] of [
    ['buy', 'Kup słuchawki'], ['transfer', 'Przekaż G200 Oli'], ['verify', 'Sprawdź bilet SF-205'],
    ['cancel', 'Anuluj zakup'], ['clarify', 'Nie wiem'],
  ] as const) {
    assessment = { ...recommend, action, recipient: 'ola', productId: 'headphones' };
    const result = await app.ask(actor, inspiration(0, message));
    assert.equal(result.evidence.writes, 0);
    assert.equal(result.evidence.action, 'assist');
    assert.equal(result.proposal, undefined);
    assert.equal(result.receipt, undefined);
    assert.ok(registry.pending(actor, original.id, false));
  }
  const after = app.snapshot(actor);
  assert.deepEqual(after.wallet, before.wallet);
  assert.deepEqual(after.receipts, before.receipts);
  assert.deepEqual(after.approvedOfferIds, before.approvedOfferIds);
  registry.db.prepare('UPDATE pending SET expires=0 WHERE id=?').run(original.id);
  assessment = recommend;
  await app.ask(actor, inspiration());
  assert.equal(app.resolve(actor, original.id, 'confirm', 'visa').evidence.reason, 'PROPOSAL_GONE');
});

test('zmiana osoby odrzuca spóźniony odczyt, otwarcie zakupu nie przerywa innych pomysłów', async t => {
  const release = Promise.withResolvers<void>();
  const { app, actor, registry } = setup(t, async ({ intent }) => {
    if (intent.kind === 'assist' && intent.inspiration) await release.promise;
    return recommend;
  });
  const other = registry.open().session;
  const first = app.ask(actor, inspiration());
  const second = app.ask(other, inspiration());
  const third = app.ask(other, inspiration());
  const next = registry.switchTo(actor, 'ola').session;
  const plain = await app.ask(other, buy);
  release.resolve();
  await assert.rejects(first, { status: 409 });
  const completed = await Promise.all([second, third]);
  assert.ok(completed.every(r => r.catalog?.items.length && r.evidence.writes === 0));
  assert.deepEqual(app.snapshot(next).events, []);
  assert.deepEqual(new Set(app.snapshot(other).events.map(event => event.id)),
    new Set([plain.evidence.id, ...completed.map(r => r.evidence.id)]));
  assert.ok(plain.proposal);
  assert.equal(app.resolve(other, plain.proposal.id, 'confirm', 'visa').evidence.writes, 1);
});

test('zatwierdzenie przekazania karty podczas odświeżania cen unieważnia stary odczyt portfela', async t => {
  const entered = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const registry = new Registry(':memory:');
  t.after(() => registry.close());
  const actor = registry.open().session;
  const app = shop(registry, async ({ intent }) => intent.kind === 'transfer'
    ? { ...recommend, action: 'transfer' } : recommend, undefined, async () => {
    entered.resolve();
    await release.promise;
    return new Map();
  });
  const transfer = await app.ask(actor, {
    intent: { kind: 'transfer', recipient: 'ola', itemId: 'G050' }, message: 'Przekaż Oli kartę G050',
  });
  const reading = app.ask(actor, inspiration());
  await entered.promise;
  assert.equal(app.resolve(actor, transfer.proposal!.id, 'confirm').evidence.writes, 1);
  release.resolve();
  await assert.rejects(reading, { status: 409 });
  assert.ok(app.snapshot(actor).events.every(e => e.action !== 'assist'));
  assert.ok(!app.snapshot(actor).wallet.items.some(item => item.id === 'G050'));
});

test('limit jest osobny dla każdej sesji, a awaria dostawcy i przerwanie zwalniają miejsca', async t => {
  const release = Promise.withResolvers<void>();
  let fail = true;
  const { app, actor, registry } = setup(t, async ({ message }) => {
    if (message === 'Inna sesja') return recommend;
    if (fail) {
      await release.promise;
      throw new Error('Dostawca niedostępny');
    }
    return recommend;
  });
  const batch = Array.from({ length: 8 }, () => app.ask(actor, inspiration()));
  await assert.rejects(app.ask(actor, inspiration()), { status: 429 });
  const other = registry.open().session;
  assert.equal((await app.ask(other, inspiration(0, 'Inna sesja'))).evidence.reason, 'CATALOG_MATCH');
  release.resolve();
  await Promise.all(batch.map(result => assert.rejects(result, /Dostawca niedostępny/)));
  fail = false;
  await assert.rejects(app.ask(actor, inspiration(), AbortSignal.abort()), { status: 409 });
  assert.deepEqual(app.snapshot(actor).events, []);
  const retry = await Promise.all(Array.from({ length: 8 }, (_, i) => app.ask(actor, inspiration(i))));
  assert.ok(retry.every(r => r.evidence.reason === 'CATALOG_MATCH' && !r.evidence.writes));
});
