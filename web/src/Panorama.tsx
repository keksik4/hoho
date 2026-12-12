import { useRef, useState } from 'react'
import type { CSSProperties, PointerEvent, ReactNode } from 'react'
import type { Decision } from '../../shared/contract.ts'
import type { Stop } from './logic.ts'
import type { Phase } from './useOperation.ts'
import { still } from './glass/controls.tsx'
import { burst } from './motion.ts'
import { Skyline, Stage, Tent, Tree, Wheel } from './art/Festival.tsx'
import { Fan } from './art/People.tsx'
import { Kiosk, Meeting, Tram } from './art/Street.tsx'
import { Balloon, Cloud, Lights, Poster, Sparkle, Sun } from './art/Sky.tsx'
import './panorama.css'

const sequence = (n: number) => Array.from({ length: n }, (_, i) => i)
const ink = '#12264a'
const gold = '#ffdb46'
const cream = '#fff9e8'
const positions = { buy: 0, transfer: 1, verify: 2 }

function Street() {
  return (
    <>
      <path d="M-1800 544H5100V1550H-1800Z" fill="#ffcf97" />
      <path d="M-1800 562H5100V607H-1800Z" fill="#91aecb" />
      <path d="M-1800 579H5100M-1800 593H5100" />
      <path d="M-1800 603H5100V627H-1800Z" fill="#ffb982" />
      <path d="M-1800 604H5100V619H-1800Z" fill="#fff3cd" />
      <path d="M-1800 703H5100M-1800 805H5100M-1800 681H5100" stroke="#ce81644d" strokeWidth="4" />
      <path d="M-1800 647H5100M-1760 739H5100" stroke={cream} strokeWidth="6" strokeDasharray="35 20 9 154"/>
      <path d="M-1800 613H5100" stroke="#df8966" strokeDasharray="12 124" strokeWidth="9" />
      <path d="M-1800 583H5100" stroke="#33466c" strokeWidth="11" strokeDasharray="6 28" strokeLinecap="butt" />
      <path d="M-1800 620H5100V840H-1800Z" fill="url(#dust)" opacity=".34" stroke="none"/>
      {sequence(26).map(i => <path key={i} d={`M${-830+i*167} 625l-36 56m15 22-69 102`}
        fill="none" stroke="#ce816455" strokeWidth="4"/>)}
    </>
  )
}

function Shrub({ x, y, flip = false }: { x: number; y: number; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip?-1:1} 1)`} strokeWidth="5">
      <path d="M-200 122V-88Q-196-149-125-142Q-75-220-2-180Q39-163 34-115Q125-114 117-35Q194-51 199 31L220 122Z" fill="#4ab891" />
      <path d="M-200 123V-33Q-156-105-87-73Q-51-132 5-94Q44-64 31-31Q84-45 125 23Q190 3 229 108Z" fill="#93d777"/>
      <path d="M-96-5q16-10 48-3M-34-69q12-19 35 1M-22-167q17-1 24 11M73-77q6 0 11 8" stroke="#d4f1a6" strokeWidth="9" fill="none"/>
      {[[-3,-39],[56,20],[-90,-112],[76,-13]].map(([a,b],i) =>
        <g key={i} transform={`translate(${a} ${b}) rotate(${i*35})`} strokeWidth="2.8">
          <path d="M0-6q10-19 17-7 6 8-8 12 22 3 11 14-7 5-15-6-4 18-14 11-7-6 2-14-19 3-14-8 2-9 13-4-7-17 4-16 7 0 4 18" fill={i%2?'#ff8b89':cream}/>
          <circle r="7" fill={gold}/>
        </g>)}
    </g>
  )
}

function Backdrop() {
  return (
    <g>
      <g className="far">
        <g className="clouds">
          <Cloud x={55} y={296} scale={1.4} /><Cloud x={840} y={247} scale={1.14} />
          <Cloud x={-302} y={412} scale={1.85} /><Cloud x={1270} y={341} scale={1.48} />
          <Cloud x={1943} y={252} scale={1.6} /><Cloud x={2406} y={381} scale={1.16} />
        </g>
        <path d="M-1100 528Q-415 212 354 452T1537 421T2562 471T4146 398V559H-1100Z" fill="#8bcce5" stroke="none"/>
        <g transform="translate(-250 123) scale(1.7)" opacity=".9"><Skyline /></g>
        <g transform="translate(600 412) scale(1.4)"><Wheel /></g>
        <g transform="translate(1600 241) scale(.9)"><Balloon /></g>
        <path d="M-1200 510Q40 463 620 502T1712 502T2700 492T4390 503V573H-1200Z" fill="#98d682" />
        <path d="M-1200 544Q40 502 620 538T1712 520T2700 536T4390 522V582H-1200Z" fill="#c6e990" strokeWidth="2.5"/>
        <g transform="translate(413 286) scale(.98)"><Tent x={340} color="#ff8465" /></g>
        {sequence(23).map(i => <Tree key={i} x={i*164-480} y={539} scale={1.02+i%4*.32}
          color={['#8fd395','#ffc563','#a7dd6d','#78c69a'][i%4]}/>)}
      </g>
      <Street />
    </g>
  )
}

function SkyShow() {
  return (
    <>
      <g className="sun-position">
        <g transform="translate(108 154) rotate(-8)"><Sun /></g>
      </g>
      <g className="stars">
        {sequence(29).map(i=><Sparkle key={i} x={(i*371)%1290-120} y={(i*137)%439} size={.31+i%4*.13} color={i%2?gold:cream}/>)}
        <path d="M146 47Q78 116 171 136A58 58 0 1 1 146 47" fill="#ffea91"/>
      </g>
      <g className="near">
        <g className="station at-booth" transform="translate(49 10) scale(.92)"><Poster /></g>
        <g className="station at-stop" transform="translate(1480 50)">
          <g transform="translate(-245 164) scale(1.38)"><Balloon /></g>
          <g transform="rotate(-6)">
            <path d="M-146 108Q-146 72-110 72H246Q281 72 281 108V175Q281 211 246 211H-110Q-146 211-146 175Z" fill={ink} />
            <rect x="-146" y="61" width="427" height="139" rx="33" fill="#ffebbc" strokeWidth="6"/>
            <rect x="-127" y="79" width="98" height="103" rx="20" fill="#2455ed" />
            <text x="-78" y="152" className="number-type" textAnchor="middle" fill={cream} stroke="none">02</text>
            <text x="12" y="123" className="sign-type" fill={ink} stroke="none">PRZYSTANEK</text>
            <text x="9" y="160" className="booth-type" fill={ink} stroke="none">Festiwal</text>
          </g>
          <Sparkle x={-146} y={10} color={gold} />
          <Sparkle x={309} y={178} />
        </g>
      </g>
      <Lights />
    </>
  )
}

type Props = { step: Stop; phase?: Phase; decision?: Decision; children?: ReactNode }

export function Panorama({ step, phase, decision, children }: Props) {
  const stage = useRef<HTMLDivElement>(null)
  const [ride, setRide] = useState(0)
  function tilt(e?: PointerEvent) {
    if (!stage.current || still()) return
    const node = stage.current
    const box = node.getBoundingClientRect()
    node.style.setProperty('--dx', (e ? (e.clientX - box.x) / box.width - .5 : 0) * 21 + 'px')
    node.style.setProperty('--dy', (e ? (e.clientY - box.y) / box.height - .5 : 0) * 12 + 'px')
  }
  return (
    <div className="world" ref={stage} style={{ '--stop': positions[step] } as CSSProperties}>
      <div className="sky" />
      <div className="art" onPointerMove={tilt} onPointerLeave={() => tilt()}>
        <svg className="landscape" viewBox="0 0 920 840" stroke={ink} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
          <defs>
            <linearGradient id="led" x2="0" y2="1">
              <stop stopColor="#38397f" />
              <stop offset="1" stopColor="#9752cc" />
            </linearGradient>
            <pattern id="dust" width="18" height="18" patternUnits="userSpaceOnUse">
              <circle r="1.7" fill="#d8824f" stroke="none" cx="4" cy="4" />
              <circle r="1.7" fill="#d8824f" stroke="none" cx="13" cy="13" />
            </pattern>
          </defs>
          <Backdrop />
          <g className="near">
            <g transform="translate(-272 125) scale(1.76)"><Wheel /></g>
            <g transform="translate(1428 112) scale(1.83)"><Wheel /></g>
            {[-185,813,1038,1887,2194,2816].map((x,i) => <Tree key={x} x={x} y={552} scale={2+i%3*.25} color={i%2?'#ffae63':'#b0e47d'}/>)}
            <g className="station at-show" transform="translate(1190 120) scale(1.82)"><Stage /></g>
          </g>
          <g className="tram-lane" key={ride}>
            <g transform="translate(0 582)"><Tram /></g>
          </g>
          <g className="near">
            <g className="station at-booth">
              <Kiosk phase={phase} decision={decision} />
              <g transform="translate(264 737) scale(1.13)"><g className="walk-in"><Fan /></g></g>
            </g>
            <g className="station at-stop"><Meeting /></g>
          </g>
          <g className="night-tint" stroke="none"><rect x="-2000" y="0" width="7000" height="1600" fill="#363783" /></g>
          <SkyShow />
          <g className="front">
            <Shrub x={-70} y={882} />
            <Shrub x={949} y={878} flip />
            <Shrub x={2090} y={856} />
            <Shrub x={3150} y={851} flip />
          </g>
        </svg>
        <button type="button" className="play-scene" aria-label="Wyślij tramwaj na trasę" data-play
          onClick={event => {
            const rect = event.currentTarget.getBoundingClientRect()
            burst(rect.x + rect.width * .5, rect.y + rect.height * .4, 25)
            setRide(value => value + 1)
          }} />
      </div>
      {children}
    </div>
  )
}
