import { eventLimits, isEventUrl, type EventQuery, type EventSearchResult } from '../../shared/events.ts'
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
  const town = fold(city)
  const id = /^\s*([a-z]{2,6})[- ](\d{1,8})\s*$/i.exec(event)
  const terms = fold(event).split(' ').filter(x => !['bilet','bilety','na','odkupie','odsprzedaz','z','w','do','uzywany',
    'ticket','tickets','for','in','resale'].includes(x))
  for (const o of listings) {
    if (id && o.ticketId.toLowerCase() !== (id[1] + '-' + id[2]).toLowerCase()) continue
    if (town && !fold(o.city).includes(town)) continue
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
  return x.sources.every(s => s && typeof s === 'object' && typeof s.title === 'string'
    && !!s.title.trim() && s.title.length <= eventLimits.title && isEventUrl(s.url))
}

export const publicEvents = (query: EventQuery, signal: AbortSignal) => request('events', validEvents, query, signal)

export async function discoverEvents(query: EventQuery, secondary: boolean, signal: AbortSignal, lookup = publicEvents) {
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
  const fallback = response.sources.length || response.message.startsWith('Podaj tylko') ? [] : saved()
  return fallback.length ? {
    saved: true, sources: fallback,
    message: 'Zapis z 12.12.2026. Aktualną dostępność sprawdź u wystawcy.',
  } : { ...response, saved: false }
}
