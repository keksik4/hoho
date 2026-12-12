import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Link2, MousePointer2, Star } from 'lucide-react'
import type { CatalogItem, CatalogOffer } from '../../shared/shop.ts'
import { pln } from './logic.ts'
import { catalogPhoto } from './productImages.ts'
import { StoreMark } from './StoreMark.tsx'
import './store-preview.css'

type Props = { item: CatalogItem; paused: boolean; showLatest?: boolean; onOfferChange?: (index: number) => void }
const pages = { listing: 'Oferta', details: 'Szczegóły', reviews: 'Opinie' } as const
type Page = keyof typeof pages

const score = new Intl.NumberFormat('pl-PL', { minimumFractionDigits: 1 })
const date = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'medium', timeZone: 'Europe/Warsaw' })
const condition = { new: 'Nowy', used: 'Używany', refurbished: 'Odnowiony' }

function Details({ offer, item }: { offer: CatalogOffer; item: CatalogItem }) {
  const { priceGrosz, shippingGrosz } = offer
  const specs = [offer.condition && condition[offer.condition], ...item.features].filter(Boolean).join(' · ')
  return <>
    <strong className="sp-title" title={item.title}>{item.title}</strong>
    <div className="sp-details">
      <dl>
        <div><dt>Cena</dt><dd>{pln(priceGrosz)}</dd></div>
        <div><dt>Dostawa</dt><dd>{shippingGrosz === undefined ? 'Brak danych' : pln(shippingGrosz)}</dd></div>
      </dl>
      {specs && <p title={specs}>{specs}</p>}
    </div>
  </>
}

function Reviews({ offer }: { offer: CatalogOffer }) {
  const { rating } = offer
  const insights = rating?.insights
  return <>
    <div className="sp-rating">
      {rating ? <>
        <strong><Star aria-hidden />{score.format(rating.score)}/5
          <span><span className="sr-only">Liczba ocen </span>({rating.count.toLocaleString('pl-PL')})</span>
        </strong>
        <span>{insights ? 'Przeczytane opinie · ' + insights.sampleSize : 'Oceny modelu'}</span>
      </> : <strong>Brak ocen</strong>}
    </div>
    {insights ? (
      <div className="sp-reviews" role="group" aria-label={'Opinie o produkcie w ' + offer.store} tabIndex={0}>
        {insights.pros.map((text, i) => <p key={'pro' + i}><span className="sr-only">Zaleta. </span>{text}</p>)}
        {insights.cons.map((text, i) => <p key={'con' + i} className="sp-con"><span className="sr-only">Uwaga. </span>{text}</p>)}
      </div>
    ) : <p className="sp-missing">{rating ? 'Brak treści opinii w zapisie.' : 'Źródło nie podaje ocen tego produktu.'}</p>}
  </>
}

function Preview({ item, paused, onOfferChange, showLatest = false }: Props) {
  const [index, setIndex] = useState(0)
  const [page, setPage] = useState<Page>(() => showLatest ? item.offers[0]?.rating ? 'reviews' : 'details' : 'listing')
  const [manual, setManual] = useState(showLatest)
  const [missing, setMissing] = useState<string[]>([])
  const [loaded, setLoaded] = useState<string>()
  const details = useRef<HTMLButtonElement>(null)
  const notify = useEffectEvent((next: number) => onOfferChange?.(next))
  useLayoutEffect(() => notify(index), [index])

  const count = item.offers.length
  const offer = item.offers[index]
  if (!offer) return <div className="store-preview" data-testid="store-preview">Brak zapisanej oferty</div>
  // A second source can only illustrate this same catalog item. Its own credit
  // stays visible next to the timestamp of the listing being inspected.
  const alternate = catalogPhoto(item.id, item.title)
  const source = [offer, ...item.offers, alternate].find(o => o?.imageUrl && !missing.includes(o.imageUrl))
  const image = source?.imageUrl
  const checked = date.format(new Date(offer.checkedAt))
  const host = new URL(offer.url).hostname.replace(/^www\./, '')

  function move(change: number) {
    setManual(true)
    setIndex((index + change + count) % count)
    setPage('listing')
  }

  function open(next: Page) {
    setManual(true)
    setPage(next)
  }

  // The animation only changes which saved fields are visible. It never clicks
  // the source link, dispatches DOM events, or sends a request on the user's behalf.
  function advance() {
    if (paused || manual) return
    if (page === 'listing') setPage('details')
    else if (page === 'details' && offer?.rating) setPage('reviews')
    else if (index + 1 < count) {
      setIndex(index + 1)
      setPage('listing')
    }
  }

  return (
    <div className="store-preview" data-paused={paused} data-testid="store-preview"
      data-page={page} data-offer={index} data-rating={!!offer.rating}>
      <div className="sp-head">
        <strong>Podgląd źródła</strong>
        {count > 1 && <div>
          <button type="button" aria-label="Poprzedni sklep" onClick={() => move(-1)}><ChevronLeft aria-hidden /></button>
          <span>{index + 1}/{count}</span>
          <button type="button" aria-label="Następny sklep" onClick={() => move(1)}><ChevronRight aria-hidden /></button>
        </div>}
      </div>
      <div className="store-preview-browser">
        <a className="sp-address" href={offer.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
          aria-label={'Zobacz ofertę w ' + offer.store + ' · ' + host} title={offer.store + ' · ' + host}>
          <span className="sp-lights" aria-hidden><i /><i /><i /></span>
          <span className="sp-host"><StoreMark name={offer.store} url={offer.url} /><span>{host}</span><Link2 aria-hidden /></span>
        </a>
        <div className="sp-body">
          <div className="sp-screen">
            <div className="sp-photo">
              {image && <img key={image} src={image} alt={item.title} hidden={loaded !== image} referrerPolicy="no-referrer"
                decoding="async" draggable={false} onLoad={() => setLoaded(image)}
                onError={() => setMissing(list => [...list, image])} />}
              {!image ? <span>Brak zdjęcia</span> : loaded !== image && <span>Ładowanie…</span>}
            </div>
            {page === 'listing' ? (
              <button type="button" className="sp-listing"
                onClick={event => {
                  open('details')
                  if (!event.detail) details.current?.focus({ preventScroll: true })
                }}>
                <span className="sr-only">Pokaż szczegóły oferty </span>
                <span>{offer.store} </span>
                <strong className="sp-title" title={item.title}>{item.title} </strong>
                <b>{pln(offer.priceGrosz)}<ChevronRight aria-hidden /></b>
              </button>
            ) : page === 'details' ? <Details offer={offer} item={item} /> : <Reviews offer={offer} />}
          </div>
          <div className="sp-pages" role="group" aria-label="Widok oferty">
            {(Object.keys(pages) as Page[]).map(key => (
              <button key={key} type="button" ref={key === 'details' ? details : undefined}
                aria-pressed={page === key} onClick={() => open(key)}>{pages[key]}</button>
            ))}
          </div>
          {!manual && <span className="store-preview-cursor" aria-hidden key={index + page}
            onAnimationEnd={event => { if (event.target === event.currentTarget) advance() }}>
            <i /><MousePointer2 />
          </span>}
        </div>
      </div>
      <div className="sp-caption">
        <time dateTime={offer.checkedAt} title={'Sprawdzono ' + checked}><span className="sr-only">Odczyt ceny </span>{checked}</time>
        {source && image === loaded && <span title={'Zdjęcie · ' + source.store}>Fot. {source.store}</span>}
      </div>
    </div>
  )
}

export function StorePreview(props: Props) {
  return <Preview key={props.item.id + props.item.offers.map(o => o.url).join()} {...props} />
}
