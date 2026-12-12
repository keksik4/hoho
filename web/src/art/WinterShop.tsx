import { useId } from 'react'
import { ObjectArt } from './Objects.tsx'

const ink = '#233b59'
const fir = '#236169'
const gold = '#ffc75e'
const red = '#e45d4d'
const ivory = '#fff9e6'

function WindowHeadphones({ black }: { black: boolean }) {
  const edge = black ? '#181d27' : ink
  return (
    <g transform="rotate(-9)" fill="none" stroke={edge}>
      <path d="M-39 16V-6C-39-62 38-62 38-6V14" strokeWidth="13" />
      <path d="M-39 16V-6C-39-62 38-62 38-6V14" stroke={black ? '#606775' : '#4879be'} strokeWidth="7" />
      <path d="M-35-20Q-24-45 0-44Q24-44 34-20" strokeWidth="18" />
      <path d="M-35-20Q-24-45 0-44Q24-44 34-20" stroke={black ? '#363d49' : '#386aa9'} strokeWidth="12" />
      <path d="M-32-26Q-20-42-10-42m7-2h6" stroke={black ? '#828898' : '#98c3f4'} strokeWidth="3" />
      {[-1, 1].map(side => <g key={side} transform={`translate(${side * 34} 17) rotate(${side * 16})`}>
        <rect x="-7" y="-25" width="14" height="21" rx="4" fill={black ? '#4d5361' : '#86b3dd'} />
        <rect x="-17" y="-15" width="35" height="45" rx="15" fill={black ? '#303643' : '#305581'} />
        <rect x={side < 0 ? 2 : -19} y="-16" width="15" height="47" rx="7" fill={black ? edge : '#213e66'} />
        <path d={`M${side * 10} -8v20`} stroke={black ? '#626a7b' : '#78b8ed'} strokeWidth="4" />
      </g>)}
    </g>
  )
}

function Wreath() {
  return (
    <g transform="translate(178 138)">
      <path d="M0-19V-48" stroke={red} strokeWidth="4" />
      <circle r="19" fill="none" stroke="#183d4b" strokeWidth="15" />
      <circle r="19" fill="none" stroke="#318070" strokeWidth="11" strokeDasharray="1 9" />
      <circle r="19" fill="none" stroke="#ffcb64" strokeWidth="5" strokeDasharray=".1 19.8" />
      <path d="M0-20Q-17-33-15-17Q-14-10 0-19Q18-8 15-23Q13-30 0-20Z" fill={red} strokeWidth="2" />
    </g>
  )
}

export function WinterShop({ product, black }: { product?: string; black: boolean }) {
  const glass = useId()
  const jbl = black || /jbl[- ]?tune/i.test(product ?? '')
  const headphones = jbl || !product || /s[łl]uchaw|headphones|sony-wh|wh-ch720|wh-1000/i.test(product)
  return (
    <g stroke={ink} strokeWidth="3.5">
      <defs>
        <radialGradient id={glass} cx=".5" cy=".57" r=".72">
          <stop stopColor="#fffbe0" /><stop offset=".66" stopColor="#ffdc97" /><stop offset="1" stopColor="#d79268" />
        </radialGradient>
      </defs>
      <ellipse cx="93" cy="240" rx="177" ry="12" stroke="none" fill="#7f9bbb" opacity=".36" />
      <path d="M-44 58H222L246 79V228L222 239H-44Z" fill="#295363" />
      <path d="M-44 58H222V239H-44Z" fill={fir} />
      <path d="M-37 86H131V216H-37Z" fill="#f3b55e" />
      <rect x="-30" y="88" width="154" height="122" rx="4" fill={`url(#${glass})`} />
      <path d="M30 90H66L113 206H-24Z" fill="#fffadc" opacity=".58" stroke="none" />
      <path d="M-24 139 18 98H-2L-24 121ZM78 204 117 163V142L57 204Z" fill="#fffef3" opacity=".56" stroke="none" />
      <path d="M-42 211H135V223H-42Z" fill="#f0bc73" />
      <ellipse cx="47" cy="200" rx="59" ry="7" fill="#b77955" opacity=".62" stroke="none" />
      <path d="M-3 193H98L101 201H-6Z" fill="#eaa766" />
      <path d="M-2 194h95" stroke={ivory} strokeWidth="4" />
      <g transform="translate(47 144)">
        {headphones ? <g className="wj-headphones" data-color={jbl ? 'black' : 'blue'}><WindowHeadphones black={jbl} /></g>
          : <svg x="-55" y="-53" width="110" height="101" overflow="visible"><ObjectArt type="buy" product={product} /></svg>}
      </g>
      <path className="wj-glass" d="M-18 126V106M-18 138v3M112 175v19" stroke="#fff9dd" strokeWidth="5" />
      <rect x="141" y="83" width="71" height="156" fill="#417e80" />
      <path d="M149 93H204V194H149Z" fill="#9dc7d4" />
      <path d="M151 147 202 98V118L151 168Z" fill="#e9f4f3" stroke="none" />
      <path d="M150 204H203V229H150Z" fill={fir} />
      <path d="M153 167v19" stroke={gold} strokeWidth="6" />
      <Wreath />
      <path d="M-55 54H240L249 82H-54Z" fill="#235163" />
      <path d="M-54 76H244" stroke="#accbd3" />
      <rect x="-55" y="38" width="298" height="29" rx="6" fill={fir} />
      <path d="M-40 54H55M131 54H227" stroke="#83b3ad" strokeWidth="5" />
      <path d="M-57 46Q-64 28-36 32Q-16 20 17 30Q46 18 93 29Q139 19 151 29Q190 15 215 29Q250 23 247 47H230V56Q226 61 222 55V47H-19V53Q-24 59-28 53V46Z" fill="#f7fcff" />
      <path d="M-42 72Q24 96 92 72Q162 96 228 72" fill="none" strokeWidth="2.6" />
      {[0, 1].map(side => (
        <g key={side} transform={`translate(${side * 136} 0)`}>
          {[0, 1, 2, 3, 4, 5].map(i => (
            <circle className="wj-light" key={i} style={{ animationDelay: -i * .68 + 's' }}
              cx={-34 + i * 23} cy={87 - (i - 2.5) ** 2 * 1.35} r="4.3" fill={gold} strokeWidth="1.8" />
          ))}
        </g>
      ))}
      <g transform="translate(94 49)">
        <circle r="30" fill="#1e465c" />
        <circle r="25" fill="none" stroke={gold} strokeWidth="2" />
        {headphones ? <>
          <path d="M-12 6V-1A12 12 0 0 1 12-1V6" fill="none" stroke={gold} strokeWidth="5" />
          <path d="M-12 4v7M12 4v7" stroke={gold} strokeWidth="10" />
        </> : <path d="M-12-5H12L14 12H-14ZM-6-5V-9A6 6 0 0 1 6-9V-5" fill="none" stroke={gold} strokeWidth="4" />}
      </g>
      <path d="M-67 240Q-57 222-31 228Q-13 218-1 230Q16 225 33 240M181 242Q204 228 218 233Q242 214 270 239" fill="#edf6ff" stroke="none" />
    </g>
  )
}

export function WinterInquiry({ found }: { found: boolean }) {
  return (
    <g transform="translate(69 -227)" stroke={ink} strokeWidth="3.5">
      <g className="j-reaction">
        <path d="M-20 23 -26 39 -8 32A34 34 0 1 0-20 23Z" fill={ivory} />
        {found ? (
          <g transform="rotate(8)">
            <rect x="-13" y="-21" width="28" height="39" rx="4" fill="#aad6ff" />
            <path d="M-6-12H8M-6-4H8M-6 4H1" strokeWidth="3" />
          </g>
        ) : (
          <g className="wj-coupon">
            <path d="M-24-17H21V-9Q13-5 21 0V8H-24V0Q-16-5-24-9Z" fill={gold} strokeWidth="2.6" />
            <path d="M-12 2 -2-11" />
            <circle cx="-13" cy="-10" r="2" fill={ink} strokeWidth="1.5" />
            <circle cx="-1" cy="1" r="2" fill={ink} strokeWidth="1.5" />
            <path d="M-17 14H12" strokeDasharray="1 4 2 5" />
          </g>
        )}
        {!found && <g className="wj-lens">
          <circle cx="-4" cy="-4" r="13" fill="#bfe7ff" fillOpacity=".75" strokeWidth="5" />
          <path d="M5 6l11 10" strokeWidth="7" />
          <path d="M-10-4q0-5 5-6" fill="none" stroke={ivory} />
        </g>}
      </g>
    </g>
  )
}

// Mounted only for the server's PURCHASED decision.
export function WinterGift() {
  return (
    <g className="j-parcel" transform="translate(-32 -55)" stroke={ink} strokeWidth="3">
      <path d="M-5 11Q-8-13 5 0L6 10" fill="none" />
      <rect x="-22" y="12" width="44" height="34" rx="4" fill="#ebad44" />
      <rect x="-25" y="9" width="50" height="11" rx="3" fill={gold} />
      <path d="M-5 10H5V46H-5ZM-2 8Q-4-7-15-3T-2 8M2 8Q6-8 15-3T2 8" fill={red} strokeWidth="2.5" />
    </g>
  )
}
