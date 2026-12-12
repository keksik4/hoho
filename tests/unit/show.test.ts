import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { negotiations } from '../../api/negotiation.ts';
import { Registry, type Session } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import { showFinish } from '../../api/show.ts';
import { listings } from '../../api/tickets.ts';
import type { Negotiation } from '../../shared/negotiation.ts';
import type { ShowAction, ShowResult } from '../../shared/show.ts';

const start = { kind: 'prepare', productId: 'jbl-flip-7', limitGrosz: 29_000 };
const reserve = { kind: 'reserve', ticketId: 'SF-205', version: 1, priceGrosz: 0 } as const satisfies ShowAction;
const negotiated = ({ id, revision }: Negotiation) =>
  ({ kind: 'negotiated', id, revision, amountGrosz: 28_000, method: 'visa' } as const satisfies ShowAction);

function confirm(result: ShowResult) {
  assert.equal(result.stage, 'consent');
  return { kind: 'confirm', proposalId: result.proposalId, confirmed: true } as const satisfies ShowAction;
}

function setup(t: TestContext) {
  t.mock.method(globalThis, 'fetch', () => assert.fail('Pokaz nie może łączyć się z siecią'));
  const registry = new Registry(':memory:');
  const service = shop(registry, async ({ intent }) => ({
    action: intent.kind === 'buy' ? 'buy' : 'verify', recommendation: 'proceed', concerns: [],
  }));
  t.after(() => { service.traces.close(); registry.close(); });
  const actor = registry.open().session;
  let now = Date.now();
  const clock = () => now;
  const talk = negotiations(registry, clock);
  const finish = showFinish(registry, talk, clock);
  t.after(() => finish.stop());
  function agree(user = actor) {
    let thread = talk(user, start);
    for (let i = 0; i < 2; i++) {
      assert.ok(thread.draft);
      talk(user, {
        kind: 'send', id: thread.id, revision: thread.revision,
        amountGrosz: thread.draft.amountGrosz, confirmed: true,
      });
      now += 3_000;
      thread = talk(user, { kind: 'status', id: thread.id });
    }
    assert.equal(thread.stage, 'closed');
    assert.equal(thread.agreedGrosz, 28_000);
    return negotiated(thread);
  }
  async function check(id: 'suspect' | 'verified', user: Session = actor, edited = false) {
    const listing = listings().find(o => o.id === id)!;
    const text = listing.text + (edited ? ' Treść zmieniona.' : '');
    const reply = await service.ask(user, {
      message: 'Sprawdź ofertę', intent: { kind: 'verify', offerId: id, text },
    });
    return reply.evidence.reason;
  }
  async function verified(user = actor) {
    assert.equal(await check('suspect', user), 'UNVERIFIED_SELLER');
    assert.equal(await check('verified', user), 'REGISTRY_MATCH');
  }
  const orders = () => registry.db.prepare('SELECT * FROM show_orders ORDER BY rowid').all();
  return { registry, service, actor, talk, finish, agree, check, verified, orders, tick(ms: number) { now += ms; } };
}

test('JBL Flip 7 wymaga uzgodnionych 280 zł, osobnej zgody na Visa i tworzy tylko jedno zamówienie pokazowe', t => {
  const { actor, registry, agree, finish, orders } = setup(t);
  const before = registry.snapshot(actor);
  const request = agree();
  for (const change of [{ method: 'blik' }, { amountGrosz: 27_999 }, { confirmed: true }, { note: 'Inny produkt' }]) {
    assert.throws(() => finish(actor, { ...request, ...change }), { status: 400 });
  }
  assert.throws(() => finish(actor, { ...request, revision: request.revision - 1 }), { status: 409 });
  const proposal = finish(actor, request);
  const yes = confirm(proposal);
  assert.deepEqual(proposal, {
    stage: 'consent', proposalId: yes.proposalId, title: 'JBL Flip 7', totalGrosz: 28_000, simulated: true,
  });
  for (const change of [{ confirmed: false }, { confirmed: undefined }, { confirmed: 'true' }, { method: 'visa' }]) {
    assert.throws(() => finish(actor, { ...yes, ...change }), { status: 400 });
  }
  assert.deepEqual(orders(), []);
  const result = finish(actor, yes);
  assert.equal(result.stage, 'completed');
  assert.deepEqual(result, {
    stage: 'completed', orderId: result.orderId, title: 'JBL Flip 7', totalGrosz: 28_000, simulated: true,
  });
  assert.notEqual(result.orderId, yes.proposalId);
  assert.throws(() => finish(actor, yes), { status: 409 });
  assert.throws(() => finish(actor, request), { status: 409 });
  assert.equal(orders().length, 1);
  assert.equal(orders()[0]?.method, 'visa');
  assert.equal(orders()[0]?.orderId, result.orderId);
  assert.deepEqual(registry.snapshot(actor), before);
});

test('dopłata poza OLX blokuje płatność sprzedawcy i wymaga niezależnej zgody na nową ofertę sklepu', t => {
  const { actor, registry, talk, finish, tick, orders } = setup(t);
  const first = registry.snapshot(actor);
  let deal = talk(actor, { ...start, channel: 'OLX' });
  assert.deepEqual(deal.markets?.map(a => a.channel), ['OLX', 'Allegro Lokalnie']);
  const offer = () => ({ kind: 'replacement', id: deal.id, revision: deal.revision, amountGrosz: 42_900, method: 'visa' });
  for (const amountGrosz of [25_000, 28_000]) {
    assert.throws(() => finish(actor, offer()), { status: 409 });
    const sent = talk(actor, { kind: 'send', id: deal.id, revision: deal.revision, amountGrosz, confirmed: true });
    assert.equal(sent.messages.at(-1)?.text, deal.draft?.text);
    tick(3_000);
    deal = talk(actor, { kind: 'status', id: deal.id });
  }
  assert.equal(deal.agreedGrosz, undefined);
  assert.equal(deal.risk?.totalGrosz, 45_900);
  assert.equal(deal.risk?.priceGrosz, 42_900);
  assert.match(deal.messages.at(-1)!.text, /179\s+zł.*poza OLX/);
  assert.throws(() => finish(actor, negotiated(deal)), { status: 409 });
  assert.throws(() => finish(actor, { ...offer(), amountGrosz: 28_000 }), { status: 400 });
  const consent = finish(actor, offer());
  assert.equal(consent.title, 'JBL Flip 7 · Media Expert');
  assert.deepEqual(orders(), []);
  const yes = confirm(consent);
  assert.equal(finish(actor, yes).totalGrosz, 42_900);
  assert.throws(() => finish(actor, yes), { status: 409 });
  assert.equal(orders().length, 1);
  assert.equal(orders()[0]?.kind, 'replacement');
  assert.deepEqual(first, registry.snapshot(actor));
});

test('nowa zgoda obciąża tylko pasującą kartę w pokazie i dokumentuje pozostałą kwotę', t => {
  const { actor, registry, talk, finish, tick, orders } = setup(t);
  let deal = talk(actor, { ...start, channel: 'OLX' });
  for (const amountGrosz of [25_000, 28_000]) {
    talk(actor, { kind: 'send', id: deal.id, revision: deal.revision, amountGrosz, confirmed: true });
    tick(3_000);
    deal = talk(actor, { kind: 'status', id: deal.id });
  }
  const input = { kind: 'replacement', id: deal.id, revision: deal.revision, amountGrosz: 42_900,
    method: 'gift+visa', giftItemId: 'G200' } as const satisfies ShowAction;
  assert.throws(() => finish(actor, { ...input, giftItemId: 'G050' }), { status: 400 });
  assert.throws(() => finish(actor, { ...input, method: 'visa' }), { status: 400 });
  const proposal = finish(actor, input);
  assert.equal(proposal.giftGrosz, 20_000);
  assert.equal(proposal.dueGrosz, 22_900);
  assert.equal(orders().length, 0);
  assert.equal(registry.item(actor.space, 'G200')?.valueGrosz, 20_000);
  registry.db.prepare("UPDATE items SET version=version+1 WHERE id='G200' AND space=?").run(actor.space);
  assert.throws(() => finish(actor, confirm(proposal)), { status: 409 });
  const approval = confirm(finish(actor, input));
  const result = finish(actor, approval);
  assert.equal(result.giftItemId, 'G200');
  assert.equal(result.dueGrosz, 22_900);
  assert.equal(result.totalGrosz, 42_900);
  assert.equal(registry.item(actor.space, 'G200'), undefined);
  assert.equal(registry.item(actor.space, 'G050')?.valueGrosz, 5000);
  assert.equal(orders()[0]?.method, 'gift+visa');
  assert.throws(() => finish(actor, approval), { status: 409 });
});

test('zgoda na obserwację po odmowie SF-204 nie zamawia biletu', async t => {
  const { actor, finish, orders, check } = setup(t);
  const request = { kind: 'watch', ticketId: 'SF-204', intervalHours: 24, limitGrosz: 20_000 } as const satisfies ShowAction;
  assert.throws(() => finish(actor, request), { status: 409 });
  assert.equal(await check('suspect'), 'UNVERIFIED_SELLER');
  const pending = finish(actor, request);
  assert.equal(finish.status(actor), undefined);
  assert.equal(pending.limitGrosz, 20_000);
  const approval = confirm(pending);
  const result = finish(actor, approval);
  assert.equal(result.stage, 'completed');
  assert.ok(result.watchId);
  assert.equal(result.orderId, undefined);
  assert.equal(result.watchId, finish.status(actor)?.watchId);
  assert.equal(result.totalGrosz, 0);
  assert.equal(orders().length, 0);
  assert.throws(() => finish(actor, approval), { status: 409 });
});

test('otwarta lub przerwana rozmowa oraz zmiana rozmowy przed zgodą wykluczają zakup', t => {
  const { actor, talk, finish, agree, orders } = setup(t);
  const draft = talk(actor, start);
  assert.throws(() => finish(actor, negotiated(draft)), { status: 409 });
  const closed = talk(actor, { kind: 'close', id: draft.id, revision: draft.revision });
  assert.throws(() => finish(actor, negotiated(closed)), { status: 409 });
  const yes = confirm(finish(actor, agree()));
  talk(actor, start);
  assert.throws(() => finish(actor, yes), { status: 404 });
  assert.deepEqual(orders(), []);
});

test('rozmowa może wygasnąć jeszcze przed wygaśnięciem samej zgody', t => {
  const { actor, finish, agree, orders, tick } = setup(t);
  const request = agree();
  tick(14 * 60_000);
  const yes = confirm(finish(actor, request));
  tick(60_000);
  assert.throws(() => finish(actor, yes), { status: 404 });
  assert.deepEqual(orders(), []);
});

test('zgód sklepu i pokazu nie da się używać zamiennie, a pokaz nie usuwa oczekującej propozycji sklepu', async t => {
  const { actor, service, registry, finish, agree, orders } = setup(t);
  const shop = await service.ask(actor, {
    message: 'Znajdź słuchawki do 400 zł.', intent: { kind: 'buy', productId: 'headphones', limitGrosz: 40_000 },
  });
  assert.ok(shop.proposal);
  const yes = confirm(finish(actor, agree()));
  assert.throws(() => finish(actor, { ...yes, proposalId: shop.proposal!.id }), { status: 409 });
  assert.equal(service.resolve(actor, yes.proposalId, 'confirm', 'visa').evidence.reason, 'PROPOSAL_GONE');
  assert.deepEqual(orders(), []);
  assert.equal(finish(actor, yes).stage, 'completed');
  assert.deepEqual(registry.snapshot(actor).receipts, []);
  assert.equal(service.resolve(actor, shop.proposal.id, 'confirm', 'blik').receipt?.totalGrosz, 24_900);
  assert.equal(orders().length, 1);
});

test('rezerwacja wymaga odrzucenia SF-204 i późniejszej weryfikacji oryginalnego SF-205', async t => {
  const { actor, check, registry, finish, orders } = setup(t);
  for (const change of [{ ticketId: 'SF-204' }, { version: 2 }, { priceGrosz: 8_000 }, { method: 'visa' }]) {
    assert.throws(() => finish(actor, { ...reserve, ...change }), { status: 400 });
  }
  const missing = () => assert.throws(() => finish(actor, reserve), { status: 409 });
  missing();
  assert.equal(await check('verified'), 'REGISTRY_MATCH');
  missing();
  assert.equal(await check('suspect'), 'UNVERIFIED_SELLER');
  missing();
  assert.equal(await check('verified', actor, true), 'CONTENT_REVIEW');
  missing();
  await check('suspect');
  await check('verified');
  const before = registry.snapshot(actor);
  const proposal = finish(actor, reserve);
  const yes = confirm(proposal);
  assert.equal(proposal.totalGrosz, 0);
  assert.match(proposal.title, /^Summer Festival/);
  assert.deepEqual(orders(), []);
  const result = finish(actor, yes);
  assert.equal(result.stage, 'completed');
  assert.equal(result.totalGrosz, 0);
  assert.equal(result.simulated, true);
  assert.equal(orders()[0]?.method, null);
  assert.throws(() => finish(actor, yes), { status: 409 });
  missing();
  assert.deepEqual(registry.snapshot(actor), before);
});

test('cofnięcie potwierdzenia, utrata prawa do biletu lub nowa prośba zatrzymują rezerwację przed zapisem', async t => {
  const { actor, registry, finish, check, orders, verified } = setup(t);
  await verified();
  const first = confirm(finish(actor, reserve));
  registry.db.prepare('DELETE FROM endorsements WHERE space=?').run(actor.space);
  assert.throws(() => finish(actor, first), { status: 409 });
  await verified();
  const second = confirm(finish(actor, reserve));
  await check('verified', actor, true);
  assert.throws(() => finish(actor, second), { status: 409 });
  await verified();
  const third = confirm(finish(actor, reserve));
  registry.db.prepare('UPDATE tickets SET active=0 WHERE space=? AND id=?').run(actor.space, reserve.ticketId);
  // Even an obsolete endorsement cannot replace an independent rights check.
  registry.endorse(actor, listings().find(offer => offer.id === 'verified')!);
  assert.throws(() => finish(actor, third), { status: 409 });
  assert.deepEqual(orders(), []);
});

test('zgoda jest prywatna, krótkotrwała i dotyczy tylko ostatniej propozycji w bieżącym profilu', async t => {
  const { actor, registry, agree, verified, finish, tick, orders } = setup(t);
  const other = registry.open().session;
  const request = agree();
  assert.throws(() => finish(other, request), { status: 404 });
  const superseded = confirm(finish(actor, request));
  const expired = confirm(finish(actor, request));
  assert.throws(() => finish(actor, superseded), { status: 409 });
  tick(5 * 60_000);
  assert.throws(() => finish(actor, expired), { status: 409 });
  await verified();
  const yes = confirm(finish(actor, reserve));
  assert.throws(() => finish(other, reserve), { status: 409 });
  assert.throws(() => finish(other, yes), { status: 409 });
  const ola = registry.switchTo(actor, 'ola').session;
  assert.throws(() => finish(actor, yes), { status: 409 });
  assert.throws(() => finish(ola, yes), { status: 409 });
  const back = registry.switchTo(ola, 'max').session;
  assert.throws(() => finish(back, yes), { status: 409 });
  assert.deepEqual(orders(), []);
});

test('błąd zapisu cofa zużycie zgody, a reset usuwa stan pokazu i generuje nowe identyfikatory', async t => {
  const { actor, registry, finish, verified, orders } = setup(t);
  await verified();
  const yes = confirm(finish(actor, reserve));
  registry.db.exec("CREATE TRIGGER stop_order BEFORE INSERT ON show_orders BEGIN SELECT RAISE(ABORT, 'test'); END");
  assert.throws(() => finish(actor, yes), /test/);
  assert.deepEqual(orders(), []);
  registry.db.exec('DROP TRIGGER stop_order');
  const first = finish(actor, yes);
  assert.equal(first.stage, 'completed');
  const next = registry.open(actor).session;
  assert.deepEqual(orders(), []);
  assert.throws(() => finish(next, yes), { status: 409 });
  assert.throws(() => finish(next, reserve), { status: 409 });
  await verified(next);
  const again = confirm(finish(next, reserve));
  assert.notEqual(again.proposalId, yes.proposalId);
  const second = finish(next, again);
  assert.equal(second.stage, 'completed');
  assert.notEqual(first.orderId, second.orderId);
});
