import type { CatalogItem, CatalogOffer, CatalogSearch, Check, Deal, Evidence, Item, Offer, Product, Proposal, Receipt, RequestBody, Result, Snapshot } from '../../shared/shop.ts'
import type { WalletEntry } from '../../shared/wallet.ts'

type Session = 'max' | 'ola'
type Validator<T> = (value: unknown) => value is T

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object'
const string = (v: unknown): v is string => typeof v === 'string'
const person = (v: unknown) => v === 'max' || v === 'ola' || v === 'leo'
const amount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const decision = (v: unknown) => v === 'allow' || v === 'review' || v === 'deny'
const list = <T>(v: unknown, check: Validator<T>): v is T[] => Array.isArray(v) && v.every(check)

function isCheck(v: unknown): v is Check {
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
}

function isDeal(v: unknown): v is Deal {
  return record(v) && string(v.dealId) && string(v.merchant) && amount(v.baseGrosz)
    && amount(v.shippingGrosz) && amount(v.totalGrosz) && v.baseGrosz + v.shippingGrosz === v.totalGrosz
    && amount(v.deliveryDays) && v.deliveryDays > 0 && amount(v.version)
    && (v.url === undefined || validUrl(v.url))
    && (v.checkedAt === undefined || (string(v.checkedAt) && Number.isFinite(Date.parse(v.checkedAt))))
    && (v.fulfilment === undefined || v.fulfilment === 'shipping' || (v.fulfilment === 'pickup' && v.shippingGrosz === 0))
}

function isProduct(v: unknown): v is Product {
  return record(v) && string(v.id) && string(v.title) && list(v.deals, isDeal)
    && (v.referenceId === undefined || v.referenceId === v.id) && isDeal(v)
}

function validUrl(value: unknown) {
  if (!string(value) || !URL.canParse(value)) return false
  const url = new URL(value)
  return url.protocol === 'https:' && !url.username && !url.password
}

function isListing(v: unknown): v is CatalogOffer {
  return record(v) && string(v.store) && validUrl(v.url) && amount(v.priceGrosz) && v.priceGrosz > 0
    && (v.shippingGrosz === undefined || amount(v.shippingGrosz))
    && (v.imageUrl === undefined || validUrl(v.imageUrl))
    && (v.condition === undefined || v.condition === 'new' || v.condition === 'used' || v.condition === 'refurbished')
    && string(v.checkedAt) && Number.isFinite(Date.parse(v.checkedAt))
}

function isCatalogItem(v: unknown): v is CatalogItem {
  return record(v) && string(v.id) && string(v.title) && string(v.brand) && string(v.category)
    && list(v.features, string) && list(v.offers, isListing) && v.offers.length > 0
}

function isCatalog(v: unknown): v is CatalogSearch {
  return record(v) && amount(v.total) && list(v.items, isCatalogItem) && v.total >= v.items.length
    && (v.limitGrosz === undefined || amount(v.limitGrosz))
    && (v.sources === undefined || (Array.isArray(v.sources)
      && v.sources.every(source => record(source) && string(source.store) && amount(source.count))))
}

const isFundingMethod = (value: unknown) => value === 'blik' || value === 'visa' || value === 'mastercard'

function isWalletEntry(v: unknown): v is WalletEntry {
  return record(v) && v.simulated === true && string(v.id) && !!v.id.trim() && string(v.title)
    && string(v.time) && Number.isFinite(Date.parse(v.time)) && amount(v.amountGrosz) && v.amountGrosz > 0
    && amount(v.balanceGrosz) && ((v.kind === 'topup' && isFundingMethod(v.method))
      || (v.kind === 'redeem' && v.method === 'gift' && string(v.itemId) && !!v.itemId.trim()))
}

function isReceipt(v: unknown): v is Receipt {
  return record(v) && v.simulated === true && string(v.orderId) && !!v.orderId.trim() && string(v.merchant) && string(v.title)
    && amount(v.totalGrosz) && v.totalGrosz > 0 && amount(v.balanceGrosz) && string(v.paidAt) && Number.isFinite(Date.parse(v.paidAt))
    && (v.method === 'wallet' || v.method === 'card' || isFundingMethod(v.method))
}

function isOffer(v: unknown): v is Offer {
  return record(v) && string(v.id) && string(v.ticketId) && amount(v.priceGrosz)
    && person(v.seller) && string(v.text) && amount(v.version) && string(v.event)
    && string(v.day) && string(v.sector) && string(v.gate) && string(v.venue)
    && (v.channel === 'market' || v.channel === 'external')
}

export function isSnapshot(v: unknown): v is Snapshot {
  return record(v) && record(v.wallet) && (v.wallet.user === 'max' || v.wallet.user === 'ola')
    && amount(v.wallet.balanceGrosz) && list(v.wallet.items, isItem) && list(v.products, isProduct)
    && (v.approvedOfferIds === undefined || list(v.approvedOfferIds, string))
    && (v.receipts === undefined || list(v.receipts, isReceipt))
    && (v.walletHistory === undefined || list(v.walletHistory, isWalletEntry))
    && (v.catalogStores === undefined || list(v.catalogStores, string))
    && (v.catalogStats === undefined || (record(v.catalogStats) && amount(v.catalogStats.products)
      && amount(v.catalogStats.offers) && amount(v.catalogStats.stores)))
    && list(v.offers, isOffer) && list(v.events, isEvidence)
}

function isProposal(v: unknown): v is Proposal {
  if (!record(v) || !string(v.id) || !v.id || !string(v.summary) || !string(v.expiresAt)
    || !Number.isFinite(Date.parse(v.expiresAt)) || !record(v.intent)) return false
  const i = v.intent
  if (!amount(v.version)) return false
  return (i.kind === 'buy' && string(i.productId) && amount(i.limitGrosz) && amount(v.priceGrosz)
      && (i.maxDeliveryDays === undefined || (amount(i.maxDeliveryDays) && i.maxDeliveryDays > 0 && i.maxDeliveryDays <= 30))
      && isDeal(v.deal))
    || (i.kind === 'transfer' && string(i.itemId) && (i.recipient === 'max' || i.recipient === 'ola'))
}

export function isResult(v: unknown): v is Result {
  return record(v) && decision(v.decision) && string(v.explanation) && list(v.signals, string)
    && isEvidence(v.evidence) && v.decision === v.evidence.decision
    && (v.checks === undefined || list(v.checks, isCheck))
    && (v.product === undefined || isProduct(v.product))
    && (v.catalog === undefined || isCatalog(v.catalog))
    && (v.receipt === undefined || (v.decision === 'allow' && v.evidence.reason === 'PURCHASED' && isReceipt(v.receipt)))
    && (v.offer === undefined || isOffer(v.offer))
    && (v.highlights === undefined || list(v.highlights, isHighlight))
    && (v.proposal === undefined || (v.decision === 'review' && isProposal(v.proposal)))
}

function isHighlight(v: unknown): v is NonNullable<Result['highlights']>[number] {
  return record(v) && amount(v.start) && amount(v.end) && v.end > v.start && string(v.label)
}

async function request<T>(path: string, validate: Validator<T>, body?: object, signal?: AbortSignal): Promise<T> {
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

function forConfirmation(method: Receipt['method'] = 'wallet') {
  return (value: unknown): value is Result => isResult(value) && (!value.receipt || value.receipt.method === method)
}

function forCancellation(value: unknown): value is Result {
  return isResult(value) && !value.receipt
}

export const api = {
  state: (signal?: AbortSignal) => request('state', isSnapshot, undefined, signal),
  reset: () => request('reset', forAccount('max'), {}),
  session: (user: Session) => request('session', forAccount(user), { user }),
  agent: (body: RequestBody, signal?: AbortSignal) => request('agent', isResult, body, signal),
  confirm: (proposalId: string, method?: Receipt['method']) => request('confirm', forConfirmation(method),
    method && method !== 'wallet' ? { proposalId, method } : { proposalId }),
  cancel: (proposalId: string) => request('cancel', forCancellation, { proposalId }),
  market: (proposalId: string) => request('market', isSnapshot, { proposalId }),
}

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
