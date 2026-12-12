/* Tiny, two-colour screen prints on the merchant cards. The mark and amount
   stay real text above the artwork in every card size. */
const gold = '#ffcb5c'
const snow = '#fff9e9'
const spruce = '#145b46'

function Pine({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`} strokeLinejoin="round">
    <path d="M-2 0V-12H2V0" fill="#723629" />
    <path d="M0-51L-10-33H-6L-14-20H-8L-18-6H18L8-20H14L6-33H10Z" fill={spruce} />
    <path d="M-7-37L0-51L8-37L-1-40ZM-13-20L-8-28L-4-25L1-27L5-23L11-25L14-20L5-21L-2-19L-7-22Z" fill={snow} />
    <circle cx="-4" cy="-14" r="2" fill={gold} /><circle cy="-33" r="2" fill="#ef664f" />
    <circle cx="7" cy="-11" r="2" fill="#e65547" />
  </g>
}

function HeadphoneOrnament() {
  return <g className="card-swing">
    <path d="M99 2V54" stroke={gold} strokeWidth="1.5" />
    <path d="M98 46C75 30 88 23 98 46C118 25 120 40 98 46Z" fill="none" stroke="#eb3647" strokeWidth="4" />
    <rect x="94" y="46" width="10" height="9" rx="1" fill={gold} />
    <circle cx="99" cy="82" r="30" fill="#e43945" stroke="#ffb787" strokeWidth="2" />
    <path d="M117 60A29 29 0 0 1 77 101Q119 114 117 60" fill="#a81a36" />
    <path d="M80 76Q82 65 93 61" stroke={snow} strokeWidth="3" fill="none" strokeLinecap="round" />
    <g transform="rotate(-16 99 82)" stroke="#531c24" strokeWidth="2">
      <path d="M82 86V80A17 17 0 0 1 116 80V86H111V80A12 12 0 0 0 87 80V86Z" fill={gold} />
      <rect x="79" y="82" width="13" height="17" rx="6" fill={gold} />
      <rect x="106" y="82" width="13" height="17" rx="6" fill={gold} />
      <rect x="87" y="80" width="6" height="21" rx="3" fill={snow} />
      <rect x="105" y="80" width="6" height="21" rx="3" fill={snow} />
    </g>
  </g>
}

function StoryHouse() {
  return <g>
    <circle cx="96" cy="69" r="32" fill="#fff3c6" />
    <g className="card-smoke" stroke="#fff9ee" strokeWidth="5" strokeLinecap="round" fill="none">
      <path d="M105 64Q100 56 107 52T108 42" />
    </g>
    <path d="M65 118V85L88 64L113 85V117Z" fill="#cb4741" stroke="#722333" strokeWidth="2" />
    <path d="M102 78V61H110V80" fill="#ad3836" stroke="#722333" strokeWidth="2" />
    <path d="M59 86L88 61L120 86" fill="none" stroke="#722333" strokeWidth="9" strokeLinejoin="round" />
    <path d="M59 83L88 58L120 83M101 61H111" fill="none" stroke={snow} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M74 114V94Q81 85 88 94V114" fill="#742131" />
    <rect className="card-window" x="95" y="91" width="12" height="14" rx="1.5" fill="#ffe080" stroke="#742131" strokeWidth="2" />
    <path d="M101 92V105M95 98H106" stroke="#b53b34" strokeWidth="1.4" />
    <circle cx="88" cy="80" r="5" fill="#fff1a7" stroke="#722333" strokeWidth="2" />
    <Pine x={123} y={115} scale={1.16} />
    <Pine x={54} y={118} scale={.65} />
  </g>
}

export function CardPrint({ music }: { music: boolean }) {
  return <svg className="card-print" viewBox="0 0 140 140" aria-hidden="true" focusable="false">
    {[[69,22,4],[119,18,3],[59,56,4],[20,107,2],[125,46,5],[45,79,2],[129,98,2]].map(([x,y,r], index) =>
      <path key={index} fill={index % 2 && music ? gold : snow}
        transform={`translate(${x} ${y}) scale(${r})`} d="M0-1.6Q0 0 1.2 0Q0 0 0 1.6Q0 0-1.2 0Q0 0 0-1.6" />)}
    {music ? <HeadphoneOrnament /> : <StoryHouse />}
    <path d="M25 145Q42 124 78 114Q115 107 141 116V144Z" fill={snow} />
    <path d="M65 141Q90 126 116 123Q139 122 149 124V141Z" fill={music ? '#d2e8de' : '#f5cb91'} />
    <Pine x={music ? 113 : 88} y={140} scale={.64} />
    <Pine x={music ? 131 : 73} y={143} scale={.48} />
  </svg>
}
