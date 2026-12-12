import { useEffect, useRef, useState } from 'react'
import { History, Ticket, WalletCards } from 'lucide-react'
import type { Snapshot } from '../../shared/contract.ts'
import { activity, names, pln, reasons } from './logic.ts'
import { Checks, decisions, Modal } from './ui.tsx'
import { still } from './glass/controls.tsx'

const clock = new Intl.DateTimeFormat('pl-PL', { timeStyle: 'medium' })

function Balance({ value }: { value: number }) {
  const previous = useRef(value)
  const [shown, setShown] = useState(value)
  useEffect(() => {
    const before = previous.current
    previous.current = value
    if (still() || before === value) { setShown(value); return }
    const start = performance.now()
    let frame = 0
    function tick(now: number) {
      const t = Math.min(1, (now - start) / 650)
      setShown(t === 1 ? value : Math.round((value + (before - value) * (1 - t) ** 3) / 100) * 100)
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value])
  return <strong aria-label={'Saldo ' + pln(value)} data-testid="balance">{pln(shown)}</strong>
}

export function Wallet({ snapshot }: { snapshot: Snapshot }) {
  const { wallet, events } = snapshot
  const [history, setHistory] = useState(false)
  const [passId, setPassId] = useState('')
  const selected = wallet.tickets.find(t => t.id === passId)
  return (
    <aside className="wallet" aria-label="Portfel">
      <div className="row wallet-top">
        <h2><WalletCards />Portfel · {names[wallet.user]}</h2>
        <button className="plain history-link" aria-label="Historia operacji" onClick={() => setHistory(true)}>
          <History />Historia
        </button>
      </div>
      <div className="row wallet-bottom">
        <div className="balance">
          <span>Saldo</span>
          <Balance value={wallet.balanceGrosz} />
        </div>
        <div className="passes">
          {!wallet.tickets.length && <span className="no-pass">Nie masz jeszcze biletów</span>}
          {wallet.tickets.map(pass => (
            <button type="button" className="pass" onClick={() => setPassId(pass.id)}
              key={pass.id + ':' + pass.version} data-ticket={pass.id} data-version={pass.version}
              data-testid={'ticket-' + pass.id}>
              <Ticket aria-hidden />
              <b>{pass.id}</b><small>v{pass.version}</small>
              <span className="sr-only">Bilet, sektor {pass.sector}</span>
            </button>
          ))}
        </div>
      </div>
      {selected && (
        <Modal title={'Bilet ' + selected.id} close={() => setPassId('')}>
          <div className="large-ticket">
            <div className="row"><strong>{selected.event}</strong><Ticket /></div>
            <div className="row"><span>Sektor {selected.sector}</span><b>Wersja {selected.version}</b></div>
            <div className="barcode" aria-hidden />
            <div className="row"><b>{selected.id}</b><span>{names[wallet.user]}</span></div>
          </div>
          <p>To bilet demonstracyjny. Wzór na dole nie służy do wejścia.</p>
        </Modal>
      )}
      {history && (
        <Modal title="Historia operacji" close={() => setHistory(false)}>
          {events.length === 0 && <p>W tej sesji nie ma jeszcze operacji.</p>}
          <ol className="history">
            {events.map(item => (
              <li key={item.id}>
                <div className="row">
                  <strong>{activity[item.action] || 'Operacja'} · {item.reason === 'CANCELLED' ? 'Anulowano' : decisions[item.decision].label}</strong>
                  <time dateTime={item.time}>{Number.isFinite(Date.parse(item.time)) ? clock.format(new Date(item.time)) : 'Brak godziny'}</time>
                </div>
                <p>{reasons[item.reason] || 'Zarejestrowano decyzję serwera.'}</p>
                <details>
                  <summary>Szczegóły · zmienione wpisy {item.writes}</summary>
                  <Checks items={item.checks} />
                  <small>Kod decyzji <code>{item.reason}</code></small>
                </details>
              </li>
            ))}
          </ol>
        </Modal>
      )}
    </aside>
  )
}
