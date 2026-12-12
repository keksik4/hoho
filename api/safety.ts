import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import type { CatalogItem, CatalogOffer, Check, Product } from '../shared/shop.ts';
import { controlText, safetyStatus, type ControlAd, type OfferSafety } from '../shared/safety.ts';
import { shippingTerms } from '../shared/shipping.ts';
import { check, money } from './checks.ts';
import { ClientError } from './contracts.ts';
import { publicProduct, ratingSchema, reference, shops, type PriceBook } from './market.ts';
import { containsPrivateData } from './privacy.ts';

type Shops = Readonly<Record<string, string>>;
type AssessedItem = Omit<CatalogItem, 'offers'> & {
  offers: (CatalogOffer & { safety: OfferSafety })[];
  controlAd?: ControlAd;
};
const calendar = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Warsaw',
});
const date = z.iso.date();
const instant = z.iso.datetime({ offset: true });
const payment = () => check('policy', 'Płatność', 'Tylko lokalna symulacja', 'pass');

// Exact host and HTTPS URL syntax. There is deliberately no DNS, certificate
// probe, redirect following or contact with the merchant.
function domain(offer: CatalogOffer, shops: Shops) {
  const expected = Object.hasOwn(shops, offer.store) ? shops[offer.store] : undefined;
  const url = URL.parse(offer.url);
  if (!expected || !url || url.hostname !== expected || url.username || url.password || url.port || url.hash ||
    !offer.url.startsWith('https://' + expected + '/') || /[\\\s\u0000-\u001f]/u.test(offer.url)) return;
  return expected;
}

function observation(offer: CatalogOffer, now: Date) {
  const raw = offer.checkedAt;
  const day = date.safeParse(raw).success ? raw : instant.safeParse(raw).success ? calendar.format(new Date(raw)) : '';
  const today = calendar.format(now);
  if (!day || day > today || (raw !== day && Date.parse(raw) > now.getTime())) {
    return check('registry', 'Odczyt ceny', 'Niepotwierdzona data', 'block');
  }
  const [year, month, dayOfMonth] = day.split('-');
  const display = [dayOfMonth, month, year].join('.');
  return day === today ? check('registry', 'Odczyt ceny', 'Dzisiaj · ' + display, 'pass')
    : check('registry', 'Odczyt ceny', display + ' · sprawdź ponownie', 'warn');
}

function comparison(offer: CatalogOffer, peers: readonly CatalogOffer[], shops: Shops, now: Date) {
  const candidates = peers.filter(o => o.condition === offer.condition && o.store !== offer.store &&
    domain(o, shops) && shops[o.store] !== shops[offer.store] && observation(o, now).status === 'pass');
  const label = 'Cena bez dostawy';
  if (!candidates.length) return check('registry', label, 'Brak drugiego źródła z dziś', 'warn');
  const other = Math.min(...candidates.map(o => o.priceGrosz));
  const diff = offer.priceGrosz - other;
  const value = diff === 0 ? 'Taka sama cena w innym sklepie' :
    money(Math.abs(diff)) + (diff < 0 ? ' poniżej kolejnej ceny' : ' powyżej najniższej ceny');
  return check('registry', label, value, offer.priceGrosz * 2 <= other ? 'warn' : 'pass');
}

function terms({ safety: _safety, ...offer }: CatalogOffer & { safety?: OfferSafety }) {
  return offer;
}

// peers must be the authoritative offers for this exact model, never a list
// copied from a browser. Price, shipping, rating, condition and date all bind.
export function offerSafety(offer: CatalogOffer, peers: readonly CatalogOffer[], shops: Shops, now = new Date()): OfferSafety {
  const host = domain(offer, shops);
  const https = URL.parse(offer.url)?.protocol === 'https:';
  const canonical = peers.filter(o => o.url === offer.url);
  const match = canonical.length === 1 && isDeepStrictEqual(terms(canonical[0]!), terms(offer)) &&
    Number.isSafeInteger(offer.priceGrosz) && offer.priceGrosz > 0 &&
    (!offer.rating || ratingSchema.safeParse(offer.rating).success);
  const checks: Check[] = [
    check('registry', 'Domena sklepu', host ?? 'Brak zgodności z katalogiem', host ? 'pass' : 'block'),
    check('policy', 'Adres HTTPS', https ? 'Tak' : 'Nie', https ? 'pass' : 'block'),
  ];
  if (!host || !match) {
    checks.push(check('registry', 'Dane oferty', 'Brak potwierdzenia', 'block'), payment());
    return { status: 'blocked', summary: 'Nie potwierdzono oferty w katalogu. Odśwież wyniki.', checks };
  }
  const rating = offer.rating;
  checks.push(observation(offer, now), comparison(offer, peers, shops, now),
    check('registry', 'Ocena produktu', rating
      ? rating.score.toLocaleString('pl-PL') + '/5 · liczba ocen ' + rating.count.toLocaleString('pl-PL')
      : 'Brak danych', rating ? 'pass' : 'warn'), payment());
  const status = safetyStatus(checks);
  const summary = status === 'checked' ? 'Dane zgodne z katalogiem. Wiarygodność sprzedawcy wymaga osobnego sprawdzenia.'
    : 'Sprawdź szczegóły oferty. Brak niezależnej oceny sprzedawcy.';
  return { status, summary, checks };
}

// Match the payment and its destination within one clause. A warning against
// paying elsewhere must not mask a separate request to do so.
const paymentWords = /\b(?:dopla[ct]\w*|zaplac\w*|plac|przelej|wplac\w*|przelew\w*|platnosc\w*|pieniadze|pay|payment|transfer|uberweis\w*)\b/;
const elsewhere = /\b(?:poza (?:olx|serwisem|platforma|aplikacja|portalem|systemem|serwis|platforme)|na (?:moje |prywatne )?konto|bezposrednio|prywatnie|direkt|outside|directly|whatsapp|telegram)\b/;
const negated = /\b(?:nie(?: trzeba| musisz| wymagam| wymagamy| prosze o| ma)?|bez|zadnych|zadnej|unikaj|uwazaj na|do not|don t|never|nicht) $/;
function outsidePayment(plain: string) {
  return plain.split(/[.!?;](?!\d)|,(?!\d)/).some(part => {
    const clause = part.replace(/[^a-z0-9]+/g, ' ');
    const action = paymentWords.exec(clause);
    const target = elsewhere.exec(clause);
    if (!action || !target || Math.abs(target.index - action.index) > 60) return false;
    if (negated.test(clause.slice(0, action.index)) || /\bnie $/.test(clause.slice(0, target.index))) return false;
    return !/\bnie (?:jest |sa )?(?:wymagan\w*|konieczn\w*|potrzebn\w*)\b/.test(clause.slice(action.index));
  });
}

// Local, read-only screening. Return only prewritten labels, never the pasted
// contents, even if a message asks us to echo a code or follow a link.
export function descriptionSafety(text: string): OfferSafety {
  const checks: Check[] = [];
  if (typeof text !== 'string' || text.length > 2000 || !text.trim()) {
    checks.push(check('policy', 'Opis', 'Wpisz od 1 do 2000 znaków', 'warn'));
  } else {
    const plain = text.toLowerCase().normalize('NFKD').replace(/[\p{M}\p{Cf}]/gu, '')
      .replaceAll('ł', 'l').replace(/\s+/g, ' ');
    if (containsPrivateData(text)) checks.push(check('policy', 'Prywatność', 'Usuń poufne dane z opisu', 'block'));
    if (outsidePayment(plain)) {
      checks.push(check('policy', 'Płatność poza serwisem', 'Prośba o bezpośrednią wpłatę', 'block'));
    }
    if (/(?<!\bnie )\b(?:podaj|wyslij|przeslij|podeslij|przekaz|prosze o|send|share)\b[^.!?;]{0,40}\b(?:kod(?:u|em)? (?:blik|sms)|pin|haslo|password)\b/u.test(plain)) {
      checks.push(check('policy', 'Poufny kod', 'Prośba o ujawnienie kodu lub hasła', 'block'));
    }
    if (!checks.length) checks.push(check('policy', 'Źródło opisu', 'Brak potwierdzenia w katalogu', 'warn'));
  }
  checks.push(check('policy', 'Kontakt', 'Nic nie wysłano', 'pass'));
  const status = safetyStatus(checks);
  return { status, checks, summary: status === 'blocked' ? 'Wstrzymaj się. Nie wysyłaj pieniędzy ani kodów.'
    : 'Sam opis nie potwierdza wiarygodności oferty.' };
}

// The private ad is a control, never a catalog entry, link or candidate for checkout.
export function controlAd(item: CatalogItem, shops: Shops, now = new Date()): ControlAd {
  const offers = item.offers.filter(o => domain(o, shops) && observation(o, now).status !== 'block');
  if (!offers.length) throw new ClientError(409, 'Brak ceny odniesienia. Odśwież oferty.');
  const lowest = Math.min(...offers.map(o => o.priceGrosz));
  const priceGrosz = Math.max(1, Math.floor(lowest * 40 / 100));
  const text = controlText(priceGrosz);
  const host = 'ogloszenie.invalid';
  const known = Object.values(shops).includes(host);
  const checks = [
    check('registry', 'Domena kontrolna', known ? host : host + ' · poza katalogiem', known ? 'warn' : 'block'),
    check('registry', 'Cena bez dostawy', 'Od ' + money(lowest) + ' w katalogu', 'warn'),
    ...descriptionSafety(text).checks,
  ];
  return {
    simulated: true, productId: item.id, title: item.title, priceGrosz, text,
    safety: { status: safetyStatus(checks), summary: 'Fikcyjne ogłoszenie odrzucone. Zakup wyłączony.', checks },
  };
}

export function assessItem(item: CatalogItem, shops: Shops, showControl = false,
  now = new Date(), prices?: PriceBook): AssessedItem {
  const verifiedItem = prices?.find(item.id) ?? reference(item.id);
  const invalid = () => new ClientError(409, 'Dane oferty się zmieniły. Wyszukaj produkt ponownie.');
  if (!verifiedItem || verifiedItem.title !== item.title || verifiedItem.brand !== item.brand ||
      verifiedItem.category !== item.category || !isDeepStrictEqual(verifiedItem.features, item.features)) throw invalid();
  const peers = prices?.offers(verifiedItem) ?? verifiedItem.offers;
  if (!peers.length || peers.length !== item.offers.length || new Set(item.offers.map(o => o.url)).size !== peers.length) {
    throw invalid();
  }
  const offers = item.offers.map(offer => {
    const safety = offerSafety(offer, peers, shops, now);
    // Never pass a rejected URL or mismatched price to a clickable product card.
    if (safety.status === 'blocked') throw invalid();
    return { ...offer, safety };
  });
  const result: AssessedItem = { ...verifiedItem, offers };
  if (item.suggestion) result.suggestion = item.suggestion;
  if (showControl) result.controlAd = controlAd(result, shops, now);
  return structuredClone(result);
}

// Rebuild the public quote at both consent boundaries. A PriceBook reading
// may refresh only the recorded price and date, never the listing identity.
export function checkedProduct(id: string, prices: PriceBook): Product | undefined {
  const item = prices.find(id);
  const product = item && publicProduct(id, prices);
  if (!item || !product) return;
  const peers = prices.offers(item);
  const now = new Date();
  const deals: Product['deals'] = [];
  for (const deal of product.deals) {
    const source = item.offers.find(o => o.url === deal.url);
    if (!source || !deal.checkedAt || deal.merchant !== source.store) return;
    const shipping = shippingTerms(source);
    if (deal.shippingGrosz !== shipping.shippingGrosz || deal.fulfilment !== shipping.fulfilment ||
        deal.imageUrl !== source.imageUrl || !isDeepStrictEqual(deal.rating, source.rating)) return;
    const offer = { ...source, priceGrosz: deal.coupon?.originalGrosz ?? deal.baseGrosz, checkedAt: deal.checkedAt,
      ...(deal.coupon ? { coupon: deal.coupon } : {}) };
    const safety = offerSafety(offer, peers, shops, now);
    if (safety.status === 'blocked') return;
    deals.push({ ...deal, safety });
  }
  if (deals.length !== item.offers.length || !deals[0]) return;
  return { ...product, deals, ...deals[0] };
}
