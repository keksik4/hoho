import { strict as assert } from 'node:assert';
import { test, type TestContext } from 'node:test';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import type { RequestBody } from '../../shared/shop.ts';
import { listings } from '../../api/tickets.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import { api } from '../../api/http.ts';
import { claude, type Assessment } from '../../api/claude.ts';
import { ClientError } from '../../api/contracts.ts';

const proceed: Assessment = { action: 'verify', recommendation: 'proceed', concerns: [] };
const verify = (offerId: string): RequestBody => ({
  message: 'Sprawdź ofertę', intent: { kind: 'verify', offerId, text: listings().find(o => o.id === offerId)!.text },
});

function setup(t: TestContext) {
  const registry = new Registry(':memory:');
  t.after(() => registry.close());
  const actor = registry.open().session;
  const service = shop(registry, async () => proceed);
  return { registry, actor, service };
}

test('rejestr wyklucza zewnętrzną sprzedaż nawet przy pozytywnej rekomendacji', async t => {
  const { registry, actor, service } = setup(t);
  const original = service.snapshot(actor).wallet;
  assert.equal((await service.ask(actor, verify('verified'))).decision, 'allow');
  const result = await service.ask(actor, verify('suspect'));
  assert.equal(result.decision, 'deny');
  assert.equal(result.evidence.writes, 0);
  assert.deepEqual(service.snapshot(actor).approvedOfferIds, ['verified']);
  assert.deepEqual(service.snapshot(actor).wallet, original);
  assert.equal(service.snapshot(actor).events[0]?.id, result.evidence.id);
  assert.equal(registry.db.prepare('SELECT count(*) AS n FROM events').get()?.n, 2);
});

test('nieaktualne prawo do biletu zatrzymuje ofertę bez ujawniania nowej osoby', async t => {
  const { registry, actor, service } = setup(t);
  registry.db.prepare("UPDATE tickets SET holder='ola', version=version+1 WHERE id='SF-205'").run();
  const result = await service.ask(actor, verify('verified'));
  assert.equal(result.decision, 'deny');
  assert.equal(result.checks?.filter(c => c.status === 'block').length, 2);
  assert.doesNotMatch(JSON.stringify(result), /\bola\b/i);
  assert.deepEqual(service.snapshot(actor).wallet.items.map(x => x.id), ['G200', 'G050', 'G080', 'G030', 'G040']);
});

test('zmiana osoby odbiera dostęp do poprzedniego portfela, historii i spóźnionej odpowiedzi', async t => {
  const { registry, actor, service } = setup(t);
  await service.ask(actor, verify('verified'));
  const unfinished = service.ask(actor, verify('suspect'));
  const ola = registry.switchTo(actor, 'ola');
  await assert.rejects(unfinished, { status: 409 });
  assert.throws(() => service.snapshot(actor), ClientError);
  const current = service.snapshot(ola.session);
  assert.deepEqual(current.wallet.items, []);
  assert.deepEqual(current.events, []);
  assert.deepEqual(current.approvedOfferIds, []);
  assert.doesNotMatch(JSON.stringify(current), /G050/);
  const back = registry.switchTo(ola.session, 'max');
  assert.equal(service.snapshot(back.session).events.length, 1);
  assert.equal(registry.find(ola.token), undefined);
});

test('reset nie usuwa drugiej demonstracji', async t => {
  const { registry, actor, service } = setup(t);
  const other = registry.open();
  await service.ask(other.session, verify('verified'));
  await service.ask(actor, verify('suspect'));
  const fresh = registry.open(actor);
  assert.equal(service.snapshot(fresh.session).events.length, 0);
  assert.equal(service.snapshot(other.session).events.length, 1);
  assert.throws(() => service.snapshot(actor), ClientError);
});

test('niedostępny model nie zapisuje wyniku', async t => {
  const { registry, actor } = setup(t);
  const service = shop(registry, claude(undefined, 'claude-haiku-5-5', () => assert.fail(), () => assert.fail()));
  const before = service.snapshot(actor);
  await assert.rejects(service.ask(actor, verify('verified')), { status: 503 });
  assert.deepEqual(service.snapshot(actor), before);
});

test('HTTP odrzuca obce źródło, nieznane pola i stary identyfikator sesji', async t => {
  const { registry, service } = setup(t);
  const http = api(registry, service);
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  t.after(() => http.close());
  const base = 'http://127.0.0.1:' + (http.address() as AddressInfo).port;
  const response = await fetch(base + '/api/state');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const cookie = response.headers.get('set-cookie')?.split(';')[0];
  assert.ok(cookie);
  const post = (suffix: string, data: unknown, origin = base) => fetch(base + '/api/' + suffix, {
    method: 'POST', headers: { cookie, origin, 'content-type': 'application/json' },
    body: JSON.stringify(data),
  });
  assert.equal((await post('agent', verify('suspect'), 'https://other.invalid')).status, 403);
  assert.equal((await post('agent', verify('suspect'), 'http://127.0.0.1:1')).status, 403);
  assert.equal((await post('agent', { ...verify('suspect'), user: 'leo' })).status, 400);
  assert.equal((await post('session', { user: 'leo' })).status, 400);
  const switched = await post('session', { user: 'ola' });
  assert.equal(switched.status, 200);
  assert.doesNotMatch(await switched.text(), /G050/);
  assert.equal((await post('agent', verify('verified'))).status, 401);
});

test('ta sama wiadomość i rekomendacja po zmianie właściciela dają inny wynik i trwały dowód', async t => {
  const { actor, registry, service } = setup(t);
  const input = verify('verified');
  const first = await service.ask(actor, input);
  assert.equal(first.decision, 'allow');
  assert.deepEqual(service.snapshot(actor).approvedOfferIds, ['verified']);
  assert.equal(first.checks?.filter(check => check.status === 'block').length, 0);
  registry.db.prepare("UPDATE tickets SET holder='ola', version=3 WHERE id='SF-205'").run();
  const after = await service.ask(actor, input);
  assert.equal(after.decision, 'deny');
  assert.deepEqual(service.snapshot(actor).approvedOfferIds, []);
  assert.deepEqual(after.checks?.filter(check => check.status === 'block').map(check => check.source),
    ['registry', 'registry']);
  const events = service.snapshot(actor).events;
  assert.deepEqual(events[0]?.checks, after.checks);
  assert.deepEqual(events[1]?.checks, first.checks);
  assert.doesNotMatch(JSON.stringify(events), /\bola\b|Sprzedam bilet|wersja 3/i);
  registry.open(actor);
  assert.equal(registry.db.prepare('SELECT count(*) AS n FROM checks').get()?.n, 0);
});
