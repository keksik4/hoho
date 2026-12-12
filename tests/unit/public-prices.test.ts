import assert from 'node:assert/strict';
import test from 'node:test';
import { market } from '../../api/market.ts';
import { publicPrices } from '../../api/public-prices.ts';
import type { CatalogOffer } from '../../shared/shop.ts';

const offers = market.flatMap(item => item.offers.filter(o => o.condition === 'new'));
const sony = offers.find(o => o.store === 'MediaMarkt' && o.url.endsWith('-1473482.html'))!;
const ordinary = {
  '@type': 'UnitPriceSpecification', name: 'Standard price (non-loyalty members)',
  validForMemberTier: { name: 'Non-loyalty members' }, priceCurrency: 'PLN', price: '299.99',
};
const primary = {
  '@type': 'Offer', priceCurrency: 'PLN', price: 299.99, availability: 'https://schema.org/InStock',
  itemCondition: 'https://schema.org/NewCondition', url: sony.url,
  addOn: [{ '@type': 'Offer', price: 1.99, priceCurrency: 'PLN' }],
  priceSpecification: [ordinary, { name: 'Loyalty', price: 15 }],
};
const product = {
  '@type': 'ProductGroup', sku: '1473482', name: 'Słuchawki Sony WH-CH720N', url: sony.url, offers: primary,
  hasVariant: [{ '@type': 'Product', sku: '1473481', offers: { ...primary, price: 199 } }],
};
const tag = (data: object) => '<script type="application/ld+json">' + JSON.stringify({
  '@context': 'https://schema.org/', ...data,
}) + '</script>';
const action = (object: object) => tag({ '@type': 'BuyAction', object });
const html = (content = action(product), canonical = sony.url) =>
  '<html><head><link href="' + canonical + '" rel="canonical">' + content + '</head><body></body></html>';

function response(body: BodyInit, options: ResponseInit = {}, url = sony.url) {
  const page = new Response(body, { headers: { 'Content-Type': 'text/html; charset=UTF-8' }, ...options });
  Object.defineProperty(page, 'url', { value: url });
  return page;
}

test('tylko adresy nowych ofert z katalogu, bez prywatnych danych i śledzenia przekierowań', async t => {
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls.push(url);
    assert.deepEqual(init.headers, { Accept: 'text/html' });
    assert.equal(init.redirect, 'error');
    assert.equal(init.method, 'GET');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.referrerPolicy, 'no-referrer');
    assert.equal(init.body, undefined);
    return response(html());
  });
  const refresh = publicPrices();
  const used = market.flatMap(item => item.offers).find(o => o.condition === 'used')!;
  const wrong: CatalogOffer[] = [
    { ...sony, url: sony.url + '?search=tekst' }, { ...sony, url: 'https://example.invalid/' },
    { ...sony, url: sony.url + '#test' }, { ...sony, condition: 'used' }, { ...sony, store: 'Inny' },
    { ...used, condition: 'new' },
  ];
  assert.equal((await refresh(wrong)).size, 0);
  assert.deepEqual(calls, []);
  const before = Date.now();
  const [a, b] = await Promise.all([refresh([sony, sony]), refresh([sony])]);
  assert.deepEqual(calls, [sony.url]);
  const quote = a.get(sony.url)!;
  assert.equal(quote.priceGrosz, 29999);
  assert.ok(Date.parse(quote.checkedAt) >= before && Date.parse(quote.checkedAt) <= Date.now());
  assert.deepEqual(quote, b.get(sony.url));
  quote.priceGrosz = 1;
  assert.equal((await refresh([sony])).get(sony.url)?.priceGrosz, 29999);
  assert.equal(calls.length, 1);
});

test('pomija obce SKU, zagnieżdżone rekomendacje, warianty i strony bez jednoznacznego produktu', async t => {
  let page = '';
  t.mock.method(globalThis, 'fetch', async () => response(page));
  for (page of [
    html(action({ ...product, sku: '1473481' })),
    html(action({ ...product, sku: undefined })),
    html(action({ ...product, name: 'Słuchawki innej marki' })),
    html(action({ ...product, url: sony.url + '/other' })),
    html(action(product), sony.url + '?lang=en'),
    html(action(product) + action(product)),
    html(tag({ '@type': 'ItemList', itemListElement: [product] })),
    html(action({ ...product, offers: undefined })),
    html('<!-- ' + action(product) + ' -->'), html('<script type="application/ld+json">{bad}</script>'),
    html('<script>const text = "' + action(product) + '";</script>'),
    html('<script>'.repeat(2000)),
    '<head>' + action(product) + '</head>',
  ]) {
    assert.equal((await publicPrices()([sony])).size, 0);
  }
  page = html(tag({ ...product, '@type': 'Product' }));
  assert.equal((await publicPrices()([sony])).get(sony.url)?.priceGrosz, 29999);
});

test('wyłącznie pojedyncza dostępna oferta za pełną cenę PLN, bez rat i warunkowych rabatów', async t => {
  let page = '';
  t.mock.method(globalThis, 'fetch', async () => response(page));
  for (const change of [
    { price: 0 }, { price: 299.999 }, { price: '299,99' }, { price: '299.99 PLN' },
    { priceCurrency: 'EUR' }, { availability: 'OutOfStock' }, { itemCondition: 'UsedCondition' },
    { priceValidUntil: '2000-01-02' }, { priceValidUntil: '2099-02-31' },
    { url: sony.url + '?other' }, { '@type': 'AggregateOffer' },
    { validForMemberTier: {} }, { price: 9.99 }, { priceSpecification: [{ price: 9.99 }] },
    { priceSpecification: [ordinary, ordinary] }, { eligibleQuantity: 3 },
  ]) {
    page = html(action({ ...product, offers: { ...primary, ...change } }));
    assert.equal((await publicPrices()([sony])).size, 0);
  }
  page = html(action({ ...product, offers: [primary, primary] }));
  assert.equal((await publicPrices()([sony])).size, 0);
});

test('brak odświeżenia po błędzie, zmianie adresu, innym typie treści i przekroczeniu rozmiaru', async t => {
  const pages = [
    response(html(), { status: 302 }), response(html(), { status: 404 }),
    response(html(), {}, 'https://example.invalid/'), response(html(), { headers: { 'Content-Type': 'text/plain' } }),
    response(html(), { headers: { 'Content-Type': 'text/html', 'Content-Length': '4000000' } }),
    response(html() + ' '.repeat(3 * 1024 * 1024)),
  ];
  t.mock.method(globalThis, 'fetch', async () => {
    const next = pages.shift();
    if (!next) throw new Error('test');
    return next;
  });
  const count = pages.length + 1;
  for (let i = 0; i < count; i++) assert.equal((await publicPrices()([sony])).size, 0);
  assert.equal(pages.length, 0);
});

test('pamięć przez 15 minut nie zmienia daty, a po odmowie pomija inne karty tego sklepu', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    return response(html(), { status: calls === 1 ? 200 : 403 });
  });
  const refresh = publicPrices();
  const first = await refresh([sony]);
  assert.equal(first.size, 1);
  t.mock.timers.tick(899999);
  assert.deepEqual(await refresh([sony]), first);
  assert.equal(calls, 1);
  t.mock.timers.tick(1);
  const other = offers.find(o => o.store === sony.store && o.url !== sony.url)!;
  assert.equal((await refresh([sony, other])).size, 0);
  assert.equal(calls, 2);
});

test('wspólny termin trzech sekund kończy serię mimo oczekujących odpowiedzi', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const signals: AbortSignal[] = [];
  t.mock.method(globalThis, 'fetch', (_url: string, init: RequestInit) => new Promise<Response>((_, reject) => {
    const signal = init.signal!;
    signals.push(signal);
    signal.addEventListener('abort', () => reject(new Error('anulowano')), { once: true });
  }));
  const outcome = publicPrices()(offers.filter(o => o.store === 'MediaMarkt').slice(0, 6));
  t.mock.timers.tick(3000);
  assert.equal((await outcome).size, 0);
  assert.equal(signals.length, 1);
  assert.ok(signals[0]!.aborted);
});

test('maksymalnie sześć kart, trzy sklepy równolegle i jedno połączenie na sklep', async t => {
  const active = new Set<string>();
  let duplicate = false, peak = 0, calls = 0;
  const samples = [...new Map(offers.map(o => [o.store, o])).values()];
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    calls++;
    const host = new URL(url).hostname;
    if (active.has(host)) duplicate = true;
    active.add(host);
    peak = Math.max(peak, active.size);
    await new Promise<void>(resolve => setImmediate(resolve));
    active.delete(host);
    return response('pusto', {}, url);
  });
  assert.equal((await publicPrices()([sony, ...offers.filter(o => o.store === sony.store && o.url !== sony.url).slice(0, 1),
    ...samples.filter(o => o.store !== sony.store)])).size, 0);
  assert.equal(calls, 6);
  assert.equal(peak, 3);
  assert.equal(duplicate, false);
});
