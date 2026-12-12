import { z } from 'zod';
import type { CatalogOffer, Coupon } from '../shared/shop.ts';

// These are sHoHop-funded test incentives. Never ascribe them to the retailer,
// forward them externally or accept a coupon code from the model or the browser.
const campaigns = [
  { category: 'backpack', store: 'Decathlon', code: 'SZLAK10', min: 13_900, percent: 10, cap: 2_500 },
  { category: 'desk', store: 'IKEA', code: 'BIURKO20', min: 49_900, percent: 5, cap: 2_000 },
  { category: 'skates', store: 'Sportano', code: 'ROLKI10', min: 14_900, percent: 10, cap: 3_000 },
  { category: 'toaster', store: 'MediaMarkt', code: 'TOST5', min: 7_000, percent: 5, cap: 1_500 },
  { category: 'tv', store: 'Media Expert', code: 'KINO50', min: 60_000, percent: 5, cap: 5_000 },
  { category: 'tv', store: 'MediaMarkt', code: 'EKRAN30', min: 60_000, percent: 5, cap: 3_000 },
] as const;

export const couponSchema: z.ZodType<Coupon> = z.strictObject({
  code: z.enum(campaigns.map(c => c.code)), simulated: z.literal(true),
  originalGrosz: z.number().int().positive(), discountGrosz: z.number().int().positive(),
}).refine(value => value.discountGrosz < value.originalGrosz);

export function withCoupon(category: string, offer: CatalogOffer): CatalogOffer {
  const { priceGrosz: originalGrosz, condition, store } = offer;
  if (condition !== 'new' || offer.coupon) return offer;
  let coupon: Coupon | undefined;
  for (const rule of campaigns) {
    if (category !== rule.category || store !== rule.store || originalGrosz < rule.min) continue;
    const discountGrosz = Math.min(rule.cap, Math.round(originalGrosz * rule.percent / 100));
    if (discountGrosz > (coupon?.discountGrosz ?? 0)) {
      coupon = { code: rule.code, originalGrosz, discountGrosz, simulated: true };
    }
  }
  return coupon ? { ...offer, coupon } : offer;
}
