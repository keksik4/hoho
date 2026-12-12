import { useState } from 'react'
import { ArrowUpRight, Check, ChevronRight, Copy, ShieldCheck } from 'lucide-react'
import { t } from './i18n.ts'
import { Modal } from './ui.tsx'
import './agent-connect.css'

const apps = { codex: 'Codex', claude: 'Claude Code', cursor: 'Cursor', vscode: 'VS Code', openai: 'ChatGPT' }
type Client = keyof typeof apps
const clients = Object.keys(apps) as Client[]
const endpoint = /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(location.origin)
  ? location.origin + '/mcp' : 'http://127.0.0.1:3217/mcp'

function mark(app: Client) {
  return <img key={app} src={'/marks/' + app + '.svg'} alt="" width="22" height="22" />
}

function Clip({ value, label }: { value: string; label: string }) {
  const [state, set] = useState<'idle' | 'copied' | 'manual'>('idle')
  async function copy() {
    try { await navigator.clipboard.writeText(value); set('copied') }
    catch { set('manual') }
  }
  return <>
    <button className="agent-copy" type="button" onClick={copy}>
      {state === 'copied' ? <Check /> : <Copy />}{state === 'copied' ? t('Skopiowano', 'Copied') : label}
    </button>
    {state === 'manual' && <code tabIndex={0}>{value}</code>}
  </>
}

function Connection() {
  const sample = t('Zapłać poza platformą, masz tylko 10 minut.', 'Pay outside the platform right now. You have ten minutes.')
  const [client, choose] = useState<Client>('codex')
  const [test, setTest] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')
  const prompt = t('Użyj narzędzia check_offer w sHoHop i oceń tę wiadomość. „', 'Assess this seller message using sHoHop’s check_offer tool. “') + sample + '”'
  const command = client === 'codex' ? 'codex mcp add shohop --url ' + endpoint
    : 'claude mcp add --transport http shohop ' + endpoint
  const link = client === 'cursor' ? 'cursor://anysphere.cursor-deeplink/mcp/install?name=shohop&config=' + encodeURIComponent(btoa(JSON.stringify({ url: endpoint })))
    : client === 'vscode' ? 'vscode:mcp/install?' + encodeURIComponent(JSON.stringify({ name: 'shohop', type: 'http', url: endpoint }))
    : 'codex://new?prompt=' + encodeURIComponent(prompt)
  async function probe() {
    setTest('busy')
    try {
      const r = await fetch('/mcp', {
        method: 'POST', credentials: 'omit', signal: AbortSignal.timeout(6000),
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-11-25' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'check_offer', arguments: { text: sample } } }),
      })
      const data = (await r.json())?.result?.structuredContent
      setTest(r.ok && data?.status === 'blocked' && data.signals?.length >= 2 ? 'done' : 'error')
    } catch { setTest('error') }
  }
  return <div className="agent-body">
    <p>{t('Porównuj prezenty, szukaj koncertów i sprawdzaj oferty w swoim czacie. Agent nie ma dostępu do kart ani płatności.',
      'Compare gifts, find concerts and check offers in your chat. Your agent cannot access cards or make payments.')}</p>
    <div className="agent-clients" role="group" aria-label={t('Wybierz aplikację', 'Choose an app')}>
      {clients.map(app => <button key={app} type="button" aria-pressed={client === app} onClick={() => choose(app)}>{mark(app)}{apps[app]}</button>)}
    </div>
    <div key={client} className="agent-setup">
      {client === 'openai' ? <>
        <p>{t('ChatGPT w przeglądarce wymaga bezpiecznego tunelu lub serwera HTTPS. Lokalny adres działa w aplikacjach na tym komputerze.',
          'ChatGPT on the web requires a secure tunnel or HTTPS server. The local address works with clients on this computer.')}</p>
        <a href="https://developers.openai.com/api/docs/guides/secure-mcp-tunnels" target="_blank" rel="noreferrer">{t('Konfiguracja OpenAI', 'OpenAI setup')} <ArrowUpRight /></a>
      </> : <>
        <p>{client === 'codex' || client === 'claude'
          ? t('Pierwsze połączenie? Wklej polecenie w terminalu i otwórz nowy czat. Jeśli masz już sHoHop, od razu zadaj pytanie.',
            'First time? Run the command in your terminal and start a new chat. If sHoHop is installed, ask your agent now.')
          : t('Potwierdź dodanie sHoHop w aplikacji na tym komputerze. Pozostaw serwer włączony.',
            'Approve sHoHop in the app on this computer. Keep the server running.')}
        </p>
        {(client === 'codex' || client === 'claude') && <code>{command}</code>}
        <div className="agent-links">
          {client !== 'claude' && <a href={link}>{client === 'codex' ? t('Zapytaj w Codex', 'Ask in Codex') : t('Dodaj do ', 'Add to ') + apps[client]}<ArrowUpRight /></a>}
          {(client === 'codex' || client === 'claude') && <Clip label={t('Kopiuj polecenie', 'Copy command')} value={command} />}
          {client !== 'codex' && <Clip label={t('Kopiuj pytanie', 'Copy question')} value={prompt} />}
        </div>
      </>}
    </div>
    <div className="agent-endpoint"><code>{endpoint}</code><Clip label={t('Kopiuj adres', 'Copy URL')} value={endpoint} /></div>
    <div className="agent-probe">
      <strong><ShieldCheck />{t('Sprawdź ofertę przez MCP', 'Check an offer via MCP')}</strong>
      <p>{t('„','“')}{sample}”</p>
      {test === 'done' ? <b role="status">{t('MCP działa. Wykryto presję czasu i płatność poza platformą.', 'MCP is working. Time pressure and off-platform payment detected.')}</b>
        : <button type="button" disabled={test === 'busy'} onClick={probe}>{test === 'busy' ? t('Sprawdzam…', 'Checking…') : t('Uruchom test', 'Run test')}<ChevronRight /></button>}
      {test === 'error' && <p role="alert">{t('Brak potwierdzenia. Sprawdź serwer i spróbuj ponownie.', 'No confirmation. Check the server and try again.')}</p>}
    </div>
  </div>
}

export function AgentConnect() {
  const [open, set] = useState(false)
  const title = t('Połącz z agentem', 'Connect your agent')
  return <>
    <button type="button" className="connect-agent" aria-haspopup="dialog" onClick={() => set(true)}>
      <span>{clients.map(mark)}</span>{title} <b>MCP</b><ChevronRight aria-hidden />
    </button>
    {open && <Modal title={title + ' · MCP'} close={() => set(false)}><Connection /></Modal>}
  </>
}
