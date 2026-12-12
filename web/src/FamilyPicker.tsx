import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, ArrowRight, BookOpen, Cat, Check, Cpu, Gamepad2, Heart, House, Music2, PawPrint, Pencil, Plane, Plus, Sparkles, Trash2, Trophy } from 'lucide-react'
import { giftInterests, type GiftInterest } from '../../shared/shop.ts'
import { FamilyPortrait, type PortraitId } from './FamilyPortrait.tsx'
import { FamilyFigure } from './FamilyFigure.tsx'
import { FamilyPine } from './FamilyPine.tsx'
import { giftProfile } from './giftProfile.ts'
import { clearProductHistory, forgetProducts, recentProducts } from './giftHistory.ts'
import { focusLabels } from '../../shared/giftTopics.ts'
import './family-picker.css'
import './family-scene.css'

const genders = ['Kobieta', 'Mężczyzna', 'Inna'] as const
export type GiftPerson = {
  id: string
  name: string
  person: PortraitId
  interests: GiftInterest[]
  description?: string
  age?: number
  gender?: typeof genders[number]
}
type Props = {
  selected: GiftPerson[]
  onChange: (people: GiftPerson[]) => void
  onSuggest?: (people: GiftPerson[]) => void
  disabled?: boolean
  paused?: boolean
  owner?: 'max' | 'ola'
  presentation?: { controls: ReactNode; host: HTMLElement }
}

const tags = {
  music: ['Muzyka', Music2], reading: ['Czytanie', BookOpen], travel: ['Podróże', Plane],
  sport: ['Sport', Trophy], gaming: ['Gry', Gamepad2], home: ['Dom', House],
  tech: ['Technologia', Cpu], pets: ['Psy', PawPrint], cats: ['Koty', Cat],
} as const
const family: GiftPerson[] = [
  { id: 'uncle', name: 'Wujek', person: 'uncle', interests: ['travel', 'sport'] },
  { id: 'grandma', name: 'Babcia', person: 'grandma', interests: ['reading', 'home'] },
  { id: 'mom', name: 'Mama', person: 'mom', interests: ['home', 'music'] },
  { id: 'ola', name: 'Ola', person: 'ola', interests: ['music', 'gaming'] },
  { id: 'dog', name: 'Figa', person: 'dog', interests: ['pets'] },
  { id: 'cat', name: 'Rudy', person: 'cat', interests: ['cats'] },
  { id: 'dad', name: 'Tata', person: 'dad', interests: ['tech', 'sport'] },
  { id: 'aunt', name: 'Ciocia', person: 'aunt', interests: ['travel', 'reading'] },
  { id: 'grandpa', name: 'Dziadek', person: 'grandpa', interests: ['gaming', 'home'] },
]
const empty: GiftPerson = { id: '', name: '', person: 'add', interests: [] }
// Only this cast is used for automatic presentations. Never show the presenter's
// own edits or write the sample profile back into their local family.
const cast: GiftPerson[] = family.map(person => {
  if (person.id === 'dad') return { ...person, interests: ['sport', 'music'], description: 'Biega i słucha muzyki' }
  if (person.id === 'mom') return { ...person, interests: ['music'], description: 'Lubi koncerty i festiwale' }
  if (person.id === 'ola') return { ...person, description: 'Uwielbia muzykę i gry' }
  return person
})
const plurals = new Intl.PluralRules('pl-PL')
function describe(person: GiftPerson) {
  const { age, gender, description, interests } = person
  const years = age === undefined ? undefined : age + (age === 1 ? ' rok' : plurals.select(age) === 'few' ? ' lata' : ' lat')
  const topics = description || interests.map(t => tags[t][0]).join(' · ') || 'Różne pomysły'
  return [years, gender, topics].filter(Boolean).join(' · ')
}

// Keep optional personal details in the local editor. General suggestions are
// a search fallback, never saved as interests the person selected.
function searchProfile(person: GiftPerson): GiftPerson {
  const { id, person: portrait, name, description, interests } = person
  return {
    id, name, person: portrait, description,
    interests: interests.length || description?.trim() ? interests : ['home', 'gaming', 'music', 'reading'],
  }
}
const maxSelected = 8
// Per-tab, per-profile only. No local names are sent to merchants or the model.
const groups = new Map<string, GiftPerson[]>()
export function clearGiftProfiles() { groups.clear(); clearProductHistory() }
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function FamilyPicker({ selected, onChange, onSuggest, disabled, owner = 'max', paused = false, presentation }: Props) {
  const button = useRef<HTMLButtonElement>(null)
  const [opened, open] = useState(false)
  const [closing, close] = useState(false)
  function done(people?: GiftPerson[], suggest = false) {
    if (people) (suggest && onSuggest ? onSuggest : onChange)(people.map(searchProfile))
    close(false)
    open(false)
    requestAnimationFrame(() => {
      if (suggest) {
        const budget = document.querySelector<HTMLInputElement>('#budget')
        if (budget) { budget.focus(); budget.select(); return }
      }
      button.current?.focus({ preventScroll: true })
    })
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
      <FamilyScreen key={owner} owner={owner} selected={selected} closing={closing} presentation={presentation}
        paused={paused} done={done} beginClose={() => close(true)} anchor={button.current} />,
      presentation?.host ?? document.body)}
  </>
}

function FamilyScreen({ selected, owner, paused, done, closing, beginClose, anchor, presentation }: {
  selected: GiftPerson[]; owner: 'max' | 'ola'; paused: boolean; closing: boolean; beginClose: () => void
  done: (people?: GiftPerson[], suggest?: boolean) => void; anchor: HTMLButtonElement | null
  presentation?: Props['presentation']
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const section = useRef<HTMLDivElement>(null)
  const title = useId()
  const [people, store] = useState(() => presentation ? cast : groups.get(owner) ?? family)
  const [ids, setIds] = useState(() => selected.map(p => p.id))
  const [active, focus] = useState<string>()
  const [edit, setEdit] = useState<GiftPerson>()
  const [recent, setRecent] = useState<readonly string[]>([])
  const profile = edit && giftProfile(edit)
  const [warning, warn] = useState('')
  const [deleted, setDeleted] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const chosen = ids.map(id => people.find(p => p.id === id)).filter((p): p is GiftPerson => !!p)
  const detail = active === 'add' ? undefined : people.find(p => p.id === active) ?? chosen.at(-1)
  const activeSlot = active === 'add' ? 9 : family.findIndex(p => p.id === active)
  const still = paused || reduced()
  useLayoutEffect(() => {
    const element = dialog.current!
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const rect = anchor?.getBoundingClientRect()
    if (rect) {
      element.style.setProperty('--from-x', rect.left + rect.width * .5 + 'px')
      element.style.setProperty('--from-y', rect.top + rect.height * .5 + 'px')
    }
    element.showModal()
    element.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
    return () => {
      clearTimeout(timer.current)
      element.close()
      document.body.style.overflow = previous
    }
  }, [anchor])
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
    setRecent(person?.id ? recentProducts(owner, person.id) : [])
    warn('')
    setDeleted(false)
  }
  function save() {
    if (!edit) return
    const name = edit.name.trim().replace(/\s+/gu, ' ')
    const description = edit.description?.trim().replace(/\s+/gu, ' ') ?? ''
    if (!name) return warn('Wpisz imię lub pseudonim.')
    if (edit.age !== undefined && (!Number.isSafeInteger(edit.age) || edit.age < 0 || edit.age > 120)) {
      return warn('Wpisz wiek od 0 do 120 lat albo zostaw puste pole.')
    }
    if (people.some(p => p.id !== edit.id && p.name.toLocaleLowerCase('pl') === name.toLocaleLowerCase('pl'))) {
      return warn('Taką osobę już masz. Wpisz inny pseudonim.')
    }
    if (!ids.includes(edit.id) && ids.length === maxSelected) return warn('Odznacz jedną osobę, żeby wybrać kolejną.')
    const p = { ...edit, id: edit.id || crypto.randomUUID(), name, description }
    store(edit.id ? people.map(x => x.id === p.id ? p : x) : [...people, p])
    editor()
    if (!ids.includes(p.id)) toggle(p.id)
    else focus(p.id)
  }
  function remove() {
    if (!edit) return
    if (!deleted) return setDeleted(true)
    forgetProducts(owner, edit.id)
    store(people.filter(p => p.id !== edit.id))
    setIds(ids.filter(id => id !== edit.id))
    editor()
    focus(undefined)
  }
  function finish(suggest = false) {
    if (closing) return
    if (!presentation) groups.set(owner, people)
    if (still || !anchor || !section.current || !chosen.length) return done(chosen, suggest)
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
    timer.current = window.setTimeout(() => done(chosen, suggest), 450 + sources.length * 18)
  }
  const back = () => { if (!closing) { if (edit) editor(); else done() } }
  const mainCast = people.slice(0, family.length)
  const custom = people.slice(family.length)
  return <dialog className="family-dialog" ref={dialog} aria-labelledby={title} data-still={still} data-exit={closing}
    data-presentation={!!presentation} onCancel={e => { e.preventDefault(); if (!presentation) back() }}>
    <div className="family-inner">
      <header className="family-header">
        {presentation ? presentation.controls : <button type="button" className="family-back" onClick={back} disabled={closing}
          aria-label={edit ? 'Wróć do bliskich' : 'Wróć do czatu bez zmian'}><ArrowLeft aria-hidden />Wróć</button>}
        <div>
          <h2 id={title} tabIndex={-1}>{edit
            ? edit.id ? 'Edytuj profil' : 'Dodaj osobę'
            : <>Dla kogo szukasz <em>prezentu?</em></>}</h2>
          <p>{presentation ? 'Pokaz · wybór osoby i jej zainteresowań' : edit ? 'Wystarczy imię lub pseudonim. Dane profilu zostają w tej karcie.' : 'Wybierz jedną lub kilka osób. Każda dostanie własne propozycje.'}</p>
        </div>
        <span className="family-total" aria-live="polite"><Heart aria-hidden fill={ids.length ? 'currentColor' : 'none'} />{ids.length} / {maxSelected}</span>
      </header>
      {edit ? <form className="family-form" onSubmit={e => { e.preventDefault(); e.stopPropagation(); save() }}>
        <div className="family-edit-head">
          <div className="family-edit-figure"><FamilyFigure person={edit.person} /></div>
          <label>Imię lub pseudonim
            <input value={edit.name} maxLength={24} placeholder="np. Ania" autoComplete="off" aria-required="true"
              onChange={e => { warn(''); setEdit({ ...edit, name: e.target.value }) }} />
          </label>
        </div>
        <div className="family-attributes">
          <label>Wiek
            <input type="number" min={0} max={120} step={1} value={edit.age ?? ''} inputMode="numeric"
              placeholder="W latach" autoComplete="off" onChange={event => {
                warn('')
                setEdit({ ...edit, age: event.target.value ? event.target.valueAsNumber : undefined })
              }} />
          </label>
          <label>Płeć
            <select value={edit.gender ?? ''} autoComplete="off" onChange={event => {
              warn('')
              setEdit({ ...edit, gender: genders.find(value => value === event.target.value) })
            }}>
              <option value="">Nie podano</option>
              {genders.map(value => <option key={value}>{value}</option>)}
            </select>
          </label>
        </div>
        <div className="family-description">
          <label htmlFor="family-likes">Co lubi?</label>
          <textarea id="family-likes" rows={3} value={edit.description ?? ''} maxLength={360}
            autoComplete="off" spellCheck={false} aria-describedby="family-match"
            placeholder="Np. Czyta kryminały, uwielbia kawę i weekendy w górach."
            onChange={e => { warn(''); setEdit({ ...edit, description: e.target.value }) }} />
          <div className="family-feedback">
            <span id="family-match">{!edit.description?.trim() && !edit.interests.length ? 'Bez opisu i tematów zaproponuję różne prezenty.'
              : profile?.general ? 'Nie rozpoznaję tematu. Zaproponuję różne prezenty.'
              : profile?.focus.length ? 'Sprawdzę m.in. ' + profile.focus.map(f => focusLabels[f]).join(', ') + '.'
              : 'Wybrane tematy · ' + profile?.interests.map(t => tags[t][0].toLocaleLowerCase('pl')).join(', ')}</span>
            <span aria-hidden>{edit.description?.length ?? 0}/360</span>
          </div>
        </div>
        <fieldset><legend>Tematy <small>Opcjonalnie, do 4</small></legend>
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
        {!!recent.length && <details className="family-history">
          <summary>Ostatnie wyszukiwania ({recent.length})</summary>
          <ol>{recent.map(product => <li key={product} title={product}>{product}</li>)}</ol>
          <button type="button" onClick={() => { forgetProducts(owner, edit.id); setRecent([]) }}>
            <Trash2 aria-hidden />Wyczyść historię
          </button>
        </details>}
        <div className="family-actions">
          {edit.id && edit.person === 'add' && <button type="button" className="family-delete" onClick={remove}>
            <Trash2 />{deleted ? 'Potwierdź usunięcie' : 'Usuń'}</button>}
          <button type="submit" className="family-primary"><Check />{edit.id ? 'Zapisz i wybierz' : 'Dodaj i wybierz'}</button>
        </div>
      </form> : <>
        <div ref={section} className="family-people">
          <div className="family-cast">
            <FamilyPine still={still} look={activeSlot < 0 ? 0 : (activeSlot - 4.5) / 4.5} />
            <div className="family-sky" aria-hidden="true">
              {Array.from({ length: 42 }, (_, i) => <i key={i} style={{
                left: (i * 43.86 + 3) % 100 + '%', top: (i * 29.37 + 2) % 85 + '%',
                animationDelay: -i * .27 + 's',
              }} />)}
            </div>
            {[...mainCast, empty].map((person, i) => {
              const add = !person.id
              const id = person.id || 'add'
              const chosen = ids.includes(id)
              return <div key={id} className="family-cell" data-slot={id} data-lit={active === id}
                onPointerEnter={e => { if (!presentation && e.pointerType !== 'touch') focus(id) }}
                onPointerLeave={e => { if (!presentation && e.pointerType !== 'touch') focus(undefined) }}
                onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) focus(undefined) }}
                style={{ '--ff-delay': i * -.73 + 's',
                  animationDelay: still ? '0ms' : Math.abs(i - 4.5) * 47 + 'ms' } as CSSProperties}>
                <button type="button" className="family-actor" data-person={id}
                  disabled={closing || (add && (ids.length === maxSelected || people.length >= 24))}
                  aria-pressed={add ? undefined : chosen} aria-label={add ? 'Dodaj osobę' : person.name}
                  aria-description={add ? undefined : describe(person)}
                  onClick={() => add ? editor(empty) : toggle(id)} onFocus={() => focus(id)}>
                  <span className="family-face"><FamilyFigure person={person.person} />{add && <Plus aria-hidden />}</span>
                  <span className="family-person-name">{chosen && <Check aria-hidden />}
                    <span>{add ? 'Dodaj' : person.name}</span></span>
                </button>
                {!add && active === id && !closing && <div className="family-hint">
                  <div><strong>{person.name}</strong><span>{describe(person)}</span></div>
                  {!presentation && <button type="button" onClick={() => editor(person)} aria-label={'Edytuj profil ' + person.name}>
                    <Pencil aria-hidden />Edytuj</button>}
                </div>}
              </div>
            })}
          </div>
          {!!custom.length && <div className="family-extra">
            {custom.map(p => <button key={p.id} type="button" aria-pressed={ids.includes(p.id)}
              onClick={() => toggle(p.id)} onFocus={() => focus(p.id)} onPointerEnter={() => focus(p.id)}>
              {ids.includes(p.id) ? <Check /> : <Heart />}<span>{p.name}</span></button>)}
          </div>}
        </div>
        <footer className="family-footer">
          <div className="family-selection">
            {detail ? <>
              <span><FamilyPortrait person={detail.person} /></span>
              <div><strong>{detail.name}</strong><p>{describe(detail)}</p></div>
              {!presentation && <button type="button" className="family-edit" aria-label={'Edytuj osobę ' + detail.name} onClick={() => editor(detail)}>
                <Pencil aria-hidden />Edytuj</button>}
            </> : <p>{active === 'add' ? 'Dodaj bliską osobę i wybierz, co lubi.' : 'Wskaż osobę, żeby poznać jej zainteresowania.'}</p>}
          </div>
          <div className="family-actions">
            {!!ids.length && !presentation && <>
              <button type="button" className="family-clear" onClick={() => { setIds([]); focus(undefined); warn('') }}>Wyczyść</button>
              <button type="button" className="family-suggest" disabled={closing} onClick={() => finish(true)}>
                <Sparkles aria-hidden />Podsuń pomysły</button>
            </>}
            <button type="button" className="family-primary" disabled={closing || (!!presentation && ids.length !== 1)}
              onClick={() => finish()}>{ids.length ? 'Wybieram (' + ids.length + ')' : 'Wróć do czatu'}<ArrowRight aria-hidden /></button>
          </div>
        </footer>
      </>}
      {warning && <p className="family-warning" role="alert">{warning}</p>}
    </div>
  </dialog>
}
