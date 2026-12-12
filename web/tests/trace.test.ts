import test from 'node:test'
import assert from 'node:assert/strict'
import type { TraceStep } from '../../shared/trace.ts'
import { createTraceCapture } from '../src/useTrace.ts'

function step(runId: string, seq: number, phase: TraceStep['phase'], action: TraceStep['action'] = 'buy'): TraceStep {
  return { runId, seq, phase, action, source: 'request', label: 'Sesja', value: 'Test', elapsedMs: seq, status: 'pass' }
}

function tab() {
  let visible: TraceStep[] = []
  const capture = createTraceCapture(steps => { visible = steps })
  return { ...capture, visible: () => visible.map(s => s.runId + ':' + s.seq) }
}

test('only a matching start opens a trace and duplicate or unrelated events cannot alter its sequence', () => {
  const t = tab()
  t.receive(step('other', 1, 'start'))
  t.begin('buy')
  t.receive(step('other', 1, 'start', 'verify'))
  t.receive(step('old', 2, 'finish'))
  t.receive(step('', 1, 'start'))
  t.receive(step('broken', 2, 'start'))
  assert.deepEqual(t.visible(), [])
  t.receive(step('mine', 1, 'start'))
  t.receive(step('mine', 2, 'step'))
  t.receive(step('mine', 2, 'step'))
  t.receive(step('old', 3, 'finish'))
  t.receive(step('mine', 3, 'finish'))
  t.receive(step('mine', 4, 'step'))
  t.end()
  t.conflict()
  t.disconnect()
  t.receive(step('later', 1, 'start'))
  assert.deepEqual(t.visible(), ['mine:1', 'mine:2', 'mine:3'])
})

test('two competing starts discard the ambiguous trace even if one has already finished', () => {
  for (const fast of [true, false]) {
    const t = tab()
    t.begin('buy')
    t.receive(step('first', 1, 'start'))
    if (fast) t.receive(step('first', 2, 'finish'))
    t.receive(step('second', 1, 'start'))
    t.receive(step('second', 2, 'finish'))
    t.receive(step('first', 2, 'finish'))
    t.end()
    assert.deepEqual(t.visible(), [])
    t.begin('buy')
    t.receive(step('next', 1, 'start'))
    assert.deepEqual(t.visible(), ['next:1'])
  }
})

test('a remote request invalidates pending evidence before or after a candidate start', () => {
  for (const started of [true, false]) {
    const t = tab()
    t.begin('buy')
    if (started) t.receive(step('first', 1, 'start'))
    t.conflict()
    t.receive(step('other', 1, 'start'))
    t.receive(step('first', 2, 'finish'))
    t.end()
    assert.deepEqual(t.visible(), [])
  }
})

test('HTTP completion admits a delayed finish only for the already captured run', () => {
  const t = tab()
  t.begin('confirm')
  t.receive(step('mine', 1, 'start', 'confirm'))
  t.end()
  t.receive(step('other', 1, 'start', 'confirm'))
  t.receive(step('other', 2, 'finish', 'confirm'))
  t.receive(step('mine', 2, 'finish', 'confirm'))
  assert.deepEqual(t.visible(), ['mine:1', 'mine:2'])
  t.begin('confirm')
  t.end()
  t.receive(step('late', 1, 'start', 'confirm'))
  t.receive(step('late', 2, 'finish', 'confirm'))
  assert.deepEqual(t.visible(), [])
})

test('reset and disconnection discard partial traces and a late response cannot restore one', () => {
  for (const method of ['reset', 'disconnect'] as const) {
    const t = tab()
    t.begin('buy')
    t.receive(step('old', 1, 'start'))
    t[method]()
    t.receive(step('old', 2, 'finish'))
    assert.deepEqual(t.visible(), [])
    t.begin('buy')
    t.receive(step('old', 2, 'finish'))
    t.receive(step('new', 1, 'start'))
    t.receive(step('old', 3, 'finish'))
    t.receive(step('new', 2, 'finish'))
    t.disconnect()
    assert.deepEqual(t.visible(), ['new:1', 'new:2'])
  }
})

test('a gap or repeated start in one run cannot produce apparently complete evidence', () => {
  for (const malformed of [step('mine', 3, 'finish'), step('mine', 2, 'start')]) {
    const t = tab()
    t.begin('buy')
    t.receive(step('mine', 1, 'start'))
    t.receive(malformed)
    t.receive(step('mine', 2, 'finish'))
    assert.deepEqual(t.visible(), [])
  }
})
