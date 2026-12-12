import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AlertCircle, BadgeCheck, CheckCircle2, ChevronRight, CircleHelp, CircleX, Info, LoaderCircle, RotateCw, ShieldX, X } from 'lucide-react'
import type { Check, Result } from '../../shared/shop.ts'
import { still } from './glass/controls.tsx'

export const decisions = {
  allow: { icon: BadgeCheck, label: 'Potwierdzono' },
  review: { icon: CircleHelp, label: 'Do sprawdzenia' },
  deny: { icon: ShieldX, label: 'Odmowa' },
}

export function Busy({ children }: { children: ReactNode }) {
  return <p className="busy" role="status"><LoaderCircle className="spinner" />{children}</p>
}

export function Issue({ message, retry, refresh }: { message: string; retry?: () => void; refresh?: boolean }) {
  return (
    <div role="alert" className="issue">
      <AlertCircle size={21} />
      <div>{message}</div>
      {(retry || refresh) && (
        <button className="small" onClick={refresh ? () => location.reload() : retry} type="button">
          <RotateCw />{refresh ? 'Odśwież portfel' : 'Spróbuj ponownie'}
        </button>
      )}
    </div>
  )
}

const titles: Record<string, string> = {
  PURCHASED: 'Zamówienie przyjęte',
  TRANSFERRED: 'Karta przekazana',
  TERMS_CHANGED: 'Zakup zatrzymany. Cena się zmieniła',
  OVER_BUDGET: 'Cena przekracza limit',
  NO_FUNDS: 'Brakuje środków na zakup',
  CLARIFY: 'Uzupełnij prośbę',
  UNVERIFIED_SELLER: 'Nie kupuj tego biletu',
  REGISTRY_MATCH: 'Oferta potwierdzona',
  CONTENT_REVIEW: 'Potrzeba więcej informacji',
}

const sources = { registry: 'Rejestr', policy: 'Reguła', model: 'AI' }
const status = {
  pass: { icon: CheckCircle2, label: 'Spełniono' },
  block: { icon: CircleX, label: 'Blokada' },
  warn: { icon: AlertCircle, label: 'Uwaga' },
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
              <span>{label}</span><b>{sources[source]}</b>
            </dt>
            <dd>{value}</dd>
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
        Co sprawdzono{items?.length ? ' (' + items.length + ')' : ''}<ChevronRight />
      </button>
      {open && <Modal title="Co sprawdzono" close={() => setOpen(false)}>
        {quote && <MarkedText {...quote} />}
        {!!signals?.length && <ul>{signals.map((signal, i) => <li key={i}>{signal}</li>)}</ul>}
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
          <mark title={mark.label}>{text.slice(mark.start, mark.end)}</mark>
        </span>
      ))}{text.slice(marks.at(-1)?.end)}</blockquote>
      <figcaption>{[...new Set(marks.map(h => h.label))].join(' ')}</figcaption>
    </figure>
  )
}

export function Outcome({ result, text, inline = false }: { result: Result; text?: string; inline?: boolean }) {
  const neutral = result.evidence.reason === 'CANCELLED'
  const { icon: Icon, label } = neutral ? { icon: Info, label: 'Anulowano' } : decisions[result.decision]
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
    <section ref={section} className={'outcome ' + (neutral ? 'neutral' : result.decision)}
      aria-label="Decyzja" data-testid="decision" data-decision={result.decision} data-reason={result.evidence.reason}>
      <h3><Icon />{titles[result.evidence.reason] || label}</h3>
      <p>{result.explanation}</p>
      {quote && !inline && text && text.length <= 230 && <MarkedText {...quote} />}
      <Checks items={blockers} />
      {signals.length > 0 && <p className="signal">{signals.slice(0, 2).join(' ')}</p>}
      <Proof items={checks} signals={signals} quote={quote} />
      <div className="fine">
        {result.evidence.writes === 0 ? 'Portfel bez zmian' : 'Zapisano w rejestrze'}
        <span aria-hidden> · </span> Zmienione wpisy <b>{result.evidence.writes}</b>
      </div>
    </section>
  )
}

export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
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
        <button type="button" className="icon" aria-label="Zamknij" onClick={close}><X /></button>
      </div>
      {children}
    </dialog>
  )
}
