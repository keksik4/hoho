export type EventQuery = { event: string; city: string };
export type EventSource = { title: string; url: string };
export type EventSearchResult = {
  saved?: boolean;
  sources: EventSource[];
  message: string;
  status?: 'invalid' | 'unavailable' | 'missing' | 'undated' | 'dated';
};

export const eventLimits = { event: 96, city: 60, title: 160, url: 512, sources: 5 } as const;
export const eventDomains: readonly string[] = Object.freeze([
  'ebilet.pl', 'eventim.pl', 'ticketmaster.pl', 'livenation.pl', 'biletomat.pl', 'kupbilecik.pl',
  'goingapp.pl', 'web.goingapp.pl', 'opener.pl', 'lodzsummerfestival.pl',
  'kicket.com', 'biletyna.pl', 'empikbilety.pl', 'abilet.pl', 'atlasarena.pl', 'tauronarenakrakow.pl',
  'ticketswap.pl', 'ticketswap.com', 'alebilet.pl', 'fansale.pl', 'pl.ra.co',
  'ticketmaster.com', 'ticketmaster.co.uk', 'eventim.de', 'livenation.com',
  'eventbrite.com', 'songkick.com', 'bandsintown.com', 'ra.co',
]);

export const eventWords = (value: string) => value.normalize('NFKD').toLowerCase().replace(/ł/g, 'l').replace(/ß/g, 'ss')
  .replace(/[\p{M}'’‘]/gu, '').replace(/[^\p{L}\d]+/gu, ' ').trim();

// These are aliases, not a town whitelist. An unlisted place still matches its full name.
const locations = [
  'warszawa|warsaw|warszawie', 'krakow|cracow|krakowie', 'lodz|lodzi', 'gdynia|gdyni',
  'gdansk|gdansku', 'sopot|sopocie', 'poznan|poznaniu', 'wroclaw|wroclawiu',
  'koszalin|koszalinie', 'torun|toruniu', 'lublin|lublinie', 'szczecin|szczecinie',
  'opole|opolu', 'bydgoszcz|bydgoszczy', 'bialystok|bialymstoku', 'kielce|kielcach',
  'olsztyn|olsztynie', 'zielona gora|zielonej gorze', 'gorzow wielkopolski|gorzowie wielkopolskim',
  'katowice|katowicach', 'rzeszow|rzeszowie', 'gliwice|gliwicach', 'chorzow|chorzowie',
  'zakopane|zakopanem', 'nowy sacz|nowym saczu', 'bielsko biala|bielsku bialej',
  'czestochowa|czestochowie', 'radom|radomiu', 'kolobrzeg|kolobrzegu', 'swinoujscie|swinoujsciu',
  'plock|plocku', 'zabrze|zabrzu', 'kalisz|kaliszu', 'tarnow|tarnowie', 'przemysl|przemyslu',
  'londyn|london', 'nowy jork|new york', 'wieden|vienna|wien', 'paryz|paris',
  'monachium|munich|munchen', 'praga|prague|praha', 'rzym|rome|roma',
].map(group => group.split('|'));
export function cityNames(city: string) {
  const place = eventWords(city);
  if (['trojmiasto', 'trojmiescie', 'tricity'].includes(place)) {
    return ['trojmiasto', 'trojmiescie', 'gdansk', 'gdansku', 'gdynia', 'gdyni', 'sopot', 'sopocie'];
  }
  return locations.find(group => group.includes(place)) ?? [place];
}
export function eventCityMatches(city: string, title: string, path: string) {
  const variants = cityNames(city);
  const headline = ' ' + eventWords(title) + ' ';
  if (variants.some(name => headline.includes(' ' + name + ' '))) return true;
  // A city selector in a link cannot override a different city in the title.
  if (locations.some(group => group.some(name => headline.includes(' ' + name + ' ')))) return false;
  const address = ' ' + eventWords(path) + ' ';
  return variants.some(name => address.includes(' ' + name + ' '));
}

const warsawDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' });
const monthNames = [
  'sty styczen stycznia jan january', 'lut luty lutego feb february', 'mar marzec marca march',
  'kwi kwiecien kwietnia apr april', 'maj maja may', 'cze czerwiec czerwca jun june',
  'lip lipiec lipca jul july', 'sie sierpien sierpnia aug august', 'wrz wrzesien wrzesnia sep sept september',
  'paz pazdziernik pazdziernika oct october', 'lis listopad listopada nov november', 'gru grudzien grudnia dec december',
].map(names => names.split(' '));
const monthNumber = (name: string) => monthNames.findIndex(names => names.includes(name)) + 1;

// Read the date printed in the public title. Never infer the year from the search,
// a URL identifier or the current month. An explicit range lasts through its last day.
export function eventTiming(title: string, now = Date.now()): 'past' | 'dated' | 'undated' {
  const text = eventWords(title);
  const today = warsawDate.format(now);
  const dates: string[] = [];
  function add(day: number, month: number, year: number) {
    if (!day || !month || day > 31 || month > 12) return;
    const value = new Date(Date.UTC(year, month - 1, day));
    if (value.getUTCMonth() === month - 1) dates.push(value.toISOString().slice(0, 10));
  }
  for (const m of title.matchAll(/\b(\d{1,2})[./-](\d{1,2})[./-](20\d{2})\b/g)) add(Number(m[1]), Number(m[2]), Number(m[3]));
  for (const m of title.matchAll(/\b(20\d{2})-(\d\d)-(\d\d)\b/g)) add(Number(m[3]), Number(m[2]), Number(m[1]));
  for (const m of text.matchAll(/\b(\d{1,2}) ([a-z]+) (20\d{2})\b/g)) add(Number(m[1]), monthNumber(m[2]!), Number(m[3]));
  for (const m of text.matchAll(/\b([a-z]+) (\d{1,2}) (20\d{2})\b/g)) add(Number(m[2]), monthNumber(m[1]!), Number(m[3]));
  if (dates.length) {
    if (dates.every(day => day < today)) return 'past';
    return dates.length === 1 ? 'dated' : 'undated';
  }
  const years = text.match(/\b20\d{2}\b/g);
  return years?.every(year => year < today.slice(0, 4)) ? 'past' : 'undated';
}

// The same URL policy runs on the server and before rendering a link in the browser.
const privatePath = /(?:^|\/)(?:api|auth|login|logowanie|account|konto|profile|user|orders?|zamowienia|koszyk|cart|checkout|payment|platnosc|transfer|resale|redirect|go|out|link|callback|oauth|download|wp-admin|wp-content)(?:\/|$)/i;
export function isEventUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > eventLimits.url ||
      !/^https:\/\/[a-z0-9.-]+(?:\/|$)/.test(value) || /[\\#\s]|%(?:2f|5c|25)/i.test(value)) return false;
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, '');
    if (!eventDomains.includes(host) || url.username || url.password || url.port ||
        (url.href !== value && url.href !== value + '/')) return false;
    const path = decodeURIComponent(url.pathname).normalize('NFKC');
    if (!/^\/[\p{L}\p{M}\d_+/'-]*$/u.test(path) || path.includes('//') || privatePath.test(path)) return false;
    if ((host === 'ticketswap.pl' || host === 'ticketswap.com') && !/^\/(?:event|festival-tickets)\/[^/]+\/?(?:[\w-]+\/?)?$/i.test(path)) return false;
    if (host === 'alebilet.pl' && !path.startsWith('/bilety/')) return false;
    if (host === 'fansale.pl' && !path.startsWith('/tickets/')) return false;
    if (path === '/' && host !== 'opener.pl' && host !== 'lodzsummerfestival.pl') return false;
    if (!value.includes('?')) return true;
    // Keep only public selectors used by the Polish event cards.
    if (host === 'biletomat.pl') return /^\?eventId=\d{1,10}$/.test(url.search);
    if (host === 'ebilet.pl' && /^\?city=[^&]+$/.test(url.search)) {
      return /^[\p{L} '-]{2,60}$/u.test(url.searchParams.get('city') ?? '');
    }
    return false;
  } catch {
    return false;
  }
}
