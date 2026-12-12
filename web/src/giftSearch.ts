import type { GiftInterest, RequestBody, Result } from '../../shared/shop.ts'
import { api, describeError } from './api.ts'
import { inspirationRequest } from './presentation.ts'

export type GiftSlot = {
  status: 'loading' | 'ready' | 'empty' | 'error'
  request: RequestBody
  result?: Result
  error?: string
}

type Recipient = { interests: GiftInterest[]; description?: string; name?: string }
const words = (value: string) => value.toLowerCase().replaceAll('ł', 'l').normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/[^\p{L}\d]+/gu, ' ').trim()

export function mentionsRecipient(product: string, people: Recipient[]) {
  const phrase = ' ' + words(product) + ' '
  return people.some(person => {
    const name = words(person.name ?? '')
    return name && phrase.includes(' ' + name + ' ')
  })
}

// An explicit product must come from the separate gift field. An empty field
// never falls back to general suggestions, nor to a previous search.
export function giftRequests(people: Recipient[], limitGrosz?: number, product?: string) {
  if (!people.length || people.length > 8) return
  const query = product?.trim()
  if (product !== undefined && (!query || query.length > 2000 || mentionsRecipient(query, people))) return
  const requests: RequestBody[] = []
  for (const person of people) {
    const next = inspirationRequest([person], limitGrosz)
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
