import { z } from 'zod';
import type { CatalogOffer, Deal, GiftPlan, GiftUse, Item } from '../shared/shop.ts';
import { simulatedTotal } from '../shared/shipping.ts';
import { money } from './checks.ts';
import { reference, type PriceBook } from './market.ts';

const amount = z.number().int().positive();
const zeroOrMore = z.number().int().nonnegative();
export const giftUseSchema = z.strictObject({
  itemId: z.string(), merchant: z.string(), version: amount, valueGrosz: amount,
  appliedGrosz: amount, remainingGrosz: zeroOrMore, dueGrosz: zeroOrMore,
});

export function matchGift(items: Item[], merchant: string, totalGrosz: number): GiftUse | undefined {
  const best = items.filter(i => i.kind === 'gift' && i.merchant === merchant && i.valueGrosz > 0)
    .sort((a, b) => b.valueGrosz - a.valueGrosz || a.id.localeCompare(b.id))[0];
  if (!best) return;
  const appliedGrosz = Math.min(best.valueGrosz, totalGrosz);
  return {
    itemId: best.id, merchant, version: best.version, valueGrosz: best.valueGrosz,
    appliedGrosz, remainingGrosz: best.valueGrosz - appliedGrosz, dueGrosz: totalGrosz - appliedGrosz,
  };
}

function terms(offer: CatalogOffer | Deal) {
  // Public catalog offers share one simulated delivery time. At checkout the
  // actual deal carries its own deadline, including for the local scenarios.
  return 'store' in offer
    ? { merchant: offer.store, total: simulatedTotal(offer), days: undefined,
        fulfilment: offer.shippingGrosz === undefined ? 'unknown' : 'shipping', condition: offer.condition }
    : { merchant: offer.merchant, total: offer.totalGrosz, days: offer.deliveryDays,
        fulfilment: offer.fulfilment ?? 'shipping', condition: undefined };
}

// Break only exact ties at the first eligible position. Preserve the public
// price order and never mutate the index or feed card preferences to a shop.
export function preferGift<T extends CatalogOffer | Deal>(ordered: T[], cards: Item[], first = 0): T[] {
  const lead = ordered[first];
  if (!lead || !cards.length || first + 1 >= ordered.length) return ordered;
  const base = terms(lead);
  const covered = (merchant: string) => matchGift(cards, merchant, base.total)?.appliedGrosz ?? 0;
  let winner = first;
  let coverage = covered(base.merchant);
  for (let i = first + 1; i < ordered.length && coverage < base.total; i++) {
    const candidate = terms(ordered[i]!);
    if (candidate.total !== base.total || candidate.days !== base.days ||
        candidate.fulfilment !== base.fulfilment || candidate.condition !== base.condition) continue;
    const value = covered(candidate.merchant);
    if (value > coverage) {
      winner = i;
      coverage = value;
    }
  }
  if (winner === first) return ordered;
  const result = ordered.slice();
  result[first] = ordered[winner]!;
  result[winner] = lead;
  return result;
}

export function giftPayment(gift: GiftUse) {
  return gift.merchant + ' · po użyciu karty dopłata ' + money(gift.dueGrosz);
}

// A local scenario campaign. No merchant is asked to accept this code or promise a future price.
const campaign = {
  product: 'jbl-tune-730bt', merchant: 'Media Expert', code: 'SWIETA20',
  discountPercent: 20, recipient: 'ola', simulated: true,
} as const;
export const giftPlanSchema = z.strictObject({
  productId: z.string(), title: z.string(), merchant: z.literal(campaign.merchant),
  priceGrosz: amount, shippingGrosz: zeroOrMore, dueTodayGrosz: amount,
  giftDate: z.iso.date(), promotionDate: z.iso.date(), code: z.literal(campaign.code),
  discountPercent: z.literal(campaign.discountPercent), savingGrosz: amount,
  futureGrosz: amount, remainingGrosz: zeroOrMore, itemId: z.string(), valueGrosz: amount,
  recipient: z.literal(campaign.recipient), simulated: z.literal(true), url: z.url({ protocol: /^https$/ }), imageUrl: z.url({ protocol: /^https$/ }).optional(),
}).refine(value => {
  const product = reference(value.productId);
  return product?.id.split('.')[0] === campaign.product && product.title === value.title &&
    product.offers.some(o => o.url === value.url && o.store === campaign.merchant) &&
    (!value.imageUrl || product.offers.some(o => o.imageUrl === value.imageUrl)) &&
    value.giftDate < value.promotionDate && value.dueTodayGrosz === value.priceGrosz + value.shippingGrosz &&
    value.savingGrosz === Math.round(value.priceGrosz * campaign.discountPercent / 100) &&
    value.futureGrosz === value.dueTodayGrosz - value.savingGrosz &&
    value.remainingGrosz === value.valueGrosz - value.futureGrosz;
}).transform(({ imageUrl, ...plan }): GiftPlan => imageUrl ? { ...plan, imageUrl } : plan);

const businessDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' });
function plusDays(now: Date, count: number) {
  const start = new Date(businessDay.format(now) + 'T00:00:00Z');
  start.setUTCDate(start.getUTCDate() + count);
  return start.toISOString().slice(0, 10);
}

export function giftPlanFor(productId: string, card: Item, prices: PriceBook, now = new Date()): GiftPlan | undefined {
  if (card.kind !== 'gift' || card.merchant !== campaign.merchant || productId.split('.')[0] !== campaign.product) return;
  const product = reference(productId);
  if (!product) return;
  const offer = prices.offers(product).find(o => o.store === campaign.merchant && o.condition === 'new');
  if (offer?.shippingGrosz === undefined) return;
  const { priceGrosz, shippingGrosz, url } = offer;
  const { merchant, code, discountPercent, recipient, simulated } = campaign;
  const imageUrl = offer.imageUrl ?? product.offers.find(o => o.imageUrl)?.imageUrl;
  const dueTodayGrosz = priceGrosz + shippingGrosz;
  const savingGrosz = Math.round(priceGrosz * discountPercent / 100);
  const futureGrosz = dueTodayGrosz - savingGrosz;
  if (futureGrosz > card.valueGrosz || futureGrosz < 1 || savingGrosz < 1) return;
  return {
    productId, title: product.title, merchant, priceGrosz, shippingGrosz, dueTodayGrosz,
    giftDate: plusDays(now, 2), promotionDate: plusDays(now, 4), code, discountPercent,
    savingGrosz, futureGrosz, remainingGrosz: card.valueGrosz - futureGrosz,
    itemId: card.id, valueGrosz: card.valueGrosz, recipient, simulated, url, ...(imageUrl ? { imageUrl } : {}),
  };
}
