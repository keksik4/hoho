import test from 'node:test'
import assert from 'node:assert/strict'
import type { CatalogItem, CatalogOffer, Deal, Offer, Snapshot } from '../../shared/shop.ts'
import {
  christmasRequest, exampleRequest, giftPrompt, guidedHeadphoneQuote, headphoneQuote, headphoneSearch, holiday,
  inspirationRequest, purchasePrompt, shortcut,
} from '../src/presentation.ts'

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
const mediaExpert = {
  store: 'Media Expert', priceGrosz: 18_900, shippingGrosz: 0, checkedAt: '2026-12-12', condition: 'new',
  url: 'https://www.mediaexpert.pl/telewizory-i-rtv/sluchawki/wszystkie-sluchawki/sluchawki-nauszne-jbl-tune-730bt-czarny',
} satisfies CatalogOffer
const jbl = {
  id: 'jbl-tune-730bt.1', category: 'headphones', brand: 'JBL', title: 'JBL Tune 730BT czarne',
  features: ['Czarne', 'Bluetooth 6.0'], offers: [mediaExpert],
} satisfies CatalogItem

test('Alt+1 to 3 select a story and Alt+4 returns to the menu, including the numeric keypad', () => {
  for (const prefix of ['Digit', 'Numpad']) {
    assert.equal(shortcut({ ...altOne, code: prefix + '1' }), 'buy')
    assert.equal(shortcut({ ...altOne, code: prefix + '2' }), 'transfer')
    assert.equal(shortcut({ ...altOne, code: prefix + '3' }), 'verify')
    assert.equal(shortcut({ ...altOne, code: prefix + '4' }), 'menu')
  }
})

test('editing, repeated keys, unrelated digits and confirmation keys trigger no example', () => {
  for (const change of [
    { altKey: false }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { repeat: true },
    { isComposing: true }, { code: 'Digit0' }, { code: 'Numpad5' }, { code: 'Enter' }, { code: 'Space' },
  ]) assert.equal(shortcut({ ...altOne, ...change }), undefined)
})

test('shortcuts build only the named request and cannot pay, transfer, switch accounts or reset', t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected request'))
  const before = structuredClone(state)
  const live = { ...state, catalogStats: { products: 241, offers: 275, stores: 20 } }
  assert.equal(headphoneSearch(), 'Znajdź niebieskie słuchawki Sony WH-CH720N z ANC do 400 zł')
  assert(!holiday(headphoneSearch()))
  assert(holiday(christmasRequest))
  for (const snapshot of [live, state, { ...state, products: [] }]) assert.deepEqual(exampleRequest('buy', snapshot), {
    message: 'Znajdź czarne słuchawki JBL Tune 730BT w Media Expert do 200 zł z dostawą.',
    intent: { kind: 'assist', stores: ['Media Expert'] },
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

test('Alt+1 can ask for terms only for the filtered black JBL in Media Expert, without choosing a payment', t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected request'))
  const catalog = { total: 1, items: [jbl], limitGrosz: 20_000, sources: [{ store: 'Media Expert', count: 2 }] }
  const before = structuredClone(catalog)
  const expected = {
    message: 'Przygotuj zakup czarnych słuchawek JBL Tune 730BT w Media Expert do 200 zł z dostawą.',
    intent: { kind: 'buy', productId: 'jbl-tune-730bt.1', limitGrosz: 20_000 },
  }
  assert.deepEqual(guidedHeadphoneQuote(catalog), expected)
  assert.deepEqual(guidedHeadphoneQuote({ ...catalog, limitGrosz: 50_000 }), expected)
  assert.deepEqual(catalog, before)
  assert.equal(fetch.mock.callCount(), 0)
})

test('Alt+1 never substitutes the unfiltered product, another color, condition, seller or store selection', () => {
  const items: CatalogItem[] = [
    sony, { ...jbl, id: 'jbl-tune-730bt' }, { ...jbl, id: 'jbl-tune-730bt.2' },
    { ...jbl, title: 'JBL Tune 730BT białe' }, { ...jbl, title: 'JBL Tune 720BT czarne' },
    { ...jbl, category: 'speaker' }, { ...jbl, brand: 'Sony' },
    { ...jbl, offers: [] }, { ...jbl, offers: [mediaExpert, listing] },
    { ...jbl, offers: [{ ...mediaExpert, store: 'x-kom' }] },
    { ...jbl, offers: [{ ...mediaExpert, condition: 'used' }] },
    { ...jbl, offers: [{ ...mediaExpert, condition: 'refurbished' }] },
    { ...jbl, offers: [{ ...mediaExpert, url: 'https://www.mediaexpert.pl.example/730' }] },
    { ...jbl, offers: [{ ...mediaExpert, url: mediaExpert.url.replace('https:', 'http:') }] },
  ]
  for (const item of items) assert.equal(guidedHeadphoneQuote({ total: 1, items: [item], limitGrosz: 20_000 }), undefined)
  assert.equal(guidedHeadphoneQuote({ total: 0, items: [], limitGrosz: 20_000 }), undefined)
})

test('Alt+1 requires a known delivered cost and honors a stricter limit to the last grosz', () => {
  const quote = (offer: CatalogOffer, limitGrosz?: number) =>
    guidedHeadphoneQuote({ total: 1, items: [{ ...jbl, offers: [offer] }], limitGrosz })
  const shipped = { ...mediaExpert, shippingGrosz: 1_099 }
  assert.deepEqual(quote(shipped, 19_999), {
    message: 'Przygotuj zakup czarnych słuchawek JBL Tune 730BT w Media Expert do 199,99 zł z dostawą.',
    intent: { kind: 'buy', productId: 'jbl-tune-730bt.1', limitGrosz: 19_999 },
  })
  assert.equal(quote(shipped, 19_998), undefined)
  for (const limit of [undefined, 0, -1, NaN, 20_000.1, Infinity]) assert.equal(quote(mediaExpert, limit), undefined)
  for (const shippingGrosz of [undefined, -1, 0.1, NaN, 1_101]) {
    assert.equal(quote({ ...mediaExpert, shippingGrosz }, 20_000), undefined)
  }
  for (const priceGrosz of [-1, 0, 0.1, NaN, 20_001]) {
    assert.equal(quote({ ...mediaExpert, priceGrosz }, 20_000), undefined)
  }
})

test('the separate Sony search can request terms for the returned headphones within the delivered limit', t => {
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

test('the Sony quote keeps a stricter personal limit including the last grosz', () => {
  const items = [{ ...sony, offers: [{ ...listing, priceGrosz: 23_600 }] }]
  assert.deepEqual(headphoneQuote({ total: 1, items, limitGrosz: 24_899 }), {
    message: 'Przygotuj zakup Sony WH-CH720N do 248,99 zł.',
    intent: { kind: 'buy', productId: sony.id, limitGrosz: 24_899 },
  })
  assert.equal(headphoneQuote({ total: 1, items, limitGrosz: 24_898 }), undefined)
})

test('an unavailable example cannot substitute a different gift, owner or ticket', () => {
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
