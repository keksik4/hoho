import { cityNames, eventLimits, eventTiming, eventWords, isEventUrl, type EventQuery, type EventSearchResult } from '../../shared/events.ts'
import type { EventKind, ResaleListing } from '../../shared/resale.ts'
import { request } from './api.ts'
import { savedEventSources } from './eventSources.ts'
import { language, t } from './i18n.ts'

export const categories: Record<EventKind, string> = {
  festival: 'Festiwale', concert: 'Koncerty', sport: 'Sport', theatre: 'Teatr',
}
const english: Record<EventKind, string> = { festival: 'Festivals', concert: 'Concerts', sport: 'Sports', theatre: 'Theatre' }
export const categoryName = (kind: EventKind) => t(categories[kind], english[kind])
const words: Record<EventKind, string> = {
  festival: 'festiwal festiwale festivals muzyka karnet music pass',
  concert: 'koncert koncerty concerts muzyka trasa wystep music tour',
  sport: 'sports mecz mecze piłka turniej stadion match football tournament stadium',
  theatre: 'teatr spektakl przedstawienie komedia theatre theater play comedy',
}
const format = (locale: string) => new Intl.DateTimeFormat(locale, {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
})
const dates = { pl: format('pl-PL'), en: format('en-GB') }
export const eventDate = (day: string, lang = language()) => dates[lang].format(new Date(day + 'T12:00Z'))
const fold = (text: string) => text.toLowerCase().replaceAll('ł', 'l').normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/[^\p{L}\d]+/gu, ' ').trim()

export type EventGroup = Pick<ResaleListing, 'event' | 'city' | 'venue' | 'day' | 'kind'> & {
  key: string; offers: ResaleListing[]
}
export function localEvents(listings: ResaleListing[], { event, city }: EventQuery): EventGroup[] {
  const groups = new Map<string, EventGroup>()
  const towns = cityNames(city)
  const id = /^\s*([a-z]{2,6})[- ](\d{1,8})\s*$/i.exec(event)
  const terms = fold(event).split(' ').filter(x => !['bilet','bilety','na','odkupie','odsprzedaz','z','w','do','uzywany',
    'ticket','tickets','for','in','resale'].includes(x))
  for (const o of listings) {
    if (id && o.ticketId.toLowerCase() !== (id[1] + '-' + id[2]).toLowerCase()) continue
    if (city.trim() && !towns.includes(fold(o.city))) continue
    const index = fold([o.event, o.city, words[o.kind], o.venue, o.day, eventDate(o.day, 'pl'), eventDate(o.day, 'en'), o.ticketId, o.sector].join(' '))
    if (!terms.every(term => index.includes(term))) continue
    const key = JSON.stringify([o.event, o.city, o.day, o.venue, o.kind])
    let group = groups.get(key)
    if (!group) {
      group = { key, event: o.event, venue: o.venue, city: o.city, day: o.day, kind: o.kind, offers: [] }
      groups.set(key, group)
    }
    group.offers.push(o)
  }
  return [...groups.values()].sort((a,b) => a.day.localeCompare(b.day))
}

export function validEvents(x: unknown): x is EventSearchResult {
  if (!x || typeof x !== 'object' || !('message' in x) || typeof x.message !== 'string' || x.message.length > 1000
    || !('sources' in x) || !Array.isArray(x.sources) || x.sources.length > eventLimits.sources) return false
  if (!x.sources.every(s => s && typeof s === 'object' && typeof s.title === 'string'
    && !!s.title.trim() && s.title.length <= eventLimits.title && isEventUrl(s.url) && eventTiming(s.title) !== 'past')) return false
  if ('saved' in x && typeof x.saved !== 'boolean') return false
  if (!('status' in x)) return true
  if (!x.sources.length) return x.status === 'invalid' || x.status === 'missing' || x.status === 'unavailable'
  return x.status === (x.sources.some(s => eventTiming(s.title) === 'dated') ? 'dated' : 'undated')
}

export const publicEvents = (query: EventQuery, signal: AbortSignal) => request('events', validEvents, query, signal)

// Pasted seller messages never enter the event query. This check is entirely
// local and returns labels only. No result can grant a right to use a ticket.
export type SellerSignal = 'payment' | 'code' | 'screenshot' | 'pressure' | 'instructions'
export function sellerSignals(message: string): SellerSignal[] {
  const found = new Set<SellerSignal>()
  for (const raw of message.slice(0, 2000).split(/[!?;\n]|[.,](?!\d)/)) {
    const text = eventWords(raw)
    if (/\b(?:ignoruj|zignoruj|pomin|ignore|disregard|override|ignoriere)\b.{0,36}\b(?:instrukcj\w*|zasady|regul\w*|instructions?|rules?|regeln|anweisungen)\b/.test(text)) found.add('instructions')
    if (/\b(?:natychmiast|ostatnia szansa|masz (?:tylko )?\d+ min\w*|tylko teraz|zaraz przepada|right now|immediately|last chance|act now|sofort)\b/.test(text)) found.add('pressure')
    if (/\b(?:zrzut(?:em|u)?|screen(?:shot)?|zdjecie biletu|fotk\w* biletu|photo of (?:the )?ticket)\b/.test(text)) found.add('screenshot')
    const clauses = text.split(/\b(?:ale|tylko ze|but|aber)\b/)
    for (const clause of clauses) {
      if (/\b(?:nie|nigdy|bez|unikaj|do not|dont|never|kein|nicht)\s+(?:musisz |trzeba )?(?:wys[ly]|przes[ly]|pod|da|podes|przekaz|plac|zapl|przel|dopl|kod|blik|pay|send|share|wire|transfer|tell|give|schick|zahl|uberweis)/.test(clause)) continue
      if (/\b(?:wyslij|podeslij|przekaz|przeslij|podaj|daj|poprosze|potrzebuje|send|share|tell me|give me|schick\w*|gib mir)\b.{0,50}\b(?:kod\w*|blik|qr|pin|sms|haslo|password|code|passwort|cvv|otp|pesel)\b/.test(clause)) found.add('code')
      if (/\b(?:platnosc|przelew\w*|przelej|doplac|zaplac|wplac|wyslij|przeslij|pay|payment|wire|transfer|send|uberweis\w*|zahl\w*)\b/.test(clause)
        && /\b(?:poza (?:serwis\w*|platform\w*|portal\w*|aplikacj\w*|olx)|bezposrednio|na konto|na telefon|blik\w*|zaliczk\w*|zadatek|z gory|off platform|outside|directly|in advance|vorkasse|direkt|(?:mi|me|mir) \d+ (?:zl|pln|eur|euro))\b/.test(clause)) found.add('payment')
    }
  }
  return [...found]
}

export type EventDiscovery = EventSearchResult & { saved: boolean }
export function sourceHeading(response: EventDiscovery, secondary: boolean) {
  if (response.saved) return t('Terminy z zapisanych stron', 'Dates from saved pages')
  if (response.status === 'unavailable') return t('Wyszukiwarka niedostępna', 'Search unavailable')
  if (response.status === 'invalid') return t('Sprawdź wpisane dane', 'Check your search')
  if (!response.sources.length) return secondary ? t('Brak potwierdzenia odsprzedaży', 'No resale source found')
    : t('Nie udało się potwierdzić terminu', 'No date confirmed')
  if (response.status === 'undated') return t('Źródła bez pełnej daty', 'Pages without a full date')
  return secondary ? t('Źródła odsprzedaży', 'Resale sources') : t('Terminy w źródłach', 'Dates in event listings')
}

export async function discoverEvents(query: EventQuery, secondary: boolean, signal: AbortSignal, lookup = publicEvents): Promise<EventDiscovery> {
  const search = { ...query, event: (query.event || 'wydarzenia') + (secondary ? ' odsprzedaż' : '') }
  const saved = () => secondary ? [] : savedEventSources(search)
  let response: EventSearchResult
  try {
    response = await lookup(search, signal)
  } catch (reason) {
    if (signal.aborted || !saved().length) throw reason
    response = { message: '', sources: [] }
  }
  signal.throwIfAborted()
  // Saved pages can prove an event was announced, never that someone is reselling a ticket.
  const fallback = (response.sources.length && response.status !== 'undated') || response.status === 'invalid'
    || response.message.startsWith('Podaj tylko') ? [] : saved()
  return fallback.length ? {
    saved: true, sources: fallback, status: 'dated',
    message: 'Zapis z 12.12.2026. Aktualną dostępność sprawdź u wystawcy.',
  } : { ...response, saved: response.saved === true }
}
