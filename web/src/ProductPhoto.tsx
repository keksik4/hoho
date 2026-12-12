import { useState } from 'react'
import { ImageOff, ZoomIn } from 'lucide-react'
import type { CatalogItem, Product } from '../../shared/shop.ts'
import { Modal } from './ui.tsx'

// Regular purchases show only a photograph from the current product. The handmade
// 3D models are deliberately restricted to the headphone preview and guided story.
export function ProductPhoto({ product, item }: { product: Product; item?: CatalogItem }) {
  const sources = [...product.deals, ...(item?.id === product.id ? item.offers : [])]
  const [unavailable, setUnavailable] = useState<string[]>([])
  const [open, setOpen] = useState(false)
  const source = sources.find(s => s.imageUrl && !unavailable.includes(s.imageUrl))
  if (!source?.imageUrl) return (
    <div className="store-photo photo-unavailable"><ImageOff aria-hidden />Brak zdjęcia w źródle</div>
  )
  const url = source.imageUrl
  return <figure className="store-photo">
    <button className="photo-open" type="button" aria-label={'Powiększ zdjęcie ' + product.title}
      onClick={() => setOpen(true)} aria-haspopup="dialog">
      <img src={url} alt={product.title} decoding="async" referrerPolicy="no-referrer"
        onError={() => setUnavailable(list => [...list, url])} />
      <ZoomIn aria-hidden />
    </button>
    {source.url && <figcaption>Zdjęcie · <a href={source.url} target="_blank" rel="noopener noreferrer"
      referrerPolicy="no-referrer">{'merchant' in source ? source.merchant : source.store}</a></figcaption>}
    {open && <Modal title={product.title} close={() => setOpen(false)}>
      <img src={url} alt={product.title} referrerPolicy="no-referrer" />
    </Modal>}
  </figure>
}
