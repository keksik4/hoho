import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Backpack, BookOpen, Check, Gift, Headphones, LampDesk, ShoppingBag, Speaker, Ticket, WandSparkles } from 'lucide-react'
import type { Account, Stop } from './logic.ts'
import type { Category, Preferences } from './preferences.ts'
import { defaults, sampleSettings } from './preferences.ts'
import { AgentJourney } from './art/AgentJourney.tsx'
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
}

function toggle<T extends string>(choices: T[], id: T) {
  return choices.includes(id) ? choices.filter(value => value !== id) : [...choices, id]
}

export function PreferencesDialog({ first, user, value, save, close, paused }: Props) {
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
    <dialog className="preferences" aria-labelledby="pref-title" ref={box} onCancel={close}>
      <div className="pref-layout">
        <div className="pref-start">
          <div className="brand"><img src="/guard.svg" width="32" height="32" alt="" />Encore Guard</div>
          <div className="pref-welcome">
            <h2 id="pref-title">{first ? 'Od czego zaczynamy?' : 'Twoje ustawienia'}</h2>
            <p>Wybierz skróty i podpowiedzi dla swojego asystenta. Możesz je później zmienić w ustawieniach.</p>
          </div>
          <div className="pref-street">
            <AgentJourney destination={place} sender={user} product={product} paused={paused} />
          </div>
          <p>Płatności i karty są testowe. Nie podawaj danych osobowych ani numerów kart.</p>
        </div>
        <div className="pref-form">
          <div className="pref-heading row">
            <span>{first ? 'Personalizacja' : 'Profil · ' + (user === 'max' ? 'Max' : 'Ola')}</span>
            <button type="button" className="plain" onClick={close}>{first ? 'Pomiń' : 'Anuluj'}</button>
          </div>
          <fieldset>
            <legend>Co chcesz robić najczęściej?</legend>
            <div className="pref-choices">
              {activities.map(({ id, label, Icon }) => (
                <button key={id} type="button" aria-pressed={choices.actions.includes(id)} onClick={() => {
                  const actions = toggle(choices.actions, id)
                  setChoices({ ...choices, actions })
                  setPlace(actions.includes(id) ? id : actions.at(-1) ?? 'idle')
                }}>
                  <Icon />{label}{choices.actions.includes(id) && <Check className="pref-check" />}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Jakie produkty Cię interesują?</legend>
            <div className="pref-choices categories">
              {interests.map(({ id, label, Icon }) => (
                <button key={id} type="button" aria-pressed={choices.interests.includes(id)} onClick={() => {
                  const interests = toggle(choices.interests, id)
                  setChoices({ ...choices, interests })
                  setProduct(interests.includes(id) ? id : interests.at(-1))
                  setPlace(interests.length ? 'buy' : choices.actions.at(-1) ?? 'idle')
                }}>
                  <Icon />{label}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="pref-used">
            <input type="checkbox" checked={choices.includeUsed} onChange={event => {
              setChoices({ ...choices, includeUsed: event.currentTarget.checked })
            }} />
            Uwzględnij produkty używane i odnowione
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
