import { strict as assert } from 'node:assert';
import { test, type TestContext } from 'node:test';
import type { RequestBody, Result } from '../../shared/contract.ts';
import { Registry } from '../../api/repository.ts';
import { festival } from '../../api/service.ts';

function setup(t: TestContext) {
  const db = new Registry(':memory:');
  t.after(() => db.close());
  const actor = db.open().session;
  const service = festival(db, async ({ intent }) => ({
    action: intent.kind, recommendation: 'proceed', concerns: [],
  }));
  const wallet = () => service.snapshot(actor).wallet;
  return { db, actor, service, wallet };
}

const purchase = (limitGrosz = 40000, offerId = 'verified'): RequestBody => ({
  message: 'Znajdź wejście na festiwal.', intent: { kind: 'buy', offerId, limitGrosz },
});
const gift: RequestBody = {
  message: 'Przekaż bilet Oli.', intent: { kind: 'transfer', recipient: 'ola', ticketId: 'T200' },
};
function pending(value: Result) {
  assert.equal(value.decision, 'review');
  assert.equal(value.evidence.writes, 0);
  assert.ok(value.proposal);
  return value.proposal;
}

test('prośba nie obciąża, jedna zgoda kupuje raz, a po transferze stara wersja traci ważność', async t => {
  const { db, actor, service, wallet } = setup(t);
  const before = wallet();
  const offer = pending(await service.ask(actor, purchase()));
  assert.equal(offer.priceGrosz, 34900);
  assert.deepEqual(wallet(), before);
  const buy = service.resolve(actor, offer.id, 'confirm');
  assert.equal(buy.evidence.writes, 3);
  assert.equal(wallet().balanceGrosz, 25100);
  assert.equal(db.balance(actor.space, 'leo'), 34900);
  assert.equal(service.resolve(actor, offer.id, 'confirm').decision, 'deny');
  assert.equal((await service.ask(actor, purchase())).decision, 'deny');
  assert.equal(wallet().balanceGrosz, 25100);
  const transfer = pending(await service.ask(actor, gift));
  assert.equal(transfer.version, 2);
  assert.equal(db.ticket(actor.space, 'T200')?.owner, 'max');
  const sent = service.resolve(actor, transfer.id, 'confirm');
  assert.equal(sent.decision, 'allow');
  assert.equal(sent.evidence.writes, 1);
  assert.deepEqual(wallet().tickets, before.tickets);
  assert.equal((await service.ask(actor, gift)).decision, 'deny');
  assert.equal(wallet().balanceGrosz, 25100);
  const ola = db.switchTo(actor, 'ola').session;
  const target = service.snapshot(ola);
  assert.deepEqual(target.wallet.tickets.map(t => [t.id, t.version]), [['T200', 3]]);
  assert.equal(target.wallet.balanceGrosz, 0);
  assert.equal(target.events.length, 0);
});

test('dokładna cena all-in, jedno groszowe przekroczenie, niesprzedawalna oferta i środki', async t => {
  const { actor, service, wallet, db } = setup(t);
  const before = wallet();
  pending(await service.ask(actor, purchase(34900)));
  assert.equal((await service.ask(actor, purchase(34899))).evidence.reason, 'OVER_BUDGET');
  assert.equal((await service.ask(actor, purchase(40000, 'suspect'))).evidence.reason, 'OUTSIDE_MARKET');
  assert.equal((await service.ask(actor, gift)).evidence.reason, 'NOT_OWNER');
  assert.deepEqual(wallet(), before);
  const ola = db.switchTo(actor, 'ola').session;
  assert.equal((await service.ask(ola, purchase())).evidence.reason, 'NO_FUNDS');
});

test('zmiana ceny poniżej limitu nadal wymaga nowej zgody', async t => {
  const { actor, service, wallet, db } = setup(t);
  const before = wallet();
  const { id } = pending(await service.ask(actor, purchase()));
  db.db.prepare('UPDATE spaces SET price=35000 WHERE id=?').run(actor.space);
  assert.equal(service.resolve(actor, id, 'confirm').evidence.reason, 'TERMS_CHANGED');
  assert.deepEqual(wallet(), before);
  assert.equal(service.resolve(actor, id, 'confirm').evidence.reason, 'PROPOSAL_GONE');
  assert.equal(pending(await service.ask(actor, purchase())).priceGrosz, 35000);
});

test('anulowana, zastąpiona lub wygasła zgoda nie ma skutku', async t => {
  const { actor, service, wallet, db } = setup(t);
  const before = wallet();
  const a = pending(await service.ask(actor, purchase()));
  const b = pending(await service.ask(actor, purchase()));
  assert.equal(service.resolve(actor, a.id, 'confirm').decision, 'deny');
  assert.equal(service.resolve(actor, b.id, 'cancel').evidence.reason, 'CANCELLED');
  assert.equal(service.resolve(actor, b.id, 'confirm').decision, 'deny');
  const c = pending(await service.ask(actor, purchase()));
  db.db.prepare('UPDATE pending SET expires=? WHERE space=?').run(Date.now() - 1, actor.space);
  assert.equal(service.resolve(actor, c.id, 'confirm').decision, 'deny');
  assert.deepEqual(wallet(), before);
});

test('potwierdzenie jest przypisane do jednej sesji nawet po powrocie na konto', async t => {
  const { actor, service, db } = setup(t);
  const { id } = pending(await service.ask(actor, purchase()));
  const other = db.open().session;
  assert.equal(service.resolve(other, id, 'confirm').decision, 'deny');
  const ola = db.switchTo(actor, 'ola').session;
  assert.equal(service.resolve(ola, id, 'confirm').decision, 'deny');
  const max = db.switchTo(ola, 'max').session;
  assert.equal(service.resolve(max, id, 'confirm').decision, 'deny');
  assert.equal(db.balance(max.space, 'max'), 60000);
});

test('powtórna kontrola wersji przy przekazaniu', async t => {
  const { actor, service, db } = setup(t);
  const buy = pending(await service.ask(actor, purchase()));
  service.resolve(actor, buy.id, 'confirm');
  const send = pending(await service.ask(actor, gift));
  db.db.prepare("UPDATE tickets SET version=version+1 WHERE id='T200'").run();
  assert.equal(service.resolve(actor, send.id, 'confirm').evidence.reason, 'TERMS_CHANGED');
  assert.equal(db.ticket(actor.space, 'T200')?.owner, 'max');
});

test('awaria dziennika cofa obciążenie, zmianę właściciela i wykorzystanie zgody', async t => {
  const { actor, service, db, wallet } = setup(t);
  const before = wallet();
  const { id } = pending(await service.ask(actor, purchase()));
  db.db.exec("CREATE TRIGGER broken BEFORE INSERT ON events BEGIN SELECT RAISE(ABORT, 'ledger failure'); END");
  assert.throws(() => service.resolve(actor, id, 'confirm'), /ledger failure/);
  assert.deepEqual(wallet(), before);
  assert.equal(db.balance(actor.space, 'leo'), 0);
  db.db.exec('DROP TRIGGER broken');
  assert.equal(service.resolve(actor, id, 'confirm').decision, 'allow');
});

test('model nie może zmienić rodzaju operacji na inną', async t => {
  const { actor, wallet, db } = setup(t);
  const wrong = festival(db, async () => ({ action: 'transfer', recommendation: 'proceed', concerns: [] }));
  const result = await wrong.ask(actor, purchase());
  assert.equal(result.evidence.reason, 'CLARIFY');
  assert.equal(result.proposal, undefined);
  assert.equal(wallet().balanceGrosz, 60000);
});
