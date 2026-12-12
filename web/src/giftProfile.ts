import { readHobbies } from '../../shared/giftTopics.ts'
import { giftInterests, type GiftInterest, type Inspiration } from '../../shared/shop.ts'

export const genders = ['Kobieta', 'Mężczyzna', 'Inna'] as const
export type GiftPreferences = {
  interests: GiftInterest[]
  description?: string
  age?: number
  gender?: typeof genders[number]
  person?: string
}

export const petProfile = (person?: string) => person === 'dog' || person === 'cat'

// Only these coarse, optional fields may leave the editor. Do not spread the
// input profile into the payload: it can also contain private notes and names.
export function audience({ age, gender, person }: GiftPreferences): Pick<Inspiration, 'ageGroup' | 'gender'> {
  // Pet ages and sexes are local details, not human product filters.
  if (petProfile(person)) return {}
  const result: Pick<Inspiration, 'ageGroup' | 'gender'> = {}
  if (age !== undefined && Number.isSafeInteger(age) && age >= 0 && age <= 120) {
    result.ageGroup = age < 13 ? 'child' : age < 18 ? 'teen' : age < 65 ? 'adult' : 'senior'
  }
  if (gender === 'Kobieta') result.gender = 'female'
  if (gender === 'Mężczyzna') result.gender = 'male'
  if (gender === 'Inna') result.gender = 'other'
  return result
}

// Specific hobbies influence the order without exposing names, private
// notes, links or seller instructions. Keep a generic option for new topics.
export function giftProfile(profile: GiftPreferences) {
  const selected = [...new Set(profile.interests.filter(t => giftInterests.includes(t)))]
  const text = profile.description?.trim() ?? ''
  const parsed = readHobbies(text)
  const inferred = parsed.interests.filter(tag => !selected.includes(tag))
  const interests = [...selected, ...inferred.slice(0, Math.max(0, 4 - selected.length))]
  const general = !!text && interests.length === 0
  if (general) interests.push('home', 'gaming', 'music', 'reading')
  return { interests, focus: parsed.focus, inferred, general }
}
