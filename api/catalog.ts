import type { Deal, Product } from '../shared/shop.ts';

export const productTitles = {
  headphones: 'Słuchawki bezprzewodowe',
  speaker: 'Głośnik przenośny',
  reader: 'Czytnik e-booków',
  backpack: 'Plecak miejski',
  lamp: 'Lampka biurkowa',
} as const;
export type ProductId = keyof typeof productTitles;
type StorePrice = [baseGrosz: number, shippingGrosz: number, deliveryDays: number];

// Fictional seller feeds. The smallest sticker price need not be the best delivered price.
const prices: Record<ProductId, [StorePrice, StorePrice, StorePrice]> = {
  headphones: [[32_900, 2_000, 2], [29_900, 7_000, 4], [38_900, 0, 1]],
  speaker:    [[18_900, 1_500, 3], [19_900, 0, 2], [21_900, 990, 1]],
  reader:     [[48_900, 1_200, 3], [46_900, 2_900, 2], [52_900, 0, 1]],
  backpack:   [[22_900, 0, 2], [19_900, 1_999, 5], [23_900, 1_000, 1]],
  lamp:       [[9_900, 990, 3], [10_500, 0, 4], [11_900, 0, 1]],
};
const shops = ['Fala', 'Piksel', 'Metro'];
export const productIds = Object.keys(productTitles) as ProductId[];
export const initialPrices = productIds.flatMap(productId =>
  prices[productId].map(([baseGrosz, shippingGrosz, deliveryDays], i) => ({
    productId, dealId: productId + '-' + (i + 1), merchant: shops[i]!, baseGrosz, shippingGrosz, deliveryDays,
  })));

type StoreRow = Omit<Deal, 'totalGrosz'> & { productId: string };

export function catalog(rows: StoreRow[]): Product[] {
  return productIds.map(id => {
    const deals = rows.filter(row => row.productId === id)
      .map(({ dealId, merchant, baseGrosz, shippingGrosz, deliveryDays, version }) => ({
        dealId, merchant, baseGrosz, shippingGrosz, totalGrosz: baseGrosz + shippingGrosz, deliveryDays, version,
      }))
      .sort((a, b) => a.totalGrosz - b.totalGrosz || a.deliveryDays - b.deliveryDays || a.dealId.localeCompare(b.dealId));
    if (!deals[0]) throw new Error('Empty catalog');
    return { id, title: productTitles[id], deals, ...deals[0] };
  });
}
