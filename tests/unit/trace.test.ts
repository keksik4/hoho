import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { api } from '../../api/http.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import type { TraceStep } from '../../shared/trace.ts';
import type { Result } from '../../shared/shop.ts';

test('SSE pokazuje kolejność i skutek, nie przekazuje sekretów ani działań innej sesji', async t => {
  const registry = new Registry(':memory:');
  const service = shop(registry, async () => ({ action: 'buy', recommendation: 'proceed', concerns: [] }));
  const server = api(registry, service);
  const controller = new AbortController();
  t.after(() => {
    controller.abort();
    server.closeAllConnections();
    server.close();
    registry.close();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  const { token } = registry.open();
  const other = registry.open().session;
  const cookie = 'encore_session=' + token;
  const post = (path: string, value: object) => fetch(base + '/api/' + path, {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(value),
  });
  assert.equal((await fetch(base + '/api/trace')).status, 204);
  const stream = await fetch(base + '/api/trace', { headers: { cookie }, signal: controller.signal });
  assert.match(stream.headers.get('content-type')!, /event-stream/);
  const body = stream.text();
  const input = {
    message: 'PRYWATNA-FRAZA', intent: { kind: 'buy' as const, productId: 'headphones', limitGrosz: 40_000 },
  };
  await service.ask(other, input);
  const answer = await (await post('agent', input)).json() as Result;
  const proposalId = answer.proposal!.id;
  assert.equal((await post('market', { proposalId })).status, 200);
  const rejected = await post('confirm', { proposalId, method: 'visa' });
  assert.equal(rejected.status, 200);
  const result = await rejected.json() as Result;
  assert.equal(result.evidence.reason, 'TERMS_CHANGED');
  assert.equal(result.evidence.writes, 0);
  assert.equal(result.receipt, undefined);
  assert.equal((await post('session', { user: 'ola' })).status, 200);
  const raw = await body;
  assert.ok(!raw.includes(token) && !raw.includes(proposalId));
  assert.doesNotMatch(raw, /PRYWATNA-FRAZA|G050|G200|[Cc]ookie/);
  const steps = raw.split('\n').filter(line => line.startsWith('data: ')).map(line => JSON.parse(line.slice(6)) as TraceStep);
  const runs = Map.groupBy(steps, step => step.runId);
  assert.equal(runs.size, 3);
  assert.deepEqual(steps.filter(s => s.phase === 'start').map(s => s.action), ['buy', 'market', 'confirm']);
  assert.deepEqual(steps.filter(s => s.phase === 'finish').map(s => s.status), ['warn', 'warn', 'block']);
  const prices = steps.filter(s => s.source === 'store' && s.action === 'buy');
  assert.deepEqual(prices.map(s => [s.label, s.value.replace(/\s+/gu, ' '), s.status]), [
    ['RTV EURO AGD', '249 zł · darmowa dostawa', 'pass'],
    ['Komputronik', '289 zł · darmowa dostawa', 'warn'],
    ['Sony Centre', '299 zł · darmowa dostawa', 'warn'],
    ['MediaMarkt', '299,99 zł · darmowa dostawa', 'warn'],
  ]);
  for (const events of runs.values()) assert.deepEqual(events.map(s => s.seq), events.map((_, i) => i + 1));
  assert.equal((await fetch(base + '/api/trace', { headers: { cookie } })).status, 204);
});

test('zamknięty widok nie tworzy spóźnionej propozycji', async t => {
  const registry = new Registry(':memory:');
  t.after(() => registry.close());
  const actor = registry.open().session;
  const service = shop(registry, async () => ({ action: 'buy', recommendation: 'proceed', concerns: [] }));
  const controller = new AbortController();
  const request = service.ask(actor, {
    intent: { kind: 'buy', productId: 'lamp', limitGrosz: 20_000 }, message: 'Kup lampkę',
  }, controller.signal);
  controller.abort();
  await assert.rejects(request, { status: 409 });
  assert.equal(registry.db.prepare('SELECT count(*) AS n FROM pending').get()?.n, 0);
  assert.deepEqual(service.snapshot(actor).events, []);
});
