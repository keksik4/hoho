import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Check, ChevronDown, CircleAlert, EyeOff, Workflow, Gift, ListChecks, LoaderCircle, RotateCcw, ShieldCheck, ShieldX, Store, Ticket, X, ScanLine, ArrowUpRight } from 'lucide-react'
import type { CatalogItem, Item, Offer, Product, Snapshot } from '../../shared/shop.ts'
import type { OfferSafety } from '../../shared/safety.ts'
import type { Mode } from './logic.ts'
import { pln } from './logic.ts'
import { displayStep, previewItem, protection, responseSteps, securityChecks, settleSteps, traceSteps, visibleTrace, type Step } from './inspectorSteps.ts'
import { marketMessage, type NegotiationProgress } from './negotiationState.ts'
import { t, serverText } from './i18n.ts'
import { inspectorText, testScope } from './inspectorText.ts'
import type { Operation } from './useOperation.ts'
import type { Trace } from './useTrace.ts'
import { StorePreview, TestScope } from './StorePreview.tsx'
import { StoreMark } from './StoreMark.tsx'
import { still } from './glass/controls.tsx'
import './inspector.css'
import './inspector-mobile.css'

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
  showLatest?: boolean
}

const motion = matchMedia('(prefers-reduced-motion: reduce)')
const narrow = matchMedia('(max-width: 600px)')
const listen = (query: MediaQueryList) => (fn: () => void) => {
  query.addEventListener('change', fn)
  return () => query.removeEventListener('change', fn)
}
const subscribe = listen(motion)
const onResize = listen(narrow)
const sources = () => ({
  request: t('Prośba', 'Request'), model: 'AI', registry: t('Rejestr', 'Registry'),
  store: t('Sklep', 'Store'), policy: t('Zasady', 'Policy'), wallet: t('Portfel', 'Wallet'),
})
const icons = { active: LoaderCircle, pass: Check, warn: CircleAlert, block: X }

function Marker({ status }: Pick<Step, 'status'>) {
  const Icon = icons[status]
  const statuses = { active: t('Sprawdzam', 'Checking'), pass: t('Potwierdzono', 'Verified'),
    warn: t('Uwaga', 'Caution'), block: t('Zatrzymano', 'Blocked') }
  return <span className="step-marker" key={status} data-marker={status}><Icon aria-hidden /><span className="sr-only">{statuses[status]}. </span></span>
}

function Thinking() {
  return <span className="monitor-thinking" aria-hidden><i /><i /><i /></span>
}

function ModelLayer() {
  return <div className="monitor-model">
    <span><img src="/marks/claude.svg" width="17" height="17" alt="" />Claude</span>
    <span><img src="/marks/anthropic.svg" width="17" height="17" alt="" />Anthropic</span>
  </div>
}

function Evidence({ checks }: { checks: Step[] }) {
  if (!checks.length) return null
  return <ul className="guard-list">
    {checks.map((step, i) => {
      const { label, value, status } = displayStep(step)
      return <li key={step.label + i} data-status={status}>
        <Marker status={status} />
        <div><b>{label}</b>{value && <span>{value}</span>}</div>
      </li>
    })}
  </ul>
}

function Summary({ item }: { item: Step }) {
  const Icon = item.status === 'block' ? ShieldX : item.status === 'warn' ? CircleAlert : ShieldCheck
  const { label, value } = displayStep(item)
  return <div className="guard-summary" data-status={item.status} role="status">
    <Icon aria-hidden /><div><strong>{label}</strong>{value && <p>{value}</p>}</div>
  </div>
}

function Waiting({ busy, text }: { busy?: boolean; text: string }) {
  return <p className="monitor-wait" role="status">{busy && <LoaderCircle aria-hidden />}
    <span>{inspectorText(text)}{busy && <Thinking />}</span>
  </p>
}

// Playback only reveals steps already delivered. It never reissues the request.
function Timeline({ items, paused, complete, live, failed }: {
  items: Step[]; paused: boolean; complete: boolean; live?: boolean; failed?: boolean
}) {
  const box = useRef<HTMLOListElement>(null)
  const reduced = useSyncExternalStore(subscribe, () => motion.matches)
  // Mounting a panel is an observation, never a request to replay a run.
  const [limit, setLimit] = useState(() => items.length)
  const [replay, setReplay] = useState(false)
  const mounted = useRef(false)
  const [skip, setSkip] = useState(false)
  const instant = paused || reduced || skip || (!replay && !!live)
  const shown = instant ? items.length : Math.min(items.length, limit)
  const advancing = shown < items.length
  const latest = items[shown - 1]
  const sourceNames = sources()
  const analysis = items.slice(0, shown).some(item => item.source === 'model' && item.label === 'Analiza prośby')
  useEffect(() => {
    if (!advancing) return
    const interval = replay ? 670 : Math.min(360, Math.max(100, 2350 / items.length))
    const handle = window.setTimeout(() => setLimit(n => n + 1), interval)
    return () => clearTimeout(handle)
  }, [advancing, items.length, limit, replay])
  useEffect(() => {
    if (instant) setLimit(items.length)
  }, [instant, items.length])
  useLayoutEffect(() => {
    const node = box.current
    if (node) node.scrollTo({ top: node.scrollHeight, behavior: !mounted.current || instant || still() ? 'instant' : 'smooth' })
    mounted.current = true
  }, [shown, instant, latest?.label, latest?.value])
  return <div className="progress-log" data-instant={instant}>
    {analysis && <ModelLayer />}
    <div className="trace-controls row">
      {live ? <span className="monitor-live">{t('W toku', 'In progress')}<Thinking /></span>
        : <span>{t('Krok', 'Step')} {shown} {t('z', 'of')} {items.length}{advancing && <Thinking />}</span>}
      {!reduced && !paused && (advancing ? (
        <button onClick={() => setSkip(true)} type="button"><ListChecks />{t('Pokaż całość', 'Show all')}</button>
      ) : complete && items.length > 1 && (
        <button onClick={() => { setLimit(1); setReplay(true); setSkip(false) }} type="button"><RotateCcw />{t('Odtwórz', 'Replay')}</button>
      ))}
    </div>
    <ol className="stream" ref={box} tabIndex={0} aria-live="polite" aria-label={t('Przebieg zadania', 'Task progress')}
      onScroll={event => { event.currentTarget.dataset.scrolled = String(event.currentTarget.scrollTop > 5) }}>
      {settleSteps(items, complete, failed).slice(0, shown).map((step, i) => {
        const { label, status, value, source } = displayStep(step)
        return <li key={step.label + i} data-status={status} data-source={source} aria-current={i === shown - 1 ? 'step' : undefined}>
          <Marker status={status} />
          <div><div className="step-name"><b>{label}</b>{source && <small>{sourceNames[source]}</small>}</div>
            {value && <p>{value}</p>}
          </div>
        </li>
      })}
    </ol>
  </div>
}

function currentTrace(trace: Trace, family: Operation['family']) {
  return visibleTrace(trace.entries, family.active ? family.slots.length : undefined)
}

function Assistant({ operation, trace, paused }: Props) {
  const { phase, result, error, family } = operation
  const entries = currentTrace(trace, family)
  const last = entries.at(-1)
  if (last) return <Timeline key={last.runId} items={traceSteps(entries, result)} paused={paused}
    complete={last.phase === 'finish' || !!result && !phase} failed={!!error}
    live={trace.connected && !!phase && last.phase !== 'finish'} />
  if (phase) return <Waiting busy text={family.active ? t('Szukam pomysłów dla tej osoby', 'Finding gift ideas for them') : t('Czekam na wynik', 'Waiting for results')} />
  if (result) return <Timeline key={result.evidence.id} items={responseSteps(result)} paused={paused} complete />
  return <Waiting text={error ? t('Nie udało się dokończyć zadania.', 'Could not complete the task.')
    : t('Wyślij prośbę, żeby zobaczyć kolejne kroki.', 'Send a request to see each step.')} />
}

function SafetyDetail({ title, note, safety, simulated, reading }: {
  title: string; note: string; safety: OfferSafety; simulated?: boolean; reading: (active: boolean) => void
}) {
  const status = safety.status === 'blocked' ? 'block' : safety.status === 'checked' ? 'pass' : 'warn'
  return <details className="guard-detail" data-status={status}
    onToggle={event => reading(!!event.currentTarget.parentElement?.querySelector('details[open]'))}>
    <summary>
      <Marker status={status} />
      <div>{simulated && <small>{t('Symulacja ogłoszenia', 'Simulated listing')}</small>}<b>{title}</b><span>{inspectorText(note)}</span></div>
      <ChevronDown aria-hidden />
    </summary>
    {safety.summary !== note && <p>{inspectorText(safety.summary)}</p>}
    <Evidence checks={safety.checks} />
  </details>
}

function ListingChecks({ item, index, reading }: { item: CatalogItem; index: number; reading: (active: boolean) => void }) {
  const offer = item.offers[index] ?? item.offers[0]
  const control = item.controlAd
  const simulated = control?.simulated && control.productId === item.id && control.title === item.title
  const reasons = simulated ? control.safety.checks.filter(c => c.status === 'block' && c.source === 'policy') : []
  return <>
    {simulated && <SafetyDetail simulated reading={reading} title={t('Odrzucono · ', 'Rejected · ') + pln(control.priceGrosz).replace(' ', '\u00a0')}
      note={reasons.map(c => c.label === 'Poufny kod' ? t('Prośba o kod', 'Code requested') : inspectorText(c.label)).join(' · ') || control.safety.summary} safety={control.safety} />}
    {offer?.safety && <SafetyDetail key={offer.url} safety={offer.safety} reading={reading}
      title={(simulated && offer.safety.status !== 'blocked' ? t('Alternatywa · ', 'Alternative · ') : '') + offer.store}
      note={offer.safety.summary} />}
  </>
}

function currentItem({ result, family, focusItem }: Operation) {
  return previewItem(result, family.active && !result?.catalog ? undefined : focusItem)
}

function SourceSummary({ result }: Pick<Operation, 'result'>) {
  const rows = new Map<string, number>()
  const add = (name: string, count: number) => {
    // Several marketplace sellers under one storefront are one source.
    const shop = name.split(' / ')[0]!
    rows.set(shop, (rows.get(shop) ?? 0) + count)
  }
  if (result?.catalog?.sources?.length) for (const { store, count } of result.catalog.sources) add(store, count)
  else if (result?.references?.length) for (const { store } of result.references) add(store, 1)
  else if (result?.product?.deals) for (const { merchant } of result.product.deals) add(merchant, 1)
  if (!rows.size) return null
  const shops = [...rows].sort((a, b) => b[1] - a[1])
  return <details className="inspector-stores">
    <summary>
      <span>{shops.slice(0, 4).map(([name]) => <StoreMark key={name} name={name} />)}</span>
      <b>{t('Źródła', 'Sources')} · {shops.length}</b><ChevronDown aria-hidden />
    </summary>
    <p>{t('Oferty przed filtrem ceny', 'Offers before the price filter')}</p>
    {shops.map(([shop, n]) => <div key={shop}><StoreMark name={shop} /><span>{shop}</span><b>{n}</b></div>)}
  </details>
}

function Sources({ step, operation, offer, gift, paused, trace, storeIndex, showLatest }: Props & { storeIndex?: number }) {
  const { result, phase, family, error } = operation
  const [localIndex, setIndex] = useState(0)
  const index = storeIndex ?? localIndex
  const [reading, setReading] = useState(false)
  const item = currentItem(operation)
  const ticket = result?.offer ?? (step === 'verify' && !family.active ? offer : undefined)
  const privateProfile = family.active?.request.intent.kind === 'assist' && family.active.request.intent.inspiration
  const model = currentTrace(trace, family).some(s => s.source === 'model' && s.value === 'Bez dostępu do portfela')
  const note = privateProfile ? t('Imię i opis pozostają na tym urządzeniu.', 'Names and descriptions stay on this device.')
    : model ? t('AI nie ma dostępu do portfela.', 'AI has no access to your wallet.') : ''
  const listing = !!item && (!!item.controlAd || !!item.offers[index]?.safety)
  const scope = testScope(step, result) ?? (item?.offers.length ? 'buy' : undefined)
  return <>
    {item && storeIndex === undefined && <StorePreview item={item} showLatest={showLatest} paused={paused || reading} onOfferChange={setIndex} />}
    <Heading left />
    <SourceSummary result={result} />
    {listing && <div className="listing-checks">
      <ListingChecks item={item} index={index} reading={setReading} />
    </div>}
    {phase ? <Waiting busy text={t('Sprawdzam warunki', 'Checking terms')} /> : result ? <>
      {(!listing || result.evidence.reason !== 'CATALOG_MATCH') && <Summary item={protection(result)} />}
      <Evidence checks={securityChecks(result)} />
    </> : <Waiting text={error ? t('Brak potwierdzenia wyniku.', 'Result not confirmed.') : step === 'verify' && !ticket
      ? t('Wybierz wejściówkę do sprawdzenia.', 'Select a ticket to check.')
      : t('Tutaj zobaczysz, co zostało sprawdzone.', 'You’ll see what was checked here.')} />}
    {note && <p className="monitor-note"><EyeOff aria-hidden />{note}</p>}
    {ticket && <section className="monitor-ticket">
      <h3><Ticket aria-hidden />{ticket.event}</h3>
      <p>{inspectorText(ticket.day)}</p>
      <span>{ticket.channel === 'external' ? t('Wiadomość prywatna', 'Private message') : t('Oficjalna kasa', 'Official box office')}</span>
    </section>}
    {step === 'transfer' && gift && !result && !family.active && !error && <section className="monitor-ticket">
      <h3><Gift aria-hidden />{serverText(gift.title)}</h3><p>{pln(gift.valueGrosz)}</p>
    </section>}
    {scope && <TestScope scope={scope} />}
  </>
}

function MarketMonitor({ market }: { market: NonNullable<NegotiationProgress['market']> }) {
  const { messages, markets, seller, risk, stage } = market
  const latest = messages.at(-1)
  return <section className="market-monitor" aria-label={t('Porównanie ogłoszeń', 'Listing comparison')} data-stage={stage}>
    <header><strong>{market.title}</strong><small>{t('Symulacja', 'Simulation')}</small></header>
    {markets?.map(ad => <div className="market-row" key={ad.channel} data-channel={ad.channel}
      data-selected={ad.channel === 'OLX'} data-blocked={ad.channel === 'OLX' && !!risk}>
      <div><b>{ad.channel}</b><span>{ad.seller}</span></div>
      <strong>{pln(ad.askingGrosz)}</strong>
    </div>)}
    {latest && <div className="market-quote" key={messages.length} data-blocked={!!risk} role="status">
      <b>{latest.from === 'buyer' ? t('Wysłano na OLX', 'Sent on OLX') : seller + t(' na OLX', ' on OLX')}</b>
      <p>{marketMessage(market, latest)}</p>
    </div>}
    {risk && <div className="market-total"><span>{t('Razem na OLX', 'OLX total')}</span><strong>{pln(risk.totalGrosz)}</strong>
      <span>{risk.merchant} · {t('nowy', 'new')}</span><strong>{pln(risk.priceGrosz)}</strong></div>}
  </section>
}

function LocalProgress({ side, negotiating, negotiation, tickets, paused }: Props) {
  const progress = negotiating ? negotiation : tickets
  if (!progress) return <Waiting busy text={t('Czekam na rozpoczęcie negocjacji', 'Waiting for negotiations to start')} />
  const { steps, summary, checks, busy } = progress
  return side === 'sources' ? <>
    {progress.market ? <MarketMonitor market={progress.market} />
      : negotiating && <p className="monitor-note">{t('Symulacja negocjacji', 'Simulated negotiation')}</p>}
    {busy && <Waiting busy text={t('Sprawdzam warunki', 'Checking terms')} />}
    <Evidence checks={checks} />
  </> : <>
    {summary && (busy ? <Waiting busy text={summary} /> : <p className="monitor-note" role="status">{inspectorText(summary)}</p>)}
    {!!steps.length && <Timeline items={steps} paused={paused} complete={!busy} live={busy} />}
  </>
}

const titles = () => ({ sources: t('Bezpieczeństwo', 'Safety checks'), decision: t('Kroki asystenta', 'Assistant steps') })
function Heading({ left = false }: { left?: boolean }) {
  const Icon = left ? ScanLine : Workflow
  return <>
    <h2><Icon aria-hidden />{titles()[left ? 'sources' : 'decision']}</h2>
    {left && <a className="monitor-framework" href="https://e2e.com/docs" target="_blank" rel="noopener noreferrer">
      <img src="/marks/e2e.svg" width="21" height="21" alt="" /><b>e2e</b>
      <span>{t('Framework testowy', 'Testing framework')}</span><ArrowUpRight aria-hidden />
    </a>}
  </>
}

function Panel(props: Props & { id?: string; storeIndex?: number }) {
  const { side, active, negotiating, tickets, operation } = props
  const left = side === 'sources'
  const local = negotiating || tickets
  const context = local ? negotiating ? 'negotiation' : 'tickets' : left
    ? [operation.result?.evidence.id, operation.family.person, operation.focusItem?.id].join('/') : 'assistant'
  const busy = negotiating ? props.negotiation?.busy ?? true : tickets?.busy ?? !!operation.phase
  return <aside id={props.id} className={'monitor ' + side} data-busy={busy} data-paused={props.paused}
    aria-label={titles()[side]} aria-hidden={!active} inert={!active}>
    {active && <div className="monitor-body" key={context}>
      {(!left || local) && <Heading left={left} />}
      {local ? <LocalProgress {...props} /> : left ? <Sources {...props} /> : <Assistant {...props} />}
    </div>}
  </aside>
}

type MobilePane = Props['side'] | 'store'

function MobileInspector(props: Props) {
  const { operation, trace, tickets, negotiating, negotiation } = props
  const { result, family, phase, error } = operation
  const id = useId()
  const [picked, pick] = useState<MobilePane | 'closed'>()
  const [storeIndex, setStoreIndex] = useState(0)
  const local = negotiating || !!tickets
  const progress = negotiating ? negotiation : tickets
  const item = !local && currentItem(operation)
  const stores = item && item.offers.length
  const busy = local ? progress?.busy ?? true : !!phase
  const count = local ? progress?.steps.length ?? 0 :
    currentTrace(trace, family).length || (result ? responseSteps(result).length : 0)
  // Follow the active task only until the viewer makes a choice.
  const preferred = stores ? 'store' : error ? 'sources' : busy || count ? 'decision' : 'closed'
  const selected = !picked || (picked === 'store' && !stores) ? preferred : picked
  const safety = busy ? t('Sprawdzam', 'Checking') : local ? t('Kontrole · ', 'Checks · ') + (progress?.checks.length ?? 0) :
    result?.evidence.reason === 'CONSENT_REQUIRED' ? t('Twoja decyzja', 'Your call') :
    error ? t('Brak wyniku', 'No result') : result ? t('Wynik', 'Result') : t('Brak danych', 'No data')
  const steps = busy ? t('W toku', 'In progress') : count ? t('Kroki · ', 'Steps · ') + count : t('Czekam', 'Waiting')

  function toggle(side: MobilePane, label: string, detail: string) {
    const Icon = side === 'store' ? Store : side === 'sources' ? ScanLine : Workflow
    const open = selected === side
    return <button type="button" aria-controls={id + side} aria-expanded={open}
      onClick={() => pick(open ? 'closed' : side)}>
      <Icon aria-hidden />
      <span><b>{label}</b><small>{detail}</small></span>
      <ChevronDown aria-hidden />
    </button>
  }
  return <div className="mobile-inspector">
    <div className="monitor-switches" data-store={!!stores} role="group" aria-label={t('Wnętrze asystenta', 'Inside the assistant')}>
      {!!stores && toggle('store', t('Sklep', 'Store'), t('Oferty · ', 'Offers · ') + stores)}
      {toggle('sources', stores ? t('Ochrona', 'Safety') : titles().sources, safety)}
      {toggle('decision', stores ? t('Etapy', 'Steps') : titles().decision, steps)}
    </div>
    {item && !!stores && <aside id={id + 'store'} className="monitor mobile-store" aria-label={t('Podgląd źródła', 'Source preview')}
      aria-hidden={selected !== 'store'} inert={selected !== 'store'}>
      <div className="monitor-body">
        <StorePreview item={item} showTest showLatest={props.showLatest} paused={props.paused || selected !== 'store'} onOfferChange={setStoreIndex} />
      </div>
    </aside>}
    <Panel {...props} id={id + 'sources'} side="sources" active={selected === 'sources'} storeIndex={storeIndex} />
    <Panel {...props} id={id + 'decision'} side="decision" active={selected === 'decision'} />
  </div>
}

export function Inspector(props: Props) {
  const mobile = useSyncExternalStore(onResize, () => narrow.matches)
  const id = props.operation.result?.evidence.id
  const [hiddenResult, rememberHidden] = useState<string>()
  useLayoutEffect(() => {
    if (!props.active) rememberHidden(id)
  }, [props.active, id])
  const showLatest = !!id && hiddenResult === id
  if (mobile) return props.active && props.side === 'sources' ? <MobileInspector {...props} showLatest={showLatest} /> : null
  return <Panel {...props} showLatest={showLatest} />
}
