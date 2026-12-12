import type { CatalogOffer } from '../shared/shop.ts';
import { market } from './market.ts';

type Quote = { priceGrosz: number; checkedAt: string };
export type Refresh = (offers: CatalogOffer[]) => Promise<Map<string, Quote>>;
type Card = { url: string; store: string; brand: string; title: string; sku: string | undefined };
type Fields = Record<string, unknown>;

const maxBytes = 3 * 1024 * 1024;
const ttl = 15 * 60 * 1000;
const maxWait = 3000;
const skuInPath: Record<string, RegExp> = {
  'MediaMarkt': /-(\d+)\.html$/,
  'x-kom': /^\/p\/(\d+)-/,
  'Sony Centre': /\/(\d{13})\//,
  'JBL': /^\/([\w-]+)\.html$/,
  'IKEA': /-(\d{8})\/$/,
  'Komputronik': /^\/product\/(\d+)\//,
  'Empik': /,p(\d+),/,
};

// Capture only validated catalog literals at startup. Neither the URL nor the request headers
// are ever built from a search, a model response, an account or a client-supplied link.
const cards = new Map<string, Card>();
for (const item of market) {
  for (const { url, store, condition } of item.offers) {
    // A marketplace product page may silently switch the selected merchant.
    if (condition !== 'new' || store.includes(' / ') || new URL(url).search) continue;
    const pattern = skuInPath[store];
    const sku = pattern?.exec(new URL(url).pathname)?.[1];
    if (pattern && !sku) continue;
    cards.set(url, { url, store, sku, brand: item.brand, title: item.title });
  }
}

function fields(data: unknown): data is Fields {
  return typeof data === 'object' && data !== null && !Array.isArray(data);
}

function amount(value: unknown) {
  if (typeof value !== 'string' && typeof value !== 'number') return;
  const match = /^(0|[1-9]\d{0,5})(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!match) return;
  const grosz = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return grosz > 0 && grosz <= 10_000_000 ? grosz : undefined;
}

function schemaTerm(value: unknown, term: string) {
  return value === term || value === 'https://schema.org/' + term || value === 'http://schema.org/' + term;
}

export function price(offer: Fields, card: Pick<Card, 'store'>) {
  if (offer['@type'] !== 'Offer' || offer.priceCurrency !== 'PLN' ||
      !schemaTerm(offer.availability, 'InStock') ||
      (offer.itemCondition !== undefined && !schemaTerm(offer.itemCondition, 'NewCondition')) ||
      ['eligibleQuantity', 'eligibleTransactionVolume', 'validForMemberTier', 'businessFunction',
        'lowPrice', 'highPrice', 'priceType', 'validFrom', 'validThrough'].some(key => key in offer)) return;
  if (offer.priceValidUntil !== undefined) {
    const until = offer.priceValidUntil;
    if (typeof until !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(until) || !Number.isFinite(Date.parse(until)) ||
        new Date(until).toISOString().slice(0, 10) !== until || until < new Date().toISOString().slice(0, 10)) return;
  }
  const main = amount(offer.price);
  if (!main) return;
  // MediaMarkt exposes extras, loyalty rewards and prices for members alongside the full price.
  // Never search recursively for a price, or use an add-on or instalment as the product price.
  if ('priceSpecification' in offer) {
    if (card.store !== 'MediaMarkt' || !Array.isArray(offer.priceSpecification)) return;
    const ordinary = offer.priceSpecification.filter((row: unknown) => fields(row) &&
      row['@type'] === 'UnitPriceSpecification' && row.name === 'Standard price (non-loyalty members)' &&
      fields(row.validForMemberTier) && row.validForMemberTier.name === 'Non-loyalty members');
    const [regular] = ordinary;
    if (ordinary.length !== 1 || !fields(regular) || regular.priceCurrency !== 'PLN' ||
        amount(regular.price) !== main) return;
  }
  return main;
}

const normalize = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');

function productPrice(product: Fields, card: Card) {
  const { sku, name, offers } = product;
  if (!fields(offers) || typeof name !== 'string' || !normalize(name).includes(normalize(card.brand)) ||
      (typeof sku !== 'string' && typeof sku !== 'number') || !/^[\w.-]{1,80}$/.test(String(sku))) return;
  if (card.sku ? card.sku !== String(sku) : !normalize(name).includes(normalize(card.title))) return;
  if (product.url !== card.url && offers.url !== card.url) return;
  if ((product.url !== undefined && product.url !== card.url) ||
      (offers.url !== undefined && offers.url !== card.url) ||
      (offers.sku !== undefined && String(offers.sku) !== String(sku))) return;
  return price(offers, card);
}

// Only the canonical page and one primary JSON-LD product count. Ignore nested recommendations,
// script bodies, variant arrays and all free text. No script is executed and no linked URL is fetched.
function parse(html: string, card: Card) {
  const prefix = html.slice(0, 512 * 1024);
  const begin = /<head\b[^<>]*>/i.exec(prefix);
  const end = prefix.search(/<\/head\s*>/i);
  if (!begin || end < begin.index) return;
  const head = prefix.slice(begin.index + begin[0].length, end);
  const canonical: string[] = [];
  const products: Fields[] = [];
  const tags = /<!--|<script\b([^<>]*)>|<link\b([^<>]*)>/gi;
  const close = /<\/script\s*>/gi;
  for (let tag = tags.exec(head); tag; tag = tags.exec(head)) {
    const [opening, attrs, link] = tag;
    if (opening === '<!--') {
      const endComment = head.indexOf('-->', tags.lastIndex);
      if (endComment < 0) return;
      tags.lastIndex = endComment + 3;
      continue;
    }
    if (link && /\srel\s*=\s*["']canonical["']/i.test(link)) {
      canonical.push(link.match(/\shref\s*=\s*["']([^"']+)["']/i)?.[1] ?? '');
    }
    if (attrs === undefined) continue;
    const start = tags.lastIndex;
    close.lastIndex = start;
    const closing = close.exec(head);
    if (!closing) return;
    tags.lastIndex = close.lastIndex;
    if (!/\stype\s*=\s*["']application\/ld\+json["']/i.test(attrs) || /\ssrc\s*=/i.test(attrs)) continue;
    let data: unknown;
    try { data = JSON.parse(head.slice(start, closing.index)); } catch { return; }
    for (const row of Array.isArray(data) ? data : [data]) {
      if (!fields(row) || typeof row['@context'] !== 'string' || !/^https?:\/\/schema\.org\/?$/.test(row['@context'])) continue;
      const main = row['@type'] === 'BuyAction' && card.store === 'MediaMarkt' ? row.object : row;
      if (fields(main) && (main['@type'] === 'Product' || main['@type'] === 'ProductGroup')) products.push(main);
    }
  }
  if (canonical.length !== 1 || canonical[0] !== card.url || products.length !== 1) return;
  return productPrice(products[0]!, card);
}

async function pagePrice(card: Card, signal: AbortSignal, blocked: Map<string, number>) {
  const response = await fetch(card.url, {
    method: 'GET', headers: { Accept: 'text/html' }, redirect: 'error',
    credentials: 'omit', referrerPolicy: 'no-referrer', signal,
  });
  if (response.status === 403 || response.status === 429) blocked.set(card.store, Date.now() + ttl);
  const reader = response.body?.getReader();
  if (!reader) return;
  const cancel = () => { void reader.cancel().catch(() => undefined); };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    const type = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
    if (response.status !== 200 || response.redirected || response.url !== card.url ||
        type !== 'text/html' || Number(response.headers.get('content-length')) > maxBytes) return;
    let size = 0;
    const chunks: Uint8Array[] = [];
    while (!signal.aborted) {
      const part = await reader.read();
      if (signal.aborted) return;
      if (part.done) {
        const html = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
        const priceGrosz = parse(html, card);
        return priceGrosz ? { priceGrosz, checkedAt: new Date().toISOString() } : undefined;
      }
      size += part.value.byteLength;
      if (size > maxBytes) return;
      chunks.push(part.value);
    }
    return undefined;
  } finally {
    signal.removeEventListener('abort', cancel);
    cancel();
  }
}

export function publicPrices(): Refresh {
  const cache = new Map<string, { expires: number; quote: Quote | undefined }>();
  const blocked = new Map<string, number>();
  const active = new Map<string, Promise<Quote | undefined>>();
  const busy = new Set<string>();

  function request(card: Card, signal: AbortSignal) {
    const { url, store } = card;
    const saved = cache.get(url);
    if (saved && saved.expires > Date.now()) return saved.quote;
    const shared = active.get(url);
    if (shared) return shared;
    if ((blocked.get(store) ?? 0) > Date.now() || busy.size >= 3 || busy.has(store)) return;
    busy.add(store);
    const task = pagePrice(card, signal, blocked).catch(() => undefined).then(quote => {
      active.delete(url);
      busy.delete(store);
      cache.set(url, { expires: Date.now() + ttl, quote });
      return quote;
    });
    active.set(url, task);
    return task;
  }

  return async offers => {
    const todo: Card[] = [];
    for (const offer of offers.slice(0, 6)) {
      const card = cards.get(offer.url);
      if (card && offer.condition === 'new' && offer.store === card.store && !todo.includes(card)) todo.push(card);
    }
    const result = new Map<string, Quote>();
    if (!todo.length) return result;
    const controller = new AbortController();
    const { signal } = controller;
    const stop = Promise.withResolvers<void>();
    const timer = setTimeout(() => { controller.abort(); stop.resolve(); }, maxWait);
    async function worker() {
      while (todo.length && !signal.aborted) {
        const i = todo.findIndex(c => !busy.has(c.store) || active.has(c.url) || (cache.get(c.url)?.expires ?? 0) > Date.now());
        if (i < 0) return;
        const card = todo.splice(i, 1)[0]!;
        const quote = await request(card, signal);
        if (quote && !signal.aborted) result.set(card.url, { ...quote });
      }
    }
    try {
      // One shared deadline, one request per store at a time, at most three across the instance.
      await Promise.race([Promise.all([worker(), worker(), worker()]), stop.promise]);
    } finally { clearTimeout(timer); }
    return result;
  };
}
