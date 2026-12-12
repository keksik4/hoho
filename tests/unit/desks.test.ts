import { strict as assert } from 'node:assert';
import test from 'node:test';
import { market, PriceBook } from '../../api/market.ts';
import { Registry } from '../../api/repository.ts';
import { search } from '../../api/search.ts';
import { shop } from '../../api/service.ts';

async function find(input: string, limitGrosz: number, terms: string[] = []) {
  const out = await search(new PriceBook(), { kind: 'search', category: 'desk', terms, limitGrosz },
    input, { kind: 'assist', stores: ['IKEA'] });
  assert.equal(out.writes, 0);
  assert.equal(out.proposal, undefined);
  assert.ok(out.catalog);
  return out.catalog.items;
}

test('każde biurko IKEA łączy numer artykułu i zdjęcie tego samego wariantu z publiczną ofertą', () => {
  const desks = market.filter(i => i.category === 'desk' && i.brand === 'IKEA');
  assert.ok(desks.length);
  const images = new Set<string>();
  const variants = new Set<string>();
  for (const desk of desks) {
    const listing = desk.offers.find(o => o.store === 'IKEA');
    assert.ok(listing?.imageUrl);
    const sku = desk.id.split('-').at(-1);
    assert.match(sku!, /^s?\d{8}$/);
    const page = new URL(listing.url);
    assert.equal(page.origin, 'https://www.ikea.com');
    assert.ok(page.pathname.startsWith('/pl/pl/p/') && page.pathname.endsWith('-' + sku + '/'));
    const slug = page.pathname.slice('/pl/pl/p/'.length, -('-' + sku + '/').length);
    assert.ok(listing.imageUrl.startsWith('https://www.ikea.com/pl/pl/images/products/' + slug + '__'));
    images.add(listing.imageUrl);
    variants.add(desk.title);
  }
  assert.equal(variants.size, desks.length);
  assert.equal(images.size, desks.length);
});

test('rozmiar MICKE wyznacza cenę, opinie i kartę produktu, tańszy wariant nie zastępuje droższego', async t => {
  const [small] = await find('Białe biurko IKEA MICKE 105x50 cm', 40_000, ['MICKE']);
  const [wide] = await find('Białe biurko IKEA MICKE 142x50 cm', 50_000, ['MICKE']);
  assert.ok(small && wide);
  assert.notEqual(small.id, wide.id);
  assert.deepEqual(await find('Biurko IKEA MICKE 142x50 cm', 40_000, ['MICKE']), []);
  const offer = small.offers[0]!;
  assert.equal(offer.priceGrosz, 34_900);
  assert.equal(offer.shippingGrosz, undefined);
  assert.notDeepEqual(offer.rating, wide.offers[0]?.rating);
  const registry = new Registry(':memory:');
  t.after(() => registry.close());
  const actor = registry.open().session;
  const app = shop(registry, async () => ({ action: 'buy', productId: 'desk', recommendation: 'proceed', concerns: [] }));
  const before = app.snapshot(actor);
  const answer = await app.ask(actor, { message: 'Przygotuj zakup.', intent: { kind: 'buy', productId: small.id, limitGrosz: 40_000 } });
  assert.equal(answer.evidence.reason, 'CONSENT_REQUIRED');
  assert.equal(answer.evidence.writes, 0);
  const deal = answer.proposal?.deal;
  assert.equal(deal?.url, offer.url);
  assert.equal(deal?.totalGrosz, offer.priceGrosz);
  assert.equal(deal?.fulfilment, 'unknown');
  assert.deepEqual(deal?.rating, offer.rating);
  assert.equal(deal?.checkedAt, offer.checkedAt);
  assert.deepEqual(app.snapshot(actor).wallet, before.wallet);
});

test('biurka gamingowe stosują cenę dla wszystkich klientów, bez warunku członkostwa', async () => {
  // The public listings on 12 December distinguish the regular price from IKEA Family.
  for (const [model, standard, member] of [['UTESPELARE', 59_900, 49_900], ['UTVISNING', 49_900, 39_900]] as const) {
    const input = 'Biurko gamingowe IKEA ' + model;
    assert.deepEqual(await find(input, member, [model]), []);
    const [item] = await find(input, standard, [model]);
    assert.equal(item?.offers[0]?.priceGrosz, standard);
    assert.ok(item?.title.includes(model));
  }
});

test('typ biurka ma potwierdzenie w opisie, również gdy model pominął wymagania', async () => {
  const games = await find('Biurko gamingowe IKEA', 60_000);
  assert.ok(games.length > 0 && games.every(i => i.features.some(s => s.includes('gamingowe'))));
  assert.deepEqual((await find('Black gaming desk', 60_000)).map(i => i.id), ['ikea-utespelare-80507627']);
  const kids = await find('Biurko dla dziecka', 40_000, ['dla dziecka']);
  assert.ok(kids.length > 0 && kids.every(i => i.features.includes('Dla dzieci')));
  const electric = await find('Biurko elektryczne z regulacją wysokości', 100_000, ['elektryczne']);
  assert.deepEqual(electric.map(i => i.id), ['ikea-trotten-s39621881']);
  assert.deepEqual(await find('Regulowane biurko MICKE', 60_000, ['regulowane']), []);
  assert.deepEqual(await find('Blat do biurka MICKE', 60_000), []);
  assert.deepEqual(await find('Biurko narożne IKEA', 52_899), []);
  const [corner] = await find('Biurko narożne IKEA', 52_900);
  assert.equal(corner?.id, 'ikea-kjellarne-20613678');
  assert.equal(corner?.offers[0]?.priceGrosz, 54_900);
  assert.equal(corner?.offers[0]?.coupon?.discountGrosz, 2_000);
});

test('wymiary pozostają ograniczeniem nawet przy znaku mnożenia i oddzielnych limitach', async () => {
  const request = 'Biurko IKEA LAGKAPTEN / ALEX 140 × 60 cm';
  assert.deepEqual((await find(request, 60_000, ['140 × 60 cm'])).map(i => i.id), ['ikea-lagkapten-alex-s99431982']);
  assert.deepEqual(await find(request, 50_000), []);
  const small = await find('Biurko ALEX o szerokości do 120cm', 60_000, ['120cm']);
  assert.deepEqual(small.map(i => i.id), ['ikea-alex-10473555']);
  assert.deepEqual(await find('Biurko MICKE głębokość do 45 cm', 60_000), []);
  assert.deepEqual(await find('Biurko MICKE 105x50x75 cm', 60_000), []);
});
