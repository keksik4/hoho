import assert from 'node:assert/strict'
import test from 'node:test'
import { initialLanguage } from '../src/i18n.ts'
import { translateServer } from '../src/translations.ts'

test('English is the default even on a Polish device. A valid saved preference survives reload.', () => {
  assert.equal(initialLanguage(''), 'en')
  assert.equal(initialLanguage('', 'pl'), 'pl')
  assert.equal(initialLanguage('?lang=en', 'pl'), 'en')
  assert.equal(initialLanguage('?lang=pl', 'en'), 'pl')
  assert.equal(initialLanguage('?lang=other', 'pl'), 'pl')
  assert.equal(initialLanguage('', 'invalid'), 'en')
})
test('only recognised display labels change, with source content preserved', () => {
  assert.equal(translateServer('Strefa koncertowa A'), 'Concert zone A')
  assert.equal(translateServer('Sprzedam 2 bilety · SF-205'), 'Sprzedam 2 bilety · SF-205')
  assert.equal(translateServer('JBL Tune 730BT'), 'JBL Tune 730BT')
})
