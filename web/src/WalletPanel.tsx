import { useId, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowLeft, ArrowRight, CalendarDays, Check, ChevronDown, ChevronRight, CircleCheck, ExternalLink,
  Gift, LoaderCircle, LockKeyhole, Plus, ReceiptText, RotateCw, ShoppingBag, WalletCards, X,
} from 'lucide-react'
import type { GiftPlan, Item, Receipt, Snapshot } from '../../shared/shop.ts'
import { giftExamples, type WalletAction } from '../../shared/wallet.ts'
import { changeWallet } from '../../shared/wallet-client.ts'
import { names, pln } from './logic.ts'
import './wallet-panel.css'

type Props = {
  snapshot: Snapshot
  close: () => void
  update: (next: Snapshot) => void
}

type Stage = 'home' | 'present' | 'edit' | 'review' | 'saving' | 'success'
const labels = { blik: 'BLIK', visa: 'Visa', mastercard: 'Mastercard', gift: 'Karta podarunkowa' }
const timeFormat = new Intl.DateTimeFormat('pl-PL', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw',
})

function Wordmark({ merchant }: { merchant: string }) {
  return (
    <span className="wp-mark" aria-label={merchant} role="img">
      {merchant === 'Media Expert' ? <>media<wbr /><em>expert</em></>
        : merchant === 'Empik' ? 'empik'
        : merchant === 'RTV EURO AGD' ? <>RTV <em>EURO</em> AGD</> : merchant}
    </span>
  )
}

function Bow() {
  const id = useId()
  const satin = `url(#${id})`
  return (
    <svg className="wp-bow" viewBox="0 0 126 116" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2=".24" y1="0" y2="1">
          <stop stopColor="var(--shine)" />
          <stop offset=".39" stopColor="var(--silk)" />
          <stop offset=".76" stopColor="var(--shade)" />
          <stop offset="1" stopColor="var(--silk)" />
        </linearGradient>
      </defs>
      <g fill={satin}>
        <path d="M66 51C50 66 40 77 17 74l10 13-9 12c29 2 43-27 48-48Z" />
        <path d="M59 54c15 8 25 21 24 48l10-13 13 5c-1-25-20-41-47-40Z" />
        <path d="M63 51C42 5 1 5 4 38c2 28 32 23 59 13Zm0 0C77 4 117 2 122 30c4 23-25 34-59 21Z" />
        <path fill="var(--shade)" d="M56 49C43 42 13 23 12 40c-2 15 23 11 44 9Zm12 2c18-19 45-36 45-18 0 13-23 19-45 18Z" />
        <path d="M55 41q9-4 17 0l1 20q-7 5-18 1-4-8 0-21Z" />
      </g>
    </svg>
  )
}

function GiftCard({ merchant, amount, id }: { merchant: string; amount: number; id?: string }) {
  return (
    <span className="wp-card" data-shop={merchant}>
      <svg className="wp-stars" viewBox="0 0 320 158" fill="currentColor" aria-hidden="true">
        <path d="M175 23q0 10 8 10-8 0-8 10 0-10-8-10 8 0 8-10Zm-46 46q0 6 6 6-6 0-6 6 0-6-6-6 6 0 6-6Zm51 39q0 12 10 12-10 0-10 12 0-12-10-12 10 0 10-12Zm113 6q0 6 6 6-6 0-6 6 0-6-6-6 6 0 6-6Z" />
        <circle cx="158" cy="50" r="2" /><circle cx="195" cy="85" r="2" /><circle cx="294" cy="30" r="2" />
      </svg>
      <span className="wp-ribbon" aria-hidden="true"><Bow /></span>
      <Wordmark merchant={merchant} />
      <span>
        <small>{id ? 'Do wykorzystania · ' + id : 'Wartość karty'}</small>
        <strong>{pln(amount)}</strong>
      </span>
    </span>
  )
}

function ideaFor(card: Item, user: Snapshot['wallet']['user']) {
  const idea = card.giftPlan
  if (idea && idea.recipient === user && idea.itemId === card.id && idea.merchant === card.merchant
    && idea.valueGrosz === card.valueGrosz && card.kind === 'gift') return idea
}

const shortDate = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', timeZone: 'Europe/Warsaw' })

function Present({ plan }: { plan: GiftPlan }) {
  const [unavailable, setUnavailable] = useState(false)
  const { giftDate, promotionDate } = plan
  return (
    <section className="wp-flow wp-present">
      <div className="wp-pick">
        <span>
          {plan.imageUrl && !unavailable ?
            <img src={plan.imageUrl} alt="" referrerPolicy="no-referrer" onError={() => setUnavailable(true)} /> :
            <Gift size={42} aria-hidden />}
        </span>
        <div>
          <p>{plan.merchant} · karta {plan.itemId}</p>
          <h3>{plan.title}</h3>
          <a href={plan.url} target="_blank" rel="noopener noreferrer">
            Zobacz produkt <ExternalLink size={14} aria-hidden />
          </a>
        </div>
      </div>
      <dl className="wp-breakdown wp-when">
        <div><dt><CalendarDays size={16} aria-hidden />Spotkanie</dt>
          <dd><time dateTime={giftDate}>{shortDate.format(new Date(giftDate))}</time></dd></div>
        <div><dt><Gift size={16} aria-hidden />Promocja testowa</dt>
          <dd><time dateTime={promotionDate}>{shortDate.format(new Date(promotionDate))}</time></dd></div>
      </dl>
      <div className="wp-coupon">
        <div className="wp-line"><b>{plan.discountPercent}% taniej</b><strong>{plan.code}</strong></div>
        <dl className="wp-breakdown">
          <div><dt>Oszczędność</dt><dd>{pln(plan.savingGrosz)}</dd></div>
          <div><dt>Na karcie zostałoby</dt><dd>{pln(plan.remainingGrosz)}</dd></div>
        </dl>
      </div>
      <p className="wp-note">To symulacja. Kod nie działa w sklepie.</p>
    </section>
  )
}

function GiftCards({ wallet, open, reveal }: Pick<Snapshot, 'wallet'> & { open: () => void; reveal: (id: string) => void }) {
  const [all, setAll] = useState(false)
  const cards = wallet.items.filter(item => item.kind === 'gift')
    .map(card => ({ ...card, idea: ideaFor(card, wallet.user) }))
    .sort((a, b) => Number(!!b.idea) - Number(!!a.idea) || b.id.localeCompare(a.id, 'pl', { numeric: true }))
  return (
    <section aria-label="Karty podarunkowe" className="wp-pocket">
      <div className="wp-line">
        <h3>Aktywne <small>{cards.length}</small></h3>
        <button className="wp-primary" type="button" onClick={open}><Plus size={18} aria-hidden />Dodaj kartę</button>
      </div>
      {cards.length > 0 ? <>
        <ul className="wp-cards">
          {(all ? cards : cards.slice(0, 2)).map(card => {
            const face = <GiftCard merchant={card.merchant ?? card.title} amount={card.valueGrosz} id={card.id} />
            return (
              <li key={card.id}>
                {card.idea ? <button className="wp-reveal" type="button" onClick={() => reveal(card.id)}>
                  {face}
                  <span><Gift size={17} aria-hidden />Otwórz pomysł na prezent <ArrowRight size={17} aria-hidden /></span>
                </button> : face}
              </li>
            )
          })}
        </ul>
        {cards.length > 2 && <button className="wp-more" type="button" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Pokaż mniej' : `Pokaż wszystkie karty (${cards.length})`} <ChevronDown size={16} aria-hidden />
        </button>}
      </> : (
        <div className="wp-empty">
          <span><Gift size={31} aria-hidden /></span>
          <b>Nie masz aktywnych kart</b>
          <p>Dodaj kartę podarunkową, aby zapłacić nią za zakupy.</p>
        </div>
      )}
    </section>
  )
}

const filters = { all: 'Wszystkie', order: 'Zakupy', redeem: 'Aktywacje' }
const icons = { order: ShoppingBag, redeem: Gift }
type Row = {
  id: string
  kind: 'order' | 'redeem'
  title: string
  amount: number
  time?: string
  detail: string
  receipt?: Receipt
}

function historyRows({ wallet, receipts = [], walletHistory = [] }: Snapshot) {
  const rows: Row[] = walletHistory.map(entry => ({
    id: entry.id, kind: entry.kind, title: 'Aktywacja · ' + entry.merchant, amount: entry.amountGrosz,
    time: entry.time, detail: 'Karta podarunkowa ' + entry.itemId,
  }))
  const paid = new Set<string>()
  for (const receipt of receipts) {
    paid.add(receipt.orderId)
    rows.push({
      id: receipt.orderId, kind: 'order', title: receipt.title, amount: receipt.totalGrosz,
      time: receipt.paidAt, detail: receipt.merchant + ' · ' + receipt.orderId, receipt,
    })
  }
  // An older order may have no receipt. Do not infer its time or method.
  for (const item of wallet.items) {
    if (item.kind === 'order' && !paid.has(item.id)) {
      rows.push({ id: item.id, kind: 'order', title: item.title, amount: item.valueGrosz, detail: 'Zamówienie ' + item.id })
    }
  }
  return rows.sort((a, b) => (Date.parse(b.time ?? '') || 0) - (Date.parse(a.time ?? '') || 0))
}

function OrderDetails({ receipt }: { receipt: Receipt }) {
  const { gift, method } = receipt
  const url = receipt.url
  return (
    <>
      {gift ? <dl className="wp-breakdown">
        <div><dt>Z karty {gift.itemId}</dt><dd>{pln(gift.appliedGrosz)}</dd></div>
        <div><dt>Na karcie zostało</dt><dd>{pln(gift.remainingGrosz)}</dd></div>
        <div><dt>Dopłata{gift.dueGrosz > 0 && method !== 'gift' && ' · ' + labels[method]}</dt><dd>{pln(gift.dueGrosz)}</dd></div>
      </dl> : <p>{labels[method]}</p>}
      {url?.startsWith('https://') && <a href={url} target="_blank" rel="noopener noreferrer">
        Zobacz produkt <ExternalLink size={14} aria-hidden />
      </a>}
    </>
  )
}

function Ledger({ snapshot }: Pick<Props, 'snapshot'>) {
  const [filter, setFilter] = useState('all')
  const rows = historyRows(snapshot)
  const visible = rows.filter(row => filter === 'all' || filter === row.kind)
  return (
    <section className="wp-ledger" aria-label="Historia zakupów i aktywacji">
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
            <p>Tu zobaczysz swoje zakupy i aktywacje kart.</p>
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
                    <strong>{pln(row.amount)}</strong>
                    <ChevronRight className="wp-chevron" size={16} aria-hidden />
                  </summary>
                  <div className="wp-details">
                    <b>{row.title}</b>
                    <p>{row.detail}</p>
                    {row.receipt && <OrderDetails receipt={row.receipt} />}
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
  const [screen, setStage] = useState<Stage>('home')
  const [selectedId, select] = useState('')
  const selected = wallet.items.find(item => item.id === selectedId)
  const present = selected && ideaFor(selected, wallet.user)
  const stage = screen === 'present' && !present ? 'home' : screen
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const request = useRef<WalletAction | null>(null)
  const submitting = useRef(false)
  const saving = stage === 'saving'
  const gift = giftExamples.find(item => item.code === value.trim().toUpperCase())
  const headingText = stage === 'home' ? 'Moje karty' : stage === 'present' ? 'Pomysł na prezent'
    : stage === 'edit' ? 'Dodaj kartę'
    : stage === 'success' ? 'Gotowe' : 'Sprawdź kartę'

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

  function open() {
    request.current = null
    setValue('')
    setError('')
    setStage('edit')
  }

  function back() {
    setError('')
    setStage(stage === 'review' ? 'edit' : 'home')
  }

  function review() {
    if (!gift) {
      setError('Nie rozpoznano kodu. Wybierz kartę z listy lub popraw kod.')
      field.current?.focus()
      return
    }
    setError('')
    setStage('review')
  }

  async function confirm() {
    if (stage !== 'review' || !gift || submitting.current) return
    // Keep this exact payload across retries, even if the first response was lost.
    request.current ??= {
      confirmed: true, requestId: crypto.randomUUID(), user: wallet.user, kind: 'redeem', code: gift.code,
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
      if (message.startsWith('Kartę już aktywowano')) {
        setError('Ten kod został już wykorzystany. Wybierz inną kartę.')
        setStage('edit')
      } else {
        setError(message.startsWith('Konto się zmieniło') ? 'Konto się zmieniło. Otwórz ponownie swoje karty.'
          : 'Nie udało się potwierdzić aktywacji. Sprawdź historię lub ponów tę samą próbę.')
        setStage('review')
      }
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
        {stage === 'home' && <span className="wp-holder">{names[wallet.user]}</span>}
        <button type="button" aria-label="Zamknij moje karty" onClick={close} disabled={saving}><X aria-hidden /></button>
      </header>
      <div className="wp-scroll" ref={scroller}>
        {stage === 'home' && (
          <div className="wp-home">
            <GiftCards wallet={wallet} open={open} reveal={id => { select(id); setStage('present') }} />
            <Ledger snapshot={current} />
          </div>
        )}
        {stage === 'present' && present && <Present plan={present} />}
        {stage === 'edit' && (
          <form className="wp-flow" onSubmit={event => { event.preventDefault(); review() }} noValidate>
            <div>
              <label htmlFor="wp-input">Kod karty podarunkowej</label>
              <div className="wp-input">
                <input id="wp-input" ref={field} type="text" autoComplete="off" autoCapitalize="characters" maxLength={40}
                  spellCheck={false} aria-invalid={!!error} aria-describedby={error ? 'wp-error' : 'wp-hint'}
                  placeholder="Wpisz kod" value={value} onChange={event => edit(event.target.value)} />
              </div>
              {error ? <p id="wp-error" role="alert">{error}</p> :
                <p id="wp-hint">Możesz też wybrać jeden z poniższych kodów.</p>}
            </div>
            <div className="wp-examples">
              {giftExamples.map(item => (
                <button type="button" key={item.code} aria-pressed={gift === item} onClick={() => edit(item.code)}>
                  <span className="wp-sample" data-shop={item.merchant}>
                    {gift === item ? <Check size={18} aria-hidden /> : <Gift size={18} aria-hidden />}
                  </span>
                  <span>{item.merchant}<small>{item.code}</small></span>
                  <b>{pln(item.valueGrosz)}</b>
                </button>
              ))}
            </div>
            <button type="submit" className="wp-primary">Dalej <ArrowRight aria-hidden /></button>
          </form>
        )}
        {(stage === 'review' || saving) && gift && (
          <section className="wp-flow" aria-busy={saving}>
            <GiftCard merchant={gift.merchant} amount={gift.valueGrosz} />
            <dl className="wp-breakdown">
              <div><dt>Konto</dt><dd>{names[wallet.user]}</dd></div>
              <div><dt>Kod karty</dt><dd>{gift.code}</dd></div>
            </dl>
            <p className="wp-note"><LockKeyhole size={15} aria-hidden />Aktywacja testowa. Karta zadziała tylko w aplikacji.</p>
            {error && <p role="alert">{error}</p>}
            <div className="wp-confirm">
              <button type="button" className="wp-secondary" onClick={back} disabled={saving}>Zmień</button>
              <button className="wp-primary" type="button" disabled={saving}
                onClick={event => { if (event.detail <= 1) void confirm() }}>
                {saving ? <><LoaderCircle className="spinner" aria-hidden />Aktywuję…</> : error ?
                  <><RotateCw aria-hidden />Ponów próbę</> : 'Potwierdź aktywację'}
              </button>
            </div>
          </section>
        )}
        {stage === 'success' && gift && (
          <section className="wp-flow wp-success">
            <div role="status">
              <CircleCheck size={48} aria-hidden />
              <h3>Karta aktywowana</h3>
              <p>{gift.merchant} · {pln(gift.valueGrosz)}</p>
            </div>
            <GiftCard merchant={gift.merchant} amount={gift.valueGrosz} />
            <button className="wp-primary" type="button" onClick={back}>Wróć do kart <ArrowRight aria-hidden /></button>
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
