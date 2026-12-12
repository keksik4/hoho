import { useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, ArrowRight, BookOpen, Check, Cpu, Gamepad2, Heart, House, Music2, PawPrint, Pencil, Plane, Plus, Trash2, Trophy, X } from 'lucide-react'
import { giftInterests, type GiftInterest } from '../../shared/shop.ts'
import { FamilyPortrait, type PortraitId } from './FamilyPortrait.tsx'
import './family-picker.css'

export type GiftPerson = {
  id: string
  name: string
  person: PortraitId
  interests: GiftInterest[]
}
type Props = {
  selected: GiftPerson[]
  onChange: (people: GiftPerson[]) => void
  disabled?: boolean
  paused?: boolean
  owner?: 'max' | 'ola'
}

const tags = {
  music: ['Muzyka', Music2], reading: ['Czytanie', BookOpen], travel: ['Podróże', Plane],
  sport: ['Sport', Trophy], gaming: ['Gry', Gamepad2], home: ['Dom', House],
  tech: ['Technologia', Cpu], pets: ['Psy', PawPrint],
} as const
const family: GiftPerson[] = [
  { id: 'uncle', name: 'Wujek', person: 'uncle', interests: ['travel', 'sport'] },
  { id: 'grandma', name: 'Babcia', person: 'grandma', interests: ['reading', 'home'] },
  { id: 'mom', name: 'Mama', person: 'mom', interests: ['home', 'music'] },
  { id: 'ola', name: 'Ola', person: 'ola', interests: ['music', 'gaming'] },
  { id: 'dog', name: 'Figa', person: 'dog', interests: ['pets'] },
  { id: 'dad', name: 'Tata', person: 'dad', interests: ['tech', 'sport'] },
  { id: 'aunt', name: 'Ciocia', person: 'aunt', interests: ['travel', 'reading'] },
  { id: 'grandpa', name: 'Dziadek', person: 'grandpa', interests: ['gaming', 'home'] },
]
const empty: GiftPerson = { id: '', name: '', person: 'add', interests: [] }
const describe = (person: GiftPerson) => person.interests.map(t => tags[t][0]).join(' · ')
const maxSelected = 8
// Per-tab, per-profile only. No local names are sent to merchants or the model.
const groups = new Map<string, GiftPerson[]>()
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function FamilyPicker({ selected, onChange, disabled, owner = 'max', paused = false }: Props) {
  const button = useRef<HTMLButtonElement>(null)
  const [opened, open] = useState(false)
  const [closing, close] = useState(false)
  function done(people?: GiftPerson[]) {
    if (people) onChange(people)
    close(false)
    open(false)
    requestAnimationFrame(() => button.current?.focus({ preventScroll: true }))
  }
  return <>
    <button className="family-plus" type="button" ref={button} aria-haspopup="dialog"
      title="Dla kogo szukasz prezentu?" aria-label="Dla kogo szukasz prezentu?" aria-expanded={opened}
      data-testid="family-picker" disabled={disabled} onClick={() => open(true)}>
      {selected.slice(0, 3).map(p => <span className="family-mini" key={p.id}><FamilyPortrait person={p.person} /></span>)}
      {selected.length > 3 && <span className="family-count">+{selected.length - 3}</span>}
      <Plus aria-hidden />
    </button>
    {opened && !disabled && createPortal(
      <FamilyDialog key={owner} owner={owner} selected={selected} closing={closing}
        paused={paused} done={done} beginClose={() => close(true)} anchor={button.current} />,
      document.body)}
  </>
}

function FamilyDialog({ selected, owner, paused, done, closing, beginClose, anchor }: {
  selected: GiftPerson[]; owner: string; paused: boolean; closing: boolean; beginClose: () => void
  done: (people?: GiftPerson[]) => void; anchor: HTMLButtonElement | null
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const section = useRef<HTMLDivElement>(null)
  const title = useId()
  const [people, store] = useState(() => groups.get(owner) ?? family)
  const [ids, setIds] = useState(() => selected.map(p => p.id))
  const [active, focus] = useState<string>()
  const [edit, setEdit] = useState<GiftPerson>()
  const [warning, warn] = useState('')
  const [deleted, setDeleted] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const chosen = ids.map(id => people.find(p => p.id === id)).filter((p): p is GiftPerson => !!p)
  const detail = people.find(p => p.id === active) ?? chosen.at(-1)
  const still = paused || reduced()
  useLayoutEffect(() => {
    const element = dialog.current!
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.showModal()
    element.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
    return () => {
      clearTimeout(timer.current)
      element.close()
      document.body.style.overflow = previous
    }
  }, [])
  useLayoutEffect(() => {
    if (edit) dialog.current?.querySelector('input')?.focus()
  }, [edit?.id])
  function toggle(id: string) {
    warn('')
    if (ids.includes(id)) setIds(ids.filter(item => item !== id))
    else if (ids.length === maxSelected) warn('Możesz wybrać do 8 osób naraz.')
    else setIds([...ids, id])
    focus(id)
  }
  function editor(person?: GiftPerson) {
    setEdit(person)
    warn('')
    setDeleted(false)
  }
  function save() {
    if (!edit) return
    const name = edit.name.trim().replace(/\s+/gu, ' ')
    if (!name || !edit.interests.length) return warn('Wpisz imię lub pseudonim i wybierz zainteresowanie.')
    if (people.some(p => p.id !== edit.id && p.name.toLocaleLowerCase('pl') === name.toLocaleLowerCase('pl'))) {
      return warn('Taką osobę już masz. Wpisz inny pseudonim.')
    }
    const p = { ...edit, id: edit.id || crypto.randomUUID(), name }
    store(edit.id ? people.map(x => x.id === p.id ? p : x) : [...people, p])
    editor()
    if (!ids.includes(p.id)) toggle(p.id)
    else focus(p.id)
  }
  function remove() {
    if (!edit) return
    if (!deleted) return setDeleted(true)
    store(people.filter(p => p.id !== edit.id))
    setIds(ids.filter(id => id !== edit.id))
    editor()
    focus(undefined)
  }
  function finish() {
    if (closing) return
    groups.set(owner, people)
    if (still || !anchor || !section.current || !chosen.length) return done(chosen)
    const target = anchor.getBoundingClientRect()
    const sources = [...section.current.querySelectorAll<HTMLElement>('[aria-pressed=true]')]
    const center = { x: target.left + target.width / 2, y: target.top + target.height / 2 }
    beginClose()
    sources.forEach((card, i) => {
      const current = card.getBoundingClientRect()
      const x = center.x - current.x - current.width / 2
      const y = center.y - current.y - current.height / 2
      card.animate([
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        { transform: 'translate(' + x * .26 + 'px, ' + (y * .1 - 37) + 'px) scale(.8)', opacity: 1, offset: .36 },
        { transform: 'translate(' + x + 'px, ' + y + 'px) scale(.18)', opacity: 0 },
      ], { duration: 460, delay: i * 18, easing: 'cubic-bezier(.44,.04,.68,1)', fill: 'forwards' })
    })
    timer.current = window.setTimeout(() => done(chosen), 442 + sources.length * 18)
  }
  return <dialog className="family-dialog" ref={dialog} aria-labelledby={title} data-still={still} data-exit={closing}
    onCancel={e => { e.preventDefault(); if (!closing) { if (edit) editor(); else done() } }}
    onClick={e => { if (e.target === e.currentTarget && !closing) done() }}>
    <div className="family-inner">
      <header className="family-header">
        {edit && <button type="button" onClick={() => editor()} aria-label="Wróć do bliskich"><ArrowLeft /></button>}
        <div><h2 id={title} tabIndex={-1}>{edit ? edit.id ? 'Zainteresowania' : 'Dodaj osobę' : 'Dla kogo szukasz prezentu?'}</h2>
          <p>{edit ? 'Imię zostaje w tej karcie przeglądarki.' : 'Wybierz jedną lub kilka osób. Każda dostanie własne propozycje.'}</p>
        </div>
        <button type="button" onClick={() => done()} disabled={closing} aria-label="Zamknij wybór osób"><X /></button>
      </header>
      {edit ? <form className="family-form" onSubmit={e => { e.preventDefault(); save() }}>
        <label>Imię lub pseudonim
          <input value={edit.name} maxLength={24} placeholder="np. Ania" autoComplete="off"
            onChange={e => { warn(''); setEdit({ ...edit, name: e.target.value }) }} />
        </label>
        <fieldset><legend>Co lubi? <small>Wybierz do 4</small></legend>
          {giftInterests.map(t => {
            const [label, Icon] = tags[t]
            const on = edit.interests.includes(t)
            return <button key={t} type="button" aria-pressed={on} disabled={!on && edit.interests.length === 4}
              onClick={() => { warn(''); setEdit({ ...edit, interests: on
                ? edit.interests.filter(x => x !== t) : [...edit.interests, t] }) }}>
              <Icon aria-hidden />{label}
            </button>
          })}
        </fieldset>
        <div className="family-actions">
          {edit.id && edit.person === 'add' && <button type="button" className="family-delete" onClick={remove}>
            <Trash2 />{deleted ? 'Potwierdź usunięcie' : 'Usuń'}</button>}
          <button type="submit" className="family-primary"><Check />{edit.id ? 'Zapisz i wybierz' : 'Dodaj i wybierz'}</button>
        </div>
      </form> : <>
        <div ref={section} className="family-people" onPointerLeave={() => focus(undefined)}>
          <div className="family-cast">
            {people.slice(0, family.length).map((person, i) =>
              <button type="button" key={person.id} data-person={person.id} aria-pressed={ids.includes(person.id)}
                aria-label={person.name} aria-description={describe(person)} onClick={() => toggle(person.id)}
                onPointerEnter={() => focus(person.id)} onFocus={() => focus(person.id)}
                style={{ animationDelay: still ? '0ms' : Math.abs(i * 2 - 7) * 24 + 'ms' }}>
                <span className="family-face"><FamilyPortrait person={person.person} /></span>
                <span className="family-person-name">{ids.includes(person.id) && <Check aria-hidden />}
                  <span>{person.name}</span></span>
              </button>)}
          </div>
          <div className="family-extra">
            {people.slice(family.length).map(p => <button key={p.id} type="button" aria-pressed={ids.includes(p.id)}
              onClick={() => toggle(p.id)} onFocus={() => focus(p.id)} onPointerEnter={() => focus(p.id)}>
              {ids.includes(p.id) ? <Check /> : <Heart />}<span>{p.name}</span></button>)}
            <button type="button" onClick={() => editor(empty)} disabled={ids.length === maxSelected || people.length >= 24}>
              <span className="family-guest"><FamilyPortrait person="add" /></span>Dodaj osobę</button>
          </div>
        </div>
        <footer className="family-footer">
          <div className="family-selection" aria-live="polite">
            {detail ? <>
              <span><FamilyPortrait person={detail.person} /></span>
              <div><strong>{detail.name}</strong><p>{describe(detail)}</p></div>
              <button type="button" className="family-edit" aria-label={'Edytuj profil ' + detail.name} onClick={() => editor(detail)}>
                <Pencil aria-hidden /></button>
            </> : <p>Wskaż osobę, żeby poznać jej zainteresowania.</p>}
          </div>
          <div className="family-actions">
            {!!ids.length && <button type="button" className="family-clear" onClick={() => { setIds([]); focus(undefined); warn('') }}>Wyczyść</button>}
            <button type="button" className="family-primary" disabled={closing}
              onClick={finish}>{ids.length ? 'Wybieram (' + ids.length + ')' : 'Wróć do czatu'}<ArrowRight aria-hidden /></button>
          </div>
        </footer>
      </>}
      {warning && <p className="family-warning" role="alert">{warning}</p>}
    </div>
  </dialog>
}
