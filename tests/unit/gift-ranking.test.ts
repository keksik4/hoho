import { strict as assert } from 'node:assert';
import test, { type TestContext } from 'node:test';
import { preferGift } from '../../api/gifts.ts';
import { ideas } from '../../api/ideas.ts';
import { PriceBook, publicProduct, reference } from '../../api/market.ts';
import { Registry } from '../../api/repository.ts';
import { petInterests } from '../../api/search.ts';
import { shop } from '../../api/service.ts';
import { readHobbies } from '../../shared/giftTopics.ts';
import type { Deal, Item } from '../../shared/shop.ts';

const id = 'philips-hd2511-00';
const store = 'Media Expert';
const expert: Item = { id: 'G200', kind: 'gift', title: store, merchant: store, version: 1, valueGrosz: 20_000 };

function fixture(t: TestContext, user: 'max' | 'ola' = 'max') {
  const db = new Registry(':memory:');
  t.after(() => db.close());
  const original = db.open().session;
  const actor = user === 'max' ? original : db.switchTo(original, user).session;
  const app = shop(db, async () => ({
    action: 'buy', productId: 'toaster', terms: ['Philips', 'HD2511/00'], recommendation: 'proceed', concerns: [],
  }));
  const search = (stores?: string[]) => app.ask(actor, {
    message: 'Toster Philips HD2511/00 do 200 zł', intent: { kind: 'assist', stores },
  });
  const prepare = (productId = id, limitGrosz = 20_000) => app.ask(actor, {
    message: 'Przygotuj zakup.', intent: { kind: 'buy', productId, limitGrosz },
  });
  const changePrice = (merchant: string, delta: number) => {
    const offers = reference(id)!.offers;
    const offer = offers.find(o => o.store === merchant)!;
    assert.equal(db.prices.observe(offers, new Map([[offer.url, {
      priceGrosz: offer.priceGrosz + delta, checkedAt: new Date(Date.parse(offer.checkedAt) + 60_000).toISOString(),
    }]])), 1);
  };
  return { db, actor, app, search, prepare, changePrice };
}

test('remis rozstrzyga karta właściciela, a sklep pozostaje ten sam do potwierdzenia', async t => {
  const { actor, app, search, prepare } = fixture(t);
  const result = await search();
  const item = result.catalog?.items[0]!;
  assert.equal(item.id, id);
  assert.deepEqual(item.offers.map(o => [o.store, o.priceGrosz, o.shippingGrosz]),
    [[store, 14_900, 0], ['Komputronik', 14_900, 0]]);
  assert.match(result.explanation, /Media Expert/);
  assert.equal(result.proposal, undefined);
  const quote = await prepare(item.id);
  const proposal = quote.proposal!;
  assert.equal(quote.product?.merchant, store);
  assert.equal(quote.product?.url, item.offers[0]?.url);
  assert.equal(quote.product?.imageUrl, item.offers[0]?.imageUrl);
  assert.deepEqual(quote.product?.rating, item.offers[0]?.rating);
  assert.equal(quote.product?.deals[0]?.merchant, store);
  assert.equal(proposal.deal?.merchant, store);
  for (const step of [result, quote]) {
    assert.ok(step.checks?.some(c => c.status === 'pass' && /Media Expert.*dopłata 0/.test(c.value)));
    assert.equal(step.evidence.writes, 0);
  }
  assert.equal(proposal.gift?.dueGrosz, 0);
  assert.equal(proposal.gift?.remainingGrosz, 5_100);
  assert.deepEqual(app.snapshot(actor).receipts, []);
  const settled = app.resolve(actor, proposal.id, 'confirm', 'gift', proposal.gift!.itemId);
  assert.equal(settled.evidence.reason, 'PURCHASED');
  assert.equal(settled.receipt?.merchant, store);
  assert.equal(settled.receipt?.gift?.appliedGrosz, 14_900);
  assert.equal(app.snapshot(actor).wallet.items.find(i => i.id === expert.id)?.valueGrosz, 5_100);
  assert.equal(app.resolve(actor, proposal.id, 'confirm', 'gift', expert.id).evidence.writes, 0);
  assert.equal(app.snapshot(actor).receipts?.length, 1);
});

test('karta pozostaje opcjonalna i nie podwyższa limitu ani nie rozszerza listy sklepów', async t => {
  const { app, actor, search, prepare } = fixture(t);
  const blocked = await prepare(id, 14_899);
  assert.equal(blocked.evidence.reason, 'OVER_BUDGET');
  assert.equal(blocked.proposal, undefined);
  const limited = await search(['Komputronik']);
  const one = limited.catalog!.items[0]!;
  assert.deepEqual(one.offers.map(o => o.store), ['Komputronik']);
  assert.equal((await prepare(one.id)).proposal?.gift, undefined);
  const proposal = (await prepare()).proposal!;
  assert.equal(proposal.deal?.merchant, store);
  const paid = app.resolve(actor, proposal.id, 'confirm', 'blik');
  assert.equal(paid.receipt?.merchant, store);
  assert.equal(paid.receipt?.gift, undefined);
  assert.equal(app.snapshot(actor).wallet.items.find(i => i.id === expert.id)?.valueGrosz, 20_000);
});

test('bez przypisanej karty wynik pozostaje w publicznej kolejności', async t => {
  const { search, prepare } = fixture(t, 'ola');
  const expected = publicProduct(id, new PriceBook())!.merchant;
  assert.equal((await search()).catalog?.items[0]?.offers[0]?.store, expected);
  const quote = await prepare();
  assert.equal(quote.proposal?.deal?.merchant, expected);
  assert.equal(quote.proposal?.gift, undefined);
});

test('nawet grosz różnicy wyklucza zmianę sklepu ze względu na kartę', async t => {
  const { search, prepare, changePrice } = fixture(t);
  changePrice(store, 1);
  const result = await search();
  assert.equal(result.catalog?.items[0]?.offers[0]?.store, 'Komputronik');
  assert.ok(!result.checks?.some(c => c.label.startsWith('Karta') && c.status === 'pass'));
  const quote = await prepare();
  assert.equal(quote.proposal?.deal?.merchant, 'Komputronik');
  assert.equal(quote.proposal?.gift, undefined);
});

test('nowa najtańsza oferta przed zgodą nie zastępuje wybranego sklepu', async t => {
  const { app, actor, prepare, changePrice } = fixture(t);
  const before = app.snapshot(actor).wallet;
  const proposal = (await prepare()).proposal!;
  changePrice('Komputronik', -1);
  const result = app.resolve(actor, proposal.id, 'confirm', 'gift', expert.id);
  assert.equal(result.evidence.reason, 'TERMS_CHANGED');
  assert.equal(result.evidence.writes, 0);
  assert.deepEqual(app.snapshot(actor).wallet, before);
  assert.deepEqual(app.snapshot(actor).receipts, []);
});

test('zmiana właściciela karty po przygotowaniu wymaga nowej zgody', async t => {
  const { app, actor, prepare, db } = fixture(t);
  const proposal = (await prepare()).proposal!;
  db.transaction(() => db.transfer(actor, db.item(actor.space, expert.id)!, 'ola'));
  const result = app.resolve(actor, proposal.id, 'confirm', 'gift', expert.id);
  assert.equal(result.evidence.reason, 'TERMS_CHANGED');
  assert.equal(result.evidence.writes, 0);
  assert.deepEqual(app.snapshot(actor).receipts, []);
});

test('o remisie decyduje koszt z dostawą, porównywalny termin i pewność wysyłki', () => {
  const base: Deal = { dealId: 'a', merchant: 'A', baseGrosz: 90, shippingGrosz: 10,
    totalGrosz: 100, version: 1, deliveryDays: 2, fulfilment: 'shipping' };
  const tie: Deal = { ...base, dealId: 'b', merchant: store, baseGrosz: 100, shippingGrosz: 0 };
  const ordered = [base, tie];
  assert.deepEqual(preferGift(ordered, [expert]), [tie, base]);
  assert.deepEqual(ordered, [base, tie]);
  assert.equal(preferGift([base, { ...tie, deliveryDays: 3 }], [expert])[0], base);
  assert.equal(preferGift([base, { ...tie, fulfilment: 'unknown' }], [expert])[0], base);
});

test('warunek dostawy obowiązuje przed odświeżeniem pomysłów, po nim i w koszyku', async () => {
  for (const delivery of ['known', 'free'] as const) {
    const book = new PriceBook();
    const accepts = (shipping?: number) => delivery === 'free' ? shipping === 0 : shipping !== undefined;
    const refreshed: (number | undefined)[] = [];
    const result = await ideas(book, [expert], {
      kind: 'assist', delivery, inspiration: { interests: ['music', 'reading', 'home'], limitGrosz: 20_000 },
    }, async offers => {
      refreshed.push(...offers.map(o => o.shippingGrosz));
      return new Map();
    });
    assert.ok(refreshed.length && refreshed.every(accepts));
    assert.ok(result.catalog?.items.length);
    for (const item of result.catalog.items) {
      assert.ok(item.offers.every(o => accepts(o.shippingGrosz)));
      const quote = publicProduct(item.id, book)!;
      assert.ok(quote.deals.every(d => d.fulfilment === 'shipping' && accepts(d.shippingGrosz)));
    }
  }
});

test('profil odróżnia piesze wycieczki od psa i pomija zanegowane zainteresowania', () => {
  const hiking = 'Mama lubi piesze wędrówki po górach';
  assert.deepEqual(readHobbies(hiking), { interests: ['travel'], focus: ['backpack'] });
  assert.deepEqual(petInterests(hiking), []);
  assert.deepEqual(petInterests('Dla kota, nie dla psa'), ['cats']);
  assert.deepEqual(readHobbies('Lubi koty, ale nie psy').interests, ['cats']);
  assert.deepEqual(readHobbies('Spacery z pieskiem').interests, ['pets', 'travel']);
  assert.deepEqual(readHobbies('Robi na drutach i szydełkuje').focus, ['lamp']);
});

test('wykluczenie kotów nie przesłania pozytywnego hobby przy błędnej klasyfikacji', async t => {
  const db = new Registry(':memory:');
  t.after(() => db.close());
  const actor = db.open().session;
  for (const productId of ['unknown', 'pets'] as const) {
    const app = shop(db, async () => ({ action: 'buy', productId, recommendation: 'proceed', concerns: [] }));
    const result = await app.ask(actor, {
      message: 'Prezent dla Oli, która nie lubi kotów, ale kocha muzykę, do 200 zł z darmową wysyłką',
      intent: { kind: 'assist' },
    });
    assert.ok(result.catalog?.items.length);
    for (const item of result.catalog.items) {
      assert.ok(item.category === 'headphones' || item.category === 'speaker');
      assert.ok(item.offers.every(offer => offer.shippingGrosz === 0));
    }
    assert.equal(result.evidence.writes, 0);
    assert.equal(result.proposal, undefined);
  }
});

test('prezent sportowy respektuje sklep i pełen koszt obuwia wraz z dostawą', async () => {
  const result = await ideas(new PriceBook(), [], { kind: 'assist', stores: ['Nike'],
    delivery: 'known', inspiration: { interests: ['sport'], limitGrosz: 35_000 } });
  assert.ok(result.catalog?.items.length);
  for (const item of result.catalog.items) {
    assert.equal(item.category, 'shoes');
    assert.ok(item.offers.every(o => o.store === 'Nike' && o.shippingGrosz !== undefined &&
      o.priceGrosz + o.shippingGrosz <= 35_000));
  }
});

test('puste zainteresowania dają różne propozycje wiekowe, a wskazane zainteresowanie ma pierwszeństwo', async () => {
  const groups = new Set<string>();
  for (const ageGroup of ['child', 'teen', 'adult', 'senior'] as const) {
    const form = { mode: 'ideas' as const, ageGroup, limitGrosz: 25_000 };
    const result = await ideas(new PriceBook(), [expert], {
      kind: 'assist', inspiration: { ...form, interests: [] },
    });
    const items = result.catalog!.items;
    assert.ok(items.length);
    groups.add(items.map(item => item.id).join(','));
    assert.equal(result.proposal, undefined);
    assert.equal(result.writes, 0);
    if (ageGroup === 'child') {
      assert.ok(items.some(i => i.category === 'boardgame' && i.features.some(f => /^Od \d+ lat/.test(f))));
      assert.ok(items.filter(i => i.category === 'headphones').every(i => /Junior/.test(i.title)));
      assert.ok(!items.some(i => /romans|kryminał|dorosł/.test(i.features.join(' ').toLowerCase())));
    }
    const custom = await ideas(new PriceBook(), [expert], {
      kind: 'assist', inspiration: { ...form, interests: ['cats'] },
    });
    assert.ok(custom.catalog?.items.length);
    assert.ok(custom.catalog.items.every(i => i.features.includes('Dla kota')));
  }
  assert.equal(groups.size, 4);
});

test('obuwie uwzględnia grupę wiekową, a jawna prośba ma pierwszeństwo przed profilem', async () => {
  const find = (ageGroup: 'child' | 'adult', shoeRequest = '') => ideas(new PriceBook(), [], {
    kind: 'assist', stores: ['adidas', 'Nike'], shoeRequest,
    inspiration: { mode: 'ideas', ageGroup, gender: 'male', interests: ['sport'], limitGrosz: 35_000 },
  });
  const junior = await find('child');
  assert.ok(junior.catalog?.items.length);
  assert.ok(junior.catalog.items.every(i => i.features.includes('Buty dziecięce') && !i.features.includes('Dla dziewcząt')));
  const adult = await find('adult');
  assert.ok(adult.catalog?.items.length);
  assert.ok(adult.catalog.items.every(i => !i.features.includes('Buty dziecięce') && !i.features.includes('Buty damskie')));
  const specific = await find('adult', 'prezent dla biegaczki');
  assert.ok(specific.catalog?.items.length);
  assert.ok(specific.catalog.items.every(i => i.features.includes('Buty damskie') && i.features.some(f => /biegania/.test(f))));
});
