import './show-cursor.css'

type Point = { x: number; y: number }

const stopped = () => new DOMException('Pokaz zatrzymany.', 'AbortError')
const ease = (t: number) => t * t * (3 - 2 * t)
// A quick initial reach with a short, controlled deceleration near the target.
const travel = (t: number) => t * t * (6 + t * (-8 + 3 * t))
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

// Only scroll the ancestors that clip the destination. Native smooth scrolling
// cannot be paused when the viewer pauses the demonstration.
function planScroll(target: HTMLElement, point: Point) {
  const { ownerDocument: doc } = target
  const header = doc.querySelector('.show-header')
  const inset = header && !header.contains(target) ? header.getBoundingClientRect().height : 0
  const bounds = target.getBoundingClientRect()
  let { x, y } = point
  const steps = []
  for (let node = target.parentElement; node; node = node.parentElement) {
    const viewport = node === doc.scrollingElement
    const box = viewport ? { left: 0, top: 0 } : node.getBoundingClientRect()
    const style = getComputedStyle(node)
    const offset = (coord: number, size: number, pos: number, limit: number, overflow: string, before = 0, after = 0) => {
      if (!viewport && !/^(auto|scroll|hidden|overlay)$/.test(overflow)) return 0
      if (coord - before >= 10 && coord + after <= size - 10) return 0
      // When a receipt and its illustration cannot both fit, keep the full
      // lower part of the receipt visible instead of centering the artwork.
      const aim = before + after > size - 20 ? Math.max(12, size - after - 10) : size / 2
      return clamp(coord - aim, -pos, limit - size - pos)
    }
    const { scrollLeft: left, scrollTop: top } = node
    const dx = offset(x - box.left, node.clientWidth, left, node.scrollWidth, style.overflowX)
    const pad = viewport ? inset : 0
    const dy = offset(y - box.top - pad, node.clientHeight - pad, top, node.scrollHeight - pad, style.overflowY,
      point.y - bounds.top, bounds.bottom - point.y)
    if (dx || dy) steps.push({ node, left, top, dx, dy })
    x -= dx
    y -= dy
    if (viewport || style.position === 'fixed') break
  }
  return steps
}

/** Visual aid only. The caller owns all application actions and confirmations. */
export function createShowCursor(root: HTMLElement, signal: AbortSignal, paused: () => boolean) {
  const doc = root.ownerDocument
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const life = new AbortController()
  const layer = doc.createElement('span')
  layer.className = 'show-cursor'
  layer.setAttribute('aria-hidden', 'true')
  layer.inert = true
  const highlight = doc.createElement('span')
  highlight.className = 'show-cursor-focus'
  const ring = doc.createElement('span')
  ring.className = 'show-cursor-ring'
  const arrow = doc.createElementNS('http://www.w3.org/2000/svg', 'svg')
  arrow.setAttribute('viewBox', '0 0 34 42')
  const path = doc.createElementNS(arrow.namespaceURI!, 'path')
  path.setAttribute('d', 'M4 3L30 22L18 23L24.5 36L17 39.5L11 26L3 34Z')
  arrow.append(path)
  layer.append(highlight, ring, arrow)
  let position: Point | undefined

  function destroy() {
    signal.removeEventListener('abort', destroy)
    life.abort()
    layer.remove()
  }
  if (signal.aborted) destroy()
  else signal.addEventListener('abort', destroy, { once: true })

  function animate(ms: number, draw?: (progress: number) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      let id = 0, elapsed = 0
      let last: number | undefined
      const reset = () => { last = undefined }
      const clear = () => {
        cancelAnimationFrame(id)
        doc.removeEventListener('visibilitychange', reset)
        life.signal.removeEventListener('abort', abort)
      }
      const abort = () => { clear(); reject(stopped()) }
      const frame = (now: number) => {
        try {
          if (!root.isConnected || life.signal.aborted) return abort()
          if (doc.hidden || paused()) reset()
          else {
            // Drop background time and long frames instead of replaying missed actions.
            if (last !== undefined) elapsed += clamp(now - last, 0, 60)
            last = now
            const t = ms > 0 ? Math.min(1, elapsed / ms) : 1
            draw?.(t)
            if (life.signal.aborted) return
            if (t === 1) { clear(); resolve(); return }
          }
          id = requestAnimationFrame(frame)
        } catch (error) {
          clear()
          reject(error)
        }
      }
      if (life.signal.aborted || !Number.isFinite(ms)) return abort()
      life.signal.addEventListener('abort', abort, { once: true })
      doc.addEventListener('visibilitychange', reset)
      id = requestAnimationFrame(frame)
    })
  }
  const wait = (ms: number) => animate(ms)

  function measure(target: HTMLElement, interactive = false) {
    if (life.signal.aborted || !root.contains(target) || !target.isConnected ||
        target.closest('[inert], [hidden], [aria-hidden=true]') ||
        (interactive && target.matches(':disabled, [aria-disabled=true]'))) throw stopped()
    const box = target.getBoundingClientRect()
    if (!box.width || !box.height || getComputedStyle(target).visibility !== 'visible') throw stopped()
    const point = {
      x: box.left + box.width * (target.matches('input,textarea') ? .84 : .54),
      y: box.top + box.height * .5 + Math.min(box.height * .17, 9),
    }
    return { point, box }
  }

  function paint(point: Point, force = 0, tilt = 0) {
    position = point
    arrow.style.transform = `translate3d(${point.x - 4}px,${point.y - 3}px,0) rotate(${tilt}deg) scale(${1 - force * .19})`
  }

  async function move(target: HTMLElement) {
    await wait(0)
    const { point } = measure(target)
    const from = position ?? { x: innerWidth * .72, y: innerHeight * .74 }
    const host = target.closest('dialog[open]') ?? doc.body
    if (!reduced.matches) {
      paint(from)
      if (layer.parentElement !== host) host.append(layer)
    }
    const steps = planScroll(target, point)
    if (steps.length) await animate(reduced.matches ? 0 : 280, t => {
      measure(target)
      for (const { node, left, top, dx, dy } of steps) {
        node.scrollTo({ left: left + dx * ease(t), top: top + dy * ease(t), behavior: 'instant' })
      }
    })
    const to = measure(target).point
    const distance = Math.hypot(to.x - from.x, to.y - from.y)
    const duration = reduced.matches ? 170 : distance < 8 ? 55 : clamp(228 + Math.sqrt(distance) * 13, 300, 720)
    await animate(duration, t => {
      const end = measure(target).point
      if (layer.parentElement !== host) host.append(layer)
      const p = reduced.matches ? 1 : travel(t)
      const dx = end.x - from.x, dy = end.y - from.y
      const bend = 4 * p * (1 - p) * (1.3 - p * .75) * Math.min(.115, 64 / Math.max(distance, 1))
      paint({
        x: clamp(from.x + dx * p + dy * bend, 2, innerWidth - 2),
        y: clamp(from.y + dy * p - dx * bend, 2, innerHeight - 2),
      }, 0, bend * 56 * Math.sign(dx))
    })
  }

  function checkHit(target: HTMLElement) {
    let dest = measure(target, true)
    const hit = () => doc.elementFromPoint(dest.point.x, dest.point.y)
    // Opening a panel or rotating the phone can move the target after flight.
    // Never dismiss an unrelated overlay or activate an obscured control.
    const top = hit()
    if (!top || (!target.contains(top) && top.closest('.show-header'))) {
      target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
      dest = measure(target, true)
    }
    if (!target.contains(hit()) || target.checkVisibility?.({ opacityProperty: true }) === false) throw stopped()
    return dest
  }

  async function tap(target: HTMLElement) {
    await move(target)
    highlight.style.borderRadius = getComputedStyle(target).borderRadius
    try {
      await animate(reduced.matches ? 155 : 245, t => {
        const { point, box } = checkHit(target)
        const pulse = Math.sin(Math.PI * t)
        Object.assign(highlight.style, {
          width: box.width + 'px', height: box.height + 'px', opacity: String(pulse),
          transform: `translate3d(${box.left}px,${box.top}px,0)`,
        })
        ring.style.opacity = String(reduced.matches ? 0 : pulse)
        ring.style.transform = `translate3d(${point.x}px,${point.y}px,0) scale(${.18 + t * 1.15})`
        paint(point, reduced.matches ? 0 : pulse)
      })
    } finally {
      ring.style.opacity = highlight.style.opacity = '0'
    }
  }

  async function type(target: HTMLTextAreaElement | HTMLInputElement, text: string, onChange: (value: string) => void) {
    const editable = () => ['textarea', 'text', 'search', 'email', 'tel', 'url'].includes(target.type) && !target.readOnly
    if (!editable()) throw stopped()
    await move(target)
    checkHit(target)
    if (doc.activeElement !== target) target.focus({ preventScroll: true })
    const ends = Array.from(new Intl.Segmenter('pl').segment(text), s => s.index + s.segment.length)
    let weight = 0
    const beats = ends.map((end, i) => {
      const character = text.charAt(end - 1)
      weight += /[.!?,]/.test(character) ? 2.45 : /\s/.test(character) ? 1.4 : .85 + (i * 7 % 11) * .029
      return weight
    })
    let count = -1, restore = false
    // Let keyboard users tab between the controls. Return to the field only
    // after they activate one and the presentation is running again.
    const controls = '.show-header, .mobile-inspector, .monitor, .user-view'
    const control = (event: Event) => {
      restore = event.target instanceof Element && !!event.target.closest(controls)
    }
    doc.addEventListener('click', control, true)
    try {
      await animate(reduced.matches ? 640 : clamp(ends.length * 34, text.length < 6 ? 485 : 1450, 3350), t => {
        const { point } = measure(target, true)
        if (!editable()) throw stopped()
        const active = doc.activeElement
        if (active !== target) {
          // A dismissed control hands focus to the body. A new editor is
          // different: never move focus away from a field the user selected.
          const lost = !active || active === doc.body || active === doc.documentElement
          if (!lost && (!active.closest(controls) || active.matches('input, textarea, select, [contenteditable=true]'))) throw stopped()
          if (lost || restore) {
            target.focus({ preventScroll: true })
            if (life.signal.aborted || doc.activeElement !== target) throw stopped()
          }
        }
        restore = false
        paint(point)
        let next = Math.max(0, count)
        while (next < beats.length && beats[next]! <= t * weight) next++
        if (next !== count && (next > 0 || !text)) {
          count = next
          onChange(text.slice(0, ends[next - 1] ?? 0))
        }
      })
    } finally {
      doc.removeEventListener('click', control, true)
    }
  }

  return { move, tap, type, wait, destroy }
}
