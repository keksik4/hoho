import { useState } from 'react'
import { Expand } from 'lucide-react'
import { Modal } from './ui.tsx'
import { Headphones } from './headphones/Headphones.tsx'
import { models } from './headphones/catalog.ts'
import './product-stage.css'

// The gallery is independent from the transaction. Changing a model cannot edit a pending price or consent.
export function ProductStage({ paused, inside }: { paused: boolean; inside: boolean }) {
  const [selected, setSelected] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const current = models[selected]!
  return (
    <section className="product-stage" aria-label="Galeria słuchawek">
      <div className="row stage-title">
        <h2 key={current.title}>{current.title}</h2>
        <button className="icon" type="button" aria-label="Powiększ model" aria-haspopup="dialog"
          onClick={() => setExpanded(true)}><Expand /></button>
      </div>
      <div className="model-view">
        <Headphones paused={paused || expanded || inside} initialModel={selected} onChange={setSelected} />
      </div>
      <p>Modele poglądowe 3D · Przeglądanie nie zmienia oferty.</p>
      {expanded && <Modal title={current.title} close={() => setExpanded(false)}>
        <div className="model-gallery">
          <Headphones paused={paused} initialModel={selected} onChange={setSelected} />
        </div>
        <p><span>Przeciągnij słuchawki, żeby je obrócić. </span>Strzałkami zmienisz model.</p>
      </Modal>}
    </section>
  )
}
