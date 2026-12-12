import { strict as assert } from 'node:assert';
import test from 'node:test';
import { PriceBook, publicProduct, reference } from '../../api/market.ts';
import { Registry } from '../../api/repository.ts';
import { search } from '../../api/search.ts';
import { shop } from '../../api/service.ts';

const black = 'nike-revolution-8-hj9198-003';
const white = 'nike-revolution-8-hj8485-115';

async function find(message: string, terms: string[] = [], stores: string[] = []) {
  const result = await search(new PriceBook(), { kind: 'search', category: 'shoes', terms },
    message, { kind: 'assist', stores });
  assert.equal(result.writes, 0);
  assert.equal(result.proposal, undefined);
  return result.catalog!.items;
}

test('wybór butów uwzględnia zastosowanie, odbiorcę i główny kolor', async () => {
  const ids = async (message: string) => (await find(message)).map(p => p.id);
  assert.deepEqual(await ids('Czarne buty Nike do biegania dla mężczyzn'), [black]);
  assert.deepEqual(await ids('Białe buty damskie do biegania Nike'), [white]);
  assert.deepEqual(await ids('Szukam butów na siłownię dla kobiet w kolorze czarnym'), ['nike-flex-train-hv9981-003']);
  assert.deepEqual(await ids('Dla dorosłych do koszykówki adidas'), ['adidas-own-the-game-3-8913904']);
  assert.deepEqual(await ids('Szare męskie buty biegowe'), ['kalenji-ekiden-one-8351755']);
  assert.deepEqual(await ids('Białe buty męskie Nike'), []);
  assert.deepEqual(await ids('Buty do piłki nożnej'), []);
  assert.deepEqual(await ids('Buty trekkingowe damskie'), []);
  assert.deepEqual(await ids('Czarne buty dla najmłodszych'), ['adidas-grand-court-3-hp3535']);
  assert.deepEqual(await ids('Beżowe sneakersy dla nastolatki'), ['adidas-grand-court-lo-la1021']);
  const kids = await find('Sneakersy dla dzieci');
  assert.ok(kids.length && kids.every(p => p.features.includes('Buty dziecięce')));
});

test('model, wariant i sklep ograniczają wybór niezależnie od siebie', async () => {
  assert.deepEqual((await find('Nike HJ9198-003')).map(p => p.id), [black]);
  assert.deepEqual(await find('Nike HJ9198-012'), []);
  assert.deepEqual(await find('Nike Air Max 90', ['Nike', 'Air Max 90']), []);
  assert.deepEqual(await find('Buty do biegania w Decathlonie', [], ['Nike']), []);
  const scoped = await find('Buty do biegania, tylko adidas', [], ['Decathlon']);
  assert.deepEqual(scoped.map(p => p.id), ['adidas-runblaze-8929086']);
  assert.deepEqual(await find('Buty do biegania w sklepie adidas', [], ['Decathlon']), []);
  const deal = publicProduct(scoped[0]!.id, new PriceBook())!;
  assert.equal(deal.fulfilment, 'unknown');
  assert.equal(deal.totalGrosz, deal.baseGrosz);
});

test('wymóg kosztu wysyłki odrzuca oferty bez potwierdzenia, także gdy opłata ma wynosić zero', async () => {
  const delivered = await find('Czarne buty męskie do biegania z dostawą');
  assert.deepEqual(delivered.map(p => p.id), [black]);
  assert.deepEqual(await find('Nike Revolution 8 z darmową wysyłką'), []);
  assert.deepEqual(await find('Buty adidas z bezpłatną dostawą'), []);
});

test('limit co do grosza uwzględnia dostawę, wyszukanie butów nie przygotowuje płatności', async t => {
  const db = new Registry(':memory:');
  t.after(() => db.close());
  const actor = db.open().session;
  const app = shop(db, async () => ({
    action: 'buy', productId: 'shoes', terms: ['Nike', 'Revolution 8'], recommendation: 'proceed', concerns: [],
  }));
  const before = app.snapshot(actor);
  const offer = reference(black)!.offers[0]!;
  assert.ok(offer.shippingGrosz && offer.imageUrl && offer.rating?.count);
  const total = offer.priceGrosz + offer.shippingGrosz;
  const ask = (limit: number) => app.ask(actor, {
    message: 'Czarne Nike Revolution 8 z dostawą do ' + (limit / 100).toFixed(2).replace('.', ',') + ' zł',
    intent: { kind: 'assist' },
  });
  const exact = await ask(total);
  assert.deepEqual(exact.catalog?.items.map(p => p.id), [black]);
  assert.equal(exact.catalog?.limitGrosz, total);
  assert.equal(exact.proposal, undefined);
  assert.equal(exact.evidence.writes, 0);
  const low = await ask(total - 1);
  assert.equal(low.evidence.reason, 'NO_MATCH');
  assert.equal(low.catalog?.total, 0);
  assert.equal(low.proposal, undefined);
  assert.deepEqual(app.snapshot(actor).wallet, before.wallet);
  assert.deepEqual(app.snapshot(actor).receipts, before.receipts);
});
