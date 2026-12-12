import { lazy, Suspense, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowLeftRight, ChevronDown, Gift, Headphones, Layers, Ellipsis, Snowflake, PanelsTopLeft, MessageCircle, Pause, Play, RotateCcw, ScanLine, Settings2, Ticket, WalletCards } from 'lucide-react'
import type { RequestBody, Snapshot } from '../../shared/shop.ts'
import { api, describeError, latestRequest } from './api.ts'
import { GlassTabs, still } from './glass/controls.tsx'
import { steps, names, pln } from './logic.ts'
import type { Account, Mode, Stop } from './logic.ts'
import { press } from './motion.ts'
import { useOperation } from './useOperation.ts'
import { WalletPanel } from './WalletPanel.tsx'
import { Unwrap } from './art/Unwrap.tsx'
import { Busy, Issue, Modal } from './ui.tsx'
import { Wallet } from './Wallet.tsx'
import { clearGiftProfiles, type GiftPerson } from './FamilyPicker.tsx'
import { FamilyGuest } from './FamilyGuest.tsx'
import { Trade } from './Trade.tsx'
import { AgentJourney } from './art/AgentJourney.tsx'
import { TicketArrival } from './art/WinterTicket.tsx'
import { Panorama } from './Panorama.tsx'
import { Player } from './Player.tsx'
import { Examples } from './Examples.tsx'
import { PreferencesDialog } from './PreferencesDialog.tsx'
import { defaults, readPreferences, storePreferences } from './preferences.ts'
import type { Preferences } from './preferences.ts'
import { ProductPhoto } from './ProductPhoto.tsx'
import { ProductStage } from './ProductStage.tsx'
import { PreviewStage } from './PreviewStage.tsx'
import { exampleRequest, headphoneSearch, shortcut } from './presentation.ts'
import { paintSeason, readSeason, rememberSeason } from './theme.ts'
import { Brand, Snow } from './Season.tsx'
import { Fullscreen } from './Fullscreen.tsx'
import { Welcome } from './Welcome.tsx'
import { Inspector } from './Inspector.tsx'
import { useWalletSync } from './useWalletSync.ts'
import { useTrace } from './useTrace.ts'

import type { NegotiationProgress } from './negotiationState.ts'

const EventSearch = lazy(() => import('./EventSearch.tsx').then(module => ({ default: module.EventSearch })))
const Negotiation = lazy(() => import('./Negotiation.tsx').then(module => ({ default: module.Negotiation })))
const examples = [
  { value: 'buy', label: 'Przykład 1', icon: <Headphones /> },
  { value: 'transfer', label: 'Przykład 2', icon: <Gift /> },
  { value: 'verify', label: 'Przykład 3', icon: <Ticket /> },
] as const
const modes = [
  { value: 'assist', label: 'Asystent', icon: <MessageCircle /> },
  { value: 'transfer', label: 'Podaruj', icon: <ArrowLeftRight /> },
  { value: 'verify', label: 'Bilety', icon: <ScanLine /> },
] as const

function currentExample() {
  return steps.find((name, i) => location.hash === '#example-' + (i + 1) || location.hash === '#' + name)
}

export function App() {
  const [example, setExample] = useState<Stop | undefined>(currentExample)
  const [mode, setMode] = useState<Mode>('assist')
  const [productId, setProductId] = useState('headphones')
  const [itemId, setItemId] = useState('G200')
  const [offerId, setOfferId] = useState('suspect')
  const [original, setOriginal] = useState(true)
  const [ticketAudio, setTicketAudio] = useState(false)
  const pendingQuestion = useRef<RequestBody | undefined>(undefined)
  const [inside, setInside] = useState(false)
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const [failure, setFailure] = useState('')
  const [walletOpen, setWalletOpen] = useState(false)
  const [unwrap, setUnwrap] = useState<string>()
  const [reset, setReset] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [prefs, setPrefs] = useState<Preferences>(defaults)
  const [setup, setSetup] = useState<'editing' | undefined>()
  const [draft, setDraft] = useState('')
  const [people, setPeople] = useState<GiftPerson[]>([])
  const [previewing, setPreviewing] = useState(false)
  const [showId, setShowId] = useState(0)
  const [ticketProgress, setTicketProgress] = useState<NegotiationProgress>()
  const [ticketLocked, setTicketLocked] = useState(false)
  const [negotiating, setNegotiating] = useState(false)
  const [negotiation, setNegotiation] = useState<NegotiationProgress>()
  const [continueShow, setContinueShow] = useState(false)
  const [showNotice, setShowNotice] = useState('')
  const [paused, setPaused] = useState(false)
  const [season, setSeason] = useState(readSeason)
  const winter = season === 'winter'
  const toggleLabel = winter ? 'Wyłącz tryb świąteczny' : 'Włącz tryb świąteczny'
  useLayoutEffect(() => paintSeason(season), [season])
  function toggleSeason() {
    const next = winter ? 'classic' : 'winter'
    rememberSeason(next)
    setSeason(next)
  }
  const [requests] = useState(latestRequest)
  const consoleRef = useRef<HTMLDivElement>(null)
  const trace = useTrace(snapshot?.wallet.user)
  const operation = useOperation(snapshot, setSnapshot, trace, change => sync(change))
  const sync = useWalletSync(snapshot, operation, setSnapshot, () => void load(), () => {
    trace.conflict()
    setContinueShow(false)
    pendingQuestion.current = undefined
  })
  const step = example ?? mode

  function saveSettings(next: Preferences) {
    if (!snapshot) return
    storePreferences(snapshot.wallet.user, next)
    setPrefs(next)
    setSetup(undefined)
  }

  function closeSettings() {
    setSetup(undefined)
  }

  function clearSelection() {
    pendingQuestion.current = undefined
    setOriginal(true)
    setTicketAudio(false)
    setPeople([])
    setDraft('')
    setPreviewing(false)
    setShowNotice('')
    setShowId(0)
    setTicketLocked(false)
    setTicketProgress(undefined)
    setNegotiating(false)
    setNegotiation(undefined)
    setContinueShow(false)
    setProductId('headphones')
    setItemId('G200')
    setOfferId('suspect')
  }

  function preview(name?: string) {
    if (!name && previewing && !operation.submitted) return
    setPreviewing(true)
    setDraft(headphoneSearch(name))
  }
  function editDraft(text: string) {
    setPreviewing(false)
    setDraft(text)
  }

  async function load(action: 'state' | 'reset' | Account = 'state') {
    const task = requests.begin()
    operation.clear()
    setSnapshot(undefined)
    setWalletOpen(false)
    setUnwrap(undefined)
    setReset(false)
    setChoosing(false)
    setSetup(value => value === 'editing' ? undefined : value)
    setFailure('')
    clearSelection()
    try {
      const next = action === 'state' ? await api.state(task.signal)
        : action === 'reset' ? await api.reset() : await api.session(action)
      if (!task.current()) return
      if (action !== 'state') sync('session')
      setSnapshot(next)
      setItemId(next.wallet.items.find(item => item.kind === 'gift' && item.id === 'G200')?.id ?? next.wallet.items.find(item => item.kind === 'gift')?.id ?? '')
      setPrefs(readPreferences(next.wallet.user))
      if (action === 'ola') setUnwrap(next.wallet.items.find(t => t.kind === 'gift' && t.giftPlan?.recipient === 'ola')?.id)
      if (action === 'reset') {
        clearGiftProfiles()
        setInside(false)
        navigate(undefined)
      }
    } catch (reason) {
      if (task.current()) setFailure(describeError(reason))
    }
  }

  useEffect(() => {
    void load()
    return requests.cancel
  }, [requests])

  function navigate(next?: Stop, nextMode: Mode = 'assist') {
    if (operation.writing || ticketLocked) return
    operation.clear()
    clearSelection()
    if ((next ?? nextMode) === 'transfer') setItemId(gifts?.find(t => t.id === 'G200')?.id ?? gifts?.[0]?.id ?? '')
    setExample(next)
    setChoosing(false)
    setMode(nextMode)
    history.replaceState(null, '', next ? '#example-' + (steps.indexOf(next) + 1) : location.pathname + location.search)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  function startShow(target: Stop, giftMode = false) {
    if (!snapshot || ticketLocked || operation.phase || operation.result?.proposal || operation.refresh) return
    if (setup) closeSettings()
    if (target === 'transfer' && !giftMode) {
      navigate(target)
      setNegotiating(true)
      setInside(true)
      setShowId(showId + 1)
      return
    }
    const request = exampleRequest(target, snapshot)
    if (!request) {
      setChoosing(false)
      setShowNotice(target === 'transfer' ? 'Ten prezent wymaga karty G200 na koncie Maxa. Przełącz konto lub przywróć stan początkowy.'
        : 'Brakuje danych tego przykładu. Możesz przywrócić stan początkowy.')
      return
    }
    navigate(target)
    setInside(target !== 'buy')
    setShowId(showId + 1)
    setContinueShow(target === 'buy')
    if (target === 'verify') {
      pendingQuestion.current = request
      setTicketAudio(true)
    } else operation.ask(request)
  }

  // Only a guided showing waits for the fan's question. A manual check always
  // runs immediately. Pausing, replaying or editing cannot send another request.
  function answerTicket() {
    const request = pendingQuestion.current
    pendingQuestion.current = undefined
    if (!request || !original || example !== 'verify' || offerId !== 'suspect' ||
      operation.submitted || operation.phase || operation.refresh || operation.error ||
      document.hidden || !document.hasFocus() || document.querySelector('dialog[open]')) return
    operation.ask(request)
  }

  function editTicket(unchanged: boolean) {
    pendingQuestion.current = undefined
    setTicketAudio(false)
    setOriginal(unchanged)
  }

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    const target = shortcut(event)
    if (!target || event.defaultPrevented || (!choosing && document.querySelector('dialog[open]'))) return
    event.preventDefault()
    startShow(target)
  })
  useEffect(() => {
    const handle = (event: KeyboardEvent) => onShortcut(event)
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [])

  // The lens changes layout only. Audio, forms, trace and consent all stay mounted.
  function inspect() {
    const panel = consoleRef.current
    const before = panel?.getBoundingClientRect()
    setInside(value => !value)
    if (!panel || !before || still()) return
    requestAnimationFrame(() => {
      const after = panel.getBoundingClientRect()
      panel.animate([
        { transform: 'translateX(' + (before.x - after.x) + 'px) scale(' + before.width / after.width + ')' },
        { transform: 'none' },
      ], { duration: 580, easing: 'cubic-bezier(.16,.77,.21,1)', composite: 'replace' })
    })
  }

  const user = snapshot?.wallet.user
  const pauseLabel = paused ? 'Włącz animacje' : 'Wstrzymaj animacje'
  const writing = operation.writing || ticketLocked
  const findingTickets = !example && mode === 'verify'
  const lensLabel = inside ? 'Wróć do widoku użytkownika' : 'Zobacz, co dzieje się w środku'
  const product = snapshot?.products.find(p => p.id === productId) ?? snapshot?.products[0]
  const gifts = snapshot?.wallet.items.filter(item => item.kind === 'gift')
  const gift = gifts?.find(item => item.id === itemId)
  const plan = operation.result?.giftPlan
  const credit = operation.result?.proposal?.gift
  const present = user === 'ola' && unwrap ? gifts?.find(t => t.id === unwrap && t.giftPlan?.recipient === 'ola') : undefined
  const offer = findingTickets ? undefined : snapshot?.offers.find(item => item.id === offerId) ?? snapshot?.offers[0]
  const scene = operation.result?.evidence.reason === 'CANCELLED' ? undefined : operation.result?.decision
  const canStart = !!snapshot && !operation.phase && !operation.result?.proposal && !operation.refresh
  const selectedProduct = operation.result?.product?.id ?? (operation.submitted?.intent.kind === 'buy' ? operation.submitted.intent.productId : undefined)
  const showModels = example === 'buy' && !!operation.result && (
    selectedProduct === 'headphones' || selectedProduct === 'sony-wh-ch720n' ||
    (operation.result.catalog?.items.length === 1 && operation.result.catalog.items[0]?.id === 'sony-wh-ch720n'))
  const purchasing = operation.result?.proposal?.intent.kind === 'buy' || operation.result?.evidence.reason === 'PURCHASED'
  const featured = purchasing ? operation.result?.product ?? product : undefined
  const receipt = operation.result?.receipt
  const deal = operation.result?.proposal?.deal ?? (receipt && featured?.deals.find(offer =>
    offer.merchant === receipt.merchant && offer.url === receipt.url))
  const photo = featured ? <ProductPhoto product={featured} item={operation.focusItem} deal={deal} /> : undefined
  const dashboard = !!operation.family.active
  const guest = people[operation.family.slots.length ? operation.family.person : operation.focusItem?.suggestion?.personIndex ?? 0]
  const inlineWallet = !negotiating && !receipt && (!!example || purchasing || mode === 'transfer' || operation.result?.evidence.action === 'transfer')
  const awaitingIdea = !example && mode === 'assist' && !operation.result && !operation.error && !previewing
  const view = findingTickets ? 'events' : negotiating ? 'negotiation' : purchasing || showModels ? 'product' : dashboard ? 'results' : awaitingIdea && !operation.family.slots.length ? 'front'
    : !example && (operation.result?.catalog || operation.result?.references?.length) ? 'results' : 'task'
  const actions = [modes[0], ...modes.slice(1).sort((a, b) => {
    const rank = (v: Mode) => v === 'assist' || !prefs.actions.includes(v) ? 5 : prefs.actions.indexOf(v)
    return rank(a.value) - rank(b.value)
  })]
  const fields = { product, gift, offer, setProductId, setItemId, setOfferId }

  const monitor = { active: inside, paused, snapshot, step, operation, trace, negotiating, negotiation, tickets: findingTickets ? ticketProgress : undefined, ...fields }

  return (
    <div className={'app' + (paused ? ' paused' : '')} data-season={season} data-step={step} data-example={example ?? 'home'} data-gifts={dashboard}
      data-inside={inside} data-view={view} data-preview={previewing && !operation.submitted} data-status={scene} data-phase={operation.phase} data-result={operation.result?.evidence.reason ?? (operation.error ? 'error' : undefined)} onClickCapture={press}>
      {winter && <Snow paused={paused} />}
      <a className="skip" href="#content">Przejdź do treści</a>
      <header className="masthead">
        <div className="mast-inner">
          <div className="signature">
            {example ? <button className="exit-show" type="button" aria-label="Asystent" disabled={writing} onClick={() => navigate()}>
              <ArrowLeft /><span>Asystent</span>
            </button> : <button className="brand" type="button" disabled={writing} onClick={() => navigate()}>
              <Brand />
            </button>}
            <button type="button" className="season-toggle" aria-label={toggleLabel}
              aria-pressed={winter} data-tip={toggleLabel} onClick={toggleSeason}>
              <Snowflake key={season} aria-hidden />
            </button>
          </div>
          {example ? <GlassTabs options={examples} value={example} disabled={writing}
            onValueChange={next => { if (next !== example || negotiating) navigate(next) }} />
            : <GlassTabs options={actions} label="Działania" value={mode} disabled={writing}
                onValueChange={next => { if (mode !== next || operation.result) navigate(undefined, next) }} />}
          <div className="mast-actions">
            {example ? <button className="show" type="button" disabled={!canStart || negotiation?.busy} onClick={() => startShow(example)}
              aria-label="Uruchom pokaz" data-tip={'Uruchom pokaz · Alt+' + (steps.indexOf(example) + 1)}>
              <Play /><span>Pokaz</span>
            </button> :
              <button type="button" className="examples-link" aria-haspopup="dialog" disabled={writing || !snapshot}
                onClick={() => setChoosing(true)}>Przykłady</button>}
            {snapshot && <button type="button" className="icon peek" aria-pressed={inside}
              onClick={inspect} aria-label={lensLabel} data-tip={lensLabel}>
              {inside ? <PanelsTopLeft /> : <Layers />}
            </button>}
            {user && <button className="icon cards-shortcut" type="button" data-testid={inlineWallet ? undefined : 'cards'}
              aria-haspopup="dialog" data-tip="Moje karty" disabled={ticketLocked || !!operation.phase || !!operation.result?.proposal}
              onClick={() => setWalletOpen(true)}>
              <span className="sr-only">Moje karty i zamówienia</span>
              <WalletCards />{!!gifts?.length && <span aria-hidden>{gifts.length}</span>}
            </button>}
            <button type="button" className="icon motion" aria-label={pauseLabel}
              data-tip={pauseLabel} onClick={() => setPaused(!paused)}>{paused ? <Play /> : <Pause />}</button>
            <button type="button" className="icon tools-toggle" aria-label="Więcej opcji" popoverTarget="user-tools" data-tip="Więcej opcji">
              <Ellipsis />
            </button>
            <div className="utility-menu" id="user-tools" popover="auto"
              onClick={event => {
                if ((event.target as Element).closest('button:enabled')) event.currentTarget.hidePopover()
              }}>
              <button type="button" aria-haspopup="dialog" disabled={writing || !snapshot} onClick={() => setSetup('editing')}>
                <Settings2 />Ustawienia
              </button>
              <Fullscreen expanded />
              <button type="button" disabled={!snapshot || writing} onClick={() => setReset(true)}>
                <RotateCcw />Przywróć stan początkowy
              </button>
            </div>
            {user && (
              <div className="profile-pick">
                <span className="initial" aria-hidden>{names[user][0]}</span>
                <select aria-label="Konto" value={user} disabled={writing} onChange={event => {
                  void load(event.target.value === 'max' ? 'max' : 'ola')
                }}>
                  <option value="max">{names.max}</option>
                  <option value="ola">{names.ola}</option>
                </select>
                <ChevronDown />
              </div>
            )}
          </div>
        </div>
      </header>
      <main id="content">
        {failure ? <Issue message={failure} retry={() => void load()} /> : !snapshot
          ? <Busy>Odczytuję karty i zamówienia…</Busy> : (
            <>
              <div className="bench">
                <Inspector side="sources" {...monitor} snapshot={snapshot} />
                <div ref={consoleRef} className="user-view">
                  {!example && !purchasing && !findingTickets && (previewing && !operation.submitted
                    ? <PreviewStage close={() => setPreviewing(false)} choose={preview} paused={paused || !!setup || choosing} />
                    : <Welcome trace={trace} guest={guest} winter={winter} draft={draft} mode={mode} operation={operation} user={snapshot.wallet.user} product={product?.id} paused={paused || !!setup} />)}
                  <div className="desk">
                    <div className="workspace">
                      <section className="surface" aria-label={findingTickets ? 'Bilety' : 'Asystent zakupowy'}>
                        {findingTickets ? <Suspense fallback={<Busy>Wczytuję wyszukiwarkę…</Busy>}>
                          <EventSearch key={user} user={snapshot.wallet.user} winter={winter} paused={paused}
                            onProgress={setTicketProgress} onLock={setTicketLocked} />
                        </Suspense> : negotiating ? <div className="trade">
                          <Suspense fallback={<Busy>Otwieram rozmowę…</Busy>}>
                            <Negotiation product={snapshot.products.find(p => p.id === 'speaker')} key={showId} paused={paused} onProgress={setNegotiation} onClose={() => {
                              navigate()
                              setInside(false)
                            }} />
                          </Suspense>
                        </div> : <Trade selected={people} setSelected={setPeople} paused={paused} preferences={prefs} draft={draft} onDraft={editDraft} preview={preview} presenting={!!showId} continueShow={continueShow}
                          key={step + user + (example ?? '') + showId} snapshot={snapshot} step={step} guided={!!example}
                          operation={operation} {...fields} switchTo={load} navigate={navigate} onOriginalChange={editTicket} />}
                      </section>
                    </div>
                    <div className="support">
                      {showModels ? <ProductStage paused={paused} inside={inside} locked={purchasing}
                        onExplore={() => setContinueShow(false)} photo={photo} />
                        : photo ? photo
                        : example && !negotiating && <div className="scene-box">
                        {example !== 'verify' && (winter || showId > 0)
                          ? <AgentJourney destination={example === 'transfer' && operation.submitted?.intent.kind === 'assist' ? 'buy' : example}
                            winter={winter && example === 'transfer' ? 'black' : winter} product={example === 'transfer' ? 'jbl-tune-730bt' : product?.id} phase={operation.phase}
                            reason={operation.result?.evidence.reason} decision={scene} paused={paused} interrupted={!!operation.error} sender={user} />
                          : <Panorama step={example} phase={operation.phase} decision={scene} product={product?.id}
                            sender={user} reason={operation.result?.evidence.reason} />}
                        {example === 'transfer' && !!showId && <span className="journey-guest guest-ola">
                          <FamilyGuest person="ola" name="Ola" paused={paused} />
                        </span>}
                        {example === 'verify' && !!showId && <TicketArrival winter={winter} key={showId} sender={user} paused={paused} />}
                        {example === 'verify' && <span className="scale-tag">Scenariusz · 3 dni / 500 tys. odwiedzin</span>}
                      </div>}
                      {example === 'verify' && offer?.id === 'suspect' && original &&
                        <Player key={'audio-' + user + showId} autoplay={ticketAudio} onQuestion={answerTicket} />}
                      {receipt && guest && <div className="delivery-scene">
                        <AgentJourney destination="transfer" guest={guest} winter={winter} sender={user}
                          paused={paused} decision={scene} reason={operation.result?.evidence.reason} />
                      </div>}
                      {inlineWallet &&
                      <Wallet key={user} snapshot={snapshot} compact={!!example || inside || purchasing}
                        comparing={!!plan || operation.result?.proposal?.intent.kind === 'buy'} matchedId={credit?.itemId ?? plan?.itemId}
                        manage={() => setWalletOpen(true)} unwrap={setUnwrap}
                        disabled={writing || !!operation.result?.proposal} onTransfer={id => {
                          navigate(example ? 'transfer' : undefined, 'transfer')
                          setItemId(id)
                        }} />}
                    </div>
                  </div>
                </div>
                <Inspector side="decision" {...monitor} snapshot={snapshot} />
              </div>
            </>
          )}
      </main>
      {snapshot && walletOpen && <WalletPanel snapshot={snapshot} close={() => setWalletOpen(false)} update={next => {
        if (next.wallet.user !== snapshot.wallet.user) return
        operation.clear()
        setSnapshot(next)
        sync('result')
      }} />}
      {present?.giftPlan && <Modal title="Prezent od Maxa" close={() => setUnwrap(undefined)}>
        <Unwrap winter={winter} valueLabel={pln(present.valueGrosz)} merchant={present.giftPlan.merchant}
          message={'Dla Ciebie, Olu! Zobacz ' + present.giftPlan.title + '.'}
          onDone={() => { setUnwrap(undefined); setWalletOpen(true) }} paused={paused} />
      </Modal>}
      {setup && user && <PreferencesDialog winter={winter} first={false} user={user} value={prefs}
        close={closeSettings} save={saveSettings} paused={paused} />}
      {choosing && (
        <Modal title="Wybierz przykład" close={() => setChoosing(false)}>
          <Examples go={navigate} start={startShow} gift={() => startShow('transfer', true)} disabled={writing} canStart={canStart} />
        </Modal>
      )}
      {showNotice && <Modal title="Nie udało się uruchomić pokazu" close={() => setShowNotice('')}>
        <p>{showNotice}</p>
        <div className="actions">
          <button type="button" className="plain" onClick={() => setShowNotice('')}>Wróć</button>
          <button type="button" className="small" onClick={() => { setShowNotice(''); setReset(true) }}>Przejdź do resetu</button>
        </div>
      </Modal>}
      {reset && (
        <Modal title="Przywrócić stan początkowy?" close={() => setReset(false)}>
          <p>Wrócisz do Maxa z początkowymi kartami. Usuniesz własne profile bliskich, historię i zamówienia obu kont.</p>
          <div className="actions">
            <button type="button" className="plain" onClick={() => setReset(false)}>Anuluj</button>
            <button type="button" className="small" onClick={() => void load('reset')}>Przywróć stan początkowy</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
