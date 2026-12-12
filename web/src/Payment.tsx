import { BadgeCheck, ChevronRight, Gift } from 'lucide-react'
import type { Deal, Receipt } from '../../shared/shop.ts'
import { deliveryUnknown } from '../../shared/shipping.ts'
import { externalMethods, giftCredit, paymentNames } from './checkout.ts'
import type { CheckoutMethod, GiftCredit } from './checkout.ts'
import { pln } from './logic.ts'
import './payment.css'

function Method({ method }: { method: CheckoutMethod }) {
  return <span className="method">
    {method === 'gift' ? <Gift /> : <img src={'/payment/' + method + '.svg'} width="48" height="32" alt="" />}
    {paymentNames[method]}
  </span>
}

type PaymentProps = {
  credit?: GiftCredit
  applied: boolean
  change: (useGift: boolean) => void
  choose: (method: CheckoutMethod) => void
  disabled: boolean
}

export function Payment({ credit, applied, change, choose, disabled }: PaymentProps) {
  const full = applied && credit?.dueGrosz === 0
  return (
    <fieldset className="payment" disabled={disabled}>
      <legend>Wybierz metodę <span>Płatność testowa</span></legend>
      {credit && <label className="use-credit">
        <input type="checkbox" checked={applied} onChange={event => change(event.currentTarget.checked)} />
        <span>Zastosuj kartę {credit.merchant} · {credit.itemId}</span>
        <b>−{pln(credit.appliedGrosz)}</b>
      </label>}
      {full ? <button className="small" type="button" onClick={() => choose('gift')}>Użyj karty podarunkowej <ChevronRight /></button> :
        <div className="payment-options">
          {externalMethods.map(id => (
            <button type="button" key={id} onClick={() => choose(id)}>
              <Method method={id} />
            </button>
          ))}
        </div>}
    </fieldset>
  )
}

export function PaymentSummary({ method, deal, credit }: { method: CheckoutMethod; deal: Deal; credit?: GiftCredit }) {
  return (
    <div className="payment-summary" data-testid="payment-summary" aria-live="polite">
      <dl>
        <div><dt>Sklep</dt><dd>{deal.merchant}</dd></div>
        <div><dt>{deliveryUnknown(deal) ? 'Cena bez dostawy' : 'Cena z dostawą'}</dt><dd>{pln(deal.totalGrosz)}</dd></div>
        {credit && <>
          <div><dt>Karta {credit.merchant} · {credit.itemId}</dt><dd>−{pln(credit.appliedGrosz)}</dd></div>
          <div><dt>Na karcie zostanie</dt><dd>{pln(credit.remainingGrosz)}</dd></div>
        </>}
        <div><dt>Płatność testowa</dt><dd><Method method={method} /></dd></div>
      </dl>
      <div className="row total"><span>{credit ? 'Do dopłaty' : 'Do zapłaty'}</span>
        <strong>{pln(credit?.dueGrosz ?? deal.totalGrosz)}</strong></div>
    </div>
  )
}

const timestamp = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Europe/Warsaw' })

export function ReceiptCard({ receipt, details = false }: { receipt: Receipt; details?: boolean }) {
  const credit = giftCredit(receipt)
  return (
    <section className="payment-record" aria-label="Potwierdzenie płatności testowej" data-testid="receipt">
      <div className="row">
        <h3><BadgeCheck />Zamówienie {receipt.orderId}</h3>
        <strong>{pln(receipt.totalGrosz)}</strong>
      </div>
      <p>{receipt.title} · {receipt.url ? <a href={receipt.url} target="_blank" rel="noopener noreferrer">{receipt.merchant}</a> : receipt.merchant}</p>
      <dl>
        {credit && <>
          <div><dt>Zapłacono kartą {credit.itemId}</dt><dd>{pln(credit.appliedGrosz)}</dd></div>
          <div><dt>Na karcie pozostało</dt><dd>{pln(credit.remainingGrosz)}</dd></div>
        </>}
        <div><dt>Metoda</dt><dd>{paymentNames[receipt.method]}{credit && credit.dueGrosz > 0 && ' · ' + pln(credit.dueGrosz)}</dd></div>
        {details && <div><dt>Data operacji</dt><dd><time dateTime={receipt.paidAt}>{timestamp.format(new Date(receipt.paidAt))}</time></dd></div>}
      </dl>
      <small>Płatność testowa</small>
    </section>
  )
}
