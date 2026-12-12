import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { AlertCircle, BadgeCheck, CheckCircle2, ChevronDown, CircleHelp, CircleX, Info, LoaderCircle, RotateCw, ShieldX, X } from 'lucide-react'
import type { Check, Result } from '../../shared/contract.ts'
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
  PURCHASED: 'Bilet jest Twój!',
  TRANSFERRED: 'Bilet przekazany!',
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

export function Proof({ items }: { items?: Check[] }) {
  if (!items?.length) return null
  return (
    <details className="proof">
      <summary>Co sprawdzono ({items.length}) <ChevronDown size={18} /></summary>
      <Checks items={items} />
    </details>
  )
}

export function Outcome({ result }: { result: Result }) {
  const neutral = result.evidence.reason === 'CANCELLED'
  const { icon: Icon, label } = neutral ? { icon: Info, label: 'Anulowano' } : decisions[result.decision]
  const checks = result.checks ?? result.evidence.checks ?? []
  const blockers = checks.filter(check => check.status === 'block' && check.source === 'registry')
  const other = checks.filter(check => !blockers.includes(check))
  const signals = result.signals.filter(s => !checks.some(c => s === c.label + ': ' + c.value))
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
      <Checks items={blockers} />
      <p>{result.explanation}</p>
      {signals.length > 0 && <ul>{signals.map((s, i) => <li key={i}>{s}</li>)}</ul>}
      <Proof items={other} />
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
