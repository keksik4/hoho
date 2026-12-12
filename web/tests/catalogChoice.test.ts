import test from 'node:test'
import assert from 'node:assert/strict'
import { catalogPurchase, holidaySearch } from '../src/catalogChoice.ts'
import { christmasRequest } from '../src/presentation.ts'

test('wybrany produkt zachowuje limit, wariant sprzedawcy i termin dostawy z katalogu', () => {
  const id = 'jbl-tune-730bt.1'
  for (const days of [1, 2, 30]) {
    const body = catalogPurchase(id, 'JBL Tune 730BT', 19_999, days)
    assert.deepEqual(body.intent, { kind: 'buy', productId: id, limitGrosz: 19_999, maxDeliveryDays: days })
    assert.ok(body.message.includes(days === 1 ? 'w 1 dzień' : 'w ' + days + ' dni'))
  }
  const ordinary = catalogPurchase(id, 'JBL Tune 730BT', 20_000)
  assert.deepEqual(ordinary.intent, { kind: 'buy', productId: id, limitGrosz: 20_000 })
  assert.doesNotMatch(ordinary.message, /dostaw/i)
  const online = catalogPurchase('web-xyz', 'Obcy tekst ze strony sklepu', 20_000, 2)
  assert.doesNotMatch(online.message, /Obcy tekst/)
  assert.deepEqual(online.intent, { kind: 'buy', productId: 'web-xyz', limitGrosz: 20_000, maxDeliveryDays: 2 })
})

test('tylko oryginalna prośba o prezent dla Oli uruchamia plan z terminem promocji', () => {
  assert.deepEqual(holidaySearch(christmasRequest), {
    message: christmasRequest, intent: { kind: 'assist', occasion: 'christmas' },
  })
  for (const message of [
    christmasRequest.replace('Oli', 'mamie'),
    christmasRequest.replace('dwa dni', 'tydzień'),
    christmasRequest.replace('200 zł', '160 zł'),
    christmasRequest + ' Tylko z dostawą w 1 dzień.',
    'Kup słuchawki do 200 zł na święta.',
  ]) {
    assert.deepEqual(holidaySearch(message), { message, intent: { kind: 'assist' } })
  }
})
