import { t } from './i18n.ts'
import { steps } from './logic.ts'
import type { Account, Stop } from './logic.ts'
import type { Product } from '../../shared/shop.ts'

export const categories = ['headphones', 'speaker', 'reader', 'backpack', 'lamp'] as const
export type Category = typeof categories[number]

export type Preferences = {
  actions: Stop[]
  interests: Category[]
  includeUsed: boolean
}
export const defaults: Preferences = { actions: [], interests: [], includeUsed: false }
export const sampleSettings: Preferences = {
  actions: ['buy', 'verify'], interests: ['headphones', 'speaker', 'backpack'], includeUsed: true,
}

const storage = 'encore.preferences.v1'
export function isNewVisitor() {
  try { return localStorage.getItem(storage) !== 'seen' } catch { return true }
}

// Only predefined UI choices are stored. No drafts, prices, identities or transaction data.
export function readPreferences(user: Account): Preferences {
  try {
    const value = JSON.parse(localStorage.getItem(storage + '.' + user) ?? 'null')
    if (!value || !Array.isArray(value.actions) || !Array.isArray(value.interests)) return defaults
    return {
      actions: [...new Set<Stop>(value.actions.filter((action: Stop) => steps.includes(action)))],
      interests: [...new Set<Category>(value.interests.filter((id: Category) => categories.includes(id)))],
      includeUsed: value.includeUsed === true,
    }
  } catch { return defaults }
}

export function storePreferences(user: Account, preferences: Preferences) {
  try {
    localStorage.setItem(storage + '.' + user, JSON.stringify(preferences))
    localStorage.setItem(storage, 'seen')
  } catch { /* The same choices remain usable in memory if storage is unavailable. */ }
}

export function shortcuts(products: Product[], interests: Category[]) {
  if (!interests.length) return products
  const preferred = interests.map(id => products.find(product => product.id === id))
    .filter((product): product is Product => !!product)
  return preferred.length > 0 ? preferred : products
}

export function suggestion(p: Preferences, user: Account) {
  if (p.actions[0] === 'transfer') return user === 'max'
    ? t('Przekaż Oli kartę podarunkową za 200 zł…', 'Send Ola a 200 zł gift card…') : t('Przekaż Maxowi moją kartę podarunkową…', 'Send my gift card to Max…')
  if (p.actions[0] === 'verify') return t('Czy oferta biletu na Summer Festival jest wiarygodna?', 'Can I trust this Summer Festival ticket offer?')
  const prompts = {
    headphones: t('Znajdź słuchawki do 400 zł z dostawą w dwa dni…', 'Find headphones under 400 zł with delivery in two days…'),
    speaker: t('Znajdź przenośny głośnik do 300 zł…', 'Find a portable speaker under 300 zł…'),
    backpack: t('Znajdź miejski plecak do 240 zł…', 'Find an everyday backpack under 240 zł…'),
    reader: t('Porównaj czytniki e-booków do 600 zł…', 'Compare e-readers under 600 zł…'),
    lamp: t('Szukam lampki na biurko do 150 zł…', 'I need a desk lamp under 150 zł…'),
  }
  return prompts[p.interests[0] ?? 'headphones']
}
