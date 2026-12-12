import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Backpack, BookOpen, ChevronDown, CornerDownLeft, Headphones, LampDesk, ListFilter, LockKeyhole, Minus, Package, PencilLine, Plus, Search, Speaker, X } from 'lucide-react'
import type { Item, Offer, Product, RequestBody, Snapshot } from '../../shared/shop.ts'
import { GlassActionButton } from './glass/controls.tsx'
import { budget, duration, names, pln } from './logic.ts'
import type { Account, Mode, Stop } from './logic.ts'
import { flyTicket } from './motion.ts'
import { Busy, Issue, Modal, Outcome } from './ui.tsx'
import type { Operation } from './useOperation.ts'
import type { Preferences } from './preferences.ts'
import { shortcuts, suggestion as placeholder } from './preferences.ts'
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


type Props = {
  selected: GiftPerson[]
  setSelected: (people: GiftPerson[]) => void
  paused: boolean
  preferences: Preferences
  draft: string
  preview: () => void
  presenting: boolean
  onDraft: (value: string) => void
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
        <label htmlFor="budget">{perPerson ? 'Limit na osobę' : 'Twój limit'}</label>
        <div className="digits">
          <button type="button" className="adjust" aria-label="Zmniejsz limit o 50 zł" onClick={() => adjust(-50)}><Minus /></button>
          <div className="amount">
            <input id="budget" aria-label={perPerson ? 'Limit na osobę w zł' : 'Limit w zł'} value={value} inputMode="decimal" maxLength={9}
              onChange={event => change(event.target.value)} aria-invalid={!valid} size={Math.max(3, value.length)} />
            <span>zł</span>
          </div>
          <button type="button" className="adjust" aria-label="Zwiększ limit o 50 zł" onClick={() => adjust(50)}><Plus /></button>
        </div>
      </div>
      <input type="range" min="0" max="600" step="5" aria-label="Suwak limitu" aria-valuetext={pln(valid || 0)}
        className="meter" style={{ backgroundSize: (progress * 100) + '% 100%' }}
        value={Math.round(progress * 600)} onChange={event => change(String(Math.max(1, Number(event.target.value))))} />
      {!valid && <p className="hint" role="alert">Podaj kwotę od 0,01 do 100 000 zł.</p>}
    </div>
  )
}


const shortNames: Record<string, string> = {
  headphones: 'Słuchawki', speaker: 'Głośnik', reader: 'Czytnik', backpack: 'Plecak', lamp: 'Lampka',
}

const devices: Record<string, typeof Package> = {
  headphones: Headphones, speaker: Speaker, reader: BookOpen, backpack: Backpack, lamp: LampDesk,
}
function Catalog({ products, pick }: { products: Product[]; pick: (product: Product) => void }) {
  return (
    <div className="catalog" role="group" aria-label="Produkty do wyboru">
      {products.map(p => {
        const Device = devices[p.id] ?? Package
        return (
        <button type="button" className="catalog-item" key={p.id} onClick={() => pick(p)}
          aria-label={(shortNames[p.id] ?? p.title) + ' · Wstaw do prośby · ' + p.title}>
          <Device aria-hidden />
          <span>{shortNames[p.id] ?? p.title}</span>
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
  const recipient = wallet.user === 'max' ? 'ola' : 'max'
  const limit = budget(amount)
  const holidayShow = props.presenting && step === 'transfer' && wallet.user === 'max'
  const suggestion = step === 'buy' ? purchasePrompt(product?.title ?? 'produkt', amount, days)
    : step === 'transfer' && gift ? giftPrompt(gift.id, gift.valueGrosz, recipient) : ''
  const originalGift = holidayShow && operation.submitted?.intent.kind === 'assist' &&
    operation.submitted.intent.occasion === 'christmas' && operation.submitted.message === christmasRequest
  const plan = originalGift ? result?.giftPlan : undefined
  const message = step === 'assist' ? props.draft : edited ?? suggestion
  const verified = step === 'verify'
  const done = result?.decision === 'allow' && ['PURCHASED', 'TRANSFERRED'].includes(result.evidence.reason)
  const purchased = result?.evidence.reason === 'PURCHASED'
  const own = step === 'assist'
  const buy = step === 'buy'
  const personal = own && selected.length > 0
  const byProduct = personal && giftProduct !== undefined
  const named = byProduct && mentionsRecipient(giftProduct, selected)
  const inspiration = personal ? giftRequests(selected, budget(personalLimit), giftProduct) : undefined
  const { family } = operation
  const invalid = (personal ? !inspiration : !message.trim()) || refresh || (buy && (!product || !limit)) ||
    (step === 'transfer' && !editingGift && !gift)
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

  function change(text?: string) {
    clear()
    if (own) props.onDraft(text ?? '')
    setEdited(text)
  }

  function changePeople(people: GiftPerson[]) {
    if (!people.length) setGiftProduct(undefined)
    setSelected(people)
    clear()
    // Leave the previous product draft intact for the return to a regular search.
    props.onDraft(props.draft)
  }

  function toggleGiftProduct() {
    clear()
    setGiftProduct(byProduct ? undefined : '')
    if (!byProduct) requestAnimationFrame(() => giftField.current?.focus({ preventScroll: true }))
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
        composer.current?.setCustomValidity('Wpisz produkt lub wybierz osobę.')
        composer.current?.reportValidity()
      }
      return
    }
    let body: RequestBody
    if (personal && inspiration) {
      if (byProduct || inspiration.length > 1) {
        family.start(inspiration)
        if (byProduct) rememberProduct(wallet.user, selected.map(person => person.id), giftProduct)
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
      props.onDraft(message)
      body = { message, intent: { kind: 'assist', ...(used ? { includeUsed: true } : {}), ...(stores.length ? { stores } : {}) } }
    } else return
    ask(body)
  }

  const giftSearch = holidayShow && (editingGift || operation.submitted?.intent.kind === 'assist')
  const fieldLabel = own || giftSearch ? 'Czego szukasz?' : buy ? 'Prośba o zakup' : 'Prośba o przekazanie'
  const action = personal && !byProduct ? 'Podsuń pomysły' : own || editingGift ? 'Szukaj' : buy ? 'Sprawdź cenę' : 'Przygotuj przekazanie'
  const loading = operation.syncing ? 'Odczytuję stan…' : own ? 'Analizuję prośbę…' : buy ? 'Porównuję ceny…' : 'Sprawdzam dostęp…'
  const choose = (p: Product) => {
    setProductId(p.id)
    if (p.id === 'headphones') {
      clear()
      props.preview()
      return
    }
    change(purchasePrompt(p.title, String(Math.max(400, Math.ceil(p.totalGrosz / 10000) * 100))))
    composer.current?.focus()
  }

  return (
    <div className="trade" ref={origin}>
      {personal && family.active ? (
        <GiftDashboard people={selected} operation={operation} cards={wallet.items} edit={editRequest} prepare={prepare} />
      ) : result?.proposal ? (
        <Consent key={result.proposal.id} snapshot={snapshot} operation={operation} proposal={result.proposal} guided={guided} />
      ) : family.slots.length && (phase || error) ? (
        <div className="task">
          {error ? <Issue message={error} retry={() => operation.submitted && ask(operation.submitted)} refresh={refresh} />
            : <Busy>Sprawdzam cenę wybranego prezentu…</Busy>}
          {!phase && !refresh && <button className="plain" type="button" onClick={family.back}><CornerDownLeft /> Wróć do pomysłów</button>}
        </div>
      ) : purchased && result?.receipt ? (
        <section className="task success purchase-complete" aria-live="polite" aria-label="Zakup potwierdzony"
          data-testid="decision" data-decision={result.decision} data-reason={result.evidence.reason}>
          <h2>Zakup potwierdzony</h2>
          <div data-testid={'item-' + result.receipt.orderId}>
            <ReceiptCard receipt={result.receipt} />
          </div>
          <button type="button" className="small" onClick={() => family.slots.length ? family.back() : navigate()}>
            <Search aria-hidden /> Szukaj kolejnego prezentu
          </button>
        </section>
      ) : done ? (
        <div className="task success" aria-live="polite">
          <Outcome result={result} />
          <div className="actions">
            <button type="button" className="plain" onClick={() => { setSelected([]); change() }}>Nowa prośba</button>
            <button type="button" className="small" onClick={() => switchTo(recipient)}>
              {recipient === 'ola' ? 'Sprawdź portfel Oli' : 'Sprawdź portfel Maxa'} <ArrowRight />
            </button>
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
            <h2>{listing.total ? personal ? 'Pomysły na prezenty' : 'Znalezione oferty' : 'Brak pasujących ofert'}</h2>
            <button type="button" className="plain" onClick={editRequest}><CornerDownLeft /> Zmień prośbę</button>
          </div>
          {originalGift && !plan && <p className="signal">Nie udało się potwierdzić karty i terminu promocji dla tego prezentu. Możesz zmienić prośbę.</p>}
          <CatalogResults catalog={walletCatalog(listing, wallet.items)} onFocusItem={operation.focusListing} explanation={result.explanation}
            people={personal ? selected.map(person => person.name) : undefined} disabled={!!phase || refresh} prepare={prepare} />
        </section>
      ) : !verified && result ? (
        <div className="task resolution" aria-live="polite">
          <Outcome result={result} text={operation.submitted?.message} />
          <div className="actions">
            <button className="plain" type="button" onClick={family.slots.length ? family.back : editRequest}>
              <CornerDownLeft /> {family.slots.length ? 'Wróć do pomysłów' : 'Zmień prośbę'}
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
              <h2>{buy ? 'Wybierz produkt' : giftSearch ? message === christmasRequest ? 'Prezent dla Oli' : 'Szukaj prezentu' : 'Wskaż odbiorcę karty'}</h2>
            </div>
          )}
          {step === 'transfer' && wallet.user === 'ola' && (
            <button className="small back-max" type="button" onClick={() => switchTo('max')}>Wróć do Maxa <ArrowRight /></button>
          )}
          {step === 'transfer' && !giftSearch && !wallet.items.some(item => item.kind === 'gift') ? (
            <p className="empty" role="status">Nie masz kart do przekazania. Możesz zmienić konto.</p>
          ) : (
            <>
              {buy && <>
                <div className="pair">
                  <label>Produkt
                    <span className="select">
                      <select aria-label="Produkt" value={product?.id} onChange={event => { change(); setProductId(event.target.value) }}>
                        {snapshot.products.map(p => <option value={p.id} key={p.id}>{p.title}</option>)}
                      </select>
                      <ChevronDown />
                    </span>
                  </label>
                  <label>Dostawa w ciągu
                    <span className="select">
                      <select aria-label="Dostawa w ciągu" value={days} onChange={e => { change(); setDays(e.target.value) }}>
                        <option value="">Bez limitu</option>
                        {Array.from({ length: 30 }, (_, i) => <option value={i+1} key={i}>{duration(i+1)}</option>)}
                      </select>
                      <ChevronDown />
                    </span>
                  </label>
                </div>
                <Budget value={amount} change={value => { change(); setAmount(value) }} />
              </>}
              {step === 'transfer' && !giftSearch && !gift && <p className="hint" role="status">Wybrana karta jest niedostępna. Wskaż kartę ponownie.</p>}
              {step === 'transfer' && !editingGift && operation.submitted?.intent.kind !== 'assist' && (
                <div className="pair">
                  <label>Karta
                    <span className="select">
                      <select aria-label="Karta" value={gift?.id ?? ''} onChange={e => { change(); setItemId(e.target.value) }}>
                        {!gift && <option value="" disabled>Wybierz kartę</option>}
                        {wallet.items.filter(t => t.kind === 'gift').map(t => (
                          <option value={t.id} key={t.id}>{giftStore(t) ? giftStore(t) + ' · ' : ''}{t.id} · {pln(t.valueGrosz)} · v{t.version}</option>
                        ))}
                      </select>
                      <ChevronDown />
                    </span>
                  </label>
                  <label>Odbiorca
                    <span className="select">
                      <select aria-label="Odbiorca" value={recipient} onChange={() => change()}>
                        <option value={recipient}>{names[recipient]}</option>
                      </select>
                      <ChevronDown />
                    </span>
                  </label>
                </div>
              )}
              <div className={own ? 'query-field' : 'task-field'} data-personal={personal}>
              {personal ? <div className="people-limit">
                <div className="chosen-people" aria-label="Wybrane osoby">
                  {selected.map(person => <button key={person.id} type="button" className="chosen-person"
                    aria-label={'Usuń z wyboru ' + person.name} disabled={!!phase}
                    onClick={() => changePeople(selected.filter(item => item.id !== person.id))}>
                    <span className="person-photo"><FamilyPortrait person={person.person} /></span>
                    <span>{person.name}</span><X aria-hidden />
                  </button>)}
                </div>
                {byProduct && <div className="gift-product-field">
                  <label htmlFor="gift-product">Jaki produkt?</label>
                  <input id="gift-product" ref={giftField} value={giftProduct} maxLength={2000}
                    autoComplete="off" disabled={!!phase} aria-invalid={named}
                    aria-describedby={named ? 'gift-product-hint' : undefined}
                    placeholder="Np. słuchawki bezprzewodowe"
                    onChange={event => { clear(); setGiftProduct(event.target.value) }} />
                  {named && <p className="hint" role="alert" id="gift-product-hint">
                    Wpisz sam produkt, bez imienia wybranej osoby.
                  </p>}
                </div>}
                <Budget value={personalLimit} perPerson change={value => { clear(); setPersonalLimit(value) }} />
              </div> : <label className="composer">
                {!own && <span>{fieldLabel}</span>}
                <textarea ref={composer} rows={2} maxLength={2000} aria-label={fieldLabel}
                  placeholder={own ? placeholder(props.preferences, wallet.user) : 'Napisz własną prośbę'}
                  value={phase && props.presenting ? operation.submitted?.message ?? message : message} onChange={event => { event.target.setCustomValidity(''); change(event.target.value) }}
                  onKeyDown={event => {
                    if ((event.ctrlKey || event.metaKey || (own && !event.shiftKey))
                      && event.key === 'Enter' && !event.repeat && !event.nativeEvent.isComposing) {
                      event.preventDefault()
                      submit()
                    }
                  }} />
              </label>}
              {own && <div className="who-line">
                {personal ? <button type="button" className="plain gift-mode" disabled={!!phase} onClick={toggleGiftProduct}>
                  {byProduct ? <><CornerDownLeft aria-hidden />Wróć do pomysłów</> : <><PencilLine aria-hidden />Wpisz produkt</>}
                </button> : <div className="search-options">
                  {stats && <button type="button" className="filter-button" aria-label="Filtry ofert" aria-haspopup="dialog"
                    data-filtered={used || !!stores.length} onClick={() => setFilters(true)}>
                    <ListFilter />Filtry{used || !!stores.length ? ' · ' + (Number(used) + stores.length) : ''}
                  </button>}
                  {!stats && <span className="private"><LockKeyhole />Zakup wymaga zgody</span>}
                </div>}
                <div className="who-picker" data-selected={personal}>
                  {!personal && <span className="who-avatars" aria-hidden="true">
                    {(['grandma', 'dad', 'ola'] as const).map(person => <span key={person}><FamilyPortrait person={person} /></span>)}
                  </span>}
                  <FamilyPicker selected={selected} onChange={changePeople}
                    onSuggest={people => { setGiftProduct(undefined); changePeople(people) }} disabled={!!phase}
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
          {error && <Issue message={error} retry={() => operation.submitted ? ask(operation.submitted) : submit()} refresh={refresh} />}

          {filters && <Modal title="Filtry ofert" close={() => setFilters(false)}>
            <div className="filters">
              {stats && <p className="indexed">{stats.products} produktów · {stats.offers} ofert · {stats.stores} sklepów</p>}
              <label><input type="checkbox" checked={used} onChange={event => {
                clear()
                setUsed(event.target.checked)
              }} />Uwzględnij produkty używane i odnowione</label>
              {!!available.length && <fieldset>
                <legend>Sklepy</legend>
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
                <button type="button" className="plain" onClick={() => { clear(); setUsed(false); setStores([]) }}>Wyczyść</button>
                <button type="button" className="small" onClick={() => setFilters(false)}>Gotowe</button>
              </div>
            </div>
          </Modal>}
        </form>
      )}
    </div>
  )
}
