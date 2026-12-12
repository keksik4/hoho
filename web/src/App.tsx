import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowRightLeft, ChevronDown, Pause, Play, RotateCcw, ScanLine, ShieldCheck, Ticket, UserRound } from 'lucide-react'
import type { Snapshot } from '../../shared/contract.ts'
import { api, describeError, latestRequest } from './api.ts'
import { GlassTabs } from './glass/controls.tsx'
import { steps, names } from './logic.ts'
import type { Account, Stop } from './logic.ts'
import { press } from './motion.ts'
import { useOperation } from './useOperation.ts'
import { Busy, Issue, Modal } from './ui.tsx'
import { Verify } from './Verify.tsx'
import { Wallet } from './Wallet.tsx'
import { Trade } from './Trade.tsx'
import { Panorama } from './Panorama.tsx'
import { Player } from './Player.tsx'

const route = [
  { value: 'buy', label: 'Zakup', icon: <Ticket /> },
  { value: 'transfer', label: 'Przekazanie', icon: <ArrowRightLeft /> },
  { value: 'verify', label: 'Weryfikacja', icon: <ScanLine /> },
] as const
const locations = { buy: 'Pieniądze', transfer: 'Dostęp', verify: 'Obca wiadomość' }

function startStep(): Stop {
  return steps.find(s => '#' + s === location.hash) ?? 'buy'
}

export function App() {
  const [step, setStep] = useState<Stop>(startStep)
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const [failure, setFailure] = useState('')
  const [reset, setReset] = useState(false)
  const [paused, setPaused] = useState(false)
  const [requests] = useState(latestRequest)
  const channel = useRef<BroadcastChannel | null>(null)
  const operation = useOperation(snapshot, setSnapshot)

  async function load(action: 'state' | 'reset' | Account = 'state') {
    const task = requests.begin()
    operation.clear()
    setSnapshot(undefined)
    setReset(false)
    setFailure('')
    try {
      const next = action === 'state' ? await api.state(task.signal)
        : action === 'reset' ? await api.reset() : await api.session(action)
      if (!task.current()) return
      if (action !== 'state') channel.current?.postMessage('changed')
      setSnapshot(next)
      if (action === 'reset') move('buy')
    } catch (reason) {
      if (task.current()) setFailure(describeError(reason))
    }
  }

  useEffect(() => {
    void load()
    // Tabs sharing a cookie must drop private state on account changes.
    if ('BroadcastChannel' in window) {
      const bus = new BroadcastChannel('encore-wallet')
      bus.onmessage = () => void load()
      channel.current = bus
    }
    const resume = (event: PageTransitionEvent) => { if (event.persisted) void load() }
    window.addEventListener('pageshow', resume)
    return () => {
      channel.current?.close()
      requests.cancel()
      window.removeEventListener('pageshow', resume)
    }
  }, [requests])

  useEffect(() => {
    if (operation.result?.evidence.writes) channel.current?.postMessage('changed')
  }, [operation.result])

  function move(next: Stop) {
    if (step === next) return
    operation.clear()
    history.replaceState(null, '', '#' + next)
    setStep(next)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  const user = snapshot?.wallet.user
  const pauseLabel = paused ? 'Włącz animacje' : 'Wstrzymaj animacje'
  const inOla = user === 'ola'
  const writing = operation.writing
  return (
    <div className={paused ? 'app paused' : 'app'} data-step={step} onClickCapture={press}>
      <a className="skip" href="#content">Przejdź do treści</a>
      <header className="bar">
        <div className="brand"><img width="48" height="44" src="/ticket.svg" alt="" />Encore Guard</div>
        <GlassTabs options={route} value={step} disabled={writing} onValueChange={move} />
        <div className="controls">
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
        <Panorama step={step} phase={operation.phase} decision={operation.result?.decision}>
          {step === 'verify' ? <Player key={user} /> : (
            <div className="scale-tag">
              <span>Scenariusz festiwalu</span>
              <b>3 dni / 500 tys. odwiedzin</b>
            </div>
          )}
        </Panorama>
        <div className="desk">
          <div className="sheet">
            <div className="sheet-header">
              <span className="label"><span className="light" /> {locations[step]}</span>
              <span className="sheet-line" aria-hidden />
              <span className="folio">0{steps.indexOf(step) + 1} / 03</span>
            </div>
            {failure ? <Issue message={failure} retry={() => void load()} /> : !snapshot
              ? <Busy>Otwieram portfel…</Busy> : (
                <>
                  <div className="page" key={step + user} aria-label={locations[step]}>
                    {inOla && step === 'transfer' && (
                      <button className="return" type="button" disabled={writing} onClick={() => void load('max')}>
                        Wróć do Maxa <ArrowRight />
                      </button>
                    )}
                    {step === 'verify' ? <Verify snapshot={snapshot} operation={operation} /> : (
                      <Trade step={step} snapshot={snapshot} operation={operation} move={move} switchTo={load} />
                    )}
                  </div>
                  <div className="tear" aria-hidden />
                  <Wallet key={user} snapshot={snapshot} />
                </>
              )}
          </div>
          <footer><ShieldCheck size={16} />Demo · Dane fikcyjne, bez prawdziwych płatności</footer>
        </div>
      </main>
      {reset && (
        <Modal title="Zresetować demo?" close={() => setReset(false)}>
          <p>Wrócisz do Maxa z początkowym saldem i biletami. Utracisz zmiany z tego pokazu.</p>
          <div className="actions">
            <button className="plain" onClick={() => setReset(false)}>Anuluj</button>
            <button className="small" onClick={() => void load('reset')}>Przywróć stan początkowy</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
