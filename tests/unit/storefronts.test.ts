import { strict as assert } from 'node:assert';
import test from 'node:test';
import { storefronts } from '../../shared/storefronts.ts';
import { PriceBook } from '../../api/market.ts';
import { search } from '../../api/search.ts';

test('sprzedawcy platformy dzielą źródło, zachowując pochodzenie i liczbę ofert', () => {
  const rows = [
    { store: 'MediaMarkt / Sprzedawca', count: 1 },
    { store: 'Media Expert', count: 2 },
    { store: 'MediaMarkt', count: 2 },
  ];
  assert.deepEqual(storefronts(rows), [
    { store: 'MediaMarkt', count: 3, sellers: [rows[0], rows[2]] },
    { store: 'Media Expert', count: 2, sellers: [rows[1]] },
  ]);
  assert.deepEqual(storefronts([]), []);
});

test('zmiana budżetu zawęża wyniki, zachowując rozliczenie porównanych sklepów', async () => {
  const find = (limitGrosz: number) => search(new PriceBook(),
    { kind: 'search', category: 'phone', terms: [], limitGrosz }, 'telefon', { kind: 'assist' });
  const full = await find(1_000_000);
  const limited = await find(100_000);
  assert.ok(full.catalog!.total > limited.catalog!.total);
  assert.deepEqual(full.catalog!.sources, limited.catalog!.sources);
  const domains = new Set(full.catalog!.items.flatMap(item => item.offers.map(offer => new URL(offer.url).hostname)));
  assert.ok(domains.size > 1);
  assert.equal(storefronts(limited.catalog!.sources!).length, domains.size);
  assert.ok(limited.checks?.some(step => step.value === 'Sprawdzone sklepy · ' + domains.size));
});
