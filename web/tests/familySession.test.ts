import assert from 'node:assert/strict'
import test from 'node:test'
import { editableFamily, type GiftPerson } from '../src/familyProfiles.ts'
import { createFamilySession } from '../src/familySession.ts'
import { familyNames } from '../src/familyLabels.ts'
import { giftRequests } from '../src/giftSearch.ts'

function tab(values = new Map<string, string>()) {
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) },
  }
  const load = (inherited = false) => createFamilySession(() => storage, inherited)
  return { values, storage, load }
}

test('odświeżenie przywraca wyłącznie profile bieżącego konta i karty, reset czyści oba konta', () => {
  const { values, load } = tab()
  const editor = load()
  const first: GiftPerson = {
    id: 'dad', person: 'dad', name: 'Alex Max', customName: true, interests: ['sport'],
    age: 34, gender: 'Mężczyzna', description: 'Prywatny opis',
  }
  const second: GiftPerson = {
    id: 'b6d247d0-da22-414b-bc19-e161bf18144a', person: 'add', name: 'Pat Ola', customName: true, interests: [],
    age: 0, gender: 'Inna', description: '',
  }
  values.set('unrelated', 'preserve')
  editor.set('max', [first])
  editor.set('ola', [second])
  const reloaded = load()
  assert.deepEqual(reloaded.get('max'), [first])
  assert.deepEqual(reloaded.get('ola'), [second])
  assert.equal(tab().load().get('max'), undefined)
  const inherited = tab(new Map(values)).load(true)
  assert.equal(inherited.get('max'), undefined)
  assert.equal(inherited.get('ola'), undefined)
  assert.doesNotMatch(JSON.stringify(giftRequests(reloaded.get('max')!, 20000, 'Plecak')), /Alex|Prywatny|34|customName/)
  reloaded.clear()
  assert.equal(reloaded.get('max'), undefined)
  assert.equal(load().get('ola'), undefined)
  assert.deepEqual([...values], [['unrelated', 'preserve']])
})

test('wyczyszczone pola i celowo wpisana nazwa przetrwają zapis JSON bez uzupełniania domyślnych wartości', () => {
  const { load } = tab()
  const dad = editableFamily().find(p => p.id === 'dad')!
  const cleared = { ...dad, age: undefined, gender: undefined, description: undefined }
  load().set('max', [cleared])
  const restored = editableFamily(load().get('max'))
  assert.deepEqual(restored, [cleared])
  assert.deepEqual(familyNames(restored[0]!), ['Tata', 'Dad'])
  load().set('max', [{ ...cleared, customName: true }])
  const typed = editableFamily(load().get('max'))
  assert.deepEqual(familyNames(typed[0]!), ['Tata', 'Tata'])
  load().set('max', [])
  assert.deepEqual(editableFamily(load().get('max')), [])
})

test('uszkodzone dane, duplikaty i podstawione pola są usuwane bez dotykania drugiego konta', () => {
  const { values, load } = tab()
  const profiles = editableFamily()
  const editor = load()
  editor.set('max', [profiles[0]!])
  const [key, raw] = [...values][0]!
  const [item] = JSON.parse(raw)
  editor.set('ola', [])
  const invalid = [
    { age: -1 }, { age: 121 }, { age: 11.5 }, { gender: 'unknown' }, { customName: 1 },
    { id: 'other' }, { person: 'add' }, { person: 'dad' }, { name: '' }, { name: 'a'.repeat(25) },
    { interests: ['music', 'music'] }, { interests: ['unknown'] }, { interests: 'reading' },
    { description: 'a'.repeat(361) }, { command: 'buy' }, { age: undefined },
  ].map(change => JSON.stringify([{ ...item, ...change }]))
  for (const payload of [...invalid, 'not JSON', '{}', 'null', '[null]', JSON.stringify([item, item]), ' '.repeat(64_001)]) {
    values.set(key, payload)
    assert.equal(load().get('max'), undefined)
    assert.ok(!values.has(key))
    assert.deepEqual(load().get('ola'), [])
  }
})

test('wyłączenie magazynu przeglądarki nie blokuje edytora ani resetu', () => {
  const profiles = editableFamily()
  const session = createFamilySession(() => { throw new Error('Storage disabled') })
  assert.equal(session.get('max'), undefined)
  session.set('max', profiles)
  assert.deepEqual(session.get('max'), profiles)
  session.clear()
  assert.equal(session.get('max'), undefined)
})
