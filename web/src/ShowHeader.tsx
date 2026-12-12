import { serverText, t } from './i18n.ts'
import { LanguageToggle } from './LanguageToggle.tsx'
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

export function ShowHeader({ story, status, paused, winter, inside, onPause, onExit, onInspect, onSeason }: Props) {
  const title = {
    buy: t('Płatność testowa', 'Test payment'),
    transfer: t('Negocjacje ceny', 'Price negotiation'),
    verify: t('Weryfikacja biletu', 'Ticket verification'),
  }
  const season = winter ? t('Wyłącz tryb świąteczny', 'Turn off holiday mode') : t('Włącz tryb świąteczny', 'Turn on holiday mode')
  const inspect = inside ? t('Ukryj wnętrze', 'Hide inspector') : t('Pokaż wnętrze', 'Show inspector')
  const activity = (paused ? t('Pauza · ', 'Paused · ') : '') + serverText(status)
  const pause = paused ? t('Wznów', 'Resume') : t('Pauza', 'Pause')
  return (
    <header className="masthead show-header" data-paused={paused}>
      <div className="show-bar">
        <div className="signature">
          <span className="brand"><Brand /></span>
          <button type="button" className="season-toggle" aria-pressed={winter}
            aria-label={season} data-tip={season} onClick={onSeason}>
            <Snowflake key={season} aria-hidden />
          </button>
          <LanguageToggle />
        </div>
        <div className="show-heading">
          <strong>{t('Pokaz ', 'Demo ')}{steps.indexOf(story) + 1} · {title[story]}</strong>
          <span role="status" aria-atomic="true" title={activity}>
            <span key={activity}>{activity}</span>
          </span>
        </div>
        <div className="show-controls" role="group" aria-label={t('Sterowanie pokazem', 'Demo controls')}>
          <button type="button" className="show-inspect" aria-pressed={inside}
            aria-label={inspect} data-tip={inspect} onClick={onInspect}>
            {inside ? <PanelsTopLeft aria-hidden /> : <Layers aria-hidden />}
            <span>{t('Wnętrze', 'Inspector')}</span>
          </button>
          <button type="button" className="show-pause" aria-label={paused ? t('Wznów pokaz', 'Resume demo') : t('Pauza', 'Pause')}
            data-tip={paused ? t('Wznów pokaz', 'Resume demo') : t('Wstrzymaj pokaz', 'Pause demo')} onClick={onPause}>
            {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
            <span>{pause}</span>
          </button>
          <button type="button" className="show-stop" aria-label="Stop" data-tip={t('Zakończ pokaz', 'End demo')} onClick={onExit}>
            <Square aria-hidden /><span>Stop</span>
          </button>
        </div>
      </div>
    </header>
  )
}
