import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import type {
  CatalogOffer, CatalogSearch, Deal, GiftPlan, GiftUse, Offer, Proposal, Receipt, Reference, RequestBody, Result, Snapshot,
} from '../../shared/shop.ts'
import { api, describeError, isSnapshot, isResult, latestRequest } from '../src/api.ts'

const event = {
  id: 'event-1', action: 'verify', time: '2026-12-12T10:00:00Z',
  reason: 'CONTENT_REVIEW', decision: 'review', writes: 0,
} as const
const result = { decision: 'review', explanation: 'Test', signals: ['test'], evidence: event } satisfies Result
const gift = {
  id: 'G200', kind: 'gift', title: 'Karta podarunkowa', merchant: 'Fala', valueGrosz: 20_000, version: 3,
} as const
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
  wallet: { user: 'max', items: [gift] }, events: [], products: [product], offers: [offer],
} satisfies Snapshot
const ola = { ...state, wallet: { user: 'ola', items: [] } } satisfies Snapshot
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
const christmasCard = { ...gift, merchant: 'Media Expert' }
const christmasItem = {
  ...item, id: 'jbl-tune-730bt', title: 'JBL Tune 730BT czarne', brand: 'JBL',
  offers: [{ ...listing, store: christmasCard.merchant, priceGrosz: 18_000, shippingGrosz: 1_299 }],
}
const plan = {
  productId: christmasItem.id, title: christmasItem.title, merchant: christmasCard.merchant,
  priceGrosz: 18_000, shippingGrosz: 1_299, dueTodayGrosz: 19_299,
  giftDate: '2026-12-14', promotionDate: '2026-12-16', code: 'SWIETA20', discountPercent: 20,
  savingGrosz: 3_600, futureGrosz: 15_699, remainingGrosz: 4_301, itemId: gift.id, valueGrosz: gift.valueGrosz,
  recipient: 'ola', simulated: true, url: listing.url, imageUrl: listing.imageUrl,
} satisfies GiftPlan
const christmas = {
  ...search, catalog: { total: 1, items: [christmasItem], limitGrosz: 20_000 }, giftPlan: plan,
} satisfies Result
const receipt = {
  orderId: 'Z001', merchant: deal.merchant, title: product.title, totalGrosz: deal.totalGrosz,
  paidAt: '2026-12-12T10:01:00Z', method: 'blik', simulated: true,
} satisfies Receipt
const purchased = {
  decision: 'allow', explanation: 'Zapisano zamówienie.', signals: [], product,
  evidence: { ...event, action: 'buy', decision: 'allow', reason: 'PURCHASED', writes: 1 },
} satisfies Result
const partial = {
  itemId: gift.id, merchant: gift.merchant, version: gift.version,
  valueGrosz: gift.valueGrosz, appliedGrosz: 20_000, remainingGrosz: 0, dueGrosz: 14_900,
} satisfies GiftUse
const full = {
  ...partial, itemId: 'G400', valueGrosz: 40_000, appliedGrosz: 34_900, remainingGrosz: 5_100, dueGrosz: 0,
} satisfies GiftUse
const withGift = { ...purchased, evidence: { ...purchased.evidence, writes: 2 } }
const transferred = {
  decision: 'allow', explanation: 'Przekazano kartę Oli.', signals: [],
  evidence: { ...event, action: 'transfer', decision: 'allow', reason: 'TRANSFERRED', writes: 1 },
} satisfies Result
const holidayIntent = {
  kind: 'transfer', itemId: gift.id, recipient: 'ola', giftProductId: plan.productId,
} as const
const holidayReview = {
  ...result, signals: [], evidence: { ...quote.evidence, action: 'transfer' }, giftPlan: plan,
  proposal: {
    id: 'gift-1', summary: 'Przekaż kartę', intent: holidayIntent, version: gift.version, expiresAt: proposal.expiresAt,
  },
}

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

test('only supported accounts with complete gift cards and orders in whole grosz render', () => {
  const order = { id: 'Z001', kind: 'order', title: product.title, valueGrosz: deal.totalGrosz, version: 1 }
  assert(isSnapshot(state))
  assert(isSnapshot(ola))
  assert(isSnapshot({ ...state, wallet: { ...state.wallet, items: [gift, order] } }))
  for (const change of [{ user: 'leo' }, { items: undefined }]) {
    assert(!isSnapshot({ ...state, wallet: { ...state.wallet, ...change } }))
  }
  for (const change of [
    { kind: 'ticket' }, { version: -1 }, { title: null }, { valueGrosz: 1.5 }, { valueGrosz: -1 },
    { merchant: ' ' }, { merchant: 42 },
  ]) {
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

test('public deals distinguish known shipping from unavailable costs and historic pickup records', () => {
  const publicDeal = {
    ...deal, url: listing.url, imageUrl: listing.imageUrl, checkedAt: listing.checkedAt, fulfilment: 'shipping',
  }
  const pickup = {
    ...publicDeal, shippingGrosz: 0, baseGrosz: deal.totalGrosz, fulfilment: 'pickup', checkedAt: event.time,
  }
  for (const valid of [publicDeal, pickup, { ...pickup, fulfilment: 'unknown' }]) {
    const listed = { ...product, ...valid, deals: [valid] }
    assert(isSnapshot({ ...state, products: [listed] }))
    assert(isResult({ ...quote, product: listed, proposal: { ...proposal, deal: valid } }))
  }
  for (const change of [
    { url: 'http://fala.example/1' }, { url: '/relative' }, { url: 'https://name@fala.example/1' },
    { imageUrl: 'data:text/plain,fake' }, { imageUrl: 'https://name@images.example/1' },
    { checkedAt: 'not a date' }, { checkedAt: null }, { checkedAt: 0 }, { checkedAt: '2026-02-31' },
    { fulfilment: 'pickup' }, { fulfilment: 'unknown' }, { fulfilment: 'courier' }, { fulfilment: null },
  ]) {
    const invalid = { ...publicDeal, ...change }
    assert(!isSnapshot({ ...state, products: [{ ...product, ...invalid }] }))
    assert(!isResult({ ...quote, product: { ...product, deals: [deal, invalid] } }))
    assert(!isResult({ ...quote, proposal: { ...proposal, deal: invalid } }))
  }
})

function ratingViews(rating: unknown) {
  return [
    isResult({ ...search, catalog: { ...catalog, items: [{ ...item, offers: [{ ...listing, rating }] }] } }),
    isResult({ ...quote, proposal: { ...proposal, deal: { ...deal, rating } } }),
    isSnapshot({ ...state, products: [{ ...product, deals: [{ ...deal, rating }] }] }),
  ]
}

test('a shop rating needs a score on the five-point scale and an actual number of reviews', () => {
  for (const score of [4.6, 5]) assert.deepEqual(ratingViews({ score, count: 51 }), [true, true, true])
  for (const rating of [
    null, { score: 4 }, { score: '4', count: 1 }, { score: 5.1, count: 7 }, { score: -1, count: 2 },
    { score: 0, count: 1 }, { score: NaN, count: 9 }, { score: 3, count: 0 }, { score: 4, count: 3.5 },
    { score: 4, count: Number.MAX_SAFE_INTEGER + 1 },
  ]) assert.deepEqual(ratingViews(rating), [false, false, false])
  const rating = { score: 4.6, count: 3 }
  const unnamed = { ...listing, store: ' ', rating }
  assert(!isResult({ ...search, catalog: { ...catalog, items: [{ ...item, offers: [unnamed] }] } }))
  assert(!isResult({ ...quote, proposal: { ...proposal, deal: { ...deal, merchant: '', rating } } }))
})

test('review insights use only a nonempty sample from that rating and bounded lists of comments', () => {
  const views = (insights: unknown) => ratingViews({ score: 4.7, count: 15, insights })
  const insight = { sampleSize: 2, pros: ['Lekkie i wygodne.'], cons: ['Krótki przewód.'] }
  for (const valid of [
    insight, { ...insight, sampleSize: 1, pros: [] },
    { sampleSize: 15, pros: ['a'.repeat(200), 'b', 'c', 'd'], cons: [] },
  ]) assert.deepEqual(views(valid), [true, true, true])
  for (const sampleSize of [undefined, null, '2', 0, -1, 1.5, 16, NaN, Infinity]) {
    assert.deepEqual(views({ ...insight, sampleSize }), [false, false, false])
  }
  for (const invalid of [null, {}, false, [], 'tekst']) {
    assert.deepEqual(views(invalid), [false, false, false])
  }
  for (const key of ['pros', 'cons']) {
    for (const value of [undefined, null, 'tekst', [1], ['ok', null], [' '], ['a'.repeat(201)], ['a', 'b', 'c', 'd', 'e']]) {
      assert.deepEqual(views({ ...insight, [key]: value }), [false, false, false])
    }
  }
})

function suggested(suggestion: unknown, offers: CatalogOffer[] = [listing]) {
  return { ...search, catalog: { ...catalog, items: [{ ...item, offers, suggestion }] } }
}

test('a gift suggestion needs a reason and may omit the local recipient index', () => {
  const reason = 'Długi czas pracy przy słuchaniu muzyki.'
  assert(isResult(suggested({ reason })))
  for (const personIndex of [0, 1, 7]) assert(isResult(suggested({ reason, personIndex })))
  for (const invalid of [null, [], 1, {}, { reason: '  ' }, { reason: false }, { reason: { text: reason } }]) {
    assert(!isResult(suggested(invalid)))
  }
  for (const personIndex of [null, '0', -1, 1.5, 8, NaN]) assert(!isResult(suggested({ reason, personIndex })))
})

test('suggested gift coverage must match both the issuer and the delivered price of one actual offer', () => {
  const accepts = (gift: unknown, offers?: CatalogOffer[]) =>
    isResult(suggested({ reason: 'Na długie podróże.', gift }, offers))
  const otherStore = { ...listing, store: 'Piksel', url: 'https://piksel.example/1' }
  const cheaper = { ...listing, shippingGrosz: 0 }
  assert(accepts(partial, [otherStore, listing]))
  assert(accepts(full))
  const pickup = { store: listing.store, url: listing.url, priceGrosz: deal.totalGrosz, checkedAt: listing.checkedAt }
  assert(accepts(partial, [pickup]))
  assert(!accepts(partial, [otherStore, cheaper]))
  for (const invalid of [
    null, {}, { ...partial, dueGrosz: 12_900 }, { ...partial, version: 0 }, { ...full, remainingGrosz: 5_099 },
    { ...full, itemId: '  ' }, { ...partial, merchant: 'Piksel' },
  ]) assert(!accepts(invalid))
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
    { sources: [{ store: '  ', count: 1 }] }, { sources: [{ store: 'Fala', count: 1.1 }] },
    { sources: [{ store: 'Fala', count: 1 }, { store: ' Fala ', count: 2 }] },
  ]) assert(!isResult({ ...search, catalog: { ...catalog, ...change } }))
  for (const change of [{ id: null }, { category: null }, { brand: 1 }, { features: [1] }, { offers: [] }]) {
    assert(!isResult({ ...search, catalog: { ...catalog, items: [{ ...item, ...change }] } }))
  }
})

test('a Christmas comparison for Ola must be simulated and reconcile dates, discount and delivery', () => {
  assert(isResult(christmas))
  assert(!isResult({ ...christmas, proposal }))
  assert(!isResult({ ...christmas, decision: 'deny', evidence: { ...christmas.evidence, decision: 'deny' } }))
  for (const change of [
    { simulated: false }, { simulated: undefined }, { recipient: 'max' }, { code: '  ' }, { itemId: '' },
    { merchant: '' }, { productId: ' ' }, { url: 'http://fala.example/1' }, { imageUrl: 'javascript:void(0)' },
    { giftDate: '2026-02-31' }, { promotionDate: event.time }, { giftDate: plan.promotionDate },
    { promotionDate: '2026-12-13' }, { priceGrosz: 0 }, { shippingGrosz: -1 }, { dueTodayGrosz: 18_000 },
    { discountPercent: 0 }, { discountPercent: 101 }, { discountPercent: 90 }, { savingGrosz: 0 },
    { futureGrosz: 15_700 }, { remainingGrosz: 4_300 }, { valueGrosz: 20_001 },
  ]) assert(!isResult({ ...christmas, giftPlan: { ...plan, ...change } }), JSON.stringify(change))
})

test('a received suggestion stays attached to the named gift card and cannot turn an order into a gift', () => {
  const parcel = { ...christmasCard, version: gift.version + 1, giftPlan: plan }
  const accepts = (change: object) => isSnapshot({
    ...ola, wallet: { ...ola.wallet, items: [{ ...parcel, ...change }] },
  })
  assert(accepts({}))
  assert(!accepts({ id: 'G050' }))
  assert(!accepts({ kind: 'order' }))
  assert(!accepts({ merchant: 'Empik' }))
  assert(!accepts({ valueGrosz: 19_999 }))
  assert(!isSnapshot({ ...state, wallet: { ...state.wallet, items: [parcel] } }))
  assert(!accepts({ giftPlan: { ...plan, simulated: false } }))
  assert(!accepts({ giftPlan: { ...plan, url: 'http://fala.example/1' } }))
})

test('a transfer plan must describe the selected card, product and recipient together', () => {
  assert(isResult(holidayReview))
  assert(!isResult({ ...holidayReview, giftPlan: undefined }))
  for (const change of [{ itemId: 'G050' }, { giftProductId: 'sony-wh-ch720n' }, { recipient: 'max' }]) {
    const intent = { ...holidayIntent, ...change }
    assert(!isResult({ ...holidayReview, proposal: { ...holidayReview.proposal, intent } }))
  }
})

const reference = {
  kind: 'reference', title: item.title, store: listing.store, url: listing.url, checkedAt: listing.checkedAt,
} satisfies Reference

test('each read-only reference needs an identified, dated shop listing and may omit the price and photo', () => {
  const accepts = (references: unknown) => isResult({ ...search, references })
  assert(accepts([]))
  assert(accepts([reference]))
  assert(isResult({ ...search, catalog: undefined, references: [{ ...reference, checkedAt: '2026-12-12T10:00:00.123Z' }] }))
  assert(accepts([reference, {
    ...reference, url: 'https://fala.example/2', checkedAt: '2026-12-12T13:14:00+01:00',
    priceGrosz: 123, imageUrl: listing.imageUrl,
  }]))
  for (const value of [null, false, {}, reference, [null], ['Fala'], [listing]]) assert(!accepts(value))
  for (const change of [
    { kind: 'product' }, { kind: undefined }, { store: null }, { store: '\t' }, { title: '' }, { title: 2 },
    { checkedAt: undefined }, { checkedAt: '2026-02-29' }, { checkedAt: 'wczoraj' }, { url: undefined },
    { checkedAt: '2026-12-12T24:00:00Z' }, { checkedAt: '2026-12-12T12:30:00' },
    { priceGrosz: -1 }, { priceGrosz: '1' }, { priceGrosz: 0 }, { priceGrosz: 3.5 }, { priceGrosz: null },
    { priceGrosz: Number.MAX_SAFE_INTEGER + 1 }, { id: product.id }, { productId: product.id }, { proposal },
  ]) assert(!accepts([reference, { ...reference, ...change }]), JSON.stringify(change))
})

test('every public shop and photo URL must be absolute HTTPS without credentials', () => {
  const accept = (change: object) => isResult({
    ...search, catalog: { ...catalog, items: [{ ...item, offers: [listing, { ...listing, ...change }] }] },
  })
  const acceptsReference = (change: object) => isResult({ ...search, references: [{ ...reference, ...change }] })
  const urls = { url: 'https://sklep.example/page?q=lamp#offer', imageUrl: 'https://cdn.example/1' }
  assert(accept(urls))
  assert(acceptsReference(urls))
  for (const value of [
    null, '', '/offer/1', '//shop.example/1', 'https://', 'http://shop.example/1', 'data:text/plain,test',
    'javascript:void(0)', 'https://name@shop.example/1', 'https://:demo@shop.example/1',
    'https:shop.example/1', 'https:///shop.example/1', 'https://@shop.example/1', 'https://shop.example:4444/1',
    'https://shop.example\\item', 'https://sh\nop.example', 'https://localhost/1', 'https://127.0.0.1/1',
    'https://[::1]/1', 'https://shop.local/1', 'https://shop.internal/1',
  ]) {
    assert(!accept({ url: value }))
    assert(!accept({ imageUrl: value }))
    assert(!acceptsReference({ url: value }))
    assert(!acceptsReference({ imageUrl: value }))
  }
  for (const change of [
    { priceGrosz: 0 }, { priceGrosz: 1.2 }, { shippingGrosz: -1 }, { condition: 'broken' },
    { store: null }, { checkedAt: 'invalid' }, { checkedAt: '2026-02-29T10:00:00Z' },
  ]) assert(!accept(change))
})

test('the snapshot accepts optional public catalog size only as complete whole-number counters', () => {
  const stats = { products: 10, offers: 16, stores: 3 }
  assert(isSnapshot({ ...state, catalogStats: stats }))
  assert(isSnapshot({ ...state, catalogStores: ['Fala', 'Piksel'] }))
  assert(!isSnapshot({ ...state, catalogStores: ['Fala', ' '] }))
  for (const change of [{ products: -1 }, { offers: 1.5 }, { stores: undefined }]) {
    assert(!isSnapshot({ ...state, catalogStats: { ...stats, ...change } }))
  }
})

test('reference products identify themselves both in the decision and in the current snapshot', () => {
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
  assert(isSnapshot({ ...state, receipts: [{ ...receipt, url: listing.url }] }))
  assert(!isResult({ ...quote, receipt }))
  assert(!isResult({ ...purchased, receipt, evidence: { ...purchased.evidence, reason: 'TRANSFERRED' } }))
  assert(!isResult({ ...purchased, receipt, decision: 'deny', evidence: { ...purchased.evidence, decision: 'deny' } }))
  for (const change of [
    { simulated: false }, { simulated: undefined }, { method: 'wire' }, { paidAt: 'invalid' },
    { paidAt: '2026-02-31T10:01:00Z' },
    { orderId: null }, { orderId: '' }, { orderId: '  ' }, { title: null }, { merchant: null },
    { totalGrosz: 0 }, { totalGrosz: 1.5 }, { method: 'gift' }, { method: 'card' }, { method: 'wallet' },
    { url: 'http://fala.example/1' }, { url: 'https://name@fala.example/1' }, { url: '/relative' },
  ]) {
    const invalid = { ...receipt, ...change }
    assert(!isResult({ ...purchased, receipt: invalid }))
    assert(!isSnapshot({ ...state, receipts: [receipt, invalid] }))
  }
})

test('a gift must reconcile with the merchant and total in a proposal, receipt and order history', () => {
  for (const [credit, method] of [[partial, 'visa'], [full, 'gift']] as const) {
    const accepts = (value: unknown) => {
      const paid = { ...receipt, method, gift: value }
      return [
        isResult({ ...quote, proposal: { ...proposal, gift: value } }),
        isResult({ ...withGift, receipt: paid }),
        isSnapshot({ ...state, receipts: [paid] }),
      ]
    }
    assert.deepEqual(accepts(credit), [true, true, true])
    for (const change of [
      { merchant: 'Inny sklep' }, { itemId: '' }, { version: undefined }, { version: -1 },
      { dueGrosz: credit.dueGrosz + 1 },
      { appliedGrosz: credit.appliedGrosz - 1 }, { remainingGrosz: credit.remainingGrosz + 1 },
    ]) assert.deepEqual(accepts({ ...credit, ...change }), [false, false, false])
    const wrongMethod = { ...receipt, gift: credit, method: method === 'gift' ? 'blik' : 'gift' }
    assert(!isResult({ ...withGift, receipt: wrongMethod }))
    assert(!isSnapshot({ ...state, receipts: [wrongMethod] }))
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
    { deal: undefined }, { priceGrosz: null }, { expiresAt: 'bad' }, { expiresAt: '2026-02-31T10:00:00Z' },
    { id: '' }, { version: -1 }, { version: undefined },
  ]) {
    assert(!isResult({ ...quote, proposal: { ...proposal, ...change } }))
  }
})

test('gift consent needs a concrete card and a supported recipient', () => {
  const intent = { kind: 'transfer', itemId: gift.id, recipient: 'ola' }
  const transfer = { id: 'gift-1', summary: 'Przekaż kartę', intent, version: gift.version, expiresAt: proposal.expiresAt }
  const review = { ...result, signals: [], evidence: { ...quote.evidence, action: 'transfer' } }
  assert(isResult({ ...review, proposal: transfer }))
  assert(!isResult({ ...review, proposal: { ...transfer, gift: partial } }))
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

test('an account refresh bypasses the cache and forwards cancellation to fetch', async t => {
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

test('switching to Ola submits just the selected user and loads her account', async t => {
  const calls = capture(t, () => Response.json(ola))
  assert.deepEqual(await api.session('ola'), ola)
  assertPost(calls, 'session', { user: 'ola' })
})

test('reset does not send cards or orders back to the server', async t => {
  const calls = capture(t, () => Response.json(state))
  assert.deepEqual(await api.reset(), state)
  assertPost(calls, 'reset', {})
})

test('switching accounts rejects a valid snapshot of the previous account', async t => {
  capture(t, () => Response.json(state))
  await assert.rejects(api.session('ola'), /niepełne dane/)
})

test('reset must return the initial Max account, never an Ola snapshot', async t => {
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

test('group suggestions return only indices for the people in this request, without sending names or card data', async t => {
  const body = {
    message: 'Szukam pomysłu na prezent do 400 zł.',
    intent: { kind: 'assist', inspiration: { interests: ['reading'], limitGrosz: 40_000, others: [['music', 'travel']] } },
  } satisfies RequestBody
  const reply = suggested({ reason: 'Do słuchania w podróży.', personIndex: 1, gift: partial })
  const calls = capture(t, () => Response.json(reply))
  assert.deepEqual(await api.agent(body), reply)
  assertPost(calls, 'agent', {
    message: body.message,
    intent: { kind: 'assist', inspiration: { interests: ['reading'], limitGrosz: 40_000, others: [['music', 'travel']] } },
  })
})

test('a suggestion for an absent person cannot be shown under a different local name', async t => {
  const body = {
    message: 'Podpowiedz prezent.',
    intent: { kind: 'assist', inspiration: { interests: ['music'], limitGrosz: 40_000 } },
  } satisfies RequestBody
  let reply = suggested({ reason: 'Do słuchania muzyki.', personIndex: 1 })
  capture(t, () => Response.json(reply))
  await assert.rejects(api.agent(body), /niepełne dane/)
  reply = suggested({ reason: 'Do słuchania muzyki.' })
  assert.deepEqual(await api.agent(body), reply)
})

test('a Christmas search requests only a comparison and returns neither consent nor a receipt', async t => {
  const body = {
    message: 'Za dwa dni daję Oli prezent. Znajdź dla niej czarne słuchawki JBL Tune 730BT do 200 zł.',
    intent: { kind: 'assist', occasion: 'christmas' },
  } as const
  const calls = capture(t, () => Response.json(christmas))
  const answer = await api.agent(body)
  assert.equal(answer.evidence.writes, 0)
  assert.equal(answer.proposal, undefined)
  assert.equal(answer.receipt, undefined)
  assert.deepEqual(answer, christmas)
  assertPost(calls, 'agent', body)
})

test('a separate transfer request sends only the card, recipient and product IDs with the prompt', async t => {
  const body = { message: 'Podaruj kartę Oli.', intent: holidayIntent }
  const calls = capture(t, () => Response.json(holidayReview))
  assert.deepEqual(await api.agent(body), holidayReview)
  assertPost(calls, 'agent', {
    message: 'Podaruj kartę Oli.',
    intent: { kind: 'transfer', itemId: 'G200', recipient: 'ola', giftProductId: 'jbl-tune-730bt' },
  })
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
  assert.deepEqual(await api.confirm(proposal.id, 'visa'), denied)
  assertPost(calls, 'confirm', { proposalId: proposal.id, method: 'visa' })
})

test('an ordinary transfer confirms with just the proposal ID and no payment method', async t => {
  const calls = capture(t, () => Response.json(transferred))
  assert.deepEqual(await api.confirm('gift-1'), transferred)
  assertPost(calls, 'confirm', { proposalId: 'gift-1' })
})

test('confirming the transfer with a suggestion sends no code, product price, card ID or payment method', async t => {
  const response = { ...transferred, giftPlan: plan }
  const calls = capture(t, () => Response.json(response))
  assert.deepEqual(await api.confirm(holidayReview.proposal.id), response)
  assertPost(calls, 'confirm', { proposalId: 'gift-1' })
})

for (const method of ['blik', 'visa', 'mastercard'] as const) {
  test('explicit confirmation via ' + method + ' sends no payment details or client-supplied amount', async t => {
    const response = { ...purchased, receipt: { ...receipt, method } }
    const calls = capture(t, () => Response.json(response))
    assert.deepEqual(await api.confirm(proposal.id, method), response)
    assertPost(calls, 'confirm', { proposalId: proposal.id, method })
  })

  test('a partial gift sends its ID and the selected ' + method + ' for the outstanding amount', async t => {
    const response = { ...withGift, receipt: { ...receipt, method, gift: partial } }
    const calls = capture(t, () => Response.json(response))
    assert.deepEqual(await api.confirm(proposal.id, method, gift.id), response)
    assertPost(calls, 'confirm', { proposalId: proposal.id, method, giftItemId: gift.id })
  })
}

test('full coverage confirms with gift and the card ID, with no external payment method', async t => {
  const response = { ...withGift, receipt: { ...receipt, method: 'gift', gift: full } }
  const calls = capture(t, () => Response.json(response))
  assert.deepEqual(await api.confirm(proposal.id, 'gift', full.itemId), response)
  assertPost(calls, 'confirm', { proposalId: proposal.id, method: 'gift', giftItemId: full.itemId })
})

test('a receipt must name the payment method explicitly selected for confirmation', async t => {
  const calls = capture(t, () => Response.json({ ...purchased, receipt: { ...receipt, method: 'visa' } }))
  await assert.rejects(api.confirm(proposal.id, 'blik'), /niepełne dane/)
  assertPost(calls, 'confirm', { proposalId: proposal.id, method: 'blik' })
})

test('a successful purchase without a receipt or a response with new consent cannot complete checkout', async t => {
  let answer: unknown = purchased
  const calls = capture(t, () => Response.json(answer))
  await assert.rejects(api.confirm(proposal.id, 'blik'), /niepełne dane/)
  answer = quote
  await assert.rejects(api.confirm(proposal.id, 'blik'), /niepełne dane/)
  assert.equal(calls.length, 2)
})

test('confirmation rejects an unexpected, substituted or omitted gift, even when the method matches', async t => {
  let answer: unknown = { ...withGift, receipt: { ...receipt, gift: partial } }
  const calls = capture(t, () => Response.json(answer))
  await assert.rejects(api.confirm(proposal.id, 'blik'), /niepełne dane/)
  await assert.rejects(api.confirm(proposal.id, 'blik', 'G050'), /niepełne dane/)
  answer = { ...purchased, receipt }
  await assert.rejects(api.confirm(proposal.id, 'blik', gift.id), /niepełne dane/)
  assert.equal(calls.length, 3)
})

test('a transfer cannot receive a purchase receipt', async t => {
  const calls = capture(t, () => Response.json({ ...purchased, receipt }))
  await assert.rejects(api.confirm('gift-1'), /niepełne dane/)
  assertPost(calls, 'confirm', { proposalId: 'gift-1' })
})

test('a purchase cannot report a successful transfer instead', async t => {
  const calls = capture(t, () => Response.json(transferred))
  await assert.rejects(api.confirm(proposal.id, 'visa'), /niepełne dane/)
  assertPost(calls, 'confirm', { proposalId: proposal.id, method: 'visa' })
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

for (const action of ['cancel', 'market'] as const) {
  test(action + ' sends only the proposal ID and never retries a failed write', async t => {
    const calls = capture(t, () => { throw new Error('test') })
    await assert.rejects(api[action](proposal.id), /Brak połączenia/)
    assertPost(calls, action, { proposalId: proposal.id })
  })
}

test('a failed purchase confirmation is never replayed with or without the gift', async t => {
  const calls = capture(t, () => { throw new Error('test') })
  await assert.rejects(api.confirm(proposal.id, 'mastercard', gift.id), /Brak połączenia/)
  assertPost(calls, 'confirm', { proposalId: proposal.id, method: 'mastercard', giftItemId: gift.id })
})

test('confirmation and market requests reject swapped response formats', async t => {
  let reply: unknown = state
  capture(t, () => Response.json(reply))
  await assert.rejects(api.confirm(proposal.id, 'visa'), /niepełne dane/)
  reply = result
  await assert.rejects(api.market(proposal.id), /niepełne dane/)
})

test('a timed-out confirmation is reported once and never retried', async t => {
  const timeout = new DOMException('Request timed out', 'TimeoutError')
  t.mock.method(AbortSignal, 'timeout', () => AbortSignal.abort(timeout))
  const calls = capture(t, () => { throw timeout })
  await assert.rejects(api.confirm(proposal.id, 'blik'), /nie odpowiedział na czas/)
  assertPost(calls, 'confirm', { proposalId: proposal.id, method: 'blik' })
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
