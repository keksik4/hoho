import { useState } from 'react'
import { ArrowRight, ChevronRight, History, Info, Package, WalletCards } from 'lucide-react'
import type { Evidence, Item, Snapshot } from '../../shared/shop.ts'
import { giftStore } from './checkout.ts'
import { ReceiptCard } from './Payment.tsx'
import { CardPrint } from './art/CardPrint.tsx'
import { activity, names, pln, reasons } from './logic.ts'
import { Checks, decisions, Modal } from './ui.tsx'
import './wallet.css'

const clock = new Intl.DateTimeFormat('pl-PL', { timeStyle: 'medium' })
const plural = new Intl.PluralRules('pl-PL')

function changes(count: number) {
  if (!count) return 'bez zmian'
  const form = plural.select(count)
  return count + (form === 'one' ? ' zmiana' : form === 'few' ? ' zmiany' : ' zmian')
}

type Props = {
  snapshot: Snapshot
  compact?: boolean
  disabled?: boolean
  manage?: () => void
  unwrap?: (id: string) => void
  matchedId?: string
  comparing?: boolean
  onTransfer?: (itemId: string) => void
}

function GiftFace({ item }: { item: Item }) {
  const name = giftStore(item)
  return (
    <span className="wallet-gift-face" data-store={name}>
      <CardPrint music={name === 'Media Expert'} />
      {name === 'Empik' ? <img className="gift-wordmark" src="/payment/empik.svg" width="72" height="26" alt="Empik" />
        : name === 'Media Expert' ? <span className="gift-me">media<span> expert</span></span>
        : <span className="gift-issuer">{name ?? item.title}</span>}
      <strong>{pln(item.valueGrosz)}</strong>
      <span className="wallet-serial">{item.id} <span>v{item.version}</span></span>
    </span>
  )
}

function HistoryLog({ events }: { events: Evidence[] }) {
  if (!events.length) return <p>W tym portfelu nie ma jeszcze operacji.</p>
  return (
    <ol className="history wallet-log">
      {events.map(event => {
        const cancelled = event.reason === 'CANCELLED'
        const { label, icon: Icon } = cancelled ? { label: 'Anulowano', icon: Info } : decisions[event.decision]
        const title = activity[event.action] || 'Operacja'
        return (
          <li key={event.id}>
            <div className="row">
              <strong data-status={cancelled ? 'cancelled' : event.decision}>
                <Icon size={20} aria-hidden />{title} · {label}
              </strong>
              <time dateTime={event.time}>
                {Number.isFinite(Date.parse(event.time)) ? clock.format(new Date(event.time)) : 'Brak godziny'}
              </time>
            </div>
            <p>{reasons[event.reason] || 'Zarejestrowano decyzję serwera.'}</p>
            <details>
              <summary>
                <ChevronRight size={18} aria-hidden />
                <span>Szczegóły<span className="sr-only">, {title}, {label}</span> · {changes(event.writes)}</span>
              </summary>
              <Checks items={event.checks} />
              {reasons[event.reason] && <small>Kod decyzji <code>{event.reason}</code></small>}
            </details>
          </li>
        )
      })}
    </ol>
  )
}

function WalletView({ snapshot, compact = false, onTransfer, disabled, manage, unwrap, comparing, matchedId }: Props) {
  const { wallet, events } = snapshot
  const [dialog, setDialog] = useState<'history' | { id: string }>()
  const gifts = wallet.items.filter(item => item.kind === 'gift')
  const orders = wallet.items.filter(item => item.kind === 'order')
  const condensed = compact && orders.length > 0
  const selected = typeof dialog === 'object' && wallet.items.find(item => item.id === dialog.id)
  const receipt = selected && selected.kind === 'order' && snapshot.receipts?.find(r => r.orderId === selected.id)
  const close = () => setDialog(undefined)
  return (
    <aside className="wallet" aria-label="Moje karty" data-testid="cards" data-compact={compact}>
      <div className="wallet-shell" data-condensed={condensed}>
        <div className="row wallet-title">
          <h2><WalletCards aria-hidden />Moje karty</h2>
          <button type="button" className="wallet-history" aria-label="Historia operacji" aria-haspopup="dialog"
            onClick={() => setDialog('history')}>
            <History aria-hidden />Historia
          </button>
        </div>
        <div className="wallet-pocket">

          {gifts.length > 0 && (
            <div className="wallet-gifts">
              <h3 className="sr-only">Karty podarunkowe</h3>
              {gifts.map(item => (
                <button type="button" className="wallet-gift" key={item.id + ':' + item.version}
                  data-match={comparing ? matchedId === item.id : undefined}
                  data-item={item.id} data-version={item.version} data-testid={'item-' + item.id}
                  aria-haspopup="dialog" onClick={() => setDialog({ id: item.id })}>
                  <span className="sr-only">Karta podarunkowa </span>
                  <GiftFace item={item} />
                  {comparing && <span className="gift-match">{matchedId === item.id ? 'Pasuje' : 'Nie pasuje'}</span>}
                </button>
              ))}
            </div>
          )}
          {orders.length > 0 && (
            <div className="wallet-orders">
              {orders.map(item => (
                <button type="button" key={item.id} data-item={item.id} data-version={item.version}
                  data-testid={'item-' + item.id} aria-haspopup="dialog" onClick={() => setDialog({ id: item.id })}>
                  <Package aria-hidden /><span>{item.id}</span>
                  <span className="wallet-name">{item.title}</span><ChevronRight aria-hidden />
                </button>
              ))}
            </div>
          )}
          {manage && <button className="manage-gifts plain" type="button" disabled={disabled}
            onClick={manage} aria-haspopup="dialog">Zarządzaj kartami <ChevronRight size={17} /></button>}
          {!wallet.items.length && <p className="wallet-empty">Nie masz jeszcze kart ani zamówień.</p>}
        </div>
      </div>
      {selected && (
        <Modal title={selected.kind === 'gift' ? selected.title : 'Zamówienie ' + selected.id} close={close}>
          {selected.kind === 'gift' && <div className="wallet-preview"><GiftFace item={selected} /></div>}
          <div className="wallet-detail">
            {selected.giftPlan && wallet.user === selected.giftPlan.recipient && <div className="received-gift">
              <strong>Prezent od Maxa</strong>
              <a href={selected.giftPlan.url} target="_blank" rel="noopener noreferrer">{selected.giftPlan.title}</a>
              <p>{selected.giftPlan.merchant} · {pln(selected.giftPlan.dueTodayGrosz)}</p>
              <p>Symulacja promocji · {selected.giftPlan.code} od {new Date(selected.giftPlan.promotionDate).toLocaleDateString('pl-PL')}</p>
              {unwrap && <button type="button" className="small" onClick={() => { close(); unwrap(selected.id) }}>Otwórz prezent</button>}
            </div>}
            {receipt && <ReceiptCard receipt={receipt} details />}
            {selected.kind === 'order' && !receipt && (
              <>
                <strong><Package aria-hidden />{selected.title}</strong>
                <div className="row"><span>Kwota zamówienia</span><b>{pln(selected.valueGrosz)}</b></div>
              </>
            )}
            <div className="row"><span>Właściciel</span><b>{names[wallet.user]}</b></div>
            <div className="row"><span>Wersja</span><b>{selected.version}</b></div>
          </div>
          {selected.kind === 'gift' && onTransfer && (
            <button type="button" className="small wallet-transfer" disabled={disabled}
              onClick={() => { close(); onTransfer(selected.id) }}>
              Przekaż kartę <ArrowRight aria-hidden />
            </button>
          )}
        </Modal>
      )}
      {dialog === 'history' && (
        <Modal title="Historia operacji" close={close}>
          <HistoryLog events={events} />
        </Modal>
      )}
    </aside>
  )
}

// A new owner must not inherit the previous account's open item or history.
export function Wallet(props: Props) {
  return <WalletView key={props.snapshot.wallet.user} {...props} />
}
