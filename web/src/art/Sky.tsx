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
