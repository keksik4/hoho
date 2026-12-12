import type { CatalogSearch, RequestBody, Snapshot } from '../../shared/shop.ts'
import type { Stop } from './logic.ts'
import { duration, pln } from './logic.ts'

export function purchasePrompt(title: string, amount: string, days = '') {
  return 'Znajdź ' + title.toLowerCase() + ' do ' + amount + ' zł z dostawą' +
    (days ? ' w ' + duration(Number(days)) : '') + '.'
}

export function giftPrompt(itemId: string, value: number, recipient: 'ola' | 'max') {
  return 'Przekaż kartę ' + itemId + ' o wartości ' + pln(value) + (recipient === 'ola' ? ' Oli.' : ' Maxowi.')
}

export const headphoneSearch = (name = 'Sony WH-CH720N') => name === 'Sony WH-CH720N'
  ? 'Znajdź niebieskie słuchawki Sony WH-CH720N z ANC do 400 zł'
  : 'Znajdź słuchawki ' + name + ' i porównaj ceny.'

// A guided search may request a quote for the exact returned item. It can never confirm it.
export function headphoneQuote(catalog: CatalogSearch): RequestBody | undefined {
  const item = catalog.items.find(i => i.id === 'sony-wh-ch720n' && i.category === 'headphones')
  const limitGrosz = Math.min(40_000, catalog.limitGrosz ?? 40_000)
  if (!item || !item.offers.some(o => o.priceGrosz > 0 && o.priceGrosz + (o.shippingGrosz ?? 0) <= limitGrosz)) return
  return {
    message: 'Przygotuj zakup Sony WH-CH720N do ' + pln(limitGrosz) + '.',
    intent: { kind: 'buy', productId: item.id, limitGrosz },
  }
}

export function exampleRequest(step: Stop, state: Snapshot): RequestBody | undefined {
  if (step === 'buy') {
    if (state.catalogStats?.products) return { message: headphoneSearch(), intent: { kind: 'assist' } }
    const product = state.products.find(p => p.id === 'headphones')
    if (!product) return
    return {
      message: purchasePrompt(product.title, '400'),
      intent: { kind: 'buy', productId: product.id, limitGrosz: 40_000 },
    }
  }
  if (step === 'transfer') {
    const item = state.wallet.items.find(i => i.id === 'G200' && i.kind === 'gift')
    if (!item || state.wallet.user !== 'max') return
    return {
      message: giftPrompt(item.id, item.valueGrosz, 'ola'),
      intent: { kind: 'transfer', itemId: item.id, recipient: 'ola' },
    }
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
