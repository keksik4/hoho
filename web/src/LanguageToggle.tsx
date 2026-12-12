import { Languages } from 'lucide-react'
import { language, setLanguage, t } from './i18n.ts'
import './language.css'

export function LanguageToggle() {
  const next = language() === 'pl' ? 'en' : 'pl'
  const title = t('Switch to English', 'Przełącz na polski')
  return <button className="language-toggle" type="button" lang={next} aria-label={next.toUpperCase() + ' · ' + title} data-tip={title}
    onClick={() => setLanguage(next)}>
    <Languages aria-hidden /><span>{next.toUpperCase()}</span>
  </button>
}
