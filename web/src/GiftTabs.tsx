import { familyName } from './familyLabels.ts'
import { t } from './i18n.ts'
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronLeft, ChevronRight, CircleAlert, LoaderCircle, Minus } from 'lucide-react'
import type { GiftPerson } from './FamilyPicker.tsx'
import { FamilyPortrait } from './FamilyPortrait.tsx'
import './gift-tabs.css'

function tabStatuses() {
  return {
    loading: [t('Szukam prezentów', 'Looking for gifts'), LoaderCircle],
    ready: [t('Propozycje gotowe', 'Gift ideas ready'), Check],
    empty: [t('Brak propozycji', 'No gift ideas found'), Minus],
    error: [t('Nie udało się wyszukać prezentów', 'Gift search failed'), CircleAlert],
  } as const
}

type Props = {
  people: GiftPerson[]
  states: (keyof ReturnType<typeof tabStatuses>)[]
  current: number
  onChoose: (index: number) => void
  id: string
}

export function GiftTabs({ people, states, current, onChoose, id }: Props) {
  const status = tabStatuses()
  const strip = useRef<HTMLDivElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [overflow, setOverflow] = useState(false)
  const [before, setBefore] = useState(false)
  const [after, setAfter] = useState(false)
  const active = people[current] ? current : 0

  function edges() {
    const view = viewport.current!
    setBefore(view.scrollLeft > 1)
    setAfter(view.scrollWidth - view.scrollLeft - view.clientWidth > 1)
  }

  // Move just the strip. Scrolling the whole page would hide the results on phones.
  useLayoutEffect(() => {
    const root = strip.current
    const track = list.current
    const view = viewport.current
    if (!root || !track || !view) return
    const align = () => {
      const tab = track.children[active] as HTMLButtonElement
      setOverflow(track.offsetWidth > root.clientWidth)
      track.style.setProperty('--tab-x', tab.offsetLeft + 'px')
      track.style.setProperty('--tab-w', tab.offsetWidth + 'px')
      view.scrollTo({ left: tab.offsetLeft + (tab.offsetWidth - view.clientWidth) / 2 })
      edges()
    }
    align()
    const observer = new ResizeObserver(align)
    observer.observe(view)
    observer.observe(track)
    return () => observer.disconnect()
  }, [active, people.length])

  function navigate(event: KeyboardEvent, index: number) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const count = people.length
    let target: number
    switch (event.key) {
      case 'ArrowLeft': target = (index + count - 1) % count; break
      case 'ArrowRight': target = (index + 1) % count; break
      case 'Home': target = 0; break
      case 'End': target = count - 1; break
      default: return
    }
    event.preventDefault()
    const next = list.current!.children[target] as HTMLButtonElement
    next.focus({ preventScroll: true })
    if (target !== active) onChoose(target)
  }

  function pan(direction: number) {
    const view = viewport.current!
    view.scrollBy({ left: direction * view.clientWidth * .8 })
  }

  if (!people.length) return null
  return <div className="gift-tabs" ref={strip}>
    {overflow && <button className="gift-tabs-pan" type="button" aria-label={t('Przewiń osoby w lewo', 'Scroll people left')}
      tabIndex={-1} disabled={!before} onClick={() => pan(-1)}><ChevronLeft aria-hidden /></button>}
    <div className="gift-tabs-viewport" ref={viewport} onScroll={edges} data-before={before} data-after={after}>
      <div role="tablist" aria-label={t('Prezenty dla bliskich', 'Gifts for loved ones')} className="gift-tabs-list" ref={list}>
        {people.map((guest, index) => {
          const { id: key, person } = guest
          const name = familyName(guest)
          const state = states[index] ?? 'loading'
          const [label, Icon] = status[state]
          const selected = index === active
          const description = id + '-status-' + index
          return <button type="button" role="tab" key={key} id={id + '-tab-' + index}
            className="gift-tab" aria-label={name} title={name + ' · ' + label}
            aria-selected={selected} tabIndex={selected ? 0 : -1}
            aria-controls={id + '-panel-' + index} aria-describedby={description}
            onClick={() => onChoose(index)} onKeyDown={event => navigate(event, index)}>
            <span className="gift-tab-face" aria-hidden>
              {person === 'add' ? <span className="gift-tab-initial" data-initial={Array.from(name)[0]?.toLocaleUpperCase('pl')} />
                : <FamilyPortrait person={person} />}
              <span className="gift-tab-badge" key={state} data-state={state}><Icon /></span>
            </span>
            <span className="gift-tab-name" dir="auto">{name}</span>
            <span hidden id={description}>{label}</span>
          </button>
        })}
      </div>
    </div>
    {overflow && <button className="gift-tabs-pan" type="button" aria-label={t('Przewiń osoby w prawo', 'Scroll people right')}
      tabIndex={-1} disabled={!after} onClick={() => pan(1)}><ChevronRight aria-hidden /></button>}
  </div>
}
