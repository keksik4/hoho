import { useState } from 'react'
import { ChevronDown, PencilLine, ScanLine } from 'lucide-react'
import type { Offer, Snapshot } from '../../shared/shop.ts'
import { GlassActionButton } from './glass/controls.tsx'
import { Issue, MarkedText, Outcome } from './ui.tsx'
import type { Operation } from './useOperation.ts'

type Props = { offer?: Offer; snapshot: Snapshot; operation: Operation; select: (id: string) => void }

export function Verify({ offer, snapshot, operation, select }: Props) {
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
      <div className="task-title">
        <h2 id="verify-heading">Sprawdź ofertę biletu</h2>
        {!result && <p>Wklej wiadomość sprzedawcy. Porównam ją z rejestrem festiwalu.</p>}
      </div>
      {!offer ? <p role="status">Brak ofert do sprawdzenia.</p> : (
        <form className="task" onSubmit={e => { e.preventDefault(); verify() }}>
          <div className="row">
            <label htmlFor="offer">Oferta</label>
            <div className="select">
              <select id="offer" aria-label="Oferta" value={offer.id} onChange={e => {
                clear()
                setEdited(undefined)
                select(e.target.value)
              }}>
                {offers.map(o => (
                  <option key={o.id} value={o.id}>
                    {o.ticketId} · {o.channel === 'external' ? 'Wiadomość prywatna' : 'Oficjalna kasa'}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </div>
          </div>
          {!result && <div className="admission">
            <b>{offer.event}</b>
            <span>{offer.day} · {offer.venue}</span>
            <span>{offer.sector} · Brama {offer.gate} · v{offer.version}</span>
          </div>}
          <label className="composer">
            <span>Treść oferty <PencilLine size={15} /></span>
            <textarea maxLength={2000} aria-label="Treść oferty" value={text} onChange={e => { clear(); setEdited(e.target.value) }}
              placeholder="Wklej lub wpisz wiadomość sprzedawcy" rows={result ? 2 : 3} />
            {marked && result && <MarkedText result={result} text={text} />}
          </label>
          {!text.trim() && <p className="hint">Wpisz treść, żeby sprawdzić ofertę.</p>}
          <GlassActionButton disabled={!text.trim() || refresh} icon={<ScanLine />}
            pending={!!phase} pendingLabel={operation.syncing ? 'Odczytuję stan…' : 'Porównuję z rejestrem…'}>Sprawdź ofertę</GlassActionButton>
        </form>
      )}
      {error && <Issue message={error} retry={verify} refresh={refresh} />}
      {result && <div aria-live="polite">
        <Outcome result={result} text={text} inline={marked} />
        {offer && result.decision === 'allow' && snapshot.approvedOfferIds?.includes(offer.id) &&
          <p className="receipt">Zapisano {offer.ticketId} w zweryfikowanych ofertach. Opłata 0 zł.</p>}
      </div>}
    </section>
  )
}
