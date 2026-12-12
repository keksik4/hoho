export type EventQuery = { event: string; city: string };
export type EventSource = { title: string; url: string };
export type EventSearchResult = { sources: EventSource[]; message: string };

export const eventLimits = { event: 96, city: 60, title: 160, url: 512, sources: 5 } as const;
export const eventDomains: readonly string[] = Object.freeze([
  'ebilet.pl', 'eventim.pl', 'ticketmaster.pl', 'livenation.pl', 'biletomat.pl', 'kupbilecik.pl',
  'goingapp.pl', 'web.goingapp.pl', 'opener.pl', 'lodzsummerfestival.pl',
  'ticketmaster.com', 'ticketmaster.co.uk', 'eventim.de', 'livenation.com',
  'eventbrite.com', 'songkick.com', 'bandsintown.com', 'ra.co',
]);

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
