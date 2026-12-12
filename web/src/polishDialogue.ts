export type Caller = 'guide' | 'leo'

// The sender's original message and receipt stay untouched. Each turn in
// this call is a single cue, including the refusal after Leo's final reply.
const script = [
  { id: 'guide-1', speaker: 'guide', durationMs: 4400,
    pl: 'Dzień dobry, tu asystent sHoHop. Bilet na Summer Festival jest aktualny?',
    en: 'Hi, this is the sHoHop assistant. Is the Summer Festival ticket still available?' },
  { id: 'leo-1', speaker: 'leo', durationMs: 2900,
    pl: 'Tak, osiemdziesiąt euro. Przelej od razu.',
    en: 'Yes, 80 euros. Transfer the money right away.' },
  { id: 'guide-2', speaker: 'guide', durationMs: 1800,
    pl: 'Jak przekażesz mi bilet?',
    en: 'How will you send me the ticket?' },
  { id: 'leo-2', speaker: 'leo', durationMs: 2600,
    pl: 'Wyślę ci zrzut ekranu. To wystarczy.',
    en: 'I’ll send you a screenshot. That’s enough.' },
  { id: 'guide-3', speaker: 'guide', durationMs: 4400,
    pl: 'Festiwal umożliwia oficjalny transfer. Przekażesz bilet przez stronę?',
    en: 'The festival supports official transfers. Can you transfer it on their website?' },
  { id: 'leo-3', speaker: 'leo', durationMs: 2500,
    pl: 'Nie. Tylko zrzut. Kupujesz czy nie?',
    en: 'No. Screenshot only. Are you buying it or not?' },
  { id: 'guide-4', speaker: 'guide', durationMs: 3200,
    pl: 'Nie, dziękuję. Bez oficjalnego transferu rezygnuję.',
    en: 'No, thanks. I’ll pass without an official transfer.' },
] as const

// Optional, bundled at build time. Never request a missing manifest, and
// never substitute the German recordings for the Polish conversation.
const files = import.meta.glob<unknown>('../public/dialogue/pl/manifest.json', { eager: true, import: 'default' })

function recordedTimes(data: unknown) {
  if (!data || typeof data !== 'object' || !('lines' in data) ||
      !Array.isArray(data.lines) || data.lines.length !== script.length) return
  const times: number[] = []
  for (const [i, line] of script.entries()) {
    const source = data.lines[i]
    if (source?.id !== line.id || source.speaker !== line.speaker || source.pl !== line.pl ||
        source.audio !== '/dialogue/pl/' + line.id + '.mp3' || !Number.isSafeInteger(source.durationMs) ||
        source.durationMs < 350 || source.durationMs > 30_000) return
    times.push(source.durationMs)
  }
  return times
}

const timings = recordedTimes(Object.values(files)[0])
export const polishRecording = !!timings
export const polishLines = script.map((line, i) => ({
  ...line, durationMs: timings?.[i] ?? line.durationMs, audio: '/dialogue/pl/' + line.id + '.mp3',
}))
