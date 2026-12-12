import test from 'node:test'
import assert from 'node:assert/strict'
import type { Evidence, Result, Snapshot } from '../../shared/shop.ts'
import type { Phase } from '../src/useOperation.ts'
import { createWalletSync } from '../src/useWalletSync.ts'

const deal = {
  dealId: 'headphones-1', merchant: 'Fala', baseGrosz: 32_900, shippingGrosz: 2_000,
  totalGrosz: 34_900, deliveryDays: 2, version: 1,
}
const opened: Evidence = {
  id: 'review', time: '2026-12-12T10:00:00Z', action: 'buy', reason: 'CONSENT_REQUIRED', decision: 'review', writes: 0,
}
const cancelled: Evidence = { ...opened, id: 'cancel', reason: 'CANCELLED', decision: 'deny' }
const proposal: Result = {
  decision: 'review', explanation: 'Sprawdź cenę', signals: [], evidence: opened,
  proposal: {
    id: 'first', version: 1, summary: 'Słuchawki', expiresAt: '2026-12-12T10:05:00Z',
    intent: { kind: 'buy', productId: 'headphones', limitGrosz: 40_000 }, deal, priceGrosz: deal.totalGrosz,
  },
}

function state(...events: Evidence[]): Snapshot {
  return {
    wallet: { user: 'max', items: [] }, events, offers: [],
    products: [{ ...deal, id: 'headphones', title: 'Słuchawki', deals: [deal] }],
  }
}

function delayedRead() {
  let resolve!: (value: Snapshot) => void
  const promise = new Promise<Snapshot>(resume => { resolve = resume })
  return { promise, resolve }
}

function tab(read: (signal?: AbortSignal) => Promise<Snapshot>, result?: Result, onRemoteRequest?: () => void) {
  const calls: string[] = []
  const operation = {
    phase: undefined as Phase | undefined,
    result,
    clear() { calls.push('clear'); operation.result = undefined },
  }
  const view = {
    snapshot: state(opened) as Snapshot | undefined,
    operation,
    onRemoteRequest,
    update(next: Snapshot) { calls.push('update'); view.snapshot = next },
    reload() { calls.push('reload'); view.snapshot = undefined },
  }
  const sync = createWalletSync(() => view, read)
  return { calls, view, sync }
}

test('ordinary renders, form edits and unrelated channel data cause no state requests', async () => {
  const { sync, view, calls } = tab(async () => assert.fail('Unexpected state read'))
  await sync.settle()
  view.operation.phase = 'agent'
  await sync.settle()
  view.operation.phase = undefined
  await sync.settle()
  await sync.receive({ wallet: { user: 'ola', items: [] } })
  await sync.receive('request')
  assert.deepEqual(calls, [])
})

test('a same-account zero-write result updates history without resetting the form', async () => {
  const next = state(cancelled, opened)
  const { sync, view, calls } = tab(async () => next)
  await sync.receive('result')
  assert.deepEqual(calls, ['update'])
  assert.equal(view.snapshot, next)
})

test('a late read-only gift result cannot expire an open quote or interrupt a payment', async () => {
  const { sync, calls, view } = tab(async () => assert.fail('Checkout owns its state read'), proposal)
  await sync.receive('ideas')
  assert.equal(view.operation.result, proposal)
  view.operation.phase = 'confirm'
  await sync.receive('ideas')
  view.operation.result = undefined
  view.operation.phase = undefined
  await sync.settle()
  assert.deepEqual(calls, [])
})

test('read-only gift searches refresh history when the account is idle', async () => {
  const next = state({ ...opened, action: 'assist', reason: 'CATALOG_MATCH' })
  const { sync, calls, view } = tab(async () => next)
  await sync.receive('ideas')
  assert.equal(view.snapshot, next)
  assert.deepEqual(calls, ['update'])
})

test('a new request immediately dismisses the previous consent even without a reply', async () => {
  const { sync, calls } = tab(async () => assert.fail('No result yet'), proposal)
  await sync.receive('request')
  await sync.receive('request')
  assert.deepEqual(calls, ['clear'])
})

test('a remote request stops automatic follow-up immediately without waiting for a write or reading state', async () => {
  let stopped = 0
  const { sync, calls, view } = tab(async () => assert.fail('Unexpected state read'), undefined, () => { stopped++ })
  view.operation.phase = 'agent'
  await sync.receive({ change: 'request' })
  assert.equal(stopped, 0)
  await sync.receive('request')
  assert.equal(stopped, 1)
  view.operation.phase = undefined
  await sync.settle()
  assert.equal(stopped, 1)
  assert.deepEqual(calls, [])
})

test('an account update or price change alone does not interrupt an unrelated draft', async () => {
  const { sync, calls } = tab(async () => state(), undefined, () => assert.fail('Unexpected remote request'))
  await sync.receive('result')
  await sync.receive('market')
  assert.deepEqual(calls, ['update', 'update'])
})

test('an order confirmed elsewhere replaces consent with the refreshed order and receipt', async () => {
  const paid: Evidence = { ...opened, id: 'paid', decision: 'allow', reason: 'PURCHASED', writes: 1 }
  const next = state(paid, opened)
  next.wallet.items = [{ id: 'Z001', kind: 'order', title: 'Słuchawki', valueGrosz: deal.totalGrosz, version: 1 }]
  next.receipts = [{
    orderId: 'Z001', title: 'Słuchawki', merchant: deal.merchant, paidAt: paid.time,
    totalGrosz: deal.totalGrosz, simulated: true, method: 'blik',
  }]
  const { sync, calls, view } = tab(async () => next, proposal)
  await sync.receive('result')
  assert.deepEqual(calls, ['clear', 'update'])
  assert.equal(view.operation.result, undefined)
  assert.equal(view.snapshot?.wallet.items[0]?.id, 'Z001')
  assert.equal(view.snapshot?.receipts?.[0]?.orderId, 'Z001')
})

test('a cancellation or replacement recorded in another tab removes stale consent', async () => {
  for (const newest of [cancelled, { ...opened, id: 'replacement' }]) {
    const { sync, calls } = tab(async () => state(newest, opened), proposal)
    await sync.receive('result')
    assert.deepEqual(calls, ['clear', 'update'])
  }
})

test('market repricing does not consume the original confirmation', async () => {
  const next = state(opened)
  const price = { ...deal, baseGrosz: 36_900, totalGrosz: 38_900, version: 2 }
  next.products = [{ ...next.products[0]!, ...price, deals: [price] }]
  const { sync, view, calls } = tab(async () => next, proposal)
  await sync.receive('market')
  assert.deepEqual(calls, ['update'])
  assert.equal(view.snapshot?.products[0]?.totalGrosz, 38_900)
  assert.equal(view.operation.result?.proposal?.priceGrosz, 34_900)
})

test('an attempt against a gone ID does not dismiss a different active proposal', async () => {
  const gone = { ...cancelled, id: 'gone', action: 'confirm', reason: 'PROPOSAL_GONE' }
  const { sync, calls } = tab(async () => state(gone, opened), proposal)
  await sync.receive('result')
  assert.deepEqual(calls, ['update'])
})

test('notifications during a local write collapse to one refresh after it settles', async () => {
  const { sync, view, calls } = tab(async () => state(cancelled, opened), proposal)
  view.operation.phase = 'confirm'
  await sync.receive('result')
  await sync.receive('market')
  assert.deepEqual(calls, [])
  view.operation.result = undefined
  view.operation.phase = undefined
  await sync.settle()
  await sync.settle()
  assert.deepEqual(calls, ['update'])
})

test('a session switch or reset takes priority over an in-flight read even for the same account', async () => {
  const delayed = delayedRead()
  let signal: AbortSignal | undefined
  const { sync, calls } = tab(s => { signal = s; return delayed.promise }, proposal)
  const pending = sync.receive('result')
  await sync.receive('session')
  assert.equal(signal?.aborted, true)
  delayed.resolve(state(opened))
  await pending
  assert.deepEqual(calls, ['reload'])
})

test('a change of account detected by the background read never populates the old view', async () => {
  const other = state()
  other.wallet = { user: 'ola', items: [] }
  const { sync, calls } = tab(async () => other)
  await sync.receive('result')
  assert.deepEqual(calls, ['reload'])
})

test('a superseded state read cannot restore history after a faster second read', async () => {
  const delayed = delayedRead()
  const latest = state(cancelled, opened)
  let first = true
  const { sync, view, calls } = tab(() => first ? delayed.promise : Promise.resolve(latest))
  const older = sync.receive('market')
  first = false
  await sync.receive('result')
  delayed.resolve(state(opened))
  await older
  assert.deepEqual(calls, ['update'])
  assert.equal(view.snapshot, latest)
})

test('a failed background read cannot leave unverified confirmation available', async () => {
  const { sync, calls } = tab(async () => { throw new Error('Connection interrupted') }, proposal)
  await sync.receive('result')
  assert.deepEqual(calls, ['clear'])
})

test('a local write interrupts a background read and resumes it against the latest state', async () => {
  const delayed = delayedRead()
  const latest = state(cancelled, opened)
  let signal: AbortSignal | undefined
  const { sync, view, calls } = tab(s => {
    if (signal) return Promise.resolve(latest)
    signal = s
    return delayed.promise
  }, proposal)
  const old = sync.receive('market')
  view.operation.phase = 'confirm'
  await sync.settle()
  assert.equal(signal?.aborted, true)
  delayed.resolve(state(opened))
  await old
  assert.deepEqual(calls, [])
  view.operation.result = undefined
  view.operation.phase = undefined
  await sync.settle()
  assert.deepEqual(calls, ['update'])
  assert.equal(view.snapshot, latest)
})

test('a completed local update during a read prevents stale data from winning', async () => {
  const delayed = delayedRead()
  const latest = state(cancelled, opened)
  let first = true
  const { sync, view, calls } = tab(() => first ? delayed.promise : Promise.resolve(latest))
  const old = sync.receive('market')
  view.snapshot = state(opened)
  first = false
  delayed.resolve(state())
  await old
  assert.deepEqual(calls, ['update'])
  assert.equal(view.snapshot, latest)
})

test('invalidation during a local operation targets only the proposal active at that time', async () => {
  const replacement: Result = { ...proposal, proposal: { ...proposal.proposal!, id: 'replacement' } }
  for (const result of [proposal, replacement]) {
    const { sync, view, calls } = tab(async () => assert.fail('Unexpected state read'), proposal)
    view.operation.phase = 'market'
    await sync.receive('request')
    assert.deepEqual(calls, [])
    view.operation.result = result
    view.operation.phase = undefined
    await sync.settle()
    assert.deepEqual(calls, result === proposal ? ['clear'] : [])
  }
})
