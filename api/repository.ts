import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { DatabaseSync, type SQLOutputValue } from 'node:sqlite';
import { giftPlanSchema, giftUseSchema } from './gifts.ts';
import type { Check, Deal, Evidence, GiftPlan, GiftUse, Item, Offer, Product, Receipt, Snapshot } from '../shared/shop.ts';
import type { WalletEntry } from '../shared/wallet.ts';
import { isRecipient, recipientNames, type Recipient } from '../shared/recipients.ts';
import { catalog, initialPrices } from './catalog.ts';
import { catalogStats, catalogStores, market, PriceBook } from './market.ts';
import { ClientError, type User } from './contracts.ts';
import { initialTickets, listings, type Registration } from './tickets.ts';
import { giftEdition, initialGifts, migrateGiftCards } from './wallet.ts';

export type Session = { space: string; user: User; digest: string };
export type Entry = Item & { owner: Recipient };
export type Outcome = Pick<Evidence, 'action' | 'decision' | 'reason' | 'writes' | 'checks'>;
export type Visibility = (viewer: User, item: Entry) => boolean;
export const isOwner: Visibility = (viewer, item) => item.owner === viewer;
const sessionHash = (token: string) => createHash('sha256').update(token).digest('hex');
const publicSources = new Map(market.flatMap(p => p.offers.map(o => [o.url, o.store] as const)));
type StoredDeal = Pick<Deal, 'dealId' | 'merchant' | 'baseGrosz' | 'shippingGrosz' | 'deliveryDays' | 'version'> & { productId: string };

function approvedPlan(input: GiftPlan, card: Entry, recipient: Recipient) {
  const plan = giftPlanSchema.safeParse(input).data;
  if (!plan || plan.recipient !== recipient || plan.itemId !== card.id ||
      plan.valueGrosz !== card.valueGrosz || plan.merchant !== card.merchant) {
    throw new ClientError(409, 'Oferta nie pasuje do tej karty. Sprawdź prezent ponownie.');
  }
  return plan;
}

function entry(row: Record<string, SQLOutputValue>): Entry {
  const { merchant, giftPlan, ...item } = row;
  return {
    ...item, ...(typeof merchant === 'string' ? { merchant } : {}),
    ...(typeof giftPlan === 'string' ? { giftPlan: giftPlanSchema.parse(JSON.parse(giftPlan)) } : {}),
  } as Entry;
}

export class Registry {
  readonly db: DatabaseSync;
  readonly prices = new PriceBook();

  constructor(location: string) {
    this.db = new DatabaseSync(location, { enableForeignKeyConstraints: true });
    this.db.exec(`
      PRAGMA busy_timeout = 3000;
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS spaces (
        id TEXT PRIMARY KEY, digest TEXT NOT NULL UNIQUE,
        viewer TEXT NOT NULL CHECK(viewer IN ('max', 'ola')),
        revision INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS wallets (
        space TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
        person TEXT NOT NULL, balance INTEGER NOT NULL CHECK(balance >= 0),
        PRIMARY KEY (space, person)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS items (
        space TEXT NOT NULL, id TEXT NOT NULL, owner TEXT NOT NULL,
        kind TEXT NOT NULL CHECK(kind IN ('order','gift')), title TEXT NOT NULL,
        valueGrosz INTEGER NOT NULL CHECK(valueGrosz > 0),
        version INTEGER NOT NULL CHECK(version > 0), PRIMARY KEY (space, id),
        FOREIGN KEY (space, owner) REFERENCES wallets(space, person) ON DELETE CASCADE
      ) STRICT;
      CREATE TABLE IF NOT EXISTS deals (
        space TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
        dealId TEXT NOT NULL, productId TEXT NOT NULL, merchant TEXT NOT NULL,
        baseGrosz INTEGER NOT NULL CHECK(baseGrosz > 0), shippingGrosz INTEGER NOT NULL CHECK(shippingGrosz >= 0),
        deliveryDays INTEGER NOT NULL CHECK(deliveryDays > 0), version INTEGER NOT NULL CHECK(version > 0),
        PRIMARY KEY (space, dealId)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS tickets (
        space TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
        id TEXT NOT NULL, holder TEXT NOT NULL, version INTEGER NOT NULL CHECK(version > 0),
        active INTEGER NOT NULL CHECK(active IN (0,1)), PRIMARY KEY (space, id)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS endorsements (
        space TEXT NOT NULL, person TEXT NOT NULL, offer TEXT NOT NULL, version INTEGER NOT NULL, ticketId TEXT NOT NULL,
        PRIMARY KEY (space, person, offer),
        FOREIGN KEY (space, ticketId) REFERENCES tickets(space, id) ON DELETE CASCADE,
        FOREIGN KEY (space, person) REFERENCES wallets(space, person) ON DELETE CASCADE
      ) STRICT;
      CREATE TRIGGER IF NOT EXISTS expire_verification AFTER UPDATE OF holder,version,active ON tickets
      BEGIN
        DELETE FROM endorsements WHERE space=OLD.space AND ticketId=OLD.id;
      END;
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
      CREATE TABLE IF NOT EXISTS wallet_entries (
        space TEXT NOT NULL, person TEXT NOT NULL, requestId TEXT NOT NULL,
        eventId TEXT NOT NULL UNIQUE REFERENCES events(id) ON DELETE CASCADE,
        title TEXT NOT NULL, amountGrosz INTEGER NOT NULL CHECK(amountGrosz > 0),
        balanceGrosz INTEGER NOT NULL CHECK(balanceGrosz >= 0),
        method TEXT NOT NULL CHECK(method IN ('blik','visa','mastercard','gift')),
        itemId TEXT, giftHash TEXT,
        CHECK ((method='gift' AND itemId IS NOT NULL AND giftHash IS NOT NULL)
          OR (method!='gift' AND itemId IS NULL AND giftHash IS NULL)),
        PRIMARY KEY (space,requestId), UNIQUE (space,giftHash),
        FOREIGN KEY (space,person) REFERENCES wallets(space,person) ON DELETE CASCADE
      ) STRICT;
      CREATE INDEX IF NOT EXISTS wallet_entry_owner ON wallet_entries(space,person);
    `);
    // Older orders have no historical payment details. Keep them intact without inventing receipts.
    this.transaction(() => {
      if (!this.db.prepare("SELECT 1 FROM pragma_table_info('items') WHERE name='receipt'").get()) {
        this.db.exec(`ALTER TABLE items ADD COLUMN receipt TEXT CHECK (
          receipt IS NULL OR (kind='order' AND json_valid(receipt)
            AND json_extract(receipt, '$.orderId') IS id
            AND json_extract(receipt, '$.totalGrosz') IS valueGrosz
            AND json_extract(receipt, '$.simulated') IS 1)
        )`);
      }
      if (!this.db.prepare("SELECT 1 FROM pragma_table_info('items') WHERE name='merchant'").get()) {
        this.db.exec('ALTER TABLE items ADD COLUMN merchant TEXT');
        // Existing proposals predate the store restriction and the explicit payment method.
        this.db.exec('DELETE FROM pending');
      }
      if (!this.db.prepare("SELECT 1 FROM pragma_table_info('wallet_entries') WHERE name='merchant'").get()) {
        this.db.exec('ALTER TABLE wallet_entries ADD COLUMN merchant TEXT');
      }
      if (!this.db.prepare("SELECT 1 FROM pragma_table_info('items') WHERE name='giftPlan'").get()) {
        this.db.exec(`ALTER TABLE items ADD COLUMN giftPlan TEXT CHECK (
          giftPlan IS NULL OR (kind='gift' AND json_valid(giftPlan)
            AND json_extract(giftPlan, '$.itemId') IS id
            AND json_extract(giftPlan, '$.recipient') IS owner
            AND json_extract(giftPlan, '$.valueGrosz') IS valueGrosz
            AND json_extract(giftPlan, '$.simulated') IS 1)
        )`);
      }
      // Existing spaces gain empty recipient wallets without changing any cards or sessions.
      const ensure = this.db.prepare('INSERT OR IGNORE INTO wallets(space,person,balance) SELECT id,?,0 FROM spaces');
      for (const id of Object.keys(recipientNames)) ensure.run(id);
      migrateGiftCards(this.db);
      // Upgrade only the old shortcut listings. Keep past orders and item ownership intact.
      const spaces = this.db.prepare("SELECT DISTINCT space FROM deals WHERE dealId = 'headphones-1'").all();
      for (const { space } of spaces) {
        this.db.prepare('DELETE FROM pending WHERE space = ?').run(space!);
        this.db.prepare('DELETE FROM deals WHERE space = ?').run(space!);
        this.seedShortcuts(String(space));
      }
    });
  }

  private seedShortcuts(space: string) {
    const deal = this.db.prepare('INSERT INTO deals VALUES(?,?,?,?,?,?,?,1)');
    for (const d of initialPrices) deal.run(space, d.dealId, d.productId, d.merchant, d.baseGrosz, d.shippingGrosz, d.deliveryDays);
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
      const space = randomUUID();
      const session: Session = { space, user: 'max', digest: sessionHash(token) };
      this.db.prepare('INSERT INTO spaces(id,digest,viewer,created,giftEdition) VALUES(?,?,?,?,?)')
        .run(space, session.digest, session.user, Date.now(), giftEdition);
      // Keep only the owner keys required by historical foreign keys.
      const owner = this.db.prepare('INSERT INTO wallets VALUES(?,?,0)');
      for (const id of Object.keys(recipientNames)) owner.run(space, id);
      const gift = this.db.prepare(`INSERT INTO items(space,id,owner,kind,title,merchant,valueGrosz,version)
        VALUES(?,?,'max','gift',?,?,?,1)`);
      for (const { id, merchant, valueGrosz } of initialGifts) gift.run(space, id, merchant, merchant, valueGrosz);
      this.seedShortcuts(space);
      const ticket = this.db.prepare('INSERT INTO tickets VALUES(?,?,?,?,?)');
      for (const t of initialTickets) ticket.run(space, t.id, t.holder, t.version, t.active);
      return { session, token };
    });
  }

  find(token: string | undefined): Session | undefined {
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return;
    return this.db.prepare('SELECT id AS space,viewer AS user,digest FROM spaces WHERE digest=?')
      .get(sessionHash(token)) as Session | undefined;
  }

  assertCurrent(session: Session, revision?: number) {
    const row = this.db.prepare('SELECT revision FROM spaces WHERE id=? AND viewer=? AND digest=?')
      .get(session.space, session.user, session.digest);
    if (!row || (revision !== undefined && row.revision !== revision)) {
      throw new ClientError(409, 'Pojawiła się nowsza prośba lub zmieniło się konto. Odśwież widok.');
    }
    return Number(row.revision);
  }

  beginRequest(actor: Session) {
    return this.transaction(() => this.invalidateRequests(actor));
  }

  invalidateRequests(actor: Session) {
    if (!this.db.isTransaction) throw new Error('Transaction required');
    this.assertCurrent(actor);
    this.clearProposal(actor);
    const row = this.db.prepare('UPDATE spaces SET revision=revision+1 WHERE id=? RETURNING revision').get(actor.space);
    return Number(row!.revision);
  }

  switchTo(session: Session, user: User) {
    return this.transaction(() => {
      this.assertCurrent(session);
      const token = randomBytes(32).toString('hex');
      const digest = sessionHash(token);
      this.clearProposal(session);
      this.db.prepare('UPDATE spaces SET viewer=?,digest=? WHERE id=?').run(user, digest, session.space);
      return { session: { ...session, user, digest }, token };
    });
  }

  products(space: string) {
    const rows = this.db.prepare(`SELECT productId,dealId,merchant,baseGrosz,shippingGrosz,deliveryDays,version
      FROM deals WHERE space=? ORDER BY rowid`).all(space);
    return catalog(rows as StoredDeal[]);
  }

  reprice(space: string, dealId: string, version: number) {
    const edit = this.db.prepare(`UPDATE deals SET baseGrosz=baseGrosz+4000,version=version+1
      WHERE space=? AND dealId=? AND version=?`).run(space, dealId, version);
    if (edit.changes !== 1) throw new ClientError(409, 'Sklep już zmienił cenę. Poproś o aktualne porównanie.');
  }

  ticket(space: string, id: string) {
    return this.db.prepare('SELECT holder,version,active FROM tickets WHERE space=? AND id=?')
      .get(space, id) as Registration | undefined;
  }

  endorse(actor: Session, offer: Offer) {
    return Number(this.db.prepare(`INSERT INTO endorsements VALUES(?,?,?,?,?)
      ON CONFLICT(space,person,offer) DO UPDATE SET version=excluded.version
      WHERE version<>excluded.version`).run(actor.space, actor.user, offer.id, offer.version, offer.ticketId).changes);
  }

  item(space: string, id: string) {
    const row = this.db.prepare('SELECT id,owner,kind,title,valueGrosz,version,merchant,giftPlan FROM items WHERE space=? AND id=?')
      .get(space, id);
    return row && entry(row);
  }

  // Parallel read-only searches depend on ownership and credit, not on
  // whether somebody has opened an unrelated offer in another tab.
  giftRevision(actor: Session) {
    return JSON.stringify(this.db.prepare(`SELECT id,version,valueGrosz FROM items
      WHERE space=? AND owner=? AND kind='gift' ORDER BY id`).all(actor.space, actor.user));
  }

  snapshot(session: Session, visible: Visibility = isOwner): Snapshot {
    this.assertCurrent(session);
    const { user, space } = session;
    const entries = this.db.prepare(`SELECT id,owner,kind,title,valueGrosz,version,merchant,giftPlan
      FROM items WHERE space=? ORDER BY rowid`).all(space).map(entry);
    const items = entries.filter(t => visible(user, t)).map(({ owner, giftPlan, ...item }) =>
      owner === user && giftPlan ? { ...item, giftPlan } : item);
    const rows = this.db.prepare(`SELECT e.id,e.time,e.action,e.decision,e.reason,e.writes,c.details
      FROM events e LEFT JOIN checks c ON e.id=c.event_id
      WHERE e.space=? AND e.person=? AND e.action!='topup' ORDER BY e.rowid DESC LIMIT 20`).all(space, user);
    const events = rows.map(({ details, ...event }) => ({
      ...event, ...(typeof details === 'string' ? {
        checks: (JSON.parse(details) as Check[]).filter(check => !/^Saldo\b/i.test(check.label)),
      } : {}),
    })) as Evidence[];
    const approvedOfferIds = this.db.prepare('SELECT offer FROM endorsements WHERE space=? AND person=? ORDER BY offer')
      .all(space, user).map(row => String(row.offer));
    const receipts = this.db.prepare(`SELECT json_remove(receipt,'$.balanceGrosz') AS receipt FROM items
      WHERE space=? AND owner=? AND kind='order' AND receipt IS NOT NULL
        AND json_extract(receipt,'$.method') IN ('blik','visa','mastercard','gift') ORDER BY rowid DESC`)
      .all(space, user).map(row => JSON.parse(String(row.receipt)) as Receipt);
    // History stays with the person who activated the card, including after transfer or use.
    const records = this.db.prepare(`SELECT e.id,e.time,w.title,w.merchant,w.amountGrosz,w.itemId
      FROM wallet_entries w JOIN events e ON e.id=w.eventId AND e.space=w.space AND e.person=w.person
      WHERE w.space=? AND w.person=? AND w.method='gift' AND w.merchant IS NOT NULL ORDER BY w.rowid DESC`)
      .all(space, user) as Omit<WalletEntry, 'kind' | 'simulated' | 'method'>[];
    const walletHistory = records.map((entry): WalletEntry => ({
      ...entry, kind: 'redeem', simulated: true, method: 'gift',
    }));
    return {
      wallet: { user, items }, catalogStats, catalogStores,
      products: this.products(space), offers: listings(), approvedOfferIds, events, receipts, walletHistory,
    };
  }

  clearProposal(actor: Session) {
    this.db.prepare('DELETE FROM pending WHERE space=? AND digest=?').run(actor.space, actor.digest);
  }

  stage(actor: Session, id: string, expires: number, operation: object) {
    this.db.prepare('INSERT INTO pending VALUES(?,?,?,?,?)')
      .run(actor.space, id, actor.digest, expires, JSON.stringify(operation));
  }

  pending(actor: Session, id: string, consume: boolean): unknown {
    const row = this.db.prepare(consume
      ? 'DELETE FROM pending WHERE space=? AND digest=? AND id=? RETURNING operation,expires'
      : 'SELECT operation,expires FROM pending WHERE space=? AND digest=? AND id=?')
      .get(actor.space, actor.digest, id);
    if (!row || Number(row.expires) <= Date.now()) return;
    return JSON.parse(String(row.operation));
  }

  spendGift(actor: Session, deal: Pick<Deal, 'merchant' | 'totalGrosz'>, input: GiftUse): GiftUse {
    if (!this.db.isTransaction) throw new Error('Transaction required');
    this.assertCurrent(actor);
    const invalid = () => new ClientError(409, 'Karta lub oferta się zmieniła. Sprawdź szczegóły ponownie.');
    const gift = giftUseSchema.safeParse(input).data;
    if (!gift) throw invalid();
    const card = this.item(actor.space, gift.itemId);
    if (!card || card.kind !== 'gift' || card.owner !== actor.user || !card.merchant ||
        card.merchant !== deal.merchant || card.merchant !== gift.merchant ||
        card.version !== gift.version || card.valueGrosz !== gift.valueGrosz) throw invalid();
    const appliedGrosz = Math.min(card.valueGrosz, deal.totalGrosz);
    const remainingGrosz = card.valueGrosz - appliedGrosz;
    const dueGrosz = deal.totalGrosz - appliedGrosz;
    if (gift.appliedGrosz !== appliedGrosz || gift.remainingGrosz !== remainingGrosz ||
        gift.dueGrosz !== dueGrosz) throw invalid();

    // The existing schema requires positive face values. A fully spent card exists
    // only in the receipt and activation ledger, never in the transferable inventory.
    const where = " WHERE space=? AND id=? AND owner=? AND kind='gift' AND merchant=? AND version=? AND valueGrosz=?";
    const key = [actor.space, card.id, actor.user, card.merchant, card.version, card.valueGrosz];
    const change = remainingGrosz
      ? this.db.prepare('UPDATE items SET valueGrosz=?,version=version+1,giftPlan=NULL' + where).run(remainingGrosz, ...key)
      : this.db.prepare('DELETE FROM items' + where).run(...key);
    if (change.changes !== 1) throw invalid();
    return gift;
  }

  purchase(actor: Session, product: Product, deal: Deal, method: Receipt['method'], gift?: GiftUse): Receipt {
    if (!this.db.isTransaction) throw new Error('Transaction required');
    this.assertCurrent(actor);
    const price = deal.totalGrosz;
    if (!Number.isSafeInteger(price) || price <= 0 ||
        !['blik', 'visa', 'mastercard', 'gift'].includes(method) ||
        (method === 'gift') !== (gift?.dueGrosz === 0)) {
      throw new ClientError(409, 'Sprawdź kwotę i wybierz właściwą metodę płatności.');
    }
    const used = gift ? this.spendGift(actor, deal, gift) : undefined;
    const count = this.db.prepare("SELECT count(*) AS n FROM items WHERE space=? AND kind='order'").get(actor.space);
    const id = 'Z' + String(Number(count!.n) + 1).padStart(3, '0');
    const receipt: Receipt = {
      orderId: id, merchant: deal.merchant, title: product.title, totalGrosz: price,
      ...(deal.coupon ? { coupon: deal.coupon } : {}),
      ...(deal.url && publicSources.get(deal.url) === deal.merchant &&
        product.deals.some(d => d.dealId === deal.dealId && d.url === deal.url) ? { url: deal.url } : {}),
      paidAt: new Date().toISOString(), method, simulated: true, ...(used ? { gift: used } : {}),
    };
    this.db.prepare(`INSERT INTO items(space,id,owner,kind,title,merchant,valueGrosz,version,receipt)
      VALUES(?,?,?,'order',?,?,?,1,?)`)
      .run(actor.space, id, actor.user, product.title + ' · ' + deal.merchant, deal.merchant, price, JSON.stringify(receipt));
    return receipt;
  }

  canReceive(actor: Session, recipient: unknown): recipient is Recipient {
    return isRecipient(recipient) && recipient !== actor.user &&
      !!this.db.prepare('SELECT 1 FROM wallets WHERE space=? AND person=?').get(actor.space, recipient);
  }

  transfer(actor: Session, gift: Entry, recipient: Recipient, giftPlan?: GiftPlan) {
    if (!this.db.isTransaction) throw new Error('Transaction required');
    this.assertCurrent(actor);
    if (!this.canReceive(actor, recipient) || !gift.merchant) throw new ClientError(409, 'Wybierz kartę i innego odbiorcę.');
    const plan = giftPlan ? JSON.stringify(approvedPlan(giftPlan, gift, recipient)) : null;
    const change = this.db.prepare(`UPDATE items SET owner=?, version=version+1,giftPlan=?
      WHERE space=? AND id=? AND version=? AND owner=? AND kind='gift' AND merchant=? AND valueGrosz=?`)
      .run(recipient, plan, actor.space, gift.id, gift.version, actor.user, gift.merchant, gift.valueGrosz);
    if (change.changes !== 1) throw new Error('Gift changed');
  }

  record(session: Session, outcome: Outcome): Evidence {
    const { action, decision, reason, writes } = outcome;
    const id = randomUUID();
    const time = new Date().toISOString();
    this.db.prepare('INSERT INTO events VALUES(?,?,?,?,?,?,?,?)')
      .run(id, session.space, session.user, time, action, decision, reason, writes);
    if (outcome.checks) this.db.prepare('INSERT INTO checks VALUES(?,?)').run(id, JSON.stringify(outcome.checks));
    return { id, time, ...outcome };
  }

  close() {
    this.db.close();
  }
}
