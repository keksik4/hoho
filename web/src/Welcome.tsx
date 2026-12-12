import { Backpack, BookOpen, Check, CircleAlert, Gift, Headphones, LampDesk, LoaderCircle, MessageCircleMore, ShoppingBag, Speaker, Ticket, X } from 'lucide-react'
import type { TraceStep } from '../../shared/trace.ts'
import type { Account, Mode } from './logic.ts'
import type { Operation } from './useOperation.ts'
import type { Trace } from './useTrace.ts'
import { AgentJourney } from './art/AgentJourney.tsx'
import type { GiftPerson } from './FamilyPicker.tsx'
import { routeFor } from './route.ts'
import './welcome-progress.css'

const heads = {
  idle: 'Czego szukasz?',
  buy: 'Znajdź najlepszą cenę',
  transfer: 'Przekaż kartę',
  verify: 'Sprawdź ofertę',
  assist: 'Twoja prośba',
}

const icons: Record<string, typeof ShoppingBag> = {
  headphones: Headphones, speaker: Speaker, backpack: Backpack, reader: BookOpen, lamp: LampDesk,
}

const markers = { active: LoaderCircle, pass: Check, warn: CircleAlert, block: X }

function caption(step: TraceStep) {
  if (step.phase === 'start') return step.value
  if (step.source === 'model' && step.label === 'Analiza prośby' && step.value === 'Bez dostępu do portfela') {
    return 'AI nie ma dostępu do portfela'
  }
  if (step.source === 'model' && step.label === 'Rozpoznano') return 'Cel prośby · ' + step.value
  if (step.source === 'store' && step.phase === 'step') return 'Oferta · ' + step.label
  return step.label
}

// Show only events already received, without estimating a remaining duration.
function SearchProgress({ entries = [], paused }: { entries?: TraceStep[]; paused: boolean }) {
  const last = entries.at(-1)
  const recent = entries.filter(step => step === last || step.status !== 'active').slice(-3)
  return <div className="search-progress" data-paused={paused} role="status" aria-atomic="true">
    {last && <>
      <span className="search-track" aria-hidden>{recent.map(step => {
        const Icon = markers[step.status]
        return <span key={step.runId + step.seq} data-status={step.status}><Icon /></span>
      })}</span>
      <span className="search-caption" key={last.runId + last.seq}>{caption(last)}</span>
    </>}
    {last?.phase !== 'finish' && <span className="search-thinking" aria-hidden><i /><i /><i /></span>}
  </div>
}

type Props = {
  guest?: GiftPerson; winter: boolean; draft: string; mode: Mode; operation: Operation
  user: Account; paused: boolean; product?: string; trace?: Trace
}
export function Welcome({ guest, winter, draft, mode, operation, user, paused, product, trace }: Props) {
  const { phase, submitted, result, error, syncing } = operation
  const trip = routeFor(mode, submitted, result, product)
  const { destination } = trip
  const reason = result?.evidence.reason
  const typing = !guest && mode === 'assist' && !!draft.trim() && !submitted
  const hint = typing ? routeFor(mode, { message: draft, intent: { kind: 'assist' } }) : undefined
  const Icon = hint?.destination === 'verify' ? Ticket : hint?.destination === 'transfer' ? Gift
    : hint?.destination === 'buy' ? icons[hint.product ?? ''] ?? ShoppingBag : MessageCircleMore
  const hero = winter && destination === 'idle' && !phase && !result && !error
  const searching = phase === 'agent' && mode === 'assist' && submitted?.intent.kind === 'assist'
    && !operation.family.active && !error
  const heading = guest && submitted?.intent.kind === 'assist' && submitted.intent.inspiration ? 'Pomysły na prezent'
    : reason === 'CANCELLED' ? 'Anulowano prośbę' : reason === 'PURCHASED' ? 'Zakup gotowy'
    : reason === 'TRANSFERRED' ? 'Karta przekazana' : heads[destination]
  const line = error ? 'Nie udało się dokończyć zadania.' : syncing ? 'Odświeżam karty i zamówienia.'
    : phase === 'confirm' ? 'Sprawdzam zgodę i warunki operacji.'
    : phase === 'cancel' ? 'Anuluję propozycję.'
    : phase ? 'Analizuję Twoją prośbę…'
    : ''
  return (
    <div className="welcome" data-typing={typing} data-searching={searching}>
      <div className="hello">
        {hero ? <h1 key="winter-title" className="winter-title">Co włożyć{' '}<em>pod choinkę?
          <svg aria-hidden="true" viewBox="0 0 450 28" fill="none" preserveAspectRatio="none">
            <path d="M5 22Q156 -2 442 13M172 18Q240 10 332 15" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
          </svg>
        </em></h1> : <h1 key={heading}>{heading}</h1>}
        {mode === 'assist' && !guest && !typing && !submitted && !phase && !syncing && !error && !result &&
          <p className="start-hint">Wpisz prezent albo wybierz osobę. Podpowiem, co może jej się spodobać.</p>}
        {searching ? <SearchProgress entries={trace?.entries} paused={paused} />
          : (phase || error || syncing) && <p key={line} role="status">{line}</p>}
      </div>
      <div className="street-view">
        <AgentJourney {...trip} guest={guest} winter={winter} phase={phase} decision={result?.decision} reason={reason}
          sender={user} paused={paused} interrupted={!!error} />
        {typing && <span className="thought" aria-hidden="true" key={hint?.product ?? hint?.destination}><Icon /></span>}
      </div>
    </div>
  )
}
