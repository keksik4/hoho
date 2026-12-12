import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, BadgeCheck, CalendarDays, Check, ChevronRight, CircleAlert, Clock3, LockKeyhole, MapPin, ScanLine, ShieldCheck, ShieldX, Ticket } from 'lucide-react'
import type { ResaleAction, ResaleListing, ResalePass, ResaleResult } from '../../shared/resale.ts'
import { eventDate, type EventGroup } from './eventSearch.ts'
import { resale, terms } from './resaleClient.ts'
import { describeError } from './api.ts'
import type { NegotiationProgress } from './negotiationState.ts'
import { names, pln, type Account } from './logic.ts'
import { GlassActionButton } from './glass/controls.tsx'
import { Issue, Proof } from './ui.tsx'

export type TicketProgress = NegotiationProgress
type Props = {
  user: Account
  group: EventGroup
  onBack: () => void
  onLock: (locked: boolean) => void
  onProgress: (progress: TicketProgress) => void
  onPurchase: (pass: ResalePass) => void
}

export function Pass({ pass }: { pass: ResalePass }) {
  return <article className="issued-pass" aria-label={pass.event}>
    <div><h3>{pass.event}</h3>
      <p>{eventDate(pass.day)} · {pass.city}</p>
      <p>{pass.venue} · {pass.sector}</p>
      <b>{names[pass.owner]} · {pln(pass.priceGrosz)}</b>
    </div>
    <div><Ticket aria-hidden /><strong>{pass.ticketId}</strong>v{pass.version}</div>
    <small>Wydanie testowe · {pass.orderId}</small>
  </article>
}

type Decision = Exclude<ResaleResult, { stage: 'list' | 'cancelled' }>
const labels = { verify: 'Sprawdzam bilet', prepare: 'Rezerwuję miejsce', cancel: 'Zwalniam rezerwację', confirm: 'Przenoszę bilet' }

function Reservation({ expiresAt, onExpire }: { expiresAt: string; onExpire: () => void }) {
  const end = Date.parse(expiresAt)
  const [now, setNow] = useState(Date.now)
  const seconds = Math.max(0, Math.ceil((end - now) / 1000))
  useEffect(() => {
    if (!seconds) return onExpire()
    const task = window.setTimeout(() => setNow(Date.now()), Math.max(60, end - Date.now() - 1000 * (seconds - 1)))
    return () => clearTimeout(task)
  }, [end, now, seconds, onExpire])
  return <span className="hold-clock" role="timer"><Clock3 aria-hidden />
    Rezerwacja {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
  </span>
}

function verdict(result: Decision) {
  switch (result.stage) {
    case 'blocked': return 'Zakup wstrzymany'
    case 'verified': return 'Bilet sprawdzony'
    case 'consent': return 'Bilet zarezerwowany'
    case 'purchased': return 'Bilet jest Twój'
  }
}

export function Resale({ user, group, onBack, onLock, onProgress, onPurchase }: Props) {
  const [selected, setSelected] = useState<ResaleListing>()
  const [result, setResult] = useState<Decision>()
  const [pending, setPending] = useState<keyof typeof labels>()
  const [error, setError] = useState('')
  const [uncertain, setUncertain] = useState(false)
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => { active.current?.abort(); active.current = null }, [])
  const consent = result?.stage === 'consent' ? result : undefined
  const pass = result?.stage === 'purchased' ? result.pass : undefined
  const locked = !!consent || !!pending
  const title = result && verdict(result)
  const steps = (): TicketProgress['steps'] => [
    { label: group.event, value: group.city + ' · ' + eventDate(group.day), status: 'pass' },
    ...(selected ? [{ label: 'Ogłoszenie', value: selected.ticketId + ' · ' + pln(selected.priceGrosz), status: 'pass' as const }] : []),
  ]
  function idle() {
    setError('')
    setResult(undefined)
    setSelected(undefined)
    onLock(false)
    onProgress({ busy: false, summary: 'Wybierz ofertę', checks: [], steps: steps().slice(0,1) })
  }
  function expired() {
    if (active.current || !consent) return
    setResult(undefined)
    setError('Rezerwacja wygasła. Sprawdź ofertę ponownie.')
    onLock(false)
    onProgress({ busy: false, summary: 'Rezerwacja wygasła', checks: [], steps: [...steps(), { label: 'Czas minął', value: 'Brak zakupu', status: 'warn' }] })
  }

  async function run(action: Exclude<ResaleAction, { kind: 'list' }>, offer: ResaleListing) {
    if (active.current) return
    if (action.kind === 'confirm' && (!consent || Date.now() >= Date.parse(consent.expiresAt))) return expired()
    const controller = new AbortController()
    active.current = controller
    setError('')
    setPending(action.kind)
    setSelected(offer)
    onLock(true)
    const previous = steps().slice(0,1)
    previous.push({ label: 'Ogłoszenie', value: offer.ticketId + ' · ' + pln(offer.priceGrosz), status: 'pass' })
    if (action.kind !== 'verify') previous.push({ label: 'Weryfikacja', value: 'Bilet i sprzedawca zgodni', status: 'pass' })
    if (action.kind === 'confirm' || action.kind === 'cancel') previous.push({ label: 'Rezerwacja', value: 'Miejsce zablokowane', status: 'pass' })
    const current = labels[action.kind]
    onProgress({ busy: true, checks: result?.checks ?? [], summary: current, steps: [...previous, { label: current, value: 'Rejestr testowy', status: 'active' }] })
    try {
      const response = await resale(user, action, offer, controller.signal)
      if (controller.signal.aborted) return
      if (response.stage === 'list') throw new Error('Nie udało się potwierdzić operacji.')
      if (response.stage === 'cancelled') {
        idle()
        onProgress({ busy: false, checks: [], summary: 'Rezerwacja anulowana', steps: [...previous, { label: 'Anulowano', value: 'Bez zakupu', status: 'pass' }] })
        return
      }
      setResult(response)
      onLock(response.stage === 'consent')
      if (response.stage === 'purchased') onPurchase(response.pass)
      const block = response.stage === 'blocked'
      const summary = verdict(response)
      const value = block ? response.summary : response.stage === 'consent' ? 'Czekam na Twoją zgodę' :
        response.stage === 'purchased' ? response.pass.ticketId + ' · v' + response.pass.version : 'Rejestr testowy'
      onProgress({ busy: false, checks: response.checks, summary, steps: [...previous,
        { label: summary, value, status: block ? 'block' : response.stage === 'consent' ? 'warn' : 'pass' }] })
    } catch (reason) {
      if (controller.signal.aborted) return
      const unknown = action.kind === 'confirm'
      const message = unknown ? 'Nie udało się potwierdzić zakupu. Sprawdź Moje bilety przed ponowną próbą.' : describeError(reason)
      setUncertain(unknown)
      onLock(false)
      setError(message)
      setResult(undefined)
      onProgress({ busy: false, summary: 'Brak potwierdzenia', checks: [], steps: [...previous, { label: current, value: message, status: 'warn' }] })
    } finally {
      if (!controller.signal.aborted) {
        setPending(undefined)
        active.current = null
      }
    }
  }

  return <section className="resale-view">
    <div className="ticket-tools">
      <button className="plain" type="button" disabled={locked} onClick={selected && !pass && !uncertain ? idle : onBack}>
        <ArrowLeft aria-hidden />{selected && !pass && !uncertain ? 'Inne oferty' : 'Wyniki'}
      </button>
      <span>Odsprzedaż · symulacja</span>
    </div>
    {!pass && <header className="event-heading"><h1>{group.event}</h1>
      <p><CalendarDays />{eventDate(group.day)} <MapPin />{group.city} · {group.venue}</p>
    </header>}
    {!selected ? <div className="resale-options">
      <h2>Od kogo chcesz odkupić bilet?</h2>
      {group.offers.map(offer => <button key={offer.id} type="button" aria-label={'Sprawdź bilet ' + offer.ticketId}
        className="ticket-row" onClick={() => void run({ kind: 'verify', ...terms(offer) }, offer)}>
        <span className="ticket-owner" aria-hidden>{offer.seller[0]}</span>
        <span><b>{offer.seller} · {offer.sector}</b><small>{offer.ticketId} · v{offer.version}</small></span>
        <strong>{pln(offer.priceGrosz)}</strong>
        <span className="row-action"><ScanLine aria-hidden /><span>Sprawdź</span></span>
      </button>)}
      <p className="ticket-hint"><ShieldCheck />Sprawdzimy podpis, sprzedawcę i prawo do odsprzedaży.</p>
    </div> : <div className="resale-summary" aria-live="polite">
      {!pass && <div className="selected-seat"><Ticket aria-hidden /><span>{selected.seller} · {selected.sector}<small>{selected.ticketId} · v{selected.version}</small></span>
        <strong>{pln(selected.priceGrosz)}</strong></div>}
      {pending && !result && <p className="ticket-thinking" role="status">{labels[pending]}<i/><i/><i/></p>}
      {error && <Issue message={error} />}
      {result && <div className="resale-result" data-stage={result.stage} key={result.stage}>
        <h2>{result.stage === 'blocked' ? <ShieldX /> : <BadgeCheck />}{title}</h2>
        {result.stage === 'blocked' && <p>{result.summary}</p>}
        {result.stage === 'verified' && <p>Potwierdzono w rejestrze testowym. Miejsce jest jeszcze wolne.</p>}
        {consent && <div className="reservation-line"><Reservation expiresAt={consent.expiresAt} onExpire={expired} />
          <span>Dla konta {names[user]} · płatność testowa</span></div>}
        {pass ? <><Pass pass={pass} /><p><Check />Wydano nową wersję. Poprzedni bilet stracił ważność.</p></> :
          <ul className="resale-evidence">{result.checks.filter(c => c.label !== 'Rezerwacja').map(c =>
            <li key={c.label} data-status={c.status}>
              {c.status === 'pass' ? <Check /> : <CircleAlert />} <b>{c.label}</b> {c.value}
            </li>)}</ul>}
        {pass && <Proof items={result.checks} />}
      </div>}
      <div className="resale-actions">
        {result?.stage === 'verified' && <GlassActionButton pending={!!pending} pendingLabel="Rezerwuję" icon={<LockKeyhole />}
          onClick={() => void run({ kind: 'prepare', ...terms(selected) }, selected)}>Zarezerwuj</GlassActionButton>}
        {consent && <>
          <button type="button" className="plain" disabled={!!pending} onClick={() => void run({ kind: 'cancel', proposalId: consent.proposalId }, selected)}>Anuluj</button>
          <GlassActionButton pending={!!pending} pendingLabel="Potwierdzam" icon={<Check />}
            onClick={() => void run({ kind: 'confirm', ...terms(selected), proposalId: consent.proposalId, confirmed: true }, selected)}>Potwierdź zakup</GlassActionButton>
        </>}
        {(result?.stage === 'blocked' || (error && !uncertain)) &&
          <button className="small" type="button" onClick={idle}>Wybierz inną ofertę<ChevronRight /></button>}
        {(pass || uncertain) && <button className="small" type="button" onClick={onBack}>Wróć do wyników<ChevronRight /></button>}
      </div>
    </div>}
  </section>
}
