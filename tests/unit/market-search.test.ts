import { strict as assert } from 'node:assert';
import test, { type TestContext } from 'node:test';
import type { Assessment } from '../../api/claude.ts';
import { request } from '../../api/contracts.ts';
import { market, PriceBook, reference, type Category } from '../../api/market.ts';
import type { Refresh } from '../../api/public-prices.ts';
import { Registry } from '../../api/repository.ts';
import { search } from '../../api/search.ts';
import { shop } from '../../api/service.ts';
import type { CatalogOffer } from '../../shared/shop.ts';

type Options = {
  category?: Category; terms?: string[]; limitGrosz?: number; stores?: string[]; includeUsed?: boolean;
  book?: PriceBook; refresh?: Refresh;
};

async function find(message: string, opts: Options = {}) {
  const { category = 'headphones', terms = [], limitGrosz, book = new PriceBook(), refresh, ...filters } = opts;
  const result = await search(book, {
    kind: 'search', category, terms, ...(limitGrosz !== undefined ? { limitGrosz } : {}),
  }, message, { kind: 'assist', ...filters }, refresh);
  assert.equal(result.writes, 0);
  assert.equal(result.proposal, undefined);
  assert.ok(result.catalog);
  return result.catalog;
}

function localShop(t: TestContext) {
  const db = new Registry(':memory:');
  t.after(() => db.close());
  const actor = db.open().session;
  const model: Assessment = { action: 'buy', productId: 'headphones', recommendation: 'proceed', concerns: [] };
  const app = shop(db, async () => model);
  const ask = (message: string, stores?: string[]) =>
    app.ask(actor, request.parse({ message, intent: { kind: 'assist', stores } }));
  const buy = (productId: string, limitGrosz: number) =>
    app.ask(actor, request.parse({ message: 'Przygotuj zakup.', intent: { kind: 'buy', productId, limitGrosz } }));
  return { db, actor, app, model, ask, buy };
}

const sony = 'sony-wh-ch720n';
const product = reference(sony)!;
const byStore = (store: string) => product.offers.find(o => o.store === store)!;
const checkedAt = new Date(Date.parse(byStore('Komputronik').checkedAt) + 60_000).toISOString();

// Isolate delivery scenarios from merchant updates. The in-memory record is shared by
// search and checkout so that changing a term affects the next read, just like a refresh.
function shippingFixture(t: TestContext) {
  const item = product;
  const original = item.offers;
  t.after(() => { item.offers = original; });
  const offer = (store: string, priceGrosz: number, shippingGrosz?: number): CatalogOffer => ({
    store, priceGrosz, condition: 'new', checkedAt: '2026-01-01', url: byStore(store).url,
    ...(shippingGrosz !== undefined ? { shippingGrosz } : {}),
  });
  const unknown = offer('RTV EURO AGD', 1000);
  const free = offer('Komputronik', 1000, 0);
  const paid = offer('Sony Centre', 901, 100);
  item.offers = [unknown, free, paid];
  return { item, unknown, free, paid };
}

test('potwierdzona wysyłka wygrywa remis, płatną rozlicza się przed porównaniem z limitem', async t => {
  const { item, free, unknown, paid } = shippingFixture(t);
  const { buy } = localShop(t);
  const stores = [unknown.store, free.store, paid.store];
  const offers = await find('Sony WH-CH720N', { stores, limitGrosz: 1000 });
  assert.deepEqual(offers.items.map(i => i.offers), [[free, unknown, paid]]);
  const quote = await buy(item.id, 1000);
  assert.equal(quote.proposal?.deal?.merchant, free.store);
  assert.equal(quote.proposal?.deal?.fulfilment, 'shipping');
  assert.equal(quote.proposal?.deal?.shippingGrosz, 0);
  assert.deepEqual(quote.product?.deals.map(d => [d.merchant, d.totalGrosz]),
    [[free.store, 1000], [unknown.store, 1000], [paid.store, 1001]]);
  paid.priceGrosz--;
  const tie = await find('Sony WH-CH720N', { stores });
  assert.equal(tie.items[0]?.offers.at(-1)?.store, unknown.store);
  assert.equal((await buy(item.id, 1000)).proposal?.deal?.merchant, tie.items[0]?.offers[0]?.store);
});

test('brak kosztu przesyłki pozwala jedynie na symulację ceny produktu bez obietnicy dostawy', async t => {
  const { item, unknown } = shippingFixture(t);
  item.offers = [unknown];
  const { app, actor, buy } = localShop(t);
  const match = await search(new PriceBook(), { kind: 'search', category: 'headphones', terms: [], limitGrosz: 1000 },
    'Sony WH-CH720N', { kind: 'assist', stores: [unknown.store] });
  assert.equal(match.catalog?.items[0]?.offers[0]?.shippingGrosz, undefined);
  assert.equal((await buy(item.id, 999)).evidence.reason, 'OVER_BUDGET');
  const quote = await buy(item.id, 1000);
  const proposal = quote.proposal!;
  assert.equal(proposal.deal?.fulfilment, 'unknown');
  assert.equal(proposal.priceGrosz, unknown.priceGrosz);
  assert.ok(quote.checks?.some(c => c.status === 'warn' && c.source === 'registry'));
  const visible = [match.explanation, ...match.signals, proposal.summary, ...quote.signals].join(' ');
  assert.match(visible, /dostawa do sprawdzenia/i);
  assert.doesNotMatch(visible, /odbiór|odbiorze|bez opłat|darmowa|najtań|najszyb|dni|dzień/i);
  const paid = app.resolve(actor, proposal.id, 'confirm', 'visa');
  assert.equal(paid.receipt?.simulated, true);
  assert.equal(paid.receipt?.totalGrosz, unknown.priceGrosz);
});

test('zmiana statusu dostawy wymaga ponownej zgody przy tej samej cenie i wersji', async t => {
  const { item, unknown } = shippingFixture(t);
  item.offers = [unknown];
  const { app, actor, buy } = localShop(t);
  const before = app.snapshot(actor).wallet;
  const original = (await buy(item.id, 1000)).proposal!;
  unknown.shippingGrosz = 0;
  const stale = app.resolve(actor, original.id, 'confirm', 'blik');
  assert.equal(stale.evidence.reason, 'TERMS_CHANGED');
  assert.equal(stale.evidence.writes, 0);
  assert.deepEqual(app.snapshot(actor).wallet, before);
  const next = (await buy(item.id, 1000)).proposal!;
  assert.equal(next.deal?.fulfilment, 'shipping');
  assert.equal(next.version, original.version);
  assert.equal(next.priceGrosz, original.priceGrosz);
  delete unknown.shippingGrosz;
  assert.equal(app.resolve(actor, next.id, 'confirm', 'blik').evidence.reason, 'TERMS_CHANGED');
  assert.deepEqual(app.snapshot(actor).receipts, []);
});

test('wyszukiwanie odróżnia stany produktu i respektuje wyraźne zawężenie wyboru', async () => {
  const ids = async (condition: string, includeUsed = false) =>
    (await find('Kup ' + condition + ' Sony WH-CH720N', { includeUsed })).items.map(p => p.id);
  assert.deepEqual(await ids(''), [sony]);
  assert.deepEqual(await ids('TYLKO nowe', true), [sony]);
  assert.deepEqual(await ids('używane lub nowe'), ['used-' + sony, sony]);
  assert.deepEqual(await ids('może być używana'), ['used-' + sony, sony]);
  assert.deepEqual(await ids('tylko używane', true), ['used-' + sony]);
  const renewed = await find('Tylko odnowione Sony WH-1000XM5', { includeUsed: true });
  assert.ok(renewed.total > 0);
  assert.ok(renewed.items.every(p => p.offers.every(o => o.condition === 'refurbished')));
});

test('marka, kolor i ANC działają łącznie, a model nie może dopisać obcego terminu', async () => {
  const blue = await find('Niebieskie słuchawki Sony z ANC', { terms: ['Sony', 'JBL'] });
  assert.deepEqual(blue.items.map(p => p.id), [sony]);
  assert.equal((await find('Czarne Sony WH-CH720N z ANC')).total, 0);
  assert.equal((await find('Używane JBL Tune 720BT z ANC')).total, 0);
  assert.equal((await find('Sony WH-CH720N bez ANC')).total, 0);
  assert.equal((await find('Używane JBL Tune 720BT bez ANC')).total, 1);
});

test('nieznana marka nie zwraca modeli innych producentów', async () => {
  for (const terms of [['Qwertonia'], []]) {
    const results = await find('Słuchawki marki Qwertonia', { terms });
    assert.equal(results.total, 0);
    assert.deepEqual(results.items, []);
  }
});

test('numer w nazwie modelu głośnika odróżnia go od pozostałych produktów marki', async () => {
  const flip = await find('JBL Flip 7 do 400 zł', { category: 'speaker', limitGrosz: 40_000 });
  assert.deepEqual(flip.items.map(p => p.title), [reference('jbl-flip-7')!.title]);
  assert.deepEqual(flip.items[0]?.offers.map(o => o.priceGrosz), [39_999, 41_900, 42_900, 42_999]);
  assert.equal((await find('JBL Flip 77', { category: 'speaker' })).total, 0);
});

test('sklepy wskazane w wiadomości i w formularzu muszą być zgodne, marka nie jest sklepem', async () => {
  const stores = async (message: string, opts?: Options) =>
    (await find(message, opts)).items.flatMap(p => p.offers.map(o => o.store));
  assert.deepEqual(await stores('Sony WH-CH720N w MediaMarkt'), ['MediaMarkt']);
  assert.deepEqual(await stores('Używane Sony WH-CH720N na Allegro'), ['Allegro']);
  assert.deepEqual(await stores('JBL Tune 720BT w Media Expert'), ['Media Expert']);
  assert.deepEqual(await stores('Sony WH-CH720N w MediaMarkt', { stores: ['Komputronik'] }), []);
  assert.deepEqual(await stores('Sony WH-CH720N w MediaMarkt lub Sony Centre'), ['Sony Centre', 'MediaMarkt']);
  assert.deepEqual(await stores('Sony WH-CH720N max 400 złotych'), product.offers.map(o => o.store));
  assert.ok((await stores('JBL Tune 720BT')).includes('Empik'));
  const packs = await find('Plecak 4F', { category: 'backpack' });
  assert.ok(packs.items.length > 0 && packs.items.every(item => item.brand === '4F'));
});

test('rodzaj roweru i odbiorca zawężają wyniki bez dopowiadania cech roweru', async () => {
  const bikes = async (message: string) => (await find(message, { category: 'bike' })).items;
  assert.deepEqual((await bikes('Damski rower MTB Indiana w Media Expert')).map(p => p.id), ['indiana-x-pulser-2-6-d15']);
  const men = await bikes('Męski rower górski');
  assert.ok(men.length > 0 && men.every(p => p.features.includes('Męski')));
  const child = await bikes('Miejski rower dla dziecka w Decathlonie');
  assert.ok(child.some(p => p.id === 'btwin-elops-900-20'));
  assert.ok(child.every(p => /dzieci/.test(p.title)));
  assert.deepEqual((await bikes('Rower Indiana X-Pulser 2.9')).map(p => p.id), ['indiana-x-pulser-2-9-m19']);
  for (const kind of ['gravel', 'szosowy', 'trekkingowy', 'elektryczny']) {
    for (const item of await bikes('Rower ' + kind)) {
      assert.ok([item.title, ...item.features].join(' ').toLowerCase().includes(kind.slice(0, -1)));
    }
  }
});

test('pełna nazwa produktu i sklep odnajdują każdą kartę katalogu bez podpowiedzi modelu', async () => {
  for (const product of market) {
    for (const offer of product.offers) {
      const message = product.title + ' w ' + offer.store;
      const matched = await find(message, { category: product.category as Category, includeUsed: true });
      const offers = matched.items.flatMap(item => item.offers);
      assert.ok(offers.some(candidate => candidate.url === offer.url), message);
      assert.ok(offers.every(candidate => candidate.store === offer.store), message);
    }
  }
});

test('numer modelu i błąd klasyfikatora nie mogą usunąć ani zmienić limitu', async t => {
  const { model, ask } = localShop(t);
  model.productId = 'speaker';
  model.amountPLN = '7';
  const wrongAmount = await ask('Kup głośnik JBL Flip 7 do 400 zł');
  if (wrongAmount.evidence.reason !== 'CLARIFY') assert.equal(wrongAmount.catalog?.limitGrosz, 40_000);
  model.productId = 'headphones';
  model.amountPLN = '';
  const omitted = await ask('Kup Sony WH-CH520 do 120 zł');
  if (omitted.evidence.reason !== 'CLARIFY') {
    assert.equal(omitted.catalog?.limitGrosz, 12_000);
    assert.equal(omitted.catalog?.total, 0);
  }
  model.amountPLN = '185.98';
  const rounded = await ask('Kup Sony WH-CH520 do 185,979 zł');
  assert.equal(rounded.evidence.reason, 'CLARIFY');
  for (const result of [wrongAmount, omitted, rounded]) {
    assert.equal(result.evidence.writes, 0);
    assert.equal(result.proposal, undefined);
  }
});

test('grosz ponad limit z dostawą pozwala wyłącznie objaśnić najbliższą ofertę', async t => {
  const { model, ask, buy } = localShop(t);
  model.amountPLN = '185.97';
  const over = await ask('Sony WH-CH520 do 185,97 zł', ['Empik']);
  assert.equal(over.evidence.reason, 'NO_MATCH');
  assert.equal(over.evidence.writes, 0);
  assert.equal(over.proposal, undefined);
  assert.equal(over.product, undefined);
  assert.equal(over.catalog?.total, 0);
  assert.deepEqual(over.catalog?.items, []);
  assert.match(over.explanation, /Empik/);
  assert.match(over.explanation, /185[,.]98/);
  assert.match(over.explanation, /0[,.]01/);

  model.amountPLN = '185.98';
  const exact = await ask('Sony WH-CH520 do 185.98 zł', ['Empik']);
  assert.equal(exact.catalog?.limitGrosz, 18_598);
  assert.equal(exact.catalog?.total, 1);
  const id = exact.catalog.items[0]!.id;
  assert.equal((await buy(id, 18_597)).evidence.reason, 'OVER_BUDGET');
  const quote = await buy(id, 18_598);
  assert.equal(quote.evidence.reason, 'CONSENT_REQUIRED');
  assert.equal(quote.proposal?.deal?.shippingGrosz, 1299);
  assert.equal(quote.proposal?.deal?.totalGrosz, 18_598);
});

test('dostawca otrzymuje najwyżej sześć publicznych ofert z wybranego zbioru sklepów', async () => {
  const sent: CatalogOffer[][] = [];
  const refresh: Refresh = async offers => { sent.push(offers); return new Map(); };
  await find('Słuchawki', { stores: ['MediaMarkt', 'Loombard'], includeUsed: true, refresh });
  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.length, 6);
  assert.equal(new Set(sent[0]!.map(o => o.url)).size, 6);
  assert.ok(sent[0]!.every(o => o.store === 'MediaMarkt' && o.condition === 'new'));
  const publicOffers = market.flatMap(p => p.offers);
  for (const offer of sent[0]!) assert.deepEqual(offer, publicOffers.find(o => o.url === offer.url));
  await find('Używane Sony WH-CH720N', { stores: ['Loombard'], refresh });
  assert.equal(sent.length, 1);
});

test('niższa cena bez dostawy nie wypiera oferty mieszczącej się w limicie', async () => {
  const other = reference('sony-wh-ch520')!.offers.find(o => o.store === 'Alsen')!;
  // Po zmianie 172,00 + 14,90 jest droższe od 172,99 + 12,99.
  const catalog = await find('Sony WH-CH520 do 185,98 zł', {
    stores: ['Alsen', 'Empik'], limitGrosz: 18_598,
    refresh: async () => new Map([[other.url, { priceGrosz: 17_200, checkedAt }]]),
  });
  assert.equal(catalog.total, 1);
  assert.equal(catalog.items[0]?.offers[0]?.store, 'Empik');
});

test('odczyt zmienia kolejność, zachowuje datę i nie nadpisuje ofert spoza zapytania', async () => {
  const book = new PriceBook();
  const selected = byStore('Komputronik');
  const outside = byStore('RTV EURO AGD');
  const stores = ['Sony Centre', selected.store];
  const reading = { priceGrosz: 30_200, checkedAt };
  const updated = await find('Sony WH-CH720N', { stores, book, refresh: async () => new Map([
    [selected.url, reading], [outside.url, { priceGrosz: 1, checkedAt }],
  ]) });
  const expected = [byStore('Sony Centre'), { ...selected, ...reading }];
  assert.deepEqual(updated.items[0]?.offers, expected);
  assert.deepEqual(book.offers(product).find(o => o.url === outside.url), outside);
  assert.deepEqual(new PriceBook().offers(product).find(o => o.url === selected.url), selected);
  for (const refresh of [() => { throw Error('offline'); }, async () => { throw Error('offline'); }]) {
    const failed = await find('Sony WH-CH720N', { stores, book, refresh });
    assert.deepEqual(failed.items[0]?.offers, expected);
  }
});

test('nieprawidłowe i starsze odczyty nie zastępują danych katalogu ani nowszego odczytu', () => {
  const book = new PriceBook();
  const offer = byStore('Komputronik');
  const read = () => book.offers(product).find(o => o.url === offer.url);
  const update = (priceGrosz: number, at: string) =>
    book.observe([offer], new Map([[offer.url, { priceGrosz, checkedAt: at }]]));
  for (const invalid of [-1, 0, 29_900.1, NaN, 10_000_001]) assert.equal(update(invalid, checkedAt), 0);
  for (const date of ['bad-date', '2000-01-01', '01/01/2030', '2030-02-31']) assert.equal(update(1, date), 0);
  assert.deepEqual(read(), offer);
  assert.equal(update(29_500, checkedAt), 1);
  assert.equal(update(1, offer.checkedAt), 0);
  assert.deepEqual(read(), { ...offer, priceGrosz: 29_500, checkedAt });
});

test('wybrane sklepy pozostają wiążące po zmianie ceny i przy kolejnej zgodzie', async t => {
  const { db, actor, app, model, ask, buy } = localShop(t);
  model.amountPLN = '400';
  const stores = ['Komputronik', 'Sony Centre'];
  const results = await ask('Kup Sony WH-CH720N do 400 zł', stores);
  assert.equal(results.evidence.reason, 'CATALOG_MATCH');
  assert.equal(results.proposal, undefined);
  assert.deepEqual(results.catalog?.items[0]?.offers.map(o => o.store), stores);
  const id = results.catalog!.items[0]!.id;
  const quote = await buy(id, 40_000);
  assert.equal(quote.evidence.reason, 'CONSENT_REQUIRED');
  assert.equal(quote.proposal?.deal?.merchant, 'Komputronik');
  assert.equal(quote.proposal?.deal?.totalGrosz, 28_900);
  const original = byStore('Komputronik');
  db.prices.observe([original], new Map([[original.url, { priceGrosz: 30_200, checkedAt }]]));
  const changed = app.resolve(actor, quote.proposal!.id, 'confirm', 'visa');
  assert.equal(changed.evidence.reason, 'TERMS_CHANGED');
  assert.equal(changed.evidence.writes, 0);
  assert.equal(changed.receipt, undefined);
  assert.deepEqual(changed.product?.deals.map(d => d.merchant), ['Sony Centre', 'Komputronik']);
  const revised = await buy(id, 40_000);
  assert.equal(revised.proposal?.deal?.merchant, 'Sony Centre');
  assert.equal(revised.proposal?.deal?.totalGrosz, 29_900);
  assert.deepEqual(app.snapshot(actor).receipts, []);
  const paid = app.resolve(actor, revised.proposal!.id, 'confirm', 'visa');
  assert.equal(paid.receipt?.simulated, true);
  assert.equal(paid.receipt?.method, 'visa');
  assert.equal(paid.receipt?.merchant, 'Sony Centre');
  assert.equal(paid.receipt?.totalGrosz, 29_900);
  assert.equal(app.resolve(actor, revised.proposal!.id, 'confirm', 'visa').evidence.reason, 'PROPOSAL_GONE');
  assert.deepEqual(app.snapshot(actor).receipts, [paid.receipt]);
});

test('wybrana używana oferta zachowuje sklep i stan, a rezygnacja zamyka zgodę', async t => {
  const { model, actor, app, ask, buy } = localShop(t);
  model.amountPLN = '160';
  const results = await ask('Używane Sony WH-CH720N do 160 zł', ['Allegro']);
  assert.equal(results.catalog?.total, 1);
  const item = results.catalog.items[0]!;
  assert.deepEqual(item.offers.map(o => [o.store, o.condition]), [['Allegro', 'used']]);
  const quote = await buy(item.id, 16_000);
  assert.equal(quote.evidence.reason, 'CONSENT_REQUIRED');
  assert.equal(quote.proposal?.deal?.url, item.offers[0]!.url);
  assert.equal(quote.proposal?.deal?.totalGrosz, 15_999);
  assert.equal(quote.proposal?.deal?.fulfilment, 'unknown');
  assert.equal(app.resolve(actor, quote.proposal!.id, 'cancel').evidence.reason, 'CANCELLED');
  assert.equal(app.resolve(actor, quote.proposal!.id, 'confirm', 'visa').evidence.reason, 'PROPOSAL_GONE');
  assert.deepEqual(app.snapshot(actor).receipts, []);
});

test('nieznany sklep i nieprawidłowy podzbiór ofert są odrzucane przed analizą', () => {
  const valid = (intent: unknown) => request.safeParse({ message: 'Porównaj ceny.', intent }).success;
  assert.equal(valid({ kind: 'assist', stores: ['Sklep spoza katalogu'] }), false);
  for (const productId of [sony + '.0', sony + '.01', sony + '.1.2', sony + '.zzz']) {
    assert.equal(valid({ kind: 'buy', productId, limitGrosz: 40_000 }), false, productId);
  }
});
