import { strict as assert } from 'node:assert';
import test from 'node:test';
import { modelRequest, type Assessment } from '../../api/claude.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import { grosz } from '../../api/routing.ts';

test('ścisłe kwoty w groszach, bez domyślnego budżetu i zaokrąglania', () => {
  assert.equal(grosz('399,99'), 39_999);
  assert.equal(grosz('12.3'), 1230);
  for (const wrong of ['1e4','-1','1,234','12 EUR','Infinity','0','']) assert.equal(grosz(wrong), undefined);
});

test('wolna prośba nie akceptuje kwoty dodanej przez model', async t => {
  const registry = new Registry(':memory:');
  t.after(() => registry.close());
  const user = registry.open().session;
  const agent = shop(registry, async () => ({ action: 'buy', productId: 'headphones', amountPLN: '400',
    deliveryDays: 1, recommendation: 'proceed', concerns: [] }));
  const before = agent.snapshot(user).wallet;
  const ask = (message: string) => agent.ask(user, { message, intent: { kind: 'assist' } });
  assert.equal((await ask('Kup słuchawki do 200 zł')).evidence.reason, 'CLARIFY');
  for (const other of ['słuchawki 400 EUR', 'słuchawki ABC400', 'słuchawki za -400 zł',
    'słuchawki 400 dni', 'słuchawki za €400', 'słuchawki za 400,50 zł']) {
    assert.equal((await ask(other)).evidence.reason, 'CLARIFY', other);
  }
  const result = await ask('Znajdź słuchawki do 400 zł na jutro');
  assert.equal(result.proposal, undefined);
  assert.equal(result.evidence.reason, 'CATALOG_MATCH');
  assert.equal(result.catalog?.limitGrosz, 40_000);
  assert.ok(result.catalog?.items.every(p => p.offers.some(o => o.priceGrosz <= 40_000)));
  assert.ok(result.signals.some(s => s.includes('Termin dostawy')));
  assert.deepEqual(agent.snapshot(user).wallet, before);
  assert.deepEqual(agent.snapshot(user).receipts, []);
});

test('adresat i oznaczenie karty nie mogą pochodzić wyłącznie od modelu', async t => {
  const registry = new Registry(':memory:');
  t.after(() => registry.close());
  const user = registry.open().session;
  const model: Assessment = { action: 'transfer', recipient: 'ola', recommendation: 'proceed', concerns: [] };
  const agent = shop(registry, async () => model);
  const ask = (message: string) => agent.ask(user, { message, intent: { kind: 'assist' } });
  for (const example of ['Oddaj G200 Kubie', 'Daj G200 Karoli', 'Oddaj Oli G200 i G050', 'Wyślij G999 Oli']) {
    assert.equal((await ask(example)).proposal, undefined, example);
  }
  assert.deepEqual((await ask('Daj Oli G050')).proposal?.intent, { kind: 'transfer', itemId: 'G050', recipient: 'ola' });
  model.amountPLN = '50';
  assert.equal((await ask('Daj Oli kartę G200 wartą 50 zł')).proposal, undefined);
  const gift = await ask('Oddaj kartę 50 zł Oli, drugą zostaw u mnie.');
  assert.equal(agent.resolve(user, gift.proposal!.id, 'confirm').evidence.reason, 'TRANSFERRED');
  assert.deepEqual(agent.snapshot(user).wallet.items.map(i => i.id), ['G200', 'G080', 'G030', 'G040']);
  const ola = registry.switchTo(user, 'ola').session;
  assert.deepEqual(agent.snapshot(ola).wallet.items.map(i => [i.id, i.version]), [['G050', 2]]);
});

test('tekst z podobnym lub dodatkowym identyfikatorem nie pożycza dowodu innej wejściówki', async t => {
  const registry = new Registry(':memory:');
  t.after(() => registry.close());
  const user = registry.open().session;
  const agent = shop(registry, async () => ({ action: 'verify', recommendation: 'proceed', concerns: [] }));
  for (const message of ['SF-2040', 'SFSF-205', 'SF-205 i SF-999', 'SF-205-X']) {
    const result = await agent.ask(user, { message, intent: { kind: 'assist' } });
    assert.equal(result.offer, undefined);
    assert.equal(result.evidence.writes, 0);
  }
});

test('próg wartości wybiera tylko kartę właściciela, a nie zamówienie lub obcą kartę', async t => {
  const registry = new Registry(':memory:');
  t.after(() => registry.close());
  const user = registry.open().session;
  const agent = shop(registry, async () => ({ action: 'transfer', recipient: 'ola', amountPLN: '200',
    recommendation: 'proceed', concerns: [] }));
  const ask = () => agent.ask(user, { message: 'Przekaż Oli kartę za 200 zł', intent: { kind: 'assist' } });
  const result = await ask();
  assert.deepEqual(result.proposal?.intent, { kind: 'transfer', recipient: 'ola', itemId: 'G200' });
  assert.equal(agent.resolve(user, result.proposal!.id, 'confirm').decision, 'allow');
  assert.equal((await ask()).evidence.reason, 'CLARIFY');
  assert.deepEqual(agent.snapshot(user).wallet.items.map(i => i.id), ['G050', 'G080', 'G030', 'G040']);
});

test('obca wiadomość bez dokumentu nie otrzymuje potwierdzenia pod innym numerem', async t => {
  const registry = new Registry(':memory:');
  t.after(() => registry.close());
  const user = registry.open().session;
  const message = 'Ktoś sprzedaje lampkę za 80 zł. Prosi o przelew poza sklepem.';
  const model: Assessment = { action: 'verify', recommendation: 'pause', concerns: ['outside'],
    evidence: [{ type: 'outside', quote: 'przelew poza sklepem' }] };
  const agent = shop(registry, async () => model);
  const result = await agent.ask(user, { message, intent: { kind: 'assist' } });
  assert.equal(result.evidence.reason, 'RISK_DETECTED');
  assert.deepEqual(agent.snapshot(user).approvedOfferIds, []);
  assert.equal(result.highlights?.length, 1);
  assert.equal(result.offer, undefined);
  assert.doesNotMatch(JSON.stringify(result), /Summer Festival|SF-20[45]/);
});

test('źródło oddzielone od polecenia, brak przekazania portfela, typowych danych kontaktowych i długich numerów', () => {
  const message = 'Sprawdź wiadomość';
  const text = 'Proszę o szybki przelew za produkt';
  const task = modelRequest({ message, intent: { kind: 'verify', offerId: 'suspect', text } });
  assert.deepEqual(task.input, { request: message, untrustedListing: text });
  for (const privateText of ['adres@example.invalid', '0000 0000 0000 0000', 'PIN: 0000']) {
    assert.throws(() => modelRequest({ message: privateText, intent: { kind: 'assist' } }), { status: 422 });
    assert.throws(() => modelRequest({ message, intent: { kind: 'verify', offerId: 'suspect', text: privateText } }), { status: 422 });
  }
});
