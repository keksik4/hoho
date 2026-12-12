import type { CatalogItem, CatalogOffer, Check, Deal, Product } from '../shared/shop.ts';
import { byOfferPrice, deliveryUnknown, shippingTerms, simulatedTotal } from '../shared/shipping.ts';
import { check, money } from './checks.ts';
import { PriceBook, shops } from './market.ts';
import { assessItem } from './safety.ts';
import { productQuery, type WebFinder } from './web-search.ts';

type Supplement = { offers: CatalogOffer[]; searched: boolean; unavailable?: boolean };
const words = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').replaceAll('ł', 'l')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function sameVariant(item: CatalogItem, other: CatalogItem) {
  const b = words(other.brand);
  const a = words(item.brand);
  if (a !== 'inne' && b !== 'inne' && a !== b) return false;
  const title = words(item.title);
  const name = words(other.title);
  if (title === name) return true;
  // Additional words may be a different capacity, size or colour. Limit
  // equivalence to the full product code and identical variant qualifiers.
  const key = (s: string) => s.split(' ').filter(token =>
    !/^(?:toster|sluchawki|glosnik|buty|smartfon|telefon|kolor|marki)$/.test(token)).sort().join(' ');
  return /\b(?=[a-z0-9]*[a-z])(?=[a-z0-9]*\d{2})[a-z0-9]{4,}\b/.test(title) && key(title) === key(name);
}

// A supplementary lookup is comparison-only. It cannot change a selected
// merchant, the agreed amount, the card, or the user's pending consent.
export async function compareElsewhere(
  item: CatalogItem, find: WebFinder, stores?: string[], signal?: AbortSignal, delivery: 'any' | 'known' | 'free' = 'any',
): Promise<Supplement> {
  const known = new Set(item.offers.map(o => shops[o.store]));
  const allowed = Object.keys(shops).filter(store => !known.has(shops[store]) &&
    (!stores?.length || stores.includes(store)));
  const query = productQuery(item.title, {
    action: 'buy', recommendation: 'proceed', concerns: [], searchQuery: item.title,
  });
  const skip: Supplement = { offers: [], searched: false };
  if (!query || !allowed.length || signal?.aborted || item.offers.length !== 1 ||
      item.offers.some(o => o.condition && o.condition !== 'new')) return skip;
  const comparison = new PriceBook();
  try {
    const reply = await find(query, comparison, { stores: allowed, signal, delivery });
    const extra: CatalogOffer[] = [];
    for (const candidate of reply?.catalog?.items ?? []) {
      if (!sameVariant(item, candidate)) continue;
      const verified = assessItem(candidate, shops, false, new Date(), comparison);
      for (const offer of verified.offers) {
        if (!allowed.includes(offer.store) || known.has(shops[offer.store]) || offer.safety.status === 'blocked' ||
            (delivery === 'free' && offer.shippingGrosz !== 0) || (delivery === 'known' && offer.shippingGrosz === undefined)) continue;
        known.add(shops[offer.store]);
        extra.push(offer);
      }
    }
    return { offers: extra.sort(byOfferPrice), searched: true };
  } catch {
    return { offers: [], searched: true, unavailable: true };
  }
}

function review(merchant: string, rating: Deal['rating']) {
  return rating ? [check('registry', 'Opinie · ' + merchant,
    rating.score.toLocaleString('pl-PL') + '/5 · liczba ocen ' + rating.count.toLocaleString('pl-PL'), 'pass')] : [];
}

function simulatedAlternatives(baseGrosz: number): Check[] {
  const discount = Math.round(baseGrosz * 0.1);
  const shipping = 1499;
  return [
    check('registry', 'Symulacja ceny · odbiór', money(baseGrosz) + ' przy bezpłatnym odbiorze', 'warn'),
    check('registry', 'Symulacja ceny · rabat 10%', money(baseGrosz - discount + shipping) +
      ' z wysyłką za ' + money(shipping) + ' · poza zamówieniem', 'warn'),
  ];
}

// Only signed-in checkout renders hypothetical prices. They are never offers,
// never attributed to a shop and never used for ranking or authorization.
export function compareBeforePayment(product: Product, selected: Deal, extra?: Supplement) {
  const checks: Check[] = [];
  if (extra?.searched) {
    checks.push(check('registry', 'Ten sam wariant w sieci',
      extra.unavailable ? 'Nie udało się odczytać innych sklepów' : extra.offers.length
        ? 'Dodatkowe sklepy · ' + extra.offers.length : 'Brak drugiej potwierdzonej oferty',
      extra.offers.length ? 'pass' : 'warn'));
  }
  const sources = [...product.deals, ...(extra?.offers ?? []).map(o => ({
    merchant: o.store, baseGrosz: o.priceGrosz, ...shippingTerms(o), totalGrosz: simulatedTotal(o), rating: o.rating,
  }))];
  for (const d of sources) {
    checks.push(check('registry', 'Cena · ' + d.merchant, money(d.baseGrosz) +
      (deliveryUnknown(d) ? ' · dostawa do sprawdzenia' : ' · dostawa ' + money(d.shippingGrosz)),
      deliveryUnknown(d) ? 'warn' : 'pass'), ...review(d.merchant, d.rating));
  }
  if (!sources.some(s => s.rating)) checks.push(check('registry', 'Opinie', 'Brak potwierdzonych ocen', 'warn'));
  if (sources.length === 1) {
    checks.push(...simulatedAlternatives(selected.baseGrosz));
  } else {
    const delivery = sources.every(o => !deliveryUnknown(o));
    const prices = sources.map(d => delivery ? d.totalGrosz : d.baseGrosz);
    const difference = Math.max(...prices) - Math.min(...prices);
    checks.push(check('registry', delivery ? 'Różnica z dostawą' : 'Różnica bez dostawy', money(difference), 'pass'));
  }
  return checks;
}
