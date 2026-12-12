import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, Link2, MousePointer2, Star } from 'lucide-react'
import type { CatalogItem, CatalogOffer } from '../../shared/shop.ts'
import { pln, type Stop } from './logic.ts'
import { serverText, t } from './i18n.ts'
import { inspectorText, testDescription } from './inspectorText.ts'
import { catalogPhoto } from './productImages.ts'
import { StoreMark } from './StoreMark.tsx'
import './store-preview.css'

type Props = { item: CatalogItem; paused: boolean; showLatest?: boolean; onOfferChange?: (index: number) => void; showTest?: boolean }
const pages = ['listing', 'details', 'reviews'] as const
type Page = typeof pages[number]

const date = (locale: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'Europe/Warsaw' })
const dates = { pl: date('pl-PL'), en: date('en-GB') }

// Keep the test description outside the merchant frame and the live checks.
export function TestScope({ scope }: { scope: Stop }) {
  const { id, title, detail } = testDescription(scope)
  return <details className="monitor-test" key={id}>
    <summary>
      <img src="/marks/e2e.svg" width="22" height="22" alt="" />
      <span><small>{t('Osobny test e2e', 'Separate e2e test')} · {id}</small><strong>{title}</strong></span>
      <ChevronDown aria-hidden />
    </summary>
    <p>{detail}</p>
  </details>
}

function Details({ offer, item }: { offer: CatalogOffer; item: CatalogItem }) {
  const { priceGrosz, shippingGrosz } = offer
  const condition = { new: t('Nowy', 'New'), used: t('Używany', 'Used'), refurbished: t('Odnowiony', 'Refurbished') }
  const specs = [offer.condition && condition[offer.condition], ...item.features.map(inspectorText)].filter(Boolean).join(' · ')
  return <>
    <strong className="sp-title" title={serverText(item.title)}>{serverText(item.title)}</strong>
    <div className="sp-details">
      <dl>
        <div><dt>{t('Cena', 'Price')}</dt><dd>{pln(priceGrosz)}</dd></div>
        <div><dt>{t('Dostawa', 'Shipping')}</dt><dd>{shippingGrosz === undefined ? t('Brak danych', 'Unknown') : pln(shippingGrosz)}</dd></div>
      </dl>
      {specs && <p title={specs}>{specs}</p>}
    </div>
  </>
}

function Reviews({ offer }: { offer: CatalogOffer }) {
  const { rating } = offer
  const insights = rating?.insights
  const locale = t('pl-PL', 'en-GB')
  return <>
    <div className="sp-rating">
      {rating ? <>
        <strong><Star aria-hidden />{rating.score.toLocaleString(locale, { minimumFractionDigits: 1 })}/5
          <span><span className="sr-only">{t('Liczba ocen ', 'Rating count ')}</span>({rating.count.toLocaleString(locale)})</span>
        </strong>
        <span>{insights ? t('Przeczytane opinie · ', 'Reviews read · ') + insights.sampleSize : t('Oceny modelu', 'Product ratings')}</span>
      </> : <strong>{t('Brak ocen', 'No ratings')}</strong>}
    </div>
    {insights ? (
      <div className="sp-reviews" role="group" aria-label={t('Opinie o produkcie w ', 'Product reviews at ') + offer.store} tabIndex={0}>
        {insights.pros.map((text, i) => <p key={'pro' + i}><span className="sr-only">{t('Zaleta. ', 'Pro. ')}</span>{inspectorText(text)}</p>)}
        {insights.cons.map((text, i) => <p key={'con' + i} className="sp-con"><span className="sr-only">{t('Uwaga. ', 'Caution. ')}</span>{inspectorText(text)}</p>)}
      </div>
    ) : <p className="sp-missing">{rating ? t('Brak treści opinii w zapisie.', 'No review text was saved.')
      : t('Źródło nie podaje ocen tego produktu.', 'This source has no ratings for this product.')}</p>}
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
  if (!offer) return <div className="store-preview" data-testid="store-preview">{t('Brak zapisanej oferty', 'No saved offer')}</div>
  // A second source can only illustrate this same catalog item. Its own credit
  // stays visible next to the timestamp of the listing being inspected.
  const alternate = catalogPhoto(item.id, item.title)
  const source = [offer, ...item.offers, alternate].find(o => o?.imageUrl && !missing.includes(o.imageUrl))
  const image = source?.imageUrl
  const checked = dates[t('pl', 'en')].format(new Date(offer.checkedAt))
  const pageLabels = { listing: t('Oferta', 'Offer'), details: t('Szczegóły', 'Details'), reviews: t('Opinie', 'Reviews') }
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
        <strong>{t('Podgląd źródła', 'Source preview')}</strong>
        {count > 1 && <div>
          <button type="button" aria-label={t('Poprzedni sklep', 'Previous store')} onClick={() => move(-1)}><ChevronLeft aria-hidden /></button>
          <span>{index + 1}/{count}</span>
          <button type="button" aria-label={t('Następny sklep', 'Next store')} onClick={() => move(1)}><ChevronRight aria-hidden /></button>
        </div>}
      </div>
      <div className="store-preview-browser">
        <a className="sp-address" href={offer.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
          aria-label={t('Zobacz ofertę w ', 'View offer at ') + offer.store + ' · ' + host} title={offer.store + ' · ' + host}>
          <span className="sp-lights" aria-hidden><i /><i /><i /></span>
          <span className="sp-host"><StoreMark name={offer.store} url={offer.url} /><span>{host}</span><Link2 aria-hidden /></span>
        </a>
        <div className="sp-body">
          <div className="sp-screen">
            <div className="sp-photo">
              {image && <img key={image} src={image} alt={serverText(item.title)} hidden={loaded !== image} referrerPolicy="no-referrer"
                decoding="async" draggable={false} onLoad={() => setLoaded(image)}
                onError={() => setMissing(list => [...list, image])} />}
              {!image ? <span>{t('Brak zdjęcia', 'No photo')}</span> : loaded !== image && <span>{t('Ładowanie…', 'Loading…')}</span>}
            </div>
            {page === 'listing' ? (
              <button type="button" className="sp-listing"
                onClick={event => {
                  open('details')
                  if (!event.detail) details.current?.focus({ preventScroll: true })
                }}>
                <span className="sr-only">{t('Pokaż szczegóły oferty ', 'View offer details ')}</span>
                <span>{offer.store} </span>
                <strong className="sp-title" title={serverText(item.title)}>{serverText(item.title)}</strong>
                <b>{pln(offer.priceGrosz)}<ChevronRight aria-hidden /></b>
              </button>
            ) : page === 'details' ? <Details offer={offer} item={item} /> : <Reviews offer={offer} />}
          </div>
          <div className="sp-pages" role="group" aria-label={t('Widok oferty', 'Offer view')}>
            {pages.map(key => (
              <button key={key} type="button" ref={key === 'details' ? details : undefined}
                aria-pressed={page === key} onClick={() => open(key)}>{pageLabels[key]}</button>
            ))}
          </div>
          {!manual && <span className="store-preview-cursor" aria-hidden key={index + page}
            onAnimationEnd={event => { if (event.target === event.currentTarget) advance() }}>
            <i /><MousePointer2 />
          </span>}
        </div>
      </div>
      <div className="sp-caption">
        <time dateTime={offer.checkedAt} title={t('Sprawdzono ', 'Checked ') + checked}><span className="sr-only">{t('Odczyt ceny ', 'Price checked ')}</span>{checked}</time>
        {source && image === loaded && <span title={t('Zdjęcie · ', 'Photo · ') + source.store}>{t('Fot.', 'Photo')} {source.store}</span>}
      </div>
    </div>
  )
}

export function StorePreview(props: Props) {
  return <>
    <Preview key={props.item.id + props.item.offers.map(o => o.url).join()} {...props} />
    {props.showTest && props.item.offers.length > 0 && <TestScope scope="buy" />}
  </>
}
