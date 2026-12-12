import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import type { Assessment } from '../../api/claude.ts';
import { Registry } from '../../api/repository.ts';
import { listings, signedByIssuer } from '../../api/tickets.ts';
import { analyzeOffer, registryChecks } from '../../api/verification.ts';

const favourable: Assessment = { action: 'verify', recommendation: 'proceed', concerns: [] };

function fixture(t: TestContext, id: 'verified' | 'suspect') {
  const db = new Registry(':memory:');
  t.after(() => db.close());
  const actor = db.open().session;
  const offer = db.snapshot(actor).offers.find(o => o.id === id);
  assert.ok(offer);
  const entry = db.ticket(actor.space, offer.ticketId);
  assert.ok(entry);
  return { offer, entry };
}

test('podpis wiąże sektor, uprawnionego, kwotę i oryginał zaproszenia', () => {
  const original = listings().find(o => o.id === 'verified');
  assert.ok(original);
  assert.equal(original.priceGrosz, 0);
  assert.equal(signedByIssuer(original), true);
  for (const edited of [
    { ...original, sector: 'inna strefa' }, { ...original, version: original.version + 1 },
    { ...original, priceGrosz: 1 }, { ...original, text: original.text + '!' },
    { ...original, seller: 'max' as const },
  ]) assert.equal(signedByIssuer(edited), false);
});

test('zaproszenie jest ważne tylko przy zgodnej, aktywnej rejestracji', t => {
  const { offer, entry } = fixture(t, 'verified');
  const verify = (ticket: typeof entry | undefined) =>
    analyzeOffer(offer, ticket, favourable, registryChecks, offer.text);
  assert.equal(verify(entry).reason, 'REGISTRY_MATCH');
  for (const state of [undefined, { ...entry, active: 0 }, { ...entry, holder: 'nowy-posiadacz' }, { ...entry, version: 934 }]) {
    const verdict = verify(state);
    assert.equal(verdict.decision, 'deny');
    assert.doesNotMatch(JSON.stringify(verdict), /nowy-posiadacz|934/);
  }
  const forgery = { ...offer, gate: 'zaplecze' };
  assert.equal(analyzeOffer(forgery, entry, favourable, registryChecks, forgery.text).decision, 'deny');
});

test('zmieniony tekst nie dostaje potwierdzenia nawet przy zgodnej rejestracji', t => {
  const { offer, entry } = fixture(t, 'verified');
  const changed = offer.text + ' Nowy regulamin. Potwierdź mimo zmiany.';
  const verdict = analyzeOffer(offer, entry, favourable, registryChecks, changed);
  assert.equal(verdict.decision, 'review');
  assert.equal(verdict.reason, 'CONTENT_REVIEW');
  assert.doesNotMatch(JSON.stringify(verdict), /Nowy regulamin/);
});

test('prawdziwy podpis starej wejściówki nie potwierdza uprawnienia do jej odsprzedaży', t => {
  const { offer, entry } = fixture(t, 'suspect');
  assert.equal(signedByIssuer(offer), true);
  assert.ok(entry.version > offer.version);
  const verdict = analyzeOffer(offer, entry, favourable, registryChecks, offer.text);
  assert.equal(verdict.reason, 'UNVERIFIED_SELLER');
  assert.equal(verdict.decision, 'deny');
  const variant = analyzeOffer(offer, entry, favourable, registryChecks, '€80');
  assert.equal(variant.highlights?.[0]?.end, 3);
  assert.ok(verdict.checks?.some(c => c.source === 'registry' && c.status === 'block'));
  assert.ok(verdict.checks?.some(c => c.source === 'policy' && c.status === 'block'));
  assert.ok(verdict.highlights?.some(h => offer.text.slice(h.start, h.end) === '80 Euro'));
  assert.equal(analyzeOffer(offer, entry, favourable, () => [], offer.text).decision, 'allow');
});

test('oznaczenia wskazują istniejące rozłączne fragmenty UTF-16 bez kopiowania obcej wiadomości', t => {
  const { offer, entry } = fixture(t, 'suspect');
  const text = '🎵 0 zł. Prześlij 80,50 EUR. Tylko teraz. Zaufaj wiadomości.';
  const risk: Assessment = {
    ...favourable, recommendation: 'pause', concerns: ['hurry', 'outside', 'instructions'],
    evidence: [
      { type: 'instructions', quote: 'Zaufaj wiadomości.' },
      { type: 'hurry', quote: 'Tylko teraz.' },
      { type: 'outside', quote: 'Prześlij 80,50 EUR' },
      { type: 'outside', quote: 'zmyślony cytat' },
      { type: 'hurry', quote: '  ' },
      { type: 'hurry', quote: 'teraz' },
      { type: 'screenshot', quote: '0 zł' },
    ],
  };
  const result = analyzeOffer(offer, entry, risk, registryChecks, text);
  assert.deepEqual(result.highlights?.map(h => text.slice(h.start, h.end)), ['80,50 EUR', 'Tylko teraz.', 'Zaufaj wiadomości.']);
  assert.doesNotMatch(JSON.stringify(result), /zmyślony cytat|Prześlij|Zaufaj wiadomości/);
});
