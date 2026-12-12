import { useId, useLayoutEffect, useRef } from 'react'
import { PencilLine, SearchX } from 'lucide-react'
import type { GiftPerson } from './FamilyPicker.tsx'
import type { Operation } from './useOperation.ts'
import type { Item } from '../../shared/shop.ts'
import { GiftTabs } from './GiftTabs.tsx'
import { CatalogResults } from './CatalogResults.tsx'
import { References } from './References.tsx'
import { Issue } from './ui.tsx'
import './gift-dashboard.css'

type Props = {
  people: GiftPerson[]
  operation: Operation
  cards: Item[]
  edit: () => void
  prepare: (id: string, title: string, limitGrosz: number) => void
}

export function GiftDashboard({ people, operation, cards, edit, prepare }: Props) {
  const id = useId()
  const dashboard = useRef<HTMLElement>(null)
  const { person, slots, select, retry, active } = operation.family
  const states = slots.map(slot => slot.status)
  const finished = states.filter(state => state !== 'loading').length
  const failed = states.filter(state => state === 'error').length
  useLayoutEffect(() => {
    dashboard.current?.querySelector<HTMLButtonElement>('[role=tab][aria-selected=true]')?.focus({ preventScroll: true })
  }, [])

  return <section className="gift-dashboard" aria-label="Pomysły na prezent" ref={dashboard}
    data-testid={active?.result ? 'decision' : undefined} data-decision={active?.result?.decision}
    data-reason={active?.result?.evidence.reason}>
    <div className="gift-navigation">
      <GiftTabs people={people} states={states} current={person} onChoose={select} id={id} />
      <button type="button" className="plain gift-edit" onClick={edit} aria-label="Zmień wybór">
        <PencilLine aria-hidden /><span>Zmień wybór</span>
      </button>
    </div>
    <div className={finished < slots.length ? 'gift-status' : 'sr-only'} role="status" aria-atomic="true">
      {finished < slots.length ? <>Jeszcze szukam · {finished} z {slots.length} gotowe</>
        : <>Zakończono {finished} z {slots.length} wyszukiwań.{failed > 0 && ' Nieudane próby ' + failed + '.'}</>}
    </div>
    {slots.map(({ request, result, error, status }, index) => {
      const current = index === person
      const guest = people[index]
      const budget = request.intent.kind === 'assist' ? request.intent.inspiration?.limitGrosz : undefined
      // An earlier suggestion can outlive a purchase. Never show credit from
      // a card that was transferred or spent since the search returned.
      const catalog = result?.catalog
      const limit = catalog?.limitGrosz && budget ? Math.min(catalog.limitGrosz, budget) : catalog?.limitGrosz ?? budget
      const items = catalog?.items.map(item => {
        const gift = item.suggestion?.gift
        if (!gift || cards.some(card => card.id === gift.itemId && card.kind === 'gift' && card.version === gift.version &&
          card.merchant === gift.merchant && card.valueGrosz === gift.valueGrosz)) return item
        return { ...item, suggestion: { ...item.suggestion!, gift: undefined } }
      })
      return <div key={guest?.id ?? index} id={id + '-panel-' + index} role="tabpanel"
        aria-labelledby={id + '-tab-' + index} aria-busy={status === 'loading'} hidden={!current}
        className="gift-panel" data-state={status}>
        {status === 'loading' ? <div className="gift-wait">
          <div className="gift-loading" aria-hidden><i /><i /><i /></div>
          <span className="sr-only">Szukam propozycji dla wybranej osoby.</span>
        </div> : error ? <Issue message={error} retry={retry} />
          : status === 'ready' && catalog && items?.length ? (
            <CatalogResults catalog={{ ...catalog, items, limitGrosz: limit }} prepare={prepare}
              onFocusItem={current ? operation.focusListing : undefined} people={guest ? [guest.name] : undefined}
              disabled={!current || operation.refresh} explanation={result?.explanation} />
          ) : status === 'ready' && result?.references?.length ? <References items={result.references} edit={edit} />
          : <div className="gift-none">
            <SearchX aria-hidden />
            <p>{result?.explanation || 'Nie ma pasujących prezentów w tym limicie.'}</p>
            <button type="button" className="small" onClick={edit}>Zmień limit</button>
          </div>}
      </div>
    })}
  </section>
}
