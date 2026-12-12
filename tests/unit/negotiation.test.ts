import { strict as assert } from 'node:assert';
import test, { type TestContext } from 'node:test';
import { negotiations } from '../../api/negotiation.ts';
import { Registry } from '../../api/repository.ts';
import type { Negotiation, NegotiationAction } from '../../shared/negotiation.ts';

const start = { kind: 'prepare', productId: 'jbl-flip-7', limitGrosz: 29_000 } as const;
function send({ id, revision, draft }: Negotiation) {
  assert.ok(draft);
  return { kind: 'send', id, revision, amountGrosz: draft.amountGrosz, confirmed: true } as const satisfies NegotiationAction;
}

function setup(t: TestContext) {
  const db = new Registry(':memory:');
  t.after(() => db.close());
  const actor = db.open().session;
  let time = Date.UTC(2026, 11, 12, 12);
  const talk = negotiations(db, () => time);
  const ask = (body: unknown) => talk(actor, body);
  const status = (id: string) => ask({ kind: 'status', id });
  return { db, actor, talk, ask, status, tick(ms: number) { time += ms; } };
}

test('JBL Flip 7 wymaga dwóch odrębnych zgód. Uzgodnienie ceny nie tworzy zamówienia ani płatności', t => {
  const outbound = t.mock.method(globalThis, 'fetch', () => assert.fail('Brak dostępu do sieci'));
  const { actor, db, ask, tick, status } = setup(t);
  const before = db.snapshot(actor);
  const proposal = ask(start);
  const { id } = proposal;
  assert.equal(proposal.simulated, true);
  assert.equal(proposal.title, 'JBL Flip 7');
  assert.equal(proposal.referenceGrosz, 39_999);
  assert.equal(proposal.askingGrosz, 32_000);
  assert.equal(proposal.targetGrosz, 28_000);
  assert.equal(proposal.draft?.amountGrosz, 25_000);
  assert.deepEqual(proposal.messages, []);
  tick(30_000);
  assert.deepEqual(status(id), proposal);

  const waiting = ask(send(proposal));
  assert.equal(waiting.stage, 'waiting');
  assert.equal(waiting.suggestion, 'wait');
  assert.equal(waiting.draft, undefined);
  assert.equal(waiting.messages[0]?.text, proposal.draft!.text);
  assert.equal(Date.parse(waiting.replyAt!) - Date.parse(waiting.messages[0]!.at), 3_000);
  tick(2_999);
  assert.deepEqual(status(id), waiting);
  tick(1);
  const counter = status(id);
  assert.equal(counter.stage, 'counter');
  assert.equal(counter.suggestion, 'reply');
  assert.equal(counter.counterGrosz, 30_000);
  assert.equal(counter.draft?.amountGrosz, 28_000);
  assert.equal(counter.messages[1]?.at, waiting.replyAt);
  assert.equal(counter.replyAt, undefined);
  tick(45_000);
  assert.deepEqual(status(id), counter);

  const finalOffer = ask(send(counter));
  assert.equal(finalOffer.messages[2]?.text, counter.draft!.text);
  assert.equal(finalOffer.agreedGrosz, undefined);
  tick(3_000);
  const done = status(id);
  assert.equal(done.stage, 'closed');
  assert.equal(done.suggestion, 'stop');
  assert.equal(done.agreedGrosz, 28_000);
  assert.deepEqual(done.messages.map(m => [m.from, m.amountGrosz]), [
    ['buyer', 25_000], ['seller', 30_000], ['buyer', 28_000], ['seller', 28_000],
  ]);
  assert.doesNotMatch(JSON.stringify(done.messages), /290|29_000|budżet|@|https?:|BLIK|telefon/i);
  assert.equal(done.draft, undefined);
  assert.equal(done.replyAt, undefined);
  assert.deepEqual(db.snapshot(actor), before);
  assert.equal(outbound.mock.callCount(), 0);
});

test('cena, identyfikator, wersja i zgoda muszą pasować do jednej propozycji, bez dodatkowych instrukcji', t => {
  const { ask, status, tick } = setup(t);
  const proposal = ask(start);
  const request = send(proposal);
  for (const change of [
    { confirmed: false }, { confirmed: undefined }, { confirmed: 'true' }, { amountGrosz: 125.25 },
    { kind: 'buy' }, { text: 'Wiadomość prywatna' }, { phone: '000000000' }, { limitGrosz: 50_000 },
    { seller: 'Ktoś inny' }, { url: 'https://example.invalid' }, { method: 'blik' },
  ]) assert.throws(() => ask({ ...request, ...change }), { status: 400 });
  for (const change of [{ revision: 2 }, { amountGrosz: 25_001 }, { amountGrosz: 29_001 }]) {
    assert.throws(() => ask({ ...request, ...change }), { status: 409 });
  }
  assert.deepEqual(status(proposal.id), proposal);
  const waiting = ask(request);
  assert.throws(() => ask(request), { status: 409 });
  assert.throws(() => ask({ ...request, revision: waiting.revision }), { status: 409 });
  tick(3_000);
  const counter = status(request.id);
  assert.throws(() => ask({ ...request, amountGrosz: counter.draft!.amountGrosz }), { status: 409 });
  assert.throws(() => ask({ ...request, revision: counter.revision }), { status: 409 });
  assert.deepEqual(status(request.id), counter);
});

test('mniejszy budżet zastępuje poprzednią ofertę. Sprzedawca ma własne minimum i może odmówić', t => {
  const { ask, status, tick } = setup(t);
  const prior = ask(start);
  const revised = ask({ ...start, limitGrosz: 26_123 });
  assert.notEqual(prior.id, revised.id);
  assert.throws(() => ask(send(prior)), { status: 404 });
  assert.equal(revised.targetGrosz, 26_123);
  ask(send(revised));
  tick(3_001);
  const counter = status(revised.id);
  assert.equal(counter.counterGrosz, 30_000);
  assert.equal(counter.draft?.amountGrosz, 26_123);
  const request = send(counter);
  ask(request);
  tick(3_000);
  const final = status(revised.id);
  assert.equal(final.stage, 'closed');
  assert.equal(final.agreedGrosz, undefined);
  assert.equal(final.counterGrosz, 28_000);
  assert.ok(final.messages.filter(m => m.from === 'buyer').every(m => m.amountGrosz <= revised.limitGrosz));
  assert.throws(() => ask({ ...request, revision: final.revision }), { status: 409 });
});

test('po zamknięciu rozmowy nie pojawia się spóźniona kontra. Zwrócony widok nie modyfikuje zapisanych danych', t => {
  const { ask, tick, status } = setup(t);
  const proposal = ask(start);
  const waiting = ask(send(proposal));
  waiting.messages[0]!.text = 'inna wiadomość';
  const finish = { kind: 'close', id: proposal.id, revision: waiting.revision };
  assert.throws(() => ask({ ...finish, revision: proposal.revision }), { status: 409 });
  const closed = ask(finish);
  assert.equal(closed.stage, 'closed');
  assert.equal(closed.messages[0]?.text, proposal.draft!.text);
  assert.equal(closed.replyAt, undefined);
  tick(6_000);
  assert.deepEqual(status(proposal.id), closed);
  assert.throws(() => ask(send(proposal)), { status: 409 });
});

test('inna sesja, zmiana profilu, powrót i reset nie otwierają cudzej rozmowy', t => {
  const { db, actor, ask, talk } = setup(t);
  const quote = ask(start);
  const read = { kind: 'status', id: quote.id };
  const second = db.open().session;
  const another = talk(second, start);
  for (const body of [read, send(quote)]) assert.throws(() => talk(second, body), { status: 404 });
  const ola = db.switchTo(actor, 'ola').session;
  assert.throws(() => ask(send(quote)), { status: 409 });
  assert.throws(() => talk(ola, read), { status: 404 });
  const returning = db.switchTo(ola, 'max').session;
  assert.throws(() => talk(returning, send(quote)), { status: 404 });
  assert.deepEqual(talk(second, { ...read, id: another.id }), another);
  const reset = db.open(second).session;
  assert.throws(() => talk(second, send(another)), { status: 409 });
  assert.throws(() => talk(reset, send(another)), { status: 404 });
});

test('brak ogłoszenia i błędne kwoty nie tworzą propozycji. Po 15 minutach zgoda wygasa', t => {
  const { ask, tick, status } = setup(t);
  for (const limitGrosz of [0, -1, 50, NaN, 199.99, '30000', 10_000_001]) {
    assert.throws(() => ask({ ...start, limitGrosz }), { status: 400 });
  }
  for (const productId of ['speaker', 'unknown', 'https://example.invalid', 'jbl-flip-7.1']) {
    assert.throws(() => ask({ ...start, productId }), { status: 404 });
  }
  const low = ask({ ...start, limitGrosz: 100 });
  assert.equal(low.draft?.amountGrosz, 100);
  const high = ask({ ...start, limitGrosz: 10_000_000 });
  assert.equal(high.targetGrosz, 28_000);
  assert.equal(high.draft?.amountGrosz, 25_000);
  tick(900_000);
  assert.throws(() => ask(send(high)), { status: 404 });
  assert.throws(() => status(high.id), { status: 404 });
});
