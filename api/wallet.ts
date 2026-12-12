import { hash } from 'node:crypto';
import { z } from 'zod';
import type { Snapshot } from '../shared/shop.ts';
import { giftExamples, topUpMethods, type WalletAction } from '../shared/wallet.ts';
import { check, money } from './checks.ts';
import { ClientError, user } from './contracts.ts';
import type { Registry, Session } from './repository.ts';

const balanceLimit = 10_000_000;
const confirmation = { requestId: z.uuid().toLowerCase(), confirmed: z.literal(true), user };
const action = z.discriminatedUnion('kind', [
  z.strictObject({
    ...confirmation, kind: z.literal('topup'), amountGrosz: z.int().min(100).max(1_000_000),
    method: z.enum(topUpMethods),
  }),
  z.strictObject({ ...confirmation, kind: z.literal('redeem'), code: z.string().trim().max(40).toUpperCase() }),
]) satisfies z.ZodType<WalletAction>;

function details(input: WalletAction) {
  if (input.kind === 'topup') {
    return { title: 'Doładowanie portfela', method: input.method, amountGrosz: input.amountGrosz, giftHash: null };
  }
  const gift = giftExamples.find(item => item.code === input.code);
  if (!gift) throw new ClientError(400, 'Nie rozpoznano karty. Użyj jednego z kodów demonstracyjnych.');
  return {
    title: gift.title, method: 'gift' as const, amountGrosz: gift.valueGrosz, giftHash: hash('sha256', gift.code),
  };
}

// Only this explicit wallet action can credit demo funds or activate a public sample card.
// The request ID spans both profiles. Replays return current state without cancelling a later proposal.
export function updateWallet(
  registry: Registry, actor: Session, body: unknown, snapshot: (actor: Session) => Snapshot,
): Snapshot {
  const parsed = action.safeParse(body);
  if (!parsed.success) {
    if (parsed.error.issues.some(issue => issue.path[0] === 'amountGrosz')) {
      throw new ClientError(400, 'Wpisz kwotę od 1 do 10 000 zł z dokładnością do grosza.');
    }
    throw new ClientError(400, 'Sprawdź dane i potwierdź operację w portfelu. Używaj tylko danych demo.');
  }
  const input = parsed.data;
  if (input.user !== actor.user) throw new ClientError(409, 'Konto się zmieniło. Otwórz ponownie portfel.');
  const { title, method, amountGrosz, giftHash } = details(input);
  const { db } = registry;
  return registry.transaction(() => {
    registry.assertCurrent(actor);
    const previous = db.prepare(`SELECT person,method,amountGrosz,giftHash FROM wallet_entries
      WHERE space=? AND requestId=?`).get(actor.space, input.requestId);
    if (previous) {
      if (previous.person !== actor.user || previous.method !== method ||
          previous.amountGrosz !== amountGrosz || previous.giftHash !== giftHash) {
        throw new ClientError(409, 'Ta operacja ma już inne potwierdzenie. Sprawdź historię portfela.');
      }
      return snapshot(actor);
    }

    let itemId: string | null = null;
    if (giftHash !== null) {
      if (db.prepare('SELECT 1 FROM wallet_entries WHERE space=? AND giftHash=?').get(actor.space, giftHash)) {
        throw new ClientError(409, 'Kartę już aktywowano. Wybierz inny kod demonstracyjny.');
      }
      const last = db.prepare(`SELECT max(CAST(substr(id,2) AS INTEGER)) AS number
        FROM items WHERE space=? AND kind='gift'`).get(actor.space);
      itemId = 'G' + String(Number(last?.number ?? 0) + 1).padStart(3, '0');
      db.prepare(`INSERT INTO items(space,id,owner,kind,title,valueGrosz,version) VALUES(?,?,?,'gift',?,?,1)`)
        .run(actor.space, itemId, actor.user, title, amountGrosz);
    } else {
      const credit = db.prepare(`UPDATE wallets SET balance=balance+?
        WHERE space=? AND person=? AND balance<=?`).run(amountGrosz, actor.space, actor.user, balanceLimit - amountGrosz);
      if (!credit.changes) throw new ClientError(409, 'Saldo może wynosić do 100 000 zł. Zmniejsz kwotę doładowania.');
    }
    registry.invalidateRequests(actor);
    const balanceGrosz = registry.balance(actor.space, actor.user);
    const event = registry.record(actor, {
      action: input.kind, reason: itemId ? 'GIFT_REDEEMED' : 'WALLET_TOPPED_UP', decision: 'allow', writes: 1,
      checks: [
        check('policy', 'Potwierdzenie', 'Symulacja', 'pass'),
        check('registry', itemId ? 'Wartość karty' : 'Doładowanie', money(amountGrosz), 'pass'),
        check('registry', 'Saldo portfela', money(balanceGrosz), 'pass'),
      ],
    });
    db.prepare(`INSERT INTO wallet_entries(space,person,requestId,eventId,title,amountGrosz,balanceGrosz,method,itemId,giftHash)
      VALUES(?,?,?,?,?,?,?,?,?,?)`)
      .run(actor.space, actor.user, input.requestId, event.id, title, amountGrosz, balanceGrosz, method, itemId, giftHash);
    return snapshot(actor);
  });
}
