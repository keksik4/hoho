import { BadgeCheck, CreditCard, Smartphone, WalletCards } from 'lucide-react'
import type { Receipt } from '../../shared/shop.ts'
import { pln } from './logic.ts'
import './payment.css'

type Method = Receipt['method']
const methods = [
  { id: 'wallet', name: 'Portfel', Icon: WalletCards },
  { id: 'blik', name: 'BLIK', Icon: Smartphone },
  { id: 'visa', name: 'Visa', Icon: CreditCard },
  { id: 'mastercard', name: 'Mastercard', Icon: CreditCard },
] as const

export function Payment({ value, choose, disabled }: { value: Method; choose: (method: Method) => void; disabled: boolean }) {
  return (
    <fieldset className="payment" disabled={disabled}>
      <legend>Płatność testowa</legend>
      <div>
        {methods.map(({ id, name, Icon }) => (
          <label key={id}>
            <input type="radio" name="payment" value={id} checked={value === id} onChange={() => choose(id)} />
            <span><Icon />{name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

const timestamp = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Europe/Warsaw' })

export function ReceiptCard({ receipt, details = false }: { receipt: Receipt; details?: boolean }) {
  return (
    <section className="payment-record" aria-label="Potwierdzenie płatności testowej" data-testid="receipt">
      <div className="row">
        <h3><BadgeCheck />Zamówienie {receipt.orderId}</h3>
        <strong>{pln(receipt.totalGrosz)}</strong>
      </div>
      <p>{receipt.title} · {receipt.merchant}</p>
      <dl>
        <div><dt>Metoda</dt><dd>{receipt.method === 'card' ? 'Karta' : methods.find(item => item.id === receipt.method)?.name}</dd></div>
        <div><dt>Saldo po zakupie</dt><dd>{pln(receipt.balanceGrosz)}</dd></div>
        {details && <div><dt>Data operacji</dt><dd><time dateTime={receipt.paidAt}>{timestamp.format(new Date(receipt.paidAt))}</time></dd></div>}
      </dl>
      <small>Płatność testowa</small>
    </section>
  )
}
