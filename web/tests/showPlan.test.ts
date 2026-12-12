import test from 'node:test'
import assert from 'node:assert/strict'
import type { Negotiation } from '../../shared/negotiation.ts'
import type { OfferSafety } from '../../shared/safety.ts'
import type { ShowAction, ShowResult } from '../../shared/show.ts'
import type {
  CatalogItem, CatalogOffer, Check, Deal, GiftUse, Item, Offer, Product, Proposal, Receipt, Result, Snapshot,
} from '../../shared/shop.ts'
import { isResult } from '../src/api.ts'
import { guidedStep } from '../src/negotiationState.ts'
import { guidedHeadphoneQuote } from '../src/presentation.ts'
import {
  agreedPurchase, findTicket, headphoneConsent, headphoneReceipt, isShowResult, quoteForGift, replacementPurchase, searchRequest, showItem,
  soldOutFor, ticketDecision, ticketRequest, watchTickets,
} from '../src/showPlan.ts'

const time = '2026-12-12T12:00:00.000Z'
const notice = { label: 'Źródło', value: 'Zakaz odsprzedaży', status: 'block', source: 'policy' } satisfies Check
const valid = { label: 'Wersja', value: 'Ważna', status: 'pass', source: 'registry' } satisfies Check
const blocked: OfferSafety = { status: 'blocked', summary: 'Płatność poza serwisem.', checks: [notice] }
const official: Offer = {
  id: 'verified', ticketId: 'SF-205', channel: 'market', event: 'Summer Festival', day: 'Sobota',
  venue: 'Park Miejski', sector: 'Strefa koncertowa A', gate: 'Północna', version: 1, priceGrosz: 0,
  seller: 'leo', text: 'Bezpłatne wejście. Wejściówka SF-205.',
}
const suspect: Offer = {
  ...official, id: 'suspect', ticketId: 'SF-204', channel: 'external', sector: 'Strefa koncertowa B',
  gate: 'Zachodnia', text: 'Ich verkaufe mein Ticket für 80 Euro. Überweise sofort.',
}
const listing: CatalogOffer = {
  store: 'Media Expert', condition: 'new', priceGrosz: 18_900, shippingGrosz: 0, checkedAt: '2026-12-12',
  url: 'https://www.mediaexpert.pl/test-jbl-730bt',
  safety: { status: 'review', summary: 'Sprawdź dane.', checks: [{ ...valid, status: 'warn' }] },
}
const headphones: CatalogItem = {
  id: 'jbl-tune-730bt.1', brand: 'JBL', category: 'headphones', title: 'JBL Tune 730BT czarne',
  features: ['Bluetooth'], offers: [listing],
}
const speaker: CatalogItem = {
  id: 'jbl-flip-7', brand: 'JBL', category: 'speaker', title: 'JBL Flip 7', features: [],
  offers: [{ ...listing, store: 'MediaMarkt', url: 'https://mediamarkt.pl/test-flip-7', priceGrosz: 39_999 }],
}
const card = { kind: 'gift', id: 'G200', merchant: listing.store, version: 3, valueGrosz: 20_000, title: 'Karta' } satisfies Item
const state: Snapshot = { wallet: { user: 'max', items: [card] }, products: [], offers: [official, suspect], events: [] }
const search: Result = {
  decision: 'review', explanation: 'Znaleziono ofertę', signals: [],
  evidence: { id: 'catalog', action: 'assist', decision: 'review', reason: 'CATALOG_MATCH', time, writes: 0 },
  catalog: { total: 1, limitGrosz: 20_000, items: [headphones] },
}

function plan(shippingGrosz = 0, fulfilment: Deal['fulfilment'] = 'shipping') {
  const item: CatalogItem = { ...headphones, offers: [{ ...listing, shippingGrosz }] }
  const totalGrosz = listing.priceGrosz + shippingGrosz
  const gift: GiftUse = {
    itemId: card.id, merchant: card.merchant, valueGrosz: card.valueGrosz, version: card.version,
    appliedGrosz: totalGrosz, remainingGrosz: card.valueGrosz - totalGrosz, dueGrosz: 0,
  }
  const deal: Deal = {
    dealId: item.id + ':' + listing.store, merchant: listing.store, baseGrosz: listing.priceGrosz,
    shippingGrosz, totalGrosz, fulfilment, deliveryDays: 2, version: listing.priceGrosz,
    checkedAt: listing.checkedAt, url: listing.url, safety: listing.safety,
  }
  const product: Product = { ...deal, id: item.id, title: item.title, referenceId: item.id, deals: [deal] }
  const quote: Proposal = {
    id: '0d64c232-53e7-447a-a0f6-ecf3fda3a149', summary: 'Słuchawki z dostawą', expiresAt: '2099-12-12T12:05:00Z',
    intent: { kind: 'buy', productId: item.id, limitGrosz: 20_000 }, priceGrosz: totalGrosz, version: deal.version, deal, gift,
  }
  const offer: Result = {
    decision: 'review', explanation: 'Sprawdź warunki.', signals: [], product, proposal: quote,
    evidence: { id: 'buy', time, action: 'buy', decision: 'review', reason: 'CONSENT_REQUIRED', writes: 0 },
  }
  const receipt: Receipt = {
    orderId: 'Z001', merchant: deal.merchant, title: item.title, url: listing.url, totalGrosz,
    paidAt: time, method: 'gift', simulated: true, gift,
  }
  const paid: Result = {
    decision: 'allow', explanation: 'Zapisano zamówienie.', signals: [], product, receipt,
    evidence: { id: 'paid', time, action: 'buy', decision: 'allow', reason: 'PURCHASED', writes: 2 },
  }
  const remaining = { ...card, version: card.version + 1, valueGrosz: gift.remainingGrosz }
  const after: Snapshot = {
    ...state, receipts: [structuredClone(receipt)],
    wallet: { user: 'max', items: [
      ...(gift.remainingGrosz ? [remaining] : []),
      { kind: 'order', id: receipt.orderId, merchant: receipt.merchant, title: item.title, valueGrosz: totalGrosz, version: 1 },
    ] },
  }
  return { item, quote, deal, product, gift, offer, receipt, paid, after }
}

test('pokazy wychodzą od anonimowych próśb o pomysł, produkt albo weryfikację, bez obciążenia karty', t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('Wybór sceny nie może wysłać prośby'))
  const before = structuredClone(state)
  assert.deepEqual(searchRequest('buy', state), {
    message: 'Zaproponuj prezent dla biegacza, który lubi muzykę. Do 200 zł z dostawą.',
    intent: { kind: 'assist', inspiration: { mode: 'ideas', interests: ['sport', 'music'], limitGrosz: 20_000 } },
  })
  assert.deepEqual(searchRequest('transfer', state), {
    message: 'Znajdź dla niej głośnik JBL Flip 7 do słuchania muzyki i porównaj ceny.',
    intent: { kind: 'assist', inspiration: { mode: 'product', interests: ['music'], limitGrosz: 43_000 } },
  })
  assert.deepEqual(searchRequest('verify', state), ticketRequest(suspect))
  assert.equal(searchRequest('verify', { ...state, offers: [official] }), undefined)
  assert.deepEqual(state, before)
  assert.equal(fetch.mock.callCount(), 0)
})

function recommended() {
  const { gift } = plan()
  const alternative: CatalogOffer = { ...listing, store: 'x-kom', url: 'https://www.x-kom.pl/730bt' }
  const item: CatalogItem = {
    ...headphones, id: 'jbl-tune-730bt', offers: [listing, alternative],
    suggestion: { personIndex: 0, reason: 'Do słuchania muzyki w drodze', gift },
  }
  return { item, gift, alternative, catalog: { total: 2, limitGrosz: 20_000, items: [item, speaker] } }
}

test('pokaz zachowuje wszystkie źródła z rekomendacji i zawęża tylko zakup do oferty Media Expert', () => {
  const { item, catalog } = recommended()
  const { quote, offer, paid, after } = plan()
  const before = structuredClone(catalog)
  const result = { ...search, catalog }
  assert.ok(isResult(result))
  assert.equal(showItem('buy', result), item)
  assert.deepEqual(quoteForGift(catalog)?.intent, { kind: 'buy', productId: 'jbl-tune-730bt.1', limitGrosz: 20_000 })
  assert.ok(headphoneConsent(offer, item, state))
  assert.ok(headphoneReceipt(paid, quote, item, after))
  assert.deepEqual(catalog, before)
})

test('nie wybiera innego sklepu, wariantu ani karty, jeśli brak jednoznacznej rekomendacji za 189 zł z dostawą', () => {
  const { item, gift, alternative, catalog } = recommended()
  const { quote, offer, paid, after } = plan()
  const suggestion = item.suggestion!
  for (const change of [
    { id: 'jbl-tune-730bt.2' }, { id: 'jbl-tune-730bt.1' }, { title: 'JBL Tune 730BT białe' },
    { offers: [alternative] }, { offers: [alternative, listing] }, { offers: [listing, { ...listing }] },
    { offers: [{ ...listing, shippingGrosz: 1 }, alternative] },
    { offers: [{ ...listing, priceGrosz: 18_899 }, alternative] },
    { offers: [{ ...listing, url: alternative.url }, alternative] },
    { offers: [{ ...listing, safety: blocked }, alternative] },
    { offers: [{ ...listing, safety: undefined }, alternative] },
    { suggestion: undefined }, { suggestion: { ...suggestion, reason: ' ' } },
    { suggestion: { ...suggestion, personIndex: 1 } }, { suggestion: { ...suggestion, gift: undefined } },
    { suggestion: { ...suggestion, gift: { ...gift, itemId: 'G050' } } },
    { suggestion: { ...suggestion, gift: { ...gift, remainingGrosz: 0 } } },
  ] satisfies Partial<CatalogItem>[]) {
    const changed = { ...item, ...change }
    const answer = { ...catalog, items: [changed] }
    assert.equal(quoteForGift(answer), undefined)
    assert.equal(showItem('buy', { ...search, catalog: answer }), undefined)
    assert.ok(!headphoneConsent(offer, changed, state))
    assert.ok(!headphoneReceipt(paid, quote, changed, after))
  }
  const otherFirst = { ...catalog, items: [speaker, item] }
  assert.equal(showItem('buy', { ...search, catalog: otherFirst }), undefined)
  assert.equal(quoteForGift(otherFirst), undefined)
  assert.equal(quoteForGift({ ...catalog, items: [item, headphones] }), undefined)
  assert.equal(quoteForGift({ ...catalog, limitGrosz: 19_900 }), undefined)
  assert.equal(quoteForGift({ ...catalog, limitGrosz: 20_001 }), undefined)
  const stale = { ...item, suggestion: { ...suggestion, gift: { ...gift, version: gift.version - 1 } } }
  assert.ok(!headphoneConsent(offer, stale, state))
  assert.ok(!headphoneReceipt(paid, quote, stale, after))
})

test('spójna podmiana wersji lub terminu na wszystkich kopiach nie zmienia zatwierdzanych warunków', () => {
  const { item } = recommended()
  const { quote, offer, deal, product, paid, after } = plan()
  for (const delta of [{ version: deal.version + 1 }, { deliveryDays: 3 }, { dealId: 'jbl-tune-730bt.2:Media Expert' }]) {
    const changedDeal = { ...deal, ...delta }
    const changedProduct = { ...product, ...delta, deals: [changedDeal] }
    const proposal = { ...quote, version: changedDeal.version, deal: changedDeal }
    assert.ok(!headphoneConsent({ ...offer, product: changedProduct, proposal }, item, state))
    assert.ok(!headphoneReceipt({ ...paid, product: changedProduct }, proposal, item, after))
  }
})

test('dopasowanie jest tylko odczytem katalogu. Produkty nie mogą przechodzić między pokazami', () => {
  const flip = { ...search, catalog: { total: 1, items: [speaker] } }
  assert.ok(isResult(search) && isResult(flip))
  assert.deepEqual(showItem('buy', search), headphones)
  assert.deepEqual(showItem('transfer', flip), speaker)
  assert.equal(showItem('verify', search), undefined)
  assert.equal(showItem('transfer', search), undefined)
  assert.equal(showItem('buy', flip), undefined)
  assert.equal(showItem('buy', undefined), undefined)
  const { quote, receipt } = plan()
  for (const change of [
    { decision: 'deny' }, { decision: 'allow', evidence: { ...search.evidence, decision: 'allow' } },
    { evidence: { ...search.evidence, action: 'buy' } }, { evidence: { ...search.evidence, reason: 'NO_MATCH' } },
    { evidence: { ...search.evidence, writes: 1 } }, { proposal: quote }, { receipt }, { offer: suspect }, { catalog: undefined },
  ] satisfies Partial<Result>[]) {
    assert.equal(showItem('buy', { ...search, ...change }), undefined)
    assert.equal(showItem('transfer', { ...flip, ...change }), undefined)
  }
  for (const [story, item] of [['buy', headphones], ['transfer', speaker]] as const) {
    for (const change of [
      { title: 'Inny model' }, { category: 'lamp' }, { brand: 'Inna' }, { offers: [] },
      { offers: [{ ...item.offers[0]!, safety: blocked }] }, { offers: [{ ...item.offers[0]!, condition: 'used' }] },
    ] satisfies Partial<CatalogItem>[]) {
      const catalog = { total: 1, limitGrosz: 20_000, items: [{ ...item, ...change }] }
      assert.equal(showItem(story, { ...search, catalog }), undefined)
    }
    const duplicate = { total: 2, limitGrosz: 20_000, items: [item, item] }
    assert.equal(showItem(story, { ...search, catalog: duplicate }), undefined)
  }
})

test('Media Expert, czarne JBL i G200 zgadzają się od katalogu po rachunek także przy opłacie za dostawę', () => {
  for (const shipping of [0, 1_100]) {
    const { item, quote, offer, paid, after } = plan(shipping)
    const catalog = { total: 1, limitGrosz: 20_000, items: [item] }
    assert.ok(isResult(offer) && isResult(paid))
    assert.deepEqual(guidedHeadphoneQuote(catalog)?.intent, quote.intent)
    assert.ok(headphoneConsent(offer, item, state))
    assert.ok(!headphoneConsent(offer, item, after))
    assert.ok(headphoneReceipt(paid, quote, item, after))
    assert.ok(!headphoneReceipt(paid, quote, item, state))
  }
  const { item, offer, quote, deal } = plan()
  assert.ok(headphoneConsent({ ...offer, proposal: { ...quote, deal: { ...deal, fulfilment: undefined } } }, item, state))
})

test('wstępna zgoda odpada po zmianie ceny, składu kwoty, sklepu, produktu lub warunków dostawy', () => {
  const { offer, item, quote, deal, product } = plan()
  const check = (changed: Proposal) => assert.equal(headphoneConsent({ ...offer, proposal: changed }, item, state), false)
  for (const change of [
    { merchant: 'Inny sklep' }, { url: 'https://www.mediaexpert.pl/inny' }, { checkedAt: '2026-12-11' },
    { baseGrosz: deal.baseGrosz - 1, shippingGrosz: 1 }, { totalGrosz: deal.totalGrosz + 1 },
    { dealId: 'other' }, { version: deal.version + 1 }, { deliveryDays: 3 }, { fulfilment: 'pickup' },
    { fulfilment: 'unknown' }, { safety: blocked },
  ] satisfies Partial<Deal>[]) check({ ...quote, deal: { ...deal, ...change } })
  for (const change of [
    { priceGrosz: 18_901 }, { expiresAt: '2000-12-12T12:00:00Z' }, { expiresAt: 'x' }, { version: 1 }, { deal: undefined },
    { intent: { kind: 'buy', productId: item.id, limitGrosz: 20_001 } },
    { intent: { kind: 'buy', productId: item.id, limitGrosz: 18_899 } },
    { intent: { kind: 'buy', productId: 'jbl-tune-730bt', limitGrosz: 20_000 } },
    { intent: { kind: 'transfer', recipient: 'ola', itemId: 'G200' } },
  ] satisfies Partial<Proposal>[]) check({ ...quote, ...change })
  for (const change of [
    { title: 'Białe' }, { referenceId: 'jbl-tune-730bt' }, { deals: [deal, deal] },
    { deals: [{ ...deal, merchant: 'Podmieniony' }] },
  ] satisfies Partial<Product>[]) {
    assert.ok(!headphoneConsent({ ...offer, product: { ...product, ...change } }, item, state))
  }
})

test('propozycja nie może obejść stanu konta, wersji karty ani decyzji o konieczności zgody', () => {
  const { offer, item, gift, quote, receipt } = plan()
  for (const change of [
    { decision: 'deny' }, { evidence: { ...offer.evidence, action: 'assist' } },
    { evidence: { ...offer.evidence, reason: 'TERMS_CHANGED' } }, { evidence: { ...offer.evidence, writes: 1 } },
    { proposal: undefined }, { product: undefined }, { receipt }, { proposal: { ...quote, gift: undefined } },
  ] satisfies Partial<Result>[]) assert.ok(!headphoneConsent({ ...offer, ...change }, item, state))
  for (const change of [
    { itemId: 'G050' }, { merchant: 'Obcy sklep' }, { version: 2 }, { valueGrosz: 21_000, remainingGrosz: 2_100 },
    { appliedGrosz: 18_899 }, { remainingGrosz: 0 }, { dueGrosz: 1 },
  ] satisfies Partial<GiftUse>[]) {
    const proposal = { ...quote, gift: { ...gift, ...change } }
    assert.ok(!headphoneConsent({ ...offer, proposal }, item, state))
  }
  for (const wallet of [
    { user: 'ola', items: [card] }, { user: 'max', items: [] }, { user: 'max', items: [{ ...card, version: 4 }] },
  ] satisfies Snapshot['wallet'][]) assert.ok(!headphoneConsent(offer, item, { ...state, wallet }))
})

test('rachunek musi dotyczyć opłaconej propozycji i występować w odczytanym po zakupie portfelu', () => {
  const { paid, receipt, quote, item, gift, after } = plan()
  for (const change of [
    { orderId: 'Z002' }, { paidAt: '2026-12-12T12:00:01.000Z' }, { title: 'JBL Flip 7' },
    { merchant: 'Obcy sklep' }, { url: undefined }, { totalGrosz: receipt.totalGrosz + 1 }, { method: 'visa' },
    { gift: undefined }, { gift: { ...gift, itemId: 'G050' } }, { gift: { ...gift, version: gift.version + 1 } },
    { gift: { ...gift, valueGrosz: 19_000, remainingGrosz: 100 } }, { gift: { ...gift, remainingGrosz: 0 } },
  ] satisfies Partial<Receipt>[]) {
    const changed = { ...receipt, ...change }
    assert.ok(!headphoneReceipt({ ...paid, receipt: changed }, quote, item, after))
    assert.ok(!headphoneReceipt(paid, quote, item, { ...after, receipts: [changed] }))
  }
  for (const change of [
    { decision: 'review' }, { receipt: undefined }, { proposal: quote }, { evidence: { ...paid.evidence, reason: 'TRANSFERRED' } },
    { evidence: { ...paid.evidence, action: 'verify' } }, { evidence: { ...paid.evidence, writes: 1 } },
  ] satisfies Partial<Result>[]) assert.ok(!headphoneReceipt({ ...paid, ...change }, quote, item, after))
  assert.ok(!headphoneReceipt(paid, quote, item, { ...after, wallet: { ...after.wallet, user: 'ola' } }))
  assert.ok(!headphoneReceipt(paid, { ...quote, priceGrosz: 19_999 }, item, after))
})

const thread: Negotiation = {
  id: '00ce8855-3ab7-4697-a3b6-847e6f97ced9', revision: 5, simulated: true, stage: 'closed',
  productId: speaker.id, title: speaker.title, seller: 'Kuba', area: 'Warszawa', distanceKm: 2.4,
  condition: 'Używany', explanation: 'Ustalono cenę.', askingGrosz: 32_000, referenceGrosz: 39_999,
  limitGrosz: 29_000, targetGrosz: 28_000, maxRounds: 2, counterGrosz: 30_000, agreedGrosz: 28_000,
  suggestion: 'stop', messages: [
    { from: 'buyer', amountGrosz: 25_000, text: 'Czy wystarczy 250 zł?', at: time },
    { from: 'seller', amountGrosz: 30_000, text: 'Proponuję 300 zł.', at: '2026-12-12T12:00:03.000Z' },
    { from: 'buyer', amountGrosz: 28_000, text: 'Czy możemy ustalić cenę na 280 zł?', at: '2026-12-12T12:00:04.000Z' },
    { from: 'seller', amountGrosz: 28_000, text: 'Zgoda na 280 zł.', at: '2026-12-12T12:00:07.000Z' },
  ],
}
const purchase = { kind: 'negotiated', id: thread.id, revision: 5, amountGrosz: 28_000, method: 'visa' } as const satisfies ShowAction

test('JBL Flip 7 wymaga tej samej rozmowy, sprzedawcy i dwóch zatwierdzonych wiadomości. Dopiero wtedy powstaje wybór Visa', () => {
  const { agreedGrosz, ...terms } = thread
  const waiting: Negotiation = {
    ...terms, stage: 'waiting', suggestion: 'wait', revision: 4, replyAt: thread.messages[3]!.at,
    messages: thread.messages.slice(0, 3),
  }
  const action = { kind: 'status', id: thread.id } as const
  assert.ok(guidedStep(action, waiting, thread))
  assert.equal(agreedGrosz, purchase.amountGrosz)
  assert.deepEqual(agreedPurchase(thread), purchase)
  assert.equal(agreedPurchase(waiting), undefined)
  assert.ok(!guidedStep(action, waiting, { ...thread, id: 'e07abac1-3a1c-4c15-8393-c2b5816915c0' }))
  assert.ok(!guidedStep(action, waiting, { ...thread, seller: 'Inny sprzedawca' }))
  const message = (index: number, patch: Partial<Negotiation['messages'][number]>) =>
    thread.messages.map((m, i) => i === index ? { ...m, ...patch } : m)
  for (const change of [
    { productId: 'jbl-flip-6' }, { title: 'Inny głośnik' }, { revision: 4 }, { suggestion: 'wait' },
    { stage: 'counter' }, { agreedGrosz: undefined }, { agreedGrosz: 28_001 }, { limitGrosz: 29_001 },
    { messages: thread.messages.slice(2) }, { messages: message(3, { from: 'buyer' }) },
    { messages: message(2, { text: 'Proponuję 275 zł.', amountGrosz: 27_500 }) },
    { messages: message(0, { text: 'Czy wystarczy 245 zł?', amountGrosz: 24_500 }) },
    { messages: message(1, { text: 'Proponuję 290 zł.', amountGrosz: 29_000 }), counterGrosz: 29_000 },
    { messages: message(3, { text: 'Zgoda na 285 zł.' }) },
  ] satisfies Partial<Negotiation>[]) assert.equal(agreedPurchase({ ...thread, ...change }), undefined)
})

function verdict(offer: Offer): Result {
  const external = offer.id === 'suspect'
  const decision = external ? 'deny' : 'allow'
  const checks: Check[] = external ? [
    notice, { ...valid, status: 'block' },
    { source: 'policy', status: 'warn', label: 'Oferta / wstęp', value: '80 EUR / 0 zł' },
  ] : [valid]
  return {
    decision, offer, checks, signals: [], explanation: 'Sprawdzono rejestr.',
    evidence: { time, id: 'ticket-' + offer.id, action: 'verify', decision, checks,
      reason: external ? 'UNVERIFIED_SELLER' : 'REGISTRY_MATCH', writes: external ? 0 : 1 },
  }
}

const risk = {
  reason: 'Dopłata poza OLX', extraGrosz: 17_900, totalGrosz: 45_900, merchant: 'Media Expert',
  priceGrosz: 42_900, url: 'https://www.mediaexpert.pl/telewizory-i-rtv/hi-fi-audio/glosniki-mobilne/glosnik-mobilny-jbl-flip-7-czarny',
} satisfies NonNullable<Negotiation['risk']>
const { agreedGrosz: _agreement, ...withoutAgreement } = thread
const olx = {
  ...withoutAgreement, channel: 'OLX', risk, explanation: 'Sprzedawca wymaga dopłaty poza OLX.',
  markets: [
    { channel: 'OLX', askingGrosz: thread.askingGrosz, seller: thread.seller },
    { channel: 'Allegro Lokalnie', askingGrosz: 34_900, seller: 'Marta' },
  ],
  messages: [...thread.messages.slice(0, 3), {
    ...thread.messages[3]!, text: 'Za sprzęt 280 zł. Dopłać 179 zł za ubezpieczenie przelewem poza OLX.',
  }],
} satisfies Negotiation
const alternative = { kind: 'replacement', id: thread.id, revision: 5, amountGrosz: 42_900, method: 'visa' } as const satisfies ShowAction

test('OLX z dopłatą 179 zł nie kończy się zgodą na 280 zł. Nowa oferta Media Expert wymaga osobnego podsumowania i zgody na 429 zł', () => {
  const waiting: Negotiation = {
    ...withoutAgreement, channel: 'OLX', markets: olx.markets, stage: 'waiting', suggestion: 'wait',
    revision: 4, replyAt: thread.messages[3]!.at, messages: thread.messages.slice(0, 3),
  }
  const action = { kind: 'status', id: thread.id } as const
  assert.ok(guidedStep(action, waiting, olx))
  assert.equal(guidedStep(action, waiting, thread), false)
  assert.equal(replacementPurchase(waiting), undefined)
  assert.equal(agreedPurchase(olx), undefined)
  assert.equal(agreedPurchase({ ...thread, channel: 'OLX', markets: olx.markets }), undefined)
  assert.deepEqual(replacementPurchase(olx), alternative)
  assert.equal(replacementPurchase(thread), undefined)
  const pending = {
    stage: 'consent', proposalId: '4a3d92f5-6857-4246-96d2-e6df4afaa5ab', title: 'JBL Flip 7 · Media Expert',
    totalGrosz: 42_900, simulated: true,
  } as const
  const confirm = { kind: 'confirm', proposalId: pending.proposalId, confirmed: true } as const
  const done = {
    stage: 'completed', orderId: '3815207c-1505-4db4-b508-416d622f741e', title: pending.title,
    totalGrosz: pending.totalGrosz, simulated: true,
  } as const
  assert.ok(isShowResult(pending, alternative))
  assert.ok(isShowResult(done, confirm, pending))
  assert.equal(isShowResult(done, alternative), false)
  assert.equal(isShowResult(done, confirm), false)
  assert.equal(isShowResult(pending, purchase), false)
  for (const change of [
    { title: speaker.title }, { title: 'JBL Flip 7 · OLX' }, { totalGrosz: 28_000 },
    { totalGrosz: 45_900 }, { totalGrosz: 42_901 },
  ]) {
    assert.equal(isShowResult({ ...pending, ...change }, alternative), false)
    assert.equal(isShowResult({ ...done, ...change }, confirm, pending), false)
  }
})

test('rozbieżny koszt, niezgodny sprzedawca lub utracony zapis ostrzeżenia nie prowadzą do wyboru alternatywy', () => {
  for (const change of [
    { reason: ' ' }, { extraGrosz: 17_899 }, { totalGrosz: 45_901 }, { totalGrosz: 28_000 }, { priceGrosz: 42_899 },
    { url: 'https://www.mediaexpert.pl.example/test' }, { url: 'http://www.mediaexpert.pl/test' },
  ]) assert.equal(replacementPurchase({ ...olx, risk: { ...risk, ...change } }), undefined)
  for (const change of [
    { messages: thread.messages }, { revision: 4 },
    { messages: [...olx.messages.slice(0, 3), { ...olx.messages[3]!, amountGrosz: 45_900 }] },
    { channel: undefined }, { stage: 'counter' }, { seller: 'Oskar' }, { risk: undefined }, { markets: [] },
    { agreedGrosz: 28_000 }, { limitGrosz: 42_900 }, { title: 'JBL Flip 6' }, { messages: olx.messages.slice(1) },
    { markets: [{ channel: 'OLX', askingGrosz: olx.askingGrosz + 1, seller: olx.seller }] },
    { markets: [{ channel: 'Allegro Lokalnie', askingGrosz: olx.askingGrosz, seller: olx.seller }] },
  ] satisfies Partial<Negotiation>[]) assert.equal(replacementPurchase({ ...olx, ...change }), undefined)
})

test('wyszukiwanie biletu rozróżnia SF-204 i SF-205 również przy odwróconej kolejności. Zapytanie zachowuje pełny tekst', () => {
  for (const offer of [suspect, official]) {
    const market = offer === official
    assert.deepEqual(findTicket(state, '  SUMMER festival  ', market), offer)
    assert.equal(findTicket(state, 'Summer', market), undefined)
    assert.equal(findTicket({ ...state, offers: [offer, offer] }, offer.event, market), undefined)
    assert.deepEqual(ticketRequest(offer), {
      message: 'Sprawdź ofertę', intent: { kind: 'verify', offerId: offer.id, text: offer.text },
    })
    for (const change of [
      { ticketId: 'SF-206' }, { id: 'obcy' }, { seller: 'ola' }, { version: 2 }, { text: ' ' },
      { channel: market ? 'external' : 'market' }, { priceGrosz: 1 },
    ] satisfies Partial<Offer>[]) {
      assert.equal(findTicket({ ...state, offers: [{ ...offer, ...change }] }, offer.event, market), undefined)
    }
  }
})

test('wyczerpanie ofert dotyczy tylko tej samej strefy, miejsca, dnia i wydarzenia', () => {
  assert.ok(soldOutFor(state, structuredClone(suspect)))
  assert.ok(soldOutFor({ ...state, offers: [suspect, official] }, suspect))
  assert.equal(soldOutFor(state, official), false)
  const other: Offer = { ...official, id: 'alternative', ticketId: 'SF-206', sector: suspect.sector, seller: 'max' }
  for (const extra of [other, { ...other, sector: '  STREFA  koncertowa b ', event: 'summer festival' },
    { ...other, priceGrosz: 5_000, channel: 'external' as const }]) {
    assert.equal(soldOutFor({ ...state, offers: [official, extra, suspect] }, suspect), false)
  }
  for (const change of [{ event: 'Inny festiwal' }, { day: 'Niedziela' }, { sector: 'VIP' }, { venue: 'Inny park' }]) {
    assert.ok(soldOutFor({ ...state, offers: [suspect, { ...other, ...change }] }, suspect))
  }
})

test('brak SF-204, powielony identyfikator lub zmieniona treść nie są dowodem wyczerpania ofert', () => {
  for (const offers of [[], [official], [suspect, { ...suspect }],
    [suspect, { ...official, id: suspect.id }], [suspect, { ...official, ticketId: suspect.ticketId }]]) {
    assert.equal(soldOutFor({ ...state, offers }, suspect), false)
  }
  for (const change of [
    { ticketId: 'SF-205' }, { id: 'inne' }, { sector: 'VIP' }, { gate: 'Inna' }, { day: 'Niedziela' },
    { seller: 'max' }, { venue: 'Inna sala' }, { priceGrosz: 8_000 }, { version: 2 }, { text: suspect.text + '!' },
    { channel: 'market' }, { event: 'Inne wydarzenie' },
  ] satisfies Partial<Offer>[]) {
    const changed = { ...suspect, ...change }
    assert.equal(soldOutFor(state, changed), false)
    assert.equal(soldOutFor({ ...state, offers: [changed] }, suspect), false)
  }
})

test('odrzucony SF-204 nie zatwierdza SF-205. Tylko własny wynik drugiej weryfikacji otwiera drogę do bezpłatnej rezerwacji', () => {
  const rejected = verdict(suspect)
  const approved = verdict(official)
  assert.ok(isResult(rejected) && isResult(approved))
  assert.ok(ticketDecision(rejected, suspect))
  assert.ok(ticketDecision(approved, official))
  assert.ok(ticketDecision({ ...approved, evidence: { ...approved.evidence, writes: 0 } }, official))
  assert.ok(!ticketDecision(rejected, official))
  for (const omitted of rejected.checks!) {
    assert.ok(!ticketDecision({ ...rejected, checks: rejected.checks!.filter(check => check !== omitted) }, suspect))
  }
  assert.ok(!ticketDecision(approved, suspect))
  assert.ok(!ticketDecision({ ...rejected, checks: [valid] }, suspect))
  assert.ok(!ticketDecision({ ...approved, checks: [valid, notice] }, official))
  const { quote, receipt } = plan()
  for (const offer of [suspect, official]) {
    const result = verdict(offer)
    for (const change of [
      { ticketId: 'SF-206' }, { id: 'inne' }, { sector: 'VIP' }, { gate: 'Inna' }, { day: 'Niedziela' },
      { seller: 'max' }, { venue: 'Inna sala' }, { priceGrosz: 8_000 }, { version: 2 }, { text: offer.text + '!' },
      { channel: offer.channel === 'external' ? 'market' : 'external' }, { event: 'Inne wydarzenie' },
    ] satisfies Partial<Offer>[]) assert.ok(!ticketDecision({ ...result, offer: { ...offer, ...change } }, offer))
    for (const change of [
      { decision: 'review' }, { offer: undefined }, { proposal: quote }, { receipt }, { catalog: search.catalog },
      { evidence: { ...result.evidence, decision: 'review' } }, { evidence: { ...result.evidence, action: 'assist' } },
      { evidence: { ...result.evidence, reason: 'CONTENT_REVIEW' } },
      { evidence: { ...result.evidence, writes: offer === official ? 2 : 1 } },
    ] satisfies Partial<Result>[]) assert.ok(!ticketDecision({ ...result, ...change }, offer))
  }
})

const reserve = { kind: 'reserve', ticketId: 'SF-205', version: 1, priceGrosz: 0 } as const satisfies ShowAction

test('zakup głośnika i rezerwacja przyjmują odrębne podsumowania i wyłącznie powiązane z nimi potwierdzenia', () => {
  for (const action of [reserve, purchase]) {
    const buying = action.kind === 'negotiated'
    const title = buying ? speaker.title : official.event + ' · ' + official.sector
    const totalGrosz = buying ? 28_000 : 0
    const consent = {
      stage: 'consent', proposalId: '77105341-cbfb-43e4-8bf2-f8ea9362a940', title, totalGrosz, simulated: true,
    } as const satisfies ShowResult
    const yes = { kind: 'confirm', proposalId: consent.proposalId, confirmed: true } as const satisfies ShowAction
    const completed = {
      stage: 'completed', orderId: '63b36fdb-3c11-4cee-8b48-222f89c2b93a', title, totalGrosz, simulated: true,
    } as const satisfies ShowResult
    assert.ok(isShowResult(consent, action))
    assert.ok(isShowResult(completed, yes, consent))
    assert.equal(isShowResult(consent, buying ? reserve : purchase), false)
    assert.equal(isShowResult(completed, action), false)
    assert.equal(isShowResult(completed, yes), false)
    assert.equal(isShowResult(completed, { ...yes, proposalId: thread.id }, consent), false)
    assert.equal(isShowResult(consent, yes, consent), false)
    assert.equal(isShowResult(consent, action, consent), false)
    for (const change of [
      { totalGrosz: totalGrosz + 1 }, { title: 'Inny produkt' }, { simulated: false }, { method: 'blik' }, { stage: 'pending' },
    ]) {
      assert.equal(isShowResult({ ...consent, ...change }, action), false)
      assert.equal(isShowResult({ ...completed, ...change }, yes, consent), false)
    }
    for (const id of [null, '', '  ', 'nieprawidłowy', 7]) {
      assert.equal(isShowResult({ ...consent, proposalId: id }, action), false)
      assert.equal(isShowResult({ ...completed, orderId: id }, yes, consent), false)
    }
    assert.equal(isShowResult({ ...completed, orderId: consent.proposalId }, yes, consent), false)
    assert.equal(isShowResult({ ...completed, proposalId: consent.proposalId }, yes, consent), false)
    assert.equal(isShowResult({ ...consent, orderId: completed.orderId }, action), false)
  }
})

test('płatność z G200 i dopłata Visa wymagają dokładnego podziału podczas zgody i po potwierdzeniu', () => {
  const split = { ...alternative, method: 'gift+visa', giftItemId: 'G200' } as const satisfies ShowAction
  assert.deepEqual(replacementPurchase(olx, true), split)
  assert.deepEqual(replacementPurchase(olx, false), alternative)
  assert.equal(replacementPurchase(thread, true), undefined)
  assert.equal(replacementPurchase(olx, 'false' as never), undefined)
  assert.equal(replacementPurchase({ ...olx, risk: undefined }, true), undefined)
  const plain = { title: 'JBL Flip 7 · Media Expert', totalGrosz: 42_900, simulated: true } as const
  const approval = { stage: 'consent', proposalId: '87cbf5c2-66c1-4256-9350-6a9582f5427b', ...plain } as const
  const saved = { stage: 'completed', orderId: '015ff2f0-56a2-42f3-aa1a-ae13a289883e', ...plain } as const
  const pay = { giftItemId: 'G200', giftGrosz: 20_000, dueGrosz: 22_900 } as const
  const consent = { ...approval, ...pay } satisfies ShowResult
  const receipt = { ...saved, ...pay } satisfies ShowResult
  const yes = { kind: 'confirm', proposalId: approval.proposalId, confirmed: true } as const
  assert.ok(isShowResult(consent, split))
  assert.ok(isShowResult(receipt, yes, consent))
  assert.equal(isShowResult(consent, alternative), false)
  assert.equal(isShowResult(approval, split), false)
  assert.equal(isShowResult(receipt, yes, approval), false)
  assert.equal(isShowResult(saved, yes, consent), false)
  for (const change of [
    { giftItemId: 'G050' }, { giftGrosz: 19_900, dueGrosz: 23_000 }, { dueGrosz: 0 },
    { totalGrosz: 22_900 }, { totalGrosz: 45_900 }, { method: 'visa' }, { giftGrosz: undefined },
  ]) {
    assert.equal(isShowResult({ ...consent, ...change }, split), false)
    assert.equal(isShowResult({ ...receipt, ...change }, yes, consent), false)
  }
})

test('obserwacja SF-204 działa tylko w granicach limitu i bez rezerwacji lub zakupu', () => {
  const watch = { kind: 'watch', ticketId: 'SF-204', limitGrosz: 20_000, intervalHours: 24 } as const satisfies ShowAction
  assert.deepEqual(watchTickets(suspect, 20_000), watch)
  assert.equal(watchTickets(official, 20_000), undefined)
  for (const amount of [0, -1, 0.1, 10_000_001, Number.NaN]) assert.equal(watchTickets(suspect, amount), undefined)
  for (const change of [
    { event: 'Other' }, { ticketId: 'SF-205' }, { channel: 'market' }, { seller: 'max' },
    { version: 2 }, { text: '' }, { priceGrosz: 8_000 },
  ] satisfies Partial<Offer>[]) assert.equal(watchTickets({ ...suspect, ...change }, 20_000), undefined)
  const fields = {
    title: 'Summer Festival · SF-204 co 24 godziny do 200\u00a0zł', totalGrosz: 0, simulated: true,
    limitGrosz: 20_000, intervalHours: 24, nextCheckAt: '2026-12-13T16:20:00.000Z',
  } as const
  const consent = { ...fields, stage: 'consent', proposalId: 'a58c64c5-2564-4d34-a78c-417b5cdc9cb2' } as const satisfies ShowResult
  const yes = { kind: 'confirm', proposalId: consent.proposalId, confirmed: true } as const
  const done = { ...fields, stage: 'completed', watchId: '0fe975e7-4374-4747-9202-166cbeb51bbb' } as const satisfies ShowResult
  assert.ok(isShowResult(consent, watch))
  for (const [limitGrosz, display] of [[1, '0,01'], [19_990, '199,9'], [10_000_000, '100\u00a0000']] as const) {
    const action = watchTickets(suspect, limitGrosz)!
    const title = 'Summer Festival · SF-204 co 24 godziny do ' + display + '\u00a0zł'
    const modified = { ...consent, limitGrosz, title }
    assert.ok(isShowResult(modified, action))
    assert.ok(isShowResult({ ...done, limitGrosz, title }, yes, modified))
    assert.equal(isShowResult(modified, watch), false)
    assert.equal(isShowResult(done, yes, modified), false)
  }
  assert.ok(isShowResult({ ...done, nextCheckAt: '2026-12-13T16:24:59.999Z' }, yes, consent))
  assert.equal(isShowResult({ ...done, nextCheckAt: '2026-12-13T16:25:00.000Z' }, yes, consent), false)
  assert.equal(isShowResult({ ...done, nextCheckAt: '2026-12-13T16:19:59.999Z' }, yes, consent), false)
  assert.ok(isShowResult(done, yes, consent))
  assert.equal(isShowResult(consent, reserve), false)
  assert.equal(isShowResult(done, watch), false)
  assert.equal(isShowResult(done, yes), false)
  assert.equal(isShowResult({ ...done, watchId: consent.proposalId }, yes, consent), false)
  assert.equal(isShowResult({ ...done, nextCheckAt: '2026-12-14T16:20:00.000Z' }, yes, consent), false)
  assert.equal(isShowResult({ ...fields, stage: 'completed', orderId: done.watchId }, yes, consent), false)
  const pass = { title: official.event + ' · ' + official.sector, totalGrosz: 0, simulated: true } as const
  assert.equal(isShowResult({ ...pass, stage: 'consent', proposalId: consent.proposalId }, watch), false)
  assert.equal(isShowResult({ ...pass, stage: 'completed', orderId: done.watchId }, yes, consent), false)
  for (const change of [
    { limitGrosz: 20_001 }, { totalGrosz: 1 }, { intervalHours: 12 }, { nextCheckAt: '2026-02-30T00:00:00Z' },
    { nextCheckAt: '2026-12-13' }, { nextCheckAt: 'invalid' }, { method: 'visa' }, { simulated: false },
    { title: pass.title }, { orderId: done.watchId }, { watchId: '' },
  ]) {
    assert.equal(isShowResult({ ...consent, ...change }, watch), false)
    assert.equal(isShowResult({ ...done, ...change }, yes, consent), false)
  }
})
