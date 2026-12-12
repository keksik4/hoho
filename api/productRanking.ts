import type { CatalogItem } from '../shared/shop.ts';
import { ratingSource, simulatedTotal } from '../shared/shipping.ts';

// A limit remains a ceiling. A request for the best *price* still means cheapest.
function folded(request: string) {
  return request.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ł', 'l');
}

export function wantsLowestPrice(request: string) {
  return /\b(?:najtan\w*|tan(?:i|ia|ie|iego|ich|iej|io)|tansz\w*|najtaniej|najnizsz\w* cen\w*|najlepsz\w* cen\w*|w najlepszej cenie|cheap|cheapest|best price|lowest price|as cheap as possible)\b/.test(folded(request));
}

export function wantsBest(request: string, fieldBudget = false): boolean {
  if (wantsLowestPrice(request)) return false;
  const text = folded(request);
  return fieldBudget || /\b(?:najlepsz\w*|najlepiej|najwyzej|topowy|polecany|best|top rated|highest rated|do|maks\w*|max|budzet\w*|under|up to|below|za|pln|zl)\b|\d(?:zl|pln)\b/.test(text);
}

export const rankingLabel = 'Dobór do budżetu';
export const rankingCriteria = 'Modele blisko limitu, cechy i dostępne oceny';

function memory(item: CatalogItem) {
  const text = [item.title, ...item.features].join(' · ');
  const ram = Number(/\b(\d{1,2})\s*(?:GB\s*RAM|(?:GB\s*)?\/\s*\d)/i.exec(text)?.[1] ?? 0);
  const storage = Number(/\b(32|64|128|256|512|1024)\s*GB\b/i.exec(text)?.[1] ?? 0);
  return { text, ram, storage };
}

export function phoneMatches(item: CatalogItem, input: string) {
  const { text, ram, storage } = memory(item);
  for (const match of input.matchAll(/\b(?:(minimum|min\.?|co najmniej|at least)\s*)?(\d+)\s*gb\b/gi)) {
    const wanted = Number(match[2]);
    const actual = wanted < 32 ? ram : storage;
    if (match[1] ? actual < wanted : actual !== wanted) return false;
  }
  if (/\b5g\b/i.test(input) && !/\b5g\b/i.test(text)) return false;
  return true;
}

function phoneFeatures(item: CatalogItem) {
  if (item.category !== 'phone') return 0;
  const { text, ram, storage } = memory(item);
  return Math.min(1, ram / 12) * 0.13 + Math.min(1, storage / 512) * 0.18
    + (/\b(?:AMOLED|OLED)\b/i.test(text) ? 0.09 : 0) + (/\b(?:120|144|165)\s*Hz\b/i.test(text) ? 0.08 : 0);
}

// Ratings across stores may overlap. Use the largest sample within the cap,
// shrinking small samples toward neutral instead of rewarding a lone 5/5.
function evidence(item: CatalogItem, limit: number) {
  const rating = ratingSource(item.offers, limit)?.rating;
  const reviews = rating ? (rating.score - 4) * rating.count / (rating.count + 12) : 0;
  const personal = item.suggestion ? 1 : 0;
  return reviews + personal + phoneFeatures(item);
}

// Only rank whole models. Never choose a pricier seller to reach a budget.
// Keep inexpensive alternatives accessible, with a firm upper bound even
// after a price refresh. At equal evidence prefer the better documented offer.
export function bestInBudget(items: CatalogItem[], limit: number): CatalogItem[] {
  const available = items.filter(item => item.offers[0] && simulatedTotal(item.offers[0]) <= limit);
  const highest = Math.max(0, ...available.map(item => simulatedTotal(item.offers[0]!)));
  if (!highest) return available;
  const ceiling = highest >= limit * 0.8 ? limit : highest;
  return available.map(item => {
    const offer = item.offers[0]!;
    const price = simulatedTotal(offer);
    const tier = Math.max(0, Math.ceil((ceiling - price) * 5 / ceiling) - 1);
    const rating = ratingSource(item.offers, limit)?.rating;
    const weak = !!rating && rating.score < 4;
    const score = evidence(item, limit) + 0.05 * price / ceiling + (offer.shippingGrosz === undefined ? 0 : 0.08);
    return { item, tier, score, weak, unknown: offer.shippingGrosz === undefined };
  }).sort((a, b) => Number(a.weak) - Number(b.weak) || Number(a.unknown) - Number(b.unknown) || a.tier - b.tier || b.score - a.score).map(row => row.item);
}
