import assert from 'node:assert/strict';
import { hash, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { Registry, type Session } from '../../api/repository.ts';
import { giftPlanFor } from '../../api/gifts.ts';
import { publicProduct } from '../../api/market.ts';
import { updateWallet } from '../../api/wallet.ts';
import type { GiftPlan, GiftUse, Receipt } from '../../shared/shop.ts';
import { giftExamples } from '../../shared/wallet.ts';

function activate(db: Registry, actor: Session, code: string, requestId: string = randomUUID()) {
  return updateWallet(db, actor, { kind: 'redeem', code, requestId, confirmed: true, user: actor.user },
    session => db.snapshot(session));
}

function setup(t: TestContext) {
  const db = new Registry(':memory:');
  t.after(() => db.close());
  const actor = db.open().session;
  const product = (id: string) => db.products(actor.space).find(p => p.id === id)!;
  // A checkout should never touch the old amounts, even if a legacy database has them.
  db.db.exec("CREATE TEMP TRIGGER retired BEFORE UPDATE OF balance ON wallets BEGIN SELECT RAISE(ABORT,'legacy amount'); END");
  function sample(merchant: string) {
    const code = giftExamples.find(g => g.merchant === merchant)!.code;
    const state = activate(db, actor, code);
    const card = db.item(actor.space, state.walletHistory![0]!.itemId)!;
    return { card, code };
  }
  return { db, actor, sample, headphones: product('headphones'), lamp: product('lamp') };
}

test('zamówienie bez karty wymaga wskazania metody i nie zmienia środków', t => {
  const { db, actor, headphones } = setup(t);
  const buy = (method: Receipt['method']) => db.transaction(() => db.purchase(actor, headphones, headphones, method));
  for (const invalid of ['wallet', 'card', 'gift', undefined]) {
    assert.throws(() => buy(invalid as Receipt['method']), { status: 409 });
  }
  assert.deepEqual(db.snapshot(actor).receipts, []);
  for (const method of ['blik', 'visa', 'mastercard'] as const) {
    const receipt = buy(method);
    assert.equal(receipt.simulated, true);
    assert.equal(receipt.method, method);
    assert.equal(receipt.totalGrosz, headphones.totalGrosz);
    assert.ok(headphones.url && receipt.url === headphones.url);
    assert.equal(receipt.gift, undefined);
    assert.equal('balanceGrosz' in receipt, false);
  }
  assert.deepEqual(db.snapshot(actor).receipts?.map(r => r.method), ['mastercard', 'visa', 'blik']);
  const suspicious = db.transaction(() => db.purchase(actor, headphones,
    { ...headphones, url: 'https://example.invalid/offer' }, 'blik'));
  assert.equal(suspicious.url, undefined);
});

test('propozycja prezentu trafia tylko do odbiorcy i znika po dalszym przekazaniu', t => {
  const { db, actor } = setup(t);
  const card = db.item(actor.space, 'G200')!;
  const plan = giftPlanFor('jbl-tune-730bt', card, db.prices, new Date('2026-12-12T10:00:00Z'))!;
  assert.ok(plan);
  for (const patch of [
    { itemId: 'G050' }, { merchant: 'Empik' }, { valueGrosz: 5_000 }, { recipient: 'max' },
    { url: 'https://example.invalid/wrong' }, { imageUrl: 'https://example.invalid/image' },
  ]) {
    const invalid = { ...plan, ...patch } as GiftPlan;
    assert.throws(() => db.transaction(() => db.transfer(actor, card, 'ola', invalid)), { status: 409 });
  }
  assert.deepEqual(db.item(actor.space, 'G200'), card);
  db.transaction(() => db.transfer(actor, card, 'ola', plan));
  assert.equal(db.snapshot(actor).wallet.items.some(item => item.giftPlan), false);
  assert.equal(db.snapshot(actor, () => true).wallet.items.some(item => item.giftPlan), false);
  const other = db.open().session;
  assert.equal(db.item(other.space, card.id)?.giftPlan, undefined);
  const ola = db.switchTo(actor, 'ola').session;
  assert.deepEqual(db.snapshot(ola).wallet.items[0]?.giftPlan, plan);
  const received = db.item(ola.space, card.id)!;
  assert.deepEqual(received.giftPlan, plan);
  db.transaction(() => db.transfer(ola, received, 'max'));
  assert.equal(db.item(ola.space, card.id)?.giftPlan, undefined);
  const max = db.switchTo(ola, 'max').session;
  assert.equal(db.snapshot(max).wallet.items.some(item => item.giftPlan), false);
});

test('po zmianie ceny zachowujemy datę i kwotę podarunku, po częściowym wydaniu usuwamy plan', t => {
  const { db, actor } = setup(t);
  const card = db.item(actor.space, 'G200')!;
  const plan = giftPlanFor('jbl-tune-730bt', card, db.prices, new Date('2026-12-12T10:00:00Z'))!;
  assert.ok(plan);
  db.transaction(() => db.transfer(actor, card, 'ola', plan));
  const ola = db.switchTo(actor, 'ola').session;
  const product = publicProduct(plan.productId, db.prices)!;
  const deal = product.deals.find(item => item.url === plan.url)!;
  db.prices.observe([{ url: plan.url, checkedAt: '2026-12-12', store: plan.merchant, priceGrosz: plan.priceGrosz }],
    new Map([[plan.url, { checkedAt: '2026-12-15', priceGrosz: plan.priceGrosz + 500 }]]));
  assert.deepEqual(db.snapshot(ola).wallet.items[0]?.giftPlan, plan);
  const updated = publicProduct(plan.productId, db.prices)!;
  const current = updated.deals.find(item => item.url === plan.url)!;
  assert.notEqual(current.totalGrosz, deal.totalGrosz);
  const remainingGrosz = card.valueGrosz - current.totalGrosz;
  assert.ok(remainingGrosz > 0);
  const receipt = db.transaction(() => db.purchase(ola, updated, current, 'gift', {
    itemId: card.id, merchant: plan.merchant, version: 2, valueGrosz: card.valueGrosz,
    appliedGrosz: current.totalGrosz, remainingGrosz, dueGrosz: 0,
  }));
  assert.equal(receipt.url, plan.url);
  const after = db.snapshot(ola);
  assert.equal(after.wallet.items.find(i => i.id === card.id)?.valueGrosz, remainingGrosz);
  assert.equal(after.wallet.items.some(i => i.giftPlan), false);
});

test('częściowo użyta karta ma nową wersję i można przekazać wyłącznie resztę', t => {
  const { db, actor, sample, lamp } = setup(t);
  const { card } = sample('IKEA');
  const use: GiftUse = {
    itemId: card.id, merchant: 'IKEA', version: 1, valueGrosz: 7_500,
    appliedGrosz: lamp.totalGrosz, remainingGrosz: 7_500 - lamp.totalGrosz, dueGrosz: 0,
  };
  const buy = (method: Receipt['method']) => db.transaction(() => db.purchase(actor, lamp, lamp, method, use));
  assert.throws(() => buy('visa'), { status: 409 });
  const receipt = buy('gift');
  assert.deepEqual(receipt.gift, use);
  const remaining = db.item(actor.space, card.id)!;
  assert.equal(remaining.valueGrosz, use.remainingGrosz);
  assert.equal(remaining.version, 2);
  assert.throws(() => buy('gift'), { status: 409 });
  assert.throws(() => db.transaction(() => db.transfer(actor, card, 'ola')));
  db.transaction(() => db.transfer(actor, remaining, 'ola'));
  assert.equal(db.snapshot(actor).walletHistory?.[0]?.amountGrosz, use.valueGrosz);
  const ola = db.switchTo(actor, 'ola').session;
  const state = db.snapshot(ola);
  assert.deepEqual(state.wallet.items, [{
    id: card.id, kind: 'gift', title: 'IKEA', merchant: 'IKEA', valueGrosz: use.remainingGrosz, version: 3,
  }]);
  assert.deepEqual(state.receipts, []);
  assert.deepEqual(state.walletHistory, []);
});

test('dopłata uwzględnia wyłącznie kartę danego sklepu, po wykorzystaniu identyfikator nie wraca', t => {
  const { db, actor, sample, headphones } = setup(t);
  const { card, code } = sample('RTV EURO AGD');
  const use: GiftUse = {
    itemId: card.id, merchant: 'RTV EURO AGD', version: 1, valueGrosz: 10_000,
    appliedGrosz: 10_000, remainingGrosz: 0, dueGrosz: headphones.totalGrosz - 10_000,
  };
  const buy = (method: Receipt['method'], gift = use) =>
    db.transaction(() => db.purchase(actor, headphones, headphones, method, gift));
  const before = db.snapshot(actor);
  assert.throws(() => buy('gift'), { status: 409 });
  for (const altered of [
    { merchant: 'IKEA' }, { itemId: 'G050' }, { itemId: 'G999' }, { version: 2 },
    { appliedGrosz: 1 }, { remainingGrosz: 1 }, { dueGrosz: 0 }, { dueGrosz: -1 }, { valueGrosz: 1 },
  ]) assert.throws(() => buy('blik', { ...use, ...altered }), { status: 409 });
  assert.deepEqual(db.snapshot(actor), before);
  const receipt = buy('mastercard');
  assert.deepEqual(receipt.gift, use);
  assert.equal(receipt.totalGrosz, headphones.totalGrosz);
  assert.equal(db.item(actor.space, card.id), undefined);
  assert.throws(() => db.transaction(() => db.transfer(actor, card, 'ola')));
  assert.throws(() => buy('blik'), { status: 409 });
  assert.throws(() => activate(db, actor, code), { status: 409 });
  const next = sample('MediaMarkt');
  assert.notEqual(next.card.id, card.id);
  const state = db.snapshot(actor);
  assert.deepEqual(state.receipts, [receipt]);
  assert.equal(state.walletHistory?.at(-1)?.itemId, card.id);
  assert.ok(state.wallet.items.every(item => item.id !== card.id));
  const fresh = db.open(actor).session;
  assert.deepEqual(db.snapshot(fresh).receipts, []);
  assert.deepEqual(db.snapshot(fresh).walletHistory, []);
  assert.equal(activate(db, fresh, code).walletHistory?.length, 1);
});

test('karta innej osoby lub sklepu nie finansuje zakupu nawet przy prawidłowych kwotach', t => {
  const { db, actor, sample, lamp, headphones } = setup(t);
  const { card } = sample('IKEA');
  const use: GiftUse = {
    itemId: card.id, merchant: 'IKEA', version: 1, valueGrosz: card.valueGrosz,
    appliedGrosz: lamp.totalGrosz, remainingGrosz: card.valueGrosz - lamp.totalGrosz, dueGrosz: 0,
  };
  assert.throws(() => db.transaction(() => db.purchase(actor, headphones, headphones, 'blik', {
    ...use, appliedGrosz: card.valueGrosz, remainingGrosz: 0, dueGrosz: headphones.totalGrosz - card.valueGrosz,
  })), { status: 409 });
  const ola = db.switchTo(actor, 'ola').session;
  for (const persona of [actor, ola]) {
    assert.throws(() => db.transaction(() => db.purchase(persona, lamp, lamp, 'gift', use)), { status: 409 });
  }
  assert.deepEqual(db.item(actor.space, card.id), card);
  assert.deepEqual(db.snapshot(ola).receipts, []);
});

test('awaria zapisu zamówienia cofa zarówno zmniejszenie, jak i całkowite użycie karty', t => {
  const { db, actor, sample, lamp, headphones } = setup(t);
  const ikea = sample('IKEA').card;
  const euro = sample('RTV EURO AGD').card;
  const before = db.snapshot(actor);
  db.db.exec(`CREATE TEMP TRIGGER fault BEFORE INSERT ON items WHEN NEW.kind='order'
    BEGIN SELECT RAISE(ABORT,'order failure'); END`);
  for (const [card, product] of [[ikea, lamp], [euro, headphones]] as const) {
    const applied = Math.min(product.totalGrosz, card.valueGrosz);
    assert.throws(() => db.transaction(() => db.purchase(actor, product, product,
      product.totalGrosz === applied ? 'gift' : 'visa', {
        itemId: card.id, merchant: card.merchant!, version: card.version, valueGrosz: card.valueGrosz,
        appliedGrosz: applied, remainingGrosz: card.valueGrosz - applied, dueGrosz: product.totalGrosz - applied,
      })), /order failure/);
    assert.deepEqual(db.snapshot(actor), before);
  }
});

test('migracja zachowuje właściciela, wersję, wartość i starsze zamówienia bez ujawniania dawnych sald', t => {
  const dir = mkdtempSync(join(tmpdir(), 'encore-gift-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const file = join(dir, 'legacy.sqlite');
  const previous = new Registry(file);
  const { session: actor, token } = previous.open();
  const requestId = randomUUID();
  const old = 'KINO-5M2V', current = 'TECH-5M2V';
  const gift = activate(previous, actor, current, requestId).walletHistory![0]!;
  try {
    previous.transaction(() => {
      const product = previous.products(actor.space)[0]!;
      for (let i = 0; i < 3; i++) previous.purchase(actor, product, product, 'blik');
      for (const id of ['G200', gift.itemId]) previous.transfer(actor, previous.item(actor.space, id)!, 'ola');
      previous.record(actor, { action: 'topup', reason: 'WALLET_TOPPED_UP', decision: 'allow', writes: 1 });
      previous.record(actor, {
        action: 'buy', reason: 'PURCHASED', decision: 'allow', writes: 3,
        checks: [{ label: 'Saldo po zakupie', value: '350 zł', source: 'registry', status: 'pass' }],
      });
    });
    previous.db.prepare("UPDATE wallet_entries SET giftHash=?,title='Karta do kina',balanceGrosz=35000")
      .run(hash('sha256', old));
    previous.db.exec(`UPDATE items SET title='Karta podarunkowa' WHERE kind='gift';
      UPDATE items SET valueGrosz=1250 WHERE id='G200';
      UPDATE items SET receipt=json_set(receipt,'$.balanceGrosz',35000,'$.method',
        CASE id WHEN 'Z001' THEN 'wallet' WHEN 'Z002' THEN 'card' ELSE 'blik' END) WHERE kind='order';
      ALTER TABLE items DROP COLUMN merchant;
      ALTER TABLE wallet_entries DROP COLUMN merchant;`);
  } finally { previous.close(); }

  const db = new Registry(file);
  t.after(() => db.close());
  const max = db.find(token)!;
  const state = db.snapshot(max);
  assert.equal(state.wallet.items.filter(i => i.kind === 'order').length, 3);
  assert.deepEqual(state.receipts?.map(r => r.orderId), ['Z003']);
  assert.equal(state.wallet.items.find(i => i.id === 'G050')?.merchant, 'Empik');
  assert.equal(state.walletHistory?.[0]?.merchant, 'MediaMarkt');
  assert.doesNotMatch(JSON.stringify(state), /balanceGrosz|Saldo|WALLET_TOPPED_UP|topup/);
  assert.deepEqual(activate(db, max, old, requestId), state);
  assert.deepEqual(activate(db, max, current, requestId), state);
  assert.throws(() => activate(db, max, current), { status: 409 });
  const ola = db.switchTo(max, 'ola').session;
  assert.deepEqual(db.snapshot(ola).wallet.items.map(i => [i.id, i.merchant, i.valueGrosz, i.version]), [
    ['G200', 'Media Expert', 1_250, 2], [gift.itemId, 'MediaMarkt', 2_500, 2],
  ]);
  assert.throws(() => activate(db, ola, current), { status: 409 });
  assert.equal(db.db.prepare("SELECT count(*) AS n FROM items WHERE json_extract(receipt,'$.balanceGrosz')=35000").get()?.n, 3);
});
