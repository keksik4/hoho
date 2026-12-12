import type { CatalogOffer, Rating } from '../shared/shop.ts';
import { imageOrigins } from './market.ts';
import { containsPrivateData } from './privacy.ts';
import { price } from './public-prices.ts';

export type WebOffer = { title: string; brand: string; offer: CatalogOffer };
type Fields = Record<string, unknown>;
type StoreForHost = (hostname: string) => string | undefined;
type Page = { canonical: string; meta: Map<string, string>; rows: Fields[] };

const maxBytes = 3 * 1024 * 1024;
const blocked = new Map<string, number>();
const productPaths: Record<string, RegExp> = {
  'sportano.pl': /^\/p\/\d{3,10}\/[a-z0-9-]{4,190}$/,
  'skisport.pl': /^\/[a-z0-9-]{6,190}-\d{4,9}$/,
  'www.abcfitness.pl': /^\/(?:[a-z0-9-]+-c\d+\/){1,5}[a-z0-9-]{6,190}-p\d{3,9}$/,
  'mediamarkt.pl': /^\/pl\/product\/_[\w-]+-\d{6,10}\.html$/,
  'www.komputronik.pl': /^\/product\/\d+\/[\w-]+\.html$/,
  'www.ikea.com': /^\/pl\/pl\/p\/[\w-]+-\d{8}\/$/,
  'www.empik.com': /^\/[\w-]+,p\d{6,12},[\w-]+-p$/,
  'www.nike.com': /^\/pl\/t\/[\w-]+\/[a-z0-9]+-[a-z0-9]+$/i,
  'www.x-kom.pl': /^\/p\/\d+-[\w-]+\.html$/,
  'www.euro.com.pl': /^\/[\w-]+\/[\w-]+\.bhtml$/,
  'www.mediaexpert.pl': /^\/(?:[\w-]+\/){2,6}[\w-]{6,}$/,
  'www.decathlon.pl': /^\/p\/[\w-]+\/\d+\/[\w-]+$/,
  'scentre.pl': /^\/produkt\/sony\/\d{13}\/[\w-]+\.html$/,
  'www.thule.com': /^\/pl-pl\/(?:[\w-]+\/){1,5}[\w-]+-_-\d+$/,
  'www.zooplus.pl': /^\/shop\/(?:[\w-]+\/){1,6}\d+$/,
  '4f.com.pl': /^\/[\w-]+-\w+\.html$/,
  'pl.jbl.com': /^\/[\w-]+\.html$/,
  'czytio.pl': /^\/[\w-]+\/\d+\/[\w-]+$/,
  'www.alsen.pl': /^\/[\w-]+-[\w-]+$/,
};

function fields(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function term(value: unknown) {
  const name = fields(value) ? value['@id'] : value;
  return typeof name === 'string' ? name.replace(/^https?:\/\/schema\.org\//, '') : undefined;
}

function clean(value: unknown, max: number) {
  if (typeof value !== 'string' || value.length > 500) return;
  const text = value.replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"')
    .replace(/&#(?:39|x27);/gi, "'").replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
  if (!text || text.length > max || containsPrivateData(text) ||
      /[<>@\u0000-\u001f\u202a-\u202e\u2066-\u2069]|https?:|www\./i.test(text) ||
      /\b(?:outlet|używan|uzywan|odnowion|powystawow|refurbished|used\b|niedostępn|ignore\b|zignoruj|password|kliknij|zapłać|poleceni|instrukcj)/iu.test(text)) return;
  return text;
}

function attr(tag: string, key: string) {
  const matches = [...tag.matchAll(/\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)]
    .filter(m => m[1]!.toLowerCase() === key);
  return matches.length === 1 ? matches[0]![2] ?? matches[0]![3] : undefined;
}

// Only top-level schema.org nodes count. A JSON script in the body is common on IKEA.
// Never traverse ItemList, reviews, alternatives, or raw script strings looking for a price.
function inspect(html: string): Page | undefined {
  const canonical: string[] = [];
  const meta = new Map<string, string>();
  const rows: Fields[] = [];
  const tags = /<!--|<(script|style|noscript|template|textarea|iframe)\b[^<>]*>|<\/?head\b[^<>]*>|<(link|meta)\b[^<>]*>/gi;
  let head = false;
  for (let match = tags.exec(html); match; match = tags.exec(html)) {
    const [opening, raw, simple] = match;
    if (simple) {
      if (!head) continue;
      if (simple.toLowerCase() === 'link') {
        if (attr(opening, 'rel')?.toLowerCase() === 'canonical') canonical.push(attr(opening, 'href') ?? '');
      } else {
        const name = attr(opening, 'property')?.toLowerCase();
        if (!name || !/^(?:og|product):/.test(name)) continue;
        const value = attr(opening, 'content') ?? '';
        if (meta.has(name) && meta.get(name) !== value) {
          if (name === 'og:url' || name.startsWith('product:')) return;
          continue;
        }
        meta.set(name, value);
      }
      continue;
    }
    if (!raw && opening !== '<!--') {
      head = !opening.startsWith('</');
      continue;
    }
    const close = raw ? new RegExp('</' + raw + '\\s*>', 'gi') : /-->/g;
    close.lastIndex = tags.lastIndex;
    const end = close.exec(html);
    if (!end) return;
    const start = tags.lastIndex;
    tags.lastIndex = close.lastIndex;
    if (raw?.toLowerCase() !== 'script' || attr(opening, 'type')?.toLowerCase() !== 'application/ld+json' ||
        /\ssrc\s*=/i.test(opening)) continue;
    if (end.index - start > 768 * 1024) return;
    let data: unknown;
    try { data = JSON.parse(html.slice(start, end.index)); } catch { return; }
    for (const root of Array.isArray(data) ? data : [data]) {
      if (!fields(root) || typeof root['@context'] !== 'string' || !/^https?:\/\/schema\.org\/?$/i.test(root['@context'])) continue;
      for (const node of Array.isArray(root['@graph']) ? root['@graph'] : [root]) {
        if (fields(node)) rows.push(node);
        if (rows.length > 256) return;
      }
    }
  }
  if (canonical.length !== 1 || !canonical[0]) return;
  return { canonical: canonical[0], meta, rows };
}

function image(value: unknown) {
  for (const candidate of (Array.isArray(value) ? value : [value]).slice(0, 8)) {
    const src = fields(candidate) ? candidate.contentUrl ?? candidate.url : candidate;
    if (typeof src !== 'string' || src.length > 900 || !URL.canParse(src)) continue;
    const url = new URL(src);
    if (url.href === src && imageOrigins.includes(url.origin) && !url.search && !url.hash && !url.username &&
        !url.password && !/no-picture|placeholder|default-image/i.test(url.pathname) &&
        (/\.(?:png|webp|jpe?g|avif)$/i.test(url.pathname) ||
          (url.hostname === 'assets.mmsrg.com' && /^\/isr\/\d+\/c\d+\/-\/ASSET_MMS_\d+(?:\/fee_\w+)?$/.test(url.pathname)))) return src;
  }
  return;
}

function rating(value: unknown): Rating | undefined {
  if (!fields(value) || term(value['@type']) !== 'AggregateRating' ||
      (value.bestRating !== undefined && String(value.bestRating) !== '5') ||
      (value.worstRating !== undefined && !/^[01]$/.test(String(value.worstRating)))) return;
  const count = value.ratingCount ?? value.reviewCount;
  if ((typeof count !== 'string' && typeof count !== 'number') ||
      (typeof value.ratingValue !== 'string' && typeof value.ratingValue !== 'number')) return;
  if (!/^[1-9]\d{0,7}$/.test(String(count)) || !/^[1-5](?:\.\d{1,4})?$/.test(String(value.ratingValue))) return;
  const score = Number(value.ratingValue);
  return score <= 5 ? { score, count: Number(count) } : undefined;
}

function sameSeller(value: unknown, store: string, url: URL) {
  if (value === undefined) return true;
  const normalize = (s: string) => s.toLowerCase().replace(/[\s.-]/g, '').replace(/(?:spzoo|polska|pl)$/, '');
  const name = fields(value) ? value.name : value;
  if (typeof name !== 'string' || normalize(name) !== normalize(store)) return false;
  if (!fields(value) || value.url === undefined) return true;
  if (typeof value.url !== 'string' || !URL.canParse(value.url)) return false;
  const seller = new URL(value.url);
  return !seller.username && !seller.password && seller.origin === url.origin;
}

function singleOffer(value: unknown) {
  if (Array.isArray(value)) return value.length === 1 && fields(value[0]) ? value[0] : undefined;
  return fields(value) ? value : undefined;
}

// Open Graph is a fallback only for pages without a JSON-LD product. An unavailable
// or ambiguous structured offer must not be rescued by another price on the page.
function openGraph(url: URL, meta: Page['meta']) {
  if (meta.get('og:url') !== url.href || !/^(?:og:)?product(?:\.item)?$/.test(meta.get('og:type') ?? '')) return;
  const declared = meta.get('product:condition');
  if (declared !== undefined && declared.toLowerCase() !== 'new') return;
  if (!/^(?:in[_ ]?stock|true)$/i.test(meta.get('product:availability') ?? '')) return;
  const sku = meta.get('product:retailer_part_no');
  if (url.hostname === 'www.empik.com' && (!sku || !url.pathname.includes(',' + sku + ','))) return;
  return {
    '@type': 'Product', name: meta.get('og:title'), brand: meta.get('product:brand'), url: url.href,
    image: meta.get('og:image'), sku,
    offers: { '@type': 'Offer', price: meta.get('product:price:amount'),
      priceCurrency: meta.get('product:price:currency'), availability: 'InStock',
      ...(declared ? { itemCondition: 'NewCondition' } : {}) },
  };
}

function nikeVariant(group: Fields, url: URL, page: Page) {
  const code = url.pathname.split('/').at(-1)!;
  if (page.meta.get('og:url') !== url.href || group.url !== page.canonical ||
      page.canonical + '/' + code !== url.href || !Array.isArray(group.hasVariant)) return;
  const available: { child: Fields; amount: number }[] = [];
  for (const child of group.hasVariant) {
    if (!fields(child) || child.mpn !== code || term(child['@type']) !== 'Product') continue;
    const offer = singleOffer(child.offers);
    if (!offer || offer.url !== url.href) continue;
    const amount = price(offer, { store: 'Nike' });
    if (amount) available.push({ child, amount });
  }
  const first = available[0];
  if (!first || available.some(v => v.amount !== first.amount)) return;
  return { ...first.child, name: group.name, brand: group.brand, url: url.href };
}

function primary(page: Page, url: URL, store: string): Fields | undefined {
  const { rows, meta } = page;
  if (meta.has('og:url') && meta.get('og:url') !== url.href) return;
  const nodes = rows.map(row => term(row['@type']) === 'BuyAction' && store === 'MediaMarkt' ? row.object : row);
  const items = nodes.filter((v): v is Fields => fields(v) && ['Product', 'ProductGroup'].includes(term(v['@type']) ?? ''));
  const [item] = items;
  if (items.length > 1) return;
  if (url.hostname === 'www.nike.com' && item && term(item['@type']) === 'ProductGroup') return nikeVariant(item, url, page);
  if (page.canonical !== url.href) return;
  if (!item) {
    if (nodes.some(v => fields(v) && ['Offer', 'AggregateOffer', 'ItemList'].includes(term(v['@type']) ?? ''))) return;
    return openGraph(url, meta);
  }
  const raw = singleOffer(item.offers);
  if (!raw) return;
  if (Object.keys(raw).length === 1 && typeof raw['@id'] === 'string') {
    const id = raw['@id'];
    if (!id.startsWith('#') && !id.startsWith(url.href + '#')) return;
    const offers = rows.filter(v => v['@id'] === id);
    if (offers.length !== 1) return;
    return { ...item, offers: offers[0] };
  }
  return item;
}

function readOffer(html: string, url: URL, store: string): WebOffer | undefined {
  const page = inspect(html);
  if (!page) return;
  const item = primary(page, url, store);
  const offer = item && singleOffer(item.offers);
  if (!item || !offer || term(offer['@type']) !== 'Offer') return;
  const linked = [item.url, offer.url, fields(item.mainEntityOfPage) ? item.mainEntityOfPage['@id'] : item.mainEntityOfPage]
    .filter(x => x !== undefined);
  const id = item['@id'];
  if (typeof id === 'string' && /^https?:/.test(id) && id.split('#')[0] !== url.href) return;
  if (linked.some(value => value !== url.href) ||
      (!linked.length && !(typeof id === 'string' && id.startsWith(url.href + '#')))) return;
  if (offer.itemOffered !== undefined && (!fields(offer.itemOffered) || typeof id !== 'string' ||
      offer.itemOffered['@id'] !== id || Object.keys(offer.itemOffered).length !== 1)) return;
  if (offer.sku !== undefined && (item.sku === undefined || String(item.sku) !== String(offer.sku))) return;
  if (store === 'MediaMarkt' && url.pathname.match(/-(\d+)\.html$/)?.[1] !== String(item.sku)) return;
  if (store === 'IKEA' && url.pathname.match(/-(\d{8})\/$/)?.[1] !== String(item.sku).replaceAll('.', '')) return;
  const { meta } = page;
  if (![item.seller, offer.seller, offer.offeredBy, meta.get('product:seller'), meta.get('product:retailer')]
    .every(value => sameSeller(value, store, url))) return;
  if (meta.has('product:condition') && meta.get('product:condition')?.toLowerCase() !== 'new') return;
  if ([item.itemCondition, offer.itemCondition].some(v => v !== undefined && term(v) !== 'NewCondition')) return;
  if (item.availability !== undefined && term(item.availability) !== 'InStock') return;
  if (meta.has('product:availability') && !/^(?:in[_ ]?stock|true)$/i.test(meta.get('product:availability')!)) return;
  const priceGrosz = price({ ...offer, '@type': 'Offer' }, { store });
  if (!priceGrosz) return;
  for (const key of ['product:price', 'product:sale_price', 'og:price']) {
    const amount = meta.get(key + ':amount');
    const currency = meta.get(key + ':currency');
    if (currency !== undefined && currency !== 'PLN') return;
    if (amount !== undefined && price({ '@type': 'Offer', price: amount, priceCurrency: currency,
      availability: 'InStock' }, { store }) !== priceGrosz) return;
  }
  const title = clean(item.name, 190);
  if (!title || title.length < 3) return;
  const brand = clean(fields(item.brand) ? item.brand.name : item.brand, 60) ?? 'Inne';
  const imageUrl = image(item.image) ?? image(meta.get('og:image'));
  const reviews = rating(item.aggregateRating);
  return {
    title, brand, offer: {
      store, url: url.href, priceGrosz, checkedAt: new Date().toISOString(),
      ...(item.itemCondition || offer.itemCondition || meta.has('product:condition') ? { condition: 'new' as const } : {}),
      ...(imageUrl ? { imageUrl } : {}), ...(reviews ? { rating: reviews } : {}),
    },
  };
}

async function download(url: URL, store: string, signal: AbortSignal) {
  const response = await fetch(url.href, {
    method: 'GET', headers: { Accept: 'text/html' }, credentials: 'omit',
    redirect: 'error', referrerPolicy: 'no-referrer', signal,
  });
  if (response.status === 403 || response.status === 429) blocked.set(url.host, Date.now() + 15 * 60_000);
  const reader = response.body?.getReader();
  if (!reader) return;
  const cancel = () => { void reader.cancel().catch(() => undefined); };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    if (response.status !== 200 || response.redirected || response.url !== url.href ||
        response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'text/html' ||
        Number(response.headers.get('content-length')) > maxBytes) return;
    let size = 0;
    const data: Uint8Array[] = [];
    while (!signal.aborted) {
      const part = await reader.read();
      if (signal.aborted) return;
      if (part.done) {
        const html = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(data));
        return readOffer(html, url, store);
      }
      size += part.value.byteLength;
      if (size > maxBytes) return;
      data.push(part.value);
    }
    return;
  } finally {
    signal.removeEventListener('abort', cancel);
    cancel();
  }
}

// Search results must pass the same checks before taking a per-store slot
// and immediately before the request. A category page is never a candidate.
export function productUrl(raw: string): URL | undefined {
  if (typeof raw !== 'string' || raw.length > 450 || !URL.canParse(raw)) return;
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.href !== raw || url.username || url.password || url.port ||
      /[?#%\\]/.test(raw) || /\/(?:api|account|login|konto|koszyk|order|checkout|session|profile|auth)(?:\/|$)/i.test(url.pathname) ||
      !Object.hasOwn(productPaths, url.hostname) ||
      !productPaths[url.hostname]!.test(url.pathname) || (blocked.get(url.host) ?? 0) > Date.now()) return;
  return url;
}

// Only validated public product paths are read. No user text, model output beyond
// the candidate URL, cookies, credentials, query strings or redirects are forwarded.
export async function webOffer(raw: string, storeForHost: StoreForHost, signal?: AbortSignal): Promise<WebOffer | undefined> {
  if (signal?.aborted) return;
  const url = productUrl(raw);
  if (!url) return;
  const store = storeForHost(url.hostname);
  if (!store || store.includes(' / ')) return;
  const timer = AbortSignal.timeout(3500);
  const stop = signal ? AbortSignal.any([signal, timer]) : timer;
  const cancelled = Promise.withResolvers<undefined>();
  const onAbort = () => cancelled.resolve(undefined);
  stop.addEventListener('abort', onAbort, { once: true });
  try {
    return await Promise.race([download(url, store, stop), cancelled.promise]);
  } catch {
    return;
  } finally {
    stop.removeEventListener('abort', onAbort);
  }
}
