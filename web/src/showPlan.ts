import type { Negotiation } from '../../shared/negotiation.ts'
import type { ShowAction, ShowResult } from '../../shared/show.ts'
import type { CatalogItem, CatalogSearch, Deal, Offer, Product, Proposal, Receipt, RequestBody, Result, Snapshot } from '../../shared/shop.ts'
import { deliveryUnknown } from '../../shared/shipping.ts'
import { request } from './api.ts'
import { ownsCredit, validCredit } from './checkout.ts'
import type { Stop } from './logic.ts'
import { isNegotiation } from './negotiationState.ts'
import { exampleRequest, guidedHeadphoneId, guidedHeadphoneQuote } from './presentation.ts'

export const speakerRequest: RequestBody = {
  message: 'Znajdź dla niej głośnik JBL Flip 7 do słuchania muzyki i porównaj ceny.',
  intent: { kind: 'assist', inspiration: { mode: 'product', interests: ['music'], limitGrosz: 43_000 } },
}

export function searchRequest(story: Stop, state: Snapshot) {
  if (story === 'buy') return {
    message: 'Zaproponuj prezent dla biegacza, który lubi muzykę. Do 200 zł z dostawą.',
    intent: { kind: 'assist', inspiration: { mode: 'ideas', interests: ['sport', 'music'], limitGrosz: 20_000 } },
  } satisfies RequestBody
  return story === 'transfer' ? speakerRequest : exampleRequest(story, state)
}

const headphoneModel = 'jbl-tune-730bt'

// The source mask .1 denotes the Media Expert listing of this model in the
// fixed index. Never infer a mask from a ranked list's display order. Keep
// the original item and its other sources intact for the comparison screen.
function giftSelection(catalog: CatalogSearch) {
  const [item, duplicate] = catalog.items.filter(i => i.id === headphoneModel || i.id.startsWith(headphoneModel + '.'))
  if (!item || item !== catalog.items[0] || duplicate || (item.id !== headphoneModel && item.id !== guidedHeadphoneId)
    || item.offers.some(o => o.safety?.status === 'blocked' || o.condition !== 'new')) return
  const [offer, conflict] = item.offers.filter(o => o.store === 'Media Expert')
  if (!offer || conflict || offer !== item.offers[0]) return
  if (item.id === headphoneModel) {
    const credit = item.suggestion?.gift
    if (catalog.limitGrosz !== 20_000 || item.suggestion?.personIndex !== 0 || !item.suggestion.reason.trim()
      || offer.priceGrosz !== 18_900 || offer.shippingGrosz !== 0 || !offer.safety
      || credit?.itemId !== 'G200' || credit.valueGrosz !== 20_000 || !validCredit(credit, offer.priceGrosz, offer.store)) return
  } else if (item.offers.length !== 1) return
  const selected = { ...item, id: guidedHeadphoneId, offers: [offer] }
  const buy = guidedHeadphoneQuote({ ...catalog, items: [selected] })
  if (buy) return { item, offer, buy }
}

export function quoteForGift(catalog: CatalogSearch): RequestBody | undefined {
  return giftSelection(catalog)?.buy
}

export function showItem(story: Stop, answer: Result | undefined) {
  if (story === 'verify' || answer?.evidence.action !== 'assist' || answer.evidence.reason !== 'CATALOG_MATCH'
    || answer.decision !== 'review' || answer.evidence.decision !== answer.decision || answer.evidence.writes !== 0
    || answer.proposal || answer.receipt || answer.offer || answer.giftPlan || !answer.catalog) return
  if (story === 'buy') return giftSelection(answer.catalog)?.item
  const [item, duplicate] = answer.catalog.items.filter(x => x.id === 'jbl-flip-7')
  if (!item || duplicate || item.brand !== 'JBL' || !item.offers.length
    || item.offers.some(o => o.safety?.status === 'blocked' || o.condition !== 'new')) return
  return item.title === 'JBL Flip 7' && item.category === 'speaker' ? item : undefined
}

// The listing, checkout and receipt must all describe the single selected
// store, including the split between the item and its delivery.
function headphoneTerms(quote: Proposal, item: CatalogItem, product?: Product) {
  const { intent, deal, gift } = quote
  if (intent.kind !== 'buy' || intent.productId !== guidedHeadphoneId || intent.maxDeliveryDays !== undefined
    || !deal || !product || product.id !== guidedHeadphoneId || product.referenceId !== guidedHeadphoneId || product.title !== item.title
    || product.deals.length !== 1 || !product.deals[0]) return false
  const selected = giftSelection({ total: 1, items: [item], limitGrosz: intent.limitGrosz })
  if (selected?.buy.intent.kind !== 'buy' || selected.buy.intent.limitGrosz !== intent.limitGrosz) return false
  const { offer } = selected
  const credit = item.suggestion?.gift
  if (offer.shippingGrosz === undefined || deal.dealId !== guidedHeadphoneId + ':' + offer.store
    || quote.version !== offer.priceGrosz || deal.deliveryDays !== 2
    || (credit && (gift?.itemId !== credit.itemId || gift.version !== credit.version || gift.valueGrosz !== credit.valueGrosz))) return false
  const total = offer.priceGrosz + offer.shippingGrosz
  const matches = (entry: Deal) => entry.dealId === deal.dealId && entry.version === quote.version
    && entry.merchant === offer.store && entry.url === offer.url && entry.checkedAt === offer.checkedAt
    && entry.baseGrosz === offer.priceGrosz && entry.shippingGrosz === offer.shippingGrosz && entry.totalGrosz === total
    && entry.deliveryDays === deal.deliveryDays && !deliveryUnknown(entry) && entry.safety?.status !== 'blocked'
  return quote.priceGrosz === total && matches(deal) && matches(product) && matches(product.deals[0])
    && gift?.itemId === 'G200' && gift.dueGrosz === 0 && validCredit(gift, total, offer.store)
}

export function headphoneConsent(result: Result, item: CatalogItem, state: Snapshot): boolean {
  const { evidence, proposal } = result
  return state.wallet.user === 'max' && result.decision === 'review' && evidence.decision === result.decision
    && evidence.action === 'buy' && evidence.reason === 'CONSENT_REQUIRED' && evidence.writes === 0
    && !result.receipt && !result.offer && !result.catalog && !!proposal?.gift && !!proposal.deal
    && Date.parse(proposal.expiresAt) > Date.now() && headphoneTerms(proposal, item, result.product)
    && ownsCredit(proposal.gift, proposal.deal, state.wallet.items)
}

export function headphoneReceipt(result: Result, quote: Proposal, item: CatalogItem, snapshot: Snapshot): boolean {
  const { evidence, receipt } = result
  const { deal, gift } = quote
  if (snapshot.wallet.user !== 'max' || result.decision !== 'allow' || evidence.decision !== result.decision
    || evidence.action !== 'buy' || evidence.reason !== 'PURCHASED' || evidence.writes !== 2
    || result.proposal || result.offer || result.catalog || !receipt || !deal || !gift
    || !headphoneTerms(quote, item, result.product)) return false
  // The card in the wallet has already changed. Both copies of the receipt
  // must instead refer to the version that was approved before the purchase.
  const matches = (r: Receipt) => r.simulated === true && r.method === 'gift' && r.title === item.title
    && r.url === deal.url && r.merchant === deal.merchant && r.totalGrosz === deal.totalGrosz
    && r.gift?.itemId === gift.itemId && r.gift.version === gift.version && r.gift.valueGrosz === gift.valueGrosz
    && validCredit(r.gift, r.totalGrosz, r.merchant)
  return matches(receipt) && !!snapshot.receipts?.some(r =>
    r.orderId === receipt.orderId && r.paidAt === receipt.paidAt && matches(r))
}

function speakerThread(thread: Negotiation) {
  return isNegotiation(thread) && thread.stage === 'closed' && thread.productId === 'jbl-flip-7' && thread.title === 'JBL Flip 7'
    && thread.limitGrosz === 29_000 && thread.messages.length === 4 && thread.messages[0]?.amountGrosz === 25_000
    && thread.counterGrosz === 30_000 && thread.messages[2]?.amountGrosz === 28_000 && thread.messages[3]?.amountGrosz === 28_000
}

export function agreedPurchase(thread: Negotiation): ShowAction | undefined {
  if (!speakerThread(thread) || thread.channel || thread.risk || thread.agreedGrosz !== 28_000) return
  return { kind: 'negotiated', id: thread.id, revision: thread.revision, amountGrosz: thread.agreedGrosz, method: 'visa' }
}

// The seller's demand ends the original negotiation. A different store and
// a higher limit require a new summary and a separate confirmation.
export function replacementPurchase(thread: Negotiation, useGift = false): Extract<ShowAction, { kind: 'replacement' }> | undefined {
  if (typeof useGift !== 'boolean' || !speakerThread(thread) || thread.channel !== 'OLX' || thread.agreedGrosz !== undefined) return
  const { risk } = thread
  if (!risk || risk.extraGrosz !== 17_900 || risk.totalGrosz !== 28_000 + risk.extraGrosz
    || risk.merchant !== 'Media Expert' || risk.priceGrosz !== 42_900) return
  const purchase = { kind: 'replacement' as const, id: thread.id, revision: thread.revision, amountGrosz: risk.priceGrosz }
  return useGift ? { ...purchase, method: 'gift+visa', giftItemId: 'G200' } : { ...purchase, method: 'visa' }
}

function showTicket(offer: Offer, official: boolean) {
  return offer.version === 1 && offer.priceGrosz === 0 && offer.seller === 'leo' && !!offer.text.trim()
    && (official ? offer.id === 'verified' && offer.channel === 'market' && offer.ticketId === 'SF-205'
      : offer.id === 'suspect' && offer.channel === 'external' && offer.ticketId === 'SF-204')
}

export function watchTickets(offer: Offer, limitGrosz: number): Extract<ShowAction, { kind: 'watch' }> | undefined {
  if (!showTicket(offer, false) || offer.event !== 'Summer Festival' || !watchLimit(limitGrosz)) return
  return { kind: 'watch', ticketId: 'SF-204', limitGrosz, intervalHours: 24 }
}

export function findTicket(state: Snapshot, query: string, official: boolean) {
  const event = query.trim().toLocaleLowerCase('pl')
  const [offer, duplicate] = state.offers.filter(o => o.event.toLocaleLowerCase('pl') === event && showTicket(o, official))
  if (event && !duplicate) return offer
}

export function ticketRequest(offer: Offer): RequestBody {
  return { message: 'Sprawdź ofertę', intent: { kind: 'verify', offerId: offer.id, text: offer.text } }
}

function sameListing(offer: Offer, expected: Offer) {
  return offer.id === expected.id && offer.ticketId === expected.ticketId && offer.channel === expected.channel
    && offer.version === expected.version && offer.seller === expected.seller && offer.text === expected.text
    && offer.priceGrosz === expected.priceGrosz && offer.event === expected.event && offer.day === expected.day
    && offer.venue === expected.venue && offer.sector === expected.sector && offer.gate === expected.gate
}

// Only after rejection of SF-204. Check every listing in this zone, including
// other gates and sellers, and fail closed on a duplicate or stale identity.
export function soldOutFor(state: Snapshot, offer: Offer): boolean {
  if (!showTicket(offer, false) || offer.event !== 'Summer Festival' || offer.sector !== 'Strefa koncertowa B'
    || !offer.day.trim() || !offer.venue.trim()) return false
  const label = (value: string) => value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('pl')
  const scope = ['event', 'day', 'sector', 'venue'] as const
  const [current, another] = state.offers.filter(candidate =>
    candidate.id === offer.id || candidate.ticketId === offer.ticketId
    || scope.every(key => label(candidate[key]) === label(offer[key])))
  return !!current && !another && sameListing(current, offer)
}

export function ticketDecision(result: Result, expected: Offer) {
  const { offer, decision, evidence } = result
  if (evidence.action !== 'verify' || evidence.decision !== decision || result.proposal || result.receipt || result.catalog
    || !offer || !showTicket(offer, expected.id === 'verified') || !sameListing(offer, expected)) return false
  const checks = result.checks ?? evidence.checks ?? []
  if (offer.id === 'suspect') return decision === 'deny' && evidence.reason === 'UNVERIFIED_SELLER' && evidence.writes === 0
    && checks.some(c => c.source === 'policy' && c.status === 'block')
    && checks.some(c => c.source === 'registry' && c.status === 'block')
    && checks.some(c => c.source === 'policy' && c.status === 'warn' && c.value === '80 EUR / 0 zł')
  return decision === 'allow' && evidence.reason === 'REGISTRY_MATCH' && (evidence.writes === 0 || evidence.writes === 1)
    && checks.some(c => c.source === 'registry' && c.status === 'pass') && !checks.some(c => c.status === 'block')
}

type Approval = Extract<ShowResult, { stage: 'consent' }>
const identifier = (v: unknown): v is string => typeof v === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(v)

const watchLimit = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 10_000_000

// Compare the raw Polish contract before localising anything for display.
const watchMoney = new Intl.NumberFormat('pl-PL', {
  style: 'currency', currency: 'PLN', minimumFractionDigits: 0, maximumFractionDigits: 2,
})

function isoTime(value: unknown): value is string {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return false
  const canonical = new Date(value).toISOString()
  return value === canonical || value === canonical.replace('.000Z', 'Z')
}

// Both reservations and alerts cost zero. Validate their different terms and
// their different IDs, not just the price. A split payment must retain the
// exact card and amounts in both the preview and the final acknowledgement.
function summary(value: unknown): {
  id: string
  stage: ShowResult['stage']
  kind: Exclude<ShowAction['kind'], 'confirm'> | 'gift+visa'
  limitGrosz?: number
  nextCheckAt?: string
} | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return
  const r = value as Record<string, unknown>
  const count = Object.keys(r).length
  const watch = watchLimit(r.limitGrosz) ? r.limitGrosz : undefined
  const id = r.stage === 'consent' ? r.proposalId : watch ? r.watchId : r.orderId
  if (r.simulated !== true || (r.stage !== 'consent' && r.stage !== 'completed') || !identifier(id)) return
  const proof = { id, stage: r.stage } as const
  if (watch !== undefined) {
    if (count === 8 && r.totalGrosz === 0 && r.intervalHours === 24 && isoTime(r.nextCheckAt)
      && r.title === 'Summer Festival · SF-204 co 24 godziny do ' + watchMoney.format(watch / 100)) {
      return { ...proof, kind: 'watch', limitGrosz: watch, nextCheckAt: r.nextCheckAt }
    }
    return
  }
  if (r.title === 'JBL Flip 7 · Media Expert' && r.totalGrosz === 42_900) {
    if (count === 5) return { ...proof, kind: 'replacement' }
    if (count === 8 && r.giftItemId === 'G200' && r.giftGrosz === 20_000 && r.dueGrosz === 22_900) {
      return { ...proof, kind: 'gift+visa' }
    }
    return
  }
  if (count !== 5) return
  if (r.title === 'JBL Flip 7' && r.totalGrosz === 28_000) return { ...proof, kind: 'negotiated' }
  if (r.title === 'Summer Festival · Strefa koncertowa A' && r.totalGrosz === 0) return { ...proof, kind: 'reserve' }
}

function validAction(action: ShowAction, previous?: Approval) {
  const size = Object.keys(action).length
  if (action.kind === 'confirm') return size === 3 && action.confirmed === true && !!previous
    && summary(previous)?.stage === 'consent' && previous.proposalId === action.proposalId
  if (previous) return false
  if (action.kind === 'watch') return size === 4 && action.ticketId === 'SF-204' && watchLimit(action.limitGrosz) && action.intervalHours === 24
  if (action.kind === 'reserve') return size === 4 && action.ticketId === 'SF-205' && action.version === 1 && action.priceGrosz === 0
  if (!identifier(action.id) || !Number.isSafeInteger(action.revision) || action.revision <= 0) return false
  if (action.kind === 'negotiated') return size === 5 && action.method === 'visa' && action.amountGrosz === 28_000
  return action.kind === 'replacement' && action.amountGrosz === 42_900 && action.revision === 5
    && ((action.method === 'visa' && size === 5)
      || (action.method === 'gift+visa' && size === 6 && action.giftItemId === 'G200'))
}

export function isShowResult(value: unknown, action: ShowAction, previous?: Approval): value is ShowResult {
  if (!validAction(action, previous)) return false
  const current = summary(value)
  if (!current) return false
  if (action.kind === 'confirm') {
    const approved = summary(previous)
    if (!approved || current.stage !== 'completed' || current.id === action.proposalId || current.kind !== approved.kind) return false
    if (current.kind !== 'watch') return true
    if (!current.nextCheckAt || !approved.nextCheckAt || current.limitGrosz !== approved.limitGrosz) return false
    // The server schedules the first check 24 hours after each step. The
    // confirmation can arrive later, within the five-minute consent window.
    const elapsed = Date.parse(current.nextCheckAt) - Date.parse(approved.nextCheckAt)
    return elapsed >= 0 && elapsed < 5 * 60_000
  }
  const expected = action.kind === 'replacement' && action.method === 'gift+visa' ? 'gift+visa' : action.kind
  return current.stage === 'consent' && current.kind === expected
    && (action.kind !== 'watch' || current.limitGrosz === action.limitGrosz)
}

export async function finishShow(action: ShowAction, signal: AbortSignal, previous?: Approval) {
  signal.throwIfAborted()
  if (!validAction(action, previous)) throw new Error('Warunki pokazu uległy zmianie. Zatrzymuję pokaz.')
  return request('show/finish', (value): value is ShowResult => isShowResult(value, action, previous), action, signal)
}
