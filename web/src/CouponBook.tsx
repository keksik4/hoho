import type { KeyboardEvent } from 'react'
import { TicketPercent, WalletCards } from 'lucide-react'
import { campaigns as couponCampaigns } from '../../shared/coupons.ts'
import { t } from './i18n.ts'
import { pln } from './logic.ts'
import './coupon-book.css'

export function WalletTabs({ coupons, select }: { coupons: boolean; select: (show: boolean) => void }) {
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.metaKey || event.ctrlKey) return
    const { key } = event
    if (key !== 'Home' && key !== 'End' && key !== 'ArrowLeft' && key !== 'ArrowRight') return
    event.preventDefault()
    const next = key === 'Home' ? false : key === 'End' ? true : !coupons
    select(next)
    event.currentTarget.querySelector<HTMLButtonElement>(next ? '#wp-codes-tab' : '#wp-cards-tab')?.focus()
  }

  return <div className="wp-tabs" role="tablist" aria-label={t('Karty i kody', 'Cards and codes')}
    onKeyDown={navigate} data-coupons={coupons}>
    <button id="wp-cards-tab" type="button" role="tab" aria-selected={!coupons} aria-controls="wp-cards-page"
      tabIndex={coupons ? -1 : 0} onClick={() => select(false)}>
      <WalletCards aria-hidden />{t('Karty podarunkowe', 'Gift cards')}
    </button>
    <button id="wp-codes-tab" type="button" role="tab" aria-selected={coupons} aria-controls="wp-codes-page"
      tabIndex={coupons ? 0 : -1} onClick={() => select(true)}>
      <TicketPercent aria-hidden />{t('Kody rabatowe', 'Discount codes')}<span>{couponCampaigns.length}</span>
    </button>
  </div>
}

export function CouponBook() {
  const names = {
    backpack: t('Plecaki', 'Backpacks'),
    desk: t('Biurka', 'Desks'),
    skates: t('Rolki', 'Inline skates'),
    toaster: t('Tostery', 'Toasters'),
    tv: t('Telewizory', 'TVs'),
  }
  return <section className="wp-offers" aria-labelledby="wp-offers-title">
    <p><strong id="wp-offers-title">{t('Promocje sHoHop', 'sHoHop offers')}</strong> · {t(
      'Automatycznie dla nowych produktów spełniających warunki. Tylko w sHoHop.',
      'Applied automatically on eligible new products. Only in sHoHop.',
    )}</p>
    <ul>
      {couponCampaigns.map(rule =>
        <li key={rule.code}>
          <div className="wp-off">
            <strong>−{rule.percent}%</strong>
            <span>{t('maks.', 'max.')} {pln(rule.cap)}</span>
          </div>
          <div className="wp-terms">
            <b>{rule.store}</b>
            <span>{names[rule.category]} · {t('od', 'from')} {pln(rule.min)}</span>
            <code>{rule.code}</code>
          </div>
        </li>)}
    </ul>
  </section>
}
