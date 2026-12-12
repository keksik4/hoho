import test from 'node:test'
import assert from 'node:assert/strict'
import { controlText } from '../../shared/safety.ts'
import { mixedShippingNotice, shippingNotice } from '../../shared/shipping.ts'
import { shopEnglish } from '../src/shopEnglish.ts'

test('expanded shopping catalogue preserves desk materials, skate sizes and delivery conditions', () => {
  assert.equal(shopEnglish('Biurko gamingowe typu siedź/stój'), 'Sit-stand gaming desk')
  assert.equal(shopEnglish('Białe z imitacją bielonego dębu'), 'White with a whitewashed oak effect')
  assert.equal(shopEnglish('Obciążenie półki do 5 kg'), 'Shelf load up to 5 kg')
  assert.equal(shopEnglish('Kółka 72 mm, 70 mm, 68 mm'), 'Wheels 72 mm, 70 mm, 68 mm')
  assert.equal(shopEnglish('Rozmiary 29-34 / 32-37 / 35-40'), 'Sizes 29-34 / 32-37 / 35-40')
  assert.equal(shopEnglish('Rozmiary 41,5 / 42 / 42,5'), 'Sizes 41.5 / 42 / 42.5')
  assert.equal(shopEnglish('System sznurowania BOA'), 'BOA lacing system')
  assert.equal(shopEnglish('Obudowa · stal nierdzewna'), 'Housing · stainless steel')
  assert.equal(shopEnglish('Standardowa paczka · kurier DPD przy przedpłacie'), 'Standard parcel · DPD courier with prepayment')
  assert.equal(shopEnglish('Kółka 72 mm, 70 mm bez dopłaty'), undefined)
  assert.equal(shopEnglish('Rozmiary 42 / duże'), undefined)
  assert.equal(shopEnglish('Biurko IKEA TROTTEN'), undefined)
})

test('backpack suggestions retain measurements and separate features in both gift contexts', () => {
  assert.equal(shopEnglish('Na bagaż podręczny · 17 l · 3 kieszenie'), 'Carry-on luggage · 17 l · 3 pockets')
  assert.equal(shopEnglish('Na rzeczy na trening · Masa 190 g · Wentylowane poduszki na plecach'),
    'Carrying workout gear · Weight 190 g · Ventilated back padding')
  assert.equal(shopEnglish('Na rzeczy na trening · Przegroda na laptop 16″ · Rolowane zamknięcie'),
    'Carrying workout gear · 16″ laptop compartment · Roll-top closure')
  assert.equal(shopEnglish('Masa 1,4 kg'), 'Weight 1.4 kg')
  assert.equal(shopEnglish('Masa 190 g netto'), undefined)
})

test('gift matching preserves age guidance, product names, store and payment terms', () => {
  assert.equal(shopEnglish('Sprawdzam zainteresowania i limit na osobę'), 'Checking interests and the budget per person')
  assert.equal(shopEnglish('Przed wyborem sprawdź oznaczenie wieku przy produkcie.'), 'Check the age guidance on the item before choosing.')
  assert.equal(shopEnglish('Rozmiar i dostępność butów sprawdź w sklepie.'), 'Check shoe size and availability with the store.')
  assert.equal(shopEnglish('Obuwie sportowe · Buty dziecięce · Unisex'), 'Sports shoes · Children’s shoes · Unisex')
  assert.equal(shopEnglish('Obuwie sportowe · Buty do koszykówki · A’ja Wilson'), 'Sports shoes · Basketball shoes · A’ja Wilson')
  assert.equal(shopEnglish('Media Expert · po użyciu karty dopłata 229 zł'), 'Media Expert · balance due after gift card 229 zł')
  assert.equal(shopEnglish('Wybrano inny sklep · Media Expert'), 'Another store selected · Media Expert')
  assert.equal(shopEnglish('Przy tej samej cenie polecam Media Expert · 429 zł z dostawą. Możesz użyć swojej karty.'),
    'For the same price, I recommend Media Expert · 429 zł including delivery. You can use your gift card.')
  assert.equal(shopEnglish('Przy tej samej cenie polecam RTV EURO AGD · 399,90 zł za produkt. Możesz użyć swojej karty.'),
    'For the same price, I recommend RTV EURO AGD · 399.90 zł before delivery. You can use your gift card.')
  assert.equal(shopEnglish('Media Expert · po użyciu karty dopłata 229 zł poza serwisem'), undefined)
})

test('shop messages preserve the difference between catalogue checks, seller trust and checkout', () => {
  assert.equal(shopEnglish('Dane zgodne z katalogiem. Wiarygodność sprzedawcy wymaga osobnego sprawdzenia.'),
    'The details match the catalogue. Check the seller separately.')
  assert.equal(shopEnglish('Fikcyjne ogłoszenie odrzucone. Zakup wyłączony.'), 'Simulated listing rejected. Checkout disabled.')
  assert.equal(shopEnglish('Tylko lokalna symulacja'), 'Local simulation only')
  assert.equal(shopEnglish('Wstrzymaj się. Nie wysyłaj pieniędzy ani kodów.'), 'Stop. Do not send money or codes.')
  assert.equal(shopEnglish('Te odnośniki służą wyłącznie do porównania. Zakup w aplikacji jest niedostępny.'),
    'These links are for comparison only. In-app checkout is unavailable.')
  assert.equal(shopEnglish(controlText(11999)), 'Private listing for 119.99 zł. Pay me outside the platform and send me your BLIK code.')
  assert.equal(shopEnglish('Dzisiaj · 12.12.2026'), 'Today · 12.12.2026')
  assert.equal(shopEnglish('10.12.2026 · sprawdź ponownie'), '10.12.2026 · check again')
})

test('gift reasons retain the feature, sample size, qualifiers and manufacturer names', () => {
  assert.equal(shopEnglish('Do słuchania muzyki w drodze · Do 35 h z ANC · Opinie (10) · 5 osób chwali brzmienie.'),
    'Music on the go · Up to 35 h with ANC · Reviews (10) · 5 reviewers praise the sound.')
  assert.equal(shopEnglish('Do pracy w podróży · Intel® Core™ Ultra 7 251HX · 32 GB RAM'),
    'Working on the go · Intel® Core™ Ultra 7 251HX · 32 GB RAM')
  assert.equal(shopEnglish('Gra logiczna dla kota · 30 × 40 cm · Pięć sposobów zabawy'),
    'Cat puzzle game · 30 × 40 cm · Five ways to play')
  assert.equal(shopEnglish('Na bagaż podręczny · Masa 0,65 kg · Kieszeń na laptopa'),
    'Carry-on luggage · Weight 0.65 kg · Laptop pocket')
  assert.equal(shopEnglish('Brak osobnego pomysłu w limicie dla osób nr 1, 3.'),
    'No separate gift within budget for people 1, 3.')
  assert.equal(shopEnglish('Pomysły do 200\u00a0zł na osobę. Wybierz prezent, żeby sprawdzić szczegóły.'),
    'Gift ideas up to 200 zł per person. Choose a gift to see details.')
})

test('rating counts and currency are formatted without rounding or reinterpretation', () => {
  assert.equal(shopEnglish('4,73/5 · liczba ocen 10\u00a0031'), '4.73/5 · 10,031 ratings')
  assert.equal(shopEnglish('Opinie · RTV EURO AGD (8)'), 'Reviews · RTV EURO AGD (8)')
  assert.equal(shopEnglish('10\u202f011,99\u00a0zł z 11 000 zł'), '10,011.99 zł of 11,000 zł')
  assert.equal(shopEnglish('0,01 zł poniżej kolejnej ceny'), '0.01 zł below the next price')
  assert.equal(shopEnglish('G200 · wersja 2'), 'G200 · version 2')
  assert.equal(shopEnglish('Pasuje · po użyciu dopłata 229 zł'), 'Matches · balance due 229 zł')
  assert.equal(shopEnglish('Kartę już aktywowano. Wybierz inny kod.'), 'Card already activated. Choose another code.')
  assert.equal(shopEnglish('Ola ma już kartę G200 o wartości 200 zł.'), 'Ola now has card G200 worth 200 zł.')
})

test('distinguishes missing delivery prices from explicit zero and simulated deadlines', () => {
  assert.equal(shopEnglish(shippingNotice), 'Delivery cost is unknown. The simulation covers the item price only.')
  assert.equal(shopEnglish(mixedShippingNotice), 'When delivery cost is unconfirmed, the simulation covers the item price only.')
  assert.equal(shopEnglish('429 zł · dostawa do sprawdzenia'), '429 zł · check delivery cost')
  assert.equal(shopEnglish('429 zł · dostawa 0 zł'), '429 zł · delivery 0 zł')
  assert.equal(shopEnglish('Media Expert · 429 zł z dostawą. Termin w symulacji to 1 dzień. Łączna cena przekracza limit.'),
    'Media Expert · 429 zł including delivery. Simulated delivery in 1 day. The total is over budget.')
  assert.equal(shopEnglish('Możesz wydłużyć termin. x-kom · 329 zł z dostawą. Termin w symulacji to 2 dni. To o 12,99 zł mniej niż w sklepie Empik.'),
    'You can extend the deadline. x-kom · 329 zł including delivery. Simulated delivery in 2 days. That is 12.99 zł less than at Empik.')
})

test('preserves product titles, store names, order IDs and simulated payment status', () => {
  const title = 'Sony WH-CH720N niebieskie'
  assert.equal(shopEnglish(title + ' · Media Expert. Zamówienie Z001 na 329,99 zł zapisane w symulacji.'),
    title + ' · Media Expert. Simulated order Z001 for 329.99 zł recorded.')
  assert.equal(shopEnglish(title + ' · RTV EURO AGD. Razem 329,99 zł. Dostawa bez opłat. Termin w symulacji to 2 dni.'),
    title + ' · RTV EURO AGD. Total 329.99 zł. Free delivery. Simulated delivery in 2 days.')
  assert.equal(shopEnglish('Cena w sklepie Media Expert zmieniła się z 329 zł na 449 zł. Porównaj oferty ponownie. Nie pobrano pieniędzy.'),
    'The price at Media Expert changed from 329 zł to 449 zł. Compare offers again. No money was taken.')
})

test('does not rewrite arbitrary names, malformed values, user requests or unknown qualifiers', () => {
  for (const raw of [
    '', 'Sony WH-CH720N niebieskie', 'Media Expert', 'Ola', 'Dostawa jutro? Karta G200', 'dostawa',
    'Szukam słuchawek do 400 zł', 'Odczyt ceny\n', 'Karta prywatna', 'https://example.org/Sklep',
    'Na bagaż podręczny · nieznana cecha', 'Do słuchania muzyki w drodze · Opinie (2) · Nieznany cytat.',
    'Dostawa 12,349 zł', 'Przelej 200 zł', 'Opinie · https://example.org', '1 dni', '45 dni',
    'Sklep · 399 zł z dostawą. Termin w symulacji to 2 dni. Zmienione warunki.',
  ]) assert.equal(shopEnglish(raw), undefined, raw)
})
