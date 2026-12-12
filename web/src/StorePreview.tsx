import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, ExternalLink, LockKeyhole, MousePointer2, Package, Star } from 'lucide-react'
import type { CatalogItem, CatalogOffer } from '../../shared/shop.ts'
import './store-preview.css'

const currency = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN', minimumFractionDigits: 0 })
const score = new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const shortDate = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Warsaw' })
const price = (grosz: number) => currency.format(grosz / 100)

type Props = { item: CatalogItem; paused: boolean }
function Photo({ offer, item }: { offer: CatalogOffer; item: CatalogItem }) {
  const sources = [...new Set([offer.imageUrl, ...item.offers.map(o => o.imageUrl)].filter((url): url is string => !!url))]
  const [offset, fail] = useState(0)
  return sources[offset]
    ? <img src={sources[offset]} alt={item.title} referrerPolicy="no-referrer" onError={() => fail(v => v + 1)} />
    : <span className="store-preview-empty"><Package aria-hidden />Brak zdjęcia</span>
}

function Preview({ item, paused }: Props) {
  const [index, setIndex] = useState(0)
  const [reading, setReading] = useState(false)
  const [manual, setManual] = useState(false)
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const offer = item.offers[index] ?? item.offers[0]
  const count = item.offers.length
  const stop = paused || reading || reduced
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  useEffect(() => {
    if (stop || manual || index >= count - 1) return
    const timer = window.setTimeout(() => setIndex(next => next + 1), 3350)
    return () => window.clearTimeout(timer)
  }, [stop, manual, count, index])
  if (!offer) return null
  const { rating, shippingGrosz, priceGrosz } = offer
  const insights = rating?.insights
  function move(change: number) {
    setManual(true)
    setIndex(((index + change) % count + count) % count)
  }
  return <div className="store-preview" data-paused={stop} data-testid="store-preview"
    onMouseEnter={() => setReading(true)} onMouseLeave={() => setReading(false)} onFocusCapture={() => setManual(true)}>
    <div className="store-preview-head">
      <strong>Podgląd oferty</strong>
      {count > 1 && <div>
        <button type="button" aria-label="Poprzedni sklep" onClick={() => move(-1)}><ChevronLeft /></button>
        <span>{index + 1} / {count}</span>
        <button type="button" aria-label="Następny sklep" onClick={() => move(1)}><ChevronRight /></button>
      </div>}
    </div>
    <div className="store-preview-browser" key={offer.url}>
      <a href={offer.url} target="_blank" rel="noopener noreferrer" aria-label={'Zobacz ofertę w ' + offer.store}>
        <LockKeyhole aria-hidden /><span>{new URL(offer.url).hostname.replace(/^www\./, '')}</span><ExternalLink aria-hidden />
      </a>
      <div className="store-preview-product">
        <Photo offer={offer} item={item} />
        <div><span>{offer.store}</span><strong>{item.title}</strong><b>{price(priceGrosz)}</b>
          <small>{shippingGrosz === undefined ? 'Dostawa do sprawdzenia' : shippingGrosz === 0 ? 'Darmowa dostawa' : 'Dostawa ' + price(shippingGrosz)}</small>
        </div>
        <MousePointer2 className="store-preview-cursor" aria-hidden />
      </div>
      {rating && <div className="store-preview-stars">
        <Star aria-hidden /><strong>{score.format(rating.score)}/5</strong>
        <span>Oceny modelu · {rating.count.toLocaleString('pl-PL')}</span>
      </div>}
      {insights && <details onToggle={e => { if (e.currentTarget.open) setManual(true) }}>
        <summary>Co piszą kupujący?</summary>
        <span>Przeczytane opinie · {insights.sampleSize}</span>
        {insights.pros.map(text => <p key={text}>{text}</p>)}
        {insights.cons.map(text => <p className="store-reservation" key={text}>{text}</p>)}
      </details>}
    </div>
    <small>Odczyt ceny · {shortDate.format(new Date(offer.checkedAt))}</small>
  </div>
}

/** Animate the actual listing data, without embedding a site or replaying network actions. */
export function StorePreview(props: Props) {
  return <Preview key={props.item.id + props.item.offers.map(o => o.url).join()} {...props} />
}
