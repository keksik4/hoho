import { useId } from 'react'
import { BellRing, CalendarClock, Check, LoaderCircle, MapPin, ShieldCheck, Ticket } from 'lucide-react'
import type { Offer } from '../../shared/shop.ts'
import { language, t } from './i18n.ts'
import './ticket-watch.css'

type Props = {
  offer: Offer
  budget: string
  onBudget: (amount: string) => void
  onSubscribe: () => void
  onConfirm: () => void
  takeOver?: () => void
  paused?: boolean
  pending?: boolean
  consent?: boolean
  nextCheckAt?: string
  completed?: boolean
}

function WatchArt({ offer, active }: { offer: Offer; active: boolean }) {
  const id = useId()
  const tag = 'M26 3H348a15 15 0 0 0 30 0H494Q517 3 517 26V268Q517 291 494 291H378a15 15 0 0 0-30 0H26Q3 291 3 268V26Q3 3 26 3Z'
  return <div className="watch-art">
    <svg viewBox="0 0 520 294" aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <clipPath id={id}><path d={tag} /></clipPath>
        <linearGradient id={id + '-green'} x2=".95" y2="1">
          <stop stopColor="#0d6b50"/><stop offset="1" stopColor="#034431"/>
        </linearGradient>
        <linearGradient id={id + '-gold'} x2="1" y2=".2">
          <stop stopColor="#fff1a7"/><stop offset=".48" stopColor="#ffd065"/><stop offset="1" stopColor="#e99625"/>
        </linearGradient>
      </defs>
      <g clipPath={'url(#' + id + ')'}>
        <rect width="520" height="294" fill={'url(#' + id + '-green)'}/>
        <path d="M363 0H520V294H363Z" fill="#ffefc9" />
        <path d="M363 21V273" stroke="#154933" strokeWidth="2.5" strokeDasharray="3 7"/>
        {Array.from({ length: 5 }, (_, i) =>
          <path key={i} d="M-20 240C111 325 229 214 365 256" transform={'translate(0 ' + i * 8 + ')'}
            stroke="#fbdb8d" strokeWidth="1.5" opacity=".6" />)}
        <g fill="#fae2aa">
          <path d="M297 42L300 33L303 42L312 45L303 48L300 57L297 48L288 45Z"/>
          <path d="M328 70L330 64L332 70L338 72L332 74L330 80L328 74L322 72Z" opacity=".8"/>
          <g className="watch-note">
            <ellipse cx="288" cy="256" rx="8" ry="5.5" transform="rotate(-16 288 256)"/>
            <ellipse cx="312" cy="250" rx="8" ry="5.5" transform="rotate(-16 312 250)"/>
            <path d="M292 256V225L320 218V250H316V227L296 232V256Z"/>
          </g>
        </g>
      </g>
      <path d={tag} stroke="#143f30" strokeWidth="4"/>
      <g stroke="#975611" strokeWidth="3.5">
        <g className="watch-bell">
          <circle cx="440" cy="107" r="7" strokeWidth="5"/>
          <path d="M414 135C414 98 466 98 466 135Q466 150 477 157Q483 167 473 168H407Q397 167 403 157Q414 150 414 135Z"
            fill={'url(#' + id + '-gold)'}/>
          <path d="M424 137Q424 122 436 119" stroke="#fff9d8" strokeWidth="5"/>
          <path d="M410 157H470" stroke="#ba7216"/>
          <path className="watch-clapper" d="M430 169A10 10 0 0 0 450 169Z" fill="#f3a133"/>
        </g>
        <path className="watch-ripple" d="M400 130Q400 115 412 106M480 130Q480 115 468 106"/>
      </g>
      <g fill="#c3841b" className="watch-stars">
        <path d="M394 73L397 64L400 73L409 76L400 79L397 88L394 79L385 76Z"/>
        <path d="M472 48L474 42L476 48L482 50L476 52L474 58L472 52L466 50Z"/>
        <circle cx="474" cy="86" r="3"/>
        <circle cx="436" cy="65" r="2.5"/>
      </g>
      <g className="watch-seal" transform="translate(440 224)">
        {active ? <>
          <circle r="20" fill="#075941"/>
          <path d="M-9 0L-3 6L10 -7" stroke="white" strokeWidth="4" className="watch-tick" pathLength="1"/>
        </> : <path d="M-18 0H18M-9 7H9" stroke="#b37c33" strokeWidth="3" />}
      </g>
    </svg>
    <div className="watch-print">
      <span><Ticket aria-hidden />{t('Ceny biletów', 'Ticket prices')}</span>
      <strong>{offer.event}</strong>
      <span><MapPin aria-hidden />{offer.venue}</span>
    </div>
  </div>
}

function checkTime(value?: string) {
  if (!value || !Number.isFinite(Date.parse(value))) return
  return new Intl.DateTimeFormat(language() === 'pl' ? 'pl-PL' : 'en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw',
  }).format(new Date(value))
}

export function TicketWatch({
  offer, budget, onBudget, onSubscribe, onConfirm, takeOver, paused = false, pending = false, consent = false, nextCheckAt, completed = false,
}: Props) {
  const valid = offer.id === 'suspect' && offer.ticketId === 'SF-204' &&
    /^[1-9]\d{0,5}$/.test(budget) && Number(budget) <= 100_000
  const ready = valid && !pending && !paused
  const next = checkTime(nextCheckAt)
  const saved = completed && valid && !!next
  const incomplete = (completed && !saved) || (consent && !valid)
  return <section className="ticket-watch" aria-labelledby="watch-title" data-active={saved}
    data-show={saved ? 'completed' : undefined}
    onPointerDownCapture={e => { if (e.isTrusted && (e.target as Element).closest('input,button')) takeOver?.() }}
    onKeyDownCapture={e => { if (e.isTrusted && e.key !== 'Tab' && !e.altKey) takeOver?.() }}>
    <WatchArt offer={offer} active={saved} />
    <div className="watch-content" key={saved ? 'saved' : consent ? 'consent' : 'setup'}>
      {incomplete ? <h1 id="watch-title" role="alert">{t('Brak potwierdzenia warunków', 'Terms could not be verified')}</h1>
        : saved || consent ? <>
        {saved && <div className="watch-success" aria-hidden="true"><Check /></div>}
        <h1 id="watch-title" aria-live="polite">{saved ? t('Monitorowanie włączone', 'Monitoring is on')
          : t('Potwierdź ustawienia', 'Review your settings')}</h1>
        <dl className="watch-settings">
          <div><dt>{t('Maksymalna cena biletu', 'Maximum ticket price')}</dt><dd>{budget} zł</dd></div>
          <div><dt>{t('Sprawdzanie ofert', 'Checking offers')}</dt><dd>{t('Codziennie', 'Daily')}</dd></div>
          {next && <div><dt>{t('Następne sprawdzenie', 'Next check')}</dt>
            <dd><time dateTime={nextCheckAt}>{next}</time></dd></div>}
        </dl>
        {!saved && <button type="button" className="show-cta" data-show="authorize"
          disabled={!ready} aria-busy={pending} onClick={() => { if (ready) onConfirm() }}>
          {pending ? <><LoaderCircle className="spinner" aria-hidden />{t('Zapisuję…', 'Saving…')}</>
            : <><Check aria-hidden />{t('Potwierdź monitorowanie', 'Confirm monitoring')}</>}
        </button>}
      </> : <>
        <h1 id="watch-title">{t('Śledzić ceny biletów?', 'Track ticket prices?')}</h1>
        <p className="watch-frequency"><CalendarClock aria-hidden />{t('Codzienne sprawdzanie ofert', 'Daily checks for new offers')}</p>
        <form className="watch-form" aria-busy={pending} onSubmit={event => {
          event.preventDefault()
          if (ready) onSubscribe()
        }}>
          <label htmlFor="watch-budget">{t('Maksymalna cena biletu', 'Maximum ticket price')}</label>
          <div className="watch-amount">
            <input id="watch-budget" data-show="budget" type="text" inputMode="numeric" autoComplete="off" maxLength={6}
              value={budget} placeholder="200" readOnly={pending || paused} aria-describedby="watch-currency"
              onChange={event => { if (/^\d{0,6}$/.test(event.target.value)) onBudget(event.target.value) }} />
            <span id="watch-currency">zł</span>
          </div>
          {budget && !valid && <small role="alert">{t('Wpisz kwotę od 1 do 100 000 zł.', 'Enter 1 to 100,000 zł.')}</small>}
          {/* A browser-generated submit event is trusted even after a scripted click.
              GuidedShow intentionally blocks those events during the presentation. */}
          <button type="button" className="show-cta" data-show="subscribe" disabled={!ready}
            onClick={() => { if (ready) onSubscribe() }}>
            {pending ? <><LoaderCircle className="spinner" aria-hidden />{t('Sprawdzam…', 'Checking…')}</>
              : <><BellRing aria-hidden />{t('Włącz monitorowanie', 'Start monitoring')}</>}
          </button>
        </form>
      </>}
      <p className="watch-safe"><ShieldCheck aria-hidden />{t('Bez zakupu i płatności', 'No purchase or payment')}</p>
    </div>
  </section>
}
