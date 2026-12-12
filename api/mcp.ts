import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  createMcpHandler, isLegacyRequest, McpServer, WebStandardStreamableHTTPServerTransport, type CallToolResult,
} from '@modelcontextprotocol/server';
import { z } from 'zod';
import { eventLimits } from '../shared/events.ts';
import type { publicAdvisor } from './advisor.ts';

type Advisor = ReturnType<typeof publicAdvisor>;
type Advice = Awaited<ReturnType<Advisor['findGifts']>>;
const result = z.strictObject({
  status: z.enum(['ok', 'review', 'blocked', 'unavailable']), summary: z.string().min(1).max(4000),
});
const url = z.url({ protocol: /^https$/ });
const product = z.strictObject({
  title: z.string(), store: z.string(), url, checkedAt: z.string(), priceGrosz: z.int().positive(),
  shippingGrosz: z.int().nonnegative().optional(), totalGrosz: z.int().positive().optional(),
  imageUrl: url.optional(), imageStore: z.string().optional(), condition: z.enum(['new', 'used', 'refurbished']).optional(),
  rating: z.strictObject({ score: z.number().positive().max(5), count: z.int().positive() }).optional(),
});
const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
const allowed = new Set([
  'initialize', 'notifications/initialized', 'notifications/cancelled', 'ping', 'server/discover', 'tools/list', 'tools/call',
]);

function answer(data: Advice, isError = data.status === 'unavailable'): CallToolResult {
  return { content: [{ type: 'text', text: data.summary }], structuredContent: data, ...(isError ? { isError } : {}) };
}

function tools(advisor: Advisor, takeSlot: () => boolean, signal: AbortSignal) {
  const server = new McpServer({ name: 'safe-shohop', title: 'sHoHop', version: '0.1.0' });
  async function search(run: () => Promise<Advice>) {
    if (!takeSlot()) return answer({
      status: 'unavailable', summary: 'Limit 20 wyszukiwań na minutę został wykorzystany. Spróbuj za minutę.',
    });
    return answer(await run());
  }
  server.registerTool('check_offer', {
    title: 'Sprawdź opis oferty',
    description: 'Lokalna analiza sygnałów ryzyka w opisie sprzedawcy. Nie potwierdza tożsamości ani autentyczności.',
    inputSchema: z.strictObject({ text: z.string().min(1).max(2000) }),
    outputSchema: result.extend({ signals: z.array(z.string()).optional() }),
    annotations: { ...annotations, openWorldHint: false },
  }, async ({ text }) => answer(advisor.checkOffer(text)));
  server.registerTool('find_gifts', {
    title: 'Znajdź prezent',
    description: 'Publiczne oferty do porównania. Podaj produkt lub zainteresowania i opcjonalnie limit w złotych. Bez danych osobowych i zakupów.',
    inputSchema: z.strictObject({ query: z.string().min(2).max(240) }),
    outputSchema: result.extend({ products: z.array(product).max(5).optional() }),
    annotations,
  }, ({ query }, ctx) => search(() => advisor.findGifts(query, AbortSignal.any([signal, ctx.mcpReq.signal]))));
  server.registerTool('find_events', {
    title: 'Znajdź wydarzenie',
    description: 'Publiczne źródła dla nazwy wydarzenia i miasta. Wynik nie potwierdza ważności biletu.',
    inputSchema: z.strictObject({
      query: z.string().min(2).max(eventLimits.event), city: z.string().min(2).max(eventLimits.city).optional(),
    }),
    outputSchema: result.extend({
      sources: z.array(z.strictObject({ title: z.string(), url })).max(eventLimits.sources).optional(),
    }),
    annotations,
  }, ({ query, city }) => search(() => advisor.findEvents(query, city)));
  return server;
}

// Use a fresh server and transport per POST. The SDK's 2026 envelope needs
// the per-request entry, while 2025 clients negotiate via initialize.
async function exchange(request: Request, body: unknown, create: () => McpServer) {
  if (await isLegacyRequest(request, body)) {
    const server = create();
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined, enableJsonResponse: true,
    });
    try {
      await server.connect(transport);
      return await transport.handleRequest(request, { parsedBody: body });
    } finally { await server.close(); }
  }
  const handler = createMcpHandler(create, { legacy: 'reject' });
  try { return await handler.fetch(request, { parsedBody: body }); }
  finally { await handler.close(); }
}

function record(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function error(id: unknown, code: number, status: number) {
  const message = status === 406 ? 'Nagłówek Accept musi zawierać application/json i text/event-stream.'
    : code === -32601 ? 'Ta metoda nie jest dostępna.'
      : status >= 500 ? 'Serwer doradcy jest chwilowo niedostępny.'
        : 'Sprawdź wersję protokołu, nazwę narzędzia i format parametrów.';
  return { jsonrpc: '2.0', id: typeof id === 'string' || typeof id === 'number' ? id : null, error: { code, message } };
}

// SDK diagnostics can contain user-controlled tool names, keys or arguments.
function publicResponse(value: unknown, status: number) {
  if (!record(value)) return error(null, -32603, 500);
  if (record(value.error)) {
    const code = typeof value.error.code === 'number' ? value.error.code : -32603;
    return error(value.id, code, status);
  }
  if (record(value.result) && value.result.isError && !value.result.structuredContent) {
    const clean = answer({ status: 'review', summary: 'Sprawdź pola narzędzia i długość tekstu.' }, true);
    return { ...value, result: { ...value.result, ...clean } };
  }
  return value;
}

export function mcpEndpoint(advisor: Advisor) {
  // One sliding window for both remote tools, shared across all requests to this
  // local server. No identities, prompts or session headers in the limiter.
  const recent: number[] = [];
  function takeSlot() {
    const now = performance.now();
    while (recent.length && recent[0]! <= now - 60_000) recent.shift();
    if (recent.length >= 20) return false;
    recent.push(now);
    return true;
  }

  return async (req: IncomingMessage, res: ServerResponse, body: unknown): Promise<void> => {
    const controller = new AbortController();
    const stop = () => controller.abort();
    const send = (status: number, data?: unknown) => {
      if (res.destroyed) return;
      res.writeHead(status, {
        'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store',
        'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
      });
      res.end(data === undefined ? undefined : JSON.stringify(data));
    };
    if (!record(body) || typeof body.method !== 'string') return send(400, error(null, -32600, 400));
    if (!allowed.has(body.method)) return send(200, error(body.id, -32601, 200));
    res.once('close', stop);
    try {
      // The HTTP entry already checked Host, Origin and body size. Pass only
      // protocol headers to the SDK, never shop cookies or authorization.
      const headers = new Headers();
      for (const key of ['accept', 'content-type', 'mcp-protocol-version', 'mcp-method', 'mcp-name']) {
        const value = req.headers[key];
        if (typeof value === 'string') headers.set(key, value);
      }
      const request = new Request('http://127.0.0.1/mcp', { method: 'POST', headers, signal: controller.signal });
      const reply = await exchange(request, body, () => tools(advisor, takeSlot, controller.signal));
      if (!reply.body) return send(reply.status);
      send(reply.status, publicResponse(await reply.json(), reply.status));
    } catch {
      send(500, error(body.id, -32603, 500));
    } finally { res.off('close', stop); }
  };
}
