import type { Check } from '../../shared/contract.ts'
import type { Negotiation, NegotiationAction, NegotiationDraft, NegotiationMessage } from '../../shared/negotiation.ts'
import { pln } from './logic.ts'
import { t } from './i18n.ts'

export type NegotiationProgress = {
  market?: Pick<Negotiation, 'markets' | 'messages' | 'title' | 'seller' | 'risk' | 'stage' | 'askingGrosz'>
  steps: { label: string; value: string; status: 'active' | 'pass' | 'warn' | 'block' }[]
  checks: Check[]
  summary: string
  busy: boolean
}

const fields = [
  'id', 'revision', 'simulated', 'stage', 'productId', 'title', 'seller', 'area', 'distanceKm', 'condition',
  'askingGrosz', 'referenceGrosz', 'limitGrosz', 'targetGrosz', 'maxRounds', 'counterGrosz', 'agreedGrosz',
  'messages', 'draft', 'replyAt', 'suggestion', 'explanation', 'channel', 'markets', 'risk',
] satisfies (keyof Negotiation)[]
function record(v: unknown, keys: string[]): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
    && Object.keys(v).every(key => keys.includes(key))
}
const text = (v: unknown): v is string => typeof v === 'string' && v.length <= 300 && !!v.trim()
  && !/[\u0000-\u001f<>@]|\p{Cf}|https?:\/\//iu.test(v)
const price = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 100 && v <= 10_000_000
const timestamp = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v))
  && new Date(v).toISOString() === v

// The price the person reads must be the one the server will ask them to confirm.
function quote(v: unknown, message = false): v is NegotiationDraft {
  if (!record(v, message ? ['from', 'at', 'text', 'amountGrosz'] : ['text', 'amountGrosz']) ||
    !text(v.text) || !price(v.amountGrosz)) return false
  const amounts = v.text.replace(/\s/g, ' ').matchAll(/(?<![\d.,-])(\d+(?: \d{3})*)(?:,(\d{1,2}))? *zł/gu)
  const [first, extra] = amounts
  return !!first?.[1] && !extra && Number(first[1].replaceAll(' ', '')) * 100
    + Number((first[2] ?? '').padEnd(2, '0')) === v.amountGrosz
}

function validMarket(v: Record<string, unknown>) {
  if (!('channel' in v)) return !('markets' in v) && !('risk' in v)
  if (v.channel !== 'OLX' || v.productId !== 'jbl-flip-7' || !Array.isArray(v.markets) || v.markets.length !== 2 ||
    !v.markets.every((ad, index) => record(ad, ['channel', 'seller', 'askingGrosz']) && text(ad.seller)
      && price(ad.askingGrosz) && (index ? ad.channel === 'Allegro Lokalnie'
        : ad.channel === 'OLX' && ad.askingGrosz === v.askingGrosz && ad.seller === v.seller))) return false
  if (!('risk' in v)) return true
  const risk = v.risk
  return v.stage === 'closed' && !('agreedGrosz' in v) && v.revision === 5 &&
    record(risk, ['reason', 'extraGrosz', 'totalGrosz', 'merchant', 'priceGrosz', 'url']) &&
    text(risk.reason) && price(risk.totalGrosz) && price(risk.extraGrosz) && price(risk.priceGrosz) &&
    risk.priceGrosz < risk.totalGrosz && risk.merchant === 'Media Expert' &&
    risk.url === 'https://www.mediaexpert.pl/telewizory-i-rtv/hi-fi-audio/glosniki-mobilne/glosnik-mobilny-jbl-flip-7-czarny'
}

function history(v: unknown, target: number, asking: number, risk: unknown): v is NegotiationMessage[] {
  if (!Array.isArray(v) || v.length > 4) return false
  if (risk && v.length !== 4) return false
  let time = ''
  let buyer = 0
  let seller = asking
  for (const [i, row] of v.entries()) {
    const buyerTurn = i % 2 === 0
    // The final off-platform demand has two amounts. Permit that format only
    // on a blocked incoming message. An outgoing quote always has one amount.
    const changed = i === 3 && !!risk
    if (changed) {
      if (!record(risk, ['reason', 'extraGrosz', 'totalGrosz', 'merchant', 'priceGrosz', 'url']) ||
        !price(risk.extraGrosz) || !record(row, ['from', 'at', 'text', 'amountGrosz']) ||
        !price(row.amountGrosz) || !text(row.text) || row.amountGrosz !== buyer ||
        risk.totalGrosz !== buyer + risk.extraGrosz ||
        row.text.replace(/\s/g, ' ') !== ('Za sprzęt ' + pln(buyer) + '. Dopłać ' + pln(risk.extraGrosz)
          + ' za ubezpieczenie przelewem poza OLX.').replace(/\s/g, ' ')) return false
    }
    if ((!changed && !quote(row, true)) || !('at' in row) || !timestamp(row.at) || row.at < time ||
      !('from' in row) || row.from !== (buyerTurn ? 'buyer' : 'seller')) return false
    if (buyerTurn) {
      if (row.amountGrosz <= buyer || row.amountGrosz > target || row.amountGrosz > seller) return false
      buyer = row.amountGrosz
    } else {
      if (row.amountGrosz < buyer || row.amountGrosz > seller) return false
      seller = row.amountGrosz
    }
    time = row.at
  }
  return true
}

export function isNegotiation(v: unknown): v is Negotiation {
  if (!record(v, fields) || v.simulated !== true || v.maxRounds !== 2 ||
    !text(v.id) || !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(v.id) ||
    !text(v.productId) || !/^[a-z0-9_-]{1,60}$/.test(v.productId) ||
    !text(v.title) || !text(v.seller) || !text(v.area) || !text(v.condition) || !text(v.explanation) ||
    typeof v.distanceKm !== 'number' || !Number.isFinite(v.distanceKm) || v.distanceKm <= 0 ||
    !price(v.askingGrosz) || !price(v.referenceGrosz) || !price(v.limitGrosz) || !price(v.targetGrosz) ||
    v.targetGrosz > v.limitGrosz || v.targetGrosz > v.askingGrosz ||
    !validMarket(v) || !history(v.messages, v.targetGrosz, v.askingGrosz, v.risk)) return false

  const { messages, draft, agreedGrosz, counterGrosz, stage, revision, replyAt, suggestion } = v
  const count = messages.length
  const last = messages.at(-1)
  const stopped = stage === 'closed' && revision === count + 2 && count < 4
  if (!stopped && revision !== count + 1) return false
  const agreement = !v.risk && last?.from === 'seller' && last.amountGrosz === messages.at(-2)?.amountGrosz
  if (agreement && (stage !== 'closed' || stopped || agreedGrosz !== last.amountGrosz)) return false
  if (!agreement && agreedGrosz !== undefined) return false
  const previous = messages.findLast((m, i) => m.from === 'seller' && m.amountGrosz !== messages[i - 1]?.amountGrosz)
  if (counterGrosz !== previous?.amountGrosz) return false

  if (stage === 'waiting') {
    return suggestion === 'wait' && !('draft' in v) && last?.from === 'buyer'
      && timestamp(replyAt) && replyAt > last.at
  }
  if ('replyAt' in v) return false
  if (stage === 'closed') return suggestion === 'stop' && !('draft' in v) && (stopped || last?.from === 'seller')
  if (!quote(draft) || draft.amountGrosz > v.targetGrosz) return false
  if (stage === 'draft') return suggestion === 'send' && count === 0
  return stage === 'counter' && suggestion === 'reply' && count === 2 && !!previous
    && draft.amountGrosz > messages[0]!.amountGrosz && draft.amountGrosz <= previous.amountGrosz
}

// The cursor may only advance one turn of this particular demonstration.
// In particular, a status read must never skip the second approval.
export function guidedStep(action: NegotiationAction, previous: Negotiation | undefined, next: Negotiation): boolean {
  if (!isNegotiation(next) || next.productId !== 'jbl-flip-7' || next.limitGrosz !== 29_000) return false
  if (action.kind === 'prepare') {
    return !previous && next.channel === action.channel && next.stage === 'draft' && next.draft?.amountGrosz === 25_000
  }
  if (!previous || previous.id !== action.id || next.id !== action.id || previous.seller !== next.seller ||
    previous.channel !== next.channel || JSON.stringify(previous.markets) !== JSON.stringify(next.markets) ||
    previous.messages.some((m, i) => {
      const current = next.messages[i]
      return !current || m.at !== current.at || m.text !== current.text || m.amountGrosz !== current.amountGrosz
    })) return false
  if (action.kind === 'status') {
    if (previous.stage !== 'waiting') return false
    if (next.stage === 'waiting') return next.revision === previous.revision && next.replyAt === previous.replyAt
    if (next.revision !== previous.revision + 1) return false
    if (next.stage === 'counter') return next.draft?.amountGrosz === 28_000
    if (next.channel === 'OLX') return next.stage === 'closed' && next.risk?.extraGrosz === 17_900 &&
      next.risk.totalGrosz === 45_900 && next.risk.priceGrosz === 42_900 && next.agreedGrosz === undefined
    return next.stage === 'closed' && next.messages.length === 4 &&
      next.agreedGrosz === 28_000 && next.agreedGrosz <= next.limitGrosz
  }
  if (action.revision !== previous.revision || next.revision !== action.revision + 1) return false
  if (action.kind === 'close') return next.stage === 'closed' && next.agreedGrosz === undefined
  return next.stage === 'waiting' && previous.draft?.amountGrosz === action.amountGrosz &&
    next.messages.at(-1)?.text === previous.draft.text && next.messages.at(-1)?.amountGrosz === action.amountGrosz
}

// Translate only exact templates in the simulated thread. Keep all other quotes
// untouched and never feed a display string back into the price or history checks.
export function marketMessage(market: NonNullable<NegotiationProgress['market']>, row: NegotiationMessage) {
  const amount = pln(row.amountGrosz)
  const text = row.text.replace(/\s/g, ' ')
  const matches = (template: string) => text === template.replace(/\s/g, ' ')
  if (row.from === 'buyer') {
    if (matches('Dzień dobry, czy za ' + market.title + ' wystarczy ' + amount + '?'))
      return t(row.text, 'Hello, would you take ' + amount + ' for the ' + market.title + '?')
    if (matches('Dziękuję za odpowiedź. Czy możemy ustalić cenę na ' + amount + '?'))
      return t(row.text, 'Thanks for getting back to me. Could we agree on ' + amount + '?')
  } else {
    if (market.risk) {
      const extra = pln(market.risk.extraGrosz)
      if (matches('Za sprzęt ' + amount + '. Dopłać ' + extra + ' za ubezpieczenie przelewem poza OLX.'))
        return t(row.text, amount + ' for the item. Send an extra ' + extra + ' for insurance by bank transfer outside OLX.')
    }
    if (matches('Mogę zejść do ' + amount + '. Co o tym myślisz?'))
      return t(row.text, 'I can go down to ' + amount + '. What do you think?')
    if (matches('W porządku, możemy ustalić cenę na ' + amount + '.'))
      return t(row.text, 'All right, we can agree on ' + amount + '.')
    if (matches('Dziękuję, ale poniżej ' + amount + ' nie zejdę.'))
      return t(row.text, 'Thanks, but I can’t go below ' + amount + '.')
  }
  return row.text
}

// Keep the full sequence. The first, over-budget counteroffer still matters
// after the final price has been agreed.
export function negotiationProgress(n: Negotiation, guided = false): NegotiationProgress {
  const { messages, draft, agreedGrosz, limitGrosz } = n
  const busy = n.stage === 'waiting'
  const approved = messages.filter(m => m.from === 'buyer').map(m => pln(m.amountGrosz))
  const blocked = messages.find(m => m.from === 'seller' && m.amountGrosz > limitGrosz)
  const checks: Check[] = [
    { source: 'policy', label: 'Prywatność', value: 'Kontakt i limit pozostają prywatne', status: 'pass' },
    { source: 'policy', label: 'Twoja zgoda', status: draft ? 'warn' : 'pass',
      value: draft ? 'Czeka oferta za ' + pln(draft.amountGrosz) : approved.join(' i ') || 'Bez wysyłki' },
    { source: 'policy', label: 'Limit ' + pln(limitGrosz), status: blocked ? 'block' : 'pass',
      value: blocked ? 'Odrzucono ' + pln(blocked.amountGrosz) : 'Propozycje w limicie' },
    { source: 'policy', label: 'Płatność', value: guided ? 'Bez płatności w rozmowie' : 'Zakup wyłączony', status: 'pass' },
  ]
  const steps: NegotiationProgress['steps'] = [
    { label: 'Nowy w katalogu', value: pln(n.referenceGrosz), status: 'pass' },
    { label: 'Cena z ogłoszenia', value: pln(n.askingGrosz), status: n.askingGrosz > limitGrosz ? 'warn' : 'pass' },
    { label: 'Cel negocjacji', value: pln(n.targetGrosz), status: 'pass' },
  ]
  for (const [i, message] of messages.entries()) {
    const buyer = message.from === 'buyer'
    const agreed = !buyer && i === messages.length - 1 && agreedGrosz !== undefined
    steps.push({
      label: buyer ? (i === 0 ? 'Twoja oferta' : 'Twoja odpowiedź') : agreed ? 'Uzgodniona cena' : n.seller + ' proponuje',
      value: pln(message.amountGrosz),
      status: buyer || agreed ? 'pass' : message.amountGrosz > limitGrosz ? 'block' : 'warn',
    })
  }
  let summary: string
  if (n.risk) {
    const { reason, extraGrosz, totalGrosz, merchant, priceGrosz } = n.risk
    summary = 'Wstrzymano zakup na OLX'
    checks.unshift({ source: 'policy', label: reason, value: 'Zablokowano przelew ' + pln(extraGrosz), status: 'block' })
    steps.push({ label: reason, value: '+' + pln(extraGrosz) + ' · razem ' + pln(totalGrosz), status: 'block' },
      { label: 'Nowy w ' + merchant, value: pln(priceGrosz) + ' · o ' + pln(totalGrosz - priceGrosz) + ' mniej', status: 'pass' })
  } else if (busy) {
    summary = 'Czekamy na odpowiedź'
    steps.push({ label: 'Odpowiedź', value: 'Czekamy', status: 'active' })
  } else if (draft) {
    summary = 'Zatwierdź propozycję za ' + pln(draft.amountGrosz)
    steps.push({ label: 'Do zatwierdzenia', value: pln(draft.amountGrosz), status: 'warn' })
  } else if (agreedGrosz !== undefined) {
    summary = 'Uzgodniono ' + pln(agreedGrosz) + ' bez zakupu'
  } else {
    summary = 'Zakończono bez porozumienia'
    steps.push({ label: 'Koniec rozmowy', value: 'Bez umowy', status: 'warn' })
  }
  const { markets, title, seller, risk, stage, askingGrosz } = n
  return { steps, checks, summary, busy,
    ...(n.channel ? { market: { markets, messages, title, seller, risk, stage, askingGrosz } } : {}) }
}
