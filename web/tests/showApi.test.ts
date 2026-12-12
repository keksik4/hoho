import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import type { Negotiation, NegotiationAction } from '../../shared/negotiation.ts'
import type { ShowAction, ShowResult } from '../../shared/show.ts'
import type { RequestBody, Result, Snapshot } from '../../shared/shop.ts'
import { api, showApi } from '../src/api.ts'
import { finishShow, speakerRequest } from '../src/showPlan.ts'

const max: Snapshot = { wallet: { user: 'max', items: [] }, products: [], offers: [], events: [] }
const ola: Snapshot = { ...max, wallet: { user: 'ola', items: [] } }
const purchase: RequestBody = { message: 'Sprawdź cenę.', intent: { kind: 'buy', productId: 'headphones', limitGrosz: 20_000 } }
const response: Result = {
  decision: 'review', signals: [], explanation: 'Zapytanie testowe.',
  evidence: { id: 'evt', action: 'assist', time: '2026-12-12T10:00:00Z', reason: 'NO_MATCH', decision: 'review', writes: 0 },
}
const stopped: Result = {
  decision: 'deny', signals: [], explanation: 'Warunki uległy zmianie.',
  evidence: { ...response.evidence, action: 'buy', reason: 'TERMS_CHANGED', decision: 'deny' },
}
const prepare = { kind: 'prepare', productId: 'jbl-flip-7', limitGrosz: 29_000 } as const satisfies NegotiationAction
const draft: Negotiation = {
  productId: prepare.productId, limitGrosz: prepare.limitGrosz, id: '72e19d6b-698d-472c-9343-ba5efe5a692d',
  revision: 1, simulated: true, stage: 'draft', title: 'JBL Flip 7', seller: 'Kuba', area: 'Warszawa',
  distanceKm: 2.4, condition: 'Używany', askingGrosz: 32_000, referenceGrosz: 39_999, targetGrosz: 28_000,
  maxRounds: 2, messages: [], draft: { text: 'Czy wystarczy 250 zł?', amountGrosz: 25_000 },
  suggestion: 'send', explanation: 'Propozycja testowa.',
}
const reserve = { kind: 'reserve', ticketId: 'SF-205', version: 1, priceGrosz: 0 } as const satisfies ShowAction
const consent = {
  stage: 'consent', proposalId: 'c32dc97d-b55e-4828-af4e-36c87e7ac9f9', title: 'Summer Festival · Strefa koncertowa A',
  totalGrosz: 0, simulated: true,
} as const satisfies ShowResult
const yes = { kind: 'confirm', proposalId: consent.proposalId, confirmed: true } as const satisfies ShowAction
const order = {
  stage: 'completed', orderId: '429492c9-dc18-4330-aa73-79f41d26611e', title: consent.title, totalGrosz: 0, simulated: true,
} as const satisfies ShowResult

// No request leaves this test process. Inspect both method and payload so a
// correct path cannot hide a request for the other account or payment method.
function capture(t: TestContext, reply: (index: number, options: RequestInit) => Response | Promise<Response>) {
  const calls: { path: string; method: string | undefined; body?: unknown }[] = []
  t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, options: RequestInit = {}) => {
    const body = options.body
    const index = calls.push({ path: String(input), method: options.method, ...(typeof body === 'string' ? { body: JSON.parse(body) } : {}) }) - 1
    assert.equal(options.cache, 'no-store')
    assert.equal(options.credentials, 'same-origin')
    if (body !== undefined) assert.equal(new Headers(options.headers).get('content-type'), 'application/json')
    return reply(index, options)
  })
  return calls
}

test('klient pokazu i klient zwykły zachowują własne ścieżki także przy przeplataniu wywołań', async t => {
  const replies: unknown[] = []
  const expected: ReturnType<typeof capture> = []
  const calls = capture(t, index => Response.json(replies[index]))
  for (const [client, root, body, session, id, method] of [
    [showApi, '/api/show/', speakerRequest, ola, 'show-proposal', 'gift'],
    [api, '/api/', purchase, max, 'ordinary-proposal', 'visa'],
  ] as const) {
    const check = async (path: string, payload: object | undefined, reply: unknown, run: () => Promise<unknown>) => {
      expected.push({ path: root + path, method: payload ? 'POST' : 'GET', ...(payload ? { body: payload } : {}) })
      replies.push(reply)
      assert.deepEqual(await run(), reply)
      assert.deepEqual(calls, expected)
    }
    await check('state', undefined, max, client.state)
    await check('reset', {}, max, client.reset)
    await check('agent', body, body === speakerRequest ? response : stopped, () => client.agent(body))
    await check('negotiation', prepare, draft, () => client.negotiate(prepare))
    await check('session', { user: session.wallet.user }, session, () => client.session(session.wallet.user))
    await check('market', { proposalId: id }, session, () => client.market(id))
    const giftItemId = method === 'gift' ? 'G200' : undefined
    await check('confirm', { proposalId: id, method, ...(giftItemId && { giftItemId }) }, stopped,
      () => client.confirm(id, method, giftItemId))
    await check('cancel', { proposalId: id }, stopped, () => client.cancel(id))
  }
})

test('odwrotna kolejność odpowiedzi i anulowanie pokazu nie zmieniają trwającej zwykłej prośby', async t => {
  const slow = Promise.withResolvers<Response>()
  const calls = capture(t, (index, options) => {
    if (index === 0) return slow.promise
    if (index === 1) return Response.json(response)
    return new Promise((_, reject) => {
      options.signal!.addEventListener('abort', () => reject(new DOMException('Przerwano', 'AbortError')), { once: true })
    })
  })
  const live = api.agent(purchase)
  assert.deepEqual(await showApi.agent(speakerRequest), response)
  const controller = new AbortController()
  const pending = finishShow(reserve, controller.signal)
  controller.abort()
  await assert.rejects(pending)
  slow.resolve(Response.json(stopped))
  assert.deepEqual(await live, stopped)
  assert.deepEqual(calls, [
    { path: '/api/agent', method: 'POST', body: purchase },
    { path: '/api/show/agent', method: 'POST', body: speakerRequest },
    { path: '/api/show/finish', method: 'POST', body: reserve },
  ])
})

test('SF-205 wymaga odrębnej zgody. Samo otrzymanie podsumowania nie wysyła potwierdzenia', async t => {
  const calls = capture(t, index => Response.json(index ? order : consent))
  const { signal } = new AbortController()
  const pending = await finishShow(reserve, signal)
  assert.deepEqual(pending, consent)
  assert.equal(pending.stage, 'consent')
  assert.deepEqual(calls, [{ path: '/api/show/finish', method: 'POST', body: reserve }])
  assert.deepEqual(await finishShow(yes, signal, pending), order)
  assert.deepEqual(calls[1], { path: '/api/show/finish', method: 'POST', body: yes })
  assert.equal(calls.length, 2)
})

test('nieoczekiwany etap, błąd lub zmieniona odpowiedź nie powodują potwierdzenia, próby ponownej ani przejścia do sklepu', async t => {
  const replies = [
    Response.json(order), Response.json({ ...consent, totalGrosz: 1 }), Response.json({ ...consent, simulated: false }),
    Response.json({ error: 'Wygasła zgoda' }, { status: 409 }), Response.json(response), new Response(''),
    Response.json({ ...order, title: 'Inny sektor' }), Response.json({ ...order, totalGrosz: 1 }),
  ]
  const calls = capture(t, index => replies[index]!)
  const { signal } = new AbortController()
  for (let i = 0; i < replies.length; i++) {
    const confirm = i >= replies.length - 2
    const action = confirm ? yes : reserve
    await assert.rejects(finishShow(action, signal, confirm ? consent : undefined))
    assert.equal(calls.length, i + 1)
    assert.deepEqual(calls[i], { path: '/api/show/finish', method: 'POST', body: action })
  }
})
