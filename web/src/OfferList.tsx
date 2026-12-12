import { CircleCheck, Star } from 'lucide-react'
import type { Deal } from '../../shared/shop.ts'
import { pln } from './logic.ts'
import { StoreMark } from './StoreMark.tsx'
import './offer-list.css'

const number = new Intl.NumberFormat('pl-PL')
const date = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'medium', timeZone: 'Europe/Warsaw' })

function Store({ deal }: { deal: Deal }) {
  const identity = <>
    <StoreMark name={deal.merchant} url={deal.url} />
    <span>{deal.merchant}</span>
  </>
  return deal.url ? (
    <a className="offer-list-store" href={deal.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
      {identity}<span className="sr-only">, zobacz ofertę w nowej karcie</span>
    </a>
  ) : <span className="offer-list-store">{identity}</span>
}

function Rating({ deal }: { deal: Deal }) {
  const { rating, merchant } = deal
  if (!rating) return <span className="offer-list-rating">Brak ocen</span>
  return (
    <span className="offer-list-rating" title={'Ocena produktu w sklepie ' + merchant}>
      <Star aria-hidden />
      <span className="sr-only">Ocena produktu w sklepie {merchant} </span>
      <b>{number.format(rating.score)}/5</b>
      <span>({number.format(rating.count)})</span>
    </span>
  )
}

export function OfferList({ deals, pick }: { deals: Deal[]; pick?: Deal }) {
  return (
    <div className="offer-list" role="group" aria-label="Porównanie cen">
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
                  {shipping ? 'Dostawa ' + pln(deal.shippingGrosz) : 'Brak ceny dostawy'}
                </span>
                <span className="offer-list-date">
                  {checked && <time dateTime={deal.checkedAt} title={'Sprawdzono ' + checked}>
                    <span className="sr-only">Sprawdzono </span>{checked}
                  </time>}
                </span>
              </div>
              <span className="offer-list-price">
                {picked && <><CircleCheck aria-hidden /><span className="sr-only">Wybrana oferta </span></>}
                <strong>{pln(deal.totalGrosz)}</strong>
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
