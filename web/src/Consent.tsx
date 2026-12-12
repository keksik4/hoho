import { useEffect, useRef, useState } from 'react'
import { BadgeCheck, CircleAlert, Clock3, RefreshCw, ShieldCheck } from 'lucide-react'
import type { Deal, Proposal, Receipt, Snapshot } from '../../shared/shop.ts'
import { duration, names, pln } from './logic.ts'
import { GlassSlideToConfirm, still } from './glass/controls.tsx'
import { Payment } from './Payment.tsx'
import { Proof } from './ui.tsx'
import type { Operation } from './useOperation.ts'

export function Merchant({ name }: { name: string }) {
  const logo = name.toLowerCase()
  return (
    <span className="merchant">
      <svg viewBox="0 0 34 34" width="32" height="32" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
        {logo === 'fala' ? <g>
          <circle cx="17" cy="17" r="16" fill="#204edc" />
          <path d="M7 16Q12 7 17 13T27 11M7 23Q12 14 17 20T27 18" stroke="white" strokeWidth="3.3" fill="none"/>
        </g> : logo === 'piksel' ? <g transform="translate(2 2)">
          <rect width="30" height="30" rx="8" fill="#ffb132"/>
          <path d="M7 5H20V9H24V16H20V20H13V25H7ZM13 10V15H18V10Z" fillRule="evenodd" fill="#422647"/>
        </g> : logo === 'metro' ? <g>
          <path d="M2 28L8 4H26L32 28Z" fill="#0c7358"/>
          <path d="M9 22L12 12L17 20L22 12L25 22" fill="none" stroke="#adf6bb" strokeWidth="3.5"/>
        </g> : <path d="M4 13L9 5H25L30 13H27V29H7V13Z" fill="#9fc6ff" stroke="#173257"/>}
      </svg>
      <b>{name}</b>
    </span>
  )
}

export function Offers({ deals, pick }: { deals: Deal[]; pick?: Deal }) {
  return (
    <div className="offers" data-count={deals.length} aria-label="Ceny z dostawą">
      {deals.map(deal => (
        <div className="deal" key={deal.dealId} data-picked={deal.dealId === pick?.dealId}>
          <div className="row">
            <Merchant name={deal.merchant} />
            {deal.dealId === pick?.dealId && <BadgeCheck aria-label="Wybrana oferta" size={20} />}
          </div>
          <span>{pln(deal.baseGrosz)} + {pln(deal.shippingGrosz)}</span>
          <strong>{pln(deal.totalGrosz)}</strong>
          <span>Dostawa · {duration(deal.deliveryDays)}</span>
        </div>
      ))}
    </div>
  )
}

type ConsentProps = { snapshot: Snapshot; proposal: Proposal; operation: Operation; guided: boolean }

export function Consent({ snapshot, proposal, operation, guided }: ConsentProps) {
  const { phase, resolve, result } = operation
  const [method, setMethod] = useState<Receipt['method']>('wallet')
  const [expires, setExpires] = useState(false)
  const section = useRef<HTMLElement>(null)
  const { intent, deal } = proposal
  const buy = intent.kind === 'buy'
  const current = buy ? snapshot.products.find(p => p.id === intent.productId) ?? result?.product : undefined
  const confirm = () => resolve('confirm', buy ? method : undefined)
  const price = current?.deals.find(d => d.dealId === deal?.dealId)
  const changed = deal && price && (deal.totalGrosz !== price.totalGrosz || deal.version !== price.version)
  const time = new Date(proposal.expiresAt)

  useEffect(() => {
    const node = section.current
    if (node && node.getBoundingClientRect().top < 0) {
      node.scrollIntoView({ block: 'start', behavior: still() ? 'instant' : 'smooth' })
    }
    const timer = setTimeout(() => setExpires(true), Math.max(0, Date.parse(proposal.expiresAt) - Date.now()))
    return () => clearTimeout(timer)
  }, [proposal.expiresAt])

  return (
    <section className="consent" aria-label="Decyzja" data-testid="decision" data-decision="review"
      data-reason={result?.evidence.reason} ref={section}>
      <div className="row">
        <span className="label"><ShieldCheck size={18} /> Czekam na zgodę</span>
        <span className="time"><Clock3 size={15} />do {time.toLocaleTimeString('pl-PL')}</span>
      </div>
      <h2>{buy ? current?.title : 'Potwierdź przekazanie karty'}</h2>
      {buy && current && <Offers deals={current.deals} pick={changed ? undefined : deal} />}
      <p className={buy && !current?.referenceId ? 'sr-only' : 'summary'}>{proposal.summary}</p>
      {!changed && result?.signals[0] && <p className="signal">{result.signals[0]}</p>}
      {changed && <div role="alert" className="price-change">
        <CircleAlert />
        <div>
          <strong>Cena się zmieniła</strong>
          <p>W propozycji {pln(deal.totalGrosz)}. W sklepie {pln(price.totalGrosz)}.</p>
          <p>Potwierdzenie dotyczy tylko pierwotnej ceny.</p>
        </div>
      </div>}
      <div className="total row">
        <span>{buy ? 'Do zapłaty z limitu ' + pln(intent.limitGrosz) : intent.itemId + ' · v' + proposal.version + ' →'}</span>
        <strong>{buy ? pln(deal!.totalGrosz) : names[intent.recipient]}</strong>
      </div>
      {buy && <Payment value={method} choose={setMethod} disabled={!!phase || expires} />}
      <div className="consent-info">
        <Proof items={result?.checks ?? result?.evidence.checks} signals={result?.signals} />
        {guided && buy && !changed && !expires && (
          <button type="button" disabled={!!phase} className="market plain" onClick={() => resolve('market')}>
            <RefreshCw /> Zmień cenę w sklepie
          </button>
        )}
      </div>
      {expires ? <p role="status">Czas minął. Anuluj i poproś o nową propozycję.</p> : (
        <GlassSlideToConfirm label="Przesuń, by potwierdzić" disabled={!!phase} onConfirm={confirm} />
      )}
      <div className="confirm-actions">
        <button type="button" className="plain" disabled={!!phase} onClick={() => resolve('cancel')}>
          {phase === 'cancel' ? 'Anuluję…' : 'Anuluj'}
        </button>
        <button type="button" className="small" disabled={!!phase || expires} onClick={confirm}>
          {phase === 'confirm' ? 'Zapisuję…' : buy ? 'Potwierdź zakup' : 'Potwierdź przekazanie'}
        </button>
      </div>
    </section>
  )
}
