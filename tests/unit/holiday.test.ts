import { strict as assert } from 'node:assert';
import test from 'node:test';
import { request, confirmation } from '../../api/contracts.ts';
import { modelRequest, type Assessment } from '../../api/claude.ts';
import { giftPlanFor } from '../../api/gifts.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import { giftExamples } from '../../shared/wallet.ts';

const message = 'Za dwa dni daję Oli prezent. Znajdź dla niej czarne słuchawki JBL Tune 730BT do 200 zł.';
const itemId = 'G200';
const model: Assessment = { action: 'buy', productId: 'headphones', recommendation: 'proceed',
  terms: ['JBL', 'Tune', '730BT'], amountPLN: '200', concerns: [] };

test('oferta i prezent idą razem dopiero po osobnej zgodzie. Zakup pozostaje decyzją Oli', async t => {
  const registry = new Registry(':memory:');
  t.after(() => registry.close());
  const actor = registry.open().session;
  const app = shop(registry, async input => input.intent.kind === 'transfer'
    ? { action: 'transfer', recommendation: 'proceed', concerns: [] } : model);
  const initial = app.snapshot(actor);
  const quote = await app.ask(actor, request.parse({ message, intent: { kind: 'assist', occasion: 'christmas' } }));
  assert.equal(quote.evidence.reason, 'CATALOG_MATCH');
  const plan = quote.giftPlan!;
  assert.ok(plan.simulated);
  assert.equal(plan.priceGrosz, 18_900);
  assert.equal(plan.dueTodayGrosz, 18_900);
  assert.equal(plan.savingGrosz, 3_780);
  assert.equal(plan.futureGrosz, 15_120);
  assert.equal(plan.remainingGrosz, 4_880);
  assert.equal(quote.proposal, undefined);
  assert.equal(quote.evidence.writes, 0);
  assert.deepEqual(app.snapshot(actor).wallet, initial.wallet);
  assert.ok(quote.checks?.some(c => c.label.includes('Oceny · Media Expert')));
  const intent = { kind: 'transfer', recipient: 'ola', itemId, giftProductId: plan.productId };
  const draft = await app.ask(actor, request.parse({ message: 'Podaruj Oli kartę z propozycją słuchawek', intent }));
  assert.deepEqual(draft.giftPlan, plan);
  assert.deepEqual(app.snapshot(actor).wallet, initial.wallet);
  const result = app.resolve(actor, draft.proposal!.id, 'confirm');
  assert.equal(result.evidence.writes, 1);
  assert.equal(result.evidence.reason, 'TRANSFERRED');
  assert.deepEqual(app.snapshot(actor).wallet.items, initial.wallet.items.filter(i => i.id !== itemId));
  assert.deepEqual(app.snapshot(actor).receipts, []);
  const ola = registry.switchTo(actor, 'ola').session;
  assert.deepEqual(app.snapshot(ola).wallet.items.map(p => p.giftPlan), [plan]);
  assert.deepEqual(app.snapshot(ola).receipts, []);
});

test('data prezentu jest warszawska. Zwykłe wyszukiwanie i filtr innego sklepu nie zawierają fikcyjnego rabatu', async t => {
  const db = new Registry(':memory:');
  t.after(() => db.close());
  const actor = db.open().session;
  const app = shop(db, async () => model);
  const plan = giftPlanFor('jbl-tune-730bt', db.item(actor.space, itemId)!, db.prices, new Date('2026-12-29T23:15:00Z'))!;
  assert.equal(plan.giftDate, '2027-01-01');
  assert.equal(plan.promotionDate, '2027-01-03');
  for (const intent of [{ kind: 'assist' }, { kind: 'assist', occasion: 'christmas', stores: ['x-kom'] }]) {
    const answer = await app.ask(actor, request.parse({ message, intent }));
    assert.equal(answer.evidence.reason, 'CATALOG_MATCH');
    assert.equal(answer.giftPlan, undefined);
    assert.ok(!JSON.stringify(answer).includes(plan.code));
  }
  assert.equal(giftPlanFor('sony-wh-ch520', db.item(actor.space, itemId)!, db.prices), undefined);
});

test('klient nie może dołączyć obcej oferty, podmienić ceny ani przesłać kodu do modelu', () => {
  assert.equal(request.safeParse({ message, intent: {
    kind: 'transfer', itemId, recipient: 'ola', giftProductId: 'jbl-tune-730bt', url: 'https://example.invalid',
  } }).success, false);
  assert.equal(confirmation.safeParse({
    proposalId: crypto.randomUUID(), method: 'gift', giftItemId: itemId, dueGrosz: 0,
  }).success, false);
  for (const { code } of giftExamples) {
    assert.throws(() => modelRequest({ message: 'Dodaj ' + code.toLowerCase(), intent: { kind: 'assist' } }), { status: 422 });
  }
});
