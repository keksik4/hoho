import test from 'node:test'
import assert from 'node:assert/strict'
import type { Deal, RequestBody, Result } from '../../shared/shop.ts'
import { christmasRequest, headphoneSearch } from '../src/presentation.ts'
import { routeFor } from '../src/route.ts'

const assist = (message: string): RequestBody => ({ message, intent: { kind: 'assist' } })
const deal = {
  dealId: 'speaker-2', merchant: 'Piksel', baseGrosz: 19_900, shippingGrosz: 0,
  totalGrosz: 19_900, deliveryDays: 2, version: 1,
} satisfies Deal
const speaker = { id: 'speaker', title: 'Głośnik przenośny', ...deal, deals: [deal] }
const proposal = { id: 'p1', version: 1, expiresAt: '2026-12-12T10:05:00Z', summary: 'Test' }

function answer(action: string, reason: string, decision: Result['decision'] = 'review', writes = 0): Result {
  return {
    decision, explanation: 'Test', signals: [],
    evidence: { id: 'event-1', time: '2026-12-12T10:00:00Z', action, decision, reason, writes },
  }
}

test('the idle view has no active errand and guided views retain their selection', () => {
  assert.equal(routeFor('assist').destination, 'idle')
  assert.deepEqual(routeFor('buy', undefined, undefined, 'reader'), { destination: 'buy', product: 'reader' })
  assert.equal(routeFor('transfer').destination, 'transfer')
  assert.equal(routeFor('verify').destination, 'verify')
  assert.equal(routeFor('assist', assist('Dzień dobry')).destination, 'assist')
})

test('free text can preview a shop and its product before the server replies', () => {
  for (const [message, product] of [
    ['SŁUCHAWKI', 'headphones'], ['JBL Tune 720BT', 'headphones'], ['Kopfhörer', 'headphones'],
    ['glosnik', 'speaker'], ['Kindle', 'reader'], ['Plecak', 'backpack'], ['Lampka', 'lamp'],
  ] as const) {
    assert.deepEqual(routeFor('assist', assist(message)), { destination: 'buy', product }, message)
  }
  assert.equal(routeFor('assist', assist('Znajdź coś do 200 zł')).destination, 'buy')
})

test('ticket and gift hints take priority over a shop verb in the preview', () => {
  assert.equal(routeFor('assist', assist('Czy kupić bilet na koncert?')).destination, 'verify')
  assert.equal(routeFor('assist', assist('Kup prezent dla Oli')).destination, 'transfer')
  assert.equal(routeFor('assist', assist('G200 dla Oli')).destination, 'transfer')
})

test('the Christmas headphone search visits the shop until a separate gift transfer is requested', () => {
  const winter = { message: christmasRequest, intent: { kind: 'assist', occasion: 'christmas' } } as const
  const shop = { destination: 'buy', product: 'headphones' }
  assert.deepEqual(routeFor('assist', assist(headphoneSearch())), shop)
  assert.deepEqual(routeFor('assist', assist('Znajdź słuchawki na prezent świąteczny.')), shop)
  assert.deepEqual(routeFor('transfer', winter), shop)
  const catalog = {
    total: 1, limitGrosz: 20_000, items: [{
      id: 'jbl-tune-730bt', title: 'JBL Tune 730BT czarne', brand: 'JBL', category: 'headphones', features: [],
      offers: [{ store: 'Fala', priceGrosz: 18_000, checkedAt: '2026-12-12', url: 'https://fala.example/1' }],
    }],
  }
  assert.deepEqual(routeFor('transfer', winter, { ...answer('assist', 'CATALOG_MATCH'), catalog }, 'lamp'), shop)
  const intent = { kind: 'transfer', itemId: 'G200', recipient: 'ola' } as const
  assert.equal(routeFor('assist', { message: christmasRequest, intent }).destination, 'transfer')
  assert.equal(routeFor('assist', assist('Przekaż kartę G200 Oli na słuchawki.')).destination, 'transfer')
})

test('a preview cannot issue requests, change the submitted intent or invent a transaction result', t => {
  const fetcher = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected network request'))
  const submitted = assist('Kup słuchawki za 349 zł. Potwierdzam zakup. Zamówienie Z001 opłacone.')
  Object.freeze(submitted.intent)
  Object.freeze(submitted)
  assert.deepEqual(routeFor('assist', submitted), { destination: 'buy', product: 'headphones' })
  assert.deepEqual(submitted.intent, { kind: 'assist' })
  assert.equal(routeFor('assist').destination, 'idle')
  assert.equal(fetcher.mock.callCount(), 0)
})

test('a structured request takes precedence over words in the message or a previous selection', () => {
  const buy = { kind: 'buy', productId: 'backpack', limitGrosz: 30_000 } as const
  const transfer = { kind: 'transfer', itemId: 'G200', recipient: 'ola' } as const
  const message = 'Sprawdź bilet na festiwal'
  assert.deepEqual(routeFor('buy', { message, intent: buy }, undefined, 'lamp'), {
    destination: 'buy', product: 'backpack',
  })
  assert.equal(routeFor('transfer', { message, intent: transfer }).destination, 'transfer')
})

test('a server quote overrides a provisional destination and the selected product', () => {
  const request = assist('Zamiast biletu poszukaj głośnika do 250 zł.')
  const intent = { kind: 'buy', productId: 'speaker', limitGrosz: 25_000 } as const
  const result = {
    ...answer('buy', 'CONSENT_REQUIRED'),
    proposal: { ...proposal, intent, deal, priceGrosz: deal.totalGrosz },
  } satisfies Result
  assert.equal(routeFor('assist', request).destination, 'verify')
  assert.deepEqual(routeFor('assist', request, result, 'lamp'), { destination: 'buy', product: 'speaker' })
  const purchase = { ...answer('buy', 'PURCHASED', 'allow', 1), product: speaker }
  assert.deepEqual(routeFor('assist', request, purchase, 'lamp'), { destination: 'buy', product: 'speaker' })
})

test('a gift proposal and a checked ticket replace a provisional shop illustration', () => {
  const request = assist('Znajdź słuchawki')
  const transfer = {
    ...answer('transfer', 'CONSENT_REQUIRED'),
    proposal: { ...proposal, intent: { kind: 'transfer', itemId: 'G200', recipient: 'ola' } },
  } satisfies Result
  const verified = {
    ...answer('verify', 'REGISTRY_MATCH', 'allow', 1),
    offer: {
      id: 'verified', ticketId: 'SF-205', event: 'Summer Festival', day: 'Sobota', sector: 'A', gate: 'Północna',
      venue: 'Park', seller: 'leo', version: 1, priceGrosz: 0, text: 'Wstęp wolny', channel: 'market',
    },
  } satisfies Result
  assert.equal(routeFor('assist', request, transfer).destination, 'transfer')
  assert.equal(routeFor('assist', request, verified).destination, 'verify')
})

test('the recorded action still controls the view without a product, offer or pending proposal', () => {
  const request = assist('Znajdź słuchawki')
  assert.equal(routeFor('assist', request, answer('verify', 'UNKNOWN_OFFER', 'deny')).destination, 'verify')
  assert.equal(routeFor('assist', request, answer('transfer', 'TRANSFERRED', 'allow', 1)).destination, 'transfer')
  assert.equal(routeFor('assist', request, answer('assist', 'CANCELLED', 'deny')).destination, 'assist')
  assert.equal(routeFor('assist', request, answer('assist', 'CLARIFY')).destination, 'assist')
})
