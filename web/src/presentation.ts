import type { RequestBody, Snapshot } from '../../shared/shop.ts'
import type { Stop } from './logic.ts'
import { duration, pln } from './logic.ts'

export function purchasePrompt(title: string, amount: string, days = '') {
  return 'Znajdź ' + title.toLowerCase() + ' do ' + amount + ' zł z dostawą' +
    (days ? ' w ' + duration(Number(days)) : '') + '.'
}

export function giftPrompt(itemId: string, value: number, recipient: 'ola' | 'max') {
  return 'Przekaż kartę ' + itemId + ' o wartości ' + pln(value) + (recipient === 'ola' ? ' Oli.' : ' Maxowi.')
}

// Presentation shortcuts prepare exactly one request. They never confirm, reset or switch an account.
export function exampleRequest(step: Stop, state: Snapshot): RequestBody | undefined {
  if (step === 'buy') {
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
