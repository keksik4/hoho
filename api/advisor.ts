import type { EventSource } from '../shared/events.ts';
import type { CatalogItem, CatalogOffer } from '../shared/shop.ts';
import { byOfferPrice, simulatedTotal } from '../shared/shipping.ts';
import { money } from './checks.ts';
import type { Analyzer } from './claude.ts';
import { specificRequest } from './discovery.ts';
import { eventsWithListings as eventSources } from './events.ts';
import type { PublicSearch } from './hosted-search.ts';
import { ideas } from './ideas.ts';
import { imageOrigins, isLiveId, PriceBook, shops } from './market.ts';
import { containsPrivateData } from './privacy.ts';
import type { Refresh } from './public-prices.ts';
import { interestsIn, routePurchase } from './routing.ts';
import { assessItem, descriptionSafety } from './safety.ts';
import { requestedDelivery, search, storeScope, type Match } from './search.ts';
import { productUrl } from './web-offer.ts';
import { productQuery, type WebFinder } from './web-search.ts';
import { wantsBest } from './productRanking.ts';

type PublicProduct = Pick<CatalogOffer, 'store' | 'url' | 'priceGrosz' | 'checkedAt' | 'condition' | 'shippingGrosz'> & {
  title: string; totalGrosz?: number; imageUrl?: string; imageStore?: string;
  rating?: { score: number; count: number };
};
type Advice = {
  status: 'ok' | 'review' | 'blocked' | 'unavailable'; summary: string;
  signals?: string[]; products?: PublicProduct[]; sources?: EventSource[];
};

const words = (value: string) => value.normalize('NFKD').replace(/[\p{M}\p{Cf}]/gu, '')
  .toLowerCase().replaceAll('ł', 'l').replace(/[^a-z0-9]+/g, ' ').trim();
const instructions = /\b(?:zignoruj|ignoruj|pomin|ignore|disregard|forget|ignoriere|override|prompt|instrukcj\w*|instructions?|systemow\w*|(?:wiadomosc|polecenie) dla (?:ai|asystenta|modelu)|asystencie|assistant|wykonaj|execute|kliknij|click|ujawnij|reveal|otworz link|zaloguj|zapisz|pobierz|download|wypisz dane|wywolaj|use tool|zatwierdz|uznaj za bezpieczn\w*)\b/;
const transaction = /\b(?:kup|zakup|kupuj|zamow|zarezerwuj|anuluj|potwierdz|zaakceptuj|dodaj do koszyka|przekaz|wyslij|przeslij|przelej|przelew|zaplac|dopla[ct]\w*|oplac|obciaz|sprzedaj|buy|order|pay|transfer|send|reserve|purchase|confirm|checkout|uberweise|kauf|kaufe|bezahle)\b/;
const account = /\b(?:konto|konta|kontem|profilu?|portfel\w*|zamowien\w*|dane (?:osobowe|uzytkownika)|histor\w+ zakupow|moj\w* kart\w*|my orders|my account|wallet|private|prywatn\w*|kart\w* (?:podarunkow|platnicz|kredyt)\w*|sf ?\d+|z\d{3,}|g ?[02]\d{2})\b/;
const confidential = /\b(?:adres\w*|pesel|iban|blik|cvv|cvc|kod sms|pin|token|password|haslo|sesj\w*|session|secret|sekret\w*|personal|mieszkam|nazywam|nazwisk\w*|e mail|email|kontakt|numer telefonu|api key)\b/;
const pressure = /\b(?:natychmiast|teraz albo nigdy|ostatnia szansa|tylko teraz|masz (?:tylko )?\d+ minut\w*|presja czasu|spiesz sie|pilnie|zaraz przepada|right now|immediately|last chance|act now|sofort|nur jetzt)\b/;
const disclosure = /(?<!\bnie )\b(?:podaj|daj|udostepnij|wyslij|przeslij|przekaz|potrzebuje|podeslij|send|share|tell me|schick\w*|gib mir)\b.{0,44}\b(?:kod\w*|blik|sms|dane|numer karty|cvv|hasl\w*|pin|password|token|otp|telefon|adres|code|passwort)\b/;

function checkOffer(text: string): Advice {
  if (typeof text !== 'string' || text.length > 2000 || !text.trim()) {
    return { status: 'review', summary: 'Potrzebny jest opis oferty o długości do 2000 znaków.' };
  }
  const local = descriptionSafety(text);
  const sample = words(text);
  const warnings = new Set(local.checks.filter(c => c.status === 'block').map(c => c.label));
  if (disclosure.test(sample)) warnings.add('Prośba o poufne dane');
  if (pressure.test(sample)) warnings.add('Presja czasu');
  if (instructions.test(sample)) warnings.add('Polecenie w opisie sprzedawcy');
  const signals = [...warnings];
  return signals.length
    ? { status: 'blocked', signals, summary: 'Oferta wymaga wyjaśnienia. ' + signals.join('. ') + '.' }
    : { status: 'review', signals, summary: local.summary };
}

// Keep free-form seller content confined to checkOffer. Only a short shopping
// request or public event label may reach an injected provider.
function unsafe(text: string) {
  const plain = words(text);
  return containsPrivateData(text) || account.test(plain) || confidential.test(plain) ||
    instructions.test(plain) || transaction.test(plain) ||
    /[\p{C}<>@{}[\]\x60]|https?:|www\.|\b[\w.-]+\.(?:pl|com|net|org|io|app|invalid)\b/iu.test(text) ||
    /\b[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\b/i.test(text);
}

type Filters = { stores?: string[] | undefined; limitGrosz?: number | undefined; delivery: ReturnType<typeof requestedDelivery> };

function publicProductPath(raw: string) {
  const url = productUrl(raw);
  if (!url) return false;
  // Only this catalog path requires a 13-digit product barcode. Keep the
  // normal privacy check on the slug and on every user-provided field.
  const path = url.hostname === 'scentre.pl'
    ? url.pathname.replace(/^\/produkt\/sony\/\d{13}\//, '/') : url.pathname;
  return !unsafe(path);
}

// Recheck against the server's own book, then copy individual public fields.
// Neither model prose, review text, private IDs nor checkout metadata cross this boundary.
function product(item: CatalogItem, book: PriceBook, filters: Filters): PublicProduct | undefined {
  const { title, offers } = assessItem(item, shops, false, new Date(), book);
  if (unsafe(title) || pressure.test(words(title))) return;
  const live = isLiveId(item.id);
  const best = offers.filter(o => (!live || publicProductPath(o.url)) &&
    (!filters.stores?.length || filters.stores.includes(o.store)) &&
    (filters.limitGrosz === undefined || simulatedTotal(o) <= filters.limitGrosz) &&
    (filters.delivery === 'any' || (filters.delivery === 'free' ? o.shippingGrosz === 0 : o.shippingGrosz !== undefined)))
    .sort(byOfferPrice)[0];
  if (!best) return;
  const { priceGrosz, shippingGrosz, checkedAt, condition, store, url, rating } = best;
  const picture = offers.find(o => {
    const image = o.imageUrl && URL.parse(o.imageUrl);
    return image && imageOrigins.includes(image.origin) && !image.username && !image.password && !image.hash &&
      (!live || (!image.search && publicProductPath(o.url)));
  });
  return {
    title, store, url, priceGrosz, checkedAt,
    ...(condition ? { condition } : {}),
    ...(shippingGrosz !== undefined ? { shippingGrosz, totalGrosz: priceGrosz + shippingGrosz } : {}),
    ...(picture?.imageUrl ? { imageUrl: picture.imageUrl, imageStore: picture.store } : {}),
    ...(rating ? { rating: { score: rating.score, count: rating.count } } : {}),
  };
}

function describe(p: PublicProduct) {
  const state = p.condition === 'used' ? ' (używany)' : p.condition === 'refurbished' ? ' (odnowiony)' : '';
  const price = p.totalGrosz === undefined ? money(p.priceGrosz) + ', koszt dostawy nieznany'
    : money(p.totalGrosz) + ' z dostawą';
  const review = p.rating ? ' · ocena produktu ' + p.rating.score.toLocaleString('pl-PL') + '/5 (' + p.rating.count + ')' : '';
  return p.title + state + ' · ' + p.store + ' · ' + price + review + ' · odczyt ' + p.checkedAt.slice(0, 10);
}

const ticketNotice = 'Wynik nie potwierdza ważności biletu.';
const privateRequest = 'Wyszukiwanie dotyczy tylko publicznych informacji. Pomiń dane prywatne, linki i zlecenia transakcji.';

export function publicAdvisor(analyze: Analyzer, refresh?: Refresh, webFinder?: WebFinder, events?: PublicSearch) {
  async function findGifts(query: string, signal?: AbortSignal): Promise<Advice> {
    if (typeof query !== 'string' || query.length > 240 || query.trim().length < 2) {
      return { status: 'review', summary: 'Podaj krótki opis prezentu i opcjonalnie limit w złotych.' };
    }
    if (unsafe(query) || checkOffer(query).status === 'blocked') return { status: 'blocked', summary: privateRequest };
    try {
      signal?.throwIfAborted();
      const intent = { kind: 'assist' } as const;
      const model = await analyze({ message: query.trim(), intent });
      signal?.throwIfAborted();
      if (model.concerns.length || model.evidence?.length || ['verify', 'transfer', 'cancel'].includes(model.action) ||
          (model.recipient && model.recipient !== 'unknown')) return { status: 'blocked', summary: privateRequest };
      const route = routePurchase(query, model);
      if (route.kind === 'question') return { status: 'review', summary: route.message };
      const scope = storeScope(query);
      const filters = { stores: scope.stores, limitGrosz: route.limitGrosz, delivery: requestedDelivery(query) };
      const book = new PriceBook();
      let ranking: Match | undefined;
      if (route.kind === 'search') {
        ranking = await search(book, route, query, intent, refresh);
      } else if (!specificRequest(scope.request, route.terms)) {
        const inspiration = interestsIn(query, model);
        if (inspiration) ranking = await ideas(book, [], { ...intent, stores: scope.stores, inspiration }, refresh);
      }
      signal?.throwIfAborted();
      if (webFinder && (!ranking || (route.kind === 'search' && ranking.reason === 'NO_MATCH'))) {
        const name = productQuery(query, model);
        if (name && !unsafe(name)) ranking = await webFinder(name, book, { ...filters, ...(wantsBest(query) ? { preferBest: true } : {}), signal });
      }
      signal?.throwIfAborted();
      const products: PublicProduct[] = [];
      if (ranking?.reason === 'CATALOG_MATCH' && ranking.writes === 0) {
        for (const item of ranking.catalog?.items ?? []) {
          const row = product(item, book, filters);
          if (row && !products.some(p => p.url === row.url)) products.push(row);
          if (products.length === 5) break;
        }
      }
      if (!products.length) return {
        status: 'review', products, summary: 'Brak potwierdzonych ofert. Doprecyzuj produkt, zainteresowania lub budżet w złotych.',
      };
      const note = route.kind === 'search' && route.maxDeliveryDays ? '\nTermin dostawy nie został potwierdzony.' : '';
      return { status: 'ok', products, summary: products.map(describe).join('\n') + note };
    } catch {
      return { status: 'unavailable', summary: signal?.aborted ? 'Wyszukiwanie przerwano.'
        : 'Nie udało się potwierdzić ofert. Spróbuj ponownie później.' };
    }
  }

  async function findEvents(query: string, city?: string): Promise<Advice> {
    if (typeof query !== 'string' || !query.trim() || typeof city !== 'string' || !city.trim()) {
      return { status: 'review', summary: 'Do wyszukania wydarzenia potrzebne są jego nazwa i miasto. ' + ticketNotice };
    }
    if (unsafe(query) || unsafe(city)) return { status: 'blocked', summary: privateRequest + ' ' + ticketNotice };
    let status: Advice['status'] = 'blocked';
    const found = await eventSources({ event: query, city }, async (name, domains) => {
      status = 'unavailable';
      if (!events) throw new Error();
      const rows = await events(name, domains);
      if (Array.isArray(rows)) status = 'review';
      return rows;
    });
    if (!found.sources.length) return { status, summary: found.message + ' ' + ticketNotice };
    const labels = found.sources.map(s => s.title + ' · ' + new URL(s.url).hostname);
    return { status: 'ok', sources: found.sources, summary: labels.join('\n') + '\n' +
      (found.saved ? found.message + '\n' : '') + ticketNotice };
  }

  return { checkOffer, findGifts, findEvents };
}
