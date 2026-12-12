import type { Intent, Proposal, Snapshot } from '../../shared/contract.ts'

export type Stop = Intent['kind']
export type Account = 'max' | 'ola'
export const steps = ['buy', 'transfer', 'verify'] as const
export const names = { max: 'Max', ola: 'Ola', leo: 'Leo' }
export const formatMoney = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2 })
export const pln = (value: number) => formatMoney.format(value / 100) + ' zł'

export function budget(value: string) {
  const match = /^(\d{1,6})(?:[,.](\d{1,2}))?$/.exec(value.trim())
  if (!match) return
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  if (cents >= 1 && cents <= 10_000_000) return cents
}

export function matches(proposal: Proposal, request: Intent, now: Snapshot) {
  const intent = proposal.intent
  if (request.kind === 'buy' && intent.kind === 'buy') {
    const offer = now.offers.find(o => o.id === request.offerId)
    return !!offer && intent.offerId === offer.id && proposal.ticketId === offer.ticketId
      && proposal.priceGrosz === offer.priceGrosz && offer.priceGrosz > 0
      && offer.priceGrosz <= request.limitGrosz && intent.limitGrosz === request.limitGrosz
      && offer.version === proposal.version
  }
  if (request.kind === 'transfer' && intent.kind === 'transfer') {
    return intent.ticketId === request.ticketId && intent.recipient === request.recipient
      && proposal.ticketId === intent.ticketId && intent.recipient !== now.wallet.user
      && now.wallet.tickets.some(t => t.id === intent.ticketId && t.version === proposal.version)
  }
  return false
}

export const activity: Record<string, string> = {
  buy: 'Zakup', transfer: 'Przekazanie', verify: 'Weryfikacja', confirm: 'Potwierdzenie', cancel: 'Anulowanie',
}

export const reasons: Record<string, string> = {
  CONSENT_REQUIRED: 'Przygotowano propozycję do potwierdzenia.',
  PURCHASED: 'Bilet trafił do portfela. Pobrano uzgodnioną kwotę.',
  TRANSFERRED: 'Bilet zmienił właściciela. Poprzednia wersja jest nieważna.',
  CANCELLED: 'Anulowano bez zmian w portfelu.',
  CLARIFY: 'Agent poprosił o doprecyzowanie prośby.',
  TERMS_CHANGED: 'Warunki się zmieniły. Potrzebna jest nowa zgoda.',
  PROPOSAL_GONE: 'Propozycja nie jest już ważna.',
  OUTSIDE_MARKET: 'Oferta pochodzi spoza oficjalnej kasy.',
  UNAVAILABLE: 'Bilet jest niedostępny.',
  OVER_BUDGET: 'Cena z opłatami przekroczyła limit.',
  NO_FUNDS: 'W portfelu zabrakło środków.',
  NOT_OWNER: 'Biletu nie ma w tym portfelu.',
  INVALID_RECIPIENT: 'Nie można przekazać biletu temu odbiorcy.',
  UNKNOWN_OFFER: 'W rejestrze nie ma takiej oferty.',
  UNVERIFIED_SELLER: 'Rejestr nie potwierdził prawa do sprzedaży w tej ofercie.',
  CONTENT_REVIEW: 'Treść ogłoszenia wymaga sprawdzenia.',
  REGISTRY_MATCH: 'Rejestr potwierdził ofertę w kasie festiwalu.',
}
