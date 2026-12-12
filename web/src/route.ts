import type { RequestBody, Result } from '../../shared/shop.ts'
import type { Mode } from './logic.ts'

// The provisional destination only directs the illustration during the request.
// A product, amount, order or response can only come from the API.
function preview(message: string) {
  const text = message.toLocaleLowerCase('pl')
  if (/bilet|koncert|ticket|festi[wv]al|wejściów|wejsciow|sprzedawc/.test(text)) return { destination: 'verify' as const }
  if (/przeka[żz]|wyślij|wyslij|kart[ęeaą]|gift card|karta podarun|\bg\d{3}\b/.test(text)) return { destination: 'transfer' as const }
  const products = [
    ['headphones', /s[łl]uchaw|headphones|kopfhörer|wh-ch720|wh-1000|jbl tune/],
    ['speaker', /g[łl]o[śs]nik|speaker/],
    ['reader', /czytnik|kindle|e-?book/],
    ['backpack', /plecak|backpack/],
    ['lamp', /lamp/],
  ] as const
  const product = products.find(([, words]) => words.test(text))?.[0]
  if (!product && /prezent|gift|podarun/.test(text)) return { destination: 'transfer' as const }
  return { destination: product || /kup|szuk[aj]|zakup|znajd[źz]/.test(text) ? 'buy' as const : 'assist' as const, product }
}

export function routeFor(mode: Mode, submitted?: RequestBody, result?: Result, selected?: string) {
  const asked = submitted?.intent
  const guess = submitted?.intent.kind === 'assist' ? preview(submitted.message) : undefined
  const action = result?.evidence.action
  const resolved = action === 'verify' || action === 'transfer' || action === 'buy' || action === 'assist' ? action : undefined
  const category = result?.catalog?.items[0]?.category
  const product = category ?? (result?.proposal?.intent.kind === 'buy' ? result.proposal.intent.productId
    : result?.product?.id ?? (asked?.kind === 'buy' ? asked.productId : guess?.product ?? selected))
  const destination: Mode | 'idle' = result?.proposal?.intent.kind ?? (result?.offer ? 'verify' : result?.product || result?.catalog ? 'buy' : resolved)
    ?? (result?.evidence.reason === 'CLARIFY' ? 'assist' : guess?.destination ?? asked?.kind ?? (mode === 'assist' ? 'idle' : mode))
  return { destination, product }
}
