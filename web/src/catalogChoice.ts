import type { RequestBody } from '../../shared/shop.ts'
import { promptDuration, pln } from './logic.ts'
import { christmasRequest } from './presentation.ts'

export function holidaySearch(message: string): RequestBody {
  return { message, intent: message === christmasRequest ? { kind: 'assist', occasion: 'christmas' } : { kind: 'assist' } }
}

export function catalogPurchase(productId: string, title: string, limitGrosz: number, maxDeliveryDays?: number): RequestBody {
  const product = productId.startsWith('web-') ? 'wybranego produktu' : title
  const delivery = maxDeliveryDays === undefined ? '' : ' z dostawą w ' + promptDuration(maxDeliveryDays)
  return {
    message: 'Przygotuj zakup ' + product + ' do ' + pln(limitGrosz) + delivery + '.',
    intent: { kind: 'buy', productId, limitGrosz, ...(maxDeliveryDays === undefined ? {} : { maxDeliveryDays }) },
  }
}
