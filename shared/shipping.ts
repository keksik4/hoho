import type { CatalogOffer, Deal } from './shop.ts';

export const shippingNotice = 'Dostawa do sprawdzenia. Symulacja obejmuje tylko cenę produktu.';
export const mixedShippingNotice = 'Przy ofertach bez potwierdzonego kosztu dostawy symulacja obejmuje tylko cenę produktu.';

// The numeric amount belongs to the local checkout. Only a documented zero means free shipping.
export function shippingTerms(offer: CatalogOffer) {
  return offer.shippingGrosz === undefined
    ? { fulfilment: 'unknown' as const, shippingGrosz: 0 }
    : { fulfilment: 'shipping' as const, shippingGrosz: offer.shippingGrosz };
}

export function simulatedTotal(offer: CatalogOffer) {
  return offer.priceGrosz - (offer.coupon?.discountGrosz ?? 0) + (offer.shippingGrosz ?? 0);
}

// Show the same review sample that informed the recommendation. Do not
// combine possible duplicates from several retailers into a synthetic rating.
export function ratingSource(offers: CatalogOffer[], limit?: number) {
  let source: CatalogOffer | undefined;
  for (const offer of offers) {
    if (!offer.rating || offer.safety?.status === 'blocked' || (limit !== undefined && simulatedTotal(offer) > limit)) continue;
    if (offer.rating.count > (source?.rating?.count ?? 0)) source = offer;
  }
  return source;
}

export function deliveryUnknown(deal: Pick<Deal, 'fulfilment'>) {
  return deal.fulfilment === 'unknown' || deal.fulfilment === 'pickup';
}

export function byOfferPrice(a: CatalogOffer, b: CatalogOffer) {
  return simulatedTotal(a) - simulatedTotal(b)
    || Number(a.shippingGrosz === undefined) - Number(b.shippingGrosz === undefined);
}

export function byDealPrice(a: Deal, b: Deal) {
  return a.totalGrosz - b.totalGrosz || Number(deliveryUnknown(a)) - Number(deliveryUnknown(b))
    || a.deliveryDays - b.deliveryDays;
}
