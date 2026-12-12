import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { Analyzer } from '../../api/claude.ts';
import { asInput, confirmation, proposalRef } from '../../api/contracts.ts';
import { Registry, type Session } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import type { Receipt, RequestBody } from '../../shared/shop.ts';

const approve: Analyzer = async ({ intent }) => ({
  action: intent.kind === 'transfer' ? 'transfer' : 'buy', recommendation: 'proceed', concerns: [],
});
const buy: RequestBody = { message: 'Kup lampkę.', intent: { kind: 'buy', productId: 'lamp', limitGrosz: 20_000 } };

function setup(t: TestContext, disk = false) {
  const file = disk ? withFile(t) : ':memory:';
  const db = new Registry(file);
  if (!disk) t.after(() => db.close());
  const actor = db.open().session;
  const service = shop(db, approve);
  async function propose(input = buy) {
    const result = await service.ask(actor, input);
    assert.ok(result.proposal);
    assert.equal(result.receipt, undefined);
    return result.proposal.id;
  }
  return { db, actor, service, propose, file };
}

function withFile(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'encore-receipts-'));
  t.after(() => rmSync(dir, { recursive: true, maxRetries: 5, retryDelay: 100 }));
  return join(dir, 'test.sqlite');
}

// Two independent SQLite connections race for the same single-use proposal.
if (!isMainThread) {
  const { file, actor, id } = workerData as { file: string; actor: Session; id: string };
  const db = new Registry(file);
  let reason: string;
  try {
    const peer = shop(db, approve);
    const ready = once(parentPort!, 'message');
    parentPort!.postMessage('ready');
    await ready;
    reason = peer.resolve(actor, id, 'confirm', 'visa').evidence.reason;
  }
  finally { db.close(); }
  parentPort!.postMessage(reason);
} else {
  test('tylko potwierdzenie przyjmuje wybór metody bez dodatkowych danych płatniczych', () => {
    const proposalId = randomUUID();
    assert.deepEqual(asInput(confirmation, { proposalId }), { proposalId });
    for (const method of ['blik', 'visa', 'mastercard', 'gift']) {
      assert.equal(asInput(confirmation, { proposalId, method }).method, method);
      assert.throws(() => asInput(proposalRef, { proposalId, method }), { status: 400 });
    }
    const withGift = { proposalId, method: 'gift', giftItemId: 'G200' };
    assert.deepEqual(asInput(confirmation, withGift), withGift);
    assert.throws(() => asInput(proposalRef, withGift), { status: 400 });
    for (const extra of [{ method: 'cash' }, { method: null }, { method: 'visa', number: 'test' },
      { method: 'wallet' }, { method: 'card' }, { giftItemId: 'G200 G050' }, { giftValueGrosz: 20_000 },
      { method: 'blik', code: 'test' }, { totalGrosz: 1 }, { simulated: false }]) {
      assert.throws(() => asInput(confirmation, { proposalId, ...extra }), { status: 400 });
    }
  });

  test('dowód zachowuje sposób i kwotę płatności, ponowienie nie zmienia metody', async t => {
    const { actor, service, propose } = setup(t);
    const receipts: Receipt[] = [];
    for (const method of ['visa', 'blik', 'mastercard'] as const) {
      const id = await propose();
      const { products, wallet } = service.snapshot(actor);
      const offer = products.find(product => product.id === 'lamp')!;
      const paid = service.resolve(actor, id, 'confirm', method);
      assert.equal(paid.evidence.writes, 1);
      assert.ok(paid.receipt);
      assert.equal(new Date(paid.receipt.paidAt).toISOString(), paid.receipt.paidAt);
      assert.deepEqual(paid.receipt, {
        orderId: 'Z00' + (receipts.length + 1), merchant: 'IKEA', title: 'IKEA TERTIAL',
        totalGrosz: 4_999, method, url: offer.url,
        paidAt: paid.receipt.paidAt, simulated: true,
      });
      receipts.unshift(paid.receipt);
      const replay = service.resolve(actor, id, 'confirm', method === 'visa' ? 'blik' : 'visa');
      assert.equal(replay.evidence.reason, 'PROPOSAL_GONE');
      assert.equal(replay.receipt, undefined);
      assert.deepEqual(service.snapshot(actor).receipts, receipts);
      assert.deepEqual(service.snapshot(actor).wallet.items.filter(i => i.kind === 'gift'),
        wallet.items.filter(i => i.kind === 'gift'));
    }
  });

  test('anulowanie, zmiana ceny i przekazanie karty nie tworzą płatności', async t => {
    const { actor, service, propose } = setup(t);
    const before = service.snapshot(actor).wallet.items;
    assert.equal(service.resolve(actor, await propose(), 'cancel').receipt, undefined);
    const stale = await propose();
    service.reprice(actor, stale);
    assert.equal(service.resolve(actor, stale, 'confirm', 'visa').receipt, undefined);
    const gift = await propose({ message: 'Przekaż kartę.', intent: { kind: 'transfer', itemId: 'G050', recipient: 'ola' } });
    const sent = service.resolve(actor, gift, 'confirm');
    assert.equal(sent.evidence.reason, 'TRANSFERRED');
    assert.equal(sent.receipt, undefined);
    assert.deepEqual(service.snapshot(actor).receipts, []);
    assert.deepEqual(service.snapshot(actor).wallet.items, before.filter(item => item.id !== 'G050'));
  });

  test('zmiana osoby i reset izolują dowody również w innych sesjach', async t => {
    const { db, actor, service, propose } = setup(t);
    const receipt = service.resolve(actor, await propose(), 'confirm', 'visa').receipt;
    assert.ok(receipt);
    const other = db.open().session;
    const ola = db.switchTo(actor, 'ola').session;
    assert.throws(() => service.snapshot(actor), { status: 409 });
    assert.deepEqual(service.snapshot(ola).receipts, []);
    assert.deepEqual(service.snapshot(other).receipts, []);
    const max = db.switchTo(ola, 'max').session;
    assert.deepEqual(service.snapshot(max).receipts, [receipt]);
    const reset = db.open(max).session;
    assert.deepEqual(service.snapshot(reset).receipts, []);
    assert.equal(db.db.prepare('SELECT count(*) AS n FROM items WHERE receipt IS NOT NULL').get()?.n, 0);
  });

  test('błąd audytu wycofuje dowód, użycie karty i zużycie zgody', async t => {
    const { db, actor, service, propose } = setup(t);
    const id = await propose({ message: 'Kup słuchawki.', intent: {
      kind: 'buy', productId: 'jbl-tune-720bt', limitGrosz: 20_000,
    } });
    const before = service.snapshot(actor);
    db.db.exec("CREATE TEMP TRIGGER fail BEFORE INSERT ON events BEGIN SELECT RAISE(ABORT, 'ledger failure'); END");
    assert.throws(() => service.resolve(actor, id, 'confirm', 'gift', 'G200'), /ledger failure/);
    assert.deepEqual(service.snapshot(actor), before);
    db.db.exec('DROP TRIGGER fail');
    const result = service.resolve(actor, id, 'confirm', 'gift', 'G200');
    assert.equal(result.evidence.writes, 2);
    assert.equal(result.receipt?.method, 'gift');
    assert.equal(result.receipt?.gift?.remainingGrosz, 3001);
    assert.equal(db.item(actor.space, 'G200')?.valueGrosz, 3001);
    assert.deepEqual(service.snapshot(actor).receipts, [result.receipt]);
  });

  test('równoczesne potwierdzenie z dwóch połączeń zapisuje jeden zakup', async t => {
    const { db, actor, service, propose, file } = setup(t, true);
    let peer: Worker | undefined;
    try {
      const id = await propose();
      peer = new Worker(new URL(import.meta.url), { workerData: { file, actor, id } });
      assert.deepEqual(await once(peer, 'message'), ['ready']);
      const reply = once(peer, 'message');
      peer.postMessage('confirm');
      const local = service.resolve(actor, id, 'confirm', 'blik');
      const [remote] = await reply;
      assert.deepEqual([local.evidence.reason, remote].sort(), ['PROPOSAL_GONE', 'PURCHASED']);
      const { receipts, wallet } = service.snapshot(actor);
      assert.equal(receipts?.length, 1);
      assert.equal(receipts[0]?.method, remote === 'PURCHASED' ? 'visa' : 'blik');
      assert.deepEqual(wallet.items.filter(item => item.kind === 'order').map(item => item.valueGrosz), [4_999]);
    } finally {
      // Windows cannot unlink a database with an open handle. Close both before directory cleanup.
      try { await peer?.terminate(); } finally { db.close(); }
    }
  });

  test('migracja zachowuje starsze zamówienia bez odtwarzania fikcyjnych danych płatności', async t => {
    const file = withFile(t);
    const db = new Registry(file);
    const actor = db.open().session;
    try {
      const old = shop(db, approve);
      const proposal = (await old.ask(actor, buy)).proposal!;
      old.resolve(actor, proposal.id, 'confirm', 'visa');
      db.db.exec('ALTER TABLE items DROP COLUMN receipt');
    } finally { db.close(); }
    const upgraded = new Registry(file);
    let receipt: Receipt | undefined;
    try {
      const service = shop(upgraded, approve);
      assert.deepEqual(service.snapshot(actor).receipts, []);
      assert.ok(service.snapshot(actor).wallet.items.some(item => item.id === 'Z001'));
      const proposal = (await service.ask(actor, buy)).proposal!;
      receipt = service.resolve(actor, proposal.id, 'confirm', 'blik').receipt;
      assert.equal(receipt?.orderId, 'Z002');
    } finally { upgraded.close(); }
    const reopened = new Registry(file);
    try { assert.deepEqual(reopened.snapshot(actor).receipts, [receipt]); }
    finally { reopened.close(); }
  });
}
