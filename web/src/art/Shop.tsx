import { useId } from 'react'
import { Fan } from './People.tsx'
import { ObjectArt } from './Objects.tsx'
import { Cloud, Sparkle, Sun } from './Sky.tsx'
import { Skyline, Tree } from './Festival.tsx'
import { Walkway } from './Street.tsx'

const cream = '#fff9e8'
const blue = '#3965ee'
const gold = '#ffdb46'

function Awning() {
  return (
    <g className="awning">
      <path d="M253 18H878L922 74H209Z" fill="#4182fa" />
      {Array.from({ length: 11 }, (_, i) => {
        const x = 209 + i * 64.8
        return (
          <g key={i}>
            <path d={`M${253 + i * 56.8} 18h56.8L${x + 64.8} 74H${x}Z`} fill={i % 2 ? '#f5f3d9' : '#496eef'} />
            <path d={`M${x} 74h64.8v10a32.4 27 0 0 1-64.8 0Z`} fill={i % 2 ? cream : blue} />
          </g>
        )
      })}
      <rect x="239" y="-25" width="651" height="51" rx="14" fill="#3556b8" />
      <path d="M265 12h70M350 12h16M717 12h143" stroke="#719fff" strokeWidth="7" />
    </g>
  )
}

function ShopShelf() {
  return (
    <g transform="translate(776 147)" strokeWidth="3.5">
      <rect x="-20" y="0" width="105" height="222" rx="7" fill="#528fd0" />
      <rect x="-12" y="8" width="88" height="204" rx="4" fill="#295184" />
      <g transform="translate(32 58)">
        <path d="M-21-26v-7q0-10 10-10h22q10 0 10 10v7" strokeWidth="5" fill="none" />
        <rect x="-32" y="-26" width="64" height="56" rx="12" fill="#ff9678" />
        <path d="M-22-15h44" stroke={cream} strokeWidth="7" />
        <circle cy="7" r="15" fill="#4a5994" />
        <circle cy="7" r="7" fill="#b3d5ff" />
      </g>
      <rect x="-28" y="89" width="121" height="13" rx="5" fill={cream} />
      <g transform="translate(31 171)">
        <rect x="-34" y="-43" width="68" height="66" rx="6" fill={gold} />
        <rect x="-25" y="-35" width="50" height="34" rx="4" fill="#6196d8" />
        <path d="M-16-13l18-14M-23 11h20" stroke={cream} strokeWidth="5" />
        <circle cx="18" cy="12" r="5" fill="#f06442" />
      </g>
      <rect x="-28" y="193" width="121" height="13" rx="5" fill={cream} />
    </g>
  )
}

function Planter() {
  return (
    <g transform="translate(841 482)" fill="#55c594" strokeWidth="5">
      <ellipse cx="0" cy="3" rx="70" ry="12" fill="#1e3b80" opacity=".31" stroke="none" />
      <g className="leaves">
        <path d="M-12-72Q-66-158 0-206Q64-139 12-73ZM-10-60Q-64-73-73-147Q0-145-10-60Z" />
        <path d="M2-62Q-4-143 68-168Q77-80 2-62Z" fill="#abe46c" />
        <path d="M-5-61Q-41-106-78-84Q-50-47-5-61ZM3-58Q31-117 67-108Q58-60 3-58Z" fill="#55c594" />
        <path d="M-1-52V-165M18-101l22-30M-36-102l-8-12" fill="none" stroke="#297f68" />
      </g>
      <path d="M-55-62H55L39 0H-39Z" fill="#ff785b" />
      <rect x="-63" y="-77" width="126" height="24" rx="9" fill="#ffb16b" />
      <path d="M-37-42l5 22" stroke={cream} strokeWidth="7" />
    </g>
  )
}

export function Shop({ product, play }: { product?: string; play: number }) {
  const light = useId()
  return (
    <>
      <defs>
        <linearGradient id={light} x2="0" y2="1">
          <stop stopColor="var(--display-light)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--display-light)" stopOpacity=".78" />
        </linearGradient>
      </defs>
      <g className="distance">
        <g transform="translate(111 86) rotate(-8) scale(.8)"><Sun /></g>
        <g className="clouds"><Cloud x={10} y={191} scale={1.35} /></g>
        <g transform="translate(0 154)"><Skyline /></g>
        <Tree x={51} y={424} scale={1.95} />
        <Tree x={226} y={424} scale={1.8} color="#ffac68" />
      </g>
      <Walkway />
      <path d="M244-32H893V422H244Z" fill="#3c62be" />
      <rect x="260" y="36" width="616" height="365" rx="16" fill="#8bdff1" />
      <path d="M268 111H840L513 394H268ZM672 391L870 199V283L763 391Z" fill="#cbf4f4" stroke="none" />
      <path d="M286 358L514 123M551 124L304 380" stroke="#fff9" strokeWidth="11" />
      <path d="M279 141V331M278 351v10" stroke={cream} strokeWidth="9" />
      <rect x="231" y="373" width="675" height="25" rx="9" fill={cream} />
      <ShopShelf />
      <Awning />
      <g transform="translate(529 395)">
        <ellipse rx="254" ry="27" cy="97" fill="#27304c" opacity=".2" stroke="none" />
        <path d="M-207 0H207V73Q207 105 0 105Q-207 105-207 73Z" fill="#2751bb" />
        <path d="M-179 20H178L135 96Q-36 109-173 93Z" fill="#3f79f4" stroke="none" />
        <path d="M-191 42Q-136 58-67 57M67 57Q147 56 191 42" stroke="#bce8ff" strokeWidth="9" fill="none" />
        <ellipse rx="213" ry="31" cy="7" fill="#ffa031" />
        <ellipse rx="213" ry="31" cy="-3" fill={gold} />
        <ellipse rx="181" ry="20" cy="-3" fill="#fff5c3" strokeWidth="3" />
        <ellipse className="display-shadow" rx="106" ry="12" fill="#935b5b" opacity=".35" stroke="none"/>
      </g>
      <g transform="translate(529 249)">
        <path d="M-173 138H173L205-123H-205Z" fill={`url(#${light})`} stroke="none" />
        <g className="display-item" key={product + '-' + play}>
          <svg x="-133" y="-122" width="266" height="244" overflow="visible">
            <ObjectArt type="buy" product={product} />
          </svg>
        </g>
        <g className="scan-item">
          <path d="M-141 0H141" stroke="#2555e6" strokeWidth="12" opacity=".74" />
          <path d="M-141 0H141" stroke={cream} strokeWidth="5" />
        </g>
        <Sparkle x={-151} y={47} size={.74} />
        <Sparkle x={163} y={23} size={1.06} color={gold} />
        <Sparkle x={179} y={-7} size={.46} />
      </g>
      <g transform="translate(171 525) scale(1.37)"><g className="arrive-fan"><Fan /></g></g>
      <g className="foreground"><Planter /></g>
    </>
  )
}
