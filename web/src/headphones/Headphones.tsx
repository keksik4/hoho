import { t } from '../i18n.ts'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'
import { asIndex, colorLabel, models } from './catalog.ts'
import type { Viewer } from './viewer.ts'
import './headphones.css'

export type HeadphonesProps = {
  /** Stops autonomous movement, inertia and transitions. Direct manipulation remains available. */
  paused?: boolean
  /** Zero-based catalog index. Later changes are mirrored without re-emitting onChange. */
  initialModel?: number
  onChange?: (model: number) => void
  /** Show the selected item only. All live gestures rotate that same model. */
  singleModel?: boolean
  /** Replaces the built-in still render during loading or if WebGL is unavailable. */
  fallback?: ReactNode
}

type Gesture = {
  pointer: number; x: number; y: number; lastX: number; lastY: number
  start: number; lastTime: number; velocity: number; pan: boolean
}

const reducedMotion = '(prefers-reduced-motion: reduce)'

export function Headphones({ initialModel = 0, paused = false, onChange, fallback, singleModel = false }: HeadphonesProps) {
  const [selected, setSelected] = useState(() => asIndex(initialModel))
  const [phase, setPhase] = useState<'loading' | 'model' | 'static'>('loading')
  const [stop, setStop] = useState(false)
  const [changed, setChanged] = useState(false)
  const [reduced, setReduced] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(reducedMotion).matches)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const view = useRef<Viewer | null>(null)
  const current = useRef(selected)
  const notify = useRef(onChange)
  const drag = useRef<Gesture | null>(null)
  const suppressClick = useRef(false)
  const hints = useId()
  const item = models[selected]!
  const live = phase === 'model'
  const canPlay = live && !paused && !reduced
  const motion = useRef({ paused: paused || reduced || stop, reduced: reduced || paused })

  useEffect(() => { notify.current = onChange }, [onChange])

  const choose = useCallback((value: number, user = true) => {
    if (user && singleModel) return
    const next = asIndex(value)
    if (next === current.current) return
    current.current = next
    view.current?.select(next)
    setSelected(next)
    setChanged(false)
    if (user) notify.current?.(next)
  }, [singleModel])

  useEffect(() => { choose(initialModel, false) }, [choose, initialModel])

  useEffect(() => {
    if (typeof matchMedia === 'undefined') return
    const mq = matchMedia(reducedMotion)
    const update = () => setReduced(mq.matches)
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    motion.current = { paused: paused || reduced || stop, reduced: reduced || paused }
    view.current?.motion(motion.current.paused, motion.current.reduced)
  }, [paused, reduced, stop])

  useEffect(() => {
    const el = canvas.current!
    let revision = 0
    function release() {
      revision++
      view.current?.dispose()
      view.current = null
    }
    function failed(event?: Event) {
      event?.preventDefault()
      release()
      // A restored WebGL context recreates the model at its original angle.
      setChanged(false)
      setPhase('static')
    }
    async function boot() {
      const attempt = ++revision
      try {
        const gl = el.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
        if (!gl) return failed()
        const { createViewer } = await import('./viewer.ts')
        if (attempt !== revision) return
        view.current = createViewer(el, gl, current.current, motion.current.paused, motion.current.reduced, {
          ready: () => setPhase('model'), failed,
        })
      } catch {
        if (attempt === revision) failed()
      }
    }
    el.addEventListener('webglcontextlost', failed)
    el.addEventListener('webglcontextrestored', boot)
    void boot()
    return () => {
      el.removeEventListener('webglcontextlost', failed)
      el.removeEventListener('webglcontextrestored', boot)
      release()
    }
  }, [])

  useEffect(() => {
    if (singleModel) return
    const el = stage.current!
    let total = 0, last = 0, lock = 0
    function wheel(event: WheelEvent) {
      const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY)
      if (event.ctrlKey || (!horizontal && !event.shiftKey)) return
      const dx = horizontal ? event.deltaX : event.deltaY
      if (!dx) return
      event.preventDefault()
      const now = event.timeStamp
      if (now - last > 140) total = 0
      last = now
      if (now < lock) {
        lock = Math.max(lock, now + 100)
        return
      }
      total += dx * (event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? el.clientWidth : 1)
      if (Math.abs(total) < 34) return
      choose(current.current + Math.sign(total))
      total = 0
      lock = now + 340
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [choose, singleModel])

  function start(event: PointerEvent<HTMLElement>) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return
    suppressClick.current = false
    if (event.currentTarget !== stage.current && event.pointerType !== 'touch') return
    const { pointerId, clientX, clientY, timeStamp } = event
    const box = stage.current!.getBoundingClientRect()
    const offset = (clientX - box.left) / box.width
    // Grabbing a cup rotates it. A drag from the outer edges instead tracks
    // the carousel with the finger, including drags starting on a chevron.
    const pan = !singleModel && (!live || (event.pointerType === 'touch' && Math.abs(offset - .5) > .25))
    drag.current = {
      pointer: pointerId, x: clientX, y: clientY, lastX: clientX, lastY: clientY,
      start: timeStamp, lastTime: timeStamp, velocity: 0, pan,
    }
    event.currentTarget.setPointerCapture(pointerId)
    view.current?.drag(true)
  }

  function move(event: PointerEvent<HTMLElement>) {
    const g = drag.current
    if (!g || g.pointer !== event.pointerId || !live) return
    const { clientWidth, clientHeight } = stage.current!
    if (g.pan) {
      view.current?.pan((g.x - event.clientX) / clientWidth)
      return
    }
    const width = Math.min(clientWidth, clientHeight * 1.52)
    const dx = (event.clientX - g.lastX) / width * Math.PI * 2
    const dy = (event.clientY - g.lastY) / clientHeight * 1.65
    if (dx || dy) {
      view.current?.rotate(dx, dy)
      setChanged(true)
    }
    g.velocity = .4 * g.velocity + .6 * dx * 1000 / Math.max(8, event.timeStamp - g.lastTime)
    g.lastTime = event.timeStamp
    g.lastX = event.clientX
    g.lastY = event.clientY
  }

  function end(event: PointerEvent<HTMLElement>) {
    const g = drag.current
    if (!g || g.pointer !== event.pointerId) return
    drag.current = null
    const dx = event.clientX - g.x, dy = event.clientY - g.y
    const released = event.type === 'pointerup'
    const swipe = !singleModel && released && Math.abs(dx) > Math.abs(dy) * 2 &&
      Math.abs(dx) > stage.current!.clientWidth * (g.pan ? .16 : .38) &&
      (g.pan || (event.pointerType === 'touch' && event.timeStamp - g.start < 330))
    if (event.currentTarget !== stage.current && Math.abs(dx) > 8) suppressClick.current = true
    const momentum = !swipe && released && event.timeStamp - g.lastTime < 95 ? g.velocity : 0
    view.current?.drag(false, momentum)
    if (swipe) choose(current.current - Math.sign(dx))
  }

  function reset() {
    view.current?.reset()
    setChanged(false)
  }

  const gestures = {
    onPointerDown: start, onPointerMove: move, onPointerUp: end,
    onPointerCancel: end, onLostPointerCapture: end,
  }

  function key(event: KeyboardEvent<HTMLDivElement>) {
    if (event.ctrlKey || event.altKey || event.metaKey) return
    const k = event.key
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      const sign = k === 'ArrowLeft' ? -1 : 1
      if (singleModel && !live) return
      if (!singleModel && (!event.shiftKey || !live)) choose(current.current + sign)
      else {
        view.current?.rotate(.36 * sign, 0)
        setChanged(true)
      }
    } else if (live && (k === 'ArrowUp' || k === 'ArrowDown')) {
      view.current?.rotate(0, k === 'ArrowUp' ? -.17 : .17)
      setChanged(true)
    } else if (live && k === 'Home') reset()
    else if (canPlay && k === ' ' && event.target === stage.current) setStop(value => !value)
    else return
    event.preventDefault()
    event.stopPropagation()
  }

  return (
    <div className="hp-stage" role="group" aria-label={t('Modele słuchawek', 'Headphone models')} data-view={phase}
      data-model={selected} onKeyDown={key}>
      <div className="hp-touch" ref={stage} role={singleModel && !live ? 'img' : 'group'}
        tabIndex={singleModel && !live ? -1 : 0} aria-describedby={hints}
        aria-label={item.title + ', ' + colorLabel(item.color)} onDoubleClick={reset} {...gestures}>
        {!live && (fallback ?? <img alt="" draggable={false} src={'/headphones/' + item.image + '.webp'} />)}
        <canvas aria-hidden="true" ref={canvas} />
      </div>
      <span className="sr-only" id={hints}>
        {!singleModel && t('Strzałki w lewo i w prawo zmieniają model. ', 'Use the left and right arrows to switch models. ')}
        {live && (singleModel ? t('Przeciągnij lub użyj strzałek w bok, by obrócić.', 'Drag or press the left and right arrows to rotate.') : t('Przeciągnij lub użyj Shift i strzałek w bok, by obrócić.', 'Drag or hold Shift and press the left and right arrows to rotate.'))}
        {live && t(' Strzałki w pionie pochylają słuchawki. Home przywraca widok.', ' Use the up and down arrows to tilt the headphones. Press Home to reset.')}
        {canPlay && ' Spacja zatrzymuje lub wznawia ruch.'}
      </span>
      {!singleModel && <>
        <span className="sr-only" aria-live="polite" aria-atomic="true">
          {item.title}, {selected + 1} {t('z', 'of')} {models.length}
        </span>
        <button className="hp-arrow hp-prev" type="button" aria-label={t('Poprzedni model słuchawek', 'Previous headphone model')} {...gestures}
          onClick={e => { if (!e.detail || !suppressClick.current) choose(current.current - 1) }}>
          <ChevronLeft aria-hidden="true" />
        </button>
        <button className="hp-arrow hp-next" type="button" aria-label={t('Następny model słuchawek', 'Next headphone model')} {...gestures}
          onClick={e => { if (!e.detail || !suppressClick.current) choose(current.current + 1) }}>
          <ChevronRight aria-hidden="true" />
        </button>
        <div className="hp-dots">
          {models.map((model, i) => <button key={model.title} type="button" aria-label={t('Pokaż ', 'Show ') + model.title}
            aria-current={i === selected ? 'true' : undefined} onClick={() => choose(i)} />)}
        </div>
      </>}
      {canPlay && <button className="hp-motion" type="button" onClick={() => setStop(!stop)}
        aria-label={stop ? t('Wznów obrót słuchawek', 'Resume headphone rotation') : t('Wstrzymaj obrót słuchawek', 'Pause headphone rotation')}>
        {stop ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
      </button>}
      {live && changed && <button className="hp-reset" type="button"
        onClick={() => { reset(); stage.current?.focus({ preventScroll: true }) }}
        aria-label={t('Przywróć ustawienie słuchawek', 'Reset headphone position')}><RotateCcw aria-hidden="true" /></button>}
    </div>
  )
}
