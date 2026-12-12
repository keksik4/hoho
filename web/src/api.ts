import type { Evidence, Offer, Proposal, RequestBody, Result, Snapshot, Ticket } from '../../shared/contract.ts'

type Session = 'max' | 'ola'
type Check<T> = (value: unknown) => value is T

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object'
const string = (v: unknown): v is string => typeof v === 'string'
const person = (v: unknown) => v === 'max' || v === 'ola' || v === 'leo'
const amount = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const decision = (v: unknown) => v === 'allow' || v === 'review' || v === 'deny'
const list = <T>(v: unknown, check: Check<T>): v is T[] => Array.isArray(v) && v.every(check)

function isEvidence(v: unknown): v is Evidence {
  return record(v) && string(v.id) && string(v.time) && string(v.action)
    && decision(v.decision) && string(v.reason) && amount(v.writes)
}

function isTicket(v: unknown): v is Ticket {
  return record(v) && string(v.id) && string(v.event) && string(v.sector) && amount(v.version)
}

function isOffer(v: unknown): v is Offer {
  return record(v) && string(v.id) && string(v.ticketId) && amount(v.priceGrosz)
    && person(v.seller) && string(v.text)
}

export function isSnapshot(v: unknown): v is Snapshot {
  return record(v) && record(v.wallet) && person(v.wallet.user) && amount(v.wallet.balanceGrosz)
    && list(v.wallet.tickets, isTicket) && list(v.offers, isOffer) && list(v.events, isEvidence)
}

function isProposal(v: unknown): v is Proposal {
  if (!record(v) || !string(v.id) || !v.id || !string(v.summary) || !string(v.expiresAt)
    || !Number.isFinite(Date.parse(v.expiresAt)) || !record(v.intent)) return false
  const i = v.intent
  return (i.kind === 'buy' && string(i.offerId) && amount(i.limitGrosz))
    || (i.kind === 'transfer' && string(i.ticketId) && person(i.recipient))
}

export function isResult(v: unknown): v is Result {
  return record(v) && decision(v.decision) && string(v.explanation) && list(v.signals, string)
    && isEvidence(v.evidence) && (v.proposal === undefined || isProposal(v.proposal))
}

async function request<T>(path: string, validate: Check<T>, body?: object, signal?: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(45_000)
  let response: Response
  let data: unknown
  try {
    response = await fetch('/api/' + path, {
      method: body ? 'POST' : 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body && JSON.stringify(body),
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

export const api = {
  state: (signal?: AbortSignal) => request('state', isSnapshot, undefined, signal),
  reset: () => request('reset', isSnapshot, {}),
  session: (user: Session) => request('session', isSnapshot, { user }),
  agent: (body: RequestBody, signal?: AbortSignal) => request('agent', isResult, body, signal),
  confirm: (proposalId: string) => request('confirm', isResult, { proposalId }),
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
