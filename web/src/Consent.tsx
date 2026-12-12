import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, BadgeCheck, CircleAlert, Clock3, RefreshCw, ShieldCheck } from 'lucide-react'
import type { Deal, Proposal, Snapshot } from '../../shared/shop.ts'
import { deliveryUnknown, shippingNotice } from '../../shared/shipping.ts'
import { duration, names, pln } from './logic.ts'
import { GlassSlideToConfirm, still } from './glass/controls.tsx'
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

export function Offers({ deals, pick }: { deals: Deal[]; pick?: Deal }) {
  return (
    <div className="offers" data-count={deals.length} role="group" aria-label="Porównanie cen">
      {deals.map(deal => (
        <div className="deal" key={deal.dealId} data-picked={deal.dealId === pick?.dealId}>
          <div className="row">
            <Merchant name={deal.merchant} url={deal.url} />
            <strong>{deal.dealId === pick?.dealId && <BadgeCheck aria-label="Wybrana oferta" size={18} />}{pln(deal.totalGrosz)}</strong>
          </div>
          <Terms deal={deal} />
        </div>
      ))}
    </div>
  )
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
    if (expires || phase || (buy && !method) || (applied && !chosen)) return
    resolve('confirm', method, chosen?.itemId)
  }
  const price = current?.deals.find(d => d.dealId === deal?.dealId)
  const changed = deal && price && (deal.totalGrosz !== price.totalGrosz || deal.version !== price.version)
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
        <span className="label"><ShieldCheck size={18} /> {buy ? method ? 'Sprawdź i potwierdź' : 'Wybierz płatność' : 'Czekam na zgodę'}</span>
        <span className="time"><Clock3 size={15} />do {time.toLocaleTimeString('pl-PL')}</span>
      </div>
      <h2 tabIndex={-1}>{buy ? current?.title : 'Potwierdź przekazanie karty'}</h2>
      {method && deal
        ? <PaymentSummary method={method} deal={deal} credit={chosen} />
        : <>
      {!buy && result?.giftPlan && <p className="signal">Ola dostanie kartę {result.giftPlan.merchant} i link do {result.giftPlan.title}. Słuchawki pozostaną propozycją.</p>}
      {buy && current && <Offers deals={current.deals} pick={changed ? undefined : deal} />}
      <p className={buy ? 'sr-only' : 'summary'}>{buy && deal ? 'Wybrano ' + deal.merchant + ' za ' + pln(deal.totalGrosz) : proposal.summary}</p>
      {buy && deal && deliveryUnknown(deal) && <p className="signal">{shippingNotice}</p>}
      {buy && deal?.fulfilment === 'shipping' && !changed && <p className="signal">Wybrano {deal.merchant}. Testowy termin dostawy · {duration(deal.deliveryDays)}.</p>}
      {!changed && !deal?.fulfilment && result?.signals[0] && <p className="signal">{result.signals[0]}</p>}
      </>}
      {changed && <div role="alert" className="price-change">
        <CircleAlert />
        <div>
          <strong>Cena się zmieniła</strong>
          <p>W propozycji {pln(deal.totalGrosz)}. W sklepie {pln(price.totalGrosz)}.</p>
          <p>Potwierdzenie dotyczy tylko pierwotnej ceny.</p>
        </div>
      </div>}
      {!method && <div className="total row">
        <span>{buy ? 'Do zapłaty z limitu ' + pln(intent.limitGrosz) : intent.itemId + ' · v' + proposal.version + ' →'}</span>
        <strong>{buy ? pln(chosen?.dueGrosz ?? deal!.totalGrosz) : names[intent.recipient]}</strong>
      </div>}
      {buy && !method && <Payment credit={credit} applied={applied} change={setApplied} choose={setMethod} disabled={!!phase || expires} />}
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
      {expires ? <p role="status">Czas minął. Anuluj i poproś o nową propozycję.</p> : (
        (!buy || method) && <GlassSlideToConfirm label="Przesuń, by potwierdzić" disabled={!!phase} onConfirm={confirm} />
      )}
      <div className="confirm-actions">
        <button type="button" className="plain" disabled={!!phase} onClick={() => resolve('cancel')}>
          {phase === 'cancel' ? 'Anuluję…' : 'Anuluj'}
        </button>
        {(!buy || method) && <button type="button" className="small" disabled={!!phase || expires} onClick={confirm}>
          {phase === 'confirm' ? 'Zapisuję…' : buy ? 'Potwierdź zakup' : 'Potwierdź przekazanie'}
        </button>}
      </div>
    </section>
  )
}
