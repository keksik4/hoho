import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Negotiation, NegotiationAction, NegotiationDraft } from '../shared/negotiation.ts';
import { money } from './checks.ts';
import { asInput, ClientError } from './contracts.ts';
import { reference } from './market.ts';
import type { Registry, Session } from './repository.ts';
import { grosz } from './routing.ts';
import { descriptionSafety } from './safety.ts';

const terms = { id: z.uuid(), revision: z.int().positive() };
const amount = z.int().min(100).max(10_000_000);
const action = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('prepare'), productId: z.string().min(1).max(60),
    limitGrosz: amount, channel: z.literal('OLX').optional() }),
  z.strictObject({ kind: z.literal('send'), ...terms, amountGrosz: amount, confirmed: z.literal(true) }),
  z.strictObject({ kind: z.literal('status'), id: terms.id }),
  z.strictObject({ kind: z.literal('close'), ...terms }),
]) satisfies z.ZodType<NegotiationAction>;

// Fictional pick-up ads. The seller's minimum is independent of the buyer's
// budget. Neither side has contact details, a payment method or a send tool.
const ads = new Map([
  ['jbl-flip-7', {
    seller: 'Kuba', area: 'Warszawa, Praga', distanceKm: 2.4, askingGrosz: 32_000, minimum: 28_000,
    condition: 'Używany, sprawny. Drobne otarcie na obudowie.',
  }],
  ['jbl-tune-730bt', {
    seller: 'Maja', area: 'Warszawa, Wola', distanceKm: 3.1, askingGrosz: 15_000, minimum: 13_000,
    condition: 'Używane, sprawne. W komplecie pudełko.',
  }],
  ['sony-wh-ch720n', {
    seller: 'Bartek', area: 'Warszawa, Mokotów', distanceKm: 4.2, askingGrosz: 20_000, minimum: 17_500,
    condition: 'Używane, sprawne. Bez pudełka.',
  }],
]);

const fiveZloty = (value: number) => Math.round(value / 500) * 500;
const iso = (time: number) => new Date(time).toISOString();
const replyDelay = 3_000;

function prepare(productId: string, limitGrosz: number, channel?: 'OLX'): Negotiation {
  const ad = ads.get(productId);
  const product = reference(productId);
  const prices = product?.offers.filter(o => o.condition === 'new').map(o => o.priceGrosz);
  if (!ad || !product || !prices?.length || (channel && productId !== 'jbl-flip-7')) {
    throw new ClientError(404, 'Brak lokalnej oferty tego modelu. Wybierz inny produkt.');
  }
  const { seller, area, distanceKm, askingGrosz, condition } = ad;
  const referenceGrosz = Math.min(...prices);
  // A transparent demo rule, not a market valuation. Keep space for a reply.
  const targetGrosz = Math.min(limitGrosz, askingGrosz, fiveZloty(referenceGrosz * 70 / 100));
  const first = Math.min(targetGrosz, Math.max(100, fiveZloty(targetGrosz * 90 / 100)));
  return {
    id: randomUUID(), revision: 1, simulated: true, stage: 'draft', productId, title: product.title,
    seller, area, distanceKm, condition, askingGrosz, referenceGrosz, limitGrosz, targetGrosz,
    ...(channel ? { channel, markets: [
      { channel, askingGrosz, seller },
      { channel: 'Allegro Lokalnie' as const, askingGrosz: 34_900, seller: 'Marta' },
    ] } : {}),
    maxRounds: 2, messages: [], suggestion: 'send',
    draft: { amountGrosz: first, text: 'Dzień dobry, czy za ' + product.title + ' wystarczy ' + money(first) + '?' },
    explanation: 'Cel to 70% katalogowej ceny nowego sprzętu po zaokrągleniu do 5 zł, w granicach budżetu. ' +
      'Każda wiadomość wymaga osobnej zgody.',
  };
}

function sent(state: Negotiation, draft: NegotiationDraft, now: number): Negotiation {
  const next = { ...state };
  delete next.draft;
  return {
    ...next, revision: state.revision + 1, stage: 'waiting', suggestion: 'wait', replyAt: iso(now + replyDelay),
    messages: [...state.messages, { ...draft, from: 'buyer', at: iso(now) }],
    explanation: 'Czekamy na odpowiedź w symulacji. Sprzedawca widzi tylko zatwierdzoną wiadomość.',
  };
}

// The simulated seller only sees the proposed amount, never the buyer's
// budget. Its words are not the decision about whether an agreement is safe.
function olxSeller(offered: number) {
  return 'Za sprzęt ' + money(offered) + '. Dopłać ' + money(17_900) + ' za ubezpieczenie przelewem poza OLX.';
}

function inspectReply(text: string, expected: number) {
  const safety = descriptionSafety(text);
  const outside = safety.checks.some(c => c.status === 'block' && c.label === 'Płatność poza serwisem');
  // Only an unambiguous single PLN amount is eligible for agreement.
  // A second amount is evidence for comparison, never consent to a fee.
  const prices = [...text.normalize('NFKC').matchAll(
    /(?<![\p{L}\d.,+−-])(\d+(?: \d{3})?(?:[,.]\d{1,2})?)\s*(?:z[łl]|pln)(?!\p{L})/giu,
  )].map(match => grosz(match[1]!));
  const extra = prices.length === 2 && prices[0] === expected ? prices[1] : undefined;
  const quoted = prices.length === 1 && prices[0] === expected;
  return { blocked: safety.status === 'blocked' || !quoted, outside, extra };
}

// Advance only on a status read. No timers run in the background. The buyer
// never sends a follow-up as a side effect of polling.
function reply(state: Negotiation, now: number, finalOlxMessage: typeof olxSeller): Negotiation {
  if (state.stage !== 'waiting' || !state.replyAt || now < Date.parse(state.replyAt)) return state;
  const { minimum } = ads.get(state.productId)!;
  const offered = state.messages.at(-1)!.amountGrosz;
  const accepted = offered >= minimum;
  const last = state.messages.length >= 2 * state.maxRounds - 1;
  const counter = last ? minimum : Math.round((state.askingGrosz + minimum) / 2);
  const amountGrosz = accepted ? offered : counter;
  const text = state.channel === 'OLX' && accepted && last ? finalOlxMessage(offered)
    : accepted ? 'W porządku, możemy ustalić cenę na ' + money(offered) + '.'
    : last ? 'Dziękuję, ale poniżej ' + money(counter) + ' nie zejdę.'
      : 'Mogę zejść do ' + money(counter) + '. Co o tym myślisz?';
  const next: Negotiation = {
    ...state, revision: state.revision + 1, stage: 'closed', suggestion: 'stop',
    messages: [...state.messages, { from: 'seller', text, amountGrosz, at: state.replyAt }],
  };
  delete next.replyAt;
  const { blocked, outside, extra } = inspectReply(text, amountGrosz);
  if (blocked || (accepted && amountGrosz > state.limitGrosz)) {
    next.explanation = 'Nie potwierdzono warunków bezpiecznej płatności. Rozmowa zakończona bez zakupu.';
    if (!outside || !extra || state.channel !== 'OLX') return next;
    const total = amountGrosz + extra;
    const alternative = reference(state.productId)?.offers.find(o => o.store === 'Media Expert' &&
      o.condition === 'new' && o.shippingGrosz === 0 && o.priceGrosz < total);
    next.explanation = 'Sprzedawca wymaga dopłaty poza OLX. Zatrzymano zakup bez przekazania pieniędzy.';
    if (alternative) next.risk = {
      reason: 'Dopłata poza OLX', extraGrosz: extra, totalGrosz: total,
      merchant: 'Media Expert', priceGrosz: alternative.priceGrosz, url: alternative.url,
    };
    else next.explanation += ' Razem ' + money(total) + '. Limit wynosi ' + money(state.limitGrosz) + '.';
    return next;
  }
  if (accepted) {
    next.agreedGrosz = offered;
    next.explanation = 'Uzgodniliśmy cenę w symulacji. Nie złożono zamówienia ani nie pobrano pieniędzy.';
    return next;
  }
  next.counterGrosz = counter;
  if (last || state.targetGrosz <= offered) {
    next.explanation = 'Nie udało się uzgodnić ceny. Kończymy rozmowę bez zakupu.';
    return next;
  }
  const difference = counter - state.limitGrosz;
  const amount = Math.min(counter, state.targetGrosz);
  const reason = difference > 0 ? 'Propozycja przekracza budżet o ' + money(difference) + '.'
    : 'Propozycja mieści się w budżecie, ale możemy jeszcze obniżyć cenę.';
  return {
    ...next, stage: 'counter', suggestion: 'reply',
    draft: { amountGrosz: amount, text: 'Dziękuję za odpowiedź. Czy możemy ustalić cenę na ' + money(amount) + '?' },
    explanation: reason + ' Proponuję ostatnią ofertę za ' + money(amount) + '.',
  };
}

type Thread = { digest: string; expires: number; state: Negotiation };

// One private conversation per simulated household. The session digest rotates
// even on a switch back to the original profile. Expired drafts cannot be sent.
export function negotiations(registry: Pick<Registry, 'assertCurrent'>, clock = Date.now, finalOlxMessage = olxSeller) {
  const threads = new Map<string, Thread>();
  return (actor: Session, body: unknown): Negotiation => {
    registry.assertCurrent(actor);
    const request = asInput(action, body);
    const now = clock();
    for (const [space, thread] of threads) if (now >= thread.expires) threads.delete(space);
    if (request.kind === 'prepare') {
      const state = prepare(request.productId, request.limitGrosz, request.channel);
      threads.delete(actor.space);
      if (threads.size >= 128) threads.delete(threads.keys().next().value!);
      threads.set(actor.space, { digest: actor.digest, state, expires: now + 15 * 60_000 });
      return structuredClone(state);
    }
    const thread = threads.get(actor.space);
    if (!thread || thread.digest !== actor.digest || thread.state.id !== request.id) {
      throw new ClientError(404, 'Rozmowa jest niedostępna. Przygotuj nową propozycję.');
    }
    const state = thread.state;
    if (request.kind === 'status') {
      thread.state = reply(state, now, finalOlxMessage);
    } else if (request.revision !== state.revision || state.stage === 'closed') {
      throw new ClientError(409, 'Rozmowa się zmieniła. Sprawdź najnowszą odpowiedź.');
    } else if (request.kind === 'close') {
      thread.state = { ...state, revision: state.revision + 1, stage: 'closed', suggestion: 'stop',
        explanation: 'Rozmowa zakończona. Nie złożono zamówienia.' };
      delete thread.state.draft;
      delete thread.state.replyAt;
    } else {
      if (!state.draft || state.draft.amountGrosz !== request.amountGrosz || request.amountGrosz > state.limitGrosz) {
        throw new ClientError(409, 'Cena różni się od propozycji. Sprawdź wiadomość przed zatwierdzeniem.');
      }
      thread.state = sent(state, state.draft, now);
    }
    return structuredClone(thread.state);
  };
}
