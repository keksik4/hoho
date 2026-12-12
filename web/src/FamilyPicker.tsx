import { t } from './i18n.ts'
import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, ArrowRight, BookOpen, Cat, Check, Cpu, Gamepad2, Heart, House, Music2, PawPrint, Pencil, Plane, Plus, Sparkles, Trash2, Trophy } from 'lucide-react'
import { giftInterests, type GiftInterest } from '../../shared/shop.ts'
import { FamilyPortrait, type PortraitId } from './FamilyPortrait.tsx'
import { FamilyFigure } from './FamilyFigure.tsx'
import { FamilyPine } from './FamilyPine.tsx'
import { giftProfile } from './giftProfile.ts'
import { clearProductHistory, forgetProducts, recentProducts } from './giftHistory.ts'
import { familyName, focusName } from './familyLabels.ts'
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

function interestLabels() {
  return {
    music: [t('Muzyka', 'Music'), Music2], reading: [t('Czytanie', 'Reading'), BookOpen], travel: [t('Podróże', 'Travel'), Plane],
    sport: [t('Sport', 'Sports'), Trophy], gaming: [t('Gry', 'Gaming'), Gamepad2], home: [t('Dom', 'Home'), House],
    tech: [t('Technologia', 'Tech'), Cpu], pets: [t('Psy', 'Dogs'), PawPrint], cats: [t('Koty', 'Cats'), Cat],
  } as const
}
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
function genderName(gender: typeof genders[number]) {
  return t(gender, gender === 'Kobieta' ? 'Female' : gender === 'Mężczyzna' ? 'Male' : 'Other')
}

function describe(person: GiftPerson, demo: boolean) {
  const tags = interestLabels()
  const { age, gender, description, interests } = person
  const years = age === undefined ? undefined : age + t(
    age === 1 ? ' rok' : plurals.select(age) === 'few' ? ' lata' : ' lat', age === 1 ? ' year' : ' years')
  const demoText: Record<string, string> = {
    dad: 'Runs and listens to music', mom: 'Enjoys concerts and festivals', ola: 'Loves music and games',
  }
  const topics = (demo && description ? t(description, demoText[person.id] ?? description) : description)
    || interests.map(t => tags[t][0]).join(' · ') || t('Różne pomysły', 'A mix of ideas')
  return [years, gender && genderName(gender), topics].filter(Boolean).join(' · ')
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
    <button className="family-plus" data-label={t('Dla kogo?', 'Who for?')} type="button" ref={button} aria-haspopup="dialog"
      title={t('Dla kogo szukasz prezentu?', 'Who is the gift for?')} aria-label={t('Dla kogo szukasz prezentu?', 'Who is the gift for?')} aria-expanded={opened}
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
  const tags = interestLabels()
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
    else if (ids.length === maxSelected) warn(t('Możesz wybrać do 8 osób naraz.', 'Choose up to 8 people at a time.'))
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
    if (!name) return warn(t('Wpisz imię lub pseudonim.', 'Enter a name or nickname.'))
    if (edit.age !== undefined && (!Number.isSafeInteger(edit.age) || edit.age < 0 || edit.age > 120)) {
      return warn(t('Wpisz wiek od 0 do 120 lat albo zostaw puste pole.', 'Enter an age from 0 to 120 or leave it blank.'))
    }
    if (people.some(p => p.id !== edit.id && p.name.toLocaleLowerCase('pl') === name.toLocaleLowerCase('pl'))) {
      return warn(t('Taką osobę już masz. Wpisz inny pseudonim.', 'That name is taken. Try a different nickname.'))
    }
    if (!ids.includes(edit.id) && ids.length === maxSelected) return warn(t('Odznacz jedną osobę, żeby wybrać kolejną.', 'Deselect someone before adding another person.'))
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
          aria-label={edit ? t('Wróć do bliskich', 'Back to people') : t('Wróć do czatu bez zmian', 'Back to chat without saving')}><ArrowLeft aria-hidden />{t('Wróć', 'Back')}</button>}
        <div>
          <h2 id={title} tabIndex={-1}>{edit
            ? edit.id ? t('Edytuj profil', 'Edit profile') : t('Dodaj osobę', 'Add person')
            : <>{t('Dla kogo szukasz', 'Who is the')} <em>{t('prezentu?', 'gift for?')}</em></>}</h2>
          <p>{presentation ? t('Pokaz · wybór osoby i jej zainteresowań', 'Demo · choosing a person and their interests') : edit ? t('Wystarczy imię lub pseudonim. Dane profilu zostają w tej karcie.', 'Just a name or nickname is enough. Profile details stay in this tab.') : t('Wybierz jedną lub kilka osób. Każda dostanie własne propozycje.', 'Choose one or more people to see gift ideas for each of them.')}</p>
        </div>
        <span className="family-total" aria-live="polite"><Heart aria-hidden fill={ids.length ? 'currentColor' : 'none'} />{ids.length} / {maxSelected}</span>
      </header>
      {edit ? <form className="family-form" onSubmit={e => { e.preventDefault(); e.stopPropagation(); save() }}>
        <div className="family-edit-head">
          <div className="family-edit-figure"><FamilyFigure person={edit.person} /></div>
          <label>{t('Imię lub pseudonim', 'Name or nickname')}
            <input value={edit.name} maxLength={24} placeholder={t('np. Ania', 'e.g. Ania')} autoComplete="off" aria-required="true"
              onChange={e => { warn(''); setEdit({ ...edit, name: e.target.value }) }} />
          </label>
        </div>
        <div className="family-attributes">
          <label>{t('Wiek', 'Age')}
            <input type="number" min={0} max={120} step={1} value={edit.age ?? ''} inputMode="numeric"
              placeholder={t('W latach', 'Years')} autoComplete="off" onChange={event => {
                warn('')
                setEdit({ ...edit, age: event.target.value ? event.target.valueAsNumber : undefined })
              }} />
          </label>
          <label>{t('Płeć', 'Gender')}
            <select value={edit.gender ?? ''} autoComplete="off" onChange={event => {
              warn('')
              setEdit({ ...edit, gender: genders.find(value => value === event.target.value) })
            }}>
              <option value="">{t('Nie podano', 'Not specified')}</option>
              {genders.map(value => <option key={value} value={value}>{genderName(value)}</option>)}
            </select>
          </label>
        </div>
        <div className="family-description">
          <label htmlFor="family-likes">{t('Co lubi?', 'What do they like?')}</label>
          <textarea id="family-likes" rows={3} value={edit.description ?? ''} maxLength={360}
            autoComplete="off" spellCheck={false} aria-describedby="family-match"
            placeholder={t('Np. Czyta kryminały, uwielbia kawę i weekendy w górach.', 'For example, they love crime novels, coffee and weekends in the mountains.')}
            onChange={e => { warn(''); setEdit({ ...edit, description: e.target.value }) }} />
          <div className="family-feedback">
            <span id="family-match">{!edit.description?.trim() && !edit.interests.length ? t('Bez opisu i tematów zaproponuję różne prezenty.', 'Leave these blank for a mix of gift ideas.')
              : profile?.general ? t('Nie rozpoznaję tematu. Zaproponuję różne prezenty.', 'I don’t recognize that topic. I’ll suggest a mix of gifts.')
              : profile?.focus.length ? t('Sprawdzę m.in. ', 'I’ll look for ') + profile.focus.map(focusName).join(', ') + '.'
              : t('Wybrane tematy · ', 'Selected topics · ') + profile?.interests.map(t => tags[t][0].toLocaleLowerCase('pl')).join(', ')}</span>
            <span aria-hidden>{edit.description?.length ?? 0}/360</span>
          </div>
        </div>
        <fieldset><legend>{t('Tematy', 'Interests')} <small>{t('Opcjonalnie, do 4', 'Optional, up to 4')}</small></legend>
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
          <summary>{t('Ostatnie wyszukiwania', 'Recent searches')} ({recent.length})</summary>
          <ol>{recent.map(product => <li key={product} title={product}>{product}</li>)}</ol>
          <button type="button" onClick={() => { forgetProducts(owner, edit.id); setRecent([]) }}>
            <Trash2 aria-hidden />{t('Wyczyść historię', 'Clear history')}
          </button>
        </details>}
        <div className="family-actions">
          {edit.id && edit.person === 'add' && <button type="button" className="family-delete" onClick={remove}>
            <Trash2 />{deleted ? t('Potwierdź usunięcie', 'Confirm removal') : t('Usuń', 'Remove')}</button>}
          <button type="submit" className="family-primary"><Check />{edit.id ? t('Zapisz i wybierz', 'Save and select') : t('Dodaj i wybierz', 'Add and select')}</button>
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
                  aria-pressed={add ? undefined : chosen} aria-label={add ? t('Dodaj osobę', 'Add person') : familyName(person)}
                  aria-description={add ? undefined : describe(person, !!presentation)}
                  onClick={() => add ? editor(empty) : toggle(id)} onFocus={() => focus(id)}>
                  <span className="family-face"><FamilyFigure person={person.person} />{add && <Plus aria-hidden />}</span>
                  <span className="family-person-name">{chosen && <Check aria-hidden />}
                    <span>{add ? t('Dodaj', 'Add') : familyName(person)}</span></span>
                </button>
                {!add && active === id && !closing && <div className="family-hint">
                  <div><strong>{familyName(person)}</strong><span>{describe(person, !!presentation)}</span></div>
                  {!presentation && <button type="button" onClick={() => editor(person)} aria-label={t('Edytuj profil ', 'Edit profile for ') + familyName(person)}>
                    <Pencil aria-hidden />{t('Edytuj', 'Edit')}</button>}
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
              <div><strong>{familyName(detail)}</strong><p>{describe(detail, !!presentation)}</p></div>
              {!presentation && <button type="button" className="family-edit" aria-label={t('Edytuj osobę ', 'Edit person ') + familyName(detail)} onClick={() => editor(detail)}>
                <Pencil aria-hidden />{t('Edytuj', 'Edit')}</button>}
            </> : <p>{active === 'add' ? t('Dodaj bliską osobę i wybierz, co lubi.', 'Add someone and choose what they like.') : t('Wskaż osobę, żeby poznać jej zainteresowania.', 'Choose someone to see their interests.')}</p>}
          </div>
          <div className="family-actions">
            {!!ids.length && !presentation && <>
              <button type="button" className="family-clear" onClick={() => { setIds([]); focus(undefined); warn('') }}>{t('Wyczyść', 'Clear')}</button>
              <button type="button" className="family-suggest" disabled={closing} onClick={() => finish(true)}>
                <Sparkles aria-hidden />{t('Podsuń pomysły', 'Get gift ideas')}</button>
            </>}
            <button type="button" className="family-primary" disabled={closing || (!!presentation && ids.length !== 1)}
              onClick={() => finish()}>{ids.length ? t('Wybieram (', 'Select (') + ids.length + ')' : t('Wróć do czatu', 'Back to chat')}<ArrowRight aria-hidden /></button>
          </div>
        </footer>
      </>}
      {warning && <p className="family-warning" role="alert">{warning}</p>}
    </div>
  </dialog>
}
