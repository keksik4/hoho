import type { Account } from '../logic.ts'
import { Walker } from './JourneyWalker.tsx'

const ink = '#293f52'
const snow = '#fbfdff'
const berry = '#bf3850'
const pine = '#277461'
const gold = '#ffcb5c'

export function HolidayTree() {
  return (
    <g stroke={ink} strokeWidth="3.3">
      <ellipse rx="87" ry="9" fill="#6c94b0" stroke="none" opacity=".29" />
      <path d="M-19-38H19L15 0H-15Z" fill="#a76950" />
      {[0, 1, 2, 3].map(i => (
        <g key={i} transform={`translate(0 ${-23 - 43 * i}) scale(${1 - .16 * i})`}>
          <path d="M0-102Q27-44 78-10Q88-1 48-5Q28 10 5 1Q-12 13-27 4Q-41 10-53-1Q-92 4-77-10Q-31-38 0-102Z"
            fill={i % 2 ? '#37866a' : pine} />
          <path d="M-59-26Q-16 8 61-28" fill="none" stroke="#173f45" strokeWidth="3" />
          <path d="M-58-26Q-16 8 61-28" fill="none" stroke="#ffe294" strokeWidth="7.5" strokeDasharray=".1 17" />
          <path d="M0-100Q25-52 57-30Q36-28 18-40Q-2-29-24-36Q-43-27-61-27Q-19-58 0-100Z"
            fill="#f3faff" stroke="#446773" />
          <circle cx={i % 2 ? 31 : -32} cy="-22" r="7" fill="#ea5160" strokeWidth="2.5" />
          <circle cx={i % 2 ? -14 : 14} cy="-26" r="6" fill={gold} strokeWidth="2.3" />
        </g>
      ))}
      <g transform="translate(0 -204)">
        <path className="wj-tree-star" d="M0-19 6-7 20-5 10 4 12 18 0 11-12 18-10 4-20-5-6-7Z" fill={gold} />
        <path d="M-7-2 0-4 3-10" fill="none" stroke="#fff9cd" />
      </g>
      <path d="M-45 3Q-24-16-9-6Q5-20 23-5Q37-9 49 3" fill={snow} stroke="none" />
    </g>
  )
}

export function Garland() {
  return (
    <g>
      <path d="M-130-5Q0 91 130-5" fill="none" stroke="#385758" strokeWidth="3.5" />
      {Array.from({ length: 11 }, (_, i) => <g key={i} transform={`translate(${(i - 5) * 22} ${43 - (i - 5) ** 2 * 1.375})`}>
        <path d="M0 0v7" stroke="#365453" strokeWidth="3.5" />
        <circle className="wj-lamp-glow" cy="12" r="10" fill="#fff3ab" opacity=".35"
          style={{ animationDelay: -i * .23 + 's' }} />
        <ellipse cy="12" rx="4.3" ry="5.6" fill={i % 3 ? '#ffdb71' : '#e65560'} stroke="#684755" strokeWidth="1.9" />
      </g>)}
    </g>
  )
}

function Parent() {
  return (
    <g transform="translate(19 0)">
      <path d="M-13-52V-9M9-50 13-9" strokeWidth="14" />
      <path d="M-20-11Q-34-10-29-1H-7V-11ZM7-11Q-7-10-2-1H21V-11Z" fill="#885043" />
      <path d="M-16-89Q-25-49-25-34Q-1-26 27-34L17-82Q12-100-16-89Z" fill={berry} />
      <path d="M-15-78-36-54" strokeWidth="15" />
      <path d="M-15-78-36-54" stroke={berry} strokeWidth="9" />
      <path d="M-10-77V-37M-8-64h1m0 12h1" fill="none" stroke="#7b3040" strokeWidth="2" />
      <path d="M14-76Q3-71 15-48L20-45Q29-59 21-74Z" fill="#dc5664" />
      <circle cx="18" cy="-46" r="7" fill={pine} />
      <g className="wj-parent">
        <circle cx="6" cy="-117" r="26" fill="#77453f" />
        <path d="M-30-110Q-30-139-3-137Q22-136 21-109Q20-87-6-87Q-32-86-30-110Z" fill="#f5b081" />
        <path d="M-27-125Q-20-151 10-140Q32-135 29-112Q33-96 25-90H12Q19-112 2-124Q-8-113-27-125Z" fill="#794337" />
        <path d="M-32-122Q-36-139-17-149Q6-158 23-134L23-126Z" fill={pine} />
        <path d="M-34-127Q-5-137 25-128L24-118Q-5-125-33-117Z" fill="#76b69b" />
        <circle cx="-10" cy="-152" r="8" fill={snow} />
        <path d="M-20-111v4m19-5v4" strokeWidth="4" />
        <path d="M-15-100q5 5 10-1" fill="none" strokeWidth="2.3" />
      </g>
      <path d="M-23-94Q0-84 21-95L24-84Q2-73-23-83Z" fill={pine} />
    </g>
  )
}

function Child() {
  return (
    <g transform="translate(-44 1)">
      <path d="M-9-36V-7M8-36 11-7" strokeWidth="12" />
      <path d="M-16-9Q-25-8-23-1H-4V-9ZM5-9Q-6-8-3-1H17V-9Z" fill={berry} />
      <path d="M10-48Q20-40 28-55" strokeWidth="12" fill="none" />
      <path d="M10-48Q20-40 28-55" stroke={gold} strokeWidth="6" fill="none" />
      <circle cx="28" cy="-55" r="6.7" fill="#417e75" />
      <path d="M-13-59Q-23-43-20-24Q-3-19 21-25Q22-43 13-59Z" fill={gold} />
      <path d="M-14-35H15M0-51V-25" stroke="#d58339" strokeWidth="2.5" />
      <g className="wj-wave">
        <path d="M-12-47Q-25-40-32-59" fill="none" strokeWidth="14" />
        <path d="M-12-47Q-25-40-32-59" fill="none" stroke={gold} strokeWidth="8" />
        <circle cx="-33" cy="-61" r="7" fill={berry} />
      </g>
      <path d="M-22-81Q-22-99 1-99Q25-97 22-74Q20-56 0-56Q-22-56-22-81Z" fill="#ffc595" />
      <path d="M-22-84Q-22-106 0-106Q20-108 22-84Z" fill={berry} />
      <path d="M-25-89H24V-81H-25Z" fill="#fb7764" />
      <circle cx="-4" cy="-107" r="6.5" fill={snow} />
      <path d="M-14-75v3m16-3v3" strokeWidth="4" />
      <path d="M-10-66q4 4 9 0" fill="none" strokeWidth="2.2" />
      <path d="M-19-61Q0-54 18-61L21-53Q3-43-19-52Z" fill="#40876e" />
    </g>
  )
}

export function Family({ visiting = false }: { visiting?: boolean }) {
  return (
    <g transform={visiting ? 'translate(212 263) scale(.84)' : 'translate(169 232) scale(.94)'} stroke={ink} strokeWidth="3.2" fill={ink}>
      <ellipse cx="-8" rx="74" ry="7" opacity=".18" stroke="none" />
      <Parent />
      <Child />
    </g>
  )
}

export function WinterFamily({ sender }: { sender: Account }) {
  return (
    <>
      <Family visiting />
      <g transform="translate(93 272) scale(-.91 .91)">
        <Walker person={sender === 'max' ? 'ola' : 'max'} partner winter="festive" />
      </g>
    </>
  )
}

export function WrappedCard() {
  return (
    <g stroke={ink} strokeWidth="3.3" transform="rotate(-7)">
      <path d="M-25-10H25V23H-25Z" fill="#a42f43" />
      <rect x="-28" y="-17" width="56" height="13" rx="3" fill="#ea5b5e" />
      <path d="M-5-17H5V23H-5ZM-1-17Q-6-33-16-28Q-24-20-1-17Q17-17 16-26Q7-36-1-17Z" fill={gold} strokeWidth="2.7" />
    </g>
  )
}
