import { t } from './i18n.ts'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Expand } from 'lucide-react'
import { Modal } from './ui.tsx'
import { Headphones } from './headphones/Headphones.tsx'
import { models } from './headphones/catalog.ts'
import './product-stage.css'

type Props = {
  paused: boolean
  inside: boolean
  locked?: boolean
  onExplore?: () => void
  photo?: ReactNode
}

const sony = models[0]
const number = (n: number) => String(n).padStart(2, '0')

// Entering checkout discards the previous comparison, including its camera pose.
// The main view and the enlarged gallery have independent selections when locked.
export function ProductStage(props: Props) {
  return <Gallery key={props.locked ? 'product' : 'browse'} {...props} />
}

function Gallery({ paused, inside, locked = false, onExplore, photo }: Props) {
  const [selected, setSelected] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [showPhoto, setShowPhoto] = useState(false)
  const hasPhoto = locked && !!photo
  const showing = hasPhoto && showPhoto
  const current = models[selected]!
  const explore = locked ? undefined : onExplore

  return (
    <section className="product-stage" aria-label={t('Galeria słuchawek', 'Headphone gallery')} data-locked={locked}
      onPointerDownCapture={e => { if (e.isPrimary && e.button === 0) explore?.() }}
      onClickCapture={e => { if (!e.detail) explore?.() }}
      onKeyDownCapture={e => {
        if (e.altKey || e.ctrlKey || e.metaKey) return
        if (e.key.startsWith('Arrow') || e.key === 'Home' ||
          (e.key === ' ' && (e.target as Element).matches('.hp-touch'))) explore?.()
      }}
      onWheelCapture={e => {
        if (!e.ctrlKey && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))) explore?.()
      }}>
      <div className="model-view" data-photo={showing}>
        <Headphones paused={paused || expanded || inside || showing} initialModel={locked ? 0 : selected}
          singleModel={locked} onChange={setSelected} />
        {showing && photo}
      </div>
      {!showing && <button className="icon stage-expand" type="button" aria-label={t('Powiększ model', 'Enlarge model')} aria-haspopup="dialog"
        title={locked ? t('Powiększ i porównaj modele', 'Enlarge and compare models') : t('Powiększ model', 'Enlarge model')}
        onClick={() => setExpanded(true)}><Expand aria-hidden="true" /></button>}
      <div className="stage-title">
        {!locked && <span className="stage-index" aria-hidden="true">
          <strong>{number(selected + 1)}</strong> / {number(models.length)}
        </span>}
        <h2 key={locked ? sony.title : current.title}>{locked ? sony.title : current.title}</h2>
        {hasPhoto && <div className="stage-mode" role="group" aria-label={t('Widok produktu', 'Product view')}>
          <button type="button" aria-pressed={!showing} onClick={() => setShowPhoto(false)}>3D</button>
          <button type="button" aria-pressed={showing} onClick={() => setShowPhoto(true)}>{t('Zdjęcie', 'Photo')}</button>
        </div>}
      </div>
      <p className="sr-only">{t('Model poglądowy. Przeglądanie nie zmienia oferty.', 'This is a preview. Browsing models leaves your offer unchanged.')}</p>
      {expanded && <Modal title={current.title} close={() => {
        setExpanded(false)
        if (locked) setSelected(0)
      }}>
        {locked && <p className="stage-disclaimer">{t('Galeria porównawcza · Oferta dotyczy ', 'Comparison gallery · Offer for ')}{sony.title}</p>}
        <div className="model-gallery">
          <Headphones paused={paused} initialModel={selected} onChange={setSelected} />
        </div>
        <p><span>{t('Przeciągnij, by obrócić. ', 'Drag to rotate. ')}</span>{t('Strzałkami zmienisz model.', 'Use the arrow keys to switch models.')}</p>
      </Modal>}
    </section>
  )
}
