// Only translate known interface messages. Product names, live sources, quotes
// and user input retain their original wording. Never send these translations back.
const messages = new Map<string, string>([
  ['Używany, sprawny. Drobne otarcie na obudowie.', 'Used, in working order. A small scuff on the case.'],
  ['Warszawa, Praga', 'Warsaw, Praga'],
  ['Strefa koncertowa A', 'Concert zone A'],
  ['Summer Festival · Strefa koncertowa A', 'Summer Festival · Concert zone A'],
])

export function translateServer(text: string): string {
  return messages.get(text) ?? text
}
