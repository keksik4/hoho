import { Layers, PanelsTopLeft, Pause, Play, Snowflake, Square } from 'lucide-react'
import { Brand } from './Season.tsx'
import { steps, type Stop } from './logic.ts'
import './show-header.css'

type Props = {
  story: Stop
  status: string
  paused: boolean
  winter: boolean
  inside: boolean
  onPause: () => void
  onExit: () => void
  onInspect: () => void
  onSeason: () => void
}

const title = {
  buy: 'Płatność testowa',
  transfer: 'Negocjacje ceny',
  verify: 'Weryfikacja biletu',
}

export function ShowHeader({ story, status, paused, winter, inside, onPause, onExit, onInspect, onSeason }: Props) {
  const season = winter ? 'Wyłącz tryb świąteczny' : 'Włącz tryb świąteczny'
  const inspect = inside ? 'Ukryj wnętrze' : 'Pokaż wnętrze'
  const activity = paused ? 'Pauza · ' + status : status
  const pause = paused ? 'Wznów' : 'Pauza'
  return (
    <header className="masthead show-header" data-paused={paused}>
      <div className="show-bar">
        <div className="signature">
          <span className="brand"><Brand /></span>
          <button type="button" className="season-toggle" aria-pressed={winter}
            aria-label={season} data-tip={season} onClick={onSeason}>
            <Snowflake key={season} aria-hidden />
          </button>
        </div>
        <div className="show-heading">
          <strong>Pokaz {steps.indexOf(story) + 1} · {title[story]}</strong>
          <span role="status" aria-atomic="true" title={activity}>
            <span key={activity}>{activity}</span>
          </span>
        </div>
        <div className="show-controls" role="group" aria-label="Sterowanie pokazem">
          <button type="button" className="show-inspect" aria-pressed={inside}
            aria-label={inspect} data-tip={inspect} onClick={onInspect}>
            {inside ? <PanelsTopLeft aria-hidden /> : <Layers aria-hidden />}
            <span>Wnętrze</span>
          </button>
          <button type="button" className="show-pause" aria-label={paused ? 'Wznów pokaz' : 'Pauza'}
            data-tip={paused ? 'Wznów pokaz' : 'Wstrzymaj pokaz'} onClick={onPause}>
            {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
            <span>{pause}</span>
          </button>
          <button type="button" className="show-stop" aria-label="Stop" data-tip="Zakończ pokaz" onClick={onExit}>
            <Square aria-hidden /><span>Stop</span>
          </button>
        </div>
      </div>
    </header>
  )
}
