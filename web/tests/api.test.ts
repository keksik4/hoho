import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import type { CatalogOffer, CatalogSearch, Deal, Offer, Proposal, Receipt, RequestBody, Result, Snapshot } from '../../shared/shop.ts'
import { api, describeError, isSnapshot, isResult, latestRequest } from '../src/api.ts'

const event = {
  id: 'event-1', action: 'verify', time: '2026-12-12T10:00:00Z',
  reason: 'CONTENT_REVIEW', decision: 'review', writes: 0,
} as const
const result = { decision: 'review', explanation: 'Test', signals: ['test'], evidence: event } satisfies Result
const gift = { id: 'G200', kind: 'gift', title: 'Karta podarunkowa', valueGrosz: 20_000, version: 1 } as const
const deal = {
  dealId: 'headphones-1', merchant: 'Fala', baseGrosz: 32_900, shippingGrosz: 2_000,
  totalGrosz: 34_900, deliveryDays: 2, version: 1,
} satisfies Deal
const alternative = {
  dealId: 'headphones-2', merchant: 'Piksel', baseGrosz: 29_900, shippingGrosz: 7_000,
  totalGrosz: 36_900, deliveryDays: 4, version: 1,
} satisfies Deal
const product = { ...deal, id: 'headphones', title: 'Słuchawki bezprzewodowe', deals: [deal, alternative] }
const offer = {
  id: 'verified', ticketId: 'SF-205', event: 'Summer Festival', day: 'Sobota', sector: 'A', gate: '2',
  venue: 'Park', seller: 'leo', version: 1, priceGrosz: 0, text: 'Kasa festiwalu', channel: 'market',
} satisfies Offer
const state = {
  wallet: { user: 'max', balanceGrosz: 60_000, items: [gift] }, events: [], products: [product], offers: [offer],
} satisfies Snapshot
const ola = { ...state, wallet: { user: 'ola', balanceGrosz: 0, items: [] } } satisfies Snapshot
const proposal = {
  id: '8f33e32e-a643-42f3-a890-28931c1ce75d', summary: 'Słuchawki z dostawą', expiresAt: '2026-12-12T10:05:00Z',
  version: 1, intent: { kind: 'buy', productId: product.id, limitGrosz: 40_000 }, deal, priceGrosz: deal.totalGrosz,
} satisfies Proposal
const quote = {
  ...result, product, proposal, signals: [],
  evidence: { ...event, action: 'buy', reason: 'CONSENT_REQUIRED' },
} satisfies Result
const listing = {
  store: 'Fala', url: 'https://fala.example/produkt-1', checkedAt: '2026-12-12',
  priceGrosz: 32_900, shippingGrosz: 2_000, imageUrl: 'https://images.example/produkt-1.webp', condition: 'new',
} satisfies CatalogOffer
const item = {
  id: 'public-1', title: 'Słuchawki Test 1', brand: 'Test', category: 'headphones',
  features: ['Bluetooth', 'USB-C'], offers: [listing],
}
const catalog = {
  total: 15, limitGrosz: 40_000, items: [item],
  sources: [{ store: 'Fala', count: 10 }, { store: 'Piksel', count: 5 }],
} satisfies CatalogSearch
const search = {
  ...result, catalog,
  evidence: { ...event, action: 'assist', reason: 'CATALOG_MATCH' },
} satisfies Result
const receipt = {
  orderId: 'Z001', merchant: deal.merchant, title: product.title, totalGrosz: deal.totalGrosz,
  balanceGrosz: 25_100, paidAt: '2026-12-12T10:01:00Z', method: 'wallet', simulated: true,
} satisfies Receipt
const purchased = {
  decision: 'allow', explanation: 'Pobrano 349 zł.', signals: [], product,
  evidence: { ...event, action: 'buy', decision: 'allow', reason: 'PURCHASED', writes: 3 },
} satisfies Result

function capture(t: TestContext, reply: () => Response) {
  const calls: { url: string; init: RequestInit }[] = []
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init: RequestInit = {}) => {
    calls.push({ url: String(input), init })
    return reply()
  })
  return calls
}

function assertPost(calls: ReturnType<typeof capture>, path: string, payload: object) {
  assert.equal(calls.length, 1)
  const { url, init } = calls[0]!
  assert.equal(url, '/api/' + path)
  assert.equal(init.method, 'POST')
  assert.equal(init.credentials, 'same-origin')
  assert.equal(new Headers(init.headers).get('Content-Type'), 'application/json')
  assert(typeof init.body === 'string')
  assert.deepEqual(JSON.parse(init.body), payload)
}

test('a late response cannot restore a decision after an edit or a second request', () => {
  const requests = latestRequest()
  const first = requests.begin()
  requests.cancel()
  assert.equal(first.signal.aborted, true)
  assert.equal(first.current(), false)
  const second = requests.begin()
  const last = requests.begin()
  assert(second.signal.aborted)
  assert.equal(second.current(), false)
  assert.equal(last.current(), true)
  assert.equal(last.signal.aborted, false)
})

test('only demo wallets with complete gift cards and orders in whole grosz render', () => {
  const order = { id: 'Z001', kind: 'order', title: product.title, valueGrosz: deal.totalGrosz, version: 1 }
  assert(isSnapshot(state))
  assert(isSnapshot(ola))
  assert(isSnapshot({ ...state, wallet: { ...state.wallet, items: [gift, order] } }))
  for (const change of [{ user: 'leo' }, { balanceGrosz: 1.5 }, { balanceGrosz: -1 }, { items: undefined }]) {
    assert(!isSnapshot({ ...state, wallet: { ...state.wallet, ...change } }))
  }
  for (const change of [{ kind: 'ticket' }, { version: -1 }, { title: null }, { valueGrosz: 1.5 }]) {
    assert(!isSnapshot({ ...state, wallet: { ...state.wallet, items: [gift, { ...order, ...change }] } }))
  }
  assert(!isSnapshot({ ...state, wallet: {} }))
  assert(!isSnapshot({ ...state, products: undefined }))
})

test('zero-price ticket offers still need complete metadata and valid approval IDs', () => {
  const approval = { ...event, decision: 'allow', reason: 'REGISTRY_MATCH', writes: 1 } as const
  assert(isResult({ ...result, decision: 'allow', evidence: approval, signals: [], offer }))
  assert(isSnapshot({ ...state, approvedOfferIds: [offer.id], events: [approval] }))
  assert(!isSnapshot({ ...state, approvedOfferIds: [1] }))
  assert(!isSnapshot({ ...state, offers: [null] }))
  for (const change of [{ priceGrosz: -1 }, { gate: null }, { version: undefined }, { channel: 'unknown' }]) {
    const invalid = { ...offer, ...change }
    assert(!isResult({ ...result, offer: invalid }))
    assert(!isSnapshot({ ...state, offers: [invalid] }))
  }
})

test('delivered totals must add up on the product, every listed deal and the proposal', () => {
  assert(isResult(quote))
  for (const change of [
    { shippingGrosz: -1 }, { totalGrosz: 32_900 }, { baseGrosz: 32_899.5, shippingGrosz: 2_000.5 },
    { deliveryDays: 0 }, { version: -1 }, { merchant: null }, { dealId: undefined },
  ]) {
    const invalid = { ...deal, ...change }
    const listed = { ...product, deals: [deal, invalid] }
    assert(!isSnapshot({ ...state, products: [{ ...product, ...change }] }))
    assert(!isSnapshot({ ...state, products: [listed] }))
    assert(!isResult({ ...quote, product: listed }))
    assert(!isResult({ ...quote, proposal: { ...proposal, deal: invalid } }))
  }
})

test('a public search may return a limited page, several conditions or no items at all', () => {
  const minimal = { store: 'Piksel', url: 'https://piksel.example/1', checkedAt: event.time, priceGrosz: 1 }
  const offers = [minimal, listing, { ...listing, condition: 'used', shippingGrosz: 0 },
    { ...listing, condition: 'refurbished' }]
  assert(isResult({ ...search, catalog: { ...catalog, items: [{ ...item, offers }] } }))
  assert(isResult({ ...search, evidence: { ...search.evidence, reason: 'NO_MATCH' }, catalog: { total: 0, items: [] } }))
  for (const change of [
    { total: 0 }, { total: 1.5 }, { limitGrosz: -1 }, { items: null }, { sources: {} },
    { sources: [{ store: 'Fala', count: -1 }] }, { sources: [{ store: null, count: 1 }] },
  ]) assert(!isResult({ ...search, catalog: { ...catalog, ...change } }))
  for (const change of [{ id: null }, { category: null }, { brand: 1 }, { features: [1] }, { offers: [] }]) {
    assert(!isResult({ ...search, catalog: { ...catalog, items: [{ ...item, ...change }] } }))
  }
})

test('every public shop and photo URL must be absolute HTTPS without credentials', () => {
  const accept = (change: object) => isResult({
    ...search, catalog: { ...catalog, items: [{ ...item, offers: [listing, { ...listing, ...change }] }] },
  })
  assert(accept({ url: 'https://sklep.example/page?q=lamp#offer', imageUrl: 'https://cdn.example/1' }))
  for (const value of [
    null, '', '/offer/1', '//shop.example/1', 'https://', 'http://shop.example/1', 'data:text/plain,test',
    'javascript:void(0)', 'https://name@shop.example/1', 'https://:demo@shop.example/1',
  ]) {
    assert(!accept({ url: value }))
    assert(!accept({ imageUrl: value }))
  }
  for (const change of [
    { priceGrosz: 0 }, { priceGrosz: 1.2 }, { shippingGrosz: -1 }, { condition: 'broken' },
    { store: null }, { checkedAt: 'invalid' },
  ]) assert(!accept(change))
})

test('the wallet accepts optional public catalog size only as complete whole-number counters', () => {
  const stats = { products: 10, offers: 16, stores: 3 }
  assert(isSnapshot({ ...state, catalogStats: stats }))
  for (const change of [{ products: -1 }, { offers: 1.5 }, { stores: undefined }]) {
    assert(!isSnapshot({ ...state, catalogStats: { ...stats, ...change } }))
  }
})

test('reference products identify themselves both in the decision and in a wallet snapshot', () => {
  const reference = { ...product, id: item.id, referenceId: item.id, title: item.title }
  const dynamic = { ...proposal, intent: { ...proposal.intent, productId: item.id } }
  assert(isResult({ ...quote, proposal: dynamic, product: reference }))
  assert(isSnapshot({ ...state, products: [reference] }))
  const other = { ...reference, referenceId: 'other' }
  assert(!isResult({ ...quote, proposal: dynamic, product: other }))
  assert(!isSnapshot({ ...state, products: [other] }))
})

test('only a successful purchase may issue a receipt and all stored receipts must be simulated', () => {
  assert(isResult({ ...purchased, receipt }))
  assert(isSnapshot({ ...state, receipts: [receipt] }))
  assert(!isResult({ ...quote, receipt }))
  assert(!isResult({ ...purchased, receipt, evidence: { ...purchased.evidence, reason: 'TRANSFERRED' } }))
  assert(!isResult({ ...purchased, receipt, decision: 'deny', evidence: { ...purchased.evidence, decision: 'deny' } }))
  for (const change of [
    { simulated: false }, { simulated: undefined }, { method: 'wire' }, { paidAt: 'invalid' },
    { orderId: null }, { orderId: '' }, { orderId: '  ' }, { title: null }, { merchant: null },
    { totalGrosz: 0 }, { totalGrosz: 1.5 }, { balanceGrosz: -1 },
  ]) {
    const invalid = { ...receipt, ...change }
    assert(!isResult({ ...purchased, receipt: invalid }))
    assert(!isSnapshot({ ...state, receipts: [receipt, invalid] }))
  }
})

test('only supported results with complete evidence and well-formed signals are displayed', () => {
  assert.equal(isResult(result), true)
  for (const change of [
    { decision: 'yes' }, { evidence: {} }, { signals: [null] }, { proposal: { id: '' } },
    { evidence: { ...event, decision: 'allow' } }, { evidence: { ...event, writes: -1 } },
  ]) assert.equal(isResult({ ...result, ...change }), false)
})

test('only a review may present consent, with a specific quote and an optional 1–30 day deadline', () => {
  const deadline = (maxDeliveryDays: number) => {
    const express = { ...deal, deliveryDays: 1 }
    return isResult({
      ...quote, product: { ...product, ...express, deals: [express] },
      proposal: { ...proposal, deal: express, intent: { ...proposal.intent, maxDeliveryDays } },
    })
  }
  assert(deadline(1))
  assert(deadline(30))
  for (const days of [0, -1, 1.5, 31]) assert(!deadline(days))
  for (const decision of ['allow', 'deny']) {
    assert(!isResult({ ...quote, decision, evidence: { ...quote.evidence, decision } }))
  }
  for (const change of [
    { deal: undefined }, { priceGrosz: null }, { expiresAt: 'bad' }, { id: '' }, { version: -1 }, { version: undefined },
  ]) {
    assert(!isResult({ ...quote, proposal: { ...proposal, ...change } }))
  }
})

test('gift consent needs a concrete card and a supported recipient', () => {
  const intent = { kind: 'transfer', itemId: gift.id, recipient: 'ola' }
  const transfer = { id: 'gift-1', summary: 'Przekaż kartę', intent, version: 1, expiresAt: proposal.expiresAt }
  const review = { ...result, signals: [], evidence: { ...quote.evidence, action: 'transfer' } }
  assert(isResult({ ...review, proposal: transfer }))
  for (const change of [{ recipient: 'leo' }, { itemId: undefined }, { kind: 'assist' }]) {
    assert(!isResult({ ...review, proposal: { ...transfer, intent: { ...intent, ...change } } }))
  }
})

test('risk markers use a nonempty half-open UTF-16 range and a text label', () => {
  const start = '🎫 '.length
  const mark = { start, end: start + 'sofort'.length, label: 'Presja czasu' }
  assert(isResult({ ...result, highlights: [mark] }))
  for (const change of [{ start: -1 }, { start: 1.5 }, { end: start }, { end: 1 }, { end: Infinity }, { label: null }]) {
    assert(!isResult({ ...result, highlights: [{ ...mark, ...change }] }))
  }
})

test('decision and history checks use the same validated sources and statuses', () => {
  const check = { label: 'Zgoda', value: 'Czeka na Ciebie', status: 'warn', source: 'policy' }
  assert(isResult({ ...result, checks: [check], evidence: { ...event, checks: [check] } }))
  for (const change of [{ status: 'verified' }, { source: 'unknown' }, { value: {} }, { label: null }]) {
    const checks = [{ ...check, ...change }]
    assert(!isResult({ ...result, checks }))
    assert(!isResult({ ...result, evidence: { ...event, checks } }))
    assert(!isSnapshot({ ...state, events: [{ ...event, checks }] }))
  }
})

test('a wallet refresh bypasses the cache and forwards cancellation to fetch', async t => {
  const task = new AbortController()
  const calls = capture(t, () => Response.json(state))
  assert.deepEqual(await api.state(task.signal), state)
  assert.equal(calls.length, 1)
  const { url, init } = calls[0]!
  assert.equal(url, '/api/state')
  assert.equal(init.method, 'GET')
  assert.equal(init.credentials, 'same-origin')
  assert.equal(init.cache, 'no-store')
  assert.equal(init.body, undefined)
  assert.equal(init.signal?.aborted, false)
  task.abort()
  assert.equal(init.signal?.aborted, true)
})

test('switching to Ola submits just the selected user and loads her wallet', async t => {
  const calls = capture(t, () => Response.json(ola))
  assert.deepEqual(await api.session('ola'), ola)
  assertPost(calls, 'session', { user: 'ola' })
})

test('reset does not send wallet contents back to the server', async t => {
  const calls = capture(t, () => Response.json(state))
  assert.deepEqual(await api.reset(), state)
  assertPost(calls, 'reset', {})
})

test('switching accounts rejects a valid snapshot of the previous wallet', async t => {
  capture(t, () => Response.json(state))
  await assert.rejects(api.session('ola'), /niepełne dane/)
})

test('reset must return the initial Max wallet, never an Ola snapshot', async t => {
  capture(t, () => Response.json(ola))
  await assert.rejects(api.reset(), /niepełne dane/)
})

test('verify sends the verbatim seller quote separately from the request', async t => {
  const intent = { kind: 'verify', offerId: 'suspect', text: ' Möchtest du ein Ticket?\n🎫' } as const
  const body = { message: 'Sprawdź ofertę', intent }
  const calls = capture(t, () => Response.json(result))
  assert.deepEqual(await api.agent(body), result)
  assertPost(calls, 'agent', body)
})

test('a free-form request sends no inferred product, card or price from the client', async t => {
  const body = { message: 'Znajdź słuchawki do 400 zł z dostawą w dwa dni.', intent: { kind: 'assist' } } as const
  const resolved = { ...proposal, intent: { ...proposal.intent, maxDeliveryDays: 2 } }
  const calls = capture(t, () => Response.json({ ...quote, proposal: resolved }))
  const response = await api.agent(body)
  assert.deepEqual(response.proposal, resolved)
  assertPost(calls, 'agent', body)
})

test('a filtered search forwards stores and used inventory without initiating checkout', async t => {
  const body = {
    message: 'Znajdź słuchawki do 400 zł.',
    intent: { kind: 'assist', includeUsed: true, stores: ['Piksel', 'Fala'] },
  } satisfies RequestBody
  const calls = capture(t, () => Response.json(search))
  assert.deepEqual(await api.agent(body), search)
  assertPost(calls, 'agent', body)
})

test('selecting a public item requests just a quote for its ID and limit', async t => {
  const intent = { ...proposal.intent, productId: item.id }
  const reference = { ...product, id: item.id, referenceId: item.id, title: item.title }
  const body = { message: 'Przygotuj zakup ' + item.title + ' do 400 zł.', intent }
  const response = { ...quote, proposal: { ...proposal, intent }, product: reference }
  const calls = capture(t, () => Response.json(response))
  assert.deepEqual(await api.agent(body), response)
  assertPost(calls, 'agent', body)
})

test('a market price change returns a fresh snapshot and sends only the proposal ID', async t => {
  const changed = { ...deal, baseGrosz: 36_900, totalGrosz: 38_900, version: 2 }
  const next = { ...state, products: [{ ...product, ...alternative, deals: [alternative, changed] }] }
  const calls = capture(t, () => Response.json(next))
  assert.deepEqual(await api.market(proposal.id), next)
  assertPost(calls, 'market', { proposalId: proposal.id })
})

test('confirmation preserves a refusal when shop terms changed after the quote', async t => {
  const denied = {
    decision: 'deny', explanation: 'Cena zmieniła się.', signals: [],
    evidence: { ...event, action: 'buy', decision: 'deny', reason: 'TERMS_CHANGED', writes: 0 },
  } satisfies Result
  const calls = capture(t, () => Response.json(denied))
  assert.deepEqual(await api.confirm(proposal.id), denied)
  assertPost(calls, 'confirm', { proposalId: proposal.id })
})

test('confirmation of an unchanged purchase returns the final evidence without another proposal', async t => {
  const calls = capture(t, () => Response.json(purchased))
  assert.deepEqual(await api.confirm(proposal.id), purchased)
  assertPost(calls, 'confirm', { proposalId: proposal.id })
})

for (const method of ['wallet', 'blik', 'card', 'visa', 'mastercard'] as const) {
  test('explicit confirmation via ' + method + ' sends no payment details or client-supplied amount', async t => {
    const response = { ...purchased, receipt: { ...receipt, method } }
    const calls = capture(t, () => Response.json(response))
    assert.deepEqual(await api.confirm(proposal.id, method), response)
    const expected = method === 'wallet' ? { proposalId: proposal.id } : { proposalId: proposal.id, method }
    assertPost(calls, 'confirm', expected)
  })
}

test('a receipt must name the payment method explicitly selected for confirmation', async t => {
  const calls = capture(t, () => Response.json({ ...purchased, receipt: { ...receipt, method: 'card' } }))
  await assert.rejects(api.confirm(proposal.id, 'blik'), /niepełne dane/)
  assertPost(calls, 'confirm', { proposalId: proposal.id, method: 'blik' })
})

test('cancellation rejects a purchase receipt without retrying the write', async t => {
  const calls = capture(t, () => Response.json({ ...purchased, receipt }))
  await assert.rejects(api.cancel(proposal.id), /niepełne dane/)
  assertPost(calls, 'cancel', { proposalId: proposal.id })
})

test('an ordinary cancellation still returns the recorded zero-write decision', async t => {
  const cancelled = {
    decision: 'deny', explanation: 'Anulowano.', signals: [],
    evidence: { ...event, action: 'buy', decision: 'deny', reason: 'CANCELLED', writes: 0 },
  } satisfies Result
  const calls = capture(t, () => Response.json(cancelled))
  assert.deepEqual(await api.cancel(proposal.id), cancelled)
  assertPost(calls, 'cancel', { proposalId: proposal.id })
})

for (const action of ['cancel', 'confirm', 'market'] as const) {
  test(action + ' sends only the proposal ID and never retries a failed write', async t => {
    const calls = capture(t, () => { throw new Error('test') })
    await assert.rejects(api[action](proposal.id), /Brak połączenia/)
    assertPost(calls, action, { proposalId: proposal.id })
  })
}

test('confirmation and market requests reject swapped response formats', async t => {
  let reply: unknown = state
  capture(t, () => Response.json(reply))
  await assert.rejects(api.confirm(proposal.id), /niepełne dane/)
  reply = result
  await assert.rejects(api.market(proposal.id), /niepełne dane/)
})

test('a timed-out confirmation is reported once and never retried', async t => {
  const timeout = new DOMException('Request timed out', 'TimeoutError')
  t.mock.method(AbortSignal, 'timeout', () => AbortSignal.abort(timeout))
  const calls = capture(t, () => { throw timeout })
  await assert.rejects(api.confirm(proposal.id), /nie odpowiedział na czas/)
  assertPost(calls, 'confirm', { proposalId: proposal.id })
})

test('a technical error or invalid payload cannot be presented as a decision', async t => {
  const fn = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ error: 'Test przerwy technicznej' }, { status: 503 }))
  await assert.rejects(api.state(), /przerwy technicznej/)
  fn.mock.mockImplementation(async () => Response.json({}))
  await assert.rejects(api.state(), /niepełne dane/)
  fn.mock.mockImplementation(async () => Response.json(quote, { status: 503 }))
  await assert.rejects(api.agent({ message: 'Test', intent: { kind: 'assist' } }), /niepełne dane/)
})

test('the error banner uses the error message and a generic fallback for other values', () => {
  assert.equal(describeError(new Error('Brak połączenia.')), 'Brak połączenia.')
  assert.equal(describeError({ message: 'debug' }), 'Nie udało się wykonać operacji.')
})
