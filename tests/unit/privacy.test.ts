import { strict as assert } from 'node:assert';
import test from 'node:test';
import { claude, modelRequest } from '../../api/claude.ts';
import { ClientError } from '../../api/contracts.ts';
import { market } from '../../api/market.ts';
import { containsPrivateData } from '../../api/privacy.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import { listings } from '../../api/tickets.ts';
import { giftExamples } from '../../shared/wallet.ts';

const privateExamples = [
  '+48 000 000 000', '0048 000-000-000', '(00) 000 00 00', 'tel. 000.000.000',
  'Telefon +48 (000) 000 000', '000 00 00 00', 'tel: 000-000000',
  '000\u200B000\u00A0000', 'TEL-000000000', 'tel-000000000', '０００００００００',
  'PESEL 00000000000', 'PESEL: 00 00 00 000 00', '00000000000',
  'ulica Przykładowa 123, 00-000 Miasto', 'ul. Przykładowa 1A/2', 'al. Pierwszej Próby 3',
  'kod pocztowy 00-000', 'adres: 00-000 Miasto', 'ul.Przykładowa 1', 'Adres: Przykładowa 1/5',
  'dane@example.invalid', '0000 0000 0000 0000',
  'PIN: 0000', 'kod SMS 000000', 'BLIK 000 000', 'hasło: testowe',
  ...giftExamples.map(card => card.code.toLowerCase()),
];

test('dane w poleceniu i w cudzym ogłoszeniu zatrzymujemy przed rezerwacją kosztu i wysyłką', async t => {
  const outbound = t.mock.method(globalThis, 'fetch', () => assert.fail('Nie wolno wykonywać połączeń'));
  const reserve = t.mock.fn(() => () => {});
  const analyze = claude('test', 'claude-haiku-5-5', () => {}, reserve);
  for (const sample of privateExamples) {
    const safeError = (error: unknown) =>
      error instanceof ClientError && error.status === 422 && !error.message.includes(sample);
    await assert.rejects(analyze({ message: 'Znajdź telefon. ' + sample, intent: { kind: 'assist' } }), safeError, sample);
    await assert.rejects(analyze({
      message: 'Sprawdź ofertę',
      intent: { kind: 'verify', offerId: 'verified', text: 'Publiczny opis sklepu. ' + sample },
    }), safeError, sample);
  }
  assert.equal(outbound.mock.callCount(), 0);
  assert.equal(reserve.mock.callCount(), 0);
});

test('ceny, produkty, publiczne identyfikatory i obie demonstracje zachowują oryginalną treść', () => {
  for (const message of [
    'Słuchawki Sony WH-CH720N do 249,00 zł', 'JBL Tune 730BT, budżet do 1 199,95 PLN',
    'Telefon Samsung S25 512 GB za 4 799 zł. Kupię przez BLIK 249 zł taniej.',
    'Obiektyw Canon RF 24-105 mm', 'Obiektyw 24-105 Sony', 'ABC-000000000', 'model 000000000', 'SKU: 000000000',
    'Logitech G502 Hero 910-005470 do 149 zł',
    'Budżet 100 000 zł', 'Daj G200 Oli', '500 000 odwiedzin, 3 dni, bilet SF-204',
    'Uwaga, sprzedawca prosi o numer telefonu, kod SMS lub PESEL.',
  ]) {
    assert.equal(modelRequest({ message, intent: { kind: 'assist' } }).input.request, message);
  }
  for (const { id, text } of listings()) {
    const message = 'Sprawdź wiadomość';
    const payload = modelRequest({ message, intent: { kind: 'verify', offerId: id, text } });
    assert.deepEqual(payload.input, { request: message, untrustedListing: text });
  }
});

test('model i kwota każdej lokalnej oferty mogą trafić do porównania cen', () => {
  for (const { title, offers } of market) {
    for (const { priceGrosz } of offers) {
      const message = 'Szukam ' + title + ' do ' + (priceGrosz / 100).toLocaleString('pl-PL') + ' zł';
      assert.equal(containsPrivateData(message), false, title);
    }
  }
});

test('identyfikator z formularza przekazania pozostaje w serwisie, także gdy sam zawiera prywatne dane', () => {
  const message = 'Przekaż kartę Oli';
  const payload = modelRequest({ message, intent: { kind: 'transfer', recipient: 'ola', itemId: '00000000000' } });
  assert.deepEqual(payload.input, { request: message, operation: 'transfer', selection: { item: 'gift card', recipient: 'ola' } });
  const transfer = modelRequest({ message, intent: {
    kind: 'transfer', recipient: 'ola', itemId: 'private-card', giftProductId: 'jbl-tune-730bt',
  } });
  assert.match(JSON.stringify(transfer.input), /JBL Tune 730BT/);
  assert.doesNotMatch(JSON.stringify(transfer.input), /private-card|jbl-tune-730bt|https:|G050/);
});

test('wyszukiwanie chroni dane również z lokalnym analizatorem, który sam nie filtruje treści', async t => {
  const db = new Registry(':memory:');
  t.after(() => db.close());
  const actor = db.open().session;
  const discover = t.mock.fn(async () => []);
  const app = shop(db, async () => ({
    action: 'buy', productId: 'unknown', recommendation: 'proceed', concerns: [],
  }), undefined, undefined, discover);
  for (const sample of ['ul. Przykładowa 1', '000.000.000', '00-000 Miasto']) {
    assert.equal(containsPrivateData(sample), true);
    await app.ask(actor, { message: 'Czajnik, ' + sample, intent: { kind: 'assist' } });
  }
  assert.equal(discover.mock.callCount(), 0);
  await app.ask(actor, { message: 'Czajnik', intent: { kind: 'assist' } });
  assert.equal(discover.mock.callCount(), 1);
});
