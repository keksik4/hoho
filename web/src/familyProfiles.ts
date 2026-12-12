import type { PortraitId } from './FamilyPortrait.tsx'
import type { GiftPreferences } from './giftProfile.ts'

export type GiftPerson = GiftPreferences & {
  id: string
  name: string
  person: PortraitId
  customName?: true
}

// Keep the cast and the user's editable profiles independent. The demo uses
// the same portraits but has its own scripted interests and descriptions.
export const family = [
  { id: 'uncle', name: 'Wujek', person: 'uncle', interests: ['travel', 'sport'] },
  { id: 'grandma', name: 'Babcia', person: 'grandma', interests: ['reading', 'home'] },
  { id: 'mom', name: 'Mama', person: 'mom', interests: ['home', 'music'] },
  { id: 'ola', name: 'Ola', person: 'ola', interests: ['music', 'gaming'] },
  { id: 'dog', name: 'Figa', person: 'dog', interests: ['pets'] },
  { id: 'cat', name: 'Rudy', person: 'cat', interests: ['cats'] },
  { id: 'dad', name: 'Tata', person: 'dad', interests: ['tech', 'sport'] },
  { id: 'aunt', name: 'Ciocia', person: 'aunt', interests: ['travel', 'reading'] },
  { id: 'grandpa', name: 'Dziadek', person: 'grandpa', interests: ['gaming', 'home'] },
] satisfies GiftPerson[]

const examples: Record<Exclude<PortraitId, 'add'>, Required<Pick<GiftPreferences, 'age' | 'gender'>>> = {
  uncle: { age: 43, gender: 'Mężczyzna' },
  grandma: { age: 73, gender: 'Kobieta' },
  mom: { age: 46, gender: 'Kobieta' },
  ola: { age: 24, gender: 'Kobieta' },
  dog: { age: 4, gender: 'Kobieta' },
  cat: { age: 6, gender: 'Mężczyzna' },
  dad: { age: 48, gender: 'Mężczyzna' },
  aunt: { age: 41, gender: 'Kobieta' },
  grandpa: { age: 75, gender: 'Mężczyzna' },
}

export function editableFamily(saved?: GiftPerson[]): GiftPerson[] {
  // Only backfill untouched presets. The editor retains an own key when a
  // field is explicitly cleared, so it must not be interpreted as missing.
  return (saved ?? family).map((p: GiftPerson) => {
    const seed = family.find(s => s.id === p.id && s.person === p.person && s.name === p.name)
    if (!seed || p.customName || ['age', 'gender', 'description'].some(key => Object.hasOwn(p, key))
      || p.interests.length !== seed.interests.length
      || p.interests.some((topic, i) => topic !== seed.interests[i])) return p
    return { ...p, interests: [...p.interests], ...examples[seed.person] }
  })
}
