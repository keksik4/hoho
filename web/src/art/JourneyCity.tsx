import { memo, useId } from 'react'
import type { ReactNode } from 'react'

const navy = '#315471'
const ivory = '#fffdf5'
const honey = '#ffc563'
const tiles = (n: number) => Array.from({ length: n }, (_, i) => i)

export const districtWidth = 1280
export const tileWidth = 132

export function Repeat({ id, children }: { id: string; children: ReactNode }) {
  return (
    <>
      <defs><g id={id}>{children}</g></defs>
      {[-2, -1, 0, 1, 2].map(n => <use key={n} href={`#${id}`} x={n * districtWidth} />)}
    </>
  )
}

function Cloud({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} fill="#fffdf8" opacity=".91">
      <path d="M-89 0Q-75-13-56-10Q-49-33-25-24Q-6-62 28-42Q44-34 47-18Q66-19 71-7Q89-9 96 0Z" />
      <path d="M-54 9h43m19 0h8M56 0h63" stroke="#fffdf8" strokeWidth="4" />
    </g>
  )
}

function HighRises() {
  return (
    <g stroke="#c1d9e3" strokeWidth="1.5">
      {tiles(20).map(i => {
        const height = 50 + (i * 43) % 70
        return (
          <g key={i} transform={`translate(${i * 64} ${177 - height})`}>
            <path d="M8 0v-7h34v7m-12-7v-15" fill="#c6dce4" />
            <rect width="68" height={height} rx="2" fill={i % 3 ? '#d2e6e9' : '#c1dbe4'} />
            <path d="M9 10h39m-39 9h39m-39 9h39m-39 9h39m-39 9h39" stroke="#eff7f0" strokeWidth="5" strokeDasharray={i%2 ? '6 5' : '14 7'} />
          </g>
        )
      })}
    </g>
  )
}

function House({ x, y, design }: { x: number; y: number; design: number }) {
  const cream = ['#fff8e4', '#fffdf6', '#edf5f4', '#ffedcd'][design]
  const tint = ['#eedcbc', '#d2e0e5', '#ccdbdf', '#f0d4b8'][design]
  const glass = design % 2 ? '#a9cad9' : '#abcbd5'
  const height = 183 - y
  const rows = Math.floor((height - 41) / 29)
  return (
    <g transform={`translate(${x} ${y})`} fill={cream} stroke="#8daebb" strokeWidth="1.6">
      <path d={`M0 0H107L124 11V${height}H0Z`} />
      <path d={`M103 0L124 11V${height}H103Z`} fill={tint} />
      {design === 1 ? (
        <path d="M-4 0 15-24H88L108 0ZM90-19l22 2 14 29-20-10" fill="#b5cfd7" />
      ) : (
        <>
          <path d="M10-4V-17H31V-4M81-14V-5" fill={tint} />
          <path d="M-4-5H104L124 5V11L103 2H-4Z" />
        </>
      )}
      <path className="j-frost" d={design === 1 ? 'M15-24H88' : 'M-2-6H104'}
        fill="none" stroke="#fff" strokeWidth="7" />
      <path d="M0 4H102" stroke={tint} strokeWidth="5" />
      <g fill={glass}>
        {tiles(rows).map(row => (
          <g key={row} transform={`translate(0 ${row * 29 + 11})`}>
            {tiles(4).map(n => <g key={n} transform={`translate(${n * 23 + 10})`}>
              <rect width="15" height="19" rx={design === 1 ? 6 : 1} />
              <path d="M1 7h13m-7-7v19M-2 20h19" stroke={ivory} strokeWidth="2" />
            </g>)}
            {design === 2 && <path d="M6 17H96V23H6Z" fill="#d2e0d9" />}
          </g>
        ))}
      </g>
      <g transform={`translate(0 ${height - 29})`}>
        <rect x="11" width="82" height="28" fill={glass} />
        <path d="M35 2v26M69 2v26" stroke={ivory} strokeWidth="4" />
        <path d="M9-3H95L99 6H5Z" fill={design % 2 ? '#8db6ce' : '#f5bd8d'} />
        <path d="M11 3h83" stroke={ivory} strokeWidth="6" strokeDasharray="9 10" strokeLinecap="butt" />
      </g>
    </g>
  )
}

function StreetFront() {
  return (
    <>
      <House x={8} y={65} design={1} />
      <House x={113} y={83} design={3} />
      <House x={254} y={42} design={2} />
      <House x={357} y={67} design={0} />
      <House x={462} y={54} design={1} />
      <House x={641} y={84} design={0} />
      <House x={746} y={57} design={2} />
      <House x={851} y={67} design={1} />
      <House x={1020} y={39} design={2} />
      <House x={1126} y={68} design={3} />
      <path d="M0 177H1280V186H0Z" fill="#b9d1da" />
      {tiles(4).map(i => (
        <g key={i} transform={`translate(${i * 320} 97)`} stroke="#7191a9" fill="none">
          <path d="M0 90V-14M-20 1H24" strokeWidth="4" />
          <path d="M0-12 22 1M0 1Q158 38 320 1M158 20V4" strokeWidth="2" />
        </g>
      ))}
    </>
  )
}

export function Tram({ festive = false }: { festive?: boolean }) {
  return (
    <g stroke={navy} strokeWidth="2.7">
      <path d="M-63-60 -34-81 -50-87H-87" fill="none" strokeWidth="4" />
      <rect x="-136" y="-62" width="238" height="8" rx="4" fill="#7a90aa" />
      {[-135, -88, -27, 38, 90, 133].map(x => <circle key={x} cx={x} cy="-5" r="7" fill="#3c5980" />)}
      <g className="j-carriage">
        <path d="M-157-16Q-164-20-156-41L-150-54Q-147-59-135-59H128Q152-59 156-37L158-17Q158-6 146-6H-139Q-156-6-157-16Z"
          fill={festive ? '#bf324b' : '#5a89dd'} />
        {festive && <path d="M-133-62H128" stroke="#f8fcff" strokeWidth="7" />}
        <path d="M-155-40H155L158-16H-157Z" fill={ivory} />
        <path d="M-157-23H157V-15H-157Z" fill={honey} />
        <path d="M-151-26Q-144-53-138-53H-123V-26ZM124-52Q149-55 149-26H124Z" fill="#426688" />
        {tiles(9).map(i => {
          const exit = i % 3 === 1
          return (
            <g key={i} transform={`translate(${i * 26 - 115} -50)`}>
              <rect width="22" height={exit ? 42 : 22} rx="3" fill={festive && !exit ? '#ffe19b' : '#7ba8cd'} />
              <path d="M3 16V4H16Z" fill="#c2e0ee" stroke="none" />
              {exit ? <path d="M11 0v41" /> : <path d="M4 20q1-5 5-6a4 4 0 1 1 5 0q5 1 5 6" fill={i % 2 ? '#456789' : '#698eae'} stroke="none" />}
            </g>
          )
        })}
        <path d="M-150-13h12" stroke={ivory} strokeWidth="5" />
        <path d="M139-12h6" stroke="#ef7465" strokeWidth="5" />
      </g>
    </g>
  )
}

export function Linden({ x, y = 225, scale = 1, warm = false }: { x: number; y?: number; scale?: number; warm?: boolean }) {
  const light = warm ? '#ffcf7e' : '#a1d9ae'
  const shade = warm ? '#efa35c' : '#5fb89c'
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} fill={light} stroke="#476e7a" strokeWidth="3.2">
      <ellipse cx="9" cy="0" rx="46" ry="5" stroke="none" fill="#6c8c91" opacity=".25" />
      <g className="j-leaves">
        <path d="M0-36Q-59-32-53-78Q-67-104-42-126Q-38-166-4-165Q28-170 37-139Q62-125 53-96Q73-59 35-43Q22-32 0-36Z" fill={shade}/>
        <path d="M-49-79Q-62-104-39-125Q-33-170 6-163Q43-155 27-118Q45-92 20-68Q16-57-4-54Q-34-47-49-79Z" stroke="none" />
        <path d="M-31-132q6-17 20-19M-43-103l4-7M17-96l7-9" fill="none" stroke={ivory} strokeOpacity=".73" strokeWidth="5" />
        <path className="j-frost" d="M-44-127Q-38-167-5-168Q31-172 40-138Q48-125 24-131Q15-141 4-135Q-6-127-18-135Q-34-119-44-127Z"
          fill="#f8fcff" stroke="#769db2" strokeWidth="2.6" />
      </g>
      <path d="M1-2V-114M0-77l-26-26M1-58l33-35M0-32l-31-32" fill="none" strokeWidth="6" />
      <path d="M-7 0H8" strokeWidth="6" />
    </g>
  )
}

function Lamp({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 223)`} stroke={navy} strokeWidth="3" fill="#416083">
      <path d="M-4 0H4L2-144H-2Z" />
      <path d="M-9 0H9V-7H6V-25H-6V-7H-9Z" />
      <path d="M0-121Q3-148 32-148" fill="none" strokeWidth="5" />
      <path d="M18-137q12 24 27 0Z" fill="#fff0a5" />
      <path d="M12-138Q29-159 49-138Z" />
      <circle cy="-146" r="5" fill="#7494b1"/>
      <path className="j-frost" d="M18-145q11-10 23 0" fill="none" stroke="#fff" strokeWidth="6" />
    </g>
  )
}

function Bench({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 237)`} stroke={navy} strokeWidth="3" fill="#e79464">
      <ellipse rx="74" ry="5" cy="1" stroke="none" fill="#52717c" opacity=".2" />
      {[-48,48].map(n => <path key={n} d={`M${n} 0v-46`} strokeWidth="6" />)}
      <rect x="-65" y="-48" width="130" height="12" rx="4" />
      <rect x="-65" y="-34" width="130" height="11" rx="3" />
      <path d="M-64-18H64L71-13V-9H-70V-12Z" />
      <path d="M-58-43h29m34 0h26m8 0h7M-30-29h29" stroke="#ffc18f" />
      <path className="j-frost" d="M-62-49H56M-62-18h43m9 0H53" stroke="#fff" strokeWidth="6" />
    </g>
  )
}

function Bike({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 235)`} stroke={navy} strokeWidth="3.5" fill="none">
      <circle cx="-31" cy="-19" r="19" />
      <circle cx="31" cy="-19" r="19" />
      <path d="M-31-19H1L19-44H-11L-31-19M-17-55 1-19M13-60 31-19" stroke="#3567bf" strokeWidth="5"/>
      <path d="M-24-56h16M6-60h14q9 0 5 8" strokeWidth="5"/>
      <circle cy="-19" r="5" fill={ivory} />
    </g>
  )
}

function Shrubs() {
  return (
    <g stroke="#447c7a" strokeWidth="2.5">
      <path d="M-130 16Q-127-11-97-5Q-78-47-43-32Q-35-65-5-53Q13-65 25-41Q59-49 64-14Q95-29 102-1Q128-6 146 16Z" fill="#7dc7ae" />
      <path d="M-108 18Q-90-12-65-3Q-46-27-23-15Q4-47 20-17Q46-25 55 0Q95-11 110 18Z" fill="#aed99d" />
      <path d="M-76-17l6-3m18-1 7 3M-23-37l7-6M41-25l8 6M-6-13l9-5" stroke="#e2efaf" strokeWidth="5" />
      <path className="j-frost" d="M-100-4Q-78-47-45-32Q-35-66-5-54Q14-67 26-41Q59-49 64-14Q89-32 104 0Q52-14 40-4Q11-23-26-11Q-68-26-100-4Z"
        fill="#f7fcff" stroke="#98bdd0" />
    </g>
  )
}

function Promenade() {
  return (
    <>
      <g transform="translate(40 210) scale(.71)"><Shrubs /></g>
      <g transform="translate(682 208) scale(1.3 .68)"><Shrubs /></g>
      <Linden x={50} scale={1.16} />
      <Linden x={261} scale={.74} warm />
      <Lamp x={374} />
      <Bike x={402} />
      <Linden x={550} scale={1.08} />
      <Bench x={640} />
      <Linden x={743} scale={.88} />
      <Lamp x={939} />
      <Linden x={1005} scale={1.08} warm />
      <Linden x={1112} scale={.78} />
      <Bench x={1190} />
    </>
  )
}

function Planters() {
  return (
    <>
      {[113,399,911,1150].map((x,i) => (
        <g key={x} transform={`translate(${x} 346) scale(${i%2 ? 1 : .77} 1)`}>
          <Shrubs />
          {[-46,-12,28].map((n,j) => <g className="j-bloom" key={n} transform={`translate(${n} ${j === 1 ? -48 : -32})`} fill={j%2 ? '#fc8966' : ivory}>
            <path d="M0-4Q-7-11-10-4Q-14 3-5 4Q-4 14 3 10Q9 10 8 4Q18 1 10-6Q5-9 0-4Z"/>
            <circle r="3" fill="#eabd49" />
          </g>)}
        </g>
      ))}
    </>
  )
}

// All districts tile horizontally. The 320-unit high art can crop at both
// edges without scaling the walker when panels open or the viewport changes.
export const JourneyCity = memo(function JourneyCity() {
  const uid = useId()
  const paving = uid + 'paving'
  return (
    <>
      <g className="j-weather">
        <circle cx="-244" cy="48" r="40" fill="#fff4be" />
        <circle cx="-244" cy="48" r="28" fill="#ffdb7d" />
        <g className="j-clouds">
          {[-1342, -920, -583, -155, 181, 561, 912, 1300].map((x,i) =>
            <Cloud key={x} x={x} y={i%2 ? 43 : 65} scale={.57 + i%3 * .23} />)}
        </g>
        <g className="j-flock" stroke="#6086a2" strokeWidth="2.5" fill="none">
          <path d="M-12 0Q-3-1 0 6Q6-2 13 0M21-9q6 0 9 5 5-6 10-5M-26-10q4 0 6 3 2-4 6-4" />
        </g>
      </g>
      <g data-layer="horizon">
        <Repeat id={uid + 'skyline'}><g transform="translate(0 34) scale(1 .81)"><HighRises /></g></Repeat>
      </g>
      <g data-layer="facades" opacity=".71">
        <Repeat id={uid + 'houses'}><g transform="translate(0 32) scale(1 .825)"><StreetFront /></g></Repeat>
      </g>
      <path d="M-1800 181H1800V226H-1800Z" fill="#a5becb" />
      <path d="M-1800 198H1800M-1800 203H1800" stroke="#6b8da6" strokeWidth="2" />
      <g transform="translate(0 198)">
        <g className="j-tram"><Tram /></g>
      </g>
      <path d="M-1800 204H1800V229H-1800Z" fill="#baddab" />
      <path d="M-1800 221H1800V330H-1800Z" fill="#fff1d9" />
      <g className="j-frost">
        <path d="M-1800 204H1800V229H-1800Z" fill="#c6dce5" />
        <path d="M-1800 219H1800V330H-1800Z" fill="#e1eff8" />
      </g>
      <path d="M-1800 225H1800" stroke="#fffaf0" strokeWidth="8" />
      <defs>
        <pattern id={paving} width={tileWidth} height="110" patternUnits="userSpaceOnUse" y="221">
          <path d="M0 0H132M0 30H132M0 72H132M51 0l-3 30M112 30l-5 42M44 72l-5 38" stroke="var(--j-paving, #b3cde0)" opacity=".76" strokeWidth="1.7" fill="none" />
          <path d="M7 67h38m7 0h5M64 24h21" stroke="#fffdf3" strokeWidth="4" />
        </pattern>
      </defs>
      <g data-layer="tiles">
        <rect x="-1700" y="221" width="3400" height="110" fill={`url(#${paving})`} />
      </g>
      <path d="M-1800 303H1800" stroke="#ffdea6" strokeWidth="10" />
      <path d="M-1800 303H1800" stroke="#e3b97f" strokeWidth="4" strokeDasharray="3 7" />
      <path className="j-frost" d="M-1800 306H1800" stroke="#f8fcff" strokeWidth="18" />
      <g data-layer="park" opacity=".88">
        <Repeat id={uid + 'park'}><Promenade /></Repeat>
      </g>
      <g data-layer="front"><Repeat id={uid + 'front'}><Planters /></Repeat></g>
    </>
  )
})
