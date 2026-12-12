import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import {
  ArrowRight, BatteryCharging, ChevronLeft, ChevronRight, Gift, Keyboard, Laptop, LoaderCircle, Monitor, Mouse,
  Package, SearchX, Smartphone, Star, Tablet, Ticket, Watch, ZoomIn, ZoomOut,
} from 'lucide-react'
import type { CatalogItem, CatalogOffer, CatalogSearch, GiftUse } from '../../shared/shop.ts'
import { ObjectArt } from './art/Objects.tsx'
import { validCredit } from './checkout.ts'
import { GlassActionButton, still } from './glass/controls.tsx'
import { pln as money } from './logic.ts'
import { StoreMark } from './StoreMark.tsx'
import { Modal } from './ui.tsx'
import './catalog.css'

type Props = {
  catalog: CatalogSearch
  onFocusItem?: (index: number) => void
  prepare: (id: string, title: string, limitGrosz: number) => void
  disabled?: boolean
  people?: string[]
  explanation?: string
}

const date = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'short', timeZone: 'Europe/Warsaw' })
const dateAndTime = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Warsaw' })
const numbers = new Intl.NumberFormat('pl-PL')
const conditions = { new: 'Nowy', used: 'Używany', refurbished: 'Odnowiony' }
const drawings = ['headphones', 'speaker', 'reader', 'backpack', 'lamp']
const devices = new Map([
  ['phone', Smartphone], ['mouse', Mouse], ['keyboard', Keyboard], ['smartwatch', Watch],
  ['powerbank', BatteryCharging], ['monitor', Monitor], ['tablet', Tablet], ['laptop', Laptop],
])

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
  const d = new Date(at)
  if (Number.isNaN(d.getTime())) return <span className="catalog-date">Brak daty sprawdzenia</span>
  const format = /^\d{4}-\d{2}-\d{2}$/.test(at) ? date : dateAndTime
  return <span className="catalog-date" title={'Sprawdzono ' + format.format(d)}>
    <span className={compact ? 'sr-only' : undefined}>Sprawdzono </span>
    <time dateTime={at}>{(compact ? date : format).format(d)}</time>
  </span>
}

function Rating({ offer, showSource }: { offer: CatalogOffer; showSource?: boolean }) {
  const { rating, store } = offer
  if (!rating) return <span className="catalog-rating" title="Sklep nie podał oceny w zestawieniu">Brak ocen</span>
  return (
    <span className="catalog-rating" title={'Źródło ocen · ' + store}>
      <Star aria-hidden />
      <span className="sr-only">Ocena </span>
      <b>{numbers.format(rating.score)}/5</b>
      <span>({numbers.format(rating.count)}<span className="sr-only"> ocen</span>)</span>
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
      <span className="sr-only">, oferta za {money(offer.priceGrosz)} w nowej karcie</span>
    </a>
  )
}

function Condition({ value }: { value?: CatalogOffer['condition'] }) {
  return value && <span className="catalog-state" data-condition={value}>
    <span className="sr-only">Stan produktu </span>{conditions[value]}
  </span>
}

function total(offer: CatalogOffer) {
  return offer.priceGrosz + (offer.shippingGrosz ?? 0)
}

function Price({ offer }: { offer: CatalogOffer }) {
  const shipping = offer.shippingGrosz
  return (
    <div className="catalog-price">
      <strong>{money(total(offer))}</strong>
      <span>{shipping === undefined ? 'Nie podano kosztu dostawy'
        : shipping === 0 ? 'Darmowa dostawa'
          : money(offer.priceGrosz) + ' + ' + money(shipping) + ' dostawy'}</span>
    </div>
  )
}

function Credit({ gift, details }: { gift: GiftUse; details?: boolean }) {
  return (
    <p className="catalog-credit">
      <Ticket aria-hidden />
      <span>
        {details && <>Karta {gift.merchant} pokryje <b>{money(gift.appliedGrosz)}</b>. </>}
        {gift.dueGrosz ? <>Z kartą dopłacisz <b>{money(gift.dueGrosz)}</b></>
          : details ? 'Nie musisz dopłacać' : 'Karta pokryje całą kwotę'}
        {details && <>. Na karcie zostanie {money(gift.remainingGrosz)}.</>}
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
  const action = enlarged ? 'Pomniejsz' : 'Powiększ'
  const label = loading ? 'Ładowanie zdjęcia ' + item.title + ' · ' + action
    : url ? action + ' zdjęcie ' + item.title : 'Ilustracja produktu ' + item.title + ' · ' + action
  const Device = devices.get(item.category) ?? Package
  return (
    <button type="button" className="catalog-photo" aria-label={label} aria-haspopup={enlarged === undefined ? 'dialog' : undefined}
      title={label} onClick={open} aria-busy={loading || undefined}>
      {url && (
        <img key={url} src={url} alt={item.title} loading={enlarged === undefined ? 'lazy' : 'eager'} decoding="async" referrerPolicy="no-referrer"
          onLoad={({ currentTarget }) => {
            void currentTarget.decode().then(() => setLoaded(url), () => { if (currentTarget.isConnected) failed() })
          }}
          onError={failed} draggable={false} />
      )}
      {(!url || loading) && <span className="catalog-drawing" aria-hidden>
        {drawings.includes(item.category) ? <ObjectArt type="buy" product={item.category} /> : <Device />}
        <small>{loading ? <><LoaderCircle />Ładowanie zdjęcia</> : 'Ilustracja'}</small>
      </span>}
      <span className="catalog-zoom" aria-hidden>{enlarged ? <ZoomOut /> : <ZoomIn />}</span>
    </button>
  )
}

type CardProps = Pick<Props, 'prepare' | 'disabled' | 'people'> & { item: CatalogItem; limit?: number }

function Card({ item, prepare, disabled, limit, people }: CardProps) {
  const heading = useId()
  const [detail, setDetail] = useState<'photo' | 'details'>()
  const [broken, setBroken] = useState<string[]>([])
  const offers = [...item.offers].sort((a, b) =>
    total(a) - total(b) || Number(a.shippingGrosz !== undefined) - Number(b.shippingGrosz !== undefined))
  const offer = offers[0]
  const quote = offer ? limit ?? total(offer) : undefined
  const rated = offers.find(o => o.rating)
  const { suggestion } = item
  const index = suggestion?.personIndex
  const person = index !== undefined && Number.isSafeInteger(index) && index >= 0 ? people?.[index]?.trim() : undefined
  const gift = suggestion?.gift
  const covered = gift && offers.find(o => validCredit(gift, total(o), o.store))
  const recipient = suggestion && <span className="catalog-recipient">
    <Gift aria-hidden /><bdi>{person || 'Pomysł na prezent'}</bdi>
  </span>
  const url = offers.map(source => https(source.imageUrl)?.href).find(value => value && !broken.includes(value))
  const fail = () => { if (url) setBroken(previous => [...previous, url]) }
  const expanded = detail === 'photo'
  const open = () => setDetail('details')

  function choose() {
    if (disabled || quote === undefined) return
    setDetail(undefined)
    prepare(item.id, item.title, quote)
  }

  return (
    <>
      <article className="catalog-product" aria-label={item.title} data-idea={suggestion ? '' : undefined}>
        <Photo item={item} url={url} failed={fail} open={() => setDetail('photo')} />
        {!suggestion && <Condition value={offer?.condition} />}
        <div className="catalog-copy">
          <div className="catalog-heading">
            {suggestion && <div className="catalog-for">{recipient}<Condition value={offer?.condition} /></div>}
            <h3>
              <button type="button" aria-label={'Szczegóły produktu ' + item.title} aria-haspopup="dialog" title={'Szczegóły produktu ' + item.title} onClick={open}>
                <span id={heading}>{item.title}</span><ChevronRight aria-hidden />
              </button>
            </h3>
          </div>
          {suggestion && <p className="catalog-reason" title={suggestion.reason}>{suggestion.reason}</p>}
          {offer ? <>
            <Price offer={offer} />
            {gift && covered === offer && <Credit gift={gift} />}
            <div className="catalog-source">
              <Source offer={offer} />
              {offers.length > 1 && <button className="catalog-more" type="button" aria-haspopup="dialog" onClick={open}>
                +{offers.length - 1}<span className="sr-only"> · Pozostałe oferty produktu {item.title}</span>
              </button>}
            </div>
            <div className="catalog-meta">
              <Rating offer={rated ?? offer} showSource={rated !== offer} />
              {(!rated || rated === offer) && <Checked at={offer.checkedAt} compact />}
            </div>
          </> : <p className="catalog-unavailable">Brak dostępnych ofert</p>}
          <button type="button" className="catalog-choose" disabled={disabled || !offer} onClick={choose} aria-describedby={heading}>
            Wybierz <ArrowRight aria-hidden />
          </button>
        </div>
      </article>
      {detail && <Modal title={item.title} close={() => setDetail(undefined)}>
        <div className="catalog-detail" data-large={expanded}>
          {suggestion && <div className="catalog-idea">{recipient}<p>{suggestion.reason}</p></div>}
          <div className="catalog-overview">
            <Photo item={item} url={url} failed={fail} enlarged={expanded} open={() => setDetail(expanded ? 'details' : 'photo')} />
            <div className="catalog-description">
              {item.brand && <strong>{item.brand}</strong>}
              {item.features.length > 0 && <ul>
                {item.features.map((feature, i) => <li key={i}>{feature}</li>)}
              </ul>}
            </div>
          </div>
          {offer && quote !== undefined && <>
            <h3>Ceny w sklepach</h3>
            <ul className="catalog-offers">
              {offers.map((source, i) => <li key={i}>
                <div>
                  <div className="catalog-storeline"><Source offer={source} /><Condition value={source.condition} /></div>
                  <Rating offer={source} />
                  <Checked at={source.checkedAt} />
                </div>
                <Price offer={source} />
                {gift && source === covered && <Credit gift={gift} details />}
              </li>)}
            </ul>
            <div className="catalog-prepare">
              <p>{limit === undefined && offer.shippingGrosz ? 'Razem z dostawą' : 'Limit zakupu'} {money(quote)}</p>
              <GlassActionButton disabled={disabled} onClick={choose}>Wybierz</GlassActionButton>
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
  return <>
    <button type="button" className="catalog-sources" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      Źródła ({catalog.sources.length})
    </button>
    {open && <Modal title="Źródła wyszukiwania" close={() => setOpen(false)}>
      <dl className="catalog-counts">
        {catalog.limitGrosz !== undefined && <div><dt>Limit ceny</dt><dd>{money(catalog.limitGrosz)}</dd></div>}
        <div><dt>Znalezione produkty</dt><dd>{catalog.total}</dd></div>
        {catalog.sources.map(({ store, count }, i) => (
          <div key={i}><dt><StoreMark name={store} />{store}</dt><dd>{count}</dd></div>
        ))}
      </dl>
    </Modal>}
  </>
}

function Carousel({ catalog, prepare, disabled, people, onFocusItem }: Props) {
  const id = useId()
  const list = useRef<HTMLOListElement>(null)
  const [{ start, shown }, setRange] = useState({ start: 0, shown: 1 })
  const items = catalog.items
  const count = items.length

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
  const label = (shown > 1 ? start + 1 + '–' + end : String(end)) + ' z ' + count

  function move(to: number) {
    const node = list.current!
    if (maximum < 1 || to < 0 || to > maximum) return
    const left = (node.scrollWidth - node.clientWidth) * to / maximum
    node.scrollTo({ left, behavior: still() ? 'instant' : 'smooth' })
  }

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
    <section className="catalog-results" aria-label="Produkty" aria-roledescription={maximum > 0 ? 'karuzela' : undefined} onKeyDown={key}>
      <ol className="catalog-strip" id={id} ref={list} data-count={count} data-ideas={items.some(item => item.suggestion) || undefined}
        tabIndex={maximum > 0 ? 0 : -1}
        aria-label="Wyniki wyszukiwania">
        {items.map((item, index) => (
          <li key={item.id + ':' + index} inert={index < start || index >= end}
            onPointerEnter={() => onFocusItem?.(index)} onFocusCapture={() => onFocusItem?.(index)}
            onPointerDown={() => onFocusItem?.(index)}>
            <Card item={item} prepare={prepare} disabled={disabled} limit={catalog.limitGrosz} people={people} />
          </li>
        ))}
      </ol>
      {(maximum > 0 || catalog.total > count || catalog.limitGrosz !== undefined || !!catalog.sources?.length) && <div className="catalog-nav">
        <span role="status" aria-atomic="true">
          {maximum > 0 ? label : count + (count === 1 ? ' wynik' : ' wyniki')}
          {catalog.total > count && <span className="catalog-full-count"> · Łącznie {catalog.total}</span>}
        </span>
        {catalog.limitGrosz !== undefined && <span className="catalog-limit">Limit {money(catalog.limitGrosz)}</span>}
        <Sources catalog={catalog} />
        {maximum > 0 && <>
          <div className="catalog-meter" aria-hidden>
            <span style={{ width: shown / count * 100 + '%', transform: 'translateX(' + start / shown * 100 + '%)' }} />
          </div>
          <button type="button" className="catalog-page" aria-label="Poprzedni produkt" aria-controls={id} aria-disabled={start === 0} onClick={() => move(start - 1)}>
            <ChevronLeft aria-hidden />
          </button>
          <button type="button" className="catalog-page" aria-label="Następny produkt" aria-controls={id} aria-disabled={end === count} onClick={() => move(start + 1)}>
            <ChevronRight aria-hidden />
          </button>
        </>}
      </div>}
    </section>
  )
}

export function CatalogResults(props: Props) {
  const { items } = props.catalog
  if (!items.length) return <div className="catalog-empty">
    <div role="status">
      <SearchX aria-hidden />
      <div>
        {props.explanation?.trim() && <p>{props.explanation}</p>}
        <p>Spróbuj podać mniej szczegółów lub rozszerzyć wybór sklepów.</p>
      </div>
    </div>
    <Sources catalog={props.catalog} />
  </div>
  return <Carousel key={items.map(item => item.id).join('/')} {...props} />
}
