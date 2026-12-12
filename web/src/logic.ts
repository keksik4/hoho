import { t } from './i18n.ts'
import { isRecipient, recipientNames } from '../../shared/recipients.ts'
import { giftCredit, ownsCredit } from './checkout.ts'
import type { Intent, Product, Proposal, Snapshot } from '../../shared/shop.ts'

export type Mode = Intent['kind']
export type Stop = Exclude<Mode, 'assist'>
export type Account = 'max' | 'ola'
export const steps = ['buy', 'transfer', 'verify'] as const
export const names = { ...recipientNames, leo: 'Leo' }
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
  return intent.recipient !== now.wallet.user && isRecipient(intent.recipient)
    && now.wallet.items.some(t => t.kind === 'gift' && t.id === intent.itemId && t.version === proposal.version)
}

export const activity: Record<string, string> = {
  get redeem() { return t('Aktywacja karty', 'Card activation') },
  get buy() { return t('Zakup', 'Purchase') },
  get transfer() { return t('Przekazanie', 'Transfer') },
  get assist() { return t('Własna prośba', 'Custom request') },
  get verify() { return t('Weryfikacja', 'Verification') },
  get confirm() { return t('Potwierdzenie', 'Approval') },
  get cancel() { return t('Anulowanie', 'Cancellation') },
}

export const reasons: Record<string, string> = {
  get CONSENT_REQUIRED() { return t('Przygotowano propozycję do potwierdzenia.', 'Ready for your approval.') },
  get CATALOG_MATCH() { return t('Znaleziono produkty w publicznym katalogu.', 'Products found in the public catalogue.') },
  get NO_MATCH() { return t('Brak pozycji spełniających wszystkie warunki.', 'No items match all your requirements.') },
  get PURCHASED() { return t('Zapisano zamówienie i potwierdzenie płatności.', 'Order and payment receipt saved.') },
  get GIFT_REDEEMED() { return t('Dodano kartę podarunkową.', 'Gift card added.') },
  get RISK_DETECTED() { return t('Ofertę zatrzymano po wykryciu ryzyka.', 'The offer was blocked after a risk was detected.') },
  get TRANSFERRED() { return t('Karta zmieniła właściciela. Poprzednia wersja jest nieważna.', 'Ownership transferred. The previous card is now invalid.') },
  get CANCELLED() { return t('Anulowano. Karty i zamówienia bez zmian.', 'Cancelled. Cards and orders are unchanged.') },
  get CLARIFY() { return t('Agent poprosił o doprecyzowanie prośby.', 'The assistant needs more information.') },
  get TERMS_CHANGED() { return t('Warunki się zmieniły. Potrzebna jest nowa zgoda.', 'The terms changed. Please approve them again.') },
  get PROPOSAL_GONE() { return t('Propozycja nie jest już ważna.', 'This proposal has expired.') },
  get OUTSIDE_MARKET() { return t('Oferta pochodzi spoza oficjalnej kasy.', 'This offer is from outside the official box office.') },
  get UNAVAILABLE() { return t('Oferta jest niedostępna.', 'This offer is unavailable.') },
  get OVER_BUDGET() { return t('Cena z opłatami przekroczyła limit.', 'The total including fees exceeds your limit.') },
  get NOT_OWNER() { return t('Nie masz tej karty na swoim koncie.', 'This card is not in your account.') },
  get INVALID_RECIPIENT() { return t('Nie można przekazać karty temu odbiorcy.', 'You cannot transfer the card to this recipient.') },
  get UNKNOWN_OFFER() { return t('W rejestrze nie ma takiej oferty.', 'This listing is missing from the registry.') },
  get UNVERIFIED_SELLER() { return t('Rejestr nie potwierdził prawa do sprzedaży w tej ofercie.', 'The registry could not verify the right to sell.') },
  get CONTENT_REVIEW() { return t('Treść ogłoszenia wymaga sprawdzenia.', 'The listing needs further review.') },
  get REGISTRY_MATCH() { return t('Rejestr potwierdził ofertę w kasie festiwalu.', 'The registry confirmed the festival listing.') },
}
