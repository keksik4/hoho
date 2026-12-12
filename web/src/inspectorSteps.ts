import type { Check, Result } from '../../shared/shop.ts'
import type { TraceStep } from '../../shared/trace.ts'

export type Step = Pick<TraceStep, 'label' | 'value' | 'status'>
const priority = { active: 0, pass: 1, warn: 2, block: 3 }

function checksOf(result?: Result) {
  return result?.checks?.length ? result.checks : result?.evidence.checks ?? []
}

// Keep the evidence, without internal identifiers, revision numbers or card codes.
function readable({ label, value, status }: Check): Step {
  if (label === 'Podpis Ed25519') label = 'Podpis wystawcy'
  if (label === 'Oferta / wstęp') label = 'Cena w ofercie / wstęp'
  if (label === 'Wersja dokumentu') {
    label = 'Ważność dokumentu'
    value = value.replace(/^v\d+ · /, '')
  }
  if (label === 'Twoja karta' && status === 'pass') value = 'Potwierdzono dostęp'
  if (label === 'Twój dostęp' && status === 'pass') value = 'Poprzednia karta wygasła'
  if (label === 'Odbiorca') value = value.replace(/ · wersja \d+$/i, '')
  if (label === 'Zamówienie') value = value.replace(/^.+? · /, '')
  return { label, value, status }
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
    case 'UNVERIFIED_SELLER': return { status, label: 'Nie kupuj tej wejściówki', value: 'Nie potwierdzono prawa do wejścia.' }
    case 'TERMS_CHANGED': return { status, label: 'Zmiana warunków', value: result.explanation }
    case 'OVER_BUDGET': return { status, label: 'Cena przekracza limit', value: unchanged }
    default: return { status, label: status === 'block' ? 'Zatrzymano' : status === 'warn' ? 'Sprawdź szczegóły' : 'Potwierdzono',
      value: result.explanation }
  }
}

// The right column follows the original order. Fold adjacent checks of the
// same kind into one step. The left column keeps their individual outcomes.
function stage({ label, value, status }: Step): Step {
  if (/^(Podpis |Wersja dokumentu|Uprawnienia|Źródło|Wejściówka)/.test(label)) label = 'Sprawdzenie dokumentu'
  else if (/^(Oceny · |Opinie · )/.test(label)) label = 'Porównanie opinii'
  else if (label.startsWith('Karta ')) label = 'Dopasowanie karty'
  else if (label === 'Twoja karta' || label === 'Twój dostęp') label = 'Dostęp do karty'
  else if (label === 'Oferta / wstęp' || label === 'Wstęp do strefy') label = 'Koszt wejścia'
  else if (label === 'Symulacja promocji') label = 'Termin promocji'
  else if (label === 'Zamówienie') label = 'Potwierdzenie zamówienia'
  else if (label === 'Wariant' || label === 'Kategoria' || label === 'Ceny' || label === 'Porównane sklepy'
    || label === 'Osoby z dopasowaniem' || label === 'Źródła' || label === 'Opinie' || value.includes('dostawa')
    || value.startsWith('Dostawa ')) return { label, value, status }
  return { label, value: '', status }
}

function append(items: Step[], step: Step) {
  const last = items.at(-1)
  if (last && last.label === step.label && last.value === step.value) {
    if (priority[step.status] > priority[last.status]) last.status = step.status
  } else items.push(step)
}

export function responseSteps(result: Result): Step[] {
  const items: Step[] = []
  for (const check of checksOf(result)) append(items, stage(check))
  if (result.catalog) items.push({ label: result.catalog.total ? 'Znaleziono produkty' : 'Brak dopasowań',
    value: result.catalog.total ? 'Wyniki · ' + result.catalog.total : '', status: result.catalog.total ? 'pass' : 'warn' })
  if (!items.length) items.push(protection(result))
  return items
}

export function traceSteps(entries: TraceStep[]): Step[] {
  const items: Step[] = []
  for (const item of entries) {
    const { status, label, value } = item
    if (item.phase === 'finish') {
      // A wallet finish includes a database write count, not a user-facing action.
      append(items, { label: label === 'Wpis na liście sprawdzonych' ? 'Dodano do sprawdzonych' : label,
        value: item.source === 'wallet' ? '' : value, status })
    } else if (item.phase === 'start') {
      append(items, { label: 'Sprawdzenie dostępu', value: '', status })
    } else if (item.source === 'model' && label === 'Rozpoznano') {
      if (items.at(-1)?.status === 'active') items.pop()
      append(items, { label: 'Cel prośby', value, status })
    } else if (item.source === 'store') {
      const previous = items.at(-1)
      if (previous?.label === 'Porównanie ofert') {
        previous.value += ' · ' + label
        if (priority[status] > priority[previous.status]) previous.status = status
      } else items.push({ label: 'Porównanie ofert', value: label, status })
    } else append(items, stage(item))
  }
  return items
}
