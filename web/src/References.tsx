import { serverText, t } from './i18n.ts'
import { useId, useState } from 'react'
import { CornerDownLeft, ImageOff, Link2 } from 'lucide-react'
import type { Reference } from '../../shared/shop.ts'
import { pln } from './logic.ts'
import { StoreMark } from './StoreMark.tsx'
import './references.css'

function StoreReference({ item }: { item: Reference }) {
  const date = new Intl.DateTimeFormat(t('pl-PL', 'en-GB'), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Warsaw' })
  const description = useId()
  const [unavailable, setUnavailable] = useState<string>()
  const checked = new Date(item.checkedAt)
  return (
    <li className="store-reference">
      <div className="reference-photo">
        {item.imageUrl && item.imageUrl !== unavailable
          ? <img key={item.imageUrl} src={item.imageUrl} alt={serverText(item.title)} loading="lazy" decoding="async"
              referrerPolicy="no-referrer" onError={() => setUnavailable(item.imageUrl)} />
          : <><ImageOff aria-hidden="true" /><span>{t('Brak zdjęcia', 'No image')}</span></>}
      </div>
      <div className="reference-copy" id={description}>
        <h3>{serverText(item.title)}</h3>
        <span><StoreMark name={item.store} url={item.url} />{item.store}</span>
        <small>{Number.isNaN(checked.getTime()) ? t('Brak daty odczytu', 'No date available')
          : <>{t('Sprawdzono', 'Checked')} <time dateTime={item.checkedAt}>{date.format(checked)}</time></>}</small>
      </div>
      <div className="reference-link">
        {item.priceGrosz !== undefined && <strong>{pln(item.priceGrosz)}</strong>}
        <a href={item.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
          aria-describedby={description} title={t('Otwórz ofertę w nowej karcie', 'Open offer in a new tab')}>
          {t('Zobacz w sklepie', 'View at store')} <Link2 size={17} aria-hidden="true" />
        </a>
      </div>
    </li>
  )
}

export function References({ items, edit }: { items: Reference[]; edit: () => void }) {
  return (
    <>
      <div className="row results-heading">
        <h2>{t('W sklepach', 'At stores')}</h2>
        <button type="button" className="plain" onClick={edit}><CornerDownLeft aria-hidden="true" /> {t('Zmień prośbę', 'Edit request')}</button>
      </div>
      <ul className="reference-list">
        {items.map(item => <StoreReference key={item.url} item={item} />)}
      </ul>
    </>
  )
}
