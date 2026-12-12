import { memo, useId } from 'react'
import { Repeat, tileWidth } from './JourneyCity.tsx'
import { Garland } from './WinterSquare.tsx'

const snow = '#fffefa'
const pine = '#32594b'
const wine = '#733b42'
const gold = '#ffcc66'

function House({ n }: { n: number }) {
  const x = n * 128
  const h = 68 + (n * 17) % 39
  const green = n % 3 !== 2
  return <g transform={`translate(${x} 187)`} strokeWidth="2" stroke="#99776b">
    <g transform={`translate(0 ${-h})`}>
      <path d="M75-19V-38H87V-14" fill="#ad6b58" />
      <path d="M73-38H89" stroke={snow} strokeWidth="6" />
      <rect width="119" height={h} rx="3" fill={green ? '#f6e2c6' : '#f7beac'} />
      <path d="M-5 0 15-26H99L124 0Z" fill={green ? '#7da895' : '#b15654'} />
      <path d="M-6-2H125M15-27H99" stroke={snow} strokeWidth="6" />
      <path d="M35-6V-19L48-29 61-19V-6Z" fill="#f3ceb6" />
      <path d="M31-18 48-31 65-18" fill="none" stroke={snow} strokeWidth="4" />
      <circle cx="48" cy="-16" r="5" fill="#fff2b7" />
      {[10,36,64,91].map(i => <g key={i} transform={`translate(${i} 11)`}>
        <rect width="17" height="22" rx="5" fill="#ffd47c" />
        <path d="M8 1V21M1 9H16" stroke="#fff4d7" />
        <path d="M-2 23H19" stroke={snow} strokeWidth="5" />
      </g>)}
    </g>
    <path d="M12 0V-29H42V0M50 0V-30H68V0M77 0V-29H107V0" fill="#ffdd9e" />
    <path d="M5-29H114" stroke={green ? '#58866d' : '#bc4851'} strokeWidth="10" />
    <path d="M5-35H114" stroke={snow} strokeWidth="5" />
  </g>
}

function Fir({ x, scale = 1 }: { x: number; scale?: number }) {
  return <g transform={`translate(${x} 222) scale(${scale})`} stroke={pine} strokeWidth="3.1">
    <ellipse rx="55" ry="5" fill="#b9cbbf" stroke="none" />
    <path d="M-5-42H5V0H-5Z" fill="#95604a" />
    {[0,1,2].map(n => <g key={n} transform={`translate(0 ${-14 - n * 45}) scale(${1 - n * .17})`}>
      <path d="M0-108Q23-50 61-8Q65-1 48 0Q29 3 19-2Q-8 9-28 0Q-69 6-60-8Q-28-45 0-108Z" fill="#2b795a" />
      <path d="M0-107Q22-62 45-36Q59-22 35-25Q16-18 5-28Q-12-16-29-24Q-49-16-46-31Q-15-69 0-107Z" fill={snow} />
      <path d="M-40-8Q-1-2 37-21" fill="none" stroke="#fff2ac" strokeWidth="5" strokeDasharray=".1 16" />
      <circle cx={n === 1 ? 18 : -20} cy="-17" r="6.8" fill="#d84f42" strokeWidth="2" />
      <circle cx={n === 1 ? -23 : 23} cy="-10" r="5.1" fill={gold} strokeWidth="2" />
    </g>)}
    <path d="M-30 2Q-13-14-1-7Q13-13 28 2" stroke="none" fill={snow} />
  </g>
}

function Lamp({ x, glow }: { x: number; glow: string }) {
  return <g transform={`translate(${x} 226)`} stroke={pine} strokeWidth="3.5">
    <path d="M-5-11H6M0-129V-5" strokeWidth="8" />
    <path d="M-8 0V-19H8V0Z" fill="#458062" />
    <path d="M-17-156H17L11-126H-11Z" fill={gold} />
    <path d="M-21-156Q-6-165 0-175Q10-161 21-156Z" fill="#29604f" />
    <path d="M-19-159Q-7-166 0-175Q10-163 18-158" stroke={snow} strokeWidth="5" fill="none" />
    <circle cy="-142" r="39" fill={`url(#${glow})`} stroke="none" />
    <path d="M0-109Q-21-130-19-109Q-18-94 0-109Q20-95 19-110Q18-126 0-109ZM-8-104 -15-87M6-104 12-90"
      fill="#d83e47" stroke={wine} strokeWidth="3" />
  </g>
}

function Trolley() {
  return <g transform="translate(0 201)" stroke={wine} strokeWidth="2.6">
    <g className="j-tram">
      {[-125,-61,62,124].map(x => <circle key={x} cx={x} cy="-6" r="7" fill={pine} />)}
      <g className="j-carriage">
        <path d="M-75-58 -36-78 -57-87H-84" fill="none" />
        <rect x="-148" y="-58" width="296" height="51" rx="13" fill="#bc2944" />
        <path d="M-146-22H146" stroke="#ffdfa1" strokeWidth="8" />
        <path d="M-135-59H135" stroke={snow} strokeWidth="7" />
        {Array.from({ length: 11 }, (_, i) => <g key={i} transform={`translate(${i * 25 - 135} -49)`}>
          <rect rx="4" width="20" height={i % 4 === 1 ? 41 : 23} fill={i % 4 === 1 ? '#cce0cf' : '#ffe698'} />
          {i % 4 === 1 ? <path d="M10 1V40" /> :
            <path d="M2 21Q3 16 8 15A4 4 0 1 1 12 15Q17 16 18 21" fill={pine} stroke="none" />}
        </g>)}
        <path d="M-144-16h7" stroke={snow} strokeWidth="5" />
      </g>
    </g>
  </g>
}

// This square uses the same camera, repeat lengths and ground line as the city walk.
export const VenueTown = memo(function VenueTown() {
  const id = useId()
  const glow = id + 'light'
  return <>
    <defs>
      <radialGradient id={glow}>
        <stop stopColor="#fffcc6" /><stop offset="1" stopColor="#ffd964" stopOpacity="0" />
      </radialGradient>
      <pattern id={id + 'ice'} width={tileWidth} height="110" patternUnits="userSpaceOnUse" y="221">
        <path d="M8 11H47m28 7h15m-23 45h32M3 88h13m71 11h30" stroke="#cfdcd2" strokeWidth="3" />
        <path d="M12 32h32m44-11h14m-39 67h15" stroke={snow} strokeWidth="6" />
      </pattern>
    </defs>
    <g data-layer="horizon">
      <Repeat id={id + 'roofs'}>
        <path d="M0 128Q206-52 465 104Q706-13 920 111Q1141 62 1280 128V212H0Z" fill="#b7cfc0" />
        <path d="M0 129Q205-56 468 104M520 82Q692 2 886 94M981 98Q1187 72 1280 130" fill="none" stroke="#fff9ef" strokeWidth="13" />
      </Repeat>
    </g>
    <g data-layer="facades" opacity=".8">
      <Repeat id={id + 'houses'}>{Array.from({ length: 10 }, (_, n) => <House key={n} n={n} />)}</Repeat>
    </g>
    <path d="M-1670 184H1670V320H-1670Z" fill="#ecf1e8" />
    <path d="M-1670 201H1670M-1670 207H1670" stroke="#bcaba2" strokeWidth="3" />
    <Trolley />
    <path d="M-1670 216H1670" stroke="#a9bcae" strokeWidth="11" />
    <path d="M-1670 212H1670" stroke={snow} strokeWidth="7" />
    <g data-layer="tiles">
      <rect x="-1750" y="221" width="3500" height="110" fill={`url(#${id}ice)`} />
    </g>
    <g data-layer="park">
      <Repeat id={id + 'evergreens'}>
        <Fir x={15} scale={.72} /><Lamp x={79} glow={glow} />
        <Fir x={239} scale={.77} /><Fir x={315} scale={1.04} />
        <Lamp x={395} glow={glow} /><Fir x={888} scale={1.02} /><Fir x={965} scale={.74} />
        <Lamp x={1053} glow={glow} /><Fir x={1166} scale={.96} />
      </Repeat>
    </g>
    <defs><g id={id + 'festoon'}><Garland /></g></defs>
    {Array.from({ length: 12 }, (_, i) => <use key={i} href={`#${id}festoon`} x={260 * (i - 5.5)} y="-6" />)}
    <g data-layer="front">
      <Repeat id={id + 'flurries'}>
        {[40,380,774,1110].map(x => <g key={x} transform={`translate(${x} 310)`}>
          <path d="M-138 10Q-91-9-67 3Q-23-21 0-5Q41-21 68-3Q80-16 139 10" fill={snow} />
          <path d="M-54 9Q-25-3-7 4" stroke="#d6e5dc" strokeWidth="4" fill="none" />
        </g>)}
      </Repeat>
    </g>
  </>
})
