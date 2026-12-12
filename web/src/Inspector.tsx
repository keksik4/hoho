import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Check, ChevronDown, CircleAlert, EyeOff, Footprints, Gift, ListChecks, LoaderCircle, RotateCcw, ShieldCheck, ShieldX, Ticket, X } from 'lucide-react'
import type { CatalogItem, Item, Offer, Product, Snapshot } from '../../shared/shop.ts'
import type { OfferSafety } from '../../shared/safety.ts'
import type { Mode } from './logic.ts'
import { pln } from './logic.ts'
import { previewItem, protection, responseSteps, securityChecks, traceSteps, type Step } from './inspectorSteps.ts'
import type { NegotiationProgress } from './negotiationState.ts'
import type { Operation } from './useOperation.ts'
import type { Trace } from './useTrace.ts'
import { StorePreview } from './StorePreview.tsx'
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
  tickets?: NegotiationProgress
}

const motion = matchMedia('(prefers-reduced-motion: reduce)')
const subscribe = (fn: () => void) => {
  motion.addEventListener('change', fn)
  return () => motion.removeEventListener('change', fn)
}
const sources = { request: 'Prośba', model: 'AI', registry: 'Rejestr', store: 'Sklep', policy: 'Zasady', wallet: 'Portfel' }
const icons = { active: LoaderCircle, pass: Check, warn: CircleAlert, block: X }
const statuses = { active: 'Sprawdzam', pass: 'Potwierdzono', warn: 'Uwaga', block: 'Zatrzymano' }

function Marker({ status }: Pick<Step, 'status'>) {
  const Icon = icons[status]
  return <span className="step-marker" key={status} data-marker={status}><Icon aria-hidden /><span className="sr-only">{statuses[status]}. </span></span>
}

function Thinking() {
  return <span className="monitor-thinking" aria-hidden><i /><i /><i /></span>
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
  return <p className="monitor-wait" role="status">{busy && <LoaderCircle aria-hidden />}
    <span>{text}{busy && <Thinking />}</span>
  </p>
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
  const latest = items[shown - 1]
  useEffect(() => {
    if (!advancing) return
    const handle = window.setTimeout(() => setLimit(n => n + 1), items.length > 14 ? 720 : 930)
    return () => clearTimeout(handle)
  }, [advancing, items.length, limit])
  useEffect(() => {
    if (instant) setLimit(items.length)
  }, [instant, items.length])
  useEffect(() => {
    const node = box.current
    if (node) node.scrollTo({ top: node.scrollHeight, behavior: instant || still() ? 'instant' : 'smooth' })
  }, [shown, instant, latest?.label, latest?.value])
  return <div className="progress-log" data-instant={instant}>
    <div className="trace-controls row">
      {live ? <span className="monitor-live">W toku<Thinking /></span>
        : <span>Krok {shown} z {items.length}{advancing && <Thinking />}</span>}
      {!reduced && !paused && (advancing ? (
        <button onClick={() => setSkip(true)} type="button"><ListChecks />Pokaż całość</button>
      ) : complete && items.length > 1 && (
        <button onClick={() => { setLimit(1); setSkip(false) }} type="button"><RotateCcw />Odtwórz</button>
      ))}
    </div>
    <ol className="stream" ref={box} aria-live="polite" aria-label="Przebieg zadania"
      onScroll={event => { event.currentTarget.dataset.scrolled = String(event.currentTarget.scrollTop > 5) }}>
      {items.slice(0, shown).map(({ label, status: state, value, source }, i) => {
        const next = i + 1 < shown ? items[i + 1] : undefined
        const status = state === 'active' && source === 'model' && next?.source === 'model' && next.label === 'Rozpoznano'
          ? 'pass' : state
        return <li key={label + i} data-status={status} data-source={source} aria-current={i === shown - 1 ? 'step' : undefined}>
          <Marker status={status} />
          <div><div className="step-name"><b>{label}</b>{source && <small>{sources[source]}</small>}</div>
            {value && <p>{value}</p>}
          </div>
        </li>
      })}
    </ol>
  </div>
}

function Assistant({ operation, trace, paused }: Props) {
  const { phase, result, error, family } = operation
  // Concurrent gift requests share a connection. Only the active person's
  // individual response can provide their checks and timeline.
  const entries = family.active ? [] : trace.entries
  const last = entries.at(-1)
  if (last) return <Timeline key={last.runId} items={traceSteps(entries, result)} paused={paused}
    complete={last.phase === 'finish'} live={trace.connected && !!phase && last.phase !== 'finish'} />
  if (phase) return <Waiting busy text={family.active ? 'Szukam pomysłów dla tej osoby' : 'Czekam na wynik'} />
  if (result) return <Timeline key={result.evidence.id} items={responseSteps(result)} paused={paused} complete />
  return <Waiting text={error ? 'Nie udało się dokończyć zadania.' : 'Wyślij prośbę, żeby zobaczyć kolejne kroki.'} />
}

function SafetyDetail({ title, note, safety, simulated, reading }: {
  title: string; note: string; safety: OfferSafety; simulated?: boolean; reading: (active: boolean) => void
}) {
  const status = safety.status === 'blocked' ? 'block' : safety.status === 'checked' ? 'pass' : 'warn'
  return <details className="guard-detail" data-status={status}
    onToggle={event => reading(!!event.currentTarget.parentElement?.querySelector('details[open]'))}>
    <summary>
      <Marker status={status} />
      <div>{simulated && <small>Symulacja ogłoszenia</small>}<b>{title}</b><span>{note}</span></div>
      <ChevronDown aria-hidden />
    </summary>
    {safety.summary !== note && <p>{safety.summary}</p>}
    <Evidence checks={safety.checks} />
  </details>
}

function ListingChecks({ item, index, reading }: { item: CatalogItem; index: number; reading: (active: boolean) => void }) {
  const offer = item.offers[index] ?? item.offers[0]
  const control = item.controlAd
  const simulated = control?.simulated && control.productId === item.id && control.title === item.title
  const reasons = simulated ? control.safety.checks.filter(c => c.status === 'block' && c.source === 'policy') : []
  return <>
    {simulated && <SafetyDetail simulated reading={reading} title={'Odrzucono · ' + pln(control.priceGrosz).replace(' ', '\u00a0')}
      note={reasons.map(c => c.label === 'Poufny kod' ? 'Prośba o kod' : c.label).join(' · ') || control.safety.summary} safety={control.safety} />}
    {offer?.safety && <SafetyDetail key={offer.url} safety={offer.safety} reading={reading}
      title={(simulated && offer.safety.status !== 'blocked' ? 'Alternatywa · ' : '') + offer.store}
      note={offer.safety.summary} />}
  </>
}

function Sources({ step, operation, offer, gift, paused, trace }: Props) {
  const { result, phase, family, error, focusItem } = operation
  const [index, setIndex] = useState(0)
  const [reading, setReading] = useState(false)
  const item = previewItem(result, family.active && !result?.catalog ? undefined : focusItem)
  const ticket = result?.offer ?? (step === 'verify' && !family.active ? offer : undefined)
  const privateProfile = family.active?.request.intent.kind === 'assist' && family.active.request.intent.inspiration
  const model = !family.active && trace.entries.some(s => s.source === 'model' && s.value === 'Bez dostępu do portfela')
  const note = privateProfile ? 'Imię i opis pozostają na tym urządzeniu.' : model ? 'AI nie ma dostępu do portfela.' : ''
  const listing = !!item && (!!item.controlAd || !!item.offers[index]?.safety)
  return <>
    {item && <StorePreview item={item} paused={paused || reading} onOfferChange={setIndex} />}
    <Heading left />
    {listing && <div className="listing-checks">
      <ListingChecks item={item} index={index} reading={setReading} />
    </div>}
    {phase ? <Waiting busy text="Sprawdzam warunki" /> : result ? <>
      {(!listing || result.evidence.reason !== 'CATALOG_MATCH') && <Summary item={protection(result)} />}
      <Evidence checks={securityChecks(result)} />
    </> : <Waiting text={error ? 'Brak potwierdzenia wyniku.' : step === 'verify' && !ticket
      ? 'Wybierz wejściówkę do sprawdzenia.' : 'Tutaj zobaczysz, co zostało sprawdzone.'} />}
    {note && <p className="monitor-note"><EyeOff aria-hidden />{note}</p>}
    {ticket && <section className="monitor-ticket">
      <h3><Ticket aria-hidden />{ticket.event}</h3>
      <p>{ticket.day}</p>
      <span>{ticket.channel === 'external' ? 'Wiadomość prywatna' : 'Oficjalna kasa'}</span>
    </section>}
    {step === 'transfer' && gift && !result && !family.active && !error && <section className="monitor-ticket">
      <h3><Gift aria-hidden />{gift.title}</h3><p>{pln(gift.valueGrosz)}</p>
    </section>}
  </>
}

function LocalProgress({ side, negotiating, negotiation, tickets, paused }: Props) {
  const progress = negotiating ? negotiation : tickets
  if (!progress) return <Waiting busy text="Czekam na rozpoczęcie negocjacji" />
  const { steps, summary, checks, busy } = progress
  return side === 'sources' ? <>
    {negotiating && <p className="monitor-note">Symulacja negocjacji</p>}
    {busy && <Waiting busy text="Sprawdzam warunki" />}
    <Evidence checks={checks} />
  </> : <>
    {summary && (busy ? <Waiting busy text={summary} /> : <p className="monitor-note" role="status">{summary}</p>)}
    {!!steps.length && <Timeline items={steps} paused={paused} complete={!busy} live={busy} />}
  </>
}

const titles = { sources: 'Bezpieczeństwo', decision: 'Kroki asystenta' }
function Heading({ left = false }: { left?: boolean }) {
  const Icon = left ? ShieldCheck : Footprints
  return <h2><Icon aria-hidden />{left ? titles.sources : titles.decision}</h2>
}

export function Inspector(props: Props) {
  const { side, active, negotiating, tickets, operation } = props
  const left = side === 'sources'
  const local = negotiating || tickets
  const context = local ? negotiating ? 'negotiation' : 'tickets' : left
    ? [operation.result?.evidence.id, operation.family.person, operation.focusItem?.id].join('/') : 'assistant'
  const busy = negotiating ? props.negotiation?.busy ?? true : tickets?.busy ?? !!operation.phase
  return <aside className={'monitor ' + side} data-busy={busy} data-paused={props.paused}
    aria-label={titles[side]} aria-hidden={!active} inert={!active}>
    {active && <div className="monitor-body" key={context}>
      {(!left || local) && <Heading left={left} />}
      {local ? <LocalProgress {...props} /> : left ? <Sources {...props} /> : <Assistant {...props} />}
    </div>}
  </aside>
}
