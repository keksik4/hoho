import { serverText, t } from './i18n.ts'
import { pln } from './logic.ts'
import { useState } from 'react'
import { ShieldAlert, ShieldCheck, ShieldX } from 'lucide-react'
import { isControlAd, isOfferSafety, type ControlAd, type OfferSafety as Assessment } from '../../shared/safety.ts'
import { Checks, Modal } from './ui.tsx'
import './offer-safety.css'

type Props = { safety?: Assessment; controlAd?: ControlAd }

export function OfferSafety({ safety, controlAd }: Props) {
  const [open, setOpen] = useState(false)
  const offer = isOfferSafety(safety) ? safety : undefined
  const simulation = isControlAd(controlAd) ? controlAd : undefined
  if (!offer && !simulation) return null
  const status = simulation ? 'review' : offer!.status
  const verdicts = {
    checked: { icon: ShieldCheck, label: t('Sprawdzone dane', 'Details checked') },
    review: { icon: ShieldAlert, label: t('Oferta do sprawdzenia', 'Review this offer') },
    blocked: { icon: ShieldX, label: t('Oferta zablokowana', 'Offer blocked') },
  }
  const { icon: Icon, label } = verdicts[status]
  return <>
    <button className="offer-screening" type="button" data-status={status} aria-haspopup="dialog"
      onClick={() => setOpen(true)}>
      <Icon aria-hidden />
      <span>{simulation ? t('Odrzucono 1 ofertę · symulacja', '1 offer rejected · Simulation') : label}</span>
    </button>
    {open && <Modal title={t('Sprawdzenie oferty', 'Offer checks')} close={() => setOpen(false)}>
      <div className="offer-report">
        {offer && <section data-status={offer.status} aria-label={t('Oferta z katalogu', 'Catalogue offer')}>
          <h3>{t('Oferta z katalogu', 'Catalogue offer')}</h3>
          <p>{serverText(offer.summary)}</p>
          {simulation ? <details>
            <summary>{t('Co sprawdzono', 'Checks run')} ({offer.checks.length})</summary>
            <Checks items={offer.checks} />
          </details> : <Checks items={offer.checks} />}
        </section>}
        {simulation && <section className="offer-example" aria-label={t('Próba oszustwa · symulacja', 'Simulated scam attempt')}>
          <h3><ShieldX aria-hidden />{t('Próba oszustwa · symulacja', 'Simulated scam attempt')}</h3>
          <blockquote>{t('„' + simulation.text + '”', '“Private listing for ' + pln(simulation.priceGrosz) + '. Pay me outside the platform and send me your BLIK code.”')}</blockquote>
          <p>{serverText(simulation.safety.summary)}</p>
          <Checks items={simulation.safety.checks} />
        </section>}
      </div>
    </Modal>}
  </>
}
