import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowLeftRight, ChevronRight, Drama, Globe2, Landmark, MapPin, Mic2, Music2, Search, ShieldCheck, Ticket, Trophy, X } from 'lucide-react'
import { eventLimits, type EventQuery, type EventSearchResult } from '../../shared/events.ts'
import type { EventKind, ResalePass } from '../../shared/resale.ts'
import { describeError, latestRequest } from './api.ts'
import { categories, discoverEvents, eventDate, localEvents, type EventGroup } from './eventSearch.ts'
import { AgentJourney } from './art/AgentJourney.tsx'
import { GlassActionButton } from './glass/controls.tsx'
import { resale } from './resaleClient.ts'
import { Pass, Resale, type TicketProgress } from './Resale.tsx'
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
  const [examples, setExamples] = useState(false)
  const [secondary, setSecondary] = useState(false)
  const [events, setEvents] = useState<EventGroup[]>()
  const [sources, setSources] = useState<EventSearchResult & { saved: boolean }>()
  const [passes, setPasses] = useState<ResalePass[]>()
  const [chosen, setChosen] = useState<EventGroup>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const town = useRef<HTMLInputElement>(null)
  const searched = !!events || !!sources || loading || !!error
  const heading = passes ? 'Moje bilety' : 'Na co chcesz iść?'
  useEffect(() => requests.cancel, [requests])

  function clear() {
    requests.cancel()
    setLoading(false)
    setChosen(undefined)
    setError('')
    setEvents(undefined)
    setPasses(undefined)
    setSources(undefined)
    onProgress(undefined)
  }

  function edit(next: EventQuery) {
    clear()
    setQuery(next)
  }

  async function search(input: EventQuery, target: 'public' | 'demo' | 'passes') {
    const city = input.city.trim()
    const event = input.event.trim()
    const mine = target === 'passes'
    const demo = target === 'demo'
    clear()
    if (!demo && !mine) {
      if ((event && event.length < 2) || event.length + (secondary ? ' odsprzedaż'.length : 0) > eventLimits.event) {
        setError('Wpisz nazwę wydarzenia o długości od 2 do ' + (eventLimits.event - (secondary ? ' odsprzedaż'.length : 0)) + ' znaków.')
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
    const label = mine ? 'Odczytuję Twoje bilety' : demo ? 'Szukam w rejestrze' : 'Szukam wydarzeń'
    const scope = [event, city].filter(Boolean).join(' · ')
    const steps: TicketProgress['steps'] = scope && !mine ? [{ label: 'Szukasz', value: scope, status: 'pass' }] : []
    onProgress({ busy: true, checks: [], summary: label, steps: [...steps,
      { label, value: demo || mine ? 'Rejestr testowy' : 'Publiczne strony wydarzeń', status: 'active' }] })
    try {
      if (demo || mine) {
        const response = await resale(user, { kind: 'list' }, undefined, task.signal)
        if (!task.current()) return
        if (response.stage !== 'list') throw new Error('Nie udało się odczytać rejestru.')
        const list = localEvents(response.listings, { event, city })
        if (mine) setPasses(response.passes)
        else setEvents(list)
        const found = mine ? response.passes.length : list.length
        onProgress({ busy: false, summary: mine ? 'Moje bilety' : 'Wybierz wydarzenie', steps: [...steps,
          { label: 'Rejestr testowy', value: 'Wyniki · ' + found, status: 'pass' }],
          checks: [{ source: 'policy', label: mine ? 'Widoczność' : 'Odsprzedaż', status: 'pass',
            value: mine ? 'Tylko Twoje bilety' : 'Sprawdzenie przed rezerwacją' }] })
      } else {
        const response = await discoverEvents({ event, city }, secondary, task.signal)
        if (!task.current()) return
        setSources(response)
        const count = response.sources.length
        onProgress({ busy: false, summary: response.saved ? 'Zapisane strony wydarzeń' : count ? 'Znalezione źródła' : 'Brak potwierdzonego źródła',
          steps: [...steps, { label: response.saved ? 'Zapis z 12.12.2026' : 'Publiczne strony', value: 'Źródła · ' + count, status: count && !response.saved ? 'pass' : 'warn' }],
          checks: [{ source: 'policy', label: 'Dostępność miejsca', value: 'Do sprawdzenia u wystawcy', status: 'warn' },
            { source: 'policy', label: 'Płatność', value: 'Bez przekazywania danych płatniczych', status: 'pass' }] })
      }
    } catch (reason) {
      if (!task.current()) return
      const message = describeError(reason)
      setError(message)
      onProgress({ busy: false, checks: [], summary: 'Nie udało się dokończyć wyszukiwania',
        steps: [...steps, { label, value: message, status: 'warn' }] })
    } finally { if (task.current()) setLoading(false) }
  }

  function pick(group: EventGroup) {
    setChosen(group)
    onProgress({ busy: false, summary: 'Wybierz ofertę', checks: [],
      steps: [{ label: group.event, value: group.city + ' · ' + eventDate(group.day), status: 'pass' }] })
  }

  const showResults = () => void search(query, examples ? 'demo' : 'public')
  const goBack = () => { clear(); setExamples(false); setQuery(empty); setSecondary(false) }

  return <section className="event-finder" data-idle={!searched && !passes && !chosen} data-market={examples}>
    {chosen ? <Resale key={chosen.key} group={chosen} user={user} onProgress={onProgress} onLock={onLock}
      onBack={() => void search(query, 'demo')}
      onPurchase={pass => setEvents(list => list?.map(g => ({ ...g, offers: g.offers.filter(o => o.ticketId !== pass.ticketId) })).filter(g => g.offers.length))} />
    : <>
      <div className="ticket-tools">
        {passes || searched || examples ? <button className="plain" type="button" onClick={goBack}><ArrowLeft />Nowe wyszukiwanie</button>
          : <span><ShieldCheck />Sprawdź bilet u źródła</span>}
        {!passes && <button className="plain" type="button" onClick={() => void search(empty, 'passes')}><Ticket />Moje bilety</button>}
      </div>
      <header className="event-intro">
        <h1>{passes ? heading : examples ? 'Odsprzedaż próbna' : <>Na co chcesz <em>iść?</em></>}</h1>
        {examples && !passes && <p>Symulacja · testowy rejestr i płatności</p>}
      </header>
      {passes ? <div className="ticket-book">
        {passes.map(pass => <Pass key={pass.orderId} pass={pass} />)}
        {!passes.length && <p className="ticket-hint">Tu znajdziesz bilety kupione w symulacji.</p>}
      </div> : <>
        <form className="events-form" role="search" aria-label="Wyszukaj bilety" onSubmit={e => { e.preventDefault(); if (!loading) showResults() }}>
          <label><Search /><span>Wydarzenie</span>
            <input ref={field} type="search" value={query.event} maxLength={eventLimits.event - (secondary ? 11 : 0)}
              autoComplete="off" placeholder="Artysta, festiwal, mecz…" onChange={e => edit({ ...query, event: e.target.value })} />
          </label>
          <label><MapPin /><span>Miasto</span>
            <input ref={town} type="search" value={query.city} maxLength={eventLimits.city} autoComplete="off" placeholder={examples ? 'Dowolne miasto' : 'Wpisz miasto'}
              onChange={e => edit({ ...query, city: e.target.value })} />
          </label>
          <GlassActionButton pending={loading} pendingLabel="Szukam" icon={<Search />}>Szukaj</GlassActionButton>
        </form>
        <div className="event-options" role="group" aria-label="Rodzaj wydarzenia">
          {(Object.keys(categories) as EventKind[]).map(kind => {
            const Icon = icons[kind]
            const selected = query.event === categories[kind]
            return <button key={kind} aria-pressed={selected} type="button" onClick={() => {
              const next = { ...query, event: selected ? '' : categories[kind] }
              edit(next)
              if (examples) void search(next, 'demo')
              else if (selected || query.city) field.current?.focus()
              else town.current?.focus()
            }}><Icon />{categories[kind]}</button>
          })}
          {!examples && <button type="button" className="resale-filter" aria-pressed={secondary} onClick={() => { clear(); setSecondary(!secondary) }}>
            <ArrowLeftRight />Odsprzedaż
          </button>}
        </div>
        {loading && <p className="ticket-thinking" role="status">{examples ? 'Sprawdzam rejestr' : 'Szukam źródeł wydarzenia'}<i/><i/><i/></p>}
        {error && <Issue message={error} />}
        {sources && <section className="event-results" aria-label="Źródła wydarzeń">
          <h2>{sources.saved ? 'Zapisane strony wydarzeń' : sources.sources.length ? 'U organizatorów i sprzedawców' : 'Brak potwierdzonych źródeł'}</h2>
          {sources.sources.map(source => <a className="ticket-row" key={source.url} href={source.url}
            target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
            <Globe2 /><span><b>{source.title}</b><small>{new URL(source.url).hostname.replace(/^www\./, '')}</small></span>
            <span className="row-action"><span>Sprawdź dostępność</span><ChevronRight /></span>
          </a>)}
          <p role="status" className="ticket-hint">{sources.message || 'Dostępność i prawo do odsprzedaży potwierdza wystawca.'}</p>
        </section>}
        {events && <section className="event-results" aria-label="Wydarzenia w rejestrze">
          <h2>Wybierz wydarzenie</h2>
          {!events.length && <div className="ticket-hint" role="status">Brak takich wydarzeń w symulacji.
            <button type="button" className="plain" onClick={() => {setQuery(empty); void search(empty, 'demo')}}>Pokaż wszystkie</button>
          </div>}
          {events.map(group => <button key={group.key} type="button" className="ticket-row" onClick={() => pick(group)}>
            <span className="event-day"><b>{group.day.slice(-2)}</b>{eventDate(group.day).split(' ').at(-2)}</span>
            <span><b>{group.event}</b><small>{group.city} · {group.venue}</small></span>
            <span className="venue-count">{eventDate(group.day)}<small>Oferty · {group.offers.length}</small></span>
            <ChevronRight />
          </button>)}
        </section>}
        <div className="market-switch">
          <button type="button" className="plain" onClick={() => {
            if (examples) return goBack()
            setQuery(empty)
            setSecondary(false)
            void search(empty, 'demo')
          }}>
            {examples ? <><X />Wróć do publicznych wydarzeń</> : <><Landmark />Pokaż przykłady</>}
          </button>
        </div>
      </>}
      {(!searched && !passes || loading) && <div className="event-street" aria-hidden="true">
        <AgentJourney venueSearch destination="verify" phase={loading ? 'agent' : undefined} winter={winter} paused={paused} sender={user} />
      </div>}
    </>}
  </section>
}
