import assert from 'node:assert/strict';
import test from 'node:test';
import { compareElsewhere } from '../../api/comparison.ts';
import { christmasRequest } from '../../shared/holiday.ts';
import { PriceBook } from '../../api/market.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import { webProducts, type WebFinder } from '../../api/web-search.ts';
import type { CatalogOffer } from '../../shared/shop.ts';

const model = 'Gofrownica Philips HX7162/00';
const first = 'https://www.komputronik.pl/product/111111/gofrownica-7162.html';
const second = 'https://www.mediaexpert.pl/agd/kuchnia/philips-hx7162';
const alternative = 'https://mediamarkt.pl/pl/product/_philips-hx7162-1234567.html';
const listing = (url: string): CatalogOffer => ({
  url, store: url === first ? 'Komputronik' : url === second ? 'Media Expert' : 'MediaMarkt',
  priceGrosz: url === first ? 14_900 : 12_500, condition: 'new', checkedAt: '2026-12-12',
  rating: { score: 4.5, count: url === first ? 22 : 61 },
  ...(url === first ? { shippingGrosz: 0 } : url === second ? { shippingGrosz: 1_000 } : {}),
});
const finder = (links: string[], title = model): WebFinder => webProducts(
  async () => links.map(url => ({ url, title })),
  async url => ({ title, brand: 'Philips', offer: listing(url) }),
);

test('odtworzenie wyszukiwania nie rozszerza listy o drugi wariant ani oferty z nieodpowiednią dostawą', async () => {
  const book = new PriceBook();
  const item = book.remember(model, 'Philips', listing(first))!;
  const found = await compareElsewhere(item, finder([first, second]));
  assert.equal(found.searched, true);
  assert.deepEqual(found.offers.map(o => o.store), ['Media Expert']);
  assert.deepEqual((await compareElsewhere(item, finder([second], model + ' XL'))).offers, []);
  assert.deepEqual((await compareElsewhere(item, finder([second], model.replace('/00', '/90')))).offers, []);
  assert.deepEqual((await compareElsewhere(item, finder([second]), ['Komputronik'])), { offers: [], searched: false });
  assert.deepEqual((await compareElsewhere(item, finder([second]), undefined, undefined, 'free')).offers, []);
  assert.equal(book.find(item.id)?.offers.length, 1);
  const all = finder([first, second, alternative]);
  for (const [delivery, n] of [['free', 1], ['known', 2], ['any', 3]] as const) {
    const match = await all(model, book, { delivery });
    assert.equal(match?.catalog?.items.length, 1);
    assert.equal(match?.catalog?.items[0]?.offers.length, n);
    assert.equal(match?.catalog?.sources?.length, n);
  }
});

test('kolejny sklep nie zmienia zatwierdzanej ceny ani sposobu płatności, oceny pozostają rozdzielone', async t => {
  const db = new Registry(':memory:');
  t.after(() => db.close());
  const actor = db.open().session;
  const calls: string[] = [];
  const find: WebFinder = async (q, b, options) => {
    calls.push(q);
    return finder(calls.length === 1 ? [first] : [second])(q, b, options);
  };
  const app = shop(db, async () => ({
    action: 'buy', productId: 'unknown', recommendation: 'proceed', concerns: [], searchQuery: model,
  }), undefined, undefined, undefined, find);
  const result = await app.ask(actor, { message: model + ' do 200 zł', intent: { kind: 'assist' } });
  const selected = result.catalog!.items[0]!;
  assert.equal(selected.offers.length, 1);
  const purchase = { message: 'Przygotuj zakup wybranego produktu do 300 zł.',
    intent: { kind: 'buy' as const, productId: selected.id, limitGrosz: 30_000 } };
  const proposal = await app.ask(actor, purchase);
  assert.equal(proposal.evidence.reason, 'CONSENT_REQUIRED');
  assert.equal(proposal.proposal?.intent.kind, 'buy');
  assert.equal(proposal.proposal.intent.limitGrosz, 20_000);
  assert.equal(proposal.proposal.deal?.merchant, 'Komputronik');
  assert.equal(proposal.proposal.deal?.totalGrosz, 14_900);
  assert.deepEqual(proposal.checks?.filter(c => c.label.startsWith('Opinie ·')).map(c => c.label),
    ['Opinie · Komputronik', 'Opinie · Media Expert']);
  assert.ok(proposal.checks?.some(c => c.label === 'Różnica z dostawą' && /^14\s+zł$/u.test(c.value)));
  assert.ok(!proposal.checks?.some(c => c.label.startsWith('Symulacja ceny')));
  assert.equal(app.snapshot(actor).receipts?.length, 0);
  assert.deepEqual(calls, [model, model]);
  const receipt = app.resolve(actor, proposal.proposal.id, 'confirm', 'visa').receipt;
  assert.equal(receipt?.totalGrosz, 14_900);
  assert.equal(receipt?.merchant, 'Komputronik');
  assert.equal(receipt?.simulated, true);
  assert.equal(receipt?.gift, undefined);
  const other = db.open().session;
  const isolated = await app.ask(other, purchase);
  assert.equal(calls.length, 2);
  assert.equal(isolated.checks?.filter(c => c.label.startsWith('Symulacja ceny')).length, 2);
  assert.equal(isolated.checks?.some(c => c.label.includes('Media Expert') && c.label.startsWith('Opinie')), false);
});

test('po wyborze produktu termin nie znika, a zmieniona prośba nie wskazuje błędnej osoby lub daty', async t => {
  const db = new Registry(':memory:');
  t.after(() => db.close());
  const actor = db.open().session;
  const app = shop(db, async input => ({
    action: 'buy', productId: 'headphones', recommendation: 'proceed', concerns: [],
    ...(input.message.includes('Sony') ? { deliveryDays: 1, terms: ['Sony', 'WH-CH720N'] } : { terms: ['JBL', '730BT'] }),
  }));
  const search = await app.ask(actor, { message: 'Sony WH-CH720N do 400 zł z dostawą w 1 dzień', intent: { kind: 'assist' } });
  assert.equal(search.catalog?.maxDeliveryDays, 1);
  const chosen = search.catalog!.items[0]!;
  const result = await app.ask(actor, { message: 'Przygotuj zakup', intent: {
    kind: 'buy', productId: chosen.id, limitGrosz: 40_000, maxDeliveryDays: 7,
  } });
  assert.equal(result.evidence.reason, 'UNAVAILABLE');
  assert.equal(result.proposal, undefined);
  for (const message of [christmasRequest.replace('Oli', 'Babci'), christmasRequest.replace('dwa dni', '10 dni')]) {
    const answer = await app.ask(actor, { message, intent: { kind: 'assist', occasion: 'christmas' } });
    assert.equal(answer.evidence.reason, 'CATALOG_MATCH');
    assert.equal(answer.giftPlan, undefined);
    assert.doesNotMatch(answer.explanation, /Olą|cztery dni/);
  }
  assert.equal(app.snapshot(actor).receipts?.length, 0);
});
