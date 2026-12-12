import type { Deal, GiftPlan, GiftUse, Item, Proposal, Receipt } from '../../shared/shop.ts'
import { t } from './i18n.ts'

export const externalMethods = ['blik', 'visa', 'mastercard'] as const
export type ExternalMethod = typeof externalMethods[number]
export type CheckoutMethod = ExternalMethod | 'gift'
export const paymentNames = {
  blik: 'BLIK', visa: 'Visa', mastercard: 'Mastercard',
  get gift() { return t('Karta podarunkowa', 'Gift card') },
} as const

export type GiftCredit = GiftUse

export function giftCredit(source: Proposal | Receipt) {
  return source.gift
}

export function giftStore(source: Item) {
  return source.merchant
}

export function externalMethod(value: unknown): value is ExternalMethod {
  return externalMethods.some(key => value === key)
}

// A payment can only use a gift returned by the server, for the merchant who issued it.
export function validCredit(value: unknown, total: number, merchant: string): value is GiftCredit {
  if (!value || typeof value !== 'object') return false
  const g = value as Partial<GiftCredit>
  const cents = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
  return typeof g.itemId === 'string' && !!g.itemId.trim() && g.merchant === merchant && !!merchant.trim()
    && cents(g.version) && g.version > 0 && cents(g.valueGrosz) && cents(g.appliedGrosz) && g.appliedGrosz > 0
    && cents(g.remainingGrosz) && cents(g.dueGrosz) && g.appliedGrosz === Math.min(g.valueGrosz, total)
    && g.remainingGrosz === g.valueGrosz - g.appliedGrosz && g.dueGrosz === total - g.appliedGrosz
}

export function ownsCredit(credit: GiftCredit, deal: Deal, items: Item[]) {
  return validCredit(credit, deal.totalGrosz, deal.merchant)
    && items.some(item => item.kind === 'gift' && item.id === credit.itemId &&
      giftStore(item) === credit.merchant && credit.version === item.version && credit.valueGrosz === item.valueGrosz)
}

export type ChristmasPlan = GiftPlan
