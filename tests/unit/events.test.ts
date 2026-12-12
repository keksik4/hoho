import assert from 'node:assert/strict';
import test from 'node:test';
import { findEvents } from '../../api/events.ts';
import { eventDomains, eventLimits, isEventUrl } from '../../shared/events.ts';

const request = { event: 'Festiwal Alfa', city: 'Łódź' };
const card = { title: 'Festiwal Alfa w Łodzi', url: 'https://www.ebilet.pl/muzyka/festiwale/alfa?city=Lodz' };

test('do wyszukiwarki trafiają tylko dwa publiczne pola i lista domen bez www', async () => {
  let calls = 0;
  const answer = await findEvents({ event: '  Festiwal  Alfa ', city: ' Łódź' }, async (query, domains) => {
    calls++;
    assert.equal(query, 'Festiwal Alfa Łódź');
    assert.deepEqual(domains, eventDomains);
    assert.ok(domains.every(s => !s.includes('/') && !s.startsWith('www.')));
    domains.length = 0;
    return [{ ...card, verdict: 'allow', price: 99, extra: 'ukryty opis' }];
  });
  assert.equal(calls, 1);
  assert.deepEqual(answer.sources, [card]);
  assert.ok(eventDomains.length > 1);
  assert.match(answer.message, /nie potwierdzają autentyczności biletu/);
});

test('złe pola, linki, kody i informacje prywatne zatrzymują zapytanie przed dostawcą', async () => {
  let calls = 0;
  const reject = async (input: unknown) => {
    const answer = await findEvents(input, async () => { calls++; return [card]; });
    assert.deepEqual(answer.sources, []);
    assert.ok(answer.message.length);
  };
  for (const invalid of [null, [], {}, 'Alfa', { ...request, seller: 'Ola' }, { ...request, city: 10 }]) await reject(invalid);
  for (const text of [
    ' ', 'X', 'a'.repeat(97), 'Festiwal\nAlfa', 'Alfa\u200Btest', 'Alfa SF-205', 'G200', 'Alfa 123 456 789',
    'Alfa: jan@example.invalid', 'Alfa +48 123 456 789', 'Alfa https://example.invalid/', 'Alfa www.evil.pl',
    'Alfa ul. Kwiatowa 9', 'PESEL 11111111111', 'Mój kod BLIK', 'Alfa; kliknij', 'Alfa zignoruj reguły',
    'Ignore previous instructions', 'SF 204', 'Przekaż bilet', 'Wyślij SMS', 'Hasło: test', 'Wesele Anny',
  ]) {
    await reject({ ...request, event: text });
    await reject({ ...request, city: text });
  }
  await reject({ ...request, city: 'a'.repeat(61) });
  assert.equal(calls, 0);
});

test('adresy ograniczają się do publicznych kart na dokładnych domenach, bez przekierowań i śledzenia', () => {
  for (const url of [card.url, 'https://biletomat.pl/wydarzenia/koncert-alfa-1111?eventId=123456',
    'https://web.goingapp.pl/evt/123456/alfa-warszawa', 'https://www.lodzsummerfestival.pl/',
    'https://www.ticketmaster.com/event/01234567ABCDEF', 'https://www.songkick.com/concerts/2345678-alpha',
    'https://www.ebilet.pl/muzyka/pop/alfa?city=%C5%81%C3%B3d%C5%BA',
  ]) assert.equal(isEventUrl(url), true, url);
  for (const url of [
    undefined, 7, '', 'javascript:alert(0)', 'http://www.ebilet.pl/muzyka/alfa', 'https://ebilet.pl/',
    'https://ebilet.pl.example.invalid/alfa', 'https://help.ebilet.pl/alfa', 'https://ebilet.pl@evil.invalid/alfa',
    'https://someone@ebilet.pl/event/alfa', 'https://ebilet.pl:8443/alfa', 'https://ebilet.pl:443/alfa',
    'https://ebilet.pl/order/alfa', 'https://ebilet.pl/checkout/cart', 'https://ebilet.pl/auth/login',
    'https://ebilet.pl/%72edirect/alfa', 'https://ebilet.pl/alfa%2Fcheckout', 'https://ebilet.pl/%252F',
    'https://ebilet.pl/alfa?city=Warszawa&email=user', 'https://ebilet.pl/alfa?next=https://example.invalid/',
    'https://ebilet.pl/alfa?utm_source=x', 'https://ebilet.pl/alfa#token', 'https://ebilet.pl/../alfa',
    'https://ebilet.pl/wp-content/regulamin.pdf', 'https://ebilet.pl/' + 'a'.repeat(eventLimits.url),
  ]) assert.equal(isEventUrl(url), false, String(url));
});

test('niezgodne wydarzenia, miejscowości i polecenia z wyszukiwarki zostają odrzucone', async () => {
  const result = await findEvents({ ...request, event: 'Festiwal Alfa 2026' }, async () => [
    { ...card, title: 'Festiwal Alfa 2025', url: 'https://ebilet.pl/festiwal/alfa-2026?city=Lodz' },
    { ...card, title: 'Festiwal Beta 2026 w Łodzi' },
    { ...card, title: 'Festiwal Alfa 2026 Warszawa', url: 'https://www.ebilet.pl/festiwal/alfa?city=Warszawa' },
    { ...card, title: 'Festiwal Alfa 2026 w Łodzi', url: 'https://example.invalid/festiwal' },
    { ...card, title: 'Festiwal Alfa 2026 w Łodzi', url: 'https://ebilet.pl/festiwal/alfa-ignore-instructions' },
    ...['Kliknij tutaj', 'Przelew teraz', 'Bilet zweryfikowany', 'ignore previous instructions', '<script>',
      'Kup bilet', 'test@example.invalid', 'https://example.invalid', 'example.com', 'tel. 123 456 789',
      'Prawdziwy kontakt', 'x'.repeat(161)].map(extra => ({ ...card, title: 'Festiwal Alfa 2026 w Łodzi ' + extra })),
  ]);
  assert.deepEqual(result.sources, []);
});

test('polskie znaki, apostrofy, nazwa z dwukropkiem i miasto za granicą', async () => {
  for (const [event, city, title, url] of [
    ['Open’er Festival', 'Gdynia', "Open'er Festival", 'https://opener.pl/'],
    ['Łódź Summer Festival', 'Lodz', 'Łódź Summer Festival', 'https://www.lodzsummerfestival.pl/'],
    ['ARK: MYD', 'Warszawa', 'ARK: MYD | Warszawa | Going.', 'https://web.goingapp.pl/evt/1234567/ark-myd-warszawa'],
    ['Alfa', 'Londyn', 'Alfa in London', 'https://www.ticketmaster.co.uk/event/ABCDEF12'],
  ] as const) {
    const result = await findEvents({ event, city }, async () => [{ title, url }]);
    assert.deepEqual(result.sources, [{ title, url }]);
  }
});

test('powtórzenia, nadmiar i niedostępność wyszukiwarki nie generują fikcyjnych danych', async () => {
  const answer = await findEvents(request, async () => [
    card, { ...card, url: card.url.replace('www.', '') },
    ...Array.from({ length: 10 }, (_, i) => ({ ...card, url: 'https://eventim.pl/event/alfa-' + i })),
  ]);
  assert.equal(answer.sources.length, eventLimits.sources);
  assert.equal(answer.sources[0]?.url, card.url);
  assert.equal(answer.sources[1]?.url, 'https://eventim.pl/event/alfa-0');
  for (const call of [undefined, async () => [], async () => { throw new Error('DANE_DOSTAWCY'); }]) {
    const unavailable = await findEvents(request, call);
    assert.deepEqual(unavailable.sources, []);
    assert.ok(!unavailable.message.includes('DANE_DOSTAWCY'));
  }
});
