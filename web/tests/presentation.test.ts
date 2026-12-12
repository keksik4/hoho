import test from 'node:test'
import assert from 'node:assert/strict'
import type { Deal, Offer, Snapshot } from '../../shared/shop.ts'
import { exampleRequest, giftPrompt, purchasePrompt, shortcut } from '../src/presentation.ts'

const deal = {
  dealId: 'headphones-1', merchant: 'Fala', baseGrosz: 32_900, shippingGrosz: 2_000,
  totalGrosz: 34_900, deliveryDays: 2, version: 1,
} satisfies Deal
const headphones = { ...deal, id: 'headphones', title: 'Słuchawki bezprzewodowe', deals: [deal] }
const gift = { id: 'G200', kind: 'gift', title: 'Karta podarunkowa', valueGrosz: 20_000, version: 1 } as const
const suspect = {
  id: 'suspect', ticketId: 'SF-201', event: 'Summer Festival', day: 'Sobota', sector: 'A', gate: '2',
  venue: 'Park', seller: 'leo', version: 1, priceGrosz: 0, text: ' Möchtest du ein Ticket?\n🎫', channel: 'external',
} satisfies Offer
const state: Snapshot = {
  wallet: { user: 'max', balanceGrosz: 60_000, items: [{ ...gift, id: 'G050', valueGrosz: 5_000 }, gift] },
  products: [{ ...headphones, id: 'speaker', title: 'Głośnik' }, headphones],
  offers: [{ ...suspect, id: 'verified', text: 'Kasa festiwalu', channel: 'market' }, suspect],
  events: [],
}
const altOne = {
  altKey: true, ctrlKey: false, shiftKey: false, metaKey: false, code: 'Digit1', repeat: false, isComposing: false,
}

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
  assert.deepEqual(exampleRequest('buy', state), {
    message: 'Znajdź słuchawki bezprzewodowe do 400 zł z dostawą.',
    intent: { kind: 'buy', productId: 'headphones', limitGrosz: 40_000 },
  })
  assert.deepEqual(exampleRequest('transfer', state), {
    message: 'Przekaż kartę G200 o wartości 200 zł Oli.',
    intent: { kind: 'transfer', itemId: 'G200', recipient: 'ola' },
  })
  assert.deepEqual(exampleRequest('verify', state), {
    message: 'Sprawdź ofertę', intent: { kind: 'verify', offerId: 'suspect', text: suspect.text },
  })
  assert.deepEqual(state, before)
  assert.equal(fetch.mock.callCount(), 0)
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
})
