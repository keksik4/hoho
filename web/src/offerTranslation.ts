import type { Offer } from '../../shared/shop.ts'
import type { Language } from './i18n.ts'

// Only translate the known samples. A changed amount or a different message
// must never be replaced with a canned translation of the original.
export function offerTranslation(offer: Pick<Offer, 'id' | 'ticketId' | 'text'>, lang: Language) {
  if (offer.id === 'suspect' && offer.ticketId === 'SF-204' &&
    offer.text === 'Ich verkaufe mein Ticket für das Summer Festival für 80 Euro. Überweise sofort direkt an mich, dann schicke ich dir den Screenshot.') {
    return lang === 'pl'
      ? 'Sprzedam mój bilet na Summer Festival za 80 euro. Zrób od razu przelew na moje konto, a wyślę ci zrzut ekranu.'
      : 'I’m selling my Summer Festival ticket for 80 euros. Transfer the money directly to me now and I’ll send you a screenshot.'
  }
  if (lang === 'en' && offer.id === 'verified' && offer.ticketId === 'SF-205' &&
    offer.text === 'Summer Festival. Potwierdzamy rejestrację na sobotę. Wejście do strefy koncertowej A jest bezpłatne. Wejściówka SF-205.') {
    return 'Summer Festival. Your registration for Saturday is confirmed. Entry to concert zone A is free. Ticket SF-205.'
  }
}
