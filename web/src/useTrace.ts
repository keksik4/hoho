import { useEffect, useState } from 'react'
import { watchTrace } from '../../shared/trace.ts'
import type { TraceStep } from '../../shared/trace.ts'
import type { Account } from './logic.ts'

// Tabs share the session's stream. When a run cannot be identified, the
// inspector falls back to checks from the local HTTP response.
export function createTraceCapture(publish: (steps: TraceStep[]) => void) {
  let active: { action: TraceStep['action']; steps: TraceStep[]; waiting: boolean } | undefined

  function reset() {
    active = undefined
    publish([])
  }

  function begin(action: TraceStep['action']) {
    active = { action, steps: [], waiting: true }
    publish([])
  }

  function conflict() {
    if (active?.waiting) reset()
  }

  function end() {
    if (!active) return
    const last = active.steps.at(-1)
    if (!last || last.phase === 'finish') active = undefined
    else active.waiting = false // Only late steps of the already selected run may arrive.
  }

  function receive(step: TraceStep) {
    if (!active || active.action !== step.action) return
    const last = active.steps.at(-1)
    if (!last) {
      if (step.phase !== 'start' || step.seq !== 1 || !step.runId) return
    } else {
      if (step.runId !== last.runId) {
        // Even a fast first finish is ambiguous while the request is pending.
        if (step.phase === 'start') conflict()
        return
      }
      if (last.phase === 'finish' || step.seq <= last.seq) return
      if (step.phase === 'start' || step.seq !== last.seq + 1) return reset()
    }
    active.steps = [...active.steps, step]
    publish(active.steps)
    if (step.phase === 'finish' && !active.waiting) active = undefined
  }

  function disconnect() {
    if (active && active.steps.at(-1)?.phase !== 'finish') reset()
  }

  return { begin, receive, end, reset, conflict, disconnect }
}

export function useTrace(user?: Account, show = false) {
  const [entries, setEntries] = useState<TraceStep[]>([])
  const [connected, setConnected] = useState(false)
  const [capture] = useState(() => createTraceCapture(setEntries))

  useEffect(() => {
    capture.reset()
    setConnected(false)
    if (!user) return
    let disposed = false
    const stream = show ? watchShowTrace : watchTrace
    const unsub = stream(entry => {
      if (!disposed) capture.receive(entry)
    }, ready => {
      if (disposed) return
      if (!ready) capture.disconnect()
      setConnected(ready)
    })
    return () => { disposed = true; unsub() }
  }, [user, capture, show])
  const { begin, reset, end, conflict } = capture
  return { entries, connected, begin, reset, end, conflict }
}

export type Trace = ReturnType<typeof useTrace>

const watchShowTrace: typeof watchTrace = (step, ready) => {
  const source = new EventSource('/api/show/trace')
  source.onopen = () => ready?.(true)
  source.onerror = () => ready?.(false)
  source.onmessage = event => {
    let value: TraceStep
    try { value = JSON.parse(event.data) } catch { return }
    if (value && typeof value.label === 'string' && typeof value.value === 'string' &&
      typeof value.runId === 'string' && Number.isInteger(value.seq) && value.seq > 0) step(value)
  }
  return () => source.close()
}
