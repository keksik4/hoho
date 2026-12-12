import { z } from 'zod';
import type { CatalogOffer, Coupon } from '../shared/shop.ts';
import { campaigns } from '../shared/coupons.ts';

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
