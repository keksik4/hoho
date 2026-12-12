// Adapted from Liquid Glass UI: glass-tabs, glass-action-button and
// glass-slide-to-confirm, by Bilal Abdullah Gürşen (MIT, public/NOTICE.txt).
// Shared state belongs to the API consumer. CSS replaces the WebGL renderer.
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent, ReactNode } from 'react'
import { ArrowRight, Check, ChevronsRight, LoaderCircle } from 'lucide-react'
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

// Only a full, deliberate drag can confirm. No velocity shortcut. A separate
// labelled button below this track gives the same choice to a single tap.
export function GlassSlideToConfirm({ onConfirm, disabled, label }: {
  onConfirm: () => void; disabled: boolean; label: string
}) {
  const track = useRef<HTMLDivElement>(null)
  const thumb = useRef<HTMLSpanElement>(null)
  const [value, setValue] = useState(0)
  const grip = useRef<{ finger: number; start: number; travel: number } | null>(null)
  function down(event: PointerEvent<HTMLSpanElement>) {
    if (disabled || grip.current || event.button !== 0 || !event.isPrimary) return
    const travel = track.current!.clientWidth - thumb.current!.offsetWidth - 8
    if (travel <= 0) return
    grip.current = { finger: event.pointerId, start: event.clientX, travel }
    event.currentTarget.setPointerCapture(event.pointerId)
    setValue(0)
  }
  function position(event: PointerEvent) {
    const drag = grip.current
    if (!drag || drag.finger !== event.pointerId) return
    return Math.max(0, Math.min(1, (event.clientX - drag.start) / drag.travel))
  }
  function letGo(event: PointerEvent) {
    const way = position(event)
    if (way === undefined) return
    grip.current = null
    setValue(0)
    if (way >= .96 && event.type === 'pointerup' && !disabled) onConfirm()
  }
  return (
    <div className="slide" ref={track} data-held={!!grip.current} data-end={value >= .96}
      style={{ '--travel': value } as CSSProperties}>
      <span aria-hidden className="slide-ink" />
      <span className="slide-label" aria-hidden>{value >= .96 ? 'Puść, by zatwierdzić' : label}</span>
      <span className="slide-thumb" ref={thumb} role="slider" aria-label={label} aria-valuenow={Math.round(value * 100)}
        aria-valuetext={value >= .96 ? 'Naciśnij Enter, by potwierdzić' : 'Przesuń do końca lub użyj klawisza End'}
        aria-valuemin={0} aria-valuemax={100} aria-disabled={disabled} tabIndex={disabled ? -1 : 0}
        onPointerDown={down} onPointerUp={letGo} onPointerCancel={letGo} onLostPointerCapture={letGo}
        onPointerMove={event => {
          const next = position(event)
          if (next !== undefined && !disabled) setValue(next)
        }}
        onKeyDown={event => {
          if (disabled || grip.current || event.repeat) return
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            if (value >= .96) onConfirm()
          } else if (['Home', 'End', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft'].includes(event.key)) {
            event.preventDefault()
            const up = event.key === 'ArrowRight' || event.key === 'ArrowUp'
            setValue(event.key === 'Home' ? 0 : event.key === 'End' ? 1 : Math.max(0, Math.min(1, value + (up ? .1 : -.1))))
          }
        }} onBlur={() => { grip.current = null; setValue(0) }}>
        {value >= .96 ? <Check /> : <ChevronsRight />}
      </span>
    </div>
  )
}
