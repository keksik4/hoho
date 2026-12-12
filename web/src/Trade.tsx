import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronDown, CornerDownLeft, LockKeyhole, Minus, Plus, Search, Sparkles } from 'lucide-react'
import type { Item, Offer, Product, RequestBody, Snapshot } from '../../shared/shop.ts'
import { GlassActionButton } from './glass/controls.tsx'
import { budget, duration, names, pln } from './logic.ts'
import type { Account, Mode, Stop } from './logic.ts'
import { flyTicket } from './motion.ts'
import { Issue, Outcome } from './ui.tsx'
import type { Operation } from './useOperation.ts'
import { Consent } from './Consent.tsx'
import { Verify } from './Verify.tsx'
import { ObjectArt } from './art/Objects.tsx'

type Props = {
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
  switchTo: (user: Account) => void
  navigate: (next?: Stop, mode?: Mode) => void
}

function Budget({ value, change }: { value: string; change: (amount: string) => void }) {
  const valid = budget(value)
  const amount = (valid || 0) / 100
  const adjust = (delta: number) => change(String(Math.round(Math.min(100000, Math.max(.01, amount + delta)) * 100) / 100).replace('.', ','))
  const progress = Math.min(1, amount / 600)
  return (
    <div className="budget">
      <div className="row">
        <label htmlFor="budget">Twój limit</label>
        <div className="digits">
          <button type="button" className="adjust" aria-label="Zmniejsz limit o 50 zł" onClick={() => adjust(-50)}><Minus /></button>
          <div className="amount">
            <input id="budget" aria-label="Limit w zł" value={value} inputMode="decimal" maxLength={9}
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

function Catalog({ products, pick }: { products: Product[]; pick: (product: Product) => void }) {
  return (
    <div className="catalog" role="group" aria-label="Produkty do wyboru">
      {products.map(p => (
        <button type="button" className="catalog-item" key={p.id} onClick={() => pick(p)}
          aria-label={'Wstaw do prośby · ' + p.title}>
          <ObjectArt type="buy" product={p.id} />
          <span>{shortNames[p.id] ?? p.title}</span>
        </button>
      ))}
    </div>
  )
}

export function Trade(props: Props) {
  const { step, snapshot, operation, product, gift, offer, setProductId, setItemId, setOfferId, guided, navigate, switchTo } = props
  const { wallet } = snapshot
  const { phase, result, error, refresh, ask, clear } = operation
  const [amount, setAmount] = useState('400')
  const [days, setDays] = useState('')
  const [edited, setEdited] = useState<string>()
  const origin = useRef<HTMLDivElement>(null)
  const from = useRef<DOMRect | null>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const recipient = wallet.user === 'max' ? 'ola' : 'max'
  const limit = budget(amount)
  const suggestion = step === 'buy' ? 'Znajdź ' + (product?.title.toLowerCase() ?? 'produkt') + ' do ' + amount +
    ' zł z dostawą' + (days ? ' w ' + duration(Number(days)) : '') + '.'
    : step === 'transfer' && gift ? 'Przekaż kartę ' + gift.id + ' o wartości ' + pln(gift.valueGrosz) +
      (recipient === 'ola' ? ' Oli.' : ' Maxowi.') : ''
  const message = edited ?? suggestion
  const verified = step === 'verify'
  const done = result?.decision === 'allow' && ['PURCHASED', 'TRANSFERRED'].includes(result.evidence.reason)
  const purchased = result?.evidence.reason === 'PURCHASED'
  const own = step === 'assist'
  const buy = step === 'buy'
  const invalid = !message.trim() || refresh || (buy && (!product || !limit)) || (step === 'transfer' && !gift)
  const risky = result?.decision === 'deny' && result.evidence.reason !== 'CANCELLED'

  useEffect(() => {
    const wallet = document.querySelector<HTMLElement>('.wallet')
    if (result?.proposal && origin.current && wallet) {
      from.current = (result.proposal.intent.kind === 'buy' ? origin.current : wallet).getBoundingClientRect()
    }
    if (done && from.current && wallet) {
      const target = purchased ? wallet : document.querySelector('.account') ?? wallet
      flyTicket(from.current, target.getBoundingClientRect())
      from.current = null
    }
  }, [result, done, purchased])

  function change(text?: string) {
    clear()
    setEdited(text)
  }

  function submit() {
    if (invalid || phase) return
    let body: RequestBody
    if (buy && product && limit) {
      body = { message, intent: { kind: 'buy', productId: product.id, limitGrosz: limit,
        ...(days ? { maxDeliveryDays: Number(days) } : {}) } }
    } else if (step === 'transfer' && gift) {
      body = { message, intent: { kind: 'transfer', itemId: gift.id, recipient } }
    } else if (own) {
      body = { message, intent: { kind: 'assist' } }
    } else return
    ask(body)
  }

  const fieldLabel = own ? 'Własna prośba' : buy ? 'Prośba o zakup' : 'Prośba o przekazanie'
  const action = own ? 'Wyślij prośbę' : buy ? 'Sprawdź cenę' : 'Przygotuj przekazanie'
  const loading = operation.syncing ? 'Odczytuję stan…' : own ? 'Analizuję prośbę…' : buy ? 'Porównuję ceny…' : 'Sprawdzam dostęp…'
  const choose = (p: Product) => {
    setProductId(p.id)
    change('Znajdź ' + p.title.toLowerCase() + ' do ' + Math.max(400, Math.ceil(p.totalGrosz / 10000) * 100) + ' zł z dostawą.')
    composer.current?.focus()
  }

  return (
    <div className="trade" ref={origin}>
      {result?.proposal ? (
        <Consent snapshot={snapshot} operation={operation} proposal={result.proposal} guided={guided} />
      ) : done ? (
        <div className="task success" aria-live="polite">
          <Outcome result={result} />
          <div className="actions">
            <button type="button" className="plain" onClick={() => change()}>Nowa prośba</button>
            {purchased ? <button className="small" type="button" onClick={() => navigate(guided ? 'transfer' : undefined, 'transfer')}>
              Przekaż kartę <ArrowRight />
            </button> : <button type="button" className="small" onClick={() => switchTo(recipient)}>
              {recipient === 'ola' ? 'Sprawdź portfel Oli' : 'Sprawdź portfel Maxa'} <ArrowRight />
            </button>}
          </div>
        </div>
      ) : verified ? (
        <Verify offer={offer} snapshot={snapshot} operation={operation} select={setOfferId} />
      ) : (
        <form className={'task entry' + (own ? ' prompt' : '')} onSubmit={event => { event.preventDefault(); submit() }}>
          {!own && (
            <div className="task-title">
              <h2>{buy ? 'Wybierz produkt' : 'Wskaż odbiorcę karty'}</h2>
              <p>{buy ? 'Ustaw maksymalną kwotę z dostawą.' : 'Po przekazaniu Twoja wersja karty straci ważność.'}</p>
            </div>
          )}
          {step === 'transfer' && wallet.user === 'ola' && (
            <button className="small back-max" type="button" onClick={() => switchTo('max')}>Wróć do Maxa <ArrowRight /></button>
          )}
          {step === 'transfer' && !gift ? (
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
              {step === 'transfer' && gift && (
                <div className="pair">
                  <label>Karta
                    <span className="select">
                      <select aria-label="Karta" value={gift.id} onChange={e => { change(); setItemId(e.target.value) }}>
                        {wallet.items.filter(t => t.kind === 'gift').map(t => (
                          <option value={t.id} key={t.id}>{t.id} · {pln(t.valueGrosz)} · v{t.version}</option>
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
              <label className="composer">
                {!own && <span>{fieldLabel}</span>}
                <textarea ref={composer} rows={2} maxLength={2000} aria-label={fieldLabel}
                  placeholder={own ? 'Np. Znajdź słuchawki do 400 zł z dostawą w dwa dni…' : 'Napisz własną prośbę'}
                  value={message} onChange={event => change(event.target.value)}
                  onKeyDown={event => {
                    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !event.repeat) {
                      event.preventDefault()
                      submit()
                    }
                  }} />
              </label>
              <div className="request-actions">
                {own && <span className="private"><LockKeyhole />Tylko dane fikcyjne</span>}
                <GlassActionButton pending={!!phase} pendingLabel={loading} disabled={invalid}
                  icon={buy ? <Search /> : <ArrowRight />}>{action}</GlassActionButton>
              </div>
              {own && !result && !phase && <Catalog products={snapshot.products} pick={choose} />}
              {phase && <div role="status" className="agent-running"><Sparkles />{loading}</div>}
            </>
          )}
          {error && <Issue message={error} retry={submit} refresh={refresh} />}
          {result && <div aria-live="polite"><Outcome result={result} text={message} /></div>}
          {risky && <button className="plain" type="button" onClick={() => { change(); composer.current?.focus() }}>
            <CornerDownLeft /> Zmień prośbę
          </button>}
        </form>
      )}
    </div>
  )
}
