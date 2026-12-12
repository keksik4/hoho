import type { Check, Deal, Evidence, Item, Offer, Product, Proposal, RequestBody, Result, Snapshot } from '../../shared/shop.ts'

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
}

function isProduct(v: unknown): v is Product {
  return record(v) && string(v.id) && string(v.title) && list(v.deals, isDeal) && isDeal(v)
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

export const api = {
  state: (signal?: AbortSignal) => request('state', isSnapshot, undefined, signal),
  reset: () => request('reset', forAccount('max'), {}),
  session: (user: Session) => request('session', forAccount(user), { user }),
  agent: (body: RequestBody, signal?: AbortSignal) => request('agent', isResult, body, signal),
  confirm: (proposalId: string) => request('confirm', isResult, { proposalId }),
  cancel: (proposalId: string) => request('cancel', isResult, { proposalId }),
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
