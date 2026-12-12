import { useEffect, useRef, useState } from 'react'
import type { CheckoutMethod } from './checkout.ts'
import type { CatalogItem, RequestBody, Result, Snapshot } from '../../shared/shop.ts'
import { api, describeError, latestRequest } from './api.ts'
import { matches } from './logic.ts'
import type { WalletChange } from './useWalletSync.ts'
import type { Trace } from './useTrace.ts'

type Command = { kind: 'agent'; body: RequestBody } | { kind: 'cancel' | 'confirm' | 'market'; id: string; method?: CheckoutMethod; giftItemId?: string }
export type Phase = Command['kind']

export function useOperation(
  snapshot: Snapshot | undefined, update: (next: Snapshot) => void, trace: Trace, notify: (change: WalletChange) => void,
) {
  const [requests] = useState(latestRequest)
  const [phase, setPhase] = useState<Phase>()
  const [result, setResult] = useState<Result>()
  const [listingIndex, focusListing] = useState(0)
  const [sourceItem, setSourceItem] = useState<CatalogItem>()
  const focusItem = result?.catalog?.items[listingIndex] ?? result?.catalog?.items[0] ?? sourceItem
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(false)
  const [submitted, setSubmitted] = useState<RequestBody>()
  const [syncing, setSyncing] = useState(false)
  const lock = useRef(false)
  useEffect(() => requests.cancel, [requests])

  function clear() {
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

  async function run(command: Command) {
    if (!snapshot || lock.current || refresh) return
    lock.current = true
    const task = requests.begin()
    trace.begin(command.kind === 'agent' ? command.body.intent.kind : command.kind)
    setPhase(command.kind)
    setError('')
    if (command.kind === 'agent') {
      const intent = command.body.intent
      const productId = intent.kind === 'buy' ? intent.productId : intent.kind === 'transfer' ? intent.giftProductId : undefined
      setSourceItem(productId && focusItem?.id === productId ? focusItem : result?.catalog?.items.find(i => i.id === productId))
      focusListing(0)
      setResult(undefined)
      setSubmitted(command.body)
      notify('request')
    }
    let answered = false
    try {
      if (command.kind === 'market') {
        const next = await api.market(command.id)
        if (!task.current()) return
        // Keep the *original* proposal visible for the explicit price-change trial.
        if (next.wallet.user !== snapshot.wallet.user) clear()
        update(next)
        return
      }
      const answer = command.kind === 'agent'
        ? await api.agent(command.body, task.signal) : command.kind === 'confirm'
          ? await api.confirm(command.id, command.method, command.giftItemId)
          : await api.cancel(command.id)
      answered = true
      if (!task.current()) return
      setSyncing(true)
      const next = await api.state(task.signal)
      if (!task.current()) return
      update(next)
      if (next.wallet.user !== snapshot.wallet.user) {
        clear()
        return
      }
      if (answer.proposal && (command.kind !== 'agent' || !matches(answer.proposal, command.body.intent, next, answer.product))) {
        throw new Error('Dane propozycji i rejestru się różnią. Odśwież portfel i poproś o nową propozycję.')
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
      notify(command.kind === 'market' ? 'market' : 'result')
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
    result, phase, focusItem, focusListing, error, refresh, clear, resolve, submitted, syncing,
    ask: (body: RequestBody) => void run({ kind: 'agent', body }),
    writing: phase !== undefined && phase !== 'agent',
  }
}

export type Operation = ReturnType<typeof useOperation>
