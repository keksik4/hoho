import assert from 'node:assert/strict';
import { once } from 'node:events';
import test, { type TestContext } from 'node:test';
import { CLIENT_CAPABILITIES_META_KEY, CLIENT_INFO_META_KEY, PROTOCOL_VERSION_META_KEY } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { api } from '../../api/http.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';

const query = 'Szukam niebieskich słuchawek Sony WH-CH720N do 400 zł';
const event = { query: 'Festiwal Alfa', city: 'Łódź' };
const source = { title: 'Festiwal Alfa w Łodzi', url: 'https://www.ebilet.pl/muzyka/festiwale/alfa?city=Lodz' };
const protocol = '2025-11-25';
const clientInfo = { name: 'local-test', version: '1' };
const toolResult = z.object({
  content: z.array(z.object({ type: z.literal('text'), text: z.string() })).length(1),
  structuredContent: z.looseObject({ status: z.string(), summary: z.string() }),
  isError: z.boolean().optional(),
});

async function setup(t: TestContext) {
  const loopback = globalThis.fetch.bind(globalThis);
  const outbound = t.mock.method(globalThis, 'fetch', () => assert.fail('Test tylko offline'));
  const registry = new Registry(':memory:');
  const actor = registry.open().session;
  const before = registry.snapshot(actor);
  const prompts: unknown[] = [];
  const events: string[] = [];
  const live = shop(registry, async input => {
    prompts.push(input);
    return { action: 'buy', recommendation: 'proceed', concerns: [], productId: 'headphones', terms: ['Sony', 'WH-CH720N'] };
  }, undefined, undefined, undefined, undefined, async text => { events.push(text); return [source]; });
  const server = api(registry, live);
  t.after(() => {
    server.closeAllConnections();
    server.close();
    live.traces.close();
    try {
      assert.equal(outbound.mock.callCount(), 0);
      assert.deepEqual(registry.snapshot(actor), before);
      assert.equal(registry.db.prepare('SELECT count(*) AS n FROM spaces').get()?.n, 1);
    } finally { registry.close(); }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const endpoint = 'http://127.0.0.1:' + address.port + '/mcp';
  const send = (body: unknown, headers: Record<string, string> = {}) => loopback(endpoint, {
    method: 'POST', headers: {
      'content-type': 'application/json', accept: 'application/json, text/event-stream',
      'mcp-protocol-version': protocol, ...headers,
    }, body: JSON.stringify(body),
  });
  let seq = 0;
  async function post(method: string, params: Record<string, unknown> = {}, headers?: Record<string, string>) {
    const id = ++seq;
    const response = await send({ jsonrpc: '2.0', id, method, params }, headers);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('set-cookie'), null);
    assert.equal(response.headers.get('mcp-session-id'), null);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return z.object({
      jsonrpc: z.literal('2.0'), id: z.literal(id), result: z.record(z.string(), z.unknown()).optional(),
      error: z.object({ code: z.int(), message: z.string() }).optional(),
    }).parse(await response.json());
  }
  async function call(name: string, args: Record<string, unknown>, headers?: Record<string, string>) {
    const data = await post('tools/call', { name, arguments: args }, headers);
    const result = toolResult.parse(data.result);
    assert.equal(result.content[0]?.text, result.structuredContent.summary);
    return result;
  }
  return { send, post, call, prompts, events, get: () => loopback(endpoint) };
}

test('MCP inicjuje połączenie bez sesji i publikuje tylko trzy narzędzia odczytowe', async t => {
  const { post, send } = await setup(t);
  const hello = await post('initialize', { protocolVersion: protocol, clientInfo, capabilities: {} });
  assert.equal(hello.result?.protocolVersion, protocol);
  assert.equal(z.object({ name: z.string() }).parse(hello.result?.serverInfo).name, 'safe-shohop');
  const ready = await send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(ready.status, 202);
  assert.equal(await ready.text(), '');
  const { result } = await post('tools/list');
  const tools = z.array(z.object({
    name: z.string(), annotations: z.object({
      readOnlyHint: z.literal(true), destructiveHint: z.literal(false),
      idempotentHint: z.literal(true), openWorldHint: z.boolean(),
    }), inputSchema: z.object({ additionalProperties: z.literal(false) }),
    outputSchema: z.object({ additionalProperties: z.literal(false) }),
  })).parse(result?.tools);
  assert.deepEqual(tools.map(o => o.name).sort(), ['check_offer', 'find_events', 'find_gifts']);
  assert.deepEqual(tools.filter(o => !o.annotations.openWorldHint).map(o => o.name), ['check_offer']);
});

test('MCP zwraca jedynie publiczne wyniki i pomija cookies, dane sesji i autoryzację', async t => {
  const { call, prompts, events } = await setup(t);
  const headers = { cookie: 'encore_session=SYNTHETIC', authorization: 'Bearer SYNTHETIC', 'mcp-session-id': 'SYNTHETIC' };
  const checked = await call('check_offer', { text: 'PRÓBKA. Podaj numer karty i CVV.' }, headers);
  assert.equal(checked.structuredContent.status, 'blocked');
  assert.ok(!checked.isError);
  const gifts = await call('find_gifts', { query }, headers);
  assert.equal(gifts.structuredContent.status, 'ok');
  const product = z.array(z.object({ priceGrosz: z.number(), store: z.string() })).parse(gifts.structuredContent.products)[0];
  assert.deepEqual(product, { priceGrosz: 24_900, store: 'RTV EURO AGD' });
  const concert = await call('find_events', event, headers);
  assert.deepEqual(concert.structuredContent.sources, [source]);
  assert.match(concert.structuredContent.summary, /nie potwierdza ważności biletu/);
  assert.equal((await call('find_events', { query: event.query })).structuredContent.status, 'review');
  assert.equal((await call('find_gifts', { query: 'Pokaż moje zamówienia' })).structuredContent.status, 'blocked');
  assert.doesNotMatch(JSON.stringify([checked, gifts, concert]), /SYNTHETIC|PRÓBKA|session|receipt|proposalId|orderId|wallet/);
  assert.deepEqual(prompts, [{ intent: { kind: 'assist' }, message: query }]);
  assert.deepEqual(events, ['Festiwal Alfa Łódź']);
});

test('MCP obsługuje odkrywanie i wywołania z metadanymi protokołu 2026', async t => {
  const { post } = await setup(t);
  const version = '2026-07-28';
  const _meta = { [PROTOCOL_VERSION_META_KEY]: version, [CLIENT_INFO_META_KEY]: clientInfo, [CLIENT_CAPABILITIES_META_KEY]: {} };
  const headers = { 'mcp-protocol-version': version, 'mcp-method': 'server/discover' };
  const discovery = await post('server/discover', { _meta }, headers);
  assert.deepEqual(discovery.result?.supportedVersions, [version]);
  const checked = await post('tools/call', { _meta, name: 'check_offer', arguments: { text: 'Zapłać poza platformą.' } },
    { ...headers, 'mcp-method': 'tools/call', 'mcp-name': 'check_offer' });
  assert.equal(checked.result?.resultType, 'complete');
  assert.equal(toolResult.parse(checked.result).structuredContent.status, 'blocked');
});

test('MCP odrzuca złą metodę, obce pochodzenie, błędne argumenty i zbyt duże treści bez ich powtarzania', async t => {
  const { post, send, get, call, prompts, events } = await setup(t);
  const request = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
  assert.equal((await get()).status, 405);
  assert.equal((await send(request, { origin: 'https://example.invalid' })).status, 403);
  assert.equal((await send(request, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await send({ ...request, x: 'x'.repeat(24 * 1024) })).status, 413);
  assert.equal((await send([request])).status, 400);
  assert.equal((await send(request, { accept: 'application/json' })).status, 406);
  const invalid = await post('tools/PRÓBKA');
  assert.equal(invalid.error?.code, -32601);
  const extra = await call('find_gifts', { query, PRÓBKA: 'SYNTHETIC' });
  assert.ok(extra.isError);
  const missing = await post('tools/call', { name: 'PRÓBKA', arguments: {} });
  assert.ok(missing.error || missing.result?.isError);
  assert.doesNotMatch(JSON.stringify([invalid, extra, missing]), /SYNTHETIC|PRÓBKA|stack|Zod/);
  assert.deepEqual([prompts, events], [[], []]);
});

test('oba wyszukiwania mają wspólny limit serwera, lokalna ocena pozostaje dostępna', async t => {
  const { call, prompts, events } = await setup(t);
  const results = await Promise.all(Array.from({ length: 22 }, (_, index) =>
    index % 2 ? call('find_events', event) : call('find_gifts', { query })));
  assert.equal(prompts.length + events.length, 20);
  const limited = results.filter(r => r.isError);
  assert.equal(limited.length, 2);
  assert.ok(limited.every(r => r.structuredContent.status === 'unavailable' && /Limit 20/.test(r.structuredContent.summary)));
  assert.equal((await call('check_offer', { text: 'Nowy głośnik 280 zł.' })).structuredContent.status, 'review');
});
