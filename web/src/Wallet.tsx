import { useState } from 'react'
import { ChevronRight, History, Ticket, WalletCards } from 'lucide-react'
import type { Snapshot } from '../../shared/contract.ts'
import { decisions, Modal, names, pln } from './ui.tsx'

const clock = new Intl.DateTimeFormat('pl-PL', { timeStyle: 'medium' })

export function Wallet({ snapshot }: { snapshot: Snapshot }) {
  const { wallet, events } = snapshot
  const [history, setHistory] = useState(false)
  return (
    <aside className="wallet" aria-label="Portfel">
      <div className="row">
        <h2><WalletCards />Mój portfel</h2>
        <span className="user">{names[wallet.user]}</span>
      </div>
      <div className="row balance">
        Saldo <strong aria-label="Saldo" data-testid="balance">{pln(wallet.balanceGrosz)}</strong>
      </div>
      <div className="passes">
        {!wallet.tickets.length && <p className="no-pass"><Ticket />Nie masz jeszcze biletów</p>}
        {wallet.tickets.map(pass => (
          <div className="pass" key={pass.id + ':' + pass.version} data-ticket={pass.id}>
            <div className="stamp" aria-hidden="true"><Ticket /></div>
            <div>
              <strong>{pass.event}</strong>
              <p>{pass.sector} · wersja {pass.version}</p>
            </div>
            <div className="stub">
              <div aria-hidden="true" />
              <b>{pass.id}</b>
            </div>
          </div>
        ))}
      </div>
      <button className="link" onClick={() => setHistory(true)}>
        <History />Historia operacji<ChevronRight />
      </button>
      {history && (
        <Modal title="Historia operacji" close={() => setHistory(false)}>
          {events.length === 0 && <p>W tej sesji nie ma jeszcze operacji.</p>}
          <ol className="history">
            {events.map(item => (
              <li key={item.id}>
                <div className="row">
                  <strong>{item.action} · {decisions[item.decision].label}</strong>
                  <time dateTime={item.time}>{Number.isFinite(Date.parse(item.time)) ? clock.format(new Date(item.time)) : '—'}</time>
                </div>
                <p>{item.reason}</p>
                <small>Zmiany w rejestrze {item.writes} · {item.id}</small>
              </li>
            ))}
          </ol>
        </Modal>
      )}
    </aside>
  )
}
