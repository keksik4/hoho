import { strict as assert } from 'node:assert';
import test from 'node:test';
import { PriceBook } from '../../api/market.ts';
import { bestInBudget, wantsBest } from '../../api/productRanking.ts';
import { routePurchase } from '../../api/routing.ts';
import { search } from '../../api/search.ts';
import { ratingSource, simulatedTotal } from '../../shared/shipping.ts';
import type { CatalogItem, Rating } from '../../shared/shop.ts';

function candidate(id: string, priceGrosz: number, rating?: Rating, shippingGrosz = 0): CatalogItem {
  return { id, title: id, brand: 'test', category: 'phone', features: [],
    offers: [{ store: 'test', url: 'https://example.org/' + id, checkedAt: '2026-12-12', priceGrosz, shippingGrosz,
      ...(rating ? { rating } : {}) }] };
}

test('najlepszy do limitu porównuje modele z wyższej półki, bez dopłacania za ten sam telefon', () => {
  const cheap = candidate('tani', 37_900, { score: 5, count: 1000 });
  cheap.offers.push(candidate('droższy sklep', 287_000).offers[0]!);
  const proven = candidate('oceniony', 259_900, { score: 4.8, count: 86 });
  const sparse = candidate('jedna ocena', 299_900, { score: 5, count: 1 });
  const over = candidate('droga wysyłka', 299_900, undefined, 999);
  const selection = bestInBudget([cheap, sparse, over, proven], 300_000);
  assert.deepEqual(selection.map(p => p.id), ['oceniony', 'jedna ocena', 'tani']);
  assert.equal(cheap.offers[0]?.priceGrosz, 37_900);
  assert.equal(bestInBudget([over], 300_000).length, 0);
  const comparison = [sparse.offers[0]!, proven.offers[0]!];
  assert.equal(ratingSource(comparison, 300_000)?.rating?.count, 86);
  assert.equal(ratingSource(comparison, 200_000), undefined);
});

test('wariant pamięci telefonu ma pierwszeństwo przed rankingiem', async () => {
  const data = await search(new PriceBook(), { kind: 'search', category: 'phone', terms: [], limitGrosz: 300_000 },
    'Najlepszy smartfon 256 GB do 3000 zł', { kind: 'assist' });
  assert.ok(data.catalog?.items.length);
  for (const item of data.catalog.items) assert.match([item.title, ...item.features].join(' '), /\b256\s*GB\b/i);
});

test('dobór dotyczy całego indeksu przed ograniczeniem widoku i odświeża odpowiednie ceny', async () => {
  const prices: number[] = [];
  const find = (input: string) => search(new PriceBook(),
    { kind: 'search', category: 'phone', terms: [], limitGrosz: 300_000 },
    input, { kind: 'assist' }, async offers => {
      prices.push(...offers.map(simulatedTotal));
      return new Map();
    });
  const best = await find('Najlepszy telefon do 3000 zł');
  const first = simulatedTotal(best.catalog!.items[0]!.offers[0]!);
  assert.ok(prices.includes(first));
  assert.ok(first > 200_000 && first <= 300_000);
  assert.ok(best.catalog!.items.every(p => simulatedTotal(p.offers[0]!) <= 300_000));
  assert.equal(best.writes, 0);
  assert.equal(best.proposal, undefined);
  const cheap = await find('Najtańszy telefon do 3000 zł');
  assert.ok(simulatedTotal(cheap.catalog!.items[0]!.offers[0]!) < first);
  assert.equal(wantsBest('Znajdź najlepszą cenę telefonu'), false);
  assert.equal(wantsBest('best price for a phone'), false);
  assert.equal(wantsBest('best phone under 3000 PLN'), true);
});

test('pułap słowny i zapis skrócony nie pozwalają modelowi podnieść limitu', () => {
  const classify = (text: string, amountPLN = '3000') => routePurchase(text,
    { action: 'buy', productId: 'phone', amountPLN, concerns: [], recommendation: 'proceed' });
  for (const budget of ['3 000 zł', '3 tys. zł', 'trzech tysięcy złotych', '3000 zł']) {
    const route = classify('Najlepszy telefon do ' + budget);
    assert.ok(route.kind === 'search');
    assert.equal(route.limitGrosz, 300_000);
  }
  assert.equal(classify('telefon do trzech tysięcy złotych', '3100').kind, 'question');
  assert.equal(classify('telefon do 3 tys. euro').kind, 'question');
  assert.equal(classify('telefon do 3 tys. zł lub do 100 zł').kind, 'question');
});

test('zwykły limit premiuje sprawdzone modele w górnym przedziale', () => {
  assert.ok(wantsBest('Telefon do 2000 zł'));
  assert.ok(!wantsBest('Najtańszy telefon do 2000 zł'));
  const rows = [candidate('słaby', 20_000, { score: 3.8, count: 49 }),
    candidate('dobry', 19_000, { score: 4.8, count: 58 }), candidate('tani', 9100)];
  assert.deepEqual(bestInBudget(rows, 20_000).map(r => r.id), ['dobry', 'tani', 'słaby']);
});

test('budżet z formularza i z tekstu porządkuje telefony tak samo, z wyjątkiem prośby o najtańszy', async () => {
  const find = (input: string) => search(new PriceBook(), {
    kind: 'search', category: 'phone', terms: [], limitGrosz: 200_000,
  }, input, { kind: 'assist', inspiration: { mode: 'product', interests: [], limitGrosz: 200_000 } });
  const field = (await find('Telefon')).catalog!.items;
  const written = (await find('Telefon do 2000 zł')).catalog!.items;
  const cheapest = (await find('Najtańszy telefon')).catalog!.items;
  assert.deepEqual(field.map(p => p.id), written.map(p => p.id));
  const price = (p: CatalogItem) => simulatedTotal(p.offers[0]!);
  assert.ok(price(field[0]!) >= 160_000 && price(field[0]!) <= 200_000);
  assert.ok(price(field[0]!) > price(cheapest[0]!));
  assert.deepEqual(cheapest.map(price), cheapest.map(price).sort((a, b) => a - b));
});

test('budżet dziecka nie przesuwa dorosłego sprzętu ponad pasujące modele dziecięce', async () => {
  const profile = { mode: 'product', interests: ['sport'], ageGroup: 'child', limitGrosz: 200_000 } as const;
  const options = { kind: 'assist', inspiration: { ...profile, interests: ['sport'] as ['sport'] } } as const;
  for (const [category, input] of [['bike', 'Rower do 2000 zł'], ['headphones', 'Słuchawki do 400 zł'],
    ['shoes', 'Buty'], ['skates', 'Najtańsze rolki']] as const) {
    const cap = category === 'headphones' ? 40_000 : 200_000;
    const result = await search(new PriceBook(), { kind: 'search', category, terms: [], limitGrosz: cap }, input, options);
    assert.ok(result.catalog?.items.length, input);
    for (const item of result.catalog.items) {
      assert.match([item.title, ...item.features].join(' '), /junior|dzieci|kids|najmłodsz/i);
      assert.ok(simulatedTotal(item.offers[0]!) <= cap);
    }
  }
  const exact = await search(new PriceBook(), {
    kind: 'search', category: 'headphones', terms: ['WH-CH720N'], limitGrosz: 40_000,
  }, 'Sony WH-CH720N do 400 zł', options);
  assert.match(exact.catalog!.items[0]!.title, /WH-CH720N/);
  assert.ok(exact.catalog!.items.every(item => !item.suggestion));
});
