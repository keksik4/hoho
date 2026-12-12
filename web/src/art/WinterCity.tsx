import { memo, useId } from 'react'
import { Repeat, tileWidth, Tram } from './JourneyCity.tsx'
import { Garland } from './WinterSquare.tsx'
import './Winter.css'

const snow = '#fbfdff'
const indigo = '#465d80'
const light = '#ffe4a0'

function Townhouse({ x, y, warm, day }: { x: number; y: number; warm: boolean; day: boolean }) {
  const tint = day ? (warm ? '#ffcab0' : '#c1e3d8') : (warm ? '#e4bbbb' : '#bac9e0')
  const h = 188 - y
  return (
    <g transform={`translate(${x} ${y})`} stroke={day ? '#516c80' : '#7584a6'} strokeWidth="1.7" fill={tint}>
      <path d={`M0 0H120V${h}H0Z`} />
      <path d={`M95 0H120V${h}H95Z`} fill={day ? '#9ebec5' : '#93a6c4'} />
      <path d="M-5 0 7-25H105L124 0Z" fill={day ? '#728ea1' : '#7282aa'} />
      <path d="M69-24V-40H80V-24" />
      <path d="M67-40H82M7-23H104M-3 0H96" stroke={snow} strokeWidth="6" />
      <path d="M28-6v-12l10-8 9 8v12Z" fill={light} />
      <path d="M26-18l12-10 12 10" fill="none" stroke={snow} strokeWidth="4" />
      {Array.from({ length: Math.floor(h / 29) }, (_, row) => (
        <g transform={`translate(11 ${row * 29 + 10})`} key={row}>
          {[0, 1, 2, 3].map(i => (
            <g key={i} transform={`translate(${i * 28})`}>
              <rect width="15" height="19" rx="3" fill={(i + row + x) % 3 ? day ? '#ffce78' : '#8a9cbc' : light} />
              <path d="M0 7h15M7 0v19M-2 20H17" stroke={snow} strokeWidth="2" opacity=".8" />
            </g>
          ))}
        </g>
      ))}
    </g>
  )
}

function Pine({ x, scale, lit = false }: { x: number; scale: number; lit?: boolean }) {
  return (
    <g transform={`translate(${x} 223) scale(${scale})`} stroke="#405c77" strokeWidth="3" fill="#3c7280">
      <ellipse cy="1" rx="46" ry="5" stroke="none" fill="#718eb0" opacity=".35" />
      <path d="M-5-40H5V0H-5Z" fill="#7c6670" />
      {[0, 1, 2].map(n => (
        <g key={n} transform={`translate(0 ${-19 - n * 45}) scale(${1 - n * .166})`}>
          <path d="M0-97Q24-38 57-8Q65 6 25-2Q12 11 0-1Q-19 6-29-3Q-69 2-54-12Q-28-33 0-97Z" />
          <path d="M0-98Q22-47 41-29Q50-15 24-23L3-34Q-13-19-34-21Q-51-20-39-33Q-18-56 0-98Z" fill="#eaf4ff" />
          <path d="M-24-36l14-17" stroke={snow} strokeWidth="6" />
          {lit && <>
            <path d="M-35-9Q-3-7 32-19" fill="none" stroke="#264e65" strokeWidth="2" />
            <path d="M-34-9Q-3-7 32-19" stroke="#ffda76" strokeWidth="7" strokeDasharray=".2 20" fill="none" />
          </>}
        </g>
      ))}
      <path d="M-24 0Q-16-15-2-9Q17-17 26 0" fill="#eef6ff" stroke="none" />
    </g>
  )
}

function Lamp({ x, glow }: { x: number; glow: string }) {
  return (
    <g transform={`translate(${x} 225)`} fill={indigo} stroke="#354e6e" strokeWidth="3">
      <circle cy="-142" r="67" stroke="none" fill={`url(#${glow})`} />
      <path d="M-4-128H4V-17H-4Z" />
      <path d="M-10 0V-8H-7V-27H7V-8H10V0Z" />
      <path d="M-17-157H17L11-126H-11Z" fill={light} />
      <path d="M0-148v14" stroke={snow} strokeWidth="7" />
      <path d="M-21-157 0-174 21-157ZM-10-124H10" />
      <path d="M-17-163Q-2-181 15-164" fill="none" stroke={snow} strokeWidth="7" />
    </g>
  )
}

function Bench({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 232)`} stroke={indigo} strokeWidth="3">
      <ellipse rx="65" ry="5" cy="1" fill="#879ebf" opacity=".25" stroke="none" />
      <path d="M-43 0v-42M43-42V0" strokeWidth="6" />
      <path d="M-55-41H55V-22H-55ZM-54-20H54L60-11H-60Z" fill="#c98164" />
      <path d="M-54-31H54" />
      <path d="M-55-41H55M-56-19H56" stroke={snow} strokeWidth="6" />
    </g>
  )
}

// Keep the same five parallax layers and tile periods as the summer promenade.
// The walker can enter the winter scene without resetting its position.
export const WinterCity = memo(function WinterCity({ day = false }: { day?: boolean }) {
  const id = useId()
  const glow = id + 'glow'
  const paving = id + 'paving'
  return (
    <>
      <defs>
        <radialGradient id={glow}>
          <stop stopColor="#ffe198" stopOpacity=".84" />
          <stop offset="1" stopColor="#ffdc8c" stopOpacity="0" />
        </radialGradient>
        <pattern id={paving} width={tileWidth} height="110" patternUnits="userSpaceOnUse" y="221">
          <path d="M8 16h67m31 35h9M23 63h22m28 6h13M3 81h12m75 11h29" stroke="#b6ceea" strokeWidth="3" />
          <path d="M12 32h32m44-11h14m-39 67h15" stroke={snow} strokeWidth="5" />
        </pattern>
      </defs>
      {day ? <g transform="translate(64 64)">
        <circle r="52" fill={`url(#${glow})`} />
        <circle r="27" fill="#fff5c3" />
        <circle r="20" fill="#ffcd69" />
      </g> : <g transform="translate(-193 30)">
        <circle r="56" fill={`url(#${glow})`} opacity=".55" />
        <path d="M-4-20A20 20 0 1 0 18 12A22 22 0 0 1-4-20" fill="#fff5c3" />
      </g>}
      <g data-layer="horizon">
        <Repeat id={id + 'roofs'}>
          <g fill={day ? '#92b8c5' : '#889ec2'}>
            {Array.from({ length: 16 }, (_, i) => <g key={i} transform={`translate(${i * 80} ${97 + i * 41 % 38})`}>
              <path d="M0 96V0L24-22H60L83 0V96Z" />
              <path d="M12 12H72M12 30H72" stroke="#c8d2ea" strokeWidth="9" strokeDasharray="8 12" />
            </g>)}
            <path d="M418 173V64L436 4L454 64V173Z" />
            <circle cx="436" cy="72" r="10" fill={light} />
            <path d="M436 66V72L442 76" stroke="#6b83ab" strokeWidth="2" fill="none" />
          </g>
        </Repeat>
      </g>
      <g data-layer="facades" opacity=".86">
        <Repeat id={id + 'windows'}>
          {[92, 113, 90, 103, 120, 83, 109, 95, 115, 93].map((y, i) => (
            <Townhouse key={i} x={i * 127 + (i % 3) * 7} y={y} warm={i % 3 === 1} day={day} />
          ))}
        </Repeat>
      </g>
      <path d="M-1650 184H1650V320H-1650Z" fill="#dbe9f8" />
      <path d="M-1650 182H1650M-1650 212H1650" stroke={snow} strokeWidth="8" />
      <path d="M-1650 211H1650V223H-1650Z" fill="#9fb4d0" />
      {day && <g transform="translate(0 201)">
        <path d="M-1650 0H1650M-1650 5H1650" stroke="#728ca2" strokeWidth="2" />
        <g className="j-tram wj-tram"><Tram festive /></g>
      </g>}
      <g data-layer="tiles">
        <rect x="-1750" y="221" width="3500" height="110" fill={`url(#${paving})`} />
      </g>
      <g data-layer="park">
        <Repeat id={id + 'avenue'}>
          {day ? <>
            <Bench x={36} />
            <Lamp x={415} glow={glow} />
            <Pine x={490} scale={.83} />
            <Lamp x={693} glow={glow} />
            <Pine x={815} scale={.87} lit />
            <Bench x={944} />
            <Lamp x={1040} glow={glow} />
            <Pine x={1128} scale={.97} lit />
          </> : <>
            <Pine x={18} scale={1.04} />
            <Bench x={124} />
            <Lamp x={242} glow={glow} />
            <Pine x={326} scale={.65} />
            <Pine x={379} scale={.96} lit />
            <Bench x={493} />
            <Lamp x={658} glow={glow} />
            <Pine x={738} scale={.78} />
            <Pine x={880} scale={1.02} />
            <Lamp x={990} glow={glow} />
            <Bench x={1071} />
            <Pine x={1181} scale={.84} lit />
          </>}
        </Repeat>
      </g>
      {day && <g transform="translate(0 -10)">
        <defs><g id={id + 'garland'}><Garland /></g></defs>
        {Array.from({ length: 12 }, (_, i) => <use key={i} href={`#${id}garland`} x={260 * (i - 5.5)} />)}
      </g>}
      <g data-layer="front">
        <Repeat id={id + 'bank'}>
          {[20, 343, 692, 990].map(x => <g key={x} transform={`translate(${x} 309)`}>
            <path d="M-125 12Q-89-5-59 2Q-22-21 0-7Q41-21 68-3Q80-16 127 12" fill={snow} />
            <path d="M-56 10Q-28-4-5 2" fill="none" stroke="#c2d7ee" strokeWidth="4" />
          </g>)}
        </Repeat>
      </g>
    </>
  )
})

export const Snowfall = memo(function Snowfall({ light = false }: { light?: boolean }) {
  const id = useId()
  return (
    <>
      <defs>
        <pattern id={id + 'far'} width="163" height="160" patternUnits="userSpaceOnUse" fill={snow}>
          <circle cx="41" cy="21" r="2" /><circle cx="112" cy="58" r="2.7" />
          <circle cx="126" cy="137" r="1.8" /><circle cx="26" cy="116" r="2.6" />
          <circle cx="71" cy="99" r="1.6" /><circle cx="151" cy="29" r="2.2" />
        </pattern>
        <pattern id={id + 'near'} width="266" height="160" patternUnits="userSpaceOnUse" fill={snow}>
          <circle cx="55" cy="96" r="3" /><circle cx="149" cy="122" r="4" />
          <circle cx="216" cy="42" r="3.5" />
        </pattern>
      </defs>
      <rect className="wj-snow" x="-1660" y="-160" width="3320" height="495" opacity={light ? .68 : .84} fill={`url(#${id}far)`} />
      {!light && <rect className="wj-snow wj-near" x="-1660" y="-160" width="3320" height="495" opacity=".61" fill={`url(#${id}near)`} />}
    </>
  )
})
