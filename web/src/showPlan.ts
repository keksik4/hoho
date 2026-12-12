import type { Negotiation } from '../../shared/negotiation.ts'
import type { ShowAction, ShowResult } from '../../shared/show.ts'
import type { CatalogItem, Deal, Offer, Product, Proposal, Receipt, RequestBody, Result, Snapshot } from '../../shared/shop.ts'
import { deliveryUnknown } from '../../shared/shipping.ts'
import { request } from './api.ts'
import { ownsCredit, validCredit } from './checkout.ts'
import type { Stop } from './logic.ts'
import { isNegotiation } from './negotiationState.ts'
import { exampleRequest, guidedHeadphoneId, guidedHeadphoneQuote } from './presentation.ts'

export const speakerRequest: RequestBody = {
  message: 'Znajdź głośnik JBL Flip 7 i porównaj ceny.',
  intent: { kind: 'assist' },
}

export function searchRequest(story: Stop, state: Snapshot) {
  return story === 'transfer' ? speakerRequest : exampleRequest(story, state)
}

export function showItem(story: Stop, answer: Result | undefined) {
  if (story === 'verify' || answer?.evidence.action !== 'assist' || answer.evidence.reason !== 'CATALOG_MATCH'
    || answer.decision !== 'review' || answer.evidence.decision !== answer.decision || answer.evidence.writes !== 0
    || answer.proposal || answer.receipt || answer.offer || answer.giftPlan || !answer.catalog) return
  const [item, duplicate] = answer.catalog.items.filter(x => x.id === (story === 'buy' ? guidedHeadphoneId : 'jbl-flip-7'))
  if (!item || duplicate || item.brand !== 'JBL' || !item.offers.length
    || item.offers.some(o => o.safety?.status === 'blocked' || o.condition !== 'new')) return
  if (story === 'buy') return guidedHeadphoneQuote(answer.catalog) ? item : undefined
  return item.title === 'JBL Flip 7' && item.category === 'speaker' ? item : undefined
}

// The listing, checkout and receipt must all describe the single selected
// store, including the split between the item and its delivery.
function headphoneTerms(quote: Proposal, item: CatalogItem, product?: Product) {
  const { intent, deal, gift } = quote
  const [offer] = item.offers
  if (intent.kind !== 'buy' || intent.productId !== guidedHeadphoneId || intent.maxDeliveryDays !== undefined
    || !deal || !offer || offer.shippingGrosz === undefined || offer.safety?.status === 'blocked'
    || !product || product.id !== item.id || product.referenceId !== item.id || product.title !== item.title
    || product.deals.length !== 1 || !product.deals[0]) return false
  const request = guidedHeadphoneQuote({ total: 1, items: [item], limitGrosz: intent.limitGrosz })
  if (request?.intent.kind !== 'buy' || request.intent.limitGrosz !== intent.limitGrosz) return false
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

export function agreedPurchase(thread: Negotiation): ShowAction | undefined {
  if (!isNegotiation(thread) || thread.stage !== 'closed' || thread.productId !== 'jbl-flip-7' || thread.title !== 'JBL Flip 7'
    || thread.agreedGrosz !== 28_000 || thread.limitGrosz !== 29_000
    || thread.messages.length !== 4 || thread.messages[0]?.amountGrosz !== 25_000 || thread.counterGrosz !== 30_000) return
  return { kind: 'negotiated', id: thread.id, revision: thread.revision, amountGrosz: thread.agreedGrosz, method: 'visa' }
}

export function findTicket(state: Snapshot, query: string, official: boolean) {
  return state.offers.find(o => o.event.toLocaleLowerCase('pl') === query.trim().toLocaleLowerCase('pl') &&
    (official ? o.id === 'verified' && o.channel === 'market' && o.ticketId === 'SF-205' && o.version === 1 && o.priceGrosz === 0
      : o.id === 'suspect' && o.channel === 'external' && o.ticketId === 'SF-204'))
}

export function ticketRequest(offer: Offer): RequestBody {
  return { message: 'Sprawdź ofertę', intent: { kind: 'verify', offerId: offer.id, text: offer.text } }
}

export function ticketDecision(result: Result, expected: Offer) {
  const { offer, decision, evidence } = result
  if (evidence.action !== 'verify' || offer?.id !== expected.id || offer.ticketId !== expected.ticketId ||
      offer.event !== expected.event || offer.channel !== expected.channel || offer.version !== expected.version ||
      offer.text !== expected.text || offer.priceGrosz !== expected.priceGrosz || result.proposal || result.receipt) return false
  if (offer.id === 'suspect') return decision === 'deny' && evidence.reason === 'UNVERIFIED_SELLER' && evidence.writes === 0
  return offer.id === 'verified' && decision === 'allow' && evidence.reason === 'REGISTRY_MATCH'
    && offer.channel === 'market' && offer.ticketId === 'SF-205' && offer.priceGrosz === 0 && offer.version === 1
}

type Approval = Extract<ShowResult, { stage: 'consent' }>
const label = (v: unknown) => typeof v === 'string' && v.trim().length > 0 && v.length <= 280

export function isShowResult(value: unknown, action: ShowAction, previous?: Approval): value is ShowResult {
  if (!value || typeof value !== 'object') return false
  const r = value as Partial<ShowResult>
  if (r.simulated !== true || !label(r.title)) return false
  if (action.kind === 'confirm') return !!previous && previous.proposalId === action.proposalId
    && previous.title === r.title && previous.totalGrosz === r.totalGrosz && previous.simulated === true
    && r.stage === 'completed' && label(r.orderId)
  return r.stage === 'consent' && label(r.proposalId)
    && (action.kind === 'negotiated' ? action.amountGrosz === 28_000 && r.totalGrosz === action.amountGrosz
      : action.kind === 'replacement' ? action.amountGrosz === 42_900 && r.totalGrosz === action.amountGrosz
        && r.title === 'JBL Flip 7 · Media Expert'
        : action.priceGrosz === 0 && r.totalGrosz === 0)
}

export function finishShow(action: ShowAction, signal: AbortSignal, previous?: Approval) {
  return request('show/finish', (value): value is ShowResult => isShowResult(value, action, previous), action, signal)
}
