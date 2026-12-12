import { useLayoutEffect, useRef } from 'react'
import type { Decision } from '../../../shared/shop.ts'
import type { GiftPerson } from '../FamilyPicker.tsx'
import type { Account, Mode } from '../logic.ts'
import type { Phase } from '../useOperation.ts'
import { JourneyCity, districtWidth, tileWidth } from './JourneyCity.tsx'
import { JourneyStops } from './JourneyStops.tsx'
import { Walker, bindWalker } from './JourneyWalker.tsx'
import { Recipient } from './FamilyWalker.tsx'
import { Gift } from './Objects.tsx'
import { Snowfall, WinterCity } from './WinterCity.tsx'
import { Family, HolidayTree, WinterFamily, WrappedCard } from './WinterSquare.tsx'
import { WinterGift, WinterInquiry, WinterShop } from './WinterShop.tsx'
import { VenueTown } from './VenueTown.tsx'
import { WinterConcert } from './WinterConcert.tsx'
import './agentJourney.css'

type Destination = Mode | 'idle'
type Mood = 'neutral' | 'search' | 'clarify' | 'interrupted' | Decision

export type AgentJourneyProps = {
  destination: Destination
  phase?: Phase
  decision?: Decision
  reason?: string
  product?: string
  sender?: Account
  paused?: boolean
  interrupted?: boolean
  guest?: GiftPerson
  winter?: boolean | 'black'
  venueSearch?: boolean
}

const cream = '#fffdf5'
const ink = '#213a59'
const smooth = (t: number) => t * t * (3 - 2 * t)
const layers = [
  ['horizon', .18, 0],
  ['facades', .42, 0],
  ['park', .83, 143],
  ['tiles', 1, 0],
  ['front', 1.21, 390],
] as const

function feedback({ phase, decision, reason, interrupted }: AgentJourneyProps): Mood {
  if (phase) return 'search'
  if (interrupted) return 'interrupted'
  if (reason === 'CANCELLED') return 'neutral'
  if (reason === 'CLARIFY') return 'clarify'
  return decision ?? 'neutral'
}

function Reaction({ mood, venue }: { mood: Mood; venue: boolean }) {
  if (mood === 'neutral') return null
  const colors = { allow: '#82dfb4', deny: '#ff8b6c', review: '#ffda73', clarify: '#ffda73', search: cream, interrupted: '#edf2fa' }
  return (
    <g transform="translate(63 -225)" stroke={ink} strokeWidth="3.5">
      <g className="j-reaction">
        {mood === 'allow' && [0,1,2,3,4,5,6,7].map(i => (
          <g key={i} transform={`rotate(${i * 45})`}>
            <path className="j-confetti" d="M0-34V-46" strokeWidth="6" stroke={['#f5a733',venue ? '#bc3546' : '#5a8bf4','#fa805e','#348c75'][i%4]} />
          </g>
        ))}
        <path d="M-19 20 -23 35 -7 28A31 31 0 1 0-19 20Z" fill={colors[mood]} />
        {mood === 'allow' && <path d="M-14-1 -4 9 14-10" fill="none" strokeWidth="7" />}
        {mood === 'deny' && <g fill={cream}>
          <path d="M0-20Q6-15 17-14V-4Q16 12 0 19Q-16 12-17-4V-14Q-7-15 0-20Z"/>
          <path d="M0-9V0M0 8v.1" strokeWidth="5"/>
        </g>}
        {mood === 'review' && <g fill={cream}>
          <path d="M-10-4V-9A10 10 0 0 1 10-9V-4" fill="none" strokeWidth="5" />
          <rect x="-15" y="-5" width="30" height="22" rx="6" />
          <path d="M0 3v6" strokeWidth="5" />
        </g>}
        {mood === 'clarify' && <path d="M-9-9Q-9-19 3-17Q16-14 8-4L0 2v3M0 15v.1" fill="none" strokeWidth="6"/>}
        {mood === 'interrupted' && <g fill="none" strokeWidth="4.3">
          <path d="M-14-6A9 9 0 0 0-10 11H3M-5-14Q9-20 12-6Q23-5 18 7" />
          <path d="M-16-17 16 16" strokeWidth="5.5" />
        </g>}
        {mood === 'search' && <g className="j-search">
          <circle cx="-4" cy="-4" r="13" fill={venue ? '#95d5ae' : '#a5daff'} strokeWidth="5" />
          <path d="M5 6l11 10" strokeWidth="7" />
          <path d="M-10-4q0-5 5-6" fill="none" stroke={cream} />
        </g>}
      </g>
    </g>
  )
}

function Parcel() {
  return (
    <g className="j-parcel" transform="translate(-32 -55)" stroke={ink} strokeWidth="3.5">
      <path d="M-7 11Q-6-12 8 0L9 12" fill="none" />
      <path d="M-18 10H17L21 43H-22Z" fill="#ffcb52"/>
      <path d="M-18 10 -11 17H20L17 10Z" fill="#fff3aa"/>
      <path d="M-7 29l6 5 9-11" strokeWidth="4" fill="none" />
    </g>
  )
}

function Pigeon({ x, small = false }: { x: number; small?: boolean }) {
  return (
    <g transform={`translate(${x} 265) scale(${small ? .73 : -1} ${small ? .73 : 1})`} stroke={ink} strokeWidth="2.3">
      <ellipse cx="-3" rx="22" ry="3" fill="#527586" stroke="none" opacity=".27" />
      <path d="M-7-11V0H-2M3-10V0H7" fill="none" />
      <g className="j-pigeon">
        <path d="M-15-13Q-7-19-3-18Q0-34 12-29Q23-27 17-16Q14-2 0-4Q-12-3-15-13Z" fill="#91abbb"/>
        <path d="M-26-17Q-5-23 0-16T-16-9Z" fill="#667d9a" />
        <path d="M16-26l7 4-6 2Z" fill="#fbad5f" />
        <circle cx="10" cy="-25" r="1" />
      </g>
    </g>
  )
}

function routeTo(destination: Destination, { x, camera }: { x: number; camera: number }) {
  const targetX = destination === 'idle' ? 0 : destination === 'assist' ? -34 : -124
  const distance = destination === 'idle' ? (x === 0 ? 0 : 208) : destination === 'assist' ? 104 : 416
  return { destination, x, camera, distance, pan: distance + x - targetX, progress: 0 }
}

export function AgentJourney(props: AgentJourneyProps) {
  const { product, sender = 'max', reason, paused = false, guest } = props
  const person = guest?.person
  const venue = !!props.venueSearch && props.destination === 'verify' && !person
  const winter = venue || props.winter !== false
  const giftPlan = !person && props.winter === 'black' && (props.destination === 'buy' || props.destination === 'assist')
  const destination = person && props.destination !== 'idle' ? 'transfer' : giftPlan ? 'buy' : props.destination
  const snow = venue || (winter && destination !== 'verify')
  const root = useRef<HTMLDivElement>(null)
  const position = useRef({ x: 0, camera: 0 })
  const route = useRef<ReturnType<typeof routeTo> | null>(null)
  const mood = feedback(props)
  const interrupted = mood === 'interrupted'
  const sent = mood === 'allow' && reason === 'TRANSFERRED'
  const purchased = mood === 'allow' && reason === 'PURCHASED'
  // An approved search result is still only an offer, never a parcel.
  const found = winter && destination === 'buy' && mood === 'allow' && !purchased
  const looking = giftPlan && props.phase === 'agent' && !props.interrupted

  // Travel belongs to the illustration, never to the request lifecycle. A
  // response can arrive immediately and update the pose without cutting a step.
  useLayoutEffect(() => {
    const node = root.current!
    const actor = node.querySelector<SVGGElement>('[data-walker]')!
    const stop = node.querySelector<SVGGElement>('[data-stop]')!
    const walk = bindWalker(actor)
    const scenery = layers.map(([name, speed, offset]) => ({
      node: node.querySelector<SVGGElement>(`[data-layer="${name}"]`)!,
      speed, offset, period: name === 'tiles' ? tileWidth : districtWidth,
    }))
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    // Keep the distance already covered when a connection is interrupted.
    if (route.current?.destination !== destination) route.current = routeTo(destination, position.current)
    const journey = route.current
    const { x, camera, distance, pan, progress } = journey
    const duration = distance * 5.85
    const start = performance.now()
    let handle = 0

    function draw(now: number) {
      const still = reduced.matches || node.dataset.paused === 'true' || node.closest('.paused')
      const t = interrupted ? progress : !duration || still ? 1 : Math.min(1, progress + Math.max(0, now - start) / duration)
      journey.progress = t
      const q = t - Math.sin(2 * Math.PI * t) * .052
      const travelled = q * distance
      const scroll = smooth(q) * pan
      const stepX = x + travelled - scroll
      const weight = smooth(Math.min(1, travelled / 23, (distance - travelled) / 23))
      position.current = { x: stepX, camera: camera + scroll }
      actor.setAttribute('transform', `translate(${stepX} 274)`)
      stop.setAttribute('transform', `translate(${pan - scroll} 0)`)
      stop.setAttribute('opacity', String(Math.min(1, q * 6)))
      for (const layer of scenery) {
        const shift = ((camera + scroll) * layer.speed + layer.offset) % layer.period
        layer.node.setAttribute('transform', `translate(${-shift} 0)`)
      }
      walk(travelled, interrupted ? 0 : weight)
      if (t < 1 && !interrupted) handle = requestAnimationFrame(draw)
      else node.removeAttribute('data-striding')
    }

    node.setAttribute('data-striding', '')
    draw(start)
    return () => cancelAnimationFrame(handle)
  }, [destination, interrupted, winter, giftPlan, venue])

  return (
    <div className="agent-journey" data-place={person ? 'transfer' : destination} data-recipient={person}
      data-mood={found ? 'found' : mood} data-paused={paused}
      data-winter={winter || undefined} data-gift-plan={giftPlan || undefined} data-looking={looking || undefined}
      data-purchased={purchased} data-venue={venue || undefined} ref={root} aria-hidden="true">
      <svg className="j-frame" viewBox="-1600 0 3200 320" preserveAspectRatio="xMidYMid slice" strokeLinejoin="round" strokeLinecap="round">
        {venue ? <VenueTown /> : snow ? <WinterCity day={!giftPlan} /> : <JourneyCity />}
        <g data-stop="">
          {winter && (destination === 'idle' || destination === 'assist') && <>
            <g transform="translate(-174 244) scale(.86)"><HolidayTree /></g>
            {!person && <Family />}
          </>}
          {person ? <>
            {winter && destination !== 'idle' && <g transform="translate(220 244) scale(.91)"><HolidayTree /></g>}
            <g transform={destination === 'idle' ? 'translate(167 251) scale(-.84 .84)' : 'translate(93 272) scale(-.91 .91)'}>
              <Recipient key={person} person={person} />
            </g>
          </> : venue ? <WinterConcert />
            : winter && destination === 'buy' ? <WinterShop product={product} black={giftPlan} />
            : winter && destination === 'transfer' ? <WinterFamily sender={sender} />
            : <JourneyStops destination={destination} product={product} sender={sender} />}
          {destination === 'idle' && !person && <><Pigeon x={winter ? 94 : 135} /><Pigeon x={winter ? 135 : 179} small /></>}
        </g>
        <g data-walker="">
          <Walker person={sender} winter={giftPlan ? true : winter && 'festive'} />
          <g>
            {looking || found ? <WinterInquiry found={found} /> : <Reaction key={mood} mood={mood} venue={venue} />}
          </g>
          {destination === 'buy' && purchased && (winter ? <WinterGift /> : <Parcel />)}
          {(person || destination === 'transfer' && !interrupted) && <g transform="translate(64 -84)">
            <g className="j-gift" data-sent={sent}>
              {winter || person ? <WrappedCard /> : <g transform="translate(-33 -30) scale(.275)" stroke={ink} strokeWidth="8"><Gift /></g>}
            </g>
          </g>}
        </g>
        {snow && <Snowfall light={!giftPlan} />}
      </svg>
    </div>
  )
}
