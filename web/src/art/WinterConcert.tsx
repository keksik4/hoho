import { memo, useId } from 'react'
import './winterConcert.css'

const ink = '#392737'
const ivory = '#fff8de'
const gold = '#ffcb65'
const pine = '#187256'
const scarlet = '#cf3645'
const skin = '#f9b98a'
const star = 'M0-12 3.9-4.6 12-3.5 6 2 7.5 10 0 6-7.5 10-6 2-12-3.5-3.9-4.6Z'

function Singer() {
  return <g className="wc-singer">
    <g className="wc-nod">
      <path d="M-25-114Q-45-83-24-77Q-17-62-4-78Q19-52 36-73Q50-93 29-112Z" fill="#723742" />
      <path d="M-31-119Q-37-90-12-86Q16-80 25-92Q43-108 21-128Q-20-147-31-119Z" fill={skin} />
      <path d="M-30-112Q-43-128-25-137Q3-147 29-134Q46-127 32-103L26-102Q22-113 7-116Q-8-119-10-126Q-19-115-30-112Z" fill="#813d3d" />
      <path d="M25-108Q40-116 36-102Q32-93 26-99" fill={skin} />
      <circle cx="31" cy="-97" r="3" fill={gold} strokeWidth="1.7" />
      <g className="j-eyes">
        {[-21,4].map(x => <g key={x} transform={'translate(' + x + ' -106)'}>
          <ellipse rx="2.9" ry="4.3" stroke="none" fill={ink} />
          <circle r=".95" cy="-1.7" cx="-.9" fill="#fff" stroke="none" />
        </g>)}
      </g>
      <path d="M-26-114Q-23-117-19-115M2-114Q6-116 9-113" strokeWidth="2" fill="none" />
      <path d="M-27-99h4M10-99h5" stroke="#e97764" strokeWidth="4" />
      <g className="wc-sing">
        <path d="M-15-99Q-10-97-4-99C-4-89-14-89-15-99Z" strokeWidth="2.2" fill="#ab3540" />
      </g>
      <path d="M-30-131Q-20-165 5-157Q29-154 33-127Z" fill={ivory} />
      <path d="M-21-146Q2-153 25-139" stroke={scarlet} strokeWidth="5.6" fill="none" />
      <path d="M-33-123Q-36-129-31-133Q-1-141 32-131Q39-128 34-118Q-2-129-33-119Z" fill={scarlet} />
      <path d="M-27-126Q-4-133 28-124" fill="none" stroke={ivory} strokeWidth="4" strokeDasharray="1 9" />
      <circle className="wc-pom" cx="11" cy="-157" r="9" fill={ivory} />
    </g>
    <path d="M15-77Q28-75 31-63L44-75L54-66Q44-44 25-44Q14-45 11-68Z" fill={pine} />
    <path d="M-13-86Q-32-82-32-65L-28-34Q-9-28 25-33L21-69Q19-84 7-84Z" fill={pine} />
    <path d="M-21-89Q-6-82 17-88Q24-87 21-79Q3-71-21-80Q-25-84-21-89Z" fill={scarlet} />
    <path d="M-7-84v5m8-5v5" stroke={ivory} strokeWidth="2.9" />
    <Guitar />
    <path d="M-17-76Q-33-87-43-65Q-45-54-35-51Q-23-56-21-64" fill={pine} />
    <g className="wc-strum">
      <path d="M-34-66Q-20-65-13-61L-16-48Q-33-48-39-55" fill={pine} />
      <path d="M-18-62Q-4-63-4-54Q-7-47-19-51Z" fill={skin} />
      <path d="M-22-65L-16-63L-19-49L-26-50Z" fill={ivory} />
    </g>
  </g>
}

function Guitar() {
  return <g transform="translate(-13 -51) rotate(-23)">
    <path d="M-5-21C8-11 13-27 25-14Q31-10 26 1Q33 18 18 20C10 22 5 15-6 21C-43 38-41-42-5-21Z" fill="#ba633e" />
    <path d="M-5-22C7-15 17-29 24-16Q27-8 21-5V8C33 18 18 21 9 16Q2 12-6 18C-37 33-40-39-5-22Z" fill="#ffb553" strokeWidth="2.1" />
    <path d="M-22-9Q-19-19-10-16" stroke="#ffe39e" fill="none" />
    <circle cx="4" r="10.6" fill={ivory} strokeWidth="1.9" />
    <circle cx="4" r="7.5" stroke="none" fill={ink} />
    <rect x="14" y="-4.8" width="57" height="9.6" rx="1" fill="#884038" />
    <path d="M-12-7V7M71-7V7M78-8V8" strokeWidth="4.1" />
    <path d="M67-4L84-6V6L67 4Z" fill="#e59a52" />
    <path d="M-11-1H69M-11 1H69M21-4V4M28-4V4M35-4V4M42-4V4" stroke={ivory} strokeWidth=".94" />
    <g className="wc-chord">
      <path d="M42 4Q45 13 55 10Q61 6 57-3Q50-7 42 4Z" fill={skin} strokeWidth="2.4" />
      <path d="M46 3v3m5-5v3" stroke="#a35143" strokeWidth="1.9" />
    </g>
  </g>
}

function Side({ left }: { left: boolean }) {
  return <g transform={'scale(' + (left ? -1 : 1) + ' 1)'}>
    <path d="M51-182Q60-134 103-105Q80-82 81-26H121V-164Z" fill="#a82942" />
    <path d="M78-176Q78-139 103-107M97-167L108-125M99-81L96-64" stroke="#de4a4b" fill="none" strokeWidth="5" />
    <path d="M100-109H118V-101H100Z" fill={gold} />
    <g transform="translate(79 -154)">
      <path className="wc-spot" d="M-3 0-129 130H-22L3 0Z" fill="#ffdb83" opacity=".23" stroke="none" />
      <path d="M-14-12H9L7-2H-11Z" fill={ink} />
      <path d="M-13-2H8" stroke={ivory} strokeWidth="5" />
    </g>
    <g transform="translate(96 -23)">
      <rect x="-18" y="-52" width="36" height="52" rx="4" fill="#4a3840" />
      <circle cy="-40" r="5" fill="#ffce72" />
      <g className="wc-speaker">
        <circle cy="-18" r="12" fill="#7c4c48" />
        <circle cy="-18" r="5.4" fill="#ffcf82" />
      </g>
    </g>
    <path d="M120-159V-21M125-159V-22" stroke={ink} strokeWidth="7" />
    <path d="M123-159V-24" stroke={gold} strokeWidth="6" />
    <path d="M123-159V-24" stroke="#fff4b1" strokeWidth="6.8" strokeDasharray=".01 15" />
  </g>
}

function Notes() {
  return <>
    {[[-59,-130,-13],[57,-122,9],[64,-163,8]].map(([x,y,a],i) =>
      <g key={x} transform={'translate(' + x + ' ' + y + ') rotate(' + a + ')'}>
        <g className="wc-note" style={{ animationDelay: -1.32 * i + 's' }} fill={i ? gold : ivory} stroke="none">
          <ellipse cx="-4" rx="6.3" ry="4.6" transform="rotate(-20)" />
          {i === 1 ? <path d="M-2 0V-21L15-25V-5Q15 0 6-1Q1-7 11-9V-18L2-16V0Z" /> :
            <path d="M-2 0V-22Q7-18 10-8L2-13V0Z" />}
        </g>
      </g>)}
    {[[-46,-168],[-76,-101],[77,-88],[42,-131]].map(([x,y],i) =>
      <g key={x} transform={'translate(' + x + ' ' + y + ') scale(.65)'}>
        <path d={star} fill="#ffec9c" stroke="none" className="wc-star" style={{ animationDelay: -.52 * i + 's' }} />
      </g>)}
  </>
}

export const WinterConcert = memo(function WinterConcert() {
  const id = useId()
  return <g className="wc-stage" transform="translate(97 249)" stroke={ink} strokeWidth="3.1">
    <defs>
      <radialGradient id={id} cy=".65">
        <stop stopColor="#428262" /><stop offset="1" stopColor="#123e36" />
      </radialGradient>
    </defs>
    <ellipse rx="151" ry="11" fill="#98b9a2" opacity=".52" stroke="none" />
    <path d="M-121-21V-169Q0-234 121-169V-21Z" fill={'url(#' + id + ')'} />
    <path d="M-120-36H120L131-20H-131Z" fill="#ba7853" />
    <Side left /><Side left={false} />
    <Notes />
    <g transform="translate(0 -23)">
      <ellipse rx="43" ry="5" fill="#863542" opacity=".54" stroke="none" />
      <path d="M-11-35-18-8M11-34 16-9" strokeWidth="17" />
      <path d="M-11-35-18-8M11-34 16-9" stroke="#5d4140" strokeWidth="11" />
      <path d="M9-15H22L26-10Q33-9 31-1H8Z" fill={scarlet} />
      <path className="wc-beat" d="M-12-15H-25L-29-10Q-36-9-34-1H-12Z" fill={scarlet} />
      <Singer />
      <path d="M-75-1-58-10-41-1M-58-9V-84L-39-95" fill="none" strokeWidth="4" />
      <g transform="translate(-34 -95) rotate(-14)">
        <path d="M-16-3H0V3H-16Z" fill="#6f5557" />
        <circle r="6.5" fill={ivory} />
      </g>
    </g>
    <path d="M-131-20H131V0H-131Z" fill={scarlet} />
    <path d="M-130-16H130" stroke={gold} strokeWidth="5" />
    {[-96,-32,32,96].map(x => <g key={x} transform={'translate(' + x + ' -11)'}>
      <path d="M-32-4Q0 24 32-4" stroke={ink} strokeWidth="11" fill="none" />
      <path d="M-32-4Q0 24 32-4" stroke="#248160" strokeWidth="6.5" fill="none" />
      <path d={star} transform="translate(0 8) scale(.67)" fill={gold} />
    </g>)}
    <path d="M-133-175Q0-253 133-175V-153Q0-222-133-153Z" fill={scarlet} />
    <path d="M-130-175Q0-254 130-175" fill="none" stroke={ivory} strokeWidth="11" />
    <path d="M-120-169Q0-234 121-169" fill="none" stroke={gold} strokeWidth="6.4" strokeDasharray=".01 16" />
    <path d={star} className="wc-crest" transform="translate(0 -210) scale(1.47)" fill={gold} strokeWidth="2.1" />
  </g>
})
