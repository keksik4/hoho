import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { AlertCircle, BadgeCheck, CircleHelp, LoaderCircle, RotateCw, ShieldX, X } from 'lucide-react'
import type { Result } from '../../shared/contract.ts'

const price = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2 })
export const pln = (value: number) => price.format(value / 100) + ' zł'
export const names = { max: 'Max', ola: 'Ola', leo: 'Leo' }
export const decisions = {
  allow: { icon: BadgeCheck, label: 'Potwierdzono' },
  review: { icon: CircleHelp, label: 'Do sprawdzenia' },
  deny: { icon: ShieldX, label: 'Odmowa' },
}

export function Busy({ children }: { children: ReactNode }) {
  return <p className="busy" role="status"><LoaderCircle className="spinner" />{children}</p>
}

export function Issue({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div role="alert" className="issue">
      <AlertCircle size={21} />
      <div>{message}</div>
      {retry && <button className="secondary" onClick={retry} type="button"><RotateCw />Spróbuj ponownie</button>}
    </div>
  )
}

export function Outcome({ result, heading }: { result: Result; heading?: string }) {
  const { icon: Icon, label } = decisions[result.decision]
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    section.current?.scrollIntoView({ block: 'nearest' })
  }, [result])
  return (
    <section ref={section} className={'outcome ' + result.decision} aria-label="Decyzja" data-decision={result.decision}>
      <h3><Icon />{heading || label}</h3>
      <p>{result.explanation}</p>
      {result.signals.length > 0 && <ul>{result.signals.map((s, i) => <li key={i}>{s}</li>)}</ul>}
      <div className="fine">Zmiany w rejestrze biletu i salda <b>{result.evidence.writes}</b></div>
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
    <dialog aria-label={title} ref={dialog} onCancel={close}>
      <div className="row">
        <h2>{title}</h2>
        <button type="button" className="icon" aria-label="Zamknij" onClick={close}><X /></button>
      </div>
      {children}
    </dialog>
  )
}
