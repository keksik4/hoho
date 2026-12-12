const ink = '#12264a'
const gold = '#ffdb46'
const cream = '#fffdf0'
const count = (n: number) => Array.from({length:n}, (_,i)=>i)

export function Cloud({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} stroke="#579bce" strokeWidth="3" fill={cream}>
      <path d="M-126 0Q-111-21-85-19Q-68-49-33-36C-20-88 60-80 65-23Q98-41 116-1Z"/>
      <path d="M-82-18q19-7 32 0m75 5q16-10 26-11M-90 12h83m20 0h41m11 0h6" fill="none" stroke="#92cae9"/>
    </g>
  )
}

export function Sun() {
  return (
    <g className="sunny" strokeWidth="4.5">
      <g className="rays" stroke="#f59a31" strokeWidth="7">
        {count(16).map(i => <path key={i} d={i%2 ? 'M0-71v-11' : 'M0-72v-22'} transform={`rotate(${i*22.5})`} />)}
      </g>
      <circle r="57" fill="#ffb337"/>
      <path d="M-53 2Q-47-51 1-55Q46-54 52-14Q45 44-7 47Q-42 45-53 2" fill={gold} stroke="none"/>
      <path d="M-34-30q9-12 26-14" stroke={cream} strokeWidth="6" fill="none" />
      <g transform="rotate(-8)">
        <path d="M-46-13H-7Q-5 12-28 11Q-41 10-46-13ZM7-13H46Q41 9 27 11Q5 11 7-13Z" fill={ink} />
        <path d="M-9-9H8M-10 22q10 10 20-1" fill="none"/>
        <path d="M-34 0l7-7m50 7 7-7" stroke={cream}/>
      </g>
    </g>
  )
}

export function Sparkle({ x, y, size = 1, color = cream }: {x: number; y: number; size?: number; color?: string}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`} fill={color}>
      <path className="shine" d="M0-24Q3-4 18 0Q4 4 0 24Q-3 5-18 0Q-2-3 0-24Z" />
    </g>
  )
}

export function Poster() {
  return (
    <g className="poster">
      <g transform="translate(460 183) rotate(-8) skewX(-7)">
        <path d="M-213-60l-29-44 14 2 4-24 34 48m373 129 44 12-15 17 10 19-44-22" strokeWidth="5" fill="#ff784f" />
        <path d="M206-76l59-28-28 33 31-4-60 54 18-34-34 8ZM-215 46l-32 48 32-13-8 38 60-68-42 13 29-34Z" fill={gold} strokeWidth="5" />
        <g className="lettering" textAnchor="middle" strokeLinejoin="round">
          <text y="11" x="2" className="side" textLength="440" lengthAdjust="spacingAndGlyphs">ENCORE</text>
          <text y="-3" className="title-front" fill={cream} textLength="440" lengthAdjust="spacingAndGlyphs">ENCORE</text>
          <text y="103" x="3" className="side" textLength="392" lengthAdjust="spacingAndGlyphs">GUARD</text>
          <text y="89" className="title-front" fill={gold} textLength="392" lengthAdjust="spacingAndGlyphs">GUARD</text>
        </g>
        <path d="M-141 117Q-17 101 150 113Q60 111-100 132Z" fill="#ff694b" strokeWidth="4"/>
      </g>
      <Sparkle x={281} y={87} size={.81} color={gold} />
      <Sparkle x={684} y={234} size={.8} />
      <Sparkle x={717} y={217} size={.47} color={gold} />
      <g transform="translate(727 133) rotate(13)" fill="#ff754e" strokeWidth="4">
        <path d="M0 50V0L50-14V33C50 54 16 53 24 33Q28 24 41 25V3L9 12V48Q8 62-8 62Q-24 59-15 47Q-8 41 0 43Z"/>
      </g>
    </g>
  )
}

export function Balloon() {
  return (
    <g className="balloon" strokeWidth="4">
      <path d="M-17 37l10 23H8l8-23" fill="none" />
      <path d="M-19 38Q-61-20-34-49Q0-84 34-49Q61-20 19 38Z" fill="#ff704f"/>
      <path d="M-10 38Q-42-34-2-64Q37-34 10 38Z" fill="#fff7cc"/>
      <path d="M-14 54h28l-3 17h-22Z" fill="#ed9042"/>
      <path d="M-20 36h40v8h-40Z" fill="#4879f6"/>
    </g>
  )
}

export function Lights() {
  return (
    <g strokeWidth="3.5">
      <path d="M206 3Q460 58 714 3" fill="none" />
      {[-1,1].map(side=>(
        <g key={side} transform={`translate(${side<0?-5:920} 40) scale(${side<0?1:-1} 1)`}>
          <path d="M-520-20Q-350-27-211-37Q0 45 211-37" fill="none"/>
          <circle cx="211" cy="-37" r="6" fill={ink}/>
          {count(7).map(i => {
            const x = (i-3)*45
            const y = 4-.00092*x*x
            return (
              <g transform={`translate(${x} ${y}) rotate(${(i%3-1)*12})`} key={i}>
                <path d="M0 0v18" />
                <rect x="-7" y="12" width="14" height="9" rx="2" fill={ink} />
                <path className="lamp" d="M-6 21q-12 21 6 22 17-2 6-22Z" fill={i%2?gold:cream} style={{animationDelay:-i*.4+'s'}}/>
              </g>
            )
          })}
        </g>
      ))}
    </g>
  )
}
