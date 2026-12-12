import { useEffect, useRef } from 'react'
import { Activity, ArrowRight, BadgeCheck, CircleDashed, Database, Gift, Radio, ReceiptText, ShieldCheck, Store } from 'lucide-react'
import type { Item, Offer, Product, Snapshot } from '../../shared/shop.ts'
import type { TraceStep } from '../../shared/trace.ts'
import type { Mode } from './logic.ts'
import { names, pln, duration } from './logic.ts'
import type { Operation } from './useOperation.ts'
import type { Trace } from './useTrace.ts'
import { Checks, decisions, MarkedText } from './ui.tsx'
import { Merchant } from './Consent.tsx'
import { still } from './glass/controls.tsx'
import './inspector.css'

const sources = { request: 'Prośba', model: 'Claude', registry: 'Rejestr', store: 'Sklep', policy: 'Reguła', wallet: 'Portfel' }

function Timeline({ items }: { items: TraceStep[] }) {
  const box = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const node = box.current
    if (node) node.scrollTo({ top: node.scrollHeight, behavior: still() ? 'instant' : 'smooth' })
  }, [items])
  return (
    <ol className="stream" ref={box} aria-live="polite">
      {items.map(item => (
        <li key={item.runId + item.seq} data-status={item.status}>
          <div className="row">
            <span>{sources[item.source]}</span>
            <time>{(item.elapsedMs / 1000).toLocaleString('pl-PL', { maximumFractionDigits: 2 })} s</time>
          </div>
          <b>{item.label}</b>
          <p>{item.value}</p>
        </li>
      ))}
    </ol>
  )
}

type Props = {
  side: 'sources' | 'decision'
  active: boolean
  snapshot: Snapshot
  step: Mode
  operation: Operation
  trace: Trace
  product?: Product
  offer?: Offer
  gift?: Item
}

export function Inspector({ side, active, snapshot, step, operation, trace, product, offer, gift }: Props) {
  const { result, phase, submitted } = operation
  const { wallet } = snapshot
  const state = result?.proposal?.intent.kind ?? (result?.product ? 'buy' : undefined)
  const mode = step === 'assist' ? (state || (result?.offer ? 'verify' : 'assist')) : step
  const selected = result?.product ? snapshot.products.find(p => p.id === result.product?.id) : product
  const source = result?.offer ?? offer
  const text = submitted?.intent.kind === 'verify' ? submitted.intent.text : submitted?.message
  const label = side === 'sources' ? 'Źródła danych' : 'Decyzje i reguły'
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
          {mode === 'buy' && selected ? (
            <section className="source-list">
              <h3><Store />{selected.title}</h3>
              {selected.deals.map(d => (
                <div key={d.dealId} className="supplier" data-selected={d.dealId === result?.proposal?.deal?.dealId}>
                  <div className="row"><Merchant name={d.merchant} /><strong>{pln(d.totalGrosz)}</strong></div>
                  <span>{pln(d.baseGrosz)} + {pln(d.shippingGrosz)} · {duration(d.deliveryDays)}</span>
                </div>
              ))}
            </section>
          ) : mode === 'verify' && source ? (
            <section className="source-list">
              <h3><ReceiptText />Oferta {source.ticketId}</h3>
              <p>{source.event} · v{source.version}</p>
              <p>{source.venue} · {source.day}</p>
              <p>Sektor {source.sector} · Wejście {source.gate}</p>
              <p>{source.channel === 'external' ? 'Wiadomość prywatna' : 'Oficjalna kasa'}</p>
              {result && text && <MarkedText text={text} result={result} />}
              <p className="fact">{snapshot.approvedOfferIds?.includes(source.id) ? 'W zweryfikowanych' : 'Poza zweryfikowanymi'}</p>
            </section>
          ) : mode === 'transfer' ? (
            <section className="source-list">
              <h3><Gift />Przekazanie karty</h3>
              <div className="flow-map"><b>{names[wallet.user]}</b><ArrowRight /><b>{wallet.user === 'max' ? 'Ola' : 'Max'}</b></div>
              {gift && !confirmed && <p>{gift.id} · {pln(gift.valueGrosz)} · v{gift.version}</p>}
              {confirmed && <p>{result?.explanation}</p>}
            </section>
          ) : <section className="source-list">
            <h3><Store />Katalog</h3>
            {snapshot.products.map(p => <div className="mini-product row" key={p.id}><span>{p.title}</span><b>od {pln(p.totalGrosz)}</b></div>)}
          </section>}
          <section className="source-list">
            <h3><Database />SQLite · stan konta</h3>
            <div className="row"><span>{names[wallet.user]}</span><strong>{pln(wallet.balanceGrosz)}</strong></div>
            {wallet.items.map(i => <div className="row" key={i.id}>
              <span>{i.kind === 'gift' ? 'Karta' : 'Zamówienie'} {i.id}</span>
              <span>{pln(i.valueGrosz)} · v{i.version}</span>
            </div>)}
          </section>
        </> : <>
          <div className="connection" data-ready={connected}>
            <Radio size={16} />{connected ? 'Połączono z serwerem' : 'Brak strumienia zdarzeń'}
          </div>
          {entries.length > 0 ? <Timeline items={entries} /> :
            <p className="trace-wait"><CircleDashed />{phase ? 'Czekam na dane z serwera.' : 'Wyślij prośbę, żeby zobaczyć przebieg operacji.'}</p>}
          {result && <div className={'monitor-result ' + (result.evidence.reason === 'CANCELLED' ? 'neutral' : result.decision)}>
            <h3>{confirmed ? <BadgeCheck /> : <ShieldCheck />}{result.proposal ? 'Wymagana zgoda' :
              result.evidence.reason === 'CANCELLED' ? 'Anulowano' : decisions[result.decision].label}</h3>
            <p>{result.explanation}</p>
            <b>Zmienione wpisy · {result.evidence.writes}</b>
          </div>}
          <Checks items={checks} />
        </>}
      </div>}
    </aside>
  )
}
