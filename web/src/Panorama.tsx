import { t } from './i18n.ts'
import { useId, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { Sparkles } from 'lucide-react'
import type { Decision } from '../../shared/shop.ts'
import type { Account, Stop } from './logic.ts'
import type { Phase } from './useOperation.ts'
import { still } from './glass/controls.tsx'
import { burst } from './motion.ts'
import { Skyline, Stage, Tent, Tree, Wheel } from './art/Festival.tsx'
import { Shop } from './art/Shop.tsx'
import { Foliage, Meeting, Tram, Walkway } from './art/Street.tsx'
import { Lights, Sparkle } from './art/Sky.tsx'
import './panorama.css'

const ink = '#12264a'
const gold = '#ffdb46'
const cream = '#fff9e8'
function LightShow({ play }: { play: number }) {
  const led = useId()
  return (
    <>
      <defs>
        <linearGradient id={led} x2="0" y2="1">
          <stop stopColor="#38397f" />
          <stop offset="1" stopColor="var(--festival-light)" />
        </linearGradient>
      </defs>
      <g className="distance">
        <path d="M215 35Q166 88 242 103A48 48 0 1 1 215 35" fill="#ffea91"/>
        <Sparkle x={74} y={114} size={.68} />
        <Sparkle x={254} y={62} size={.58} color={gold} />
        <Sparkle x={304} y={92} size={.36} />
        <Sparkle x={411} y={55} size={.41} />
        <Sparkle x={591} y={68} size={.61} color={gold} />
        <Sparkle x={619} y={47} size={.36} />
        <Sparkle x={702} y={97} size={.79} />
        <Sparkle x={855} y={123} size={.59} color={gold} />
        <g transform="translate(0 110)" opacity=".37"><Skyline /></g>
        <Wheel />
        <g transform="translate(804 72) scale(1.33)"><Tent x={0} color="#ff8465" /></g>
        <Tree x={905} y={411} scale={1.61} color="#5ebaa1" />
        <Tree x={38} y={411} scale={1.15} />
      </g>
      <Walkway night />
      <path d="M-20 439H955V517H-20Z" fill="#87a3ca"/>
      <path d="M-20 454H955M-20 488H955M-20 517H955"/>
      <path d="M-20 471H955" stroke="#33466c" strokeWidth="17" strokeDasharray="8 27" strokeLinecap="butt" />
      <Stage led={led} />
      <g key={play}>
        <g className="tram-lane" data-replay={play > 0}><g transform="translate(0 466) scale(.8)"><Tram /></g></g>
        {play > 0 && [192, 734].map(x => (
          <g key={x} transform={`translate(${x} 117)`}>
            {Array.from({ length: 12 }, (_, i) =>
              <g key={i} transform={`rotate(${i * 30})`}>
                <path className="firework" d="M0-15V-39" stroke={i % 2 ? gold : cream} strokeWidth="9" />
              </g>
            )}
          </g>
        ))}
      </g>
      <Lights />
      <Foliage />
    </>
  )
}

type Feedback = 'idle' | 'waiting' | Decision

function Seal({ step, state }: { step: Stop; state: Feedback }) {
  if (state === 'idle' && step !== 'buy') return null
  const positions = { buy: 'translate(529 453) scale(.77)', transfer: 'translate(465 389)', verify: 'translate(465 407)' }
  const colors = { allow: '#71efac', deny: '#ff795e', waiting: '#90e1ff', review: gold, idle: cream }
  return (
    <g transform={positions[step]}>
      <g className="state-seal" key={state} strokeWidth="6">
        <circle cy="4" r="52" fill={ink} />
        <circle r="52" fill={cream} />
        <circle r="44" fill={colors[state]} strokeWidth="3" />
        <g fill="none" strokeWidth="10">
          {state === 'waiting' && <path className="scene-spinner" d="M0 25A25 25 0 1 1 25 0" />}
          {state === 'deny' && <path d="M0-23V3M0 21v1" strokeWidth="14" />}
          {state === 'review' && (
            <>
              <path d="M-17-2V-12a17 17 0 0 1 34 0V0" strokeWidth="6" />
              <rect x="-24" y="-6" width="48" height="32" rx="8" fill={cream} strokeWidth="6" />
              <path d="M0 7v7" strokeWidth="7" />
            </>
          )}
          {state === 'allow' && <path className="draw-check" d="M-22-1 -5 16 24-16" />}
          {state === 'idle' && <path d="M-8-28H18L3-6H23L-6 28L-1 6H-23Z" strokeWidth="5" fill={gold} />}
        </g>
      </g>
    </g>
  )
}

type Props = {
  step: Stop
  product?: string
  sender?: Account
  phase?: Phase
  decision?: Decision
  reason?: string
}

export function Panorama({ step, product, sender, phase, decision, reason }: Props) {
  const playLabels = {
    buy: t('Rozkołysz produkt na wystawie', 'Swing the item in the shop window'),
    transfer: t('Puść papierowy samolot', 'Launch the paper plane'),
    verify: t('Uruchom tramwaj i światła sceny', 'Start the tram and light up the stage'),
  }
  const stage = useRef<HTMLDivElement>(null)
  const [played, setPlayed] = useState({ step, count: 0 })
  const play = played.step === step ? played.count : 0
  const state: Feedback = phase ? 'waiting' : reason === 'CANCELLED' ? 'idle' : decision ?? 'idle'

  function tilt(event?: PointerEvent) {
    const node = stage.current
    if (!node || still()) return
    const box = node.getBoundingClientRect()
    node.style.setProperty('--shift-x', (event ? (event.clientX - box.x) / box.width - .5 : 0) * 22 + 'px')
    node.style.setProperty('--shift-y', (event ? (event.clientY - box.y) / box.height - .5 : 0) * 10 + 'px')
  }

  return (
    <div className="world" data-scene={step} data-feedback={state} ref={stage}
      onPointerMove={tilt} onPointerLeave={() => tilt()} onPointerCancel={() => tilt()}>
      <svg key={step} className="landscape" viewBox="0 0 930 600" preserveAspectRatio="xMidYMid slice" stroke={ink} strokeWidth="4.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
        {step === 'buy' && <Shop product={product} play={play} />}
        {step === 'transfer' && <Meeting sent={state === 'allow' && reason === 'TRANSFERRED'} reverse={sender === 'ola'} play={play} />}
        {step === 'verify' && <LightShow play={play} />}
        <Seal step={step} state={state} />
      </svg>
      <button type="button" className="play-scene" aria-label={playLabels[step]} data-play
        onClick={event => {
          if (still()) return
          const box = event.currentTarget.getBoundingClientRect()
          const x = event.detail ? event.clientX : box.x + box.width / 2
          const y = event.detail ? event.clientY : box.y + box.height / 2
          burst(x, y, 13)
          setPlayed(last => ({ step, count: last.count + 1 }))
        }}>
        <Sparkles aria-hidden="true" />
      </button>
    </div>
  )
}
