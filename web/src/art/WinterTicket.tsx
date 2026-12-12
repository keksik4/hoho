import { useLayoutEffect, useRef, useState } from 'react'
import type { Account } from '../logic.ts'
import { bindWalker, Walker } from './JourneyWalker.tsx'
import './agentJourney.css'
import './Winter.css'

// A short foreground entrance only. The festival behind it remains interactive.
export function TicketArrival({ sender = 'max', paused = false, winter = true }: { sender?: Account; paused?: boolean; winter?: boolean }) {
  const root = useRef<HTMLDivElement>(null)
  const [finished, setFinished] = useState(false)

  useLayoutEffect(() => {
    if (finished) return
    const node = root.current!
    const actor = node.querySelector<SVGGElement>('[data-walker]')!
    const walk = bindWalker(actor)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const start = performance.now()
    let frame = 0
    function draw(now: number) {
      const elapsed = now - start
      if (paused || reduced.matches || node.closest('.paused') || elapsed >= 3450) {
        setFinished(true)
        return
      }
      if (node.hasAttribute('data-striding')) {
        const t = Math.min(1, elapsed / 1410)
        const travelled = 208 * t * (1.45 - .45 * t)
        actor.setAttribute('transform', `translate(${travelled - 78} 270)`)
        walk(travelled, Math.min(1, (208 - travelled) / 25))
        if (t === 1) node.removeAttribute('data-striding')
      }
      if (elapsed > 3000) node.style.opacity = String((3450 - elapsed) / 450)
      frame = requestAnimationFrame(draw)
    }
    node.setAttribute('data-striding', '')
    draw(start)
    return () => cancelAnimationFrame(frame)
  }, [paused, finished])

  if (finished) return null
  return (
    <div className="agent-journey j-ticket-arrival" data-mood="search" aria-hidden="true" ref={root}>
      <svg className="j-frame" viewBox="0 0 278 282" strokeLinecap="round" strokeLinejoin="round">
        <g data-walker="">
          <Walker person={sender} winter={winter && 'festive'} />
          <g className="j-ticket-thought" transform="translate(68 -223)" stroke="#213a59" strokeWidth="4">
            <g className="j-reaction">
              <path d="M-19 25 -25 39 -5 33A34 34 0 1 0-19 25Z" fill="#fffdf5" />
              <g transform="rotate(-18)" strokeWidth="3.3">
                <path d="M-22-14H22V-6Q12 0 22 6V14H-22V6Q-12 0-22-6Z" fill="#d2b2fa" />
                <path d="M8-11V11" strokeDasharray="2 6" />
                <path d="M-9-5H1M-9 4H-4" />
              </g>
            </g>
          </g>
        </g>
      </svg>
    </div>
  )
}
