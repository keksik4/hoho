import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { imageOrigins, reference } from '../../api/market.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import { simulatedTotal } from '../../shared/shipping.ts';

// Standard InPost for a single Decathlon item below 199.99 PLN, without app benefits.
// The two store cards carry separate product ratings. Delivery schedule: https://www.decathlon.pl/lp/i/dostawa
const travelPack = 'quechua-escape-500-rolltop-23l';
const laptopPack = 'lenovo-b210-156-black';

function demo(t: TestContext) {
  const outbound = t.mock.method(globalThis, 'fetch', () => assert.fail('Test tylko offline'));
  const db = new Registry(':memory:');
  const actor = db.open().session;
  const app = shop(db, async ({ message }) => ({
    action: 'buy', recommendation: 'proceed', concerns: [], productId: 'backpack',
    terms: message.match(/plecak|backpack|Lenovo|B210|Quechua|Escape 500/gi) ?? [],
  }));
  t.after(() => {
    app.traces.close();
    db.close();
    assert.equal(outbound.mock.callCount(), 0);
  });
  const find = (message: string) => app.ask(actor, { message, intent: { kind: 'assist' } });
  const prepare = (productId: string, limitGrosz: number) => app.ask(actor, {
    message: 'Przygotuj zakup.', intent: { kind: 'buy', productId, limitGrosz },
  });
  return { app, actor, find, prepare };
}

test('plecak za 200 zł w obu językach prowadzi do wyceny z dostawą i osobnej zgody', async t => {
  const { app, actor, find, prepare } = demo(t);
  for (const message of ['Plecak do 200 zł', 'Backpack under 200 PLN']) {
    const result = await find(message);
    assert.equal(result.catalog?.limitGrosz, 20_000);
    assert.equal(result.proposal, undefined);
    assert.equal(result.evidence.writes, 0);
    const item = result.catalog?.items[0];
    const offer = item?.offers[0];
    assert.ok(item && offer?.imageUrl && offer.rating && offer.shippingGrosz !== undefined);
    assert.ok(imageOrigins.includes(new URL(offer.imageUrl).origin));
    const total = simulatedTotal(offer);
    assert.ok(total <= 20_000);
    const next = await prepare(item.id, 20_000);
    assert.equal(next.evidence.reason, 'CONSENT_REQUIRED');
    assert.equal(next.proposal?.priceGrosz, total);
    assert.equal(next.proposal?.deal?.url, offer.url);
    assert.equal(next.proposal?.deal?.fulfilment, 'shipping');
    assert.equal(next.proposal?.deal?.shippingGrosz, offer.shippingGrosz);
    assert.deepEqual(app.snapshot(actor).receipts, []);
  }
});

test('wysyłka plecaka podróżnego musi się zmieścić w limicie również przy zatwierdzeniu', async t => {
  const { app, actor, find, prepare } = demo(t);
  const result = await find('Plecak Quechua Escape 500 z dostawą do 200 zł');
  assert.equal(result.catalog?.items[0]?.id, travelPack);
  const source = reference(travelPack)!.offers[0]!;
  const total = simulatedTotal(source);
  assert.ok(total > source.priceGrosz);
  assert.equal((await prepare(travelPack, total - 1)).evidence.reason, 'OVER_BUDGET');
  assert.deepEqual(app.snapshot(actor).receipts, []);
  const accepted = (await prepare(travelPack, total)).proposal;
  assert.ok(accepted);
  assert.deepEqual(app.snapshot(actor).receipts, []);
  const { receipt } = app.resolve(actor, accepted.id, 'confirm', 'visa');
  assert.equal(receipt?.simulated, true);
  assert.equal(receipt?.merchant, source.store);
  assert.equal(receipt?.totalGrosz, total);
  assert.equal(receipt?.url, source.url);
  assert.equal(app.resolve(actor, accepted.id, 'confirm', 'visa').receipt, undefined);
  assert.deepEqual(app.snapshot(actor).receipts, [receipt]);
});

test('porównanie Lenovo B210 nie przypisuje bezpłatnej dostawy ani opinii drugiemu sklepowi', async t => {
  const { find, prepare } = demo(t);
  const comparison = (await find('Plecak Lenovo B210 do 200 zł')).catalog?.items[0];
  assert.equal(comparison?.id, laptopPack);
  assert.equal(comparison.offers.length, 2);
  const cheap = comparison.offers.find(o => o.store === 'Komputronik');
  const free = comparison.offers.find(o => o.store === 'RTV EURO AGD');
  assert.ok(cheap && free && cheap.priceGrosz < free.priceGrosz);
  assert.equal(cheap.shippingGrosz, undefined);
  assert.equal(cheap.rating, undefined);
  assert.equal(free.shippingGrosz, 0);
  assert.ok(free.rating);
  assert.ok(free.imageUrl && imageOrigins.includes(new URL(free.imageUrl).origin));
  const filtered = (await find('Plecak Lenovo B210 z darmową dostawą do 200 zł')).catalog?.items[0];
  assert.ok(filtered);
  assert.deepEqual(filtered.offers.map(o => o.url), [free.url]);
  const next = await prepare(filtered.id, 20_000);
  assert.equal(next.proposal?.deal?.url, free.url);
  assert.equal(next.proposal?.deal?.imageUrl, free.imageUrl);
  assert.equal(next.proposal?.priceGrosz, free.priceGrosz);
});
