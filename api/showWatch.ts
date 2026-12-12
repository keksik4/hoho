import { createHash } from 'node:crypto';
import { z } from 'zod';
import { money } from './checks.ts';
import { asInput, ClientError } from './contracts.ts';
import type { Registry, Session } from './repository.ts';
import { listings, signedByIssuer } from './tickets.ts';
import { registryChecks } from './verification.ts';

const ticketId = 'SF-204';
const intervalHours = 24;
const day = intervalHours * 60 * 60_000;
export const watchTerms = z.strictObject({
  kind: z.literal('watch'), ticketId: z.literal(ticketId), intervalHours: z.literal(intervalHours),
  limitGrosz: z.int().min(0).max(10_000_000),
});

export type WatchStatus = {
  watchId: string; ticketId: 'SF-204'; intervalHours: 24; limitGrosz: number;
  status: 'watching' | 'available'; nextCheckAt: string; lastCheckAt?: string; checks: number; simulated: true;
};

// Only the isolated in-memory presentation registry is eligible. The foreign
// key purges the schedule on reset and a profile switch revokes the old grant.
export function createWatchService(registry: Registry, clock = Date.now) {
  const { db } = registry;
  if (db.location() !== null) throw new Error('Czuwanie wymaga oddzielnej bazy pokazu w pamięci.');
  db.exec(`
    CREATE TABLE IF NOT EXISTS show_watches (
      space TEXT PRIMARY KEY REFERENCES spaces(id) ON DELETE CASCADE,
      person TEXT NOT NULL, watchId TEXT NOT NULL UNIQUE,
      limitGrosz INTEGER NOT NULL CHECK(limitGrosz BETWEEN 0 AND 10000000),
      nextCheck INTEGER NOT NULL, lastCheck INTEGER, checks INTEGER NOT NULL DEFAULT 0,
      available INTEGER NOT NULL DEFAULT 0 CHECK(available IN (0,1))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS show_watches_next ON show_watches(nextCheck);
    CREATE TRIGGER IF NOT EXISTS show_watch_logout AFTER UPDATE OF digest ON spaces
    WHEN OLD.digest <> NEW.digest
    BEGIN DELETE FROM show_watches WHERE space = OLD.id; END;
  `);
  let interval: NodeJS.Timeout | undefined;
  let stopped = false;

  function status(actor: Session): WatchStatus | undefined {
    registry.assertCurrent(actor);
    const row = db.prepare(`SELECT watchId, limitGrosz, nextCheck, lastCheck, checks, available
      FROM show_watches WHERE space=? AND person=?`).get(actor.space, actor.user);
    if (!row) return;
    return {
      watchId: String(row.watchId), ticketId, intervalHours, limitGrosz: Number(row.limitGrosz),
      status: row.available === 1 ? 'available' : 'watching', simulated: true, checks: Number(row.checks),
      nextCheckAt: new Date(Number(row.nextCheck)).toISOString(),
      ...(row.lastCheck === null ? {} : { lastCheckAt: new Date(Number(row.lastCheck)).toISOString() }),
    };
  }

  function verify(actor: Session, body: unknown) {
    const input = asInput(watchTerms, body);
    if (stopped) throw new ClientError(409, 'Pokaz został zakończony. Uruchom go ponownie.');
    if (status(actor)) throw new ClientError(409, 'Czuwanie dla tej wejściówki jest już włączone.');
    // Both checks come from the server. An arbitrary denial or failed network
    // request alone is not evidence that the demonstrated resale was rejected.
    const rejection = db.prepare(`
      SELECT e.id, e.action, e.decision, e.reason,
        EXISTS(SELECT 1 FROM json_each(c.details)
          WHERE value->>'source'='policy' AND value->>'status'='block') AS resale,
        EXISTS(SELECT 1 FROM json_each(c.details)
          WHERE value->>'source'='policy' AND value->>'status'='warn' AND value->>'value'='80 EUR / 0 zł') AS quote
      FROM events e LEFT JOIN checks c ON c.event_id=e.id
      WHERE e.space=? AND e.person=? ORDER BY e.rowid DESC LIMIT 1
    `).get(actor.space, actor.user);
    const offer = listings().find(o => o.id === 'suspect' && o.ticketId === ticketId);
    const ticket = registry.ticket(actor.space, ticketId);
    if (rejection?.action !== 'verify' || rejection.decision !== 'deny' || rejection.reason !== 'UNVERIFIED_SELLER' ||
        rejection.resale !== 1 || rejection.quote !== 1 || !offer || !ticket || !signedByIssuer(offer) ||
        !registryChecks(offer, ticket).some(c => c.source === 'registry' && c.status === 'block')) {
      throw new ClientError(409, 'Najpierw sprawdź ofertę z nagrania dla wejściówki SF-204.');
    }
    // Bind approval to the actual rejection, session, limit and registry state.
    // No holder, message, token or clock value appears in the proposed terms.
    const proof = createHash('sha256').update(JSON.stringify([
      rejection.id, actor.digest, input.ticketId, input.limitGrosz, input.intervalHours, ticket,
    ])).digest('hex');
    return {
      proof, title: offer.event + ' · SF-204 co 24 godziny do ' + money(input.limitGrosz),
      totalGrosz: 0 as const, method: null,
    };
  }

  function unarm() {
    if (interval) clearInterval(interval);
    interval = undefined;
  }

  function runDue() {
    if (stopped || !db.isOpen) { unarm(); return 0; }
    const now = clock();
    const due = db.prepare('SELECT space, limitGrosz FROM show_watches WHERE nextCheck<=?').all(now);
    if (!due.length && !db.prepare('SELECT 1 FROM show_watches LIMIT 1').get()) unarm();
    for (const row of due) {
      const space = String(row.space);
      const current = registry.ticket(space, ticketId);
      // Reinstating a screenshot or changing its holder cannot turn a private
      // resale into an official invitation. A different ticket does not count.
      const available = listings().some(o => o.ticketId === ticketId && o.channel === 'market' &&
        o.priceGrosz <= Number(row.limitGrosz) && signedByIssuer(o) &&
        !registryChecks(o, current).some(c => c.status === 'block'));
      // One observation after sleep, never a burst of invented missed checks.
      db.prepare(`UPDATE show_watches SET checks=checks+1, available=?, lastCheck=?, nextCheck=?
        WHERE space=? AND nextCheck<=?`).run(Number(available), now, now + day, space, now);
    }
    return due.length;
  }

  function arm() {
    if (interval || stopped || !db.isOpen || !db.prepare('SELECT 1 FROM show_watches LIMIT 1').get()) return;
    interval = setInterval(runDue, 60_000);
    interval.unref();
  }

  // Called by showFinish only after consuming an exact, single-use consent.
  // The insertion participates in that transaction. Arm only after commit.
  function save(actor: Session, body: unknown, watchId: string): WatchStatus {
    const input = asInput(watchTerms, body);
    asInput(z.uuid(), watchId);
    verify(actor, input);
    const inserted = db.prepare(`INSERT INTO show_watches(space,person,watchId,limitGrosz,nextCheck)
      VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING`).run(actor.space, actor.user, watchId, input.limitGrosz, clock() + day);
    if (!inserted.changes) throw new ClientError(409, 'Czuwanie zostało już zapisane.');
    if (db.isTransaction) queueMicrotask(arm);
    else arm();
    return status(actor)!;
  }

  function stop() {
    stopped = true;
    unarm();
  }
  return { verify, save, runDue, status, stop };
}
