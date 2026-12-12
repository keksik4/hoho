import { ChevronRight, Gift, Headphones, Play, Ticket } from 'lucide-react'
import type { Stop } from './logic.ts'

const cards = [
  { type: 'buy', icon: Headphones, title: 'Kup słuchawki', caption: 'Pokaz JBL · ręcznie Sony 3D' },
  { type: 'transfer', icon: Gift, title: 'Negocjuj cenę', caption: 'Pokaz JBL Flip 7 · ręcznie karta dla Oli' },
  { type: 'verify', icon: Ticket, title: 'Sprawdź bilet', caption: 'Summer Festival · rozmowa z dźwiękiem' },
] as const

type Props = { gift: () => void; go: (step: Stop) => void; start: (step: Stop) => void; disabled: boolean; canStart: boolean }

export function Examples({ go, start, gift, disabled, canStart }: Props) {
  return (
    <section className="examples" aria-label="Przykłady">
      {cards.map(({ type, icon: Icon, title, caption }, i) => (
        <div className="example-choice" key={type}>
        <button type="button" className={'example ' + type} onClick={() => go(type)}
          disabled={disabled} aria-label={'Przykład ' + (i + 1)} aria-describedby={'deck-' + type}>
          <span className="example-icon"><Icon aria-hidden /></span>
          <span className="example-copy" id={'deck-' + type}>
            <span>Przykład {i + 1}</span>
            <strong>{title}</strong>
            <span>{caption}</span>
          </span>
          <ChevronRight />
        </button>
        <button type="button" className="show" disabled={!canStart} aria-label={'Uruchom pokaz ' + (i + 1)}
          aria-keyshortcuts={'Alt+' + (i + 1)} onClick={() => start(type)}>
          <Play /><span>Pokaz</span><kbd>Alt+{i + 1}</kbd>
        </button>
        </div>
      ))}
      <button className="plain example-gift" type="button" disabled={!canStart} onClick={gift}>
        <Gift aria-hidden />Prezent dla Oli <Play aria-hidden />
      </button>
      <p className="show-info">Pokaz prowadzi kursor aż do testowego zamówienia. Możesz go w każdej chwili zatrzymać.</p>
    </section>
  )
}
