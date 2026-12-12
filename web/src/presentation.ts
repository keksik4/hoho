import type { GiftInterest, CatalogSearch, RequestBody, Snapshot } from '../../shared/shop.ts'
import { giftProfile } from './giftProfile.ts'
import type { Stop } from './logic.ts'
import { duration, pln } from './logic.ts'

export function purchasePrompt(title: string, amount: string, days = '') {
  return 'Znajdź ' + title.toLowerCase() + ' do ' + amount + ' zł z dostawą' +
    (days ? ' w ' + duration(Number(days)) : '') + '.'
}

export function giftPrompt(itemId: string, value: number, recipient: 'ola' | 'max') {
  return 'Przekaż kartę ' + itemId + ' o wartości ' + pln(value) + (recipient === 'ola' ? ' Oli.' : ' Maxowi.')
}

// Deliberately project local profiles onto whitelisted tags only. Never copy a name,
// avatar or free-text draft to the server when someone asks for gift suggestions.
export function inspirationRequest(people: { interests: GiftInterest[]; description?: string }[], limitGrosz?: number): RequestBody | undefined {
  if (!limitGrosz || !Number.isSafeInteger(limitGrosz) || limitGrosz < 1 || limitGrosz > 10_000_000 ||
    !people.length || people.length > 8) return
  const profiles = people.map(giftProfile)
  const tags = profiles.map(p => p.interests)
  const focus = profiles.map(p => p.focus)
  if (tags.some(list => !list.length || list.length > 4)) return
  const [interests, ...others] = tags
  if (!interests) return
  return {
    message: 'Znajdź pomysł na prezent do ' + pln(limitGrosz) + ' na osobę.',
    intent: { kind: 'assist', inspiration: { interests, limitGrosz, ...(others.length ? { others } : {}),
      ...(focus.some(f => f.length) ? { focus } : {}) } },
  }
}

export const christmasRequest = 'Za dwa dni daję Oli prezent. Znajdź dla niej czarne słuchawki JBL Tune 730BT do 200 zł.'
export const holiday = (text: string) => text === christmasRequest || /świątecz|swiatecz|gwiazdk|pod choink|na święta|na swieta|christmas/i.test(text)
export const headphoneSearch = (name = 'Sony WH-CH720N') => name === 'Sony WH-CH720N'
  ? 'Znajdź niebieskie słuchawki Sony WH-CH720N z ANC do 400 zł'
  : 'Znajdź słuchawki ' + name + ' i porównaj ceny.'

// The manual Sony search stays independent of the guided JBL example.
export function headphoneQuote(catalog: CatalogSearch): RequestBody | undefined {
  const item = catalog.items.find(i => i.id === 'sony-wh-ch720n' && i.category === 'headphones')
  const limitGrosz = Math.min(40_000, catalog.limitGrosz ?? 40_000)
  if (!item || !item.offers.some(o => o.priceGrosz > 0 && o.priceGrosz + (o.shippingGrosz ?? 0) <= limitGrosz)) return
  return {
    message: 'Przygotuj zakup Sony WH-CH720N do ' + pln(limitGrosz) + '.',
    intent: { kind: 'buy', productId: item.id, limitGrosz },
  }
}

const guidedStore = 'Media Expert'
const guidedLimit = 20_000
// The server's .1 selection restricts checkout to Media Expert. The bare ID would reopen all stores.
export const guidedHeadphoneId = 'jbl-tune-730bt.1'

export function guidedHeadphoneQuote(catalog: CatalogSearch): RequestBody | undefined {
  const item = catalog.items.find(i => i.id === guidedHeadphoneId)
  if (!item || item.category !== 'headphones' || item.brand !== 'JBL' || item.title !== 'JBL Tune 730BT czarne'
    || item.offers.length !== 1 || !catalog.limitGrosz || !Number.isSafeInteger(catalog.limitGrosz)) return
  const [offer] = item.offers
  const limitGrosz = Math.min(guidedLimit, catalog.limitGrosz)
  if (!offer || offer.store !== guidedStore || !offer.url.startsWith('https://www.mediaexpert.pl/')
    || offer.condition !== 'new' || !Number.isSafeInteger(offer.priceGrosz) || offer.priceGrosz <= 0
    || offer.shippingGrosz === undefined || !Number.isSafeInteger(offer.shippingGrosz) || offer.shippingGrosz < 0
    || offer.priceGrosz + offer.shippingGrosz > limitGrosz) return
  return {
    message: 'Przygotuj zakup czarnych słuchawek JBL Tune 730BT w ' + guidedStore + ' do ' + pln(limitGrosz) + ' z dostawą.',
    intent: { kind: 'buy', productId: item.id, limitGrosz },
  }
}

export function exampleRequest(step: Stop, state: Snapshot): RequestBody | undefined {
  if (step === 'buy') {
    return {
      message: 'Znajdź czarne słuchawki JBL Tune 730BT w ' + guidedStore + ' do ' + pln(guidedLimit) + ' z dostawą.',
      intent: { kind: 'assist', stores: [guidedStore] },
    }
  }
  if (step === 'transfer') {
    const item = state.wallet.items.find(i => i.id === 'G200' && i.kind === 'gift')
    if (!item || state.wallet.user !== 'max') return
    return { message: christmasRequest, intent: { kind: 'assist', occasion: 'christmas' } }
  }
  const offer = state.offers.find(o => o.id === 'suspect')
  if (!offer) return
  return { message: 'Sprawdź ofertę', intent: { kind: 'verify', offerId: offer.id, text: offer.text } }
}

export function shortcut(event: Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'repeat' | 'code' | 'isComposing'>) {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat || event.isComposing) return
  if (event.code === 'Digit1' || event.code === 'Numpad1') return 'buy'
  if (event.code === 'Digit2' || event.code === 'Numpad2') return 'transfer'
  if (event.code === 'Digit3' || event.code === 'Numpad3') return 'verify'
  return undefined
}
