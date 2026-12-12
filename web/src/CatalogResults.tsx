import { serverText, t } from './i18n.ts'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import {
  ArrowRight, ChevronLeft, ChevronRight, Gift, LoaderCircle, SearchX, Star, Ticket, ZoomIn, ZoomOut, BadgeCheck, Plus,
} from 'lucide-react'
import type { CatalogItem, CatalogOffer, CatalogSearch, GiftUse } from '../../shared/shop.ts'
import { storefronts } from '../../shared/storefronts.ts'
import { byOfferPrice, ratingSource, simulatedTotal as total } from '../../shared/shipping.ts'
import { validCredit } from './checkout.ts'
import { GlassActionButton, still } from './glass/controls.tsx'
import { pln as money } from './logic.ts'
import { OfferSafety } from './OfferSafety.tsx'
import { catalogPhoto } from './productImages.ts'
import { StoreMark } from './StoreMark.tsx'
import { Modal } from './ui.tsx'
import './catalog.css'

export type PrepareProduct = (id: string, title: string, limitGrosz: number, maxDeliveryDays?: number) => void

type Props = {
  catalog: CatalogSearch
  onFocusItem?: (index: number) => void
  prepare: PrepareProduct
  disabled?: boolean
  people?: string[]
  explanation?: string
}

function https(value?: string) {
  if (!value) return
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password) return url
  } catch {
    return
  }
}

function Checked({ at, compact }: { at: string; compact?: boolean }) {
  const date = new Intl.DateTimeFormat(t('pl-PL', 'en-GB'), { dateStyle: 'short', timeZone: 'Europe/Warsaw' })
  const dateAndTime = new Intl.DateTimeFormat(t('pl-PL', 'en-GB'), { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Warsaw' })
  const d = new Date(at)
  if (Number.isNaN(d.getTime())) return <span className="catalog-date">{t('Brak daty sprawdzenia', 'No date available')}</span>
  const format = /^\d{4}-\d{2}-\d{2}$/.test(at) ? date : dateAndTime
  return <span className="catalog-date" title={t('Sprawdzono ', 'Checked ') + format.format(d)}>
    <span className={compact ? 'sr-only' : undefined}>{t('Sprawdzono ', 'Checked ')}</span>
    <time dateTime={at}>{(compact ? date : format).format(d)}</time>
  </span>
}

function Rating({ offer, showSource }: { offer: CatalogOffer; showSource?: boolean }) {
  const numbers = new Intl.NumberFormat(t('pl-PL', 'en-GB'), { maximumFractionDigits: 1 })
  const { rating, store } = offer
  if (!rating) return <span className="catalog-rating" title={t('Sklep nie podał oceny w zestawieniu', 'No rating provided by the store')}>{t('Brak ocen', 'No ratings')}</span>
  return (
    <span className="catalog-rating" title={t('Źródło ocen · ', 'Rating source · ') + store}>
      <Star aria-hidden />
      <span className="sr-only">{t('Ocena ', 'Rating ')}</span>
      <b>{numbers.format(rating.score)}/5</b>
      <span>({numbers.format(rating.count)}<span className="sr-only">{t(' ocen', ' ratings')}</span>)</span>
      <span className={showSource ? 'catalog-rating-source' : 'sr-only'}> · {store}</span>
    </span>
  )
}

function Source({ offer }: { offer: CatalogOffer }) {
  const url = https(offer.url)
  const store = <>
    <StoreMark name={offer.store} url={offer.url} />
    <span className="catalog-store-name">{offer.store}</span>
  </>
  if (!url) return <span className="catalog-store">{store}</span>
  return (
    <a className="catalog-store" href={url.href} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
      title={offer.store + ' · ' + url.hostname}>
      {store}
      <span className="sr-only">{t(', oferta za ', ', offer for ')}{money(offer.priceGrosz)}{t(' w nowej karcie', ' in a new tab')}</span>
    </a>
  )
}

function Condition({ value }: { value?: CatalogOffer['condition'] }) {
  const conditions = { new: t('Nowy', 'New'), used: t('Używany', 'Used'), refurbished: t('Odnowiony', 'Refurbished') }
  return value && <span className="catalog-state" data-condition={value}>
    <span className="sr-only">{t('Stan produktu ', 'Condition ')}</span>{conditions[value]}
  </span>
}

function Price({ offer }: { offer: CatalogOffer }) {
  const shipping = offer.shippingGrosz
  return (
    <div className="catalog-price">
      <strong>{money(total(offer))}</strong>
      {offer.coupon && <span className="catalog-saving">sHoHop · {offer.coupon.code} · −{money(offer.coupon.discountGrosz)}</span>}
      <span>{shipping === undefined ? t('Nie podano kosztu dostawy', 'Delivery cost unknown')
        : shipping === 0 ? t('Darmowa dostawa', 'Free delivery')
          : money(offer.priceGrosz - (offer.coupon?.discountGrosz ?? 0)) + ' + ' + money(shipping) + t(' dostawy', ' delivery')}</span>
    </div>
  )
}

function Credit({ gift, details }: { gift: GiftUse; details?: boolean }) {
  return (
    <p className="catalog-credit">
      <Ticket aria-hidden />
      <span>
        {details && <>{t(`Karta ${gift.merchant} pokryje `, `Your ${gift.merchant} card covers `)}<b>{money(gift.appliedGrosz)}</b>. </>}
        {gift.dueGrosz ? <>{t('Z kartą dopłacisz ', 'With your card, pay ')}<b>{money(gift.dueGrosz)}</b></>
          : details ? t('Nie musisz dopłacać', 'Nothing left to pay') : t('Karta pokryje całą kwotę', 'Gift card covers the full cost')}
        {details && <>{t('. Na karcie zostanie ', '. Card balance after purchase · ')}{money(gift.remainingGrosz)}.</>}
      </span>
    </p>
  )
}

function Photo({ item, url, failed, open, enlarged }: {
  item: CatalogItem
  url?: string
  failed: () => void
  open: () => void
  enlarged?: boolean
}) {
  const [loaded, setLoaded] = useState<string>()
  const loading = !!url && loaded !== url
  const action = enlarged ? t('Pomniejsz', 'Zoom out') : t('Powiększ', 'Zoom in')
  if (!url) return <div className="catalog-photo unavailable">{t('Brak zdjęcia w źródle', 'No image available')}</div>
  const label = loading ? t('Ładowanie zdjęcia ', 'Loading photo of ') + serverText(item.title) : action + t(' zdjęcie ', ' photo of ') + serverText(item.title)
  return (
    <button type="button" className="catalog-photo" aria-label={label} aria-haspopup={enlarged === undefined ? 'dialog' : undefined}
      title={label} disabled={loading} onClick={open} aria-busy={loading || undefined}>
      {url && (
        <img key={url} src={url} alt={serverText(item.title)} loading={enlarged === undefined ? 'lazy' : 'eager'} decoding="async" referrerPolicy="no-referrer"
          onLoad={({ currentTarget }) => {
            void currentTarget.decode().then(() => setLoaded(url), () => { if (currentTarget.isConnected) failed() })
          }}
          onError={failed} draggable={false} />
      )}
      {loading && <span className="catalog-loading" aria-hidden><LoaderCircle /></span>}
      <span className="catalog-zoom" aria-hidden>{enlarged ? <ZoomOut /> : <ZoomIn />}</span>
    </button>
  )
}

type CardProps = Pick<Props, 'prepare' | 'disabled' | 'people'> & {
  item: CatalogItem; limit?: number; maxDeliveryDays?: number
}

function Card({ item, prepare, disabled, limit, maxDeliveryDays, people }: CardProps) {
  const heading = useId()
  const [detail, setDetail] = useState<'photo' | 'details'>()
  const [broken, setBroken] = useState<string[]>([])
  const offers = [...item.offers].sort(byOfferPrice)
  const offer = offers.find(o => o.safety?.status !== 'blocked')
  const quote = offer ? limit ?? total(offer) : undefined
  const rated = ratingSource(offers, limit)
  const { suggestion } = item
  const index = suggestion?.personIndex
  const person = index !== undefined && Number.isSafeInteger(index) && index >= 0 ? people?.[index]?.trim() : undefined
  const gift = suggestion?.gift
  const covered = gift && offers.find(o => o.safety?.status !== 'blocked' && validCredit(gift, total(o), o.store))
  const recipient = suggestion && <span className="catalog-recipient">
    <Gift aria-hidden /><bdi>{person || t('Pomysł na prezent', 'Gift idea')}</bdi>
  </span>
  const catalog = catalogPhoto(item.id, item.title)
  const url = [...offers.map(source => https(source.imageUrl)?.href), catalog?.imageUrl]
    .find(value => value && !broken.includes(value))
  const fail = () => { if (url) setBroken(previous => [...previous, url]) }
  const expanded = !!url && detail === 'photo'
  const open = () => setDetail('details')

  function choose() {
    if (disabled || quote === undefined) return
    setDetail(undefined)
    prepare(item.id, item.title, quote, maxDeliveryDays)
  }

  return (
    <>
      <article className="catalog-product" aria-label={serverText(item.title)} data-idea={suggestion ? '' : undefined}>
        <Photo item={item} url={url} failed={fail} open={() => setDetail('photo')} />
        {!suggestion && <Condition value={offer?.condition} />}
        <div className="catalog-copy">
          <div className="catalog-heading">
            {suggestion && <div className="catalog-for">{recipient}<Condition value={offer?.condition} /></div>}
            <h3>
              <button type="button" aria-label={t('Szczegóły produktu ', 'Product details for ') + serverText(item.title)} aria-haspopup="dialog" title={t('Szczegóły produktu ', 'Product details for ') + serverText(item.title)} onClick={open}>
                <span id={heading}>{serverText(item.title)}</span><ChevronRight aria-hidden />
              </button>
            </h3>
          </div>
          {suggestion && <p className="catalog-reason" title={serverText(suggestion.reason)}>{serverText(suggestion.reason)}</p>}
          {offer ? <>
            <Price offer={offer} />
            <OfferSafety safety={offer.safety} controlAd={item.controlAd} />
            {gift && covered === offer && <Credit gift={gift} />}
            <div className="catalog-source">
              <Source offer={offer} />
              {offers.length > 1 && <button className="catalog-more" type="button" aria-haspopup="dialog" onClick={open}>
                +{offers.length - 1}<span className="sr-only">{t(' · Pozostałe oferty produktu ', ' · Other offers for ')}{serverText(item.title)}</span>
              </button>}
            </div>
            <div className="catalog-meta">
              <Rating offer={rated ?? offer} showSource={rated !== offer} />
              {(!rated || rated === offer) && <Checked at={offer.checkedAt} compact />}
            </div>
          </> : <><p className="catalog-unavailable">{t('Brak dostępnych ofert', 'No offers available')}</p><OfferSafety safety={offers[0]?.safety} controlAd={item.controlAd} /></>}
          <button type="button" className="catalog-choose" disabled={disabled || !offer} onClick={choose} aria-describedby={heading}>
            {t('Wybierz', 'Choose')} <ArrowRight aria-hidden />
          </button>
        </div>
      </article>
      {detail && <Modal title={serverText(item.title)} close={() => setDetail(undefined)}>
        <div className="catalog-detail" data-large={expanded}>
          {suggestion && <div className="catalog-idea">{recipient}<p>{serverText(suggestion.reason)}</p></div>}
          <div className="catalog-overview">
            <Photo item={item} url={url} failed={fail} enlarged={expanded} open={() => setDetail(expanded ? 'details' : 'photo')} />
            <div className="catalog-description">
              {item.brand && <strong>{item.brand}</strong>}
              {item.features.length > 0 && <ul>
                {item.features.map((feature, i) => <li key={i}>{serverText(feature)}</li>)}
              </ul>}
            </div>
          </div>
          {offer && quote !== undefined && <>
            <h3>{t('Ceny w sklepach', 'Store prices')}</h3>
            <ul className="catalog-offers">
              {offers.map((source, i) => <li key={i}>
                <div>
                  <div className="catalog-storeline"><Source offer={source} /><Condition value={source.condition} /></div>
                  <Rating offer={source} />
                  <Checked at={source.checkedAt} />
                  <OfferSafety safety={source.safety} />
                </div>
                <Price offer={source} />
                {gift && source === covered && <Credit gift={gift} details />}
              </li>)}
            </ul>
            <div className="catalog-prepare">
              <p>{limit === undefined && offer.shippingGrosz ? t('Razem z dostawą', 'Total with delivery') : t('Limit zakupu', 'Spending limit')} {money(quote)}</p>
              <GlassActionButton disabled={disabled} onClick={choose}>{t('Wybierz', 'Choose')}</GlassActionButton>
            </div>
          </>}
        </div>
      </Modal>}
    </>
  )
}

function Sources({ catalog }: { catalog: CatalogSearch }) {
  const [open, setOpen] = useState(false)
  if (!catalog.sources?.length) return null
  const shops = storefronts(catalog.sources)
  const total = shops.reduce((sum, source) => sum + source.count, 0)
  const description = t('Oferty przed filtrem ceny', 'Offers before the price filter')
  const label = t('Źródła', 'Sources') + ' (' + shops.length + ')'
  const trigger = <button type="button" className="catalog-sources" aria-haspopup="dialog" onClick={() => setOpen(true)}>
    {catalog.items.length ? <>{t('Szczegóły', 'Details')}<ChevronRight aria-hidden /></> : label}
  </button>
  return <>
    {catalog.items.length ? <section className="catalog-footprint" aria-label={t('Źródła wyszukiwania', 'Search sources')}>
      <div className="footprint-label"><strong>{label}</strong>{trigger}</div>
      <ul>
        {shops.map(({ store, count }) => <li key={store}>
          <StoreMark name={store} /><span>{store}</span><b>{count}</b>
        </li>)}
      </ul>
      <small>{description} · {total}</small>
    </section> : trigger}
    {open && <Modal title={t('Źródła wyszukiwania', 'Search sources')} close={() => setOpen(false)}>
      <dl className="catalog-counts">
        {catalog.limitGrosz !== undefined && <div><dt>{t('Limit ceny', 'Price limit')}</dt><dd>{money(catalog.limitGrosz)}</dd></div>}
        <div><dt>{t('Znalezione produkty', 'Products found')}</dt><dd>{catalog.total}</dd></div>
        <div><dt>{description}</dt><dd>{total}</dd></div>
        {shops.flatMap(shop => shop.sellers.map(({ store, count }) => (
          <div key={store}><dt><StoreMark name={shop.store} />{store}</dt><dd>{count}</dd></div>
        )))}
      </dl>
    </Modal>}
  </>
}

function Carousel({ catalog, prepare, disabled, people, onFocusItem }: Props) {
  const id = useId()
  const list = useRef<HTMLOListElement>(null)
  const [{ start, shown }, setRange] = useState({ start: 0, shown: 1 })
  const [cap, setCap] = useState(catalog.ideas ? 3 : 4)
  const pendingStart = useRef<number | null>(null)
  const items = catalog.items.slice(0, cap)
  const count = items.length
  const more = catalog.items.length > count
  const leading = items[0] && (ratingSource(items[0].offers, catalog.limitGrosz)?.rating?.score ?? 4) >= 4
  const pick = leading ? t('Mój wybór', 'Top pick') : t('Do porównania', 'Compare options')

  useLayoutEffect(() => {
    const node = list.current!
    function measure() {
      const first = node.children[0] as HTMLElement
      if (!node.clientWidth || !first?.offsetWidth) return
      const shown = Math.min(count, Math.round(node.clientWidth / first.offsetWidth))
      const maximum = count - shown
      const overflow = node.scrollWidth - node.clientWidth
      const start = overflow > 0 ? Math.max(0, Math.min(maximum, Math.round(node.scrollLeft / overflow * maximum))) : 0
      setRange(old => old.start === start && old.shown === shown ? old : { start, shown })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    node.addEventListener('scroll', measure)
    measure()
    return () => {
      observer.disconnect()
      node.removeEventListener('scroll', measure)
    }
  }, [count])

  useLayoutEffect(() => onFocusItem?.(start), [start, onFocusItem])
  const end = Math.min(count, start + shown)
  const maximum = count - shown
  const label = (shown > 1 ? start + 1 + '–' + end : String(end)) + t(' z ', ' of ') + count

  function move(to: number) {
    const node = list.current!
    if (maximum < 1 || to < 0 || to > maximum) return
    const left = (node.scrollWidth - node.clientWidth) * to / maximum
    node.scrollTo({ left, behavior: still() ? 'instant' : 'smooth' })
  }

  function expand() {
    pendingStart.current = count
    setCap(catalog.ideas ? count + 3 : catalog.items.length)
  }
  useLayoutEffect(() => {
    if (pendingStart.current === null) return
    const node = list.current!
    const child = node.children[pendingStart.current] as HTMLElement | undefined
    pendingStart.current = null
    if (!child) return
    node.scrollTo({ left: node.scrollLeft + child.getBoundingClientRect().left - node.getBoundingClientRect().left,
      behavior: still() ? 'instant' : 'smooth' })
    node.focus({ preventScroll: true })
  }, [count])

  function key(event: KeyboardEvent<HTMLElement>) {
    if (!maximum || event.altKey || event.ctrlKey || event.metaKey || (event.target as Element).closest('dialog')) return
    const to = event.key === 'ArrowLeft' ? start - 1 : event.key === 'ArrowRight' ? start + 1
      : event.key === 'Home' ? 0 : event.key === 'End' ? maximum : undefined
    if (to === undefined) return
    event.preventDefault()
    if (list.current?.contains(event.target as Element)) list.current.focus({ preventScroll: true })
    move(to)
  }

  return (
    <section className="catalog-results" aria-label={t('Produkty', 'Products')} aria-roledescription={maximum > 0 ? t('karuzela', 'carousel') : undefined} onKeyDown={key}>
      {count > 1 && <div className="catalog-selection">
        <span aria-live="polite">{start === 0 ? <><BadgeCheck aria-hidden />{pick}</>
          : <button type="button" onClick={() => move(0)}><ChevronLeft aria-hidden />{pick}</button>}</span>
        {more ? <button className="catalog-expand" type="button" aria-controls={id} onClick={expand}>
          <Plus aria-hidden />{catalog.ideas ? t('Więcej pomysłów', 'Show more ideas') :
            catalog.total > catalog.items.length ? t('Pokaż ', 'View ') + catalog.items.length + t(' z ', ' of ') + catalog.total : t('Pokaż wszystkie', 'View all') + ' (' + catalog.items.length + ')'}
        </button> : <small>{t('Porównaj', 'Compare')} · {count}</small>}
      </div>}
      <ol className="catalog-strip" id={id} ref={list} data-count={count} data-ideas={items.some(item => item.suggestion) || undefined}
        tabIndex={maximum > 0 ? 0 : -1}
        aria-label={t('Wyniki wyszukiwania', 'Search results')}>
        {items.map((item, index) => (
          <li key={item.id + ':' + index} data-top-pick={leading && index === 0 || undefined} inert={index < start || index >= end}
            onPointerEnter={() => onFocusItem?.(index)} onFocusCapture={() => onFocusItem?.(index)}
            onPointerDown={() => onFocusItem?.(index)}>
            <Card item={item} prepare={prepare} disabled={disabled} limit={catalog.limitGrosz}
              maxDeliveryDays={catalog.maxDeliveryDays} people={people} />
          </li>
        ))}
      </ol>
      {(maximum > 0 || catalog.total > count || catalog.limitGrosz !== undefined) && <div className="catalog-nav">
        <span role="status" aria-atomic="true">
          {maximum > 0 ? label : count + (count === 1 ? t(' wynik', ' result') : t(' wyniki', ' results'))}
          {catalog.total > count && <span className="catalog-full-count">{t(' · Łącznie ', ' · Total ')}{catalog.total}</span>}
        </span>
        {catalog.limitGrosz !== undefined && <span className="catalog-limit">{t('Limit ', 'Budget ')}{money(catalog.limitGrosz)}</span>}
        {maximum > 0 && <>
          <div className="catalog-meter" aria-hidden>
            <span style={{ width: shown / count * 100 + '%', transform: 'translateX(' + start / shown * 100 + '%)' }} />
          </div>
          <button type="button" className="catalog-page" aria-label={t('Poprzedni produkt', 'Previous product')} aria-controls={id} aria-disabled={start === 0} onClick={() => move(start - 1)}>
            <ChevronLeft aria-hidden />
          </button>
          <button type="button" className="catalog-page" aria-label={t('Następny produkt', 'Next product')} aria-controls={id} aria-disabled={end === count && !more} onClick={() => end === count && more ? expand() : move(start + 1)}>
            <ChevronRight aria-hidden />
          </button>
        </>}
      </div>}
      <Sources catalog={catalog} />
    </section>
  )
}

export function CatalogResults(props: Props) {
  const { items } = props.catalog
  if (!items.length) return <div className="catalog-empty">
    <div role="status">
      <SearchX aria-hidden />
      <div>
        {props.explanation?.trim() && <p>{serverText(props.explanation)}</p>}
        <p>{t('Spróbuj podać mniej szczegółów lub rozszerzyć wybór sklepów.', 'Try fewer details or include more stores.')}</p>
      </div>
    </div>
    <Sources catalog={props.catalog} />
  </div>
  return <Carousel key={items.map(item => item.id).join('/')} {...props} />
}
