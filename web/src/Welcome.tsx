import { BookOpen, Gift, Headphones, LampDesk, MessageCircleMore, ShoppingBag, Speaker, Ticket, Backpack } from 'lucide-react'
import type { Account, Mode } from './logic.ts'
import type { Operation } from './useOperation.ts'
import { AgentJourney } from './art/AgentJourney.tsx'
import { holiday } from './presentation.ts'
import { routeFor } from './route.ts'

const heads = {
  idle: 'Czego szukasz?',
  buy: 'Znajdź najlepszą cenę',
  transfer: 'Przekaż kartę',
  verify: 'Sprawdź ofertę',
  assist: 'Twoja prośba',
}
const intros = {
  idle: 'Porównam oferty, sprawdzę Twoje karty i policzę pełny koszt zakupu.',
  buy: 'Porównam kwoty z dostawą. O zakupie decydujesz Ty.',
  transfer: 'Sprawdzę właściciela i poproszę Cię o potwierdzenie.',
  verify: 'Porównam wiadomość sprzedawcy z rejestrem festiwalu.',
  assist: 'Sprawdzam, czego potrzebujesz.',
}

const icons: Record<string, typeof ShoppingBag> = {
  headphones: Headphones, speaker: Speaker, backpack: Backpack, reader: BookOpen, lamp: LampDesk,
}
type Props = { draft: string; mode: Mode; operation: Operation; user: Account; paused: boolean; product?: string }
export function Welcome({ draft, mode, operation, user, paused, product }: Props) {
  const { phase, submitted, result, error, syncing } = operation
  const trip = routeFor(mode, submitted, result, product)
  const { destination } = trip
  const reason = result?.evidence.reason
  const typing = mode === 'assist' && !!draft.trim() && !submitted
  const hint = typing ? routeFor(mode, { message: draft, intent: { kind: 'assist' } }) : undefined
  const Icon = hint?.destination === 'verify' ? Ticket : hint?.destination === 'transfer' ? Gift
    : hint?.destination === 'buy' ? icons[hint.product ?? ''] ?? ShoppingBag : MessageCircleMore
  const heading = reason === 'CANCELLED' ? 'Anulowano prośbę' : reason === 'PURCHASED' ? 'Zakup gotowy'
    : reason === 'TRANSFERRED' ? 'Karta przekazana' : heads[destination]
  const line = error ? 'Nie udało się dokończyć zadania.' : syncing ? 'Odświeżam karty i zamówienia.'
    : phase === 'confirm' ? 'Sprawdzam zgodę i warunki operacji.'
    : phase === 'cancel' ? 'Anuluję propozycję.'
    : phase ? 'Analizuję Twoją prośbę…'
    : result?.proposal ? 'Sprawdź szczegóły i zdecyduj, czy kontynuować.'
    : reason === 'CANCELLED' ? 'Prośba anulowana. Nic się nie zmieniło.'
    : reason === 'CLARIFY' ? 'Potrzebuję jeszcze kilku informacji.'
    : result ? 'Poniżej znajdziesz wynik i jego uzasadnienie.' : intros[destination]
  return (
    <div className="welcome" data-typing={typing}>
      <div className="hello">
        <h1 key={heading}>{heading}</h1>
        <p key={line}>{line}</p>
      </div>
      <div className="street-view">
        <AgentJourney {...trip} winter={holiday(submitted?.message ?? draft)} phase={phase} decision={result?.decision} reason={reason}
          sender={user} paused={paused} interrupted={!!error} />
        {typing && <span className="thought" aria-hidden="true" key={hint?.product ?? hint?.destination}><Icon /></span>}
      </div>
    </div>
  )
}
