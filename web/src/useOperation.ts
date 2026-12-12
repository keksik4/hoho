import { useEffect, useRef, useState } from 'react'
import type { RequestBody, Result, Snapshot } from '../../shared/contract.ts'
import { api, describeError, latestRequest } from './api.ts'
import { matches } from './logic.ts'

export type Phase = 'agent' | 'cancel' | 'confirm'
type Command = { kind: 'agent'; body: RequestBody } | { kind: 'cancel' | 'confirm'; id: string }

export function useOperation(snapshot: Snapshot | undefined, update: (next: Snapshot) => void) {
  const [requests] = useState(latestRequest)
  const [phase, setPhase] = useState<Phase>()
  const [result, setResult] = useState<Result>()
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(false)
  const lock = useRef(false)
  useEffect(() => requests.cancel, [requests])

  function clear() {
    requests.cancel()
    lock.current = false
    setResult(undefined)
    setPhase(undefined)
    setError('')
    setRefresh(false)
  }

  async function run(command: Command) {
    if (!snapshot || lock.current || refresh) return
    lock.current = true
    const task = requests.begin()
    setPhase(command.kind)
    setError('')
    if (command.kind === 'agent') setResult(undefined)
    let answered = false
    try {
      const answer = command.kind === 'agent'
        ? await api.agent(command.body, task.signal) : await api[command.kind](command.id)
      answered = true
      if (!task.current()) return
      const next = await api.state(task.signal)
      if (!task.current()) return
      update(next)
      if (next.wallet.user !== snapshot.wallet.user) {
        clear()
        return
      }
      if (answer.proposal && (command.kind !== 'agent' || !matches(answer.proposal, command.body.intent, next))) {
        throw new Error('Dane propozycji i rejestru się różnią. Odśwież portfel i poproś o nową propozycję.')
      }
      setResult(answer)
    } catch (reason) {
      if (!task.current()) return
      // An interrupted confirmation may already have committed. Never replay it.
      const uncertain = answered || command.kind !== 'agent'
      setRefresh(uncertain)
      setResult(undefined)
      setError((uncertain ? 'Sprawdź aktualny stan portfela. ' : '') + describeError(reason))
    } finally {
      if (task.current()) {
        setPhase(undefined)
        lock.current = false
      }
    }
  }

  function resolve(choice: 'confirm' | 'cancel') {
    if (result?.proposal) void run({ kind: choice, id: result.proposal.id })
  }

  return {
    result, phase, error, refresh, clear, resolve,
    ask: (body: RequestBody) => void run({ kind: 'agent', body }),
    writing: phase === 'confirm' || phase === 'cancel',
  }
}

export type Operation = ReturnType<typeof useOperation>
