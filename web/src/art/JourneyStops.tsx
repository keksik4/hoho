import { useId } from 'react'
import { ObjectArt } from './Objects.tsx'
import { Walker } from './JourneyWalker.tsx'
import type { Account, Mode } from '../logic.ts'

const ink = '#253d5f'
const blue = '#396ee8'
const cream = '#fffdf1'
const honey = '#ffcb52'
const coral = '#f47959'
const count = (n: number) => Array.from({ length: n }, (_, i) => i)

function Awning({ x, y, color, size }: { x: number; y: number; color: string; size: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {count(size).map(i => (
        <path key={i} transform={`translate(${i * 25} 0)`} fill={i%2 ? cream : color}
          d="M0 0H25V19C25 37 0 37 0 19Z" />
      ))}
      <path d={`M0 0h${size * 25}`} strokeWidth="5" />
    </g>
  )
}

function Plant({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 1)`} fill="#63c19f" strokeWidth="3">
      <path d="M-5-26Q-37-84-5-88Q20-81 4-25Z" />
      <path d="M-4-25Q-50-45-36-61Q-20-72-4-25ZM-3-18Q8-76 28-68Q46-55-3-18" fill="#93d791" />
      <path d="M-4-31V-70M11-39l10-17M-12-36l-15-16" fill="none" stroke="#347364" strokeWidth="2.7" />
      <path d="M-20-31H18L13 0H-15Z" fill={coral} />
      <rect x="-24" y="-35" width="46" height="9" rx="3" fill="#ffb775" />
    </g>
  )
}

function TechShop({ product }: { product?: string }) {
  const gradient = useId()
  return (
    <g transform="translate(121 237)" stroke={ink} strokeWidth="3.5">
      <defs>
        <linearGradient id={gradient} x2="0" y2="1">
          <stop stopColor="#92d7ef" /><stop offset="1" stopColor="#ecfff5" />
        </linearGradient>
      </defs>
      <ellipse cx="9" cy="3" rx="180" ry="10" stroke="none" fill="#637783" opacity=".23" />
      <path d="M-139-175H141L165-157V-6L141 0H-139Z" fill="#638fcd" />
      <rect x="-139" y="-179" width="280" height="179" fill={cream} />
      <rect x="-126" y="-155" width="163" height="136" rx="7" fill={`url(#${gradient})`} />
      <path d="M-121-73 -37-151H-9L-121-45ZM-12-26 31-73V-47L10-26Z" fill="#fffdf3" opacity=".57" stroke="none"/>
      <path d="M-116-107v19m0 9v5" stroke={cream} strokeWidth="5" />
      <rect x="49" y="-157" width="78" height="157" rx="4" fill="#4a71bc" />
      <path d="M58-139H118V-39H58Z" fill="#93d0e6" />
      <path d="M61-118h40L61-76ZM113-107 65-48H83L113-84Z" stroke="none" fill="#e1faf5" opacity=".78" />
      <path d="M68-83v23" stroke={cream} strokeWidth="5" />
      <rect x="71" y="-116" width="35" height="15" rx="4" fill={honey} transform="rotate(-7 89 -109)" strokeWidth="2" />
      <path d="M-129-28H39V-16H-129Z" fill={blue} />
      <ellipse cx="-45" cy="-37" rx="62" ry="8" fill={honey} />
      <ellipse cx="-45" cy="-39" rx="47" ry="4" stroke="none" fill="#c08239" opacity=".7" />
      <g transform="translate(-45 -89)">
        <g key={product} className="j-item">
          <svg x="-55" y="-51" width="110" height="101" overflow="visible">
            <ObjectArt type="buy" product={product} />
          </svg>
        </g>
        <g className="j-scanner">
          <path d="M-66 0H66" stroke="#3467e7" strokeWidth="5" />
          <path d="M-66 0H66" stroke="#e9fdff" strokeWidth="2" />
        </g>
      </g>
      <Awning x={-150} y={-170} color={blue} size={12} />
      <rect x="-150" y="-196" width="300" height="26" rx="6" fill={blue} />
      <path d="M-131-183h85m92 0h85" stroke="#98c3ff" strokeWidth="6"/>
      <circle cy="-184" r="26" fill={honey} />
      <path d="M-5-201H9L2-188H12L-7-166L-3-182H-14Z" fill={cream} strokeWidth="3" />
      <Plant x={146} />
    </g>
  )
}

function Festival() {
  const glow = useId()
  return (
    <g transform="translate(123 236)" stroke={ink} strokeWidth="3.5">
      <defs>
        <linearGradient id={glow} x2="0" y2="1">
          <stop stopColor="#394780" /><stop offset="1" stopColor="var(--j-stage)" />
        </linearGradient>
      </defs>
      <ellipse cy="2" rx="190" ry="11" fill="#445978" stroke="none" opacity=".27"/>
      <path d="M-166-3V-142Q0-243 166-142V-3Z" fill="#638fc1" />
      <path d="M-148-15V-136Q0-213 148-136V-15Z" fill={`url(#${glow})`} />
      <path d="M-167-146Q0-246 167-146V-128Q0-224-167-128Z" fill={honey} />
      {count(17).map(i => (
        <circle className="j-bulb" style={{animationDelay: -i*.19+'s'}} key={i} cx={(i-8)*18} cy={-185+(i-8)**2*.56} r="3.3" fill={cream} strokeWidth="1.8" />
      ))}
      {[-1,1].map(side => <g key={side} transform={`scale(${side} 1)`}>
        <path d="M143-142V-205" />
        <path d="M143-204Q156-213 174-206T205-204L192-191 200-177Q185-172 171-180T143-177Z" fill={side < 0 ? coral : blue} />
        <circle cx="143" cy="-205" r="4" fill={cream} />
        {count(4).map(n => <path key={n} d={`M148 ${-130+n*30}l18 15-18 15`} fill="#b9dbe8" strokeWidth="2" />)}
        <path className="j-beam" d="M85-140H95L27-22H-48Z" fill="#73e8ec" stroke="none" opacity=".68" />
        <path className="j-beam j-other" d="M65-143H74L130-22H71Z" fill="#ffe997" stroke="none" opacity=".68" />
        <rect x="80" y="-146" width="20" height="10" rx="2" fill={cream} transform="rotate(19 88 -143)" />
        <rect x="57" y="-153" width="20" height="10" rx="2" fill={honey} transform="rotate(-13 68 -143)" />
        <rect x="111" y="-88" width="36" height="72" rx="3" fill="#314563" />
        {[-67,-37].map(y => <g key={y}><circle cx="129" cy={y} r="12" fill="#7697dc"/><circle cx="129" cy={y} r="5" fill="#243751"/></g>)}
      </g>)}
      <g className="j-marquee" transform="rotate(-6)">
        <text y="-97" textAnchor="middle" fill={cream} textLength="182" lengthAdjust="spacingAndGlyphs">SUMMER</text>
        <text y="-55" textAnchor="middle" fill={honey} textLength="194" lengthAdjust="spacingAndGlyphs">FESTIVAL</text>
      </g>
      <rect x="-173" y="-19" width="346" height="15" rx="3" fill="#3c5077" />
      <g strokeWidth="2.2">
        {count(23).map(i => (
          <g key={i} transform={`translate(${(i-11)*14} ${i%2*4-3})`}>
            <g className="j-fan" style={{animationDelay: -i*.18+'s'}}>
              {i%3===0 && <path d="M-4-4l-8-20M5-5l6-15" strokeWidth="4" />}
              <circle cy="-14" r="7" fill={ink} />
              <path d="M-10 3Q-9-10 0-10T10 3Z" fill={[blue,cream,coral,honey,'#7c84db'][i%5]} />
            </g>
          </g>
        ))}
      </g>
      <g transform="translate(-146 12)" className="j-barrier">
        <path d="M-15 0V-45M50 0V-45" strokeWidth="6" />
        <rect x="-25" y="-52" width="86" height="22" rx="4" fill={cream}/>
        <path d="M-11-48l-8 14M12-48 4-34M34-48l-8 14M55-48l-8 14" stroke={coral} strokeWidth="10" strokeLinecap="butt" />
      </g>
    </g>
  )
}

function PostOffice({ sender }: { sender: Account }) {
  return (
    <>
      <g transform="translate(150 228)" stroke={ink} strokeWidth="3.5">
        <ellipse cy="4" rx="159" ry="10" fill="#4b677e" opacity=".28" stroke="none" />
        <path d="M-107-166H116L139-144V0H-107Z" fill="#d3915c"/>
        <rect x="-107" y="-156" width="223" height="156" fill={cream}/>
        <path d="M-93-137H104V-64H-93Z" fill="#8bcce5"/>
        <path d="M-42-67 29-134H68L-2-67ZM33-67 96-126V-94L67-67Z" fill="#d8f6f7" stroke="none"/>
        <path d="M4-125v59" strokeWidth="6"/>
        <rect x="-106" y="-72" width="224" height="71" fill="#f3b84e" />
        <path d="M-106-66H118V-57H-106Z" fill={coral}/>
        <rect x="34" y="-92" width="36" height="26" fill="#ce8f62" />
        <rect x="75" y="-107" width="29" height="41" fill="#efb87c" />
        <path d="M48-90v8m39-20v9" stroke={cream} strokeWidth="6"/>
        <rect x="-119" y="-150" width="244" height="24" rx="7" fill={coral}/>
        <Awning x={-121} y={-156} color={coral} size={10} />
        <path d="M-118-156V-169L-85-185H88L126-169V-156Z" fill={honey}/>
        <circle cy="-170" r="33" fill="#fff5c8" />
        <g transform="translate(0 -170) rotate(-8)">
          <rect x="-21" y="-14" width="42" height="28" rx="4" fill={cream}/>
          <path d="M-19-11 0 3 19-11" fill="#ffd471" />
        </g>
        <g transform="translate(88 16)">
          <rect x="-9" y="-54" width="18" height="54" fill={blue}/>
          <path d="M-28-29V-72Q-28-96-3-96T25-72V-29Z" fill={coral} />
          <path d="M-28-65H25M-12-75H11" strokeWidth="6" />
          <rect x="-13" y="-57" width="25" height="15" rx="2" fill={cream} strokeWidth="2.5"/>
          <path d="M-11-56 0-49 10-56" fill="none" strokeWidth="2"/>
        </g>
      </g>
      <g transform="translate(93 272) scale(-.91 .91)">
        <Walker person={sender === 'max' ? 'ola' : 'max'} partner />
      </g>
    </>
  )
}

type StopProps = {
  destination: Mode | 'idle'
  sender: Account
  product?: string
}

export function JourneyStops({ destination, sender, product }: StopProps) {
  switch (destination) {
    case 'buy': return <TechShop product={product} />
    case 'verify': return <Festival />
    case 'transfer': return <PostOffice sender={sender} />
    default: return null
  }
}
