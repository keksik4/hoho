import { translateServer } from './translations.ts'

export type Language = 'en' | 'pl'
const storageKey = 'shohop.language'
const listeners = new Set<() => void>()
// The browser selects its language before the first render. Imported data helpers
// in Node retain the Polish source language used by the shop and test fixtures.
let active: Language = 'pl'

export const language = () => active
export const t = <P extends string, E extends string>(pl: P, en: E): P | E => active === 'pl' ? pl : en
export const serverText = (text: string) => active === 'pl' ? text : translateServer(text)

export function initialLanguage(url: string, saved?: string | null): Language {
  const explicit = new URLSearchParams(url).get('lang')
  if (explicit === 'en' || explicit === 'pl') return explicit
  return saved === 'pl' ? 'pl' : 'en'
}

export function subscribeLanguage(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function apply(next: Language) {
  active = next
  document.documentElement.lang = next
  document.title = t('sHoHop · Wyszukiwarka prezentów', 'sHoHop · Gift assistant')
  for (const listener of listeners) listener()
}

export function initLanguage() {
  let saved: string | null = null
  try { saved = localStorage.getItem(storageKey) } catch { /* Storage is optional. */ }
  apply(initialLanguage(location.search, saved))
}

export function setLanguage(next: Language) {
  try { localStorage.setItem(storageKey, next) } catch { /* Still switch this tab. */ }
  const route = new URL(location.href)
  if (route.searchParams.has('lang')) {
    route.searchParams.set('lang', next)
    history.replaceState(history.state, '', route)
  }
  apply(next)
}
