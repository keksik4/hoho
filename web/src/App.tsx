import { useEffect, useState } from 'react'
import { ChevronDown, Pause, Play, RotateCcw, ShieldCheck, UserRound } from 'lucide-react'
import type { Snapshot } from '../../shared/contract.ts'
import { api, describeError } from './api.ts'
import { Busy, Issue, Modal, names } from './ui.tsx'
import { Verify } from './Verify.tsx'
import { Wallet } from './Wallet.tsx'
import { Panorama } from './Panorama.tsx'

type Load = 'reset' | 'max' | 'ola' | 'state'

export function App() {
  const [snapshot, setSnapshot] = useState<Snapshot>()
  const [error, setError] = useState('')
  const [reset, setReset] = useState(false)
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)

  async function load(action: Load = 'state') {
    // Drop the former account's entire subtree before requesting another session.
    setSnapshot(undefined)
    setReset(false)
    setError('')
    try {
      const next = action === 'state' ? await api.state()
        : action === 'reset' ? await api.reset() : await api.session(action)
      setSnapshot(next)
    } catch (reason) {
      setError(describeError(reason))
    }
  }

  useEffect(() => { void load() }, [])

  const user = snapshot?.wallet.user
  const pauseLabel = paused ? 'Włącz animacje' : 'Wstrzymaj animacje'
  return (
    <div className={paused ? 'app paused' : 'app'}>
      <a className="skip" href="#content">Przejdź do treści</a>
      <header className="hero">
        <div className="bar">
          <div className="brand"><img width="48" height="44" src="/ticket.svg" alt="" />Encore Guard</div>
          <div className="controls">
            <button type="button" className="icon glass motion" aria-label={pauseLabel}
              title={pauseLabel} onClick={() => setPaused(!paused)}>{paused ? <Play /> : <Pause />}</button>
            <button type="button" className="icon glass" aria-label="Zresetuj demo" title="Zresetuj demo"
              disabled={!snapshot} onClick={() => setReset(true)}><RotateCcw /></button>
            {user && (
              <div className="account glass select">
                <UserRound />
                <select aria-label="Konto" value={user} onChange={event => {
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
        <Panorama />
      </header>
      <main id="content">
        {error ? <Issue message={error} retry={() => void load()} /> : !snapshot
          ? <Busy>Otwieram portfel…</Busy> : (
            <div className="workspace" key={snapshot.wallet.user}>
              <Verify snapshot={snapshot} update={setSnapshot} />
              <Wallet snapshot={snapshot} />
            </div>
          )}
      </main>
      <footer><ShieldCheck size={17} />Demo · Dane fikcyjne, bez prawdziwych płatności</footer>
      {reset && (
        <Modal title="Zresetować demo?" close={() => setReset(false)}>
          <p>Wrócisz do Maxa z początkowym saldem i biletami. Utracisz zmiany z tego pokazu.</p>
          <div className="actions">
            <button className="secondary" onClick={() => setReset(false)}>Anuluj</button>
            <button className="primary" onClick={() => void load('reset')}>Przywróć stan początkowy</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
