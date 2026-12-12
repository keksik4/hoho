import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Backpack, BookOpen, Check, Gift, Headphones, LampDesk, ShoppingBag, Speaker, Ticket, WandSparkles } from 'lucide-react'
import type { Account, Stop } from './logic.ts'
import type { Category, Preferences } from './preferences.ts'
import { defaults, sampleSettings } from './preferences.ts'
import { Brand } from './Season.tsx'
import { FamilyPortrait } from './FamilyPortrait.tsx'
import { AgentJourney } from './art/AgentJourney.tsx'
import { ChoiceArt, choiceArtDetails } from './art/ChoiceArt.tsx'
import './preferences.css'

const activities = [
  { id: 'buy', label: 'Zakupy', Icon: ShoppingBag },
  { id: 'transfer', label: 'Karty', Icon: Gift },
  { id: 'verify', label: 'Bilety', Icon: Ticket },
] as const
const interests = [
  { id: 'headphones', label: 'Słuchawki', Icon: Headphones },
  { id: 'speaker', label: 'Głośniki', Icon: Speaker },
  { id: 'reader', label: 'Czytniki', Icon: BookOpen },
  { id: 'backpack', label: 'Plecaki', Icon: Backpack },
  { id: 'lamp', label: 'Lampki', Icon: LampDesk },
] as const

type Props = {
  first: boolean
  user: Account
  value: Preferences
  save: (next: Preferences) => void
  close: () => void
  paused: boolean
  winter?: boolean
}

const { pine, berry, gold, milk, star } = choiceArtDetails

function FamilyScene({ place, product }: { place: Stop | 'idle'; product?: Category }) {
  const item = place === 'buy' ? product ?? place : place
  return (
    <div className="pref-street" aria-hidden="true">
      <svg className="pref-woods" viewBox="0 0 400 225" preserveAspectRatio="none">
        <path d="M0 153Q125 76 209 133T400 119V230H0Z" fill="#d4eae6" />
        {[[-4, 141, 1], [51, 160, .76], [307, 132, .76], [384, 135, 1.15]].map(([x, y, s]) =>
          <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
            <path d="M0-106-30-54-16-56-43-15-26-18-54 25H54L26-18 43-15 16-56 30-54Z" fill="#80bdb1" />
            <path d="M0-106-27-59-5-68 4-61 25-64Z" fill="white" />
          </g>)}
      </svg>
      <div className="pref-portrait"><FamilyPortrait person="grandpa" /></div>
      <div className="pref-portrait"><FamilyPortrait person="ola" /></div>
      <div className="pref-portrait"><FamilyPortrait person="dog" /></div>
      <svg className="pref-snowbank" viewBox="0 0 400 55" preserveAspectRatio="none">
        <path d="M-2 9Q57-7 157 19T410 6V60H-2Z" fill="#fff9f1" />
        <path d="M-2 9Q57-7 157 19T410 6" stroke="#64172b" strokeWidth="3" fill="none" />
      </svg>
      <span className="pref-surprise" key={item}><ChoiceArt id={item} /></span>
    </div>
  )
}

function Garlands() {
  return (
    <svg className="pref-garland" viewBox="0 0 180 130" fill="none" stroke="#64172b" strokeWidth="3"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18-12C52 28 149 48 193 4" />
      <g className="pref-bauble">
        <path d="M122 28V67" />
        <rect x="114" y="58" width="16" height="10" rx="3" fill={gold} />
        <circle cx="122" cy="87" r="23" fill={berry} />
        <path d="M101 79Q121 93 143 79M101 91Q121 105 143 91" stroke={milk} />
        <path d="M112 74 116 72" stroke={milk} strokeWidth="4" />
      </g>
      <g className="pref-bauble">
        <path d="M69 16V35" />
        <path d={star} transform="translate(69 47) scale(1.35)" strokeWidth="2.25" fill={gold} />
      </g>
      <path d="M174 7Q132 19 124-9Q151-16 174 7ZM169 1Q137 30 157 46Q180 34 169 1Z" fill={pine} />
      <circle cx="166" cy="8" r="8" fill={berry} /><circle cx="179" cy="17" r="7" fill={berry} />
    </svg>
  )
}

function toggle<T extends string>(choices: T[], id: T) {
  return choices.includes(id) ? choices.filter(value => value !== id) : [...choices, id]
}

export function PreferencesDialog({ first, user, value, save, close, paused, winter = true }: Props) {
  const box = useRef<HTMLDialogElement>(null)
  const [choices, setChoices] = useState(value)
  const [place, setPlace] = useState<Stop | 'idle'>(value.actions[0] ?? 'idle')
  const [product, setProduct] = useState<Category | undefined>(value.interests[0])
  useEffect(() => {
    const node = box.current!
    node.showModal()
    return () => node.close()
  }, [])
  function apply(next: Preferences) {
    setChoices(next)
    setPlace(next.actions[0] ?? 'idle')
    setProduct(next.interests[0])
  }
  return (
    <dialog className="preferences" aria-labelledby="pref-title" ref={box} onCancel={close}
      data-season={winter ? 'winter' : 'classic'} data-paused={paused}>
      <div className="pref-layout">
        <div className="pref-start">
          {winter && <Garlands />}
          <div className="brand"><Brand /></div>
          <div className="pref-welcome">
            <h2 id="pref-title" className={winter ? 'winter-title' : undefined}>
              {winter ? <>{first ? 'Od czego' : 'Twoje'} <em>{first ? 'zaczynamy?' : 'ustawienia'}
                <svg aria-hidden="true" viewBox="0 0 280 20" fill="none" preserveAspectRatio="none">
                  <path d="M4 16Q122-2 276 9M92 13Q152 8 198 13" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
                </svg>
              </em></> : first ? 'Od czego zaczynamy?' : 'Twoje ustawienia'}
            </h2>
            {!winter && <p>Wybierz skróty i podpowiedzi dla swojego asystenta. Możesz je później zmienić w ustawieniach.</p>}
          </div>
          {winter ? <FamilyScene place={place} product={product} /> : <div className="pref-street">
            <AgentJourney destination={place} sender={user} product={product} paused={paused} winter={false} />
          </div>}
          <p>{winter ? 'Karty i płatności są testowe. Nie podawaj swoich danych.' :
            'Płatności i karty są testowe. Nie podawaj danych osobowych ani numerów kart.'}</p>
        </div>
        <div className="pref-form">
          <div className="pref-heading row">
            <span>{first ? winter ? 'Skróty' : 'Personalizacja' : 'Profil · ' + (user === 'max' ? 'Max' : 'Ola')}</span>
            <button type="button" className="plain" onClick={close}>{first ? 'Pomiń' : 'Anuluj'}</button>
          </div>
          <fieldset>
            <legend className={winter ? 'sr-only' : undefined}>Co chcesz robić najczęściej?</legend>
            <div className="pref-choices">
              {activities.map(({ id, label, Icon }) => (
                <button key={id} type="button" aria-pressed={choices.actions.includes(id)} onClick={() => {
                  const actions = toggle(choices.actions, id)
                  setChoices({ ...choices, actions })
                  setPlace(actions.includes(id) ? id : actions.at(-1) ?? 'idle')
                }}>
                  {winter ? <ChoiceArt id={id} /> : <Icon aria-hidden />}{label}
                  {choices.actions.includes(id) && <Check className="pref-check" aria-hidden />}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>{winter ? 'Kategorie' : 'Jakie produkty Cię interesują?'}</legend>
            <div className="pref-choices categories">
              {interests.map(({ id, label, Icon }) => (
                <button key={id} type="button" aria-pressed={choices.interests.includes(id)} onClick={() => {
                  const interests = toggle(choices.interests, id)
                  setChoices({ ...choices, interests })
                  setProduct(interests.includes(id) ? id : interests.at(-1))
                  setPlace(interests.length ? 'buy' : choices.actions.at(-1) ?? 'idle')
                }}>
                  {winter ? <ChoiceArt id={id} /> : <Icon aria-hidden />}{label}
                  {winter && choices.interests.includes(id) && <Check className="pref-check" aria-hidden />}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="pref-used">
            <input type="checkbox" checked={choices.includeUsed} onChange={event => {
              setChoices({ ...choices, includeUsed: event.currentTarget.checked })
            }} />
            <span><span className={winter ? 'sr-only' : undefined}>Uwzględnij produkty </span>używane i odnowione</span>
          </label>
          <div className="pref-actions">
            <button className="pref-save" type="button" onClick={() => save(choices)}>
              {first ? 'Przejdź do asystenta' : 'Zapisz ustawienia'}<ArrowRight />
            </button>
            {first ? <button className="plain" type="button" onClick={() => apply(sampleSettings)}>
              <WandSparkles />Wypełnij przykładowymi danymi
            </button> : <button className="plain" type="button" onClick={() => apply(defaults)}>Przywróć ustawienia początkowe</button>}
          </div>
        </div>
      </div>
    </dialog>
  )
}
