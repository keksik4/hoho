import { t } from './i18n.ts'
import { useEffect, useState } from 'react'
import { Maximize, Minimize } from 'lucide-react'

export function Fullscreen({ expanded = false }: { expanded?: boolean } = {}) {
  const [full, setFull] = useState(!!document.fullscreenElement)
  const [error, setError] = useState(false)
  useEffect(() => {
    const changed = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', changed)
    return () => document.removeEventListener('fullscreenchange', changed)
  }, [])
  if (!document.fullscreenEnabled) return null
  const label = full ? t('Wyjdź z pełnego ekranu', 'Exit full screen') : t('Pełny ekran', 'Full screen')
  async function toggle() {
    setError(false)
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch { setError(true) }
  }
  return (
    <button type="button" className={expanded ? 'fullscreen-option' : 'icon glass fullscreen'} aria-label={label} aria-pressed={full}
      onClick={toggle} data-tip={error ? t('Tryb pełnoekranowy jest niedostępny', 'Full screen is unavailable') : label} onBlur={() => setError(false)}>
      {full ? <Minimize /> : <Maximize />}{expanded && (error ? t('Pełny ekran niedostępny', 'Full screen unavailable') : label)}
    </button>
  )
}
