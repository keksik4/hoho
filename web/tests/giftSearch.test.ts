import test from 'node:test'
import assert from 'node:assert/strict'
import type { GiftUse, Item, RequestBody, Result } from '../../shared/shop.ts'
import { createGiftSearch, familyCatalogs, giftRequests, walletCatalog, type GiftSlot } from '../src/giftSearch.ts'

const people = [
  { interests: ['reading', 'home', 'home'] as ('reading' | 'home')[], id: 'local-id', name: 'Moja babcia', person: 'grandma' },
  { interests: ['tech', 'sport'] as ('tech' | 'sport')[], name: 'Tata' },
  { interests: ['tech', 'sport'] as ('tech' | 'sport')[], name: 'Kuzyn' },
]
const requests = giftRequests(people, 19_999)!
function answer(id: string, count = 1): Result {
  return {
    signals: [], decision: 'review', explanation: id,
    catalog: { total: count, items: count ? [{ id, title: id, brand: 'A', features: [], category: 'books', offers: [] }] : [] },
    evidence: { id, action: 'assist', time: '2026-12-12', reason: 'CATALOG_MATCH', decision: 'review', writes: 0 },
  }
}
function setup() {
  let slots: GiftSlot[] = []
  let done = 0
  const calls: { body: RequestBody; signal?: AbortSignal; wait: ReturnType<typeof Promise.withResolvers<Result>> }[] = []
  const controller = createGiftSearch(next => { slots = next }, (body, signal) => {
    const wait = Promise.withResolvers<Result>()
    calls.push({ body, signal, wait })
    return wait.promise
  })
  const settle = () => { done++ }
  return { controller, calls, settle, done: () => done, slots: () => slots }
}

const card: Item = { kind: 'gift', id: 'G200', merchant: 'Media Expert', valueGrosz: 20_000, version: 1, title: 'Karta' }
const credit: GiftUse = {
  itemId: card.id, merchant: 'Media Expert', version: 1, valueGrosz: 20_000,
  appliedGrosz: 18_900, remainingGrosz: 1_100, dueGrosz: 0,
}
function withCard(request: RequestBody, gift = credit): GiftSlot {
  const result = answer('gift')
  const catalog = result.catalog!
  catalog.maxDeliveryDays = 2
  const item = catalog.items[0]!
  item.suggestion = { personIndex: 0, reason: 'Pasuje do zainteresowań', gift: { ...gift } }
  item.offers = [{ store: 'Media Expert', url: 'https://www.mediaexpert.pl/test',
    checkedAt: '2026-12-12', priceGrosz: 18_000, shippingGrosz: 900 }]
  return { request, status: 'ready', result }
}

test('one gift card is shown once in selection order even when the second reply arrived first', () => {
  const first = withCard(requests[0]!)
  const second = withCard(requests[1]!)
  const original = structuredClone([first, second])
  const early = familyCatalogs([{ status: 'loading', request: first.request }, second], [card])
  assert.equal(early[1]?.items[0]?.suggestion?.gift, undefined)
  assert.equal(early[1]?.items[0]?.offers.length, 1)
  const ready = familyCatalogs([first, second], [card])
  assert.deepEqual(ready[0]?.items[0]?.suggestion?.gift, credit)
  assert.deepEqual(ready[1]?.items[0]?.suggestion, { personIndex: 0, reason: 'Pasuje do zainteresowań' })
  assert.equal(ready[1]?.maxDeliveryDays, 2)
  assert.deepEqual([first, second], original)
  const failed = familyCatalogs([{ status: 'error', request: first.request }, second], [card])
  assert.deepEqual(failed[1]?.items[0]?.suggestion?.gift, credit)
})

test('a stale, spent, transferred or ambiguous card cannot mask a later current credit', () => {
  const first = withCard(requests[0]!)
  const second = withCard(requests[1]!, { ...credit, version: 2 })
  const next = familyCatalogs([first, second], [{ ...card, version: 2 }])
  assert.equal(next[0]?.items[0]?.suggestion?.gift, undefined)
  assert.equal(next[1]?.items[0]?.suggestion?.gift?.version, 2)
  for (const wallet of [
    [], [{ ...card, valueGrosz: 0 }], [{ ...card, valueGrosz: 1_100 }], [{ ...card, merchant: 'Inny sklep' }],
    [{ ...card, kind: 'order' as const }], [card, { ...card, version: 2 }],
  ]) {
    assert.ok(familyCatalogs([first, second], wallet).every(c => !c?.items[0]?.suggestion?.gift))
  }
  const bad = withCard(requests[0]!, { ...credit, appliedGrosz: 18_000 })
  const rejected = familyCatalogs([bad, first], [card])
  assert.equal(rejected[0]?.items[0]?.suggestion?.gift, undefined)
  assert.deepEqual(rejected[1]?.items[0]?.suggestion?.gift, credit)
})

test('different cards can be used independently but repeated suggestions never multiply their value', () => {
  const other = { ...card, id: 'G201' }
  const first = withCard(requests[0]!)
  const second = withCard(requests[1]!, { ...credit, itemId: other.id })
  const pair = familyCatalogs([first, second], [card, other])
  assert.deepEqual(pair.map(c => c?.items[0]?.suggestion?.gift?.itemId), ['G200', 'G201'])
  const catalog = first.result!.catalog!
  const repeated = walletCatalog({ ...catalog, items: [...catalog.items, ...catalog.items] }, [card])
  assert.deepEqual(repeated.items.map(item => item.suggestion?.gift?.itemId), ['G200', undefined])
})

test('when both searches suggest the same two cards, each recipient sees one', () => {
  const other = { ...card, id: 'G050', valueGrosz: 5_000, merchant: 'Empik' }
  const pair = requests.slice(0, 2).map(request => {
    const slot = withCard(request)
    const extra = withCard(request, { itemId: other.id, version: 1, merchant: 'Empik', valueGrosz: 5_000,
      appliedGrosz: 5_000, dueGrosz: 13_900, remainingGrosz: 0 }).result!.catalog!.items[0]!
    extra.offers[0]!.store = 'Empik'
    slot.result!.catalog!.items.push(extra)
    return slot
  })
  const view = (slots: GiftSlot[], cards: Item[]) => familyCatalogs(slots, cards).map(catalog =>
    catalog?.items.map(item => item.suggestion?.gift?.itemId))
  assert.deepEqual(view(pair, [card, other]), [['G200', undefined], [undefined, 'G050']])
  assert.deepEqual(view(pair.slice(0, 1), [card, other]), [['G200', 'G050']])
  assert.deepEqual(view(pair, [card]), [['G200', undefined], [undefined, undefined]])
  assert.deepEqual(view(pair, [other]), [[undefined, 'G050'], [undefined, undefined]])
})

test('one anonymous payload per person, including repeated interests and an exact budget', () => {
  assert.equal(requests.length, people.length)
  assert.deepEqual(requests[0]?.intent, { kind: 'assist', inspiration: { mode: 'ideas', interests: ['reading', 'home'], limitGrosz: 19999 } })
  assert.deepEqual(requests[1], requests[2])
  assert.notEqual(requests[1], requests[2])
  assert.doesNotMatch(JSON.stringify(requests), /others|local-id|Moja babcia|grandma|Tata|Kuzyn/)
  assert.deepEqual(giftRequests([{ interests: ['home'] }, { interests: [] }], 1)?.[1]?.intent,
    { kind: 'assist', inspiration: { mode: 'ideas', interests: [], limitGrosz: 1 } })
  assert.equal(giftRequests([], 1), undefined)
  assert.equal(giftRequests(Array(9).fill(people[0]), 1), undefined)
  assert.equal(giftRequests(people, 0), undefined)
})

test('a typed product stays separate from the profile and uses the same anonymous, read-only fan-out', () => {
  const withNotes = people.map(person => ({ ...person, description: 'Prywatna notatka z profilu' }))
  const product = 'Słuchawki JBL Tune 730BT'
  const typed = giftRequests(withNotes, 19_999, '  ' + product + ' ')!
  assert.equal(typed.length, people.length)
  for (const [index, request] of typed.entries()) {
    const ideas = requests[index]!.intent
    assert.equal(ideas.kind, 'assist')
    assert.deepEqual(request, { message: product, intent: {
      kind: 'assist', inspiration: { ...ideas.inspiration, mode: 'product' },
    } })
  }
  assert.doesNotMatch(JSON.stringify(typed), /notatka|others|local-id|Moja babcia|grandma|Tata|Kuzyn/)
  assert.deepEqual(giftRequests([withNotes[0]!], 19_999, product), typed.slice(0, 1))
  assert.equal(giftRequests(Array(8).fill(people[0]), 100, product)?.length, 8)
  assert.equal(giftRequests(Array(9).fill(people[0]), 100, product), undefined)
  assert.equal(giftRequests(people, 0, product), undefined)
  assert.notEqual(requests[0]!.message, product)
})

test('a blank product cannot trigger paid suggestions and selected profile names stay local', () => {
  for (const product of ['', ' \t ', 'x'.repeat(2001), 'kuzyn – plecak', 'MOJA   BABCIA, książka', 'Słuchawki (Tata)']) {
    assert.equal(giftRequests(people, 20000, product), undefined)
  }
  const chosen = [{ name: 'Łucja', interests: ['home' as const] }]
  assert.equal(giftRequests(chosen, 20000, 'Lucja, kubek'), undefined)
  assert.ok(giftRequests(chosen, 20000, 'Książka „Ewolucja”'))
  assert.ok(giftRequests(chosen, 20000))
})

test('starts every request immediately and assigns replies to the right tab regardless of order', async () => {
  const { controller, calls, slots, done, settle } = setup()
  assert.equal(controller.start(requests, settle), true)
  assert.equal(controller.start(requests, settle), false)
  assert.deepEqual(calls.map(c => c.body), requests)
  assert.deepEqual(slots().map(s => s.status), ['loading', 'loading', 'loading'])
  calls[2]!.wait.resolve(answer('last'))
  await Promise.resolve()
  assert.deepEqual(slots().map(s => s.status), ['loading', 'loading', 'ready'])
  assert.equal(done(), 0)
  calls[0]!.wait.resolve(answer('first', 0))
  calls[1]!.wait.resolve(answer('middle'))
  await Promise.resolve()
  assert.deepEqual(slots().map(s => s.status), ['empty', 'ready', 'ready'])
  assert.deepEqual(slots().map(s => s.result?.explanation), ['first', 'middle', 'last'])
  assert.equal(done(), 1)
  assert.equal(controller.pending(), false)
})

test('one error is retryable without resending the other tabs or double-clicking into another charge', async () => {
  const { controller, calls, slots, settle, done } = setup()
  controller.start(requests, settle)
  calls[2]!.wait.resolve(answer('last'))
  calls[1]!.wait.reject(new Error('Brak połączenia'))
  calls[0]!.wait.resolve(answer('first'))
  await Promise.resolve()
  const original = slots()[0]
  assert.equal(slots()[1]?.error, 'Brak połączenia')
  assert.equal(controller.retry(0, settle), false)
  assert.equal(controller.retry(1, settle), true)
  assert.equal(controller.retry(1, settle), false)
  assert.equal(calls.length, 4)
  assert.equal(calls[3]?.body, requests[1])
  calls[3]!.wait.resolve(answer('retry'))
  await Promise.resolve()
  assert.equal(slots()[0], original)
  assert.deepEqual(slots().map(s => s.result?.explanation), ['first', 'retry', 'last'])
  assert.equal(done(), 2)
})

test('leaving a batch aborts every pending call and ignores stale replies from the previous account', async () => {
  const { controller, calls, slots, settle, done } = setup()
  controller.start(requests, settle)
  controller.cancel()
  assert.ok(calls.every(c => c.signal?.aborted))
  assert.deepEqual(slots(), [])
  controller.start(requests.slice(0, 1), settle)
  calls[3]!.wait.resolve(answer('current'))
  calls[0]!.wait.resolve(answer('old'))
  calls[1]!.wait.reject(new Error('late'))
  calls[2]!.wait.resolve(answer('stale'))
  await Promise.resolve()
  assert.equal(done(), 1)
  assert.equal(slots().length, 1)
  assert.equal(slots()[0]?.result?.explanation, 'current')
})

test('never starts a mixed request list or displays a transactional result as a suggestion', async () => {
  const { controller, slots, calls, settle } = setup()
  assert.equal(controller.start([...requests, { message: 'buy', intent: { kind: 'buy', productId: 'item', limitGrosz: 10 } }], settle), false)
  assert.equal(calls.length, 0)
  controller.start(requests.slice(0, 1), settle)
  const unsafe = answer('invalid')
  unsafe.evidence.writes = 1
  calls[0]!.wait.resolve(unsafe)
  await Promise.resolve()
  assert.equal(slots()[0]?.status, 'error')
  assert.equal(slots()[0]?.result, undefined)
})
