import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import type { Check, Deal, Product, Purchase, Result, Transfer } from '../shared/shop.ts';
import { budgetCheck, check, money } from './checks.ts';
import { findings, type Assessment } from './claude.ts';
import { ClientError, user } from './contracts.ts';
import type { Registry, Session } from './repository.ts';

export type Consent = (source: 'request' | 'confirmation') => boolean;
export const explicitConsent: Consent = source => source === 'confirmation';
const validForMs = 5 * 60 * 1000;
const names = { max: 'Max', ola: 'Ola' };

// The browser confirms an opaque ID. Only the server stores and replays the exact terms.
const positive = z.number().int().positive();
const terms = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('buy'), productId: z.string(), title: z.string(),
    limitGrosz: positive.max(10_000_000), maxDeliveryDays: positive.max(30).nullable(),
    deal: z.strictObject({
      dealId: z.string(), merchant: z.string(), baseGrosz: positive, shippingGrosz: z.number().int().nonnegative(),
      totalGrosz: positive, deliveryDays: positive, version: positive,
    }),
  }),
  z.strictObject({
    kind: z.literal('transfer'), itemId: z.string(), recipient: user, title: z.string(),
    valueGrosz: positive, version: positive,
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
const delivery = (d: Deal) => check('registry', 'Dostawa', money(d.shippingGrosz) + ' · ' + days(d.deliveryDays), 'pass');

// The catalog orders offers by delivered cost, then delivery time. A deadline is a hard constraint.
function select(product: Product, maxDays: number | null) {
  return product.deals.find(d => maxDays === null || d.deliveryDays <= maxDays);
}

function funds(registry: Registry, actor: Session, deal: Deal, limit: number) {
  if (deal.totalGrosz > limit) {
    return deny('OVER_BUDGET', 'Najniższy koszt z dostawą to ' + money(deal.totalGrosz) + '. Zmień limit lub termin.',
      [delivery(deal), budgetCheck(deal.totalGrosz, limit)]);
  }
  const balance = registry.balance(actor.space, actor.user);
  if (deal.totalGrosz > balance) {
    return deny('NO_FUNDS', 'Brakuje ' + money(deal.totalGrosz - balance) + '. Wybierz tańszy produkt.',
      [budgetCheck(deal.totalGrosz, limit), check('registry', 'Saldo', money(balance), 'block')]);
  }
  return undefined;
}

function quote(registry: Registry, actor: Session, intent: Purchase | Transfer): {
  agreed: Terms; product?: Product; summary: string; checks: Check[]; signals: string[];
} | Decision {
  if (intent.kind === 'buy') {
    const product = registry.products(actor.space).find(p => p.id === intent.productId);
    if (!product) return deny('OUTSIDE_MARKET', 'Wybierz produkt z katalogu sklepów.');
    const maxDeliveryDays = intent.maxDeliveryDays ?? null;
    const deal = select(product, maxDeliveryDays);
    if (!deal) {
      return { product, ...deny('UNAVAILABLE', 'Żaden sklep nie zdąży z dostawą. Wybierz późniejszy termin.',
        [check('policy', 'Termin dostawy', 'Brak pasujących ofert', 'block')]) };
    }
    const blocked = funds(registry, actor, deal, intent.limitGrosz);
    if (blocked) return { ...blocked, product };
    const signals: string[] = [];
    if (product.dealId !== deal.dealId) {
      signals.push('Tańsze oferty dotarłyby po terminie.');
    } else {
      const lowest = product.deals.reduce((a, b) => a.baseGrosz <= b.baseGrosz ? a : b);
      if (lowest.totalGrosz > deal.totalGrosz) {
        const difference = money(lowest.totalGrosz - deal.totalGrosz);
        signals.push(`${lowest.merchant} ma niższą cenę produktu, ale z dostawą zapłacisz o ${difference} więcej.`);
      }
    }
    return {
      agreed: { ...intent, title: product.title, maxDeliveryDays, deal },
      product, signals,
      summary: `${product.title} · ${deal.merchant}. Razem ${money(deal.totalGrosz)}. ` +
        `Dostawa w ${days(deal.deliveryDays)} ${deal.shippingGrosz ? 'za ' + money(deal.shippingGrosz) : 'bez opłat'}.`,
      checks: [
        check('registry', 'Porównane sklepy', `${product.deals.length} · wybrano ${deal.merchant}`, 'pass'),
        delivery(deal), budgetCheck(deal.totalGrosz, intent.limitGrosz),
      ],
    };
  }
  const gift = registry.item(actor.space, intent.itemId);
  if (!gift || gift.owner !== actor.user || gift.kind !== 'gift') {
    return deny('NOT_OWNER', 'Wybierz kartę z własnego portfela.',
      [check('registry', 'Uprawnienia', 'Brak dostępu', 'block')]);
  }
  if (intent.recipient === actor.user || intent.recipient === 'leo') {
    return deny('INVALID_RECIPIENT', 'Wybierz drugą osobę z listy.');
  }
  const recipient = intent.recipient;
  return {
    agreed: { ...intent, recipient, title: gift.title, valueGrosz: gift.valueGrosz, version: gift.version },
    summary: `${gift.title} ${gift.id} · ${money(gift.valueGrosz)}. ${names[recipient]} przejmie dostęp do karty.`,
    signals: [],
    checks: [
      check('registry', 'Twoja karta', `${gift.id} · wersja ${gift.version}`, 'pass'),
      check('registry', 'Wartość', money(gift.valueGrosz), 'pass'),
      check('policy', 'Odbiorca', names[recipient], 'pass'),
    ],
  };
}

function apply(registry: Registry, actor: Session, agreed: Terms, confirmed: boolean): Decision {
  const consentCheck = confirmed
    ? check('policy', 'Zgoda', 'Wykorzystana raz', 'pass')
    : check('policy', 'Zgoda', 'Brak potwierdzenia', 'block');
  if (agreed.kind === 'buy') {
    const product = registry.products(actor.space).find(p => p.id === agreed.productId);
    if (!product) return deny('UNAVAILABLE', 'Produkt jest niedostępny. Porównaj oferty ponownie.');
    const deal = select(product, agreed.maxDeliveryDays);
    // Compare every term, including the individual price components, even if the total still fits.
    if (!deal || product.title !== agreed.title || !isDeepStrictEqual(deal, agreed.deal)) {
      const updated = product.deals.find(d => d.dealId === agreed.deal.dealId);
      const old = money(agreed.deal.totalGrosz);
      const change = updated && updated.totalGrosz !== agreed.deal.totalGrosz
        ? `Cena w sklepie ${agreed.deal.merchant} zmieniła się z ${old} na ${money(updated.totalGrosz)}.`
        : 'Warunki oferty się zmieniły.';
      return { product, ...deny('TERMS_CHANGED', change + ' Porównaj oferty ponownie. Nie pobrano pieniędzy.', [
        check('registry', 'Pierwotna oferta', agreed.deal.merchant + ' · ' + old, 'warn'),
        check('registry', 'Aktualna oferta', updated ? updated.merchant + ' · ' + money(updated.totalGrosz) : 'Wycofana', 'block'),
        check('policy', 'Zgoda', 'Potrzebna nowa zgoda', 'block'),
      ]) };
    }
    const blocked = funds(registry, actor, deal, agreed.limitGrosz);
    if (blocked) return { ...blocked, product };
    const orderId = registry.purchase(actor, product, deal);
    return {
      decision: 'allow', reason: 'PURCHASED', writes: 3, product, signals: [],
      checks: [
        budgetCheck(deal.totalGrosz, agreed.limitGrosz), consentCheck,
        check('registry', 'Zamówienie', orderId + ' · ' + deal.merchant, 'pass'),
        check('registry', 'Saldo po zakupie', money(registry.balance(actor.space, actor.user)), 'pass'),
      ],
      explanation: `${agreed.title} · ${deal.merchant}. Pobrano ${money(deal.totalGrosz)}. Dostawa w ${days(deal.deliveryDays)}.`,
    };
  }
  const gift = registry.item(actor.space, agreed.itemId);
  if (!gift || gift.owner !== actor.user || gift.kind !== 'gift' || gift.version !== agreed.version ||
      gift.valueGrosz !== agreed.valueGrosz || gift.title !== agreed.title || agreed.recipient === actor.user) {
    return deny('TERMS_CHANGED', 'Dane karty uległy zmianie. Sprawdź swój portfel.');
  }
  registry.transfer(actor, gift, agreed.recipient);
  return {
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
): Decision {
  if (model.action === 'cancel') return deny('CANCELLED', 'Anulowano prośbę. Portfel pozostał bez zmian.');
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
  if (consent('request')) return apply(registry, actor, agreed, false);

  const id = randomUUID();
  const expires = Date.now() + validForMs;
  registry.stage(actor, id, expires, agreed);
  return {
    decision: 'review', reason: 'CONSENT_REQUIRED', writes: 0,
    checks: [...checks, check('policy', 'Zgoda', 'Czeka na Ciebie', 'warn')],
    explanation: 'Sprawdź szczegóły i potwierdź, jeśli wszystko się zgadza.',
    signals, ...(product ? { product } : {}),
    proposal: {
      id, summary, intent, expiresAt: new Date(expires).toISOString(),
      ...(agreed.kind === 'buy'
        ? { version: agreed.deal.version, priceGrosz: agreed.deal.totalGrosz, deal: agreed.deal }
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
): { action: string; outcome: Decision } {
  const stored = registry.pending(actor, id, true);
  if (stored === undefined) {
    return { action: choice, outcome: deny('PROPOSAL_GONE', 'Propozycja jest już nieważna. Sprawdź portfel.') };
  }
  const operation = terms.parse(stored);
  if (choice === 'cancel' || !consent('confirmation')) {
    return { action: operation.kind, outcome: deny('CANCELLED', 'Anulowano. Portfel pozostał bez zmian.') };
  }
  return { action: operation.kind, outcome: apply(registry, actor, operation, true) };
}
