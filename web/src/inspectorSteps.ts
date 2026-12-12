import type { CatalogItem, CatalogOffer, Deal, Result } from '../../shared/shop.ts'
import type { TraceStep } from '../../shared/trace.ts'
import { deliveryUnknown } from '../../shared/shipping.ts'
import { paymentNames } from './checkout.ts'
import { pln } from './logic.ts'
import { inspectorText } from './inspectorText.ts'

export type Step = Pick<TraceStep, 'label' | 'value' | 'status'> & { source?: TraceStep['source'] }
const priority = { active: 0, pass: 1, warn: 2, block: 3 }

// The session stream has no recipient IDs. With parallel requests only the
// selected recipient's own HTTP response can establish their timeline.
export function visibleTrace(entries: TraceStep[], activeRecipients?: number): TraceStep[] {
  if (activeRecipients === undefined) return entries
  return activeRecipients === 1 && entries[0]?.action === 'assist' ? entries : []
}

// Localise only at render time. Raw Polish labels still control filtering,
// redaction, payment deduplication and the guided show's state transitions.
export function displayStep(step: Step) {
  const { label, value, source } = step
  const sourceValue = label === 'Wariant' || label === 'Szukasz' || label === 'Odbiorca' || label === 'Zamówienie'
  return {
    ...step,
    label: source === 'store' ? label : inspectorText(label),
    value: sourceValue ? value : label.startsWith('Opinie · ')
      ? value.split(/(?<=\.) /u).map(inspectorText).join(' ')
      : inspectorText(value),
  }
}

function checksOf(result?: Result) {
  return result?.checks?.length ? result.checks : result?.evidence.checks ?? []
}

// Keep the evidence, without internal identifiers, revision numbers or card codes.
function readable({ label, value, status, source }: Step): Step {
  if (label === 'Podpis Ed25519') label = 'Podpis wystawcy'
  if (label === 'Oferta / wstęp') label = 'Cena w ofercie / wstęp'
  if (label === 'Wersja dokumentu') {
    label = 'Ważność dokumentu'
    value = value.replace(/^v\d+ · /, '')
  }
  if (label === 'Twoja karta' && status === 'pass') value = 'Potwierdzono dostęp'
  if (label === 'Twój dostęp' && status === 'pass') value = 'Poprzednia karta wygasła'
  if (label === 'Odbiorca') value = value.replace(/ · wersja \d+$/i, '')
  if (label === 'Zamówienie') value = value.split(' · ').slice(1).join(' · ')
  if (label === 'Symulacja promocji') value = value.replace(/ · .+ · /, ' · ')
  if (source === 'wallet' && value.startsWith('Zmienione wpisy')) value = ''
  if (label === 'Wpis na liście sprawdzonych') label = 'Dodano do sprawdzonych'
  if (label === 'Sesja') label = 'Dostęp do konta'
  return { label, value, status, source }
}

export function securityChecks(result: Result): Step[] {
  return checksOf(result)
    .filter(c => c.label !== 'Operacja' && (c.status === 'block' || c.source === 'policy'
      || /^(Podpis |Wersja dokumentu|Uprawnienia|Twoja karta|Twój dostęp|Na karcie|Odbiorca|Wartość|Karty podarunkowe|Potwierdzenie |Wiadomość|Sygnały ryzyka|Dostawa)/.test(c.label)))
    .map(readable)
    .sort((a, b) => priority[b.status] - priority[a.status])
}

export function protection(result: Result): Step {
  const { reason, action, writes } = result.evidence
  const transfer = result.proposal?.intent.kind === 'transfer' || action === 'transfer'
  const status = result.decision === 'allow' ? 'pass' : result.decision === 'deny' ? 'block' : 'warn'
  const unchanged = writes === 0 ? 'Karty i zamówienia bez zmian.' : ''
  switch (reason) {
    case 'CATALOG_MATCH': return { status: 'pass', label: 'Tylko wyszukiwanie', value: unchanged }
    case 'NO_MATCH': return { status: 'warn', label: 'Brak dopasowań', value: unchanged }
    case 'REFERENCES_FOUND': return { status: 'warn', label: 'Tylko podgląd', value: 'Zakup poza aplikacją.' }
    case 'CONSENT_REQUIRED': return { status: 'warn', label: 'Decyzja należy do Ciebie',
      value: transfer ? 'Przekazanie wymaga Twojej zgody.' : 'Zakup wymaga Twojej zgody.' }
    case 'PURCHASED': return { status, label: 'Zakup w symulacji', value: '' }
    case 'TRANSFERRED': return { status, label: 'Karta przekazana', value: '' }
    case 'CANCELLED': return { status: 'warn', label: 'Anulowano', value: unchanged }
    case 'REGISTRY_MATCH': return { status, label: 'Wejściówka potwierdzona', value: 'Sprawdzenie nie przenosi prawa do wejścia.' }
    case 'UNVERIFIED_SELLER': return { status, label: 'Oferta odrzucona', value: 'Nie potwierdzono prawa do wejścia.' }
    case 'TERMS_CHANGED': return { status, label: 'Zmiana warunków', value: result.explanation }
    case 'OVER_BUDGET': return { status, label: 'Cena przekracza limit', value: unchanged }
    default: return { status, label: status === 'block' ? 'Zatrzymano' : status === 'warn' ? 'Sprawdź szczegóły' : 'Potwierdzono',
      value: result.explanation }
  }
}

// A displayed receipt is evidence of a simulated payment. A proposal is not.
function payment(result?: Result): Step | undefined {
  const receipt = result?.receipt
  if (result?.evidence.reason !== 'PURCHASED' || !receipt?.simulated) return
  const { gift, method } = receipt
  const value = paymentNames[method] + ' · ' + pln(gift?.dueGrosz && method !== 'gift' ? gift.dueGrosz : receipt.totalGrosz)
  return { label: 'Płatność w symulacji', source: 'wallet', status: 'pass',
    value: gift && method !== 'gift' ? 'Karta ' + pln(gift.appliedGrosz) + ' + ' + value : value }
}

// Replay only the current run. Never splice in a previous search or infer
// a missing event from how long a request has been running.
export function traceSteps(entries: TraceStep[], result?: Result): Step[] {
  const items = entries.map(readable)
  const last = entries.at(-1)
  if (last?.phase === 'finish' && last.source === 'wallet' && last.status === 'pass' && last.action === 'confirm') {
    const paid = payment(result)
    if (paid && !items.some(s => s.label.startsWith('Płatność'))) items[items.length - 1] = paid
  }
  return items
}

export function responseSteps(result: Result): Step[] {
  const items = checksOf(result).map(readable)
  const paid = payment(result)
  if (paid && !items.some(s => s.label.startsWith('Płatność'))) items.push(paid)
  if (result.catalog) items.push({ label: result.catalog.total ? 'Znaleziono produkty' : 'Brak dopasowań',
    value: result.catalog.total ? 'Wyniki · ' + result.catalog.total : '', status: result.catalog.total ? 'pass' : 'warn' })
  if (!items.length) items.push(protection(result))
  return items
}

// Playback can trail reality. A superseded spinner must stop immediately,
// even while its successor is still waiting to be revealed.
export function settleSteps(steps: Step[], complete: boolean, failed = false): Step[] {
  return steps.map((step, index) => {
    if (step.status !== 'active') return step
    const next = steps[index + 1]
    if (!next && !complete && !failed) return step
    if (failed || next?.status === 'block') return { ...step, status: 'block' }
    if (!next || next.status === 'warn') return { ...step, status: 'warn' }
    return { ...step, status: 'pass' }
  })
}

// No guessed links, cross-product photos or invented shipping for unknown fulfilment.
function listing(d: Deal): CatalogOffer[] {
  if (!d.checkedAt || !d.url || d.safety?.status === 'blocked') return []
  return [{ store: d.merchant, priceGrosz: d.baseGrosz, url: d.url, checkedAt: d.checkedAt,
    imageUrl: d.imageUrl, rating: d.rating, safety: d.safety,
    ...(!deliveryUnknown(d) && { shippingGrosz: d.shippingGrosz }) }]
}

export function previewItem(result?: Result, focus?: CatalogItem): CatalogItem | undefined {
  const { product, proposal, receipt, catalog } = result ?? {}
  if (catalog && !product) return catalog.items.find(item => item.id === focus?.id) ?? catalog.items[0]
  if (!product) return focus
  // The quote can have more current offers than the original search,
  // including for a web listing discovered during this run.
  const picked = proposal?.deal?.dealId
  const deals = receipt ? product.deals.filter(d => d.merchant === receipt.merchant &&
    d.url === receipt.url && d.totalGrosz === receipt.totalGrosz).slice(0, 1)
    : product.deals.toSorted((a, b) => Number(b.dealId === picked) - Number(a.dealId === picked))
  const offers = deals.flatMap(listing)
  if (!offers.length) return
  const original = focus?.id === product.id && focus.title === product.title ? focus : undefined
  return { ...(original ?? { category: product.id.startsWith('web-') ? 'web' : '', brand: '', features: [] }),
    id: product.id, title: product.title, offers }
}
