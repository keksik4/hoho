import { t } from './i18n.ts'
import { focusLabels } from '../../shared/giftTopics.ts'

const roles: Record<string, [string, string]> = {
  grandma: ['Babcia', 'Grandma'], uncle: ['Wujek', 'Uncle'], mom: ['Mama', 'Mom'],
  dad: ['Tata', 'Dad'], aunt: ['Ciocia', 'Aunt'], grandpa: ['Dziadek', 'Grandpa'],
}

// Localise only the original role. Nicknames and custom profiles are literal user input.
export function familyNames({ person, name, customName }: { person?: string; name?: string; customName?: boolean }): [string, string] {
  const label = !customName && person && Object.hasOwn(roles, person) ? roles[person] : undefined
  return label && label[0] === name ? label : [name ?? '', name ?? '']
}

export function familyName(guest: { person: string; name: string }) {
  return t(...familyNames(guest))
}

const focusEnglish: Record<keyof typeof focusLabels, string> = {
  pets: 'pet supplies', boardgame: 'board games', reader: 'e-readers', book: 'books',
  headphones: 'headphones', speaker: 'speakers', bike: 'bikes', smartwatch: 'watches',
  bottle: 'water bottles', mug: 'mugs', lamp: 'lamps', blanket: 'blankets',
  backpack: 'backpacks', powerbank: 'power banks', keyboard: 'keyboards',
}

export function focusName(key: keyof typeof focusLabels) {
  return t(focusLabels[key], focusEnglish[key])
}
