// Adapted from Liquid Glass UI: glass-tabs and glass-action-button, by Bilal Abdullah Gürşen (MIT, public/NOTICE.txt).
// Shared state belongs to the API consumer. CSS replaces the WebGL renderer.
import { useEffect, useRef } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { ArrowRight, Check, LoaderCircle } from 'lucide-react'
import { stepSpring } from './spring.ts'
import './glass.css'

export function still() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches || !!document.querySelector('.app.paused')
}

export function GlassTabs<T extends string>({ options, value, onValueChange, disabled, label = 'Przykłady' }: {
  options: readonly { value: T; label: string; icon: ReactNode }[]
  value: T
  onValueChange: (value: T) => void
  disabled?: boolean
  label?: string
}) {
  const meter = useRef<HTMLSpanElement>(null)
  const index = options.findIndex(item => item.value === value)
  const lens = useRef({ x: index, v: 0 })
  useEffect(() => {
    const current = lens.current
    const node = meter.current!
    let previous = performance.now()
    let frame = 0
    function move(now: number) {
      const dt = Math.min(.05, (now - previous) / 1000)
      previous = now
      const moving = !still() && stepSpring(current, index, 18, .72, dt)
      if (!moving) { current.x = index; current.v = 0 }
      node.style.transform = `translateX(${current.x * 100}%) scaleX(${1 + Math.min(.35, Math.abs(current.v) * .028)})`
      if (moving) frame = requestAnimationFrame(move)
    }
    move(previous)
    return () => cancelAnimationFrame(frame)
  }, [index])
  return (
    <nav className="journey glass" aria-label={label} style={{ '--count': options.length } as CSSProperties}>
      <span className="lens" ref={meter} aria-hidden />
      {options.map((option, i) => (
        <button key={option.value} type="button" aria-label={option.label} disabled={disabled}
          aria-current={i === index ? 'step' : undefined} onClick={() => onValueChange(option.value)}>
          <span className="stop" aria-hidden>{option.icon}</span>
          <span>{option.label}</span>
        </button>
      ))}
    </nav>
  )
}

type Action = {
  children: string
  pendingLabel?: string
  successLabel?: string
  pending?: boolean
  success?: boolean
  disabled?: boolean
  icon?: ReactNode
  onClick?: () => void
}

export function GlassActionButton({ children, pendingLabel, successLabel, pending, success, disabled, icon, onClick }: Action) {
  const state = pending ? 'pending' : success ? 'success' : 'idle'
  const label = pending ? (pendingLabel ?? children) : success ? (successLabel ?? children) : children
  return (
    <button className="action" type={onClick ? 'button' : 'submit'} onClick={onClick}
      disabled={disabled || pending} aria-label={children} aria-busy={!!pending} data-state={state}>
      <span className="drop-body" aria-hidden>
        <span key={state} className="action-label">
          {Array.from(label, (char, i) => (
            <span key={i} data-glass-letter="" style={{ '--glass-c': i } as CSSProperties}>{char}</span>
          ))}
        </span>
      </span>
      <span aria-hidden className="drop">
        <span key={state}>
          {pending ? <LoaderCircle className="spinner" /> : success ? <Check /> : (icon ?? <ArrowRight />)}
        </span>
      </span>
      <span role="status" className="sr-only">{pending ? pendingLabel : success ? successLabel : ''}</span>
    </button>
  )
}
