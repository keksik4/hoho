import type { Dialogue, DialogueLine } from '../../shared/contract.ts'

const validText = (v: unknown) => typeof v === 'string' && v.trim().length > 0
const validTime = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0

export function isDialogue(value: unknown): value is Dialogue {
  if (!value || typeof value !== 'object' || !('lines' in value)) return false
  const lines = value.lines
  return Array.isArray(lines) && lines.length > 0 && lines.every(line => {
    if (!line || !validText(line.id) || !validText(line.de) || !validText(line.pl)
      || (line.speaker !== 'fan' && line.speaker !== 'guide') || typeof line.audio !== 'string'
      || !/^\/dialogue\/[\w-]+\.mp3$/.test(line.audio)) return false
    if (line.durationMs !== undefined && !validTime(line.durationMs)) return false
    if (line.cues === undefined) return true
    if (!Array.isArray(line.cues)) return false
    let last = -1
    for (const cue of line.cues) {
      if (!cue || !validText(cue.de) || !validText(cue.pl) || !validTime(cue.atMs)
        || cue.atMs <= last || (line.durationMs && cue.atMs >= line.durationMs)) return false
      last = cue.atMs
    }
    return true
  })
}

export function caption(line: DialogueLine, ms: number) {
  return line.cues?.findLast(cue => cue.atMs <= ms) ?? line
}
