import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { couponSchema } from './coupons.ts';
import type { Check, Deal, Product, Purchase, Receipt, Result, Transfer } from '../shared/shop.ts';
import { budgetCheck, check, money } from './checks.ts';
import { findings, type Assessment } from './claude.ts';
import { ClientError, transferRecipient } from './contracts.ts';
import { findRecipient, recipientNames as names } from '../shared/recipients.ts';
import { giftPayment, giftPlanFor, giftPlanSchema, giftUseSchema, matchGift, preferGift } from './gifts.ts';
import { ratingSchema } from './market.ts';
import type { Registry, Session } from './repository.ts';
import { checkedProduct } from './safety.ts';
import { deliveryUnknown, mixedShippingNotice, shippingNotice } from '../shared/shipping.ts';

export type Consent = (source: 'request' | 'confirmation') => boolean;
export const explicitConsent: Consent = source => source === 'confirmation';
const validForMs = 5 * 60 * 1000;

// The browser confirms an opaque ID. Only the server stores and replays the exact terms.
const positive = z.number().int().positive();
const terms = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('buy'), productId: z.string(), title: z.string(),
    limitGrosz: positive.max(10_000_000), maxDeliveryDays: positive.max(30).nullable(),
    gift: giftUseSchema.optional(),
    deal: z.strictObject({
      dealId: z.string(), merchant: z.string(), baseGrosz: positive, shippingGrosz: z.number().int().nonnegative(),
      totalGrosz: positive, deliveryDays: positive, version: positive,
      url: z.string().optional(), checkedAt: z.string().optional(), fulfilment: z.enum(['unknown', 'pickup', 'shipping']).optional(),
      imageUrl: z.string().optional(), rating: ratingSchema.optional(), coupon: couponSchema.optional(),
    }).refine(d => d.baseGrosz + d.shippingGrosz === d.totalGrosz && (!deliveryUnknown(d) || d.shippingGrosz === 0) &&
      (!d.coupon || d.coupon.originalGrosz - d.coupon.discountGrosz === d.baseGrosz)),
  }),
  z.strictObject({
    kind: z.literal('transfer'), itemId: z.string(), recipient: transferRecipient, title: z.string(),
    valueGrosz: positive, version: positive, giftPlan: giftPlanSchema.optional(),
  }),
]);
type Terms = z.infer<typeof terms>;
type Decision = Omit<Result, 'evidence'> & { reason: string; writes: number };

function deny(reason: string, explanation: string, checks: Check[] = [
  check('policy', 'Operacja', reason === 'CANCELLED' ? 'Anulowana' : 'Zatrzymana', reason === 'CANCELLED' ? 'warn' : 'block'),
]): Decision {
  return { decision: 'deny', reason, explanation, signals: [], writes: 0, checks };
}

const days = (n: number) => n === 1 ? '1 dzień' : n + ' dni';
const delivery = (d: Deal) => deliveryUnknown(d)
  ? check('registry', 'Dostawa', 'Koszt i termin do sprawdzenia w sklepie', 'warn')
  : check('registry', 'Dostawa', money(d.shippingGrosz) + ' · symulacja ' + days(d.deliveryDays), 'pass');

// Always rebuild the same choice at quote and confirmation. Time limits refer
// to the local simulation, never to a merchant's actual delivery time.
function purchaseChoice(registry: Registry, actor: Session, id: string, maxDays: number | null) {
  const source = registry.products(actor.space).find(p => p.id === id) ?? checkedProduct(id, registry.prices);
  if (!source) return;
  const cards = registry.snapshot(actor).wallet.items.filter(i => i.kind === 'gift');
  const first = source.deals.findIndex(d => maxDays === null || d.deliveryDays <= maxDays);
  if (first < 0) return { product: source, cards, deal: undefined };
  const deals = preferGift(source.deals, cards, first);
  // Do not copy optional metadata from the old lead (rating, URL, photo).
  const product = deals === source.deals ? source : {
    id: source.id, title: source.title, ...(source.referenceId ? { referenceId: source.referenceId } : {}),
    deals, ...deals[0]!,
  };
  // The display assessment is recalculated, never stored as part of the user's consent.
  const { safety: _display, ...deal } = deals[first]!;
  return { product, cards, deal };
}

const arrival = (a: Deal, b: Deal) => Number(deliveryUnknown(a)) - Number(deliveryUnknown(b))
  || a.deliveryDays - b.deliveryDays || a.totalGrosz - b.totalGrosz;
function offerLine(deal: Deal, reference?: Deal) {
  if (deliveryUnknown(deal)) return `${deal.merchant} · cena produktu ${money(deal.baseGrosz)}. ${shippingNotice}`;
  const line = `${deal.merchant} · ${money(deal.totalGrosz)} z dostawą. Termin w symulacji to ${days(deal.deliveryDays)}.`;
  if (!reference || deliveryUnknown(reference) || reference.totalGrosz <= deal.totalGrosz) return line;
  return line + ` To o ${money(reference.totalGrosz - deal.totalGrosz)} mniej niż w sklepie ${reference.merchant}.`;
}

function compare(product: Product, chosen: Deal): string[] {
  if (deliveryUnknown(chosen)) return ['Przed zakupem sprawdź w sklepie końcową kwotę i termin.'];
  if (product.deals.some(deliveryUnknown)) return [mixedShippingNotice];
  const fastest = product.deals.toSorted(arrival)[0]!;
  if (chosen.totalGrosz > product.totalGrosz) {
    const extra = money(chosen.totalGrosz - product.totalGrosz);
    return [`${offerLine(product)} Za krótszy termin dopłacasz ${extra}.`];
  }
  const signals = [fastest.dealId === chosen.dealId
    ? 'W symulacji ta oferta ma najniższą cenę i najkrótszy termin dostawy.'
    : `${offerLine(fastest)} Oferta ${chosen.merchant} jest o ${money(fastest.totalGrosz - chosen.totalGrosz)} tańsza.`];
  const lowest = product.deals.reduce((a, b) => a.baseGrosz <= b.baseGrosz ? a : b);
  if (lowest.baseGrosz < chosen.baseGrosz && lowest.totalGrosz > chosen.totalGrosz) {
    signals.push(`${lowest.merchant} dolicza ${money(lowest.shippingGrosz)} za dostawę. Razem ${money(lowest.totalGrosz)}.`);
  }
  return signals;
}

function laterChoice(product: Product, limit: number, reference?: Deal) {
  const later = product.deals.toSorted(arrival).find(d => d.totalGrosz <= limit);
  if (later && deliveryUnknown(later)) return offerLine(later);
  if (later) return `Możesz wydłużyć termin. ${offerLine(later, reference)}`;
  return `Najtańsza oferta przekracza limit o ${money(product.totalGrosz - limit)}. Zmień limit lub model.`;
}

function overBudget(product: Product, deal: Deal, limit: number): Decision | undefined {
  if (deal.totalGrosz <= limit) return;
  const checks = [delivery(deal), budgetCheck(deal.totalGrosz, limit)];
  return {
    ...deny('OVER_BUDGET', offerLine(deal) + ' Łączna cena przekracza limit.', checks),
    signals: [laterChoice(product, limit)], product,
  };
}

function quote(registry: Registry, actor: Session, intent: Purchase | Transfer): {
  agreed: Terms; product?: Product; summary: string; checks: Check[]; signals: string[];
} | Decision {
  if (intent.kind === 'buy') {
    const maxDeliveryDays = intent.maxDeliveryDays ?? null;
    const choice = purchaseChoice(registry, actor, intent.productId, maxDeliveryDays);
    if (!choice) return deny('OUTSIDE_MARKET', 'Wybierz produkt z katalogu sklepów.');
    const { product, cards, deal } = choice;
    if (!deal) {
      return {
        ...deny('UNAVAILABLE', 'W symulacji nie ma dostawy w tym terminie.',
          [check('policy', 'Termin dostawy', 'Brak pasujących ofert', 'block')]),
        product, signals: [laterChoice(product, intent.limitGrosz)],
      };
    }
    const blocked = overBudget(product, deal, intent.limitGrosz);
    if (blocked) return blocked;
    const gift = matchGift(cards, deal.merchant, deal.totalGrosz);
    const cost = deliveryUnknown(deal) ? `Cena produktu ${money(deal.baseGrosz)}. ${shippingNotice}`
      : `Razem ${money(deal.totalGrosz)}. Dostawa ${deal.shippingGrosz ? 'za ' + money(deal.shippingGrosz) : 'bez opłat'}. Termin w symulacji to ${days(deal.deliveryDays)}.`;
    return {
      agreed: { ...intent, title: product.title, maxDeliveryDays, deal, ...(gift ? { gift } : {}) },
      product, signals: compare(product, deal),
      summary: `${product.title} · ${deal.merchant}. ` + cost,
      checks: [
        check('registry', 'Porównane sklepy', `${product.deals.length} · wybrano ${deal.merchant}`, 'pass'),
        ...(deal.coupon ? [check('policy', 'Kod sHoHop', deal.coupon.code + ' · −' + money(deal.coupon.discountGrosz), 'pass')] : []),
        delivery(deal), budgetCheck(deal.totalGrosz, intent.limitGrosz),
        ...cards.filter(card => card.merchant === deal.merchant).map(card => check('registry', 'Karta ' + card.title,
          card.id === gift?.itemId ? giftPayment(gift) : 'Wybrano korzystniejszą kartę',
          card.id === gift?.itemId ? 'pass' : 'warn')),
      ],
    };
  }
  const gift = registry.item(actor.space, intent.itemId);
  if (!gift || gift.owner !== actor.user || gift.kind !== 'gift') {
    return deny('NOT_OWNER', 'Wybierz kartę z własnego portfela.',
      [check('registry', 'Uprawnienia', 'Brak dostępu', 'block')]);
  }
  if (!registry.canReceive(actor, intent.recipient)) {
    return deny('INVALID_RECIPIENT', 'Wybierz innego odbiorcę.');
  }
  const recipient = intent.recipient;
  const plan = intent.giftProductId && recipient === 'ola'
    ? giftPlanFor(intent.giftProductId, gift, registry.prices) : undefined;
  if (intent.giftProductId && !plan) return deny('INVALID_GIFT', 'Sprawdź sklep, kwotę karty i odbiorcę prezentu.');
  return {
    agreed: { kind: 'transfer', itemId: gift.id, recipient, title: gift.title, valueGrosz: gift.valueGrosz,
      version: gift.version, ...(plan ? { giftPlan: plan } : {}) },
    summary: `${gift.title} · ${money(gift.valueGrosz)}. ${names[recipient]} przejmie dostęp do karty.` +
      (plan ? ' Dołączony pomysł na prezent: ' + plan.title + '.' : ''),
    signals: [],
    checks: [
      check('registry', 'Twoja karta', `${gift.id} · wersja ${gift.version}`, 'pass'),
      check('registry', 'Wartość', money(gift.valueGrosz), 'pass'),
      check('policy', 'Odbiorca', names[recipient], 'pass'),
    ],
  };
}

// A refreshed fetch time, photo or review count does not change the contractual terms.
function comparable({ checkedAt: _observed, imageUrl: _image, rating: _rating, ...material }: Deal) {
  return material;
}

function apply(registry: Registry, actor: Session, agreed: Terms, confirmed: boolean, method?: Receipt['method'], giftItemId?: string): Decision {
  const consentCheck = confirmed
    ? check('policy', 'Zgoda', 'Wykorzystana raz', 'pass')
    : check('policy', 'Zgoda', 'Brak potwierdzenia', 'block');
  if (agreed.kind === 'buy') {
    if (!method) throw new ClientError(400, 'Wybierz metodę płatności i potwierdź zakup.');
    if (giftItemId && giftItemId !== agreed.gift?.itemId) {
      throw new ClientError(400, 'Wybierz kartę przypisaną do tej oferty.');
    }
    const discountCard = giftItemId ? agreed.gift : undefined;
    if ((method === 'gift') !== (discountCard?.dueGrosz === 0)) {
      throw new ClientError(400, method === 'gift' ? 'Wybierz sposób pokrycia pozostałej kwoty.'
        : 'Karta pokrywa cały zakup. Potwierdź użycie karty podarunkowej.');
    }
    const choice = purchaseChoice(registry, actor, agreed.productId, agreed.maxDeliveryDays);
    if (!choice) return deny('UNAVAILABLE', 'Produkt jest niedostępny. Porównaj oferty ponownie.');
    const { product, deal } = choice;
    // Compare every term, including the individual price components, even if the total still fits.
    if (!deal || product.title !== agreed.title || !isDeepStrictEqual(comparable(deal), comparable(agreed.deal))) {
      const updated = product.deals.find(d => d.dealId === agreed.deal.dealId);
      const old = money(agreed.deal.totalGrosz);
      const change = updated && updated.totalGrosz !== agreed.deal.totalGrosz
        ? `Cena w sklepie ${agreed.deal.merchant} zmieniła się z ${old} na ${money(updated.totalGrosz)}.`
        : 'Warunki oferty się zmieniły.';
      const blocked = deny('TERMS_CHANGED', change + ' Porównaj oferty ponownie. Nie pobrano pieniędzy.', [
        check('registry', 'Pierwotna oferta', agreed.deal.merchant + ' · ' + old, 'warn'),
        check('registry', 'Aktualna oferta', updated ? updated.merchant + ' · ' + money(updated.totalGrosz) : 'Wycofana', 'block'),
        check('policy', 'Zgoda', 'Potrzebna nowa zgoda', 'block'),
      ]);
      if (product.title !== agreed.title) return blocked;
      // Compare with today's price at the original store, never the obsolete quote or the user's limit.
      if (!deal || deal.totalGrosz > agreed.limitGrosz) {
        return { ...blocked, product, signals: [laterChoice(product, agreed.limitGrosz, updated)] };
      }
      return { ...blocked, product, signals: [offerLine(deal, updated)] };
    }
    const blocked = overBudget(product, deal, agreed.limitGrosz);
    if (blocked) return blocked;
    if (discountCard) {
      const card = registry.item(actor.space, discountCard.itemId);
      if (!card || card.owner !== actor.user ||
          !isDeepStrictEqual(matchGift([card], deal.merchant, deal.totalGrosz), discountCard)) {
        return deny('TERMS_CHANGED', 'Dane karty uległy zmianie. Sprawdź ofertę ponownie.');
      }
    }
    const receipt = registry.purchase(actor, product, deal, method, discountCard);
    return {
      decision: 'allow', reason: 'PURCHASED', writes: discountCard ? 2 : 1, product, receipt,
      signals: deliveryUnknown(deal) ? [shippingNotice] : [],
      checks: [
        budgetCheck(deal.totalGrosz, agreed.limitGrosz), consentCheck,
        check('registry', 'Zamówienie', receipt.orderId + ' · ' + deal.merchant, 'pass'),
        ...(discountCard ? [check('registry', 'Na karcie pozostało', money(discountCard.remainingGrosz), 'pass')] : []),
      ],
      explanation: `${agreed.title} · ${deal.merchant}. Zamówienie ${receipt.orderId} na ${money(deal.totalGrosz)} zapisane w symulacji.`,
    };
  }
  if (method || giftItemId) throw new ClientError(400, 'Przekazanie karty nie wymaga płatności.');
  const gift = registry.item(actor.space, agreed.itemId);
  if (!gift || gift.owner !== actor.user || gift.kind !== 'gift' || gift.version !== agreed.version ||
      gift.valueGrosz !== agreed.valueGrosz || gift.title !== agreed.title || !registry.canReceive(actor, agreed.recipient)) {
    return deny('TERMS_CHANGED', 'Dane karty uległy zmianie. Sprawdź swój portfel.');
  }
  if (agreed.giftPlan && !isDeepStrictEqual(agreed.giftPlan, giftPlanFor(agreed.giftPlan.productId, gift, registry.prices))) {
    return deny('TERMS_CHANGED', 'Warunki prezentu się zmieniły. Sprawdź ofertę ponownie.');
  }
  registry.transfer(actor, gift, agreed.recipient, agreed.giftPlan);
  return {
    ...(agreed.giftPlan ? { giftPlan: agreed.giftPlan } : {}),
    decision: 'allow', reason: 'TRANSFERRED', writes: 1, signals: ['Poprzednia wersja straciła ważność.'],
    checks: [
      check('registry', 'Twój dostęp', 'Wersja ' + gift.version + ' wygasła', 'pass'),
      check('registry', 'Odbiorca', names[agreed.recipient] + ' · wersja ' + (gift.version + 1), 'pass'), consentCheck,
    ],
    explanation: `${names[agreed.recipient]} ma już kartę ${gift.id} o wartości ${money(gift.valueGrosz)}.`,
  };
}

export function prepare(
  registry: Registry, actor: Session, intent: Purchase | Transfer, model: Assessment, consent: Consent,
  message: string,
): Decision {
  if (model.action === 'cancel') return deny('CANCELLED', 'Anulowano prośbę. Portfel pozostał bez zmian.');
  if (intent.kind === 'transfer' && message.includes('@')) {
    // Never interpret a partial username, e-mail address or second mention as approval.
    const mentions = message.split(/\s+/u).filter(word => word.includes('@'));
    if (mentions.length !== 1 || findRecipient(mentions[0]!.replace(/[.,!?;:]$/, '')) !== intent.recipient) {
      return deny('INVALID_RECIPIENT', 'Sprawdź, czy nazwa użytkownika zgadza się z odbiorcą.');
    }
  }
  if (model.action !== intent.kind || model.recommendation !== 'proceed' || model.concerns.length) {
    return {
      decision: 'review', reason: 'CLARIFY', writes: 0, checks: [check('model', 'Prośba', 'Doprecyzuj dane', 'warn')],
      signals: model.concerns.map(c => findings[c]),
      explanation: 'Doprecyzuj prośbę i sprawdź wybrane dane. Niczego nie zmieniono.',
    };
  }
  const offer = quote(registry, actor, intent);
  if ('decision' in offer) return offer;
  const { agreed, summary, checks, signals, product } = offer;
  if (consent('request')) return apply(registry, actor, agreed, false, agreed.kind === 'buy' ? 'blik' : undefined);

  const id = randomUUID();
  const expires = Date.now() + validForMs;
  registry.stage(actor, id, expires, agreed);
  return {
    decision: 'review', reason: 'CONSENT_REQUIRED', writes: 0,
    checks: [...checks, check('policy', 'Zgoda', 'Czeka na Ciebie', 'warn')],
    explanation: 'Sprawdź szczegóły i potwierdź, jeśli wszystko się zgadza.',
    signals, ...(product ? { product } : {}),
    ...(agreed.kind === 'transfer' && agreed.giftPlan ? { giftPlan: agreed.giftPlan } : {}),
    proposal: {
      id, summary, intent, expiresAt: new Date(expires).toISOString(),
      ...(agreed.kind === 'buy'
        ? { version: agreed.deal.version, priceGrosz: agreed.deal.totalGrosz,
            deal: product?.deals.find(d => d.dealId === agreed.deal.dealId) ?? agreed.deal,
            ...(agreed.gift ? { gift: agreed.gift } : {}) }
        : { version: agreed.version }),
    },
  };
}

export function repriceProposal(registry: Registry, actor: Session, id: string): void {
  const proposal = terms.safeParse(registry.pending(actor, id, false));
  if (!proposal.success || proposal.data.kind !== 'buy') {
    throw new ClientError(409, 'Brak aktualnej propozycji zakupu. Porównaj oferty ponownie.');
  }
  const { deal } = proposal.data;
  registry.reprice(actor.space, deal.dealId, deal.version);
}

export function resolveProposal(
  registry: Registry, actor: Session, id: string, choice: 'confirm' | 'cancel', consent: Consent,
  method?: Receipt['method'], giftItemId?: string,
): { action: string; outcome: Decision } {
  const stored = registry.pending(actor, id, true);
  if (stored === undefined) {
    return { action: choice, outcome: deny('PROPOSAL_GONE', 'Propozycja jest już nieważna. Sprawdź portfel.') };
  }
  const parsed = terms.safeParse(stored);
  if (!parsed.success) return { action: choice, outcome: deny('TERMS_CHANGED', 'Propozycja wygasła. Sprawdź szczegóły ponownie.') };
  const operation = parsed.data;
  if (choice === 'cancel' || !consent('confirmation')) {
    return { action: operation.kind, outcome: deny('CANCELLED', 'Anulowano. Portfel pozostał bez zmian.') };
  }
  return { action: operation.kind, outcome: apply(registry, actor, operation, true, method, giftItemId) };
}
