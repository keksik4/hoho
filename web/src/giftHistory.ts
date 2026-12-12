import type { Account } from './logic.ts'

// Per-tab and per-account, like the profiles themselves. No storage, URLs or API fields.
const searches = new Map<Account, Map<string, readonly string[]>>()

export function recentProducts(owner: Account, id: string): readonly string[] {
  return searches.get(owner)?.get(id) ?? []
}

export function rememberProduct(owner: Account, ids: string[], product: string) {
  const text = product.trim().replace(/\s+/gu, ' ')
  if (!text || !ids.length) return
  const local = searches.get(owner) ?? new Map<string, readonly string[]>()
  const key = text.toLocaleLowerCase('pl')
  for (const id of ids) {
    const previous = (local.get(id) ?? []).filter(entry => entry.toLocaleLowerCase('pl') !== key)
    local.set(id, [text, ...previous].slice(0, 3))
  }
  searches.set(owner, local)
}

export function forgetProducts(owner: Account, id: string) {
  searches.get(owner)?.delete(id)
}

export function clearProductHistory() {
  searches.clear()
}
