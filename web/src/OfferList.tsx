import { t } from './i18n.ts'
import { CircleCheck, Star } from 'lucide-react'
import type { Deal } from '../../shared/shop.ts'
import { pln } from './logic.ts'
import { StoreMark } from './StoreMark.tsx'
import './offer-list.css'

function Store({ deal }: { deal: Deal }) {
  const identity = <>
    <StoreMark name={deal.merchant} url={deal.url} />
    <span>{deal.merchant}</span>
  </>
  return deal.url ? (
    <a className="offer-list-store" href={deal.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
      {identity}<span className="sr-only">{t(', zobacz ofertę w nowej karcie', ', view offer in a new tab')}</span>
    </a>
  ) : <span className="offer-list-store">{identity}</span>
}

function Rating({ deal }: { deal: Deal }) {
  const { rating, merchant } = deal
  const title = t('Ocena produktu w sklepie ', 'Product rating at ') + merchant
  const number = new Intl.NumberFormat(t('pl-PL', 'en-GB'))
  if (!rating) return <span className="offer-list-rating">{t('Brak ocen', 'No ratings')}</span>
  return (
    <span className="offer-list-rating" title={title}>
      <Star aria-hidden />
      <span className="sr-only">{title} </span>
      <b>{number.format(rating.score)}/5</b>
      <span>({number.format(rating.count)})</span>
    </span>
  )
}

export function OfferList({ deals, pick }: { deals: Deal[]; pick?: Deal }) {
  const date = new Intl.DateTimeFormat(t('pl-PL', 'en-GB'), { dateStyle: 'medium', timeZone: 'Europe/Warsaw' })
  return (
    <div className="offer-list" role="group" aria-label={t('Porównanie cen', 'Price comparison')}>
      <div className="offer-list-grid">
        {deals.toSorted((a, b) => Number(b.dealId === pick?.dealId) - Number(a.dealId === pick?.dealId)).map(deal => {
          const picked = deal.dealId === pick?.dealId
          const checked = deal.checkedAt && date.format(new Date(deal.checkedAt))
          const shipping = deal.fulfilment === 'shipping' || (deal.fulfilment === undefined && deal.shippingGrosz > 0)
          return (
            <div className="offer-list-row" key={deal.dealId} data-picked={picked}>
              <Store deal={deal} />
              <div className="offer-list-details">
                <Rating deal={deal} />
                <span className="offer-list-delivery">
                  {shipping ? t('Dostawa ', 'Delivery ') + pln(deal.shippingGrosz) : t('Brak ceny dostawy', 'Delivery unknown')}
                </span>
                <span className="offer-list-date">
                  {checked && <time dateTime={deal.checkedAt} title={t('Sprawdzono ', 'Checked ') + checked}>
                    <span className="sr-only">{t('Sprawdzono ', 'Checked ')}</span>{checked}
                  </time>}
                </span>
              </div>
              <span className="offer-list-price">
                {picked && <><CircleCheck aria-hidden /><span className="sr-only">{t('Wybrana oferta ', 'Selected offer ')}</span></>}
                <strong>{pln(deal.totalGrosz)}</strong>
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
