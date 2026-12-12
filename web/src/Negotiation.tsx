import { useCallback, useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { Check, CheckCheck, CircleCheck, LockKeyhole, MessageCircle, PenLine, RefreshCw, Send, ShieldAlert, X } from 'lucide-react'
import type { Negotiation as Thread, NegotiationAction } from '../../shared/negotiation.ts'
import { api } from './api.ts'
import { formatMoney, pln } from './logic.ts'
import { negotiationProgress } from './negotiationState.ts'
import type { NegotiationProgress } from './negotiationState.ts'
import './negotiation.css'

type Props = {
  paused?: boolean
  onProgress: (progress: NegotiationProgress) => void
  onClose: () => void
}

const start = { kind: 'prepare', productId: 'jbl-flip-7', limitGrosz: 29_000 } as const

// The listing has no verified photo. This is a local illustration, never a seller's image.
function Speaker() {
  const id = useId()
  return (
    <svg className="neg-speaker" viewBox="0 0 260 152" role="img" aria-label="Ilustracja głośnika">
      <defs>
        <linearGradient id={id + '-cloth'} x2="0" y2="1">
          <stop stopColor="#942337" /><stop offset=".23" stopColor="#fb6260" />
          <stop offset=".56" stopColor="#d53340" /><stop offset="1" stopColor="#791e32" />
        </linearGradient>
        <pattern id={id + '-weave'} width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M1 1L2 2M4 4L5 5" stroke="#48152b" strokeWidth="2" strokeLinecap="round" />
          <path d="M0 5L2 3M4 2L5 1" stroke="#ffdad0" strokeWidth="1.2" />
        </pattern>
        <radialGradient id={id + '-shade'}>
          <stop stopColor="#481e32" stopOpacity=".25" /><stop offset="1" stopColor="#481e32" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="126" cy="134" rx="112" ry="15" fill={`url(#${id}-shade)`} />
      <g className="neg-speaker-body">
        <path d="M160 35C207-21 260 18 204 69" fill="none" stroke="#452435" strokeWidth="10" />
        <path d="M160 35C207-21 260 18 204 69" fill="none" stroke="#f59a63" strokeWidth="3" strokeDasharray="3 4" />
        <g transform="rotate(-11 128 78)">
          <rect x="26" y="31" width="209" height="97" rx="38" fill="#6b1e33" />
          <path d="M57 30H207Q180 80 207 128H57C20 123 19 34 57 30Z" fill={`url(#${id}-cloth)`} />
          <path d="M57 30H207Q180 80 207 128H57C20 123 19 34 57 30Z" fill={`url(#${id}-weave)`} opacity=".55" />
          <path d="M59 30C19 36 22 121 57 126M197 30C163 35 164 119 197 127" fill="none" stroke="#ff8073" strokeWidth="3" />
          <ellipse cx="204" cy="79" rx="29" ry="49" fill="#6b2334" />
          <ellipse cx="208" cy="78" rx="26" ry="47" fill="#dc4646" />
          <ellipse cx="210" cy="78" rx="22" ry="40" fill="#551e32" />
          <ellipse cx="213" cy="78" rx="18" ry="34" fill="#312331" />
          <path d="M210 50Q232 66 221 98M210 97Q200 84 204 63" fill="none" stroke="#594051" strokeWidth="3" />
          <path d="M78 77H95M148 77H163M155 69V85" stroke="#5b1727" strokeWidth="6" strokeLinecap="round" />
          <path d="M78 75H95M148 75H163M155 67V83" stroke="#ffb5a2" strokeWidth="4" strokeLinecap="round" />
          <path d="M115 65L130 76L115 87Z" fill="#ffe1ce" />
          <path d="M101 35H133" stroke="#761a2e" strokeWidth="5" strokeLinecap="round" />
        </g>
      </g>
      <path d="M41 14Q41 29 30 29Q41 29 41 44Q41 29 52 29Q41 29 41 14ZM234 98Q234 110 225 110Q234 110 234 122Q234 110 243 110Q234 110 234 98Z" fill="#d69020" />
    </svg>
  )
}

function Listing({ thread: n }: { thread: Thread }) {
  return (
    <div className="neg-listing">
      <Speaker />
      <div className="neg-description">
        <div className="neg-name"><h2>{n.title}</h2><strong><span className="sr-only">Cena z ogłoszenia </span>{pln(n.askingGrosz)}</strong></div>
        <p><b>{n.seller}</b> · {n.area} · {formatMoney.format(n.distanceKm)} km</p>
        <p>{n.condition}</p>
      </div>
      <dl className="neg-prices">
        <div><dt>Nowy od</dt><dd>{pln(n.referenceGrosz)}</dd></div>
        <div><dt>Cel negocjacji</dt><dd>{pln(n.targetGrosz)}</dd></div>
        <div><dt><LockKeyhole aria-hidden />Twój limit</dt><dd>{pln(n.limitGrosz)}</dd></div>
      </dl>
    </div>
  )
}

function Messages({ thread: n, waiting }: { thread: Thread; waiting: boolean }) {
  return (
    <div className="neg-log" role="log" aria-label="Rozmowa" aria-live="polite">
      {n.messages.map((message, index) => {
        const buyer = message.from === 'buyer'
        const excess = message.amountGrosz - n.limitGrosz
        return (
          <div key={index} data-from={message.from}>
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
      {waiting && <div className="neg-typing">{n.seller} pisze<span aria-hidden><i /><i /><i /></span></div>}
    </div>
  )
}

export function Negotiation({ paused = false, onProgress, onClose }: Props) {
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
        <span>Symulacja lokalna</span>
        <button type="button" onClick={close} disabled={!!thread && !!pending} aria-label="Zamknij negocjacje" title="Zamknij negocjacje">
          <X aria-hidden />
        </button>
      </header>
      <div className="neg-layout">
        {thread && <Listing thread={thread} />}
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
          ) : !thread ? <p role="status" className="neg-loading">Przygotowuję propozycję…</p>
            : draft ? (
              <div className="neg-draft" key={thread.revision}>
                <div className="neg-label"><PenLine aria-hidden />Wiadomość do zatwierdzenia
                  <span>{thread.messages.length / 2 + 1} z {thread.maxRounds}</span>
                </div>
                <p id={draftId} aria-live="polite">{draft.text}</p>
                <div className="neg-actions">
                  <small><LockKeyhole aria-hidden /><span>Limit widzisz tylko Ty. <br />Bez zakupu.</span></small>
                  <button type="button" className="neg-action" aria-describedby={draftId} disabled={!!pending} onClick={offer}>
                    {pending === 'send' ? 'Wysyłam…' : 'Zaproponuj ' + pln(draft.amountGrosz)}
                    <Send aria-hidden />
                  </button>
                </div>
              </div>
            ) : thread.stage === 'closed' && (
              <div className="neg-finish">
                <div role="status">
                  <strong>{agreed !== undefined
                    ? <><CircleCheck aria-hidden />Uzgodniono {pln(agreed)}</>
                    : 'Zakończono bez porozumienia'}</strong>
                  <p>Bez zakupu i bez płatności.</p>
                </div>
                <button className="neg-action" type="button" onClick={onClose}><Check aria-hidden />Gotowe</button>
              </div>
            )}
        </div>
      </div>
    </section>
  )
}
