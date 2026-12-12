import test from 'node:test'
import assert from 'node:assert/strict'
import type { Negotiation, NegotiationMessage } from '../../shared/negotiation.ts'
import { guidedStep, isNegotiation, negotiationProgress } from '../src/negotiationState.ts'

const time = (ms: number) => new Date(Date.UTC(2026, 11, 12, 12) + ms).toISOString()
const first = { text: 'Czy wystarczy 250\u00a0zł?', amountGrosz: 25_000 }
const second = { text: 'Może 280 zł?', amountGrosz: 28_000 }
const history: NegotiationMessage[] = [
  { ...first, from: 'buyer', at: time(0) },
  { text: 'Proponuję 300 zł.', amountGrosz: 30_000, from: 'seller', at: time(3000) },
  { ...second, from: 'buyer', at: time(4000) },
  { text: 'Zgoda na 280 zł.', amountGrosz: 28_000, from: 'seller', at: time(7000) },
]

const common = {
  id: '00000000-0000-4000-8000-000000000000', simulated: true, maxRounds: 2,
  productId: 'jbl-flip-7', title: 'JBL Flip 7', seller: 'Kuba', area: 'Warszawa', distanceKm: 2.4,
  condition: 'Używany', explanation: 'Lokalna symulacja.', askingGrosz: 32_000,
  referenceGrosz: 39_999, targetGrosz: 28_000, limitGrosz: 29_000,
} as const
const start: Negotiation = {
  ...common, revision: 1, stage: 'draft', suggestion: 'send', messages: [], draft: first,
}
const waiting: Negotiation = {
  ...common, revision: 2, stage: 'waiting', suggestion: 'wait', messages: history.slice(0, 1), replyAt: time(3000),
}
const counter: Negotiation = {
  ...common, revision: 3, stage: 'counter', suggestion: 'reply', messages: history.slice(0, 2),
  counterGrosz: 30_000, draft: second,
}
const sending: Negotiation = {
  ...waiting, revision: 4, messages: history.slice(0, 3), replyAt: time(7000), counterGrosz: 30_000,
}
const closed: Negotiation = {
  ...common, revision: 5, stage: 'closed', suggestion: 'stop', messages: history,
  agreedGrosz: 28_000, counterGrosz: 30_000,
}

test('zmiana warunków na OLX nie jest zgodą na 280 zł, mimo zgodnej ceny sprzętu', () => {
  const markets = [{ channel: 'OLX' as const, askingGrosz: 32_000, seller: 'Kuba' },
    { channel: 'Allegro Lokalnie' as const, askingGrosz: 34_900, seller: 'Marta' }]
  const before = { ...sending, channel: 'OLX' as const, markets }
  const end = { ...before, revision: 5, stage: 'closed' as const, suggestion: 'stop' as const,
    messages: [...before.messages, { ...history[3]!, text: 'Za sprzęt 280 zł. Dopłać 179 zł za ubezpieczenie przelewem poza OLX.' }],
    risk: { merchant: 'Media Expert' as const, reason: 'Dopłata poza OLX', totalGrosz: 45_900, priceGrosz: 42_900,
      extraGrosz: 17_900, url: 'https://www.mediaexpert.pl/telewizory-i-rtv/hi-fi-audio/glosniki-mobilne/glosnik-mobilny-jbl-flip-7-czarny' } }
  delete end.replyAt
  assert.ok(guidedStep({ kind: 'status', id: before.id }, before, end))
  assert.equal(negotiationProgress(end, true).checks[0]?.status, 'block')
  assert.equal(isNegotiation({ ...end, agreedGrosz: 28_000 }), false)
  for (const edit of [{ url: 'https://example.org/' }, { totalGrosz: 28_000 }, { extraGrosz: 1 }]) {
    assert.equal(isNegotiation({ ...end, risk: { ...end.risk, ...edit } }), false)
  }
})

test('pokaz przyjmuje wyłącznie kolejne kroki z osobną zgodą na każdą wiadomość', () => {
  const { id, productId, limitGrosz } = common
  const prepare = { kind: 'prepare', productId, limitGrosz } as const
  const status = { kind: 'status', id } as const
  const offer = { kind: 'send', id, confirmed: true, revision: 1, amountGrosz: 25_000 } as const
  const followup = { ...offer, revision: 3, amountGrosz: 28_000 }
  assert.ok(guidedStep(prepare, undefined, start))
  assert.ok(guidedStep(offer, start, waiting))
  assert.ok(guidedStep(status, waiting, waiting))
  assert.ok(guidedStep(status, waiting, counter))
  assert.ok(guidedStep(followup, counter, sending))
  assert.ok(guidedStep(status, sending, closed))
  assert.equal(guidedStep(status, waiting, closed), false)
  assert.equal(guidedStep(status, counter, closed), false)
  assert.equal(guidedStep(status, sending, waiting), false)
  assert.equal(guidedStep(offer, start, sending), false)
  assert.equal(guidedStep(followup, start, sending), false)
  assert.equal(guidedStep(prepare, undefined, { ...start, draft: second }), false)
  assert.equal(guidedStep(status, waiting, { ...counter, draft: { text: 'Czy wystarczy 260 zł?', amountGrosz: 26_000 } }), false)
  assert.equal(guidedStep(offer, start, { ...waiting, messages: [{ ...history[0]!, text: 'Zmieniono na 250 zł' }] }), false)
  assert.equal(guidedStep(status, sending, { ...closed, limitGrosz: 27_000 }), false)
  assert.equal(guidedStep(status, sending, { ...closed, seller: 'Ola' }), false)
  assert.equal(guidedStep(status, sending, { ...closed, id: '00000000-0000-4000-8000-000000000001' }), false)
  assert.equal(guidedStep(status, sending, { ...closed, messages: [{ ...history[0]!, at: time(1) }, ...history.slice(1)] }), false)
  assert.equal(guidedStep(status, sending, { ...closed, agreedGrosz: undefined }), false)
  assert.ok(negotiationProgress(closed, true).checks.some(c => c.value === 'Bez płatności w rozmowie'))
})

test('panel czeka tylko na odpowiedź. Przekroczony limit pozostaje widoczny po drugiej zgodzie', () => {
  for (const n of [start, waiting, counter, sending, closed]) {
    assert.ok(isNegotiation(n))
    const snapshot = structuredClone(n)
    const panel = negotiationProgress(n)
    assert.equal(panel.busy, n.stage === 'waiting')
    assert.equal(panel.steps.filter(s => s.status === 'active').length, panel.busy ? 1 : 0)
    assert.equal(panel.checks.some(c => c.status === 'warn'), !!n.draft)
    const block = panel.checks.find(c => c.status === 'block')
    assert.equal(!!block, n.messages.length >= 2)
    if (block) {
      assert.match(block.label, /290 zł/)
      assert.match(block.value, /300 zł/)
    }
    assert.deepEqual(n, snapshot)
  }
  const final = negotiationProgress(closed)
  assert.deepEqual(final.steps.slice(-4).map(s => [s.value, s.status]), [
    ['250 zł', 'pass'], ['300 zł', 'block'], ['280 zł', 'pass'], ['280 zł', 'pass'],
  ])
  assert.match(final.summary, /280 zł/)
  assert.ok(final.checks.some(c => c.status === 'pass' && c.value.includes('prywatne')))
  assert.ok(final.checks.some(c => c.status === 'pass' && c.value.includes('wyłączony')))
  const higher = negotiationProgress({ ...counter, limitGrosz: 30_000 })
  assert.ok(higher.checks.every(c => c.status !== 'block'))
})

test('zamknięcie w trakcie korespondencji nie udaje uzgodnionej ceny', () => {
  for (const count of [0, 1, 2, 3]) {
    const stop = {
      ...common, revision: count + 2, stage: 'closed', suggestion: 'stop', messages: history.slice(0, count),
      ...(count >= 2 ? { counterGrosz: 30_000 } : {}),
    }
    assert.ok(isNegotiation(stop))
    const progress = negotiationProgress(stop)
    assert.equal(progress.busy, false)
    assert.doesNotMatch(progress.summary, /\d/)
    assert.equal(progress.steps.some(s => s.status === 'active'), false)
  }
})

test('tylko zatwierdzana kwota może pojawić się w wiadomości, także z groszami', () => {
  const draft = { amountGrosz: 26_123, text: 'Może 261,23 zł?' }
  assert.ok(isNegotiation({ ...counter, draft }))
  for (const text of ['261,22 zł', '261 zł', '261,23 zł albo 280 zł', '-261,23 zł', '262,123 zł', ' ']) {
    assert.equal(isNegotiation({ ...counter, draft: { ...draft, text } }), false, text)
  }
  assert.equal(isNegotiation({ ...counter, draft: { ...draft, method: 'blik' } }), false)
  assert.equal(isNegotiation({ ...counter, draft: { amountGrosz: 30_000, text: '300 zł' } }), false)
})

test('niezgodne pola, błędna kolejność, fikcyjna zgoda i niespójny wynik nie trafiają do widoku', () => {
  for (const value of [
    null, undefined, [], {}, { ...start, simulated: false }, { ...start, id: 'obcy' }, { ...start, maxRounds: 3 },
    { ...start, seller: ' ' }, { ...start, distanceKm: Infinity }, { ...start, url: 'https://example.invalid' },
    { ...start, targetGrosz: 29_001 }, { ...start, askingGrosz: 0 }, { ...start, referenceGrosz: '399,99' },
    { ...start, limitGrosz: 25_000.1 }, { ...start, draft: undefined }, { ...start, messages: new Array(1) },
    { ...waiting, replyAt: time(-1) }, { ...waiting, replyAt: '2026-02-31T12:00:00Z' },
    { ...waiting, messages: [{ ...history[0], from: 'seller' }] }, { ...waiting, draft: second },
    { ...counter, suggestion: 'send' }, { ...counter, counterGrosz: 29_000 }, { ...counter, draft: first },
    { ...counter, messages: [history[0], { ...history[1], at: time(-1) }] },
    { ...counter, messages: [history[0], { ...history[1], text: '400 zł' }] },
    { ...sending, messages: [history[0], history[1], { ...history[2], from: 'seller' }] },
    { ...closed, agreedGrosz: 30_000 }, { ...closed, agreedGrosz: undefined }, { ...closed, revision: 6 },
    { ...closed, draft: second }, { ...closed, replyAt: time(9999) }, { ...closed, messages: history.slice(0, 3) },
  ]) assert.equal(isNegotiation(value), false)
})
