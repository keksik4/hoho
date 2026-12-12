import test from 'node:test'
import assert from 'node:assert/strict'
import { budget, matches } from '../src/logic.ts'
import { isDialogue, caption } from '../src/dialogue.ts'
import { api } from '../src/api.ts'

const offer = { id: 'verified', priceGrosz: 34900, ticketId: 'T200', seller: 'leo', version: 1, text: 'Test' } as const
const snapshot = {
  wallet: { user: 'max' as const, balanceGrosz: 60000, tickets: [{ id: 'T100', event: 'Fest', sector: 'B', version: 1 }] },
  offers: [offer], events: [],
}
const buy = { kind: 'buy' as const, offerId: 'verified', limitGrosz: 40000 }
const proposal = { id: 'id-1', intent: buy, summary: 'Test', expiresAt: '2026-12-12T10:00:00Z',
  ticketId: 'T200', version: 1, priceGrosz: 34900 }

test('budget is parsed as grosz without floating point rounding or accepting partial amounts', () => {
  for (const [s, n] of [['0,01', 1], ['400',40000], ['41.09',4109], [' 40,7 ',4070], ['100000.00',10000000]] as const) {
    assert.equal(budget(s), n)
  }
  for (const s of ['0', '1e3', '-8', '1.291', '100000.01', '40 zł', '', '40.', '0,00', 'Infinity']) {
    assert.equal(budget(s), undefined)
  }
})

test('a change in current total, version, offer or budget prevents presenting stale consent', () => {
  assert(matches(proposal, buy, snapshot))
  for (const update of [{ priceGrosz: 34899 }, { ticketId: 'T100' }, { version: 2 }, { version: undefined }]) {
    assert(!matches({ ...proposal, ...update }, buy, snapshot))
  }
  assert(!matches(proposal, { ...buy, offerId: 'other' }, snapshot))
  assert(!matches(proposal, { ...buy, limitGrosz: 35000 }, snapshot))
  assert(!matches(proposal, buy, { ...snapshot, offers: [] }))
})

test('transfer proposal must reference a visible version and the selected recipient', () => {
  const intent = { kind: 'transfer' as const, ticketId: 'T100', recipient: 'ola' as const }
  const transfer = { ...proposal, intent, ticketId: 'T100' }
  assert(matches(transfer, intent, snapshot))
  assert(!matches(transfer, { ...intent, recipient: 'max' }, snapshot))
  assert(!matches({ ...transfer, version: 4 }, intent, snapshot))
  assert(!matches(transfer, intent, { ...snapshot, wallet: { ...snapshot.wallet, tickets: [] } }))
})

test('confirm and cancel send only the server proposal ID and never retry a failed write', async t => {
  const fetcher = t.mock.method(globalThis, 'fetch', async () => { throw new Error('test') })
  for (const action of ['cancel', 'confirm'] as const) {
    await assert.rejects(api[action]('id-1'))
    const [url, init] = fetcher.mock.calls.at(-1).arguments
    assert.equal(url, '/api/' + action)
    assert.deepEqual(JSON.parse(init.body), { proposalId: 'id-1' })
  }
  assert.equal(fetcher.mock.calls.length, 2)
})

const line = {
  id: 'fan-1', speaker: 'fan' as const, de: 'Hallo!', pl: 'Hej!', audio: '/dialogue/line.mp3', durationMs: 2000,
  cues: [{ atMs: 0, de: 'A', pl: 'a' }, { atMs: 1000, de: 'B', pl: 'b' }],
}

test('caption changes on the exact cue, tracks rewinds and falls back to full line', () => {
  assert(isDialogue({ lines: [line] }))
  assert.equal(caption(line, 999).de, 'A')
  assert.equal(caption(line, 1000).de, 'B')
  assert.equal(caption(line, 1300).pl, 'b')
  assert.equal(caption(line, 0).pl, 'a')
  assert.equal(caption({ ...line, cues: undefined }, 1000).de, 'Hallo!')
})

test('invalid subtitles and non-local tracks are rejected', () => {
  assert(!isDialogue({ lines: [] }))
  for (const change of [{ audio: 'https://example.com/song.mp3' }, { audio: '/dialogue/../x.mp3' }, { pl: '' },
    { cues: [...line.cues].reverse() }, { durationMs: 1000 }, { speaker: 'other' }]) {
    assert(!isDialogue({ lines: [{ ...line, ...change }] }))
  }
})
