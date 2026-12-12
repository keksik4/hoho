import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { shops } from '../../api/market.ts';
import { webOffer } from '../../api/web-offer.ts';

const url = 'https://www.komputronik.pl/product/111111/toster-alfa.html';
const photo = 'https://www.ikea.com/pl/pl/images/products/alpha.jpg';
const lookup = (host: string) => Object.keys(shops).find(key => shops[key] === host);
const offer = {
  '@type': 'Offer', url, price: '119.90', priceCurrency: 'PLN',
  itemCondition: 'https://schema.org/NewCondition', availability: 'https://schema.org/InStock',
};
const product = {
  '@type': 'Product', sku: 'AGDM-111', brand: { '@type': 'Brand', name: 'Alfa' },
  name: 'Toster Alfa 123', image: [photo], offers: offer,
  aggregateRating: { '@type': 'AggregateRating', ratingValue: '4.86', reviewCount: 18 },
};
const ld = (value: object) => '<script type="application/ld+json">' +
  JSON.stringify({ '@context': 'https://schema.org/', ...value }) + '</script>';
const head = (address = url, meta = '') =>
  '<head><link rel="canonical" href="' + address + '">' + meta + '</head>';
const page = (item: object = product) => head() + '<body>' + ld(item) + '</body>';
function html(value: string | ReadableStream<Uint8Array>, address = url, init: ResponseInit = {}) {
  const response = new Response(value, { headers: { 'content-type': 'text/html; charset=utf-8' }, ...init });
  return Object.defineProperty(response, 'url', { value: address });
}

function source(t: TestContext) {
  let payload = html(page());
  const seen: string[] = [];
  t.mock.method(globalThis, 'fetch', async (input: string, init: RequestInit) => {
    seen.push(input);
    assert.equal(init.method, 'GET');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.redirect, 'error');
    assert.equal(init.referrerPolicy, 'no-referrer');
    assert.deepEqual(init.headers, { Accept: 'text/html' });
    assert.ok(init.signal);
    return payload;
  });
  const check = (response: Response, address = url) => {
    payload = response;
    return webOffer(address, lookup);
  };
  return { check, seen };
}

test('samodzielny produkt czyta wyłącznie powiązaną cenę, zdjęcie i ocenę', async t => {
  const { check, seen } = source(t);
  const item = await check(html(page()));
  assert.ok(item);
  assert.equal(item.title, product.name);
  assert.equal(item.brand, 'Alfa');
  assert.ok(Number.isFinite(Date.parse(item.offer.checkedAt)));
  assert.deepEqual(item.offer, {
    url, store: 'Komputronik', priceGrosz: 11990, checkedAt: item.offer.checkedAt,
    imageUrl: photo, rating: { score: 4.86, count: 18 }, condition: 'new',
  });
  assert.deepEqual(seen, [url]);
});

test('graf łączy ofertę po jej własnym odnośniku i nie kopiuje danych z obcych węzłów', async t => {
  const { check, seen } = source(t);
  const bare = { '@type': 'Product', name: 'Prezent Alfa', url, offers: { '@id': '#offer' },
    image: 'https://example.invalid/ad.png', aggregateRating: { '@type': 'AggregateRating', ratingValue: 4, bestRating: 10, ratingCount: 5 } };
  const linked = { ...offer, '@id': '#offer', itemCondition: undefined };
  const graph = (...nodes: object[]) => html(page({ '@graph': [bare, ...nodes] }));
  const result = await check(graph({ ...linked, '@id': '#other', price: 0.01 }, linked));
  assert.equal(result?.brand, 'Inne');
  assert.equal(result?.offer.priceGrosz, 11990);
  assert.equal(result?.offer.rating, undefined);
  assert.equal(result?.offer.condition, undefined);
  assert.equal(result?.offer.imageUrl, undefined);
  assert.equal(await check(graph({ ...linked, '@id': '#other' })), undefined);
  assert.equal(await check(graph(linked, linked)), undefined);
  assert.equal(seen.length, 3);
});

test('grupa MediaMarkt wymaga tego samego numeru, właściwej ceny i bezpośredniego sprzedawcy', async t => {
  const { check } = source(t);
  const card = 'https://mediamarkt.pl/pl/product/_toster-alfa-1111111.html';
  const picture = 'https://assets.mmsrg.com/isr/123/c1/-/ASSET_MMS_123456/fee_786_587_png';
  const terms = { ...offer, url: card, priceSpecification: [
    { '@type': 'UnitPriceSpecification', name: 'Standard price (non-loyalty members)',
      validForMemberTier: { name: 'Non-loyalty members' }, priceCurrency: 'PLN', price: 119.9 },
    { price: 99, name: 'Loyalty' },
  ] };
  const group = { ...product, '@type': 'ProductGroup', sku: '1111111', url: card,
    image: picture, offers: [terms], hasVariant: [{ ...product, offers: { ...terms, price: 1 } }] };
  const read = (object: object) => check(html(head(card) + ld({ '@type': 'BuyAction', object }), card), card);
  const verified = await read(group);
  assert.equal(verified?.offer.imageUrl, picture);
  assert.equal(verified?.offer.priceGrosz, 11990);
  assert.equal(await read({ ...group, sku: '1111112' }), undefined);
  assert.equal(await read({ ...group, offers: { ...terms, price: 99 } }), undefined);
  assert.equal(await read({ ...group, offers: [{ ...terms, seller: { '@type': 'Organization', name: 'Inny sklep' } }] }), undefined);
});

test('IKEA akceptuje kropki w SKU oraz dane zdjęcia i oferty za treścią strony', async t => {
  const { check } = source(t);
  const card = 'https://www.ikea.com/pl/pl/p/lampka-alfa-12345678/';
  const item = { ...product, url: card, sku: '123.456.78', image: { '@type': 'ImageObject', contentUrl: photo },
    offers: { ...offer, url: card, seller: { '@type': 'Organization', name: 'IKEA', url: 'https://www.ikea.com/pl/pl/' } } };
  const body = head(card) + '<body>' + ' '.repeat(1_200_000) + ld(item) + '</body>';
  assert.equal((await check(html(body, card), card))?.offer.imageUrl, photo);
});

test('potwierdzenie rozmiaru wymaga wybranego wariantu Nike, dostępności i jednej ceny', async t => {
  const { check } = source(t);
  const group = 'https://www.nike.com/pl/t/buty-alfa-XYZ';
  const card = group + '/XX1234-100';
  const variant = { '@type': 'Product', '@id': card + '#size-4', mpn: 'XX1234-100',
    image: 'https://static.nike.com/a/images/test/ALFA.png', offers: { ...offer, url: card } };
  const read = (...children: object[]) => check(html(head(group, '<meta property="og:url" content="' + card + '">') +
    ld({ '@type': 'ProductGroup', name: 'Buty Alfa', brand: 'Alfa', url: group, hasVariant: children }), card), card);
  assert.equal((await read(variant))?.offer.priceGrosz, 11990);
  assert.equal(await read({ ...variant, mpn: 'XX1234-102' }), undefined);
  assert.equal(await read({ ...variant, offers: { ...variant.offers, availability: undefined } }), undefined);
  assert.equal(await read(variant, { ...variant, offers: { ...variant.offers, price: 99 } }), undefined);
});

test('metadane Empiku wymagają potwierdzenia karty produktu, dostępności, ceny i waluty', async t => {
  const { check } = source(t);
  const card = 'https://www.empik.com/kubek-alfa,p1234567890,dom-i-ogrod-p';
  const meta = { 'og:type': 'product', 'og:title': 'Kubek Alfa', 'og:url': card,
    'product:retailer_part_no': 'p1234567890', 'product:availability': 'true',
    'product:price:amount': '39.99', 'product:price:currency': 'PLN' };
  const read = (changes: object, extra = '') => check(html(head(card, Object.entries({ ...meta, ...changes })
    .map(([k, v]) => '<meta content="' + v + '" property="' + k + '">').join('')) + extra, card), card);
  assert.equal((await read({}))?.offer.priceGrosz, 3999);
  for (const change of [{ 'og:url': url }, { 'product:availability': 'false' }, { 'product:price:currency': 'EUR' },
    { 'product:retailer_part_no': 'p123456' }, { 'product:price:amount': '' }, { 'product:condition': 'used' }]) {
    assert.equal(await read(change), undefined);
  }
  assert.equal(await read({}, ld({ ...product, offers: { ...offer, url: card, availability: 'OutOfStock' } })), undefined);
});

test('odrzuca niejednoznaczne, niedostępne i warunkowe ceny oraz rozbieżności tożsamości', async t => {
  const { check } = source(t);
  for (const change of [
    { price: 0 }, { price: '119.999' }, { price: '119,99' }, { priceCurrency: 'USD' }, { availability: 'OutOfStock' },
    { availability: undefined }, { seller: { name: 'Obcy sklep' } }, { itemCondition: 'UsedCondition' },
    { priceValidUntil: '2021-01-01' }, { priceSpecification: { priceType: 'StrikethroughPrice' } },
    { priceType: 'ListPrice' }, { validForMemberTier: {} }, { eligibleQuantity: 2 },
    { sku: 'AGDM-222' }, { url: url + '?variant=2' }, { '@type': 'AggregateOffer' },
    { itemOffered: { '@type': 'Product', url: 'https://example.invalid/another-item' } },
  ]) assert.equal(await check(html(page({ ...product, offers: { ...offer, ...change } }))), undefined);
  for (const doc of [
    page({ ...product, url: url + '/other' }), page({ ...product, name: 'Toster używany' }),
    page({ ...product, '@id': url + '/other#product' }),
    page({ ...product, name: 'Kontakt test@example.invalid' }), page({ ...product, offers: [offer, offer] }),
    page({ '@type': 'ItemList', itemListElement: [product] }), head() + ld(product) + ld(product),
    head() + '<!-- ' + ld(product) + ' -->', head() + '<template>' + ld(product) + '</template>',
    head() + '<script>const item=' + JSON.stringify(product) + '</script>', head() + head() + ld(product),
    head(url + '/other') + ld(product), ld(product), head() + '<script type="application/ld+json">{bad}</script>',
  ]) assert.equal(await check(html(doc)), undefined);
});

test('nieznane adresy, zapytania, konta i ścieżki poza kartą nie uruchamiają odczytu', async t => {
  const { seen } = source(t);
  for (const invalid of [
    'http://www.komputronik.pl/product/111111/toster-alfa.html', 'https://example.invalid/produkt/111111',
    'https://127.0.0.1/product/111111/toster-alfa.html', 'https://user@www.komputronik.pl/product/111111/toster-alfa.html',
    'https://www.komputronik.pl:8443/product/111111/toster-alfa.html', 'https://www.mediaexpert.pl/api/test/shop-123',
    'https://www.komputronik.pl/koszyk', url + '?email=x', url + '#tag', url + '?', url.replace('toster', '%74oster'),
  ]) assert.equal(await webOffer(invalid, lookup), undefined);
  assert.equal(await webOffer(url, () => undefined), undefined);
  assert.equal(await webOffer(url, lookup, AbortSignal.abort()), undefined);
  assert.equal(seen.length, 0);
});

test('błędna odpowiedź, przekierowanie i nadmiar danych nie dają wyniku', async t => {
  const { check } = source(t);
  for (const response of [
    html(page(), url, { status: 302 }), html(page(), url + '/redirected'),
    html(page(), url, { headers: { 'content-type': 'text/plain' } }),
    html(page(), url, { headers: { 'content-type': 'text/html', 'content-length': String(4 * 1024 * 1024) } }),
    html(page() + ' '.repeat(3 * 1024 * 1024)),
  ]) assert.equal(await check(response), undefined);
});

test('przerwanie kończy odczyt również przy oczekiwaniu na odpowiedź dostawcy', async t => {
  const abort = new AbortController();
  t.mock.method(globalThis, 'fetch', () => new Promise<never>(() => {}));
  const pending = webOffer(url, lookup, abort.signal);
  abort.abort();
  assert.equal(await pending, undefined);
});

test('po odmowie sklepu kolejne karty tego sklepu nie są pobierane', async t => {
  const { check, seen } = source(t);
  const item = 'https://www.x-kom.pl/p/111111-toster-alfa.html';
  assert.equal(await check(html('', item, { status: 429 }), item), undefined);
  assert.equal(await webOffer(item.replace('111111', '111112'), lookup), undefined);
  assert.deepEqual(seen, [item]);
});
