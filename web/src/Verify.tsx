import { useEffect, useState } from 'react'
import { ChevronDown, ScanLine } from 'lucide-react'
import type { Result, Snapshot } from '../../shared/contract.ts'
import { api, describeError, latestRequest } from './api.ts'
import { Busy, Issue, Outcome, names, pln } from './ui.tsx'

type Props = {
  snapshot: Snapshot
  update: (next: Snapshot) => void
}

export function Verify({ snapshot, update }: Props) {
  const { offers, wallet } = snapshot
  const [id, setId] = useState(() => offers.find(o => o.id === 'suspect')?.id ?? offers[0]?.id)
  const offer = offers.find(o => o.id === id)
  const [text, setText] = useState(offer?.text ?? '')
  const [result, setResult] = useState<Result>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [requests] = useState(latestRequest)
  useEffect(() => requests.cancel, [requests])

  function edit(value: string) {
    requests.cancel()
    setBusy(false)
    setResult(undefined)
    setError('')
    setText(value)
  }

  async function verify() {
    if (!offer || !text.trim() || busy) return
    const task = requests.begin()
    setBusy(true)
    setError('')
    setResult(undefined)
    try {
      const answer = await api.agent({
        message: 'Sprawdź ofertę',
        intent: { kind: 'verify', offerId: offer.id, text },
      }, task.signal)
      if (!task.current()) return
      const next = await api.state(task.signal)
      if (!task.current()) return
      if (next.wallet.user === wallet.user) setResult(answer)
      update(next)
    } catch (reason) {
      if (task.current()) setError(describeError(reason))
    } finally {
      if (task.current()) setBusy(false)
    }
  }

  return (
    <section className="task" aria-labelledby="verify-heading">
      <h1 id="verify-heading">Czy ten bilet jest ważny?</h1>
      <p className="intro">Porównaj wiadomość sprzedawcy z rejestrem festiwalu.</p>
      {offers.length === 0 ? <p role="status">Brak ofert do sprawdzenia.</p> : (
        <form onSubmit={e => { e.preventDefault(); void verify() }}>
          <div className="row">
            <label htmlFor="offer">Oferta</label>
            <div className="select">
              <select id="offer" value={id} onChange={e => {
                const next = offers.find(o => o.id === e.target.value)
                if (next) { setId(next.id); edit(next.text) }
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
          <div className="field">
            <label htmlFor="offer-text">Treść oferty</label>
            <textarea id="offer-text" value={text} onChange={e => edit(e.target.value)}
              placeholder="Wklej lub wpisz wiadomość sprzedawcy" rows={3} />
          </div>
          {text.trim() === '' && <p className="hint">Wpisz treść, żeby sprawdzić ofertę.</p>}
          <button type="submit" className="primary" disabled={!offer || !text.trim() || busy}>
            <ScanLine />Sprawdź ofertę
          </button>
        </form>
      )}
      <div aria-live="polite">
        {busy && <Busy>Porównuję ofertę z rejestrem…</Busy>}
        {error && <Issue message={error} retry={verify} />}
        {result && <Outcome result={result} />}
      </div>
    </section>
  )
}
