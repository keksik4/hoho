import assert from 'node:assert/strict';
import test from 'node:test';
import type { Assessment } from '../../api/claude.ts';
import { PriceBook } from '../../api/market.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import type { WebOffer } from '../../api/web-offer.ts';
import { productQuery, webProducts, type WebFinder } from '../../api/web-search.ts';

const request = (searchQuery: string): Assessment => ({
  action: 'buy', productId: 'unknown', recommendation: 'proceed', concerns: [], searchQuery,
});
const site = 'https://www.komputronik.pl';
const link = (n: number) => site + '/product/' + (111111 + n) + '/produkt-alfa.html';
function card(url: string, title: string, priceGrosz = 10_000, brand = 'Philips'): WebOffer {
  return { title, brand, offer: { store: 'Komputronik', url, priceGrosz, checkedAt: '2026-12-12', condition: 'new' } };
}
const toaster = 'toster Philips HD2581';

test('drugie wyszukanie obejmuje wyłącznie dozwolone sklepy spoza pierwszej listy', async () => {
  const calls: string[][] = [];
  const mm = 'https://mediamarkt.pl/pl/product/_gofrownica-1234567.html';
  const find = webProducts(async (query, domains) => {
    assert.equal(query, 'gofrownica');
    calls.push(domains);
    return [{ url: calls.length > 1 ? mm : link(1), title: 'Gofrownica' }];
  }, async url => {
    const item = card(url, 'Gofrownica Philips', url === mm ? 10_099 : 11_099);
    if (url === mm) item.offer.store = 'MediaMarkt';
    return item;
  });
  const result = await find('gofrownica', new PriceBook(), { stores: ['Komputronik', 'MediaMarkt'] });
  assert.deepEqual(calls, [['komputronik.pl', 'mediamarkt.pl'], ['mediamarkt.pl']]);
  assert.deepEqual(result?.catalog?.items[0]?.offers.map(o => o.store), ['MediaMarkt', 'Komputronik']);
});
const item = 'Philips HD2581/00 biały';
const label = item + ' (Toster)';

test('model nie może przekazać wyszukiwarce danych odbiorcy ani budżetu jako nazwy produktu', async t => {
  const db = new Registry(':memory:');
  t.after(() => db.close());
  const actor = db.open().session;
  const sent: string[] = [];
  const finder: WebFinder = async query => { sent.push(query); return undefined; };
  let model = request('');
  const service = shop(db, async () => model, undefined, undefined, undefined, finder);
  const ask = async (message: string, proposed: string) => {
    model = request(proposed);
    const result = await service.ask(actor, { message, intent: { kind: 'assist' } });
    assert.equal(result.evidence.writes, 0);
    assert.equal(result.proposal, undefined);
  };
  const input = 'Ekspres Alfa dla Jana Testowego do 500 zł';
  for (const candidate of ['Ekspres Alfa Jana Testowego', 'Ekspres Alfa 500', 'Jana Testowego', 'Ekspres Alfa Testowego']) {
    await ask(input, candidate);
  }
  await ask('Ekspres Alfa do 500 zł', 'Ekspres Alfa 500');
  await ask('Ekspres Alfa za 1 199,50 zł', 'Ekspres Alfa 199');
  await ask('Ekspres Alfa w Łodzi', 'Ekspres Alfa Łodzi');
  assert.deepEqual(sent, []);
  await ask(input, 'Ekspres Alfa');
  await ask('Szukam tostera Philips HD2581 do 180 zł', toaster);
  assert.deepEqual(sent, ['Ekspres Alfa', toaster]);
});

test('publiczne modele Logitech nie odblokowują numerów telefonów i kart podarunkowych', async () => {
  const title = 'Logitech G502 X Plus (910-006145)';
  const find = webProducts(async () => [{ title, url: link(1) }], async url => card(url, title, 30_000, 'Logitech'));
  for (const sku of ['Logitech G502 X Plus', 'Logitech 910-006145']) {
    assert.equal(productQuery(sku + ' do 300 zł', request(sku)), sku);
    assert.equal(productQuery(sku, request('Logitech')), undefined);
    assert.equal((await find(sku, new PriceBook(), {}))?.catalog?.items[0]?.title, title);
  }
  for (const text of ['G050', 'G200', 'G201', 'Logitech G050', 'Logitech G200', 'Logitech G201', 'Logitech G502 G200',
    'Logitech 910 006 145', 'Logitech 910006145', 'Logitech tel. 910-006145', 'Telefon 910-006145']) {
    assert.equal(productQuery(text, request(text)), undefined, text);
  }
  assert.equal(productQuery('Logitech 910-006145', request('Logitech 910-006146')), undefined);
});

test('etykieta może uzupełnić rodzaj produktu tylko przy zgodnej karcie, marce i modelu', async () => {
  const url = link(1);
  const check = (query: string, hint: string, title: string, brand = 'Philips') =>
    webProducts(async () => [{ url, title: hint }], async () => card(url, title, 13_999, brand))
      (query, new PriceBook(), { limitGrosz: 18_000 });
  const result = await check(toaster, label, item);
  assert.equal(result?.catalog?.items[0]?.title, item);
  assert.equal(result?.catalog?.items[0]?.offers[0]?.priceGrosz, 13_999);
  assert.equal(result?.writes, 0);
  assert.equal(result?.proposal, undefined);
  assert.equal(await check(toaster, label, 'Philips HD2582/00 biały'), undefined);
  assert.equal(await check(toaster, label, 'Philips HD2581/99 biały'), undefined);
  assert.equal(await check(toaster, label, 'Philips XHD2581/00 biały'), undefined);
  assert.equal(await check(toaster, label, 'HD2581/00 biały', 'Inne'), undefined);
  assert.equal(await check(toaster, label, item, 'Inna marka'), undefined);
  assert.equal(await check(toaster, item + ' (Czajnik)', item), undefined);
  assert.equal(await check(toaster, 'Pokrywa do tostera ' + label, item), undefined);
  assert.equal(await check('toster Philips', label, item), undefined);
  assert.equal(await check('czarny Philips HD2581', item + ' czarny', item), undefined);
});

test('tańsza część pasująca do urządzenia nie jest tym urządzeniem', async () => {
  for (const part of ['Pokrywa', 'Część', 'Zamiennik', 'Torba', 'Bateria', 'Podstawa']) {
    const title = part + ' do tostera Philips HD2581';
    const find = webProducts(async () => [{ url: link(1), title }, { url: link(2), title: toaster }],
      async url => url === link(1) ? card(url, title, 2000) : card(url, toaster));
    const device = await find(toaster, new PriceBook(), {});
    assert.deepEqual(device?.catalog?.items.map(p => p.title), [toaster], title);
    assert.deepEqual((await find(title, new PriceBook(), {}))?.catalog?.items.map(p => p.title), [title]);
  }
});

test('kategorie, duplikaty i niedozwolone ścieżki nie zużywają limitu czterech kart na sklep', async () => {
  const links = [site + '/category/agd', site + '/listing/gofrownice', link(0) + '?tracking=1',
    link(1), link(1), link(2), link(3), link(4), link(5)];
  const visited: string[] = [];
  const find = webProducts(async () => links.map(url => ({ url, title: 'Gofrownica' })), async url => {
    visited.push(url);
    return card(url, 'Gofrownica Philips', url === link(1) ? 25_001 : 25_000);
  });
  const result = await find('gofrownica', new PriceBook(), { stores: ['Komputronik'], limitGrosz: 25_000 });
  assert.deepEqual(visited, [link(1), link(2), link(3), link(4)]);
  assert.deepEqual(result?.catalog?.items.flatMap(p => p.offers.map(o => o.url)), [link(2)]);
});
