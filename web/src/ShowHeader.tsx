import { serverText, t } from './i18n.ts'
import { LanguageToggle } from './LanguageToggle.tsx'
import { House, Layers, PanelsTopLeft, Pause, Play, Snowflake } from 'lucide-react'
import { Brand } from './Season.tsx'
import type { Stop } from './logic.ts'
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
    buy: t('Prezent dla taty', 'A gift for Dad'),
    transfer: t('Głośnik dla Oli', 'A speaker for Ola'),
    verify: t('Bilet dla mamy', 'A ticket for Mom'),
  }
  const season = winter ? t('Wyłącz tryb świąteczny', 'Turn off holiday mode') : t('Włącz tryb świąteczny', 'Turn on holiday mode')
  const inspect = t('Pod maską', 'Under the hood')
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
          <strong>{title[story]}</strong>
          <span role="status" aria-atomic="true" title={activity}>
            <span key={activity}>{activity}</span>
          </span>
        </div>
        <div className="show-controls" role="group" aria-label={t('Sterowanie', 'Controls')}>
          <button type="button" className="show-inspect" aria-pressed={inside}
            aria-label={inspect} data-tip={inspect} onClick={onInspect}>
            {inside ? <PanelsTopLeft aria-hidden /> : <Layers aria-hidden />}
            <span>{inspect}</span>
          </button>
          <button type="button" className="show-pause" aria-label={pause} data-tip={pause} onClick={onPause}>
            {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
          </button>
          <button type="button" className="show-stop" aria-label="Menu" aria-keyshortcuts="Alt+4" data-tip="Menu · Alt+4" onClick={onExit}>
            <House aria-hidden />
          </button>
        </div>
      </div>
    </header>
  )
}
