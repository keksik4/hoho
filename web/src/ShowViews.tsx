import { useState } from 'react'
import { BadgeCheck, Check, ChevronRight, CircleCheck, Gift, Headphones, LoaderCircle, LockKeyhole, MapPin, Search, ShieldCheck, ShieldX, Speaker, Star, Ticket, Truck } from 'lucide-react'
import type { ReactNode } from 'react'
import type { CatalogItem, Offer, Receipt, Result } from '../../shared/shop.ts'
import type { Negotiation } from '../../shared/negotiation.ts'
import { t } from './i18n.ts'
import type { ShowResult } from '../../shared/show.ts'
import { AgentJourney } from './art/AgentJourney.tsx'
import { FamilyPicker, type GiftPerson } from './FamilyPicker.tsx'
import { FamilyPortrait } from './FamilyPortrait.tsx'
import { GlassActionButton } from './glass/controls.tsx'
import { formatMoney, pln, type Stop } from './logic.ts'
import { ShowTicketMessage } from './ShowTicketMessage.tsx'
import { Player } from './Player.tsx'
import { StoreMark } from './StoreMark.tsx'
import { ReceiptCard } from './Payment.tsx'
import { ProductPhoto } from './ProductPhoto.tsx'

export function Working({ children }: { children: ReactNode }) {
  return <div className="show-working" role="status"><LoaderCircle className="spinner" />
    <span>{children}</span><span className="show-dots" aria-hidden><i /><i /><i /></span>
  </div>
}

export function ShowSearch({ story, draft, pending, frozen, winter, search, feedback, person, choose, host, controls }: {
  story: Stop; draft: string; pending: boolean; frozen: boolean; winter: boolean
  search: () => void; feedback: string
  person?: GiftPerson; choose: (people: GiftPerson[]) => void; host: HTMLElement; controls: ReactNode
}) {
  const tickets = story === 'verify'
  const Icon = tickets ? Ticket : story === 'buy' ? Headphones : Speaker
  return <section className="show-search">
    <h1 key={person?.id ?? 'home'}>{person ? <>Prezent <em>dla {story === 'buy' ? 'taty' : tickets ? 'mamy' : 'Oli'}</em></>
      : winter ? <>Co włożyć <em>pod choinkę?</em></> : <>Czego <em>szukasz?</em></>}</h1>
    <div className="show-query query-field" data-person={person?.id}>
      <textarea aria-label={tickets ? 'Wydarzenie' : 'Czego szukasz?'} value={draft} rows={3}
        placeholder={person ? tickets ? 'Wpisz nazwę wydarzenia…' : 'Wpisz produkt…' : 'Wpisz prezent albo wybierz osobę…'}
        autoComplete="off" inputMode="none" spellCheck={false} onChange={() => {}} tabIndex={-1} />
      <div className="show-search-tools">
        <span><Icon aria-hidden />{person ? person.description : tickets ? 'Bilety' : 'Asystent zakupowy'}</span>
        <div className="who-picker" data-selected={!!person}>
          {!person && <span className="who-avatars" aria-hidden>
            <FamilyPortrait person="grandma" /><FamilyPortrait person="dad" /><FamilyPortrait person="ola" />
          </span>}
          <FamilyPicker selected={person ? [person] : []} onChange={choose} paused={frozen}
            presentation={{ host, controls }} />
        </div>
        <GlassActionButton pending={pending} pendingLabel="Szukam" onClick={search} icon={<Search />}>Szukaj</GlassActionButton>
      </div>
    </div>
    <div className="show-trace">{pending && <Working>{feedback}</Working>}</div>
    <div className="show-street">
      <AgentJourney destination={!person ? 'idle' : tickets ? 'verify' : 'buy'} product={story === 'buy' ? 'headphones' : 'speaker'}
        guest={person && !pending ? person : undefined} sender="max" paused={frozen} winter={winter}
        phase={pending ? 'agent' : undefined} venueSearch={tickets} />
    </div>
  </section>
}

export function ShowPhoto({ item }: { item: CatalogItem }) {
  return <ProductPhoto product={{ id: item.id, title: item.title, deals: [] }} item={item} />
}

export function ShowListing({ item, choose, pending, forNegotiation }: {
  item: CatalogItem; choose: () => void; pending: boolean; forNegotiation: boolean
}) {
  const best = item.offers[0]!
  const insight = best.rating?.insights
  const offers = item.offers.slice(0, 3)
  return <section className="show-product show-listing">
    <ShowPhoto item={item} />
    <div className="show-offers">
      <div className="show-label"><CircleCheck />Znaleziono model</div>
      <h1>{item.title}</h1>
      <ul>{offers.map((offer, i) => <li key={offer.url} style={{ animationDelay: .13 * i + 's' }}>
        <StoreMark name={offer.store} url={offer.url} />
        <span><b>{offer.store}</b>
          <small>{offer.shippingGrosz === 0 ? 'Dostawa 0 zł' : offer.shippingGrosz === undefined ? 'Dostawa do sprawdzenia'
            : 'Dostawa ' + pln(offer.shippingGrosz)}</small></span>
        <span><b>{pln(offer.priceGrosz)}</b>
          {offer.rating && <small><Star />{formatMoney.format(offer.rating.score)} / 5 ({offer.rating.count})</small>}</span>
      </li>)}</ul>
      <p className="show-source">Odczyt ceny · {best.checkedAt.slice(0, 10).split('-').reverse().join('.')}</p>
      {insight?.pros[0] && <p className="show-opinion"><Star />{insight.pros[0]}</p>}
      <button type="button" className="show-cta" data-show="choose" onClick={choose} disabled={pending}>
        {pending ? <Working>Sprawdzam warunki zakupu</Working>
          : <>{forNegotiation ? 'Sprawdź ogłoszenia lokalne' : 'Wybierz ofertę'}<ChevronRight /></>}
      </button>
    </div>
  </section>
}

export function ShowReplacement({ item, risk, limit, choose }: {
  item: CatalogItem; risk: NonNullable<Negotiation['risk']>; limit: number; choose: () => void
}) {
  return <section className="show-product show-replacement">
    <ShowPhoto item={item} />
    <div className="show-checkout">
      <div className="show-label"><ShieldX />{t('Dopłata poza OLX zablokowana', 'Off-platform fee blocked')}</div>
      <h1>{item.title}</h1>
      <dl className="show-total">
        <div><dt>{t('Używany · OLX', 'Used · OLX')}
          <small>{pln(risk.totalGrosz - risk.extraGrosz)} + {pln(risk.extraGrosz)} {t('dopłaty', 'extra')}</small></dt>
          <dd><strong><s>{pln(risk.totalGrosz)}</s></strong></dd></div>
        <div><dt><a href={risk.url} target="_blank" rel="noopener noreferrer"><StoreMark name={risk.merchant} url={risk.url} />{risk.merchant}</a>
          <small>{t('Nowy · bezpłatna dostawa', 'New · free delivery')}</small></dt>
          <dd>{pln(risk.priceGrosz)}</dd></div>
        <div><dt>{t('Nowy jest tańszy o', 'Save on a new one')}</dt>
          <dd>{pln(risk.totalGrosz - risk.priceGrosz)}</dd></div>
      </dl>
      <p className="show-source">{t('Limit ', 'The ')}{pln(limit)}{t(' dotyczył używanego. Nowy zakup wymaga osobnej zgody.',
        ' limit was for a used speaker. Buying new requires separate approval.')}</p>
      <button type="button" className="show-cta" data-show="replacement" onClick={choose}>
        {t('Wybierz nowy za ', 'Choose new for ')}{pln(risk.priceGrosz)}<ChevronRight />
      </button>
    </div>
  </section>
}

export function ShowTickets({ offer, result, frozen, winter, pending, checkSeller, official, reserve, ready }: {
  offer: Offer; result?: Result; frozen: boolean; winter: boolean; pending: boolean
  checkSeller: () => void; official: () => void; reserve: () => void; ready: boolean
}) {
  const [question, setQuestion] = useState(false)
  const [cue, setCue] = useState(-1)
  const [done, setDone] = useState(false)
  const suspect = offer.id === 'suspect'
  const rejected = result?.decision === 'deny'
  return <section className="show-tickets">
    <div className="show-ticket" key={offer.id}>
      <div className="show-label"><Ticket />{suspect ? 'Wiadomość prywatna · Leo' : 'Oficjalna kasa'}</div>
      <h1>{offer.event}</h1>
      <p className="show-venue"><MapPin />{offer.venue} · {offer.day}</p>
      <div className="show-stub"><span>{offer.sector}</span><b>{offer.ticketId} · v{offer.version}</b></div>
      <ShowTicketMessage offer={offer} result={result} cue={cue} />
      {result && <div className="show-verdict" data-rejected={rejected} role="status">
        <strong>{rejected ? <><ShieldX />Oferta odrzucona</> : <><ShieldCheck />Sprawdzono w rejestrze</>}</strong>
        <p>{result.explanation}</p>
      </div>}
      {pending ? <Working>{result ? 'Przygotowuję rezerwację' : 'Sprawdzam wiadomość i rejestr'}</Working>
        : suspect ? !result ? <button className="show-cta" data-show="check-seller" type="button" disabled={!question} onClick={checkSeller}>
          Sprawdź ofertę<ShieldCheck />
        </button> : <button className="show-cta" type="button" data-show="official"
          disabled={!done || !ready} onClick={official}>Sprawdź u organizatora<ChevronRight /></button>
        : <button className="show-cta" type="button" data-show="reserve" disabled={!ready} onClick={reserve}>
          Zarezerwuj za {pln(offer.priceGrosz)}<ChevronRight /></button>}
    </div>
    <div className="support">
      <div className="show-stage"><AgentJourney destination="verify" winter={winter} paused={frozen}
        phase={pending ? 'agent' : undefined} decision={result?.decision} reason={result?.evidence.reason} /></div>
      {suspect && <Player autoplay onQuestion={() => setQuestion(true)} guided={{ paused: frozen, onCue: setCue, onDone: () => setDone(true) }} />}
    </div>
  </section>
}

export function ShowCheckout({ title, amount, ticket, summary, pending, authorize, selectVisa }: {
  title: string; amount: number; ticket?: Offer; summary: boolean; pending: boolean; authorize: () => void; selectVisa: () => void
}) {
  return <div className="show-checkout">
    <div className="show-label"><LockKeyhole />{ticket ? 'Rezerwacja testowa' : 'Płatność testowa'}</div>
    <h1>{title}</h1>
    <dl className="show-total">
      {ticket ? <>
        <div><dt>Wstęp</dt><dd>{ticket.ticketId} · {ticket.gate}</dd></div>
        <div><dt>Data</dt><dd>{ticket.day}</dd></div>
      </> : <div><dt>Cena z dostawą</dt><dd>{pln(amount)}</dd></div>}
      {summary && !ticket && <div><dt>Metoda</dt><dd>Visa</dd></div>}
      <div><dt>Razem</dt><dd>{pln(amount)}</dd></div>
    </dl>
    {pending ? <Working>{summary ? 'Zapisuję zamówienie' : 'Sprawdzam cenę w sklepie'}</Working>
      : !summary ? <button type="button" className="show-visa" data-show="visa" onClick={selectVisa}>
        <img src="/payment/visa.svg" alt="" width="50" height="32" />Visa<ChevronRight />
      </button> : <button type="button" className="show-cta" data-show="authorize" onClick={authorize}>
        {ticket ? 'Potwierdź rezerwację' : 'Potwierdź zakup'}<Check />
      </button>}
  </div>
}

type Proof = { receipt: Receipt } | { order: Extract<ShowResult, { stage: 'completed' }> }
export function ShowComplete({ proof, ticket, item, exit, guest, frozen, winter }: {
  proof: Proof; ticket?: Offer; item?: CatalogItem; exit: () => void
  guest?: GiftPerson; frozen: boolean; winter: boolean
}) {
  const Icon = ticket ? Ticket : 'receipt' in proof ? Gift : Truck
  return <section className="show-complete" data-show="completed" aria-live="polite">
    <div className="show-delivery">{item && <ShowPhoto item={item} />}
      <div className="delivery-scene">
        <AgentJourney guest={guest} sender="max" destination="transfer" winter={winter} paused={frozen}
          reason="PURCHASED" decision="allow" />
      </div>
    </div>
    <div className="show-done">
      <span className="show-seal" aria-hidden><Check /></span>
      <h1>{ticket ? 'Wejściówka zarezerwowana' : 'Zamówione!'}</h1>
      {guest && <span className="show-gift"><Gift />Prezent dla {guest.id === 'dad' ? 'taty' : guest.id === 'ola' ? 'Oli' : 'mamy'}</span>}
      {'receipt' in proof ? <ReceiptCard receipt={proof.receipt} /> : <div className="show-record" data-testid="receipt">
        <strong><BadgeCheck />{proof.order.title}</strong>
        <div><Icon />{ticket ? ticket.day + ' · ' + ticket.ticketId : 'Visa · Media Expert'}</div>
        <div className="show-order">{ticket ? 'Rezerwacja' : 'Zamówienie'} <b title={proof.order.orderId}>
          <span aria-hidden>#{(proof.order.orderId ?? proof.order.watchId).slice(0, 8).toUpperCase()}</span><span className="sr-only">{proof.order.orderId ?? proof.order.watchId}</span>
        </b></div>
        <div>Razem <b>{pln(proof.order.totalGrosz)}</b></div>
        <small>{ticket ? 'Symulacja · bez prawa wstępu' : 'Płatność testowa'}</small>
      </div>}
      <button className="plain show-exit" type="button" onClick={exit}>Zakończ pokaz</button>
    </div>
  </section>
}
