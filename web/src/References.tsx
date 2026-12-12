import { useId, useState } from 'react'
import { CornerDownLeft, ImageOff, Link2 } from 'lucide-react'
import type { Reference } from '../../shared/shop.ts'
import { pln } from './logic.ts'
import { StoreMark } from './StoreMark.tsx'
import './references.css'

const date = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Warsaw' })

function StoreReference({ item }: { item: Reference }) {
  const description = useId()
  const [unavailable, setUnavailable] = useState<string>()
  const checked = new Date(item.checkedAt)
  return (
    <li className="store-reference">
      <div className="reference-photo">
        {item.imageUrl && item.imageUrl !== unavailable
          ? <img key={item.imageUrl} src={item.imageUrl} alt={item.title} loading="lazy" decoding="async"
              referrerPolicy="no-referrer" onError={() => setUnavailable(item.imageUrl)} />
          : <><ImageOff aria-hidden="true" /><span>Brak zdjęcia</span></>}
      </div>
      <div className="reference-copy" id={description}>
        <h3>{item.title}</h3>
        <span><StoreMark name={item.store} url={item.url} />{item.store}</span>
        <small>{Number.isNaN(checked.getTime()) ? 'Brak daty odczytu'
          : <>Sprawdzono <time dateTime={item.checkedAt}>{date.format(checked)}</time></>}</small>
      </div>
      <div className="reference-link">
        {item.priceGrosz !== undefined && <strong>{pln(item.priceGrosz)}</strong>}
        <a href={item.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
          aria-describedby={description} title="Otwórz ofertę w nowej karcie">
          Zobacz w sklepie <Link2 size={17} aria-hidden="true" />
        </a>
      </div>
    </li>
  )
}

export function References({ items, edit }: { items: Reference[]; edit: () => void }) {
  return (
    <>
      <div className="row results-heading">
        <h2>W sklepach</h2>
        <button type="button" className="plain" onClick={edit}><CornerDownLeft aria-hidden="true" /> Zmień prośbę</button>
      </div>
      <ul className="reference-list">
        {items.map(item => <StoreReference key={item.url} item={item} />)}
      </ul>
    </>
  )
}
