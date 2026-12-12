import { strict as assert } from 'node:assert';
import test, { type TestContext } from 'node:test';
import { publicDiscovery } from '../../api/discovery.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';

// Synthetic fixtures only. Mock fetch before the first lookup in every test.
const mm = 'https://mediamarkt.pl/pl/';
const category = mm + 'category/czajniki-elektryczne-25689.html';
const url = mm + 'product/_czajnik-alfa-1111111.html';
const image = 'https://assets.mmsrg.com/isr/166325/c1/-/ASSET_MMS_123456/fee_786_587_png';
const item = {
  '@type': 'Product', name: 'Czajnik Alfa', url,
  offers: { '@type': 'Offer', priceCurrency: 'PLN', price: 99.95 },
};
const offer = {
  ...item.offers, url, itemCondition: 'https://schema.org/NewCondition', availability: 'https://schema.org/InStock',
  addOn: [{ '@type': 'Offer', price: 1.99, priceCurrency: 'PLN' }],
};
const product = { ...item, '@type': 'ProductGroup', sku: '1111111', image: [image], offers: offer };
const json = (value: object) => '<script type="application/ld+json">' + JSON.stringify({
  '@context': 'https://schema.org', ...value,
}) + '</script>';
const head = (canonical: string, content: string, body = '') =>
  '<html><head><link rel="canonical" href="' + canonical + '">' + content + '</head><body>' + body + '</body></html>';
const list = (items: object[] = [item]) => head(category, json({
  '@type': 'ItemList', itemListElement: items.map((item, index) => ({ '@type': 'ListItem', position: index + 1, item })),
}));
const detail = (object: object = product) => head(url, json({ '@type': 'BuyAction', object }));
function html(path: string, page: string, options: ResponseInit = {}) {
  const response = new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8' }, ...options });
  Object.defineProperty(response, 'url', { value: path });
  return response;
}
function offline(t: TestContext, read: (path: string) => Response | Promise<Response> =
  path => html(path, path === category ? list() : detail())) {
  const calls: { path: string; init: RequestInit }[] = [];
  t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit) => {
    calls.push({ path, init });
    return read(path);
  });
  return calls;
}

test('tylko stała kategoria i jej karta, bez rozmowy, nazwiska, sklepowych parametrów oraz zakupu', async t => {
  const calls = offline(t);
  const discover = publicDiscovery();
  const before = Date.now();
  const [a, b] = await Promise.all([
    discover('Znajdź czajnik dla Anny Kowalskiej. Kod G200. Limit 120 zł', { limitGrosz: 12_000 }),
    discover('Czajnika szukam w MediaMarkt', { stores: ['MediaMarkt'] }),
  ]);
  assert.deepEqual(a, b);
  assert.equal(a.length, 1);
  assert.deepEqual(a[0], { kind: 'reference', title: item.name, store: 'MediaMarkt', url,
    checkedAt: a[0]!.checkedAt, priceGrosz: 9_995, imageUrl: image });
  assert.ok(Date.parse(a[0]!.checkedAt) >= before && Date.parse(a[0]!.checkedAt) <= Date.now());
  a[0]!.title = 'Zmieniona nazwa';
  assert.equal((await discover('czajnik', { limitGrosz: 9_995 }))[0]?.title, item.name);
  assert.deepEqual(await discover('czajnik', { limitGrosz: 9_994 }), []);
  assert.deepEqual(await discover('czajnik marki Beta', { terms: ['Beta'] }), []);
  assert.equal((await discover('czajnik Alfa', { terms: ['Alfa', 'nieobecna marka'] }))[0]?.url, url);
  assert.deepEqual(calls.map(c => c.path), [category, url]);
  for (const { init } of calls) {
    assert.equal(init.method, 'GET');
    assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.referrerPolicy, 'no-referrer');
    assert.deepEqual(init.headers, { Accept: 'text/html' });
    assert.equal(init.body, undefined);
  }
});

test('nieznane, używane, wieloznaczne i wykluczone zapytania zostają lokalnie', async t => {
  const calls = offline(t);
  const discover = publicDiscovery();
  for (const input of ['Słuchawki', 'Rower', 'Nie chcę czajnika', 'czajnik i żelazko', 'aparat słuchowy',
    'używane odkurzacze', 'czajnik na Allegro', 'zabawka dla psa', 'szukam aparatu słuchowego',
    'piłka tenisowa', 'krzyżówka', 'x'.repeat(2001) + ' czajnik']) {
    assert.deepEqual(await discover(input), []);
  }
  assert.deepEqual(await discover('czajnik', { stores: ['Empik'] }), []);
  for (const limitGrosz of [0, -5, 0.9, NaN, Infinity, 10_000_001]) {
    assert.deepEqual(await discover('czajnik', { limitGrosz }), []);
  }
  assert.deepEqual(calls, []);
});

test('serwer i odczyt sklepowy respektują jednocześnie cenę, markę, sklep i prywatność', async t => {
  const calls = offline(t);
  const registry = new Registry(':memory:');
  t.after(() => registry.close());
  const actor = registry.open().session;
  const app = shop(registry, async ({ message }) => ({
    action: 'buy', recommendation: 'proceed', concerns: [], productId: 'unknown',
    terms: [message.includes('Beta') ? 'Beta' : 'Alfa'],
  }), undefined, undefined, publicDiscovery());
  const ask = (message: string, stores?: string[]) => app.ask(actor, { message, intent: { kind: 'assist', stores } });
  assert.equal((await ask('Czajnik Alfa w Empiku')).references, undefined);
  assert.equal((await ask('Czajnik Alfa w MediaMarkt', ['Empik'])).references, undefined);
  assert.equal((await ask('Czajnik Alfa i prywatny PIN 0000')).references, undefined);
  assert.equal(calls.length, 0);
  const answer = await ask('Szukam czajnika Alfa dla siostry za 99,95 zł w MediaMarkt', ['MediaMarkt']);
  assert.equal(answer.references?.[0]?.url, url);
  assert.equal(answer.proposal, undefined);
  assert.equal((await ask('Czajnik Alfa do 99,94 zł')).references, undefined);
  assert.equal((await ask('Czajnik Beta do 150 zł')).references, undefined);
  assert.deepEqual(calls.map(c => c.path), [category, url]);
});

test('zainteresowania i odmiany polskich nazw prowadzą tylko do wskazanych działów', async t => {
  const calls = offline(t, path => html(path, '<html></html>'));
  const discover = publicDiscovery();
  const paths = [
    ['prezent dla miłośnika fotografii', 'aparaty-cyfrowe-25801'],
    ['chcę coś do gotowania', 'garnki-26193'], ['ekspres do kawy', 'ekspresy-cisnieniowe-25687'],
    ['żelazka', 'zelazka-25717'], ['odkurzacz', 'odkurzacze-bezprzewodowe-36934'],
    ['fotel dla gracza', 'fotele-gamingowe-49896'],
  ] as const;
  for (const [phrase] of paths) await discover(phrase);
  assert.deepEqual(calls.map(c => c.path), paths.map(([, slug]) => mm + 'category/' + slug + '.html'));
});

test('adres oferty pochodzi z właściwej kategorii, bez obcych hostów, parametrów i reklam', async t => {
  const invalid = [
    url.replace('https:', 'http:'), url.replace('mediamarkt.pl', 'mediamarkt.pl.example.invalid'),
    url + '?tracking=1', url + '#sekcja', url.replace('/product/', '/category/'),
    'https://mediamarkt.pl/pl/product/_czajnik-%2e-1111111.html',
  ];
  const bad = list([...invalid.map(url => ({ ...item, url })), { ...item, name: 'Inny produkt' },
    { ...item, sku: 123 }, { ...item, name: 'Czajnik ' + 'x'.repeat(185) },
    { ...item, name: 'Czajnik <a>' }, { ...item, name: 'Czajnik używany' }]);
  const calls = offline(t, path => html(path, bad));
  assert.deepEqual(await publicDiscovery()('czajnik'), []);
  assert.deepEqual(calls.map(c => c.path), [category]);
});

test('potwierdzenie wymaga jednej karty tego samego modelu, SKU, kwoty PLN i stanu nowego', async t => {
  let card = '';
  offline(t, path => html(path, path === category ? list() : card));
  for (card of [
    detail({ ...product, name: 'Czajnik Beta' }), detail({ ...product, sku: '1212121' }),
    detail({ ...product, url: 'https://example.invalid' }), detail({ ...product, offers: undefined }),
    detail({ ...product, offers: { ...offer, url: url + '?sale=true' } }),
    detail({ ...product, offers: { ...offer, sku: 2222222 } }),
    detail({ ...product, offers: { ...offer, price: 99.94 } }),
    detail({ ...product, offers: { ...offer, priceCurrency: 'USD' } }),
    detail({ ...product, offers: { ...offer, availability: 'https://schema.org/OutOfStock' } }),
    detail({ ...product, offers: { ...offer, itemCondition: 'https://schema.org/UsedCondition' } }),
    detail({ ...product, offers: { ...offer, validForMemberTier: 'club' } }),
    detail({ ...product, offers: { ...offer, priceSpecification: [{ price: 99.95 }] } }),
    head(url + '?other', json(product)), head(url, json(product) + json(product)),
    head(url, '<!--' + json(product) + '-->'), head(url, '<script>' + json(product) + '</script>'),
    head(url, json({ '@type': 'ItemList', itemListElement: [product] })),
    head(url, '<link rel="canonical" href="' + url + '">' + json(product)),
  ]) assert.deepEqual(await publicDiscovery()('czajnik'), []);
  card = detail({ ...product, image: ['https://example.invalid/photo'] });
  const clean = await publicDiscovery()('czajnik');
  assert.equal(clean.length, 1);
  assert.equal(clean[0]?.imageUrl, undefined);
});

test('sprzeczne ceny tej samej karty w dziale zatrzymują kolejne odczyty', async t => {
  const calls = offline(t, p => html(p, list([item, { ...item, offers: { ...item.offers, price: 99.96 } }])));
  assert.deepEqual(await publicDiscovery()('czajnik'), []);
  assert.deepEqual(calls.map(c => c.path), [category]);
});

const origin = 'https://www.empik.com';
const empikCategory = origin + '/zabawki/klocki';
const path = '/klocki-beta,p1612345678,zabawki-p';
const anchor = '<a title="Klocki Beta &nbsp;-&nbsp;Beta" class="seoTitle" itemprop="url" href="' + path +
  '" data-product-id="p1612345678">Klocki Beta</a>';
const metadata = {
  'og:url': origin + path, 'og:type': 'product', 'og:title': 'Klocki Beta',
  'product:availability': 'true', 'product:retailer_part_no': 'p1612345678',
  'product:price:amount': '', 'product:premium_price:amount': '15.00',
};
const meta = (attrs: object) => Object.entries(attrs).map(([name, value]) =>
  '<meta property="' + name + '" content="' + value + '">').join('');

test('Empik pokazuje odnośnik dopiero po weryfikacji karty, bez niesprawdzonej ceny i bez obchodzenia limitu', async t => {
  let productMeta = meta(metadata);
  const calls = offline(t, p => html(p, p === empikCategory
    ? head(empikCategory, '', anchor + '<div itemprop="price" content="19.99"></div>')
    : head(origin + path, productMeta)));
  const discover = publicDiscovery();
  const result = await discover('Interesują mnie klocki pod choinkę w Empiku');
  assert.equal(result.length, 1);
  assert.equal(result[0]?.url, origin + path);
  assert.equal(result[0]?.priceGrosz, undefined);
  assert.equal(result[0]?.store, 'Empik');
  assert.deepEqual(await discover('klocki', { limitGrosz: 10_000 }), []);
  assert.deepEqual(calls.map(c => c.path), [empikCategory, origin + path]);
  for (const altered of [
    { 'og:title': 'Klocki inne' }, { 'og:type': 'article' }, { 'og:url': origin },
    { 'product:retailer_part_no': 'p1612345679' }, { 'product:availability': 'false' },
  ]) {
    productMeta = meta({ ...metadata, ...altered });
    assert.deepEqual(await publicDiscovery()('klocki'), []);
  }
});

test('wyłącza źródło po odmowie sklepu i nie przechodzi przez przekierowania ani duże odpowiedzi', async t => {
  let get = (p: string) => html(p, '', { status: 429 });
  const calls = offline(t, p => get(p));
  const discover = publicDiscovery();
  assert.deepEqual(await discover('czajnik'), []);
  assert.deepEqual(await discover('żelazko'), []);
  assert.equal(calls.length, 1);
  for (get of [
    (p: string) => html(p, list(), { status: 302 }),
    (p: string) => html(p, list(), { headers: { 'Content-Type': 'application/json' } }),
    (p: string) => html(p, list(), { headers: { 'Content-Type': 'text/html', 'Content-Length': '4000000' } }),
    () => html(url, list()), () => { throw new Error('DANE_ZEWNETRZNE'); },
  ]) assert.deepEqual(await publicDiscovery()('czajnik'), []);
  assert.equal(calls.length, 6);
});

test('wspólny termin kończy nawet zapytanie bez odpowiedzi', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calls = offline(t, () => new Promise<Response>(() => {}));
  const waiting = publicDiscovery()('czajnik');
  t.mock.timers.tick(5_001);
  assert.deepEqual(await waiting, []);
  assert.equal(calls[0]?.init.signal?.aborted, true);
});
