import { storefronts } from '../shared/storefronts.ts';
import type { CatalogItem, CatalogOffer, Intent, Result } from '../shared/shop.ts';
import { animalTopics, positiveTopics } from '../shared/giftTopics.ts';
import { check, money } from './checks.ts';
import { catalogStores, categories, market, selection, type PriceBook } from './market.ts';
import { rankForProfile } from './productFit.ts';
import { bestInBudget, phoneMatches, rankingCriteria, rankingLabel, wantsBest } from './productRanking.ts';
import { deskFilter } from './deskFit.ts';
import { tvFilter } from './tvFit.ts';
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
    if (/^(?:tylko|wylacznie|jedynie)$/.test(prefix) && /^(?:jbl|4f|thule|nike|adidas|ikea)$/.test(name)) return text;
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
type Pet = keyof typeof animalTopics;
export function petInterests(input: string, includingExcluded = false): Pet[] {
  const text = includingExcluded ? normalize(input) : positiveTopics(input);
  return (Object.keys(animalTopics) as Pet[]).filter(key => animalTopics[key].test(text));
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
  toaster: [/\bopiekacz/, /\bgofrownic/, /\b(?:czter|4 (?:tost|krom|szczelin))/, /\brozmraz/, /\bruszt/],
};
const custom = [/\bgrawer/, /\bpersonaliz/, /\bna zamowienie\b/];
// The category has already been checked. The classifier can repeat its
// noun inside a model phrase even when it is absent from the item's title.
// Only strip whole words of this category, never a brand, SKU or variant.
export const categoryNoun: Partial<Record<SearchIntent['category'], RegExp>> = {
  speaker: /\b(?:glosnik(?:a|i|ow|iem|u)?|speakers?)\b/g,
  headphones: /\b(?:sluchawk[iae]|sluchawek|headphones?|earphones?)\b/g,
  backpack: /\b(?:backpacks?|plecak(?:i|a|u|ow|iem)?)\b/g,
  desk: /\b(?:biurk[oau]|biurek|desks?)\b/g,
  tv: /\b(?:telewizor(?:a|y|ow)?|televisions?|tv)\b/g,
  skates: /\b(?:(?:lyzwo)?rol(?:ki|ek|kach|kami)|(?:inline )?skates?)\b/g,
  bike: /\b(?:rower(?:u|y|ow|em)?|bikes?|bicycles?)\b/g,
  shoes: /\b(?:buty|butow|obuwie|obuwia|shoes?)\b/g,
  toaster: /\b(?:toster(?:a|y|ow)?|toasters?)\b/g,
  reader: /\b(?:czytnik(?:a|i|ow)?(?: e ?bookow)?|e ?readers?)\b/g,
  lamp: /\b(?:lamp(?:k?[aie]|ek)|lamps?)\b/g,
  phone: /\b(?:telefon(?:u|y|ow)?|smartfon(?:u|y|ow)?|(?:smart)?phones?)\b/g,
  powerbank: /\bpower ?bank(?:u|i|ow|s)?\b/g,
  keyboard: /\b(?:klawiatur[aye]|keyboards?)\b/g,
  mouse: /\b(?:mysz(?:y|k[aei]|ek)?|mouse|mice)\b/g,
  smartwatch: /\bsmartwatch(?:a|e|y|es)?\b/g,
  tablet: /\btablet(?:u|y|ow|s)?\b/g,
  monitor: /\bmonitor(?:a|y|ow|s)?\b/g,
  laptop: /\blaptop(?:a|y|ow|s)?\b/g,
  boardgame: /\b(?:gra planszowa|gry planszowe|planszowk[aei]|board ?games?)\b/g,
  book: /\b(?:ksiazk[aei]|ksiazek|books?)\b/g,
  mug: /\b(?:kubek|kubk[ai]|mugs?)\b/g,
  blanket: /\b(?:koc(?:a|e|ow)?|blankets?)\b/g,
  bottle: /\b(?:butelk[aei]|bottles?)\b/g,
};
// Explicit requirements are stricter than a recipient's general interests.
// The request and the catalogue text have both been normalized.
const headphoneFeatures: [RegExp, RegExp][] = [
  [/\b(?:dla graczy|gamingow|do gier)/, /\b(?:dla graczy|gaming)/],
  [/\bz (?:wbudowanym )?mikrofonem\b/, /\b(?:wbudowany mikrofon|z mikrofonem)\b/],
  [/\bprzewodow/, /\bprzewodow/],
  [/\bwodoodporn/, /\bwodoodporn/],
];

// Match the published fit, sport and main colour. An accent in a colourway
// (e.g. black uppers with a white logo) does not make a shoe white.
const shoeFeatures: [RegExp, RegExp][] = [
  [/\b(?:mesk|dla mezczyzn|dla panow|dla biegacza\b)/, /\bmesk/],
  [/\b(?:damsk|kobiec|dla kobiet|dla pan\b|dla biegaczk)/, /\bdamsk/],
  [/\bdorosl/, /\b(?:mesk|damsk|dorosl)/],
  [/\b(?:dziec|junior)/, /\bdzieciec/],
  [/\b(?:niemowl|maluch|najmlodsz)/, /\bnajmlodsz/],
  [/\b(?:mlodziez|nastolat)/, /\bmlodziez/],
  [/\b(?:dziewczat|dziewczynk|dziewczynek)/, /\bdzieciec.*\b(?:dziewczat|unisex)/],
  [/\bchlop(?:c|iec|akow)/, /\bdzieciec.*\b(?:chlopcow|unisex)/],
  [/\b(?:bieg|running|jogging)/, /\bbiegania/],
  [/\b(?:trening|trenowa|silown|fitness)/, /\btreningowe/],
  [/\b(?:koszykow|koszykarsk|do kosza\b|basket)/, /\bkoszykowki/],
  [/\b(?:sneaker|sportswear|na co dzien\b|codzienn)/, /\bsportswear/],
  [/\basfal/, /\basfal/],
];
const shoeColours = [...colors, 'granatow', 'zolt', 'turkusow', 'kremow', 'zlote', 'bordow'];
const otherShoes = /\b(?:trekking|gorsk|trail|terenow|w teren|pilk|korki|halow|tenis|siatk|zimow|sandal|szpilk|sznurowk|wkladk|pasta do but)/;

export function shoeFilter(request: string) {
  if (otherShoes.test(request)) return () => false;
  const attributes = shoeFeatures.filter(([phrase]) => phrase.test(request)).map(([, feature]) => feature);
  const colourText = request.replace(/\bczern\w*/g, 'czarn').replace(/\bbiel\b/g, 'bial');
  const shades = shoeColours.filter(word => (' ' + colourText).includes(' ' + word));
  // The numeric suffix identifies the variant. HJ9198-012 must never return HJ9198-003.
  const variant = /\b[a-z]{2}\d{4} \d{3}\b(?! (?:zl|pln)\b)/.exec(request)?.[0];
  return (item: CatalogItem, title = normalize(item.title)) => {
    if (variant && !has(title, variant)) return false;
    const features = item.features.map(normalize);
    const desc = features.join(' ');
    if (!attributes.every(test => test.test(desc))) return false;
    return !shades.length || features.some(feature => shades.some(shade => feature.startsWith(shade)));
  };
}

// Model IDs may be written with spaces, a slash or no separators. Match
// the whole variant when specified, even if the classifier omitted it.
function toasterFilter(request: string, input: string) {
  const part = /\b(?:pokryw|czesc|zamiennik|torb|bateri|tack|ruszt|galk|uszczelk)\w* (?:\w+ ){0,3}(?:do|na) (?:toster|philips|hd ?\d)/;
  if (part.test(request) || /\b(?:do kanapek|sandwich|grill)/.test(request)) return () => false;
  const maker = /\b(?:bosch|tefal|smeg|russell hobbs|zelmer|braun|beko|breville|kitchenaid|amica|delonghi|severin|raven|vesta)\b/.exec(request)?.[0];
  // Use the original slash to distinguish HD2581/90 from "HD2581 90 zł".
  const codes = [...input.matchAll(/\bhd[\s-]*(\d{4})(?:(?:\s*[/-]\s*)?(\d+)|\s+(\d{2})(?!\s*(?:z[łl]|pln|dni)))?\b/gi)]
    .map(([, model, suffix, spaced]) => 'hd' + model + (suffix || spaced ? ' ' + (suffix ?? spaced) : ''));
  const watts = /\b(\d{3,4}) ?w\b/.exec(request)?.[1];
  const suffix = codes.length ? undefined : /\b(\d{4,5})[-/](\d{2})\b/.exec(input);
  const two = /\b(?:dwi[ea]|dwoch|dwa|2|two) (?:krom|tost|szczelin|slice)/.test(request);
  const tray = /\b(?:tack|szuflad|crumb tray)/.test(request);
  return (title: string, desc: string) =>
    (!maker || has(title, maker)) && codes.every(code => has(title, code)) && (!watts || has(desc, watts + ' w'))
    && (!suffix || has(title, suffix[1] + ' ' + suffix[2]))
    && (!two || /\b(?:dwie szczeliny|dwa tosty)\b/.test(desc)) && (!tray || /\btack/.test(desc));
}

// Match only documented skate specifications. A model number such as 80
// is neither a shoe size nor evidence for an 80 mm wheel.
function skatesFilter(request: string, input: string) {
  if (/\b(?:drukar|papier|paragon|mebl|krzes|waliz|kase fiskal|wrotk|roller skates|zamienn|do bram)/.test(request)
    || /\b(?:kolk|kola|hamul|lozysk|ochraniacz)\w* (?:do|na) (?:lyzwo)?rol/.test(request)) return () => false;
  const requirements: [RegExp, RegExp][] = [
    [/\b(?:damsk|women|female|dla kobiet|dla pan\b)/, /\bdamsk|\bdla doroslych unisex/],
    [/\b(?:mesk|men|male|dla mezczyzn|dla panow)/, /\bmesk|\bdla doroslych unisex/],
    [/\b(?:dziec|junior|kids?|child)/, /\bdla dzieci\b/],
    [/\b(?:dorosl|adult)/, /\bdla doroslych\b/],
    [/\b(?:dziewcz|girl)/, /\bdla (?:dziewczynek|dzieci unisex)\b/],
    [/\b(?:chlop|boy)/, /\bdla (?:chlopcow|dzieci unisex)\b/],
    [/\b(?:regulowan|adjustable)/, /\bregulowane\b/],
    [/\b(?:miejsk|urban|street|do miasta)/, /\burban\b/],
    [/\b(?:fitness|rekreacyjn)/, /\b(?:fitness|rekreacyjne)\b/],
    [/\b(?:szybk|speed)/, /\bszybkiej jazdy\b/],
    [/\b(?:freeride|freeskate)\b/, /\bfreeride\b/],
    [/\b(?:ochraniacz|protector)/, /\bochraniacz/],
    [/\b(?:led|swiecac)/, /\bled\b/],
    [/\balumini/, /\baluminiow/],
  ];
  const must = requirements.filter(([phrase]) => phrase.test(request));
  const wheels = /\b(\d{2,3}) ?mm\b/.exec(request)?.[1];
  const size = /\b(?:rozmiar\w*|rozm\.?|size|eu)\s*(?:eu\s*)?(\d{2}(?:[.,]5)?)\b/i.exec(input)?.[1];
  return (item: CatalogItem, desc: string) => {
    if (!must.every(([, attribute]) => attribute.test(desc))) return false;
    if (wheels && !item.features.some(f => f.startsWith('Kółka ') && has(normalize(f), wheels + ' mm'))) return false;
    if (!size) return true;
    const wanted = Number(size.replace(',', '.'));
    const variants = item.features.find(f => f.startsWith('Rozmiary '))?.slice(9).replaceAll(',', '.');
    return !!variants?.split(' / ').some(variant => {
      const [from, to = from] = variant.split('-').map(Number);
      return from !== undefined && to !== undefined && wanted >= from && wanted <= to;
    });
  };
}

// The model may suggest a category and literal keywords. It cannot supply prices, IDs or URLs.
function predicate(request: string, { category, terms }: SearchIntent, input: string, specific: boolean) {
  if (outsideCatalog(request)) return () => false;
  const required = [...custom, ...(requirements[category] ?? [])].filter(pattern => pattern.test(request));
  if (specific && category === 'headphones') {
    for (const [phrase, proof] of headphoneFeatures) if (phrase.test(request)) required.push(proof);
  }
  const adultBike = category === 'bike' && /\bdorosl/.test(request);
  const brand = brands.filter(name => has(request, name));
  const mentioned = titles.filter(p => p.category === category && has(request, p.title));
  const named = /\b(?:marki|marka|firmy|producenta) (\w+)/.exec(request)?.[1];
  const shoes = category === 'shoes' ? shoeFilter(request) : undefined;
  const toaster = category === 'toaster' ? toasterFilter(request, input) : undefined;
  const skates = category === 'skates' ? skatesFilter(request, input) : undefined;
  const desk = category === 'desk' ? deskFilter(request, input, titles) : undefined;
  const television = category === 'tv' ? tvFilter(request, input) : undefined;
  const color = shoes ? [] : colors.filter(word => (' ' + request).includes(' ' + word));
  const types = bikes.filter(pattern => pattern.test(request));
  const needs = petNeeds.filter(pattern => pattern.test(request));
  const noAnc = withoutAnc.test(request);
  const needsAnc = !noAnc && anc.test(request);
  const wireless = /\b(?:bezprzewodow\w*|bluetooth|wireless)\b/.test(request);
  const noun = categoryNoun[category];
  const keys = terms.map(normalize).filter(term => term && has(request, term))
    .map(term => noun ? term.replace(noun, ' ').trim() : term)
    .filter(term => !wireless || !/^(?:bezprzewodow\w*|wireless)$/.test(term))
    .flatMap(term => toaster || television ? term.split(' ') : [term])
    .filter(term => !brand.includes(term))
    .filter(term => category !== 'pets' || !(petInterests(term).length ||
      (!term.includes(' ') && (toy.test(term) || petNeeds.some(type => type.test(term))))))
    .map(compact).filter(Boolean).slice(0, 10);
  const models = request.match(/\b(?=[a-z\d]*[a-z])(?=[a-z\d]*\d)[a-z\d]{3,}\b/g) ?? [];
  const exact = [...new Set([...keys, ...models.filter(x => !/^\d+(?:zl(?:ot\w*)?|pln|dni)$/.test(x))])]
    .filter(term => category !== 'phone' || !/^\d+gb$/.test(term))
    .filter(term => !desk?.handled.has(term) && !television?.handled.has(term));
  // In TV searches "OLED 55" is a panel and a diagonal, not a series from the monitor catalog.
  const series = television ? [] : [...request.matchAll(/\b([a-z]{2,}) \d+(?: \d\b)?\b(?! (?:zl(?:ot\w*)?|pln)\b)/g)]
    .filter(match => numberedSeries.has(match[1]!)).map(match => match[0]);
  return (item: CatalogItem) => {
    const title = normalize(item.title);
    if (shoes && !shoes(item, title)) return false;
    if (mentioned.length && !mentioned.some(p => has(title, p.title))) return false;
    const desc = normalize([item.title, ...item.features].join(' '));
    if (toaster && !toaster(title, desc)) return false;
    if (skates && !skates(item, desc)) return false;
    if (desk && !desk.matches(title, desc)) return false;
    if (television && !television.matches(title, desc)) return false;
    if (category === 'phone' && !phoneMatches(item, request)) return false;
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
    const seriesTitle = skates ? title.replace(/\bf i t\b/g, 'fit') : title;
    if (!series.every(term => has(seriesTitle, term))) return false;
    const corpus = compact(item.brand + ' ' + desc);
    return exact.every(term => corpus.includes(term));
  };
}

export function requestedDelivery(input: string): 'free' | 'known' | 'any' {
  const request = normalize(input);
  if (/\b(?:darmow|bezplatn)\w* (?:dostaw|wysylk|przesylk)/.test(request)
    || /\b(?:dostaw|wysylk|przesylk)\w* (?:gratis\b|za darmo\b|bezplatn|darmow|w cenie\b|(?:za )?0 (?:zl|pln)\b)/.test(request)
    || /\bbez (?:oplat\w* za |koszt\w* )(?:wysylk|dostaw|przesylk)/.test(request)) return 'free';
  if (/\bz (?:wliczona |uwzgledniona )?(?:dostawa|wysylka|przesylka)\b/.test(request)
    || /\b(?:wliczajac|uwzglednij|dolicz) (?:dostawe|wysylke|przesylke)\b/.test(request)
    || /\b(?:z (?:potwierdzonym |znanym )?|uwzglednij |dolicz )koszt\w* (?:dostawy|przesylki|wysylki)\b/.test(request)) return 'known';
  return 'any';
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
  const { category, maxDeliveryDays } = intent;
  const profile = options.inspiration?.mode === 'product' ? options.inspiration : undefined;
  const limitGrosz = profile
    ? Math.min(profile.limitGrosz, intent.limitGrosz ?? profile.limitGrosz)
    : intent.limitGrosz;
  const { request, stores } = requestedStores(input);
  // A budget entered through the product form is as binding as a written cap.
  // Never send the profile, or use its private budget to select refresh URLs.
  const bestLimit = wantsBest(request, !!profile) ? limitGrosz : undefined;
  const targets = category === 'pets' ? petInterests(input) : [];
  if (category === 'pets' && !targets.length && options.inspiration && !options.inspiration.others?.length) {
    targets.push(...options.inspiration.interests.filter(tag => tag === 'pets' || tag === 'cats'));
  }
  const matches = predicate(request, intent, input, !!profile);
  const valid = eligible(request, stores, options);
  const delivery = requestedDelivery(request);
  const ships = (offer: CatalogOffer) => delivery === 'any' ||
    (delivery === 'free' ? offer.shippingGrosz === 0 : offer.shippingGrosz !== undefined);
  const items = market.filter(item => item.category === category
    && (!targets.length || targets.includes(petFor(item))) && matches(item));
  const rank = () => items.flatMap(item => {
    const offers = book.offers(item).filter(valid).filter(ships);
    return offers.length ? [{ ...item, id: selection(item, offers), offers }] : [];
  }).sort((a, b) => byOfferPrice(a.offers[0]!, b.offers[0]!) || a.title.localeCompare(b.title, 'pl'));

  let ranked = rank();
  let refreshed = 0;
  let unavailable = false;
  if (refresh && ranked.length) {
    // Limit network cost and never export raw text, wallet attributes or model output.
    const priority = bestLimit && !profile ? bestInBudget(ranked, bestLimit) : [];
    const candidates = (priority.length ? priority : ranked).flatMap(p => p.offers).filter(o => o.condition === 'new').slice(0, 6);
    if (candidates.length) {
      let readings: Awaited<ReturnType<Refresh>> | undefined;
      try { readings = await refresh(candidates); } catch { unavailable = true; }
      if (readings) refreshed = book.observe(candidates, readings);
      ranked = rank();
    }
  }
  // Count matching offers after refreshing, before applying the budget or display cap.
  const counted = new Map<string, number>();
  for (const { offers } of ranked) {
    for (const { store } of offers) counted.set(store, (counted.get(store) ?? 0) + 1);
  }
  // Keep the remaining stores for comparison. Checkout independently checks the selected total.
  const inBudget = ranked.filter(p => limitGrosz === undefined || total(p.offers[0]!) <= limitGrosz);
  const sources = [...counted].map(([store, count]) => ({ store, count }));
  // Personal preferences are evaluated locally, after collecting public price readings.
  // Age and explicit use take priority over price. The stable profile sort
  // keeps customer reviews and budget tiers as tie-breakers for equal fits.
  const suitable = bestLimit ? bestInBudget(inBudget, bestLimit) : inBudget;
  const matched = profile ? rankForProfile(suitable, profile, request) : suitable;
  const shown = matched.slice(0, 30);
  const best = shown[0]?.offers[0];
  const nearest = ranked[0]?.offers[0];
  const reason = best ? 'CATALOG_MATCH' : 'NO_MATCH';
  const signals: string[] = [];
  if (best && (category === 'shoes' || category === 'skates')) {
    const guest = best.store === 'Nike' && best.shippingGrosz !== undefined ? 'Dostawa Nike dla gościa. ' : '';
    signals.push(guest + 'Rozmiar i dostępność sprawdź na stronie sklepu.');
  }
  if (unavailable) signals.push('Nie udało się odświeżyć cen. Sprawdź datę ostatniego odczytu przy ofercie.');
  if (maxDeliveryDays) signals.push('Termin dostawy wymaga sprawdzenia na stronie sklepu.');
  const unknown = shown.some(p => p.offers.some(o => o.shippingGrosz === undefined));
  const lead = best ?? nearest;
  if (lead && lead.shippingGrosz === undefined) signals.push(shippingNotice);
  else if (unknown) signals.push(mixedShippingNotice);
  if (best && shown[0]!.offers.length > 1 && shown[0]!.offers.every(o => o.shippingGrosz !== undefined)) {
    const delta = total(shown[0]!.offers.at(-1)!) - total(best);
    if (delta > 0) signals.push('Różnica między najtańszą i najdroższą ofertą tego modelu wynosi ' + money(delta) + '.');
  }
  let noMatch = 'Brak pasujących ofert. Sprawdź nazwę modelu lub zmień wybrane sklepy i stan produktu.';
  if (!nearest && delivery !== 'any' && items.some(item => book.offers(item).some(valid))) {
    noMatch = delivery === 'free'
      ? 'Brak ofert z potwierdzoną darmową dostawą. Zmień sklep lub dopuść płatną wysyłkę.'
      : 'Brakuje potwierdzonego kosztu wysyłki. Sprawdź inny sklep lub zapytaj o samą cenę produktu.';
  }
  const explanation = best
    ? shown[0]!.suggestion
      ? shown[0]!.title + ' · ' + amount(best) + '. ' + shown[0]!.suggestion.reason + '.'
      : (unknown || profile || bestLimit ? 'Oferta w ' : 'Najtaniej w ') + best.store + ' · ' + amount(best) + '. Wybierz model, aby sprawdzić szczegóły.'
    : nearest && limitGrosz !== undefined
      ? ranked[0]!.title + ' w ' + nearest.store + ' kosztuje ' + amount(nearest) +
        '. To o ' + money(total(nearest) - limitGrosz) + ' ponad limit. Zmień limit lub filtry.'
      : noMatch;
  return {
    decision: 'review', writes: 0, reason, explanation, signals,
    catalog: { total: matched.length, items: shown, sources, ...(limitGrosz ? { limitGrosz } : {}),
      ...(maxDeliveryDays ? { maxDeliveryDays } : {}) },
    checks: [
      check('registry', 'Kategoria', targets.length === 1
        ? (targets[0] === 'cats' ? 'Dla kota' : 'Dla psa') : categories[category], 'pass'),
      check('registry', 'Źródła', 'Sprawdzone sklepy · ' + storefronts(sources).length, sources.length ? 'pass' : 'warn'),
      check('registry', 'Ceny', refreshed ? 'Odczyty ze stron sklepów · ' + refreshed : 'Zapisane odczyty z datą',
        unavailable ? 'warn' : 'pass'),
      ...(limitGrosz ? [check('policy', unknown ? 'Limit symulacji' : 'Limit ceny', money(limitGrosz), best ? 'pass' : 'warn')] : []),
      ...(bestLimit && matched.length > 1 ? [check('registry', rankingLabel, rankingCriteria, 'pass')] : []),
    ],
  };
}
