import { serverText, t } from './i18n.ts'
import { useState } from 'react'
import { ImageOff, ZoomIn } from 'lucide-react'
import type { CatalogItem, CatalogOffer, Deal, Product } from '../../shared/shop.ts'
import { catalogPhoto } from './productImages.ts'
import { Modal } from './ui.tsx'
import './product-photo.css'

type Props = { product: Pick<Product, 'id' | 'title' | 'deals'>; item?: CatalogItem; deal?: Deal }
type Source = Deal | Pick<CatalogOffer, 'store' | 'url' | 'imageUrl'>

// A failed source or an open lightbox must never carry over to another product.
export function ProductPhoto(props: Props) {
  return <PhotoSources key={props.product.id} {...props} />
}

function PhotoSources({ product, item, deal }: Props) {
  const [unavailable, setUnavailable] = useState<string[]>([])
  const sources: Source[] = [...product.deals, ...(item?.id === product.id ? item.offers : [])]
  const catalog = catalogPhoto(product.id, product.title)
  if (catalog) sources.push(catalog)
  const available = sources.filter(s => s.imageUrl && !unavailable.includes(s.imageUrl))
  // Match the exact offer first, including when a delivery deadline rules out
  // the cheapest store. Other photos must still belong to this same product.
  const source = available.find(s => deal?.url ? s.url === deal.url : 'dealId' in s && s.dealId === deal?.dealId)
    ?? available[0]

  if (!source?.imageUrl) return (
    <div className="store-photo photo-unavailable" role="status"><ImageOff aria-hidden />{t('Brak zdjęcia w źródle', 'No photo from this source')}</div>
  )
  const url = source.imageUrl
  return <Photo key={url} url={url} title={serverText(product.title)} source={source}
    failed={() => setUnavailable(list => list.includes(url) ? list : [...list, url])} />
}

function Photo({ source, url, title, failed }: { source: Source; url: string; title: string; failed: () => void }) {
  const [open, setOpen] = useState(false)
  const [ready, setReady] = useState(false)
  const merchant = 'merchant' in source ? source.merchant : source.store

  return <figure className="store-photo">
    <div className="photo-space">
      <button className="photo-open" type="button" disabled={!ready} aria-busy={!ready}
        aria-label={(ready ? t('Powiększ zdjęcie ', 'Enlarge photo of ') : t('Ładowanie zdjęcia ', 'Loading photo of ')) + title}
        onClick={() => setOpen(true)} aria-haspopup="dialog">
        <img src={url} alt={title} decoding="async" referrerPolicy="no-referrer" hidden={!ready}
          onLoad={({ currentTarget: image }) => {
            void image.decode().then(() => setReady(true), () => { if (image.isConnected) failed() })
          }} onError={failed} />
        {ready ? <ZoomIn aria-hidden /> : <span>{t('Ładowanie zdjęcia…', 'Loading photo…')}</span>}
      </button>
    </div>
    <figcaption>{ready && <>{t('Zdjęcie · ', 'Photo · ')}{source.url
      ? <a href={source.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{merchant}</a>
      : merchant}</>}</figcaption>
    {open && <Modal title={title} close={() => setOpen(false)}>
      <img className="photo-full" src={url} alt={title} referrerPolicy="no-referrer" onError={failed} />
    </Modal>}
  </figure>
}
