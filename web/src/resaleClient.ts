import type { ResaleAction, ResaleListing, ResalePass, ResaleResult } from '../../shared/resale.ts'
import type { Account } from './logic.ts'
import { isCheck, request } from './api.ts'

type Fields = Record<string, unknown>
const object = (x: unknown): x is Fields => !!x && typeof x === 'object' && !Array.isArray(x)
const text = (x: unknown): x is string => typeof x === 'string' && x.length <= 240 && !!x.trim()
const positive = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x) && x > 0
const instant = (x: unknown): x is string => text(x) && Number.isFinite(Date.parse(x)) && new Date(x).toISOString() === x
const eventKeys = ['event', 'kind', 'venue', 'city', 'day', 'ticketId', 'sector', 'version', 'priceGrosz'] as const
const keys = [...eventKeys, 'id', 'seller'] as const

function base(x: Fields) {
  return [x.event, x.venue, x.city, x.ticketId, x.sector].every(text)
    && (x.kind === 'festival' || x.kind === 'concert' || x.kind === 'sport' || x.kind === 'theatre')
    && text(x.day) && /^\d{4}-\d{2}-\d{2}$/.test(x.day) && instant(x.day + 'T00:00:00.000Z')
    && positive(x.priceGrosz) && x.priceGrosz <= 10_000_000 && positive(x.version)
}

function listing(x: unknown): x is ResaleListing {
  return object(x) && text(x.id) && /^[a-z0-9-]{1,48}$/.test(x.id) && text(x.seller) && base(x)
}

function pass(x: unknown, user: Account): x is ResalePass {
  return object(x) && base(x) && x.owner === user && text(x.orderId) && instant(x.issuedAt)
    && !('seller' in x) && !('id' in x)
}

// A visible decision must describe the document actually selected by the buyer.
// Reject an old version, a changed seat, price or seller, and every mismatched receipt.
export function validResale(value: unknown, user: Account, action: ResaleAction, selected?: ResaleListing): value is ResaleResult {
  if (!object(value) || value.simulated !== true || value.user !== user) return false
  if (action.kind === 'list') {
    if (value.stage !== 'list' || !Array.isArray(value.listings) || !Array.isArray(value.passes)
      || !value.listings.every(listing) || !value.passes.every(p => pass(p, user))) return false
    const tickets = [...value.listings, ...value.passes].map(x => x.ticketId)
    return new Set(value.listings.map(x => x.id)).size === value.listings.length && new Set(tickets).size === tickets.length
  }
  if (action.kind === 'cancel') return value.stage === 'cancelled'
  if (!selected || selected.id !== action.id || selected.version !== action.version || selected.priceGrosz !== action.priceGrosz
    || !Array.isArray(value.checks) || !value.checks.length || !value.checks.every(isCheck)) return false
  const clear = value.checks.every(c => c.status === 'pass') && value.checks.some(c => c.source === 'registry')
  if (value.stage === 'purchased') {
    const issued = value.pass
    return action.kind === 'confirm' && clear && pass(issued, user) && issued.version === selected.version + 1
      && eventKeys.every(k => k === 'version' || selected[k] === issued[k])
  }
  const offer = value.listing
  if (!listing(offer) || !keys.every(k => offer[k] === selected[k])) return false
  if (value.stage === 'blocked') return text(value.summary) && value.checks.some(c => c.status === 'block')
  if (!clear) return false
  if (action.kind === 'verify') return value.stage === 'verified' && text(value.summary)
  return action.kind === 'prepare' && value.stage === 'consent' && instant(value.expiresAt)
    && text(value.proposalId) && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value.proposalId)
}

export function resale(user: Account, action: ResaleAction, selected?: ResaleListing, signal?: AbortSignal) {
  return request('resale', (x): x is ResaleResult => validResale(x, user, action, selected), action, signal)
}

export function terms({ id, priceGrosz, version }: ResaleListing) {
  return { id, priceGrosz, version }
}
