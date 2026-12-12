import { familyName } from './familyLabels.ts'
import { serverText, t } from './i18n.ts'
import { requestNotice } from './requestNotice.ts'
import { useId, useLayoutEffect, useRef } from 'react'
import { PencilLine, SearchX } from 'lucide-react'
import type { GiftPerson } from './FamilyPicker.tsx'
import type { Operation } from './useOperation.ts'
import type { Item } from '../../shared/shop.ts'
import { GiftTabs } from './GiftTabs.tsx'
import { CatalogResults, type PrepareProduct } from './CatalogResults.tsx'
import { familyCatalogs } from './giftSearch.ts'
import { References } from './References.tsx'
import { Issue } from './ui.tsx'
import './gift-dashboard.css'

type Props = {
  people: GiftPerson[]
  operation: Operation
  cards: Item[]
  edit: () => void
  prepare: PrepareProduct
}

export function GiftDashboard({ people, operation, cards, edit, prepare }: Props) {
  const id = useId()
  const dashboard = useRef<HTMLElement>(null)
  const { person, slots, select, retry, active } = operation.family
  const catalogs = familyCatalogs(slots, cards)
  const states = slots.map(slot => slot.status)
  const finished = states.filter(state => state !== 'loading').length
  const failed = states.filter(state => state === 'error').length
  useLayoutEffect(() => {
    dashboard.current?.querySelector<HTMLButtonElement>('[role=tab][aria-selected=true]')?.focus({ preventScroll: true })
  }, [])

  return <section className="gift-dashboard" aria-label={t('Pomysły na prezent', 'Gift ideas')} ref={dashboard}
    data-testid={active?.result ? 'decision' : undefined} data-decision={active?.result?.decision}
    data-reason={active?.result?.evidence.reason}>
    <div className="gift-navigation">
      <GiftTabs people={people} states={states} current={person} onChoose={select} id={id} />
      <button type="button" className="plain gift-edit" onClick={edit} aria-label={t('Zmień wybór', 'Edit selection')}>
        <PencilLine aria-hidden /><span>{t('Zmień wybór', 'Edit selection')}</span>
      </button>
    </div>
    <div className={finished < slots.length ? 'gift-status' : 'sr-only'} role="status" aria-atomic="true">
      {finished < slots.length
        ? t(`Jeszcze szukam · ${finished} z ${slots.length} gotowe`, `Still looking · ${finished} of ${slots.length} ready`)
        : t(`Zakończono ${finished} z ${slots.length} wyszukiwań.`, `Completed ${finished} of ${slots.length} searches.`)}
      {failed > 0 && t(` Nieudane próby ${failed}.`, ` Failed searches · ${failed}.`)}
    </div>
    {slots.map(({ request, result, error, status }, index) => {
      const current = index === person
      const guest = people[index]
      const budget = request.intent.kind === 'assist' ? request.intent.inspiration?.limitGrosz : undefined
      const catalog = catalogs[index]
      const notice = result && requestNotice(result)
      const limit = catalog?.limitGrosz && budget ? Math.min(catalog.limitGrosz, budget) : catalog?.limitGrosz ?? budget
      return <div key={guest?.id ?? index} id={id + '-panel-' + index} role="tabpanel"
        aria-labelledby={id + '-tab-' + index} aria-busy={status === 'loading'} hidden={!current}
        className="gift-panel" data-state={status}>
        {status === 'loading' ? <div className="gift-wait">
          <div className="gift-loading" aria-hidden><i /><i /><i /></div>
          <span className="sr-only">{t('Szukam propozycji dla wybranej osoby.', 'Looking for gifts for this person.')}</span>
        </div> : error ? <Issue message={serverText(error)} retry={retry} />
          : status === 'ready' && catalog && catalog.items.length ? (
            <CatalogResults catalog={{ ...catalog, limitGrosz: limit }} prepare={prepare}
              onFocusItem={current ? operation.focusListing : undefined} people={guest ? [familyName(guest)] : undefined}
              disabled={!current || operation.refresh} explanation={result?.explanation} />
          ) : status === 'ready' && result?.references?.length ? <References items={result.references} edit={edit} />
          : <div className="gift-none">
            <SearchX aria-hidden />
            {notice ? <>
              <strong>{notice.title}</strong>
              <p>{notice.category} {notice.hint}</p>
            </> : <p>{result?.explanation ? serverText(result.explanation) : t('Nie ma pasujących prezentów w tym limicie.', 'No gifts match this budget.')}</p>}
            <button type="button" className="small" onClick={edit}>{notice ? t('Zmień prośbę', 'Edit request') : t('Zmień limit', 'Change budget')}</button>
          </div>}
      </div>
    })}
  </section>
}
