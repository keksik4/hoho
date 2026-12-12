import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { Evidence, Person, Snapshot, Ticket } from '../shared/contract.ts';
import { catalog, eventName, mainTicket, totalPrice } from './catalog.ts';
import { ClientError, type User } from './contracts.ts';

export type Session = { space: string; user: User; digest: string };
export type Entry = Ticket & { owner: Person };
export type Outcome = Pick<Evidence, 'action' | 'decision' | 'reason' | 'writes' | 'checks'>;
export type Visibility = (viewer: User, ticket: Entry) => boolean;
export const isOwner: Visibility = (viewer, ticket) => ticket.owner === viewer;
const sessionHash = (token: string) => createHash('sha256').update(token).digest('hex');

// A browser gets its own synthetic festival. No table is shared across workspaces by ID alone.
export class Registry {
  readonly db: DatabaseSync;

  constructor(location: string) {
    this.db = new DatabaseSync(location, { enableForeignKeyConstraints: true });
    this.db.exec(`
      PRAGMA busy_timeout = 3000;
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS spaces (
        id TEXT PRIMARY KEY, digest TEXT NOT NULL UNIQUE,
        viewer TEXT NOT NULL CHECK(viewer IN ('max', 'ola')),
        price INTEGER NOT NULL CHECK(price > 0),
        created INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS wallets (
        space TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
        person TEXT NOT NULL, balance INTEGER NOT NULL CHECK(balance >= 0),
        PRIMARY KEY (space, person)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS tickets (
        space TEXT NOT NULL, id TEXT NOT NULL, event TEXT NOT NULL, sector TEXT NOT NULL,
        owner TEXT NOT NULL, version INTEGER NOT NULL CHECK(version > 0),
        PRIMARY KEY (space, id),
        FOREIGN KEY (space, owner) REFERENCES wallets(space, person) ON DELETE CASCADE
      ) STRICT;
      CREATE TABLE IF NOT EXISTS pending (
        space TEXT PRIMARY KEY REFERENCES spaces(id) ON DELETE CASCADE,
        id TEXT NOT NULL UNIQUE, digest TEXT NOT NULL, expires INTEGER NOT NULL,
        operation TEXT NOT NULL CHECK(json_valid(operation))
      ) STRICT;
      CREATE TABLE IF NOT EXISTS events (
        id TEXT PRIMARY KEY, space TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
        person TEXT NOT NULL, time TEXT NOT NULL, action TEXT NOT NULL,
        decision TEXT NOT NULL CHECK(decision IN ('allow','deny','review')),
        reason TEXT NOT NULL, writes INTEGER NOT NULL CHECK(writes >= 0)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS checks (
        event_id TEXT PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
        details TEXT NOT NULL CHECK(json_valid(details))
      ) STRICT;
      CREATE INDEX IF NOT EXISTS event_owner ON events(space, person);
    `);
  }

  transaction<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  open(previous?: Session) {
    return this.transaction(() => {
      if (previous) {
        this.assertCurrent(previous);
        this.db.prepare('DELETE FROM spaces WHERE id=?').run(previous.space);
      }
      const token = randomBytes(32).toString('hex');
      const session: Session = { space: randomUUID(), user: 'max', digest: sessionHash(token) };
      this.db.prepare('INSERT INTO spaces VALUES(?,?,?,?,?)')
        .run(session.space, session.digest, session.user, totalPrice, Date.now());
      const wallet = this.db.prepare('INSERT INTO wallets VALUES(?,?,?)');
      wallet.run(session.space, 'max', 60000);
      wallet.run(session.space, 'ola', 0);
      wallet.run(session.space, 'leo', 0);
      const ticket = this.db.prepare('INSERT INTO tickets VALUES(?,?,?,?,?,1)');
      ticket.run(session.space, 'T100', eventName, 'B', 'max');
      ticket.run(session.space, mainTicket, eventName, 'A', 'leo');
      return { session, token };
    });
  }

  find(token: string | undefined): Session | undefined {
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return;
    return this.db.prepare('SELECT id AS space,viewer AS user,digest FROM spaces WHERE digest=?')
      .get(sessionHash(token)) as Session | undefined;
  }

  assertCurrent(session: Session) {
    if (!this.db.prepare('SELECT 1 FROM spaces WHERE id=? AND viewer=? AND digest=?')
      .get(session.space, session.user, session.digest)) {
      throw new ClientError(409, 'Sesja się zmieniła. Odśwież widok i spróbuj ponownie.');
    }
  }

  switchTo(session: Session, user: User) {
    return this.transaction(() => {
      this.assertCurrent(session);
      const token = randomBytes(32).toString('hex');
      const digest = sessionHash(token);
      this.clearProposal(session);
      this.db.prepare('UPDATE spaces SET viewer=?,digest=? WHERE id=?')
        .run(user, digest, session.space);
      return { session: { ...session, user, digest }, token };
    });
  }

  price(space: string) {
    const row = this.db.prepare('SELECT price FROM spaces WHERE id=?').get(space);
    if (!row) throw new Error('Missing festival');
    return Number(row.price);
  }

  ticket(space: string, id: string) {
    return this.db.prepare('SELECT id,event,sector,owner,version FROM tickets WHERE space=? AND id=?')
      .get(space, id) as Entry | undefined;
  }

  snapshot(session: Session, visible: Visibility = isOwner): Snapshot {
    this.assertCurrent(session);
    const { user, space } = session;
    const entries = this.db.prepare('SELECT id,event,sector,owner,version FROM tickets WHERE space=? ORDER BY id')
      .all(space) as Entry[];
    const tickets = entries.filter(t => visible(user, t)).map(({ id, event, sector, version }) =>
      ({ id, event, sector, version }));
    const rows = this.db.prepare(`SELECT e.id,e.time,e.action,e.decision,e.reason,e.writes,c.details
      FROM events e LEFT JOIN checks c ON e.id=c.event_id
      WHERE e.space=? AND e.person=? ORDER BY e.rowid DESC LIMIT 20`).all(space, user);
    const events = rows.map(({ details, ...event }) => ({
      ...event, ...(typeof details === 'string' ? { checks: JSON.parse(details) } : {}),
    })) as Evidence[];
    return {
      wallet: { user, balanceGrosz: this.balance(space, user), tickets },
      offers: catalog(this.price(space)),
      events,
    };
  }

  balance(space: string, person: Person) {
    const row = this.db.prepare('SELECT balance FROM wallets WHERE space=? AND person=?').get(space, person);
    if (!row) throw new Error('Missing wallet');
    return Number(row.balance);
  }

  clearProposal(actor: Session) {
    this.db.prepare('DELETE FROM pending WHERE space=? AND digest=?').run(actor.space, actor.digest);
  }

  stage(actor: Session, id: string, expires: number, operation: object) {
    this.db.prepare('INSERT INTO pending(space,id,digest,expires,operation) VALUES(?,?,?,?,?)')
      .run(actor.space, id, actor.digest, expires, JSON.stringify(operation));
  }

  take(actor: Session, id: string): unknown {
    const pending = this.db.prepare(`DELETE FROM pending WHERE space=? AND digest=? AND id=?
      RETURNING operation,expires`).get(actor.space, actor.digest, id);
    if (!pending || Number(pending.expires) <= Date.now()) return;
    return JSON.parse(String(pending.operation));
  }

  // All business writes and the audit event must commit together.
  move(space: string, ticket: Entry, recipient: Person, priceGrosz?: number): number {
    if (!this.db.isTransaction) throw new Error('Transaction required');
    if (priceGrosz !== undefined) {
      const debit = this.db.prepare(`UPDATE wallets SET balance=balance-?
        WHERE space=? AND person=? AND balance>=?`).run(priceGrosz, space, recipient, priceGrosz);
      const credit = this.db.prepare('UPDATE wallets SET balance=balance+? WHERE space=? AND person=?')
        .run(priceGrosz, space, ticket.owner);
      if (debit.changes !== 1 || credit.changes !== 1) throw new Error('Wallet changed');
    }
    const change = this.db.prepare(`UPDATE tickets SET owner=?, version=version+1
      WHERE space=? AND id=? AND version=? AND owner=?`).run(recipient, space, ticket.id, ticket.version, ticket.owner);
    if (change.changes !== 1) throw new Error('Ticket changed');
    return priceGrosz === undefined ? 1 : 3;
  }

  record(session: Session, outcome: Outcome): Evidence {
    const { action, decision, reason, writes } = outcome;
    const id = randomUUID();
    const time = new Date().toISOString();
    this.db.prepare('INSERT INTO events VALUES(?,?,?,?,?,?,?,?)')
      .run(id, session.space, session.user, time, action, decision, reason, writes);
    if (outcome.checks) {
      this.db.prepare('INSERT INTO checks VALUES(?,?)').run(id, JSON.stringify(outcome.checks));
    }
    return { id, time, ...outcome };
  }

  close() {
    this.db.close();
  }
}
