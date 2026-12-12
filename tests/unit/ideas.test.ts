import { strict as assert } from 'node:assert';
import test from 'node:test';
import { ClientError, request } from '../../api/contracts.ts';
import { ideas } from '../../api/ideas.ts';
import { market, PriceBook, publicProduct, reference } from '../../api/market.ts';
import type { Refresh } from '../../api/public-prices.ts';
import { giftInterests, type CatalogOffer, type GiftInterest, type Item } from '../../shared/shop.ts';

const empik: Item = {
  id: 'G050', kind: 'gift', title: 'PRYWATNA_KARTA', merchant: 'Empik', version: 3, valueGrosz: 5_000,
};
const expert: Item = {
  id: 'G200', kind: 'gift', title: 'PRYWATNA_KARTA', merchant: 'Media Expert', version: 7, valueGrosz: 20_000,
};

test('opis profilowy porządkuje pomysły tylko w granicach zainteresowań i budżetu', async () => {
  const book = new PriceBook();
  for (const [focus, expected] of [['mug', 'mug'], ['lamp', 'lamp'], ['blanket', 'blanket']] as const) {
    const result = await ideas(book, [expert], { kind: 'assist',
      inspiration: { interests: ['home'], limitGrosz: 20_000, focus: [[focus]] } });
    assert.equal(result.catalog?.items[0]?.category, expected);
    assert.equal(result.writes, 0);
    assert.ok(!result.proposal);
  }
  const query = (focus: unknown) => request.safeParse({ message: 'Prezent', intent: {
    kind: 'assist', inspiration: { interests: ['reading'], limitGrosz: 50_000, focus },
  } }).success;
  assert.equal(query([['book']]), true);
  assert.equal(query([['book'], ['lamp']]), false);
  assert.equal(query([['prywatny opis']]), false);
});
type Settings = {
  cards?: Item[]; stores?: string[]; limitGrosz?: number; includeUsed?: boolean; book?: PriceBook; refresh?: Refresh;
};

async function suggest(profiles: GiftInterest[][], settings: Settings = {}) {
  const { cards = [], stores, limitGrosz = 25_000, includeUsed, book = new PriceBook(), refresh } = settings;
  const [interests, ...others] = profiles;
  const intent = { kind: 'assist' as const, stores, includeUsed, inspiration: { interests: interests!, others, limitGrosz } };
  const initial = structuredClone(cards);
  const result = await ideas(book, cards, intent, refresh);
  assert.deepEqual(cards, initial);
  assert.equal(result.writes, 0);
  assert.equal(result.proposal, undefined);
  assert.equal(result.receipt, undefined);
  assert.equal(result.decision, 'review');
  assert.ok(result.catalog);
  assert.equal(result.catalog.limitGrosz, limitGrosz);
  assert.equal(result.catalog.total, result.catalog.items.length);
  for (const item of result.catalog.items) {
    const offer = item.offers[0]!;
    const quote = publicProduct(item.id, book)!;
    assert.equal(quote.url, offer.url);
    assert.equal(quote.totalGrosz, offer.priceGrosz + (offer.shippingGrosz ?? 0));
    assert.ok(quote.totalGrosz <= limitGrosz);
    assert.ok(item.suggestion);
    assert.ok(item.features.some(fact => item.suggestion!.reason.includes(fact)));
    const gift = item.suggestion.gift;
    if (gift) {
      assert.equal(gift.merchant, quote.merchant);
      assert.equal(gift.appliedGrosz + gift.dueGrosz, quote.totalGrosz);
      assert.equal(gift.appliedGrosz + gift.remainingGrosz, gift.valueGrosz);
    }
  }
  return { ...result, catalog: result.catalog };
}

test('jedna osoba otrzymuje różne pomysły z uzasadnieniem na podstawie oferty i opinii', async () => {
  const result = await suggest([['music', 'reading', 'travel']], { cards: [expert, empik] });
  const { items } = result.catalog;
  assert.equal(result.reason, 'CATALOG_MATCH');
  assert.equal(items.length, 3);
  assert.ok(items.every(i => i.suggestion?.personIndex === 0));
  assert.equal(new Set(items.map(i => i.category)).size, 3);
  const jbl = items.find(i => i.id === 'jbl-tune-730bt')!;
  const insight = jbl.offers[0]!.rating!.insights!;
  assert.ok(jbl.suggestion!.reason.includes(insight.pros[0]!));
  assert.ok(jbl.suggestion!.reason.includes(String(insight.sampleSize)));
  assert.equal(jbl.suggestion!.gift?.itemId, expert.id);
  assert.equal(jbl.suggestion!.gift?.dueGrosz, 0);
  assert.equal(jbl.offers[0]!.priceGrosz, reference(jbl.id)!.offers[0]!.priceGrosz);
  assert.ok(!JSON.stringify(result).includes(expert.title));
});

test('kolejność osób pozostaje stała, zanim powstaną alternatywy każdy dostaje jeden wybór', async () => {
  const profiles: GiftInterest[][] = [['home'], ['reading'], ['pets']];
  for (const count of [2, 3]) {
    const { items } = (await suggest(profiles.slice(0, count))).catalog;
    assert.deepEqual(items.map(i => i.suggestion?.personIndex), profiles.slice(0, count).flatMap((_, n) => [n, n]));
    assert.equal(new Set(items.map(i => i.id)).size, count * 2);
    if (count === 3) assert.ok(items.slice(-2).every(i => i.category === 'pets'));
  }
  for (const count of [4, 5, 6, 7, 8]) {
    const tags = giftInterests.slice(0, count);
    const { items } = (await suggest(tags.map(tag => [tag]), { cards: [empik, expert] })).catalog;
    assert.deepEqual(items.map(i => i.suggestion?.personIndex), tags.map((_, n) => n));
    assert.equal(new Set(items.map(i => i.id)).size, count);
    if (count === 8) assert.equal(new Set(items.map(i => i.category)).size, 8);
  }
});

test('przy jednym zainteresowaniu różnicuje modele oraz typy rzeczy dla psa', async () => {
  const single = await suggest([['pets']]);
  assert.equal(new Set(single.catalog.items.map(i => i.features[0])).size, 3);
  const family = await suggest(Array.from({ length: 8 }, () => ['pets']));
  assert.equal(new Set(family.catalog.items.map(i => i.id)).size, 8);
  const audio = await suggest([['music']], { stores: ['refurbed'], includeUsed: true, limitGrosz: 140_000 });
  assert.equal(audio.catalog.items.filter(item => item.title.includes('WH-1000XM5')).length, 1);
});

test('wspólny sklep nie powiela karty, pomija zakupione towary oraz kartę bez środków', async () => {
  const cards: Item[] = [empik, { ...empik, id: 'Empty', valueGrosz: 0 },
    { ...empik, id: 'Order', kind: 'order', valueGrosz: 100_000 }];
  const { items } = (await suggest([['home'], ['reading'], ['gaming']], { stores: ['Empik'], cards })).catalog;
  assert.equal(items.length, 6);
  assert.deepEqual(items.flatMap(item => item.suggestion?.gift?.itemId ?? []), [empik.id]);
});

test('cała cena z dostawą mieści się w limicie przed zniżką, sklep zostaje przy zakupie', async () => {
  const settings = { stores: ['Empik'], cards: [empik] };
  const tooLow = await suggest([['music']], { ...settings, limitGrosz: 18_597 });
  assert.equal(tooLow.reason, 'NO_MATCH');
  assert.deepEqual(tooLow.catalog.items, []);
  const exact = await suggest([['music']], { ...settings, limitGrosz: 18_598 });
  const [sony] = exact.catalog.items;
  assert.equal(sony?.offers[0]?.priceGrosz, 17_299);
  assert.equal(sony.offers[0]?.shippingGrosz, 1_299);
  assert.equal(sony.suggestion?.gift?.dueGrosz, 13_598);
  assert.equal(sony.suggestion?.gift?.version, empik.version);
  assert.deepEqual(reference(sony.id)?.offers.map(o => o.store), ['Empik']);
  assert.deepEqual(exact.catalog.sources?.map(s => s.store), ['Empik']);
});

test('osoba z jedynym pasującym produktem ma pierwszeństwo, brak dopasowania nie zmienia indeksów', async () => {
  const result = await suggest([['travel', 'music'], ['pets'], ['music']], { stores: ['Empik'], limitGrosz: 19_000 });
  const { items } = result.catalog;
  assert.ok(items.some(i => i.category === 'bottle' && i.suggestion?.personIndex === 0));
  assert.ok(items.some(i => i.category === 'headphones' && i.suggestion?.personIndex === 2));
  assert.ok(!items.some(i => i.suggestion?.personIndex === 1));
  assert.ok(result.checks?.some(check => check.status === 'warn'));
  const allEmpty = await suggest([['music'], ['home']], { limitGrosz: 1, cards: [expert, empik] });
  assert.equal(allEmpty.reason, 'NO_MATCH');
  assert.equal(allEmpty.catalog.total, 0);
});

test('przy trzech dostępnych produktach zachowuje wspólne opcje dla pary o tym samym profilu', async () => {
  const { items } = (await suggest([['gaming', 'pets'], ['gaming', 'reading'], ['gaming', 'reading']], {
    stores: ['Empik', 'zooplus'], limitGrosz: 2_000,
  })).catalog;
  assert.deepEqual(items.map(item => item.suggestion?.personIndex), [0, 1, 2]);
  assert.equal(items[0]!.category, 'pets');
  assert.deepEqual(new Set(items.slice(1).map(item => item.category)), new Set(['boardgame', 'book']));
});

test('oferty używane wyłącznie po dopuszczeniu, bez odświeżania cudzych ogłoszeń', async () => {
  let calls = 0;
  const settings = { stores: ['Allegro'], refresh: async () => { calls++; return new Map(); } };
  const unavailable = await suggest([['music']], settings);
  assert.equal(unavailable.reason, 'NO_MATCH');
  const used = await suggest([['music']], { ...settings, includeUsed: true });
  assert.equal(used.catalog.items.length, 3);
  assert.ok(used.catalog.items.every(i => i.offers.every(o => o.condition === 'used' && o.store === 'Allegro')));
  assert.equal(calls, 0);
});

test('odświeżanie ogranicza się do publicznych ofert, bez wskazówek o kartach i danych osobowych', async () => {
  const seen: CatalogOffer[][] = [];
  const refresh: Refresh = async offers => {
    seen.push(structuredClone(offers));
    return new Map();
  };
  const profiles = giftInterests.slice(0, 8).map(t => [t]);
  await suggest(profiles, { refresh });
  await suggest(profiles, { refresh, cards: [expert, empik] });
  assert.equal(seen.length, 2);
  assert.equal(seen[0]?.length, 6);
  assert.deepEqual(seen[0], seen[1]);
  const known = market.flatMap(item => item.offers);
  for (const offer of seen[0]) {
    assert.deepEqual(offer, known.find(o => o.url === offer.url));
    assert.equal(offer.condition, 'new');
  }
});

test('po odświeżeniu ceny ponad limit pomysł znika, awaria zachowuje datę zapisanej oferty', async () => {
  const settings = { stores: ['Empik'], limitGrosz: 18_598, cards: [empik] };
  const before = await suggest([['music']], settings);
  const offer = before.catalog.items[0]!.offers[0]!;
  const changed = await suggest([['music']], { ...settings, refresh: async () => new Map([
    [offer.url, { priceGrosz: offer.priceGrosz + 1, checkedAt: '2027-01-01T10:00:00Z' }],
  ]) });
  assert.equal(changed.reason, 'NO_MATCH');
  const failed = await suggest([['music']], {
    ...settings, refresh: async () => { throw new Error('DANE_USŁUGODAWCY'); },
  });
  assert.deepEqual(failed.catalog.items, before.catalog.items);
  assert.ok(failed.checks?.some(c => c.status === 'warn'));
  assert.ok(!JSON.stringify(failed).includes('DANE_USŁUGODAWCY'));
});

test('profil wymaga od 1 do 8 osób, bez nazwisk, duplikacji zainteresowań i niepoprawnego limitu', async () => {
  const form = { interests: ['travel'], limitGrosz: 10_000 };
  const validate = (inspiration: object) => request.safeParse({ message: 'Prezent', intent: { kind: 'assist', inspiration } }).success;
  assert.ok(validate({ ...form, others: Array(7).fill(['pets']) }));
  for (const invalid of [{ others: Array(8).fill(['pets']) }, { name: 'X' }, { interests: ['music', 'music'] },
    { interests: [] }, { others: [[]] }, { limitGrosz: 0 }, { limitGrosz: 0.1 }]) {
    assert.equal(validate({ ...form, ...invalid }), false);
  }
  await assert.rejects(ideas(new PriceBook(), [], { kind: 'assist' }), ClientError);
});
