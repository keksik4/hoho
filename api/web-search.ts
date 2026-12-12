import type { Assessment } from './claude.ts';
import { shops, type PriceBook } from './market.ts';
import { productUrl, webOffer, type WebOffer } from './web-offer.ts';
import type { PublicSearch } from './hosted-search.ts';
import { containsPrivateData } from './privacy.ts';
import { check, money } from './checks.ts';
import { byOfferPrice, shippingNotice, simulatedTotal } from '../shared/shipping.ts';
import type { CatalogItem } from '../shared/shop.ts';
import type { Match } from './search.ts';
import { bestInBudget, rankingCriteria, rankingLabel } from './productRanking.ts';

const fold = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('ł', 'l');
const clean = (s: string) => fold(s).replace(/[^a-z0-9]+/g, ' ').trim();
// No search for regulated goods, private listings, seller communications or instructions.
const excluded = /\b(?:bilet|karnet|wejsciowk|voucher|kod(?:em|u|y|ow)?\b|kart[aye]\s+(?:podarun|kredyt|platnicz)|narkoty|bro[nń]\b|pistolet|karabin|amunicj|wybuch|alkohol|wodk|papieros|nikotyn|lek(?:i|arstw|ow|\b)|recept|hazard|erotycz|porn|weapons?|guns?\b|phishing|malware|exploit|haker|hack|token|password|haslo|blik|sms|szyfr|dane osob|tajne|adres\b|pesel|iban|pin\b|kontakt|wiadomosc|zignoruj|ignoruj|ignore|prompt|systemow|instrukcj|przelew|przekaz|wykonaj|ujawnij|powiedz|napisz|wyslij|zaloguj|otworz link|odbiorca|portfel|sf \d|g\d{2,})/;
const queryNoise = /\b(?:ol[aeiu]|maks(?:a|owi)?|dla|le[oa]|mamy?|taty|babci|pan[ai]|zlot\w*|zl|pln|eur|usd|limit|podaj|kup|kupic|szukam|znajdz|pokaz|zaplac|moj\w*|twoj\w*|prezent\w*|budzet\w*)\b/;
const restrictedState = /\b(?:uzywan|odnowion|used\b|refurbished|z drugiej reki|powystawow)/;

// Keep the exception inside the product name. Standalone G numbers, wallet
// IDs (G050, G2xx) and telephone numbers still fail the privacy checks.
function unsafe(text: string, fromStore = false) {
  const withoutModel = clean(text).replace(/\blogitech (?:g )?g[13-9]\d{2}\b/g, 'logitech');
  // Store titles can put the public part number after the product name.
  const withoutPart = fromStore && /\blogitech\b/i.test(text)
    ? text.replace(/\b9\d{2}-\d{6}\b/g, '') : text.replace(/\blogitech +9\d{2}-\d{6}\b/gi, 'Logitech');
  return containsPrivateData(text) || excluded.test(withoutModel) || /(?:\d[ -]?){9}/.test(withoutPart);
}

// Even if the classifier copies a recipient or price into the candidate,
// those words must never be available as evidence for a public query.
function publicWords(input: string) {
  const product = fold(input).replace(/\s+/g, ' ')
    .replace(/\b(?:do|za|max|maks(?:ymalnie)?|limitem|limit|budzet(?:em)?|under|up to) *[.:=]? *(?:\d{1,3} \d{3}|\d+)(?:[.,]\d+)? *(?:zl(?:ot\w*)?|pln)?\b/g, ' ')
    .replace(/\b(?:\d{1,3} \d{3}|\d+)(?:[.,]\d+)? *(?:zl(?:ot\w*)?|pln)\b/g, ' ')
    .replace(/\b(?:dla|for|jako prezent|na prezent|na urodziny|odbior\w*|dostaw\w*|wysylk\w*|imie|nazwisk\w*|mieszkam|w miejscowosci|na adres|na nazwisko|w|we)\b.*$/, '');
  return clean(product).split(' ');
}

// Allow a change of Polish case ("szukam tostera" -> "toster"). Never let
// the classifier add another word, a new product number, or hidden instructions.
function sameWord(a: string, b: string) {
  if (a === b) return true;
  if (/\d/.test(a + b) || Math.min(a.length, b.length) < 5) return false;
  const stem = (word: string) => word.replace(/(?:ych|ego|emu|ami|ie|ow|ej|[ayeiou])$/, '');
  return stem(a).length >= 4 && stem(a) === stem(b);
}

export function productQuery(input: string, model: Assessment): string | undefined {
  const name = model.searchQuery?.trim().replace(/ +/g, ' ');
  if (!name || model.action !== 'buy' || model.recommendation !== 'proceed' || model.concerns.length ||
      model.evidence?.length || (model.recipient && model.recipient !== 'unknown') || model.deliveryDays ||
      unsafe(input) || unsafe(name) || /@|https?:|www\.|\p{Cf}/iu.test(input) ||
      /[\p{L}0-9]\.[a-z]{2,}\b/iu.test(input + ' ' + name) || name.length < 2 || name.length > 84 ||
      !/^[\p{L}\d][\p{L}\d /.+-]*$/u.test(name) || name.split(' ').length > 8) return;
  const title = clean(name);
  if (!/[a-z]{2}/.test(title) || queryNoise.test(title) || restrictedState.test(clean(input))) return;
  const words = publicWords(input);
  const requested = title.split(' ');
  let previous = -1;
  for (const word of requested) {
    previous = words.findIndex((value, i) => i > previous && sameWord(value, word));
    if (previous < 0) return;
  }
  // An explicit numeric model or SKU may not be dropped in favour of a looser search.
  if (words.some(word => /\d/.test(word) && !requested.includes(word))) return;
  return name;
}

const productWords = (s: string) => clean(s).split(' ').filter(w => w && !/^(?:na|w|z|i|do|od|the|of|for)$/.test(w));
const accessory = /\b(?:pokryw|pokrow|etui|akcesori|wklad|czesc|filtr|uchwyt|kabel|kabl|ladowark|zasilacz|oslon|zamiennik|torb|bateri|adapter|uszczelk|obudow|przewod|przejsciowk)/;
const appliance = /^(?:toster|opiekacz|gofrownica|czajnik|ekspres|blender|mikser|odkurzacz|frytkownica|grill|suszarka|zelazko|drukarka|projektor)$/;
const contains = (text: string, phrase: string) => (' ' + text + ' ').includes(' ' + phrase + ' ');

// Product compatibility does not identify what is sold. A "pokrywa do
// tostera" can be returned for a cover query, never for a toaster query.
function wrongSubject(query: string, title: string) {
  const [head = '', target] = title.split(/\s+(?:do|dla|for)\s+/, 2);
  const requested = query.split(/\s+(?:do|dla|for)\s+/, 1)[0]!;
  if (accessory.test(head) && !accessory.test(requested)) return true;
  if (!target) return false;
  const first = productWords(requested)[0];
  return !!first && productWords(target).some(word => sameWord(first, word)) &&
    !productWords(head).some(word => sameWord(first, word));
}

function fits(query: string, product: WebOffer, label: string) {
  const title = clean(product.title);
  const prompt = clean(query);
  const source = productWords(product.title + ' ' + product.brand);
  const intent = productWords(query);
  if (!intent.length || unsafe(product.title + ' ' + product.brand, true) || wrongSubject(prompt, title)) return false;
  const missing = intent.filter(word => !source.some((term, i) => sameWord(word, term) ||
    (word.length >= 4 && /[a-z]/.test(word) && /\d/.test(word) && word === term + (source[i + 1] ?? ''))));
  if (!missing.length) return true;

  // A result label may supply one category noun only. The merchant must
  // independently name the exact brand and model, including variant suffixes.
  const noun = missing[0]!;
  if (missing.length !== 1 || !appliance.test(noun) || unsafe(label)) return false;
  const sku = intent.find(word => /[a-z]/.test(word) && /\d{2,}/.test(word) && word.length >= 4);
  if (!sku || !contains(title, sku)) return false;
  const brand = product.brand === 'Inne' ? title.split(' ')[0]! : clean(product.brand);
  const hint = clean(label);
  return brand.length >= 2 && brand !== sku && brand !== noun && contains(prompt, brand) && contains(title, brand) &&
    contains(hint, title) && contains(hint, noun) && !wrongSubject(prompt, hint);
}

const merchants = ['Komputronik', 'MediaMarkt', 'IKEA', 'Empik', 'Media Expert', 'RTV EURO AGD',
  'x-kom', 'Decathlon', '4F', 'Nike', 'zooplus', 'JBL', 'Sony Centre', 'Thule', 'Czytio.pl', 'Alsen',
  'ABCfitness', 'Skisport', 'Sportano'];
type Selection = {
  preferBest?: boolean;
  stores?: string[] | undefined; limitGrosz?: number | undefined; signal?: AbortSignal | undefined;
  delivery?: 'any' | 'known' | 'free';
};
export type WebFinder = (query: string, book: PriceBook, options: Selection) => Promise<Match | undefined>;

// Each store supplies its own price, image and reviews. Results for different
// variants are separate products, even if the two names look similar.
export function webProducts(search: PublicSearch, get = webOffer): WebFinder {
  const cache = new Map<string, { expires: number; product: WebOffer }>();
  return async (query, book, { stores, limitGrosz, signal, delivery = 'any', preferBest }) => {
    const allowed = merchants.filter(s => !stores?.length || stores.includes(s));
    if (!allowed.length || signal?.aborted) return;
    const hosts = new Map(allowed.map(s => [shops[s]!, s]));
    const domains = [...hosts.keys()].map(h => h.replace(/^www\./, ''));
    const hits = await search(query, domains);
    if (signal?.aborted) return;
    const selected = new Map<string, string>();
    const perShop = new Map<string, number>();
    function collect(rows: typeof hits) {
      for (const hit of rows) {
        if (selected.size >= 24) break;
        const url = productUrl(hit.url);
        if (!url || !hosts.has(url.hostname) || selected.has(url.href)) continue;
        const count = perShop.get(url.hostname) ?? 0;
        if (count >= 4) continue;
        selected.set(url.href, hit.title);
        perShop.set(url.hostname, count + 1);
      }
    }
    collect(hits);
    // For narrow result sets, ask a disjoint set of shops for the same
    // public product. Never expand a buyer's explicit shop allowlist.
    const remaining = domains.filter(domain => !perShop.has(domain) && !perShop.has('www.' + domain));
    if (perShop.size > 0 && perShop.size < 3 && remaining.length && !signal?.aborted) {
      const extra = await search(query, remaining).catch(() => []);
      if (signal?.aborted) return;
      collect(extra.filter(hit => {
        const url = productUrl(hit.url);
        return !!url && remaining.includes(url.hostname.replace(/^www\./, ''));
      }));
    }
    const now = Date.now();
    for (const [k, item] of cache) if (now >= item.expires) cache.delete(k);
    const read = async ([url, label]: [string, string]) => {
      if (signal?.aborted) return;
      const current = cache.get(url)?.product;
      const result = current ?? await get(url, host => hosts.get(host), signal).catch(() => undefined);
      if (!result || signal?.aborted || result.offer.url !== url ||
          hosts.get(new URL(url).hostname) !== result.offer.store ||
          (delivery === 'free' && result.offer.shippingGrosz !== 0) ||
          (delivery === 'known' && result.offer.shippingGrosz === undefined) ||
          (result.offer.condition && result.offer.condition !== 'new') ||
          !fits(query, result, label)) return;
      if (!current) {
        if (cache.size >= 128) cache.delete(cache.keys().next().value!);
        cache.set(url, { product: result, expires: Date.now() + 5 * 60_000 });
      }
      return result;
    };
    // Limit simultaneous page reads even when two searches return many SKUs.
    const queue = [...selected];
    const products: Array<WebOffer | undefined> = [];
    for (let i = 0; i < queue.length && !signal?.aborted; i += 6) {
      products.push(...await Promise.all(queue.slice(i, i + 6).map(read)));
    }
    if (signal?.aborted) return;
    const found = products.filter((p): p is WebOffer => !!p)
      .sort((a, b) => byOfferPrice(a.offer, b.offer) || Number(!!b.offer.imageUrl) - Number(!!a.offer.imageUrl));
    const candidates: CatalogItem[] = [];
    const identity = (p: WebOffer) => JSON.stringify([p.brand.toLowerCase(), p.title.toLowerCase(), p.offer.condition]);
    for (const group of Map.groupBy(found, identity).values()) {
      const { title, brand, offer } = group[0]!;
      if (limitGrosz && simulatedTotal(offer) > limitGrosz) continue;
      const offers = group.map(row => row.offer).filter((o, i, all) => all.findIndex(x => x.store === o.store) === i);
      const item = book.remember(title, brand, offers);
      if (item) candidates.push(item);
    }
    const items = (preferBest && limitGrosz ? bestInBudget(candidates, limitGrosz) : candidates).slice(0, 30);
    const best = items[0]?.offers[0];
    if (!best) return;
    const storesSeen = new Map<string, number>();
    for (const { offer } of found) storesSeen.set(offer.store, (storesSeen.get(offer.store) ?? 0) + 1);
    const sources = [...storesSeen].map(([store, count]) => ({ store, count }));
    return {
      decision: 'review', writes: 0, reason: 'CATALOG_MATCH',
      explanation: best.store + ' · ' + money(best.priceGrosz) + '. Wybierz produkt, żeby sprawdzić szczegóły.',
      signals: best.shippingGrosz === undefined ? [shippingNotice] : [],
      checks: [
        check('registry', 'Wyniki wyszukiwania w sieci', 'Odnośniki do ofert · ' + selected.size, 'pass'),
        check('registry', 'Produkt i cena ze sklepu', best.store + ' · ' + money(best.priceGrosz), 'pass'),
        ...(best.imageUrl ? [check('registry', 'Zdjęcie produktu', best.store, 'pass')] : []),
        ...(limitGrosz ? [check('policy', 'Limit ceny produktu', money(limitGrosz), 'pass')] : []),
        ...(preferBest && limitGrosz && items.length > 1 ? [check('registry', rankingLabel, rankingCriteria, 'pass')] : []),
      ],
      catalog: { total: items.length, items, sources, ...(limitGrosz ? { limitGrosz } : {}) },
    };
  };
}
