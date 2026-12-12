import type { CatalogItem, CatalogSearch, Item, RequestBody, Result } from '../../shared/shop.ts'
import { simulatedTotal } from '../../shared/shipping.ts'
import { api, describeError } from './api.ts'
import { validCredit } from './checkout.ts'
import { inspirationRequest } from './presentation.ts'
import type { GiftPreferences } from './giftProfile.ts'
import { familyNames } from './familyLabels.ts'

export type GiftSlot = {
  status: 'loading' | 'ready' | 'empty' | 'error'
  request: RequestBody
  result?: Result
  error?: string
}

function withoutCredit(item: CatalogItem): CatalogItem {
  if (!item.suggestion) return item
  const suggestion = { ...item.suggestion }
  delete suggestion.gift
  return { ...item, suggestion }
}

// Keep the original API responses intact when revisiting a search after checkout.
export function walletCatalog(catalog: CatalogSearch, cards: Item[]): CatalogSearch {
  const used = new Set<string>()
  const items = catalog.items.map(item => {
    const gift = item.suggestion?.gift
    if (!gift) return item
    const [card, duplicate] = cards.filter(item => item.id === gift.itemId)
    if (!used.has(gift.itemId) && !duplicate && card?.kind === 'gift' &&
      card.version === gift.version && card.merchant === gift.merchant && card.valueGrosz === gift.valueGrosz &&
      item.offers.some(offer => offer.safety?.status !== 'blocked' && validCredit(gift, simulatedTotal(offer), offer.store))) {
      used.add(gift.itemId)
      return item
    }
    return withoutCredit(item)
  })
  return { ...catalog, items }
}

export function familyCatalogs(slots: GiftSlot[], cards: Item[]) {
  const assigned = new Map<string, number>()
  let earlierPending = false
  const catalogs = slots.map(({ status, result }, index) => {
    if (status === 'loading') earlierPending = true
    if (status !== 'ready' || !result?.catalog) return
    // Keep products usable as they arrive. Take turns in selection order, not
    // network order, so one recipient doesn't claim every matching card.
    const catalog = walletCatalog(result.catalog, earlierPending ? [] : cards)
    for (const item of catalog.items) {
      const gift = item.suggestion?.gift
      if (!gift || assigned.has(gift.itemId)) continue
      assigned.set(gift.itemId, index)
      break
    }
    return catalog
  })
  return catalogs.map((catalog, index) => {
    if (!catalog) return
    const items = catalog.items.map(item => {
      const gift = item.suggestion?.gift
      if (!gift) return item
      // Only offer spare cards as alternatives after everyone has had a turn.
      if (!earlierPending && !assigned.has(gift.itemId)) assigned.set(gift.itemId, index)
      return assigned.get(gift.itemId) === index ? item : withoutCredit(item)
    })
    return { ...catalog, items }
  })
}

type Recipient = GiftPreferences & { name?: string; person?: string }
const words = (value: string) => value.toLowerCase().replaceAll('ł', 'l').normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/[^\p{L}\d]+/gu, ' ').trim()

export function mentionsRecipient(product: string, people: Recipient[]) {
  const phrase = ' ' + words(product) + ' '
  return people.some(person => familyNames(person).some(alias => {
    const name = words(alias)
    return name && phrase.includes(' ' + name + ' ')
  }))
}

// An explicit product must come from the separate gift field. An empty field
// never falls back to general suggestions, nor to a previous search.
export function giftRequests(people: Recipient[], limitGrosz?: number, product?: string) {
  if (!people.length || people.length > 8) return
  const query = product?.trim()
  if (product !== undefined && (!query || query.length > 2000 || mentionsRecipient(query, people))) return
  const requests: RequestBody[] = []
  for (const person of people) {
    const next = inspirationRequest([person], limitGrosz, query ? 'product' : 'ideas')
    if (!next) return
    requests.push(query ? { ...next, message: query } : next)
  }
  return requests
}

// The slot is assigned before dispatch, never from completion order. Navigating
// away invalidates every response, even if the transport ignores cancellation.
export function createGiftSearch(publish: (slots: GiftSlot[]) => void, send = api.agent) {
  let batch: AbortController | undefined
  let slots: GiftSlot[] = []

  function reset() {
    batch?.abort()
    batch = undefined
    slots = []
  }

  function cancel() {
    if (!batch) return
    reset()
    publish([])
  }

  function pending() {
    return slots.some(slot => slot.status === 'loading')
  }

  async function search(task: AbortController, slot: GiftSlot, index: number, settled: () => void) {
    const { request } = slot
    let next: GiftSlot
    try {
      const result = await send(request, task.signal)
      if (result.proposal || result.receipt || result.evidence.writes !== 0) {
        throw new Error('Zamiast listy pomysłów otrzymano inną odpowiedź. Sprawdź stan portfela.')
      }
      const found = result.decision !== 'deny' && (result.catalog?.items.length || result.references?.length)
      next = { request, status: found ? 'ready' : 'empty', result }
    } catch (reason) {
      next = { request, status: 'error', error: describeError(reason) }
    }
    if (task !== batch || task.signal.aborted || slots[index] !== slot) return
    slots = slots.map((current, position) => position === index ? next : current)
    publish(slots)
    if (!pending()) settled()
  }

  function start(requests: RequestBody[], settled: () => void) {
    if (batch || !requests.length || requests.length > 8 || requests.some(({ intent }) =>
      intent.kind !== 'assist' || !intent.inspiration || intent.inspiration.others?.length)) return false
    const task = new AbortController()
    batch = task
    slots = requests.map(request => ({ request, status: 'loading' }))
    publish(slots)
    slots.forEach((slot, index) => void search(task, slot, index, settled))
    return true
  }

  function retry(index: number, settled: () => void) {
    const previous = slots[index]
    if (!batch || previous?.status !== 'error') return false
    const next: GiftSlot = { status: 'loading', request: previous.request }
    slots = slots.map((slot, position) => position === index ? next : slot)
    publish(slots)
    void search(batch, next, index, settled)
    return true
  }

  return { start, cancel, retry, pending, dispose: reset }
}
