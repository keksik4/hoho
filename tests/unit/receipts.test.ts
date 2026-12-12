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

function setup(t: TestContext, file = ':memory:') {
  const db = new Registry(file);
  t.after(() => db.close());
  const actor = db.open().session;
  const service = shop(db, approve);
  async function propose(input = buy) {
    const result = await service.ask(actor, input);
    assert.ok(result.proposal);
    assert.equal(result.receipt, undefined);
    return result.proposal.id;
  }
  return { db, actor, service, propose };
}

function withFile(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'encore-receipts-'));
  t.after(() => rmSync(dir, { recursive: true }));
  return join(dir, 'test.sqlite');
}

// Two independent SQLite connections race for the same single-use proposal.
if (!isMainThread) {
  const { file, actor, id } = workerData as { file: string; actor: Session; id: string };
  const db = new Registry(file);
  const peer = shop(db, approve);
  const ready = once(parentPort!, 'message');
  parentPort!.postMessage('ready');
  await ready;
  try { parentPort!.postMessage(peer.resolve(actor, id, 'confirm', 'card').evidence.reason); }
  finally { db.close(); }
} else {
  test('tylko potwierdzenie przyjmuje wybór metody bez dodatkowych danych płatniczych', () => {
    const proposalId = randomUUID();
    assert.deepEqual(asInput(confirmation, { proposalId }), { proposalId });
    for (const method of ['wallet', 'blik', 'card']) {
      assert.equal(asInput(confirmation, { proposalId, method }).method, method);
      assert.throws(() => asInput(proposalRef, { proposalId, method }), { status: 400 });
    }
    for (const extra of [{ method: 'cash' }, { method: null }, { method: 'card', number: 'test' },
      { method: 'blik', code: 'test' }, { totalGrosz: 1 }, { simulated: false }]) {
      assert.throws(() => asInput(confirmation, { proposalId, ...extra }), { status: 400 });
    }
  });

  test('dowód zachowuje saldo po danym zakupie i nie zmienia się przy ponowieniu', async t => {
    const { actor, service, propose } = setup(t);
    const receipts: Receipt[] = [];
    for (const method of [undefined, 'blik', 'card'] as const) {
      const id = await propose();
      const before = service.snapshot(actor).wallet.balanceGrosz;
      const paid = service.resolve(actor, id, 'confirm', method);
      assert.equal(paid.evidence.writes, 3);
      assert.ok(paid.receipt);
      assert.equal(new Date(paid.receipt.paidAt).toISOString(), paid.receipt.paidAt);
      assert.deepEqual(paid.receipt, {
        orderId: 'Z00' + (receipts.length + 1), merchant: 'Piksel', title: 'Lampka biurkowa',
        totalGrosz: 10_500, balanceGrosz: before - 10_500, method: method ?? 'wallet',
        paidAt: paid.receipt.paidAt, simulated: true,
      });
      receipts.unshift(paid.receipt);
      const replay = service.resolve(actor, id, 'confirm', 'wallet');
      assert.equal(replay.evidence.reason, 'PROPOSAL_GONE');
      assert.equal(replay.receipt, undefined);
      assert.deepEqual(service.snapshot(actor).receipts, receipts);
    }
  });

  test('anulowanie, zmiana ceny i przekazanie karty nie tworzą płatności', async t => {
    const { actor, service, propose } = setup(t);
    const before = service.snapshot(actor).wallet.balanceGrosz;
    assert.equal(service.resolve(actor, await propose(), 'cancel').receipt, undefined);
    const stale = await propose();
    service.reprice(actor, stale);
    assert.equal(service.resolve(actor, stale, 'confirm', 'card').receipt, undefined);
    const gift = await propose({ message: 'Przekaż kartę.', intent: { kind: 'transfer', itemId: 'G050', recipient: 'ola' } });
    const sent = service.resolve(actor, gift, 'confirm', 'blik');
    assert.equal(sent.evidence.reason, 'TRANSFERRED');
    assert.equal(sent.receipt, undefined);
    assert.deepEqual(service.snapshot(actor).receipts, []);
    assert.equal(service.snapshot(actor).wallet.balanceGrosz, before);
  });

  test('zmiana osoby i reset izolują dowody również w innych sesjach', async t => {
    const { db, actor, service, propose } = setup(t);
    const receipt = service.resolve(actor, await propose(), 'confirm', 'card').receipt;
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

  test('błąd audytu wycofuje dowód, obie strony płatności i zużycie zgody', async t => {
    const { db, actor, service, propose } = setup(t);
    const id = await propose();
    const before = service.snapshot(actor);
    db.db.exec("CREATE TEMP TRIGGER fail BEFORE INSERT ON events BEGIN SELECT RAISE(ABORT, 'ledger failure'); END");
    assert.throws(() => service.resolve(actor, id, 'confirm', 'blik'), /ledger failure/);
    assert.deepEqual(service.snapshot(actor), before);
    assert.equal(db.balance(actor.space, 'store'), 0);
    db.db.exec('DROP TRIGGER fail');
    const result = service.resolve(actor, id, 'confirm', 'card');
    assert.equal(result.receipt?.method, 'card');
    assert.deepEqual(service.snapshot(actor).receipts, [result.receipt]);
  });

  test('równoczesne potwierdzenie z dwóch połączeń zapisuje jeden zakup', async t => {
    const file = withFile(t);
    const { db, actor, service, propose } = setup(t, file);
    const id = await propose();
    const peer = new Worker(new URL(import.meta.url), { workerData: { file, actor, id } });
    try {
      assert.deepEqual(await once(peer, 'message'), ['ready']);
      const reply = once(peer, 'message');
      peer.postMessage('confirm');
      const local = service.resolve(actor, id, 'confirm', 'blik');
      const [remote] = await reply;
      assert.deepEqual([local.evidence.reason, remote].sort(), ['PROPOSAL_GONE', 'PURCHASED']);
      const { receipts, wallet } = service.snapshot(actor);
      assert.equal(receipts?.length, 1);
      assert.equal(receipts[0]?.method, remote === 'PURCHASED' ? 'card' : 'blik');
      assert.equal(wallet.balanceGrosz, 49_500);
      assert.equal(db.balance(actor.space, 'store'), 10_500);
    } finally { await peer.terminate(); }
  });

  test('migracja zachowuje starsze zamówienia bez odtwarzania fikcyjnych danych płatności', async t => {
    const file = withFile(t);
    const db = new Registry(file);
    const actor = db.open().session;
    try {
      const old = shop(db, approve);
      const proposal = (await old.ask(actor, buy)).proposal!;
      old.resolve(actor, proposal.id, 'confirm');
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
