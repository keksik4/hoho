import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { withCoupon } from './coupons.ts';
import { z } from 'zod';
import type { CatalogItem, CatalogOffer, Product } from '../shared/shop.ts';
import { byOfferPrice, shippingTerms, simulatedTotal } from '../shared/shipping.ts';

export const categories = {
  reader: 'Czytnik e-booków', headphones: 'Słuchawki', speaker: 'Głośnik', backpack: 'Plecak', lamp: 'Lampka',
  powerbank: 'Powerbank', mouse: 'Mysz komputerowa', keyboard: 'Klawiatura', phone: 'Smartfon',
  smartwatch: 'Smartwatch', tablet: 'Tablet', monitor: 'Monitor', laptop: 'Laptop',
  bike: 'Rower (miejski, górski, szosowy, trekkingowy, gravel, elektryczny lub dla dzieci)',
  shoes: 'Buty sportowe, obuwie do biegania, treningu i koszykówki, sneakersy',
  toaster: 'Toster do grzanek ze szczelinami na pieczywo',
  skates: 'Rolki do jazdy, łyżworolki, inline skates',
  desk: 'Biurko do pracy, do komputera lub gamingowe, desk',
  tv: 'Telewizor, television, TV (nie uchwyt, pilot ani akcesoria)',
  pets: 'Akcesorium, przysmak lub zabawka dla psa albo kota', mug: 'Kubek', blanket: 'Koc', boardgame: 'Gra planszowa',
  bottle: 'Termos lub butelka', book: 'Książka',
} as const;
export type Category = keyof typeof categories;
export const categoryIds = Object.keys(categories) as Category[];

export const shops: Readonly<Record<string, string>> = Object.freeze({
  'MediaMarkt': 'mediamarkt.pl', 'Media Expert': 'www.mediaexpert.pl', 'JBL': 'pl.jbl.com',
  'Sony Centre': 'scentre.pl', '4F': '4f.com.pl', 'Decathlon': 'www.decathlon.pl',
  'Thule': 'www.thule.com', 'IKEA': 'www.ikea.com', 'Czytio.pl': 'czytio.pl',
  'x-kom': 'www.x-kom.pl', 'RTV EURO AGD': 'www.euro.com.pl',
  'Allegro': 'allegro.pl', 'refurbed': 'www.refurbed.pl', 'Loombard': 'www.loombard.pl',
  'Empik': 'www.empik.com', 'Kaufland / SuperTechPL': 'www.kaufland.pl',
  'ERLI / Smartovo': 'erli.pl', 'Alsen': 'www.alsen.pl',
  'MediaMarkt / Morele': 'mediamarkt.pl', 'Komputronik': 'www.komputronik.pl',
  'MediaMarkt / Action S.A. PL': 'mediamarkt.pl', 'MediaMarkt / Clatronic PL': 'mediamarkt.pl',
  'MediaMarkt / Fast Poland': 'mediamarkt.pl', 'MediaMarkt / Max Elektro': 'mediamarkt.pl',
  'MediaMarkt / Mirapol Next': 'mediamarkt.pl',
  Sportano: 'sportano.pl', Skisport: 'skisport.pl', ABCfitness: 'www.abcfitness.pl',
  zooplus: 'www.zooplus.pl', Nike: 'www.nike.com', adidas: 'www.adidas.pl',
});
export const imageOrigins: readonly string[] = [
  'https://static.nike.com', 'https://assets.adidas.com', 'https://static.komputronik.pl', 'https://f00.esfr.pl',
  'https://assets.mmsrg.com', 'https://pl.jbl.com', 'https://images.scentre.pl',
  'https://czytio.pl', 'https://cdn.4f.com.pl', 'https://api-products.sungroup.pl', 'https://media.zooplus.com',
  'https://ecsmedia.pl', 'https://i05.appmifile.com', 'https://files.refurbed.com',
  'https://www.ikea.com', 'https://kapitanhak.pl', 'https://hakihurt.pl', 'https://equip.pl',
  'https://decathlon.gp', 'https://decathlon.gf', 'https://decathlon.mq', 'https://decathlon.re',
  'https://contents.mediadecathlon.com', 'https://a.allegroimg.com', 'https://www.busiboutique.com',
  'https://assets.bosecreative.com', 'https://elektroshop.com.pl', 'https://abfoto.pl',
  'https://galador.b-cdn.net', 'https://funtech.pl',
  'https://sportano.pl', 'https://images.aktivcdn.dk', 'https://www.abcfitness.pl',
];
const secureUrl = z.url({ protocol: /^https$/ }).refine(value => {
  const url = new URL(value);
  return !url.password && !url.username && !url.port && !url.hash;
});
export const ratingSchema = z.strictObject({
  score: z.number().positive().max(5), count: z.number().int().positive(),
  insights: z.strictObject({
    sampleSize: z.number().int().positive(),
    pros: z.array(z.string().min(1).max(200)).max(4), cons: z.array(z.string().min(1).max(200)).max(4),
  }).optional(),
}).refine(value => !value.insights || value.insights.sampleSize <= value.count);
const itemCondition = z.enum(['new', 'refurbished', 'used']);
const liveOffer = z.strictObject({
  store: z.string().min(1), url: secureUrl, priceGrosz: z.number().int().positive().max(10_000_000),
  checkedAt: z.union([z.iso.datetime({ offset: true }), z.iso.date()]),
  condition: itemCondition.optional(), shippingGrosz: z.number().int().nonnegative().optional(),
  imageUrl: secureUrl.refine(value => imageOrigins.includes(new URL(value).origin)).optional(),
  rating: ratingSchema.optional(),
}).refine(value => {
  const url = new URL(value.url);
  return url.hostname === shops[value.store] && (!url.search ||
    (value.store === 'Allegro' && /^\?offerId=\d+$/.test(url.search)) ||
    (value.store === 'zooplus' && /^\?activeVariant=\d+\.\d+$/.test(url.search)));
});

export const offerSchema = liveOffer.safeExtend({ condition: itemCondition });
// The file is maintained offline. Only public, normalized product data ever reaches the client.
const source = z.array(z.strictObject({
  id: z.string().regex(/^[a-z0-9_-]{1,60}$/), category: z.enum(categoryIds),
  title: z.string().min(1).max(190), brand: z.string().min(1).max(60), features: z.array(z.string().min(1)),
  offers: z.array(offerSchema).min(1).max(12),
})).min(1).parse(['market', 'desks', 'sports-kitchen', 'backpacks', 'televisions'].flatMap(name => {
  const rows: unknown = JSON.parse(readFileSync(new URL('./data/' + name + '.json', import.meta.url), 'utf8'));
  if (!Array.isArray(rows)) throw new Error('Nieprawidłowa struktura katalogu: ' + name);
  return rows as unknown[];
}));
export const market: CatalogItem[] = source.map(item => ({
  ...item, offers: item.offers.map(({ imageUrl, shippingGrosz, rating, ...o }) => ({
    ...(rating ? { rating } : {}),
    ...o, ...(imageUrl ? { imageUrl } : {}), ...(shippingGrosz !== undefined ? { shippingGrosz } : {}),
  })),
}));
const items = new Map(market.map(item => [item.id, item]));
const listings = market.flatMap(item => item.offers);
if (items.size !== market.length || new Set(listings.map(o => o.url)).size !== listings.length ||
    market.some(item => new Set(item.offers.map(o => o.condition)).size !== 1)) {
  throw new Error('Każdy produkt, stan i oferta wymagają jednoznacznego wpisu.');
}
export const catalogStores = [...new Set(listings.map(o => o.store))].sort((a, b) => a.localeCompare(b, 'pl'));
export const catalogStats = { products: items.size, offers: listings.length, stores: catalogStores.length };

// A filtered subset must not silently expand at checkout. Indices always refer to the fixed source order.
export function selection(item: CatalogItem, offers: CatalogOffer[]) {
  const mask = offers.reduce((bits, o) => bits | (1 << item.offers.findIndex(x => x.url === o.url)), 0);
  return offers.length === item.offers.length ? item.id : item.id + '.' + mask.toString(36);
}

export function reference(id: string): CatalogItem | undefined {
  const [key, subset, ...other] = id.split('.');
  const item = key && items.get(key);
  if (!item || other.length) return;
  if (subset === undefined) return item;
  const mask = parseInt(subset, 36);
  if (!(mask > 0 && mask < (1 << item.offers.length) - 1) || mask.toString(36) !== subset) return;
  return { ...item, id, offers: item.offers.filter((_, n) => mask & (1 << n)) };
}

export type Observation = { checkedAt: string; priceGrosz: number };
export const isLiveId = (id: string) => /^web-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id);

// Scope live prices to the current server. Customer data never enters the public feed.
export class PriceBook {
  readonly #seen = new Map<string, Observation>();
  readonly #live = new Map<string, { item: CatalogItem; expires: number }>();

  // The server issues a short-lived reference to normalized public data. A
  // customer cannot submit a URL, a quote, or their own seller at checkout.
  remember(title: string, brand: string, input: CatalogOffer | CatalogOffer[], now = Date.now()): CatalogItem | undefined {
    const offers = Array.isArray(input) ? input : [input];
    if (!title.trim() || title.length > 190 || brand.length > 60 || !offers.length || offers.length > 7 ||
        new Set(offers.map(o => o.store)).size !== offers.length ||
        offers.some(offer => !liveOffer.safeParse(offer).success || offer.condition !== offers[0]?.condition)) return;
    for (const [id, entry] of this.#live) if (entry.expires <= now) this.#live.delete(id);
    if (this.#live.size >= 256) this.#live.delete(this.#live.keys().next().value!);
    const item: CatalogItem = {
      id: 'web-' + randomUUID(), category: 'web', brand: brand.trim() || 'Inne', title: title.trim(),
      features: [], offers: structuredClone(offers).sort(byOfferPrice),
    };
    this.#live.set(item.id, { item, expires: now + 20 * 60_000 });
    return structuredClone(item);
  }

  find(id: string, now = Date.now()): CatalogItem | undefined {
    if (!isLiveId(id)) return reference(id);
    const entry = this.#live.get(id);
    if (!entry || entry.expires <= now) {
      this.#live.delete(id);
      return;
    }
    return structuredClone(entry.item);
  }

  observe(offers: CatalogOffer[], readings: Map<string, Observation>) {
    let updated = 0;
    for (const { url, checkedAt } of offers) {
      const sample = readings.get(url);
      if (!sample || !Number.isSafeInteger(sample.priceGrosz) || sample.priceGrosz < 1 ||
          sample.priceGrosz > 10_000_000 || !offerSchema.shape.checkedAt.safeParse(sample.checkedAt).success) continue;
      const previous = this.#seen.get(url);
      if (Date.parse(sample.checkedAt) > Date.parse(previous?.checkedAt ?? checkedAt)) {
        this.#seen.set(url, { priceGrosz: sample.priceGrosz, checkedAt: sample.checkedAt });
        updated++;
      }
    }
    return updated;
  }

  offers(item: CatalogItem): CatalogOffer[] {
    return item.offers.map(o => withCoupon(item.category, { ...o, ...this.#seen.get(o.url) }))
      .sort((a, b) => byOfferPrice(a, b) || a.priceGrosz - b.priceGrosz || a.store.localeCompare(b.store, 'pl'));
  }
}

export function publicProduct(id: string, prices: PriceBook): Product | undefined {
  const item = prices.find(id);
  if (!item) return;
  const deals = prices.offers(item).map(o => ({
    dealId: id + ':' + o.store, merchant: o.store, baseGrosz: o.priceGrosz - (o.coupon?.discountGrosz ?? 0),
    ...(o.coupon ? { coupon: o.coupon } : {}),
    ...shippingTerms(o), totalGrosz: simulatedTotal(o),
    deliveryDays: 2, version: o.priceGrosz,
    ...(o.imageUrl ? { imageUrl: o.imageUrl } : {}), ...(o.rating ? { rating: o.rating } : {}),
    url: o.url, checkedAt: o.checkedAt,
  }));
  const state = item.offers[0]?.condition;
  const suffix = state === 'used' ? ' · używane' : state === 'refurbished' ? ' · odnowione' : '';
  return { id, referenceId: id, title: item.title + suffix, deals, ...deals[0]! };
}
