import type { RequestBody, Result } from '../shared/contract.ts';
import type { Analyzer } from './claude.ts';
import { catalog } from './catalog.ts';
import { explicitConsent, prepare, resolveProposal, type Consent } from './operations.ts';
import { Registry, type Session, type Visibility, isOwner } from './repository.ts';
import { analyzeOffer, registryChecks, type VerifyOwnership } from './verification.ts';

export type Safeguards = {
  visible: Visibility;
  checkOwnership: VerifyOwnership;
  consent: Consent;
};

export const protections: Readonly<Safeguards> = Object.freeze({
  visible: isOwner, checkOwnership: registryChecks, consent: explicitConsent,
});

export function festival(registry: Registry, analyze: Analyzer, guards = protections) {
  function audited(
    actor: Session, action: string, outcome: Omit<Result, 'evidence'> & { reason: string; writes: number },
  ): Result {
    const { reason, writes, ...result } = outcome;
    const evidence = registry.record(actor, {
      action, decision: result.decision, reason, writes, ...(result.checks ? { checks: result.checks } : {}),
    });
    return { ...result, evidence };
  }
  return {
    snapshot: (actor: Session) => registry.snapshot(actor, guards.visible),
    async ask(actor: Session, input: RequestBody): Promise<Result> {
      const { intent } = input;
      registry.assertCurrent(actor);
      const assessment = await analyze(input);
      // The session or the ticket can change while the provider processes the request.
      return registry.transaction(() => {
        registry.assertCurrent(actor);
        if (intent.kind !== 'verify') {
          return audited(actor, intent.kind, prepare(registry, actor, intent, assessment, guards.consent));
        }
        const listing = catalog(registry.price(actor.space)).find(item => item.id === intent.offerId);
        const ticket = listing ? registry.ticket(actor.space, listing.ticketId) : undefined;
        const verdict = analyzeOffer(listing, ticket, assessment, guards.checkOwnership);
        return audited(actor, intent.kind, { ...verdict, writes: 0 });
      });
    },
    resolve(actor: Session, id: string, choice: 'confirm' | 'cancel'): Result {
      return registry.transaction(() => {
        registry.assertCurrent(actor);
        const { action, outcome } = resolveProposal(registry, actor, id, choice, guards.consent);
        return audited(actor, action, outcome);
      });
    },
  };
}

export type Festival = ReturnType<typeof festival>;
