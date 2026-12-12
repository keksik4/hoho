import { useCallback, useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { Check, CheckCheck, CircleCheck, LoaderCircle, LockKeyhole, MessageCircle, RefreshCw, Send, ShieldAlert, X } from 'lucide-react'
import type { Negotiation as Thread, NegotiationAction, NegotiationDraft } from '../../shared/negotiation.ts'
import type { Product } from '../../shared/shop.ts'
import { api } from './api.ts'
import { formatMoney, pln } from './logic.ts'
import { guidedStep, negotiationProgress } from './negotiationState.ts'
import type { NegotiationProgress } from './negotiationState.ts'
import './negotiation.css'

type Props = {
  product?: Product
  paused?: boolean
  guided?: {
    send: typeof api.negotiate
    thread: Thread
    onRisk: (thread: Thread) => void
    onError: (message: string) => void
  }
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

function Draft({ draft, round, rounds, pending, guided, frozen, offer }: {
  draft: NegotiationDraft; round: number; rounds: number; pending?: NegotiationAction['kind']
  guided: boolean; frozen: boolean; offer: () => void
}) {
  const draftId = useId()
  const [length, setLength] = useState(() =>
    guided && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : draft.text.length)
  const typing = length < draft.text.length
  useEffect(() => {
    if (!typing || frozen) return
    const delay = !length ? 220 : /[.,!?]/.test(draft.text.charAt(length - 1)) ? 165 : 39
    const timer = window.setTimeout(() => setLength(length + 1), delay)
    return () => clearTimeout(timer)
  }, [length, typing, frozen, draft.text])

  return (
    <div className="neg-draft" data-sending={pending === 'send'}>
      <div className="neg-label">Do wysłania<span>{round} z {rounds}</span></div>
      <p id={draftId} aria-live="polite" aria-busy={typing}>{draft.text.slice(0, length)}</p>
      <button type="button" className="neg-action" aria-describedby={draftId}
        data-show={guided ? 'offer-' + draft.amountGrosz / 100 : undefined}
        disabled={!!pending || typing || frozen} onClick={offer}>
        {pending === 'send'
          ? <>Wysyłam… <LoaderCircle className="neg-spinner" aria-hidden /></>
          : <>Zaproponuj {pln(draft.amountGrosz)} <Send aria-hidden /></>}
      </button>
    </div>
  )
}

export function Negotiation(props: Props) {
  return <Conversation key={props.guided ? 'show' : 'manual'} {...props} />
}

function Conversation({ product, paused = false, guided, onProgress, onClose }: Props) {
  const scripted = !!guided
  const frozen = scripted && paused
  // Keep the transport bound to this conversation even when the parent re-renders.
  const [send] = useState(() => guided ? guided.send : api.negotiate)
  const [thread, setThread] = useState<Thread | undefined>(guided?.thread)
  const [arrival, setArrival] = useState<Thread | null>()
  const [pending, setPending] = useState<NegotiationAction['kind']>()
  const [failed, setFailed] = useState(false)
  const [advanced, setAdvanced] = useState(false)
  const request = useRef<AbortController | null>(null)
  const report = useEffectEvent(onProgress)
  const failure = thread ? 'Nie udało się potwierdzić stanu rozmowy.' : 'Nie udało się przygotować propozycji.'
  const reportFailure = useEffectEvent(() => guided?.onError(failure))

  const run = useCallback(async (action: NegotiationAction, previous?: Thread) => {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setPending(action.kind)
    try {
      const state = await send(action, controller.signal)
      if (controller.signal.aborted) return
      if (scripted ? !guidedStep(action, previous, state) :
        state.productId !== start.productId || state.limitGrosz !== start.limitGrosz ||
        (action.kind === 'prepare' ? state.stage !== 'draft' : state.id !== action.id) ||
        (action.kind === 'close' && state.stage !== 'closed') ||
        (action.kind === 'send' && (state.stage !== 'waiting' || state.revision !== action.revision + 1 ||
          state.messages.at(-1)?.amountGrosz !== action.amountGrosz))) throw new Error('Niezgodny stan rozmowy')
      setArrival(state)
      return state
    } catch {
      if (!controller.signal.aborted) setArrival(null)
    } finally {
      if (request.current === controller) request.current = null
    }
  }, [scripted, send])

  // An in-flight response can arrive while paused. Keep the existing message
  // and controls on screen until the viewer resumes the show.
  useEffect(() => {
    if (frozen || arrival === undefined) return
    setPending(undefined)
    setArrival(undefined)
    setFailed(arrival === null)
    if (arrival) setThread(arrival)
    else reportFailure()
  }, [arrival, frozen])

  useEffect(() => {
    // Let a discarded render unmount before preparing a stateful conversation.
    const timer = scripted ? undefined : window.setTimeout(() => void run(start), 0)
    return () => {
      clearTimeout(timer)
      request.current?.abort()
      request.current = null
    }
  }, [run, scripted])

  useEffect(() => {
    if (!thread) return
    const progress = negotiationProgress(thread, scripted)
    report(failed ? { ...progress, summary: 'Sprawdź stan rozmowy', busy: false } : progress)
  }, [thread, failed, scripted])

  useEffect(() => {
    if (frozen || pending || failed || thread?.stage !== 'waiting' || !thread.replyAt) return
    const delay = Math.max(300, Date.parse(thread.replyAt) - Date.now())
    const timer = window.setTimeout(() => void run({ kind: 'status', id: thread.id }, thread), delay)
    return () => clearTimeout(timer)
  }, [thread, pending, failed, run, frozen])

  function offer() {
    if (!thread?.draft || pending || failed || frozen) return
    void run({ kind: 'send', id: thread.id, revision: thread.revision,
      amountGrosz: thread.draft.amountGrosz, confirmed: true }, thread)
  }

  async function close() {
    if (!thread || thread.stage === 'closed' || failed) return onClose()
    const closed = await run({ kind: 'close', id: thread.id, revision: thread.revision }, thread)
    if (closed) onClose()
  }

  const agreed = thread?.agreedGrosz
  const draft = thread?.draft
  return (
    <section className="negotiation" aria-label="Negocjacje" data-stage={thread?.stage} data-paused={paused} data-guided={scripted}>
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
              <p role="alert">{failure}</p>
              {!guided && <button type="button" className="neg-action" disabled={!!pending}
                onClick={() => void run(thread ? { kind: 'status', id: thread.id } : start)}>
                <RefreshCw aria-hidden />{thread ? 'Sprawdź rozmowę' : 'Spróbuj ponownie'}
              </button>}
            </div>
          ) : !thread ? <p role="status" className="neg-loading">
            <LoaderCircle className="neg-spinner" aria-hidden />Przygotowuję propozycję…
          </p>
            : draft ? (
              <Draft key={thread.revision} draft={draft} round={thread.messages.length / 2 + 1}
                rounds={thread.maxRounds} pending={pending} guided={scripted} frozen={frozen} offer={offer} />
            ) : thread.stage === 'closed' && guided && thread.risk ? (
              <div className="neg-finish neg-risk">
                <div role="status">
                  <strong><ShieldAlert aria-hidden />Przelew zablokowany</strong>
                  <p>{thread.risk.reason} · +{pln(thread.risk.extraGrosz)}</p>
                </div>
                <button className="neg-action" type="button" data-show="blocked" disabled={frozen || advanced}
                  onClick={() => { setAdvanced(true); guided.onRisk(thread) }}>Porównaj oferty</button>
              </div>
            ) : thread.stage === 'closed' && (
              <div className="neg-finish">
                <div role="status">
                  <strong>{agreed !== undefined
                    ? <><CircleCheck aria-hidden />Uzgodniono {pln(agreed)}</>
                    : 'Zakończono bez porozumienia'}</strong>
                  <p>{guided ? 'Zakup wymaga potwierdzenia.' : 'Bez zakupu.'}</p>
                </div>
                <button className="neg-action" type="button" onClick={onClose}><Check aria-hidden />Gotowe</button>
              </div>
            )}
        </div>
      </div>
    </section>
  )
}
