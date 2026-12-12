import type { CatalogItem, CatalogOffer, Intent, Result } from '../shared/shop.ts';
import { check, money } from './checks.ts';
import { categories, market, selection, type PriceBook } from './market.ts';
import type { Refresh } from './public-prices.ts';
import type { SearchIntent } from './routing.ts';

type Options = Extract<Intent, { kind: 'assist' }>;
type Match = Omit<Result, 'evidence'> & { reason: 'CATALOG_MATCH' | 'NO_MATCH'; writes: 0 };
const normalize = (s: string) => s.toLowerCase().replace(/ł/g, 'l').normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim();
const compact = (s: string) => normalize(s).replaceAll(' ', '');
const brands = [...new Set(market.map(p => normalize(p.brand)))];
const colors = ['niebiesk', 'czarn', 'bial', 'srebrn', 'rozow', 'zielon', 'szar', 'bezow', 'fioletow', 'czerwon'];
const words = (s: string) => ' ' + normalize(s) + ' ';

// The model may suggest a category and literal keywords. It cannot supply prices, IDs or URLs.
function predicate(input: string, terms: string[]) {
  const request = words(input);
  const keys = terms.map(normalize).filter(term => term && request.includes(' ' + term + ' '))
    .map(compact).filter(Boolean).slice(0, 10);
  const brand = brands.filter(brand => request.includes(' ' + brand + ' '));
  const color = colors.filter(word => request.includes(' ' + word));
  const anc = /\banc\b|redukcj\w* (?:szum|halas)/.test(request) && !/\bbez anc\b/.test(request);
  const wireless = /\b(?:bezprzewodow\w*|bluetooth|wireless)\b/.test(request);
  const models = request.match(/\b(?=[a-z\d]*[a-z])(?=[a-z\d]*\d)[a-z\d]{4,}\b/g) ?? [];
  const exact = [...new Set([...keys, ...models.filter(x => !/^\d+(?:zl|pln|dni)$/.test(x))])];
  return (item: CatalogItem) => {
    const desc = words([item.title, ...item.features].join(' '));
    if (brand.length && !brand.includes(normalize(item.brand))) return false;
    if (color.length && !color.some(c => desc.includes(' ' + c))) return false;
    if (anc && (!desc.includes(' anc ') || desc.includes(' bez anc '))) return false;
    if (wireless && !/\b(?:bluetooth|bezprzewodow\w*|wireless|tws|airpods)\b/.test(desc)) return false;
    const corpus = compact(item.brand + ' ' + desc);
    return exact.every(term => corpus.includes(term));
  };
}

function eligible(input: string, options: Options) {
  const request = normalize(input);
  const onlyNew = /\b(?:tylko now|wylacznie now|bez uzywan|nie uzywan)/.test(request);
  const used = /\b(?:uzywan|odnowion|refurbished|used|z drugiej reki)/.test(request) && !onlyNew;
  const mixed = options.includeUsed === true || /\b(?:tez|rowniez|takze|dopuszczam|lub|albo|i now)/.test(request);
  return (o: CatalogOffer) => {
    if (options.stores?.length && !options.stores.includes(o.store)) return false;
    if (o.condition === 'new') return !used || mixed;
    return !onlyNew && (used || options.includeUsed === true);
  };
}

export async function search(
  book: PriceBook, intent: SearchIntent, input: string, options: Options, refresh?: Refresh,
): Promise<Match> {
  const { category, limitGrosz, maxDeliveryDays } = intent;
  const matches = predicate(input, intent.terms);
  const valid = eligible(input, options);
  const counted = new Map<string, number>();
  const items = market.filter(item => {
    if (item.category !== category) return false;
    for (const offer of item.offers.filter(valid)) counted.set(offer.store, (counted.get(offer.store) ?? 0) + 1);
    return matches(item) && item.offers.some(valid);
  });
  const rank = () => items.map(item => {
    const offers = book.offers(item).filter(valid);
    return { ...item, id: selection(item, offers), offers };
  }).sort((a, b) => a.offers[0]!.priceGrosz - b.offers[0]!.priceGrosz || a.title.localeCompare(b.title, 'pl'));

  let ranked = rank();
  let refreshed = 0;
  if (refresh && ranked.length) {
    // Limit network cost and never export raw text, wallet attributes or model output.
    const candidates = ranked.flatMap(p => p.offers).filter(o => o.condition === 'new').slice(0, 6);
    if (candidates.length) {
      const readings = await refresh(candidates).catch(() => new Map());
      book.observe(candidates, readings);
      refreshed = candidates.filter(o => readings.has(o.url)).length;
      ranked = rank();
    }
  }
  const inBudget = ranked.filter(p => limitGrosz === undefined || p.offers[0]!.priceGrosz <= limitGrosz);
  const sources = [...counted].map(([store, count]) => ({ store, count }));
  const shown = inBudget.slice(0, 6);
  const best = shown[0]?.offers[0];
  const nearest = ranked[0]?.offers[0];
  const reason = best ? 'CATALOG_MATCH' : 'NO_MATCH';
  const signals: string[] = [];
  if (maxDeliveryDays) signals.push('Termin dostawy wymaga sprawdzenia na stronie sklepu.');
  if (best && best.shippingGrosz === undefined) signals.push('Sklep nie podał kosztu dostawy. W podsumowaniu uwzględnię odbiór.');
  if (best && shown[0]!.offers.length > 1) {
    const delta = shown[0]!.offers.at(-1)!.priceGrosz - best.priceGrosz;
    if (delta > 0) signals.push('Różnica cen tego modelu wynosi ' + money(delta) + ' przed doliczeniem dostawy.');
  }
  const explanation = best
    ? 'Najniższa cena produktu to ' + money(best.priceGrosz) + ' w ' + best.store + '. Wybierz model, aby sprawdzić pełną kwotę.'
    : nearest && limitGrosz !== undefined
      ? 'Najniższa cena to ' + money(nearest.priceGrosz) + '. Zwiększ limit o ' + money(nearest.priceGrosz - limitGrosz) + ' lub zmień filtry.'
      : 'Brak pasujących ofert. Sprawdź nazwę modelu lub zmień wybrane sklepy i stan produktu.';
  return {
    decision: 'review', writes: 0, reason, explanation, signals,
    catalog: { total: inBudget.length, items: shown, sources, ...(limitGrosz ? { limitGrosz } : {}) },
    checks: [
      check('registry', 'Kategoria', categories[category], 'pass'),
      check('registry', 'Źródła', 'Sprawdzone sklepy · ' + sources.length, sources.length ? 'pass' : 'warn'),
      check('registry', 'Ceny', refreshed ? 'Odczyty ze stron sklepów · ' + refreshed : 'Zapisane odczyty z datą', 'pass'),
      ...(limitGrosz ? [check('policy', 'Limit ceny', money(limitGrosz), best ? 'pass' : 'warn')] : []),
    ],
  };
}
