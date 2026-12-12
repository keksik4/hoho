import { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowDownLeft, ArrowLeft, ArrowRight, Check, ChevronDown, ChevronRight, CircleCheck,
  Gift, LoaderCircle, LockKeyhole, Plus, ReceiptText, RotateCw, ShoppingBag,
  WalletCards, X,
} from 'lucide-react'
import type { Snapshot } from '../../shared/shop.ts'
import { giftExamples, topUpMethods, type TopUpMethod, type WalletAction } from '../../shared/wallet.ts'
import { changeWallet } from '../../shared/wallet-client.ts'
import { budget, names, pln } from './logic.ts'
import './wallet-panel.css'

type Props = {
  snapshot: Snapshot
  close: () => void
  update: (next: Snapshot) => void
}

type Operation = WalletAction['kind']
type Stage = 'home' | 'edit' | 'review' | 'saving' | 'success'
const labels = { blik: 'BLIK', visa: 'Visa', mastercard: 'Mastercard', wallet: 'Portfel', card: 'Karta' }
const timeFormat = new Intl.DateTimeFormat('pl-PL', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw',
})

function BalanceCard({ wallet }: Pick<Snapshot, 'wallet'>) {
  return (
    <div className="wp-card">
      <svg className="wp-waves" aria-hidden="true" viewBox="0 0 360 180" fill="none" preserveAspectRatio="xMaxYMid slice">
        {Array.from({ length: 32 }, (_, i) =>
          <path key={i} d={`M${60 + i * 8} 205C${265 - i * 4} ${136 - i * 2} ${275 + 2 * i} ${210 - i * 7} 395 ${42 - i * 5}`} />
        )}
      </svg>
      <div className="wp-line">
        <span><WalletCards size={19} aria-hidden />{names[wallet.user]}</span>
        <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true">
          <path d="M5 10q2 3 0 6M9 8q3 5 0 10M13 6q4 7 0 14M17 4q5 9 0 18"
            stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </div>
      <div>
        <span>Dostępne środki</span>
        <strong key={wallet.balanceGrosz} aria-live="polite">{pln(wallet.balanceGrosz)}</strong>
      </div>
    </div>
  )
}

function GiftCards({ wallet }: Pick<Snapshot, 'wallet'>) {
  const cards = wallet.items.filter(item => item.kind === 'gift')
  if (!cards.length) return <p className="wp-no-cards">Nie masz jeszcze kart podarunkowych.</p>
  return (
    <ul className="wp-cards">
      {cards.map(card => (
        <li key={card.id} data-card={card.id}>
          <div className="wp-line"><b>{pln(card.valueGrosz)}</b><Gift size={21} aria-hidden /></div>
          <div>{card.title}<small>{card.id}</small></div>
        </li>
      ))}
    </ul>
  )
}

const filters = { all: 'Wszystkie', order: 'Zakupy', topup: 'Doładowania', redeem: 'Aktywacje' }
const icons = { order: ShoppingBag, topup: ArrowDownLeft, redeem: Gift }
type Row = {
  id: string
  kind: Operation | 'order'
  title: string
  amount: number
  time?: string
  method?: string
  balance?: number
  detail: string
}

function historyRows({ wallet, receipts = [], walletHistory = [] }: Snapshot) {
  const rows: Row[] = walletHistory.map(entry => ({
    id: entry.id, kind: entry.kind, title: entry.title, amount: entry.amountGrosz,
    time: entry.time, balance: entry.balanceGrosz,
    detail: entry.kind === 'topup' ? labels[entry.method] : 'Aktywacja karty ' + entry.itemId,
  }))
  const paid = new Set<string>()
  for (const receipt of receipts) {
    paid.add(receipt.orderId)
    rows.push({
      id: receipt.orderId, kind: 'order', title: receipt.title, amount: receipt.totalGrosz,
      time: receipt.paidAt, balance: receipt.balanceGrosz, method: labels[receipt.method],
      detail: receipt.merchant + ' · ' + receipt.orderId,
    })
  }
  // Older orders have no receipt. Keep the order without inferring a date or balance.
  for (const item of wallet.items) {
    if (item.kind === 'order' && !paid.has(item.id)) {
      rows.push({ id: item.id, kind: 'order', title: item.title, amount: item.valueGrosz, detail: 'Zamówienie ' + item.id })
    }
  }
  return rows.sort((a, b) => (Date.parse(b.time ?? '') || 0) - (Date.parse(a.time ?? '') || 0))
}

function Ledger({ snapshot }: Pick<Props, 'snapshot'>) {
  const [filter, setFilter] = useState('all')
  const rows = historyRows(snapshot)
  const visible = rows.filter(row => filter === 'all' || filter === row.kind)
  return (
    <section className="wp-ledger" aria-label="Historia portfela">
      <div className="wp-line">
        <h3>Historia</h3>
        {rows.length > 0 && (
          <label className="wp-filter">
            <select aria-label="Rodzaj operacji" value={filter} onChange={event => setFilter(event.target.value)}>
              {Object.entries(filters).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
            </select>
            <ChevronDown size={16} aria-hidden />
          </label>
        )}
      </div>
      {visible.length === 0 ? (
        <div className="wp-empty">
          <span><ReceiptText size={31} aria-hidden /></span>
          {rows.length ? <>
            <b>Brak takich operacji</b>
            <button type="button" onClick={() => setFilter('all')}>Pokaż wszystkie</button>
          </> : <>
            <b>Brak operacji</b>
            <p>Tu zobaczysz zakupy, doładowania i aktywacje kart.</p>
          </>}
        </div>
      ) : (
        <ol>
          {visible.map(row => {
            const Icon = icons[row.kind]
            return (
              <li key={row.kind + row.id} data-kind={row.kind}>
                <details>
                  <summary>
                    <span className="wp-symbol"><Icon size={19} aria-hidden /></span>
                    <span className="wp-caption">
                      <b>{row.title}</b>
                      {row.time && Number.isFinite(Date.parse(row.time))
                        ? <time dateTime={row.time}>{timeFormat.format(new Date(row.time))}</time>
                        : <small>{row.detail}</small>}
                    </span>
                    <strong>{row.kind === 'order' ? '-' : row.kind === 'topup' ? '+' : ''}{pln(row.amount)}</strong>
                    <ChevronRight className="wp-chevron" size={16} aria-hidden />
                  </summary>
                  <div className="wp-details">
                    <b>{row.title}</b>
                    <p>{row.detail}{row.method && ' · ' + row.method}</p>
                    {row.balance !== undefined && <p>Saldo po operacji · {pln(row.balance)}</p>}
                  </div>
                </details>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

function WalletView({ snapshot, close, update }: Props) {
  const [current, setCurrent] = useState(snapshot)
  const { wallet } = current
  const [stage, setStage] = useState<Stage>('home')
  const [kind, setKind] = useState<Operation>('topup')
  const [method, setMethod] = useState<TopUpMethod>('blik')
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const request = useRef<WalletAction | null>(null)
  const submitting = useRef(false)
  const saving = stage === 'saving'
  const topup = kind === 'topup'
  // Accept a single Polish thousands separator, including a non-breaking space.
  const amount = budget(value.trim().replace(/^(\d{1,2})[ \u00a0\u202f](\d{3})(?=[.,]|$)/, '$1$2'))
  const gift = giftExamples.find(item => item.code === value.trim().toUpperCase())
  const sum = topup ? amount : gift?.valueGrosz
  const headingText = stage === 'home' ? 'Portfel' : stage === 'edit' ? (topup ? 'Doładuj portfel' : 'Dodaj kartę')
    : stage === 'success' ? 'Potwierdzenie' : 'Podsumowanie'

  useLayoutEffect(() => setCurrent(snapshot), [snapshot])
  useLayoutEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0
    heading.current?.focus({ preventScroll: true })
  }, [headingText])

  function open(next: Operation) {
    request.current = null
    setKind(next)
    setValue('')
    setMethod('blik')
    setError('')
    setStage('edit')
  }

  function back() {
    setError('')
    setStage(stage === 'review' ? 'edit' : 'home')
  }

  function invalid(message: string) {
    setError(message)
    field.current?.focus()
  }

  function review() {
    if (topup) {
      if (!amount || amount < 100 || amount > 1_000_000) {
        return invalid('Wpisz kwotę od 1 do 10 000 zł, maksymalnie dwa miejsca po przecinku.')
      }
      if (wallet.balanceGrosz + amount > 10_000_000) {
        return invalid('Saldo po doładowaniu nie może przekraczać 100 000 zł. Zmniejsz kwotę.')
      }
    } else if (!gift) {
      return invalid('Nie rozpoznano kodu. Wybierz kartę z listy lub popraw kod.')
    }
    setError('')
    setStage('review')
  }

  async function confirm() {
    if (stage !== 'review' || !sum || submitting.current) return
    // Keep this exact payload across retries, even if the first response was lost.
    if (!request.current) {
      const confirmation = { confirmed: true, requestId: crypto.randomUUID(), user: wallet.user } as const
      if (topup) request.current = { ...confirmation, kind: 'topup', amountGrosz: sum, method }
      else if (gift) request.current = { ...confirmation, kind: 'redeem', code: gift.code }
      else return
    }
    submitting.current = true
    setError('')
    setStage('saving')
    try {
      const next = await changeWallet(request.current)
      if (!dialog.current?.open || next.wallet.user !== wallet.user) return
      setCurrent(next)
      setStage('success')
      update(next)
    } catch (reason) {
      if (!dialog.current?.open) return
      const message = reason instanceof Error ? reason.message : ''
      setError(message.startsWith('Kartę już aktywowano') ? 'Ta karta jest już aktywna. Wybierz inny kod.'
        : message.startsWith('Konto się zmieniło') ? 'Konto się zmieniło. Otwórz ponownie portfel.'
        : message.startsWith('Saldo może wynosić') ? 'Saldo przekroczyłoby 100 000 zł. Zmniejsz kwotę.'
        : 'Nie udało się potwierdzić operacji. Sprawdź historię lub ponów tę samą próbę.')
      setStage('review')
    } finally {
      submitting.current = false
    }
  }

  function edit(value: string) {
    request.current = null
    setError('')
    setValue(value)
  }

  return (
    <dialog className="wp-panel" ref={dialog} aria-labelledby="wp-title" data-home={stage === 'home'}
      onCancel={event => { event.preventDefault(); if (!submitting.current) close() }}
      onClick={event => {
        if (event.target !== dialog.current || submitting.current) return
        const rect = event.currentTarget.getBoundingClientRect()
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close()
      }}>
      <header className="wp-header">
        {stage === 'home' ? <WalletCards aria-hidden /> : stage !== 'success' &&
          <button type="button" aria-label="Wróć" onClick={back} disabled={saving}><ArrowLeft aria-hidden /></button>}
        <h2 id="wp-title" tabIndex={-1} ref={heading}>{headingText}</h2>
        <button type="button" aria-label="Zamknij portfel" onClick={close} disabled={saving}><X aria-hidden /></button>
      </header>
      <div className="wp-scroll" ref={scroller}>
        {stage === 'home' && (
          <div className="wp-home">
            <section aria-label="Środki i karty" className="wp-pocket">
              <BalanceCard wallet={wallet} />
              <div className="wp-actions">
                <button className="wp-primary" type="button" onClick={() => open('topup')}><Plus aria-hidden />Doładuj</button>
                <button className="wp-secondary" type="button" onClick={() => open('redeem')}><Gift aria-hidden />Dodaj kartę</button>
              </div>
              <h3>Karty podarunkowe</h3>
              <GiftCards wallet={wallet} />
            </section>
            <Ledger snapshot={current} />
          </div>
        )}
        {stage === 'edit' && (
          <form className="wp-flow" onSubmit={event => { event.preventDefault(); review() }} noValidate>
            <div className="wp-line wp-account">
              <span><WalletCards size={18} aria-hidden />{names[wallet.user]}</span>
              <span>Saldo <b>{pln(wallet.balanceGrosz)}</b></span>
            </div>
            <div>
              <label htmlFor="wp-input">{topup ? 'Kwota doładowania' : 'Kod karty podarunkowej'}</label>
              <div className="wp-input" data-kind={kind}>
                <input id="wp-input" ref={field} type="text" inputMode={topup ? 'decimal' : 'text'} autoComplete="off"
                  spellCheck={false} aria-invalid={!!error} aria-describedby={error ? 'wp-error' : 'wp-hint'}
                  placeholder={topup ? '0,00' : 'Wpisz kod'} value={value}
                  onChange={event => edit(event.target.value)} />
                {topup && <b>zł</b>}
              </div>
              {error ? <p id="wp-error" role="alert">{error}</p> :
                <p id="wp-hint">{topup ? 'Od 1 do 10 000 zł' : 'Możesz też wybrać jeden z poniższych kodów.'}</p>}
            </div>
            {topup ? <>
              <div className="wp-amounts">
                {[50, 100, 200, 500].map(preset => (
                  <button type="button" key={preset} aria-pressed={amount === preset * 100}
                    onClick={() => edit(String(preset))}>{preset} zł</button>
                ))}
              </div>
              <fieldset className="wp-methods">
                <legend>Metoda płatności</legend>
                <div>
                  {topUpMethods.map(id => (
                    <label key={id}>
                      <input type="radio" name="topup-method" value={id} checked={method === id}
                        onChange={() => { request.current = null; setMethod(id) }} />
                      <span data-method={id}>{labels[id]}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </> : (
              <div className="wp-examples">
                {giftExamples.map(item => (
                  <button type="button" key={item.code} aria-pressed={gift === item} onClick={() => edit(item.code)}>
                    {gift === item ? <Check aria-hidden /> : <Gift aria-hidden />}
                    <span>{item.title}<small>{item.code}</small></span>
                    <b>{pln(item.valueGrosz)}</b>
                  </button>
                ))}
              </div>
            )}
            <button type="submit" className="wp-primary">Dalej <ArrowRight aria-hidden /></button>
          </form>
        )}
        {(stage === 'review' || saving) && sum !== undefined && (
          <section className="wp-flow" aria-busy={saving}>
            <div className="wp-total">
              <span>{topup ? 'Doładowanie portfela' : gift?.title}</span>
              <strong>{pln(sum)}</strong>
            </div>
            <dl className="wp-breakdown">
              <div><dt>Portfel</dt><dd>{names[wallet.user]}</dd></div>
              <div><dt>{topup ? 'Metoda płatności' : 'Kod karty'}</dt><dd>{topup ? labels[method] : gift?.code}</dd></div>
              <div><dt>{topup ? 'Saldo po doładowaniu' : 'Saldo bez zmian'}</dt>
                <dd>{pln(wallet.balanceGrosz + (topup ? sum : 0))}</dd></div>
            </dl>
            <p className="wp-note"><LockKeyhole size={15} aria-hidden />
              {topup ? 'Płatność testowa. Nie pobierzemy pieniędzy.' : 'Aktywacja testowa. Karta trafi do portfela.'}
            </p>
            {error && <p role="alert">{error}</p>}
            <div className="wp-confirm">
              <button type="button" className="wp-secondary" onClick={back} disabled={saving}>Zmień</button>
              <button className="wp-primary" type="button" disabled={saving}
                onClick={event => { if (event.detail <= 1) void confirm() }}>
                {saving ? <><LoaderCircle className="spinner" aria-hidden />Zapisuję…</> : error ?
                  <><RotateCw aria-hidden />Ponów próbę</> : (topup ? 'Potwierdź doładowanie' : 'Potwierdź aktywację')}
              </button>
            </div>
          </section>
        )}
        {stage === 'success' && sum !== undefined && (
          <section className="wp-flow wp-success">
            <div role="status">
              <CircleCheck size={48} aria-hidden />
              <h3>{topup ? 'Portfel doładowany' : 'Karta aktywowana'}</h3>
              <p>{topup ? labels[method] : gift?.title} · {pln(sum)}</p>
            </div>
            <BalanceCard wallet={wallet} />
            <button className="wp-primary" type="button" onClick={back}>Wróć do portfela <ArrowRight aria-hidden /></button>
          </section>
        )}
      </div>
    </dialog>
  )
}

// A profile change discards draft values, confirmations and unfinished UI updates.
export function WalletPanel(props: Props) {
  return <WalletView key={props.snapshot.wallet.user} {...props} />
}
