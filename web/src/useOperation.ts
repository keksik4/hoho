import { useEffect, useRef, useState } from 'react'
import type { CheckoutMethod } from './checkout.ts'
import type { CatalogItem, Receipt, RequestBody, Result, Snapshot } from '../../shared/shop.ts'
import { api, describeError, latestRequest } from './api.ts'
import { createGiftSearch, type GiftSlot } from './giftSearch.ts'
import { matches } from './logic.ts'
import type { WalletChange } from './useWalletSync.ts'
import type { Trace } from './useTrace.ts'

type Command = { kind: 'agent'; body: RequestBody } | { kind: 'cancel' | 'confirm' | 'market'; id: string; method?: CheckoutMethod; giftItemId?: string }
export type Phase = Command['kind']

export function useOperation(
  snapshot: Snapshot | undefined, update: (next: Snapshot) => void, trace: Trace, notify: (change: WalletChange) => void,
  client: typeof api = api,
  onPurchase?: (receipt: Receipt) => void,
) {
  const [requests] = useState(latestRequest)
  const [slots, setSlots] = useState<GiftSlot[]>([])
  const [search] = useState(() => createGiftSearch(setSlots))
  const [person, selectPerson] = useState(0)
  const [phase, setPhase] = useState<Phase>()
  const [result, setResult] = useState<Result>()
  const [listingIndex, focusListing] = useState(0)
  const [sourceItem, setSourceItem] = useState<CatalogItem>()
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(false)
  const [submitted, setSubmitted] = useState<RequestBody>()
  const [syncing, setSyncing] = useState(false)
  const active = !submitted && !phase && !result && !error ? slots[person] : undefined
  const displayed = active?.result ?? result
  const focusItem = displayed?.catalog?.items[listingIndex] ?? displayed?.catalog?.items[0] ?? sourceItem
  const lock = useRef(false)
  useEffect(() => () => { requests.cancel(); search.dispose() }, [requests, search])

  function resetOperation() {
    trace.reset()
    requests.cancel()
    lock.current = false
    setResult(undefined)
    setSourceItem(undefined)
    focusListing(0)
    setPhase(undefined)
    setError('')
    setRefresh(false)
    setSubmitted(undefined)
    setSyncing(false)
  }

  function clear() {
    search.cancel()
    selectPerson(0)
    resetOperation()
  }

  function startGifts(bodies: RequestBody[]) {
    if (!snapshot || lock.current || slots.length || refresh || result?.proposal) return
    // Parallel runs share an SSE connection without a per-recipient key. Use
    // the checks from each HTTP reply rather than attributing another run to it.
    resetOperation()
    selectPerson(0)
    const single = bodies.length === 1
    if (single) trace.begin('assist')
    const started = search.start(bodies, () => {
      if (single) trace.end()
      notify('ideas')
    })
    if (single && !started) trace.reset()
  }

  function choosePerson(index: number) {
    if (!active || !slots[index] || index === person) return
    focusListing(0)
    selectPerson(index)
  }

  function retryGift() {
    if (!active || lock.current || active.status !== 'error') return
    const single = slots.length === 1
    if (single) trace.begin('assist')
    const started = search.retry(person, () => {
      if (single) trace.end()
      notify('ideas')
    })
    if (single && !started) trace.reset()
  }

  function returnToGifts() {
    if (slots.length && !lock.current && !result?.proposal && !refresh) resetOperation()
  }

  async function run(command: Command) {
    if (!snapshot || lock.current || refresh) return
    lock.current = true
    const readOnly = command.kind === 'agent' && command.body.intent.kind === 'assist' && !!command.body.intent.inspiration
    const task = requests.begin()
    trace.begin(command.kind === 'agent' ? command.body.intent.kind : command.kind)
    setPhase(command.kind)
    setError('')
    if (command.kind === 'agent') {
      const intent = command.body.intent
      const productId = intent.kind === 'buy' ? intent.productId : intent.kind === 'transfer' ? intent.giftProductId : undefined
      setSourceItem(productId && focusItem?.id === productId ? focusItem : displayed?.catalog?.items.find(i => i.id === productId))
      focusListing(0)
      setResult(undefined)
      setSubmitted(command.body)
      if (!readOnly) notify('request')
    }
    let answered = false
    try {
      if (command.kind === 'market') {
        const next = await client.market(command.id)
        if (!task.current()) return
        // Keep the *original* proposal visible for the explicit price-change trial.
        if (next.wallet.user !== snapshot.wallet.user) clear()
        update(next)
        return
      }
      const answer = command.kind === 'agent'
        ? await client.agent(command.body, task.signal) : command.kind === 'confirm'
          ? await client.confirm(command.id, command.method, command.giftItemId)
          : await client.cancel(command.id)
      answered = true
      if (!task.current()) return
      setSyncing(true)
      const next = await client.state(task.signal)
      if (!task.current()) return
      update(next)
      if (next.wallet.user !== snapshot.wallet.user) {
        clear()
        return
      }
      if (answer.proposal && (command.kind !== 'agent' || !matches(answer.proposal, command.body.intent, next, answer.product))) {
        throw new Error('Dane propozycji i rejestru się różnią. Odśwież portfel i poproś o nową propozycję.')
      }
      if (onPurchase && command.kind === 'confirm' && answer.decision === 'allow' && answer.evidence.reason === 'PURCHASED') {
        const paid = answer.receipt
        const stored = paid && next.receipts?.find(row => row.orderId === paid.orderId && row.paidAt === paid.paidAt &&
          row.totalGrosz === paid.totalGrosz && row.merchant === paid.merchant && row.method === paid.method)
        if (!stored) throw new Error('Nie udało się potwierdzić paragonu w historii.')
        onPurchase(stored)
        return
      }
      setResult(answer)
    } catch (reason) {
      if (!task.current()) return
      if (!answered) trace.reset()
      // An interrupted confirmation may already have committed. Never replay it.
      const uncertain = answered || command.kind !== 'agent'
      setRefresh(uncertain)
      setResult(undefined)
      setError((uncertain ? 'Sprawdź aktualny stan portfela. ' : '') + describeError(reason))
    } finally {
      notify(readOnly ? 'ideas' : command.kind === 'market' ? 'market' : 'result')
      if (task.current()) {
        trace.end()
        setPhase(undefined)
        setSyncing(false)
        lock.current = false
      }
    }
  }

  function resolve(choice: 'confirm' | 'cancel' | 'market', method?: CheckoutMethod, giftItemId?: string) {
    const offer = result?.proposal
    if (!offer || (choice === 'confirm' && offer.intent.kind === 'buy' && !method)) return
    void run({ kind: choice, id: offer.id, ...(method ? { method } : {}), ...(giftItemId ? { giftItemId } : {}) })
  }

  return {
    result: displayed, phase: active?.status === 'loading' ? 'agent' as const : phase,
    focusItem, focusListing, error: active?.error ?? error, refresh, clear, resolve, submitted: active?.request ?? submitted, syncing,
    family: { slots, person, active, start: startGifts, select: choosePerson, retry: retryGift, back: returnToGifts },
    ask: (body: RequestBody) => void run({ kind: 'agent', body }),
    writing: phase !== undefined && phase !== 'agent',
  }
}

export type Operation = ReturnType<typeof useOperation>
