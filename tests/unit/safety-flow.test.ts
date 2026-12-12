import { strict as assert } from 'node:assert';
import test, { type TestContext } from 'node:test';
import { request } from '../../api/contracts.ts';
import { market, reference } from '../../api/market.ts';
import { enrichMatch } from '../../api/recommendation.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import { isControlAd, isOfferSafety } from '../../shared/safety.ts';
import type { CatalogItem } from '../../shared/shop.ts';

function setup(t: TestContext) {
  const outbound = t.mock.method(globalThis, 'fetch', () => assert.fail('Kontrola wymaga wyłącznie lokalnych danych.'));
  const db = new Registry(':memory:');
  t.after(() => {
    db.close();
    assert.equal(outbound.mock.callCount(), 0);
  });
  const actor = db.open().session;
  let calls = 0;
  const app = shop(db, async () => {
    calls++;
    return { action: 'buy', productId: 'headphones', recommendation: 'proceed', concerns: [] };
  });
  const buy = (productId: string, limitGrosz = 100_000) => app.ask(actor, request.parse({
    message: 'Przygotuj zakup.', intent: { kind: 'buy', productId, limitGrosz },
  }));
  const confirm = (id: string) => app.resolve(actor, id, 'confirm', 'visa');
  const enrich = (items: CatalogItem[]) => enrichMatch({
    decision: 'review', writes: 0, reason: 'CATALOG_MATCH', explanation: '', signals: [],
    catalog: { items, total: items.length },
  }, db.prices, [], false).catalog!.items;
  return { db, app, actor, buy, confirm, enrich, modelCalls: () => calls };
}

function live(db: Registry) {
  const source = reference('jbl-flip-7')!;
  const { store, url, priceGrosz } = source.offers[0]!;
  const item = db.prices.remember(source.title, source.brand, { store, url, priceGrosz, checkedAt: '2025-01-01' });
  assert.ok(item);
  return item;
}

test('JBL i buty mają pojedyncze ogłoszenie kontrolne. Nie można kupić po jego cenie', async t => {
  const { app, actor, buy, enrich } = setup(t);
  const search = await app.ask(actor, { message: 'Słuchawki JBL Tune 730BT do 300 zł', intent: { kind: 'assist' } });
  const shoes = market.filter(p => p.category === 'shoes').slice(0, 3);
  for (const list of [search.catalog!.items, enrich(shoes)]) {
    assert.ok(list.length >= 2);
    assert.ok(list.every(item => item.offers.every(o => isOfferSafety(o.safety))));
    assert.equal(list.filter(item => item.controlAd).length, 1);
    const first = list[0]!;
    const ad = first.controlAd;
    assert.ok(isControlAd(ad, first));
    assert.equal(ad.safety.status, 'blocked');
    assert.ok(!('url' in ad));
    assert.ok(!first.offers.some(o => o.priceGrosz === ad.priceGrosz));
    const refused = await buy(ad.productId, ad.priceGrosz);
    assert.equal(refused.evidence.reason, 'OVER_BUDGET');
    assert.equal(refused.proposal, undefined);
  }
  assert.equal(enrich([reference('sony-wh-ch720n')!])[0]!.controlAd, undefined);
  assert.deepEqual(app.snapshot(actor).receipts, []);
});

test('oferta web z nieznanym kosztem dostawy wymaga odrębnej zgody. Warunki nie zawierają oceny', async t => {
  const { app, db, actor, buy, confirm, enrich } = setup(t);
  const item = live(db);
  const offer = enrich([item])[0]!.offers[0]!;
  const quote = await buy(item.id);
  const proposal = quote.proposal;
  assert.ok(proposal?.deal && isOfferSafety(proposal.deal.safety));
  assert.deepEqual(proposal.deal.safety, offer.safety);
  assert.deepEqual(quote.product?.safety, offer.safety);
  assert.equal(proposal.deal.fulfilment, 'unknown');
  assert.equal(proposal.priceGrosz, offer.priceGrosz);
  assert.equal(quote.evidence.reason, 'CONSENT_REQUIRED');
  assert.deepEqual(app.snapshot(actor).receipts, []);
  const { safety: _assessment, ...terms } = proposal.deal;
  assert.deepEqual((db.pending(actor, proposal.id, false) as { deal: unknown }).deal, terms);
  const approved = confirm(proposal.id);
  assert.equal(approved.evidence.reason, 'PURCHASED');
  assert.equal(approved.receipt?.method, 'visa');
  assert.equal(approved.receipt?.simulated, true);
  assert.equal(approved.receipt?.totalGrosz, offer.priceGrosz);
  assert.deepEqual(approved.product?.deals[0]?.safety, offer.safety);
  assert.equal(confirm(proposal.id).evidence.writes, 0);
  assert.equal(app.snapshot(actor).receipts?.length, 1);
});

test('po zmianie ceny lub wygaśnięciu wpisu web żadna stara zgoda nie tworzy zamówienia', async t => {
  const { db, actor, app, buy, confirm, enrich, modelCalls } = setup(t);
  const item = live(db);
  const initial = await buy(item.id);
  const original = item.offers[0]!;
  db.prices.observe([original], new Map([[original.url, {
    priceGrosz: original.priceGrosz + 1, checkedAt: '2025-01-02',
  }]]));
  assert.throws(() => enrich([item]), { status: 409 });
  const changed = confirm(initial.proposal!.id);
  assert.equal(changed.evidence.reason, 'TERMS_CHANGED');
  assert.ok(isOfferSafety(changed.product?.safety));
  const next = await buy(item.id);
  assert.equal(next.proposal?.priceGrosz, original.priceGrosz + 1);
  assert.equal(db.prices.find(item.id, Date.now() + 21 * 60_000), undefined);
  assert.equal(confirm(next.proposal!.id).evidence.reason, 'UNAVAILABLE');
  const before = modelCalls();
  await assert.rejects(buy(item.id), { status: 409 });
  assert.equal(modelCalls(), before);
  assert.deepEqual(app.snapshot(actor).receipts, []);
});

test('podmieniona domena i dane spoza odczytu są odrzucane na obu etapach', async t => {
  const { db, actor, app, buy, confirm } = setup(t);
  const item = live(db);
  const original = item.offers[0]!;
  for (const patch of [
    { url: 'https://' + new URL(original.url).hostname + '.invalid/produkt' },
    { rating: { score: 5, count: 100 } }, { shippingGrosz: 0 },
  ]) {
    const quote = await buy(item.id);
    const manipulated = t.mock.method(db.prices, 'offers', () => [{ ...original, ...patch }]);
    const refused = confirm(quote.proposal!.id);
    assert.equal(refused.evidence.reason, 'UNAVAILABLE');
    assert.equal(refused.evidence.writes, 0);
    assert.equal(refused.product, undefined);
    const retry = await buy(item.id);
    assert.equal(retry.evidence.reason, 'OUTSIDE_MARKET');
    assert.equal(retry.proposal, undefined);
    manipulated.mock.restore();
  }
  assert.deepEqual(app.snapshot(actor).receipts, []);
});
