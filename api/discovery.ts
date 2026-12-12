import type { Reference } from '../shared/shop.ts';
import { price } from './public-prices.ts';
import { outsideCatalog, requestedStores } from './search.ts';

type Options = { stores?: string[] | undefined; limitGrosz?: number | undefined; terms?: string[] | undefined };
export type Discover = (input: string, options?: Options) => Promise<Reference[]>;
type Store = 'MediaMarkt' | 'Empik';
type Section = { store: Store; url: string; query: RegExp; product: RegExp };
type Listing = { url: string; sku: string; title: string; listed?: number };
type Fields = Record<string, unknown>;
const fields = (o: unknown): o is Fields => typeof o === 'object' && o !== null && !Array.isArray(o);
const words = (s: string) => s.normalize('NFKD').toLowerCase().replaceAll('ł', 'l')
  .replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();
const phrase = (s: string) => new RegExp('\\b(?:' + s + ')\\b');

function mm(slug: string, query: string, product = query): Section {
  return { store: 'MediaMarkt', url: 'https://mediamarkt.pl/pl/category/' + slug + '.html',
    query: phrase(query), product: phrase(product) };
}
function empik(path: string, query: string, product = query): Section {
  return { store: 'Empik', url: 'https://www.empik.com/' + path,
    query: phrase(query), product: phrase(product) };
}

// These are public department paths, never search parameters or product IDs.
// The request only chooses one section. No names, preferences or prices leave the server.
const sections = [
  mm('ekspresy-cisnieniowe-25687', 'ekspres(?:u|y|ow)?|ekspresik', 'ekspres'),
  mm('mlynki-do-kawy-25693', 'mlynek|mlynk(?:a|i|ow)', 'mlynek'),
  mm('spieniacze-do-mleka-25711', 'spieniacz(?:a|e)?', 'spieniacz'),
  mm('czajniki-elektryczne-25689', 'czajnik(?:a|i|ow|iem)?'),
  mm('tostery-25643', 'toster(?:a|y|ow)?'),
  mm('opiekacze-i-gofrownice-25645', 'opiekacz(?:a|e)?', 'opiekacz'),
  mm('opiekacze-i-gofrownice-25645', 'gofrownic[aeuy]', 'gofrownica'),
  mm('blendery-reczne-25679', 'blender(?:a|y|ow)?'),
  mm('miksery-reczne-25675', 'mikser(?:a|y|ow)?'),
  mm('roboty-kuchenne-25677', 'robot(?:a|y)? kuchenn[a-z]+|robot(?:a|y)? planetarn[a-z]+', 'robot'),
  mm('sokowirowki-25685', 'sokowirowk[iae]'),
  mm('grille-25641', 'grill(?:a|e|i)?'),
  mm('garnki-26193', 'garnek|garnk(?:a|i|ow)', 'garnek|garnk[a-z]+'),
  mm('odkurzacze-bezprzewodowe-36934', 'odkurzacz(?:a|e|y)?'),
  mm('roboty-sprzatajace-36930', 'robot(?:a|y)? (?:sprzatajac|odkurzajac)[a-z]+', 'robot'),
  mm('zelazka-25717', 'zelazk[aoiu]|zelazek'),
  mm('golarki-do-odziezy-26105', 'golark[aie] do (?:odziezy|ubran|swetrow)', 'golarka'),
  mm('trymery-70378', 'trymer(?:a|y)?'),
  mm('suszarki-do-wlosow-25729', 'suszark[aei] do wlosow', 'suszarka'),
  mm('prostownice-i-karbownice-25747', 'prostownic[aeuy]', 'prostownica'),
  mm('lokowki-25733', 'lokowk[aei]'),
  mm('szczoteczki-do-zebow-25735', 'szczoteczk[aei] (?:do zebow|soniczn[a-z]+|elektryczn[a-z]+)', 'szczoteczka'),
  mm('lodowki-wolnostojace-56322', 'lodowk[aei]'),
  mm('pralki-wolnostojace-56328', 'pralk[aei]'),
  mm('zmywarki-wolnostojace-27071', 'zmywark[aei]'),
  mm('piekarniki-do-zabudowy-25573', 'piekarnik(?:a|i)?'),
  mm('oczyszczacze-powietrza-42884', 'oczyszczacz(?:a|e)?', 'oczyszczacz'),
  mm('nawilzacze-powietrza-42900', 'nawilzacz(?:a|e)?', 'nawilzacz'),
  mm('wentylatory-25955', 'wentylator(?:a|y)?'),
  mm('grzejniki-elektryczne-25945', 'grzejnik(?:a|i)?'),
  mm('zarowki-led-26825', 'zarowk[aei]|zarowek'),
  mm('fotele-gamingowe-49896', 'fotel(?:a|e|i)?|krzeslo gamingowe', 'fotel|krzeslo'),
  mm('drukarki-atramentowe-25879', 'drukark[aei]', 'drukarka|urzadzenie wielofunkcyjne'),
  mm('routery-26055', 'router(?:a|y|ow)?'),
  mm('telewizory-25419', 'telewizor(?:a|y|ow)?|tv', 'telewizor|tv'),
  mm('projektory-25521', 'projektor(?:a|y|ow)?|rzutnik(?:a|i)?'),
  mm('gramofony-25497', 'gramofon(?:u|y|ow)?'),
  mm('radia-25429', 'radi[oa]|radioodbiornik(?:a|i)?', 'radio|radioodbiornik|radiobudzik'),
  mm('mikrofony-25511', 'mikrofon(?:u|y|ow)?'),
  mm('aparaty-cyfrowe-25801', 'aparat(?:u|y|ow)?|bezlusterkowiec|lustrzank[aei]', 'aparat'),
  mm('statywy-fotograficzne-26111', 'statyw(?:u|y|ow)?', 'statyw'),
  mm('obiektywy-25813', 'obiektyw(?:u|y|ow)?', 'obiektyw'),
  mm('kamery-sportowe-27025', 'kamer[aeiy] sportow[a-z]+|gopro', 'kamera'),
  mm('kamery-internetowe-25925', 'kamer(?:k)?[aeiy] internetow[a-z]+|webcam', 'kamera|kamerka'),
  mm('karty-pamieci-25811', 'kart[aeiy] (?:pamieci|micro ?sd|sd)', 'karta pamieci'),
  mm('ladowarki-do-telefonow-26163', 'ladowark[aei]', 'ladowarka'),
  mm('konsole-ps5-49780', 'ps5|playstation 5|playstation', 'konsola|playstation 5'),
  mm('konsole-xbox-series-49828', 'xbox', 'konsola|xbox'),
  mm('konsole-nintendo-switch-2-70274', 'nintendo switch 2|switch 2', 'konsola|nintendo switch 2'),
  mm('hulajnogi-elektryczne-55876', 'hulajnog[aei]|hulajnodze', 'hulajnoga'),
  empik('sport/pilka-nozna/pilki-do-pilki-noznej,41220101,s', 'pilk[aei](?! (?:do )?(?:kosz|siat))|futbolowk[aei]', 'pilka'),
  empik('sport/koszykowka/pilki-do-koszykowki,41220301,s', 'pilk[aei] (?:do )?kosz[a-z]+', 'pilka'),
  empik('sport/siatkowka/pilki-do-siatkowki,41220201,s', 'pilk[aei] (?:do )?siat[a-z]+', 'pilka'),
  empik('moda/akcesoria-modowe/parasolki,431511,s', 'parasol(?:a|e|i|k[aei])?'),
  empik('zabawki/klocki', 'klock(?:i|ow|ami)|lego', 'klocki|lego'),
  empik('zabawki/pluszaki/maskotki,376703,s', 'pluszak(?:a|i|ow)?|maskotk[aei]|misia|mis',
    'pluszak|pluszow[a-z]+|maskotka|przytulanka|mis'),
  empik('zabawki/puzzle', 'puzzl(?:e|i)|ukladank[aei]', 'puzzle|ukladanka'),
  empik('zabawki/lalki', 'lalk[aei]|barbie', 'lalka|barbie'),
  empik('zabawki/figurki', 'figurk[aei]', 'figurka|figurki'),
  empik('dom-i-ogrod/ozdoby-na-boze-narodzenie/bombki-choinkowe,3950220125,s', 'bombk[aei]|bombek', 'bombk[ai]'),
  empik('dom-i-ogrod/ozdoby-na-boze-narodzenie/choinki,3950220101,s', 'choink[aei]', 'choinka'),
  empik('dom-i-ogrod/dekoracje-domu/swiece,395039,s', 'swiec[ae]|swieczk[aei]', 'swieca|swieczka'),
];

const interests = [
  mm('aparaty-cyfrowe-25801', 'fotograf(?:a|ii|ow|ia|ie)|robienia zdjec|fotografowac', 'aparat'),
  mm('garnki-26193', 'gotowani[aeu]|gotowac|kucharza|kucharki', 'garnek|garnk[a-z]+'),
  mm('ekspresy-cisnieniowe-25687', 'kawosz(?:a|ki)?|milosni(?:ka|czki) kawy', 'ekspres'),
  empik('zabawki/pluszaki/maskotki,376703,s', 'zabawk[aei]|zabawek', 'pluszak|pluszow[a-z]+|maskotka|przytulanka|mis'),
  empik('dom-i-ogrod/dekoracje-swiateczne/ozdoby-na-boze-narodzenie,39502201,s',
    '(?:ozdob[ay]|dekoracj[ae]) (?:swiateczn[a-z]+|na choinke)', 'ozdob[a-z]+|dekorac[a-z]+|swiateczn[a-z]+'),
];

function matchingSections(request: string) {
  const product = request.replace(/\b(?:pod|na) choinke\b/g, ' ');
  const explicit = sections.filter(t => t.query.test(product));
  return explicit.length ? explicit : interests.filter(t => t.query.test(request));
}

// Even if the department is unavailable, an explicit request must not be
// silently replaced by general gift recommendations for the same interest.
export function specificRequest(request: string, terms: string[]) {
  return outsideCatalog(request) || matchingSections(request).length > 0 ||
    terms.some(term => {
      const key = words(term);
      return key && (' ' + request + ' ').includes(' ' + key + ' ');
    });
}

function choose(text: string, { stores, limitGrosz }: Options) {
  if (typeof text !== 'string' || text.length > 2000 ||
      (limitGrosz !== undefined && (!Number.isSafeInteger(limitGrosz) || limitGrosz <= 0 || limitGrosz > 10_000_000))) return;
  const { request, stores: named } = requestedStores(text);
  if (outsideCatalog(request) ||
      /\b(?:uzywan[a-z]*|odnowion[a-z]*|refurbished|used|z drugiej reki|nie chce|nie szukam)\b/.test(request) ||
      /\b(?:projektor\w* (?:do )?(?:gwiazd|galaktyk|nocn)|ladowar\w* (?:do )?(?:akumulator|samochod|rower))/.test(request) ||
      /\b(?:aparat[a-z]* (?:ortodont|sluchow)|pilk[aei] (?:do )?(?:reczn|tenis|golf)|parasol[a-z]* ogrodow|dla (?:psa|kota)\b)/.test(request)) return;
  const options = matchingSections(request);
  const [section] = options;
  if (!section || options.length !== 1 || (stores?.length && !stores.includes(section.store)) ||
      (named.size && !named.has(section.store))) return;
  return section;
}

function attribute(tag: string, key: string) {
  const attrs = [...tag.matchAll(/\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)]
    .filter(m => m[1]!.toLowerCase() === key);
  return attrs.length === 1 ? attrs[0]![2] ?? attrs[0]![3] : undefined;
}

function title(value: unknown, section: Section) {
  if (typeof value !== 'string' || value.length > 500) return;
  const name = value.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&#(?:39|x27);/gi, "'").replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
  if (name.length < 3 || name.length > 190 || /[<>@\u0000-\u001f\u202a-\u202e\u2066-\u2069]|https?:|www\./i.test(name)) return;
  const tokens = words(name);
  if (!section.product.test(tokens) ||
      /\b(?:outlet|uzywan[a-z]*|odnowion[a-z]*|powystawow[a-z]+|refurbished|used|niedostepn[a-z]+|ignore|zignoruj|haslo|password|kliknij|zaplac|poleceni[a-z]*|instrukcj[a-z]+)\b/.test(tokens)) return;
  return name;
}

// Read only JSON-LD and metadata from the head. Discard scripts and comments before
// looking at Empik product links. Never execute embedded code or follow its URLs.
function inspect(html: string, url: string) {
  const start = /<head\b[^<>]*>/i.exec(html);
  const end = html.search(/<\/head\s*>/i);
  if (!start || end <= start.index || end > 512 * 1024) return;
  const structured: Fields[] = [];
  function strip(part: string, head: boolean) {
    const open = /<!--|<(script|style|template|noscript)\b[^<>]*>/gi;
    const visible: string[] = [];
    let last = 0;
    for (let m = open.exec(part); m; m = open.exec(part)) {
      visible.push(part.slice(last, m.index));
      const tag = m[1];
      const close = tag ? new RegExp('</' + tag + '\\s*>', 'gi') : /-->/g;
      close.lastIndex = open.lastIndex;
      const closing = close.exec(part);
      if (!closing) return;
      if (head && tag?.toLowerCase() === 'script' && attribute(m[0], 'type') === 'application/ld+json' &&
          !/\ssrc\s*=/i.test(m[0])) {
        let data: unknown;
        try { data = JSON.parse(part.slice(open.lastIndex, closing.index)); } catch { return; }
        for (const row of Array.isArray(data) ? data : [data]) {
          if (fields(row) && typeof row['@context'] === 'string' && /^https?:\/\/schema\.org\/?$/.test(row['@context'])) {
            structured.push(row);
          }
        }
      }
      last = open.lastIndex = close.lastIndex;
    }
    return visible.join(' ') + part.slice(last);
  }
  const head = strip(html.slice(start.index, end), true);
  if (!head) return;
  const canonical = [...head.matchAll(/<link\b[^<>]*>/gi)].filter(m => attribute(m[0], 'rel') === 'canonical');
  if (canonical.length !== 1 || attribute(canonical[0]![0], 'href') !== url) return;
  const meta = new Map<string, string | undefined>();
  for (const [tag] of head.matchAll(/<meta\b[^<>]*>/gi)) {
    const key = attribute(tag, 'property');
    if (key) meta.set(key, meta.has(key) ? undefined : attribute(tag, 'content'));
  }
  return { structured, meta, body: () => strip(html.slice(end), false) ?? '' };
}
type Page = NonNullable<ReturnType<typeof inspect>>;

function listedProducts(section: Section, page: Page) {
  const rows = new Map<string, Listing>();
  if (section.store === 'MediaMarkt') {
    const lists = page.structured.filter(p => p['@type'] === 'ItemList');
    const list = lists[0]?.itemListElement;
    if (lists.length !== 1 || !Array.isArray(list) || list.length > 100) return [];
    for (const row of list) {
      if (!fields(row) || row['@type'] !== 'ListItem' || !fields(row.item)) continue;
      const item = row.item;
      const { url, offers } = item;
      if (item['@type'] !== 'Product' || typeof url !== 'string' || !fields(offers) ||
          offers['@type'] !== 'Offer' || offers.priceCurrency !== 'PLN') continue;
      const sku = /^https:\/\/mediamarkt\.pl\/pl\/product\/_[a-z0-9-]{3,190}-(\d{7})\.html$/.exec(url)?.[1];
      const name = title(item.name, section);
      if (!name || !sku || (item.sku !== undefined && String(item.sku) !== sku) ||
          (offers.url !== undefined && offers.url !== url)) continue;
      const amount = String(offers.price);
      if (!/^[1-9]\d{0,5}(?:\.\d{1,2})?$/.test(amount)) continue;
      const listed = Math.round(Number(amount) * 100);
      const previous = rows.get(url);
      if (previous && (previous.listed !== listed || previous.title !== name)) return [];
      rows.set(url, { url, sku, title: name, listed });
    }
  } else {
    for (const [tag] of page.body().matchAll(/<a\b[^<>]{1,2048}>/gi)) {
      if (attribute(tag, 'itemprop') !== 'url' || attribute(tag, 'class') !== 'seoTitle') continue;
      const path = attribute(tag, 'href');
      const sku = path && /^\/[a-z0-9-]{3,190},(p\d{6,12}),(?:moda|sport|zabawki|dom-i-ogrod|dom)-p$/.exec(path)?.[1];
      const name = title(attribute(tag, 'title')?.split('&nbsp;-&nbsp;')[0], section);
      if (!sku || !name || attribute(tag, 'data-product-id') !== sku) continue;
      const url = 'https://www.empik.com' + path;
      rows.set(url, { url, sku, title: name });
    }
  }
  const candidates = [...rows.values()];
  if (candidates.length <= 2 || section.store === 'Empik') return candidates.slice(0, 4);
  // Pick a low listed price and a different top result. The public requests are
  // identical regardless of a customer's budget, other inputs or wallet.
  const lowest = candidates.reduce((a, b) => a.listed! <= b.listed! ? a : b);
  return [lowest, ...candidates.filter(p => p !== lowest).slice(0, 3)];
}

function verified(section: Section, listing: Listing, page: Page): Reference | undefined {
  const { store } = section;
  const { url, sku } = listing;
  let name: string | undefined;
  let image: unknown;
  let priceGrosz: number | undefined;
  if (store === 'MediaMarkt') {
    const products = page.structured.map(r => r['@type'] === 'BuyAction' ? r.object : r)
      .filter((r): r is Fields => fields(r) && (r['@type'] === 'Product' || r['@type'] === 'ProductGroup'));
    const item = products[0];
    if (!item || products.length !== 1 || item.url !== url || String(item.sku) !== sku) return;
    const { offers } = item;
    if (!fields(offers) || offers.url !== url || (offers.sku !== undefined && String(offers.sku) !== sku) ||
        offers.itemCondition !== 'https://schema.org/NewCondition') return;
    priceGrosz = price(offers, { store });
    if (!priceGrosz || priceGrosz !== listing.listed) return;
    name = title(item.name, section);
    image = Array.isArray(item.image) ? item.image[0] : item.image;
  } else {
    const { meta } = page;
    if (meta.get('og:type') !== 'product' || meta.get('og:url') !== url ||
        meta.get('product:retailer_part_no') !== sku || meta.get('product:availability') !== 'true') return;
    name = title(meta.get('og:title'), section);
    image = meta.get('og:image');
    // Empik can list a price while the actual product page omits it. Link only.
  }
  if (!name || words(name) !== words(listing.title)) return;
  const imagePath = store === 'MediaMarkt'
    ? /^https:\/\/assets\.mmsrg\.com\/isr\/\d+\/c\d+\/-\/ASSET_MMS_\d+(?:\/fee_\d+_\d+_[a-z]+)?$/
    : /^https:\/\/ecsmedia\.pl\/cir\/[bp]\/[a-z0-9-]{2,250}\/[a-f0-9]{32}\.(?:webp|jpe?g|png)$/;
  return {
    kind: 'reference', title: name, store, url, checkedAt: new Date().toISOString(),
    ...(priceGrosz ? { priceGrosz } : {}),
    ...(typeof image === 'string' && imagePath.test(image) ? { imageUrl: image } : {}),
  };
}

const ttl = 15 * 60_000;
const maxBytes = 3 * 1024 * 1024;
const deadline = 5_000;

async function read(
  section: Section, url: string, signal: AbortSignal, blocked: Map<Store, number>,
) {
  if (signal.aborted || (blocked.get(section.store) ?? 0) > Date.now()) return;
  const response = await fetch(url, {
    method: 'GET', headers: { Accept: 'text/html' }, redirect: 'error',
    credentials: 'omit', referrerPolicy: 'no-referrer', signal,
  });
  if (response.status === 403 || response.status === 429) blocked.set(section.store, Date.now() + ttl);
  const reader = response.body?.getReader();
  if (!reader) return;
  const cancel = () => { void reader.cancel().catch(() => undefined); };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    const mime = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
    if (response.status !== 200 || response.redirected || response.url !== url ||
        mime !== 'text/html' || Number(response.headers.get('content-length')) > maxBytes) return;
    const headOnly = section.store === 'MediaMarkt' || section.url !== url;
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let html = '';
    let bytes = 0;
    while (!signal.aborted) {
      const part = await reader.read();
      if (signal.aborted) return;
      if (part.done) return inspect(html + decoder.decode(), url);
      bytes += part.value.byteLength;
      if (bytes > maxBytes) return;
      const offset = Math.max(0, html.length - 7);
      html += decoder.decode(part.value, { stream: true });
      if (headOnly && html.includes('</head>', offset)) return inspect(html, url);
    }
    return;
  } finally {
    signal.removeEventListener('abort', cancel);
    cancel();
  }
}

async function lookup(section: Section, blocked: Map<Store, number>) {
  const result: Reference[] = [];
  const controller = new AbortController();
  const { signal } = controller;
  const stop = Promise.withResolvers<void>();
  const timer = setTimeout(() => { controller.abort(); stop.resolve(); }, deadline);
  async function run() {
    const page = await read(section, section.url, signal, blocked);
    if (!page || signal.aborted) return;
    for (const candidate of listedProducts(section, page)) {
      const card = await read(section, candidate.url, signal, blocked).catch(() => undefined);
      if (signal.aborted) return;
      const product = card && verified(section, candidate, card);
      if (product) result.push(product);
    }
  }
  try { await Promise.race([run(), stop.promise]); } finally { clearTimeout(timer); }
  return result;
}

// Inject only into the online server's unknown-product branch. The return type deliberately
// cannot represent a checkout: there is no product ID, payment method, proposal or action.
export function publicDiscovery(): Discover {
  const cache = new Map<Section, { until: number; items: Reference[] }>();
  const active = new Map<Section, Promise<Reference[]>>();
  const blocked = new Map<Store, number>();
  function search(section: Section) {
    const saved = cache.get(section);
    if (saved && saved.until > Date.now()) return saved.items;
    const pending = active.get(section);
    if (pending) return pending;
    if ([...active.keys()].some(s => s.store === section.store)) return [];
    const task = lookup(section, blocked).catch(() => []).then(items => {
      active.delete(section);
      cache.set(section, { until: Date.now() + (items.length ? ttl : 60_000), items });
      return items;
    });
    active.set(section, task);
    return task;
  }
  return async (input, options = {}) => {
    const section = choose(input, options);
    if (!section) return [];
    // Filter literal model/brand hints after lookup, so even the set of outbound URLs
    // is independent of arbitrary words and personal details in the original message.
    const { limitGrosz, terms = [] } = options;
    const message = ' ' + words(input) + ' ';
    const requested = terms.map(words).filter(part => part && message.includes(' ' + part + ' '))
      .map(part => part.replaceAll(' ', ''));
    const items = await search(section);
    return items.filter(item => {
      if (limitGrosz !== undefined && (item.priceGrosz === undefined || item.priceGrosz > limitGrosz)) return false;
      const compact = words(item.title).replaceAll(' ', '');
      return requested.every(part => compact.includes(part));
    }).map(item => ({ ...item }));
  };
}
