import assert from 'node:assert/strict'
import test from 'node:test'
import { withCoupon } from '../../api/coupons.ts'
import type { CatalogOffer } from '../../shared/shop.ts'
import { campaigns as couponCampaigns } from '../../shared/coupons.ts'

test('each displayed discount code follows the server’s product, store, threshold and cap rules', () => {
  assert.equal(new Set(couponCampaigns.map(rule => rule.code)).size, 6)
  for (const { category, store, code, min, percent, cap } of couponCampaigns) {
    const offer: CatalogOffer = {
      store, url: 'https://store.invalid/product', priceGrosz: min,
      condition: 'new', checkedAt: '2026-12-12T10:00:00Z',
    }
    assert.equal(withCoupon(category, { ...offer, priceGrosz: min - 1 }).coupon, undefined, code)
    assert.equal(withCoupon(category, { ...offer, condition: 'used' }).coupon, undefined, code)
    assert.equal(withCoupon(category, { ...offer, store: 'Other' }).coupon, undefined, code)
    assert.equal(withCoupon('other', offer).coupon, undefined, code)
    for (const priceGrosz of [min, min + 137, min * 10]) {
      const result = withCoupon(category, { ...offer, priceGrosz })
      assert.deepEqual(result.coupon, {
        code, simulated: true, originalGrosz: priceGrosz,
        discountGrosz: Math.min(cap, Math.round(priceGrosz * percent / 100)),
      })
      assert.equal(withCoupon(category, result), result)
    }
  }
})
