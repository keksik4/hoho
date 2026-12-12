export type AnalyzerMode = 'local' | 'session' | 'claude'
let mode: AnalyzerMode | undefined
const listeners = new Set<() => void>()

export const analysisMode = () => mode
export const isLocalMode = () => mode === 'local'

export function watchMode(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function trackMode(headers: Headers) {
  const next = headers.get('X-sHoHop-Analyzer')
  if (next === mode || (next !== 'local' && next !== 'session' && next !== 'claude')) return
  mode = next
  for (const listener of listeners) listener()
}

const consent = 'shohop.local-demo'
export function choseDemo() {
  try { return sessionStorage.getItem(consent) === 'yes' } catch { return false }
}
export function rememberDemo() {
  try { sessionStorage.setItem(consent, 'yes') } catch { /* Optional, never store the API credential. */ }
}
