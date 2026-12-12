import { strict as assert } from 'node:assert';
import test, { type TestContext } from 'node:test';
import type { Assessment } from '../../api/claude.ts';
import { request } from '../../api/contracts.ts';
import { ideas } from '../../api/ideas.ts';
import { market, PriceBook } from '../../api/market.ts';
import { Registry } from '../../api/repository.ts';
import { interestsIn } from '../../api/routing.ts';
import { petInterests, search } from '../../api/search.ts';
import { shop } from '../../api/service.ts';
import type { CatalogItem, GiftInterest, Intent } from '../../shared/shop.ts';

const store = 'Sklep testowy';
const marker = 'Dla kota';
const options = { kind: 'assist' as const, stores: [store] };
const model: Assessment = { action: 'buy', productId: 'unknown', recommendation: 'proceed', concerns: [] };
const isCat = (item: CatalogItem) => item.features.includes(marker);

// Reuse six in-memory records so that both catalog search and checkout lookup see the
// same test objects. No file, remote service, actual merchant or public price is modified.
function fixtures(t: TestContext) {
  const subjects = market.filter(item => item.category === 'pets').slice(0, 6);
  assert.equal(subjects.length, 6);
  const before = subjects.map(item => ({ ...item }));
  t.after(() => subjects.forEach((item, index) => Object.assign(item, before[index])));
  const types = ['Zabawka', 'Przysmak', 'Piłka'];
  subjects.forEach((item, index) => {
    const cat = index < 3;
    const type = types[index % types.length]!;
    item.title = type + (cat ? ' Alfa' : ' Beta');
    item.features = cat ? [marker, type, '20 g'] : [type + ' dla psa', '30 g'];
    item.offers = [{
      store, url: 'https://example.invalid/fixture-' + index, condition: 'new',
      priceGrosz: cat ? 1_000 + index : 500 + index, checkedAt: '2026-01-01', shippingGrosz: 0,
    }];
  });
}

test('nazwy zwierząt dopasowuje po całych wyrazach i odmianach, z zachowaniem innych kategorii', () => {
  for (const word of ['kotka', 'dla kota', 'kota', 'kociaka', 'kotków', 'kocie', 'kotce', 'kociąt', 'kotów', 'kitten']) {
    assert.deepEqual(petInterests(word), ['cats'], word);
  }
  for (const word of ['piesek', 'pieska', 'dla psa', 'psiak', 'psów', 'pies', 'szczeniaka', 'puppy']) {
    assert.deepEqual(petInterests(word), ['pets'], word);
  }
  for (const word of ['koc', 'kotlet', 'kotwica', 'piłka nożna', 'pieśń', 'kotłownia']) assert.deepEqual(petInterests(word), []);
  assert.deepEqual(interestsIn('Domowy prezent dla kota do 40 zł', model)?.interests, ['cats']);
  assert.deepEqual(interestsIn('Prezent dla psa do 40 zł', model)?.interests, ['pets']);
  assert.ok(request.safeParse({ message: 'Poleć prezenty', intent: {
    kind: 'assist', inspiration: { interests: ['cats'], others: [['pets']], limitGrosz: 4000 },
  } }).success);
});

test('gatunek jest filtrowany przed źródłami, odświeżaniem i limitem, także przy braku dopasowania', async t => {
  fixtures(t);
  const seen: string[] = [];
  const find = (input: string, limitGrosz = 2000) => search(new PriceBook(), {
    kind: 'search', category: 'pets', terms: ['kotka', 'zabawka'], limitGrosz,
  }, input, options, async offers => { seen.push(...offers.map(o => o.url)); return new Map(); });
  const result = await find('Zabawka dla kotka');
  assert.equal(result.catalog?.items.length, 2);
  assert.ok(result.catalog.items.every(isCat));
  // The snack is for the same animal but is not a toy.
  assert.deepEqual(result.catalog.sources, [{ store, count: 2 }]);
  assert.deepEqual(seen, ['https://example.invalid/fixture-0', 'https://example.invalid/fixture-2']);
  const cheap = await find('Dla kota', 999);
  assert.equal(cheap.reason, 'NO_MATCH');
  assert.deepEqual(cheap.catalog?.sources, [{ store, count: 3 }]);
  assert.equal(cheap.catalog?.items.length, 0);
  assert.ok(!cheap.explanation.includes('Beta'));
  const dog = await find('Piłka dla pieska');
  assert.equal(dog.catalog?.items.length, 1);
  assert.ok(dog.catalog.items.every(item => !isCat(item)));
});

test('pomysły dla dwóch osób nie mieszają gatunków i nie podmieniają brakującego produktu na tańszy', async t => {
  fixtures(t);
  const pick = (limitGrosz: number) => ideas(new PriceBook(), [], {
    ...options, inspiration: { interests: ['cats'], others: [['pets']], limitGrosz },
  });
  const { catalog } = await pick(2_000);
  assert.equal(catalog?.items.length, 4);
  assert.deepEqual(catalog.items.map(i => [i.suggestion?.personIndex, isCat(i)]), [
    [0, true], [0, true], [1, false], [1, false],
  ]);
  assert.equal(new Set(catalog.items.slice(0, 2).map(i => i.features[1])).size, 2);
  const limited = await pick(999);
  assert.equal(limited.catalog?.items.length, 2);
  assert.ok(limited.catalog.items.every(i => !isCat(i) && i.suggestion?.personIndex === 1));
  assert.equal(limited.writes, 0);
  assert.equal(limited.proposal, undefined);
});

test('skrót dla kota ma pierwszeństwo przed ogólnym zainteresowaniem, bez zewnętrznych usług i zakupu', async t => {
  const options = { kind: 'assist' as const, stores: ['zooplus'] };
  const registry = new Registry(':memory:');
  t.after(() => registry.close());
  const actor = registry.open().session;
  let external = 0;
  let assessment = model;
  const app = shop(registry, async () => assessment, undefined, undefined, async () => { external++; return []; });
  const ask = (message: string, interests?: GiftInterest[]) => {
    const intent: Intent = interests ? { ...options, inspiration: { interests, limitGrosz: 2_000 } } : options;
    return app.ask(actor, { message, intent });
  };
  const wallet = app.snapshot(actor).wallet;
  for (const message of ['Dla kota', 'kotka', 'zabawka dla kota', 'Mam 20 zł, szukam czegoś dla kociaka']) {
    const result = await ask(message, ['home']);
    assert.ok(result.catalog?.items.length);
    assert.ok(result.catalog.items.every(isCat));
    assert.equal(result.evidence.writes, 0);
    assert.equal(result.proposal, undefined);
  }
  assessment = { ...model, productId: 'pets' };
  const focused = await ask('Pokaż zabawki', ['cats']);
  assert.ok(focused.catalog?.items.length);
  assert.ok(focused.catalog.items.every(isCat));
  const dog = await ask('Dla psa');
  assert.ok(dog.catalog?.items.length);
  assert.ok(dog.catalog.items.every(i => !isCat(i)));
  assessment = { ...model, concerns: ['instructions'] };
  assert.equal((await ask('Dla kotka')).catalog, undefined);
  assert.equal(external, 0);
  assert.deepEqual(app.snapshot(actor).wallet, wallet);
});

test('myszka dla kotka jest zabawką, a wędka i drapak pozostają osobnymi produktami', async t => {
  const registry = new Registry(':memory:');
  t.after(() => registry.close());
  const actor = registry.open().session;
  const app = shop(registry, async () => ({ ...model, productId: 'mouse', terms: ['myszkę'] }));
  const mice = await app.ask(actor, { message: 'Kup myszkę dla kotka do 16 zł', intent: { kind: 'assist' } });
  assert.ok(mice.catalog?.items.length);
  assert.ok(mice.catalog.items.every(item => isCat(item) && /mysz/iu.test(item.title)));
  assert.equal(mice.evidence.writes, 0);
  for (const [term, expected] of [['wędkę', /wędk/iu], ['drapak', /drapak/iu]] as const) {
    const result = await search(new PriceBook(), { kind: 'search', category: 'pets', terms: [term] },
      'Pokaż ' + term + ' dla kota', { kind: 'assist' });
    assert.ok(result.catalog?.items.length);
    assert.ok(result.catalog.items.every(item => isCat(item) && expected.test(item.title)));
  }
});
