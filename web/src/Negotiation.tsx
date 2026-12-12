import { useCallback, useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { Check, CheckCheck, CircleCheck, LoaderCircle, LockKeyhole, MessageCircle, RefreshCw, Send, ShieldAlert, X } from 'lucide-react'
import type { Negotiation as Thread, NegotiationAction } from '../../shared/negotiation.ts'
import type { Product } from '../../shared/shop.ts'
import { api } from './api.ts'
import { formatMoney, pln } from './logic.ts'
import { negotiationProgress } from './negotiationState.ts'
import type { NegotiationProgress } from './negotiationState.ts'
import './negotiation.css'

type Props = {
  product?: Product
  paused?: boolean
  onProgress: (progress: NegotiationProgress) => void
  onClose: () => void
}

const start = { kind: 'prepare', productId: 'jbl-flip-7', limitGrosz: 29_000 } as const

// Only the matching product's catalogue photo is shown. It does not document
// the condition of the used item in the simulated conversation.
function Listing({ thread: n, product }: { thread: Thread; product?: Product }) {
  const [unavailable, setUnavailable] = useState(false)
  const source = product?.title === n.title
    ? product?.deals.find(d => d.dealId.startsWith(n.productId + ':') && d.imageUrl?.startsWith('https://'))
    : undefined
  return (
    <div className="neg-listing">
      {source?.imageUrl && !unavailable && <figure className="neg-photo">
        <img src={source.imageUrl} alt={n.title} referrerPolicy="no-referrer" onError={() => setUnavailable(true)} />
        <figcaption>{source.url?.startsWith('https://')
          ? <a href={source.url} target="_blank" rel="noopener noreferrer" aria-label={'Zdjęcie katalogowe ' + n.title + ' · ' + source.merchant}>Zdjęcie katalogowe</a>
          : 'Zdjęcie katalogowe'}</figcaption>
      </figure>}
      <div className="neg-description">
        <div className="neg-name"><h2>{n.title}</h2><strong><span className="sr-only">Cena z ogłoszenia </span>{pln(n.askingGrosz)}</strong></div>
        <p><b>{n.seller}</b> · {n.area} · {formatMoney.format(n.distanceKm)} km</p>
        <p>{n.condition}</p>
        <dl className="neg-prices">
          <div><dt>Nowy od</dt><dd>{pln(n.referenceGrosz)}</dd></div>
          <div><dt>Cel</dt><dd>{pln(n.targetGrosz)}</dd></div>
          <div><dt><LockKeyhole aria-hidden />Prywatny limit</dt><dd>{pln(n.limitGrosz)}</dd></div>
        </dl>
      </div>
    </div>
  )
}

function Messages({ thread: n, waiting }: { thread: Thread; waiting: boolean }) {
  const avatar = <span className="neg-avatar" aria-hidden>{n.seller.slice(0, 1)}</span>
  return (
    <div className="neg-log" role="log" aria-label="Rozmowa" aria-live="polite" aria-relevant="additions">
      {n.messages.map((message, index) => {
        const buyer = message.from === 'buyer'
        const excess = message.amountGrosz - n.limitGrosz
        return (
          <div key={index} data-from={message.from}>
            {!buyer && avatar}
            <div className="neg-bubble">
              <span className="sr-only">{buyer ? 'Ty' : n.seller} </span>
              <span>{message.text}</span>
              {buyer && <CheckCheck aria-hidden />}
            </div>
            {!buyer && excess > 0 && <span className="neg-excess">
              <ShieldAlert aria-hidden />O {pln(excess)} ponad limit
            </span>}
          </div>
        )
      })}
      {waiting && <div className="neg-typing" key="waiting">
        {avatar}
        <span className="neg-dots" aria-hidden><i /><i /><i /></span>
        <span>{n.seller} pisze…</span>
      </div>}
    </div>
  )
}

export function Negotiation({ product, paused = false, onProgress, onClose }: Props) {
  const [thread, setThread] = useState<Thread>()
  const [pending, setPending] = useState<NegotiationAction['kind']>()
  const [failed, setFailed] = useState(false)
  const request = useRef<AbortController | null>(null)
  const report = useEffectEvent(onProgress)
  const draftId = useId()

  const run = useCallback(async (action: NegotiationAction) => {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setPending(action.kind)
    try {
      const state = await api.negotiate(action, controller.signal)
      if (controller.signal.aborted) return
      if (state.productId !== start.productId || state.limitGrosz !== start.limitGrosz ||
        (action.kind === 'prepare' ? state.stage !== 'draft' : state.id !== action.id) ||
        (action.kind === 'close' && state.stage !== 'closed') ||
        (action.kind === 'send' && (state.stage !== 'waiting' || state.revision !== action.revision + 1 ||
          state.messages.at(-1)?.amountGrosz !== action.amountGrosz))) throw new Error('Niezgodny stan rozmowy')
      setFailed(false)
      setThread(state)
      return state
    } catch {
      if (!controller.signal.aborted) setFailed(true)
    } finally {
      if (request.current === controller) {
        request.current = null
        setPending(undefined)
      }
    }
  }, [])

  useEffect(() => {
    // Let a discarded render unmount before preparing a stateful conversation.
    const timer = window.setTimeout(() => void run(start), 0)
    return () => {
      clearTimeout(timer)
      request.current?.abort()
      request.current = null
    }
  }, [run])

  useEffect(() => {
    if (!thread) return
    const progress = negotiationProgress(thread)
    report(failed ? { ...progress, summary: 'Sprawdź stan rozmowy', busy: false } : progress)
  }, [thread, failed])

  useEffect(() => {
    if (pending || failed || thread?.stage !== 'waiting' || !thread.replyAt) return
    const delay = Math.max(300, Date.parse(thread.replyAt) - Date.now())
    const timer = window.setTimeout(() => void run({ kind: 'status', id: thread.id }), delay)
    return () => clearTimeout(timer)
  }, [thread, pending, failed, run])

  function offer() {
    if (!thread?.draft || pending || failed) return
    void run({ kind: 'send', id: thread.id, revision: thread.revision,
      amountGrosz: thread.draft.amountGrosz, confirmed: true })
  }

  async function close() {
    if (!thread || thread.stage === 'closed' || failed) return onClose()
    const closed = await run({ kind: 'close', id: thread.id, revision: thread.revision })
    if (closed) onClose()
  }

  const agreed = thread?.agreedGrosz
  const draft = thread?.draft
  return (
    <section className="negotiation" aria-label="Negocjacje" data-stage={thread?.stage} data-paused={paused}>
      <header className="neg-head">
        <strong><MessageCircle aria-hidden />Negocjacje</strong>
        <span>Symulacja · bez płatności</span>
        <button type="button" onClick={close} disabled={!!thread && !!pending} aria-label="Zamknij negocjacje" title="Zamknij negocjacje">
          <X aria-hidden />
        </button>
      </header>
      <div className="neg-layout">
        {thread && <Listing thread={thread} product={product} />}
        <div className="neg-dialogue">
          {thread && <Messages thread={thread} waiting={!failed && thread.stage === 'waiting'} />}
          {failed ? (
            <div className="neg-retry">
              <p role="alert">{thread ? 'Nie udało się potwierdzić stanu rozmowy.' : 'Nie udało się przygotować propozycji.'}</p>
              <button type="button" className="neg-action" disabled={!!pending}
                onClick={() => void run(thread ? { kind: 'status', id: thread.id } : start)}>
                <RefreshCw aria-hidden />{thread ? 'Sprawdź rozmowę' : 'Spróbuj ponownie'}
              </button>
            </div>
          ) : !thread ? <p role="status" className="neg-loading">
            <LoaderCircle className="neg-spinner" aria-hidden />Przygotowuję propozycję…
          </p>
            : draft ? (
              <div className="neg-draft" key={thread.revision} data-sending={pending === 'send'}>
                <div className="neg-label">Do wysłania
                  <span>{thread.messages.length / 2 + 1} z {thread.maxRounds}</span>
                </div>
                <p id={draftId} aria-live="polite">{draft.text}</p>
                <button type="button" className="neg-action" aria-describedby={draftId} disabled={!!pending} onClick={offer}>
                  {pending === 'send'
                    ? <>Wysyłam… <LoaderCircle className="neg-spinner" aria-hidden /></>
                    : <>Zaproponuj {pln(draft.amountGrosz)} <Send aria-hidden /></>}
                </button>
              </div>
            ) : thread.stage === 'closed' && (
              <div className="neg-finish">
                <div role="status">
                  <strong>{agreed !== undefined
                    ? <><CircleCheck aria-hidden />Uzgodniono {pln(agreed)}</>
                    : 'Zakończono bez porozumienia'}</strong>
                  <p>Bez zakupu.</p>
                </div>
                <button className="neg-action" type="button" onClick={onClose}><Check aria-hidden />Gotowe</button>
              </div>
            )}
        </div>
      </div>
    </section>
  )
}
