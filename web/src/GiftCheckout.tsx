import { useId } from 'react'
import { ArrowRight, Check, ChevronRight } from 'lucide-react'
import type { Negotiation } from '../../shared/negotiation.ts'
import type { Item, Snapshot } from '../../shared/shop.ts'
import { serverText, t } from './i18n.ts'
import { pln } from './logic.ts'
import './gift-checkout.css'

type Props = {
  snapshot: Snapshot
  risk: NonNullable<Negotiation['risk']>
  title?: string
  applied: boolean
  disabled?: boolean
  onApply: () => void
  onVisa: () => void
}

function Ribbon() {
  const id = useId()
  const gold = 'url(#' + id + '-gold)'
  const loop = 'url(#' + id + '-loop)'
  return <svg className="gc-ribbon" viewBox="0 0 320 190" aria-hidden focusable="false">
    <defs>
      <linearGradient id={id + '-gold'}>
        <stop stopColor="#cc810b" /><stop offset=".09" stopColor="#ffdc4f" />
        <stop offset=".4" stopColor="#ffed87" /><stop offset=".82" stopColor="#ffc52c" />
        <stop offset=".95" stopColor="#ffe65b" /><stop offset="1" stopColor="#cb7806" />
      </linearGradient>
      <linearGradient id={id + '-loop'} x1="0" x2=".28" y1="0" y2="1">
        <stop stopColor="#fff7a4" /><stop offset=".33" stopColor="#ffcc25" />
        <stop offset=".58" stopColor="#ffea6e" /><stop offset=".88" stopColor="#ce7b00" />
        <stop offset="1" stopColor="#9b4c00" />
      </linearGradient>
    </defs>
    <g className="gc-stars" fill="#ffdb4f">
      {[[170, 47, 5], [209, 157, 3], [290, 109, 4], [138, 139, 4], [65, 66, 2], [191, 102, 3]].map(([x, y, size]) =>
        <path key={x} transform={`translate(${x} ${y}) scale(${size})`} d="M0-1.6Q.18-.12 1.3 0Q.18.12 0 1.6Q-.18.12-1.3 0Q-.18-.12 0-1.6" />)}
    </g>
    <path d="M225 0H268V190H225Z" opacity=".24" />
    <path d="M227 0H263V190H227Z" fill={gold} />
    <path d="M230 0V190M260 0V190" stroke="#fffeda" strokeOpacity=".47" />
    <g className="gc-bow">
      <path d="M244 62Q219 81 198 65Q209 96 186 124L209 115L221 132Q216 88 250 65Z" fill={loop} />
      <path d="M244 61Q261 83 283 70Q274 113 302 133L277 128L270 147Q275 95 241 65Z" fill={loop} />
      <path d="M246 61C213 4 185 19 186 36C185 69 196 85 246 65Z" fill={loop} />
      <path d="M246 59C272 11 297 15 303 38C310 70 284 76 245 65Z" fill={loop} />
      <path d="M239 61Q197 32 191 49Q187 72 239 65M254 60Q297 25 300 44Q299 61 254 65" fill="#a24e09" />
      <path d="M240 62Q200 46 193 59Q203 69 240 65M253 61Q277 53 294 55Q278 64 253 64" fill={gold} />
      <rect x="234" y="48" width="23" height="27" rx="8" fill={gold} transform="rotate(-6 246 61)" />
    </g>
  </svg>
}

function MerchantCard({ card }: { card: Item }) {
  return <div className="gc-art" data-gift={card.id} data-version={card.version}>
    <div className="gc-card">
      <Ribbon />
      <span className="gc-mark" aria-hidden>media<span> expert</span></span>
      <strong>{pln(card.valueGrosz)}</strong>
      <span className="gc-number">{t('Karta podarunkowa', 'Gift card')} · {card.id}</span>
      <span className="gc-shine" aria-hidden />
    </div>
    <span className="gc-accepted" aria-hidden><Check /></span>
  </div>
}

// This view only previews a card in the current wallet. Selecting Visa opens
// a separate review. The server validates the final terms and records consent.
export function GiftCheckout({ snapshot, risk, title, applied, disabled, onApply, onVisa }: Props) {
  const heading = useId()
  const card = snapshot.wallet.items.find(item => item.kind === 'gift' && item.id === 'G200')
  if (!card || card.merchant !== risk.merchant || card.merchant !== 'Media Expert' ||
    card.valueGrosz !== 20_000 || !Number.isSafeInteger(risk.priceGrosz) || risk.priceGrosz <= card.valueGrosz) {
    return <p role="alert">{t('Karta lub oferta się zmieniła. Sprawdź szczegóły ponownie.', 'The card or offer changed. Review the details again.')}</p>
  }
  const value = pln(card.valueGrosz)
  const due = pln(risk.priceGrosz - card.valueGrosz)
  return <section className="gift-checkout" aria-labelledby={heading} data-applied={applied}>
    <h1 id={heading} aria-live="polite">
      {applied ? t('Karta podarunkowa wybrana', 'Gift card applied') :
        <><span>{t('Masz kartę podarunkową', 'We found a gift card')}</span>{' '}
          <span>{t('na', 'for')} <strong>{value}</strong></span></>}
    </h1>
    <div className="gc-layout">
      <MerchantCard card={card} />
      <div className="gc-bill">
        <div className="gc-product">{title && <strong>{serverText(title)}</strong>}<span>{card.merchant}</span></div>
        <dl>
          <div><dt>{t('Cena z dostawą', 'Price with delivery')}</dt><dd>{pln(risk.priceGrosz)}</dd></div>
          <div className="gc-credit"><dt>{t('Karta', 'Gift card')} {card.id}</dt><dd>−{value}</dd></div>
          <div className="gc-due"><dt>{applied ? t('Do dopłaty', 'Balance due') : t('Po użyciu karty', 'With this card')}</dt><dd>{due}</dd></div>
        </dl>
        {applied ?
          <button key="visa" type="button" className="show-visa" data-show="visa" disabled={disabled} onClick={onVisa}>
            <img src="/payment/visa.svg" alt="" width="50" height="32" />
            {t('Wybierz Visa', 'Choose Visa')}<ChevronRight aria-hidden />
          </button> :
          <button key="apply" type="button" className="show-cta" data-show="apply-gift" disabled={disabled} onClick={onApply}>
            {t('Zastosuj kartę', 'Apply gift card')}<ArrowRight aria-hidden />
          </button>}
      </div>
    </div>
  </section>
}
