import { useState } from 'react'
import { ChevronDown, PencilLine, ScanLine } from 'lucide-react'
import type { Snapshot } from '../../shared/contract.ts'
import { GlassActionButton } from './glass/controls.tsx'
import { names, pln } from './logic.ts'
import { Issue, Outcome } from './ui.tsx'
import type { Operation } from './useOperation.ts'

type Props = { snapshot: Snapshot; operation: Operation }

export function Verify({ snapshot, operation }: Props) {
  const { offers } = snapshot
  const { clear, ask, result, error, phase, refresh } = operation
  const [id, setId] = useState(() => offers.find(o => o.id === 'suspect')?.id ?? offers[0]?.id)
  const offer = offers.find(o => o.id === id)
  const [text, setText] = useState(offer?.text ?? '')

  function verify() {
    if (!offer || !text.trim() || phase) return
    ask({ message: 'Sprawdź ofertę', intent: { kind: 'verify', offerId: offer.id, text } })
  }

  return (
    <section className={'task verification' + (result ? ' answered' : '')} aria-labelledby="verify-heading">
      <div className="task-title">
        <h1 id="verify-heading">Bilet nadal ważny<span>?</span></h1>
        {!result && <p>Sama wiadomość to za mało. Sprawdzę ją w rejestrze festiwalu.</p>}
      </div>
      {offers.length === 0 ? <p role="status">Brak ofert do sprawdzenia.</p> : (
        <form className="task" onSubmit={e => { e.preventDefault(); verify() }}>
          <div className="row">
            <label htmlFor="offer">Oferta</label>
            <div className="select">
              <select id="offer" value={id} onChange={e => {
                const next = offers.find(o => o.id === e.target.value)
                if (next) { clear(); setId(next.id); setText(next.text) }
              }}>
                {offers.map(o => (
                  <option key={o.id} value={o.id}>
                    {o.ticketId} · {o.id === 'suspect' ? 'Wiadomość prywatna' : names[o.seller] + ' · ' + pln(o.priceGrosz)}
                  </option>
                ))}
              </select>
              <ChevronDown />
            </div>
          </div>
          <label className="composer">
            <span>Treść oferty <PencilLine size={15} /></span>
            <textarea maxLength={2000} value={text} onChange={e => { clear(); setText(e.target.value) }}
              placeholder="Wklej lub wpisz wiadomość sprzedawcy" rows={result ? 2 : 3} />
          </label>
          {!text.trim() && <p className="hint">Wpisz treść, żeby sprawdzić ofertę.</p>}
          <GlassActionButton disabled={!offer || !text.trim() || refresh} icon={<ScanLine />}
            pending={!!phase} pendingLabel="Porównuję z rejestrem…">Sprawdź ofertę</GlassActionButton>
        </form>
      )}
      {error && <Issue message={error} retry={verify} refresh={refresh} />}
      {result && <div aria-live="polite"><Outcome result={result} /></div>}
    </section>
  )
}
