import { ticketEnglish } from './ticketText.ts'

// Only translate known interface messages. Product names, live sources, quotes
// and user input retain their original wording. Never send these translations back.
const messages = new Map<string, string>([
  ['Używany, sprawny. Drobne otarcie na obudowie.', 'Used, in working order. A small scuff on the case.'],
  ['Warszawa, Praga', 'Warsaw, Praga'],
])

export function translateServer(text: string): string {
  return messages.get(text) ?? ticketEnglish(text) ?? text
}
