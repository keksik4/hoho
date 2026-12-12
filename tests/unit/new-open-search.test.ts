import { strict as assert } from 'node:assert';
import test, { type TestContext } from 'node:test';
import type { Assessment } from '../../api/claude.ts';
import { publicDiscovery } from '../../api/discovery.ts';
import { PriceBook, type Category } from '../../api/market.ts';
import { Registry } from '../../api/repository.ts';
import { requestedStores, search } from '../../api/search.ts';

test('ograniczenie sklepu bez przyimka nie zabiera wyszukiwanej marki', () => {
  assert.deepEqual([...requestedStores('słuchawki tylko Empik').stores], ['Empik']);
  assert.deepEqual([...requestedStores('poleć głośnik wyłącznie Media Expert').stores], ['Media Expert']);
  assert.deepEqual([...requestedStores('głośnik tylko JBL').stores], []);
});
import { shop } from '../../api/service.ts';
import type { Intent } from '../../shared/shop.ts';

function offline(t: TestContext) {
  const paths: string[] = [];
  const refreshed: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    paths.push(new URL(url).pathname);
    throw new Error('Offline');
  });
  const db = new Registry(':memory:');
  t.after(() => db.close());
  const actor = db.open().session;
  const model: Assessment = { action: 'buy', productId: 'unknown', recommendation: 'proceed', concerns: [] };
  const app = shop(db, async () => ({ ...model }), undefined, async offers => {
    refreshed.push(...offers.map(o => o.store));
    return new Map();
  }, publicDiscovery());
  const ask = (message: string, options: Partial<Extract<Intent, { kind: 'assist' }>> = {}) =>
    app.ask(actor, { message, intent: { kind: 'assist', ...options } });
  return { ask, paths, refreshed, model, state: () => app.snapshot(actor) };
}

test('konkretny prezent ma pierwszeństwo przed zainteresowaniem, awaria sklepu nie podmienia produktu', async t => {
  const { ask, paths, refreshed, state } = offline(t);
  const before = state();
  const cases = [
    ['Gramofon na prezent dla fana muzyki do 450 zł', 'gramofony'],
    ['Mikrofon dla gracza na prezent do 200 zł', 'mikrofony'],
    ['Szukam ekspresu do domu na prezent do 900 zł', 'ekspresy-cisnieniowe'],
    ['Pomysł na prezent, tylko puzzle do 80 zł', 'zabawki/puzzle'],
  ] as const;
  for (const [message, section] of cases) {
    const reply = await ask(message);
    assert.ok(paths.at(-1)?.includes(section), message);
    assert.equal(reply.evidence.reason, 'NO_MATCH');
    assert.equal(reply.evidence.writes, 0);
    assert.equal(reply.catalog, undefined);
    assert.equal(reply.references, undefined);
    assert.equal(reply.proposal, undefined);
  }
  assert.equal(paths.length, cases.length);
  assert.deepEqual(refreshed, []);
  assert.deepEqual(state().wallet, before.wallet);
  assert.deepEqual(state().receipts, before.receipts);
});

test('prośba o akcesorium, inny typ urządzenia lub niedostępny przedmiot nie kieruje do podobnego działu', async t => {
  const { ask, paths, refreshed, model } = offline(t);
  for (const message of [
    'Szukam wspornika ściennego do telewizora', 'Pokrowiec na aparat', 'Ładowarka akumulatorów samochodowych',
    'Projektor gwiazd na sufit', 'Książkowy regał na prezent do 300 zł',
    'Na prezent bilet na koncert do 200 zł', 'Zakładka do książki na prezent dla czytelnika do 40 zł',
    'Szukam obroży dla psa na prezent do 50 zł',
  ]) {
    const result = await ask(message);
    assert.equal(result.evidence.reason, 'NO_MATCH', message);
    assert.ok(!result.catalog?.items.length && !result.references?.length);
  }
  model.terms = ['Zorblaxx'];
  const named = await ask('Na prezent dla fana muzyki tylko Zorblaxx do 200 zł');
  assert.equal(named.evidence.reason, 'NO_MATCH');
  const absent = await ask('Upominek dla fana muzyki do 200 zł');
  assert.ok(absent.catalog?.items.length);
  assert.ok(refreshed.length);
  assert.deepEqual(paths, []);
});

test('sklepy w prośbie i formularzu ograniczają pomysły oraz listę odświeżanych cen', async t => {
  const { ask, refreshed, paths } = offline(t);
  const reading = 'Prezent dla kogoś, kto lubi czytać, tylko w Empiku do 80 zł';
  const gift = await ask(reading);
  assert.ok(gift.catalog?.items.length);
  assert.ok(gift.catalog.items.every(p => p.offers.every(o => o.store === 'Empik')));
  assert.deepEqual(new Set(refreshed), new Set(['Empik']));
  refreshed.length = 0;
  const inspiration = { interests: ['music' as const], limitGrosz: 30_000 };
  const message = 'Prezent dla fana muzyki w Media Expert lub w Empiku do 200 zł';
  const one = await ask(message, { inspiration, stores: ['Media Expert', 'x-kom'] });
  assert.equal(one.catalog?.limitGrosz, 20_000);
  assert.ok(one.catalog.items.length);
  assert.ok(one.catalog.items.every(p => p.offers.every(o => o.store === 'Media Expert')));
  assert.deepEqual(new Set(refreshed), new Set(['Media Expert']));
  refreshed.length = 0;
  const none = await ask(message, { inspiration, stores: ['x-kom'] });
  assert.equal(none.evidence.reason, 'NO_MATCH');
  assert.equal(none.catalog?.limitGrosz, 20_000);
  assert.deepEqual(none.catalog?.items, []);
  assert.deepEqual(refreshed, []);
  assert.deepEqual(paths, []);
});

function find(category: Category, message: string, limitGrosz?: number) {
  return search(new PriceBook(), {
    kind: 'search', category, terms: [], ...(limitGrosz ? { limitGrosz } : {}),
  }, message, { kind: 'assist' });
}

test('sama kategoria nie potwierdza specyficznej cechy produktu', async () => {
  const cases: [Category, string][] = [
    ['book', 'Drewniany regał na książki'], ['book', 'Tylko książka kucharska'],
    ['lamp', 'Lampka solna'], ['mug', 'Kubek z grawerem'], ['boardgame', 'Gra planszowa 18+'],
    ['pets', 'Obroża dla psa'], ['pets', 'Maskotka dla kota w kształcie dinozaura'],
  ];
  for (const [category, message] of cases) {
    const result = await find(category, message);
    assert.equal(result.reason, 'NO_MATCH', message);
    assert.deepEqual(result.catalog?.items, []);
  }
  const crime = await find('book', 'Książka, najlepiej kryminał');
  assert.ok(crime.catalog?.items.length && crime.catalog.items.every(p => p.features.includes('Kryminał')));
  const mugs = await find('mug', 'Kubek termiczny');
  assert.ok(mugs.catalog?.items.length && mugs.catalog.items.every(p => p.title.includes('termiczny')));
});

test('niższy budżet nie zastępuje roweru dla dorosłego rowerem dziecięcym', async () => {
  const bikes = await find('bike', 'Szukam roweru dla dorosłego');
  assert.ok(bikes.catalog?.items.length);
  assert.ok(bikes.catalog.items.every(p => !/dzieci/i.test(p.title)));
  const limited = await find('bike', 'Rower dla dorosłego do 900 zł', 90_000);
  assert.equal(limited.reason, 'NO_MATCH');
  assert.deepEqual(limited.catalog?.items, []);
  const kids = await find('bike', 'Rower dziecięcy do 900 zł', 90_000);
  assert.ok(kids.catalog?.items.length && kids.catalog.items.every(p => /dzieci/i.test(p.title)));
});
