import type { Offer, Result } from '../../shared/shop.ts'
import { language, serverText, t } from './i18n.ts'
import { polishLines } from './polishDialogue.ts'
import './show-ticket-message.css'

// Use the same timed lines as the audio. Offsets in the seller's original
// message belong to the server and must never be applied to a translation.
const replies = polishLines.map((line, index) => ({ ...line, index })).filter(line => line.speaker === 'leo')

export function ShowTicketMessage({ offer, result, cue }: { offer: Offer; result?: Result; cue: number }) {
  const spoken = replies.filter(line => line.index <= cue)
  const checked = result?.offer?.id === offer.id && result.offer.ticketId === offer.ticketId &&
    result.offer.version === offer.version && result.offer.text === offer.text
  const warnings = checked ? [...new Set(result?.highlights?.map(mark => serverText(mark.label)))] : []
  return <figure className="show-ticket-message" lang={language()}>
    <blockquote>{spoken.length ? spoken.map(({ id, index, pl, en }) =>
      <span key={id} className="show-quote" data-spoken={cue === index ? 'now' : 'past'}>{t(pl, en)}{' '}</span>
    ) : t('Czekam na odpowiedź Leo…', 'Waiting for Leo to reply…')}</blockquote>
    {!!warnings.length && <figcaption>{warnings.join(' ')}</figcaption>}
  </figure>
}
