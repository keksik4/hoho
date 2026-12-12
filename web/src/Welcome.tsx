import { BookOpen, Gift, Headphones, LampDesk, MessageCircleMore, ShoppingBag, Speaker, Ticket, Backpack } from 'lucide-react'
import type { Account, Mode } from './logic.ts'
import type { Operation } from './useOperation.ts'
import { AgentJourney } from './art/AgentJourney.tsx'
import type { GiftPerson } from './FamilyPicker.tsx'
import { FamilyGuest } from './FamilyGuest.tsx'
import { routeFor } from './route.ts'

const heads = {
  idle: 'Czego szukasz?',
  buy: 'Znajdź najlepszą cenę',
  transfer: 'Przekaż kartę',
  verify: 'Sprawdź ofertę',
  assist: 'Twoja prośba',
}

const icons: Record<string, typeof ShoppingBag> = {
  headphones: Headphones, speaker: Speaker, backpack: Backpack, reader: BookOpen, lamp: LampDesk,
}
type Props = { guest?: GiftPerson; winter: boolean; draft: string; mode: Mode; operation: Operation; user: Account; paused: boolean; product?: string }
export function Welcome({ guest, winter, draft, mode, operation, user, paused, product }: Props) {
  const { phase, submitted, result, error, syncing } = operation
  const trip = routeFor(mode, submitted, result, product)
  const { destination } = trip
  const reason = result?.evidence.reason
  const typing = !guest && mode === 'assist' && !!draft.trim() && !submitted
  const hint = typing ? routeFor(mode, { message: draft, intent: { kind: 'assist' } }) : undefined
  const Icon = hint?.destination === 'verify' ? Ticket : hint?.destination === 'transfer' ? Gift
    : hint?.destination === 'buy' ? icons[hint.product ?? ''] ?? ShoppingBag : MessageCircleMore
  const hero = winter && destination === 'idle' && !phase && !result && !error
  const heading = guest && submitted?.intent.kind === 'assist' && submitted.intent.inspiration ? 'Pomysły na prezent'
    : reason === 'CANCELLED' ? 'Anulowano prośbę' : reason === 'PURCHASED' ? 'Zakup gotowy'
    : reason === 'TRANSFERRED' ? 'Karta przekazana' : heads[destination]
  const line = error ? 'Nie udało się dokończyć zadania.' : syncing ? 'Odświeżam karty i zamówienia.'
    : phase === 'confirm' ? 'Sprawdzam zgodę i warunki operacji.'
    : phase === 'cancel' ? 'Anuluję propozycję.'
    : phase ? 'Analizuję Twoją prośbę…'
    : ''
  return (
    <div className="welcome" data-typing={typing}>
      <div className="hello">
        {hero ? <h1 key="winter-title" className="winter-title">Co włożyć{' '}<em>pod choinkę?
          <svg aria-hidden="true" viewBox="0 0 450 28" fill="none" preserveAspectRatio="none">
            <path d="M5 22Q156 -2 442 13M172 18Q240 10 332 15" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
          </svg>
        </em></h1> : <h1 key={heading}>{heading}</h1>}
        {(phase || error || syncing) && <p key={line} role="status">{line}</p>}
      </div>
      <div className="street-view">
        <AgentJourney {...trip} hasGuest={!!guest} winter={winter} phase={phase} decision={result?.decision} reason={reason}
          sender={user} paused={paused} interrupted={!!error} />
        {guest && <span className="journey-guest" key={guest.id}>
          <FamilyGuest person={guest.person} name={guest.name} paused={paused} />
        </span>}
        {typing && <span className="thought" aria-hidden="true" key={hint?.product ?? hint?.destination}><Icon /></span>}
      </div>
    </div>
  )
}
