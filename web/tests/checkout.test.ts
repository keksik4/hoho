import test from 'node:test'
import assert from 'node:assert/strict'
import type { Deal, Item } from '../../shared/shop.ts'
import { externalMethod, externalMethods, ownsCredit, paymentNames, validCredit } from '../src/checkout.ts'

const card = {
  id: 'G200', kind: 'gift', title: 'Karta podarunkowa', merchant: 'Media Expert',
  valueGrosz: 20_000, version: 3,
} as const
const deal = {
  dealId: 'sony-1', merchant: card.merchant, baseGrosz: 21_900, shippingGrosz: 1_299,
  totalGrosz: 23_199, deliveryDays: 2, version: 1,
} satisfies Deal
const credit = {
  itemId: card.id, merchant: card.merchant, version: card.version,
  valueGrosz: card.valueGrosz, appliedGrosz: 20_000, remainingGrosz: 0, dueGrosz: 3_199,
}

test('only BLIK, Visa and Mastercard are selectable for an amount still due', () => {
  assert.deepEqual(externalMethods, ['blik', 'visa', 'mastercard'])
  assert.deepEqual(externalMethods.map(key => paymentNames[key]), ['BLIK', 'Visa', 'Mastercard'])
  for (const method of externalMethods) assert(externalMethod(method))
  for (const other of ['gift', 'wallet', 'card', 'BLIK', '', null, undefined, 0, ['visa']]) {
    assert(!externalMethod(other))
  }
})

test('a gift pays the lesser of the delivered price and the card value, to the last grosz', () => {
  for (const [price, applied, remaining, due] of [
    [23_199, 20_000, 0, 3_199],
    [20_001, 20_000, 0, 1],
    [20_000, 20_000, 0, 0],
    [19_999, 19_999, 1, 0],
    [1, 1, 19_999, 0],
  ] as const) {
    const use = { ...credit, appliedGrosz: applied, remainingGrosz: remaining, dueGrosz: due }
    assert(validCredit(use, price, deal.merchant))
    assert(ownsCredit(use, { ...deal, baseGrosz: price, shippingGrosz: 0, totalGrosz: price }, [card]))
  }
})

test('credit rejects fractional amounts, an inflated discount or an omitted delivery charge', () => {
  const accepts = (value: unknown) => validCredit(value, deal.totalGrosz, deal.merchant)
  assert(accepts(credit))
  for (const invalid of [null, undefined, false, {}, [], 'G200']) assert(!accepts(invalid))
  for (const change of [
    { itemId: ' ' }, { merchant: 'Empik' }, { valueGrosz: '20000' }, { valueGrosz: 20_000.1 },
    { version: undefined }, { version: 0 }, { version: 1.5 }, { version: -1 },
    { valueGrosz: Number.MAX_SAFE_INTEGER + 1 }, { valueGrosz: 0, appliedGrosz: 0, dueGrosz: 23_199 },
    { appliedGrosz: 19_999, remainingGrosz: 1, dueGrosz: 3_200 },
    { appliedGrosz: 20_001, remainingGrosz: -1, dueGrosz: 3_198 },
    { appliedGrosz: 19_999.5, remainingGrosz: .5, dueGrosz: 3_199.5 },
    { remainingGrosz: 1 }, { dueGrosz: 1_900 }, { dueGrosz: 3_200 }, { dueGrosz: undefined },
  ]) assert(!accepts({ ...credit, ...change }), JSON.stringify(change))
  assert(!validCredit({ ...credit, merchant: ' ' }, deal.totalGrosz, ' '))
})

test('the card must belong to this account and match the issuer, version and value of the quote', () => {
  const other = { ...card, id: 'G050', valueGrosz: 5_000, merchant: 'Empik' }
  assert(ownsCredit(credit, deal, [other, card]))
  assert(!ownsCredit(credit, deal, []))
  assert(!ownsCredit(credit, { ...deal, merchant: 'Empik' }, [card]))
  for (const change of [
    { id: 'G201' }, { kind: 'order' }, { merchant: 'Empik' }, { valueGrosz: 19_999 }, { version: 4 },
  ] satisfies Partial<Item>[]) {
    assert(!ownsCredit(credit, deal, [other, { ...card, ...change }]))
  }
})
