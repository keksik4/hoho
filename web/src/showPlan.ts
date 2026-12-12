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
  if (!item || duplicate || (item.id !== headphoneModel && item.id !== guidedHeadphoneId)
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
export function replacementPurchase(thread: Negotiation): ShowAction | undefined {
  if (!speakerThread(thread) || thread.channel !== 'OLX' || thread.agreedGrosz !== undefined) return
  const { risk } = thread
  if (!risk || risk.extraGrosz !== 17_900 || risk.totalGrosz !== 28_000 + risk.extraGrosz
    || risk.merchant !== 'Media Expert' || risk.priceGrosz !== 42_900) return
  return { kind: 'replacement', id: thread.id, revision: thread.revision, amountGrosz: risk.priceGrosz, method: 'visa' }
}

function showTicket(offer: Offer, official: boolean) {
  return offer.version === 1 && offer.priceGrosz === 0 && offer.seller === 'leo' && !!offer.text.trim()
    && (official ? offer.id === 'verified' && offer.channel === 'market' && offer.ticketId === 'SF-205'
      : offer.id === 'suspect' && offer.channel === 'external' && offer.ticketId === 'SF-204')
}

export function findTicket(state: Snapshot, query: string, official: boolean) {
  const event = query.trim().toLocaleLowerCase('pl')
  const [offer, duplicate] = state.offers.filter(o => o.event.toLocaleLowerCase('pl') === event && showTicket(o, official))
  if (event && !duplicate) return offer
}

export function ticketRequest(offer: Offer): RequestBody {
  return { message: 'Sprawdź ofertę', intent: { kind: 'verify', offerId: offer.id, text: offer.text } }
}

export function ticketDecision(result: Result, expected: Offer) {
  const { offer, decision, evidence } = result
  if (evidence.action !== 'verify' || evidence.decision !== decision || result.proposal || result.receipt || result.catalog
    || !offer || !showTicket(offer, expected.id === 'verified') || offer.id !== expected.id
    || offer.ticketId !== expected.ticketId || offer.channel !== expected.channel || offer.version !== expected.version
    || offer.seller !== expected.seller || offer.text !== expected.text || offer.priceGrosz !== expected.priceGrosz
    || offer.event !== expected.event || offer.day !== expected.day || offer.venue !== expected.venue
    || offer.sector !== expected.sector || offer.gate !== expected.gate) return false
  const checks = result.checks ?? evidence.checks ?? []
  if (offer.id === 'suspect') return decision === 'deny' && evidence.reason === 'UNVERIFIED_SELLER' && evidence.writes === 0
    && checks.some(c => c.source === 'policy' && c.status === 'block')
  return decision === 'allow' && evidence.reason === 'REGISTRY_MATCH' && (evidence.writes === 0 || evidence.writes === 1)
    && checks.some(c => c.source === 'registry' && c.status === 'pass') && !checks.some(c => c.status === 'block')
}

type Approval = Extract<ShowResult, { stage: 'consent' }>
const identifier = (v: unknown) => typeof v === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(v)

function validSummary(value: unknown): value is ShowResult {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 5) return false
  const r = value as Partial<ShowResult>
  return r.simulated === true && (r.stage === 'consent' ? identifier(r.proposalId)
    : r.stage === 'completed' && identifier(r.orderId)) &&
    ((r.title === 'JBL Flip 7 · Media Expert' && r.totalGrosz === 42_900) ||
      (r.title === 'JBL Flip 7' && r.totalGrosz === 28_000) ||
      (r.title === 'Summer Festival · Strefa koncertowa A' && r.totalGrosz === 0))
}

function validAction(action: ShowAction, previous?: Approval) {
  const size = Object.keys(action).length
  if (action.kind === 'confirm') return size === 3 && action.confirmed === true && validSummary(previous)
    && previous.stage === 'consent' && previous.proposalId === action.proposalId
  if (previous) return false
  if (action.kind === 'reserve') return size === 4 && action.ticketId === 'SF-205' && action.version === 1 && action.priceGrosz === 0
  return ((action.kind === 'negotiated' && action.amountGrosz === 28_000) ||
    (action.kind === 'replacement' && action.amountGrosz === 42_900 && action.revision === 5))
    && size === 5 && identifier(action.id) && Number.isSafeInteger(action.revision)
    && action.revision > 0 && action.method === 'visa'
}

export function isShowResult(value: unknown, action: ShowAction, previous?: Approval): value is ShowResult {
  if (!validAction(action, previous) || !validSummary(value)) return false
  if (action.kind === 'confirm') return value.stage === 'completed' && value.orderId !== action.proposalId
    && previous?.title === value.title && previous.totalGrosz === value.totalGrosz
  return value.stage === 'consent' && value.totalGrosz === (action.kind === 'reserve' ? action.priceGrosz : action.kind === 'watch' ? 0 : action.amountGrosz)
}

export async function finishShow(action: ShowAction, signal: AbortSignal, previous?: Approval) {
  signal.throwIfAborted()
  if (!validAction(action, previous)) throw new Error('Warunki pokazu uległy zmianie. Zatrzymuję pokaz.')
  return request('show/finish', (value): value is ShowResult => isShowResult(value, action, previous), action, signal)
}
