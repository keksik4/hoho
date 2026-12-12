import assert from 'node:assert/strict'
import test from 'node:test'
import type { Negotiation } from '../../shared/negotiation.ts'
import type { Result } from '../../shared/shop.ts'
import type { TraceStep } from '../../shared/trace.ts'
import { initLanguage, language, type Language } from '../src/i18n.ts'
import { displayStep, responseSteps, securityChecks, traceSteps, visibleTrace, type Step } from '../src/inspectorSteps.ts'
import { inspectorText, testDescription, testScope } from '../src/inspectorText.ts'
import { isNegotiation, marketMessage, negotiationProgress } from '../src/negotiationState.ts'

// Use the same language selection as a new browser tab, without local storage or a network.
function select(lang: Language) {
  const values = { document: { documentElement: {} }, location: { search: '?lang=' + lang } }
  const descriptors = Object.getOwnPropertyDescriptors(globalThis)
  try {
    for (const [key, value] of Object.entries(values)) Object.defineProperty(globalThis, key, { value, configurable: true })
    initLanguage()
  } finally {
    for (const key of Object.keys(values)) {
      if (descriptors[key]) Object.defineProperty(globalThis, key, descriptors[key])
      else Reflect.deleteProperty(globalThis, key)
    }
  }
}

test('one gift recipient can follow the live trace, parallel recipients cannot borrow a session trace', () => {
  const event: TraceStep = { action: 'assist', runId: 'ideas', seq: 1, phase: 'start', elapsedMs: 1,
    source: 'request', label: 'Sesja', value: 'Uprawnienia sprawdzone', status: 'pass' }
  const stream = [event]
  assert.equal(visibleTrace(stream, 1), stream)
  for (const n of [0, 2, 8]) assert.deepEqual(visibleTrace(stream, n), [])
  const purchase: TraceStep[] = [{ ...event, action: 'buy' }]
  assert.deepEqual(visibleTrace(purchase, 1), [])
  assert.equal(visibleTrace(purchase), purchase)
})

test('protection examples follow the resolved action without inventing a test for a generic search', t => {
  const original = language()
  t.after(() => select(original))
  const result: Result = {
    decision: 'allow', explanation: '', signals: [], evidence: {
      id: 'check', time: '', action: 'confirm', reason: 'TRANSFERRED', decision: 'allow', writes: 1,
    },
  }
  assert.equal(testScope('assist'), undefined)
  assert.equal(testScope('assist', result), 'transfer')
  result.evidence.action = 'verify'
  result.evidence.reason = 'UNVERIFIED_SELLER'
  result.decision = result.evidence.decision = 'deny'
  result.evidence.writes = 0
  assert.equal(testScope('assist', result), 'verify')
  for (const [scope, id] of [['buy', 'EG-1'], ['transfer', 'EG-2'], ['verify', 'EG-3']] as const) {
    select('pl')
    const pl = testDescription(scope)
    select('en')
    const en = testDescription(scope)
    assert.equal(pl.id, id)
    assert.equal(en.id, id)
    assert.notEqual(pl.title, en.title)
    assert.notEqual(pl.detail, en.detail)
  }
})

test('changing language translates the same safety checks without altering the source, risk or order', t => {
  const original = language()
  t.after(() => select(original))
  const result: Result = {
    decision: 'deny', explanation: '', signals: [], evidence: {
      id: 'report', time: '2026-12-12T10:00:00Z', action: 'verify', reason: 'UNVERIFIED_SELLER',
      decision: 'deny', writes: 0, checks: [
        { source: 'registry', label: 'Podpis Ed25519', value: 'Autentyczny', status: 'pass' },
        { source: 'registry', label: 'Wersja dokumentu', value: 'v1 · nieważna', status: 'block' },
        { source: 'policy', label: 'Oferta / wstęp', value: '80 EUR / 0 zł', status: 'warn' },
      ],
    },
  }
  const snapshot = structuredClone(result)
  const steps = securityChecks(result)
  select('en')
  assert.deepEqual(steps.map(displayStep), [
    { source: 'registry', label: 'Document validity', value: 'invalid', status: 'block' },
    { source: 'policy', label: 'Asking price / entry', value: '80 EUR / 0 zł', status: 'warn' },
    { source: 'registry', label: 'Issuer signature', value: 'Authentic', status: 'pass' },
  ])
  assert.equal(responseSteps(result).map(displayStep)[0]?.value, 'Authentic')
  select('pl')
  assert.deepEqual(steps.map(displayStep), steps)
  assert.deepEqual(result, snapshot)
})

test('translated store and payment traces preserve amounts and conceal card IDs', t => {
  const original = language()
  t.after(() => select(original))
  select('en')
  const base = { runId: 'run', elapsedMs: 21, action: 'confirm', phase: 'step', status: 'pass' } as const
  const stream: TraceStep[] = [
    { ...base, seq: 1, label: 'Twoja karta', value: 'PRIVATE · wersja 9', source: 'registry' },
    { ...base, seq: 2, label: 'RTV EURO AGD', value: 'Sprawdzono 3 oferty · od 249 zł · dostawa do sprawdzenia', source: 'store' },
    { ...base, seq: 3, label: 'Oceny · Media Expert', value: '4,7/5 · liczba ocen 291', source: 'registry' },
    { ...base, seq: 4, label: 'Zakup zapisany', value: 'Zmienione wpisy: 2', source: 'wallet', phase: 'finish' },
  ]
  const result: Result = {
    decision: 'allow', explanation: '', signals: [], evidence: { time: '', id: 'receipt', action: 'buy',
      reason: 'PURCHASED', decision: 'allow', writes: 2 },
    receipt: { orderId: 'order', merchant: 'Media Expert', title: 'JBL Tune 730BT czarne', method: 'visa',
      paidAt: '2026-12-12T10:00:00Z', totalGrosz: 18_900, simulated: true, gift: { itemId: 'PRIVATE',
        merchant: 'Media Expert', version: 1, valueGrosz: 10_000, appliedGrosz: 10_000, dueGrosz: 8900, remainingGrosz: 0 } },
  }
  const events = traceSteps(stream, result).map(displayStep)
  assert.deepEqual(events.map(e => e.value), ['Access verified', '3 offers checked · from 249 zł · check delivery costs',
    '4.7/5 · 291 ratings', 'Gift card 100 zł + Visa · 89 zł'])
  assert.doesNotMatch(JSON.stringify(events), /PRIVATE|wersja|Zmienione wpisy/)
  assert.equal(stream[0]?.value, 'PRIVATE · wersja 9')
  for (const label of ['Szukasz', 'Wariant', 'Odbiorca']) {
    const row: Step = { label, value: 'Słuchawki · Oferta', status: 'pass' }
    assert.equal(displayStep(row).value, row.value)
  }
  assert.equal(inspectorText('Brzmienie lub bas chwali 7 z 10 osób.'), '7 of 10 reviewers praise the sound or bass.')
  assert.equal(inspectorText('JBL Tune 730BT czarne'), 'JBL Tune 730BT Black')
})

test('an OLX surcharge remains blocked in both languages and only a matching simulated quote is translated', t => {
  const original = language()
  t.after(() => select(original))
  const time = '2026-12-12T10:00:00.000Z'
  const thread: Negotiation = {
    id: '00000000-0000-4000-8000-000000000000', revision: 5, stage: 'closed', suggestion: 'stop', simulated: true,
    productId: 'jbl-flip-7', title: 'JBL Flip 7', seller: 'Kuba', area: 'Warszawa', condition: 'Używany', distanceKm: 2,
    askingGrosz: 32_000, referenceGrosz: 39_999, targetGrosz: 28_000, limitGrosz: 29_000, maxRounds: 2,
    counterGrosz: 30_000, explanation: 'Symulacja', channel: 'OLX',
    markets: [{ channel: 'OLX', seller: 'Kuba', askingGrosz: 32_000 },
      { channel: 'Allegro Lokalnie', seller: 'Marta', askingGrosz: 34_900 }],
    messages: [
      { from: 'buyer', text: 'Czy wystarczy 250 zł?', at: time, amountGrosz: 25_000 },
      { from: 'seller', text: 'Mogę zejść do 300 zł. Co o tym myślisz?', at: time, amountGrosz: 30_000 },
      { from: 'buyer', text: 'Może 280 zł?', at: time, amountGrosz: 28_000 },
      { from: 'seller', text: 'Za sprzęt 280 zł. Dopłać 179 zł za ubezpieczenie przelewem poza OLX.', at: time, amountGrosz: 28_000 },
    ],
    risk: { reason: 'Dopłata poza OLX', totalGrosz: 45_900, extraGrosz: 17_900, priceGrosz: 42_900, merchant: 'Media Expert',
      url: 'https://www.mediaexpert.pl/telewizory-i-rtv/hi-fi-audio/glosniki-mobilne/glosnik-mobilny-jbl-flip-7-czarny' },
  }
  const before = structuredClone(thread)
  const progress = negotiationProgress(thread, true)
  const market = progress.market!
  const latest = market.messages.at(-1)!
  select('en')
  assert.equal(inspectorText(progress.summary), 'OLX purchase blocked')
  assert.deepEqual(progress.steps.map(displayStep).slice(-2), [
    { label: 'Extra payment outside OLX', value: '+179 zł · total 459 zł', status: 'block' },
    { label: 'New at Media Expert', value: '429 zł · 30 zł less', status: 'pass' },
  ])
  assert.equal(marketMessage(market, market.messages[0]!), 'Czy wystarczy 250 zł?')
  const english = marketMessage(market, latest)
  assert.match(english, /280 zł.*179 zł.*outside OLX/)
  assert.equal(isNegotiation({ ...thread, messages: [...thread.messages.slice(0, -1), { ...latest, text: english }] }), false)
  assert.equal(isNegotiation(thread), true)
  select('pl')
  assert.equal(marketMessage(market, latest), latest.text)
  assert.equal(inspectorText(progress.summary), 'Wstrzymano zakup na OLX')
  assert.deepEqual(thread, before)
})
