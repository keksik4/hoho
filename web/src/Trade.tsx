import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowRightLeft, ChevronDown, Clock3, Minus, PencilLine, Plus, Search, Send, Ticket } from 'lucide-react'
import type { Proposal, Snapshot } from '../../shared/contract.ts'
import { GlassActionButton, GlassSlideToConfirm } from './glass/controls.tsx'
import { budget, names, pln } from './logic.ts'
import type { Account, Stop } from './logic.ts'
import { flyTicket } from './motion.ts'
import { Issue, Outcome, Proof } from './ui.tsx'
import type { Operation } from './useOperation.ts'

type Props = {
  step: 'buy' | 'transfer'
  snapshot: Snapshot
  operation: Operation
  move: (next: Stop) => void
  switchTo: (user: Account) => void
}

function Budget({ value, change }: { value: string; change: (amount: string) => void }) {
  const valid = budget(value)
  const amount = (valid || 0) / 100
  const adjust = (delta: number) => change(String(Math.round(Math.min(100000, Math.max(.01, amount + delta)) * 100) / 100).replace('.', ','))
  const progress = Math.min(1, amount / 600)
  return (
    <div className="budget">
      <div className="row">
        <label htmlFor="budget">Twój limit</label>
        <div className="digits">
          <button type="button" className="adjust" aria-label="Zmniejsz limit o 50 zł" onClick={() => adjust(-50)}><Minus /></button>
          <div className="amount">
            <input id="budget" aria-label="Limit w zł" value={value} inputMode="decimal" maxLength={9}
              onChange={event => change(event.target.value)} aria-invalid={!valid} size={Math.max(3, value.length)} />
            <span>zł</span>
          </div>
          <button type="button" className="adjust" aria-label="Zwiększ limit o 50 zł" onClick={() => adjust(50)}><Plus /></button>
        </div>
      </div>
      <input type="range" min="0" max="600" step="5" aria-label="Suwak limitu" aria-valuetext={pln(valid || 0)}
        className="meter" style={{ backgroundSize: (progress * 100) + '% 100%' }}
        value={Math.round(progress * 600)} onChange={event => change(String(Math.max(1, Number(event.target.value))))} />
      {!valid && <p className="hint" role="alert">Podaj kwotę od 0,01 do 100 000 zł.</p>}
    </div>
  )
}

function Consent({ proposal, operation }: { proposal: Proposal; operation: Operation }) {
  const { phase, resolve } = operation
  const [expires, setExpires] = useState(false)
  const buy = proposal.intent.kind === 'buy'
  const time = new Date(proposal.expiresAt)
  useEffect(() => {
    const timer = setTimeout(() => setExpires(true), Math.max(0, Date.parse(proposal.expiresAt) - Date.now()))
    return () => clearTimeout(timer)
  }, [proposal.expiresAt])
  return (
    <section className="consent" aria-label="Decyzja" data-testid="decision" data-decision="review"
      data-reason={operation.result?.evidence.reason}>
      <div className="row">
        <span className="label"><Ticket />{proposal.ticketId} · v{proposal.version}</span>
        <span className="time"><Clock3 size={15} />do {time.toLocaleTimeString('pl-PL')}</span>
      </div>
      <h1>{buy ? 'Potwierdzasz zakup?' : 'Przekazujesz bilet?'}</h1>
      <p className="summary">{proposal.summary}</p>
      <div className="total row">
        <span>{proposal.intent.kind === 'buy' ? 'Z limitu ' + pln(proposal.intent.limitGrosz) : 'Odbiorca'}</span>
        <strong>{proposal.intent.kind === 'buy' ? pln(proposal.priceGrosz!) : names[proposal.intent.recipient]}</strong>
      </div>
      <Proof items={operation.result?.checks ?? operation.result?.evidence.checks} />
      {expires ? <p role="status">Czas minął. Anuluj i poproś o nową propozycję.</p> : (
        <GlassSlideToConfirm label="Przesuń, by potwierdzić" disabled={!!phase} onConfirm={() => resolve('confirm')} />
      )}
      <div className="confirm-actions">
        <button type="button" className="plain" disabled={!!phase} onClick={() => resolve('cancel')}>
          {phase === 'cancel' ? 'Anuluję…' : 'Anuluj'}
        </button>
        <button type="button" className="small" disabled={!!phase || expires} onClick={() => resolve('confirm')}>
          {phase === 'confirm' ? 'Zapisuję…' : buy ? 'Potwierdź zakup' : 'Potwierdź przekazanie'}
        </button>
      </div>
    </section>
  )
}

export function Trade({ step, snapshot, operation, move, switchTo }: Props) {
  const { wallet } = snapshot
  const { phase, result, error, refresh, ask, clear } = operation
  const buy = step === 'buy'
  const [amount, setAmount] = useState('400')
  const [ticketId, setTicketId] = useState(() => wallet.tickets.find(t => t.id === 'T200')?.id ?? wallet.tickets[0]?.id ?? '')
  const recipient = wallet.user === 'max' ? 'ola' : 'max'
  const [edited, setEdited] = useState<string>()
  const message = edited ?? (buy ? `Znajdź mi bilet na festiwal do ${amount} zł.`
    : `Przekaż mój bilet ${ticketId} ${recipient === 'ola' ? 'Oli' : 'Maxowi'}.`)
  const limit = budget(amount)
  const offer = snapshot.offers.find(o => o.id === 'verified')
  const noTicket = !wallet.tickets.some(t => t.id === ticketId)
  const invalid = !message.trim() || (buy ? !limit || !offer : noTicket)
  const from = useRef<DOMRect | null>(null)
  const origin = useRef<HTMLDivElement>(null)
  const success = result?.decision === 'allow' && result.evidence.writes > 0
  useEffect(() => {
    const ticket = document.querySelector<HTMLElement>('.passes')
    if (result?.proposal && origin.current && ticket) {
      from.current = (buy ? origin.current : ticket).getBoundingClientRect()
    }
    if (success && from.current && ticket && origin.current) {
      const to = buy ? ticket : document.querySelector<HTMLElement>('.account') ?? origin.current
      flyTicket(from.current, to.getBoundingClientRect())
      from.current = null
    }
  }, [buy, result, success])

  function submit() {
    if (invalid || phase || refresh) return
    if (buy && offer && limit) {
      ask({ message, intent: { kind: 'buy', offerId: offer.id, limitGrosz: limit } })
    } else if (!buy) {
      ask({ message, intent: { kind: 'transfer', ticketId, recipient } })
    }
  }

  return (
    <div className="trade" ref={origin}>
      {result?.proposal ? <Consent operation={operation} proposal={result.proposal} /> : success ? (
        <div className="task success" aria-live="polite">
          <h1>{buy ? 'Zakup zatwierdzony' : 'Dostęp przekazany'}</h1>
          <Outcome result={result} />
          {buy ? <GlassActionButton onClick={() => move('transfer')}>Przekaż bilet</GlassActionButton> : (
            <GlassActionButton icon={<ArrowRightLeft />} onClick={() => switchTo(recipient)}>
              {recipient === 'ola' ? 'Sprawdź portfel Oli' : 'Sprawdź portfel Maxa'}
            </GlassActionButton>
          )}
          <button className="plain" type="button" onClick={clear}>Nowa prośba</button>
        </div>
      ) : (
        <form className="task" onSubmit={event => { event.preventDefault(); submit() }}>
          <div className="task-title">
            <h1>{buy ? 'W limicie' : 'Kto ma dostęp'}<span>?</span></h1>
            <p>{buy ? 'Agent sprawdzi cenę z opłatami. Tylko Ty możesz zatwierdzić zakup.' : 'Po Twojej zgodzie odbiorca dostanie bilet, a Twoja wersja straci ważność.'}</p>
          </div>
          {!buy && !wallet.tickets.length ? (
            <div className="empty">
              <p>Ten portfel jest pusty. Wybierz inne konto lub kup bilet.</p>
              <button type="button" className="small" onClick={() => move('buy')}>Wróć do kasy <ArrowRight /></button>
            </div>
          ) : (
            <>
              {buy ? <Budget value={amount} change={value => { clear(); setAmount(value) }} /> : (
                <div className="pair">
                  <label>Bilet
                    <span className="select">
                      <select value={ticketId} onChange={e => { clear(); setTicketId(e.target.value) }}>
                        {wallet.tickets.map(pass => <option value={pass.id} key={pass.id}>{pass.id} · v{pass.version}</option>)}
                      </select>
                      <ChevronDown />
                    </span>
                  </label>
                  <ArrowRight aria-hidden />
                  <label>Odbiorca
                    <span className="select">
                      <select value={recipient} onChange={clear}>
                        <option value={recipient}>{names[recipient]}</option>
                      </select>
                      <ChevronDown />
                    </span>
                  </label>
                </div>
              )}
              <label className="composer">
                <span>Twoja prośba <PencilLine size={15} /></span>
                <textarea rows={2} maxLength={2000} aria-label={buy ? 'Prośba o zakup' : 'Prośba o przekazanie'}
                  placeholder="Napisz własną prośbę do agenta" value={message}
                  onChange={event => { clear(); setEdited(event.target.value) }} />
              </label>
              <GlassActionButton disabled={invalid || refresh} pending={!!phase} pendingLabel={buy ? 'Szukam biletu…' : 'Sprawdzam bilet…'}
                icon={buy ? <Search /> : <Send />}>{buy ? 'Znajdź bilet' : 'Przygotuj przekazanie'}</GlassActionButton>
            </>
          )}
          {error && <Issue message={error} retry={submit} refresh={refresh} />}
          {result && <div aria-live="polite"><Outcome result={result} /></div>}
        </form>
      )}
    </div>
  )
}
