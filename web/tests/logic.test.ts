import test from 'node:test'
import assert from 'node:assert/strict'
import type { Deal, Proposal, Snapshot } from '../../shared/shop.ts'
import { budget, duration, matches, pln } from '../src/logic.ts'
import { isDialogue, caption } from '../src/dialogue.ts'

const standard = {
  dealId: 'headphones-1', merchant: 'Fala', baseGrosz: 32_900, shippingGrosz: 2_000,
  totalGrosz: 34_900, deliveryDays: 2, version: 1,
} satisfies Deal
const express = {
  dealId: 'headphones-3', merchant: 'Metro', baseGrosz: 38_900, shippingGrosz: 0,
  totalGrosz: 38_900, deliveryDays: 1, version: 3,
} satisfies Deal
const product = { id: 'headphones', title: 'Słuchawki bezprzewodowe', ...standard, deals: [standard, express] }
const card = {
  id: 'G200', kind: 'gift', title: 'Karta podarunkowa', valueGrosz: 20_000, version: 1, merchant: standard.merchant,
} as const
const wallet = { user: 'max', items: [card] } satisfies Snapshot['wallet']
const snapshot = { wallet, products: [product], offers: [], events: [] } satisfies Snapshot
const buy = { kind: 'buy', productId: product.id, limitGrosz: 40_000 } as const
const transfer = { kind: 'transfer', itemId: card.id, recipient: 'ola' } as const
const assist = { kind: 'assist' } as const
const terms = { id: 'id-1', summary: 'Test', expiresAt: '2026-12-12T10:00:00Z', version: 1 }
const purchase = { ...terms, intent: buy, priceGrosz: standard.totalGrosz, deal: standard } satisfies Proposal
const gift = { ...terms, intent: transfer } satisfies Proposal

test('budget is parsed as grosz without floating point rounding or accepting partial amounts', () => {
  for (const [s, n] of [['0,01', 1], ['400', 40_000], ['41.09', 4109], [' 40,7 ', 4070], ['100000.00', 10_000_000]] as const) {
    assert.equal(budget(s), n)
  }
  for (const s of ['0', '1e3', '-8', '1.291', '100000.01', '40 zł', '', '40.', '0,00', 'Infinity']) {
    assert.equal(budget(s), undefined)
  }
})

test('Polish prices preserve grosz and delivery times distinguish one day from several', () => {
  assert.equal(pln(0), '0 zł')
  assert.equal(pln(34_900), '349 zł')
  assert.equal(pln(34_910), '349,10 zł')
  assert.equal(pln(34_905), '349,05 zł')
  assert.equal(duration(1), '1 dzień')
  assert.equal(duration(2), '2 dni')
})

test('a change in product, total, version or budget prevents presenting stale consent', () => {
  assert(matches(purchase, buy, snapshot))
  assert(!matches({ ...purchase, priceGrosz: 34_899 }, buy, snapshot))
  assert(!matches({ ...purchase, version: 2 }, buy, snapshot))
  assert(!matches({ ...terms, intent: buy }, buy, snapshot))
  assert(!matches(purchase, { ...buy, productId: 'speaker' }, snapshot))
  assert(!matches(purchase, { ...buy, limitGrosz: 35_000 }, snapshot))
  assert(!matches(purchase, buy, { ...snapshot, products: [] }))
})

test('a dynamic product requires a matching reference when absent from the current catalog', () => {
  const intent = { ...buy, productId: 'public-1' }
  const request = { ...purchase, intent }
  const reference = { ...product, id: intent.productId, referenceId: intent.productId }
  assert(matches(request, intent, snapshot, reference))
  assert(matches(request, assist, snapshot, reference))
  assert(!matches(request, intent, snapshot))
  assert(!matches(request, intent, snapshot, { ...product, id: intent.productId }))
  assert(!matches(request, intent, snapshot, { ...reference, id: 'public-2' }))
  assert(!matches(request, intent, snapshot, { ...reference, referenceId: 'public-2' }))
  assert(!matches(request, intent, snapshot, { ...reference, deals: [express] }))
  assert(!matches(request, buy, snapshot, reference))
})

test('a reference cannot override changed terms for an item already in the current catalog', () => {
  const previous = { ...product, referenceId: product.id }
  const updated = { ...standard, baseGrosz: 36_900, totalGrosz: 38_900, version: 2 }
  const market = { ...snapshot, products: [{ ...product, ...updated, deals: [updated] }] }
  assert(!matches(purchase, buy, market, previous))
  assert(!matches(purchase, assist, market, previous))
  assert(matches({ ...purchase, deal: updated, version: updated.version, priceGrosz: updated.totalGrosz },
    buy, market, previous))
})

test('public offers remain bound to the named store, delivered price and deadline', () => {
  const intent = { ...buy, productId: 'public-2', maxDeliveryDays: 2 }
  const listed = {
    ...standard, url: 'https://fala.example/2', checkedAt: '2026-12-12', fulfilment: 'shipping',
  } satisfies Deal
  const request = { ...purchase, intent, deal: listed }
  const reference = { ...product, ...listed, id: intent.productId, referenceId: intent.productId, deals: [listed] }
  assert(matches(request, intent, snapshot, reference))
  for (const change of [
    { merchant: 'Metro' }, { shippingGrosz: 0, baseGrosz: 34_900 }, { version: 2 },
    { url: 'https://fala.example/3' }, { checkedAt: '2026-12-13' }, { fulfilment: undefined },
  ] satisfies Partial<Deal>[]) {
    const deal = { ...listed, ...change }
    assert(!matches(request, intent, snapshot, { ...reference, ...deal, deals: [deal] }))
    assert(!matches({ ...request, deal }, intent, snapshot, reference))
  }
  for (const change of [{ maxDeliveryDays: 1 }, { limitGrosz: 34_899 }]) {
    const restricted = { ...intent, ...change }
    assert(!matches({ ...request, intent: restricted }, restricted, snapshot, reference))
  }
})

test('a free delivery cannot silently become pickup or lose its source after consent', () => {
  const shipping = {
    ...express, fulfilment: 'shipping', url: 'https://metro.example/express', checkedAt: '2026-12-12T10:00:00Z',
  } satisfies Deal
  const offer = { ...purchase, deal: shipping, priceGrosz: shipping.totalGrosz, version: shipping.version }
  const withDelivery = { ...snapshot, products: [{ ...product, ...shipping, deals: [shipping] }] }
  assert(matches(offer, buy, withDelivery))
  for (const change of [{ fulfilment: 'pickup' }, { url: undefined }, { checkedAt: undefined }] satisfies Partial<Deal>[]) {
    assert(!matches({ ...offer, deal: { ...shipping, ...change } }, buy, withDelivery))
  }
})

test('a gift cannot hide an over-budget purchase or authorize use of another account’s card', () => {
  const use = {
    itemId: card.id, version: card.version, merchant: card.merchant, valueGrosz: card.valueGrosz,
    appliedGrosz: 20_000, remainingGrosz: 0, dueGrosz: 14_900,
  }
  const discounted = { ...purchase, gift: use }
  assert(matches(discounted, buy, snapshot))
  assert(matches(discounted, assist, snapshot))
  const below = { ...buy, limitGrosz: standard.totalGrosz - 1 }
  assert(!matches({ ...discounted, intent: below }, below, snapshot))
  assert(!matches(discounted, buy, { ...snapshot, wallet: { user: 'ola', items: [] } }))
  for (const change of [{ itemId: 'G050' }, { dueGrosz: 14_899 }, { merchant: 'Metro' }, { version: card.version + 1 }]) {
    const altered = { ...discounted, gift: { ...use, ...change } }
    assert(!matches(altered, buy, snapshot))
  }
})

test('consent binds the exact merchant, shipping terms and deal, even below the limit', () => {
  for (const change of [
    { merchant: 'Piksel' }, { dealId: 'other' }, { deliveryDays: 4 }, { version: 2 },
    { baseGrosz: 31_900, shippingGrosz: 3_000 }, { baseGrosz: 36_900, totalGrosz: 38_900 },
  ]) {
    const updated = { ...standard, ...change }
    const market = { ...snapshot, products: [{ ...product, ...updated, deals: [updated, express] }] }
    assert(!matches(purchase, buy, market))
    assert(!matches({ ...purchase, deal: updated }, buy, snapshot))
  }
})

test('shipping counts against the limit, including the last grosz', () => {
  const exact = { ...buy, limitGrosz: 34_900 }
  const below = { ...buy, limitGrosz: 34_899 }
  assert(matches({ ...purchase, intent: exact }, exact, snapshot))
  assert(!matches({ ...purchase, intent: below }, below, snapshot))
})

test('a one-day deadline requires the express deal even when two-day delivery costs less', () => {
  const tomorrow = { ...buy, maxDeliveryDays: 1 }
  const fast = { ...terms, intent: tomorrow, deal: express, version: express.version, priceGrosz: express.totalGrosz }
  assert(matches(fast, tomorrow, snapshot))
  assert(!matches({ ...purchase, intent: tomorrow }, tomorrow, snapshot))
  assert(!matches(fast, buy, snapshot))
  assert(!matches(fast, { ...buy, maxDeliveryDays: 2 }, snapshot))
  assert(!matches(purchase, tomorrow, snapshot))
})

test('transfer needs the selected recipient and the active version of a gift on this account', () => {
  assert(matches(gift, transfer, snapshot))
  assert(!matches(gift, { ...transfer, recipient: 'max' }, snapshot))
  assert(!matches(gift, { ...transfer, itemId: 'G050' }, snapshot))
  assert(!matches({ ...gift, version: 2 }, transfer, snapshot))
  assert(!matches(gift, transfer, { ...snapshot, wallet: { ...wallet, items: [] } }))
  assert(!matches(gift, transfer, { ...snapshot, wallet: { ...wallet, items: [{ ...card, kind: 'order' }] } }))
})

test('adding, dropping or replacing the selected product invalidates transfer consent', () => {
  const withProduct = { ...transfer, giftProductId: 'jbl-tune-730bt' }
  const suggested = { ...gift, intent: withProduct }
  assert(matches(suggested, withProduct, snapshot))
  assert(!matches(suggested, transfer, snapshot))
  assert(!matches(gift, withProduct, snapshot))
  const substitute = { ...withProduct, giftProductId: 'sony-wh-ch720n' }
  assert(!matches(suggested, substitute, snapshot))
})

test('free-form requests still need valid shop terms, a current gift and a distinct recipient', () => {
  assert(matches(purchase, assist, snapshot))
  assert(matches(gift, assist, snapshot))
  assert(!matches({ ...purchase, intent: { ...buy, limitGrosz: 30_000 } }, assist, snapshot))
  assert(!matches({ ...purchase, intent: { ...buy, maxDeliveryDays: 1 } }, assist, snapshot))
  assert(!matches({ ...purchase, intent: { ...buy, productId: 'missing' } }, assist, snapshot))
  assert(!matches({ ...gift, intent: { ...transfer, recipient: 'leo' } }, assist, snapshot))
  assert(!matches(gift, assist, { ...snapshot, wallet: { ...wallet, user: 'ola' } }))
  assert(!matches({ ...gift, version: 2 }, assist, snapshot))
})

test('a guided operation cannot silently become another type of request', () => {
  const verify = { kind: 'verify', offerId: 'verified', text: 'Oferta' } as const
  assert(!matches(purchase, transfer, snapshot))
  assert(!matches(gift, buy, snapshot))
  assert(!matches(purchase, verify, snapshot))
  assert(!matches(gift, verify, snapshot))
})

const fullLine = {
  id: 'fan-1', speaker: 'fan' as const, de: 'Hallo!', pl: 'Hej!', audio: '/dialogue/line.mp3', durationMs: 2000,
}
const line = {
  ...fullLine,
  cues: [{ atMs: 0, de: 'A', pl: 'a' }, { atMs: 1000, de: 'B', pl: 'b' }],
}

test('caption changes on the exact cue, tracks rewinds and falls back to full line', () => {
  assert(isDialogue({ lines: [line, { ...fullLine, id: 'guide-1', speaker: 'guide' }] }))
  assert.equal(caption(line, 999).de, 'A')
  assert.equal(caption(line, 1000).de, 'B')
  assert.equal(caption(line, 1300).pl, 'b')
  assert.equal(caption(line, 0).pl, 'a')
  assert.equal(caption(fullLine, 1000).de, 'Hallo!')
})

test('invalid subtitles and non-local tracks are rejected', () => {
  assert(!isDialogue(null))
  assert(!isDialogue({ lines: [] }))
  const cue = { atMs: 200, de: 'Hallo!', pl: 'Hej!' }
  for (const change of [{ audio: 'https://example.com/song.mp3' }, { audio: '/dialogue/../x.mp3' }, { pl: '' },
    { cues: [...line.cues].reverse() }, { durationMs: 1000 }, { speaker: 'other' }, { durationMs: -1 },
    { cues: [cue, cue] }, { cues: [{ ...cue, de: '  ' }] }, { cues: 'text' }]) {
    assert(!isDialogue({ lines: [{ ...line, ...change }] }))
  }
})
