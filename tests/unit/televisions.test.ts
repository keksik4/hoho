import { strict as assert } from 'node:assert';
import test from 'node:test';
import { market, PriceBook, publicProduct } from '../../api/market.ts';
import { search } from '../../api/search.ts';
import { simulatedTotal } from '../../shared/shipping.ts';

async function find(input: string, terms: string[] = [], limitGrosz?: number) {
  const result = await search(new PriceBook(), {
    kind: 'search', category: 'tv', terms, ...(limitGrosz ? { limitGrosz } : {}),
  }, input, { kind: 'assist' });
  assert.equal(result.writes, 0);
  assert.equal(result.proposal, undefined);
  assert.ok(result.catalog);
  return result.catalog.items;
}

test('telewizory w budżecie 2000 zł obejmują różne przekątne oraz zweryfikowane sklepy', async () => {
  const tvs = market.filter(i => i.category === 'tv');
  const images = new Set(tvs.map(i => i.offers.find(o => o.imageUrl)?.imageUrl));
  assert.ok(!images.has(undefined) && images.size === tvs.length);
  const items = await find('Telewizor do 2000 zł', ['Telewizor'], 200_000);
  assert.ok(items.length >= 4);
  assert.ok(items.every(i => simulatedTotal(i.offers[0]!) <= 200_000));
  for (const size of ['32 cale', '43 cale', '50 cali', '55 cali']) {
    assert.ok(items.some(i => i.features.includes(size)), size);
  }
  const stores = new Set(items.flatMap(item => item.offers.map(o => o.store)));
  for (const store of ['MediaMarkt', 'Komputronik', 'Media Expert']) assert.ok(stores.has(store));
});

test('przekątna z cech nie miesza się z częstotliwością, numerem modelu ani inną serią OLED', async () => {
  for (const query of ['TV LG OLED 55 cali', 'Telewizor LG OLED 55"', 'LG OLED 55-calowy', 'LG OLED 55″ 4K']) {
    const items = await find(query, [query]);
    assert.equal(items.length, 1, query);
    assert.match(items[0]!.title, /\bOLED55B65LA\b/);
  }
  const compact = await find('Telewizor 43-calowy', ['telewizor', '43-calowy']);
  assert.ok(compact.length > 1 && compact.every(item => item.features.includes('43 cale')));
  const mini = await find('Telewizor MiniLED 50 cali', ['MiniLED']);
  assert.deepEqual(mini.map(i => i.brand), ['HISENSE']);
  assert.match(mini[0]!.title, /\b50E8S\b/);
  assert.deepEqual(await find('TV OLED 55 cali 60 Hz'), []);
  assert.deepEqual(await find('Telewizor QLED 43 cale 120 Hz'), []);
  const range = await find('Telewizor 4K od 43 cali do 50 cali', ['4K', '43 cali', '50 cali']);
  assert.ok(range.length && range.every(item => ['43 cale', '50 cali'].some(size => item.features.includes(size))));
});

test('model, wariant regionalny i sklep pozostają wiążące', async () => {
  const philips = await find('Telewizor Philips 32PQS6901/12', ['Philips', '32PQS6901/12']);
  assert.equal(philips.length, 1);
  assert.equal(philips[0]!.offers.length, 2);
  assert.match(philips[0]!.title, /32PQS6901\/12/);
  for (const query of ['Philips 32PQS6901/10', 'TCL 55P7L 65"', 'Pilot do TV TCL 55P7L', 'Uchwyt do telewizora LG OLED']) {
    assert.deepEqual(await find(query), [], query);
  }
  const tcl = await find('Telewizor TCL 32S5L Android TV z darmową dostawą');
  assert.deepEqual(tcl.flatMap(i => i.offers.map(o => o.store)), ['Media Expert']);
  assert.equal((await find('Telewizor TCL 32S5L w Komputroniku'))[0]!.offers[0]!.shippingGrosz, undefined);
});

test('oferta uwzględnia kod sHoHop przy limicie co do grosza i zachowuje cenę źródła', async () => {
  const request = 'Telewizor Hisense 43A6S';
  const [tv] = await find(request, ['43A6S'], 130_000);
  assert.ok(tv);
  const [first, second] = tv.offers;
  assert.ok(first && second);
  assert.equal(first.store, 'Media Expert');
  assert.equal(first.priceGrosz, 129_999);
  assert.equal(second.store, 'MediaMarkt');
  assert.equal(second.priceGrosz, 129_900);
  assert.ok(first.coupon?.simulated);
  const cost = simulatedTotal(first);
  assert.ok(cost < simulatedTotal(second));
  const [atLimit] = await find(request, [], cost);
  assert.ok(atLimit);
  // The other store remains visible for comparison. Only the first deal fits.
  assert.equal(atLimit.offers[0]!.url, first.url);
  const deals = publicProduct(atLimit.id, new PriceBook())?.deals;
  assert.deepEqual(deals?.filter(o => o.totalGrosz <= cost).map(o => [o.merchant, o.totalGrosz]), [[first.store, cost]]);
  assert.deepEqual(await find(request + ' w MediaMarkt', [], cost), []);
  assert.deepEqual(await find(request, [], cost - 1), []);
});
