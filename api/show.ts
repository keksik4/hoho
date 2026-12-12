import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { ShowAction, ShowResult } from '../shared/show.ts';
import { asInput, ClientError } from './contracts.ts';
import type { negotiations } from './negotiation.ts';
import type { Registry, Session } from './repository.ts';
import { listings, signedByIssuer } from './tickets.ts';
import { registryChecks } from './verification.ts';
import { reference } from './market.ts';

const terms = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('replacement'), id: z.uuid(), revision: z.int().positive(),
    amountGrosz: z.literal(42_900), method: z.literal('visa'),
  }),
  z.strictObject({
    kind: z.literal('negotiated'), id: z.uuid(), revision: z.int().positive(),
    amountGrosz: z.literal(28_000), method: z.literal('visa'),
  }),
  z.strictObject({
    kind: z.literal('reserve'), ticketId: z.literal('SF-205'), version: z.literal(1), priceGrosz: z.literal(0),
  }),
]);
const action = z.discriminatedUnion('kind', [
  ...terms.options,
  z.strictObject({ kind: z.literal('confirm'), proposalId: z.uuid(), confirmed: z.literal(true) }),
]) satisfies z.ZodType<ShowAction>;
const lifetime = 5 * 60_000;
const stale = () => new ClientError(409, 'Propozycja jest już niedostępna. Sprawdź warunki ponownie.');

// Only the presentation registry owns these tables. Neither ID is a shop proposal,
// a wallet item, a payment credential or a ticket that grants real entry.
export function showFinish(registry: Registry, negotiate: ReturnType<typeof negotiations>, clock = Date.now) {
  const { db } = registry;
  db.exec(`
    CREATE TABLE IF NOT EXISTS show_pending (
      space TEXT PRIMARY KEY REFERENCES spaces(id) ON DELETE CASCADE,
      proposalId TEXT NOT NULL UNIQUE, digest TEXT NOT NULL, revision INTEGER NOT NULL,
      created INTEGER NOT NULL, terms TEXT NOT NULL CHECK(json_valid(terms)),
      proof TEXT NOT NULL, title TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS show_orders (
      space TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
      orderId TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL,
      totalGrosz INTEGER NOT NULL, method TEXT, created INTEGER NOT NULL,
      UNIQUE(space,kind),
      CHECK((kind='negotiated' AND totalGrosz=28000 AND method IS 'visa')
         OR (kind='replacement' AND totalGrosz=42900 AND method IS 'visa')
         OR (kind='reserve' AND totalGrosz=0 AND method IS NULL))
    ) STRICT;
  `);

  function verify(actor: Session, request: z.infer<typeof terms>) {
    if (db.prepare('SELECT 1 FROM show_orders WHERE space=? AND kind=?').get(actor.space, request.kind)) {
      throw new ClientError(409, 'Ta operacja została już zapisana w pokazie.');
    }
    if (request.kind === 'replacement') {
      const thread = negotiate(actor, { kind: 'status', id: request.id });
      const risk = thread.risk;
      const product = reference(thread.productId);
      const store = product && registry.prices.offers(product).find(o => o.url === risk?.url);
      if (thread.productId !== 'jbl-flip-7' || thread.stage !== 'closed' || thread.revision !== request.revision ||
          thread.channel !== 'OLX' || thread.limitGrosz !== 29_000 || thread.agreedGrosz !== undefined ||
          !risk || risk.totalGrosz <= risk.priceGrosz || risk.priceGrosz !== request.amountGrosz ||
          !store || store.store !== 'Media Expert' || store.condition !== 'new' ||
          store.priceGrosz !== risk.priceGrosz || store.shippingGrosz !== 0) {
        throw new ClientError(409, 'Nie potwierdzono oferty zastępczej. Sprawdź sprzedawcę i cenę ponownie.');
      }
      return { proof: JSON.stringify([thread.id, thread.revision, store.url, store.priceGrosz]),
        title: thread.title + ' · ' + store.store, totalGrosz: store.priceGrosz, method: request.method };
    }
    if (request.kind === 'negotiated') {
      const thread = negotiate(actor, { kind: 'status', id: request.id });
      if (thread.productId !== 'jbl-flip-7' || thread.stage !== 'closed' || thread.revision !== request.revision ||
          thread.agreedGrosz !== request.amountGrosz || thread.agreedGrosz > thread.limitGrosz) {
        throw new ClientError(409, 'Najpierw uzgodnij cenę głośnika w tej rozmowie.');
      }
      return { proof: thread.id, title: thread.title, totalGrosz: thread.agreedGrosz, method: request.method };
    }

    // The rejection of a resale has a blocking policy check. A missing official
    // ticket alone is insufficient. Use insertion order even for identical times.
    const [approved, rejected] = db.prepare(`
      SELECT e.id, e.action, e.decision, e.reason,
        EXISTS(SELECT 1 FROM json_each(c.details)
          WHERE value->>'source'='policy' AND value->>'status'='block') AS resale
      FROM events e LEFT JOIN checks c ON c.event_id=e.id
      WHERE e.space=? AND e.person=? ORDER BY e.rowid DESC LIMIT 2
    `).all(actor.space, actor.user);
    const endorsed = db.prepare(`SELECT 1 FROM endorsements
      WHERE space=? AND person=? AND offer='verified' AND ticketId=? AND version=?`)
      .get(actor.space, actor.user, request.ticketId, request.version);
    if (!endorsed || rejected?.action !== 'verify' || rejected.decision !== 'deny' ||
        rejected.reason !== 'UNVERIFIED_SELLER' || rejected.resale !== 1 ||
        approved?.action !== 'verify' || approved.decision !== 'allow' || approved.reason !== 'REGISTRY_MATCH') {
      throw new ClientError(409, 'Sprawdź najpierw ofertę sprzedawcy, a następnie oficjalne zaproszenie.');
    }
    const offer = listings().find(item => item.id === 'verified');
    if (!offer || offer.ticketId !== request.ticketId || offer.version !== request.version ||
        offer.priceGrosz !== request.priceGrosz || !signedByIssuer(offer) ||
        registryChecks(offer, registry.ticket(actor.space, offer.ticketId)).some(c => c.status === 'block')) {
      throw new ClientError(409, 'Nie udało się potwierdzić wejściówki. Sprawdź zaproszenie ponownie.');
    }
    return { proof: String(approved.id), title: offer.event + ' · ' + offer.sector, totalGrosz: offer.priceGrosz, method: null };
  }

  return (actor: Session, body: unknown): ShowResult => {
    const input = asInput(action, body);
    return registry.transaction(() => {
      const revision = registry.assertCurrent(actor);
      const now = clock();
      if (input.kind !== 'confirm') {
        const { proof, title, totalGrosz } = verify(actor, input);
        const proposalId = randomUUID();
        db.prepare('DELETE FROM show_pending WHERE space=?').run(actor.space);
        db.prepare('INSERT INTO show_pending VALUES(?,?,?,?,?,?,?,?)')
          .run(actor.space, proposalId, actor.digest, revision, now, JSON.stringify(input), proof, title);
        return { stage: 'consent', proposalId, title, totalGrosz, simulated: true };
      }
      // Consuming and committing share a transaction. A failed insert restores
      // the original consent request instead of issuing a second order.
      const saved = db.prepare(`DELETE FROM show_pending WHERE space=? AND digest=? AND revision=?
        AND proposalId=? AND created<=? AND created>? RETURNING terms,proof,title`)
        .get(actor.space, actor.digest, revision, input.proposalId, now, now - lifetime);
      if (!saved) throw stale();
      const request = terms.safeParse(JSON.parse(String(saved.terms)));
      if (!request.success) throw stale();
      const { proof, title, totalGrosz, method } = verify(actor, request.data);
      if (saved.proof !== proof || saved.title !== title) throw stale();
      const orderId = randomUUID();
      db.prepare('INSERT INTO show_orders VALUES(?,?,?,?,?,?,?)')
        .run(actor.space, orderId, request.data.kind, title, totalGrosz, method, now);
      return { stage: 'completed', orderId, title, totalGrosz, simulated: true };
    });
  };
}
