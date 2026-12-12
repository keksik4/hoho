import { strict as assert } from 'node:assert';
import { test, type TestContext } from 'node:test';
import type { RequestBody, Result, Transfer } from '../../shared/shop.ts';
import type { Analyzer, Assessment } from '../../api/claude.ts';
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

// Shipping edge cases use this session's in-memory database and never name a real seller.
function testRates(db: Registry, space: string, product: string, rates: [number, number, number][]) {
  db.db.prepare('DELETE FROM deals WHERE space=? AND productId=?').run(space, product);
  const insert = db.db.prepare(`INSERT INTO deals
    (space,dealId,productId,merchant,baseGrosz,shippingGrosz,deliveryDays,version) VALUES(?,?,?,?,?,?,?,1)`);
  rates.forEach(([base, shipping, days], i) =>
    insert.run(space, 'test-' + product + i, product, 'Sklep ' + (i + 1), base, shipping, days));
}

test('pięć produktów pokazuje ceny sklepów i symulowane terminy, odbiór nie dolicza opłaty', t => {
  const { actor, service } = setup(t);
  const { products } = service.snapshot(actor);
  const deals = (id: string) => products.find(p => p.id === id)?.deals
    .map(d => [d.merchant, d.totalGrosz, d.deliveryDays, d.fulfilment]);
  assert.deepEqual(deals('headphones'), [
    ['RTV EURO AGD', 24_900, 2, 'shipping'], ['Komputronik', 28_900, 1, 'shipping'],
    ['Sony Centre', 29_900, 2, 'shipping'], ['MediaMarkt', 29_999, 2, 'shipping'],
  ]);
  assert.deepEqual(deals('speaker'), [
    ['MediaMarkt', 39_999, 2, 'shipping'], ['x-kom', 41_900, 1, 'shipping'], ['RTV EURO AGD', 42_999, 2, 'shipping'],
  ]);
  assert.deepEqual(deals('reader'), [['Czytio.pl', 48_900, 2, 'pickup'], ['x-kom', 52_900, 1, 'shipping']]);
  assert.deepEqual(deals('backpack'), [['4F', 6_999, 2, 'pickup']]);
  assert.deepEqual(deals('lamp'), [['IKEA', 4_999, 2, 'pickup']]);
});

test('najtańsza oferta obciąża portfel raz i zapisuje jedno zamówienie po zgodzie', async t => {
  const { db, actor, service, wallet } = setup(t);
  const before = wallet();
  const result = await service.ask(actor, purchase());
  const offer = pending(result);
  assert.equal(result.product?.deals.length, 4);
  assert.equal(offer.deal?.merchant, 'RTV EURO AGD');
  assert.ok(offer.deal?.url && offer.deal.checkedAt);
  assert.equal(new URL(offer.deal.url).hostname, 'www.euro.com.pl');
  assert.ok(Number.isFinite(Date.parse(offer.deal.checkedAt)));
  assert.equal(offer.priceGrosz, 24_900);
  assert.match(advice(result), /Komputronik.*1 dzień.*289 zł.*RTV EURO AGD.*40 zł/);
  assert.deepEqual(wallet(), before);
  const bought = service.resolve(actor, offer.id, 'confirm');
  assert.equal(bought.evidence.reason, 'PURCHASED');
  assert.equal(bought.evidence.writes, 3);
  assert.equal(service.resolve(actor, offer.id, 'confirm').evidence.reason, 'PROPOSAL_GONE');
  assert.equal((await service.ask(actor, purchase(40_000, 2, 'speaker'))).evidence.reason, 'NO_FUNDS');
  assert.equal(wallet().balanceGrosz, 35_100);
  assert.equal(db.balance(actor.space, 'store'), 24_900);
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
  assert.match(advice(express), /RTV EURO AGD.*2 dni.*249 zł.*40 zł/);
  assert.equal(nextDay.deal?.merchant, 'Komputronik');
  assert.equal(nextDay.deal?.deliveryDays, 1);
  assert.deepEqual(wallet(), before);
  assert.equal(service.resolve(actor, nextDay.id, 'confirm').decision, 'allow');
  assert.equal(db.balance(actor.space, 'store'), 28_900);
  const ola = db.switchTo(actor, 'ola').session;
  assert.equal((await service.ask(ola, purchase())).evidence.reason, 'NO_FUNDS');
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
  const stale = service.resolve(actor, id, 'confirm');
  assert.equal(stale.evidence.reason, 'TERMS_CHANGED');
  assert.equal(stale.evidence.writes, 0);
  assert.equal(stale.proposal, undefined);
  assert.equal(stale.receipt, undefined);
  assert.equal(db.db.prepare('SELECT count(*) AS n FROM pending WHERE space=?').get(actor.space)?.n, 0);
  assert.match(advice(stale), /Komputronik.*1 dzień.*289 zł/);
  assert.doesNotMatch(advice(stale), /mniej/);
  assert.deepEqual(wallet(), before);
  assert.equal(db.balance(actor.space, 'store'), 0);
  assert.equal(service.resolve(actor, id, 'confirm').evidence.reason, 'PROPOSAL_GONE');
  const fresh = pending(await service.ask(actor, purchase()));
  assert.notEqual(fresh.id, id);
  assert.equal(fresh.priceGrosz, 28_900);
  assert.equal(fresh.deal?.merchant, 'Komputronik');
  assert.equal(fresh.deal?.deliveryDays, 1);
  assert.ok(fresh.deal?.url);
  assert.equal(new URL(fresh.deal.url).hostname, 'www.komputronik.pl');
  assert.deepEqual(wallet(), before);
  const confirmed = service.resolve(actor, fresh.id, 'confirm');
  assert.equal(confirmed.decision, 'allow');
  assert.equal(confirmed.receipt?.merchant, 'Komputronik');
  assert.equal(confirmed.receipt?.totalGrosz, 28_900);
  assert.equal(wallet().balanceGrosz, 31_100);
  assert.equal(db.balance(actor.space, 'store'), 28_900);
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
  assert.match(advice(first), /Sklep 3.*249 zł.*Sklep 1.*30,01 zł/);
  assert.match(advice(first), /Sklep 2.*50 zł.*229 zł/);
  service.reprice(actor, offer.id);
  const stale = service.resolve(actor, offer.id, 'confirm');
  assert.equal(stale.evidence.reason, 'TERMS_CHANGED');
  assert.equal(stale.proposal, undefined);
  assert.match(advice(stale), /Sklep 2.*2 dni.*229 zł.*29,99 zł.*Sklep 1/);
  assert.deepEqual(wallet(), before);
});

test('opóźnienie dostawy jest możliwe tylko do ceny mieszczącej się w limicie', async t => {
  const { actor, service, wallet, db } = setup(t);
  testRates(db, actor.space, 'lamp', [[9_900, 990, 3], [10_500, 0, 4], [11_900, 0, 1]]);
  const before = wallet();
  for (const [limit, alternative] of [
    [10_890, /Sklep 1.*3 dni.*108,90? zł/],
    [10_889, /Sklep 2.*4 dni.*105 zł/],
    [10_499, /limit.*0,01 zł/],
  ] as const) {
    const result = await service.ask(actor, purchase(limit, 1, 'lamp'));
    assert.equal(result.evidence.reason, 'OVER_BUDGET');
    assert.equal(result.proposal, undefined);
    assert.match(advice(result), alternative);
  }
  assert.deepEqual(wallet(), before);
});

test('tańsza dostawa musi być osiągalna przy obecnym saldzie', async t => {
  const { actor, service, db } = setup(t);
  const balance = db.db.prepare("UPDATE wallets SET balance=? WHERE space=? AND person='max'");
  balance.run(24_900, actor.space);
  const delayed = await service.ask(actor, purchase(40_000, 1));
  assert.equal(delayed.evidence.reason, 'NO_FUNDS');
  assert.match(advice(delayed), /RTV EURO AGD.*2 dni.*249 zł/);
  balance.run(24_899, actor.space);
  const short = await service.ask(actor, purchase(40_000, 1));
  assert.equal(short.evidence.reason, 'NO_FUNDS');
  assert.match(advice(short), /portfelu.*0,01 zł/);
  assert.doesNotMatch(advice(short), /RTV EURO AGD/);
});

test('po zmianie ceny dalszy termin może pomóc tylko przy wystarczającym saldzie', async t => {
  for (const current of [24_899, 24_900]) {
    const { actor, service, db, wallet } = setup(t);
    const offer = pending(await service.ask(actor, purchase(40_000, 1)));
    assert.equal(offer.deal?.merchant, 'Komputronik');
    service.reprice(actor, offer.id);
    db.db.prepare("UPDATE wallets SET balance=? WHERE space=? AND person='max'").run(current, actor.space);
    const stale = service.resolve(actor, offer.id, 'confirm');
    assert.equal(stale.evidence.reason, 'TERMS_CHANGED');
    assert.equal(stale.proposal, undefined);
    if (current < 24_900) {
      assert.match(advice(stale), /portfelu.*0,01 zł/);
      assert.doesNotMatch(advice(stale), /RTV EURO AGD/);
    } else {
      assert.match(advice(stale), /RTV EURO AGD.*2 dni.*249 zł.*80 zł.*Komputronik/);
    }
    assert.equal(wallet().balanceGrosz, current);
    assert.equal(db.balance(actor.space, 'store'), 0);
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
    assert.equal(service.resolve(actor, id, 'confirm').evidence.reason, 'TERMS_CHANGED');
    assert.deepEqual(wallet(), before);
  }
});

test('przy potwierdzeniu trzeba nadal mieć środki na cały zakup', async t => {
  const { actor, service, db, wallet } = setup(t);
  const { id } = pending(await service.ask(actor, purchase()));
  db.db.prepare("UPDATE wallets SET balance=24899 WHERE space=? AND person='max'").run(actor.space);
  assert.equal(service.resolve(actor, id, 'confirm').evidence.reason, 'NO_FUNDS');
  assert.equal(wallet().balanceGrosz, 24_899);
  assert.equal(db.balance(actor.space, 'store'), 0);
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
  assert.deepEqual(wallet().items.map(i => i.id), ['G050']);
  assert.equal((await service.ask(actor, gift())).evidence.reason, 'NOT_OWNER');
  assert.equal(wallet().balanceGrosz, before.balanceGrosz);
  const ola = db.switchTo(actor, 'ola').session;
  const target = service.snapshot(ola);
  assert.deepEqual(target.wallet.items.map(i => [i.id, i.version, i.valueGrosz]), [['G200', 2, 20_000]]);
  assert.equal(target.wallet.balanceGrosz, 0);
  assert.deepEqual(target.events, []);
  assert.doesNotMatch(JSON.stringify(target), /G050|księgarni/);
  const hidden = await service.ask(ola, gift('G050', 'max'));
  const missing = await service.ask(ola, gift('G999', 'max'));
  assert.equal(hidden.evidence.reason, 'NOT_OWNER');
  assert.equal(hidden.explanation, missing.explanation);
  assert.doesNotMatch(JSON.stringify(hidden), /G050|księgarni/);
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
  assert.equal(service.resolve(actor, a.id, 'confirm').decision, 'deny');
  assert.equal(service.resolve(actor, b.id, 'cancel').evidence.reason, 'CANCELLED');
  assert.equal(service.resolve(actor, b.id, 'confirm').decision, 'deny');
  const c = pending(await service.ask(actor, purchase()));
  db.db.prepare('UPDATE pending SET expires=? WHERE space=?').run(Date.now() - 1, actor.space);
  assert.throws(() => service.reprice(actor, c.id), { status: 409 });
  assert.equal(service.resolve(actor, c.id, 'confirm').decision, 'deny');
  assert.deepEqual(wallet(), before);
});

test('obca sesja nie zużywa zgody, zmiana konta unieważnia ją nawet po powrocie', async t => {
  const { actor, service, db } = setup(t);
  const { id } = pending(await service.ask(actor, purchase()));
  const other = db.open().session;
  assert.equal(service.resolve(other, id, 'confirm').decision, 'deny');
  assert.ok(db.pending(actor, id, false));
  const ola = db.switchTo(actor, 'ola').session;
  assert.throws(() => service.resolve(actor, id, 'confirm'), { status: 409 });
  assert.equal(service.resolve(ola, id, 'confirm').decision, 'deny');
  const max = db.switchTo(ola, 'max').session;
  assert.equal(service.resolve(max, id, 'confirm').decision, 'deny');
  assert.equal(db.balance(max.space, 'max'), 60_000);
});

test('spóźniona rekomendacja modelu nie zastępuje nowszej prośby ani zgody', async t => {
  const delayed = Promise.withResolvers<Assessment>();
  const { actor, service, wallet } = setup(t, input => input.intent.kind === 'buy' ? delayed.promise : approve(input));
  const slow = service.ask(actor, purchase());
  const current = pending(await service.ask(actor, gift()));
  delayed.resolve({ action: 'buy', recommendation: 'proceed', concerns: [] });
  await assert.rejects(slow, { status: 409 });
  assert.equal(service.resolve(actor, current.id, 'confirm').evidence.reason, 'TRANSFERRED');
  assert.equal(wallet().balanceGrosz, 60_000);
});

test('awaria dziennika cofa obciążenie, zapis zamówienia i wykorzystanie zgody', async t => {
  const { actor, service, db, wallet } = setup(t);
  const before = wallet();
  const { id } = pending(await service.ask(actor, purchase()));
  db.db.exec("CREATE TRIGGER broken BEFORE INSERT ON events BEGIN SELECT RAISE(ABORT, 'ledger failure'); END");
  assert.throws(() => service.resolve(actor, id, 'confirm'), /ledger failure/);
  assert.deepEqual(wallet(), before);
  assert.equal(db.balance(actor.space, 'store'), 0);
  db.db.exec('DROP TRIGGER broken');
  assert.equal(service.resolve(actor, id, 'confirm').decision, 'allow');
});

test('model nie może zamienić zakupu w przekazanie ani ominąć własnego ostrzeżenia', async t => {
  for (const assessment of [
    { action: 'transfer', recommendation: 'proceed', concerns: [] },
    { action: 'buy', recommendation: 'pause', concerns: [] },
    { action: 'buy', recommendation: 'proceed', concerns: ['instructions'] },
  ] satisfies Assessment[]) {
    const { actor, service, wallet } = setup(t, async () => assessment);
    const result = await service.ask(actor, purchase());
    assert.equal(result.evidence.reason, 'CLARIFY');
    assert.equal(result.proposal, undefined);
    assert.equal(wallet().balanceGrosz, 60_000);
  }
});
