import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import test, { type TestContext } from 'node:test';
import { BrowserConnections, verifyModel } from '../../api/browser-connection.ts';
import type { Analyzer } from '../../api/claude.ts';
import { ClientError } from '../../api/contracts.ts';
import { api } from '../../api/http.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import { listings } from '../../api/tickets.ts';

const model = 'claude-sonnet-5-5';
const synthetic = () => ['sk', 'ant', 'offline', randomUUID()].join('-');
const connect = (key: string) => ({ action: 'connect', key });
const disconnect = { action: 'disconnect' };
const sample = listings().find(o => o.id === 'verified')!;
const verifyTicket = { message: 'Sprawdź ofertę', intent: { kind: 'verify', offerId: sample.id, text: sample.text } };

function isolate(t: TestContext) {
  const local = globalThis.fetch.bind(globalThis);
  const outbound = t.mock.method(globalThis, 'fetch', () => assert.fail('Test działa tylko lokalnie.'));
  t.after(() => assert.equal(outbound.mock.callCount(), 0));
  return local;
}

test('sprawdzenie modelu pobiera tylko jego metadane pod stałym adresem, bez przekierowań', async t => {
  isolate(t);
  const key = synthetic();
  let called = 0;
  const valid = await verifyModel(key, model, async (input, init) => {
    called++;
    const req = new Request(input, init);
    assert.equal(req.url, 'https://api.anthropic.com/v1/models/' + model);
    assert.equal(req.method, 'GET');
    assert.equal(req.body, null);
    assert.equal(req.redirect, 'error');
    assert.equal(req.cache, 'no-store');
    assert.ok(req.headers.get('x-api-key') === key);
    assert.equal(req.headers.get('anthropic-version'), '2023-06-01');
    assert.ok(init?.signal && !init.signal.aborted);
    return Response.json({ id: model });
  });
  assert.equal(called, 1);
  assert.equal(valid, true);
  assert.equal(await verifyModel(key, model, async () => Response.json({ id: 'other' })), false);
  for (const status of [401, 403, 404]) {
    assert.equal(await verifyModel(key, model, async () => new Response(key, { status })), false);
  }
});

test('limit czasu, błąd dostawcy i niepoprawne dane nie ujawniają klucza ani odpowiedzi dostawcy', async t => {
  isolate(t);
  const key = synthetic();
  const controller = new AbortController();
  const timeout = t.mock.method(AbortSignal, 'timeout', () => controller.signal);
  let aborted = false;
  const safe = (error: unknown) => error instanceof ClientError && error.status === 503 && !error.message.includes(key);
  await assert.rejects(verifyModel(key, model, async (_input, init) => {
    controller.abort(new Error(key));
    aborted = init?.signal?.aborted === true;
    init?.signal?.throwIfAborted();
    return Response.json({ id: model });
  }), safe);
  assert.equal(aborted, true);
  assert.equal(timeout.mock.calls[0]?.arguments[0], 8000);
  timeout.mock.restore();
  await assert.rejects(verifyModel(key, model, async () => new Response(key, { status: 503 })), safe);
  await assert.rejects(verifyModel(key, model, async () => new Response(key)), safe);
});

async function fixture(t: TestContext, mode: 'local' | 'claude' = 'local', lifetime?: number) {
  const loopback = isolate(t);
  const db = new Registry(':memory:');
  const keys = [synthetic(), synthetic(), synthetic(), synthetic()] as const;
  const calls: string[] = [];
  let checks = 0;
  const analyze = (source: string): Analyzer => async () => {
    calls.push(source);
    return { action: 'verify', recommendation: 'proceed', concerns: [] };
  };
  const base = shop(db, analyze('base'));
  const browser = new BrowserConnections(async key => {
    checks++;
    if (key === keys[3]) throw new Error(key);
    return key === keys[0] || key === keys[1];
  }, key => shop(db, analyze(key === keys[0] ? 'first' : 'second'), undefined, undefined, undefined,
    undefined, undefined, base.traces), lifetime);
  const server = api(db, base, undefined, mode, browser);
  t.after(async () => {
    base.traces.close();
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
    db.close();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const origin = 'http://127.0.0.1:' + address.port;
  const setup = { origin, 'x-shohop-setup': '1' };
  async function send(path: string, cookie = '', body?: unknown, extra: Record<string, string> = setup) {
    const response = await loopback(origin + '/api/' + path, {
      redirect: 'error', headers: { cookie, 'content-type': 'application/json', ...extra },
      ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
    });
    const text = await response.text();
    const combined = text + JSON.stringify([...response.headers]);
    assert.ok(!keys.some(key => combined.includes(key)), 'Odpowiedź nie może zawierać klucza.');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return {
      status: response.status, mode: response.headers.get('x-shohop-analyzer'), data: JSON.parse(text) as unknown,
      cookie: response.headers.get('set-cookie')?.split(';')[0] ?? '',
    };
  }
  const first = await send('state');
  assert.equal(first.status, 200);
  assert.ok(first.cookie);
  return { send, setup, initial: first.cookie, calls, checks: () => checks,
    a: connect(keys[0]), b: connect(keys[1]), rejected: connect(keys[2]), error: connect(keys[3]) };
}

test('tylko lokalna sesja z dwoma nagłówkami i poprawnym żądaniem może zmienić model', async t => {
  const { send, setup, initial, a, checks } = await fixture(t);
  const change = (headers: Record<string, string>) => send('connection', initial, a, headers);
  assert.equal((await send('connection', '', a)).status, 401);
  for (const headers of [{}, { origin: setup.origin }, { 'x-shohop-setup': '1' },
    { ...setup, origin: 'https://example.invalid' }, { ...setup, 'sec-fetch-site': 'cross-site' }]) {
    assert.equal((await change(headers)).status, 403);
  }
  assert.equal((await change({ ...setup, 'content-type': 'text/plain' })).status, 415);
  for (const body of [connect('krótki'), { ...a, url: 'https://example.invalid' }, { ...disconnect, key: a.key }]) {
    assert.equal((await send('connection', initial, body)).status, 400);
  }
  assert.equal(checks(), 0);
  assert.equal((await send('state', initial)).mode, 'local');
});

test('własny model dotyczy jednej sesji i jej pokazu, stan pokazu pozostaje oddzielny', async t => {
  const { send, initial, calls, a } = await fixture(t);
  const second = (await send('state')).cookie;
  const old = (await send('state', initial)).data;
  const connected = await send('connection', initial, a);
  assert.equal(connected.status, 200);
  assert.equal(connected.mode, 'session');
  assert.deepEqual(connected.data, { mode: 'session' });
  assert.equal(connected.cookie, '');
  const show = await send('show/state', initial);
  assert.equal(show.mode, 'session');
  assert.ok(show.cookie);
  const both = show.cookie + '; ' + initial;
  assert.equal((await send('show/connection', both, disconnect)).status, 404);
  assert.equal((await send('show/agent', both, verifyTicket)).status, 200);
  assert.deepEqual((await send('state', initial)).data, old);
  const after = await send('show/state', both);
  assert.equal(after.status, 200);
  assert.notDeepEqual(after.data, show.data);
  assert.equal((await send('show/agent', show.cookie, verifyTicket)).mode, 'local');
  assert.equal((await send('agent', second, verifyTicket)).mode, 'local');
  assert.equal((await send('agent', initial, verifyTicket)).mode, 'session');
  assert.deepEqual(calls, ['first', 'base', 'base', 'first']);
  assert.equal((await send('connection', initial, disconnect)).mode, 'local');
  assert.equal((await send('show/agent', both, verifyTicket)).mode, 'local');
  assert.equal(calls.at(-1), 'base');
});

test('błędna zamiana zachowuje działający model, poprawna go zastępuje, przełączenie osoby i reset odłączają', async t => {
  const { initial, a, b, rejected, error, calls, send } = await fixture(t);
  assert.equal((await send('connection', initial, a)).status, 200);
  assert.equal((await send('connection', initial, rejected)).status, 422);
  assert.equal((await send('connection', initial, error)).status, 500);
  await send('agent', initial, verifyTicket);
  assert.equal((await send('connection', initial, b)).status, 200);
  await send('agent', initial, verifyTicket);
  const switched = await send('session', initial, { user: 'ola' });
  assert.equal(switched.mode, 'local');
  assert.ok(switched.cookie && switched.cookie !== initial);
  assert.equal((await send('connection', initial, b)).status, 401);
  assert.equal((await send('agent', switched.cookie, verifyTicket)).status, 200);
  assert.equal((await send('connection', switched.cookie, a)).status, 200);
  const reset = await send('reset', switched.cookie, {});
  assert.equal(reset.mode, 'local');
  assert.ok(reset.cookie && reset.cookie !== switched.cookie);
  assert.equal((await send('agent', reset.cookie, verifyTicket)).status, 200);
  assert.deepEqual(calls, ['first', 'second', 'base', 'base']);
});

test('model zarządzany przez serwer odrzuca zmianę z przeglądarki bez sprawdzania klucza', async t => {
  const { initial, send, a, checks } = await fixture(t, 'claude');
  for (const body of [a, disconnect]) assert.equal((await send('connection', initial, body)).status, 404);
  assert.equal(checks(), 0);
  assert.equal((await send('state', initial)).mode, 'claude');
});

test('po wygaśnięciu sesja wraca do modelu lokalnego', async t => {
  const { initial, send, a, calls } = await fixture(t, 'local', 0);
  assert.equal((await send('connection', initial, a)).mode, 'session');
  assert.equal((await send('agent', initial, verifyTicket)).mode, 'local');
  assert.deepEqual(calls, ['base']);
});

test('spóźniona walidacja nie przywraca modelu po nowszym połączeniu ani po rozłączeniu', async t => {
  isolate(t);
  const db = new Registry(':memory:');
  const actor = db.open().session;
  const modelShop = shop(db, async () => assert.fail('Brak zapytania w tym teście.'));
  const first = synthetic();
  const pending = Promise.withResolvers<boolean>();
  const connections = new BrowserConnections(key => key === first ? pending.promise : Promise.resolve(true), () => modelShop);
  t.after(() => { connections.close(); modelShop.traces.close(); db.close(); });
  const slow = connections.connect(actor, first);
  await connections.connect(actor, synthetic());
  pending.resolve(true);
  await assert.rejects(slow, { status: 409 });
  assert.equal(connections.get(actor), modelShop);
  const stale = connections.connect(actor, synthetic());
  connections.disconnect(actor);
  await assert.rejects(stale, { status: 409 });
  assert.equal(connections.get(actor), undefined);
});
