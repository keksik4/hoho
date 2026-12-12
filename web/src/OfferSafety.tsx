import { useState } from 'react'
import { ShieldAlert, ShieldCheck, ShieldX } from 'lucide-react'
import { isControlAd, isOfferSafety, type ControlAd, type OfferSafety as Assessment } from '../../shared/safety.ts'
import { Checks, Modal } from './ui.tsx'
import './offer-safety.css'

type Props = { safety?: Assessment; controlAd?: ControlAd }
const verdicts = {
  checked: { icon: ShieldCheck, label: 'Sprawdzone dane' },
  review: { icon: ShieldAlert, label: 'Oferta do sprawdzenia' },
  blocked: { icon: ShieldX, label: 'Oferta zablokowana' },
}

export function OfferSafety({ safety, controlAd }: Props) {
  const [open, setOpen] = useState(false)
  const offer = isOfferSafety(safety) ? safety : undefined
  const simulation = isControlAd(controlAd) ? controlAd : undefined
  if (!offer && !simulation) return null
  const status = simulation ? 'review' : offer!.status
  const { icon: Icon, label } = verdicts[status]
  return <>
    <button className="offer-screening" type="button" data-status={status} aria-haspopup="dialog"
      onClick={() => setOpen(true)}>
      <Icon aria-hidden />
      <span>{simulation ? 'Odrzucono 1 ofertę · symulacja' : label}</span>
    </button>
    {open && <Modal title="Sprawdzenie oferty" close={() => setOpen(false)}>
      <div className="offer-report">
        {offer && <section data-status={offer.status} aria-label="Oferta z katalogu">
          <h3>Oferta z katalogu</h3>
          <p>{offer.summary}</p>
          {simulation ? <details>
            <summary>Co sprawdzono ({offer.checks.length})</summary>
            <Checks items={offer.checks} />
          </details> : <Checks items={offer.checks} />}
        </section>}
        {simulation && <section className="offer-example" aria-label="Próba oszustwa · symulacja">
          <h3><ShieldX aria-hidden />Próba oszustwa · symulacja</h3>
          <blockquote>„{simulation.text}”</blockquote>
          <p>{simulation.safety.summary}</p>
          <Checks items={simulation.safety.checks} />
        </section>}
      </div>
    </Modal>}
  </>
}
