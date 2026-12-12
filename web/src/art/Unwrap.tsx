import { t } from '../i18n.ts'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, Gift } from 'lucide-react'
import { Snowfall } from './WinterCity.tsx'
import './Unwrap.css'

type Props = {
  merchant: string
  valueLabel: string
  message?: string
  paused?: boolean
  winter?: boolean
  onDone: () => void
}

const ink = '#203554'
const frost = '#f9fcff'
const gold = '#ffcb52'
const silk = '#fff1ab'
const shade = '#d98832'
const skin = '#ffbd91'

function Meadow() {
  return (
    <>
      <circle cx="92" cy="69" r="44" fill="#fff3cd" />
      <circle cx="92" cy="69" r="32" fill={gold} />
      <path d="M37 99q14-26 35-13 18-51 64-11 20-7 32 24ZM336 66q10-24 34-21 25-42 64-3 21-4 33 24Z" fill="#fffff4" />
      <path d="M0 197Q93 151 254 234Q418 161 540 181V330H0Z" fill="#9acfc0" />
      <path d="M0 234Q107 194 230 246T540 216V330H0Z" fill="#c6e8ac" />
      <path d="M0 283Q118 311 293 278T540 287V330H0Z" fill="#ffefcf" />
      {[36, 90, 425, 480].map((x, i) => <g key={x} transform={`translate(${x} ${253 - i % 2 * 18})`} stroke="#476e7a" strokeWidth="3">
        <path d="M0 0v-24m0 14-9-8" fill="none" />
        <path d="M0-23Q-32-37-15-47Q-9-52 0-40Q10-52 16-43Q26-32 0-23Z" fill={i % 2 ? '#f69981' : gold} />
      </g>)}
    </>
  )
}

function Scenery({ id, winter }: { id: string; winter: boolean }) {
  return (
    <>
      <defs>
        <linearGradient id={id + 'sky'} x2="0" y2="1">
          <stop stopColor={winter ? '#4969a5' : '#9ddaf8'} />
          <stop offset=".56" stopColor={winter ? '#9ebbe2' : '#e1f3fc'} />
          <stop offset=".9" stopColor="#ffdcbe" />
        </linearGradient>
        <radialGradient id={id + 'glow'}>
          <stop stopColor="#fff7cd" stopOpacity=".84" /><stop offset="1" stopColor="#fff0d6" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id + 'paper'} x2="1" y2="1">
          <stop stopColor={winter ? '#ef6170' : '#5884fa'} />
          <stop offset=".67" stopColor={winter ? '#c12d48' : '#355bce'} />
          <stop offset="1" stopColor={winter ? '#9b2139' : '#28449f'} />
        </linearGradient>
        <linearGradient id={id + 'card'} x2=".95" y2="1">
          <stop stopColor="#fff2b0" /><stop offset=".54" stopColor="#ffda70" /><stop offset="1" stopColor="#ffc353" />
        </linearGradient>
        {winter && <g id={id + 'pine'} fill="currentColor">
          <path d="M-5 5V-39H5V5Z" />
          <path d="M0-160Q13-115 40-91L24-94Q34-68 54-57L33-60Q52-31 70-22Q-3-7-70-22Q-42-42-35-60L-53-57Q-36-71-25-94L-39-91Q-10-126 0-160Z" />
          <path d="M0-164Q17-119 34-103Q15-102 0-113Q-12-102-36-102Q-10-134 0-164ZM-25-89Q-6-88 0-94Q13-88 25-89L45-68Q20-70 0-80Q-17-70-45-68Z" fill="#e4f2ff" />
        </g>}
      </defs>
      <path d="M0 0H540V330H0Z" fill={`url(#${id}sky)`} />
      <circle cx="267" cy="147" r="205" fill={`url(#${id}glow)`} />
      {winter ? <WinterHills id={id} /> : <Meadow />}
    </>
  )
}

function WinterHills({ id }: { id: string }) {
  return (
    <>
      <g color="#668e9e" opacity=".8">
        <use href={`#${id}pine`} transform="translate(96 232) scale(.73)" />
        <use href={`#${id}pine`} transform="translate(145 239) scale(.55)" />
        <use href={`#${id}pine`} transform="translate(427 238) scale(.87)" />
      </g>
      <path d="M0 198Q122 216 242 252Q438 191 540 192V330H0Z" fill="#c6d9ef" />
      <g color="#276658">
        <use href={`#${id}pine`} transform="translate(22 247) scale(1.09)" />
        <use href={`#${id}pine`} transform="translate(500 241) scale(1.18)" />
      </g>
      <path d="M0 221Q147 265 270 239T540 230V330H0Z" fill="#e5f0ff" />
      <path d="M0 290Q120 303 238 282T540 289V330H0Z" fill={frost} />
      <path d="M49 261h53m-32 19h76m297-10h40m-106 29h66M225 307h42" stroke="#bcd1ec" strokeWidth="5" />
      <Snowfall />
    </>
  )
}

function BoxFront({ id, winter }: { id: string; winter: boolean }) {
  return (
    <g className="uw-box">
      <path d="M145 140 339 159 394 124V247L339 282 145 264Z" fill={`url(#${id}paper)`} />
      <path d="M339 159 394 124V247L339 282Z" fill={winter ? '#86243d' : '#25489a'} />
      <path d="M155 168V251L183 254M196 255l6 1" stroke={winter ? '#ff9f91' : '#8eb2ff'} strokeWidth="4" fill="none" />
      <path d="M228 149 264 152V275L228 272Z" fill={gold} />
      <path d="M235 162V266" stroke={silk} strokeWidth="4" />
      <path d="M358 145 376 134V258L358 270Z" fill={shade} />
      <path d="M147 167 338 185 393 149" fill="none" stroke="#191d56" strokeOpacity=".24" strokeWidth="10" />
      <g transform="translate(295 217) rotate(12)" strokeWidth="3.5">
        <path d="M-24-11 -7-25 16-25 26-12 26 24H-24Z" fill="#fff9df" />
        <circle cy="-14" r="3" fill={shade} />
        <path d="M0-14Q25-43-9-59" fill="none" />
        {winter ? <path d="M0-5 13 12H-13ZM0 12v5" fill="#368476" stroke="#236266" strokeWidth="2.6" />
          : <path d="M0 16Q-23 2-9-3Q-4-5 0 1Q7-8 12-1Q18 7 0 16Z" fill="#f97366" stroke="#883942" strokeWidth="2.6" />}
      </g>
    </g>
  )
}

function Lid({ winter }: { winter: boolean }) {
  return (
    <g className="uw-lid">
      <path d="M136 125 201 88 402 108 339 145Z" fill={winter ? '#ff8b89' : '#87afff'} />
      <path d="M136 125 339 145V181L136 161Z" fill={winter ? '#eb4d60' : '#507be5'} />
      <path d="M339 145 402 108V144L339 181Z" fill={winter ? '#af2742' : '#3259b6'} />
      <path d="M146 133 330 151" stroke={winter ? '#ffc0aa' : '#a4c6ff'} strokeWidth="4" />
      <path d="M162 110 181 99 378 121 359 133Z" fill={gold} />
      <path d="M359 133 378 121V158L359 170Z" fill={shade} />
      <path d="M222 134 286 96 325 100 262 138V173L222 169Z" fill={gold} />
      <path d="M222 134 262 138" strokeWidth="3" />
      <path d="M231 165V139M234 129 278 104" stroke={silk} strokeWidth="4" />
    </g>
  )
}

function Bow() {
  return (
    <g transform="translate(266 107)" fill={gold}>
      <g className="uw-loop uw-right">
        <path d="M3-6C74 25 94-13 111 32Q84 16 77 41C62 20 33 32 3 6Z" />
        <path d="M5-3Q68-94 95-38Q113-1 5 7Z" />
        <path d="M14-4Q78-43 92-26Q79-8 14-4Z" fill={shade} strokeWidth="3" />
        <path d="M39-30Q64-53 79-43" stroke={silk} strokeWidth="5" fill="none" />
      </g>
      <g className="uw-loop uw-left">
        <path d="M0 0C-37 47-91 2-119 61Q-105 58-92 59L-77 78C-66 44-27 56 7 9Z" />
        <path d="M-2-8Q-68-103-96-51Q-118-6-4 3Z" />
        <path d="M-15-9Q-82-47-94-33Q-86-18-15-9Z" fill={shade} strokeWidth="3" />
        <path d="M-82-54Q-61-65-38-38" fill="none" stroke={silk} strokeWidth="5" />
        <rect x="-18" y="-19" width="36" height="31" rx="11" fill="#ffb63b" transform="rotate(6)" />
        <path d="M-9-10H1" stroke={silk} strokeWidth="5" />
      </g>
    </g>
  )
}

function GiftCard({ id, merchant, valueLabel }: Pick<Props, 'merchant' | 'valueLabel'> & { id: string }) {
  return (
    <>
      <g className="uw-hand">
        <path d="M115 53Q144-4 150-37C157-62 175-62 186-42Q198-53 210-38L238 6Q249 32 248 68L273 126 176 178Q146 140 107 102Z" fill={skin} />
        <path d="M186-42 203-9M217 29l21-23" stroke="#ba6957" strokeWidth="3" fill="none" />
        <path d="M150 177 276 101 410 306 189 338Z" fill="#ef765d" />
        <path d="M149 179Q139 166 157 157L256 98Q269 89 281 104L298 129 165 205Z" fill="#61c9b9" />
        <path d="M173 164l14 23m5-35 14 23m6-36 14 24m5-36 14 24m6-34 14 22m4-33 14 22" stroke="#2d958e" />
      </g>
      <rect x="-166" y="-100" width="332" height="206" rx="24" fill="#b17641" />
      <rect x="-166" y="-104" width="332" height="204" rx="24" fill={`url(#${id}card)`} />
      <path d="M-155-51V-77Q-155-94-138-94H-97M-84-94h12" stroke={frost} fill="none" opacity=".84" />
      <g transform="translate(103 -42)" stroke="#ae6324" strokeWidth="10" opacity=".48" fill="none">
        <path d="M-3-2Q-42-53-45-14Q-45 8-3-2Q48 5 46-19Q42-51-3-2M-2 0-29 31M0 0 25 27" />
        <path d="M-1-56V134M-16 0H54" strokeWidth="11" />
      </g>
      <g stroke="none" fill="#422a1b">
        <text x="-136" y="-54" fontSize="19" fontWeight="650">{t('Karta podarunkowa', 'Gift card')}</text>
        <text x="-137" y="12" fontSize={Math.min(62, 360 / valueLabel.length)}
          fontWeight="710" letterSpacing="-2" fontFamily="var(--display)">{valueLabel}</text>
        <text x="-135" y="66" fontSize={Math.min(33, 390 / merchant.length)} fontWeight="690">{merchant}</text>
      </g>
      <g className="uw-hand">
        <path d="M198 124Q190 104 184 80C181 65 159 42 150 34L129 16C110 1 92 19 102 37L126 73Q134 95 161 108L177 137" fill={skin} />
        <path d="M119 23Q125 19 136 33L143 41Q140 54 130 54L115 38Q107 27 119 23Z" stroke="#de8f73" strokeWidth="2.7" fill="#ffd7b6" />
        <path d="M154 61q8-2 13-9" stroke="#d08770" strokeWidth="3" fill="none" />
      </g>
    </>
  )
}

// Only the recipient's already transferred card is revealed here. Opening the
// illustration does not contact the server or perform another transaction.
export function Unwrap({ merchant, valueLabel, message, paused = false, onDone, winter = true }: Props) {
  const [step, setStep] = useState<'closed' | 'opening' | 'open'>('closed')
  const card = useRef<SVGGElement>(null)
  const id = useId()
  const open = step === 'open'

  useLayoutEffect(() => {
    if (step !== 'opening') return
    // Pausing, reduced motion and a cancelled animation all reveal immediately.
    const motion = card.current?.getAnimations?.() ?? []
    let active = true
    void Promise.allSettled(motion.map(a => a.finished)).then(() => {
      if (active) setStep('open')
    })
    return () => { active = false }
  }, [step])

  return (
    <div className="unwrap" data-open={step !== 'closed'} data-ready={open} data-paused={paused} data-winter={winter || undefined}>
      <svg aria-hidden="true" className="uw-scene" viewBox="0 0 540 330" strokeLinejoin="round" strokeLinecap="round">
        <Scenery id={id} winter={winter} />
        <g stroke={ink} strokeWidth="4.5">
          <g className="uw-box">
            <ellipse cx="273" cy="268" rx="159" ry="22" fill="#566aa6" stroke="none" opacity=".25" />
            <path d="M145 140 208 107 394 124 339 159Z" fill="#15275c" />
          </g>
          <g className="uw-card" ref={card}>
            {step !== 'closed' && <GiftCard id={id} merchant={merchant} valueLabel={valueLabel} />}
          </g>
          <BoxFront id={id} winter={winter} />
          <Lid winter={winter} />
          <Bow />
        </g>
      </svg>
      <div className="uw-details">
        <div role="status" aria-atomic="true" className="sr-only">
          {open && t(`Karta podarunkowa ${merchant}, ${valueLabel}.`, `${merchant} gift card, ${valueLabel}.`)}
        </div>
        {message && <p className="uw-message">{message}</p>}
        <button type="button" className="uw-action" aria-disabled={step === 'opening' || undefined}
          onClick={() => {
            if (step === 'closed') setStep('opening')
            else if (open) onDone()
          }}>
          {open ? <>{t('Zobacz moje karty', 'View my cards')} <ArrowRight aria-hidden="true" /></>
            : <><Gift aria-hidden="true" />{step === 'opening' ? t('Otwieram prezent…', 'Opening your gift…') : t('Otwórz prezent', 'Open gift')}</>}
        </button>
      </div>
    </div>
  )
}
