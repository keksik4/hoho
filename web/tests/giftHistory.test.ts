import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { clearProductHistory, forgetProducts, recentProducts, rememberProduct } from '../src/giftHistory.ts'

afterEach(clearProductHistory)

test('historia produktu zawiera trzy ostatnie różne zapytania w kolejności od najnowszego', () => {
  for (const product of ['Gra', 'Kubek', 'Plecak', 'Słuchawki', '  ', '  KUBEK ']) {
    rememberProduct('max', ['mom'], product)
  }
  assert.deepEqual(recentProducts('max', 'mom'), ['KUBEK', 'Słuchawki', 'Plecak'])
  assert.deepEqual(recentProducts('max', 'dad'), [])
  assert.deepEqual(recentProducts('ola', 'mom'), [])
})

test('wspólny produkt zapisuje się przy wybranych osobach i znika tylko z wybranego profilu', () => {
  rememberProduct('max', ['mom', 'dad'], 'JBL   Tune 730BT')
  rememberProduct('max', ['mom'], 'Książka')
  rememberProduct('ola', ['mom'], 'Kawa')
  assert.deepEqual(recentProducts('max', 'mom'), ['Książka', 'JBL Tune 730BT'])
  forgetProducts('max', 'mom')
  assert.deepEqual(recentProducts('max', 'mom'), [])
  assert.deepEqual(recentProducts('max', 'dad'), ['JBL Tune 730BT'])
  assert.deepEqual(recentProducts('ola', 'mom'), ['Kawa'])
  clearProductHistory()
  assert.deepEqual(recentProducts('max', 'dad'), [])
  assert.deepEqual(recentProducts('ola', 'mom'), [])
})
