import test from 'node:test'
import assert from 'node:assert/strict'
import type { CatalogItem, Check, Deal, Result } from '../../shared/shop.ts'
import type { TraceStep } from '../../shared/trace.ts'
import { previewItem, protection, responseSteps, securityChecks, traceSteps } from '../src/inspectorSteps.ts'

const receipt = {
  orderId: 'ID-ORDER', merchant: 'Sklep', title: 'Słuchawki', method: 'blik', simulated: true,
  totalGrosz: 24_900, paidAt: '2026-12-12T10:00:00Z', url: 'https://shop.invalid/product',
} satisfies Result['receipt']
const purchase: Result = {
  decision: 'allow', receipt, explanation: 'Zamówienie ID-ORDER', signals: [],
  evidence: { id: 'ID-AUDIT', time: receipt.paidAt, action: 'buy', reason: 'PURCHASED', decision: 'allow', writes: 1 },
}
const finished: TraceStep = {
  runId: 'ID-TRACE', action: 'confirm', elapsedMs: 300, seq: 4, phase: 'finish',
  source: 'wallet', label: 'Zakup zapisany', value: 'Zmienione wpisy: 1', status: 'pass',
}

test('replay keeps the actual sources, checks and results in server order, hiding internal fields', () => {
  const events: TraceStep[] = [
    { ...finished, seq: 1, phase: 'step', source: 'registry', label: 'Oceny · Sklep', value: '4,7/5 · liczba ocen 291' },
    { ...finished, seq: 2, phase: 'step', source: 'registry', label: 'Twoja karta', value: 'ID-CARD · wersja 9' },
    { ...finished, seq: 3, phase: 'step', source: 'registry', label: 'Zamówienie', value: 'ID-ORDER · Sklep' },
    finished,
  ]
  const output = traceSteps(events, purchase)
  assert.deepEqual(output.map(s => s.source), events.map(s => s.source))
  assert.equal(output[0]?.value, '4,7/5 · liczba ocen 291')
  assert.equal(output[2]?.value, 'Sklep')
  assert.equal(output[3]?.value, 'BLIK · 249 zł')
  assert.doesNotMatch(JSON.stringify(output), /ID-|wersja|Zmienione wpisy/)
  assert.equal(events.at(-1)?.value, 'Zmienione wpisy: 1')
})

test('payment needs a confirmed receipt and displays the actual split, without a second event', () => {
  const gift = { itemId: 'ID-CARD', merchant: 'Sklep', version: 1, valueGrosz: 10_000,
    appliedGrosz: 10_000, remainingGrosz: 0, dueGrosz: 14_900 }
  const split = { ...purchase, receipt: { ...receipt, method: 'visa' as const, gift } }
  assert.equal(traceSteps([finished], split)[0]?.value, 'Karta 100 zł + Visa · 149 zł')
  assert.equal(responseSteps(split)[0]?.value, 'Karta 100 zł + Visa · 149 zł')
  const paid = { ...finished, phase: 'step' as const, label: 'Płatność', value: 'Visa' }
  assert.deepEqual(traceSteps([paid, finished], split).filter(s => s.label.startsWith('Płatność')).map(s => s.value), ['Visa'])
  assert.equal(traceSteps([{ ...finished, action: 'cancel' }], split)[0]?.value, '')
  assert.equal(traceSteps([finished])[0]?.value, '')
  assert.equal(traceSteps([], split).length, 0)
})

test('ticket checks fall back to evidence and prioritize blocking facts over a valid signature', () => {
  const checks: Check[] = [
    { label: 'Podpis Ed25519', value: 'Autentyczny', status: 'pass', source: 'registry' },
    { label: 'Wersja dokumentu', value: 'v1 · nieważna', status: 'block', source: 'registry' },
    { label: 'Oferta / wstęp', value: '80 EUR / 0 zł', status: 'warn', source: 'policy' },
  ]
  const result: Result = {
    decision: 'deny', explanation: 'Brak potwierdzenia.', signals: [], checks: [],
    evidence: { ...purchase.evidence, reason: 'UNVERIFIED_SELLER', action: 'verify', decision: 'deny', writes: 0, checks },
  }
  assert.deepEqual(securityChecks(result).map(s => s.value), ['nieważna', '80 EUR / 0 zł', 'Autentyczny'])
  assert.deepEqual(responseSteps(result).map(s => s.status), ['pass', 'block', 'warn'])
  assert.equal(protection(result).status, 'block')
  assert.equal(checks[0]?.value, 'Autentyczny')
})

test('preview never switches to a different merchant or invents delivery for a receipt', () => {
  const first: Deal = { merchant: 'Inny sklep', dealId: 'other', checkedAt: '2026-12-10', url: 'https://other.invalid',
    baseGrosz: receipt.totalGrosz, shippingGrosz: 0, totalGrosz: receipt.totalGrosz, deliveryDays: 2, version: 1 }
  const selected: Deal = { ...first, dealId: 'chosen', merchant: receipt.merchant, url: receipt.url, fulfilment: 'unknown',
    safety: { status: 'review', summary: 'Odczyt do sprawdzenia.', checks: [
      { source: 'registry', status: 'warn', label: 'Odczyt ceny', value: 'Sprawdź ponownie' },
    ] } }
  const product = { ...first, id: 'headphones', title: receipt.title, deals: [first, selected] }
  const preview = previewItem({ ...purchase, product })
  assert.equal(preview?.offers.length, 1)
  assert.equal(preview?.offers[0]?.store, 'Sklep')
  assert.equal(preview?.offers[0]?.safety, selected.safety)
  assert.equal(preview?.offers[0]?.shippingGrosz, undefined)
  assert.equal(previewItem({ ...purchase, product: { ...product, deals: [first] } }), undefined)
})

test('family preview uses only the item present in the current response', () => {
  const item: CatalogItem = { id: 'lamp', category: 'home', title: 'Lampka', brand: 'A', features: [],
    offers: [{ store: 'Dom', priceGrosz: 1000, url: 'https://house.invalid/test', checkedAt: '2026-12-12' }] }
  const other = { ...item, id: 'cat' }
  const search: Result = { ...purchase, receipt: undefined, evidence: { ...purchase.evidence, reason: 'CATALOG_MATCH',
    action: 'assist', writes: 0 }, catalog: { total: 1, items: [item] } }
  assert.equal(previewItem(search, other), item)
  assert.equal(previewItem({ ...search, catalog: { total: 0, items: [] } }, other), undefined)
})
