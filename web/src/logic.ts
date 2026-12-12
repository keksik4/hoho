import { t } from './i18n.ts'
import { giftCredit, ownsCredit } from './checkout.ts'
import type { Intent, Product, Proposal, Snapshot } from '../../shared/shop.ts'

export type Mode = Intent['kind']
export type Stop = Exclude<Mode, 'assist'>
export type Account = 'max' | 'ola'
export const steps = ['buy', 'transfer', 'verify'] as const
export const names = { max: 'Max', ola: 'Ola', leo: 'Leo' }
export const formatMoney = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2 })
const fractional = new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const pln = (value: number) => (value % 100 ? fractional : formatMoney).format(value / 100) + ' zł'
export const promptDuration = (days: number) => days === 1 ? '1 dzień' : days + ' dni'
export const duration = (days: number) => t(promptDuration(days), days === 1 ? '1 day' : days + ' days')

export function budget(value: string) {
  const match = /^(\d{1,6})(?:[,.](\d{1,2}))?$/.exec(value.trim())
  if (!match) return
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  if (cents >= 1 && cents <= 10_000_000) return cents
  return undefined
}

// A changed offer is never silently swapped under the confirmation button.
// The server repeats all checks inside its transaction.
export function matches(proposal: Proposal, request: Intent, now: Snapshot, reference?: Product) {
  const intent = proposal.intent
  if (intent.kind === 'buy') {
    if (request.kind !== 'assist' && (request.kind !== 'buy' || intent.productId !== request.productId
      || intent.limitGrosz !== request.limitGrosz || intent.maxDeliveryDays !== request.maxDeliveryDays)) return false
    const deal = proposal.deal
    // Public catalog purchases use the selected item's own terms. A reference can
    // never override one of the ordinary products already present in the wallet.
    const product = now.products.find(p => p.id === intent.productId)
      ?? (reference?.referenceId === intent.productId && reference.id === intent.productId ? reference : undefined)
    const current = product?.deals.find(d => d.dealId === deal?.dealId)
    const credit = giftCredit(proposal)
    return !!current && !!deal && (!credit || ownsCredit(credit, deal, now.wallet.items)) && current.version === proposal.version && current.version === deal.version
      && proposal.priceGrosz === current.totalGrosz && current.totalGrosz === deal.totalGrosz
      && current.totalGrosz <= intent.limitGrosz && current.totalGrosz > 0
      && current.merchant === deal.merchant && current.shippingGrosz === deal.shippingGrosz
      && current.baseGrosz === deal.baseGrosz && current.deliveryDays === deal.deliveryDays
      && current.url === deal.url && current.fulfilment === deal.fulfilment && current.checkedAt === deal.checkedAt
      && (!intent.maxDeliveryDays || current.deliveryDays <= intent.maxDeliveryDays)
  }
  if (request.kind !== 'assist' && (request.kind !== 'transfer' || intent.itemId !== request.itemId
    || intent.recipient !== request.recipient || intent.giftProductId !== request.giftProductId)) return false
  return intent.recipient !== now.wallet.user && (intent.recipient === 'max' || intent.recipient === 'ola')
    && now.wallet.items.some(t => t.kind === 'gift' && t.id === intent.itemId && t.version === proposal.version)
}

export const activity: Record<string, string> = {
  redeem: 'Aktywacja karty', buy: 'Zakup', transfer: 'Przekazanie', assist: 'Własna prośba', verify: 'Weryfikacja', confirm: 'Potwierdzenie', cancel: 'Anulowanie',
}

export const reasons: Record<string, string> = {
  CONSENT_REQUIRED: 'Przygotowano propozycję do potwierdzenia.',
  CATALOG_MATCH: 'Znaleziono produkty w publicznym katalogu.',
  NO_MATCH: 'Brak pozycji spełniających wszystkie warunki.',
  PURCHASED: 'Zapisano zamówienie i potwierdzenie płatności.',
  GIFT_REDEEMED: 'Dodano kartę podarunkową.',
  RISK_DETECTED: 'Ofertę zatrzymano po wykryciu ryzyka.',
  TRANSFERRED: 'Karta zmieniła właściciela. Poprzednia wersja jest nieważna.',
  CANCELLED: 'Anulowano. Karty i zamówienia bez zmian.',
  CLARIFY: 'Agent poprosił o doprecyzowanie prośby.',
  TERMS_CHANGED: 'Warunki się zmieniły. Potrzebna jest nowa zgoda.',
  PROPOSAL_GONE: 'Propozycja nie jest już ważna.',
  OUTSIDE_MARKET: 'Oferta pochodzi spoza oficjalnej kasy.',
  UNAVAILABLE: 'Oferta jest niedostępna.',
  OVER_BUDGET: 'Cena z opłatami przekroczyła limit.',
  NOT_OWNER: 'Nie masz tej karty na swoim koncie.',
  INVALID_RECIPIENT: 'Nie można przekazać karty temu odbiorcy.',
  UNKNOWN_OFFER: 'W rejestrze nie ma takiej oferty.',
  UNVERIFIED_SELLER: 'Rejestr nie potwierdził prawa do sprzedaży w tej ofercie.',
  CONTENT_REVIEW: 'Treść ogłoszenia wymaga sprawdzenia.',
  REGISTRY_MATCH: 'Rejestr potwierdził ofertę w kasie festiwalu.',
}
