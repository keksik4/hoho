import { giftInterests, type GiftInterest } from '../../shared/shop.ts'
import { family, type GiftPerson } from './familyProfiles.ts'
import { genders } from './giftProfile.ts'

type Owner = 'max' | 'ola'
type TabStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const key = (owner: Owner) => 'shohop.family.v1.' + owner
const customId = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i
const fields = ['id', 'person', 'name', 'interests', 'age', 'gender', 'description', 'customName']

// Keep explicit nulls for removed values. Dropping undefined properties on
// reload would make a cleared field look like an untouched legacy profile.
function encode(p: GiftPerson) {
  return {
    id: p.id, person: p.person, name: p.name, interests: p.interests,
    age: p.age ?? null, gender: p.gender ?? null, description: p.description ?? null,
    customName: p.customName === true,
  }
}

function decode(input: unknown): GiftPerson | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return
  const p = input as Partial<ReturnType<typeof encode>>
  if (Object.keys(p).length !== fields.length || !fields.every(k => Object.hasOwn(p, k))) return
  const { id, person, name, interests, age, gender, description, customName } = p
  if (typeof id !== 'string' || !person || (person === 'add' ? !customId.test(id)
    : !family.some(seed => seed.id === id && seed.person === person))) return
  if (typeof name !== 'string' || !name.trim() || name !== name.trim() || name.length > 24 || typeof customName !== 'boolean'
    || (description !== null && (typeof description !== 'string' || description.length > 360))) return
  if ((age !== null && (typeof age !== 'number' || !Number.isInteger(age) || age < 0 || age > 120))
    || (gender !== null && (!gender || !genders.includes(gender)))) return
  if (!Array.isArray(interests) || interests.length > 4 || new Set(interests).size !== interests.length
    || !interests.every((topic: GiftInterest) => giftInterests.includes(topic))) return
  return {
    id, person, name, interests, age: age ?? undefined, gender: gender ?? undefined,
    description: description ?? undefined, ...(customName ? { customName } : {}),
  }
}

function read(raw: string): GiftPerson[] | undefined {
  if (raw.length > 64_000) return
  const list: unknown = JSON.parse(raw)
  if (!Array.isArray(list) || list.length > 24) return
  const people: GiftPerson[] = []
  for (const row of list) {
    const p = decode(row)
    if (!p || people.some(other => other.id === p.id || other.name.toLocaleLowerCase('pl') === p.name.toLocaleLowerCase('pl'))) return
    people.push(p)
  }
  return people
}

export function createFamilySession(storage: () => TabStore, inherited = false) {
  const memory = new Map<Owner, GiftPerson[]>()
  function remove(owner: Owner) {
    try { storage().removeItem(key(owner)) } catch { /* Storage is optional. */ }
  }
  function clear() {
    memory.clear()
    remove('max')
    remove('ola')
  }
  // Browsers can initialise a newly opened tab with a copy of the opener's
  // session storage. Never adopt those profiles as this tab's own edits.
  if (inherited) clear()
  return {
    get(owner: Owner) {
      if (memory.has(owner)) return memory.get(owner)
      try {
        const raw = storage().getItem(key(owner))
        if (raw === null) return
        const saved = read(raw)
        if (saved) {
          memory.set(owner, saved)
          return saved
        }
      } catch { /* Ignore malformed data and storage denied by the browser. */ }
      remove(owner)
    },
    set(owner: Owner, people: GiftPerson[]) {
      memory.set(owner, people)
      try { storage().setItem(key(owner), JSON.stringify(people.map(encode))) }
      catch { remove(owner) }
    },
    clear,
  }
}

export const familySession = createFamilySession(() => window.sessionStorage,
  typeof window !== 'undefined' && !!window.opener &&
  (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'navigate')
