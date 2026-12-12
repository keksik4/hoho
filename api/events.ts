import { z } from 'zod';
import { eventDomains, eventLimits, isEventUrl, type EventSearchResult, type EventSource } from '../shared/events.ts';
import { containsPrivateData } from './privacy.ts';

type Search = (query: string, domains: string[]) => Promise<EventSource[]>;
const fields = z.strictObject({
  event: z.string().min(2).max(eventLimits.event),
  city: z.string().min(2).max(eventLimits.city),
});
const unavailable = 'Wyszukiwarka wydarzeń jest teraz niedostępna. Spróbuj ponownie później.';
const empty = (message: string): EventSearchResult => ({ sources: [], message });
const words = (value: string) => value.normalize('NFKD').toLowerCase().replace(/ł/g, 'l').replace(/ß/g, 'ss')
  .replace(/[\p{M}'’]/gu, '').replace(/[^\p{L}\d]+/gu, ' ').trim();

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

const cities = [
  ['warszawa', 'warsaw', 'warszawie'], ['krakow', 'cracow', 'krakowie'], ['lodz', 'lodzi'],
  ['gdynia', 'gdyni'], ['gdansk', 'gdansku'], ['poznan', 'poznaniu'], ['wroclaw', 'wroclawiu'],
  ['londyn', 'london'], ['nowy jork', 'new york'], ['wieden', 'vienna', 'wien'],
  ['paryz', 'paris'], ['monachium', 'munich', 'munchen'], ['praga', 'prague', 'praha'], ['rzym', 'rome', 'roma'],
];
const generic = new Set(['koncert', 'concert', 'festival', 'festiwal', 'wydarzenie', 'bilety', 'tickets', 'trasa', 'tour', 'w', 'na', 'the']);

function source(row: EventSource, event: string, city: string): EventSource | undefined {
  if (!row || !isEventUrl(row.url) || typeof row.title !== 'string' || row.title.length > 300 ||
      /[\p{C}<>@]|(?:https?:|www\.)|&#?\w+;/iu.test(row.title.replace(/&(?:nbsp|amp|quot|#39|#x27);/gi, ''))) return;
  const title = row.title.normalize('NFKC').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"').replace(/&#(?:39|x27);/gi, "'").replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
  if (title.length < 3 || title.length > eventLimits.title || /[<>@]/.test(title) ||
      containsPrivateData(title) || unsafe(title)) return;
  const url = new URL(row.url);
  const host = url.hostname.replace(/^www\./, '');
  if (/\b[\w.-]+\.(?:com|pl|org|io|net|me|co|de|uk|xyz|app|info)\b/i.test(title.toLowerCase().replaceAll(host, ''))) return;
  const path = decodeURIComponent(url.pathname) + ' ' + (url.searchParams.get('city') ?? '');
  if (unsafe(path)) return;
  const names = words(event).split(' ');
  const key = names.filter(word => !generic.has(word));
  const evidence = ' ' + words(title + ' ' + path) + ' ';
  const wanted = key.length ? key : names;
  if (!wanted.every(word => evidence.includes(' ' + word + ' ')) ||
      !wanted.some(word => /\p{L}/u.test(word) && (' ' + words(title) + ' ').includes(' ' + word + ' '))) return;
  const year = names.find(word => /^20\d{2}$/.test(word));
  if (year && /\b20\d{2}\b/.test(title) && !title.includes(year)) return;
  const place = words(city);
  const variants = cities.find(group => group.includes(place)) ?? [place];
  if (url.searchParams.has('city') && !variants.includes(words(url.searchParams.get('city')!))) return;
  const venueCity = host === 'opener.pl' ? 'gdynia' : host === 'lodzsummerfestival.pl' ? 'lodz' : undefined;
  if (venueCity ? !variants.includes(venueCity) : !variants.some(v => evidence.includes(' ' + v + ' '))) return;
  return { title, url: url.href };
}

// This is source discovery, independent of the local ticket register and ownership verdict.
export async function findEvents(input: unknown, search?: Search): Promise<EventSearchResult> {
  const parsed = fields.safeParse(input);
  const event = parsed.success && label(parsed.data.event, false);
  const city = parsed.success && label(parsed.data.city, true);
  if (!event || !city) return empty('Podaj tylko nazwę wydarzenia i miasto. Pomiń linki, kody i dane osobowe.');
  if (!search) return empty(unavailable);
  const unique = new Map<string, EventSource>();
  try {
    const results = await search(event + ' ' + city, [...eventDomains]);
    if (!Array.isArray(results)) return empty(unavailable);
    for (const candidate of results.slice(0, 30)) {
      const match = source(candidate, event, city);
      if (!match) continue;
      const key = match.url.replace(/^https:\/\/www\./, 'https://').replace(/\/$/, '');
      if (!unique.has(key)) unique.set(key, match);
      if (unique.size === eventLimits.sources) break;
    }
  } catch {
    return empty(unavailable);
  }
  if (!unique.size) return empty('Brak pasujących źródeł. Sprawdź nazwę wydarzenia i miasto lub dopisz rok.');
  return {
    sources: [...unique.values()],
    message: 'Sprawdź datę i miejsce w podanych źródłach. Informacje o wydarzeniu nie potwierdzają autentyczności biletu.',
  };
}
