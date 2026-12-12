import { readHobbies } from '../../shared/giftTopics.ts'
import { giftInterests, type GiftInterest } from '../../shared/shop.ts'

type Profile = { interests: GiftInterest[]; description?: string }

// Specific hobbies influence the order without exposing names, private
// notes, links or seller instructions. Keep a generic option for new topics.
export function giftProfile(profile: Profile) {
  const selected = [...new Set(profile.interests.filter(t => giftInterests.includes(t)))]
  const text = profile.description?.trim() ?? ''
  const parsed = readHobbies(text)
  const inferred = parsed.interests.filter(tag => !selected.includes(tag))
  const interests = [...selected, ...inferred.slice(0, Math.max(0, 4 - selected.length))]
  const general = !!text && interests.length === 0
  if (general) interests.push('home', 'gaming', 'music', 'reading')
  return { interests, focus: parsed.focus, inferred, general }
}
