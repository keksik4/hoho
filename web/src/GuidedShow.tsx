import { isLocalMode } from './analysisMode.ts'
import { language, serverText, t } from './i18n.ts'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { SyntheticEvent } from 'react'
import { Pause, Play, House } from 'lucide-react'
import type { GiftPerson } from './FamilyPicker.tsx'
import type { Negotiation as Thread } from '../../shared/negotiation.ts'
import type { ShowAction, ShowResult } from '../../shared/show.ts'
import type { CatalogItem, Offer, Proposal, Snapshot } from '../../shared/shop.ts'
import { describeError, showApi } from './api.ts'
import { Consent } from './Consent.tsx'
import { GiftCheckout } from './GiftCheckout.tsx'
import { TicketWatch } from './TicketWatch.tsx'
import { Inspector } from './Inspector.tsx'
import type { Stop } from './logic.ts'
import { press } from './motion.ts'
import { ShowMarket } from './ShowMarket.tsx'
import { guidedStep } from './negotiationState.ts'
import { Negotiation } from './Negotiation.tsx'
import type { NegotiationProgress } from './negotiationState.ts'
import { Snow } from './Season.tsx'
import { ShowHeader } from './ShowHeader.tsx'
import { quoteForGift, replacementPurchase, findTicket, finishShow, headphoneConsent, headphoneReceipt, searchRequest, showItem, soldOutFor, ticketDecision, ticketRequest, watchTickets } from './showPlan.ts'
import { playShow } from './showScript.ts'
import { ShowCheckout, ShowComplete, ShowIdeas, ShowListing, ShowPhoto, ShowReplacement, ShowSearch, ShowTickets } from './ShowViews.tsx'
import { Busy, Issue } from './ui.tsx'
import { useOperation } from './useOperation.ts'
import { useTrace } from './useTrace.ts'
import './guided-show.css'
import './show-mobile.css'

type Props = { story: Stop; winter: boolean; onExit: () => void; onSeason: () => void }

function useIsolatedSession() {
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const [error, fail] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    // Keep an active presentation in another tab intact. Only the show cookie is reset.
    async function open() {
      signal.throwIfAborted()
      await showApi.state(signal)
      signal.throwIfAborted()
      const state = await showApi.reset(signal)
      signal.throwIfAborted()
      if (state.wallet.user !== 'max' || state.events.length || state.receipts?.length) {
        throw new Error(t('Nie udało się potwierdzić nowej sesji pokazowej.', 'Could not start a fresh session.'))
      }
      setSnapshot(state)
      await new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true }))
    }
    const timer = window.setTimeout(async () => {
      try {
        if (navigator.locks) await navigator.locks.request('shohop:show', { ifAvailable: true }, lock => {
          if (!lock) throw new Error(t('Pokaz trwa już w innej karcie. Zakończ go, zanim rozpoczniesz następny.', 'Another tab is using this session. Return there first.'))
          return open()
        })
        else await open()
      } catch (reason) { if (!signal.aborted) fail(describeError(reason)) }
    }, 0)
    return () => { clearTimeout(timer); controller.abort() }
  }, [])
  return { snapshot, setSnapshot, error, fail }
}

// Cursor events are scoped to this view. The presenter can always use the toolbar,
// the inspector and Escape, but cannot accidentally edit or submit a running example.
function scripted(event: SyntheticEvent) {
  if (!event.isTrusted || (event.target instanceof Element && event.target.closest('.show-exit,.cast-controls,.ticket-watch,a[href],.decline-call'))) return
  event.preventDefault()
  event.stopPropagation()
}

export default function GuidedShow({ story, winter, onSeason, onExit }: Props) {
  const { snapshot, setSnapshot, error, fail } = useIsolatedSession()
  const [inside, setInside] = useState(story !== 'buy')
  const [paused, setPaused] = useState(false)
  const [hidden, setHidden] = useState(document.hidden)
  const [caption, setCaption] = useState('Przygotowuję wyszukiwanie')
  const [draft, setDraft] = useState('')
  const [person, setPerson] = useState<GiftPerson>()
  const [item, select] = useState<CatalogItem>()
  const [picked, setPicked] = useState(false)
  const [offer, selectOffer] = useState<Offer>()
  const [negotiating, negotiate] = useState(false)
  const [progress, setProgress] = useState<NegotiationProgress>()
  const [market, setMarket] = useState<Thread>()
  const [blocked, setBlocked] = useState<Thread>()
  const [replacement, setReplacement] = useState(false)
  const [giftApplied, setGiftApplied] = useState(false)
  const [watching, setWatching] = useState(false)
  const [watchBudget, setWatchBudget] = useState('')
  const cursor = useRef<AbortController | null>(null)
  const alternative = blocked?.risk
  const alternativeTitle = blocked && alternative && blocked.title + ' · ' + alternative.merchant
  const [finish, setFinish] = useState<ShowResult>()
  const [pending, setPending] = useState(false)
  const [quote, holdQuote] = useState<Proposal>()
  const [root, setRoot] = useState<HTMLDivElement | null>(null)
  const isPaused = useRef(false)
  const request = useRef<AbortController | null>(null)
  const trace = useTrace(snapshot?.wallet.user, true)
  const operation = useOperation(snapshot, setSnapshot, trace, () => {}, showApi)
  const { phase, result } = operation
  const listing = showItem(story, result)
  const intent = snapshot && searchRequest(story, snapshot)
  // The cursor keeps one timeline. Language changes redraw the same fraction
  // of the request without restarting the action or submitting a second one.
  const [queryLanguage] = useState(language)
  const eventName = snapshot?.offers.find(o => o.id === 'suspect')?.event
  const messages = story === 'verify' ? eventName && {
    pl: 'Znajdź dla mamy bilet z odsprzedaży na ' + eventName + ' do 230 zł.',
    en: 'Find Mom a resale ticket for ' + eventName + ' for up to 230 zł.',
  } : intent && {
    pl: intent.message,
    en: story === 'buy' ? 'Suggest a gift for a runner who loves music. Up to 200 zł including delivery.'
      : 'Find her a JBL Flip 7 speaker for music and compare prices.',
  }
  const message = messages ? messages[queryLanguage] : undefined
  const localMessage = messages ? messages[language()] : undefined
  const visibleDraft = localMessage && message && message !== localMessage
    ? localMessage.slice(0, Math.round(draft.length / message.length * localMessage.length)) : draft
  const [resale, setResale] = useState(false)
  const proposal = result?.proposal
  const allowed = !!(result && proposal && item && snapshot && headphoneConsent(result, item, snapshot))
  const ticketReady = !!(result && offer && ticketDecision(result, offer))
  const receipt = result?.receipt
  const purchased = !!(result && quote && item && snapshot && headphoneReceipt(result, quote, item, snapshot))
  const done = !!purchased || finish?.stage === 'completed'
  const mismatch = !!result && (story === 'verify' ? !ticketReady
    : result.proposal ? !allowed : result.receipt ? !purchased : !listing)
  const failure = error || operation.error || (snapshot && !message ? t('Brakuje danych do tego pokazu.', 'The offer details are missing.') :
    mismatch ? (result?.decision === 'deny' ? result.explanation : t('Odpowiedź nie spełnia warunków pokazu. Przerywam bez ponawiania.', 'The result does not match the request. No further actions will be taken.')) : '')
  const frozen = paused || hidden || !!failure
  useLayoutEffect(() => { isPaused.current = frozen }, [frozen])
  useEffect(() => {
    const visibility = () => setHidden(document.hidden)
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onExit() }
    }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('keydown', keyboard)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('keydown', keyboard)
    }
  }, [onExit])
  useEffect(() => {
    if (!root || !message || failure) return
    const controller = new AbortController()
    const pointer = new AbortController()
    cursor.current = pointer
    request.current = controller
    const timer = window.setTimeout(() => {
      void playShow({ story, root, message, signal: pointer.signal, paused: () => isPaused.current,
        caption: setCaption, type: setDraft, budget: setWatchBudget }).catch(reason => {
        if (!pointer.signal.aborted) fail(reason instanceof DOMException
          ? t('Widok się zmienił. Zatrzymuję pokaz bez kolejnego kliknięcia.', 'The view changed. No further actions will be taken.') : describeError(reason))
      })
    }, 0)
    return () => { clearTimeout(timer); pointer.abort(); controller.abort(); cursor.current = null; request.current = null }
  }, [root, story, message, failure, fail])

  function chooseRecipient(people: GiftPerson[]) {
    const [guest] = people
    const expected = story === 'buy' ? 'dad' : story === 'transfer' ? 'ola' : 'mom'
    if (people.length !== 1 || !guest || guest.id !== expected) return fail('Brakuje wybranej osoby w pokazie.')
    setPerson(guest)
  }

  function search() {
    if (!snapshot || !intent || !message || !person || draft !== message || phase || frozen) return
    if (story === 'verify') {
      const match = resale && eventName && findTicket(snapshot, eventName, false)
      if (!match) return fail('Brak pasującej oferty w rejestrze.')
      selectOffer(match)
      setCaption('Odczytuję wiadomość od sprzedawcy')
    } else operation.ask(intent)
  }
  async function choose() {
    const signal = request.current?.signal
    if (!signal || signal.aborted || phase || pending || frozen || !listing) return
    select(listing)
    if (story === 'transfer') {
      setPending(true)
      setCaption('Sprawdzam ogłoszenia lokalne')
      const start = { kind: 'prepare', channel: 'OLX', productId: 'jbl-flip-7', limitGrosz: 29_000 } as const
      try {
        const session = await showApi.negotiate(start, signal)
        if (signal.aborted) return
        if (!guidedStep(start, undefined, session) || session.title !== listing.title) {
          return fail('Nie udało się potwierdzić ogłoszenia.')
        }
        setMarket(session)
      } catch (reason) { if (!signal.aborted) fail(describeError(reason)) }
      finally { if (!signal.aborted) setPending(false) }
    } else {
      const buy = result?.catalog && quoteForGift(result.catalog)
      if (buy) operation.ask(buy)
      else fail('Cena z dostawą nie mieści się w limicie.')
    }
  }
  function confirm() {
    if (finish?.stage === 'consent') void submit({ kind: 'confirm', proposalId: finish.proposalId, confirmed: true })
  }
  async function submit(action?: ShowAction) {
    const signal = request.current?.signal
    if (!signal || signal.aborted || pending || phase || frozen) return
    if (!action) return fail('Nie udało się potwierdzić warunków.')
    const prior = finish?.stage === 'consent' ? finish : undefined
    if (action.kind === 'confirm' && (!prior || prior.proposalId !== action.proposalId)) return
    if (action.kind === 'reserve' || action.kind === 'negotiated' || finish?.stage === 'completed') return
    if (action.kind === 'watch' && (!watching || !ticketReady || offer?.id !== 'suspect' || result?.decision !== 'deny'
      || action.limitGrosz !== Number(watchBudget) * 100)) return
    if (action.kind === 'replacement' && (!replacement || !giftApplied || action.method !== 'gift+visa')) return
    setPending(true)
    try {
      const next = await finishShow(action, signal, prior)
      if (signal.aborted) return
      if (watching ? next.limitGrosz !== Number(watchBudget) * 100 || next.intervalHours !== 24 || !next.nextCheckAt
        : next.title !== alternativeTitle) return fail('Tytuł propozycji jest inny niż w ofercie.')
      if (watching) setCaption(next.stage === 'completed' ? 'Sprawdzam dostępność raz dziennie' : 'Potwierdzam monitorowanie')
      setFinish(next)
    } catch (reason) {
      if (!signal.aborted) fail(describeError(reason))
    } finally { if (!signal.aborted) setPending(false) }
  }
  function compare(thread: Thread) {
    if (story !== 'transfer' || !negotiating || frozen || thread.id !== market?.id || !replacementPurchase(thread)) {
      return fail('Nie udało się potwierdzić oferty sklepu.')
    }
    negotiate(false)
    setBlocked(thread)
  }
  const last = trace.entries.at(-1)
  const task = operation.syncing ? t('Odczytuję zapis z rejestru', 'Reading the registry')
    : phase === 'confirm' ? t('Zapisuję zamówienie', 'Saving the order')
    : last?.source === 'model' && last.status === 'active' ? isLocalMode() ? t('Analiza lokalna', 'Local analysis') : t('Claude analizuje prośbę', 'Claude is analysing the request')
    : last?.source === 'store' ? t('Porównuję publiczne oferty', 'Comparing public offers')
    : story === 'verify' ? t('Sprawdzam ofertę w rejestrze', 'Checking the registry') : t('Szukam ofert', 'Searching offers')
  const status = failure ? t('Pokaz zatrzymany', 'Action paused') : phase ? task : negotiating && progress?.busy
    ? t('Czekam na odpowiedź sprzedawcy', 'Waiting for the seller') : caption
  const step = story === 'verify' ? 'verify' : proposal || receipt ? 'buy' : 'assist'
  const negotiated: NegotiationProgress | undefined = blocked && progress ? {
    ...progress, summary: done ? 'Zamówienie zapisane' : t('Nowa oferta · Media Expert', 'New offer · Media Expert'),
    checks: [...progress.checks.filter(c => c.label !== 'Płatność'), { source: 'policy', label: 'Płatność',
      value: done && finish?.dueGrosz ? t('Karta + Visa · ', 'Gift card + Visa · ') + (finish.dueGrosz / 100) + ' zł'
        : 'Osobna zgoda na zakup', status: done ? 'pass' : 'warn' }],
    steps: [...progress.steps, { label: 'Zamówienie', value: done ? t('Zapisano', 'Saved')
      : t('Do potwierdzenia', 'Awaiting confirmation'), status: done ? 'pass' : 'warn' }],
  } : progress
  const monitor = { active: inside, paused: frozen, step, operation, trace, offer,
    product: result?.product, negotiating: negotiating || !!blocked, negotiation: negotiated }
  const delivery = { frozen, winter, guest: person }

  function content(state: Snapshot) {
    if (failure) return <div className="show-failure"><Issue message={serverText(failure)} />
      <button type="button" className="small show-exit" onClick={onExit}>Menu</button></div>
    if (receipt && purchased) return <ShowComplete proof={{ receipt }} item={item} {...delivery} />
    if (watching && offer && ticketReady) return <TicketWatch offer={offer} budget={watchBudget}
      onBudget={value => {
        if (!frozen && !pending && !finish) {
          cursor.current?.abort()
          setCaption('Ustawiam limit ceny')
          setWatchBudget(value)
        }
      }}
      onSubscribe={() => {
        if (!frozen && !pending && !finish) void submit(watchTickets(offer, Number(watchBudget) * 100))
      }}
      takeOver={() => { if (!frozen && !pending) cursor.current?.abort() }}
      onConfirm={confirm} pending={pending} paused={frozen} consent={finish?.stage === 'consent'}
      completed={finish?.stage === 'completed' && !!finish.watchId} nextCheckAt={finish?.nextCheckAt} />
    if (finish?.stage === 'completed' && finish.orderId) return <ShowComplete proof={{ order: finish }} item={item} {...delivery} />
    if (blocked && item && alternative && !replacement) return <ShowReplacement item={item} risk={alternative}
      limit={blocked.limitGrosz} choose={() => { if (!frozen) setReplacement(true) }} />
    if (finish?.stage === 'consent' && item && finish.giftGrosz && finish.dueGrosz) return <section className="show-product">
      <ShowPhoto item={item} />
      <ShowCheckout title={finish.title} amount={finish.totalGrosz} gift={finish.giftGrosz} due={finish.dueGrosz}
        pending={pending} authorize={confirm} />
    </section>
    if (replacement && blocked && item && alternative) return <GiftCheckout snapshot={state}
      risk={alternative} title={item.title} applied={giftApplied} disabled={pending || frozen}
      onApply={() => { if (!frozen) setGiftApplied(true) }}
      onVisa={() => { if (!frozen && giftApplied) void submit(replacementPurchase(blocked, true)) }} />
    if (negotiating && market) return <Negotiation product={state.products.find(p => p.id === 'speaker')} paused={frozen}
      onProgress={setProgress} onClose={onExit} guided={{ thread: market, send: showApi.negotiate, onError: fail, onRisk: compare }} />
    if (market && item) return <ShowMarket item={item} thread={market} onNegotiate={() => {
      if (!frozen) { negotiate(true); setCaption('Przygotowuję propozycję') }
    }} />
    if (offer) return <ShowTickets offer={offer} result={result} ready={ticketReady} frozen={frozen} winter={winter}
      decline={onExit} soldOut={soldOutFor(state, offer)}
      pending={pending || !!phase} checkSeller={() => { if (!phase && !frozen && offer.id === 'suspect') operation.ask(ticketRequest(offer)) }}
      watch={() => {
        if (!frozen && !phase && ticketReady && offer.id === 'suspect' && result?.decision === 'deny' && soldOutFor(state, offer)) setWatching(true)
      }} />
    if (proposal && allowed && item) return <section className="show-product show-review">
      <ShowPhoto item={item} />
      <Consent snapshot={state} proposal={proposal} operation={{ ...operation, resolve: (decision, method, id) => {
        if (decision !== 'confirm' || frozen || method !== 'gift' || id !== 'G200' ||
          !headphoneConsent(result!, item, state)) return fail('Warunki płatności uległy zmianie.')
        holdQuote(proposal)
        operation.resolve(decision, method, id)
      } }} guided={false} story />
    </section>
    if (story === 'buy' && listing && result?.catalog && !picked) return <ShowIdeas items={result.catalog.items}
      selected={listing} pick={() => { if (!frozen) setPicked(true) }} />
    const visible = listing ?? item
    if (visible) return <ShowListing item={visible} choose={choose} pending={!!phase || pending} forNegotiation={story === 'transfer'} />
    return root && <ShowSearch story={story} draft={visibleDraft} pending={!!phase} feedback={task} search={search}
      resale={resale} chooseResale={() => setResale(true)}
      winter={winter} frozen={frozen} person={person} choose={chooseRecipient} host={root}
      controls={<span className="cast-controls">
          <button type="button" aria-label={paused ? t('Wznów', 'Resume') : t('Pauza', 'Pause')} onClick={() => setPaused(v => !v)}>
          {paused ? <Play /> : <Pause />}</button>
        <button type="button" aria-label="Menu" onClick={onExit}><House /></button>
      </span>} />
  }

  return <div className={'app guided-show' + (frozen ? ' paused' : '')} data-season={winter ? 'winter' : 'classic'}
    data-step={step} data-example={story} data-view="show" data-finished={done} data-inside={inside} data-phase={phase}
    onClickCapture={press}>
    {winter && <Snow paused={frozen} />}
    <ShowHeader story={story} status={status} paused={paused} winter={winter} inside={inside} onSeason={onSeason}
      onPause={() => setPaused(v => !v)} onExit={onExit} onInspect={() => setInside(v => !v)} />
    <main>
      <div className="bench">
        {snapshot && <Inspector {...monitor} snapshot={snapshot} step={step} side="sources" />}
        <div ref={setRoot} className="user-view" onClickCapture={scripted} onBeforeInputCapture={scripted}
          onPointerDownCapture={scripted} onSubmitCapture={scripted}>
          {snapshot ? content(snapshot) : failure ? <Issue message={failure} /> : <Busy>{t('Wczytuję profil…', 'Loading your profile…')}</Busy>}
        </div>
        {snapshot && <Inspector {...monitor} snapshot={snapshot} step={step} side="decision" />}
      </div>
    </main>
  </div>
}
