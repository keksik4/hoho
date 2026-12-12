import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Check, ChevronDown, CircleAlert, EyeOff, Footprints, Gift, ListChecks, LoaderCircle, RotateCcw, ShieldCheck, ShieldX, Store, Ticket, X } from 'lucide-react'
import type { Item, Offer, Product, Result, Snapshot } from '../../shared/shop.ts'
import type { Mode } from './logic.ts'
import { pln } from './logic.ts'
import { protection, responseSteps, securityChecks, traceSteps, type Step } from './inspectorSteps.ts'
import type { NegotiationProgress } from './negotiationState.ts'
import type { Operation } from './useOperation.ts'
import type { Trace } from './useTrace.ts'
import { StorePreview } from './StorePreview.tsx'
import { Merchant, Terms } from './Consent.tsx'
import { still } from './glass/controls.tsx'
import './inspector.css'

type Props = {
  side: 'sources' | 'decision'
  active: boolean
  paused: boolean
  snapshot: Snapshot
  step: Mode
  operation: Operation
  trace: Trace
  product?: Product
  offer?: Offer
  gift?: Item
  negotiation?: NegotiationProgress
  negotiating?: boolean
}

const motion = matchMedia('(prefers-reduced-motion: reduce)')
const subscribe = (fn: () => void) => {
  motion.addEventListener('change', fn)
  return () => motion.removeEventListener('change', fn)
}
const icons = { active: LoaderCircle, pass: Check, warn: CircleAlert, block: X }
const statuses = { active: 'Sprawdzam', pass: 'Potwierdzono', warn: 'Uwaga', block: 'Zatrzymano' }

function Marker({ status }: Pick<Step, 'status'>) {
  const Icon = icons[status]
  return <span className="step-marker"><Icon aria-hidden /><span className="sr-only">{statuses[status]}. </span></span>
}

function Evidence({ checks }: { checks: Step[] }) {
  if (!checks.length) return null
  return <ul className="guard-list">
    {checks.map(({ label, value, status }, i) => <li key={label + i} data-status={status}>
      <Marker status={status} />
      <div><b>{label}</b>{value && <span>{value}</span>}</div>
    </li>)}
  </ul>
}

function Summary({ item }: { item: Step }) {
  const Icon = item.status === 'block' ? ShieldX : item.status === 'warn' ? CircleAlert : ShieldCheck
  return <div className="guard-summary" data-status={item.status} role="status">
    <Icon aria-hidden /><div><strong>{item.label}</strong>{item.value && <p>{item.value}</p>}</div>
  </div>
}

function Waiting({ busy, text }: { busy?: boolean; text: string }) {
  return <p className="monitor-wait" role="status">{busy && <LoaderCircle aria-hidden />}{text}</p>
}

// Playback only reveals steps already delivered. It never reissues the request.
function Timeline({ items, paused, complete, live }: { items: Step[]; paused: boolean; complete: boolean; live?: boolean }) {
  const box = useRef<HTMLOListElement>(null)
  const reduced = useSyncExternalStore(subscribe, () => motion.matches)
  const [limit, setLimit] = useState(1)
  const [skip, setSkip] = useState(false)
  const instant = paused || reduced || skip
  const shown = instant ? items.length : Math.min(items.length, limit)
  const advancing = shown < items.length
  useEffect(() => {
    if (!advancing) return
    const handle = window.setTimeout(() => setLimit(n => n + 1), items.length > 14 ? 125 : 220)
    return () => clearTimeout(handle)
  }, [advancing, items.length, limit])
  useEffect(() => {
    if (instant) setLimit(items.length)
  }, [instant, items.length])
  useEffect(() => {
    const node = box.current
    if (node) node.scrollTo({ top: node.scrollHeight, behavior: instant || still() ? 'instant' : 'smooth' })
  }, [shown, instant])
  return <div className="progress-log">
    <div className="trace-controls row">
      {live ? <span className="monitor-live">Na żywo</span> : <span>{shown} z {items.length}</span>}
      {!reduced && !paused && (advancing ? (
        <button onClick={() => setSkip(true)} type="button"><ListChecks />Pokaż całość</button>
      ) : complete && items.length > 1 && (
        <button onClick={() => { setLimit(1); setSkip(false) }} type="button"><RotateCcw />Odtwórz</button>
      ))}
    </div>
    <ol className="stream" ref={box} aria-live="polite" aria-label="Przebieg zadania">
      {items.slice(0, shown).map(({ label, status, value }, i) =>
        <li key={label + i} data-status={status}>
          <Marker status={status} />
          <div><b>{label}</b>{value && <p>{value}</p>}</div>
        </li>)}
    </ol>
  </div>
}

function Assistant({ operation, trace, paused }: Props) {
  const { phase, result, error, family } = operation
  // Concurrent gift requests share a connection. Only the active person's
  // individual response can provide their checks and timeline.
  const entries = family.active ? [] : trace.entries
  const last = entries.at(-1)
  if (last) return <Timeline key={last.runId} items={traceSteps(entries)} paused={paused}
    complete={last.phase === 'finish'} live={trace.connected && !!phase && last.phase !== 'finish'} />
  if (phase) return <Waiting busy text={family.active ? 'Szukam pomysłów dla tej osoby…' : 'Czekam na wynik…'} />
  if (result) return <Timeline key={result.evidence.id} items={responseSteps(result)} paused={paused} complete />
  return <Waiting text={error ? 'Nie udało się dokończyć zadania.' : 'Wyślij prośbę, żeby zobaczyć kolejne kroki.'} />
}

function PriceSources({ result, selected }: { result?: Result; selected?: Product }) {
  const sources = result?.catalog?.sources
  const links = result?.references
  if (!sources?.length && !links?.length && !selected) return null
  return <details className="monitor-links">
    <summary><Store aria-hidden />Źródła cen<ChevronDown aria-hidden /></summary>
    {sources?.map(s => <div className="supplier" key={s.store}>
      <div className="row"><Merchant name={s.store} /><strong>{s.count}<span className="sr-only"> ofert</span></strong></div>
    </div>)}
    {links?.map(s => <div className="supplier" key={s.url}>
      <div className="row"><Merchant name={s.store} url={s.url} />{s.priceGrosz !== undefined && <strong>{pln(s.priceGrosz)}</strong>}</div>
      <span>{s.title}</span>
    </div>)}
    {selected?.deals.map(d => <div key={d.dealId} className="supplier" data-selected={d.dealId === result?.proposal?.deal?.dealId}>
      <div className="row"><Merchant name={d.merchant} url={d.url} /><strong>{pln(d.totalGrosz)}</strong></div>
      <Terms deal={d} />
    </div>)}
  </details>
}

function Sources({ step, operation, product, offer, gift, paused, trace, snapshot }: Props) {
  const { result, phase, family, error, focusItem } = operation
  const selected = result?.product ? snapshot.products.find(p => p.id === result.product?.id) ?? result.product
    : step === 'buy' && !result && !family.active && !focusItem ? product : undefined
  const ticket = result?.offer ?? (step === 'verify' && !family.active ? offer : undefined)
  const privateProfile = family.active?.request.intent.kind === 'assist' && family.active.request.intent.inspiration
  const model = !family.active && trace.entries.some(s => s.source === 'model' && s.value === 'Bez dostępu do portfela')
  const note = privateProfile ? 'Imię i opis pozostają na tym urządzeniu.' : model ? 'Model nie ma dostępu do portfela.' : ''
  return <>
    {phase ? <Waiting busy text="Sprawdzam warunki…" /> : result ? <>
      <Summary item={protection(result)} />
      <Evidence checks={securityChecks(result)} />
    </> : <Waiting text={error ? 'Brak potwierdzenia wyniku.' : step === 'verify' && !ticket
      ? 'Wybierz wejściówkę do sprawdzenia.' : 'Tutaj zobaczysz, co zostało sprawdzone.'} />}
    {note && <p className="monitor-note"><EyeOff aria-hidden />{note}</p>}
    {focusItem && <StorePreview item={focusItem} paused={paused} />}
    <PriceSources result={result} selected={selected} />
    {ticket && <section className="monitor-ticket">
      <h3><Ticket aria-hidden />{ticket.ticketId}</h3>
      <p>{ticket.event} · {ticket.day}</p>
      <span>{ticket.channel === 'external' ? 'Wiadomość prywatna' : 'Oficjalna kasa'}</span>
    </section>}
    {step === 'transfer' && gift && !result && !family.active && !error && <section className="monitor-ticket">
      <h3><Gift aria-hidden />{gift.title}</h3><p>{pln(gift.valueGrosz)}</p>
    </section>}
  </>
}

function Negotiations({ side, negotiation, paused }: Props) {
  if (!negotiation) return <Waiting text="Czekam na rozpoczęcie negocjacji." />
  const { steps, summary, checks, busy } = negotiation
  return side === 'sources' ? <>
    <p className="monitor-note">Symulacja negocjacji</p>
    <Evidence checks={checks} />
  </> : <>
    <p className="monitor-note" role="status">{summary}</p>
    {!!steps.length && <Timeline items={steps} paused={paused} complete={!busy} live={busy} />}
  </>
}

export function Inspector(props: Props) {
  const { side, active, negotiating, operation } = props
  const left = side === 'sources'
  const label = left ? 'Bezpieczeństwo' : 'Kroki asystenta'
  const Icon = left ? ShieldCheck : Footprints
  const key = negotiating ? 'negotiation' : operation.result?.evidence.id ?? operation.family.person
  return <aside className={'monitor ' + side} aria-label={label} aria-hidden={!active} inert={!active}>
    {active && <div className="monitor-body">
      <h2><Icon aria-hidden />{label}</h2>
      {negotiating ? <Negotiations {...props} /> : left ? <Sources {...props} key={key} /> : <Assistant {...props} />}
    </div>}
  </aside>
}
