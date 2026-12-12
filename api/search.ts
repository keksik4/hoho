import type { CatalogItem, CatalogOffer, Intent, Result } from '../shared/shop.ts';
import { check, money } from './checks.ts';
import { catalogStores, categories, market, selection, type PriceBook } from './market.ts';
import type { Refresh } from './public-prices.ts';
import type { SearchIntent } from './routing.ts';
import { byOfferPrice, mixedShippingNotice, shippingNotice, simulatedTotal as total } from '../shared/shipping.ts';

type Options = Extract<Intent, { kind: 'assist' }>;
export type Match = Omit<Result, 'evidence'> & { reason: 'CATALOG_MATCH' | 'NO_MATCH'; writes: 0 };
const normalize = (s: string) => s.toLowerCase().replace(/ł/g, 'l').normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();
const compact = (s: string) => normalize(s).replaceAll(' ', '');
const has = (text: string, phrase: string) => (' ' + text + ' ').includes(' ' + phrase + ' ');
const brands = [...new Set(market.map(p => normalize(p.brand)))];
const titles = market.map(item => ({ category: item.category, title: normalize(item.title) }));
const colors = ['niebiesk', 'czarn', 'bial', 'srebrn', 'rozow', 'zielon', 'szar', 'bezow', 'fioletow',
  'czerwon', 'pomaranczow', 'grafitow', 'brazow'];

// Store filters from the form and the message intersect. A bare brand such as JBL is not a store.
const aliases = new Map<string, string>(catalogStores.map(store => [normalize(store), store]));
for (const store of catalogStores) {
  for (const part of store.split(' / ')) {
    const name = normalize(part);
    if (!aliases.has(name)) aliases.set(name, store);
  }
}
for (const [form, store] of Object.entries({
  'media markt': 'MediaMarkt', 'mediamarkcie': 'MediaMarkt', 'mediaexpert': 'Media Expert',
  'media expercie': 'Media Expert', 'media expertu': 'Media Expert',
  'xkom': 'x-kom', 'x komie': 'x-kom', 'komputroniku': 'Komputronik',
  'empiku': 'Empik', 'decathlonie': 'Decathlon', 'decathlonu': 'Decathlon', 'rtv euro': 'RTV EURO AGD',
})) aliases.set(form, store);
const names = [...aliases.keys()].sort((a, b) => b.length - a.length).join('|');
const storePattern = new RegExp('\\b(w|we|na|z|ze|od|sklep|sklepie|sklepach|i|lub|albo|tylko|wylacznie|jedynie) (' + names + ')(?= |$)', 'g');

export function requestedStores(input: string) {
  const stores = new Set<string>();
  const source = normalize(input.replace(/\b18\s*\+(?!\d)/g, ' dla dorosłych '));
  let end = -1;
  const request = source.replace(storePattern, (text, prefix: string, name: string, offset: number) => {
    if (/^(?:i|lub|albo)$/.test(prefix) && offset !== end) return text;
    if (/^(?:tylko|wylacznie|jedynie)$/.test(prefix) && /^(?:jbl|4f|thule|nike|ikea)$/.test(name)) return text;
    stores.add(aliases.get(name)!);
    end = offset + text.length + 1;
    return ' ';
  }).replace(/ +/g, ' ').trim();
  return { request, stores };
}

// [] in the public form means "all shops". A conflicting text restriction
// must instead produce an empty result, before prices are refreshed.
export function storeScope(input: string, selected?: string[]) {
  const { request, stores: named } = requestedStores(input);
  const stores = named.size ? [...named].filter(store => !selected?.length || selected.includes(store)) : selected;
  return { request, stores, conflict: named.size > 0 && !stores?.length };
}

export function storeConflict(limitGrosz: number): Match {
  return {
    reason: 'NO_MATCH', decision: 'review', writes: 0, signals: [],
    explanation: 'Sklep z wiadomości jest poza wybranymi filtrami. Zmień filtr sklepu lub treść prośby.',
    catalog: { items: [], total: 0, sources: [], limitGrosz },
  };
}

// A named accessory is not a request for the device it fits. These product
// families do not have a dedicated catalog category or verified public section.
export function outsideCatalog(request: string) {
  return /\b(?:wspornik|uchwyt|etui|pokrowiec|pokrowc|oslona|podstawk|zasilacz|pilot|kabel|kabl|futeral|czesci|filtr)\w* (?:\w+ ){0,2}(?:do|na|pod) /.test(request)
    || /\b(?:regal|polk|zakladk|podpork)\w* (?:\w+ ){0,3}ksiazk|\bksiazkow\w* (?:regal|polk)/.test(request)
    || /\b(?:bilet|wejsciowk|karnet|voucher|winyl)\w*\b|\bplyt\w* (?:cd|dvd|lp)\b/.test(request);
}

// Only interpret a standalone number as a model when it follows a catalog series, e.g. "Flip 7".
const numberedSeries = new Set(market.flatMap(p => [...normalize(p.title).matchAll(/\b([a-z]{2,}) \d+\b/g)]
  .map(match => match[1]!)).filter(word => !['max', 'maks', 'do', 'za'].includes(word)));
const bikes = [
  /\bmiejsk|\bdo miasta\b/, /\bmtb\b|\bgorsk/, /\bgravel/, /\bszos/, /\btrekking/,
  /\belektryczn|\be bike\b/, /\bdzieciec|\bdla dzieci|\bdla dziecka/, /\bdamsk|\bdla kobiet/, /\bmesk|\bdla mezczyzn/,
];
const anc = /\banc\b|\bredukcj\w* (?:szum|halas)/;
const petNeeds = [
  /\b(?:pilk|pilek|pilecz|balls?\b)/, /\bmysz(?:k|ek|y|\b)/, /\bwed(?:k|ek)/,
  /\bsmycz/, /\b(?:przysmak|smaczk|smakolyk|przekask)/, /\bdrapak/, /\blegowisk/, /\bkuwet/, /\bkarm[aye]\b/,
  /\bobroz/, /\bszel(?:k|ek)/, /\bkaganiec|\bkaganc/, /\bmis(?:k|ek)/, /\btransporter/, /\bmaskotk/,
];
const toy = /\b(?:zabaw|toys?\b)/;
const species = {
  cats: /\b(?:kot(?:a|em|y|u|ow|om|ami|ach|ek|k[aioue]|kow|kom|kiem|ce|ecz\w+)?|koci(?:e|a|at\w*|ak\w*|ar\w*|c\w*|ch|ego|ej)?|kocur\w*|cats?|kittens?|katzen?)\b/,
  pets: /\b(?:pies|ps(?:a|y|u|ow|om|em|ami|ach)|pies(?:ek|k\w+)|psi(?:ak\w*|e|a|ch|ego|ej|ar\w*)?|szczen\w+|dogs?|puppy|puppies|hund(?:e|es)?)\b/,
};
type Pet = keyof typeof species;
export function petInterests(input: string): Pet[] {
  const text = normalize(input);
  return (Object.keys(species) as Pet[]).filter(key => species[key].test(text));
}

// Only the curated catalog determines the animal, never the model or the listing title.
export function petFor(item: CatalogItem): Pet {
  return item.features.includes('Dla kota') ? 'cats' : 'pets';
}

export function petType(item: CatalogItem) {
  return item.features.find(text => text !== 'Dla kota') ?? 'Akcesorium';
}
const withoutAnc = /\bbez (?:aktywnej )?(?:anc\b|redukcj\w* (?:szum|halas))/;

// An explicit feature must be supported by the product title or its published
// attributes. A broad category from the classifier alone is insufficient.
const requirements: Partial<Record<SearchIntent['category'], RegExp[]>> = {
  lamp: [/\bsoln/, /\blawow/, /\bsolarn/, /\bczolow/, /\bnocn/],
  mug: [/\btermiczn/, /\bceramic|\bceramik/, /\bporcelan/],
  book: [/\bkucharsk|\bkulinarn/, /\bkryminal/, /\bromans/, /\bkomiks/, /\bbiografi/],
  boardgame: [/\bdorosl|\bod 18 lat\b/, /\bkarcian/, /\bkooperacyjn/],
};
const custom = [/\bgrawer/, /\bpersonaliz/, /\bna zamowienie\b/];

// The model may suggest a category and literal keywords. It cannot supply prices, IDs or URLs.
function predicate(request: string, { category, terms }: SearchIntent) {
  if (outsideCatalog(request)) return () => false;
  const required = [...custom, ...(requirements[category] ?? [])].filter(pattern => pattern.test(request));
  const adultBike = category === 'bike' && /\bdorosl/.test(request);
  const brand = brands.filter(name => has(request, name));
  const mentioned = titles.filter(p => p.category === category && has(request, p.title));
  const named = /\b(?:marki|marka|firmy|producenta) (\w+)/.exec(request)?.[1];
  const color = colors.filter(word => (' ' + request).includes(' ' + word));
  const types = bikes.filter(pattern => pattern.test(request));
  const needs = petNeeds.filter(pattern => pattern.test(request));
  const noAnc = withoutAnc.test(request);
  const needsAnc = !noAnc && anc.test(request);
  const wireless = /\b(?:bezprzewodow\w*|bluetooth|wireless)\b/.test(request);
  const keys = terms.map(normalize).filter(term => term && has(request, term) && !brand.includes(term))
    .filter(term => category !== 'pets' || !(petInterests(term).length ||
      (!term.includes(' ') && (toy.test(term) || petNeeds.some(type => type.test(term))))))
    .map(compact).filter(Boolean).slice(0, 10);
  const models = request.match(/\b(?=[a-z\d]*[a-z])(?=[a-z\d]*\d)[a-z\d]{3,}\b/g) ?? [];
  const exact = [...new Set([...keys, ...models.filter(x => !/^\d+(?:zl(?:ot\w*)?|pln|dni)$/.test(x))])];
  const series = [...request.matchAll(/\b([a-z]{2,}) \d+(?: \d\b)?\b(?! (?:zl(?:ot\w*)?|pln)\b)/g)]
    .filter(match => numberedSeries.has(match[1]!)).map(match => match[0]);
  return (item: CatalogItem) => {
    const title = normalize(item.title);
    if (mentioned.length && !mentioned.some(p => has(title, p.title))) return false;
    const desc = normalize([item.title, ...item.features].join(' '));
    if (!required.every(pattern => pattern.test(desc))) return false;
    if (adultBike && !/\b(?:dorosl|mesk|damsk)/.test(desc)) return false;
    if (named && !brand.length && !has(normalize(item.brand), named)) return false;
    if (brand.length && !brand.some(b => b === normalize(item.brand) || has(title, b))) return false;
    if (color.length && !color.some(c => (' ' + desc).includes(' ' + c))) return false;
    if (item.category === 'bike' && !types.every(type => type.test(desc))) return false;
    if (item.category === 'pets') {
      const type = normalize(petType(item));
      if (toy.test(request) && !/\b(?:zabaw|pilk|wedk|myszk|gra logiczna|toy)/.test(type)) return false;
      if (type.startsWith('drapak') && needs.length && !request.includes('drapak')) return false;
      if (!needs.every(need => need.test(desc))) return false;
    }
    if (noAnc && !withoutAnc.test(desc)) return false;
    if (needsAnc && (!anc.test(desc) || withoutAnc.test(desc))) return false;
    if (wireless && !/\b(?:bluetooth|bezprzewodow\w*|wireless|tws|airpods)\b/.test(desc)) return false;
    if (!series.every(term => has(title, term))) return false;
    const corpus = compact(item.brand + ' ' + desc);
    return exact.every(term => corpus.includes(term));
  };
}

function eligible(request: string, stores: Set<string>, options: Options) {
  const onlyNew = /\b(?:tylko now|wylacznie now|bez uzywan|nie ?uzywan|nie chce uzywan)/.test(request);
  const used = /\b(?:uzywan|used\b|z drugiej reki)/.test(request);
  const renewed = /\b(?:odnowion|refurbished\b)/.test(request);
  const fresh = /\b(?:now(?:e|y|a|ego|ej|ych)|new)\b/.test(request);
  const optional = /\b(?:tez|rowniez|takze|dopuszczam|moga byc|moze byc|ewentualnie)\b/.test(request)
    && !/\b(?:tylko|wylacznie) (?:uzywan|odnowion)/.test(request);
  return (o: CatalogOffer) => {
    if (options.stores?.length && !options.stores.includes(o.store)) return false;
    if (stores.size && !stores.has(o.store)) return false;
    if (onlyNew) return o.condition === 'new';
    if (o.condition === 'new') return fresh || optional || (!used && !renewed);
    if (used || renewed) return o.condition === 'used' ? used : renewed;
    return !fresh && options.includeUsed === true;
  };
}

function amount(offer: CatalogOffer) {
  return money(total(offer)) + (offer.shippingGrosz === undefined ? ' za produkt' : ' z dostawą');
}

export async function search(
  book: PriceBook, intent: SearchIntent, input: string, options: Options, refresh?: Refresh,
): Promise<Match> {
  const { category, limitGrosz, maxDeliveryDays } = intent;
  const { request, stores } = requestedStores(input);
  const targets = category === 'pets' ? petInterests(request) : [];
  if (category === 'pets' && !targets.length && options.inspiration && !options.inspiration.others?.length) {
    targets.push(...options.inspiration.interests.filter(tag => tag === 'pets' || tag === 'cats'));
  }
  const matches = predicate(request, intent);
  const valid = eligible(request, stores, options);
  const counted = new Map<string, number>();
  const items = market.filter(item => {
    if (item.category !== category || (targets.length && !targets.includes(petFor(item)))) return false;
    for (const offer of item.offers.filter(valid)) counted.set(offer.store, (counted.get(offer.store) ?? 0) + 1);
    return matches(item) && item.offers.some(valid);
  });
  const rank = () => items.map(item => {
    const offers = book.offers(item).filter(valid);
    return { ...item, id: selection(item, offers), offers };
  }).sort((a, b) => byOfferPrice(a.offers[0]!, b.offers[0]!) || a.title.localeCompare(b.title, 'pl'));

  let ranked = rank();
  let refreshed = 0;
  let unavailable = false;
  if (refresh && ranked.length) {
    // Limit network cost and never export raw text, wallet attributes or model output.
    const candidates = ranked.flatMap(p => p.offers).filter(o => o.condition === 'new').slice(0, 6);
    if (candidates.length) {
      let readings: Awaited<ReturnType<Refresh>> | undefined;
      try { readings = await refresh(candidates); } catch { unavailable = true; }
      if (readings) refreshed = book.observe(candidates, readings);
      ranked = rank();
    }
  }
  // Keep the remaining stores for comparison. Checkout independently checks the selected total.
  const inBudget = ranked.filter(p => limitGrosz === undefined || total(p.offers[0]!) <= limitGrosz);
  const sources = [...counted].map(([store, count]) => ({ store, count }));
  const shown = inBudget.slice(0, 6);
  const best = shown[0]?.offers[0];
  const nearest = ranked[0]?.offers[0];
  const reason = best ? 'CATALOG_MATCH' : 'NO_MATCH';
  const signals: string[] = [];
  if (unavailable) signals.push('Nie udało się odświeżyć cen. Sprawdź datę ostatniego odczytu przy ofercie.');
  if (maxDeliveryDays) signals.push('Termin dostawy wymaga sprawdzenia na stronie sklepu.');
  const unknown = shown.some(p => p.offers.some(o => o.shippingGrosz === undefined));
  if (nearest && nearest.shippingGrosz === undefined) signals.push(shippingNotice);
  else if (unknown) signals.push(mixedShippingNotice);
  if (best && shown[0]!.offers.length > 1 && shown[0]!.offers.every(o => o.shippingGrosz !== undefined)) {
    const delta = total(shown[0]!.offers.at(-1)!) - total(best);
    if (delta > 0) signals.push('Różnica między najtańszą i najdroższą ofertą tego modelu wynosi ' + money(delta) + '.');
  }
  const explanation = best
    ? (unknown ? 'Oferta w ' : 'Najtaniej w ') + best.store + ' · ' + amount(best) + '. Wybierz model, aby sprawdzić szczegóły.'
    : nearest && limitGrosz !== undefined
      ? ranked[0]!.title + ' w ' + nearest.store + ' kosztuje ' + amount(nearest) +
        '. To o ' + money(total(nearest) - limitGrosz) + ' ponad limit. Zmień limit lub filtry.'
      : 'Brak pasujących ofert. Sprawdź nazwę modelu lub zmień wybrane sklepy i stan produktu.';
  return {
    decision: 'review', writes: 0, reason, explanation, signals,
    catalog: { total: inBudget.length, items: shown, sources, ...(limitGrosz ? { limitGrosz } : {}) },
    checks: [
      check('registry', 'Kategoria', targets.length === 1
        ? (targets[0] === 'cats' ? 'Dla kota' : 'Dla psa') : categories[category], 'pass'),
      check('registry', 'Źródła', 'Sprawdzone sklepy · ' + sources.length, sources.length ? 'pass' : 'warn'),
      check('registry', 'Ceny', refreshed ? 'Odczyty ze stron sklepów · ' + refreshed : 'Zapisane odczyty z datą',
        unavailable ? 'warn' : 'pass'),
      ...(limitGrosz ? [check('policy', unknown ? 'Limit symulacji' : 'Limit ceny', money(limitGrosz), best ? 'pass' : 'warn')] : []),
    ],
  };
}
