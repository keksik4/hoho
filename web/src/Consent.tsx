import { serverText, t } from './i18n.ts'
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

function summaryText(summary: string, giftTitle?: string) {
  const translated = serverText(summary)
  // The transfer summary can end with an unchanged catalogue title.
  if (!giftTitle || !translated.endsWith(giftTitle + '.')) return translated
  return translated.slice(0, -giftTitle.length - 1) + serverText(giftTitle) + '.'
}

export function Merchant({ name, url }: { name: string; url?: string }) {
  const identity = <><StoreMark name={name} url={url} /><b>{name}</b></>
  return url ? (
    <a className="merchant" href={url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
      {identity}<span className="sr-only">{t(', zobacz ofertę w nowej karcie', ', view offer in a new tab')}</span>
    </a>
  ) : <span className="merchant">{identity}</span>
}

export function Terms({ deal }: { deal: Deal }) {
  const unknown = deliveryUnknown(deal)
  const checkedAt = deal.checkedAt && new Intl.DateTimeFormat(t('pl-PL', 'en-GB'), {
    dateStyle: 'short', timeStyle: deal.checkedAt.length === 10 ? undefined : 'short', timeZone: 'Europe/Warsaw',
  }).format(new Date(deal.checkedAt))
  return <div className="deal-terms">
    <span>{unknown ? t('Dostawa do sprawdzenia', 'Check delivery cost') : deal.shippingGrosz > 0
      ? pln(deal.baseGrosz) + ' + ' + pln(deal.shippingGrosz) : t('Dostawa 0 zł', 'Free delivery')}
      {!deal.fulfilment && ' · ' + duration(deal.deliveryDays)}</span>
    {deal.checkedAt && <time dateTime={deal.checkedAt} title={t('Data odczytu ceny', 'Price checked')}>
      <span className="sr-only">{t('Sprawdzono ', 'Checked ')}</span>
      {checkedAt}
    </time>}
  </div>
}

type ConsentProps = { snapshot: Snapshot; proposal: Proposal; operation: Operation; guided: boolean; story?: boolean }

export function Consent({ snapshot, proposal, operation, guided, story = false }: ConsentProps) {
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
    <section className="consent" aria-label={t('Decyzja', 'Decision')} data-testid="decision" data-decision="review"
      data-reason={result?.evidence.reason} ref={section} data-payment={method}>
      <div className="row">
        <span className="label"><ShieldCheck size={18} /> {buy ? method ? t('Potwierdzenie', 'Confirmation') : t('Porównanie ofert', 'Compare offers') : t('Czekam na zgodę', 'Awaiting approval')}</span>
        <span className="time"><Clock3 size={15} />{t('do ', 'until ')}{time.toLocaleTimeString(t('pl-PL', 'en-GB'))}</span>
      </div>
      <h2 tabIndex={-1}>{buy ? current && serverText(current.title) : t('Potwierdź przekazanie karty', 'Confirm gift card transfer')}</h2>
      {buy && deal && <OfferSafety safety={price?.safety ?? deal.safety} controlAd={operation.focusItem?.controlAd} />}
      {method && deal
        ? <PaymentSummary method={method} deal={deal} credit={chosen} story={story} />
        : <>
      {!buy && result?.giftPlan && <p className="signal">
        {t(`Ola dostanie kartę ${result.giftPlan.merchant} i link do ${serverText(result.giftPlan.title)}. Sama zdecyduje o zakupie słuchawek.`,
          `Ola will receive a ${result.giftPlan.merchant} gift card and a link to ${serverText(result.giftPlan.title)}. She can decide whether to buy the headphones.`)}
      </p>}
      {buy && current && <OfferList deals={current.deals} pick={changed ? undefined : deal} />}
      <p className={buy ? 'sr-only' : 'summary'}>{buy && deal
        ? t('Wybrano ', 'Selected ') + deal.merchant + t(' za ', ' for ') + pln(deal.totalGrosz)
        : summaryText(proposal.summary, result?.giftPlan?.title)}</p>
      {buy && deal && deliveryUnknown(deal) && <p className="signal">
        {story ? t('Koszt dostawy do sprawdzenia. Kwota obejmuje tylko produkt.', 'Delivery cost is unknown. The total covers the item only.')
          : serverText(shippingNotice)}
      </p>}
      </>}
      {changed && <div role="alert" className="price-change">
        <CircleAlert />
        <div>
          <strong>{blocked ? t('Oferta zablokowana', 'Offer blocked') : t('Cena się zmieniła', 'Price changed')}</strong>
          {!blocked && deal && price && <p>{t('W propozycji', 'Proposed price')} {pln(deal.totalGrosz)}. {t('W sklepie', 'Store price')} {pln(price.totalGrosz)}.</p>}
          <p>{t('Potrzebna jest nowa oferta.', 'Request a new offer.')}</p>
        </div>
      </div>}
      {!method && !changed && deal?.coupon && <div className="shop-coupon">
        <span>{t('Kod sHoHop', 'sHoHop code')} · {deal.coupon.code}
          <small>{t('Rabat w symulacji na produkt za ', 'Test discount on an item priced at ')}{pln(deal.coupon.originalGrosz)}</small>
        </span><b>−{pln(deal.coupon.discountGrosz)}</b>
      </div>}
      {!method && !changed && <div className="total row">
        <span>{buy ? (chosen ? t('Do dopłaty', 'Balance due') : t('Razem', 'Total')) + t(' · limit ', ' · budget ') + pln(intent.limitGrosz) : intent.itemId + ' · v' + proposal.version + ' →'}</span>
        <strong>{buy ? pln(chosen?.dueGrosz ?? deal!.totalGrosz) : names[intent.recipient] + (guided ? '' : ' · @' + intent.recipient)}</strong>
      </div>}
      {buy && !method && !changed && <Payment credit={credit} applied={applied} change={setApplied} choose={setMethod}
        disabled={!!phase || expires} story={story} />}
      <div className="consent-info">
        <Proof items={result?.checks ?? result?.evidence.checks} signals={result?.signals} />
        {guided && !story && buy && !method && !current?.referenceId && !changed && !expires && (
          <button type="button" disabled={!!phase} className="market plain" onClick={() => resolve('market')}>
            <RefreshCw /> {t('Zmień cenę w symulacji', 'Change simulated price')}
          </button>
        )}
        {method && <button className="plain prev-method" type="button" disabled={!!phase || expires}
          onClick={() => setMethod(undefined)}><ArrowLeft size={16}/> {t('Zmień metodę', 'Change method')}</button>}
      </div>
      {expires && <p role="status">{t('Czas minął. Poproś o nową propozycję.', 'This offer has expired. Request a new one.')}</p>}
      <div className="confirm-actions">
        <button type="button" className="plain" disabled={!!phase} onClick={() => resolve('cancel')}>
          {phase === 'cancel' ? t('Anuluję…', 'Cancelling…') : t('Anuluj', 'Cancel')}
        </button>
        {buy && (changed || expires) && operation.submitted && <button type="button" className="small" disabled={!!phase}
          onClick={() => { if (operation.submitted) operation.ask(operation.submitted) }}>
          <RefreshCw size={17} /> {t('Sprawdź cenę ponownie', 'Check price again')}
        </button>}
        {(!buy || method) && !changed && !expires && <button type="button" className="small authorize" disabled={!!phase || expires} onClick={confirm}>
          {phase === 'confirm' ? t('Zapisuję…', 'Saving…') : buy ? t('Potwierdź zakup', 'Confirm purchase') : t('Potwierdź przekazanie', 'Confirm transfer')}
        </button>}
      </div>
    </section>
  )
}
