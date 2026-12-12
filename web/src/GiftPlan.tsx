import { useState } from 'react'
import { CirclePercent, CornerDownLeft, Gift, Headphones, Link2, Snowflake } from 'lucide-react'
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

// Both dates are calendar days, independent of the viewer's time zone.
const date = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', timeZone: 'UTC' })

function ProductThumbnail({ plan }: { plan: ChristmasPlan }) {
  const [unavailable, setUnavailable] = useState(false)
  return (
    <div className="gift-thumbnail">
      {plan.imageUrl && !unavailable
        ? <img src={plan.imageUrl} alt={plan.title} referrerPolicy="no-referrer" decoding="async"
            onError={() => setUnavailable(true)} />
        : <><Headphones aria-hidden="true" /><span>Brak zdjęcia</span></>}
    </div>
  )
}

export function GiftPlan({ plan, onGive, edit, disabled }: Props) {
  return (
    <div className="gift-plan">
      <header className="gift-product">
        <ProductThumbnail key={plan.imageUrl} plan={plan} />
        <div>
          <span className="gift-caption"><Snowflake size={16} aria-hidden="true" /> Prezent dla Oli</span>
          <h2>{plan.title}</h2>
          <a href={plan.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
            <StoreMark name={plan.merchant} url={plan.url} />
            {plan.merchant} <Link2 size={17} aria-hidden="true" />
            <span className="sr-only">, zobacz ofertę w nowej karcie</span>
          </a>
        </div>
      </header>

      <div className="gift-comparison" role="group" aria-label="Porównanie cen z dostawą">
        <div className="gift-price">
          <h3>Zakup dziś</h3>
          <strong>{pln(plan.dueTodayGrosz)}</strong>
          <dl>
            <div><dt>Cena</dt><dd>{pln(plan.priceGrosz)}</dd></div>
            <div><dt>Dostawa</dt><dd>{pln(plan.shippingGrosz)}</dd></div>
          </dl>
        </div>
        <div className="gift-price gift-later">
          <h3>Z kodem <span>Symulacja</span></h3>
          <strong>{pln(plan.futureGrosz)}</strong>
          <dl>
            <div><dt>{plan.code}</dt><dd>−{plan.discountPercent}%</dd></div>
            <div><dt>Oszczędność</dt><dd>{pln(plan.savingGrosz)}</dd></div>
          </dl>
        </div>
      </div>

      <ol className="gift-dates">
        <li>
          <Gift aria-hidden="true" />
          <div><span>Spotkanie z Olą</span><time dateTime={plan.giftDate}>{date.format(new Date(plan.giftDate))}</time></div>
        </li>
        <li>
          <CirclePercent aria-hidden="true" />
          <div><span>Kod działa od</span><time dateTime={plan.promotionDate}>{date.format(new Date(plan.promotionDate))}</time></div>
        </li>
      </ol>

      <div className="gift-advice">
        <h3>Kod zadziała dopiero po spotkaniu</h3>
        <p>Wręcz Oli kartę {plan.merchant} o wartości <b>{pln(plan.valueGrosz)}</b> wraz z linkiem do oferty.
          Jeśli kupi słuchawki z kodem, na karcie zostanie <b>{pln(plan.remainingGrosz)}</b>.</p>
      </div>

      <div className="gift-next">
        <button className="plain" type="button" onClick={edit} disabled={disabled}>
          <CornerDownLeft aria-hidden="true" /> Zmień prośbę
        </button>
        <GlassActionButton onClick={onGive} disabled={disabled}>Podaruj kartę Oli</GlassActionButton>
        <p>W kolejnym kroku potwierdzisz przekazanie karty. O zakupie zdecyduje Ola.</p>
      </div>
    </div>
  )
}
