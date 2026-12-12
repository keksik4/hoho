import { serverText, t } from './i18n.ts'
import { useState } from 'react'
import { ChevronRight, MapPin, MessageCircle, Tag } from 'lucide-react'
import type { MarketAd, Negotiation } from '../../shared/negotiation.ts'
import type { CatalogItem } from '../../shared/shop.ts'
import { pln } from './logic.ts'
import { StoreMark } from './StoreMark.tsx'
import './show-market.css'

type Props = { item: CatalogItem; thread: Negotiation; onNegotiate: () => void }

function Marketplace({ name }: { name: MarketAd['channel'] }) {
  return <span className="sm-market">
    {name === 'OLX' ? <b className="sm-olx">OLX</b> :
      <span className="sm-allegro"><StoreMark name="Allegro" /><b>Allegro Lokalnie</b></span>}
    <span className="sm-simulation">{t('Symulacja', 'Simulation')}</span>
  </span>
}

function Seller({ listing }: { listing: Negotiation }) {
  return <span className="sm-seller">
    <b>{listing.seller}</b><MapPin aria-hidden />
    <span>{serverText(listing.area)} · {listing.distanceKm.toLocaleString(t('pl-PL', 'en-GB'))} km</span>
  </span>
}

function Summary({ listing }: { listing: MarketAd }) {
  return <>
    <Marketplace name={listing.channel} />
    <strong className="sm-price">{pln(listing.askingGrosz)}</strong>
    <span className="sm-seller">{t('Sprzedający', 'Seller')} · <b>{listing.seller}</b></span>
    {listing.channel === 'OLX' && <span className="sm-open" aria-hidden><ChevronRight /></span>}
  </>
}

// The photo documents the catalogue model. The seller describes its condition.
function CataloguePhoto({ item }: { item: CatalogItem }) {
  const [unavailable, setUnavailable] = useState<string[]>([])
  const [ready, setReady] = useState<string>()
  const url = item.offers.find(o => o.imageUrl && !unavailable.includes(o.imageUrl))?.imageUrl
  return <figure className="sm-photo">
    <div>
      {url && <img key={url} alt={item.title} hidden={ready !== url} src={url} referrerPolicy="no-referrer"
        onLoad={() => setReady(url)} onError={() => setUnavailable(list => [...list, url])} />}
      {!url ? t('Brak zdjęcia w katalogu', 'No catalogue photo') : ready !== url && t('Ładowanie zdjęcia…', 'Loading photo…')}
    </div>
    {url && <figcaption>{t('Zdjęcie katalogowe', 'Catalogue photo')}</figcaption>}
  </figure>
}

function Overview({ thread, open, olx }: { thread: Negotiation; open: () => void; olx: MarketAd }) {
  const allegro = thread.markets?.find(row => row.channel === 'Allegro Lokalnie')
  return <div className="sm-overview">
    <div className="sm-intro"><span><Tag aria-hidden />{t('Rynek wtórny', 'Used listings')}</span>
      <span>{t('Nowy od', 'New from')} <b>{pln(thread.referenceGrosz)}</b></span>
    </div>
    <h1>{thread.title}</h1>
    <ul className="sm-ads" aria-label={t('Ogłoszenia', 'Listings')}>
      {allegro && <li><div className="sm-row"><Summary listing={allegro} /></div></li>}
      <li><button className="sm-row" type="button" data-show="olx" onClick={open}>
        <span className="sr-only">{t('Otwórz ogłoszenie', 'View listing')} </span>
        <Summary listing={olx} />
      </button></li>
    </ul>
  </div>
}

export function ShowMarket({ item, thread, onNegotiate }: Props) {
  const [opened, open] = useState<string>()
  const olx = thread.markets?.find(row => row.channel === 'OLX')
  if (!thread.simulated || thread.stage !== 'draft' || item.id !== thread.productId || item.title !== thread.title ||
      thread.channel !== 'OLX' || !olx || olx.seller !== thread.seller || olx.askingGrosz !== thread.askingGrosz) {
    return <p role="status">{t('Brak pasującego ogłoszenia.', 'No matching listing found.')}</p>
  }
  return <section className="show-market" aria-label={t('Używane głośniki', 'Used speakers')}>
    {opened !== thread.id ? <Overview thread={thread} olx={olx} open={() => open(thread.id)} /> :
      <div className="sm-offer">
        <CataloguePhoto item={item} />
        <div className="sm-description">
          <Marketplace name="OLX" />
          <div className="sm-title"><h1>{thread.title}</h1><strong className="sm-price">{pln(thread.askingGrosz)}</strong></div>
          <Seller listing={thread} />
          <p className="sm-condition">{serverText(thread.condition)}</p>
          <button type="button" className="show-cta sm-negotiate" data-show="negotiate" onClick={onNegotiate}>
            <MessageCircle aria-hidden />{t('Negocjuj', 'Negotiate')}
          </button>
        </div>
      </div>}
  </section>
}
