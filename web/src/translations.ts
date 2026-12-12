import { shopEnglish } from './shopEnglish.ts'
import { traceEnglish } from './traceEnglish.ts'
import { ticketEnglish } from './ticketText.ts'

// Only translate known interface messages. Product names, live sources, quotes
// and user input retain their original wording. Never send these translations back.
const messages = new Map<string, string>([
  ['JBL Tune 730BT czarne', 'JBL Tune 730BT Black'],
  ['Sony WH-CH720N niebieskie', 'Sony WH-CH720N Blue'],
  ['Dopłata poza OLX', 'Off-platform fee'],
  ['Warszawa, Wola', 'Warsaw, Wola'],
  ['Warszawa, Mokotów', 'Warsaw, Mokotów'],
  ['Serwer nie odpowiedział na czas.', 'The server took too long to respond.'],
  ['Brak połączenia z serwerem. Sprawdź, czy działa lokalne API.', 'Cannot reach the server. Check that the local API is running.'],
  ['Serwer zwrócił niepełne dane. Odśwież widok.', 'The server returned incomplete data. Refresh the page.'],
  ['Nie udało się wykonać operacji.', 'Could not complete the request.'],
  ['Używany, sprawny. Drobne otarcie na obudowie.', 'Used, in working order. A small scuff on the case.'],
  ['Warszawa, Praga', 'Warsaw, Praga'],
])

export function translateServer(text: string): string {
  return messages.get(text) ?? ticketEnglish(text) ?? traceEnglish(text) ?? shopEnglish(text) ?? text
}
