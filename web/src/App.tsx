import { InspectorInvite } from './SafetyLine.tsx'
import { CircleHelp } from 'lucide-react'
import { FullGuide, useGiftGuide } from './GiftGuide.tsx'
import { ConnectionStart } from './Connection.tsx'
import { analysisMode, choseDemo, rememberDemo, watchMode } from './analysisMode.ts'
import { language, subscribeLanguage, t } from './i18n.ts'
import { LanguageToggle } from './LanguageToggle.tsx'
import { useSyncExternalStore, lazy, Suspense, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronDown, Gift, Headphones, Layers, Ellipsis, Snowflake, PanelsTopLeft, MessageCircle, Play, RotateCcw, Settings2, Ticket } from 'lucide-react'
import { Fan } from './art/People.tsx'
import type { Receipt, Snapshot } from '../../shared/shop.ts'
import { PurchaseNotice } from './PurchaseNotice.tsx'
import { api, describeError, latestRequest } from './api.ts'
import { GlassTabs, still } from './glass/controls.tsx'
import { steps, names, pln } from './logic.ts'
import type { Account, Mode, Stop } from './logic.ts'
import { press } from './motion.ts'
import { useOperation } from './useOperation.ts'
import { WalletPanel } from './WalletPanel.tsx'
import { clearRecipients } from './RecipientPicker.tsx'
import { Unwrap } from './art/Unwrap.tsx'
import { Busy, Issue, Modal } from './ui.tsx'
import { Wallet } from './Wallet.tsx'
import { clearGiftProfiles, type GiftPerson } from './FamilyPicker.tsx'
import { FamilyGuest } from './FamilyGuest.tsx'
import { Trade } from './Trade.tsx'
import { AgentJourney } from './art/AgentJourney.tsx'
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
const GuidedShow = lazy(() => import('./GuidedShow.tsx'))
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)')
function subscribeMotion(update: () => void) {
  motionPreference.addEventListener('change', update)
  return () => motionPreference.removeEventListener('change', update)
}

function WalletMark() {
  return <svg className="wallet-mark" aria-hidden viewBox="0 0 42 32">
    <g className="coupon-slip">
      <rect x="14" y="3" width="25" height="19" rx="4" fill="#F9C35C" stroke="#BC7323" strokeWidth=".8" />
      <path d="M25 17 33 8" stroke="#754112" strokeLinecap="round" strokeWidth="1.7" />
      <circle cx="26" cy="9.5" r="1.6" fill="#754112" /><circle cx="32.5" cy="15.5" r="1.6" fill="#754112" />
    </g>
    <g className="gift-slip">
      <rect x="2" y="9" width="27" height="20" rx="4" fill="#08624B" stroke="var(--paper)" strokeWidth="1.2" />
      <path d="M11 10v18M3 19h25" stroke="#FDE0A0" strokeWidth="2.1" />
      <path d="M11 19c-9-1-3-10 0 0 4-10 9-1 0 0Z" fill="none" stroke="#FDE0A0" strokeWidth="1.6" />
    </g>
  </svg>
}

function currentExample() {
  return steps.find((name, i) => location.hash === '#example-' + (i + 1) || location.hash === '#' + name)
}

export function App() {
  useSyncExternalStore(subscribeLanguage, language)
  const examples = [
    { value: 'buy', label: t('Test zakupu Sony', 'Sony purchase'), icon: <Headphones /> },
    { value: 'transfer', label: t('Test przekazania karty', 'Card transfer'), icon: <Gift /> },
    { value: 'verify', label: t('Test oferty biletu', 'Ticket offer'), icon: <Ticket /> },
  ] as const
  const modes = [
    { value: 'assist', label: t('Asystent', 'Assistant'), icon: <MessageCircle /> },
    { value: 'transfer', label: t('Podaruj', 'Send a gift'), icon: <Gift /> },
    { value: 'verify', label: t('Bilety', 'Tickets'), icon: <Ticket /> },
  ] as const
  const [example, setExample] = useState<Stop | undefined>(currentExample)
  const guide = useGiftGuide()
  const analyzer = useSyncExternalStore(watchMode, analysisMode)
  const [demo, setDemo] = useState(choseDemo)
  const needsChoice = analyzer === 'local' && !demo
  function enterDemo() {
    rememberDemo()
    setDemo(true)
  }
  const [mode, setMode] = useState<Mode>('assist')
  const [productId, setProductId] = useState('headphones')
  const [itemId, setItemId] = useState('G200')
  const [offerId, setOfferId] = useState('suspect')
  const [original, setOriginal] = useState(true)
  const [show, setShow] = useState<Stop>()
  const [replay, setReplay] = useState(0)
  const [inside, setInside] = useState(false)
  const [invite, setInvite] = useState(false)
  const offered = useRef(false)
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const [failure, setFailure] = useState('')
  const [walletOpen, setWalletOpen] = useState<boolean | string>(false)
  const [purchase, setPurchase] = useState<Pick<Receipt, 'orderId' | 'paidAt'>>()
  const [unwrap, setUnwrap] = useState<string>()
  const [reset, setReset] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const toolsToggle = useRef<HTMLButtonElement>(null)
  const [prefs, setPrefs] = useState<Preferences>(defaults)
  const [setup, setSetup] = useState<'editing' | undefined>()
  const [draft, setDraft] = useState<{ text: string; english?: string }>({ text: '' })
  const [people, setPeople] = useState<GiftPerson[]>([])
  const [previewing, setPreviewing] = useState(false)
  const [showId, setShowId] = useState(0)
  const [ticketProgress, setTicketProgress] = useState<NegotiationProgress>()
  const [ticketLocked, setTicketLocked] = useState(false)
  const [showNotice, setShowNotice] = useState('')
  const paused = useSyncExternalStore(subscribeMotion, () => motionPreference.matches)
  const [season, setSeason] = useState(readSeason)
  const winter = season === 'winter'
  const toggleLabel = winter ? t('Wyłącz tryb świąteczny', 'Turn off Christmas mode') : t('Włącz tryb świąteczny', 'Turn on Christmas mode')
  useLayoutEffect(() => paintSeason(season), [season])
  function toggleSeason() {
    const next = winter ? 'classic' : 'winter'
    rememberSeason(next)
    setSeason(next)
  }
  const [requests] = useState(latestRequest)
  const consoleRef = useRef<HTMLDivElement>(null)
  const trace = useTrace(snapshot?.wallet.user)
  const operation = useOperation(snapshot, setSnapshot, trace, change => sync(change), api,
    !example && !show && !showId && mode === 'assist' ? returnFromPurchase : undefined)
  const sync = useWalletSync(snapshot, operation, setSnapshot, () => void load(), () => {
    trace.conflict()
  })
  const step = example ?? mode
  useEffect(() => {
    if (operation.phase === 'agent') setPurchase(undefined)
  }, [operation.phase])
  const analysing = operation.phase === 'agent' && !inside && !example && !show
  useEffect(() => {
    if (!analysing || offered.current) return
    const timer = window.setTimeout(() => { offered.current = true; setInvite(true) }, 660)
    return () => clearTimeout(timer)
  }, [analysing])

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
    setPurchase(undefined)
    setOriginal(true)
    setPeople([])
    setDraft({ text: '' })
    setPreviewing(false)
    setShowNotice('')
    setShowId(0)
    setTicketLocked(false)
    setTicketProgress(undefined)
    setProductId('headphones')
    setItemId('G200')
    setOfferId('suspect')
  }

  function preview(name?: string) {
    if (!name && previewing && !operation.submitted) return
    setPreviewing(true)
    setDraft({
      text: headphoneSearch(name),
      english: !name || name === 'Sony WH-CH720N'
        ? 'Find blue Sony WH-CH720N headphones with ANC for up to 400 zł'
        : 'Find ' + name + ' headphones and compare prices.',
    })
  }
  function editDraft(text: string, english?: string) {
    setPreviewing(false)
    setDraft({ text, english })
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
        clearRecipients()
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

  function returnFromPurchase(paid: Receipt): void {
    navigate()
    setInside(false)
    guide.close()
    setPurchase({ orderId: paid.orderId, paidAt: paid.paidAt })
  }

  function startShow(target: Stop, giftMode = false) {
    if (!snapshot || show || ticketLocked || operation.phase || operation.result?.proposal || operation.refresh) return
    if (setup) closeSettings()
    setChoosing(false)
    if (!giftMode) {
      window.scrollTo({ top: 0, behavior: 'instant' })
      setShow(target)
      return
    }
    const request = exampleRequest('transfer', snapshot)
    if (!request) {
      setShowNotice(t('Ten prezent wymaga karty G200 na koncie Maxa. Przełącz konto lub przywróć stan początkowy.', 'Max needs gift card G200. Switch accounts or reset the demo.'))
      return
    }
    navigate('transfer')
    setInside(true)
    setShowId(showId + 1)
    operation.ask(request)
  }

  function exitShow() {
    setShow(undefined)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (needsChoice || !snapshot || guide.course) return
    const target = shortcut(event)
    if (!target || event.defaultPrevented) return
    if (show) {
      event.preventDefault()
      if (target === 'menu') { exitShow(); navigate() }
      else if (target !== show || document.querySelector('.guided-show[data-finished=true], .show-failure')) {
        // Remount the isolated session. A pending action never crosses story boundaries.
        setReplay(value => value + 1)
        setShow(target)
        window.scrollTo({ top: 0, behavior: 'instant' })
      }
      return
    }
    if (!choosing && document.querySelector('dialog[open]')) return
    event.preventDefault()
    if (target === 'menu') {
      if (!operation.phase && !operation.result?.proposal && !operation.refresh) navigate()
    } else startShow(target)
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
  const walletLabel = t('Moje karty i kody rabatowe', 'My cards and discount codes')
  const writing = operation.writing || ticketLocked
  const findingTickets = !example && mode === 'verify'
  const lensLabel = inside ? t('Wróć do widoku użytkownika', 'Back to the shop') : t('Zobacz, co dzieje się w środku', 'See how it works')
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
  const latest = purchase && snapshot?.receipts?.find(row => row.orderId === purchase.orderId && row.paidAt === purchase.paidAt)
  const deal = operation.result?.proposal?.deal ?? (receipt && featured?.deals.find(offer =>
    offer.merchant === receipt.merchant && offer.url === receipt.url))
  const photo = featured ? <ProductPhoto product={featured} item={operation.focusItem} deal={deal} /> : undefined
  const dashboard = !!operation.family.active
  const guest = people[operation.family.slots.length ? operation.family.person : operation.focusItem?.suggestion?.personIndex ?? 0]
  const inlineWallet = !receipt && (!!example || mode === 'transfer' || operation.result?.evidence.action === 'transfer')
  const awaitingIdea = !example && mode === 'assist' && !operation.result && !operation.error && !previewing
  const view = findingTickets ? 'events' : purchasing || showModels ? 'product' : dashboard ? 'results' : awaitingIdea && !operation.family.slots.length ? 'front'
    : !example && (operation.result?.catalog || operation.result?.references?.length) ? 'results' : 'task'
  const actions = [modes[0], ...modes.slice(1).sort((a, b) => {
    const rank = (v: Mode) => v === 'assist' || !prefs.actions.includes(v) ? 5 : prefs.actions.indexOf(v)
    return rank(a.value) - rank(b.value)
  })]
  const fields = { product, gift, offer, setProductId, setItemId, setOfferId }

  const monitor = { active: inside, paused, snapshot, step, operation, trace, tickets: findingTickets ? ticketProgress : undefined, ...fields }

  if (!snapshot && !failure && !show) return <Busy>{t('Uruchamiam sHoHop…', 'Starting sHoHop…')}</Busy>
  if (needsChoice && snapshot && !show) return <ConnectionStart enter={enterDemo} winter={winter} paused={paused} />

  if (show) return <Suspense fallback={<Busy>{t('Wczytuję pokaz…', 'Loading demo…')}</Busy>}>
    <GuidedShow key={show + replay} story={show} winter={winter} onSeason={toggleSeason} onExit={exitShow} />
  </Suspense>

  return (
    <div className={'app' + (paused ? ' paused' : '')} data-season={season} data-step={step} data-example={example ?? 'home'} data-gifts={dashboard}
      data-inside={inside} data-view={view} data-preview={previewing && !operation.submitted} data-status={scene} data-phase={operation.phase} data-result={operation.result?.evidence.reason ?? (operation.error ? 'error' : undefined)} onClickCapture={press}>
      {winter && <Snow paused={paused} />}
      <a className="skip" href="#content">{t('Przejdź do treści', 'Skip to content')}</a>
      <header className="masthead">
        <div className="mast-inner">
          <div className="signature">
            {example ? <button className="exit-show" type="button" aria-label={t('Asystent', 'Assistant')} disabled={writing} onClick={() => navigate()}>
              <ArrowLeft /><span>{t('Asystent', 'Assistant')}</span>
            </button> : <button className="brand" type="button" disabled={writing} onClick={() => navigate()}>
              <Brand />
            </button>}
            <button type="button" className="season-toggle" aria-label={toggleLabel}
              aria-pressed={winter} data-tip={toggleLabel} onClick={toggleSeason}>
              <Snowflake key={season} aria-hidden />
            </button>
            <LanguageToggle />
          </div>
          {example ? <GlassTabs options={examples} label={t('Przypadki testowe', 'Test cases')} value={example} disabled={writing}
            onValueChange={next => { if (next !== example) navigate(next) }} />
            : <GlassTabs options={actions} label={t('Działania', 'Actions')} value={mode} disabled={writing}
                onValueChange={next => { if (mode !== next || operation.result) navigate(undefined, next) }} />}
          <div className="mast-actions">
            {example ? <button className="show" type="button" disabled={!canStart} onClick={() => startShow(example)}
              aria-label={t('Uruchom pokaz', 'Start demo')} data-tip={t('Uruchom pokaz · Alt+', 'Start demo · Alt+') + (steps.indexOf(example) + 1)}>
              <Play /><span>{t('Pokaz', 'Demo')}</span>
            </button> :
              <button type="button" className="examples-link" aria-haspopup="dialog" disabled={writing || !snapshot}
                onClick={() => setChoosing(true)}><Play aria-hidden />{t('Przykłady', 'Demos')}</button>}
            {snapshot && <button type="button" className="icon peek" aria-pressed={inside}
              onClick={inspect} aria-label={lensLabel} data-tip={lensLabel}>
              {inside ? <PanelsTopLeft /> : <Layers />}
            </button>}
            {invite && analysing && <InspectorInvite open={inspect} />}
            {user && <button className="cards-shortcut" type="button" data-testid={inlineWallet ? undefined : 'cards'}
              aria-haspopup="dialog" data-tip={walletLabel} aria-label={t('Moje karty i kody rabatowe', 'My cards & codes')} disabled={ticketLocked || !!operation.phase || !!operation.result?.proposal}
              onClick={() => setWalletOpen(true)}>
              <WalletMark /><span>{t('Karty i kody', 'Cards & codes')}</span>
            </button>}
            <button type="button" className="icon tools-toggle" ref={toolsToggle} aria-label={t('Więcej opcji', 'More options')} popoverTarget="user-tools" data-tip={t('Więcej opcji', 'More options')}>
              <Ellipsis />
            </button>
            <div className="utility-menu" id="user-tools" popover="auto"
              onClick={event => {
                if ((event.target as Element).closest('button:enabled')) {
                  event.currentTarget.hidePopover()
                  toolsToggle.current?.focus({ preventScroll: true })
                }
              }}>
              <button type="button" aria-haspopup="dialog" disabled={writing || !snapshot || !!operation.phase || ticketLocked} onClick={() => setSetup('editing')}>
                <Settings2 />{t('Ustawienia', 'Settings')}
              </button>
              <LanguageToggle />
              <button type="button" disabled={!canStart || writing} onClick={guide.openIndex}>
                <CircleHelp />{t('Samouczek', 'Gift guide')}
              </button>
              <Fullscreen expanded />
              <span className="lab-label">{t('Narzędzia testowe', 'Test tools')}</span>
              {examples.map(({ value, label, icon }) =>
                <button key={value} type="button" disabled={writing || !snapshot} onClick={() => navigate(value)}>
                  {icon}{label}
                </button>)}
              <button type="button" disabled={!snapshot || writing} onClick={() => setReset(true)}>
                <RotateCcw />{t('Przywróć stan początkowy', 'Reset demo')}
              </button>
            </div>
            {user && (
              <div className="profile-pick">
                <span className="initial" aria-hidden>
                  <svg viewBox="-94 -279 180 180" key={user}><Fan ola={user === 'ola'} /></svg>
                </span>
                <select aria-label={t('Konto', 'Account')} value={user} disabled={writing} onChange={event => {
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
      {latest && view === 'front' && !operation.phase && <PurchaseNotice receipt={latest}
        open={() => setWalletOpen(latest.orderId)} dismiss={() => setPurchase(undefined)} />}
      <FullGuide guide={guide} onQuickStart={() => {
        if (example || mode !== 'assist' || operation.result || previewing) navigate()
        setInside(false)
        window.scrollTo({ top: 0, behavior: 'instant' })
      }} />
      <main id="content">
        {failure ? <Issue message={failure} retry={() => void load()} /> : !snapshot
          ? <Busy>{t('Odczytuję karty i zamówienia…', 'Loading cards and orders…')}</Busy> : (
            <>
              <div className="bench">
                <Inspector side="sources" {...monitor} snapshot={snapshot} />
                <div ref={consoleRef} className="user-view">
                  {!example && !purchasing && !findingTickets && (previewing && !operation.submitted
                    ? <PreviewStage close={() => setPreviewing(false)} choose={preview} paused={paused || !!setup || choosing} />
                    : <Welcome inspect={inspect} trace={trace} guest={guest} winter={winter} draft={draft.text} mode={mode} operation={operation} user={snapshot.wallet.user} product={product?.id} paused={paused || !!setup} />)}
                  <div className="desk">
                    <div className="workspace">
                      <section className="surface" aria-label={findingTickets ? t('Bilety', 'Tickets') : t('Asystent zakupowy', 'Shopping assistant')}>
                        {findingTickets ? <Suspense fallback={<Busy>{t('Wczytuję wyszukiwarkę…', 'Loading event search…')}</Busy>}>
                          <EventSearch key={user} user={snapshot.wallet.user} winter={winter} paused={paused}
                            onProgress={setTicketProgress} onLock={setTicketLocked} />
                        </Suspense> : <Trade guide={!example && !previewing ? guide : undefined} selected={people} setSelected={setPeople} paused={paused} preferences={prefs} draft={draft.text} draftEnglish={draft.english} onDraft={editDraft} preview={preview} presenting={!!showId}
                          key={step + user + (example ?? '') + showId} snapshot={snapshot} step={step} guided={!!example}
                          operation={operation} {...fields} switchTo={load} navigate={navigate} onOriginalChange={setOriginal} />}
                      </section>
                    </div>
                    <div className="support">
                      {showModels ? <ProductStage paused={paused} inside={inside} locked={purchasing}
                        photo={photo} />
                        : photo ? photo
                        : example && <div className="scene-box">
                        {example !== 'verify' && (winter || showId > 0)
                          ? <AgentJourney destination={example === 'transfer' && operation.submitted?.intent.kind === 'assist' ? 'buy' : example}
                            winter={winter && example === 'transfer' ? 'black' : winter} product={example === 'transfer' ? 'jbl-tune-730bt' : product?.id} phase={operation.phase}
                            reason={operation.result?.evidence.reason} decision={scene} paused={paused} interrupted={!!operation.error} sender={user} />
                          : <Panorama step={example} phase={operation.phase} decision={scene} product={product?.id}
                            sender={user} reason={operation.result?.evidence.reason} />}
                        {example === 'transfer' && !!showId && <span className="journey-guest guest-ola">
                          <FamilyGuest person="ola" name="Ola" paused={paused} />
                        </span>}

                        {example === 'verify' && <span className="scale-tag">{t('Scenariusz · 3 dni / 500 tys. odwiedzin', 'Scenario · 3 days / 500k visits')}</span>}
                      </div>}
                      {example === 'verify' && offer?.id === 'suspect' && original &&
                        <Player key={'audio-' + user + showId} />}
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
      {snapshot && walletOpen && <WalletPanel snapshot={snapshot} focusOrderId={typeof walletOpen === 'string' ? walletOpen : undefined}
        close={() => setWalletOpen(false)} update={next => {
          if (next.wallet.user !== snapshot.wallet.user) return
          operation.clear()
          setSnapshot(next)
          sync('result')
        }} />}
      {present?.giftPlan && <Modal title={t('Prezent od Maxa', 'A gift from Max')} close={() => setUnwrap(undefined)}>
        <Unwrap winter={winter} valueLabel={pln(present.valueGrosz)} merchant={present.giftPlan.merchant}
          message={t('Dla Ciebie, Olu! Zobacz ', 'For you, Ola! Take a look at ') + present.giftPlan.title + '.'}
          onDone={() => { setUnwrap(undefined); setWalletOpen(true) }} paused={paused} />
      </Modal>}
      {setup && user && <PreferencesDialog winter={winter} user={user} value={prefs} enterDemo={enterDemo}
        close={closeSettings} save={saveSettings} paused={paused} />}
      {choosing && (
        <Modal title={t('Wybierz przykład', 'Choose a demo')} close={() => setChoosing(false)}>
          <Examples start={startShow} gift={() => startShow('transfer', true)} canStart={canStart && !ticketLocked} />
        </Modal>
      )}
      {showNotice && <Modal title={t('Nie udało się uruchomić pokazu', 'Could not start the demo')} close={() => setShowNotice('')}>
        <p>{showNotice}</p>
        <div className="actions">
          <button type="button" className="plain" onClick={() => setShowNotice('')}>{t('Wróć', 'Go back')}</button>
          <button type="button" className="small" onClick={() => { setShowNotice(''); setReset(true) }}>{t('Przejdź do resetu', 'Open reset options')}</button>
        </div>
      </Modal>}
      {reset && (
        <Modal title={t('Przywrócić stan początkowy?', 'Reset the demo?')} close={() => setReset(false)}>
          <p>{t('Wrócisz do Maxa z początkowymi kartami. Usuniesz własne profile bliskich, historię i zamówienia obu kont.', 'Return to Max with the original cards. This clears your custom profiles and both accounts’ history and orders.')}</p>
          <div className="actions">
            <button type="button" className="plain" onClick={() => setReset(false)}>{t('Anuluj', 'Cancel')}</button>
            <button type="button" className="small" onClick={() => void load('reset')}>{t('Przywróć stan początkowy', 'Reset demo')}</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
