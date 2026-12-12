import assert from 'node:assert/strict'
import test from 'node:test'
import { editableFamily, family, type GiftPerson } from '../src/familyProfiles.ts'
import { giftRequests } from '../src/giftSearch.ts'

test('każda gotowa postać ma edytowalny przykład, niezależny od drugiego konta i pokazu', () => {
  const first = editableFamily()
  const second = editableFamily()
  assert.equal(first.length, 9)
  assert.deepEqual(first.map(p => p.id), family.map(p => p.id))
  for (const [index, p] of first.entries()) {
    assert.ok(Number.isInteger(p.age) && p.age! >= 0 && p.age! <= 120)
    assert.ok(p.gender)
    assert.notEqual(p, second[index])
    assert.notEqual(p.interests, second[index]?.interests)
    assert.notEqual(p.interests, family[index]?.interests)
  }
  const dad = first.find(p => p.id === 'dad')!
  assert.equal(dad.age, 48)
  assert.equal(dad.gender, 'Mężczyzna')
  dad.name = 'Nowy pseudonim'
  dad.age = 33
  dad.interests.length = 0
  assert.deepEqual(second, editableFamily())
  assert.ok(family.every(p => !Object.hasOwn(p, 'age') && !Object.hasOwn(p, 'gender')))
})

test('starsze profile dostają przykłady tylko gdy pozostawiono je nietknięte', () => {
  const dad = family.find(p => p.id === 'dad')!
  const copy = structuredClone(dad)
  assert.deepEqual(editableFamily([copy]), [{ ...dad, age: 48, gender: 'Mężczyzna' }])
  assert.deepEqual(copy, dad)
  const changes: Partial<GiftPerson>[] = [
    { age: undefined }, { gender: undefined }, { description: '' }, { age: 0 }, { gender: 'Inna' },
    { description: 'Prywatna notatka' }, { name: 'Leo' }, { interests: [] },
    { interests: ['sport', 'tech'] }, { id: 'my-dad' }, { person: 'add' },
  ]
  for (const change of changes) {
    const saved = [{ ...dad, ...change }]
    assert.deepEqual(editableFamily(saved), saved)
  }
  assert.deepEqual(editableFamily([]), [])
  const existing = editableFamily().filter(p => p.id !== 'mom')
  assert.deepEqual(editableFamily(existing), existing)
})

test('wyszukiwanie wykorzystuje grupę wiekową człowieka i pomija wiek oraz płeć zwierząt', () => {
  const people = editableFamily()
  const selected = ['dad', 'grandma', 'dog', 'cat'].map(id => people.find(p => p.id === id)!)
  for (const product of [undefined, 'Plecak']) {
    const mode = product ? 'product' : 'ideas'
    const requests = giftRequests(selected, 20_000, product)!
    assert.deepEqual(requests.map(request => request.intent), [
      { interests: ['tech', 'sport'], ageGroup: 'adult', gender: 'male' },
      { interests: ['reading', 'home'], ageGroup: 'senior', gender: 'female' },
      { interests: ['pets'] },
      { interests: ['cats'] },
    ].map(fields => ({ kind: 'assist', inspiration: { ...fields, mode, limitGrosz: 20_000 } })))
    assert.doesNotMatch(JSON.stringify(requests), /Tata|Babcia|Figa|Rudy|Mężczyzna|Kobieta|\b48\b|\b73\b/)
  }
  // An owner interested in animals is still a person.
  const [owner] = giftRequests([{ name: 'Alex', person: 'add', age: 19, interests: ['pets'] }], 100)!
  assert.deepEqual(owner?.intent, { kind: 'assist', inspiration: { mode: 'ideas', interests: ['pets'], ageGroup: 'adult', limitGrosz: 100 } })
})
