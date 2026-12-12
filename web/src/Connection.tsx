import { useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, KeyRound, LockKeyhole, Play, Unplug } from 'lucide-react'
import { analysisMode, trackMode, watchMode } from './analysisMode.ts'
import { t } from './i18n.ts'
import { Brand, Snow } from './Season.tsx'
import { LanguageToggle } from './LanguageToggle.tsx'
import { AgentJourney } from './art/AgentJourney.tsx'
import { AgentConnect } from './AgentConnect.tsx'
import './connection.css'

type Problem = 'invalid' | 'network' | 'busy' | 'session'

function ConnectionControls({ enter, start = false }: { enter: () => void; start?: boolean }) {
  const mode = useSyncExternalStore(watchMode, analysisMode)
  const [editing, edit] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem>()
  const input = useRef<HTMLInputElement>(null)
  const messages = {
    invalid: t('Sprawdź klucz Anthropic i dostęp do modelu. Możesz też uruchomić demo.',
      'Check your Anthropic key and model access, or try the demo.'),
    network: t('Nie udało się połączyć z Claude. Spróbuj ponownie lub wybierz demo.',
      'Could not connect to Claude. Please retry or use the demo.'),
    busy: t('Serwer jest zajęty. Spróbuj ponownie za chwilę.', 'Server busy. Try again shortly.'),
    session: t('Sesja się zmieniła. Odśwież stronę.', 'Your session changed. Reload the page.'),
  }
  async function change(event?: FormEvent) {
    event?.preventDefault()
    if (busy) return
    const disconnect = mode === 'session'
    const key = input.current?.value.trim()
    if (input.current) input.current.value = ''
    if (!disconnect && !key) { setProblem('invalid'); return }
    setBusy(true)
    setProblem(undefined)
    try {
      const response = await fetch('/api/connection', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
        signal: AbortSignal.timeout(11_000),
        headers: { 'Content-Type': 'application/json', 'X-sHoHop-Setup': '1' },
        body: JSON.stringify(disconnect ? { action: 'disconnect' } : { action: 'connect', key }),
      })
      const expected = disconnect ? 'local' : 'session'
      if (!response.ok || response.headers.get('X-sHoHop-Analyzer') !== expected) {
        setProblem([400, 422].includes(response.status) ? 'invalid' : response.status === 429 ? 'busy'
          : [401, 403, 404, 409].includes(response.status) ? 'session' : 'network')
        return
      }
      if (disconnect) enter()
      edit(false)
      trackMode(response.headers)
    } catch { setProblem('network') }
    finally { setBusy(false) }
  }
  const demo = <button type="button" className="connect-demo" disabled={busy} onClick={enter}>
    <Play aria-hidden />{t('Wyświetl demo', 'View demo')}
  </button>
  return <div className="connection-controls" aria-busy={busy}>
    {mode !== 'local' ? <>
      <div className="connection-status"><Check aria-hidden />{t('Claude jest podłączony', 'Claude connected')}</div>
      <p>{mode === 'session'
        ? t('Klucz działa w tej sesji przez godzinę. Zmiana konta lub reset rozłącza Claude.',
          'Your key works for one hour in this session. Switching accounts or resetting disconnects Claude.')
        : t('Połączeniem zarządza serwer. Nie musisz wpisywać klucza.', 'The server manages this connection. No key is required here.')}</p>
      {mode === 'session' && <button className="connect-demo" type="button" disabled={busy} onClick={() => void change()}>
        <Unplug aria-hidden />{t('Odłącz klucz i wróć do demo', 'Disconnect and return to demo')}
      </button>}
    </> : editing ? <>
      <button type="button" className="connect-back" disabled={busy} onClick={() => { edit(false); setProblem(undefined) }}>
        <ArrowLeft aria-hidden />{t('Wróć', 'Back')}
      </button>
      <form method="post" onSubmit={change} autoComplete="off">
        <label htmlFor="connection-key">{t('Klucz API Anthropic', 'Anthropic API key')}</label>
        <input ref={input} id="connection-key" type="password" autoComplete="off" autoFocus maxLength={400}
          placeholder="sk-ant-…" aria-describedby="connection-hint" required disabled={busy} spellCheck={false} />
        <p id="connection-hint"><LockKeyhole aria-hidden />{t(
          'Lokalny serwer przechowa klucz w pamięci przez maks. godzinę. Użycie Claude może wiązać się z opłatami.',
          'This local server keeps your key in memory for up to one hour. Using Claude may incur charges.')}</p>
        <button type="submit" className="connect-primary" disabled={busy}>
          {busy ? t('Sprawdzam dostęp…', 'Checking access…') : t('Połącz z Claude', 'Connect to Claude')}<ArrowRight aria-hidden />
        </button>
      </form>
      {start && demo}
    </> : <>
      {!start && <p>{t('Demo korzysta z zapisanego katalogu i lokalnych reguł. Podłącz Claude, aby analizować zapytania z modelem.',
        'The demo uses a saved catalogue and local rules. Connect Claude to analyse requests with the model.')}</p>}
      <button type="button" className="connect-primary" onClick={() => edit(true)}>
        <KeyRound aria-hidden />{t('Wpisz klucz API', 'Enter API key')}
      </button>
      {start && demo}
    </>}
    {problem && <p className="connection-error" role="alert">{messages[problem]}</p>}
  </div>
}

export function ConnectionSettings({ enter }: { enter: () => void }) {
  return <div className="connection-settings">
    <h3><img src="/marks/claude.svg" width="22" height="22" alt="" />Claude</h3>
    <ConnectionControls enter={enter} />
    <h3>{t('Twój czat', 'Your chat')}</h3>
    <p>{t('Wypróbuj sprawdzanie ofert w swoim asystencie. MCP nie korzysta z klucza wpisanego w przeglądarce.',
      'Check offers in your own assistant. MCP does not use a key entered in this browser.')}</p>
    <AgentConnect />
  </div>
}

export function ConnectionStart({ enter, paused, winter }: { enter: () => void; paused: boolean; winter: boolean }) {
  return <div className="connection-start" data-season={winter ? 'winter' : 'classic'}>
    {winter && <Snow paused={paused} />}
    <header><span className="brand"><Brand /></span><LanguageToggle /></header>
    <main>
      <div className="connection-scene" aria-hidden="true">
        <AgentJourney destination="transfer" sender="max" paused={paused} winter={winter} />
      </div>
      <h1>{t('Znajdź prezent ', 'Find a gift ')}<em>{t('dla bliskich', 'they’ll love')}</em></h1>
      <p>{t('Wpisz klucz API, aby korzystać z Claude, albo wyświetl demo z lokalnym katalogiem i symulowaną płatnością.',
        'Enter your API key to use Claude, or view the demo with a local catalogue and simulated checkout.')}</p>
      <ConnectionControls start enter={enter} />
    </main>
  </div>
}
