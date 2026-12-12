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
  const label = full ? 'Wyjdź z pełnego ekranu' : 'Pełny ekran'
  async function toggle() {
    setError(false)
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch { setError(true) }
  }
  return (
    <button type="button" className={expanded ? 'fullscreen-option' : 'icon glass fullscreen'} aria-label={label} aria-pressed={full}
      onClick={toggle} data-tip={error ? 'Tryb pełnoekranowy jest niedostępny' : label} onBlur={() => setError(false)}>
      {full ? <Minimize /> : <Maximize />}{expanded && (error ? 'Pełny ekran niedostępny' : label)}
    </button>
  )
}
