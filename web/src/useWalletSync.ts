import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Snapshot } from '../../shared/shop.ts'
import { api } from './api.ts'
import type { Operation } from './useOperation.ts'

export type WalletChange = 'request' | 'result' | 'market' | 'session' | 'ideas'
type Notify = (change: WalletChange) => void
type View = {
  snapshot: Snapshot | undefined
  operation: Pick<Operation, 'phase' | 'result' | 'clear'>
  update: (next: Snapshot) => void
  reload: () => void
  onRemoteRequest?: (() => void) | undefined
}

// Each tab reads its own authenticated state. Messages carry no account, text,
// amounts, proposal identifiers or details of the other tab's operation.
export function createWalletSync(current: () => View, read = api.state) {
  let reading: AbortController | undefined
  let pending = false
  let invalidated: string | undefined

  function reset() {
    reading?.abort()
    reading = undefined
    pending = false
    invalidated = undefined
  }

  function reload() {
    reset()
    current().reload()
  }

  async function refresh(before: Snapshot): Promise<void> {
    reading?.abort()
    const task = new AbortController()
    reading = task
    pending = false
    let next: Snapshot
    try {
      next = await read(task.signal)
    } catch {
      // Do not leave an unverified confirmation available after a failed read.
      if (!task.signal.aborted && current().operation.result?.proposal) current().operation.clear()
      return
    } finally {
      if (reading === task) reading = undefined
    }
    if (task.signal.aborted) return
    const view = current()
    if (before !== view.snapshot || view.operation.phase) {
      pending = true
      return settle()
    }
    if (next.wallet.user !== before.wallet.user) return reload()

    // /market changes prices without consuming consent or adding an event.
    // A failed attempt against an already gone ID also leaves other proposals alone.
    const result = view.operation.result
    if (result?.proposal && next.events.find(e => e.reason !== 'PROPOSAL_GONE')?.id !== result.evidence.id) {
      view.operation.clear()
    }
    view.update(next)
  }

  function settle(): Promise<void> | undefined {
    const { snapshot, operation } = current()
    if (!snapshot || operation.phase) {
      // Let the local operation finish its own write and state read first.
      if (reading) {
        reading.abort()
        reading = undefined
        pending = true
      }
      return
    }
    if (invalidated) {
      if (operation.result?.proposal?.id === invalidated) operation.clear()
      invalidated = undefined
    }
    return pending ? refresh(snapshot) : undefined
  }

  function receive(change: unknown) {
    if (change === 'session') return reload()
    // Completing a read-only search must not dismiss a checkout in progress.
    // A pending write will fetch its own current account state.
    if (change === 'ideas') {
      const { operation } = current()
      if (operation.result?.proposal || operation.phase || reading || pending) return
      pending = true
      return settle()
    }
    // Ordinary requests invalidate previous consent when they start.
    if (change === 'request') {
      const view = current()
      invalidated = view.operation.result?.proposal?.id
      // Stop an automatic follow-up immediately, even during a local write.
      view.onRemoteRequest?.()
    } else if (change === 'result' || change === 'market') pending = true
    else return
    return settle()
  }

  return { receive, settle, reset }
}

const channelName = 'encore-wallet'

export function useWalletSync(
  snapshot: View['snapshot'], operation: View['operation'], update: View['update'], reload: View['reload'],
  onRemoteRequest?: View['onRemoteRequest'],
): Notify {
  const view = useRef<View>({ snapshot, operation, update, reload, onRemoteRequest })
  const [sync] = useState(() => createWalletSync(() => view.current))
  const channel = useRef<BroadcastChannel | null>(null)

  useLayoutEffect(() => {
    view.current = { snapshot, operation, update, reload, onRemoteRequest }
    void sync.settle()
  })

  useEffect(() => {
    let bus: BroadcastChannel | null = null
    try {
      bus = new BroadcastChannel(channelName)
    } catch {
      // Some browser privacy settings block access even when the API exists.
    }
    if (bus) bus.onmessage = event => { void sync.receive(event.data) }
    channel.current = bus
    const storage = (event: StorageEvent) => {
      if (event.key === channelName) void sync.receive(event.newValue)
    }
    const resume = (event: PageTransitionEvent) => {
      if (event.persisted) void sync.receive('session')
    }
    if (!bus) window.addEventListener('storage', storage)
    window.addEventListener('pageshow', resume)
    return () => {
      sync.reset()
      bus?.close()
      channel.current = null
      window.removeEventListener('storage', storage)
      window.removeEventListener('pageshow', resume)
    }
  }, [sync])

  return useCallback<Notify>(change => {
    if (change === 'session') sync.reset()
    if (change === 'ideas') void sync.receive('ideas')
    if (channel.current) channel.current.postMessage(change)
    else {
      try {
        localStorage.setItem(channelName, change)
        localStorage.removeItem(channelName)
      } catch {
        // A browser blocking both transports can still use the current tab.
      }
    }
  }, [sync])
}
