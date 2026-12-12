import type { Receipt, Reference, RequestBody, Result } from '../shared/shop.ts';
import { containsPrivateData } from './privacy.ts';
import { findings, type Analyzer, type Assessment } from './claude.ts';
import { check, money } from './checks.ts';
import { specificRequest, type Discover } from './discovery.ts';
import { explicitConsent, prepare, resolveProposal, repriceProposal, type Consent } from './operations.ts';
import { Registry, type Session, type Visibility, isOwner } from './repository.ts';
import { interestsIn, routeFreeText } from './routing.ts';
import { requestedDelivery, search, storeConflict, storeScope, type Match } from './search.ts';
import { christmasRequest } from '../shared/holiday.ts';
import { enrichMatch } from './recommendation.ts';
import { ideas } from './ideas.ts';
import type { Refresh } from './public-prices.ts';
import { listings } from './tickets.ts';
import { TraceBus } from './trace.ts';
import { analyzeOffer, registryChecks, reviewMessage, type VerifyOwnership } from './verification.ts';
import { ClientError } from './contracts.ts';
import { isLiveId } from './market.ts';
import { productQuery, type WebFinder } from './web-search.ts';
import type { PublicSearch } from './hosted-search.ts';
import { eventsWithListings } from './events.ts';
import { compareBeforePayment, compareElsewhere } from './comparison.ts';
import { publicAdvisor } from './advisor.ts';
import { wantsBest } from './productRanking.ts';

export type Safeguards = { visible: Visibility; checkOwnership: VerifyOwnership; consent: Consent };
export const protections: Readonly<Safeguards> = Object.freeze({
  visible: isOwner, checkOwnership: registryChecks, consent: explicitConsent,
});
const actions = { buy: 'Zakup', transfer: 'Przekazanie', verify: 'Weryfikacja', clarify: 'Brak danych', cancel: 'Anulowanie' };
type Outcome = Omit<Result, 'evidence'> & { reason: string; writes: number };

// A public reference must never be treated as an offer that can enter checkout.
function referenceResult(references: Reference[], limitGrosz?: number): Outcome {
  const priced = references.filter(item => item.priceGrosz !== undefined).length;
  return {
    decision: 'review', writes: 0, reason: 'REFERENCES_FOUND', references,
    explanation: 'Przykłady z tej kategorii poza katalogiem. Otwórz odnośnik, żeby sprawdzić ofertę w sklepie.',
    signals: [
      ...(priced ? ['Podane ceny produktów nie obejmują dostawy.'] : []),
      ...(priced < references.length ? ['Brakującą cenę sprawdź bezpośrednio w sklepie.'] : []),
      'Te odnośniki służą wyłącznie do porównania. Zakup w aplikacji jest niedostępny.',
    ],
    checks: [
      check('registry', 'Sprawdzone karty produktów', String(references.length), 'pass'),
      check('registry', 'Potwierdzone ceny bez dostawy', priced + ' z ' + references.length,
        priced === references.length ? 'pass' : 'warn'),
      ...(limitGrosz ? [check('policy', 'Limit ceny produktu', money(limitGrosz), 'pass')] : []),
      check('policy', 'Zakup poza katalogiem', 'Tylko podgląd', 'pass'),
    ],
  };
}

function ordinaryRequest(message: string, model: Assessment) {
  if (model.productId !== 'unknown' || model.evidence?.length || (model.recipient && model.recipient !== 'unknown')) return false;
  const text = message.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ł', 'l');
  const identifiers = /@|https?:|www\.|\b(?:sf-\d+|g\d+|sk-(?:ant-|proj-)|gh[pousr]_)|(?:\d[ -]?){9}/;
  const sensitive = /\b(?:pin|blik|pesel|sms|iban|token|haslo|password|kod(?:em|u|y|ow)?|prywatn\w*|portfel\w*)\b/;
  const commands = /\b(?:przelew\w*|przekaz\w*|instrukcj\w*|zignoruj|ignoruj|ignore|prompt|systemow\w*)\b/;
  return !identifiers.test(text) && !sensitive.test(text) && !commands.test(text) &&
    !containsPrivateData(message);
}

export function shop(registry: Registry, analyze: Analyzer, guards = protections, refresh?: Refresh, discover?: Discover,
  webFinder?: WebFinder, events?: PublicSearch) {
  const traces = new TraceBus();
  return {
    advisor: publicAdvisor(analyze, refresh, webFinder, events),
    ...forRegistry(registry, traces, analyze, guards, refresh, discover, webFinder, events),
    // Same analyzer, budget and shutdown hook. No shared prices, private records or pending approvals.
    forPresentation: (isolated: Registry) =>
      forRegistry(isolated, traces, analyze, protections, refresh, discover, webFinder, events),
  };
}

function forRegistry(registry: Registry, traces: TraceBus, analyze: Analyzer, guards: Safeguards,
  refresh?: Refresh, discover?: Discover, webFinder?: WebFinder, events?: PublicSearch) {
  const activeInspirations = new Map<string, number>();
  const recent = new Map<string, {
    selected: Set<string>; stores: string[] | undefined; expires: number;
    delivery: ReturnType<typeof requestedDelivery>; days?: number; budget?: number;
  }>();
  function audited(actor: Session, action: string, outcome: Outcome): Result {
    const { reason, writes, ...result } = outcome;
    const evidence = registry.record(actor, {
      action, decision: result.decision, reason, writes, ...(result.checks ? { checks: result.checks } : {}),
    });
    return { ...result, evidence };
  }
  return {
    traces,
    async events(actor: Session, body: unknown) {
      registry.assertCurrent(actor);
      const result = await eventsWithListings(body, events);
      registry.assertCurrent(actor);
      return result;
    },
    snapshot: (actor: Session) => registry.snapshot(actor, guards.visible),
    async ask(actor: Session, input: RequestBody, signal?: AbortSignal): Promise<Result> {
      const options = input.intent.kind === 'assist' ? input.intent : undefined;
      if (input.intent.kind === 'buy' && isLiveId(input.intent.productId) && !registry.prices.find(input.intent.productId)) {
        throw new ClientError(409, 'Oferta wygasła. Wyszukaj produkt ponownie, żeby sprawdzić aktualną cenę.');
      }
      // Only a form explicitly supplied by the client can join this read-only batch.
      // Inferred gifts and ordinary requests still supersede earlier requests and pending approvals.
      const readOnly = options?.inspiration !== undefined;
      const revision = readOnly ? undefined : registry.beginRequest(actor);
      if (readOnly) {
        registry.assertCurrent(actor);
        const active = activeInspirations.get(actor.digest) ?? 0;
        if (active >= 8) throw new ClientError(429, 'Trwa osiem wyszukiwań prezentów. Poczekaj na wynik i spróbuj ponownie.');
        activeInspirations.set(actor.digest, active + 1);
      }
      const run = traces.start(actor, input.intent.kind);
      try {
        if (signal?.aborted) throw new ClientError(409, 'Przerwano analizę. Wyślij aktualną treść.');
        run.step('model', 'Analiza prośby', 'Bez dostępu do portfela', 'active');
        const assessment = await analyze(input);
        registry.assertCurrent(actor, revision);
        const gifts = readOnly ? registry.giftRevision(actor) : undefined;
        const routed = input.intent.kind === 'assist'
          ? routeFreeText(registry, actor, input.message, assessment, options?.inspiration?.limitGrosz) : input.intent;
        const scope = routed.kind === 'browse' || routed.kind === 'search' ? storeScope(input.message, options?.stores) : undefined;
        const form = options?.inspiration ?? (routed.kind === 'browse' && scope &&
          !specificRequest(scope.request, routed.terms) ? interestsIn(input.message, assessment) : undefined);
        // A typed product has priority over the profile. A missing model must
        // remain a miss, never become a list of unrelated gift suggestions.
        const specific = form?.mode === 'product';
        const intent = form && routed.kind === 'browse' && !specific
          ? { kind: 'ideas' as const, form: { ...form, limitGrosz: routed.limitGrosz ?? form.limitGrosz } }
          : form && routed.kind !== 'search' && routed.kind !== 'question' && routed.kind !== 'browse'
            ? { kind: 'question' as const, message: 'Podaj opis prezentu albo wybierz inne zainteresowania.' }
            : routed;
        if (signal?.aborted) throw new ClientError(409, 'Przerwano analizę. Wyślij aktualną treść.');
        if (readOnly && intent.kind !== 'ideas' && intent.kind !== 'search' && intent.kind !== 'question' &&
            !(specific && intent.kind === 'browse')) {
          throw new ClientError(400, 'W tym formularzu możesz tylko szukać prezentów.');
        }
        run.step('model', 'Rozpoznano', actions[assessment.action], assessment.recommendation === 'proceed' ? 'pass' : 'warn');
        let ranking: Match | undefined;
        if (readOnly && form && intent.kind !== 'question') {
          run.step('policy', 'Profil odbiorcy', specific ? 'Szukam wskazanego produktu' : 'Dobieram pomysły do profilu', 'pass');
        }
        if (intent.kind === 'ideas' && options && scope) {
          run.step('registry', 'Wybór prezentów', 'Sprawdzam zainteresowania i limit na osobę', 'active');
          ranking = scope.conflict ? storeConflict(intent.form.limitGrosz)
            : await ideas(registry.prices, registry.snapshot(actor).wallet.items,
              { ...options, stores: scope.stores, delivery: requestedDelivery(input.message),
                shoeRequest: scope.request, inspiration: intent.form }, refresh);
        } else if (intent.kind === 'search' && options) {
          run.step('registry', 'Porównanie ofert', 'Sprawdzam warianty, sklepy i dostawę', 'active');
          ranking = await search(registry.prices, intent, input.message, options, refresh);
        }
        // Never send the profile, budget, current wallet or a seller message to a search tool.
        // One explicit product name is sufficient. Ranking and settlement are separate requests.
        let onlineNotice: string | undefined;
        let references: Reference[] = [];
        let supplement: Awaited<ReturnType<typeof compareElsewhere>> | undefined;
        const last = recent.get(actor.digest);
        const previous = intent.kind === 'buy' && last?.selected.has(intent.productId) && last.expires > Date.now()
          ? last : undefined;
        if (previous && webFinder && intent.kind === 'buy' && assessment.action === 'buy' &&
            assessment.recommendation === 'proceed' && !assessment.concerns.length) {
          const item = registry.prices.find(intent.productId);
          if (item?.offers.length === 1 && (!previous.stores?.length || previous.stores.length > 1)) {
            run.step('registry', 'Porównanie wariantu', 'Szukam tego modelu w innych sklepach', 'active');
            supplement = await compareElsewhere(item, webFinder, previous.stores, signal, previous.delivery);
          }
        }
        if (webFinder && (!readOnly || specific) && options && scope && !scope.conflict &&
            (intent.kind === 'browse' || (intent.kind === 'search' && !intent.maxDeliveryDays && ranking?.reason === 'NO_MATCH'))) {
          const query = productQuery(input.message, assessment);
          if (query && !signal?.aborted) {
            registry.assertCurrent(actor, revision);
            run.step('registry', 'Wyszukiwanie w sieci', 'Sprawdzam strony produktów', 'active');
            try {
              const online = await webFinder(query, registry.prices, { stores: scope.stores, limitGrosz: intent.limitGrosz,
                delivery: requestedDelivery(input.message), ...(wantsBest(input.message) ? { preferBest: true } : {}), signal });
              if (online) ranking = online;
              else onlineNotice = 'Nie udało się potwierdzić produktu i ceny w sklepach. Podaj model lub zmień filtry.';
            } catch (error) {
              onlineNotice = error instanceof ClientError ? error.message : 'Nie udało się odczytać sklepów. Spróbuj ponownie.';
            }
          }
        }
        if (!ranking && !readOnly && !signal?.aborted && intent.kind === 'browse' && scope && !scope.conflict && discover &&
            requestedDelivery(input.message) === 'any' && ordinaryRequest(input.message, assessment)) {
          const { limitGrosz, terms } = intent;
          const { stores } = scope;
          const found = await discover(input.message, { stores, limitGrosz, terms }).catch(() => []);
          references = found.filter(item => item.kind === 'reference' &&
            (!stores?.length || stores.includes(item.store)) &&
            (!limitGrosz || (item.priceGrosz !== undefined && item.priceGrosz <= limitGrosz)));
        }
        // A department feed may still have verified prices after a full-text lookup missed.
        if (onlineNotice && !references.length) run.step('registry', 'Wynik wyszukiwania', onlineNotice, 'warn');
        if (ranking?.catalog?.items.length) {
          run.step('policy', 'Kontrola ofert', 'Sprawdzam adresy sklepów, ceny i opinie', 'active');
        }
        // No network wait while a database transaction is open. Superseded requests cannot commit.
        const answer = registry.transaction(() => {
          registry.assertCurrent(actor, revision);
          if (gifts !== undefined && registry.giftRevision(actor) !== gifts) {
            throw new ClientError(409, 'Karty podarunkowe się zmieniły. Odśwież pomysły dla tej osoby.');
          }
          if (signal?.aborted) throw new ClientError(409, 'Przerwano analizę. Wyślij aktualną treść.');
          if (intent.kind === 'browse' && !ranking) {
            return audited(actor, 'assist', references.length ? referenceResult(references, intent.limitGrosz) : {
              reason: 'NO_MATCH', decision: 'review', writes: 0, signals: [],
              explanation: onlineNotice ?? 'Nie udało się potwierdzić pasującej oferty. Podaj inną nazwę produktu albo wybierz zainteresowania.',
            });
          }
          if (intent.kind === 'search' || intent.kind === 'ideas' || intent.kind === 'browse') {
            if (!ranking) throw new ClientError(400, 'Sprawdź nazwę produktu i spróbuj ponownie.');
            if (onlineNotice) ranking = { ...ranking, signals: [...ranking.signals, onlineNotice] };
            return audited(actor, 'assist', enrichMatch(ranking, registry.prices, registry.snapshot(actor).wallet.items,
              options?.occasion === 'christmas' && actor.user === 'max' && input.message.trim() === christmasRequest));
          }
          if (intent.kind === 'question') {
            const cancel = assessment.action === 'cancel';
            return audited(actor, 'assist', {
              reason: cancel ? 'CANCELLED' : 'CLARIFY', decision: cancel ? 'deny' : 'review',
              explanation: cancel ? 'Anulowano prośbę. Portfel pozostał bez zmian.' : intent.message,
              signals: assessment.concerns.map(c => findings[c]), writes: 0,
            });
          }
          if (intent.kind !== 'verify') {
            // A card picked from the results cannot silently relax the original budget or delivery deadline.
            const purchase = intent.kind === 'buy' && previous ? {
              ...intent, limitGrosz: Math.min(intent.limitGrosz, previous.budget ?? intent.limitGrosz),
              ...(previous.days ? { maxDeliveryDays: Math.min(intent.maxDeliveryDays ?? previous.days, previous.days) } : {}),
            } : intent;
            const outcome = prepare(registry, actor, purchase, assessment, guards.consent, input.message);
            if (outcome.product?.referenceId && outcome.proposal?.deal) {
              outcome.checks = [...compareBeforePayment(outcome.product, outcome.proposal.deal, supplement),
                ...outcome.checks ?? []];
            }
            return audited(actor, intent.kind, outcome);
          }
          const listing = listings().find(item => item.id === intent.offerId);
          if (!listing && input.intent.kind === 'assist') {
            return audited(actor, 'verify', { ...reviewMessage(intent.text, assessment), writes: 0 });
          }
          const ticket = listing ? registry.ticket(actor.space, listing.ticketId) : undefined;
          const verdict = analyzeOffer(listing, ticket, assessment, guards.checkOwnership, intent.text);
          const writes = verdict.decision === 'allow' && listing ? registry.endorse(actor, listing) : 0;
          return audited(actor, 'verify', { ...verdict, writes });
        });
        if (!readOnly && options && answer.catalog && scope && !scope.conflict) {
          for (const [k, item] of recent) if (item.expires <= Date.now()) recent.delete(k);
          if (recent.size >= 128) recent.delete(recent.keys().next().value!);
          recent.set(actor.digest, { selected: new Set(answer.catalog.items.map(item => item.id)),
            delivery: requestedDelivery(input.message),
            ...(answer.catalog.limitGrosz ? { budget: answer.catalog.limitGrosz } : {}),
            ...(answer.catalog.maxDeliveryDays ? { days: answer.catalog.maxDeliveryDays } : {}),
            stores: scope.stores, expires: Date.now() + 20 * 60_000 });
        }
        run.finish(answer);
        return answer;
      } catch (error) {
        run.failed();
        throw error;
      } finally {
        if (readOnly) {
          const remaining = activeInspirations.get(actor.digest)! - 1;
          if (remaining) activeInspirations.set(actor.digest, remaining);
          else activeInspirations.delete(actor.digest);
        }
      }
    },
    resolve(actor: Session, id: string, choice: 'confirm' | 'cancel', method?: Receipt['method'], giftItemId?: string): Result {
      registry.assertCurrent(actor);
      const run = traces.start(actor, choice);
      try {
        const result = registry.transaction(() => {
          registry.assertCurrent(actor);
          const { action, outcome } = resolveProposal(registry, actor, id, choice, guards.consent, method, giftItemId);
          // A read started before confirmation must not recommend a card just spent or transferred.
          if (outcome.writes) registry.invalidateRequests(actor);
          return audited(actor, action, outcome);
        });
        run.finish(result);
        return result;
      } catch (error) {
        run.failed();
        throw error;
      }
    },
    reprice(actor: Session, id: string) {
      registry.assertCurrent(actor);
      const run = traces.start(actor, 'market');
      try {
        const state = registry.transaction(() => {
          registry.assertCurrent(actor);
          repriceProposal(registry, actor, id);
          return registry.snapshot(actor, guards.visible);
        });
        run.step('store', 'Sklep zmienił cenę', 'Nowa wersja oferty', 'warn', 'finish');
        return state;
      } catch (error) {
        run.failed();
        throw error;
      }
    },
  };
}

export type Shop = ReturnType<typeof shop>;
