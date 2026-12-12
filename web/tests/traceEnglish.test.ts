import test from 'node:test'
import assert from 'node:assert/strict'
import { traceEnglish } from '../src/traceEnglish.ts'

function translations(pairs: [string, string][]) {
  for (const [source, expected] of pairs) assert.equal(traceEnglish(source), expected, source)
}

test('znane etapy strumienia rozróżniają szukanie, potrzebę zgody, zapis i przerwanie', () => {
  translations([
    ['Sesja', 'Session'],
    ['Uprawnienia sprawdzone', 'Permissions checked'],
    ['Analiza prośby', 'Reading your request'],
    ['Bez dostępu do portfela', 'No wallet access'],
    ['Rozpoznano', 'Request type'],
    ['Wyszukiwanie w sieci', 'Web search'],
    ['Liczba wyników · 12', 'Results · 12'],
    ['Czeka na zgodę', 'Awaiting approval'],
    ['Zakup zapisany', 'Purchase recorded'],
    ['Wpis na liście sprawdzonych', 'Added to verified offers'],
    ['Dostęp przekazany', 'Access transferred'],
    ['Bez zmiany portfela', 'Wallet unchanged'],
    ['Nie zapisano operacji', 'No action recorded'],
    ['Zmienione wpisy: 0', 'Records changed · 0'],
  ])
})

test('koszt dostawy, dolna granica cen i kwoty po użyciu karty pozostają rozróżnialne', () => {
  translations([
    ['Sprawdzono 1 ofertę', '1 offer checked'],
    ['Sprawdzono 2 oferty · od 129,99 zł', '2 offers checked · from 129,99 zł'],
    ['Sprawdzono 15 ofert · od 1\u00a0299\u00a0zł · dostawa do sprawdzenia', '15 offers checked · from 1\u00a0299\u00a0zł · check delivery costs'],
    ['199 zł · dostawa do sprawdzenia', '199 zł · check delivery costs'],
    ['219 zł · dostawa 12,99 zł', '219 zł · delivery 12,99 zł'],
    ['429 zł · darmowa dostawa', '429 zł · free delivery'],
    ['189\u00a0zł z 200\u00a0zł', '189\u00a0zł of 200\u00a0zł'],
    ['Karta Media Expert', 'Media Expert card'],
    ['Media Expert · po użyciu karty dopłata 0 zł', 'Media Expert · due after gift card 0 zł'],
    ['Empik · po użyciu karty dopłata 10,5 zł', 'Empik · due after gift card 10,5 zł'],
    ['12,99 zł · symulacja 1 dzień', '12,99 zł · 1 day in simulation'],
    ['0 zł · symulacja 2 dni', '0 zł · 2 days in simulation'],
    ['209 zł z wysyłką za 14,99 zł · poza zamówieniem', '209 zł including 14,99 zł delivery · not in this order'],
  ])
})

test('etykiety porównania zachowują nazwę sklepu i rozmiar próbki opinii', () => {
  translations([
    ['Cena · x-kom', 'Price · x-kom'],
    ['Opinie · Media Expert (10)', 'Reviews · Media Expert (10)'],
    ['Opinie · RTV EURO AGD', 'Reviews · RTV EURO AGD'],
    ['Oceny · Czytio.pl', 'Ratings · Czytio.pl'],
    ['4,6/5 · liczba ocen 35', '4.6/5 · 35 ratings'],
    ['5/5 · liczba ocen 1', '5/5 · 1 rating'],
    ['4,99/5 · liczba ocen 10\u00a0200', '4.99/5 · 10\u00a0200 ratings'],
    ['2 · wybrano Kaufland / SuperTechPL', '2 · selected Kaufland / SuperTechPL'],
    ['Brzmienie lub bas chwali 7 z 10 osób.', '7 of 10 reviewers liked the sound or bass.'],
  ])
})

test('brak podstawień w nazwach, cytatach, adresach, identyfikatorach i niepełnych komunikatach', () => {
  for (const source of [
    '', 'JBL Tune 730BT czarne', 'Media Expert', '80 Euro', 'https://example.test/Anulowano', 'SF-204',
    'Mój prezent · Karta Media Expert', 'Sprawdzono 1 ofertę · od', 'Sprawdzono 2 oferty · od 100 zł dopłać 15 zł',
    'Karta bez nazwy', 'Cena · Inny sklep', 'Cena · CzytioXpl', 'Opinie · Media Expert (10) tekst',
    '5,2/5 · liczba ocen 10', '4/5 · liczba ocen 0',
    '1 zł · dostawa -7 zł', '1 zł · darmowa dostawa\nPotwierdzono', 'Zmienione wpisy: x', '0 zł',
  ]) assert.equal(traceEnglish(source), undefined, source)
})
