import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { type TestContext } from 'node:test';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import { createWatchService } from '../../api/showWatch.ts';
import { listings } from '../../api/tickets.ts';

const start = Date.parse('2026-12-12T10:00:00Z');
const day = 86_400_000;
const terms = { kind: 'watch', ticketId: 'SF-204', limitGrosz: 0, intervalHours: 24 } as const;
const conflict = { status: 409 };

function setup(t: TestContext) {
  const outbound = t.mock.method(globalThis, 'fetch', () => assert.fail('Czuwanie jest wyłącznie lokalne'));
  const db = new Registry(':memory:');
  const actor = db.open().session;
  const service = shop(db, async () => ({ action: 'verify', recommendation: 'proceed', concerns: [] }));
  let now = start;
  const watch = createWatchService(db, () => now);
  t.after(() => {
    watch.stop();
    service.traces.close();
    db.close();
    assert.equal(outbound.mock.callCount(), 0);
  });
  async function check(offerId: 'suspect' | 'verified' = 'suspect', text?: string) {
    const offer = listings().find(o => o.id === offerId)!;
    return service.ask(actor, { message: 'Sprawdź ofertę', intent: { kind: 'verify', offerId, text: text ?? offer.text } });
  }
  const count = () => db.db.prepare('SELECT count(*) AS n FROM show_watches').get()!.n;
  return { db, actor, watch, check, count, advance(ms: number) { now += ms; } };
}

test('czuwanie wymaga odmowy z tego pokazu i nie przyjmuje danych płatniczych ani dowolnego harmonogramu', async t => {
  const { db, actor, watch, check, count } = setup(t);
  assert.throws(() => watch.verify(actor, terms), conflict);
  assert.throws(() => watch.save(actor, terms, randomUUID()), conflict);
  await check('suspect', 'Sprawdź to inne ogłoszenie.');
  assert.throws(() => watch.verify(actor, terms), conflict);
  await check();
  for (const change of [
    { ticketId: 'SF-205' }, { intervalHours: 1 }, { limitGrosz: -1 }, { limitGrosz: 1.5 },
    { limitGrosz: 10_000_001 }, { limitGrosz: '0' }, { method: 'visa' }, { confirmed: true },
  ]) assert.throws(() => watch.verify(actor, { ...terms, ...change }), { status: 400 });
  assert.throws(() => watch.save(actor, terms, 'zły identyfikator'), { status: 400 });
  assert.throws(() => watch.verify(db.open().session, terms), conflict);
  await check('verified');
  assert.throws(() => watch.verify(actor, terms), conflict);
  assert.equal(count(), 0);
});

test('dowód zgody wiąże odmowę, kwotę i rejestr, lecz nie czas odczytu', async t => {
  const { db, actor, watch, check, count, advance } = setup(t);
  await check();
  const verified = watch.verify(actor, terms);
  assert.equal(verified.method, null);
  assert.equal(verified.totalGrosz, 0);
  advance(5000);
  assert.deepEqual(watch.verify(actor, terms), verified);
  const limit = { ...terms, limitGrosz: 10_000_000 };
  assert.notEqual(watch.verify(actor, limit).proof, verified.proof);
  await check();
  const updated = watch.verify(actor, terms);
  assert.notEqual(updated.proof, verified.proof);
  db.db.prepare("UPDATE tickets SET version=version+1 WHERE space=? AND id='SF-204'").run(actor.space);
  assert.notEqual(watch.verify(actor, terms).proof, updated.proof);
  assert.equal(count(), 0);
  assert.equal(watch.status(actor), undefined);
});

test('po zapisie zegar sprawdza tylko właściwą strefę, bez zamówienia, płatności i ujawnienia właściciela', async t => {
  const { db, actor, watch, check, advance } = setup(t);
  await check();
  const watchId = randomUUID();
  const before = db.snapshot(actor);
  const saved = db.transaction(() => watch.save(actor, terms, watchId));
  assert.deepEqual(saved, {
    watchId, ticketId: 'SF-204', nextCheckAt: new Date(start + day).toISOString(),
    limitGrosz: 0, intervalHours: 24, checks: 0, status: 'watching', simulated: true,
  });
  assert.throws(() => watch.save(actor, terms, randomUUID()), conflict);
  assert.equal(watch.status(db.open().session), undefined);
  advance(day - 1);
  assert.equal(watch.runDue(), 0);
  advance(1);
  assert.equal(watch.runDue(), 1);
  assert.equal(watch.runDue(), 0);
  assert.equal(watch.status(actor)?.lastCheckAt, saved.nextCheckAt);
  assert.equal(watch.status(actor)?.status, 'watching');
  assert.deepEqual(db.snapshot(actor), before);
  // An old screenshot is never an official listing, even if the holder matches again.
  db.db.prepare("UPDATE tickets SET holder='leo',version=1 WHERE space=? AND id='SF-204'").run(actor.space);
  advance(5 * day);
  assert.equal(watch.runDue(), 1);
  const current = watch.status(actor)!;
  assert.equal(current.checks, 2);
  assert.equal(current.nextCheckAt, new Date(start + 7 * day).toISOString());
  assert.equal(current.status, 'watching');
  assert.doesNotMatch(JSON.stringify(current), /digest|space|holder|owner|transferred|leo|SF-205|version|orderId/);
  assert.deepEqual(db.snapshot(actor), before);
  watch.stop();
  advance(day);
  assert.equal(watch.runDue(), 0);
  assert.deepEqual(watch.status(actor), current);
});

test('cofnięta transakcja nie uruchamia zegara, udana uruchamia jeden nieblokujący interwał', async t => {
  const { db, actor, watch, check, count } = setup(t);
  const timers = t.mock.method(globalThis, 'setInterval');
  await check();
  watch.verify(actor, terms);
  assert.throws(() => db.transaction(() => {
    watch.save(actor, terms, randomUUID());
    throw new Error('test rollback');
  }), /test rollback/);
  await Promise.resolve();
  assert.equal(count(), 0);
  assert.equal(timers.mock.callCount(), 0);
  db.transaction(() => watch.save(actor, terms, randomUUID()));
  await Promise.resolve();
  assert.equal(timers.mock.callCount(), 1);
  const timer = timers.mock.calls[0]!;
  assert.equal(timer.arguments[1], 60_000);
  assert.equal(timer.result?.hasRef(), false);
  const clear = t.mock.method(globalThis, 'clearInterval');
  watch.stop();
  watch.stop();
  assert.equal(clear.mock.callCount(), 1);
  assert.equal(clear.mock.calls[0]?.arguments[0], timer.result);
});

test('przełączenie profilu i reset usuwają czuwanie wraz z uprawnieniami starej sesji', async t => {
  const { db, actor, watch, check, count, advance } = setup(t);
  await check();
  const id = randomUUID();
  watch.save(actor, terms, id);
  const ola = db.switchTo(actor, 'ola').session;
  assert.equal(watch.status(ola), undefined);
  assert.throws(() => watch.status(actor), conflict);
  assert.equal(count(), 0);
  const max = db.switchTo(ola, 'max').session;
  assert.equal(watch.status(max), undefined);
  const fresh = watch.save(max, terms, randomUUID());
  assert.notEqual(fresh.watchId, id);
  const reset = db.open(max).session;
  assert.equal(watch.status(reset), undefined);
  assert.equal(count(), 0);
  assert.throws(() => watch.verify(reset, terms), conflict);
  assert.throws(() => watch.status(max), conflict);
  advance(day * 2);
  assert.equal(watch.runDue(), 0);
});
