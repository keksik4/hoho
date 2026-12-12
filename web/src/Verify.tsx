import { useState } from 'react'
import { CalendarDays, ChevronDown, MapPin, PencilLine, ScanLine, Star } from 'lucide-react'
import type { Offer, Snapshot } from '../../shared/shop.ts'
import { GlassActionButton } from './glass/controls.tsx'
import { language, serverText, t } from './i18n.ts'
import { offerTranslation } from './offerTranslation.ts'
import { Issue, MarkedText, Outcome } from './ui.tsx'
import type { Operation } from './useOperation.ts'
import './ticket.css'

type Props = {
  offer?: Offer
  snapshot: Snapshot
  operation: Operation
  select: (id: string) => void
  onOriginalChange?: (original: boolean) => void
}

export function Verify({ offer, snapshot, operation, select, onOriginalChange }: Props) {
  const { offers } = snapshot
  const { clear, ask, result, error, phase, refresh } = operation
  const [edited, setEdited] = useState<string>()
  const text = edited ?? offer?.text ?? ''
  // Verify the exact original until an edit. Evidence offsets only match that source.
  const translation = edited === undefined && offer ? offerTranslation(offer, language()) : undefined
  const marked = !translation && !!result?.highlights?.length && text.length <= 230
  function verify() {
    if (!offer || !text.trim() || phase || refresh) return
    ask({ message: 'Sprawdź ofertę', intent: { kind: 'verify', offerId: offer.id, text } })
  }

  return (
    <section className={'task verification' + (result ? ' answered' : '')} aria-labelledby="verify-heading">
      <h2 className="sr-only" id="verify-heading">{t('Sprawdź ofertę biletu', 'Check a ticket offer')}</h2>
      {!offer ? <p role="status">{t('Brak ofert do sprawdzenia.', 'No offers to check.')}</p> : (
        <form className="task ticket-form" onSubmit={e => { e.preventDefault(); verify() }}>
          <div className="ticket-paper">
            <div className="ticket-header">
              <h3 key={offer.id}>
                {offer.id === 'suspect' && text === offer.text && <span>{t('Prezent dla Oli', 'A gift for Ola')} <i>· </i></span>}{offer.event}
              </h3>
              <div className="select ticket-selector">
                <select id="offer" aria-label={t('Oferta', 'Offer')} value={offer.id} onChange={e => {
                  clear()
                  setEdited(undefined)
                  onOriginalChange?.(true)
                  select(e.target.value)
                }}>
                  {offers.map(o => (
                    <option key={o.id} value={o.id}>
                      {o.ticketId} · {o.channel === 'external' ? t('Wiadomość prywatna', 'Private message') : t('Oficjalna kasa', 'Official box office')}
                    </option>
                  ))}
                </select>
                <ChevronDown aria-hidden />
              </div>
            </div>
            <div className="ticket-details">
              <span><CalendarDays aria-hidden />{serverText(offer.day)} · {offer.venue}</span>
              <span><MapPin aria-hidden />{serverText(offer.sector)} · {t('Brama ' + offer.gate, serverText(offer.gate) + ' gate')} · v{offer.version}</span>
            </div>
            <div className="composer ticket-message">
              <label htmlFor="offer-message"><PencilLine aria-hidden /> {t('Treść oferty', 'Offer text')} <small id="sample-only">{t('Tylko fikcyjne dane', 'Fictional details only')}</small></label>
              <textarea id="offer-message" maxLength={2000} aria-label={t('Treść oferty', 'Offer text')} aria-describedby={translation ? 'sample-only translated-offer' : 'sample-only'} value={translation ?? text} onChange={e => {
                clear()
                onOriginalChange?.(e.target.value === offer.text)
                setEdited(e.target.value)
              }} placeholder={t('Wklej lub wpisz wiadomość sprzedawcy', 'Paste or type the seller’s message')} rows={result ? 2 : 3} />
              {marked && result && <MarkedText result={result} text={text} />}
              {translation && <details className="offer-source" key={offer.id + language()}>
                <summary id="translated-offer">{t('Tłumaczenie · Zobacz sprawdzany oryginał', 'Translation · View the original being checked')}</summary>
                <p lang={offer.id === 'suspect' ? 'de' : 'pl'}>{text}</p>
              </details>}
            </div>
            <div className="ticket-stub" aria-hidden="true"><Star /><i /><Star /></div>
          </div>
          {!text.trim() && <p className="hint">{t('Wpisz treść, żeby sprawdzić ofertę.', 'Enter the offer text to check it.')}</p>}
          <GlassActionButton disabled={!text.trim() || refresh} icon={<ScanLine />}
            pending={!!phase} pendingLabel={operation.syncing ? t('Odczytuję stan…', 'Loading…') : t('Porównuję z rejestrem…', 'Checking the registry…')}>
            {t('Sprawdź ofertę', 'Check offer')}
          </GlassActionButton>
        </form>
      )}
      {error && <Issue message={serverText(error)} retry={verify} refresh={refresh} />}
      {result && <div className="ticket-verdict" aria-live="polite">
        <Outcome result={result} text={translation ? undefined : text} inline={marked} />
        {offer && result.decision === 'allow' && snapshot.approvedOfferIds?.includes(offer.id) &&
          <p className="receipt">{t('Zapisano ' + offer.ticketId + ' w zweryfikowanych ofertach. Opłata 0 zł.',
            offer.ticketId + ' saved to verified offers. Fee 0 zł.')}</p>}
      </div>}
    </section>
  )
}
