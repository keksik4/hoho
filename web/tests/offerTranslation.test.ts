import assert from 'node:assert/strict'
import test from 'node:test'
import { offerTranslation } from '../src/offerTranslation.ts'

const seller = {
  id: 'suspect', ticketId: 'SF-204',
  text: 'Ich verkaufe mein Ticket für das Summer Festival für 80 Euro. Überweise sofort direkt an mich, dann schicke ich dir den Screenshot.',
}
const boxOffice = {
  id: 'verified', ticketId: 'SF-205',
  text: 'Summer Festival. Potwierdzamy rejestrację na sobotę. Wejście do strefy koncertowej A jest bezpłatne. Wejściówka SF-205.',
}

test('show the price, delivery method and immediate payment in the selected language', () => {
  assert.match(offerTranslation(seller, 'pl')!, /80 euro.*od razu przelew.*zrzut ekranu/)
  assert.match(offerTranslation(seller, 'en')!, /80 euros.*Transfer.*now.*screenshot/)
  assert.equal(offerTranslation(boxOffice, 'pl'), undefined)
  assert.match(offerTranslation(boxOffice, 'en')!, /Saturday.*zone A is free.*SF-205/)
})

test('a different claim, price or ticket must never inherit the sample translation', () => {
  for (const lang of ['en', 'pl'] as const) {
    assert.equal(offerTranslation({ ...seller, text: seller.text.replace('80', '180') }, lang), undefined)
    assert.equal(offerTranslation({ ...seller, ticketId: 'SF-205' }, lang), undefined)
    assert.equal(offerTranslation({ ...boxOffice, text: boxOffice.text + ' Przelej 20 zł.' }, lang), undefined)
  }
})
