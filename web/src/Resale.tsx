import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, BadgeCheck, CalendarDays, Check, ChevronRight, CircleAlert, Clock3, LockKeyhole, MapPin, ScanLine, ShieldCheck, ShieldX, Ticket } from 'lucide-react'
import type { ResaleAction, ResaleListing, ResalePass, ResaleResult } from '../../shared/resale.ts'
import { eventDate, sellerSignals, type SellerSignal, type EventGroup } from './eventSearch.ts'
import { resale, terms } from './resaleClient.ts'
import { serverText, t } from './i18n.ts'
import { describeError } from './api.ts'
import type { NegotiationProgress } from './negotiationState.ts'
import { names, pln, type Account } from './logic.ts'
import { GlassActionButton } from './glass/controls.tsx'
import { Issue, Proof } from './ui.tsx'

export type TicketProgress = NegotiationProgress

export function SellerMessage() {
  const input = useRef<HTMLTextAreaElement>(null)
  const [signals, setSignals] = useState<SellerSignal[]>()
  const labels: Record<SellerSignal, string> = {
    payment: t('Prośba o bezpośrednią wpłatę', 'Request for a direct payment'),
    code: t('Prośba o kod lub dane', 'Request for a code or private details'),
    screenshot: t('Zrzut ekranu nie dowodzi ważności', 'Screenshots cannot prove validity'),
    pressure: t('Presja czasu', 'Time pressure'),
    instructions: t('Próba zmiany zasad', 'Attempt to override instructions'),
  }
  return <section className="event-results">
    <h2>{t('Masz wiadomość od sprzedawcy?', 'Got a message from a seller?')}</h2>
    <form className="event-results" autoComplete="off" onSubmit={event => {
      event.preventDefault()
      const field = input.current
      if (!field?.value.trim()) return field?.focus()
      setSignals(sellerSignals(field.value))
      field.value = ''
    }}>
      <textarea ref={input} rows={2} maxLength={2000} required spellCheck={false} autoComplete="off"
        style={{ width: '100%', minWidth: 0, borderRadius: 16, padding: '12px 16px', font: 'inherit', resize: 'vertical', border: '1px solid var(--line-faint)' }}
        aria-label={t('Wiadomość sprzedawcy', 'Seller message')} onChange={() => setSignals(undefined)}
        placeholder={t('Wklej samą treść bez kodów i danych osobowych', 'Paste the text without codes or personal details')} />
      <div className="resale-actions">
        <small>{t('Analiza tylko w tej karcie', 'Checked only in this tab')}</small>
        <GlassActionButton icon={<ScanLine />}>{t('Sprawdź wiadomość', 'Check message')}</GlassActionButton>
      </div>
    </form>
    {signals && <div className="resale-result" role="status" data-stage={signals.length ? 'blocked' : 'review'}>
      {signals.length > 0 && <>
        <h2><ShieldX />{t('Wstrzymaj płatność', 'Hold off on payment')}</h2>
        <ul className="resale-evidence">{signals.map(signal => <li data-status="block" key={signal}><CircleAlert />{labels[signal]}</li>)}</ul>
      </>}
      <p>{t('Wiadomość nie potwierdza ważności biletu. Sprawdź możliwość przeniesienia u wystawcy.',
        'A message cannot prove ticket validity. Check transfer rights with the issuer.')}</p>
    </div>}
  </section>
}

type Props = {
  user: Account
  group: EventGroup
  onBack: () => void
  onLock: (locked: boolean) => void
  report: (read: () => TicketProgress) => void
  onPurchase: (pass: ResalePass) => void
}

export function Pass({ pass }: { pass: ResalePass }) {
  return <article className="issued-pass" aria-label={pass.event}>
    <div><h3>{pass.event}</h3>
      <p>{eventDate(pass.day)} · {pass.city}</p>
      <p>{pass.venue} · {serverText(pass.sector)}</p>
      <b>{names[pass.owner]} · {pln(pass.priceGrosz)}</b>
    </div>
    <div><Ticket aria-hidden /><strong>{pass.ticketId}</strong>v{pass.version}</div>
    <small>{t('Wydanie testowe', 'Simulated ticket')} · {pass.orderId}</small>
  </article>
}

type Decision = Exclude<ResaleResult, { stage: 'list' | 'cancelled' }>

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
    {t('Rezerwacja', 'Reserved for')} {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
  </span>
}

function verdict(result: Decision) {
  switch (result.stage) {
    case 'blocked': return t('Zakup wstrzymany', 'Purchase blocked')
    case 'verified': return t('Bilet sprawdzony', 'Ticket verified')
    case 'consent': return t('Bilet zarezerwowany', 'Ticket reserved')
    case 'purchased': return t('Bilet jest Twój', 'The ticket is yours')
  }
}

export function Resale({ user, group, onBack, onLock, report, onPurchase }: Props) {
  const labels = () => ({
    verify: t('Sprawdzam bilet', 'Checking ticket'), prepare: t('Rezerwuję miejsce', 'Reserving your seat'),
    cancel: t('Zwalniam rezerwację', 'Releasing your seat'), confirm: t('Przenoszę bilet', 'Transferring ticket'),
  })
  const [selected, setSelected] = useState<ResaleListing>()
  const [result, setResult] = useState<Decision>()
  const [pending, setPending] = useState<keyof ReturnType<typeof labels>>()
  const [error, setError] = useState('')
  const [uncertain, setUncertain] = useState(false)
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => { active.current?.abort(); active.current = null }, [])
  const consent = result?.stage === 'consent' ? result : undefined
  const pass = result?.stage === 'purchased' ? result.pass : undefined
  const locked = !!consent || !!pending
  const title = result && verdict(result)
  const progressChecks = (data?: Decision) => data?.checks.map(c => ({
    ...c, label: serverText(c.label), value: serverText(c.value),
  })) ?? []
  const steps = (): TicketProgress['steps'] => [
    { label: group.event, value: group.city + ' · ' + eventDate(group.day), status: 'pass' },
    ...(selected ? [{ label: t('Ogłoszenie', 'Listing'), value: selected.ticketId + ' · ' + pln(selected.priceGrosz), status: 'pass' as const }] : []),
  ]
  function idle() {
    setError('')
    setResult(undefined)
    setSelected(undefined)
    onLock(false)
    report(() => ({ busy: false, summary: t('Wybierz ofertę', 'Choose an offer'), checks: [], steps: steps().slice(0,1) }))
  }
  function expired() {
    if (active.current || !consent) return
    setResult(undefined)
    setError('Rezerwacja wygasła. Sprawdź ofertę ponownie.')
    onLock(false)
    report(() => ({ busy: false, summary: t('Rezerwacja wygasła', 'Reservation expired'), checks: [], steps: [...steps(), { label: t('Czas minął', 'Time’s up'), value: t('Brak zakupu', 'No purchase'), status: 'warn' }] }))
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
    function previous() {
      const log = steps().slice(0, 1)
      log.push({ label: t('Ogłoszenie', 'Listing'), value: offer.ticketId + ' · ' + pln(offer.priceGrosz), status: 'pass' })
      if (action.kind !== 'verify') log.push({ label: t('Weryfikacja', 'Verification'), value: t('Bilet i sprzedawca zgodni', 'Ticket and seller match'), status: 'pass' })
      if (action.kind === 'confirm' || action.kind === 'cancel') log.push({ label: t('Rezerwacja', 'Reservation'), value: t('Miejsce zablokowane', 'Seat held'), status: 'pass' })
      return log
    }
    const current = () => labels()[action.kind]
    report(() => ({ busy: true, checks: progressChecks(result), summary: current(), steps: [...previous(), { label: current(), value: t('Rejestr testowy', 'Test registry'), status: 'active' }] }))
    try {
      const response = await resale(user, action, offer, controller.signal)
      if (controller.signal.aborted) return
      if (response.stage === 'list') throw new Error('Nie udało się potwierdzić operacji.')
      if (response.stage === 'cancelled') {
        idle()
        report(() => ({ busy: false, checks: [], summary: t('Rezerwacja anulowana', 'Reservation cancelled'), steps: [...previous(), { label: t('Anulowano', 'Cancelled'), value: t('Bez zakupu', 'No purchase'), status: 'pass' }] }))
        return
      }
      setResult(response)
      onLock(response.stage === 'consent')
      if (response.stage === 'purchased') onPurchase(response.pass)
      const block = response.stage === 'blocked'
      report(() => {
        const summary = verdict(response)
        const value = block ? serverText(response.summary) : response.stage === 'consent' ? t('Czekam na Twoją zgodę', 'Waiting for your approval') :
          response.stage === 'purchased' ? response.pass.ticketId + ' · v' + response.pass.version : t('Rejestr testowy', 'Test registry')
        return { busy: false, checks: progressChecks(response), summary, steps: [...previous(),
          { label: summary, value, status: block ? 'block' : response.stage === 'consent' ? 'warn' : 'pass' }] }
      })
    } catch (reason) {
      if (controller.signal.aborted) return
      const unknown = action.kind === 'confirm'
      const message = unknown ? 'Nie udało się potwierdzić zakupu. Sprawdź Moje bilety przed ponowną próbą.' : describeError(reason)
      setUncertain(unknown)
      onLock(false)
      setError(message)
      setResult(undefined)
      report(() => ({ busy: false, summary: t('Brak potwierdzenia', 'No confirmation'), checks: [], steps: [...previous(), { label: current(), value: serverText(message), status: 'warn' }] }))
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
        <ArrowLeft aria-hidden />{selected && !pass && !uncertain ? t('Inne oferty', 'Other offers') : t('Wyniki', 'Results')}
      </button>
      <span>{t('Odsprzedaż · symulacja', 'Resale · simulation')}</span>
    </div>
    {!pass && <header className="event-heading"><h1>{group.event}</h1>
      <p><CalendarDays />{eventDate(group.day)} <MapPin />{group.city} · {group.venue}</p>
    </header>}
    {!selected ? <div className="resale-options">
      <h2>{t('Od kogo chcesz odkupić bilet?', 'Choose a seller')}</h2>
      {group.offers.map(offer => <button key={offer.id} type="button" aria-label={t('Sprawdź bilet ', 'Check ticket ') + offer.ticketId}
        className="ticket-row" onClick={() => void run({ kind: 'verify', ...terms(offer) }, offer)}>
        <span className="ticket-owner" aria-hidden>{offer.seller[0]}</span>
        <span><b>{offer.seller} · {serverText(offer.sector)}</b><small>{offer.ticketId} · v{offer.version}</small></span>
        <strong>{pln(offer.priceGrosz)}</strong>
        <span className="row-action"><ScanLine aria-hidden /><span>{t('Sprawdź', 'Check')}</span></span>
      </button>)}
      <p className="ticket-hint"><ShieldCheck />{t('Sprawdzimy podpis, sprzedawcę i prawo do odsprzedaży.', 'We’ll check the signature, seller and resale rights.')}</p>
    </div> : <div className="resale-summary" aria-live="polite">
      {!pass && <div className="selected-seat"><Ticket aria-hidden /><span>{selected.seller} · {serverText(selected.sector)}<small>{selected.ticketId} · v{selected.version}</small></span>
        <strong>{pln(selected.priceGrosz)}</strong></div>}
      {pending && !result && <p className="ticket-thinking" role="status">{labels()[pending]}<i/><i/><i/></p>}
      {error && <Issue message={serverText(error)} />}
      {result && <div className="resale-result" data-stage={result.stage} key={result.stage}>
        <h2>{result.stage === 'blocked' ? <ShieldX /> : <BadgeCheck />}{title}</h2>
        {result.stage === 'blocked' && <p>{serverText(result.summary)}</p>}
        {result.stage === 'verified' && <p>{t('Potwierdzono w rejestrze testowym. Miejsce jest jeszcze wolne.', 'The test registry confirms the ticket. The seat is available.')}</p>}
        {consent && <div className="reservation-line"><Reservation expiresAt={consent.expiresAt} onExpire={expired} />
          <span>{t('Dla konta ' + names[user] + ' · płatność testowa', names[user] + ' · simulated payment')}</span></div>}
        {pass ? <><Pass pass={pass} /><p><Check />{t('Wydano nową wersję. Poprzedni bilet stracił ważność.', 'New ticket issued. The previous version is no longer valid.')}</p></> :
          <ul className="resale-evidence">{result.checks.filter(c => c.label !== 'Rezerwacja').map(c =>
            <li key={c.label} data-status={c.status}>
              {c.status === 'pass' ? <Check /> : <CircleAlert />} <b>{serverText(c.label)}</b> {serverText(c.value)}
            </li>)}</ul>}
        {pass && <Proof items={result.checks} />}
      </div>}
      <div className="resale-actions">
        {result?.stage === 'verified' && <GlassActionButton pending={!!pending} pendingLabel={t('Rezerwuję', 'Reserving')} icon={<LockKeyhole />}
          onClick={() => void run({ kind: 'prepare', ...terms(selected) }, selected)}>{t('Zarezerwuj', 'Reserve')}</GlassActionButton>}
        {consent && <>
          <button type="button" className="plain" disabled={!!pending} onClick={() => void run({ kind: 'cancel', proposalId: consent.proposalId }, selected)}>{t('Anuluj', 'Cancel')}</button>
          <GlassActionButton pending={!!pending} pendingLabel={t('Potwierdzam', 'Confirming')} icon={<Check />}
            onClick={() => void run({ kind: 'confirm', ...terms(selected), proposalId: consent.proposalId, confirmed: true }, selected)}>{t('Potwierdź zakup', 'Confirm purchase')}</GlassActionButton>
        </>}
        {(result?.stage === 'blocked' || (error && !uncertain)) &&
          <button className="small" type="button" onClick={idle}>{t('Wybierz inną ofertę', 'Choose another offer')}<ChevronRight /></button>}
        {(pass || uncertain) && <button className="small" type="button" onClick={onBack}>{t('Wróć do wyników', 'Back to results')}<ChevronRight /></button>}
      </div>
    </div>}
  </section>
}
