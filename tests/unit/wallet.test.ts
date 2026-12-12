import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import type { Analyzer, Assessment } from '../../api/claude.ts';
import { api } from '../../api/http.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import { updateWallet } from '../../api/wallet.ts';
import type { RequestBody, Snapshot } from '../../shared/shop.ts';
import { giftExamples, type WalletAction } from '../../shared/wallet.ts';

const approve: Analyzer = async ({ intent }) => ({
  action: intent.kind === 'transfer' ? 'transfer' : 'buy', recommendation: 'proceed', concerns: [],
});
const buy: RequestBody = { message: 'Kup lampkę.', intent: { kind: 'buy', productId: 'lamp', limitGrosz: 20_000 } };
const topup = (amountGrosz = 100) => ({
  requestId: randomUUID(), confirmed: true, user: 'max', kind: 'topup', amountGrosz, method: 'blik',
} satisfies WalletAction);
const redeem = (code = giftExamples[0]!.code) => ({
  requestId: randomUUID(), confirmed: true, user: 'max', kind: 'redeem', code,
} satisfies WalletAction);

function setup(t: TestContext, analyze = approve) {
  const registry = new Registry(':memory:');
  t.after(() => registry.close());
  const { session: actor, token } = registry.open();
  const service = shop(registry, analyze);
  const apply = (body: unknown, session = actor) => updateWallet(registry, session, body, service.snapshot);
  return { registry, actor, token, service, apply };
}

test('portfel wymaga jawnego potwierdzenia, poprawnej kwoty, profilu i danych demonstracyjnych', t => {
  const { service, actor, apply } = setup(t);
  const before = service.snapshot(actor);
  for (const body of [
    topup(0), topup(99), topup(100.1), topup(1_000_001), { ...topup(), amountGrosz: '100' },
    { ...topup(), confirmed: false }, { ...topup(), confirmed: undefined }, { ...redeem(), confirmed: 1 },
    { ...topup(), requestId: 'abc' }, { ...topup(), user: undefined }, { ...topup(), method: 'wallet' },
    { ...topup(), method: 'card' }, { ...topup(), cardNumber: 'test' }, { ...redeem(), valueGrosz: 99_999 }, redeem('INNY-KOD'),
  ]) assert.throws(() => apply(body), { status: 400 });
  assert.throws(() => apply({ ...topup(), user: 'ola' }), { status: 409 });
  assert.deepEqual(service.snapshot(actor), before);
});

test('graniczne doładowania zachowują saldo każdego wpisu i nigdy nie przekraczają 100 000 zł', t => {
  const { apply, service, actor } = setup(t);
  const first = apply(topup());
  assert.equal(first.wallet.balanceGrosz, 60_100);
  const entry = first.walletHistory![0]!;
  assert.equal(entry.method, 'blik');
  assert.equal(entry.amountGrosz, 100);
  assert.equal(entry.balanceGrosz, 60_100);
  assert.equal(entry.simulated, true);
  assert.equal(entry.id, first.events[0]?.id);
  assert.equal(entry.time, first.events[0]?.time);
  assert.equal(first.events[0]?.writes, 1);
  for (let i = 0; i < 9; i++) apply({ ...topup(1_000_000), method: 'visa' });
  const full = apply({ ...topup(939_900), method: 'mastercard' });
  assert.equal(full.wallet.balanceGrosz, 10_000_000);
  assert.equal(full.walletHistory?.[0]?.method, 'mastercard');
  assert.equal(full.walletHistory?.[1]?.method, 'visa');
  assert.deepEqual(full.walletHistory?.at(-1), entry);
  assert.throws(() => apply(topup()), { status: 409 });
  assert.deepEqual(service.snapshot(actor), full);
});

test('równoległe POST z tym samym UUID księgują raz, a zmiana danych lub konta nie pozwala go przejąć', async t => {
  const { registry, service, actor, token } = setup(t, async () => assert.fail('Unexpected model request'));
  const server = api(registry, service);
  t.after(() => server.close());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/wallet';
  const post = (body: object, key = token) => fetch(url, {
    method: 'POST', headers: { cookie: 'encore_session=' + key, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const input = topup(12_345);
  const both = await Promise.all([post(input), post({ ...input, requestId: input.requestId.toUpperCase() })]);
  const state = service.snapshot(actor);
  assert.equal(state.wallet.balanceGrosz, 72_345);
  assert.equal(state.events.length, 1);
  assert.equal(state.walletHistory?.length, 1);
  for (const reply of both) {
    assert.equal(reply.status, 200);
    assert.deepEqual(await reply.json() as Snapshot, state);
  }
  assert.equal((await post({ ...input, amountGrosz: 500 })).status, 409);
  assert.equal((await post({ ...input, method: 'visa' })).status, 409);
  const ola = registry.switchTo(actor, 'ola');
  assert.equal((await post(input)).status, 401);
  assert.equal((await post(input, ola.token)).status, 409);
  assert.equal((await post({ ...input, user: 'ola' }, ola.token)).status, 409);
  assert.deepEqual(service.snapshot(ola.session).walletHistory, []);
  assert.equal(service.snapshot(ola.session).wallet.balanceGrosz, 0);
  const max = registry.switchTo(ola.session, 'max');
  assert.deepEqual(await (await post(input, max.token)).json(), state);
  assert.ok(!JSON.stringify(state).includes(input.requestId));
});

test('kod daje kartę, bez dopisania gotówki i bez powtórnej aktywacji po przekazaniu', async t => {
  const { registry, service, actor, apply } = setup(t);
  const input = redeem();
  const first = apply(input);
  const activated = first.walletHistory?.[0];
  assert.ok(activated?.kind === 'redeem');
  assert.match(activated.itemId, /^G[0-9]+$/);
  assert.equal(first.wallet.balanceGrosz, 60_000);
  assert.equal(first.wallet.items.find(item => item.id === activated.itemId)?.valueGrosz, giftExamples[0]?.valueGrosz);
  assert.deepEqual(apply({ ...input, code: ' ' + input.code.toLowerCase() + ' ' }), first);
  assert.throws(() => apply(redeem()), { status: 409 });
  assert.throws(() => apply({ ...input, code: giftExamples[1]!.code }), { status: 409 });
  const proposal = await service.ask(actor, {
    message: 'Przekaż kartę Oli.', intent: { kind: 'transfer', itemId: activated.itemId, recipient: 'ola' },
  });
  assert.equal(service.resolve(actor, proposal.proposal!.id, 'confirm').decision, 'allow');
  const ola = registry.switchTo(actor, 'ola').session;
  assert.throws(() => apply({ ...redeem(), user: 'ola' }, ola), { status: 409 });
  const state = service.snapshot(ola);
  assert.deepEqual(state.walletHistory, []);
  assert.deepEqual(state.events, []);
  assert.deepEqual(state.wallet.items.map(item => item.id), [activated.itemId]);
  const next = apply({ ...redeem(giftExamples[1]!.code), user: 'ola' }, ola);
  assert.equal(new Set(next.wallet.items.map(item => item.id)).size, 2);
  const log = registry.db.prepare('SELECT * FROM wallet_entries JOIN events ON eventId=id JOIN checks ON event_id=id').all();
  assert.ok(!JSON.stringify([first, state, log]).includes(input.code));
  const other = registry.open().session;
  assert.equal(apply(input, other).walletHistory?.length, 1);
  const reset = registry.open(ola).session;
  assert.deepEqual(service.snapshot(reset).walletHistory, []);
  assert.equal(registry.db.prepare('SELECT count(*) AS n FROM wallet_entries WHERE space=?').get(ola.space)?.n, 0);
  assert.equal(apply(input, reset).walletHistory?.length, 1);
  assert.equal(service.snapshot(other).walletHistory?.length, 1);
});

test('zmiana portfela wygasza poprzednią propozycję, a ponowienie nie unieważnia nowej', async t => {
  const { actor, service, apply } = setup(t);
  const old = await service.ask(actor, buy);
  const input = topup();
  apply(input);
  assert.equal(service.resolve(actor, old.proposal!.id, 'confirm').evidence.reason, 'PROPOSAL_GONE');
  const current = await service.ask(actor, buy);
  apply(input);
  assert.equal(service.resolve(actor, current.proposal!.id, 'confirm').evidence.reason, 'PURCHASED');
});

test('opóźniona analiza nie odtworzy zgody po aktywacji karty', async t => {
  const slow = Promise.withResolvers<Assessment>();
  const { actor, registry, service, apply } = setup(t, () => slow.promise);
  const waiting = service.ask(actor, buy);
  const first = apply(redeem());
  slow.resolve({ action: 'buy', recommendation: 'proceed', concerns: [] });
  await assert.rejects(waiting, { status: 409 });
  assert.deepEqual(service.snapshot(actor), first);
  assert.equal(registry.db.prepare('SELECT count(*) AS n FROM pending').get()?.n, 0);
});

test('błąd historii wycofuje zmianę salda, aktywację, audyt i unieważnienie zgody', async t => {
  const { actor, registry, service, apply } = setup(t);
  const proposal = await service.ask(actor, buy);
  const before = service.snapshot(actor);
  registry.db.exec("CREATE TEMP TRIGGER fault BEFORE INSERT ON wallet_entries BEGIN SELECT RAISE(ABORT,'history failure'); END");
  for (const input of [topup(), redeem()]) {
    assert.throws(() => apply(input), /history failure/);
    assert.deepEqual(service.snapshot(actor), before);
  }
  registry.db.exec('DROP TRIGGER fault');
  assert.equal(service.resolve(actor, proposal.proposal!.id, 'confirm').evidence.reason, 'PURCHASED');
});

test('istniejący profil odzyskuje własną historię po aktualizacji i ponownym otwarciu bazy', t => {
  const dir = mkdtempSync(join(tmpdir(), 'encore-wallet-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const path = join(dir, 'test.sqlite');
  const previous = new Registry(path);
  const ola = previous.switchTo(previous.open().session, 'ola');
  try { previous.db.exec('DROP TABLE wallet_entries'); } finally { previous.close(); }
  const request = { ...topup(), user: 'ola' as const };
  for (let i = 0; i < 2; i++) {
    const registry = new Registry(path);
    try {
      const current = registry.find(ola.token)!;
      assert.equal(current.user, 'ola');
      assert.equal(registry.snapshot(current).walletHistory?.length, i);
      const state = updateWallet(registry, current, request, shop(registry, approve).snapshot);
      assert.equal(state.walletHistory?.length, 1);
      assert.equal(state.wallet.balanceGrosz, 100);
    } finally { registry.close(); }
  }
});
