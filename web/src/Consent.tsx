import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, CircleAlert, Clock3, RefreshCw, ShieldCheck } from 'lucide-react'
import type { Deal, Proposal, Snapshot } from '../../shared/shop.ts'
import { deliveryUnknown, shippingNotice } from '../../shared/shipping.ts'
import { duration, names, pln } from './logic.ts'
import { still } from './glass/controls.tsx'
import { OfferSafety } from './OfferSafety.tsx'
import { OfferList } from './OfferList.tsx'
import { Payment, PaymentSummary } from './Payment.tsx'
import { giftCredit } from './checkout.ts'
import type { CheckoutMethod } from './checkout.ts'
import { Proof } from './ui.tsx'
import type { Operation } from './useOperation.ts'

import { StoreMark } from './StoreMark.tsx'

const day = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'short', timeZone: 'Europe/Warsaw' })
const moment = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Warsaw' })

export function Merchant({ name, url }: { name: string; url?: string }) {
  const identity = <><StoreMark name={name} url={url} /><b>{name}</b></>
  return url ? (
    <a className="merchant" href={url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
      {identity}<span className="sr-only">, zobacz ofertę w nowej karcie</span>
    </a>
  ) : <span className="merchant">{identity}</span>
}

export function Terms({ deal }: { deal: Deal }) {
  const unknown = deliveryUnknown(deal)
  return <div className="deal-terms">
    <span>{unknown ? 'Dostawa do sprawdzenia' : deal.shippingGrosz > 0
      ? pln(deal.baseGrosz) + ' + ' + pln(deal.shippingGrosz) : 'Dostawa 0 zł'}
      {!deal.fulfilment && ' · ' + duration(deal.deliveryDays)}</span>
    {deal.checkedAt && <time dateTime={deal.checkedAt} title="Data odczytu ceny">
      <span className="sr-only">Sprawdzono </span>
      {(deal.checkedAt.length === 10 ? day : moment).format(new Date(deal.checkedAt))}
    </time>}
  </div>
}

type ConsentProps = { snapshot: Snapshot; proposal: Proposal; operation: Operation; guided: boolean }

export function Consent({ snapshot, proposal, operation, guided }: ConsentProps) {
  const { phase, resolve, result } = operation
  const [method, setMethod] = useState<CheckoutMethod>()
  const [applied, setApplied] = useState(false)
  const credit = giftCredit(proposal)
  const chosen = applied ? credit : undefined
  const [expires, setExpires] = useState(false)
  const section = useRef<HTMLElement>(null)
  const { intent, deal } = proposal
  const buy = intent.kind === 'buy'
  const current = buy ? snapshot.products.find(p => p.id === intent.productId) ?? result?.product : undefined
  const confirm = () => {
    if (expires || phase || changed || (buy && !method) || (applied && !chosen)) return
    resolve('confirm', method, chosen?.itemId)
  }
  const price = current?.deals.find(d => d.dealId === deal?.dealId)
  const blocked = deal?.safety?.status === 'blocked' || price?.safety?.status === 'blocked'
  const changed = blocked || (deal && price && (deal.totalGrosz !== price.totalGrosz || deal.version !== price.version))
  const time = new Date(proposal.expiresAt)

  useEffect(() => {
    const node = section.current
    if (node && node.getBoundingClientRect().top < 0) {
      node.scrollIntoView({ block: 'start', behavior: still() ? 'instant' : 'smooth' })
    }
    const timer = setTimeout(() => setExpires(true), Math.max(0, Date.parse(proposal.expiresAt) - Date.now()))
    return () => clearTimeout(timer)
  }, [proposal.expiresAt])

  useEffect(() => {
    if (method) section.current?.querySelector('h2')?.focus({ preventScroll: true })
  }, [method])

  return (
    <section className="consent" aria-label="Decyzja" data-testid="decision" data-decision="review"
      data-reason={result?.evidence.reason} ref={section} data-payment={method}>
      <div className="row">
        <span className="label"><ShieldCheck size={18} /> {buy ? method ? 'Potwierdzenie' : 'Porównanie ofert' : 'Czekam na zgodę'}</span>
        <span className="time"><Clock3 size={15} />do {time.toLocaleTimeString('pl-PL')}</span>
      </div>
      <h2 tabIndex={-1}>{buy ? current?.title : 'Potwierdź przekazanie karty'}</h2>
      {buy && deal && <OfferSafety safety={price?.safety ?? deal.safety} controlAd={operation.focusItem?.controlAd} />}
      {method && deal
        ? <PaymentSummary method={method} deal={deal} credit={chosen} />
        : <>
      {!buy && result?.giftPlan && <p className="signal">Ola dostanie kartę {result.giftPlan.merchant} i link do {result.giftPlan.title}. Słuchawki pozostaną propozycją.</p>}
      {buy && current && <OfferList deals={current.deals} pick={changed ? undefined : deal} />}
      <p className={buy ? 'sr-only' : 'summary'}>{buy && deal ? 'Wybrano ' + deal.merchant + ' za ' + pln(deal.totalGrosz) : proposal.summary}</p>
      {buy && deal && deliveryUnknown(deal) && <p className="signal">{shippingNotice}</p>}
      </>}
      {changed && <div role="alert" className="price-change">
        <CircleAlert />
        <div>
          <strong>{blocked ? 'Oferta zablokowana' : 'Cena się zmieniła'}</strong>
          {!blocked && deal && price && <p>W propozycji {pln(deal.totalGrosz)}. W sklepie {pln(price.totalGrosz)}.</p>}
          <p>Potrzebna jest nowa oferta.</p>
        </div>
      </div>}
      {!method && !changed && <div className="total row">
        <span>{buy ? (chosen ? 'Do dopłaty' : 'Razem') + ' · limit ' + pln(intent.limitGrosz) : intent.itemId + ' · v' + proposal.version + ' →'}</span>
        <strong>{buy ? pln(chosen?.dueGrosz ?? deal!.totalGrosz) : names[intent.recipient]}</strong>
      </div>}
      {buy && !method && !changed && <Payment credit={credit} applied={applied} change={setApplied} choose={setMethod} disabled={!!phase || expires} />}
      <div className="consent-info">
        <Proof items={result?.checks ?? result?.evidence.checks} signals={result?.signals} />
        {guided && buy && !method && !current?.referenceId && !changed && !expires && (
          <button type="button" disabled={!!phase} className="market plain" onClick={() => resolve('market')}>
            <RefreshCw /> Zmień cenę w symulacji
          </button>
        )}
        {method && <button className="plain prev-method" type="button" disabled={!!phase || expires}
          onClick={() => setMethod(undefined)}><ArrowLeft size={16}/> Zmień metodę</button>}
      </div>
      {expires && <p role="status">Czas minął. Poproś o nową propozycję.</p>}
      <div className="confirm-actions">
        <button type="button" className="plain" disabled={!!phase} onClick={() => resolve('cancel')}>
          {phase === 'cancel' ? 'Anuluję…' : 'Anuluj'}
        </button>
        {buy && (changed || expires) && operation.submitted && <button type="button" className="small" disabled={!!phase}
          onClick={() => { if (operation.submitted) operation.ask(operation.submitted) }}>
          <RefreshCw size={17} /> Sprawdź cenę ponownie
        </button>}
        {(!buy || method) && !changed && !expires && <button type="button" className="small authorize" disabled={!!phase || expires} onClick={confirm}>
          {phase === 'confirm' ? 'Zapisuję…' : buy ? 'Potwierdź zakup' : 'Potwierdź przekazanie'}
        </button>}
      </div>
    </section>
  )
}
