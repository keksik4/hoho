import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronRight, Drama, Globe2, Landmark, MapPin, Mic2, Music2, Search, ShieldCheck, Ticket, Trophy, X } from 'lucide-react'
import { eventLimits, eventTiming, type EventQuery } from '../../shared/events.ts'
import type { EventKind, ResalePass } from '../../shared/resale.ts'
import { describeError, latestRequest } from './api.ts'
import { serverText, subscribeLanguage, t } from './i18n.ts'
import { categories, categoryName, discoverEvents, eventDate, localEvents, sourceHeading, type EventDiscovery, type EventGroup } from './eventSearch.ts'
import { AgentJourney } from './art/AgentJourney.tsx'
import { GlassActionButton } from './glass/controls.tsx'
import { resale } from './resaleClient.ts'
import { Pass, Resale, SellerMessage, type TicketProgress } from './Resale.tsx'
import { Issue } from './ui.tsx'
import type { Account } from './logic.ts'
import './event-search.css'

type Props = {
  user: Account
  paused: boolean
  winter: boolean
  onProgress: (progress: TicketProgress | undefined) => void
  onLock: (locked: boolean) => void
}

const icons = { festival: Music2, concert: Mic2, sport: Trophy, theatre: Drama }
const empty = { event: '', city: '' }

export function EventSearch({ user, paused, winter, onProgress, onLock }: Props) {
  const [requests] = useState(latestRequest)
  const [query, setQuery] = useState<EventQuery>(empty)
  // A preset keeps its Polish search term, even when its label is in English.
  const [preset, setPreset] = useState<EventKind>()
  const [examples, setExamples] = useState(false)
  const [secondary, setSecondary] = useState(false)
  const [events, setEvents] = useState<EventGroup[]>()
  const [sources, setSources] = useState<EventDiscovery>()
  const [passes, setPasses] = useState<ResalePass[]>()
  const [chosen, setChosen] = useState<EventGroup>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const town = useRef<HTMLInputElement>(null)
  const searched = !!events || !!sources || loading || !!error
  const eventLimit = eventLimits.event - (secondary ? ' odsprzedaż'.length : 0)
  useEffect(() => requests.cancel, [requests])

  // Rebuild only the visible labels on language changes. No repeated search,
  // seat reservation or purchase, even while a request is pending.
  const currentProgress = useRef<() => TicketProgress>(undefined)
  useEffect(() => subscribeLanguage(() => {
    if (currentProgress.current) onProgress(currentProgress.current())
  }), [onProgress])
  function report(read?: () => TicketProgress) {
    currentProgress.current = read
    onProgress(read?.())
  }

  function clear() {
    requests.cancel()
    setLoading(false)
    setChosen(undefined)
    setError('')
    setEvents(undefined)
    setPasses(undefined)
    setSources(undefined)
    report()
  }

  function edit(next: EventQuery) {
    clear()
    setQuery(next)
  }

  async function search(input: EventQuery, target: 'public' | 'demo' | 'passes', category = preset) {
    const city = input.city.trim()
    const event = input.event.trim()
    const mine = target === 'passes'
    const demo = target === 'demo'
    clear()
    if (!demo && !mine) {
      if ((event && event.length < 2) || event.length > eventLimit) {
        setError('Wpisz nazwę wydarzenia o długości od 2 do ' + eventLimit + ' znaków.')
        field.current?.focus()
        return
      }
      if (city.length < 2) {
        setError('Podaj miasto wydarzenia.')
        town.current?.focus()
        return
      }
    }
    const task = requests.begin()
    if (!mine) setExamples(demo)
    setLoading(true)
    const label = () => mine ? t('Odczytuję Twoje bilety', 'Loading your tickets') : demo ? t('Szukam w rejestrze', 'Searching the registry') : t('Szukam wydarzeń', 'Finding events')
    function steps(): TicketProgress['steps'] {
      const scope = [category && categories[category] === event ? categoryName(category) : event, city].filter(Boolean).join(' · ')
      return scope && !mine ? [{ label: t('Szukasz', 'Your search'), value: scope, status: 'pass' }] : []
    }
    report(() => ({ busy: true, checks: [], summary: label(), steps: [...steps(),
      { label: label(), value: demo || mine ? t('Rejestr testowy', 'Test registry') : t('Publiczne strony wydarzeń', 'Public event pages'), status: 'active' }] }))
    try {
      if (demo || mine) {
        const response = await resale(user, { kind: 'list' }, undefined, task.signal)
        if (!task.current()) return
        if (response.stage !== 'list') throw new Error('Nie udało się odczytać rejestru.')
        const list = localEvents(response.listings, { event, city })
        if (mine) setPasses(response.passes)
        else setEvents(list)
        const found = mine ? response.passes.length : list.length
        report(() => ({ busy: false, summary: mine ? t('Moje bilety', 'My tickets') : t('Wybierz wydarzenie', 'Choose an event'), steps: [...steps(),
          { label: t('Rejestr testowy', 'Test registry'), value: t('Wyniki · ', 'Results · ') + found, status: 'pass' }],
          checks: [{ source: 'policy', label: mine ? t('Widoczność', 'Visibility') : t('Odsprzedaż', 'Resale'), status: 'pass',
            value: mine ? t('Tylko Twoje bilety', 'Only your tickets') : t('Sprawdzenie przed rezerwacją', 'Check before reserving') }] }))
      } else {
        const response = await discoverEvents({ event, city }, secondary, task.signal)
        if (!task.current()) return
        setSources(response)
        const count = response.sources.length
        const dated = response.sources.filter(s => eventTiming(s.title) === 'dated').length
        report(() => ({ busy: false, summary: sourceHeading(response, secondary),
          steps: [...steps(), { label: response.saved ? t('Zapis z 12.12.2026', 'Saved on 12 Dec 2026') : t('Publiczne strony', 'Public pages'),
            value: count ? t('Strony z datą · ', 'Pages with dates · ') + dated + '/' + count : sourceHeading(response, secondary),
            status: dated && !response.saved ? 'pass' : 'warn' }],
          checks: [{ source: 'policy', label: t('Dostępność miejsca', 'Seat availability'), value: t('Do sprawdzenia u wystawcy', 'Check with the issuer'), status: 'warn' },
            { source: 'policy', label: t('Płatność', 'Payment'), value: t('Bez przekazywania danych płatniczych', 'No payment details shared'), status: 'pass' }] }))
      }
    } catch (reason) {
      if (!task.current()) return
      const message = describeError(reason)
      setError(message)
      report(() => ({ busy: false, checks: [], summary: t('Nie udało się dokończyć wyszukiwania', 'Search could not be completed'),
        steps: [...steps(), { label: label(), value: serverText(message), status: 'warn' }] }))
    } finally { if (task.current()) setLoading(false) }
  }

  function pick(group: EventGroup) {
    setChosen(group)
    report(() => ({ busy: false, summary: t('Wybierz ofertę', 'Choose an offer'), checks: [],
      steps: [{ label: group.event, value: group.city + ' · ' + eventDate(group.day), status: 'pass' }] }))
  }

  const showResults = () => void search(query, examples ? 'demo' : 'public')
  const goBack = () => { clear(); setExamples(false); setPreset(undefined); setQuery(empty); setSecondary(false) }

  return <section className="event-finder" data-idle={!searched && !passes && !chosen} data-market={examples} data-resale={secondary}>
    {chosen ? <Resale key={chosen.key} group={chosen} user={user} report={report} onLock={onLock}
      onBack={() => void search(query, 'demo')}
      onPurchase={pass => setEvents(list => list?.map(g => ({ ...g, offers: g.offers.filter(o => o.ticketId !== pass.ticketId) })).filter(g => g.offers.length))} />
    : <>
      <div className="ticket-tools">
        {passes || searched || examples ? <button className="plain" type="button" onClick={goBack}><ArrowLeft />{t('Nowe wyszukiwanie', 'New search')}</button>
          : <span><ShieldCheck />{t('Sprawdź bilet u źródła', 'Check with the issuer')}</span>}
        {!passes && <button className="plain" type="button" onClick={() => void search(empty, 'passes')}><Ticket />{t('Moje bilety', 'My tickets')}</button>}
      </div>
      <header className="event-intro">
        <h1>{passes ? t('Moje bilety', 'My tickets') : examples ? t('Odsprzedaż próbna', 'Resale demo') : <>{t('Na co chcesz', 'What’s your next')} <em>{t('iść?', 'event?')}</em></>}</h1>
        {examples && !passes && <p>{t('Symulacja · testowy rejestr i płatności', 'Simulation · test registry and payments')}</p>}
      </header>
      {passes ? <div className="ticket-book">
        {passes.map(pass => <Pass key={pass.orderId} pass={pass} />)}
        {!passes.length && <p className="ticket-hint">{t('Tu znajdziesz bilety kupione w symulacji.', 'Tickets bought in the simulation will appear here.')}</p>}
      </div> : <>
        <form className="events-form" role="search" aria-label={t('Wyszukaj bilety', 'Find tickets')} onSubmit={e => { e.preventDefault(); if (!loading) showResults() }}>
          <label><Search /><span>{t('Wydarzenie', 'Event')}</span>
            <input ref={field} type="search" value={preset ? categoryName(preset) : query.event} maxLength={eventLimit}
              autoComplete="off" placeholder={t('Artysta, festiwal, mecz…', 'Artist, festival, match…')} onChange={e => { setPreset(undefined); edit({ ...query, event: e.target.value }) }} />
          </label>
          <label><MapPin /><span>{t('Miasto', 'City')}</span>
            <input ref={town} type="search" value={query.city} maxLength={eventLimits.city} autoComplete="off" placeholder={examples ? t('Dowolne miasto', 'Any city') : t('Wpisz miasto', 'Enter city')}
              onChange={e => edit({ ...query, city: e.target.value })} />
          </label>
          {!examples && <button type="button" className="resale-filter" aria-pressed={secondary}
            aria-description={t('Szukaj ofert odsprzedaży i sprawdź wiadomość od sprzedawcy.', 'Find resale listings and check a seller’s message.')}
            onClick={() => { clear(); setSecondary(!secondary) }}>
            <span aria-hidden="true" />{t('Odsprzedaż', 'Resale')}
          </button>}
          <GlassActionButton pending={loading} pendingLabel={t('Szukam', 'Searching')} icon={<Search />}>{t('Szukaj', 'Search')}</GlassActionButton>
        </form>
        <div className="event-options" role="group" aria-label={t('Rodzaj wydarzenia', 'Event type')}>
          {(Object.keys(categories) as EventKind[]).map(kind => {
            const Icon = icons[kind]
            const selected = preset === kind
            return <button key={kind} aria-pressed={selected} type="button" onClick={() => {
              const next = { ...query, event: selected ? '' : categories[kind] }
              const category = selected ? undefined : kind
              setPreset(category)
              edit(next)
              if (examples) void search(next, 'demo', category)
              else if (selected || query.city) field.current?.focus()
              else town.current?.focus()
            }}><Icon />{categoryName(kind)}</button>
          })}
        </div>
        {loading && <p className="ticket-thinking" role="status">{examples ? t('Sprawdzam rejestr', 'Checking the registry') : t('Szukam źródeł wydarzenia', 'Finding event sources')}<i/><i/><i/></p>}
        {error && <Issue message={serverText(error)} />}
        {sources && <section className="event-results" aria-label={t('Źródła wydarzeń', 'Event sources')}>
          <h2>{sourceHeading(sources, secondary)}</h2>
          {sources.sources.map(source => <a className="ticket-row" key={source.url} href={source.url}
            target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
            <Globe2 /><span><b>{source.title}</b><small>{new URL(source.url).hostname.replace(/^www\./, '')} · {eventTiming(source.title) === 'dated'
              ? t('Podano datę', 'Date listed') : t('Sprawdź termin', 'Check the date')}</small></span>
            <span className="row-action"><span>{t('Sprawdź dostępność', 'Check availability')}</span><ChevronRight /></span>
          </a>)}
          <p role="status" className="ticket-hint">{sources.status === 'missing'
            ? t('Brak wyniku nie wyklucza wydarzenia. Sprawdź pisownię lub dopisz rok.', 'An event may still be scheduled. Check the spelling or add the year.')
            : secondary && sources.sources.length
              ? t('U wystawcy sprawdź dostępność i prawo do odsprzedaży. Samo ogłoszenie nie potwierdza ważności biletu.', 'Check availability and resale rights with the issuer. A listing cannot validate a ticket.')
              : serverText(sources.message)}</p>
        </section>}
        {!examples && secondary && !loading && <SellerMessage />}
        {events && <section className="event-results" aria-label={t('Wydarzenia w rejestrze', 'Events in the registry')}>
          <h2>{t('Wybierz wydarzenie', 'Choose an event')}</h2>
          {!events.length && <div className="ticket-hint" role="status">{t('Brak takich wydarzeń w symulacji.', 'No matching events in this simulation.')}
            <button type="button" className="plain" onClick={() => {setPreset(undefined); setQuery(empty); void search(empty, 'demo')}}>{t('Pokaż wszystkie', 'Show all')}</button>
          </div>}
          {events.map(group => <button key={group.key} type="button" className="ticket-row" onClick={() => pick(group)}>
            <span className="event-day"><b>{group.day.slice(-2)}</b>{eventDate(group.day).split(' ').at(-2)}</span>
            <span><b>{group.event}</b><small>{group.city} · {group.venue}</small></span>
            <span className="venue-count">{eventDate(group.day)}<small>{t('Oferty', 'Offers')} · {group.offers.length}</small></span>
            <ChevronRight />
          </button>)}
        </section>}
        <div className="market-switch">
          <button type="button" className="plain" onClick={() => {
            if (examples) return goBack()
            setPreset(undefined)
            setQuery(empty)
            setSecondary(false)
            void search(empty, 'demo')
          }}>
            {examples ? <><X />{t('Wróć do publicznych wydarzeń', 'Back to public events')}</> : <><Landmark />{t('Wypróbuj odsprzedaż w symulacji', 'Try a simulated resale')}</>}
          </button>
        </div>
      </>}
      {(!searched && !passes || loading) && <div className="event-street" aria-hidden="true">
        <AgentJourney venueSearch destination="verify" phase={loading ? 'agent' : undefined} winter={winter} paused={paused} sender={user} />
      </div>}
    </>}
  </section>
}
