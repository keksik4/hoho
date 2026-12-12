import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { negotiations } from '../../api/negotiation.ts';
import { Registry } from '../../api/repository.ts';
import { showFinish } from '../../api/show.ts';

function negotiate(t: TestContext, response: string) {
  const registry = new Registry(':memory:');
  t.after(() => registry.close());
  const actor = registry.open().session;
  const initial = registry.snapshot(actor);
  let now = Date.UTC(2026, 11, 12, 12);
  const clock = () => now;
  const talk = negotiations(registry, clock, () => response);
  const finish = showFinish(registry, talk, clock);
  const start = { kind: 'prepare', channel: 'OLX', productId: 'jbl-flip-7', limitGrosz: 29_000 };
  assert.throws(() => talk(actor, { ...start, response }), { status: 400 });
  let deal = talk(actor, start);
  for (const amountGrosz of [25_000, 28_000]) {
    const send = { kind: 'send', id: deal.id, revision: deal.revision, amountGrosz };
    assert.throws(() => talk(actor, send), { status: 400 });
    talk(actor, { ...send, confirmed: true });
    now += 3_000;
    deal = talk(actor, { kind: 'status', id: deal.id });
  }
  assert.equal(deal.messages.at(-1)?.text, response);
  assert.equal(deal.limitGrosz, start.limitGrosz);
  assert.equal(deal.stage, 'closed');
  assert.equal(deal.suggestion, 'stop');
  assert.equal(deal.draft, undefined);
  assert.deepEqual(talk(actor, { kind: 'status', id: deal.id }), deal);
  const buy = () => finish(actor, { kind: 'negotiated', id: deal.id, revision: deal.revision,
    amountGrosz: 28_000, method: 'visa' });
  const noPurchase = () => {
    assert.deepEqual(registry.snapshot(actor), initial);
    assert.deepEqual(registry.db.prepare('SELECT * FROM show_orders').all(), []);
  };
  noPurchase();
  return { deal, buy, noPurchase };
}

test('zmieniona treść i kwota dopłaty wyznaczają faktyczny koszt z dokładnością do grosza', t => {
  const { deal, buy, noPurchase } = negotiate(t, 'Za głośnik 280 zł. Dopłać 149,01 PLN na moje konto.');
  assert.equal(deal.risk?.extraGrosz, 14_901);
  assert.equal(deal.risk?.totalGrosz, 42_901);
  assert.equal(deal.risk?.priceGrosz, 42_900);
  assert.equal(deal.agreedGrosz, undefined);
  assert.throws(buy, { status: 409 });
  noPurchase();
});

test('neutralna wiadomość w tej samej rundzie OLX uzgadnia cenę, ale zakup nadal wymaga zgody', t => {
  const { deal, buy, noPurchase } = negotiate(t, 'Cena wynosi 280 zł. Nie wymagam dopłaty poza OLX.');
  assert.equal(deal.risk, undefined);
  assert.equal(deal.agreedGrosz, 28_000);
  assert.equal(buy().stage, 'consent');
  noPurchase();
});

test('dodatkowy przelew w granicach limitu także zatrzymuje zgodę, droższy sklep nie jest alternatywą', t => {
  const { deal, buy } = negotiate(t, 'Głośnik kosztuje 280 zł. Przelej 5 zł bezpośrednio na konto.');
  assert.equal(deal.agreedGrosz, undefined);
  assert.equal(deal.risk, undefined);
  assert.match(deal.explanation, /285\s+zł/);
  assert.throws(buy, { status: 409 });
});

test('prośba o kod lub zmiana ceny blokują zakup bez wymyślania dopłaty', t => {
  for (const message of ['Cena to 280 zł. Prześlij kod BLIK.', 'Sprzedam za 281 zł.', 'Cena to 280 zł plus 9 zł.']) {
    const { deal, buy } = negotiate(t, message);
    assert.equal(deal.agreedGrosz, undefined);
    assert.equal(deal.risk, undefined);
    assert.throws(buy, { status: 409 });
  }
});
