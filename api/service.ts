import type { Receipt, RequestBody, Result } from '../shared/shop.ts';
import { findings, type Analyzer } from './claude.ts';
import { explicitConsent, prepare, resolveProposal, repriceProposal, type Consent } from './operations.ts';
import { Registry, type Session, type Visibility, isOwner } from './repository.ts';
import { interestsIn, routeFreeText } from './routing.ts';
import { search } from './search.ts';
import { enrichMatch } from './recommendation.ts';
import { ideas } from './ideas.ts';
import type { Refresh } from './public-prices.ts';
import { listings } from './tickets.ts';
import { TraceBus } from './trace.ts';
import { analyzeOffer, registryChecks, reviewMessage, type VerifyOwnership } from './verification.ts';
import { ClientError } from './contracts.ts';

export type Safeguards = { visible: Visibility; checkOwnership: VerifyOwnership; consent: Consent };
export const protections: Readonly<Safeguards> = Object.freeze({
  visible: isOwner, checkOwnership: registryChecks, consent: explicitConsent,
});
const actions = { buy: 'Zakup', transfer: 'Przekazanie', verify: 'Weryfikacja', clarify: 'Brak danych', cancel: 'Anulowanie' };
type Outcome = Omit<Result, 'evidence'> & { reason: string; writes: number };

export function shop(registry: Registry, analyze: Analyzer, guards = protections, refresh?: Refresh) {
  const traces = new TraceBus();
  function audited(actor: Session, action: string, outcome: Outcome): Result {
    const { reason, writes, ...result } = outcome;
    const evidence = registry.record(actor, {
      action, decision: result.decision, reason, writes, ...(result.checks ? { checks: result.checks } : {}),
    });
    return { ...result, evidence };
  }
  return {
    traces,
    snapshot: (actor: Session) => registry.snapshot(actor, guards.visible),
    async ask(actor: Session, input: RequestBody, signal?: AbortSignal): Promise<Result> {
      const revision = registry.beginRequest(actor);
      const run = traces.start(actor, input.intent.kind);
      try {
        run.step('model', 'Analiza prośby', 'Bez dostępu do portfela', 'active');
        const assessment = await analyze(input);
        registry.assertCurrent(actor, revision);
        const options = input.intent.kind === 'assist' ? input.intent : undefined;
        const form = options && (options.inspiration ?? interestsIn(input.message, assessment));
        const routed = input.intent.kind === 'assist'
          ? routeFreeText(registry, actor, input.message, assessment) : input.intent;
        // A gift recommendation, even from a misclassified input, cannot stage a transfer or a purchase.
        const intent = form && assessment.action === 'buy' && assessment.recommendation === 'proceed' &&
          !assessment.concerns.length && (!assessment.productId || assessment.productId === 'unknown')
          ? { kind: 'ideas' as const }
          : form && routed.kind !== 'search'
            ? { kind: 'question' as const, message: 'Podaj opis prezentu albo wybierz inne zainteresowania.' }
            : routed;
        if (signal?.aborted) throw new ClientError(409, 'Przerwano analizę. Wyślij aktualną treść.');
        run.step('model', 'Rozpoznano', actions[assessment.action], assessment.recommendation === 'proceed' ? 'pass' : 'warn');
        const ranking = intent.kind === 'ideas' && options
          ? await ideas(registry.prices, registry.snapshot(actor).wallet.items, { ...options, inspiration: form }, refresh)
          : intent.kind === 'search' && options
            ? await search(registry.prices, form ? { ...intent,
                limitGrosz: Math.min(form.limitGrosz, intent.limitGrosz ?? form.limitGrosz) } : intent,
              input.message, options, refresh)
            : undefined;
        // No network wait while a database transaction is open. Superseded requests cannot commit.
        const answer = registry.transaction(() => {
          registry.assertCurrent(actor, revision);
          if (signal?.aborted) throw new ClientError(409, 'Przerwano analizę. Wyślij aktualną treść.');
          if (intent.kind === 'search' || intent.kind === 'ideas') {
            if (!ranking) throw new ClientError(400, 'Sprawdź nazwę produktu i spróbuj ponownie.');
            return audited(actor, 'assist', enrichMatch(ranking, registry.prices, registry.snapshot(actor).wallet.items,
              options?.occasion === 'christmas' && actor.user === 'max'));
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
            return audited(actor, intent.kind, prepare(registry, actor, intent, assessment, guards.consent));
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
        run.finish(answer);
        return answer;
      } catch (error) {
        run.failed();
        throw error;
      }
    },
    resolve(actor: Session, id: string, choice: 'confirm' | 'cancel', method?: Receipt['method'], giftItemId?: string): Result {
      registry.assertCurrent(actor);
      const run = traces.start(actor, choice);
      try {
        const result = registry.transaction(() => {
          registry.assertCurrent(actor);
          const { action, outcome } = resolveProposal(registry, actor, id, choice, guards.consent, method, giftItemId);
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
