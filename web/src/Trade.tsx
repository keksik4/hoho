import { serverText, t } from './i18n.ts'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Backpack, BookOpen, ChevronDown, CornerDownLeft, Headphones, LampDesk, ListFilter, LockKeyhole, Minus, Package, Plus, Search, Speaker, X } from 'lucide-react'
import { GiftGuide, type Guide } from './GiftGuide.tsx'
import type { Item, Offer, Product, RequestBody, Snapshot } from '../../shared/shop.ts'
import { GlassActionButton } from './glass/controls.tsx'
import { budget, duration, names, pln } from './logic.ts'
import type { Account, Mode, Stop } from './logic.ts'
import { flyTicket } from './motion.ts'
import { Busy, Issue, Modal, Outcome } from './ui.tsx'
import type { Operation } from './useOperation.ts'
import type { Preferences } from './preferences.ts'
import { shortcuts, suggestion as placeholder } from './preferences.ts'
import { familyName } from './familyLabels.ts'
import { FamilyPicker, type GiftPerson } from './FamilyPicker.tsx'
import { FamilyPortrait } from './FamilyPortrait.tsx'
import { christmasRequest, giftPrompt, purchasePrompt } from './presentation.ts'
import { catalogPurchase, holidaySearch } from './catalogChoice.ts'
import { giftRequests, mentionsRecipient, walletCatalog } from './giftSearch.ts'
import { rememberProduct } from './giftHistory.ts'
import { GiftDashboard } from './GiftDashboard.tsx'
import { Consent } from './Consent.tsx'
import { CatalogResults } from './CatalogResults.tsx'
import { References } from './References.tsx'
import { giftStore } from './checkout.ts'
import { GiftPlan } from './GiftPlan.tsx'
import { ReceiptCard } from './Payment.tsx'
import { Verify } from './Verify.tsx'
import { RecipientPicker } from './RecipientPicker.tsx'
import type { Recipient } from '../../shared/recipients.ts'


type Props = {
  guide?: Guide
  selected: GiftPerson[]
  setSelected: (people: GiftPerson[]) => void
  paused: boolean
  preferences: Preferences
  draft: string
  draftEnglish?: string
  preview: () => void
  presenting: boolean
  onDraft: (value: string, english?: string) => void
  step: Mode
  guided: boolean
  snapshot: Snapshot
  operation: Operation
  product?: Product
  gift?: Item
  offer?: Offer
  setProductId: (id: string) => void
  setItemId: (id: string) => void
  setOfferId: (id: string) => void
  onOriginalChange: (unchanged: boolean) => void
  switchTo: (user: Account) => void
  navigate: (next?: Stop, mode?: Mode) => void
}

function Budget({ value, change, perPerson = false }: { value: string; perPerson?: boolean; change: (amount: string) => void }) {
  const valid = budget(value)
  const amount = (valid || 0) / 100
  const adjust = (delta: number) => change(String(Math.round(Math.min(100000, Math.max(.01, amount + delta)) * 100) / 100).replace('.', ','))
  const progress = Math.min(1, amount / 600)
  return (
    <div className="budget">
      <div className="row">
        <label htmlFor="budget">{perPerson ? t('Limit na osobę', 'Budget per person') : t('Twój limit', 'Your budget')}</label>
        <div className="digits">
          <button type="button" className="adjust" aria-label={t('Zmniejsz limit o 50 zł', 'Reduce budget by 50 zł')} onClick={() => adjust(-50)}><Minus /></button>
          <div className="amount">
            <input id="budget" aria-label={perPerson ? t('Limit na osobę w zł', 'Budget per person in zł') : t('Limit w zł', 'Budget in zł')} value={value} inputMode="decimal" maxLength={9}
              onChange={event => change(event.target.value)} aria-invalid={!valid} size={Math.max(3, value.length)} />
            <span>zł</span>
          </div>
          <button type="button" className="adjust" aria-label={t('Zwiększ limit o 50 zł', 'Increase budget by 50 zł')} onClick={() => adjust(50)}><Plus /></button>
        </div>
      </div>
      <input type="range" min="0" max="600" step="5" aria-label={t('Suwak limitu', 'Adjust budget')} aria-valuetext={pln(valid || 0)}
        className="meter" style={{ backgroundSize: (progress * 100) + '% 100%' }}
        value={Math.round(progress * 600)} onChange={event => change(String(Math.max(1, Number(event.target.value))))} />
      {!valid && <p className="hint" role="alert">{t('Podaj kwotę od 0,01 do 100 000 zł.', 'Enter an amount between 0.01 and 100,000 zł.')}</p>}
    </div>
  )
}


const devices: Record<string, typeof Package> = {
  headphones: Headphones, speaker: Speaker, reader: BookOpen, backpack: Backpack, lamp: LampDesk,
}
function Catalog({ products, pick }: { products: Product[]; pick: (product: Product) => void }) {
  const shortNames: Record<string, string> = {
    headphones: t('Słuchawki', 'Headphones'), speaker: t('Głośnik', 'Speaker'), reader: t('Czytnik', 'E-reader'), backpack: t('Plecak', 'Backpack'), lamp: t('Lampka', 'Lamp'),
  }
  return (
    <div className="catalog" role="group" aria-label={t('Produkty do wyboru', 'Product shortcuts')}>
      {products.map(p => {
        const Device = devices[p.id] ?? Package
        const title = serverText(p.title)
        return (
        <button type="button" className="catalog-item" key={p.id} onClick={() => pick(p)}
          aria-label={(shortNames[p.id] ?? title) + t(' · Wstaw do prośby · ', ' · Add to request · ') + title}>
          <Device aria-hidden />
          <span>{shortNames[p.id] ?? title}</span>
        </button>
        )
      })}
    </div>
  )
}

export function Trade(props: Props) {
  const { step, snapshot, operation, product, gift, offer, setProductId, setItemId, setOfferId, guided, navigate, switchTo } = props
  const { wallet } = snapshot
  const { phase, result, error, refresh, ask, clear } = operation
  const [used, setUsed] = useState(props.preferences.includeUsed)
  useEffect(() => setUsed(props.preferences.includeUsed), [props.preferences])
  const [filters, setFilters] = useState(false)
  const [stores, setStores] = useState<string[]>([])
  const [available, setAvailable] = useState<string[]>(() => snapshot.catalogStores ?? [])
  const [amount, setAmount] = useState('400')
  const { selected, setSelected } = props
  const [personalLimit, setPersonalLimit] = useState('200')
  const [giftProduct, setGiftProduct] = useState<string>()
  const giftField = useRef<HTMLInputElement>(null)
  const [days, setDays] = useState('')
  const [edited, setEdited] = useState<string>()
  const [editingGift, setEditingGift] = useState(false)
  const origin = useRef<HTMLDivElement>(null)
  const from = useRef<DOMRect | null>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const [recipient, setRecipient] = useState<Recipient>(wallet.user === 'max' ? 'ola' : 'max')
  const confirmedTarget = useRef<Recipient | undefined>(undefined)
  const limit = budget(amount)
  const holidayShow = props.presenting && step === 'transfer' && wallet.user === 'max'
  const suggestion = step === 'buy' ? purchasePrompt(product?.title ?? 'produkt', amount, days)
    : step === 'transfer' && gift ? giftPrompt(gift.id, gift.valueGrosz, recipient) : ''
  const visibleSuggestion = step === 'transfer' && gift
    ? t(suggestion, 'Send my ' + pln(gift.valueGrosz) + ' gift card ' + gift.id + ' to @' + recipient + '.')
    : step === 'buy' && product ? t(suggestion, 'Find ' + serverText(product.title) + ' for up to ' + amount + ' zł including delivery' +
      (days ? ' within ' + duration(Number(days)) : '') + '.') : suggestion
  const originalGift = holidayShow && operation.submitted?.intent.kind === 'assist' &&
    operation.submitted.intent.occasion === 'christmas' && operation.submitted.message === christmasRequest
  const plan = originalGift ? result?.giftPlan : undefined
  const message = step === 'assist' ? props.draft : edited ?? suggestion
  // Only intact shortcuts have a translated display value. Editing submits the user's exact text.
  const visibleMessage = step === 'assist' && props.draftEnglish ? t(message, props.draftEnglish) : message
  const verified = step === 'verify'
  const done = result?.decision === 'allow' && ['PURCHASED', 'TRANSFERRED'].includes(result.evidence.reason)
  const purchased = result?.evidence.reason === 'PURCHASED'
  const target = result?.proposal?.intent.kind === 'transfer' ? result.proposal.intent.recipient : undefined
  useEffect(() => {
    if (target && target !== 'leo') confirmedTarget.current = target
    else if (!done) confirmedTarget.current = undefined
  }, [target, done])
  const receivedBy = confirmedTarget.current ?? (operation.submitted?.intent.kind === 'transfer' ? operation.submitted.intent.recipient : undefined)
  const own = step === 'assist'
  const buy = step === 'buy'
  const personal = own && selected.length > 0
  const requested = (giftProduct ?? props.draft).trim()
  const byProduct = personal && !!requested
  const named = byProduct && mentionsRecipient(requested, selected)
  const inspiration = personal ? giftRequests(selected, budget(personalLimit), requested || undefined) : undefined
  const { family } = operation
  const invalid = (personal ? !inspiration : !message.trim()) || refresh || (buy && (!product || !limit)) ||
    (step === 'transfer' && !editingGift && (!gift || recipient === wallet.user))
  const stats = snapshot.catalogStats
  const listing = (own || (guided && buy) || (holidayShow && operation.submitted?.intent.kind === 'assist')) ? result?.catalog : undefined
  const risky = result?.decision === 'deny' && result.evidence.reason !== 'CANCELLED'

  useEffect(() => {
    const wallet = document.querySelector<HTMLElement>('.wallet') ?? document.querySelector<HTMLElement>('.cards-shortcut')
    if (result?.proposal && origin.current && wallet) {
      from.current = (result.proposal.intent.kind === 'buy' ? origin.current : wallet).getBoundingClientRect()
    }
    if (done && from.current && wallet) {
      const target = purchased ? wallet : document.querySelector('.profile-pick') ?? wallet
      flyTicket(from.current, target.getBoundingClientRect())
      from.current = null
    }
  }, [result, done, purchased])

  useEffect(() => {
    const sources = result?.catalog?.sources
    if (sources) setAvailable(previous => [...new Set([...previous, ...sources.map(source => source.store)])])
  }, [result?.catalog])

  function change(text?: string, english?: string) {
    clear()
    if (own) props.onDraft(text ?? '', english)
    setEdited(text)
  }

  function changePeople(people: GiftPerson[], ideas = false) {
    if (ideas && people.length) setGiftProduct('')
    else if (!people.length || !personal) setGiftProduct(undefined)
    setSelected(people)
    clear()
    // Leave the previous product draft intact for the return to a regular search.
    props.onDraft(props.draft, props.draftEnglish)
  }

  function editRequest() {
    if (holidayShow && (plan || operation.submitted?.intent.kind === 'assist')) {
      setEditingGift(true)
      setEdited(operation.submitted?.message ?? '')
    }
    clear()
    requestAnimationFrame(() => {
      if (byProduct) giftField.current?.focus()
      else if (personal) document.querySelector<HTMLInputElement>('#budget')?.focus()
      else composer.current?.focus()
    })
  }

  function prepare(id: string, title: string, limitGrosz: number, maxDeliveryDays?: number) {
    ask(catalogPurchase(id, title, limitGrosz, maxDeliveryDays))
  }

  function submit() {
    if (phase) return
    if (invalid) {
      if (own && !personal && !message.trim()) {
        composer.current?.focus()
        composer.current?.setCustomValidity(t('Wpisz produkt lub wybierz osobę.', 'Enter a product or choose a person.'))
        composer.current?.reportValidity()
      }
      return
    }
    let body: RequestBody
    if (personal && inspiration) {
      if (byProduct || inspiration.length > 1) {
        family.start(inspiration)
        if (byProduct) rememberProduct(wallet.user, selected.map(person => person.id), requested)
        return
      }
      body = inspiration[0]!
    } else if (holidayShow && editingGift) {
      body = holidaySearch(message)
    } else if (buy && product && limit) {
      body = { message, intent: { kind: 'buy', productId: product.id, limitGrosz: limit,
        ...(days ? { maxDeliveryDays: Number(days) } : {}) } }
    } else if (step === 'transfer' && gift) {
      body = { message, intent: { kind: 'transfer', itemId: gift.id, recipient } }
    } else if (own) {
      props.onDraft(message, props.draftEnglish)
      body = { message, intent: { kind: 'assist', ...(used ? { includeUsed: true } : {}), ...(stores.length ? { stores } : {}) } }
    } else return
    ask(body)
  }

  const giftSearch = holidayShow && (editingGift || operation.submitted?.intent.kind === 'assist')
  const fieldLabel = own || giftSearch ? t('Czego szukasz?', 'What are you looking for?') : buy ? t('Prośba o zakup', 'Purchase request') : t('Prośba o przekazanie', 'Transfer request')
  const action = personal && !byProduct ? t('Podsuń pomysły', 'Get gift ideas') : own || editingGift ? t('Szukaj', 'Search') : buy ? t('Sprawdź cenę', 'Check price') : t('Przygotuj przekazanie', 'Review transfer')
  const loading = operation.syncing ? t('Odczytuję stan…', 'Checking account…') : own ? t('Analizuję prośbę…', 'Reading your request…') : buy ? t('Porównuję ceny…', 'Comparing prices…') : t('Sprawdzam dostęp…', 'Checking access…')
  const choose = (p: Product) => {
    setProductId(p.id)
    if (p.id === 'backpack') {
      change('Plecak do 200 zł', 'Backpack under 200 PLN')
      composer.current?.focus()
      return
    }
    if (p.id === 'headphones') {
      clear()
      props.preview()
      return
    }
    const ceiling = String(Math.max(400, Math.ceil(p.totalGrosz / 10000) * 100))
    change(purchasePrompt(p.title, ceiling), 'Find ' + p.title + ' for up to ' + ceiling + ' zł including delivery.')
    composer.current?.focus()
  }

  const guide = own && props.guide?.active ? props.guide : undefined
  const guideStep = phase || error || refresh || named ? undefined
    : result?.proposal?.intent.kind === 'buy' ? 'payment'
    : result?.catalog?.items.length ? 'compare'
    : result ? undefined : personal ? byProduct ? 'search' : 'product' : message.trim() ? 'search' : 'person'
  useEffect(() => {
    if (guide && purchased) guide.close()
  }, [guide, purchased])
  return (
    <div className="trade" ref={origin}>
      {guide && guideStep && <GiftGuide step={guideStep} close={guide.close} fill={() => {
        clear()
        setGiftProduct(t('Plecak', 'Backpack'))
      }} />}
      {personal && family.active ? (
        <GiftDashboard people={selected} operation={operation} cards={wallet.items} edit={editRequest} prepare={prepare} />
      ) : result?.proposal ? (
        <Consent key={result.proposal.id} snapshot={snapshot} operation={operation} proposal={result.proposal} guided={guided} />
      ) : family.slots.length && (phase || error) ? (
        <div className="task">
          {error ? <Issue message={serverText(error)} retry={() => operation.submitted && ask(operation.submitted)} refresh={refresh} />
            : <Busy>{t('Sprawdzam cenę wybranego prezentu…', 'Checking the price of your gift…')}</Busy>}
          {!phase && !refresh && <button className="plain" type="button" onClick={family.back}><CornerDownLeft /> {t('Wróć do pomysłów', 'Back to ideas')}</button>}
        </div>
      ) : purchased && result?.receipt ? (
        <section className="task success purchase-complete" aria-live="polite" aria-label={t('Zakup potwierdzony', 'Purchase confirmed')}
          data-testid="decision" data-decision={result.decision} data-reason={result.evidence.reason}>
          <h2>{t('Zakup potwierdzony', 'Purchase confirmed')}</h2>
          <div data-testid={'item-' + result.receipt.orderId}>
            <ReceiptCard receipt={result.receipt} />
          </div>
          <button type="button" className="small" onClick={() => family.slots.length ? family.back() : navigate()}>
            <Search aria-hidden /> {t('Szukaj kolejnego prezentu', 'Find another gift')}
          </button>
        </section>
      ) : done ? (
        <div className="task success" aria-live="polite">
          <Outcome result={result} />
          <div className="actions">
            <button type="button" className="plain" onClick={() => { setSelected([]); change() }}>{t('Nowa prośba', 'New request')}</button>
            {(receivedBy === 'ola' || receivedBy === 'max') && <button type="button" className="small" onClick={() => switchTo(receivedBy)}>
              {receivedBy === 'ola' ? t('Sprawdź portfel Oli', 'View Ola’s cards') : t('Sprawdź portfel Maxa', 'View Max’s cards')} <ArrowRight />
            </button>}
          </div>
        </div>
      ) : plan && result && !verified && result.decision === 'review' && operation.submitted?.intent.kind === 'assist' ? (
        <section className="task gift-results" data-testid="decision" data-decision={result.decision} data-reason={result.evidence.reason}>
          <GiftPlan plan={plan} disabled={!!phase || refresh || wallet.user !== 'max'
            || !wallet.items.some(item => item.id === plan.itemId && item.kind === 'gift' && item.merchant === plan.merchant && item.valueGrosz === plan.valueGrosz)}
            edit={editRequest} onGive={() => {
              setItemId(plan.itemId)
              setEditingGift(false)
              ask({ message: 'Podaruj Oli kartę ' + plan.merchant + ' z propozycją ' + plan.title + '.',
                intent: { kind: 'transfer', itemId: plan.itemId, recipient: plan.recipient, giftProductId: plan.productId } })
            }} />
        </section>
      ) : result?.references?.length && !listing?.items.length && operation.submitted?.intent.kind === 'assist' ? (
        <section className="task references" data-testid="decision" data-decision={result.decision} data-reason={result.evidence.reason}>
          <References items={result.references} edit={editRequest} />
        </section>
      ) : listing && result ? (
        <section className="task results" data-testid="decision" data-decision={result.decision} data-reason={result.evidence.reason}>
          <div className="row results-heading">
            <h2>{listing.total ? personal ? t('Pomysły na prezenty', 'Gift ideas') : t('Znalezione oferty', 'Offers found') : t('Brak pasujących ofert', 'No matching offers')}</h2>
            <button type="button" className="plain" onClick={editRequest}><CornerDownLeft /> {t('Zmień prośbę', 'Edit request')}</button>
          </div>
          {originalGift && !plan && <p className="signal">{t('Nie udało się potwierdzić karty i terminu promocji dla tego prezentu. Możesz zmienić prośbę.', 'Couldn’t confirm the gift card or promotion dates. Try editing your request.')}</p>}
          <CatalogResults catalog={walletCatalog(listing, wallet.items)} onFocusItem={operation.focusListing} explanation={result.explanation}
            people={personal ? selected.map(familyName) : undefined} disabled={!!phase || refresh} prepare={prepare} />
        </section>
      ) : !verified && result ? (
        <div className="task resolution" aria-live="polite">
          <Outcome result={result} text={operation.submitted?.message} />
          <div className="actions">
            <button className="plain" type="button" onClick={family.slots.length ? family.back : editRequest}>
              <CornerDownLeft /> {family.slots.length ? t('Wróć do pomysłów', 'Back to ideas') : t('Zmień prośbę', 'Edit request')}
            </button>
            {!own && risky && <button className="small" type="button" disabled={!!phase || refresh} onClick={() => {
              if (operation.submitted) ask(operation.submitted)
            }}>{action}</button>}
          </div>
        </div>
      ) : verified ? (
        <Verify offer={offer} snapshot={snapshot} operation={operation} select={setOfferId} onOriginalChange={props.onOriginalChange} />
      ) : (
        <form className={'task entry' + (own ? ' prompt' : '')} onSubmit={event => { event.preventDefault(); submit() }}>
          {!own && (
            <div className="task-title">
              <h2>{buy ? t('Wybierz produkt', 'Choose a product') : giftSearch ? message === christmasRequest ? t('Prezent dla Oli', 'A gift for Ola') : t('Szukaj prezentu', 'Find a gift') : t('Wskaż odbiorcę karty', 'Choose who gets the card')}</h2>
            </div>
          )}
          {step === 'transfer' && wallet.user === 'ola' && (
            <button className="small back-max" type="button" onClick={() => switchTo('max')}>{t('Wróć do Maxa', 'Back to Max')} <ArrowRight /></button>
          )}
          {step === 'transfer' && !giftSearch && !wallet.items.some(item => item.kind === 'gift') ? (
            <p className="empty" role="status">{t('Nie masz kart do przekazania. Możesz zmienić konto.', 'You have no gift cards to send. Try switching accounts.')}</p>
          ) : (
            <>
              {buy && <>
                <div className="pair">
                  <label>{t('Produkt', 'Product')}
                    <span className="select">
                      <select aria-label={t('Produkt', 'Product')} value={product?.id} onChange={event => { change(); setProductId(event.target.value) }}>
                        {snapshot.products.map(p => <option value={p.id} key={p.id}>{serverText(p.title)}</option>)}
                      </select>
                      <ChevronDown />
                    </span>
                  </label>
                  <label>{t('Dostawa w ciągu', 'Delivery within')}
                    <span className="select">
                      <select aria-label={t('Dostawa w ciągu', 'Delivery within')} value={days} onChange={e => { change(); setDays(e.target.value) }}>
                        <option value="">{t('Bez limitu', 'No deadline')}</option>
                        {Array.from({ length: 30 }, (_, i) => <option value={i+1} key={i}>{duration(i+1)}</option>)}
                      </select>
                      <ChevronDown />
                    </span>
                  </label>
                </div>
                <Budget value={amount} change={value => { change(); setAmount(value) }} />
              </>}
              {step === 'transfer' && !giftSearch && !gift && <p className="hint" role="status">{t('Wybrana karta jest niedostępna. Wskaż kartę ponownie.', 'This card is unavailable. Select another card.')}</p>}
              {step === 'transfer' && !editingGift && operation.submitted?.intent.kind !== 'assist' && (
                <div className={guided ? 'pair' : 'pair gift-recipient-row'}>
                  <label>{t('Karta', 'Card')}
                    <span className="select">
                      <select aria-label={t('Karta', 'Card')} value={gift?.id ?? ''} onChange={e => { change(); setItemId(e.target.value) }}>
                        {!gift && <option value="" disabled>{t('Wybierz kartę', 'Choose a card')}</option>}
                        {wallet.items.filter(t => t.kind === 'gift').map(t => (
                          <option value={t.id} key={t.id}>{giftStore(t) ? giftStore(t) + ' · ' : ''}{t.id} · {pln(t.valueGrosz)} · v{t.version}</option>
                        ))}
                      </select>
                      <ChevronDown />
                    </span>
                  </label>
                  {guided ? <label>{t('Odbiorca', 'Recipient')}
                    <span className="select">
                      <select aria-label={t('Odbiorca', 'Recipient')} value={recipient} onChange={() => change()}>
                        <option value={recipient}>{names[recipient]}</option>
                      </select>
                      <ChevronDown />
                    </span>
                  </label> : <RecipientPicker sender={wallet.user} recipient={recipient} disabled={!!phase || refresh}
                    onChoose={next => { if (next !== recipient && next !== wallet.user) { change(); setRecipient(next) } }} />}
                </div>
              )}
              <div className={own ? 'query-field' : 'task-field'} data-personal={personal}>
              {personal ? <div className="people-limit">
                <div className="chosen-people" aria-label={t('Wybrane osoby', 'Selected people')}>
                  {selected.map(person => <button key={person.id} type="button" className="chosen-person"
                    aria-label={t('Usuń z wyboru ', 'Remove ') + familyName(person)} disabled={!!phase}
                    onClick={() => changePeople(selected.filter(item => item.id !== person.id))}>
                    <span className="person-photo"><FamilyPortrait person={person.person} /></span>
                    <span>{familyName(person)}</span><X aria-hidden />
                  </button>)}
                </div>
                <div className="gift-product-field">
                  <label htmlFor="gift-product">{t('Produkt (opcjonalnie)', 'Product (optional)')}</label>
                  <input id="gift-product" ref={giftField} value={giftProduct ?? visibleMessage.trim()} maxLength={2000}
                    autoComplete="off" disabled={!!phase} aria-invalid={named}
                    aria-describedby={named ? 'gift-product-hint' : undefined}
                    placeholder={t('Np. plecak albo zostaw puste', 'Try a backpack or leave blank')}
                    onChange={event => { clear(); setGiftProduct(event.target.value) }} />
                  {named && <p className="hint" role="alert" id="gift-product-hint">
                    {t('Wpisz sam produkt, bez imienia wybranej osoby.', 'Enter just the product, without the recipient’s name.')}
                  </p>}
                </div>
                <Budget value={personalLimit} perPerson change={value => { clear(); setPersonalLimit(value) }} />
              </div> : <label className="composer">
                {!own && <span>{fieldLabel}</span>}
                <textarea ref={composer} rows={2} maxLength={2000} aria-label={fieldLabel}
                  placeholder={own ? placeholder(props.preferences, wallet.user) : t('Napisz własną prośbę', 'Write your request')}
                  value={!own && edited === undefined && !giftSearch ? visibleSuggestion : visibleMessage} onChange={event => { event.target.setCustomValidity(''); change(event.target.value) }}
                  onKeyDown={event => {
                    if ((event.ctrlKey || event.metaKey || (own && !event.shiftKey))
                      && event.key === 'Enter' && !event.repeat && !event.nativeEvent.isComposing) {
                      event.preventDefault()
                      submit()
                    }
                  }} />
              </label>}
              {own && <div className="who-line">
                {personal ? byProduct ? <button type="button" className="plain gift-mode" disabled={!!phase} onClick={() => {
                  clear(); setGiftProduct('')
                }}>
                  <CornerDownLeft aria-hidden />{t('Wróć do pomysłów', 'Back to ideas')}
                </button> : <span className="private">{t('Bez produktu dobiorę prezent', 'Leave blank for gift ideas')}</span> : <div className="search-options">
                  {stats && <button type="button" className="filter-button" aria-label={t('Filtry ofert', 'Offer filters')} aria-haspopup="dialog"
                    data-filtered={used || !!stores.length} onClick={() => setFilters(true)}>
                    <ListFilter />{t('Filtry', 'Filters')}{used || !!stores.length ? ' · ' + (Number(used) + stores.length) : ''}
                  </button>}
                  {!stats && <span className="private"><LockKeyhole />{t('Zakup wymaga zgody', 'You confirm every purchase')}</span>}
                </div>}
                <div className="who-picker" data-selected={personal}>
                  {!personal && <span className="who-avatars" aria-hidden="true">
                    {(['grandma', 'dad', 'ola'] as const).map(person => <span key={person}><FamilyPortrait person={person} /></span>)}
                  </span>}
                  <FamilyPicker selected={selected} onChange={changePeople} touring={!!guide}
                    onSuggest={people => changePeople(people, true)} disabled={!!phase}
                    owner={wallet.user} paused={props.paused} />
                </div>
              </div>}
              <div className="request-actions">
                <GlassActionButton pending={!!phase} pendingLabel={loading} disabled={own && !personal ? refresh : invalid}
                  icon={buy || own ? <Search /> : <ArrowRight />}>{action}</GlassActionButton>
              </div>
              </div>
              {own && !personal && !result && !phase && <Catalog products={shortcuts(snapshot.products, props.preferences.interests)} pick={choose} />}

            </>
          )}
          {error && <Issue message={serverText(error)} retry={() => operation.submitted ? ask(operation.submitted) : submit()} refresh={refresh} />}

          {filters && <Modal title={t('Filtry ofert', 'Offer filters')} close={() => setFilters(false)}>
            <div className="filters">
              {stats && <p className="indexed">{stats.products} {t('produktów', 'products')} · {stats.offers} {t('ofert', 'offers')} · {stats.stores} {t('sklepów', 'stores')}</p>}
              <label><input type="checkbox" checked={used} onChange={event => {
                clear()
                setUsed(event.target.checked)
              }} />{t('Uwzględnij produkty używane i odnowione', 'Include used and refurbished products')}</label>
              {!!available.length && <fieldset>
                <legend>{t('Sklepy', 'Stores')}</legend>
                {available.map(store => (
                  <label key={store}>
                    <input type="checkbox" checked={stores.includes(store)} onChange={event => {
                      clear()
                      setStores(event.target.checked ? [...stores, store] : stores.filter(s => s !== store))
                    }} />{store}
                  </label>
                ))}
              </fieldset>}
              <div className="actions">
                <button type="button" className="plain" onClick={() => { clear(); setUsed(false); setStores([]) }}>{t('Wyczyść', 'Clear')}</button>
                <button type="button" className="small" onClick={() => setFilters(false)}>{t('Gotowe', 'Done')}</button>
              </div>
            </div>
          </Modal>}
        </form>
      )}
    </div>
  )
}
