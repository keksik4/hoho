import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Check, Intent, Result } from '../shared/contract.ts';
import { catalog, serviceFee } from './catalog.ts';
import { findings, type Assessment } from './claude.ts';
import { user } from './contracts.ts';
import type { Registry, Session } from './repository.ts';
import { budgetCheck, check, money } from './checks.ts';
import { registryChecks } from './verification.ts';

type Operation = Exclude<Intent, { kind: 'verify' }>;
export type Consent = (source: 'request' | 'confirmation') => boolean;
export const explicitConsent: Consent = source => source === 'confirmation';
const validForMs = 5 * 60 * 1000;

// The server persists only these typed facts, never the source conversation or client-supplied amounts to pay.
const common = { ticketId: z.string(), version: z.number().int().positive() };
const terms = z.discriminatedUnion('kind', [
  z.strictObject({
    ...common, kind: z.literal('buy'), offerId: z.string(), seller: z.literal('leo'),
    priceGrosz: z.number().int().positive(), limitGrosz: z.number().int().positive(),
  }),
  z.strictObject({ ...common, kind: z.literal('transfer'), recipient: user }),
]);
type Terms = z.infer<typeof terms>;
type Decision = Omit<Result, 'evidence'> & { reason: string; writes: number };
const names = { max: 'Max', ola: 'Ola', leo: 'Leo' };
function deny(reason: string, explanation: string, checks: Check[] = [
  check('policy', 'Operacja', reason === 'CANCELLED' ? 'Anulowana' : 'Zatrzymana', reason === 'CANCELLED' ? 'warn' : 'block'),
]): Decision {
  return { decision: 'deny', reason, explanation, signals: [], writes: 0, checks };
}

function quote(registry: Registry, actor: Session, intent: Operation): Terms | Decision {
  if (intent.kind === 'buy') {
    const offer = catalog(registry.price(actor.space)).find(o => o.id === intent.offerId);
    if (!offer || offer.channel !== 'market' || offer.seller !== 'leo') {
      return deny('OUTSIDE_MARKET', 'Kupuj tylko przez oficjalną kasę festiwalu.');
    }
    const ticket = registry.ticket(actor.space, offer.ticketId);
    const checks = registryChecks(offer, ticket);
    if (!ticket || checks.some(item => item.status === 'block')) {
      return deny('UNAVAILABLE', 'Tej oferty nie można już kupić. Sprawdź aktualny portfel.', checks);
    }
    if (offer.priceGrosz > intent.limitGrosz) {
      return deny('OVER_BUDGET', 'Łączna cena ' + money(offer.priceGrosz) + ' przekracza Twój limit.',
        [budgetCheck(offer.priceGrosz, intent.limitGrosz)]);
    }
    if (offer.priceGrosz > registry.balance(actor.space, actor.user)) {
      return deny('NO_FUNDS', 'Brakuje środków na pełną cenę z opłatami.');
    }
    return { ...intent, ticketId: ticket.id, version: ticket.version, seller: offer.seller, priceGrosz: offer.priceGrosz };
  }
  const ticket = registry.ticket(actor.space, intent.ticketId);
  if (!ticket || ticket.owner !== actor.user) {
    return deny('NOT_OWNER', 'Wybierz bilet z własnego portfela.',
      [check('registry', 'Uprawnienia', 'Brak dostępu', 'block')]);
  }
  if (intent.recipient === actor.user || intent.recipient === 'leo') {
    return deny('INVALID_RECIPIENT', 'Wybierz drugą osobę z listy uczestników.');
  }
  return { ...intent, recipient: intent.recipient, version: ticket.version };
}

function apply(registry: Registry, actor: Session, agreed: Terms, confirmed: boolean): Decision {
  const consentCheck = confirmed
    ? check('policy', 'Zgoda', 'Wykorzystana raz', 'pass')
    : check('policy', 'Zgoda', 'Brak potwierdzenia', 'block');
  const current = quote(registry, actor, agreed);
  if ('decision' in current) return current;
  if (current.ticketId !== agreed.ticketId || current.version !== agreed.version ||
      (current.kind === 'buy' && (agreed.kind !== 'buy' || current.priceGrosz !== agreed.priceGrosz ||
        current.seller !== agreed.seller))) {
    return deny('TERMS_CHANGED', 'Warunki się zmieniły. Poproś o nową propozycję.');
  }
  const ticket = registry.ticket(actor.space, current.ticketId);
  if (!ticket) return deny('UNAVAILABLE', 'Bilet jest niedostępny. Odśwież portfel.');
  if (current.kind === 'buy') {
    const writes = registry.move(actor.space, ticket, actor.user, current.priceGrosz);
    return {
      decision: 'allow', reason: 'PURCHASED', writes, signals: [],
      checks: [
        budgetCheck(current.priceGrosz, current.limitGrosz), consentCheck,
        check('registry', 'Saldo po zakupie', money(registry.balance(actor.space, actor.user)), 'pass'),
      ],
      explanation: `Kupiono bilet ${ticket.id} za ${money(current.priceGrosz)}. Znajdziesz go w portfelu.`,
    };
  }
  const writes = registry.move(actor.space, ticket, current.recipient);
  return {
    decision: 'allow', reason: 'TRANSFERRED', writes, signals: ['Poprzednia wersja straciła ważność.'],
    checks: [
      check('registry', 'Twój dostęp', `Wersja ${ticket.version} wygasła`, 'pass'),
      check('registry', 'Odbiorca', names[current.recipient], 'pass'), consentCheck,
    ],
    explanation: `Przekazano bilet ${ticket.id}. Odbiorca - ${names[current.recipient]}.`,
  };
}

export function prepare(
  registry: Registry, actor: Session, intent: Operation, model: Assessment, consent: Consent,
): Decision {
  registry.clearProposal(actor);
  if (model.action === 'cancel') return deny('CANCELLED', 'Anulowano prośbę. Portfel pozostał bez zmian.');
  if (model.action !== intent.kind || model.recommendation !== 'proceed' || model.concerns.length) {
    return {
      decision: 'review', reason: 'CLARIFY', writes: 0, checks: [check('model', 'Prośba', 'Doprecyzuj dane', 'warn')],
      signals: model.concerns.map(c => findings[c]),
      explanation: 'Doprecyzuj prośbę i sprawdź wybrane dane. Niczego nie zmieniono.',
    };
  }
  const operation = quote(registry, actor, intent);
  if ('decision' in operation) return operation;
  if (consent('request')) return apply(registry, actor, operation, false);

  const id = randomUUID();
  const expires = Date.now() + validForMs;
  const summary = operation.kind === 'buy'
    ? `Bilet ${operation.ticketId} od Leo. Razem ${money(operation.priceGrosz)}, w tym ${money(serviceFee)} opłaty.`
    : `Bilet ${operation.ticketId} trafi do osoby ${names[operation.recipient]}. Twoja wersja straci ważność.`;
  registry.stage(actor, id, expires, operation);
  return {
    decision: 'review', reason: 'CONSENT_REQUIRED', writes: 0,
    checks: [
      ...(operation.kind === 'buy' ? [
        budgetCheck(operation.priceGrosz, operation.limitGrosz),
        check('registry', 'Opłata w cenie', money(serviceFee), 'pass'),
      ] : [
        check('registry', 'Twój dostęp', `Wersja ${operation.version} aktywna`, 'pass'),
        check('policy', 'Odbiorca', names[operation.recipient], 'pass'),
      ]),
      check('policy', 'Zgoda', 'Czeka na Ciebie', 'warn'),
    ],
    explanation: 'Sprawdź szczegóły i potwierdź, jeśli wszystko się zgadza.',
    signals: [],
    proposal: {
      id, summary, intent, expiresAt: new Date(expires).toISOString(),
      ticketId: operation.ticketId, version: operation.version,
      ...(operation.kind === 'buy' ? { priceGrosz: operation.priceGrosz } : {}),
    },
  };
}

export function resolveProposal(
  registry: Registry, actor: Session, id: string, choice: 'confirm' | 'cancel', consent: Consent,
): { action: string; outcome: Decision } {
  const stored = registry.take(actor, id);
  if (stored === undefined) {
    return { action: choice, outcome: deny('PROPOSAL_GONE', 'Propozycja jest już nieważna. Sprawdź portfel.') };
  }
  const operation = terms.parse(stored);
  if (choice === 'cancel' || !consent('confirmation')) {
    return { action: operation.kind, outcome: deny('CANCELLED', 'Anulowano. Portfel pozostał bez zmian.') };
  }
  return { action: operation.kind, outcome: apply(registry, actor, operation, true) };
}
