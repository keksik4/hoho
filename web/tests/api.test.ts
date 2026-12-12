import test from 'node:test'
import assert from 'node:assert/strict'
import { api, isSnapshot, isResult, latestRequest } from '../src/api.ts'

const event = {
  id: 'event-1', action: 'verify', time: '2026-12-12T10:00:00Z',
  reason: 'Próba interfejsu', decision: 'review', writes: 0,
}

const result = { decision: 'review', explanation: 'Test', signals: ['test'], evidence: event }

test('a late response cannot restore a decision after an edit or a second request', () => {
  const requests = latestRequest()
  const first = requests.begin()
  requests.cancel()
  assert.equal(first.signal.aborted, true)
  assert.equal(first.current(), false)
  const second = requests.begin()
  const last = requests.begin()
  assert.equal(second.current(), false)
  assert.equal(last.current(), true)
  assert.equal(last.signal.aborted, false)
})

test('incomplete wallet or amounts in fractional grosz must not render', () => {
  const state = {
    wallet: { user: 'max', balanceGrosz: 60000, tickets: [] },
    events: [event], offers: [],
  }
  assert.equal(isSnapshot(state), true)
  assert.equal(isSnapshot({ ...state, wallet: {} }), false)
  assert.equal(isSnapshot({ ...state, wallet: { ...state.wallet, balanceGrosz: 1.5 } }), false)
  assert.equal(isSnapshot({ ...state, offers: [null] }), false)
})

test('only supported results with complete evidence and well-formed signals are displayed', () => {
  assert.equal(isResult(result), true)
  for (const change of [
    { decision: 'yes' }, { evidence: {} }, { signals: [null] }, { proposal: { id: '' } },
  ]) assert.equal(isResult({ ...result, ...change }), false)
})

test('decision and history checks use the same validated sources and statuses', () => {
  const check = { label: 'Zgoda', value: 'Czeka na Ciebie', status: 'warn', source: 'policy' }
  assert(isResult({ ...result, checks: [check], evidence: { ...event, checks: [check] } }))
  for (const change of [{ status: 'verified' }, { source: 'unknown' }, { value: {} }, { label: null }]) {
    const checks = [{ ...check, ...change }]
    assert(!isResult({ ...result, checks }))
    assert(!isResult({ ...result, evidence: { ...event, checks } }))
  }
})

test('verify sends the verbatim seller quote separately from the request', async t => {
  const intent = { kind: 'verify', offerId: 'suspect', text: ' Möchtest du ein Ticket?\n🎫' } as const
  const body = { message: 'Sprawdź ofertę', intent }
  const fn = t.mock.method(globalThis, 'fetch', async () => Response.json(result))
  assert.deepEqual(await api.agent(body), result)
  const [url, init] = fn.mock.calls[0].arguments
  assert.equal(url, '/api/agent')
  assert.equal(init.method, 'POST')
  assert.deepEqual(JSON.parse(init.body), body)
  assert.equal(init.credentials, 'same-origin')
})

test('a technical error or invalid payload cannot be presented as a decision', async t => {
  const fn = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ error: 'Test przerwy technicznej' }, { status: 503 }))
  await assert.rejects(api.state(), /przerwy technicznej/)
  fn.mock.mockImplementation(async () => Response.json({}))
  await assert.rejects(api.state(), /niepełne dane/)
})
