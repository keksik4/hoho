import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Activity, ArrowRight, BadgeCheck, Check, CircleDashed, Database, Gift, Minus, Pause, Radio, ReceiptText, RotateCcw, ShieldCheck, Store, X } from 'lucide-react'
import type { Item, Offer, Product, Snapshot } from '../../shared/shop.ts'
import type { TraceStep } from '../../shared/trace.ts'
import type { Mode } from './logic.ts'
import { names, pln } from './logic.ts'
import type { Operation } from './useOperation.ts'
import type { Trace } from './useTrace.ts'
import { decisions, MarkedText, Proof } from './ui.tsx'
import { StorePreview } from './StorePreview.tsx'
import { Merchant, Terms } from './Consent.tsx'
import { still } from './glass/controls.tsx'
import './inspector.css'

const sources = { request: 'Prośba', model: 'Claude', registry: 'Rejestr', store: 'Sklep', policy: 'Reguła', wallet: 'Moje karty' }

const motion = matchMedia('(prefers-reduced-motion: reduce)')
const subscribe = (fn: () => void) => {
  motion.addEventListener('change', fn)
  return () => motion.removeEventListener('change', fn)
}
const icons = { active: Activity, pass: Check, warn: Minus, block: X }
const statuses = { active: 'Sprawdzam', pass: 'Potwierdzono', warn: 'Uwaga', block: 'Zatrzymano' }

// Playback only reveals steps already delivered by the server, in server order.
// A faster response never delays the actual result, the wallet or a confirmation.
function Timeline({ items, paused }: { items: TraceStep[]; paused: boolean }) {
  const box = useRef<HTMLOListElement>(null)
  const reduced = useSyncExternalStore(subscribe, () => motion.matches)
  const [limit, setLimit] = useState(1)
  const [skip, setSkip] = useState(false)
  const instant = paused || reduced || skip
  const shown = instant ? items.length : Math.min(items.length, limit)
  const advancing = shown < items.length
  const complete = items.at(-1)?.phase === 'finish'
  useEffect(() => {
    if (!advancing) return
    const handle = window.setTimeout(() => setLimit(n => n + 1), items.length > 14 ? 118 : 195)
    return () => clearTimeout(handle)
  }, [advancing, items.length, limit])
  useEffect(() => {
    if (instant) setLimit(items.length)
  }, [instant, items.length])
  useEffect(() => {
    const node = box.current
    if (node) node.scrollTo({ top: node.scrollHeight, behavior: instant || still() ? 'instant' : 'smooth' })
  }, [shown, instant])
  return (
    <div className="progress-log">
      <div className="trace-controls row">
        <span>Etapy · {shown} z {items.length}</span>
        {!reduced && !paused && (advancing ? (
          <button onClick={() => setSkip(true)} type="button"><Pause />Pokaż całość</button>
        ) : complete && (
          <button onClick={() => { setLimit(1); setSkip(false) }} type="button"><RotateCcw />Odtwórz</button>
        ))}
      </div>
      <ol className="stream" ref={box} aria-live="polite" aria-label="Odebrane zdarzenia">
        {items.slice(0, shown).map(item => {
          const Icon = icons[item.status]
          return (
            <li key={item.runId + item.seq} data-status={item.status} data-source={item.source}>
              <span className="step-marker"><Icon aria-hidden /><span className="sr-only">{statuses[item.status]}</span></span>
              <div className="row">
                <span>{sources[item.source]}</span>
                <time>{(item.elapsedMs / 1000).toLocaleString('pl-PL', { maximumFractionDigits: 2 })} s</time>
              </div>
              {item.source === 'store' ? <Merchant name={item.label} /> : <b>{item.label}</b>}
              <p>{item.value}</p>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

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
}

export function Inspector({ side, active, paused, snapshot, step, operation, trace, product, offer, gift }: Props) {
  const { result, phase, submitted } = operation
  const { wallet } = snapshot
  const transfer = result?.proposal?.intent.kind === 'transfer' ? result.proposal.intent : undefined
  const card = transfer ? wallet.items.find(item => item.id === transfer.itemId && item.kind === 'gift') : gift
  const state = result?.proposal?.intent.kind ?? (result?.product ? 'buy' : result?.evidence.action === 'transfer' ? 'transfer' : undefined)
  const mode = step === 'assist' ? (state || (result?.offer ? 'verify' : 'assist')) : step
  const selected = result?.product ? snapshot.products.find(p => p.id === result.product?.id) ?? result.product : product
  const source = result?.offer ?? offer
  const text = submitted?.intent.kind === 'verify' ? submitted.intent.text : submitted?.message
  const label = side === 'sources' ? 'Źródła danych' : 'Przebieg analizy'
  const Icon = side === 'sources' ? Database : Activity
  const { entries, connected } = trace
  const last = entries.at(-1)
  const checks = result?.checks ?? result?.evidence.checks
  const confirmed = result?.evidence.reason === 'PURCHASED' || result?.evidence.reason === 'TRANSFERRED'
  return (
    <aside className={'monitor ' + side} aria-label={label} aria-hidden={!active} inert={!active}>
      {active && <div className="monitor-body">
        <h2><Icon />{label}</h2>
        <div className="cable" data-running={!!phase || last?.status === 'active'} aria-hidden="true"><i /></div>
        {side === 'sources' ? <>
          {operation.focusItem && <StorePreview item={operation.focusItem} paused={paused} />}
          {result?.catalog ? (
            <section className="source-list">
              <h3><Store />Publiczny katalog</h3>
              <p>Liczba dopasowań · {result.catalog.total}</p>
              {result.catalog.sources?.map(s => (
                <div className="supplier" key={s.store}>
                  <div className="row"><Merchant name={s.store} /><strong>{s.count}</strong></div>
                </div>
              ))}
            </section>
          ) : mode === 'buy' && selected ? (
            <section className="source-list">
              <h3><Store />{selected.title}</h3>
              <p>{selected.deals.some(d => d.url) ? 'Źródła i daty odczytu cen' : 'Porównanie ofert'}</p>
              {selected.deals.map(d => (
                <div key={d.dealId} className="supplier" data-selected={d.dealId === result?.proposal?.deal?.dealId}>
                  <div className="row"><Merchant name={d.merchant} url={d.url} /><strong>{pln(d.totalGrosz)}</strong></div>
                  <Terms deal={d} />
                </div>
              ))}
            </section>
          ) : mode === 'verify' && source ? (
            <section className="source-list">
              <h3><ReceiptText />Oferta {source.ticketId}</h3>
              <p>{source.event} · v{source.version}</p>
              <p>{source.venue} · {source.day}</p>
              <p>{source.sector} · Brama {source.gate}</p>
              <p>{source.channel === 'external' ? 'Wiadomość prywatna' : 'Oficjalna kasa'}</p>
              {result && text && text.length <= 230 && <MarkedText text={text} result={result} />}
              <p className="fact">{snapshot.approvedOfferIds?.includes(source.id) ? 'Oryginał w zweryfikowanych' : 'Poza zweryfikowanymi'}</p>
            </section>
          ) : mode === 'transfer' ? (
            <section className="source-list">
              <h3><Gift />Przekazanie karty</h3>
              <div className="flow-map"><b>{names[wallet.user]}</b><ArrowRight /><b>{wallet.user === 'max' ? 'Ola' : 'Max'}</b></div>
              {card && !confirmed && <p>{card.id} · {pln(card.valueGrosz)} · v{card.version}</p>}
              {confirmed && <p>{result?.explanation}</p>}
            </section>
          ) : <section className="source-list">
            <h3><Store />Katalog ofert</h3>
            {snapshot.products.map(p => <div className="mini-product row" key={p.id}><span>{p.title}</span><b>od {pln(p.totalGrosz)}</b></div>)}
          </section>}
          <section className="source-list">
            <h3><Database />SQLite · stan konta</h3>
            <div className="row"><span>Konto</span><strong>{names[wallet.user]}</strong></div>
            {wallet.items.map(i => <div className="row" key={i.id}>
              <span>{i.kind === 'gift' ? 'Karta' : 'Zamówienie'} {i.id}</span>
              <span>{pln(i.valueGrosz)} · v{i.version}</span>
            </div>)}
          </section>
        </> : <>
          <div className="connection" data-ready={connected}>
            <Radio size={16} />{connected ? 'Połączono z serwerem' : 'Brak strumienia zdarzeń'}
          </div>
          {last ? <Timeline key={last.runId} items={entries} paused={paused} /> :
            <p className="trace-wait"><CircleDashed />{phase ? 'Czekam na dane z serwera.' : result || operation.error
              ? 'Brak zapisanych zdarzeń dla tej operacji.' : 'Wyślij prośbę, żeby zobaczyć kolejne etapy.'}</p>}
          {result && <div className={'monitor-result ' + (result.evidence.reason === 'CANCELLED' ? 'neutral' : result.decision)}>
            <h3>{confirmed ? <BadgeCheck /> : <ShieldCheck />}{result.proposal ? 'Wymagana zgoda' :
              result.evidence.reason === 'CANCELLED' ? 'Anulowano' : decisions[result.decision].label}</h3>
            <p>{result.explanation}</p>
            <b>Zmienione wpisy · {result.evidence.writes}</b>
          </div>}
          {!entries.length && <Proof items={checks} />}
        </>}
      </div>}
    </aside>
  )
}
