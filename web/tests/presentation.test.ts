import test from 'node:test'
import assert from 'node:assert/strict'
import type { CatalogItem, Deal, Offer, Snapshot } from '../../shared/shop.ts'
import { christmasRequest, exampleRequest, giftPrompt, headphoneQuote, headphoneSearch, holiday, inspirationRequest, purchasePrompt, shortcut } from '../src/presentation.ts'

const deal = {
  dealId: 'headphones-1', merchant: 'Fala', baseGrosz: 32_900, shippingGrosz: 2_000,
  totalGrosz: 34_900, deliveryDays: 2, version: 1,
} satisfies Deal
const headphones = { ...deal, id: 'headphones', title: 'Słuchawki bezprzewodowe', deals: [deal] }
const gift = {
  id: 'G200', kind: 'gift', title: 'Karta podarunkowa', valueGrosz: 20_000, version: 1, merchant: 'Media Expert',
} as const
const suspect = {
  id: 'suspect', ticketId: 'SF-201', event: 'Summer Festival', day: 'Sobota', sector: 'A', gate: '2',
  venue: 'Park', seller: 'leo', version: 1, priceGrosz: 0, text: ' Möchtest du ein Ticket?\n🎫', channel: 'external',
} satisfies Offer
const state: Snapshot = {
  wallet: { user: 'max', items: [{ ...gift, id: 'G050', merchant: 'Empik', valueGrosz: 5_000 }, gift] },
  products: [{ ...headphones, id: 'speaker', title: 'Głośnik' }, headphones],
  offers: [{ ...suspect, id: 'verified', text: 'Kasa festiwalu', channel: 'market' }, suspect],
  events: [],
}
const altOne = {
  altKey: true, ctrlKey: false, shiftKey: false, metaKey: false, code: 'Digit1', repeat: false, isComposing: false,
}

test('gift suggestions keep names and portraits local, with a separate exact limit per person', () => {
  const people = [
    { id: 'my-profile', person: 'add', name: 'Local nickname', interests: ['music', 'gaming', 'music'] as ('music' | 'gaming')[] },
    { id: 'dog', person: 'dog', name: 'My pet', interests: ['pets'] as 'pets'[] },
  ]
  const first = inspirationRequest(people.slice(0, 1), 19_999)
  assert.deepEqual(first?.intent, { kind: 'assist', inspiration: { interests: ['music', 'gaming'], limitGrosz: 19_999 } })
  const both = inspirationRequest(people, 19_999)
  assert.deepEqual(both?.intent, {
    kind: 'assist', inspiration: { interests: ['music', 'gaming'], others: [['pets']], limitGrosz: 19_999 },
  })
  assert.doesNotMatch(JSON.stringify(both), /my-profile|Local nickname|dog|add|My pet/)
  assert.match(both!.message, /199,99 zł na osobę/)
  assert.equal(people[0]!.interests.length, 3)
})

test('a malformed selection or budget cannot prepare a gift request', () => {
  for (const limit of [undefined, 0, .2, -200, Infinity, NaN, 10_000_001]) {
    assert.equal(inspirationRequest([{ interests: ['home'] }], limit), undefined)
  }
  assert.equal(inspirationRequest([], 1), undefined)
  assert.equal(inspirationRequest([{ interests: [] }], 1), undefined)
  assert.equal(inspirationRequest(Array.from({ length: 9 }, () => ({ interests: ['pets'] })), 1), undefined)
  assert.equal(inspirationRequest([{ interests: ['music', 'home', 'gaming', 'pets', 'sport'] }], 1), undefined)
})
const listing = {
  store: 'Fala', priceGrosz: 38_701, shippingGrosz: 1_299, url: 'https://fala.example/1', checkedAt: '2026-12-12',
}
const sony = {
  id: 'sony-wh-ch720n', category: 'headphones', brand: 'Sony', title: 'Sony WH-CH720N niebieskie',
  features: ['ANC'], offers: [listing],
} satisfies CatalogItem

test('only Alt with 1, 2 or 3 selects a single example, including the numeric keypad', () => {
  for (const prefix of ['Digit', 'Numpad']) {
    assert.equal(shortcut({ ...altOne, code: prefix + '1' }), 'buy')
    assert.equal(shortcut({ ...altOne, code: prefix + '2' }), 'transfer')
    assert.equal(shortcut({ ...altOne, code: prefix + '3' }), 'verify')
  }
})

test('editing, repeated keys, unrelated digits and confirmation keys trigger no example', () => {
  for (const change of [
    { altKey: false }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { repeat: true },
    { isComposing: true }, { code: 'Digit0' }, { code: 'Numpad4' }, { code: 'Enter' }, { code: 'Space' },
  ]) assert.equal(shortcut({ ...altOne, ...change }), undefined)
})

test('shortcuts build only the named request and cannot pay, transfer, switch accounts or reset', t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected request'))
  const before = structuredClone(state)
  const live = { ...state, catalogStats: { products: 241, offers: 275, stores: 20 } }
  assert.equal(headphoneSearch(), 'Znajdź niebieskie słuchawki Sony WH-CH720N z ANC do 400 zł')
  assert(!holiday(headphoneSearch()))
  assert(holiday(christmasRequest))
  assert.deepEqual(exampleRequest('buy', live), {
    message: headphoneSearch(), intent: { kind: 'assist' },
  })
  assert.deepEqual(exampleRequest('buy', state), {
    message: 'Znajdź słuchawki bezprzewodowe do 400 zł z dostawą.',
    intent: { kind: 'buy', productId: 'headphones', limitGrosz: 40_000 },
  })
  assert.deepEqual(exampleRequest('transfer', live), {
    message: 'Za dwa dni daję Oli prezent. Znajdź dla niej czarne słuchawki JBL Tune 730BT do 200 zł.',
    intent: { kind: 'assist', occasion: 'christmas' },
  })
  assert.deepEqual(exampleRequest('verify', state), {
    message: 'Sprawdź ofertę', intent: { kind: 'verify', offerId: 'suspect', text: suspect.text },
  })
  assert.deepEqual(state, before)
  assert.equal(fetch.mock.callCount(), 0)
})

test('Alt+1 can request a quote only for the returned Sony headphones within the delivered limit', t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected request'))
  const unrelated = { ...sony, id: 'used-sony-wh-ch720n' }
  const items = [unrelated, { ...sony, offers: [{ ...listing, priceGrosz: 45_000 }, listing] }]
  const before = structuredClone(items)
  const expected = {
    message: 'Przygotuj zakup Sony WH-CH720N do 400 zł.',
    intent: { kind: 'buy', productId: sony.id, limitGrosz: 40_000 },
  }
  assert.deepEqual(headphoneQuote({ total: 2, items }), expected)
  assert.deepEqual(headphoneQuote({ total: 2, items, limitGrosz: 50_000 }), expected)
  assert.equal(headphoneQuote({ total: 2, items, limitGrosz: 39_999 }), undefined)
  assert.equal(headphoneQuote({ total: 0, items: [] }), undefined)
  for (const candidate of [
    unrelated, { ...sony, category: 'speaker' }, { ...sony, offers: [] },
    { ...sony, offers: [{ ...listing, priceGrosz: 0 }] },
    { ...sony, offers: [{ ...listing, shippingGrosz: 1_300 }] },
  ]) assert.equal(headphoneQuote({ total: 1, items: [candidate] }), undefined)
  assert.deepEqual(items, before)
  assert.equal(fetch.mock.callCount(), 0)
})

test('the guided quote keeps a stricter personal limit including the last grosz', () => {
  const items = [{ ...sony, offers: [{ ...listing, priceGrosz: 23_600 }] }]
  assert.deepEqual(headphoneQuote({ total: 1, items, limitGrosz: 24_899 }), {
    message: 'Przygotuj zakup Sony WH-CH720N do 248,99 zł.',
    intent: { kind: 'buy', productId: sony.id, limitGrosz: 24_899 },
  })
  assert.equal(headphoneQuote({ total: 1, items, limitGrosz: 24_898 }), undefined)
})

test('an unavailable example cannot substitute a different product, gift, owner or ticket', () => {
  assert.equal(exampleRequest('buy', { ...state, products: state.products.slice(0, 1) }), undefined)
  assert.equal(exampleRequest('verify', { ...state, offers: state.offers.slice(0, 1) }), undefined)
  const { wallet } = state
  for (const change of [
    { user: 'ola' as const }, { items: wallet.items.slice(0, 1) }, { items: [{ ...gift, kind: 'order' as const }] },
  ]) assert.equal(exampleRequest('transfer', { ...state, wallet: { ...wallet, ...change } }), undefined)
})

test('prompts preserve the chosen amount, delivery deadline, card value and recipient', () => {
  assert.equal(purchasePrompt('Lampkę', '135,07', '1'), 'Znajdź lampkę do 135,07 zł z dostawą w 1 dzień.')
  assert.equal(purchasePrompt('Głośnik', '200', '2'), 'Znajdź głośnik do 200 zł z dostawą w 2 dni.')
  assert.equal(giftPrompt('G050', 5_005, 'max'), 'Przekaż kartę G050 o wartości 50,05 zł Maxowi.')
  assert.equal(giftPrompt('G200', 20_000, 'ola'), 'Przekaż kartę G200 o wartości 200 zł Oli.')
})
