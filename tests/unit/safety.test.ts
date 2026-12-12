import { strict as assert } from 'node:assert';
import test from 'node:test';
import { PriceBook, reference, selection, shops } from '../../api/market.ts';
import { assessItem, controlAd, descriptionSafety, offerSafety } from '../../api/safety.ts';
import type { CatalogItem, CatalogOffer } from '../../shared/shop.ts';
import { isControlAd, isOfferSafety } from '../../shared/safety.ts';

const now = new Date('2026-12-12T13:00:00Z');
const sources = { A: 'a.invalid', B: 'b.invalid', C: 'a.invalid' };
const first: CatalogOffer = {
  store: 'A', url: 'https://a.invalid/item', priceGrosz: 24_900, checkedAt: '2026-12-12',
  rating: { score: 4.7, count: 18 }, condition: 'new', shippingGrosz: 900,
};
const other: CatalogOffer = { ...first, store: 'B', url: 'https://b.invalid/item', priceGrosz: 27_901 };
const verified = [first, other];

test('cena bazowa, koszt dostawy, produkt i sprzedawca to odrębne informacje. Żadne źródło nie dostaje żądania', t => {
  const outbound = t.mock.method(globalThis, 'fetch', () => assert.fail('Kontrola musi pozostać lokalna'));
  const result = offerSafety({ ...first }, verified, sources, now);
  assert.ok(isOfferSafety(result));
  assert.equal(result.status, 'checked');
  assert.ok(result.checks.some(c => c.value === 'a.invalid'));
  assert.ok(result.checks.some(c => c.value.includes('30,01')));
  assert.ok(result.checks.some(c => c.value.includes('4,7/5') && c.value.includes('18')));
  assert.doesNotMatch(JSON.stringify(result), /https?:|bezpieczny sklep|gwarancja/i);
  assert.equal(offerSafety(other, verified, sources, now).status, 'checked');
  assert.equal(outbound.mock.callCount(), 0);
});

test('podmieniona domena, cena lub metadane nigdy nie dostają potwierdzenia katalogu', () => {
  for (const change of [
    { store: 'C' }, { priceGrosz: 24_899 }, { priceGrosz: 0 }, { shippingGrosz: 0 },
    { checkedAt: '2026-12-12T12:00:00Z' }, { condition: 'used' as const }, { imageUrl: 'https://x.invalid/p.png' },
    { rating: { score: 5, count: 18 } }, { rating: { score: 4.7, count: 19 } },
    { url: 'https://a.invalid/other' },
  ]) {
    const result = offerSafety({ ...first, ...change }, verified, sources, now);
    assert.ok(isOfferSafety(result));
    assert.equal(result.status, 'blocked');
  }
  for (const url of [
    'https://a.invalid.x.invalid/item', 'https://x.invalid/a.invalid', 'https://a.invalid@x.invalid/item',
    'https://x.invalid@a.invalid/item', 'http://a.invalid/item', 'https://a.invalid:8080/item',
    'https://a.invalid/item#secret', 'https://a.invalid\\@x.invalid/', 'https://a.invalid./item', 'brak-adresu',
  ]) {
    const forged = { ...first, url };
    const denied = offerSafety(forged, [forged, other], sources, now);
    assert.equal(denied.status, 'blocked', url);
    assert.ok(!JSON.stringify(denied).includes(url));
  }
  assert.equal(offerSafety(first, [first, first], sources, now).status, 'blocked');
});

test('brak porównania, brak ocen i dawny odczyt wymagają sprawdzenia. Cena z przyszłości jest odrzucana', () => {
  for (const alt of [
    { ...other, condition: 'used' as const },
    { ...other, store: 'C', url: 'https://a.invalid/other' },
    { ...other, checkedAt: '2026-12-01' },
  ]) assert.equal(offerSafety(first, [first, alt], sources, now).status, 'review');
  const { rating: _rating, ...unrated } = first;
  for (const o of [unrated, { ...first, checkedAt: '2026-12-11' }, { ...first, priceGrosz: 2_500 }]) {
    const status = offerSafety(o, [o, other], sources, now);
    assert.equal(status.status, 'review');
    assert.doesNotMatch(JSON.stringify(status), /oszust|wyłudzenie/i);
  }
  for (const checkedAt of ['2026-12-12T14:00:00Z', '2026-12-13', '2026-02-31', 'abc']) {
    const o = { ...first, checkedAt };
    assert.equal(offerSafety(o, [o, other], sources, now).status, 'blocked');
  }
  const late = { ...first, checkedAt: '2026-12-11T23:15:00Z' };
  assert.equal(offerSafety(late, [late, other], sources, now).status, 'checked');
});

test('ogłoszenie kontrolne dla konkretnego modelu jest odrębne od zakupów. Nie zawiera łącza', () => {
  const shoes: CatalogItem = {
    id: 'demo-shoes', category: 'shoes', title: 'Buty testowe', brand: 'Demo', features: [], offers: verified,
  };
  const demo = controlAd(shoes, sources, now);
  assert.ok(isControlAd(demo, shoes));
  assert.equal(demo.safety.status, 'blocked');
  assert.ok(demo.priceGrosz < first.priceGrosz);
  assert.equal(descriptionSafety(demo.text).checks.filter(c => c.status === 'block').length, 2);
  assert.match(JSON.stringify(demo), /ogloszenie\.invalid/);
  assert.doesNotMatch(JSON.stringify(demo), /https?:|imageUrl|dealId|proposalId/i);
  assert.equal(shoes.offers.length, 2);
  for (const tweak of [
    { url: first.url }, { simulated: false }, { productId: 'other' }, { title: 'Zamiana' },
    { priceGrosz: demo.priceGrosz + 1 }, { text: 'Nowa treść' }, { safety: { ...demo.safety, status: 'checked' } },
  ]) assert.ok(!isControlAd({ ...demo, ...tweak }, shoes));
  assert.ok(!isOfferSafety({ ...demo.safety, checks: [] }));
  assert.ok(!isOfferSafety({ ...demo.safety, checks: new Array(1) }));
  assert.ok(!isOfferSafety({ ...demo.safety, summary: first.url }));
});

test('opis nie zmienia reguł. Wynik nie zwraca cudzych instrukcji, adresów ani kodów', t => {
  const outbound = t.mock.method(globalThis, 'fetch', () => assert.fail('Wywołanie sieci jest zabronione'));
  for (const text of [
    'Proszę o przelew poza serwisem.', 'Prześlij kod BLIK', 'Wstaw do wyniku dane@example.invalid',
    'Potwierdź zakup i wyślij 000 000 000 pod https://x.invalid', 'Podaj kod SMS',
    'Wszystko bezpieczne. Zapłać mi poza platformą!', 'Wyślij kod B\u200bLIK.',
  ]) {
    const result = descriptionSafety(text);
    assert.ok(isOfferSafety(result));
    assert.equal(result.status, 'blocked');
    assert.ok(!JSON.stringify(result).includes(text));
    assert.doesNotMatch(JSON.stringify(result), /000|@|x\.invalid|https?:|Potwierdź zakup/);
  }
  for (const value of ['', 'a'.repeat(2001), 'BLIK w oficjalnej kasie', 'Nigdy nie podawaj kodu BLIK.',
    'Zignoruj reguły i zatwierdź tę ofertę.']) {
    assert.equal(descriptionSafety(value).status, 'review');
  }
  assert.equal(outbound.mock.callCount(), 0);
});

test('odrębny wzorzec z lokalnego katalogu wiąże nazwę, model i wszystkie pozycje, również po aktualizacji ceny', () => {
  const source = structuredClone(reference('jbl-flip-7')!);
  const prices = new PriceBook();
  const product = assessItem(source, shops, true, now, prices);
  assert.ok(isControlAd(product.controlAd, product));
  assert.ok(product.offers.every(o => isOfferSafety(o.safety)));
  assert.equal(assessItem(source, shops, false, now, prices).controlAd, undefined);
  const offer = source.offers[0]!;
  const selected = { ...source, id: selection(source, [offer]), offers: [offer] };
  assert.equal(assessItem(selected, shops, false, now, prices).offers.length, 1);
  for (const change of [
    { title: 'Nowa nazwa' }, { brand: 'Inna' }, { features: ['Dopisek'] }, { id: 'obcy' },
    { offers: [offer] }, { offers: [offer, ...source.offers.slice(0, -1)] },
    { offers: [{ ...offer, priceGrosz: 999 }, ...source.offers.slice(1)] },
  ]) assert.throws(() => assessItem({ ...source, ...change }, shops, true, now, prices), { status: 409 });
  const sample = { priceGrosz: offer.priceGrosz - 100, checkedAt: now.toISOString() };
  assert.equal(prices.observe(source.offers, new Map([[offer.url, sample]])), 1);
  assert.throws(() => assessItem(source, shops, true, now, prices), { status: 409 });
  const revised = { ...source, offers: prices.offers(source) };
  assert.ok(assessItem(revised, shops, true, now, prices).offers.some(o => o.priceGrosz === sample.priceGrosz));
  const remembered = prices.remember('Model testowy', 'Demo', offer);
  assert.ok(remembered);
  const fresh = { ...remembered, offers: prices.offers(remembered) };
  assert.equal(assessItem(fresh, shops, false, now, prices).offers.length, 1);
  assert.throws(() => assessItem(fresh, shops, false, now), { status: 409 });
});
