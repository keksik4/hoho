import { strict as assert } from 'node:assert';
import test from 'node:test';
import { market, PriceBook, publicProduct, reference, type Category } from '../../api/market.ts';
import type { Refresh } from '../../api/public-prices.ts';
import { Registry } from '../../api/repository.ts';
import { search } from '../../api/search.ts';
import { shop } from '../../api/service.ts';

const white = 'philips-hd2581-00';

async function find(message: string, options: {
  category?: Category; limitGrosz?: number; terms?: string[]; refresh?: Refresh;
} = {}) {
  const { category = 'toaster', terms = [], limitGrosz, refresh } = options;
  const result = await search(new PriceBook(), {
    kind: 'search', category, terms, ...(limitGrosz ? { limitGrosz } : {}),
  }, message, { kind: 'assist' }, refresh);
  assert.equal(result.writes, 0);
  assert.equal(result.proposal, undefined);
  assert.ok(result.catalog);
  return result.catalog;
}

test('model tostera rozpoznaje zapis skrócony, oddziela warianty, cechy i części', async () => {
  for (const sku of ['HD2581', 'HD2581/00', 'HD 2581 / 00', 'HD258100', 'HD-2581-00']) {
    const result = await find('Toster Philips ' + sku + ' do 180 zł');
    assert.deepEqual(result.items.map(item => item.id), [white], sku);
  }
  const series = await find('Philips HD2511/00', { terms: ['Philips HD2511/00'] });
  assert.deepEqual(series.items.map(item => item.id), ['philips-hd2511-00']);
  const silver = await find('Srebrny toster Philips HD2516 830 W');
  assert.deepEqual(silver.items.map(item => item.id), ['philips-hd2516-90']);
  for (const message of [
    'Toster Philips HD2581/90 w sklepie internetowym', 'HD2511/90', 'HD 2511 / 90', 'HD2516/00',
    'Toster HD2581/001', 'Czarny toster HD2581', 'Toster marki Smeg', 'Toster Zelmer do 200 zł',
    'Pokrywa do tostera Philips HD2581', 'Toster na cztery kromki', 'Gofrownica Philips HD2581',
  ]) {
    const result = await find(message);
    assert.equal(result.total, 0, message);
    assert.deepEqual(result.sources, [], message);
  }
});

test('marka, wariant, kolor oraz potwierdzona moc dotyczą tego samego tostera', async () => {
  const bosch = await find('Toster marki Bosch czerwony', { terms: ['Toster', 'Bosch'] });
  assert.ok(bosch.items.length);
  assert.ok(bosch.items.every(item => item.brand === 'Bosch' && item.features.includes('Czerwony')));
  const tefal = await find('Toster Tefal do 200 zł', { limitGrosz: 20_000 });
  assert.ok(tefal.items.length);
  assert.ok(tefal.items.every(item => item.brand === 'Tefal'));
  const power = await find('Czarny toster 870 W');
  assert.ok(power.items.length);
  assert.ok(power.items.every(item => item.features.includes('870 W')));
  const exact = await find('Toster Russell Hobbs 23510-56');
  assert.equal(exact.items.length, 1);
  assert.match(exact.items[0]!.title, /23510-56/);
  assert.equal((await find('Toster Russell Hobbs 23510-57')).total, 0);
});

test('liczniki źródeł dotyczą wybranego modelu także poniżej najtańszej ceny', async () => {
  const item = reference(white)!;
  const expected = item.offers.map(o => ({ store: o.store, count: 1 }));
  const exact = await find('Toster Philips HD2581', { limitGrosz: 11990 });
  assert.deepEqual(exact.sources, expected);
  assert.deepEqual(exact.items.map(p => p.id), [white]);
  for (const [message, limitGrosz] of [['Toster Philips HD2581', 11989], ['Toster HD2581 90 zł', 9000]] as const) {
    const low = await find(message, { limitGrosz });
    assert.deepEqual(low.items, []);
    assert.deepEqual(low.sources, expected);
  }
  const limited = await find('Toster Philips HD2581 w Komputroniku');
  assert.deepEqual(limited.sources, [{ store: 'Komputronik', count: 1 }]);
});

test('bezpłatna dostawa wyklucza tańszy toster z nieznaną wysyłką również w podsumowaniu', async t => {
  const db = new Registry(':memory:');
  t.after(() => db.close());
  const actor = db.open().session;
  const app = shop(db, async () => ({
    action: 'buy', productId: 'toaster', terms: ['Philips', 'HD2581'], recommendation: 'proceed', concerns: [],
  }));
  const result = await app.ask(actor, {
    message: 'Szukam tostera Philips HD2581 z darmową dostawą do 180 zł', intent: { kind: 'assist' },
  });
  const item = result.catalog?.items[0];
  assert.ok(item);
  assert.deepEqual(item.offers.map(o => o.store), ['MediaMarkt / Morele']);
  assert.deepEqual(result.catalog?.sources, [{ store: 'MediaMarkt / Morele', count: 1 }]);
  assert.equal(publicProduct(item.id, db.prices)?.deals.length, 1);
  assert.equal(result.proposal, undefined);
  const next = await app.ask(actor, {
    message: 'Przygotuj zakup.', intent: { kind: 'buy', productId: item.id, limitGrosz: 18000 },
  });
  assert.equal(next.proposal?.deal?.merchant, 'MediaMarkt / Morele');
  assert.equal(next.proposal?.deal?.totalGrosz, 14317);
  assert.deepEqual(app.snapshot(actor).receipts, []);
});

test('dostawa dotyczy całego katalogu, także słuchawek i plecaków, przed odświeżeniem i po nim', async () => {
  for (const category of ['headphones', 'backpack'] as const) {
    const products = market.filter(item => item.category === category);
    const freeOnly = ['z darmową dostawą', 'wysyłka gratis', 'z bezpłatną przesyłką', 'bez kosztów wysyłki'];
    for (const phrase of [...freeOnly, 'z dostawą', 'z wliczoną wysyłką', 'dolicz koszt dostawy']) {
      const free = freeOnly.includes(phrase);
      const accepts = (shipping?: number) => free ? shipping === 0 : shipping !== undefined;
      const expected = products.flatMap(p => p.offers.filter(o => o.condition === 'new' && accepts(o.shippingGrosz)));
      const seen: (number | undefined)[] = [];
      const result = await find((category === 'headphones' ? 'Słuchawki ' : 'Plecak ') + phrase, {
        category, refresh: async offers => {
          seen.push(...offers.map(o => o.shippingGrosz));
          return new Map();
        },
      });
      assert.equal(seen.length, Math.min(expected.length, 6), phrase);
      assert.ok(seen.every(accepts), phrase);
      assert.equal(result.sources?.reduce((n, source) => n + source.count, 0), expected.length, phrase);
      assert.equal(result.items.length > 0, expected.length > 0, phrase);
      assert.ok(result.items.every(item => item.offers.every(o => accepts(o.shippingGrosz))), phrase);
    }
  }
});

test('zmiana warunków podczas odświeżania wycofuje ostatnią pasującą ofertę', async t => {
  const item = reference(white)!;
  const original = item.offers;
  t.after(() => { item.offers = original; });
  const result = await find('HD2581 z bezpłatną wysyłką', {
    refresh: async () => {
      item.offers = original.map(o => ({ ...o, shippingGrosz: 999 }));
      return new Map();
    },
  });
  assert.deepEqual(result.items, []);
  assert.deepEqual(result.sources, []);
});

test('powód braku wyników rozróżnia nieznaną wysyłkę i niedostępny model', async () => {
  const ask = (message: string) => search(new PriceBook(), {
    kind: 'search', category: 'toaster', terms: [],
  }, message, { kind: 'assist' });
  const missing = await ask('HD2516/90 z dostawą');
  assert.equal(missing.reason, 'NO_MATCH');
  assert.match(missing.explanation, /kosztu wysyłki/);
  const wrongVariant = await ask('HD2516/00 z dostawą');
  assert.equal(wrongVariant.reason, 'NO_MATCH');
  assert.doesNotMatch(wrongVariant.explanation, /kosztu wysyłki/);
});
