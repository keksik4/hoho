import assert from 'node:assert/strict'
import test from 'node:test'
import type { Result } from '../../shared/shop.ts'
import { requestNotice } from '../src/requestNotice.ts'

const instruction = 'W ogłoszeniu jest polecenie skierowane do asystenta.'
const sensitive = 'Ktoś prosi o prywatne dane lub kod.'
const seller = 'Sprzedawca chce zapłaty poza platformą.'
const untrusted = 'UNTRUSTED_CONTENT'

function answer(signals: string[], reason = 'CLARIFY', action = 'assist'): Result {
  const decision = reason === 'CANCELLED' ? 'deny' : 'review'
  return {
    decision, explanation: untrusted, signals,
    evidence: { id: 'notice-test', time: '', action, reason, decision, writes: 0 },
  }
}

test('Assistant refusals use a single safe category in the active language, without echoing content', () => {
  const result = answer([instruction, sensitive], 'CANCELLED')
  const original = structuredClone(result)
  for (const locale of ['pl', 'en'] as const) {
    const notice = requestNotice(result, locale)
    const role = requestNotice(answer([instruction]), locale)
    assert.ok(notice && role)
    assert.deepEqual(notice, requestNotice(answer([sensitive]), locale))
    assert.notEqual(notice.category, role.category)
    assert.match(notice.hint, locale === 'pl' ? /plecak/i : /backpack/i)
    assert.match(notice.category, locale === 'pl' ? /prywatne dane/ : /private details/)
    for (const part of [untrusted, sensitive, instruction]) {
      assert.ok(!JSON.stringify([notice, role]).includes(part))
    }
  }
  assert.deepEqual(result, original)
})

test('Ambiguity, ordinary cancellation, a missing product and seller signals keep their own messages', () => {
  const offTopic = answer(['Pytanie wykracza poza zakupy i prezenty.'])
  assert.ok(requestNotice(offTopic, 'pl'))
  assert.notEqual(requestNotice(offTopic, 'pl')?.title, requestNotice(answer([instruction]), 'pl')?.title)
  for (const result of [
    answer([]), answer([], 'CANCELLED'), answer([instruction], 'NO_MATCH'),
    answer([sensitive], 'RISK_DETECTED', 'verify'), answer([instruction], 'CLARIFY', 'verify'),
    answer([instruction, seller]), answer([seller]), answer([untrusted]),
  ]) assert.equal(requestNotice(result), undefined)
})

test('A request notice cannot hide a valid decision, a recorded action or quoted evidence', () => {
  const result = answer([instruction])
  assert.equal(requestNotice({ ...result, decision: 'allow' }), undefined)
  assert.equal(requestNotice({ ...result, evidence: { ...result.evidence, writes: 1 } }), undefined)
  assert.equal(requestNotice({ ...result, highlights: [{ start: 0, end: 4, label: instruction }] }), undefined)
})
