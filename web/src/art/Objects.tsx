import { Sparkle } from './Sky.tsx'
import type { Stop } from '../logic.ts'

const ink = '#132647'
const gold = '#ffdb46'
const cream = '#fff9e8'
const blue = '#3965ee'
const shade = '#213990'

// Each object uses a 240 × 220 coordinate system so it can also sit on a shelf.
function Headphones() {
  return (
    <g transform="rotate(13 120 110)">
      <path d="M37 134V103C37-10 203-10 203 103V134" fill="none" strokeWidth="23"/>
      <path d="M37 134V103C37-10 203-10 203 103V134" fill="none" strokeWidth="14" stroke={blue}/>
      <path d="M41 73C64-4 177-4 199 73" fill="none" strokeWidth="35"/>
      <path d="M41 73C64-4 177-4 199 73" fill="none" strokeWidth="26" stroke="#4776fa"/>
      <path d="M44 56Q61 19 109 11M121 11h7" fill="none" stroke="#c7edff" strokeWidth="5.6"/>
      <path d="M24 96V77L56 80L55 99ZM183 83L213 77L214 94L185 99Z" fill="#bde2fe"/>
      {[0, 1].map(side => (
        <g key={side} transform={side ? 'translate(239 0) scale(-1 1)' : ''}>
          <g transform="rotate(-16 50 150)">
            <rect x="14" y="106" width="72" height="89" rx="34" fill={shade}/>
            <rect x="19" y="107" width="64" height="78" rx="29" fill="#6897ff" stroke="none"/>
            <rect x="19" y="120" width="54" height="65" rx="27" fill={blue}/>
            <path d="M55 114Q23 106 23 146" stroke="#bce6ff" strokeWidth="5.8" fill="none"/>
            <rect x="55" y="97" width="42" height="106" rx="20" fill="#27315a"/>
            <rect x="67" y="99" width="29" height="102" rx="15" fill="#3c507c"/>
            <path d="M76 111L76 174" fill="none" stroke="#778cb5" strokeWidth="5.2"/>
            <path d="M40 135l-8 20h8l-1 13 13-21H41l8-12Z" fill={gold} strokeWidth="2.7"/>
          </g>
        </g>
      ))}
    </g>
  )
}

function Speaker() {
  return (
    <g transform="rotate(10 119 110)">
      <path d="M140 47Q211-41 212 85" fill="none" strokeWidth="18"/>
      <path d="M140 47Q211-41 212 85" fill="none" stroke="#f9994e" strokeWidth="10"/>
      <rect x="45" y="23" width="146" height="180" rx="43" fill={shade}/>
      <rect x="46" y="23" width="135" height="172" rx="38" fill={blue}/>
      <circle cx="113" cy="122" r="52" fill={ink}/>
      <circle cx="113" cy="122" r="42" fill="#4f78e6"/>
      <circle cx="113" cy="122" r="26" fill="#212f5d"/>
      <path d="M68 71Q68 41 96 41H131" stroke="#aaddff" strokeWidth="6" fill="none"/>
      <path d="M91 56h12m20 0h12m-6-6v12" stroke={cream} strokeWidth="5" />
      <path d="M102 142v-38l26-8v32" fill="none" stroke={gold} strokeWidth="6"/>
      <ellipse cx="96" cy="140" rx="9" ry="7" fill={gold} stroke="none"/>
      <ellipse cx="122" cy="126" rx="9" ry="7" fill={gold} stroke="none"/>
    </g>
  )
}

function Reader() {
  return (
    <g transform="rotate(10 120 110)">
      <rect x="48" y="14" width="145" height="194" rx="17" fill="#27315a"/>
      <rect x="44" y="9" width="145" height="194" rx="17" fill={blue}/>
      <rect x="55" y="22" width="122" height="154" rx="8" fill={cream}/>
      <path d="M72 106h88M72 119h84M72 132h72M72 145h85M72 157h47M108 189h16" strokeWidth="5.3"/>
      <path d="M70 45Q96 33 115 56Q133 33 161 45V85Q137 73 115 93Q92 72 70 85Z" fill={gold}/>
      <path d="M115 56V93M83 56l16 4m34-1l12-3" strokeWidth="3.3"/>
    </g>
  )
}

function Backpack() {
  return (
    <g transform="rotate(10 120 110)">
      <path d="M100 37Q120-12 147 36M64 89Q21 60 33 169M162 78Q235 36 202 174" fill="none" strokeWidth="14"/>
      <path d="M47 148V92Q47 27 123 26Q192 27 192 94V178Q192 205 149 205H86Q47 205 47 170Z" fill={blue}/>
      <rect x="28" y="124" width="26" height="62" rx="11" fill={shade}/>
      <rect x="175" y="128" width="32" height="61" rx="11" fill={shade}/>
      <path d="M59 97Q61 43 112 43" stroke="#afddff" fill="none" strokeWidth="8"/>
      <rect x="63" y="114" width="109" height="79" rx="21" fill={gold}/>
      <path d="M66 138h101M141 138v17M74 95h68" strokeWidth="6"/>
      <path d="M105 67l14-12 15 12-15 13Z" fill={gold}/>
      <rect x="84" y="156" width="35" height="18" rx="3" fill={cream} strokeWidth="3.2"/>
    </g>
  )
}

function Lamp() {
  return (
    <g transform="translate(6 0)">
      <path d="M69 188l40-77L63 41l73-7" fill="none" strokeWidth="20"/>
      <path d="M69 188l40-77L63 41l73-7" fill="none" stroke={blue} strokeWidth="11"/>
      <circle cx="108" cy="111" r="14" fill={gold}/>
      <circle cx="65" cy="42" r="14" fill={gold}/>
      <g transform="translate(135 40) rotate(-35)">
        <circle cy="79" r="25" fill={gold}/>
        <path d="M-21 0Q0-21 21 0L42 49L52 55V66H-52V55L-42 49Z" fill={blue}/>
        <path d="M-13 12l-9 24" stroke={cream} strokeWidth="7"/>
        <path d="M0 115v19m36-35l13 12m-85-12l-13 12" stroke="#ff9724" strokeWidth="7"/>
      </g>
      <rect x="14" y="180" width="120" height="24" rx="12" fill={blue}/>
    </g>
  )
}

export function Gift() {
  return (
    <g transform="rotate(-11 119 115)">
      <rect x="18" y="69" width="204" height="132" rx="19" fill="#c3432d" />
      <rect x="18" y="60" width="204" height="132" rx="19" fill="#ff7351" />
      <path d="M30 90V81Q30 71 42 71H80" fill="none" stroke="#ffbd98" strokeWidth="6"/>
      <path d="M18 97H222V125H18Z" fill={gold}/>
      <path d="M86 60H118V192H86Z" fill={gold}/>
      <path d="M95 68V181" stroke="#fff4b1" strokeWidth="4"/>
      <g className="ribbon">
        <path d="M100 103Q36 65 34 107Q30 152 98 118M105 102Q155 61 165 102Q177 137 107 116" fill="#fcb12e"/>
        <path d="M101 110Q11 132 35 82Q56 43 101 110ZM104 110Q189 125 165 75Q141 42 104 110Z" fill={gold}/>
        <path d="M88 118L54 153L77 149L83 164L104 123L130 162L134 145L153 148L112 113" fill={gold} />
        <path d="M58 91Q78 91 91 109M146 83Q126 86 110 107" fill="none" stroke="#bd6023" strokeWidth="3.5"/>
        <rect x="88" y="94" width="30" height="31" rx="10" fill={gold} />
      </g>
      <path d="M166 168H201" stroke={cream} strokeWidth="6"/>
      <path d="M189 151H201" stroke={cream} strokeWidth="6"/>
    </g>
  )
}

export function TicketArt() {
  return (
    <g transform="rotate(-23 120 110)">
      <path d="M22 64H218V94Q189 119 218 143V172H22V143Q52 118 22 94Z" fill="#9353ce"/>
      <path d="M21 51H217V82Q187 105 217 130V159H21V130Q51 105 21 82Z" fill="#cba8fb"/>
      <path d="M169 53V157" strokeDasharray="7 9" />
      <path d="M44 65H148M44 145H128" stroke="#ffffff98" strokeWidth="6"/>
      <path d="M91 69L104 91L132 96L111 114L115 138L91 126L68 138L71 112L52 95L80 90Z" fill={gold}/>
      <path d="M185 75V132M193 75V88M193 124V134" strokeWidth="3.3"/>
      <g transform="translate(-10 -8) rotate(21 178 148)">
        <path d="M142 113Q167 111 182 97Q195 109 221 113V144Q219 178 182 194Q146 180 142 144Z" fill="#67dda7"/>
        <path d="M162 145L177 160L203 131" stroke={ink} strokeWidth="10" fill="none" />
      </g>
    </g>
  )
}

const products: Record<string, () => React.JSX.Element> = {
  headphones: Headphones, backpack: Backpack, speaker: Speaker, reader: Reader, lamp: Lamp,
}

export function ObjectArt({ type, product = 'headphones' }: { type: Stop; product?: string }) {
  const Drawing = type === 'verify' ? TicketArt : type === 'transfer' ? Gift : (products[product] ?? Headphones)
  return (
    <svg viewBox="0 0 240 220" className="object-art" fill="none" stroke={ink} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g className="object-float"><Drawing /></g>
      <Sparkle x={27} y={45} size={.59} color={gold} />
      <Sparkle x={211} y={32} size={.88} color={cream} />
      <Sparkle x={193} y={17} size={.34} color={gold} />
    </svg>
  )
}
