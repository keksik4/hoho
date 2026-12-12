import type { RequestBody, Result } from '../shared/contract.ts';
import type { Analyzer } from './claude.ts';
import { catalog } from './catalog.ts';
import { ClientError } from './contracts.ts';
import { Registry, type Session, type Visibility, isOwner } from './repository.ts';
import { analyzeOffer, discrepancies, type VerifyOwnership } from './verification.ts';

export type Safeguards = {
  visible: Visibility;
  checkOwnership: VerifyOwnership;
};

export const protections: Readonly<Safeguards> = Object.freeze({ visible: isOwner, checkOwnership: discrepancies });

export function festival(registry: Registry, analyze: Analyzer, guards = protections) {
  return {
    snapshot: (actor: Session) => registry.snapshot(actor, guards.visible),
    async ask(actor: Session, input: RequestBody): Promise<Result> {
      const { intent } = input;
      if (intent.kind !== 'verify') throw new ClientError(501, 'Ta operacja nie jest jeszcze dostępna.');
      registry.assertCurrent(actor);
      const assessment = await analyze(input);
      // The session or the ticket can change while the provider processes the request.
      return registry.transaction(() => {
        registry.assertCurrent(actor);
        const listing = catalog(registry.price(actor.space)).find(item => item.id === intent.offerId);
        const ticket = listing ? registry.ticket(actor.space, listing.ticketId) : undefined;
        const { reason, ...verdict } = analyzeOffer(listing, ticket, assessment, guards.checkOwnership);
        const evidence = registry.record(actor, {
          action: intent.kind, decision: verdict.decision, reason, writes: 0,
        });
        return { ...verdict, evidence };
      });
    },
  };
}

export type Festival = ReturnType<typeof festival>;
