import type { Decision } from '../../shared/shop.ts'
import type { Phase } from './useOperation.ts'
import type { Stop } from './logic.ts'
import { ObjectArt } from './art/Objects.tsx'
import { Guide } from './art/People.tsx'
import { Sparkle } from './art/Sky.tsx'
import { burst } from './motion.ts'

const cards = [
  { type: 'buy', title: 'Kup słuchawki', caption: 'Limit i dostawa' },
  { type: 'transfer', title: 'Przekaż kartę', caption: 'Zmiana właściciela' },
  { type: 'verify', title: 'Sprawdź bilet', caption: 'Summer Festival' },
] as const

export function Hello({ phase, decision }: { phase?: Phase; decision?: Decision }) {
  return (
    <div className="hello">
      <div>
        <h1>Asystent <span>zakupowy
          <svg viewBox="0 0 268 16" aria-hidden="true" preserveAspectRatio="none">
            <path d="M4 13Q109 -3 261 10M126 11Q185 8 224 14" stroke="#ffd04a" strokeWidth="7" strokeLinecap="round" fill="none" />
          </svg>
        </span></h1>
        <p>Ty decydujesz o każdym zakupie i przekazaniu karty.</p>
      </div>
      <button type="button" className="hello-wave" data-play aria-label="Przybij piątkę" onClick={event => {
        const rect = event.currentTarget.getBoundingClientRect()
        burst(rect.x + rect.width * .79, rect.y + rect.height * .45, 16)
      }}>
        <svg viewBox="-110 -116 268 162" aria-hidden="true" stroke="#11254a" strokeWidth="4">
          <Guide phase={phase} decision={decision} />
          <Sparkle x={-84} y={-91} size={.74} color="#ffdb46" />
          <Sparkle x={82} y={-100} size={.43} color="#6391ff" />
        </svg>
      </button>
    </div>
  )
}

export function Examples({ go, disabled }: { go: (step: Stop) => void; disabled: boolean }) {
  return (
    <section className="examples" aria-label="Przykłady">
      <div className="decks">
        {cards.map(({ type, title, caption }, i) => (
          <article key={type} className={'deck ' + type}>
            <span className="deck-body">
              <button type="button" disabled={disabled} className="deck-count" onClick={() => go(type)}
                aria-describedby={'deck-' + type}>Przykład {i + 1}</button>
              <strong id={'deck-' + type}>{title}</strong>
              <span className="deck-note">{caption}</span>
            </span>
            <ObjectArt type={type} />
          </article>
        ))}
      </div>
    </section>
  )
}
