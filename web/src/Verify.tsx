import { useState } from 'react'
import { CalendarDays, ChevronDown, MapPin, PencilLine, ScanLine, Star } from 'lucide-react'
import type { Offer, Snapshot } from '../../shared/shop.ts'
import { GlassActionButton } from './glass/controls.tsx'
import { Issue, MarkedText, Outcome } from './ui.tsx'
import type { Operation } from './useOperation.ts'
import './ticket.css'

type Props = {
  offer?: Offer
  snapshot: Snapshot
  operation: Operation
  select: (id: string) => void
  onOriginalChange?: (original: boolean) => void
}

export function Verify({ offer, snapshot, operation, select, onOriginalChange }: Props) {
  const { offers } = snapshot
  const { clear, ask, result, error, phase, refresh } = operation
  const [edited, setEdited] = useState<string>()
  const text = edited ?? offer?.text ?? ''
  const marked = !!result?.highlights?.length && text.length <= 230
  function verify() {
    if (!offer || !text.trim() || phase || refresh) return
    ask({ message: 'Sprawdź ofertę', intent: { kind: 'verify', offerId: offer.id, text } })
  }

  return (
    <section className={'task verification' + (result ? ' answered' : '')} aria-labelledby="verify-heading">
      <h2 className="sr-only" id="verify-heading">Sprawdź ofertę biletu</h2>
      {!offer ? <p role="status">Brak ofert do sprawdzenia.</p> : (
        <form className="task ticket-form" onSubmit={e => { e.preventDefault(); verify() }}>
          <div className="ticket-paper">
            <div className="ticket-header">
              <h3 key={offer.id}>
                {offer.id === 'suspect' && text === offer.text && <span>Prezent dla Oli <i>· </i></span>}{offer.event}
              </h3>
              <div className="select ticket-selector">
                <select id="offer" aria-label="Oferta" value={offer.id} onChange={e => {
                  clear()
                  setEdited(undefined)
                  onOriginalChange?.(true)
                  select(e.target.value)
                }}>
                  {offers.map(o => (
                    <option key={o.id} value={o.id}>
                      {o.ticketId} · {o.channel === 'external' ? 'Wiadomość prywatna' : 'Oficjalna kasa'}
                    </option>
                  ))}
                </select>
                <ChevronDown aria-hidden />
              </div>
            </div>
            <div className="ticket-details">
              <span><CalendarDays aria-hidden />{offer.day} · {offer.venue}</span>
              <span><MapPin aria-hidden />{offer.sector} · Brama {offer.gate} · v{offer.version}</span>
            </div>
            <div className="composer ticket-message">
              <label htmlFor="offer-message"><PencilLine aria-hidden /> Treść oferty <small id="sample-only">Tylko fikcyjne dane</small></label>
              <textarea id="offer-message" maxLength={2000} aria-label="Treść oferty" aria-describedby="sample-only" value={text} onChange={e => {
                clear()
                onOriginalChange?.(e.target.value === offer.text)
                setEdited(e.target.value)
              }} placeholder="Wklej lub wpisz wiadomość sprzedawcy" rows={result ? 2 : 3} />
              {marked && result && <MarkedText result={result} text={text} />}
            </div>
            <div className="ticket-stub" aria-hidden="true"><Star /><i /><Star /></div>
          </div>
          {!text.trim() && <p className="hint">Wpisz treść, żeby sprawdzić ofertę.</p>}
          <GlassActionButton disabled={!text.trim() || refresh} icon={<ScanLine />}
            pending={!!phase} pendingLabel={operation.syncing ? 'Odczytuję stan…' : 'Porównuję z rejestrem…'}>Sprawdź ofertę</GlassActionButton>
        </form>
      )}
      {error && <Issue message={error} retry={verify} refresh={refresh} />}
      {result && <div className="ticket-verdict" aria-live="polite">
        <Outcome result={result} text={text} inline={marked} />
        {offer && result.decision === 'allow' && snapshot.approvedOfferIds?.includes(offer.id) &&
          <p className="receipt">Zapisano {offer.ticketId} w zweryfikowanych ofertach. Opłata 0 zł.</p>}
      </div>}
    </section>
  )
}
