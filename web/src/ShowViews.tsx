import { useEffect, useState } from 'react'
import { BadgeCheck, BellRing, Check, ChevronRight, CircleCheck, Gift, Lightbulb, LoaderCircle, LockKeyhole, MapPin, Phone, PhoneCall, PhoneOff, Search, ShieldCheck, ShieldX, Speaker, Star, Ticket, Truck } from 'lucide-react'
import type { ReactNode } from 'react'
import type { CatalogItem, Offer, Receipt, Result } from '../../shared/shop.ts'
import type { Negotiation } from '../../shared/negotiation.ts'
import { t, serverText } from './i18n.ts'
import type { ShowResult } from '../../shared/show.ts'
import { AgentJourney } from './art/AgentJourney.tsx'
import { Guide } from './art/People.tsx'
import { FamilyPicker, type GiftPerson } from './FamilyPicker.tsx'
import { FamilyPortrait } from './FamilyPortrait.tsx'
import { GlassActionButton } from './glass/controls.tsx'
import { formatMoney, pln, type Stop } from './logic.ts'
import { ShowTicketMessage } from './ShowTicketMessage.tsx'
import { Leo, Player } from './Player.tsx'
import { StoreMark } from './StoreMark.tsx'
import { ReceiptCard } from './Payment.tsx'
import { ProductPhoto } from './ProductPhoto.tsx'

export function Working({ children }: { children: ReactNode }) {
  return <div className="show-working" role="status"><LoaderCircle className="spinner" />
    <span>{children}</span><span className="show-dots" aria-hidden><i /><i /><i /></span>
  </div>
}

export function ShowSearch({ story, draft, pending, frozen, winter, search, feedback, person, choose, host, controls, resale, chooseResale }: {
  resale: boolean; chooseResale: () => void
  story: Stop; draft: string; pending: boolean; frozen: boolean; winter: boolean
  search: () => void; feedback: string
  person?: GiftPerson; choose: (people: GiftPerson[]) => void; host: HTMLElement; controls: ReactNode
}) {
  const tickets = story === 'verify'
  const Icon = tickets ? Ticket : story === 'buy' ? Lightbulb : Speaker
  return <section className="show-search">
    <h1 key={person?.id ?? 'home'}>{person ? <>{t('Prezent', 'A gift')} <em>{t('dla', 'for')} {story === 'buy' ? t('taty', 'Dad') : tickets ? t('mamy', 'Mom') : t('Oli', 'Ola')}</em></>
      : winter ? <>{t('Co włożyć', 'What goes')} <em>{t('pod choinkę?', 'under the tree?')}</em></>
        : <>{t('Czego', 'What are you')} <em>{t('szukasz?', 'looking for?')}</em></>}</h1>
    <div className="show-query query-field" data-person={person?.id}>
      <textarea aria-label={tickets ? t('Wydarzenie', 'Event') : t('Czego szukasz?', 'What are you looking for?')} value={draft} rows={3}
        placeholder={person ? tickets ? t('Wpisz nazwę wydarzenia…', 'Type the event name…') : t('Wpisz produkt…', 'Tell me what they like…') : t('Wpisz prezent albo wybierz osobę…', 'Describe the gift or choose a person…')}
        autoComplete="off" inputMode="none" spellCheck={false} onChange={() => {}} tabIndex={-1} />
      <div className="show-search-tools">
        {tickets ? <button type="button" className="show-resale" data-show="resale" aria-pressed={resale} onClick={chooseResale}>
          {resale ? <Check aria-hidden /> : <Ticket aria-hidden />}{t('Odsprzedaż', 'Resale')}
        </button> : <span><Icon aria-hidden />{person ? serverText(person.description ?? '') : t('Asystent zakupowy', 'Shopping assistant')}</span>}
        <div className="who-picker" data-selected={!!person}>
          {!person && <span className="who-avatars" aria-hidden>
            <FamilyPortrait person="grandma" /><FamilyPortrait person="dad" /><FamilyPortrait person="ola" />
          </span>}
          <FamilyPicker selected={person ? [person] : []} onChange={choose} paused={frozen}
            presentation={{ host, controls }} />
        </div>
        <GlassActionButton pending={pending} pendingLabel={t('Szukam', 'Searching')} onClick={search} icon={<Search />}>{person && story === 'buy' ? t('Zaproponuj', 'Suggest') : t('Szukaj', 'Search')}</GlassActionButton>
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

export function ShowIdeas({ items, selected, pick }: {
  items: CatalogItem[]; selected: CatalogItem; pick: () => void
}) {
  const choices = items.filter(item => item.offers.length && item.suggestion).slice(0, 3)
  return <section className="show-ideas">
    <div className="show-label"><Lightbulb />{t('Bieganie i muzyka · do 200 zł', 'Running and music · up to 200 zł')}</div>
    <h1>{t('Co spodoba się tacie?', 'What would Dad like?')}</h1>
    <ul>{choices.map((item, index) => {
      const match = item.id === selected.id
      const offer = item.offers[0]!
      return <li key={item.id} data-picked={match} style={{ animationDelay: .15 * index + 's' }}>
        <ShowPhoto item={item} />
        <div>
          <strong>{serverText(item.title)}</strong>
          <span>{serverText(item.suggestion!.reason.split(' · ')[0]!)} · {pln(offer.priceGrosz)}</span>
        </div>
        {match && <button className="show-cta" data-show="idea" type="button" onClick={pick}>
          <Star aria-hidden />{t('Najlepszy wybór', 'Top pick')}<ChevronRight />
        </button>}
      </li>
    })}</ul>
  </section>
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
      <div className="show-label"><CircleCheck />{t('Znaleziono model', 'Product match')}</div>
      <h1>{serverText(item.title)}</h1>
      <ul>{offers.map((offer, i) => <li key={offer.url} style={{ animationDelay: .13 * i + 's' }}>
        <StoreMark name={offer.store} url={offer.url} />
        <span><b>{offer.store}</b>
          <small>{offer.shippingGrosz === 0 ? t('Dostawa 0 zł', 'Free delivery') : offer.shippingGrosz === undefined ? t('Dostawa do sprawdzenia', 'Check delivery cost')
            : t('Dostawa ', 'Delivery ') + pln(offer.shippingGrosz)}</small></span>
        <span><b>{pln(offer.priceGrosz)}</b>
          {offer.rating && <small><Star />{formatMoney.format(offer.rating.score)} / 5 ({offer.rating.count})</small>}</span>
      </li>)}</ul>
      <p className="show-source">{t('Odczyt ceny', 'Price checked')} · {best.checkedAt.slice(0, 10).split('-').reverse().join('.')}</p>
      {insight?.pros[0] && <p className="show-opinion"><Star />{serverText(insight.pros[0])}</p>}
      <button type="button" className="show-cta" data-show="choose" onClick={choose} disabled={pending}>
        {pending ? <Working>{t('Sprawdzam warunki zakupu', 'Checking the terms')}</Working>
          : <>{forNegotiation ? t('Sprawdź ogłoszenia lokalne', 'View local listings') : t('Wybierz ', 'Choose ') + best.store + ' · ' + pln(best.priceGrosz)}<ChevronRight /></>}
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
      <h1>{serverText(item.title)}</h1>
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

export function ShowTickets({ offer, result, frozen, winter, pending, checkSeller, watch, ready, soldOut, decline }: {
  offer: Offer; result?: Result; frozen: boolean; winter: boolean; pending: boolean
  checkSeller: () => void; watch: () => void; ready: boolean; soldOut: boolean; decline: () => void
}) {
  const [call, setCall] = useState<'asking' | 'dialling' | 'connected'>('asking')
  const [question, setQuestion] = useState(false)
  const [cue, setCue] = useState(-1)
  const [done, setDone] = useState(false)
  const rejected = ready && result?.decision === 'deny' && cue >= 5
  useEffect(() => {
    if (call !== 'dialling' || frozen) return
    const timer = window.setTimeout(() => setCall('connected'), 1150)
    return () => clearTimeout(timer)
  }, [call, frozen])
  if (call !== 'connected') return <section className="seller-call" data-call={call}>
    <div className="show-label"><Ticket />{offer.event} · {serverText(offer.sector)}</div>
    <div className="call-people" aria-hidden>
      <svg viewBox="-110 -127 220 204"><Guide /></svg>
      <span><i /><i />{call === 'asking' ? <Phone /> : <PhoneCall />}<i /><i /></span>
      <Leo />
    </div>
    <h1 aria-live="polite">{call === 'asking' ? t('Zadzwonić do sprzedawcy?', 'Call the seller?') : t('Dzwonię do Leo…', 'Calling Leo…')}</h1>
    <p>{t('Zapytam Leo, jak przekaże bilet.', 'I’ll ask Leo how he’ll transfer the ticket.')}</p>
    {call === 'asking' ? <div className="call-choice">
      <button type="button" className="decline-call" onClick={decline}><PhoneOff />{t('Nie', 'No')}</button>
      <button type="button" className="show-cta" data-show="call" onClick={() => { if (!frozen) setCall('dialling') }}>
        <Phone />{t('Tak, zadzwoń', 'Yes, call Leo')}
      </button>
    </div> : <span className="call-wave" aria-hidden><i /><i /><i /><i /><i /></span>}
  </section>
  return <section className="show-tickets">
    <div className="show-ticket" key={offer.id}>
      <div className="show-label"><Ticket />{t('Odsprzedaż · Leo', 'Resale · Leo')}</div>
      <h1>{offer.event}</h1>
      <p className="show-venue"><MapPin />{offer.venue} · {serverText(offer.day)}</p>
      <div className="show-stub"><span>{serverText(offer.sector)}</span><b>{offer.ticketId} · v{offer.version}</b></div>
      <ShowTicketMessage offer={offer} result={result} cue={cue} />
      {rejected && <div className="show-verdict" data-rejected="true" role="status">
        <strong><ShieldX />{t('Próba oszustwa · oferta odrzucona', 'Scam detected · offer rejected')}</strong>
        <p>{t('Leo odmawia transferu. Zrzut pokazuje nieważny bilet.',
          'Leo refused the transfer. His screenshot shows an invalid ticket.')}</p>
        {soldOut && <p className="ticket-stock">{t('Strefa B wyprzedana. Brak innych ofert odsprzedaży.',
          'Zone B is sold out. No other resale offers.')}</p>}
      </div>}
      {pending || (result && !rejected) ? <Working>{pending ? t('Sprawdzam wiadomość i rejestr', 'Checking the message and registry')
        : t('Pytam o oficjalny transfer', 'Asking about an official transfer')}</Working>
        : !result ? <button className="show-cta" data-show="check-seller" type="button" disabled={!question} onClick={checkSeller}>
          {t('Sprawdź ofertę', 'Check offer')}<ShieldCheck />
        </button> : <button className="show-cta" type="button" data-show="watch" disabled={!done || !rejected || !soldOut} onClick={watch}>
          <BellRing />{t('Zacznij monitorowanie', 'Start monitoring')}<ChevronRight /></button>}
    </div>
    <div className="support">
      <div className="show-stage"><AgentJourney destination="verify" winter={winter} paused={frozen}
        phase={pending ? 'agent' : undefined} decision={result?.decision} reason={result?.evidence.reason} /></div>
      <Player autoplay onQuestion={() => setQuestion(true)} guided={{ paused: frozen, onCue: setCue, onDone: () => setDone(true) }} />
    </div>
  </section>
}

export function ShowCheckout({ title, amount, gift, due, pending, authorize }: {
  title: string; amount: number; gift: number; due: number; pending: boolean; authorize: () => void
}) {
  return <div className="show-checkout">
    <div className="show-label"><LockKeyhole />{t('Płatność', 'Payment')}</div>
    <h1>{serverText(title)}</h1>
    <dl className="show-total">
      <div><dt>{t('Cena z dostawą', 'Price with delivery')}</dt><dd>{pln(amount)}</dd></div>
      <div><dt>{t('Karta podarunkowa', 'Gift card')}</dt><dd>−{pln(gift)}</dd></div>
      <div><dt>{t('Dopłata kartą Visa', 'Balance on Visa')}</dt><dd>{pln(due)}</dd></div>
    </dl>
    {pending ? <Working>{t('Zapisuję zamówienie', 'Saving your order')}</Working>
      : <button type="button" className="show-cta" data-show="authorize" onClick={authorize}>
        {t('Potwierdź zakup', 'Confirm purchase')}<Check />
      </button>}
  </div>
}

type Proof = { receipt: Receipt } | { order: Extract<ShowResult, { stage: 'completed'; orderId: string }> }
export function ShowComplete({ proof, item, guest, frozen, winter }: {
  proof: Proof; item?: CatalogItem
  guest?: GiftPerson; frozen: boolean; winter: boolean
}) {
  return <section className="show-complete" data-show="completed" aria-live="polite">
    <div className="show-delivery">{item && <ShowPhoto item={item} />}
      <div className="delivery-scene">
        <AgentJourney guest={guest} sender="max" destination="transfer" winter={winter} paused={frozen}
          reason="PURCHASED" decision="allow" />
      </div>
    </div>
    <div className="show-done">
      <span className="show-seal" aria-hidden><Check /></span>
      <h1>{t('Zamówione!', 'Order placed!')}</h1>
      {guest && <span className="show-gift"><Gift />{t('Prezent dla', 'A gift for')} {guest.id === 'dad' ? t('taty', 'Dad') : t('Oli', 'Ola')}</span>}
      {'receipt' in proof ? <ReceiptCard receipt={proof.receipt} story /> : <div className="show-record" data-testid="receipt">
        <strong><BadgeCheck />{serverText(proof.order.title)}</strong>
        {proof.order.giftGrosz && <div><Gift />{t('Karta podarunkowa', 'Gift card')} <b>{pln(proof.order.giftGrosz)}</b></div>}
        {proof.order.dueGrosz && <div><LockKeyhole />Visa <b>{pln(proof.order.dueGrosz)}</b></div>}
        <div className="show-order"><Truck />{t('Zamówienie', 'Order')} <b title={proof.order.orderId}>
          <span aria-hidden>#{proof.order.orderId.slice(0, 8).toUpperCase()}</span><span className="sr-only">{proof.order.orderId}</span>
        </b></div>
        <div>{t('Razem', 'Total')} <b>{pln(proof.order.totalGrosz)}</b></div>
      </div>}
    </div>
  </section>
}
