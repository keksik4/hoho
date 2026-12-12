import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import test, { type TestContext } from 'node:test';
import { Registry } from '../../api/repository.ts';
import { resale } from '../../api/resale.ts';
import type { ResaleAction, ResaleListing, ResaleResult } from '../../shared/resale.ts';

const start = Date.parse('2026-12-12T12:00:00Z');
const list = { kind: 'list' } as const;
function terms({ id, priceGrosz, version }: ResaleListing) {
  return { id, priceGrosz, version };
}
function accept(proposal: ResaleResult) {
  assert.equal(proposal.stage, 'consent');
  return {
    kind: 'confirm', ...terms(proposal.listing), proposalId: proposal.proposalId, confirmed: true,
  } as const satisfies ResaleAction;
}

function setup(t: TestContext) {
  const outbound = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected external request'));
  const registry = new Registry(':memory:');
  t.after(() => {
    registry.close();
    assert.equal(outbound.mock.callCount(), 0);
  });
  let now = start;
  const clock = () => now;
  const { session } = registry.open();
  const handle = resale(registry, clock);
  const ask = (body: unknown) => handle(session, body);
  const read = () => {
    const result = ask(list);
    assert.equal(result.stage, 'list');
    return result;
  };
  const first = read();
  const offer = (ticketId = 'FW-101') => {
    const listing = first.listings.find(o => o.ticketId === ticketId);
    assert.ok(listing);
    return listing;
  };
  const verify = (id?: string) => ask({ kind: 'verify', ...terms(offer(id)) });
  const prepare = (id?: string) => ask({ kind: 'prepare', ...terms(offer(id)) });
  return { registry, session, handle, ask, read, first, offer, verify, prepare, clock, advance: (ms: number) => now += ms };
}

test('fikcyjny katalog pokazuje sześć miast i różne oferty jednego wydarzenia, bez danych sesji i innych posiadaczy', t => {
  const { first, read, offer, session, verify } = setup(t);
  assert.equal(first.simulated, true);
  assert.equal(first.user, 'max');
  assert.deepEqual(first.passes, []);
  assert.deepEqual(new Set(first.listings.map(o => o.city)), new Set(['Warszawa', 'Kraków', 'Gdańsk', 'Wrocław', 'Poznań', 'Łódź']));
  assert.deepEqual(new Set(first.listings.map(o => o.kind)), new Set(['concert', 'festival', 'sport', 'theatre']));
  assert.equal(new Set(first.listings.map(o => o.id)).size, first.listings.length);
  const validCities = new Set<string>();
  for (const o of first.listings) {
    assert.match(o.day, /^2027-\d\d-\d\d$/);
    assert.equal(new Date(o.day).toISOString().slice(0, 10), o.day);
    assert.ok(Number.isSafeInteger(o.priceGrosz) && o.priceGrosz > 0);
    if (verify(o.ticketId).stage === 'verified') validCities.add(o.city);
  }
  assert.equal(validCities.size, 6);
  assert.equal(offer().event, offer('FW-103').event);
  assert.notEqual(offer().seller, offer('FW-103').seller);
  assert.doesNotMatch(JSON.stringify(first), /transferred|digest|holder|signature|privateKey|SF-20[45]/);
  assert.ok(!JSON.stringify(first).includes(session.space));
  offer().seller = 'Ktoś inny';
  assert.equal(read().listings[0]!.seller, 'Maja');
});

test('podpis, aktualna wersja, sprzedawca i reguły organizatora są niezależnymi kontrolami', t => {
  const { verify, prepare, first, read } = setup(t);
  for (const [ticket, labels] of [
    ['FW-102', ['Wersja biletu', 'Sprzedawca']],
    ['NT-402', ['Odsprzedaż']],
    ['RL-602', ['Podpis wystawcy']],
  ] as const) {
    for (const result of [verify(ticket), prepare(ticket)]) {
      assert.equal(result.stage, 'blocked');
      assert.deepEqual(result.checks.filter(c => c.status === 'block').map(c => c.label), labels);
      assert.ok(!('proposalId' in result));
      assert.doesNotMatch(JSON.stringify(result), /transferred|v2|holder|digest/);
    }
  }
  assert.deepEqual(read(), first);
});

test('verify i prepare nie kupują. Osobna zgoda wydaje jeden nowy bilet i unieważnia stary dokument', t => {
  const { verify, prepare, offer, ask, read, first, advance, registry, session } = setup(t);
  const before = registry.snapshot(session);
  const valid = verify();
  assert.equal(valid.stage, 'verified');
  assert.ok(valid.checks.every(c => c.status === 'pass'));
  assert.ok(!('proposalId' in valid));
  const pending = prepare();
  assert.equal(pending.stage, 'consent');
  assert.equal(Date.parse(pending.expiresAt), start + 90_000);
  assert.ok(pending.checks.some(c => c.label === 'Rezerwacja' && c.status === 'pass'));
  assert.deepEqual(pending.listing, offer());
  assert.deepEqual(read(), first);
  const confirm = accept(pending);
  advance(89_999);
  const result = ask(confirm);
  assert.equal(result.stage, 'purchased');
  assert.equal(result.simulated, true);
  assert.ok(result.checks.some(c => c.label === 'Wydano bilet' && c.status === 'pass'));
  const { seller: _seller, id: _id, ...original } = offer();
  assert.deepEqual(result.pass, {
    ...original, version: original.version + 1, owner: 'max', orderId: result.pass.orderId,
    issuedAt: new Date(start + 89_999).toISOString(),
  });
  assert.ok(result.pass.orderId);
  assert.deepEqual(read().passes, [result.pass]);
  assert.deepEqual(read().listings, first.listings.filter(o => o.id !== confirm.id));
  assert.throws(() => ask(confirm), { status: 409 });
  assert.equal(verify().stage, 'blocked');
  assert.equal(prepare().stage, 'blocked');
  result.pass.owner = 'ola';
  assert.equal(read().passes[0]!.owner, 'max');
  assert.deepEqual(registry.snapshot(session), before);
});

test('schemat zamyka wszystkie akcje. Żądanie nie narzuca ceny, konta, sprzedawcy ani domyślnej zgody', t => {
  const { ask, offer, prepare, first, read } = setup(t);
  const confirm = accept(prepare());
  for (const invalid of [
    null, [], {}, { kind: 'list', user: 'ola' }, { kind: 'verify', ...terms(offer()), seller: 'Kuba' },
    { kind: 'prepare', ...terms(offer()), confirmed: true }, { kind: 'cancel', proposalId: confirm.proposalId, buyer: 'ola' },
    ...[{ confirmed: false }, { confirmed: 'true' }, { confirmed: undefined }, { priceGrosz: 0 }, { priceGrosz: 1.5 },
      { priceGrosz: '14900' }, { proposalId: '' }, { version: 0 }, { holder: 'max' }, { url: 'https://example.invalid' },
      { method: 'blik' }, { action: 'confirm' }].map(patch => ({ ...confirm, ...patch })),
  ]) assert.throws(() => ask(invalid), { status: 400 });
  assert.throws(() => ask({ kind: 'verify', ...terms(offer()), id: 'outside' }), { status: 404 });
  for (const kind of ['verify', 'prepare', 'confirm']) {
    const original = kind === 'confirm' ? confirm : { kind, ...terms(offer()) };
    for (const delta of [{ priceGrosz: 14_899 }, { version: 2 }]) {
      assert.throws(() => ask({ ...original, ...delta }), { status: 409 });
    }
  }
  assert.throws(() => ask({ ...confirm, ...terms(offer('FW-103')) }), { status: 409 });
  assert.throws(() => ask({ ...confirm, proposalId: randomUUID() }), { status: 409 });
  assert.deepEqual(read(), first);
});

test('anulowana zgoda i zgoda po dokładnie 90 sekundach nie pozwalają na zakup', t => {
  const { ask, prepare, read, first, advance } = setup(t);
  const cancelled = accept(prepare());
  assert.deepEqual(ask({ kind: 'cancel', proposalId: cancelled.proposalId }),
    { stage: 'cancelled', user: 'max', simulated: true });
  assert.throws(() => ask(cancelled), { status: 409 });
  const expired = accept(prepare());
  advance(89_999);
  assert.throws(() => prepare(), { status: 409 });
  advance(1);
  assert.throws(() => ask(expired), { status: 409 });
  assert.deepEqual(read(), first);
  const renewed = accept(prepare());
  assert.notEqual(renewed.proposalId, expired.proposalId);
  assert.throws(() => ask(expired), { status: 409 });
  assert.throws(() => ask({ kind: 'cancel', proposalId: expired.proposalId }), { status: 409 });
  assert.equal(ask(renewed).stage, 'purchased');
});

test('dwie karty nie rezerwują tego samego biletu. Druga próba nie zakłóca pierwszej zgody ani innych ofert', t => {
  const { ask, prepare, read, registry, session, clock, advance, offer } = setup(t);
  const first = accept(prepare());
  const second = resale(registry, clock);
  const another = () => second(session, { kind: 'prepare', ...terms(offer()) });
  assert.throws(another, { status: 409, message: /już zarezerwowany/ });
  const held = second(session, { kind: 'verify', ...terms(offer()) });
  assert.equal(held.stage, 'blocked');
  assert.match(held.summary, /już zarezerwowany/);
  assert.ok(held.checks.some(c => c.label === 'Rezerwacja' && c.status === 'block'));
  const other = accept(prepare('FW-103'));
  assert.notEqual(first.proposalId, other.proposalId);
  advance(89_999);
  assert.throws(another, { status: 409 });
  assert.equal(ask(first).stage, 'purchased');
  assert.throws(() => ask(first), { status: 409 });
  assert.equal(read().passes.length, 1);
  assert.equal(ask(other).stage, 'purchased');
  assert.deepEqual(new Set(read().passes.map(o => o.ticketId)), new Set(['FW-101', 'FW-103']));
});

test('zmiana ceny po weryfikacji zatrzymuje już samą próbę rezerwacji', t => {
  const { registry, session, verify, prepare, read } = setup(t);
  assert.equal(verify().stage, 'verified');
  registry.db.prepare("UPDATE resale_tickets SET priceGrosz=14901 WHERE space=? AND ticketId='FW-101'").run(session.space);
  const attempt = prepare();
  assert.equal(attempt.stage, 'blocked');
  assert.ok(attempt.checks.some(c => c.label === 'Cena' && c.status === 'block'));
  assert.equal(registry.db.prepare('SELECT 1 FROM resale_consents').get(), undefined);
  assert.deepEqual(read().passes, []);
});

for (const patch of ["holder='inny-posiadacz'", 'version=7', 'active=0', 'allowed=0', 'priceGrosz=14901']) {
  test('zmiana rejestru przed zatwierdzeniem zatrzymuje zakup mimo ważnego podpisu przy ' + patch, t => {
    const { registry, session, ask, prepare, read } = setup(t);
    const confirm = accept(prepare());
    registry.db.prepare(`UPDATE resale_tickets SET ${patch} WHERE space=? AND ticketId='FW-101'`).run(session.space);
    const result = ask(confirm);
    assert.equal(result.stage, 'blocked');
    assert.ok(result.checks.some(c => c.status === 'block'));
    assert.doesNotMatch(JSON.stringify(result), /inny-posiadacz|v7|14901/);
    assert.throws(() => ask(confirm), { status: 409 });
    assert.deepEqual(read().passes, []);
  });
}

test('sprzedaż po dniu wydarzenia jest wyłączona również dla wcześniej przygotowanej oferty', t => {
  const { ask, verify, prepare, advance } = setup(t);
  advance(Date.parse('2027-06-19T23:59:30+02:00') - start);
  const confirm = accept(prepare());
  advance(30_000);
  assert.equal(ask(confirm).stage, 'blocked');
  assert.equal(verify().stage, 'blocked');
});

test('inna przestrzeń ani ponowne logowanie tego samego użytkownika nie przejmują zgody', t => {
  const { registry, session, first, prepare, ask, handle } = setup(t);
  const confirm = accept(prepare());
  const outsider = registry.open().session;
  assert.deepEqual(handle(outsider, list), first);
  assert.throws(() => handle(outsider, confirm), { status: 409 });
  assert.throws(() => handle(outsider, { kind: 'cancel', proposalId: confirm.proposalId }), { status: 409 });
  const ola = registry.switchTo(session, 'ola').session;
  assert.throws(() => ask(confirm), { status: 409 });
  assert.throws(() => handle(ola, confirm), { status: 409 });
  const max = registry.switchTo(ola, 'max').session;
  assert.throws(() => handle(max, confirm), { status: 409 });
  assert.deepEqual(handle(max, list), first);
  const next = accept(handle(max, { kind: 'prepare', ...terms(first.listings[0]!) }));
  assert.notEqual(next.proposalId, confirm.proposalId);
  assert.equal(handle(max, next).stage, 'purchased');
});

test('zmiana profilu zwalnia rezerwację, drugi profil rezerwuje i odbiera bilet we własnym imieniu', t => {
  const { registry, session, handle, prepare, offer } = setup(t);
  const previous = accept(prepare());
  const ola = registry.switchTo(session, 'ola').session;
  const next = accept(handle(ola, { kind: 'prepare', ...terms(offer()) }));
  assert.throws(() => handle(ola, previous), { status: 409 });
  const issued = handle(ola, next);
  assert.equal(issued.stage, 'purchased');
  assert.equal(issued.pass.owner, 'ola');
  const max = registry.switchTo(ola, 'max').session;
  const view = handle(max, list);
  assert.equal(view.stage, 'list');
  assert.deepEqual(view.passes, []);
});

test('sprzedany bilet jest prywatny. Reset przywraca katalog i usuwa wcześniejsze zgody i wydania', t => {
  const { registry, session, first, prepare, ask, handle, offer } = setup(t);
  const pending = accept(prepare('FW-103'));
  const result = ask(accept(prepare()));
  assert.equal(result.stage, 'purchased');
  const ola = registry.switchTo(session, 'ola').session;
  const other = handle(ola, list);
  assert.equal(other.stage, 'list');
  assert.deepEqual(other.passes, []);
  assert.ok(!other.listings.some(o => o.ticketId === result.pass.ticketId));
  const old = handle(ola, { kind: 'verify', ...terms(offer()) });
  assert.equal(old.stage, 'blocked');
  assert.doesNotMatch(JSON.stringify(old), /max|v2|orderId|issuedAt/i);
  const max = registry.switchTo(ola, 'max').session;
  const restored = handle(max, list);
  assert.equal(restored.stage, 'list');
  assert.deepEqual(restored.passes, [result.pass]);
  const reset = registry.open(max).session;
  assert.deepEqual(handle(reset, list), first);
  assert.throws(() => handle(reset, pending), { status: 409 });
  assert.throws(() => handle(max, list), { status: 409 });
  assert.equal(registry.db.prepare('SELECT 1 FROM resale_tickets WHERE space=?').get(max.space), undefined);
});

test('nowy moduł wystawcy rozpoznaje wcześniejsze warunki i wydane bilety w tym samym rejestrze', async t => {
  const { registry, session, prepare, clock } = setup(t);
  const confirm = accept(prepare());
  const restarted: typeof import('../../api/resale.ts') = await import(new URL('../../api/resale.ts?restart', import.meta.url).href);
  const second = restarted.resale(registry, clock);
  const result = second(session, confirm);
  assert.equal(result.stage, 'purchased');
  const restored = resale(registry, clock)(session, list);
  assert.equal(restored.stage, 'list');
  assert.deepEqual(restored.passes, [result.pass]);
  assert.throws(() => second(session, confirm), { status: 409 });
});

test('błąd w końcowej fazie zatwierdzania wycofuje zmianę właściciela i wydanie biletu', t => {
  const { registry, ask, prepare, first, read } = setup(t);
  const confirm = accept(prepare());
  registry.db.exec(`CREATE TEMP TRIGGER fail_commit BEFORE DELETE ON resale_consents
    BEGIN SELECT RAISE(ABORT,'Błąd zapisu testowego'); END`);
  assert.throws(() => ask(confirm), /Błąd zapisu testowego/);
  assert.deepEqual(read(), first);
  registry.db.exec('DROP TRIGGER fail_commit');
  assert.equal(ask(confirm).stage, 'purchased');
  assert.equal(read().passes.length, 1);
});
