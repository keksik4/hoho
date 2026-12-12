import { t, serverText } from './i18n.ts'
import { requestNotice } from './requestNotice.ts'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AlertCircle, BadgeCheck, CheckCircle2, ChevronRight, CircleHelp, CircleX, Info, LoaderCircle, RotateCw, ShieldX, X } from 'lucide-react'
import type { Check, Result } from '../../shared/shop.ts'
import { still } from './glass/controls.tsx'

export const decisions = {
  allow: { icon: BadgeCheck, get label() { return t('Potwierdzono', 'Confirmed') } },
  review: { icon: CircleHelp, get label() { return t('Do sprawdzenia', 'Review') } },
  deny: { icon: ShieldX, get label() { return t('Odmowa', 'Blocked') } },
}

export function Busy({ children }: { children: ReactNode }) {
  return <p className="busy" role="status"><LoaderCircle className="spinner" />{children}</p>
}

export function Issue({ message, retry, refresh }: { message: string; retry?: () => void; refresh?: boolean }) {
  return (
    <div role="alert" className="issue">
      <AlertCircle size={21} />
      <div>{serverText(message)}</div>
      {(retry || refresh) && (
        <button className="small" onClick={refresh ? () => location.reload() : retry} type="button">
          <RotateCw />{refresh ? t('Odśwież portfel', 'Reload wallet') : t('Spróbuj ponownie', 'Try again')}
        </button>
      )}
    </div>
  )
}

const titles: Record<string, string> = {
  get PURCHASED() { return t('Zamówienie przyjęte', 'Order received') },
  get TRANSFERRED() { return t('Karta przekazana', 'Card sent') },
  get TERMS_CHANGED() { return t('Warunki się zmieniły', 'The terms changed') },
  get OVER_BUDGET() { return t('Cena przekracza limit', 'Over budget') },
  get NO_FUNDS() { return t('Brakuje środków na zakup', 'Insufficient funds') },
  get CLARIFY() { return t('Uzupełnij prośbę', 'Tell me a little more') },
  get UNVERIFIED_SELLER() { return t('Nie kupuj tego biletu', 'Do not buy this ticket') },
  get REGISTRY_MATCH() { return t('Oferta potwierdzona', 'Offer verified') },
  get CONTENT_REVIEW() { return t('Potrzeba więcej informacji', 'More details needed') },
}

const sources = { get registry() { return t('Rejestr', 'Registry') }, get policy() { return t('Reguła', 'Rule') }, model: 'AI' }
const status = {
  pass: { icon: CheckCircle2, get label() { return t('Spełniono', 'Passed') } },
  block: { icon: CircleX, get label() { return t('Blokada', 'Blocked') } },
  warn: { icon: AlertCircle, get label() { return t('Uwaga', 'Warning') } },
}

export function Checks({ items }: { items?: Check[] }) {
  if (!items?.length) return null
  return (
    <dl className="checks">
      {items.map(({ label, value, status: state, source }, i) => {
        const { icon: Icon, label: description } = status[state]
        return (
          <div className={'check ' + state} key={i}>
            <dt><Icon size={17} aria-hidden /><span className="sr-only">{description}. </span>
              <span>{serverText(label)}</span><b>{sources[source]}</b>
            </dt>
            <dd>{serverText(value)}</dd>
          </div>
        )
      })}
    </dl>
  )
}

export function Proof({ items, signals, quote }: {
  items?: Check[]
  signals?: string[]
  quote?: { result: Result; text: string }
}) {
  const [open, setOpen] = useState(false)
  if (!items?.length && !signals?.length && !quote) return null
  return (
    <div className="proof">
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {t('Co sprawdzono', 'What we checked')}{items?.length ? ' (' + items.length + ')' : ''}<ChevronRight />
      </button>
      {open && <Modal title={t('Co sprawdzono', 'What we checked')} close={() => setOpen(false)}>
        {quote && <MarkedText {...quote} />}
        {!!signals?.length && <ul>{signals.map((signal, i) => <li key={i}>{serverText(signal)}</li>)}</ul>}
        <Checks items={items} />
      </Modal>}
    </div>
  )
}

export function MarkedText({ result, text }: { result: Result; text: string }) {
  const marks = result.highlights ?? []
  if (!marks.length || marks.some((part, i) => part.end > text.length || part.start < (marks[i - 1]?.end ?? 0))) return null
  return (
    <figure className="marked">
      <blockquote>{marks.map((mark, i) => (
        <span key={mark.start}>{text.slice(marks[i - 1]?.end ?? 0, mark.start)}
          <mark title={serverText(mark.label)}>{text.slice(mark.start, mark.end)}</mark>
        </span>
      ))}{text.slice(marks.at(-1)?.end)}</blockquote>
      <figcaption>{[...new Set(marks.map(h => serverText(h.label)))].join(' ')}</figcaption>
    </figure>
  )
}

export function Outcome({ result, text, inline = false }: { result: Result; text?: string; inline?: boolean }) {
  const notice = requestNotice(result)
  const neutral = result.evidence.reason === 'CANCELLED'
  const { icon: Icon, label } = neutral ? { icon: Info, label: t('Anulowano', 'Cancelled') } : decisions[result.decision]
  const checks = result.checks ?? result.evidence.checks ?? []
  const blockers = checks.filter(check => check.status === 'block' && check.source === 'registry')
  const signals = [...new Set([...(result.highlights ?? []).map(mark => mark.label), ...result.signals])]
    .filter(s => !checks.some(c => s === c.label + ': ' + c.value))
  const quote = text && result.highlights?.length ? { text, result } : undefined
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    const node = section.current
    if (!node) return
    const box = node.getBoundingClientRect()
    if (box.bottom > innerHeight || box.top < 0) {
      node.scrollIntoView({ block: box.height > innerHeight ? 'start' : 'nearest', behavior: still() ? 'instant' : 'smooth' })
    }
  }, [result])
  return (
    <section ref={section} className={'outcome ' + (notice ? 'deny' : neutral ? 'neutral' : result.decision)}
      aria-label={t('Decyzja', 'Decision')} data-testid="decision" data-decision={result.decision} data-reason={result.evidence.reason}>
      {notice ? <>
        <h3><ShieldX aria-hidden />{notice.title}</h3>
        <p><strong>{notice.category}</strong> {notice.hint}</p>
      </> : <>
        <h3><Icon />{titles[result.evidence.reason] || label}</h3>
        <p>{serverText(result.explanation)}</p>
        {quote && !inline && text && text.length <= 230 && <MarkedText {...quote} />}
        <Checks items={blockers} />
        {signals.length > 0 && <p className="signal">{signals.slice(0, 2).map(serverText).join(' ')}</p>}
        <Proof items={checks} signals={signals} quote={quote} />
        {result.evidence.writes === 0 && !neutral && <div className="fine">{t('Portfel bez zmian', 'Wallet unchanged')}</div>}
      </>}
    </section>
  )
}

export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog aria-label={title} ref={dialog} onCancel={close} onClick={event => {
      if (event.target !== dialog.current) return
      const { left, top, right, bottom } = event.currentTarget.getBoundingClientRect()
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) close()
    }}>
      <div className="row">
        <h2>{title}</h2>
        <button type="button" className="icon" aria-label={t('Zamknij', 'Close')} onClick={close}><X /></button>
      </div>
      {children}
    </dialog>
  )
}
