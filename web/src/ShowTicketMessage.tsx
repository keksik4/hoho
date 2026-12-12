import type { ReactNode } from 'react'
import type { Offer, Result } from '../../shared/shop.ts'
import { MarkedText } from './ui.tsx'
import './show-ticket-message.css'

// These are quotations from the recorded conversation. Only the server
// supplies findings, with their own ranges and explanations, after the check.
const quotations = [
  { phrase: '80 Euro', first: 1, last: 1 },
  { phrase: 'Überweise sofort', first: 1, last: 1 },
  { phrase: 'direkt an mich', first: 1, last: 1 },
  { phrase: 'schicke ich dir', first: 2, last: 2 },
  { phrase: 'Screenshot', first: 3, last: 5 },
]

function readAlong(text: string, cue: number) {
  const parts: ReactNode[] = []
  let offset = 0
  for (const { phrase, first, last } of quotations) {
    const start = text.indexOf(phrase, offset)
    if (start < 0 || text.lastIndexOf(phrase) !== start) return text
    parts.push(text.slice(offset, start), <span key={phrase} className="show-quote"
      data-spoken={cue < first ? 'next' : cue <= last ? 'now' : 'past'}>{phrase}</span>)
    offset = start + phrase.length
  }
  return <>{parts}{text.slice(offset)}</>
}

export function ShowTicketMessage({ offer, result, cue }: { offer: Offer; result?: Result; cue: number }) {
  const suspect = offer.id === 'suspect'
  const lang = suspect ? 'de' : 'pl'
  const { text } = offer
  const marks = result?.highlights
  if (result && marks?.length && (!result.offer || result.offer.id === offer.id && result.offer.text === text)
    && marks.every(({ start, end }, i) => start >= (marks[i - 1]?.end ?? 0) && end > start && end <= text.length)) {
    return <div className="show-ticket-message" lang={lang}><MarkedText text={text} result={result} /></div>
  }
  const reading = !result && suspect && offer.ticketId === 'SF-204' && offer.channel === 'external'
  return <blockquote className="show-ticket-message" lang={lang}>{reading ? readAlong(text, cue) : text}</blockquote>
}
