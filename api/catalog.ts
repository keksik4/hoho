import type { Deal, Product } from '../shared/shop.ts';
import { reference } from './market.ts';

// The five shortcuts and the open-ended search share the same public source records.
// Delivery windows belong to the local checkout simulator. They are never merchant promises.
const shortcuts = {
  headphones: 'sony-wh-ch720n', speaker: 'jbl-flip-7', reader: 'pocketbook-verse-629',
  backpack: '4f-abacu571-20l', lamp: 'ikea-tertial',
} as const;
export type ProductId = keyof typeof shortcuts;
export const productIds = Object.keys(shortcuts) as ProductId[];
export const productTitles = Object.fromEntries(productIds.map(id => [id, reference(shortcuts[id])!.title])) as Record<ProductId, string>;

export const initialPrices = productIds.flatMap(productId => {
  const product = reference(shortcuts[productId])!;
  return product.offers.map((o, n) => ({
    productId, dealId: product.id + ':' + n, merchant: o.store,
    imageUrl: o.imageUrl ?? product.offers.find(s => s.imageUrl)?.imageUrl, rating: o.rating,
    baseGrosz: o.priceGrosz, shippingGrosz: o.shippingGrosz ?? 0, deliveryDays: n === 1 ? 1 : 2,
    url: o.url, checkedAt: o.checkedAt, fulfilment: o.shippingGrosz === undefined ? 'pickup' as const : 'shipping' as const,
  }));
});
const publicTerms = new Map(initialPrices.map(row => [row.dealId, row]));
type StoreRow = Omit<Deal, 'totalGrosz'> & { productId: string };

export function catalog(rows: StoreRow[]): Product[] {
  return productIds.map(id => {
    const deals = rows.filter(row => row.productId === id)
      .map(({ dealId, merchant, baseGrosz, shippingGrosz, deliveryDays, version }) => {
        const source = publicTerms.get(dealId);
        return {
          dealId, merchant, baseGrosz, shippingGrosz, totalGrosz: baseGrosz + shippingGrosz, deliveryDays, version,
          ...(source && merchant === source.merchant ? {
            url: source.url, checkedAt: source.checkedAt, fulfilment: source.fulfilment,
            ...(source.imageUrl ? { imageUrl: source.imageUrl } : {}), ...(source.rating ? { rating: source.rating } : {}),
          } : {}),
        };
      })
      .sort((a, b) => a.totalGrosz - b.totalGrosz || a.deliveryDays - b.deliveryDays || a.dealId.localeCompare(b.dealId));
    if (!deals[0]) throw new Error('Empty catalog');
    return { id, title: productTitles[id], deals, ...deals[0] };
  });
}
