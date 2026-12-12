import { strict as assert } from 'node:assert';
import test from 'node:test';
import { market, PriceBook, reference, type Category } from '../../api/market.ts';
import { rankForProfile } from '../../api/productFit.ts';
import type { Refresh } from '../../api/public-prices.ts';
import { enrichMatch } from '../../api/recommendation.ts';
import { search } from '../../api/search.ts';
import { simulatedTotal } from '../../shared/shipping.ts';
import type { CatalogOffer, GiftInterest, Inspiration } from '../../shared/shop.ts';

type Options = {
  category?: Category;
  limit?: number;
  profile?: Partial<Inspiration>;
  stores?: string[];
  terms?: string[];
  refresh?: Refresh;
};

async function find(message: string, interest?: GiftInterest, options: Options = {}) {
  const { category = 'headphones', limit, profile, stores, refresh } = options;
  const prices = new PriceBook();
  const result = await search(prices, {
    kind: 'search', category, terms: options.terms ?? [], ...(limit ? { limitGrosz: limit } : {}),
  }, message, {
    kind: 'assist', stores, ...(interest ? { inspiration: {
      mode: 'product', interests: [interest], limitGrosz: 40_000, ageGroup: 'adult', ...profile,
    } } : {}),
  }, refresh);
  assert.equal(result.writes, 0);
  assert.equal(result.proposal, undefined);
  const enriched = enrichMatch(result, prices, [], false);
  const catalog = enriched.catalog!;
  for (const item of catalog.items) {
    if (!item.suggestion) continue;
    assert.equal(item.suggestion.personIndex, 0);
    assert.ok(item.offers[0]!.shippingGrosz !== undefined);
    assert.ok(simulatedTotal(item.offers[0]!) <= catalog.limitGrosz!);
  }
  return { ...enriched, ...catalog, first: catalog.items[0] };
}

test('skate size, wheels and series are different constraints, including decimal sizes', async () => {
  const category = 'skates';
  const all = await find('Rolki', undefined, { category, terms: ['Rolki'] });
  assert.ok(all.total >= 30);
  const exact = await find('Rolki K2 Fit 90 rozmiar 43,5', undefined, { category, terms: ['K2', 'Fit 90'] });
  assert.equal(exact.total, 1);
  assert.match(exact.first!.title, /F\.I\.T 90/);
  for (const request of ['K2 Fit 90 rozmiar 43', 'K2 Fit 90 kółka 90 mm', 'Rolki do drukarki', 'Łożyska do rolek']) {
    assert.equal((await find(request, undefined, { category })).total, 0, request);
  }
  const kids = await find('Rolki dziecięce rozmiar 33', 'sport', { category, profile: { ageGroup: 'child', limitGrosz: 100_000 } });
  assert.ok(kids.total >= 2);
  assert.ok(kids.items.every(i => i.features.includes('Dla dzieci') && i.features.some(f => f.includes('29-34'))));
  assert.match(kids.first!.suggestion!.reason, /regulowany rozmiar/);
});

test('skate recommendations include the published courier rate before applying a spending limit', async () => {
  const category = 'skates';
  const message = 'Rolki męskie ATTABO Cyclone Alu 80 mm';
  const exact = await find(message, 'sport', { category, limit: 12_998 });
  assert.equal(exact.total, 1);
  assert.match(exact.first!.suggestion!.reason, /szyną/);
  assert.equal(simulatedTotal(exact.first!.offers[0]!), 12_998);
  assert.equal((await find(message, 'sport', { category, limit: 12_997 })).total, 0);
});

test('preferences distinguish four uses for the same product using published attributes', async () => {
  const cases: [GiftInterest, RegExp, RegExp][] = [
    ['travel', /WH-CH720N/, /35 h z ANC/],
    ['music', /Tune 730BT/, /JBL Pure Bass/],
    ['gaming', /Kraken V4 X/, /mikrofon.+7\.1/],
    ['sport', /Sport X20/, /bez kabla/],
  ];
  const standard = await find('Słuchawki', undefined, { limit: 40_000 });
  for (const [interest, model, why] of cases) {
    const result = await find('Słuchawki', interest);
    assert.match(result.first!.title, model);
    assert.match(result.first!.suggestion!.reason, why);
    assert.doesNotMatch(result.explanation, /najtani|wodoodpor|opóźnie/i);
    assert.deepEqual(result.sources, standard.sources);
    const junior = market.filter(p => p.category === 'headphones' && /junior|dzieci/i.test(p.title) &&
      p.offers.some(o => o.condition === 'new' && simulatedTotal(o) <= 40_000));
    assert.ok(junior.length > 0);
    assert.equal(result.total, standard.total - junior.length);
    assert.ok(result.items.every(item => !junior.some(p => p.id === item.id)));
    assert.ok(standard.first!.offers[0]!.priceGrosz < result.first!.offers[0]!.priceGrosz);
  }
  const again = await find('Słuchawki', undefined, { limit: 40_000 });
  assert.deepEqual(again.items.map(i => i.id), standard.items.map(i => i.id));
  assert.ok(again.items.every(i => !i.suggestion));
});

test('a specific SKU, merchant and offer terms cannot change with the profile', async () => {
  const query = 'Słuchawki Sony WH-CH720N w Komputroniku';
  const plain = await find(query);
  const fit = await find(query, 'sport');
  assert.equal(fit.items.length, 1);
  assert.equal(fit.first!.id, plain.first!.id);
  assert.equal(fit.first!.offers[0]!.store, 'Komputronik');
  assert.deepEqual(fit.first!.offers, plain.first!.offers);
  assert.equal((await find(query, 'travel', { stores: ['Media Expert'] })).reason, 'NO_MATCH');
  assert.equal((await find('Słuchawki Sony WH-CH9999', 'music')).reason, 'NO_MATCH');
});

test('the stricter cap wins and accounts for shipping to the last grosz', async () => {
  const input = 'Słuchawki Xiaomi Redmi Buds 6 Play białe';
  const exact = await find(input, 'sport', { limit: 5198 });
  assert.ok(exact.first!.suggestion);
  assert.equal(exact.first!.offers[0]!.shippingGrosz, 999);
  assert.equal(simulatedTotal(exact.first!.offers[0]!), 5198);
  assert.equal((await find(input, 'sport', { limit: 5197 })).reason, 'NO_MATCH');
  assert.equal((await find(input, 'sport', { limit: 9999, profile: { limitGrosz: 5197 } })).reason, 'NO_MATCH');
  assert.equal((await find(input + ' z darmową dostawą', 'sport')).reason, 'NO_MATCH');
});

test('an unpriced delivery remains visible without a recommendation or a silent merchant change', async () => {
  const input = 'JBL Tune 720BT czarne';
  const result = await find(input, 'music');
  assert.equal(result.first!.offers[0]!.store, 'Media Expert');
  assert.equal(result.first!.offers[0]!.shippingGrosz, undefined);
  assert.equal(result.first!.suggestion, undefined);
  assert.ok(result.signals.some(text => text.includes('Dostawa do sprawdzenia')));
  const withShipping = await find(input + ' z darmową dostawą', 'music');
  assert.ok(withShipping.first!.suggestion);
  assert.ok(withShipping.first!.offers.every(o => o.shippingGrosz === 0));
});

test('refresh inputs do not depend on profile and revised prices apply before recommendations', async () => {
  const batches: CatalogOffer[][] = [];
  const refresh: Refresh = async batch => {
    batches.push(structuredClone(batch));
    return new Map(batch.map(o => [o.url, {
      priceGrosz: 40_001, checkedAt: new Date(Date.parse(o.checkedAt) + 60_000).toISOString(),
    }]));
  };
  await find('Słuchawki', undefined, { refresh });
  await find('Słuchawki', 'travel', { refresh });
  assert.ok(batches[0]?.length);
  assert.deepEqual(batches[0], batches[1]);
  const revised = await find('Sony WH-CH720N', 'travel', { refresh });
  assert.equal(revised.reason, 'NO_MATCH');
  assert.equal(revised.items.length, 0);
});

test('a price-first request preserves ascending prices and explicit features require proof', async () => {
  const cheapest = await find('Najtańsze słuchawki', 'travel');
  const prices = cheapest.items.map(i => simulatedTotal(i.offers[0]!));
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
  const wired = await find('Przewodowe słuchawki dla graczy', 'sport');
  assert.ok(wired.first);
  assert.ok(wired.items.every(item => item.features.includes('Dla graczy')
    && item.features.some(f => /\bprzewodowe\b/i.test(f))));
  assert.equal((await find('Słuchawki wodoodporne', 'sport')).reason, 'NO_MATCH');
});

test('age and gender are fit hints, not permission to replace a requested variant', async () => {
  const junior = await find('Słuchawki', 'music', { profile: { ageGroup: 'child' } });
  assert.match(junior.first!.title, /Junior/);
  assert.ok(junior.items.filter(i => i.suggestion).every(i => /Junior/.test(i.title)));
  const shoes = { category: 'shoes', profile: { gender: 'female' } } as const;
  const broad = await find('Buty', 'sport', shoes);
  assert.ok(broad.first!.suggestion);
  assert.ok(broad.items.filter(i => i.suggestion).every(i => i.features.includes('Buty damskie')));
  const specific = await find('Nike Revolution 8 HJ9198-003', 'sport', shoes);
  assert.match(specific.first!.title, /HJ9198-003/);
  assert.equal(specific.first!.suggestion, undefined);
  const travel = await find('Rower', 'travel', { category: 'bike', profile: { limitGrosz: 200_000, gender: 'male' } });
  assert.ok(travel.first!.features.includes('Męski'));
  assert.match(travel.first!.suggestion!.reason, /trekkingowy/);
});

test('English and Polish backpack requests tolerate the category in terms without losing a SKU', async () => {
  const options: Options = { category: 'backpack', limit: 20_000, profile: { interests: ['travel', 'sport'] } };
  const pl = await find('Plecak do 200 zł', 'travel', { ...options, terms: ['Plecak'] });
  const en = await find('Backpack under 200 PLN', 'travel', { ...options, terms: ['Backpack'] });
  assert.ok(pl.items.length);
  assert.deepEqual(pl.items.map(i => i.id), en.items.map(i => i.id));
  assert.equal(en.limitGrosz, 20_000);
  assert.match(pl.first!.suggestion!.reason, /pasek do walizki.*bidon/i);
  assert.equal(simulatedTotal(pl.first!.offers[0]!), 12_998);
  const less = await find('Plecak', 'travel', { ...options, limit: 12_997 });
  assert.equal(simulatedTotal(less.first!.offers[0]!), 2498);
  assert.match(less.first!.suggestion!.reason, /10 l.*145 g/);
  const free = await find('Plecak z darmową dostawą', 'travel', options);
  assert.ok(free.first!.suggestion);
  assert.ok(free.items.every(i => i.offers.every(o => o.shippingGrosz === 0)));
  const exact = await find('Backpack 4F ABACU571 under 200 PLN', 'travel',
    { ...options, terms: ['Backpack 4F', 'ABACU571'] });
  assert.equal(exact.items.length, 1);
  assert.match(exact.first!.title, /ABACU571/);
});

test('a repeated category word is not part of a speaker model, with and without a profile', async () => {
  for (const interest of [undefined, 'music'] as const) {
    for (const terms of [['głośnik', 'JBL', 'Flip', '7'], ['głośnik', 'JBL Flip 7'], ['głośnik JBL Flip 7']]) {
      const request = await find('Głośnik JBL Flip 7', interest,
        { category: 'speaker', terms, limit: 60_000, profile: { limitGrosz: 60_000 } });
      assert.equal(request.items.length, 1);
      assert.equal(request.first!.id, 'jbl-flip-7');
    }
    const absent = await find('Głośnik JBL Flip 99', interest,
      { category: 'speaker', terms: ['głośnik', 'JBL Flip 99'] });
    assert.equal(absent.reason, 'NO_MATCH');
  }
});

test('a music and sports profile respects the selected shop without naming a model', async () => {
  const options = { stores: ['Media Expert'], profile: {
    interests: ['music', 'sport'] as GiftInterest[], limitGrosz: 20_000,
  } };
  const query = 'Słuchawki bezprzewodowe do muzyki w Media Expert do 200 zł';
  const result = await find(query, 'music', { ...options, terms: ['słuchawki bezprzewodowe'] });
  assert.ok(result.items.every(item => item.offers.every(offer => offer.store === 'Media Expert')));
  assert.match(result.first!.title, /Tune 730BT/);
  assert.equal(simulatedTotal(result.first!.offers[0]!), 18_900);
  assert.ok(result.first!.features.includes('JBL Pure Bass'));
  assert.equal(result.first!.id, (await find(query, 'music', options)).first!.id);
});

test('backpacks use an actual compartment or compression straps and require delivery to be known', () => {
  // Isolate ranking from changes in the stores' shipping policies.
  const samples = ['adidas-apwr-26', 'adidas-power-vii-26'].map(id => {
    const item = reference(id)!;
    return { ...item, offers: [{ ...item.offers[0]!, priceGrosz: 19_500, shippingGrosz: 500 }] };
  });
  const rank = (interest: GiftInterest) => rankForProfile(samples, {
    mode: 'product', interests: [interest], limitGrosz: 20_000, ageGroup: 'adult',
  }, 'plecak do 200 zl');
  assert.match(rank('sport')[0]!.suggestion!.reason, /na buty/);
  assert.match(rank('travel')[0]!.suggestion!.reason, /kompresyjne/);
  const travel = samples[1]!;
  const unpriced: CatalogOffer = { ...travel.offers[0]! };
  delete unpriced.shippingGrosz;
  const unknown = { ...travel, offers: [unpriced] };
  const result = rankForProfile([unknown], { interests: ['travel'], mode: 'product', limitGrosz: 20_000 }, 'plecak');
  assert.equal(result[0]!.suggestion, undefined);
});
