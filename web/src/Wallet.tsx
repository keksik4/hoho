import { useState } from 'react'
import { ArrowRight, ChevronRight, History, Info, Package, WalletCards } from 'lucide-react'
import type { Evidence, Item, Snapshot } from '../../shared/shop.ts'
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
  onTransfer?: (itemId: string) => void
}

function Cash() {
  return (
    <svg className="wallet-cash" viewBox="0 0 174 106" stroke="#102347" strokeWidth="3.1"
      strokeLinecap="round" strokeLinejoin="round" fill="none" aria-hidden="true">
      <g transform="rotate(-16 88 57)">
        <rect x="28" y="34" width="115" height="59" rx="8" fill="#3ba181"/>
        <rect x="28" y="27" width="115" height="59" rx="8" fill="#6fcda7"/>
        <rect x="28" y="20" width="115" height="59" rx="8" fill="#8deec2"/>
        <path d="M37 39q10 0 10-10h76q0 10 11 10v21q-11 0-11 10H47q0-10-10-10Z" fill="#65d5ae" strokeWidth="2.2"/>
        <circle cx="85" cy="50" r="18" fill="#bfffd8" strokeWidth="2.5"/>
        <path d="m75 50 7 7 13-15" strokeWidth="4.3"/>
        <path d="M48 51h8m58 0h8M37 86h88" strokeWidth="2.4"/>
        <path d="M51 25h23m8 0h5" stroke="#eaffce"/>
      </g>
      <g className="wallet-coin">
        <circle cx="47" cy="78" r="23" fill="#f3a133"/>
        <circle cx="44" cy="74" r="23" fill="#ffda45"/>
        <circle cx="44" cy="74" r="17" stroke="#e1972e" strokeWidth="2.6"/>
        <path d="M27 67q4-10 15-11" stroke="#fffacc" strokeWidth="3.4"/>
        <path d="M37 69v4m13-4v4m-13 5q7 8 13 0" strokeWidth="2.8"/>
      </g>
      <g className="wallet-sparks" fill="#fff5a2" strokeWidth="2.4">
        <path d="M20 15q1 10 10 12-9 2-10 12-2-10-10-12 9-2 10-12ZM151 68q2 12 11 14-9 2-11 14-2-12-11-14 9-2 11-14Z"/>
        <path d="m41 12 2 7m-14-6 5 7m127 14v10m-5-5h10" stroke="#fff" fill="none" strokeWidth="3.6"/>
      </g>
    </svg>
  )
}

function Bow() {
  return (
    <svg className="wallet-bow" viewBox="0 0 84 94" stroke="currentColor" strokeWidth="3.4"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M32-3h21v230H32Z" fill="var(--ribbon)"/>
      <path d="M38 0v220" stroke="#fff" opacity=".3"/>
      <g className="wallet-knot">
        <path d="M37 35 13 67l16-4 3 12 10-28 10 26 5-12 14 2-23-28Z" fill="var(--ribbon)"/>
        <path d="M39 37Q8 22 5 39q-2 12 29 9l8-5 9 5q30 3 28-10-3-15-33-1Z" fill="var(--ribbon-dark)"/>
        <path d="M42 40Q22-6 8 21Q-5 42 17 42h51q18 0 8-21-12-25-34 19Z" fill="var(--ribbon)"/>
        <path d="M17 25q8 0 18 13m31-13Q56 25 49 38" fill="none" stroke="var(--ribbon-dark)" strokeWidth="4.2"/>
        <rect x="32" y="30" width="20" height="18" rx="6" fill="var(--ribbon)"/>
        <path d="M12 26q1-8 9-8m18 17h4m19-17 4-1" fill="none" stroke="#fff" strokeWidth="3.2" opacity=".7"/>
      </g>
    </svg>
  )
}

function GiftFace({ item }: { item: Item }) {
  return (
    <span className="wallet-gift-face" data-gift={item.id}>
      <strong>{pln(item.valueGrosz)}</strong>
      <span className="wallet-serial">{item.id} <span>v{item.version}</span></span>
      <Bow />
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

function WalletView({ snapshot, compact = false, onTransfer, disabled }: Props) {
  const { wallet, events } = snapshot
  const [dialog, setDialog] = useState<'history' | { id: string }>()
  const gifts = wallet.items.filter(item => item.kind === 'gift')
  const orders = wallet.items.filter(item => item.kind === 'order')
  const condensed = compact && orders.length > 0
  const selected = typeof dialog === 'object' && wallet.items.find(item => item.id === dialog.id)
  const close = () => setDialog(undefined)
  return (
    <aside className="wallet" aria-label="Portfel" data-compact={compact}>
      <div className="wallet-shell" data-condensed={condensed}>
        <div className="row wallet-title">
          <h2><WalletCards aria-hidden />Portfel · {names[wallet.user]}</h2>
          <button type="button" className="wallet-history" aria-label="Historia operacji" aria-haspopup="dialog"
            onClick={() => setDialog('history')}>
            <History aria-hidden />Historia
          </button>
        </div>
        <div className="wallet-funds">
          <div aria-live="polite" aria-atomic="true">
            <span>Saldo</span>
            <strong key={wallet.balanceGrosz} data-testid="balance">{pln(wallet.balanceGrosz)}</strong>
          </div>
          <Cash key={wallet.balanceGrosz} />
        </div>
        <div className="wallet-pocket">
          {gifts.length > 0 && (
            <div className="wallet-gifts">
              <h3 className={condensed ? 'sr-only' : undefined}>
                {gifts.length === 1 ? 'Karta podarunkowa' : 'Karty podarunkowe'}
              </h3>
              {gifts.map(item => (
                <button type="button" className="wallet-gift" key={item.id + ':' + item.version}
                  data-item={item.id} data-version={item.version} data-testid={'item-' + item.id}
                  aria-haspopup="dialog" onClick={() => setDialog({ id: item.id })}>
                  <span className="sr-only">Karta podarunkowa </span>
                  <GiftFace item={item} />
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
          {!wallet.items.length && <p className="wallet-empty">Nie masz jeszcze kart ani zamówień.</p>}
        </div>
      </div>
      {selected && (
        <Modal title={selected.kind === 'gift' ? selected.title : 'Zamówienie ' + selected.id} close={close}>
          {selected.kind === 'gift' && <div className="wallet-preview"><GiftFace item={selected} /></div>}
          <div className="wallet-detail">
            {selected.kind === 'order' && (
              <>
                <strong><Package aria-hidden />{selected.title}</strong>
                <div className="row"><span>Kwota z dostawą</span><b>{pln(selected.valueGrosz)}</b></div>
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
