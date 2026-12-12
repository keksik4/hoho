import { serverText, t } from './i18n.ts'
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
      <legend>{t('Wybierz metodę', 'Choose payment method')} <span>{t('Płatność testowa', 'Test payment')}</span></legend>
      {credit && <label className="use-credit">
        <input type="checkbox" checked={applied} onChange={event => change(event.currentTarget.checked)} />
        <span>{t('Zastosuj kartę', 'Use gift card')} {credit.merchant} · {credit.itemId}</span>
        <b>−{pln(credit.appliedGrosz)}</b>
      </label>}
      {full ? <button className="small" type="button" onClick={() => choose('gift')}>{t('Użyj karty podarunkowej', 'Pay with gift card')} <ChevronRight /></button> :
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
        <div><dt>{t('Sklep', 'Store')}</dt><dd>{deal.merchant}</dd></div>
        <div><dt>{deliveryUnknown(deal) ? t('Cena bez dostawy', 'Price before delivery') : t('Cena z dostawą', 'Price with delivery')}</dt><dd>{pln(deal.totalGrosz)}</dd></div>
        {credit && <>
          <div><dt>{t('Karta', 'Gift card')} {credit.merchant} · {credit.itemId}</dt><dd>−{pln(credit.appliedGrosz)}</dd></div>
          <div><dt>{t('Na karcie zostanie', 'Remaining card balance')}</dt><dd>{pln(credit.remainingGrosz)}</dd></div>
        </>}
        <div><dt>{t('Płatność testowa', 'Test payment')}</dt><dd><Method method={method} /></dd></div>
      </dl>
      <div className="row total"><span>{credit ? t('Do dopłaty', 'Balance due') : t('Do zapłaty', 'Total due')}</span>
        <strong>{pln(credit?.dueGrosz ?? deal.totalGrosz)}</strong></div>
    </div>
  )
}

export function ReceiptCard({ receipt, details = false }: { receipt: Receipt; details?: boolean }) {
  const credit = giftCredit(receipt)
  const timestamp = new Intl.DateTimeFormat(t('pl-PL', 'en-GB'), { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Europe/Warsaw' })
  return (
    <section className="payment-record" aria-label={t('Potwierdzenie płatności testowej', 'Test payment receipt')} data-testid="receipt">
      <div className="row">
        <h3><BadgeCheck />{t('Zamówienie', 'Order')} {receipt.orderId}</h3>
        <strong>{pln(receipt.totalGrosz)}</strong>
      </div>
      <p>{serverText(receipt.title)} · {receipt.url ? <a href={receipt.url} target="_blank" rel="noopener noreferrer">{receipt.merchant}</a> : receipt.merchant}</p>
      <dl>
        {credit && <>
          <div><dt>{t('Zapłacono kartą', 'Paid with card')} {credit.itemId}</dt><dd>{pln(credit.appliedGrosz)}</dd></div>
          <div><dt>{t('Na karcie pozostało', 'Card balance')}</dt><dd>{pln(credit.remainingGrosz)}</dd></div>
        </>}
        <div><dt>{t('Metoda', 'Method')}</dt><dd>{paymentNames[receipt.method]}{credit && credit.dueGrosz > 0 && ' · ' + pln(credit.dueGrosz)}</dd></div>
        {details && <div><dt>{t('Data operacji', 'Date and time')}</dt><dd><time dateTime={receipt.paidAt}>{timestamp.format(new Date(receipt.paidAt))}</time></dd></div>}
      </dl>
      <small>{t('Płatność testowa', 'Test payment')}</small>
    </section>
  )
}
