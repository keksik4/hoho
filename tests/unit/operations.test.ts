import { strict as assert } from 'node:assert';
import { test, type TestContext } from 'node:test';
import type { RequestBody, Result, Transfer } from '../../shared/shop.ts';
import type { Analyzer, Assessment } from '../../api/claude.ts';
import { reference, selection } from '../../api/market.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';

// Unit tests only. No provider, network or persistent wallet.
const approve: Analyzer = async ({ intent }) => ({
  action: intent.kind === 'assist' ? 'clarify' : intent.kind, recommendation: 'proceed', concerns: [],
});

function setup(t: TestContext, analyze = approve) {
  const db = new Registry(':memory:');
  t.after(() => db.close());
  const actor = db.open().session;
  const service = shop(db, analyze);
  const wallet = () => service.snapshot(actor).wallet;
  return { db, actor, service, wallet };
}

function purchase(limitGrosz = 40_000, maxDeliveryDays?: number, productId = 'headphones'): RequestBody {
  return {
    message: 'Znajdź najtańszą ofertę z dostawą.',
    intent: { kind: 'buy', productId, limitGrosz, ...(maxDeliveryDays === undefined ? {} : { maxDeliveryDays }) },
  };
}

function gift(itemId = 'G200', recipient: Transfer['recipient'] = 'ola'): RequestBody {
  return { message: 'Przekaż kartę.', intent: { kind: 'transfer', recipient, itemId } };
}

function pending(value: Result) {
  assert.equal(value.decision, 'review');
  assert.equal(value.evidence.reason, 'CONSENT_REQUIRED');
  assert.equal(value.evidence.writes, 0);
  assert.ok(value.proposal);
  return value.proposal;
}

const advice = (result: Result) => result.signals.join(' ').replace(/\s+/gu, ' ');

function expectComparison(result: Result, ...facts: string[]) {
  const signals = result.signals.map(s => s.replace(/\s+/gu, ' '));
  assert.ok(signals.some(s => facts.every(fact => s.includes(fact))), JSON.stringify({ facts, signals }));
}

// Shipping edge cases use this session's in-memory database and never name a real seller.
function testRates(db: Registry, space: string, product: string, rates: [number, number, number][]) {
  db.db.prepare('DELETE FROM deals WHERE space=? AND productId=?').run(space, product);
  const insert = db.db.prepare(`INSERT INTO deals
    (space,dealId,productId,merchant,baseGrosz,shippingGrosz,deliveryDays,version) VALUES(?,?,?,?,?,?,?,1)`);
  rates.forEach(([base, shipping, days], i) =>
    insert.run(space, 'test-' + product + i, product, 'Sklep ' + (i + 1), base, shipping, days));
}

test('pięć produktów rozróżnia bezpłatną dostawę i brak danych o jej koszcie', t => {
  const { actor, service } = setup(t);
  const { products } = service.snapshot(actor);
  const deals = (id: string) => products.find(p => p.id === id)?.deals
    .map(d => [d.merchant, d.totalGrosz, d.deliveryDays, d.fulfilment]);
  assert.deepEqual(deals('headphones'), [
    ['RTV EURO AGD', 24_900, 2, 'shipping'], ['Komputronik', 28_900, 1, 'shipping'],
    ['Sony Centre', 29_900, 2, 'shipping'], ['MediaMarkt', 29_999, 2, 'shipping'],
  ]);
  assert.deepEqual(deals('speaker'), [
    ['MediaMarkt', 39_999, 2, 'shipping'], ['x-kom', 41_900, 1, 'shipping'],
    ['Media Expert', 42_900, 2, 'shipping'], ['RTV EURO AGD', 42_999, 2, 'shipping'],
  ]);
  assert.deepEqual(deals('reader'), [['Czytio.pl', 48_900, 2, 'unknown'], ['x-kom', 52_900, 1, 'shipping']]);
  assert.deepEqual(deals('backpack'), [['4F', 6_999, 2, 'unknown']]);
  assert.deepEqual(deals('lamp'), [['IKEA', 4_999, 2, 'unknown']]);
});

test('historyczny odbiór nie zatwierdza zakupu z nieznanym kosztem przy tej samej kwocie', async t => {
  const { actor, service, db, wallet } = setup(t);
  const before = wallet();
  const quote = pending(await service.ask(actor, purchase(6999, 2, 'backpack')));
  assert.equal(quote.deal?.fulfilment, 'unknown');
  db.db.prepare("UPDATE pending SET operation=json_set(operation,'$.deal.fulfilment','pickup') WHERE id=?").run(quote.id);
  const stale = service.resolve(actor, quote.id, 'confirm', 'visa');
  assert.equal(stale.evidence.reason, 'TERMS_CHANGED');
  assert.equal(stale.evidence.writes, 0);
  assert.equal(stale.product?.fulfilment, 'unknown');
  assert.deepEqual(wallet(), before);
});

test('najtańsza oferta zapisuje jedno zamówienie po zgodzie i zachowuje karty innych sklepów', async t => {
  const { actor, service, wallet } = setup(t);
  const before = wallet();
  const result = await service.ask(actor, purchase());
  const offer = pending(result);
  assert.equal(result.product?.deals.length, 4);
  assert.equal(offer.deal?.merchant, 'RTV EURO AGD');
  assert.ok(offer.deal?.url && offer.deal.checkedAt);
  assert.equal(new URL(offer.deal.url).hostname, 'www.euro.com.pl');
  assert.ok(Number.isFinite(Date.parse(offer.deal.checkedAt)));
  assert.equal(offer.priceGrosz, 24_900);
  expectComparison(result, 'Komputronik', '1 dzień', '289 zł', 'RTV EURO AGD', '40 zł');
  assert.deepEqual(wallet(), before);
  const bought = service.resolve(actor, offer.id, 'confirm', 'visa');
  assert.equal(bought.evidence.reason, 'PURCHASED');
  assert.equal(bought.evidence.writes, 1);
  assert.equal(service.resolve(actor, offer.id, 'confirm', 'blik').evidence.reason, 'PROPOSAL_GONE');
  assert.equal(pending(await service.ask(actor, purchase(40_000, 2, 'speaker'))).priceGrosz, 39_999);
  assert.deepEqual(service.snapshot(actor).receipts, [bought.receipt]);
  assert.deepEqual(wallet().items.filter(i => i.kind === 'gift'), before.items);
  assert.deepEqual(wallet().items.filter(i => i.kind === 'order').map(i => [i.id, i.valueGrosz]), [['Z001', 24_900]]);
  assert.equal((await service.ask(actor, gift('Z001'))).evidence.reason, 'NOT_OWNER');
});

test('termin ogranicza wybór sklepów, cena uwzględnia każdy grosz', async t => {
  const { actor, service, wallet, db } = setup(t);
  const before = wallet();
  assert.equal(pending(await service.ask(actor, purchase(24_900, 2))).priceGrosz, 24_900);
  assert.equal((await service.ask(actor, purchase(24_899))).evidence.reason, 'OVER_BUDGET');
  assert.equal((await service.ask(actor, purchase(28_899, 1))).evidence.reason, 'OVER_BUDGET');
  assert.equal((await service.ask(actor, purchase(40_000, 2, 'suspect'))).evidence.reason, 'OUTSIDE_MARKET');
  assert.equal(pending(await service.ask(actor, purchase(6_999, 2, 'backpack'))).priceGrosz, 6_999);
  assert.equal((await service.ask(actor, purchase(6_998, 2, 'backpack'))).evidence.reason, 'OVER_BUDGET');
  assert.equal((await service.ask(actor, purchase(6_999, 1, 'backpack'))).evidence.reason, 'UNAVAILABLE');
  const express = await service.ask(actor, purchase(28_900, 1));
  const nextDay = pending(express);
  expectComparison(express, 'RTV EURO AGD', '2 dni', '249 zł', '40 zł');
  assert.equal(nextDay.deal?.merchant, 'Komputronik');
  assert.equal(nextDay.deal?.deliveryDays, 1);
  assert.deepEqual(wallet(), before);
  const paid = service.resolve(actor, nextDay.id, 'confirm', 'mastercard');
  assert.equal(paid.decision, 'allow');
  assert.equal(paid.receipt?.totalGrosz, 28_900);
  assert.equal(paid.receipt?.merchant, nextDay.deal.merchant);
  const ola = db.switchTo(actor, 'ola').session;
  assert.deepEqual(service.snapshot(ola).receipts, []);
  assert.equal(pending(await service.ask(ola, purchase())).priceGrosz, 24_900);
});

test('ważna propozycja pozwala raz zmienić cenę symulowanego sklepu, bez podmiany oferty', async t => {
  const { actor, service, wallet, db } = setup(t);
  const before = wallet();
  const { id, deal } = pending(await service.ask(actor, purchase()));
  const other = db.open().session;
  assert.throws(() => service.reprice(other, id), { status: 409 });
  const state = service.reprice(actor, id);
  const product = state.products.find(p => p.id === 'headphones');
  assert.equal(product?.deals.find(d => d.dealId === deal?.dealId)?.totalGrosz, 28_900);
  assert.equal(service.snapshot(other).products.find(p => p.id === 'headphones')?.totalGrosz, 24_900);
  assert.throws(() => service.reprice(actor, id), { status: 409 });
  const stale = service.resolve(actor, id, 'confirm', 'visa');
  assert.equal(stale.evidence.reason, 'TERMS_CHANGED');
  assert.equal(stale.evidence.writes, 0);
  assert.equal(stale.proposal, undefined);
  assert.equal(stale.receipt, undefined);
  assert.equal(db.db.prepare('SELECT count(*) AS n FROM pending WHERE space=?').get(actor.space)?.n, 0);
  expectComparison(stale, 'Komputronik', '1 dzień', '289 zł');
  assert.doesNotMatch(advice(stale), /mniej/);
  assert.deepEqual(wallet(), before);
  assert.deepEqual(service.snapshot(actor).receipts, []);
  assert.equal(service.resolve(actor, id, 'confirm', 'visa').evidence.reason, 'PROPOSAL_GONE');
  const fresh = pending(await service.ask(actor, purchase()));
  assert.notEqual(fresh.id, id);
  assert.equal(fresh.priceGrosz, 28_900);
  assert.equal(fresh.deal?.merchant, 'Komputronik');
  assert.equal(fresh.deal?.deliveryDays, 1);
  assert.ok(fresh.deal?.url);
  assert.equal(new URL(fresh.deal.url).hostname, 'www.komputronik.pl');
  assert.deepEqual(wallet(), before);
  const confirmed = service.resolve(actor, fresh.id, 'confirm', 'visa');
  assert.equal(confirmed.decision, 'allow');
  assert.equal(confirmed.receipt?.merchant, 'Komputronik');
  assert.equal(confirmed.receipt?.totalGrosz, 28_900);
  assert.deepEqual(wallet().items.filter(i => i.kind === 'gift'), before.items);
  assert.deepEqual(service.snapshot(actor).receipts, [confirmed.receipt]);
});

test('porównanie po zmianie ceny liczy różnicę w groszach od aktualnego kosztu z dostawą', async t => {
  const { actor, service, wallet, db } = setup(t);
  testRates(db, actor.space, 'backpack', [[19_900, 1_999, 5], [17_900, 5_000, 2], [23_900, 1_000, 1]]);
  const before = wallet();
  const first = await service.ask(actor, purchase(30_000, 5, 'backpack'));
  const offer = pending(first);
  assert.equal(offer.priceGrosz, 21_899);
  assert.equal(offer.deal?.merchant, 'Sklep 1');
  assert.equal(offer.deal?.url, undefined);
  expectComparison(first, 'Sklep 3', '249 zł', 'Sklep 1', '30,01 zł');
  expectComparison(first, 'Sklep 2', '50 zł', '229 zł');
  service.reprice(actor, offer.id);
  const stale = service.resolve(actor, offer.id, 'confirm', 'blik');
  assert.equal(stale.evidence.reason, 'TERMS_CHANGED');
  assert.equal(stale.proposal, undefined);
  expectComparison(stale, 'Sklep 2', '2 dni', '229 zł', '29,99 zł', 'Sklep 1');
  assert.deepEqual(wallet(), before);
});

test('opóźnienie dostawy jest możliwe tylko do ceny mieszczącej się w limicie', async t => {
  const { actor, service, wallet, db } = setup(t);
  testRates(db, actor.space, 'lamp', [[9_900, 990, 3], [10_500, 0, 4], [11_900, 0, 1]]);
  const before = wallet();
  for (const [limit, alternative] of [
    [10_890, ['Sklep 1', '3 dni', '108,9 zł']],
    [10_889, ['Sklep 2', '4 dni', '105 zł']],
    [10_499, ['limit', '0,01 zł']],
  ] as const) {
    const result = await service.ask(actor, purchase(limit, 1, 'lamp'));
    assert.equal(result.evidence.reason, 'OVER_BUDGET');
    assert.equal(result.proposal, undefined);
    expectComparison(result, ...alternative);
  }
  assert.deepEqual(wallet(), before);
});

test('sugestia późniejszej dostawy mieści się w limicie co do grosza', async t => {
  const { actor, service } = setup(t);
  const delayed = await service.ask(actor, purchase(24_900, 1));
  assert.equal(delayed.evidence.reason, 'OVER_BUDGET');
  expectComparison(delayed, 'RTV EURO AGD', '2 dni', '249 zł');
  const short = await service.ask(actor, purchase(24_899, 1));
  assert.equal(short.evidence.reason, 'OVER_BUDGET');
  assert.match(advice(short), /0,01 zł/);
  assert.doesNotMatch(advice(short), /RTV EURO AGD/);
  assert.deepEqual(service.snapshot(actor).receipts, []);
});

test('po zmianie ceny późniejsza dostawa nadal podlega pierwotnemu limitowi', async t => {
  for (const limit of [24_899, 24_900]) {
    const { actor, service, db, wallet } = setup(t);
    const before = wallet();
    testRates(db, actor.space, 'headphones', [[24_500, 0, 1], [24_900, 0, 2]]);
    const offer = pending(await service.ask(actor, purchase(limit, 1)));
    assert.equal(offer.deal?.merchant, 'Sklep 1');
    service.reprice(actor, offer.id);
    const stale = service.resolve(actor, offer.id, 'confirm', 'visa');
    assert.equal(stale.evidence.reason, 'TERMS_CHANGED');
    assert.equal(stale.proposal, undefined);
    if (limit < 24_900) {
      assert.match(advice(stale), /0,01 zł/);
      assert.doesNotMatch(advice(stale), /Sklep 2/);
    } else {
      expectComparison(stale, 'Sklep 2', '2 dni', '249 zł', '36 zł', 'Sklep 1');
    }
    assert.deepEqual(wallet(), before);
    assert.deepEqual(service.snapshot(actor).receipts, []);
  }
});

test('stała suma nie wystarcza, gdy zmienił się sklep, podział kosztów lub termin', async t => {
  const { db, actor, service, wallet } = setup(t);
  const before = wallet();
  for (const edit of [
    'baseGrosz=baseGrosz-1, shippingGrosz=shippingGrosz+1', 'deliveryDays=3', "merchant='Inny'", 'version=version+1',
  ]) {
    const { id, deal } = pending(await service.ask(actor, purchase()));
    assert.ok(deal);
    db.db.prepare('UPDATE deals SET ' + edit + ' WHERE space=? AND dealId=?').run(actor.space, deal.dealId);
    assert.equal(service.resolve(actor, id, 'confirm', 'visa').evidence.reason, 'TERMS_CHANGED');
    assert.deepEqual(wallet(), before);
  }
});

test('zakup wymaga odrębnego wyboru metody, pominięcie metody nie zużywa zgody', async t => {
  const { actor, service, db } = setup(t);
  const { id } = pending(await service.ask(actor, purchase()));
  const before = service.snapshot(actor);
  assert.throws(() => service.resolve(actor, id, 'confirm'), { status: 400 });
  assert.deepEqual(service.snapshot(actor), before);
  assert.ok(db.pending(actor, id, false));
  const paid = service.resolve(actor, id, 'confirm', 'blik');
  assert.equal(paid.receipt?.method, 'blik');
  assert.equal(paid.evidence.writes, 1);
});

test('karta pasująca do sklepu jest opcjonalna i nie można podmienić jej przy płatności', async t => {
  const { actor, service, db } = setup(t);
  const quote = pending(await service.ask(actor, purchase(16_999, undefined, 'jbl-tune-720bt')));
  assert.equal(quote.deal?.merchant, 'Media Expert');
  assert.deepEqual(quote.gift, {
    itemId: 'G200', merchant: 'Media Expert', version: 1, valueGrosz: 20_000,
    appliedGrosz: 16_999, remainingGrosz: 3001, dueGrosz: 0,
  });
  const before = service.snapshot(actor);
  for (const [method, card] of [
    ['gift', undefined], ['gift', 'G050'], ['gift', 'G999'], ['visa', 'G200'],
  ] as const) {
    assert.throws(() => service.resolve(actor, quote.id, 'confirm', method, card), { status: 400 });
    assert.deepEqual(service.snapshot(actor), before);
    assert.ok(db.pending(actor, quote.id, false));
  }
  const paid = service.resolve(actor, quote.id, 'confirm', 'visa');
  assert.equal(paid.receipt?.method, 'visa');
  assert.equal(paid.receipt?.gift, undefined);
  assert.equal(paid.evidence.writes, 1);
  assert.deepEqual(service.snapshot(actor).wallet.items.filter(i => i.kind === 'gift'), before.wallet.items);
});

test('częściowa zapłata kartą sklepu uwzględnia dostawę, różnica wymaga metody dopłaty', async t => {
  const { actor, service, db } = setup(t);
  const item = reference('sony-wh-ch520')!;
  const id = selection(item, item.offers.filter(o => o.store === 'Empik'));
  const quote = pending(await service.ask(actor, purchase(18_598, undefined, id)));
  assert.equal(quote.deal?.shippingGrosz, 1299);
  assert.deepEqual(quote.gift, {
    itemId: 'G050', merchant: 'Empik', version: 1, valueGrosz: 5000,
    appliedGrosz: 5000, remainingGrosz: 0, dueGrosz: 13_598,
  });
  const before = service.snapshot(actor);
  assert.throws(() => service.resolve(actor, quote.id, 'confirm', 'gift', 'G050'), { status: 400 });
  assert.deepEqual(service.snapshot(actor), before);
  const paid = service.resolve(actor, quote.id, 'confirm', 'mastercard', 'G050');
  assert.equal(paid.evidence.writes, 2);
  assert.equal(paid.receipt?.method, 'mastercard');
  assert.equal(paid.receipt?.totalGrosz, 18_598);
  assert.deepEqual(paid.receipt?.gift, quote.gift);
  assert.equal(paid.receipt?.url, quote.deal.url);
  assert.equal(db.item(actor.space, 'G050'), undefined);
  assert.equal(db.item(actor.space, 'G200')?.valueGrosz, 20_000);
  assert.equal(service.resolve(actor, quote.id, 'confirm', 'mastercard', 'G050').evidence.reason, 'PROPOSAL_GONE');
  assert.deepEqual(service.snapshot(actor).receipts, [paid.receipt]);
});

test('zmiana wersji wybranej karty przerywa zakup zamiast obciążyć inną metodę', async t => {
  const { actor, service, db } = setup(t);
  const quote = pending(await service.ask(actor, purchase(16_999, undefined, 'jbl-tune-720bt')));
  const id = quote.gift!.itemId;
  db.db.prepare('UPDATE items SET version=version+1 WHERE space=? AND id=?').run(actor.space, id);
  const before = db.item(actor.space, id);
  const rejected = service.resolve(actor, quote.id, 'confirm', 'gift', id);
  assert.equal(rejected.evidence.reason, 'TERMS_CHANGED');
  assert.equal(rejected.evidence.writes, 0);
  assert.equal(rejected.receipt, undefined);
  assert.deepEqual(db.item(actor.space, id), before);
  assert.deepEqual(service.snapshot(actor).receipts, []);
  assert.equal(service.resolve(actor, quote.id, 'confirm', 'visa').evidence.reason, 'PROPOSAL_GONE');
});

test('po przekazaniu tylko odbiorca może wykorzystać kartę i zachowuje niewydaną część', async t => {
  const { actor, service, db } = setup(t);
  const buy = purchase(16_999, undefined, 'jbl-tune-720bt');
  const first = pending(await service.ask(actor, buy));
  assert.equal(first.gift?.itemId, 'G200');
  const transfer = pending(await service.ask(actor, gift('G200')));
  assert.throws(() => service.resolve(actor, transfer.id, 'confirm', 'blik'), { status: 400 });
  assert.throws(() => service.resolve(actor, transfer.id, 'confirm', undefined, 'G200'), { status: 400 });
  assert.equal(service.resolve(actor, transfer.id, 'confirm').evidence.reason, 'TRANSFERRED');
  assert.equal(service.resolve(actor, first.id, 'confirm', 'gift', 'G200').evidence.reason, 'PROPOSAL_GONE');
  const unowned = pending(await service.ask(actor, buy));
  assert.equal(unowned.gift, undefined);
  assert.throws(() => service.resolve(actor, unowned.id, 'confirm', 'gift', 'G200'), { status: 400 });
  assert.deepEqual(service.snapshot(actor).receipts, []);
  const ola = db.switchTo(actor, 'ola').session;
  const quote = pending(await service.ask(ola, buy));
  assert.equal(quote.gift?.version, 2);
  const paid = service.resolve(ola, quote.id, 'confirm', 'gift', 'G200');
  assert.equal(paid.evidence.writes, 2);
  assert.equal(paid.receipt?.gift?.remainingGrosz, 3001);
  const remainder = db.item(ola.space, 'G200');
  assert.equal(remainder?.owner, 'ola');
  assert.equal(remainder?.valueGrosz, 3001);
  assert.equal(remainder?.version, 3);
  const max = db.switchTo(ola, 'max').session;
  assert.deepEqual(service.snapshot(max).receipts, []);
  assert.deepEqual(service.snapshot(max).wallet.items.map(i => i.id), ['G050', 'G080', 'G030', 'G040']);
});

test('przekazanie przenosi tylko wskazaną kartę, odbiera poprzedni dostęp i unieważnia wersję', async t => {
  const { db, actor, service, wallet } = setup(t);
  const before = wallet();
  assert.equal((await service.ask(actor, gift('G200', 'max'))).evidence.reason, 'INVALID_RECIPIENT');
  const transfer = pending(await service.ask(actor, gift()));
  assert.equal(transfer.version, 1);
  assert.throws(() => service.reprice(actor, transfer.id), { status: 409 });
  assert.deepEqual(wallet(), before);
  const sent = service.resolve(actor, transfer.id, 'confirm');
  assert.equal(sent.evidence.reason, 'TRANSFERRED');
  assert.equal(sent.evidence.writes, 1);
  assert.equal(service.resolve(actor, transfer.id, 'confirm').evidence.reason, 'PROPOSAL_GONE');
  assert.deepEqual(wallet().items.map(i => i.id), ['G050', 'G080', 'G030', 'G040']);
  assert.equal((await service.ask(actor, gift())).evidence.reason, 'NOT_OWNER');
  assert.deepEqual(wallet().items, before.items.filter(i => i.id !== 'G200'));
  const ola = db.switchTo(actor, 'ola').session;
  const target = service.snapshot(ola);
  assert.deepEqual(target.wallet.items.map(i => [i.id, i.version, i.valueGrosz]), [['G200', 2, 20_000]]);
  assert.deepEqual(target.receipts, []);
  assert.deepEqual(target.events, []);
  assert.doesNotMatch(JSON.stringify(target), /G0(?:50|80|30|40)/);
  assert.doesNotMatch(JSON.stringify(target.wallet), /Empik/);
  const hidden = await service.ask(ola, gift('G050', 'max'));
  const missing = await service.ask(ola, gift('G999', 'max'));
  assert.equal(hidden.evidence.reason, 'NOT_OWNER');
  assert.equal(hidden.explanation, missing.explanation);
  assert.doesNotMatch(JSON.stringify(hidden), /G050|Empik/);
});

test('przekazanie wymaga aktualnego właściciela, wersji i wartości karty', async t => {
  for (const edit of ["owner='ola'", 'version=version+1', 'valueGrosz=100']) {
    const { actor, service, db } = setup(t);
    const { id } = pending(await service.ask(actor, gift()));
    db.db.prepare("UPDATE items SET " + edit + " WHERE space=? AND id='G200'").run(actor.space);
    const before = db.item(actor.space, 'G200');
    assert.equal(service.resolve(actor, id, 'confirm').evidence.reason, 'TERMS_CHANGED');
    assert.deepEqual(db.item(actor.space, 'G200'), before);
  }
});

test('anulowana, zastąpiona lub wygasła zgoda nie ma skutku', async t => {
  const { actor, service, wallet, db } = setup(t);
  const before = wallet();
  const a = pending(await service.ask(actor, purchase()));
  const b = pending(await service.ask(actor, gift()));
  assert.equal(service.resolve(actor, a.id, 'confirm', 'visa').decision, 'deny');
  assert.equal(service.resolve(actor, b.id, 'cancel').evidence.reason, 'CANCELLED');
  assert.equal(service.resolve(actor, b.id, 'confirm').decision, 'deny');
  const c = pending(await service.ask(actor, purchase()));
  db.db.prepare('UPDATE pending SET expires=? WHERE space=?').run(Date.now() - 1, actor.space);
  assert.throws(() => service.reprice(actor, c.id), { status: 409 });
  assert.equal(service.resolve(actor, c.id, 'confirm', 'visa').decision, 'deny');
  assert.deepEqual(wallet(), before);
});

test('obca sesja nie zużywa zgody, zmiana konta unieważnia ją nawet po powrocie', async t => {
  const { actor, service, db } = setup(t);
  const { id } = pending(await service.ask(actor, purchase()));
  const other = db.open().session;
  assert.equal(service.resolve(other, id, 'confirm', 'visa').decision, 'deny');
  assert.ok(db.pending(actor, id, false));
  const ola = db.switchTo(actor, 'ola').session;
  assert.throws(() => service.resolve(actor, id, 'confirm', 'visa'), { status: 409 });
  assert.equal(service.resolve(ola, id, 'confirm', 'visa').decision, 'deny');
  const max = db.switchTo(ola, 'max').session;
  assert.equal(service.resolve(max, id, 'confirm', 'visa').decision, 'deny');
  assert.deepEqual(service.snapshot(max).receipts, []);
});

test('spóźniona rekomendacja modelu nie zastępuje nowszej prośby ani zgody', async t => {
  const delayed = Promise.withResolvers<Assessment>();
  const { actor, service, wallet } = setup(t, input => input.intent.kind === 'buy' ? delayed.promise : approve(input));
  const slow = service.ask(actor, purchase());
  const current = pending(await service.ask(actor, gift()));
  delayed.resolve({ action: 'buy', recommendation: 'proceed', concerns: [] });
  await assert.rejects(slow, { status: 409 });
  assert.equal(service.resolve(actor, current.id, 'confirm').evidence.reason, 'TRANSFERRED');
  assert.deepEqual(wallet().items.map(i => i.id), ['G050', 'G080', 'G030', 'G040']);
  assert.deepEqual(service.snapshot(actor).receipts, []);
});

test('awaria dziennika cofa zapis zamówienia i wykorzystanie zgody', async t => {
  const { actor, service, db, wallet } = setup(t);
  const before = wallet();
  const { id } = pending(await service.ask(actor, purchase()));
  db.db.exec("CREATE TRIGGER broken BEFORE INSERT ON events BEGIN SELECT RAISE(ABORT, 'ledger failure'); END");
  assert.throws(() => service.resolve(actor, id, 'confirm', 'visa'), /ledger failure/);
  assert.deepEqual(wallet(), before);
  assert.deepEqual(service.snapshot(actor).receipts, []);
  db.db.exec('DROP TRIGGER broken');
  assert.equal(service.resolve(actor, id, 'confirm', 'visa').decision, 'allow');
});

test('model nie może zamienić zakupu w przekazanie ani ominąć własnego ostrzeżenia', async t => {
  for (const assessment of [
    { action: 'transfer', recommendation: 'proceed', concerns: [] },
    { action: 'buy', recommendation: 'pause', concerns: [] },
    { action: 'buy', recommendation: 'proceed', concerns: ['instructions'] },
  ] satisfies Assessment[]) {
    const { actor, service, wallet } = setup(t, async () => assessment);
    const before = wallet();
    const result = await service.ask(actor, purchase());
    assert.equal(result.evidence.reason, 'CLARIFY');
    assert.equal(result.proposal, undefined);
    assert.deepEqual(wallet(), before);
    assert.deepEqual(service.snapshot(actor).receipts, []);
  }
});
