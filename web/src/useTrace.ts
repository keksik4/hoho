import { useEffect, useRef, useState } from 'react'
import { watchTrace } from '../../shared/trace.ts'
import type { TraceStep } from '../../shared/trace.ts'
import type { Account } from './logic.ts'

export function useTrace(user?: Account) {
  const [entries, setEntries] = useState<TraceStep[]>([])
  const [connected, setConnected] = useState(false)
  const expected = useRef<TraceStep['action'] | null>(null)
  const run = useRef<string | null>(null)

  function begin(action: TraceStep['action'] | null) {
    expected.current = action
    run.current = null
    setEntries([])
  }

  useEffect(() => {
    setConnected(false)
    if (!user) return
    let disposed = false
    const unsub = watchTrace(entry => {
      if (disposed || !expected.current) return
      if (entry.phase === 'start' && entry.action === expected.current && !run.current) run.current = entry.runId
      if (entry.runId !== run.current) return
      setEntries(old => entry.seq > (old.at(-1)?.seq ?? 0) ? [...old, entry] : old)
      if (entry.phase === 'finish') expected.current = null
    }, ready => { if (!disposed) setConnected(ready) })
    return () => { disposed = true; unsub() }
  }, [user])
  return { entries, connected, begin, reset: () => begin(null) }
}

export type Trace = ReturnType<typeof useTrace>
