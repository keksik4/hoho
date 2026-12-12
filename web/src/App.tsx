import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { ArrowLeft, ArrowLeftRight, ChevronDown, Gift, Headphones, Layers, PanelsTopLeft, MessageCircle, Pause, Play, RotateCcw, ScanLine, ShoppingBag, Ticket, UserRound } from 'lucide-react'
import type { Snapshot } from '../../shared/shop.ts'
import { api, describeError, latestRequest } from './api.ts'
import { GlassTabs, still } from './glass/controls.tsx'
import { steps, names } from './logic.ts'
import type { Account, Mode, Stop } from './logic.ts'
import { press } from './motion.ts'
import { useOperation } from './useOperation.ts'
import { Busy, Issue, Modal } from './ui.tsx'
import { Wallet } from './Wallet.tsx'
import { Trade } from './Trade.tsx'
import { Panorama } from './Panorama.tsx'
import { Player } from './Player.tsx'
import { Examples } from './Examples.tsx'
import { ProductStage } from './ProductStage.tsx'
import { exampleRequest, shortcut } from './presentation.ts'
import { Fullscreen } from './Fullscreen.tsx'
import { Welcome } from './Welcome.tsx'
import { Inspector } from './Inspector.tsx'
import { useWalletSync } from './useWalletSync.ts'
import { useTrace } from './useTrace.ts'

const examples = [
  { value: 'buy', label: 'Przykład 1', icon: <Headphones /> },
  { value: 'transfer', label: 'Przykład 2', icon: <Gift /> },
  { value: 'verify', label: 'Przykład 3', icon: <Ticket /> },
] as const
const modes = [
  { value: 'assist', label: 'Własna prośba', icon: <MessageCircle /> },
  { value: 'buy', label: 'Zakup', icon: <ShoppingBag /> },
  { value: 'transfer', label: 'Przekazanie', icon: <ArrowLeftRight /> },
  { value: 'verify', label: 'Weryfikacja', icon: <ScanLine /> },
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
  const [inside, setInside] = useState(false)
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const [failure, setFailure] = useState('')
  const [reset, setReset] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [draft, setDraft] = useState('')
  const [showId, setShowId] = useState(0)
  const [showNotice, setShowNotice] = useState('')
  const [paused, setPaused] = useState(false)
  const [requests] = useState(latestRequest)
  const consoleRef = useRef<HTMLDivElement>(null)
  const trace = useTrace(snapshot?.wallet.user)
  const operation = useOperation(snapshot, setSnapshot, trace, change => sync(change))
  const sync = useWalletSync(snapshot, operation, setSnapshot, () => void load())
  const step = example ?? mode

  function clearSelection() {
    setDraft('')
    setShowNotice('')
    setShowId(0)
    setProductId('headphones')
    setItemId('G200')
    setOfferId('suspect')
  }

  async function load(action: 'state' | 'reset' | Account = 'state') {
    const task = requests.begin()
    operation.clear()
    setSnapshot(undefined)
    setReset(false)
    setChoosing(false)
    setFailure('')
    clearSelection()
    try {
      const next = action === 'state' ? await api.state(task.signal)
        : action === 'reset' ? await api.reset() : await api.session(action)
      if (!task.current()) return
      if (action !== 'state') sync('session')
      setSnapshot(next)
      if (action === 'reset') {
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
    if (operation.writing) return
    operation.clear()
    clearSelection()
    setExample(next)
    setChoosing(false)
    setMode(nextMode)
    history.replaceState(null, '', next ? '#example-' + (steps.indexOf(next) + 1) : location.pathname + location.search)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  function startShow(target: Stop) {
    if (!snapshot || operation.phase || operation.result?.proposal || operation.refresh) return
    const request = exampleRequest(target, snapshot)
    if (!request) {
      setChoosing(false)
      setShowNotice(target === 'transfer' ? 'Ten pokaz wymaga karty G200 w portfelu Maxa. Wróć do tego konta lub zresetuj demo.'
        : 'Brakuje danych tego przykładu. Możesz zresetować demo.')
      return
    }
    navigate(target)
    setShowId(showId + 1)
    operation.ask(request)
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
  const writing = operation.writing
  const lensLabel = inside ? 'Wróć do widoku użytkownika' : 'Zobacz, co dzieje się w środku'
  const product = snapshot?.products.find(p => p.id === productId) ?? snapshot?.products[0]
  const gifts = snapshot?.wallet.items.filter(item => item.kind === 'gift')
  const gift = gifts?.find(item => item.id === itemId) ?? gifts?.[0]
  const offer = snapshot?.offers.find(item => item.id === offerId) ?? snapshot?.offers[0]
  const scene = operation.result?.evidence.reason === 'CANCELLED' ? undefined : operation.result?.decision
  const canStart = !!snapshot && !operation.phase && !operation.result?.proposal && !operation.refresh
  const showModels = example === 'buy' && product?.id === 'headphones'
    && !!(operation.result?.product?.id === 'headphones' || operation.result?.proposal?.intent.kind === 'buy')
  const fields = { product, gift, offer, setProductId, setItemId, setOfferId }

  return (
    <div className={'app' + (paused ? ' paused' : '')} data-step={step} data-example={example ?? 'home'}
      data-inside={inside} data-status={scene} data-phase={operation.phase} data-result={operation.result?.evidence.reason ?? (operation.error ? 'error' : undefined)} onClickCapture={press}>
      <a className="skip" href="#content">Przejdź do treści</a>
      <header className="bar">
        {example ? <div className="back-tools">
          <button type="button" className="brand" aria-label="Asystent" disabled={writing} onClick={() => navigate()}>
            <ArrowLeft /><span>Asystent</span>
          </button>
          <button className="show" type="button" disabled={!canStart} onClick={() => startShow(example)}
            aria-label="Uruchom pokaz" data-tip={'Uruchom pokaz · Alt+' + (steps.indexOf(example) + 1)}>
            <Play /><span>Pokaz</span>
          </button>
        </div> : <div className="brand">
          <img width="36" height="36" src="/guard.svg" alt="" /><span>Encore Guard</span>
        </div>}
        {example ? <GlassTabs options={examples} value={example} disabled={writing}
          onValueChange={next => { if (next !== example) navigate(next) }} />
          : <button type="button" className="examples-link" aria-haspopup="dialog" disabled={writing}
            onClick={() => setChoosing(true)}>Przykłady <ChevronDown /></button>}
        <div className="controls">
          {snapshot && <button type="button" className="peek" aria-pressed={inside} onClick={inspect} aria-label={lensLabel} data-tip={lensLabel}>
            {inside ? <PanelsTopLeft /> : <Layers />}
            <span key={lensLabel}>{lensLabel}</span>
          </button>}
          <span className="divider" />
          <Fullscreen />
          <button type="button" className="icon glass motion" aria-label={pauseLabel}
            data-tip={pauseLabel} onClick={() => setPaused(!paused)}>{paused ? <Play /> : <Pause />}</button>
          <button type="button" className="icon glass" aria-label="Zresetuj demo" data-tip="Zresetuj demo"
            disabled={!snapshot || writing} onClick={() => setReset(true)}><RotateCcw /></button>
          {user && (
            <div className="account glass select">
              <UserRound />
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
      </header>
      <main id="content">
        {failure ? <Issue message={failure} retry={() => void load()} /> : !snapshot
          ? <Busy>Otwieram portfel…</Busy> : (
            <>
              <div className="bench">
                <Inspector side="sources" active={inside} paused={paused} snapshot={snapshot} step={step} operation={operation} trace={trace} {...fields} />
                <div ref={consoleRef} className="user-view">
                  {!example && <Welcome draft={draft} mode={mode} operation={operation} user={snapshot.wallet.user} product={product?.id} paused={paused} />}
                  <div className="desk">
                    <div className="workspace">
                      <section className="surface" aria-label="Asystent zakupowy">
                        {!example && <GlassTabs options={modes} label="Działania" value={mode} disabled={writing}
                          onValueChange={next => { if (mode !== next) navigate(undefined, next) }} />}
                        <Trade onDraft={setDraft} key={step + user + (example ?? '') + showId} snapshot={snapshot} step={step} guided={!!example}
                          operation={operation} {...fields} switchTo={load} navigate={navigate} />
                      </section>
                    </div>
                    <div className="support">
                      {showModels ? <ProductStage paused={paused} inside={inside} /> : example && <div className="scene-box">
                        <Panorama step={example} phase={operation.phase} decision={scene} product={product?.id}
                          sender={user} reason={operation.result?.evidence.reason} />
                        {example === 'verify' && <span className="scale-tag">Scenariusz · 3 dni / 500 tys. odwiedzin</span>}
                      </div>}
                      {example === 'verify' && <Player key={'audio-' + user + showId} autoplay={!!showId} />}
                      <Wallet key={user} snapshot={snapshot} compact={!!example || inside}
                        disabled={writing || !!operation.result?.proposal} onTransfer={id => {
                          navigate(example ? 'transfer' : undefined, 'transfer')
                          setItemId(id)
                        }} />
                    </div>
                  </div>
                </div>
                <Inspector side="decision" active={inside} paused={paused} snapshot={snapshot} step={step} operation={operation} trace={trace} {...fields} />
              </div>
            </>
          )}
      </main>
      {choosing && (
        <Modal title="Wybierz przykład" close={() => setChoosing(false)}>
          <Examples go={navigate} start={startShow} disabled={writing} canStart={canStart} />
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
        <Modal title="Zresetować demo?" close={() => setReset(false)}>
          <p>Wrócisz do Maxa z początkowym saldem i kartami. Utracisz zmiany z tego pokazu.</p>
          <div className="actions">
            <button type="button" className="plain" onClick={() => setReset(false)}>Anuluj</button>
            <button type="button" className="small" onClick={() => void load('reset')}>Przywróć stan początkowy</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
