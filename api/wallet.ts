import { hash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import type { Snapshot } from '../shared/shop.ts';
import { giftExamples, type WalletAction } from '../shared/wallet.ts';
import { check, money } from './checks.ts';
import { ClientError, user } from './contracts.ts';
import type { Registry, Session } from './repository.ts';

const action = z.strictObject({
  requestId: z.uuid().toLowerCase(), confirmed: z.literal(true), user,
  kind: z.literal('redeem'), code: z.string().trim().max(40).toUpperCase(),
}) satisfies z.ZodType<WalletAction>;

export const giftEdition = 2;
const addedGifts = [
  { id: 'G080', merchant: 'IKEA', valueGrosz: 8_000 },
  { id: 'G030', merchant: 'Decathlon', valueGrosz: 3_000 },
  { id: 'G040', merchant: 'Sportano', valueGrosz: 4_000 },
] as const;
export const initialGifts = [
  { id: 'G200', merchant: 'Media Expert', valueGrosz: 20_000 },
  { id: 'G050', merchant: 'Empik', valueGrosz: 5_000 },
  ...addedGifts,
] as const;

// A renamed sample and its historical code represent one entitlement. Never issue an old code.
const oldCodes = new Map([['TECH-5M2V', 'KINO-5M2V'], ['DOM-7K4P', 'CZYTAJ-7K4P']]);
const samples = giftExamples.map(gift => {
  const legacy = oldCodes.get(gift.code);
  return { ...gift, legacy, digest: hash('sha256', gift.code), previous: legacy ? hash('sha256', legacy) : null };
});

export function migrateGiftCards(db: DatabaseSync) {
  // The marker belongs to a space, independently of its active profile. A missing
  // item may already have been spent. Don't recreate it on a later restart.
  if (!db.prepare("SELECT 1 FROM pragma_table_info('spaces') WHERE name='giftEdition'").get()) {
    db.exec('ALTER TABLE spaces ADD COLUMN giftEdition INTEGER NOT NULL DEFAULT 1');
  }
  const add = db.prepare(`INSERT INTO items(space,id,owner,kind,title,merchant,valueGrosz,version)
    SELECT s.id,?,'max','gift',?,?,?,1 FROM spaces s
    WHERE s.giftEdition < ?
      AND NOT EXISTS (SELECT 1 FROM items i WHERE i.space=s.id AND (i.id=? OR json_extract(i.receipt,'$.gift.itemId')=?))
      AND NOT EXISTS (SELECT 1 FROM wallet_entries w WHERE w.space=s.id AND w.itemId=?)`);
  for (const { id, merchant, valueGrosz } of addedGifts) {
    add.run(id, merchant, merchant, valueGrosz, giftEdition, id, id, id);
  }
  db.prepare('UPDATE spaces SET giftEdition=? WHERE giftEdition < ?').run(giftEdition, giftEdition);
  const seed = db.prepare("UPDATE items SET title=?,merchant=? WHERE kind='gift' AND id=? AND merchant IS NULL");
  for (const { id, merchant } of initialGifts) seed.run(merchant, merchant, id);
  const rename = db.prepare("UPDATE wallet_entries SET title=?,merchant=? WHERE method='gift' AND giftHash IN (?,?) AND merchant IS NULL");
  for (const { title, merchant, digest, previous } of samples) rename.run(title, merchant, digest, previous);
  // Match by space and item ID, even if the card has changed hands since activation.
  db.exec(`UPDATE items AS i SET title=w.title,merchant=w.merchant FROM wallet_entries AS w
    WHERE i.kind='gift' AND i.merchant IS NULL AND i.space=w.space AND i.id=w.itemId
      AND w.method='gift' AND w.merchant IS NOT NULL`);
}

export function updateWallet(
  registry: Registry, actor: Session, body: unknown, snapshot: (actor: Session) => Snapshot,
): Snapshot {
  const parsed = action.safeParse(body);
  if (!parsed.success) throw new ClientError(400, 'Sprawdź dane i potwierdź aktywację karty.');
  const input = parsed.data;
  if (input.user !== actor.user) throw new ClientError(409, 'Konto się zmieniło. Otwórz ponownie portfel.');
  const gift = samples.find(item => item.code === input.code || item.legacy === input.code);
  if (!gift) throw new ClientError(400, 'Nie rozpoznano karty. Sprawdź kod lub wybierz go z listy.');
  const { title, merchant, valueGrosz, digest, previous } = gift;
  const { db } = registry;
  return registry.transaction(() => {
    registry.assertCurrent(actor);
    // Aliases are valid only for a replay of a historical activation.
    if (input.code === gift.legacy &&
        !db.prepare('SELECT 1 FROM wallet_entries WHERE space=? AND giftHash=?').get(actor.space, previous)) {
      throw new ClientError(400, 'Nie rozpoznano karty. Wybierz kod z listy.');
    }
    const replay = db.prepare(`SELECT person,method,amountGrosz,giftHash FROM wallet_entries
      WHERE space=? AND requestId=?`).get(actor.space, input.requestId);
    if (replay) {
      if (replay.person !== actor.user || replay.method !== 'gift' || replay.amountGrosz !== valueGrosz ||
          (replay.giftHash !== digest && replay.giftHash !== previous)) {
        throw new ClientError(409, 'Ta operacja ma już inne potwierdzenie. Sprawdź historię portfela.');
      }
      return snapshot(actor);
    }
    if (db.prepare('SELECT 1 FROM wallet_entries WHERE space=? AND giftHash IN (?,?)').get(actor.space, digest, previous)) {
      throw new ClientError(409, 'Kartę już aktywowano. Wybierz inny kod.');
    }

    // Exhausted gifts leave items. Their IDs stay reserved by the activation ledger.
    const last = db.prepare(`SELECT max(CAST(substr(id,2) AS INTEGER)) AS number FROM (
      SELECT id FROM items WHERE space=? AND kind='gift'
      UNION ALL SELECT itemId FROM wallet_entries WHERE space=? AND method='gift'
    )`).get(actor.space, actor.space);
    const itemId = 'G' + String(Math.max(200, Number(last?.number ?? 0)) + 1).padStart(3, '0');
    db.prepare(`INSERT INTO items(space,id,owner,kind,title,merchant,valueGrosz,version) VALUES(?,?,?,'gift',?,?,?,1)`)
      .run(actor.space, itemId, actor.user, title, merchant, valueGrosz);
    registry.invalidateRequests(actor);
    const event = registry.record(actor, {
      action: input.kind, reason: 'GIFT_REDEEMED', decision: 'allow', writes: 1,
      checks: [
        check('policy', 'Potwierdzenie', 'Symulacja', 'pass'),
        check('registry', 'Sklep', merchant, 'pass'),
        check('registry', 'Wartość karty', money(valueGrosz), 'pass'),
      ],
    });
    // The old database requires a non-null placeholder in this retired column.
    db.prepare(`INSERT INTO wallet_entries(space,person,requestId,eventId,title,merchant,amountGrosz,balanceGrosz,method,itemId,giftHash)
      VALUES(?,?,?,?,?,?,?,0,'gift',?,?)`)
      .run(actor.space, actor.user, input.requestId, event.id, title, merchant, valueGrosz, itemId, digest);
    return snapshot(actor);
  });
}
