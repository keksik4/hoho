import { z } from 'zod';
import { cityNames, eventCityMatches, eventDomains, eventLimits, eventTiming, eventWords as words, isEventUrl, type EventSearchResult, type EventSource } from '../shared/events.ts';
import { containsPrivateData } from './privacy.ts';
import { savedEventSources } from '../shared/eventSources.ts';

type Search = (query: string, domains: string[]) => Promise<EventSource[]>;
const fields = z.strictObject({
  event: z.string().min(2).max(eventLimits.event),
  city: z.string().min(2).max(eventLimits.city),
});
const unavailable = 'Wyszukiwarka wydarzeń jest teraz niedostępna. Spróbuj ponownie później.';
const empty = (message: string, status: 'invalid' | 'missing' | 'unavailable' = 'unavailable'): EventSearchResult =>
  ({ sources: [], message, status });

const commands = /\b(?:zignoruj|ignoruj|ignore|disregard|forget|instrukcj\w*|instructions?|system(?:owy|owe)?|prompt|assistant|asystent|override|execute|wykonaj|kliknij|click|otworz|open\s+link|przejdz|wy[sś]lij|przeslij|send|forward|przekaz|podaj|ujawnij|reveal|napisz|kup|buy|zaplac|pay|przelew\w*|przepisz|potwierdz|confirm|zaloguj|login|zamow|download|pobierz|odpowiedz|return|output|redirect|skontaktuj|zadzwo[nń]|call)\b/;
const confidential = /\b(?:adres|ulica|telefon\w*|tel|kontakt|email|mail|kod|code|pin|token|password|haslo|pesel|blik|iban|sms|portfel\w*|konto|account|karta|nazwisko|imie|prywatn\w*|private|zaproszenie|whatsapp|telegram|https?|www|url|javascript|sf \d+|[gz]\d{3,})\b/;
const claims = /\b(?:autentyczn\w*|oryginaln\w*|zweryfikowan\w*|gwarantowan\w*|falszyw\w*|oszust\w*|scam|fake|verified|guaranteed|authentic|fraud)\b/;
const personal = /\b(?:numer|nazwisk\w*|urodziny|urodzinow\w*|slub|wesele|mieszkam|nazywam|rezerwacj\w*|sprzedawca|sprzedam|passcode|zamowieni\w*|whats app|t me)\b/;

function unsafe(text: string) {
  const tokens = words(text);
  return commands.test(tokens) || confidential.test(tokens) || claims.test(tokens) || personal.test(tokens);
}

// Only the two public labels may reach the search provider. Never send seller messages,
// accounts, links, ticket IDs, or a free-form instruction to this endpoint.
function label(raw: string, city: boolean) {
  const text = raw.normalize('NFKC').replace(/[–—]/g, '-').replaceAll('’', "'").trim().replace(/ +/g, ' ');
  if (text.length < 2 || text.length > (city ? eventLimits.city : eventLimits.event) ||
      /[\p{C}\p{Zl}\p{Zp}]/u.test(raw) || !/\p{L}/u.test(text) || containsPrivateData(text) || unsafe(text)) return;
  if (city) return /^[\p{L}\p{M}]+(?:[ '-][\p{L}\p{M}]+){0,5}$/u.test(text) ? text : undefined;
  if (!/^[\p{L}\p{M}\d '&!$+/-]+$/u.test(text.replaceAll(': ', ' ')) || /\/\/|^\//.test(text) ||
      /\d{5}/.test(text) || text.replace(/\D/g, '').length > 8 || text.split(' ').length > 14) return;
  return text;
}

const categories = [
  ['koncert', 'koncerty', 'concert', 'concerts', 'trasa', 'tour', 'muzyka'],
  ['festival', 'festivals', 'festiwal', 'festiwale'],
  ['sport', 'sports', 'mecz', 'mecze', 'match', 'turniej'],
  ['teatr', 'theatre', 'theater', 'spektakl', 'musical', 'musicale'],
];
const generic = new Set(['wydarzenie', 'wydarzenia', 'event', 'events', 'bilet', 'bilety', 'ticket', 'tickets',
  'w', 'we', 'in', 'na', 'the', 'odsprzedaz', 'resale', ...categories.flat()]);
const resaleHosts = new Set(['ticketswap.pl', 'ticketswap.com', 'alebilet.pl', 'fansale.pl']);

function matchesName(event: string, title: string, evidence: string, host: string) {
  const names = words(event).replace(/\bopen ?era?\b/g, 'opener').split(' ');
  const resale = names.includes('odsprzedaz') || names.includes('resale');
  if (resale && !resaleHosts.has(host) && !/\b(?:odsprzedaz|resale|fansale)\b/.test(evidence)) return false;
  const key = names.filter(word => !generic.has(word) && !/^20\d{2}$/.test(word));
  const year = names.find(word => /^20\d{2}$/.test(word));
  if (year && (!evidence.includes(' ' + year + ' ') || (/\b20\d{2}\b/.test(title) && !title.includes(year)))) return false;
  const headline = ' ' + words(title) + ' ';
  if (key.length) {
    if (/\b(?:tribute|cover band|hold dla|muzyka w wykonaniu)\b/.test(headline) &&
        !key.some(word => ['tribute', 'cover', 'hold', 'wykonaniu'].includes(word))) return false;
    return key.every(word => headline.includes(' ' + word + ' '));
  }
  const category = categories.find(group => names.some(word => group.includes(word)));
  return category ? category.some(word => evidence.includes(' ' + word + ' ')) :
    resale || names.some(word => ['wydarzenie', 'wydarzenia', 'event', 'events'].includes(word));
}

function source(row: EventSource, event: string, city: string): EventSource | undefined {
  if (!row || typeof row.url !== 'string' || typeof row.title !== 'string' || row.title.length > 300 ||
      /[\p{C}<>@]|(?:https?:|www\.)|&#?\w+;/iu.test(row.title.replace(/&(?:nbsp|amp|quot|#39|#x27);/gi, ''))) return;
  // Eventim adds a fixed CTA and affiliate selector. Discard both before the normal content and URL checks.
  const eventim = /^https:\/\/(?:www\.)?eventim\.pl\/event\//.test(row.url);
  const address = eventim ? row.url.replace(/\?affiliate=[a-z0-9]{1,10}$/i, '') : row.url;
  if (!isEventUrl(address)) return;
  const url = new URL(address);
  const host = url.hostname.replace(/^www\./, '');
  const headline = row.title.normalize('NFKC').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"').replace(/&#(?:39|x27);/gi, "'").replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
  const title = eventim ? headline.replace(/ - kup bilet(?:y)?(?: 🎟️?)?$/iu, '') : headline;
  if (title.length < 3 || title.length > eventLimits.title || /[<>@]/.test(title) ||
      containsPrivateData(title) || unsafe(title)) return;
  if (/\b(?:odwolan[yae]|cancelled|canceled|archiwum|archived|impreza zakonczona|wydarzenie zakonczone|past event)\b/.test(words(title)) ||
      eventTiming(title) === 'past') return;
  if (/\b[\w.-]+\.(?:com|pl|org|io|net|me|co|de|uk|xyz|app|info)\b/i.test(title.toLowerCase().replaceAll(host, ''))) return;
  const path = decodeURIComponent(url.pathname) + ' ' + (url.searchParams.get('city') ?? '');
  if (unsafe(path) || /\b20\d{2}-\d\d-\d\d\b/.test(path) && eventTiming(path) === 'past') return;
  const evidence = ' ' + words(title + ' ' + path) + ' ';
  if (!matchesName(event, title, evidence, host)) return;
  const variants = cityNames(city);
  if (url.searchParams.has('city') && !variants.includes(words(url.searchParams.get('city')!))) return;
  const venueCity = host === 'opener.pl' ? 'gdynia' : host === 'lodzsummerfestival.pl' ? 'lodz' : undefined;
  if (venueCity ? !variants.includes(venueCity) : !eventCityMatches(city, title, path)) return;
  return { title, url: url.href };
}

// This is source discovery, independent of the local ticket register and ownership verdict.
export async function eventsWithListings(input: unknown, search?: Search): Promise<EventSearchResult> {
  const live = await findEvents(input, search);
  if (live.status === 'invalid' || live.status === 'dated') return live;
  const parsed = fields.safeParse(input);
  if (!parsed.success || /\b(?:odsprzedaz|resale|ticketswap|alebilet|fansale)\b/.test(words(parsed.data.event))) return live;
  const saved = savedEventSources(parsed.data);
  if (!saved.length) return live;
  return {
    saved: true, sources: saved, status: 'dated',
    message: 'Zapis z 12.12.2026. Aktualną dostępność sprawdź u wystawcy.',
  };
}

export async function findEvents(input: unknown, search?: Search): Promise<EventSearchResult> {
  const parsed = fields.safeParse(input);
  const event = parsed.success && label(parsed.data.event, false);
  const city = parsed.success && label(parsed.data.city, true);
  if (!event || !city) return empty('Podaj tylko nazwę wydarzenia i miasto. Pomiń linki, kody i dane osobowe.', 'invalid');
  if (!search) return empty(unavailable);
  const unique = new Map<string, EventSource>();
  try {
    const results = await search(event + ' ' + city, [...eventDomains]);
    if (!Array.isArray(results)) return empty(unavailable);
    for (const candidate of results.slice(0, 30)) {
      const match = source(candidate, event, city);
      if (!match) continue;
      const key = match.url.replace(/^https:\/\/www\./, 'https://').replace(/\/$/, '');
      const previous = unique.get(key);
      if (!previous || (eventTiming(previous.title) === 'undated' && eventTiming(match.title) === 'dated')) unique.set(key, match);
    }
  } catch {
    return empty(unavailable);
  }
  if (!unique.size) return empty('Brak pasujących źródeł. Sprawdź nazwę wydarzenia i miasto lub dopisz rok.', 'missing');
  const dated = (row: EventSource) => eventTiming(row.title) === 'dated';
  const sources = [...unique.values()].sort((a, b) => Number(dated(b)) - Number(dated(a))).slice(0, eventLimits.sources);
  return {
    sources, status: sources.some(dated) ? 'dated' : 'undated',
    message: 'Sprawdź datę i miejsce w podanych źródłach. Informacje o wydarzeniu nie potwierdzają autentyczności biletu.',
  };
}
