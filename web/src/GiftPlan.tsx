import { serverText, t } from './i18n.ts'
import { useState } from 'react'
import { CirclePercent, CornerDownLeft, Gift, Link2, WalletCards } from 'lucide-react'
import type { ChristmasPlan } from './checkout.ts'
import { GlassActionButton } from './glass/controls.tsx'
import { pln } from './logic.ts'
import { StoreMark } from './StoreMark.tsx'
import './gift-plan.css'

type Props = {
  plan: ChristmasPlan
  onGive: () => void
  edit: () => void
  disabled: boolean
}

function ProductThumbnail({ plan }: { plan: ChristmasPlan }) {
  const [unavailable, setUnavailable] = useState(false)
  return (
    <div className="gift-thumbnail">
      {plan.imageUrl && !unavailable
        ? <img src={plan.imageUrl} alt={serverText(plan.title)} referrerPolicy="no-referrer" decoding="async"
            onError={() => setUnavailable(true)} />
        : <span>{t('Brak zdjęcia', 'No image')}</span>}
    </div>
  )
}

export function GiftPlan({ plan, onGive, edit, disabled }: Props) {
  // Both dates are calendar days, independent of the viewer's time zone.
  const date = new Intl.DateTimeFormat(t('pl-PL', 'en-GB'), { day: 'numeric', month: 'long', timeZone: 'UTC' })
  return (
    <div className="gift-plan">
      <header className="gift-product">
        <ProductThumbnail key={plan.imageUrl} plan={plan} />
        <div>
          <span className="gift-caption"><Gift size={16} aria-hidden="true" /> {t('Dla Oli', 'For Ola')}</span>
          <h2>{serverText(plan.title)}</h2>
          <a href={plan.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
            <StoreMark name={plan.merchant} url={plan.url} />
            {plan.merchant} <Link2 size={17} aria-hidden="true" />
            <span className="sr-only">{t(', zobacz ofertę w nowej karcie', ', view offer in a new tab')}</span>
          </a>
        </div>
      </header>

      <div className="gift-comparison" role="group" aria-label={t('Porównanie cen z dostawą', 'Price comparison including delivery')}>
        <div className="gift-price">
          <h3>{t('Zakup dziś', 'Buy today')}</h3>
          <strong>{pln(plan.dueTodayGrosz)}</strong>
          <dl>
            {plan.shippingGrosz > 0 && <div><dt>{t('Cena', 'Price')}</dt><dd>{pln(plan.priceGrosz)}</dd></div>}
            <div><dt>{t('Dostawa', 'Delivery')}</dt><dd>{pln(plan.shippingGrosz)}</dd></div>
          </dl>
        </div>
        <div className="gift-price gift-later">
          <h3>{t('Z kodem', 'With code')} <span>{t('Symulacja', 'Simulation')}</span></h3>
          <strong>{pln(plan.futureGrosz)}</strong>
          <dl>
            <div><dt>{plan.code} · −{plan.discountPercent}%</dt><dd>−{pln(plan.savingGrosz)}</dd></div>
          </dl>
        </div>
      </div>

      <ol className="gift-dates">
        <li>
          <Gift aria-hidden="true" />
          <div><span>{t('Termin spotkania', 'Meeting date')}</span><time dateTime={plan.giftDate}>{date.format(new Date(plan.giftDate))}</time></div>
        </li>
        <li>
          <CirclePercent aria-hidden="true" />
          <div><span>{t('Początek promocji', 'Sale starts')}</span><time dateTime={plan.promotionDate}>{date.format(new Date(plan.promotionDate))}</time></div>
        </li>
      </ol>

      <div className="gift-advice">
        <WalletCards aria-hidden />
        <strong>{plan.merchant} · {pln(plan.valueGrosz)}</strong>
        <span>{t('Na karcie zostałoby', 'Card balance after purchase')} <b>{pln(plan.remainingGrosz)}</b></span>
      </div>

      <div className="gift-next">
        <button className="plain" type="button" onClick={edit} disabled={disabled}>
          <CornerDownLeft aria-hidden="true" /> {t('Zmień prośbę', 'Edit request')}
        </button>
        <GlassActionButton onClick={onGive} disabled={disabled}>{t('Podaruj kartę Oli', 'Give Ola the card')}</GlassActionButton>
      </div>
    </div>
  )
}
