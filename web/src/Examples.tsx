import { ChevronRight, Gift, Headphones, Play, Ticket } from 'lucide-react'
import type { Stop } from './logic.ts'

const cards = [
  { type: 'buy', icon: Headphones, title: 'Kup słuchawki', caption: 'Porównaj oferty Sony WH-CH720N i sprawdź, co się stanie po zmianie ceny.' },
  { type: 'transfer', icon: Gift, title: 'Prezent dla Oli', caption: 'Porównaj cenę dziś i w dniu promocji. Sprawdź, co można wręczyć na czas.' },
  { type: 'verify', icon: Ticket, title: 'Sprawdź bilet', caption: 'Posłuchaj rozmowy i sprawdź wiadomość o Summer Festival.' },
] as const

type Props = { go: (step: Stop) => void; start: (step: Stop) => void; disabled: boolean; canStart: boolean }

export function Examples({ go, start, disabled, canStart }: Props) {
  return (
    <section className="examples" aria-label="Przykłady">
      {cards.map(({ type, icon: Icon, title, caption }, i) => (
        <div className="example-choice" key={type}>
        <button type="button" className={'example ' + type} onClick={() => go(type)}
          disabled={disabled} aria-label={'Przykład ' + (i + 1)} aria-describedby={'deck-' + type}>
          <span className="example-icon"><Icon /></span>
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
      <p className="show-info">Pokaz od razu wysyła prośbę do asystenta. Zakup i przekazanie wymagają Twojej zgody. W trzecim przykładzie włączy się dźwięk.</p>
    </section>
  )
}
