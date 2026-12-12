import { Cloud, Sun } from './Sky.tsx'
import { Skyline, Tree } from './Festival.tsx'
import { Fan } from './People.tsx'
import { ObjectArt } from './Objects.tsx'

const cream = '#fff9e8'
const ink = '#12264a'
const gold = '#ffdb46'
const coral = '#ff7054'

export function Tram() {
  return (
    <g strokeWidth="4">
      <ellipse rx="293" ry="12" cx="-10" cy="4" fill="#27304c" stroke="none" opacity=".25"/>
      <path d="M-104-136l-46-27 53-32h63m-88 0h60" strokeWidth="6" fill="none" />
      <rect x="-187" y="-147" width="141" height="25" rx="9" fill="#43558d"/>
      {[-230,-146,160,232].map(x=><g key={x}><circle cx={x} cy="-15" r="19" fill={ink}/><circle cx={x} cy="-15" r="10" fill="#94b7da"/></g>)}
      <g className="suspension">
        <path d="M-283-124Q-279-136-251-136H216Q247-136 259-117Q292-59 278-30Q269-13 244-13H-254Q-290-17-290-61Z" fill="#3661d8"/>
        <path d="M-281-120Q-274-131-248-131H217Q235-131 247-120" fill="none" stroke="#aaddff" strokeWidth="6"/>
        <path d="M-286-99H265L276-71H-288Z" fill={cream}/>
        <path d="M-288-65H280V-43H-288Z" fill={gold} />
        {[-248,-183,-118,-53,12,77,142].map((x,i) => (
          <g key={x}>
            <rect x={x-28} y="-112" rx="7" width="55" height={i===2||i===5?95:54} fill="#34517b"/>
            <path d={`M${x-23}-102l4-5h40l-44 42Z`} fill="#93bce0" opacity=".57" stroke="none" />
            {i===2||i===5 ? <path d={`M${x}-112v95`} /> : (
              <g transform={`translate(${x} -61)`}>
                <circle cy="-16" r="12" fill={['#ffc092','#b47052','#ffd5a1'][i%3]} strokeWidth="3" />
                <path d="M-12-17Q-14-36 1-31T12-21L6-23Q2-17-12-17" fill={ink} strokeWidth="2"/>
                <path d="M-16 0Q-16-11-3-11H5Q16-9 16 0Z" fill={i%2?coral:cream} strokeWidth="3"/>
              </g>
            )}
          </g>
        ))}
        <path d="M188-107Q188-113 194-113H250Q266-82 273-59H196Q188-59 188-67Z" fill="#253a64" />
        <path d="M196-106h43l-40 38" fill="#a9c5e1" opacity=".66" stroke="none" />
        <path d="M186-44H280L271-31H187Z" fill={cream} />
        <rect x="-20" y="-134" width="127" height="20" rx="5" fill={ink} strokeWidth="2" />
        <text x="43" y="-119" fill={gold} fontSize="13" textAnchor="middle" fontWeight="900" stroke="none">01 SUMMER</text>
        <circle cx="248" cy="-38" r="8" fill={gold}/>
        <circle cx="-262" cy="-38" r="8" fill={coral}/>
      </g>
    </g>
  )
}

function Shrub() {
  return (
    <g strokeWidth="5">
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

export function Foliage() {
  return (
    <g className="foreground">
      <g transform="translate(-8 601) scale(.52)"><Shrub /></g>
      <g transform="translate(946 610) scale(-.65 .65)"><Shrub /></g>
    </g>
  )
}

export function Walkway({ night = false }: { night?: boolean }) {
  return (
    <g stroke={night ? '#644575' : '#c98762'} strokeWidth="3">
      <path d="M-30 409H960V630H-30Z" fill={night ? '#ac81c9' : '#ffcc98'} />
      <path d="M-30 410H960V426H-30Z" fill={night ? '#f3bbcc' : cream} />
      <path d="M-30 474H960M-30 543H960" opacity=".55" />
      {Array.from({ length: 10 }, (_, i) => <path key={i} d={`M${i * 110 - 34} 425l${(i - 4.5) * 21} 188`} opacity=".55" />)}
      <path d="M38 451h23m82-3h9m244 106h59m24 0h19m342-48h76" stroke={cream} strokeWidth="8" opacity=".63" />
    </g>
  )
}

function Bench() {
  return (
    <g transform="translate(465 476)">
      <ellipse cx="0" cy="3" rx="191" ry="15" stroke="none" fill="#22294a" opacity=".23"/>
      {[-1, 1].map(side => <g key={side} transform={`scale(${side} 1)`} fill="#525792">
        <rect x="121" y="-141" width="17" height="141" rx="5" />
        <path d="M128-44H145L156 0H142Z" />
      </g>)}
      <rect x="-174" y="-131" width="348" height="32" rx="7" fill="#fb725f" />
      <rect x="-174" y="-95" width="348" height="32" rx="7" fill="#fb725f" />
      <path d="M-164-53H164L184-37H-184Z" fill="#ffe2a8" />
      <rect x="-184" y="-38" width="368" height="16" rx="5" fill="#ff9850" />
      <path d="M-164-118h26m47 0H76M86-82h63" stroke="#ffaf7c" strokeWidth="7" />
    </g>
  )
}

function Plane() {
  return (
    <g strokeWidth="3.6">
      <path d="M-38-15 45-6 -25 28 -12 7Z" fill={cream} />
      <path d="M-12 7 45-6 -10-3 -38-15" fill="#a2c2ff" />
      <path d="M-10-3 -13 14 2 6" fill="#6c8fe1" />
    </g>
  )
}

type MeetingProps = { sent: boolean; reverse: boolean; play: number }

export function Meeting({ sent, reverse, play }: MeetingProps) {
  return (
    <>
      <g className="distance">
        <g transform="translate(753 101) rotate(7) scale(.86)"><Sun /></g>
        <g className="clouds">
          <Cloud x={104} y={121} scale={1.28} /><Cloud x={902} y={161} scale={1.16} />
        </g>
        <g transform="translate(0 83)" opacity=".74"><Skyline /></g>
        <path d="M-60 271Q185 251 395 310Q715 226 972 262V428H-60Z" fill="#64c29e" />
        <path d="M-60 317Q77 261 489 349Q766 267 975 336V436H-60Z" fill="#bbe279" />
        <Tree x={35} y={409} scale={2.2} />
        <Tree x={863} y={413} scale={1.99} color="#ffad6e" />
        <Tree x={95} y={418} scale={1.38} color="#ffac68" />
        <Tree x={933} y={415} scale={2.57} />
      </g>
      <Walkway />
      <Bench />
      <g transform={reverse ? 'translate(930 0) scale(-1 1)' : undefined}>
        <path d="M313 281C332 103 588 103 617 281" strokeWidth="8" strokeDasharray="4 20"
          stroke={ink} fill="none" className="transfer-route" />
        <path d="M586 261l31 20 13-34" strokeWidth="9" fill="none"/>
        <g transform="translate(465 35)" key={play}>
          <g className="paper-plane"><Plane /></g>
        </g>
      </g>
      <g transform="translate(194 525) scale(1.3)"><g className="arrive-fan"><Fan phone /></g></g>
      <g transform="translate(736 525) scale(-1.3 1.3)"><g className="arrive-fan"><Fan ola phone /></g></g>
      <g transform="translate(465 145)">
        <g className="gift-flight" data-delivered={sent} data-reverse={reverse}>
          <g key={play} className="gift-pop">
            <svg x="-112" y="-102" width="224" height="205" overflow="visible">
              <ObjectArt type="transfer" />
            </svg>
          </g>
        </g>
      </g>
      <Foliage />
    </>
  )
}
