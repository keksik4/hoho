import { readFileSync } from 'node:fs';
import { z } from 'zod';
import type { CatalogItem, CatalogOffer, Product } from '../shared/shop.ts';
import { productTitles } from './catalog.ts';

export const categories = {
  ...productTitles, headphones: 'Słuchawki', speaker: 'Głośnik', backpack: 'Plecak', lamp: 'Lampka',
  powerbank: 'Powerbank', mouse: 'Mysz komputerowa', keyboard: 'Klawiatura', phone: 'Smartfon',
  smartwatch: 'Smartwatch', tablet: 'Tablet', monitor: 'Monitor', laptop: 'Laptop',
} as const;
export type Category = keyof typeof categories;
export const categoryIds = Object.keys(categories) as Category[];

const shops: Record<string, string> = {
  'MediaMarkt': 'mediamarkt.pl', 'Media Expert': 'www.mediaexpert.pl', 'JBL': 'pl.jbl.com',
  'Sony Centre': 'scentre.pl', '4F': '4f.com.pl', 'Decathlon': 'www.decathlon.pl',
  'Thule': 'www.thule.com', 'IKEA': 'www.ikea.com', 'Czytio.pl': 'czytio.pl',
  'x-kom': 'www.x-kom.pl', 'RTV EURO AGD': 'www.euro.com.pl',
  'Allegro': 'allegro.pl', 'refurbed': 'www.refurbed.pl', 'Loombard': 'www.loombard.pl',
};
export const imageOrigins: readonly string[] = [
  'https://assets.mmsrg.com', 'https://pl.jbl.com', 'https://images.scentre.pl',
];
const secureUrl = z.url({ protocol: /^https$/ }).refine(value => {
  const url = new URL(value);
  return !url.password && !url.username && !url.port && !url.hash;
});
const offerSchema = z.strictObject({
  store: z.string().min(1), url: secureUrl, priceGrosz: z.number().int().positive().max(10_000_000),
  checkedAt: z.union([z.iso.datetime({ offset: true }), z.iso.date()]),
  condition: z.enum(['new', 'refurbished', 'used']), shippingGrosz: z.number().int().nonnegative().optional(),
  imageUrl: secureUrl.refine(value => imageOrigins.includes(new URL(value).origin)).optional(),
}).refine(value => {
  const url = new URL(value.url);
  return url.hostname === shops[value.store] && (!url.search ||
    (value.store === 'Allegro' && /^\?offerId=\d+$/.test(url.search)));
});

// The file is maintained offline. Only public, normalized product data ever reaches the client.
const source = z.array(z.strictObject({
  id: z.string().regex(/^[a-z0-9_-]{1,60}$/), category: z.enum(categoryIds),
  title: z.string().min(1).max(190), brand: z.string().min(1).max(60), features: z.array(z.string().min(1)),
  offers: z.array(offerSchema).min(1).max(12),
})).min(1).parse(JSON.parse(readFileSync(new URL('./data/market.json', import.meta.url), 'utf8')));
export const market: CatalogItem[] = source.map(item => ({
  ...item, offers: item.offers.map(({ imageUrl, shippingGrosz, ...o }) => ({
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

export function publicProduct(id: string): Product | undefined {
  const item = reference(id);
  if (!item) return;
  // A pickup in the demo has no postage. We never infer fulfilment or availability at the seller.
  const deals = item.offers.map(o => ({
    dealId: id + ':' + o.store, merchant: o.store, baseGrosz: o.priceGrosz,
    shippingGrosz: 0, totalGrosz: o.priceGrosz, deliveryDays: 1, version: o.priceGrosz,
  })).sort((a, b) => a.totalGrosz - b.totalGrosz || a.merchant.localeCompare(b.merchant, 'pl'));
  const state = item.offers[0]?.condition;
  const suffix = state === 'used' ? ' · używane' : state === 'refurbished' ? ' · odnowione' : '';
  return { id, referenceId: id, title: item.title + suffix, deals, ...deals[0]! };
}
