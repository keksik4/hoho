import './family-figure.css'

export type PortraitId = 'ola' | 'mom' | 'dad' | 'grandma' | 'uncle' | 'aunt' | 'dog' | 'cat' | 'grandpa' | 'add'
export type Human = Exclude<PortraitId, 'dog' | 'cat'>
type Pose = 'portrait' | 'shopping' | 'picker'
type Outfit = { hair: string; hairLight: string; coat: string; shade: string; scarf: string; trim: string }

const ink = '#233752'
const skin = '#ffbf91'
const snow = '#fffdf1'
const honey = '#ffca50'
const red = '#e84944'
const pine = '#338970'

export const outfits: Record<Human, Outfit> = {
  ola: { hair: '#8a3941', hairLight: '#d97455', coat: '#259274', shade: '#19645e', scarf: red, trim: honey },
  mom: { hair: '#6f4135', hairLight: '#aa6050', coat: '#ffb938', shade: '#de752b', scarf: '#b22f42', trim: snow },
  dad: { hair: '#654135', hairLight: '#a96748', coat: '#327697', shade: '#1e4c72', scarf: '#5ab499', trim: snow },
  grandma: { hair: '#d7dfdf', hairLight: '#ffffff', coat: '#d84857', shade: '#9e2443', scarf: snow, trim: '#ffb066' },
  uncle: { hair: '#a45134', hairLight: '#d47743', coat: '#cb443e', shade: '#842e37', scarf: '#3c7167', trim: honey },
  aunt: { hair: '#593c3c', hairLight: '#9d6052', coat: '#5774c6', shade: '#3a4b95', scarf: '#f39b5b', trim: snow },
  grandpa: { hair: '#e5e3d8', hairLight: '#fffdf6', coat: '#586e9d', shade: '#334974', scarf: '#bb4042', trim: snow },
  add: { hair: '#8496a7', hairLight: '#bcc8ce', coat: '#96aab7', shade: '#647a91', scarf: '#c4ced7', trim: snow },
}

function SantaHat() {
  return <g className="ff-winter">
    <path d="M-40-26Q-33-72 9-69Q54-70 59-22L45-21Q40-35 33-38L38-27Z" fill={red} />
    <path d="M-22-47Q-9-61 8-59M18-58L22-56" fill="none" stroke="#ff9d7c" strokeWidth="5" />
    <path d="M-45-36Q-12-47 41-34Q49-31 45-19Q43-15 35-17Q-1-26-41-17Q-52-15-50-26Q-50-33-45-36Z" fill={snow} />
    <path d="M-42-23Q-6-32 38-22" fill="none" stroke="#d4e5e6" />
    <circle className="ff-pom" cx="55" cy="-19" r="12" fill={snow} />
  </g>
}

function Hair({ person }: { person: Human }) {
  const { hair, hairLight } = outfits[person]
  if (person === 'grandma' || person === 'mom') return <g fill={hair}>
    <path d="M-44 4Q-57-25-37-37Q-26-56 2-48Q27-56 40-35Q54-30 43 7Q27-1 20-23Q9-6-8-9Q-25-8-33 2L-35 14Z" />
    <path d="M-32-26q4-9 12-9m11 1q8-5 14-1M27-29l4 4" stroke={hairLight} strokeWidth="5" fill="none" />
    <g className="ff-winter" transform="translate(-32,-26)" strokeWidth="2.7">
      <path d="M1 0Q-14 3-17-12Q-2-15 1 0Q0-15 13-16Q14 1 1 0Z" fill={pine} />
      <circle r="5.6" fill={red} /><circle cx="7" cy="3" r="5" fill={red} />
    </g>
  </g>
  if (person === 'aunt') return <g fill={hair}>
    <path d="M-42 9Q-62 1-51-17Q-63-35-42-36Q-38-55-23-46Q-12-62 4-50Q23-57 28-42Q47-46 46-31Q62-21 45 4L33 2Q34-14 23-22Q14-7-2-16Q-13-5-26-13Z" />
    <path d="M-38-21q-5-7 5-11m12-3q3-9 11-4m15 6q6-7 11 1" stroke={hairLight} strokeWidth="5" fill="none" />
    <path d="M-39-29Q-4-55 38-30" stroke={pine} fill="none" strokeWidth="7" />
  </g>
  if (person === 'uncle' || person === 'grandpa') return <g fill={hair}>
    <path d="M-40 7Q-57-9-41-28Q-36-38-28-39L-24-25Q-35-17-33 8ZM33 5Q35-14 22-27L32-35Q54-26 43 6Z" />
    <path d="M-26-32Q-16-54 9-45L24-39Q5-28-3-31L-9-26Z" />
    {person === 'grandpa' ? <g className="ff-winter">
      <path d="M-44-24Q-49-58-14-63Q30-70 43-27Z" fill={pine} />
      <path d="M-44-35Q-8-43 42-32Q48-26 44-15Q3-24-44-17Q-52-18-44-35Z" fill="#6abd92" />
      <path d="M-37-26Q-5-32 36-25" strokeDasharray=".2 9" stroke="#338270" strokeWidth="7" fill="none" />
      <circle cx="-12" cy="-65" r="11" fill={red} />
    </g> : <g strokeWidth="4" className="ff-winter">
      <path d="M-44-13Q-40-48 0-47Q36-48 44-15" stroke={red} strokeWidth="7" fill="none" />
      {[-1, 1].map(s => <g key={s} transform={'scale(' + s + ' 1)'} fill="#b77c48">
        <path d="M22-39Q19-49 14-57Q11-64 18-64L26-55L25-69Q28-78 35-70L35-60L43-67Q51-69 49-60L36-46L33-36Z" />
      </g>)}
    </g>}
  </g>
  return <g fill={hair}>
    {person === 'ola'
      ? <path d="M-44 9Q-62-28-28-43Q-3-56 25-42Q50-38 44 3Q36-11 20-22Q16-9-3-8L-1-17Q-17-2-33 0L-34 11Z" />
      : <path d="M-42 7Q-56-8-46-22Q-55-39-36-41Q-29-53-16-46Q-2-60 12-47Q35-52 37-35Q55-31 43-13L39 4L31-18Q19-7 8-15Q-7-4-19-15Q-28-7-35-11L-34 6Z" />}
    <path d="M-30-24Q-24-33-15-31M-6-33l6-3" stroke={hairLight} strokeWidth="5" fill="none" />
    {person !== 'add' && <SantaHat />}
    {person === 'ola' && [-1, 1].map(s => <g key={s} transform={'scale(' + s + ' 1)'} fill="#5387db">
      <path d="M42 8Q53-16 38-27" fill="none" strokeWidth="6" />
      <rect x="34" y="-8" width="18" height="32" rx="8" />
      <path d="M45-1v15" stroke="#99e0fc" strokeWidth="5" />
    </g>)}
  </g>
}

export function FamilyHead({ person, walking = false }: { person: Human; walking?: boolean }) {
  const { hair } = outfits[person]
  const glasses = person === 'grandma' || person === 'aunt'
  const beard = person === 'dad'
  const whiskers = person === 'uncle' || person === 'grandpa'
  const face = person === 'add' ? '#c1ced5' : skin
  const waves = person === 'mom' || person === 'aunt' || person === 'ola'
  return <g className="ff-head">
    {waves && <path className="ff-waves" fill={hair} d="M-44-9Q-59-3-51 9Q-65 19-53 30Q-61 51-38 48Q-28 62 0 50Q27 62 38 47Q60 51 53 33Q66 22 51 9Q59-14 37-24Z" />}
    {person === 'grandma' && <circle className="ff-bun" cx="-9" cy="-46" r="20" fill={hair} />}
    <path d="M-36 3Q-52-6-48 11Q-46 20-37 18M38 2Q52-5 48 10Q46 20 37 17" fill={face} />
    <path d="M-39-5Q-38-39-2-39Q39-40 40-5L40 12Q39 39 3 39Q-39 40-39 12Z" fill={face} />
    {beard && <path d="M-38 5Q-34 20-24 20Q-11 14 0 18Q15 13 27 21Q36 19 39 6L41 16Q38 44 3 44Q-42 45-38 5Z" fill={hair} />}
    <g className="ff-hair"><Hair person={person} /></g>
    <g className="ff-features" transform={walking ? 'translate(9 0) scale(.9 1)' : undefined}>
      {glasses && <g fill="none" stroke={person === 'aunt' ? '#8b233d' : '#654339'} strokeWidth="3.3">
        <path d="M-4 5q4-4 8 0M-37 2l6 1M31 2l6-1" />
        <rect x="-32" y="-5" width="28" height="23" rx="11" /><rect x="4" y="-5" width="28" height="23" rx="11" />
      </g>}
      <g stroke="none">
        <g className="ff-eyes" fill={ink}>
          {[-1, 1].map(s => <g key={s}>
            <ellipse cx={s * 17} cy="6" rx="4.3" ry="7" /><circle cx={s * 17 + 1} cy="3" r="1.6" fill={snow} />
          </g>)}
        </g>
        {person !== 'add' && <path d="M-29 17h4m49 0h4" stroke="#ec8166" strokeWidth="5" />}
      </g>
      {whiskers && <path d="M0 19Q-8 12-15 19Q-20 23-26 19Q-25 34 0 27Q25 34 26 19Q20 23 15 19Q8 12 0 19Z" fill={hair} strokeWidth="3" />}
      {beard && <ellipse cy="26" rx="13" ry="7.5" fill={face} stroke="none" />}
      <path className={walking ? 'j-smile' : undefined} d={whiskers ? 'M-6 31q6 6 12 0' : beard ? 'M-6 24q6 7 12 0' : 'M-7 21q7 8 14 0'} strokeWidth="3.1" fill="none" />
      {walking && <g transform={'translate(0 ' + (whiskers ? 31 : beard ? 24 : 21) + ')'} strokeWidth="3" fill="none">
        <path className="j-frown" d="M-6 4Q0 -2 6 4" />
        <path className="j-grin" d="M-8 0Q0 3 8 0Q1 13-8 0Z" fill={snow} />
      </g>}
    </g>
  </g>
}

export function FamilyCoat({ person }: { person: Human }) {
  const { coat, shade, trim } = outfits[person]
  const dress = person === 'mom' || person === 'grandma'
  return <>
    <path d={dress ? 'M-25-96Q-1-112 25-96L39-38Q0-31-39-38Z'
      : 'M-24-97Q-9-112 22-98Q31-95 34-48Q1-43-34-48Q-33-83-24-97Z'} fill={coat} />
    <path d={dress ? 'M-34-44Q0-39 34-44' : 'M-30-54Q0-50 30-54'} stroke={shade} fill="none" />
    {person === 'dad' || person === 'ola' ? <g stroke={trim} fill="none" strokeWidth="3" className="ff-winter">
      <path d="M-25-78H25M-28-63H28M-25-71l6-3 6 6 6-6 7 6 7-6 6 6 6-6 6 3" />
    </g> : <g>
      <path d="M0-94V-51M13-64l10-7M-13-64l-10-7" stroke={shade} />
      <path d="M6-80h.1m-.1 12h.1m-.1 12h.1" stroke={trim} strokeWidth="4.3" />
    </g>}
  </>
}

export function FamilyScarf({ person }: { person: Human }) {
  const { scarf, trim } = outfits[person]
  return <>
    <path d="M-29-108Q0-93 29-109Q39-103 32-94Q0-82-32-94Q-38-101-29-108Z" fill={scarf} />
    <path d="M15-98l2 5m5-7 2 4" stroke={trim} strokeWidth="3" />
  </>
}

export function StoryBook() {
  return <>
    <path d="M-16-16H11Q16-16 16-10V18H-11Q-16 18-16 13Z" fill={pine} />
    <path d="M12 12H-10Q-15 12-13 16H12" fill="none" strokeWidth="3" stroke={snow} />
    <path d="M-5-8h14" stroke={honey} />
  </>
}

export function Handbag() {
  return <>
    <path d="M-10-12Q-10-33-4-38Q5-33 9-12" fill="none" strokeWidth="3" />
    <rect x="-18" y="-15" width="32" height="23" rx="6" fill={red} />
    <path d="M-16-11Q-1 1 11-11" fill="none" stroke={honey} strokeWidth="3" />
  </>
}

// In local coordinates the soles rest at y=0. Only the upper body moves at rest.
function HumanFigure({ person }: { person: Human }) {
  const { coat, shade, scarf, trim } = outfits[person]
  const wide = person === 'uncle' || person === 'dad'
  const other = person === 'add'
  const book = person === 'grandma'
  return <>
    <g fill="#4a6481">
      {[-1, 1].map(s => <g key={s} transform={'scale(' + s + ' 1)'}>
        <path d="M2-53L5-12Q13-7 24-11L24-52Z" />
        <path d="M6-22H24" stroke="#7992af" strokeWidth="4" />
        <path d="M5-15H23Q39-13 36-2H4Z" fill={other ? shade : trim} />
        <path d="M6-5H34M25-14l-2 3" fill="none" strokeWidth="2.6" />
      </g>)}
    </g>
    <g className="ff-breathe">
      <g transform={wide ? 'scale(1.13 1)' : undefined}>
        <g className="ff-arm">
          <path d="M22-98Q38-101 46-59L30-55L17-82Z" fill={coat} />
          <path d="M30-59L46-63Q53-51 44-46Q35-40 30-59Z" fill={scarf} />
        </g>
        <FamilyCoat person={person} />
        <path d="M-19-98Q-39-100-42-66L-26-63L-16-85Z" fill={coat} />
        <path d="M-40-68L-26-65Q-23-54-32-51Q-46-50-40-68Z" fill={scarf} />
        <path className="ff-winter" d="M-24-104Q-32-84-23-72L-12-75L-14-101Z" fill={scarf} />
        <FamilyScarf person={person} />
        {book && <g transform="translate(-19 -72) rotate(-17)">
          <StoryBook />
          <ellipse cx="-15" cy="3" rx="8" ry="9" fill={snow} />
        </g>}
        {person === 'aunt' && <g transform="translate(-19 -57) rotate(9)"><Handbag /></g>}
      </g>
      <g transform="translate(0 -138)"><FamilyHead person={person} /></g>
    </g>
  </>
}

const fur = '#ffcb75'
const ear = '#d97937'
const muzzle = '#fff0d4'

export function DogHead({ treat = false }: { treat?: boolean }) {
  return <g className="ff-dog-head">
    <path d="M-42-89Q-41-128-1-126Q43-126 43-89Q51-52 2-52Q-49-52-42-89Z" fill={fur} />
    {[-1, 1].map(s => <g key={s} transform={'scale(' + s + ' 1)'}>
      <g className="ff-ear">
        <path d="M34-107Q56-111 64-78Q65-58 45-65Q35-72 34-107Z" fill={ear} />
        <path d="M48-93l4 14" stroke="#ffae52" />
      </g>
      <path d="M13-97l7-1" stroke={ear} />
    </g>)}
    <g transform="translate(1 -75) scale(.9 .82)"><SantaHat /></g>
    <g className="ff-eyes" fill={ink} stroke="none">
      <ellipse cx="-18" cy="-85" rx="5.1" ry="7.2" /><ellipse cx="18" cy="-85" rx="5.1" ry="7.2" />
      <path d="M-17-87h.1M19-87h.1" stroke={snow} />
    </g>
    <path d="M-21-66Q-19-81 0-80Q20-81 22-66Q18-52 0-54Q-20-52-21-66Z" stroke="none" fill={muzzle} />
    {!treat && <path d="M-8-65Q-11-46 0-46Q11-46 8-65" fill="#fd8393" strokeWidth="3" />}
    <g className="ff-bone" transform="rotate(-9 0 -60)">
      {treat && <path d="M-34-66Q-42-80-50-71Q-57-64-48-60Q-56-53-49-47Q-40-42-34-54H34Q41-42 49-48Q56-54 48-60Q57-65 50-71Q42-79 34-66Z" fill={snow} />}
    </g>
    <path d="M-13-66Q-6-59 0-68Q7-59 13-66" strokeWidth="3.1" fill={muzzle} />
    <path d="M-8-75Q0-79 8-75Q6-68 0-68Q-7-68-8-75Z" fill={ink} />
  </g>
}

function Figa({ treat }: { treat: boolean }) {
  return <>
    <g className="ff-tail">
      <path d="M18-9Q58-1 64-31Q62-57 48-40Q48-26 20-28Z" fill={ear} />
      <path d="M46-33Q51-53 61-43Q69-37 60-26L56-33L50-28Z" fill={muzzle} stroke="none" />
    </g>
    <path d="M-22-70Q-31-52-30-35Q-55-25-36-5L34-6Q56-23 32-34Q31-53 19-69Z" fill={fur} />
    <path d="M-13-45Q-12-16 1-13Q13-23 14-50Z" fill={muzzle} stroke="none" />
    {[-1, 1].map(s => <g key={s} transform={'scale(' + s + ' 1)'}>
      <path d="M9-34L7-13Q-4-12 1-2H25L24-30" fill={fur} />
      <path d="M5-6l1-3m6 3v-4" stroke={ear} strokeWidth="2.7" />
    </g>)}
    <path d="M-31-63Q0-53 30-63L28-48Q0-40-29-47Z" fill={pine} />
    <circle cx="1" cy="-44" r="7" fill={honey} />
    <DogHead treat={treat} />
  </>
}

const ginger = '#ed8a43'
const stripe = '#b9552d'

export function CatHead() {
  return <g className="ff-cat-head">
    <path d="M-46-93L-50-132Q-49-139-43-135L-17-114Q1-119 18-113L43-135Q50-139 50-128L46-91Q55-52 2-52Q-58-52-46-93Z" fill={ginger} />
    <path d="M-42-104l-2-19 15 13M42-104l2-19-15 13" fill="#ffb693" stroke="none" />
    <path d="M-13-110l2 7m11-9v12m13-10-2 7M-42-86l6 1M42-86l-6 1" stroke={stripe} strokeWidth="6" />
    <path d="M-6-85Q-10-74-22-71Q-14-52 1-55Q18-55 23-71Q9-74 5-85Z" fill={snow} stroke="none" />
    <g className="ff-eyes" fill={ink} stroke="none">
      <ellipse cx="-18" cy="-85" rx="4.7" ry="7" /><ellipse cx="18" cy="-85" rx="4.7" ry="7" />
      <path d="M-17-87h.1M19-87h.1" stroke={snow} />
    </g>
    <path d="M-10-69Q-5-63 0-71Q5-63 10-69M-28-70l-26-4M-28-65l-22 4M28-70l26-4M28-65l22 4" strokeWidth="2.8" />
    <path d="M-6-77Q0-80 6-77L0-71Z" fill="#ff7970" strokeWidth="2.7" />
    <g className="ff-winter" transform="translate(-13 -92) rotate(-17) scale(.66)"><SantaHat /></g>
  </g>
}

function Cat({ playing }: { playing: boolean }) {
  return <>
    <g className="ff-cat-tail" fill="none">
      <path d="M22-14Q57-4 55-46T74-72" strokeWidth="18" />
      <path d="M22-14Q57-4 55-46T74-72" stroke={ginger} strokeWidth="11" />
      <path d="M55-36v-1m1-14v-1" stroke={stripe} strokeWidth="11" />
    </g>
    <path d="M-25-67Q-38-33-36-16Q-35-5-23-5H22Q43-8 32-37L22-64Z" fill={ginger} />
    <path d="M-16-53Q-24-19 0-13Q25-20 15-52Z" fill={snow} stroke="none" />
    <path d="M-9-33L-10-18Q-26-18-22-3H0L-1-26M10-33L12-18Q30-19 24-3H2V-24" fill={snow} />
    <CatHead />
    <path d="M-31-54Q0-44 30-54V-42Q0-32-31-42Z" fill={red} />
    <circle cy="-38" r="7" fill={honey} />
    {playing && <g className="ff-yarn" transform="translate(-38 -18)">
      <circle r="17" fill="#e8576b" />
      <path d="M-11-8Q3-3 9 10M-1-13Q5-11 12-1M-12 0l11 12" stroke="#ffc2be" strokeWidth="3" />
    </g>}
  </>
}

/** A single drawing drives the picker, small chat portraits and the shopping vignette. */
export function FamilyFigure({ person, mode = 'picker' }: { person: PortraitId; mode?: Pose }) {
  const animal = person === 'dog' || person === 'cat'
  const crop = mode === 'portrait'
    ? animal ? '-65 -158 130 130' : '-67 -213 134 134'
    : animal ? '-80 -164 160 170' : '-78 -224 156 230'
  return <svg className="family-figure" viewBox={crop} aria-hidden="true" focusable="false"
    stroke={ink} fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" data-face={person}>
    {mode !== 'portrait' && <ellipse cx="0" cy="-1" rx="48" ry="5.6" fill="#10253b" opacity=".19" stroke="none" />}
    {person === 'dog' ? <Figa treat={mode === 'shopping'} /> :
      person === 'cat' ? <Cat playing={mode === 'shopping'} /> : <HumanFigure person={person} />}
  </svg>
}
