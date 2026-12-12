import { trackMode } from './analysisMode.ts'
import { christmasRequest } from '../../shared/holiday.ts'
import { isRecipient } from '../../shared/recipients.ts'
import { simulatedTotal } from '../../shared/shipping.ts'
import type {
  CatalogItem, CatalogOffer, CatalogSearch, Check, Deal, Evidence, Item, Offer, Product, Proposal, Rating,
  Receipt, Reference, RequestBody, Result, Snapshot,
} from '../../shared/shop.ts'
import { externalMethod, giftCredit, validCredit } from './checkout.ts'
import type { CheckoutMethod, ChristmasPlan } from './checkout.ts'
import type { NegotiationAction } from '../../shared/negotiation.ts'
import { isNegotiation } from './negotiationState.ts'
import { isControlAd, isOfferSafety } from '../../shared/safety.ts'

type Session = 'max' | 'ola'
type Validator<T> = (value: unknown) => value is T

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object'
const string = (v: unknown): v is string => typeof v === 'string'
const text = (v: unknown): v is string => string(v) && !!v.trim()
const person = (v: unknown) => v === 'max' || v === 'ola' || v === 'leo'
const amount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const decision = (v: unknown) => v === 'allow' || v === 'review' || v === 'deny'
const list = <T>(v: unknown, check: Validator<T>): v is T[] => Array.isArray(v) && v.every(check)

export function isCheck(v: unknown): v is Check {
  return record(v) && string(v.label) && string(v.value)
    && (v.status === 'pass' || v.status === 'warn' || v.status === 'block')
    && (v.source === 'registry' || v.source === 'policy' || v.source === 'model')
}

function isEvidence(v: unknown): v is Evidence {
  return record(v) && string(v.id) && string(v.time) && string(v.action)
    && decision(v.decision) && string(v.reason) && amount(v.writes)
    && (v.checks === undefined || list(v.checks, isCheck))
}

function isItem(v: unknown): v is Item {
  return record(v) && string(v.id) && (v.kind === 'gift' || v.kind === 'order')
    && string(v.title) && amount(v.valueGrosz) && amount(v.version)
    && (v.merchant === undefined || (string(v.merchant) && !!v.merchant.trim()))
    && (v.giftPlan === undefined || (v.kind === 'gift' && isChristmasPlan(v.giftPlan) && v.giftPlan.itemId === v.id && v.giftPlan.merchant === v.merchant && v.giftPlan.valueGrosz === v.valueGrosz))
}

function validCoupon(v: unknown, net?: number) {
  return v === undefined || (record(v) && v.simulated === true && string(v.code) && /^[A-Z0-9]{3,18}$/.test(v.code) &&
    amount(v.discountGrosz) && v.discountGrosz > 0 && amount(v.originalGrosz) && v.originalGrosz > v.discountGrosz &&
    (net === undefined || net === v.originalGrosz - v.discountGrosz))
}

function isDeal(v: unknown): v is Deal {
  return record(v) && string(v.dealId) && string(v.merchant) && !!v.merchant.trim() && amount(v.baseGrosz)
    && validCoupon(v.coupon, v.baseGrosz)
    && amount(v.shippingGrosz) && amount(v.totalGrosz) && v.baseGrosz + v.shippingGrosz === v.totalGrosz
    && amount(v.deliveryDays) && v.deliveryDays > 0 && amount(v.version)
    && (v.url === undefined || validUrl(v.url))
    && (v.safety === undefined || (isOfferSafety(v.safety) && v.safety.status !== 'blocked'))
    && (v.imageUrl === undefined || validUrl(v.imageUrl))
    && (v.rating === undefined || validRating(v.rating))
    && (v.checkedAt === undefined || validDate(v.checkedAt))
    && (v.fulfilment === undefined || v.fulfilment === 'shipping'
      || ((v.fulfilment === 'unknown' || v.fulfilment === 'pickup') && v.shippingGrosz === 0))
}

function isProduct(v: unknown): v is Product {
  return record(v) && string(v.id) && string(v.title) && list(v.deals, isDeal)
    && (v.referenceId === undefined || v.referenceId === v.id) && isDeal(v)
}

function validUrl(value: unknown) {
  // URL accepts implicit slashes and strips tabs. Require the actual public link before parsing.
  if (!string(value) || !/^https:\/\/[^/?#@]+(?:[/?#]|$)/i.test(value)
    || /[\\\s\u0000-\u001f\u007f]/.test(value) || !URL.canParse(value)) return false
  const url = new URL(value)
  return url.protocol === 'https:' && !url.username && !url.password && !url.port
    && /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*$/i.test(url.hostname)
    && !/\.(?:localhost|local|internal)$/.test(url.hostname)
}

function validComments(v: unknown) {
  return Array.isArray(v) && v.length <= 4 && v.every(comment => text(comment) && comment.length <= 200)
}

function validRating(v: unknown): v is Rating {
  if (!record(v) || typeof v.score !== 'number' || !Number.isFinite(v.score)
    || v.score <= 0 || v.score > 5 || !amount(v.count) || v.count === 0) return false
  const { insights } = v
  return insights === undefined || (record(insights) && amount(insights.sampleSize)
    && insights.sampleSize > 0 && insights.sampleSize <= v.count
    && validComments(insights.pros) && validComments(insights.cons))
}

const isDay = (v: unknown): v is string => string(v) && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v))
  && new Date(v).toISOString().slice(0, 10) === v

function validDate(v: unknown) {
  if (!string(v) || !isDay(v.slice(0, 10))) return false
  // Observations are either calendar dates or ISO timestamps with a known time zone.
  return v.length === 10 || (/^T(?:[01]\d|2[0-3]):\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(v.slice(10))
    && Number.isFinite(Date.parse(v)))
}

function isChristmasPlan(v: unknown): v is ChristmasPlan {
  return record(v) && v.simulated === true && v.recipient === 'ola'
    && [v.productId, v.title, v.merchant, v.code, v.itemId].every(value => string(value) && !!value.trim())
    && validUrl(v.url) && (v.imageUrl === undefined || validUrl(v.imageUrl))
    && isDay(v.giftDate) && isDay(v.promotionDate) && v.giftDate < v.promotionDate
    && amount(v.priceGrosz) && v.priceGrosz > 0 && amount(v.shippingGrosz)
    && amount(v.dueTodayGrosz) && v.priceGrosz + v.shippingGrosz === v.dueTodayGrosz
    && amount(v.discountPercent) && v.discountPercent > 0 && v.discountPercent <= 100
    && amount(v.savingGrosz) && v.savingGrosz > 0 && v.savingGrosz <= v.priceGrosz
    && v.savingGrosz === Math.round(v.priceGrosz * v.discountPercent / 100)
    && amount(v.futureGrosz) && v.dueTodayGrosz - v.savingGrosz === v.futureGrosz
    && amount(v.valueGrosz) && amount(v.remainingGrosz) && v.valueGrosz - v.futureGrosz === v.remainingGrosz
}

function validSource(v: Record<string, unknown>) {
  return text(v.store) && validUrl(v.url) && validDate(v.checkedAt)
    && (v.imageUrl === undefined || validUrl(v.imageUrl))
}

// A read-only reference cannot carry a product or checkout identifier.
const referenceKeys = new Set<string>([
  'kind', 'title', 'store', 'url', 'checkedAt', 'priceGrosz', 'imageUrl',
] satisfies (keyof Reference)[])
function isReference(v: unknown): v is Reference {
  return record(v) && v.kind === 'reference' && text(v.title) && validSource(v)
    && (v.priceGrosz === undefined || (amount(v.priceGrosz) && v.priceGrosz > 0))
    && Object.keys(v).every(key => referenceKeys.has(key))
}

function isListing(v: unknown): v is CatalogOffer {
  return record(v) && validSource(v) && amount(v.priceGrosz) && v.priceGrosz > 0
    && validCoupon(v.coupon) && (v.coupon === undefined || (record(v.coupon) && v.coupon.originalGrosz === v.priceGrosz))
    && (v.safety === undefined || (isOfferSafety(v.safety) && v.safety.status !== 'blocked'))
    && (v.shippingGrosz === undefined || amount(v.shippingGrosz))
    && (v.rating === undefined || validRating(v.rating))
    && (v.condition === undefined || v.condition === 'new' || v.condition === 'used' || v.condition === 'refurbished')
}

function validSuggestion(v: unknown, offers: CatalogOffer[]) {
  if (!record(v) || !string(v.reason) || !v.reason.trim()) return false
  // The inspiration request supports one recipient and up to seven additional profiles.
  if (v.personIndex !== undefined && (!amount(v.personIndex) || v.personIndex >= 8)) return false
  return v.gift === undefined || offers.some(offer =>
    validCredit(v.gift, simulatedTotal(offer), offer.store))
}

function isCatalogItem(v: unknown): v is CatalogItem {
  return record(v) && string(v.id) && string(v.title) && string(v.brand) && string(v.category)
    && list(v.features, string) && list(v.offers, isListing) && v.offers.length > 0
    && (v.controlAd === undefined || isControlAd(v.controlAd, { id: v.id, title: v.title }))
    && (v.suggestion === undefined || validSuggestion(v.suggestion, v.offers))
}

function isCatalog(v: unknown): v is CatalogSearch {
  return record(v) && amount(v.total) && list(v.items, isCatalogItem) && v.total >= v.items.length
    && (v.ideas === undefined || typeof v.ideas === 'boolean')
    && (v.limitGrosz === undefined || amount(v.limitGrosz))
    && (v.maxDeliveryDays === undefined || (amount(v.maxDeliveryDays) && v.maxDeliveryDays > 0 && v.maxDeliveryDays <= 30))
    && (v.sources === undefined || (Array.isArray(v.sources)
      && v.sources.every(source => record(source) && text(source.store) && amount(source.count))
      && new Set(v.sources.map(source => source.store.trim())).size === v.sources.length))
}

function isReceipt(v: unknown): v is Receipt {
  return record(v) && v.simulated === true && string(v.orderId) && !!v.orderId.trim() && string(v.merchant) && string(v.title)
    && validCoupon(v.coupon)
    && amount(v.totalGrosz) && v.totalGrosz > 0 && validDate(v.paidAt)
    && (v.url === undefined || validUrl(v.url))
    && (v.gift === undefined ? externalMethod(v.method) : validCredit(v.gift, v.totalGrosz, v.merchant)
      && (v.gift.dueGrosz === 0 ? v.method === 'gift' : externalMethod(v.method)))
}

function isOffer(v: unknown): v is Offer {
  return record(v) && string(v.id) && string(v.ticketId) && amount(v.priceGrosz)
    && person(v.seller) && string(v.text) && amount(v.version) && string(v.event)
    && string(v.day) && string(v.sector) && string(v.gate) && string(v.venue)
    && (v.channel === 'market' || v.channel === 'external')
}

export function isSnapshot(v: unknown): v is Snapshot {
  return record(v) && record(v.wallet) && (v.wallet.user === 'max' || v.wallet.user === 'ola')
    && list(v.wallet.items, isItem) && v.wallet.items.every(item => !item.giftPlan || item.giftPlan.recipient === (v.wallet as Snapshot['wallet']).user)
    && list(v.products, isProduct)
    && (v.approvedOfferIds === undefined || list(v.approvedOfferIds, string))
    && (v.receipts === undefined || list(v.receipts, isReceipt))
    && (v.catalogStores === undefined || list(v.catalogStores, text))
    && (v.catalogStats === undefined || (record(v.catalogStats) && amount(v.catalogStats.products)
      && amount(v.catalogStats.offers) && amount(v.catalogStats.stores)))
    && list(v.offers, isOffer) && list(v.events, isEvidence)
}

function isProposal(v: unknown): v is Proposal {
  if (!record(v) || !string(v.id) || !v.id || !string(v.summary) || !string(v.expiresAt)
    || !validDate(v.expiresAt) || !record(v.intent)) return false
  const i = v.intent
  if (!amount(v.version)) return false
  return (i.kind === 'buy' && string(i.productId) && amount(i.limitGrosz) && amount(v.priceGrosz)
      && (i.maxDeliveryDays === undefined || (amount(i.maxDeliveryDays) && i.maxDeliveryDays > 0 && i.maxDeliveryDays <= 30))
      && isDeal(v.deal) && (v.gift === undefined || validCredit(v.gift, v.deal.totalGrosz, v.deal.merchant)))
    || (i.kind === 'transfer' && v.gift === undefined && string(i.itemId) && isRecipient(i.recipient))
}

function validPlanContext(plan: unknown, proposal: unknown, evidence: Evidence) {
  if (plan === undefined) return !isProposal(proposal) || proposal.intent.kind !== 'transfer' || !proposal.intent.giftProductId
  if (!isChristmasPlan(plan) || evidence.decision === 'deny') return false
  if (proposal === undefined) return evidence.action === 'assist' || evidence.reason === 'TRANSFERRED'
  if (!isProposal(proposal) || proposal.intent.kind !== 'transfer') return false
  const { itemId, recipient, giftProductId } = proposal.intent
  return itemId === plan.itemId && recipient === plan.recipient && giftProductId === plan.productId
}

export function isResult(v: unknown): v is Result {
  return record(v) && decision(v.decision) && string(v.explanation) && list(v.signals, string)
    && isEvidence(v.evidence) && v.decision === v.evidence.decision
    && (v.checks === undefined || list(v.checks, isCheck))
    && (v.product === undefined || isProduct(v.product))
    && (v.catalog === undefined || isCatalog(v.catalog))
    && (v.references === undefined || list(v.references, isReference))
    && validPlanContext(v.giftPlan, v.proposal, v.evidence)
    && (v.receipt === undefined || (v.decision === 'allow' && v.evidence.reason === 'PURCHASED' && isReceipt(v.receipt)))
    && (v.offer === undefined || isOffer(v.offer))
    && (v.highlights === undefined || list(v.highlights, isHighlight))
    && (v.proposal === undefined || (v.decision === 'review' && isProposal(v.proposal)))
}

function isHighlight(v: unknown): v is NonNullable<Result['highlights']>[number] {
  return record(v) && amount(v.start) && amount(v.end) && v.end > v.start && string(v.label)
}

export async function request<T>(path: string, validate: Validator<T>, body?: object, signal?: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(45_000)
  let response: Response
  let data: unknown
  try {
    response = await fetch('/api/' + path, {
      method: body ? 'POST' : 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
    if (!path.startsWith('show/') && response.ok) trackMode(response.headers)
    data = await response.json()
  } catch {
    if (timeout.aborted) throw new Error('Serwer nie odpowiedział na czas.')
    throw new Error('Brak połączenia z serwerem. Sprawdź, czy działa lokalne API.')
  }
  if (record(data) && string(data.error)) throw new Error(data.error)
  if (!response.ok || !validate(data)) throw new Error('Serwer zwrócił niepełne dane. Odśwież widok.')
  return data
}

function forAccount(user: Session) {
  return (value: unknown): value is Snapshot => isSnapshot(value) && value.wallet.user === user
}

function forRequest({ intent, message }: RequestBody): Validator<Result> {
  if (intent.kind !== 'assist') return isResult
  const plan = message === christmasRequest && intent.occasion === 'christmas'
  if (!intent.inspiration) return (value: unknown): value is Result => isResult(value) && (!value.giftPlan || plan)
  const people = 1 + (intent.inspiration.others?.length ?? 0)
  return (value: unknown): value is Result => isResult(value) && !value.giftPlan && (!value.catalog || value.catalog.items.every(item => {
    const index = item.suggestion?.personIndex
    return index === undefined || index < people
  }))
}

function forConfirmation(method?: CheckoutMethod, giftItemId?: string) {
  return (value: unknown): value is Result => {
    if (!isResult(value) || value.proposal) return false
    if (!value.receipt) return value.evidence.reason !== 'PURCHASED' && (!method || value.evidence.reason !== 'TRANSFERRED')
    return value.receipt.method === method && giftCredit(value.receipt)?.itemId === giftItemId
  }
}

function forCancellation(value: unknown): value is Result {
  return isResult(value) && !value.receipt
}

// Each client closes over one fixed API namespace. A presentation cannot redirect
// ordinary requests, including those already in progress in another tab.
function createClient(prefix: '' | 'show/') {
  return {
    negotiate: (input: NegotiationAction, signal?: AbortSignal) => request(prefix + 'negotiation', isNegotiation, input, signal),
    state: (signal?: AbortSignal) => request(prefix + 'state', isSnapshot, undefined, signal),
    reset: (signal?: AbortSignal) => request(prefix + 'reset', forAccount('max'), {}, signal),
    session: (user: Session) => request(prefix + 'session', forAccount(user), { user }),
    agent: (body: RequestBody, signal?: AbortSignal) => request(prefix + 'agent', forRequest(body), body, signal),
    confirm: (proposalId: string, method?: CheckoutMethod, giftItemId?: string) => request(prefix + 'confirm', forConfirmation(method, giftItemId),
      { proposalId, ...(method ? { method } : {}), ...(giftItemId ? { giftItemId } : {}) }),
    cancel: (proposalId: string) => request(prefix + 'cancel', forCancellation, { proposalId }),
    market: (proposalId: string) => request(prefix + 'market', isSnapshot, { proposalId }),
  }
}

export const api = createClient('')
export const showApi = createClient('show/')

export function describeError(error: unknown) {
  return error instanceof Error ? error.message : 'Nie udało się wykonać operacji.'
}

// Only the request for the current text and account may update the view.
// The second check also protects against callers that ignore AbortSignal.
export function latestRequest() {
  let active: AbortController | undefined
  function cancel() {
    active?.abort()
    active = undefined
  }
  function begin() {
    cancel()
    const controller = new AbortController()
    active = controller
    return { signal: controller.signal, current: () => controller === active }
  }
  return { cancel, begin }
}
