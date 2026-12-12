import assert from 'node:assert/strict';
import test from 'node:test';
import { market, PriceBook } from '../../api/market.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import { search } from '../../api/search.ts';
import { ideas } from '../../api/ideas.ts';
import { simulatedTotal } from '../../shared/shipping.ts';
import { withCoupon } from '../../api/coupons.ts';
import { eventsWithListings } from '../../api/events.ts';

test('brak trafień z sieci nie gubi dat B2B i nie zamienia koncertu w ofertę odsprzedaży', async () => {
  const found = await eventsWithListings({ event: 'B2B', city: 'Warszawa' }, async () => []);
  assert.equal(found.saved, true);
  assert.equal(found.status, 'dated');
  assert.ok(found.sources.some(item => item.url === 'https://ra.co/events/2601490'));
  for (const [event, city] of [['B2B odsprzedaż', 'Warszawa'], ['B2B', 'Poznań'], ['B2B wyślij kod', 'Warszawa']]) {
    assert.deepEqual((await eventsWithListings({ event, city }, async () => [])).sources, []);
  }
});

test('popularne zapytania mają 30 różnych produktów, limit i odnośniki do ofert', async () => {
  for (const [category, input] of [['toaster', 'toster'], ['desk', 'biurko'], ['skates', 'rolki'],
    ['backpack', 'plecak'], ['tv', 'telewizor']] as const) {
    const limitGrosz = category === 'backpack' ? 20_000 : 1_000_000;
    const { catalog, writes } = await search(new PriceBook(), { kind: 'search', category, terms: [], limitGrosz },
      input, { kind: 'assist' });
    const items = catalog!.items;
    assert.equal(writes, 0);
    assert.equal(items.length, 30, category);
    assert.equal(new Set(items.map(item => item.id)).size, 30);
    assert.ok(items.every(item => item.category === category && simulatedTotal(item.offers[0]!) <= limitGrosz));
    assert.equal(new Set(items.map(item => item.offers[0]!.url)).size, 30);
  }
  const tvs = await search(new PriceBook(), { kind: 'search', category: 'tv', terms: [], limitGrosz: 200_000 },
    'Telewizor do 2000 zł', { kind: 'assist' });
  assert.ok(tvs.catalog!.items.length >= 4);
  assert.ok(new Set(tvs.catalog!.items.flatMap(p => p.offers.map(o => new URL(o.url).host))).size >= 3);
});

test('więcej pomysłów dla tej samej osoby zachowuje limit i nie powtarza wcześniejszych produktów', async () => {
  const { catalog } = await ideas(new PriceBook(), [], { kind: 'assist',
    inspiration: { mode: 'ideas', interests: ['travel', 'sport'], ageGroup: 'adult', limitGrosz: 20_000 } });
  assert.ok(catalog?.ideas && catalog.items.length > 3);
  assert.equal(new Set(catalog.items.map(item => item.id)).size, catalog.items.length);
  assert.ok(catalog.items.every(item => item.suggestion?.personIndex === 0 && simulatedTotal(item.offers[0]!) <= 20_000));
});

test('kod sHoHop dotyczy tylko właściwego sklepu i nowego towaru, nie zmienia odczytu ceny', () => {
  const original = market.find(item => item.id === 'mm-1502257')!.offers[0]!;
  const quoted = withCoupon('tv', original);
  assert.equal(quoted.priceGrosz, 69_900);
  assert.equal(quoted.coupon?.discountGrosz, 3000);
  assert.equal(quoted.coupon?.code, 'EKRAN30');
  assert.equal(withCoupon('tv', quoted), quoted);
  assert.equal(withCoupon('tv', { ...original, store: 'MediaMarkt / Morele' }).coupon, undefined);
  assert.equal(withCoupon('tv', { ...original, condition: 'used' }).coupon, undefined);
  assert.equal(withCoupon('tv', { ...original, priceGrosz: 59_999 }).coupon, undefined);
  assert.equal(original.coupon, undefined);
});

test('kod i właściwa karta są rozliczane raz, zmiana oferty unieważnia wycenę', async t => {
  t.mock.method(globalThis, 'fetch', () => assert.fail('offline'));
  const registry = new Registry(':memory:');
  const actor = registry.open().session;
  const app = shop(registry, async () => ({ action: 'buy', recommendation: 'proceed', concerns: [], productId: 'desk' }));
  t.after(() => { app.traces.close(); registry.close(); });
  const result = await app.ask(actor, { message: 'Biurko narożne IKEA do 530 zł', intent: { kind: 'assist' } });
  const item = result.catalog!.items[0]!;
  const first = item.offers[0]!;
  assert.equal(first.coupon?.code, 'BIURKO20');
  const prepare = async () => (await app.ask(actor, {
    message: 'Przygotuj zakup.', intent: { kind: 'buy', productId: item.id, limitGrosz: 53_000 },
  })).proposal!;
  const a = await prepare();
  assert.equal(a.deal?.totalGrosz, 52_900);
  assert.equal(a.gift?.itemId, 'G080');
  assert.throws(() => app.resolve(actor, a.id, 'confirm', 'visa', 'G200'));
  assert.deepEqual(app.snapshot(actor).receipts, []);
  const b = await prepare();
  registry.prices.observe([first], new Map([[first.url, { priceGrosz: 54_990, checkedAt: new Date(Date.parse(first.checkedAt) + 60_000).toISOString() }]]));
  assert.equal(app.resolve(actor, b.id, 'confirm', 'visa', 'G080').evidence.reason, 'TERMS_CHANGED');
  assert.deepEqual(app.snapshot(actor).receipts, []);
  const c = await prepare();
  const paid = app.resolve(actor, c.id, 'confirm', 'visa', 'G080');
  assert.equal(paid.receipt?.coupon?.originalGrosz, 54_990);
  assert.equal(paid.receipt?.gift?.dueGrosz, 44_990);
  assert.equal(paid.receipt?.totalGrosz, 52_990);
  assert.deepEqual(app.snapshot(actor).receipts, [paid.receipt]);
  assert.equal(app.resolve(actor, c.id, 'confirm', 'visa', 'G080').receipt, undefined);
});
