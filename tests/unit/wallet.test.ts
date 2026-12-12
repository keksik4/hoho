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
import { matchGift } from '../../api/gifts.ts';
import { publicProduct } from '../../api/market.ts';
import { shop } from '../../api/service.ts';
import { migrateGiftCards, updateWallet } from '../../api/wallet.ts';
import type { RequestBody, Snapshot } from '../../shared/shop.ts';
import { giftExamples, type WalletAction } from '../../shared/wallet.ts';

const approve: Analyzer = async ({ intent }) => ({
  action: intent.kind === 'transfer' ? 'transfer' : 'buy', recommendation: 'proceed', concerns: [],
});
const buy: RequestBody = { message: 'Kup lampkę.', intent: { kind: 'buy', productId: 'lamp', limitGrosz: 20_000 } };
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

test('pięć różnych kart startowych należy tylko do Maxa i nie generuje aktywacji', t => {
  const { registry, actor, service } = setup(t);
  const state = service.snapshot(actor);
  const gifts = state.wallet.items;
  assert.deepEqual(gifts.map(i => [i.id, i.merchant, i.valueGrosz, i.version]), [
    ['G200', 'Media Expert', 20_000, 1], ['G050', 'Empik', 5_000, 1],
    ['G080', 'IKEA', 8_000, 1], ['G030', 'Decathlon', 3_000, 1], ['G040', 'Sportano', 4_000, 1],
  ]);
  for (const gift of gifts) {
    assert.ok(state.catalogStores?.includes(gift.merchant!));
    assert.equal(matchGift(gifts, gift.merchant!, 50_000)?.itemId, gift.id);
  }
  assert.deepEqual(state.walletHistory, []);
  const ola = registry.switchTo(actor, 'ola').session;
  assert.deepEqual(service.snapshot(ola).wallet.items, []);
  assert.deepEqual(service.snapshot(registry.open(ola).session).wallet.items, gifts);
});

test('migracja starych przestrzeni nie przywraca wydanych kart i zachowuje właściciela, wersję i resztę', t => {
  const dir = mkdtempSync(join(tmpdir(), 'encore-gift-edition-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'test.sqlite');
  const old = new Registry(path);
  const first = old.open().session;
  const visiting = old.switchTo(first, 'ola').session;
  const second = old.open().session;
  try {
    old.db.prepare("DELETE FROM items WHERE space=? AND id IN ('G050','G080','G030','G040')").run(first.space);
    const pack = publicProduct('quechua-escape-500-rolltop-23l', old.prices)!;
    const gift = matchGift(old.snapshot(second).wallet.items, pack.merchant, pack.totalGrosz)!;
    assert.equal(gift.itemId, 'G030');
    old.transaction(() => {
      old.purchase(second, pack, pack, 'visa', gift);
      old.transfer(second, old.item(second.space, 'G080')!, 'ola');
    });
    old.db.prepare("UPDATE items SET valueGrosz=525,version=2 WHERE space=? AND id='G040'").run(second.space);
    old.db.exec('ALTER TABLE spaces DROP COLUMN giftEdition');
  } finally { old.close(); }
  const migrated = new Registry(path);
  try {
    assert.deepEqual(migrated.snapshot(visiting).wallet.items, []);
    const max = migrated.switchTo(visiting, 'max').session;
    assert.deepEqual(migrated.snapshot(max).wallet.items.map(i => i.id), ['G200', 'G080', 'G030', 'G040']);
    assert.equal(migrated.item(second.space, 'G030'), undefined);
    assert.equal(migrated.snapshot(second).receipts?.[0]?.gift?.itemId, 'G030');
    assert.equal(migrated.item(second.space, 'G040')?.valueGrosz, 525);
    assert.equal(migrated.item(second.space, 'G040')?.version, 2);
    const ola = migrated.switchTo(second, 'ola').session;
    assert.deepEqual(migrated.snapshot(ola).wallet.items.map(i => [i.id, i.version]), [['G080', 2]]);
    // Even if no receipt survives for an exhausted card, an upgrade must not reissue it.
    migrated.db.prepare("DELETE FROM items WHERE space=? AND id='G030'").run(first.space);
  } finally { migrated.close(); }
  const reopened = new Registry(path);
  t.after(() => reopened.close());
  for (const space of [first.space, second.space]) assert.equal(reopened.item(space, 'G030'), undefined);
  assert.equal(reopened.item(first.space, 'G050'), undefined);
  assert.equal(reopened.item(second.space, 'G080')?.owner, 'ola');
});

test('błąd uzupełniania wycofuje całą serię kart i oznaczenie wersji', t => {
  const { registry, actor } = setup(t);
  registry.db.exec(`DELETE FROM items WHERE id IN ('G080','G030','G040');
    UPDATE spaces SET giftEdition=1;
    CREATE TEMP TRIGGER fault BEFORE INSERT ON items WHEN NEW.id='G040'
    BEGIN SELECT RAISE(ABORT,'seed failure'); END;`);
  const issue = () => registry.transaction(() => migrateGiftCards(registry.db));
  assert.throws(issue, /seed failure/);
  assert.deepEqual(registry.snapshot(actor).wallet.items.map(i => i.id), ['G200', 'G050']);
  registry.db.exec('DROP TRIGGER fault');
  issue();
  assert.deepEqual(registry.snapshot(actor).wallet.items.map(i => i.id), ['G200', 'G050', 'G080', 'G030', 'G040']);
});

test('aktywowana karta wymaga potwierdzenia i poprawnego profilu, a doładowania są odrzucone', t => {
  const { service, actor, apply } = setup(t);
  const before = service.snapshot(actor);
  for (const body of [
    { requestId: randomUUID(), confirmed: true, user: 'max', kind: 'topup', amountGrosz: 100, method: 'blik' },
    { ...redeem(), confirmed: false }, { ...redeem(), confirmed: undefined }, { ...redeem(), confirmed: 1 },
    { ...redeem(), requestId: 'abc' }, { ...redeem(), user: undefined }, { ...redeem(), method: 'wallet' },
    { ...redeem(), merchant: 'IKEA' }, { ...redeem(), cardNumber: 'test' }, { ...redeem(), valueGrosz: 99_999 },
    redeem('INNY-KOD'), redeem('KINO-5M2V'), redeem('CZYTAJ-7K4P'),
  ]) assert.throws(() => apply(body), { status: 400 });
  assert.throws(() => apply({ ...redeem(), user: 'ola' }), { status: 409 });
  assert.deepEqual(service.snapshot(actor), before);
});

test('historia aktywacji zachowuje sklep i wartość każdej karty, od najnowszej', t => {
  const { apply, service, actor } = setup(t);
  for (const gift of giftExamples) {
    const state = apply(redeem(gift.code));
    const entry = state.walletHistory![0]!;
    assert.ok(state.catalogStores?.includes(gift.merchant));
    assert.equal(entry.method, 'gift');
    assert.equal(entry.amountGrosz, gift.valueGrosz);
    assert.equal(entry.merchant, gift.merchant);
    assert.equal(entry.simulated, true);
    assert.equal(entry.id, state.events[0]?.id);
    assert.equal(entry.time, state.events[0]?.time);
    assert.equal(state.events[0]?.writes, 1);
    assert.equal(state.wallet.items.find(item => item.id === entry.itemId)?.merchant, gift.merchant);
    assert.doesNotMatch(JSON.stringify(state), /balanceGrosz|Saldo/);
  }
  assert.deepEqual(service.snapshot(actor).walletHistory?.map(e => e.merchant), giftExamples.map(g => g.merchant).reverse());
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
  const input = redeem();
  const both = await Promise.all([post(input), post({ ...input, requestId: input.requestId.toUpperCase() })]);
  const state = service.snapshot(actor);
  assert.equal(state.wallet.items.length, 6);
  assert.equal(state.events.length, 1);
  assert.equal(state.walletHistory?.length, 1);
  for (const reply of both) {
    assert.equal(reply.status, 200);
    assert.deepEqual(await reply.json() as Snapshot, state);
  }
  assert.equal((await post({ ...input, code: giftExamples[1]!.code })).status, 409);
  assert.equal((await post({ ...input, method: 'visa' })).status, 400);
  const ola = registry.switchTo(actor, 'ola');
  assert.equal((await post(input)).status, 401);
  assert.equal((await post(input, ola.token)).status, 409);
  assert.equal((await post({ ...input, user: 'ola' }, ola.token)).status, 409);
  assert.deepEqual(service.snapshot(ola.session).walletHistory, []);
  assert.deepEqual(service.snapshot(ola.session).wallet.items, []);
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
  assert.equal(first.wallet.items.find(item => item.id === activated.itemId)?.merchant, giftExamples[0]?.merchant);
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
  const input = redeem();
  apply(input);
  assert.equal(service.resolve(actor, old.proposal!.id, 'confirm', 'blik').evidence.reason, 'PROPOSAL_GONE');
  const current = await service.ask(actor, buy);
  apply(input);
  assert.equal(service.resolve(actor, current.proposal!.id, 'confirm', 'blik').evidence.reason, 'PURCHASED');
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

test('błąd historii wycofuje aktywację, audyt i unieważnienie zgody', async t => {
  const { actor, registry, service, apply } = setup(t);
  const proposal = await service.ask(actor, buy);
  const before = service.snapshot(actor);
  registry.db.exec("CREATE TEMP TRIGGER fault BEFORE INSERT ON wallet_entries BEGIN SELECT RAISE(ABORT,'history failure'); END");
  assert.throws(() => apply(redeem()), /history failure/);
  assert.deepEqual(service.snapshot(actor), before);
  registry.db.exec('DROP TRIGGER fault');
  assert.equal(service.resolve(actor, proposal.proposal!.id, 'confirm', 'blik').evidence.reason, 'PURCHASED');
});

test('istniejący profil odzyskuje własną historię po aktualizacji i ponownym otwarciu bazy', t => {
  const dir = mkdtempSync(join(tmpdir(), 'encore-wallet-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const path = join(dir, 'test.sqlite');
  const previous = new Registry(path);
  const ola = previous.switchTo(previous.open().session, 'ola');
  try { previous.db.exec('DROP TABLE wallet_entries'); } finally { previous.close(); }
  const request = { ...redeem(), user: 'ola' as const };
  for (let i = 0; i < 2; i++) {
    const registry = new Registry(path);
    try {
      const current = registry.find(ola.token)!;
      assert.equal(current.user, 'ola');
      assert.equal(registry.snapshot(current).walletHistory?.length, i);
      const state = updateWallet(registry, current, request, shop(registry, approve).snapshot);
      assert.equal(state.walletHistory?.length, 1);
      assert.equal(state.wallet.items[0]?.merchant, giftExamples[0]!.merchant);
    } finally { registry.close(); }
  }
});
