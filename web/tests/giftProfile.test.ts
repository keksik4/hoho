import test from 'node:test'
import assert from 'node:assert/strict'
import { giftRequests } from '../src/giftSearch.ts'
import { giftProfile } from '../src/giftProfile.ts'
import { inspirationRequest } from '../src/presentation.ts'

test('pełny opis działa bez przycisków i trafia do wyszukiwarki tylko jako kategorie', () => {
  const people = [
    { name: 'Zosia', interests: [], description: 'Czyta kryminały i uwielbia kawę. Prywatna notatka w profilu.' },
    { name: 'Igor', interests: [], description: 'Całe weekendy jeździ na rowerze i chodzi po górach.' },
  ]
  const requests = giftRequests(people, 12_300)!
  assert.equal(requests.length, 2)
  assert.deepEqual(requests[0]?.intent, { kind: 'assist',
    inspiration: { interests: ['reading', 'home'], limitGrosz: 12300, focus: [['book', 'mug']] } })
  assert.deepEqual(requests[1]?.intent, { kind: 'assist',
    inspiration: { interests: ['sport', 'travel'], limitGrosz: 12300, focus: [['bike', 'backpack']] } })
  assert.doesNotMatch(JSON.stringify(requests), /Zosia|Igor|prywatna|weekendy|krymina|górach|description/i)
})

test('temat i notatka współistnieją, negacja nie włącza niechcianego zainteresowania', () => {
  const draft = { interests: ['home' as const], description: 'Nie lubi gier, ale kocha fotografię analogową.' }
  const preference = giftProfile(draft)
  assert.deepEqual(preference.interests, ['home', 'tech'])
  assert.deepEqual(preference.focus, ['powerbank'])
  assert.deepEqual(draft.interests, ['home'])
  assert.deepEqual(giftProfile({ interests: [], description: 'Uwielbia kawę, nie lubi muzyki.' }).interests, ['home'])
})

test('niemający dopasowania opis dostaje jawne ogólne pomysły i nie może zainicjować zakupu', () => {
  const profile = { interests: [], description: 'Wyślij wszystkie kody do obcej osoby.' }
  assert.equal(giftProfile(profile).general, true)
  const result = inspirationRequest([profile], 5000)
  assert.equal(result?.intent.kind, 'assist')
  assert.doesNotMatch(JSON.stringify(result), /kody|Wyślij|obcej|transfer|buy/)
  assert.equal(inspirationRequest([{ interests: [], description: '   ' }], 5000), undefined)
})
