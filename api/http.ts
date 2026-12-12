import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { z } from 'zod';
import { ClientError, asInput, request, switchUser, confirmation, proposalRef } from './contracts.ts';
import { Registry } from './repository.ts';
import type { Shop } from './service.ts';
import type { BrowserConnections } from './browser-connection.ts';
import type { Site } from './site.ts';
import { updateWallet } from './wallet.ts';
import { negotiations } from './negotiation.ts';
import { resale } from './resale.ts';
import { showFinish } from './show.ts';
import { mcpEndpoint } from './mcp.ts';

const local = /^(127\.0\.0\.1|localhost)(:\d{1,5})?$/;
type Context = ReturnType<typeof context>;

function context(registry: Registry, service: ReturnType<Shop['forPresentation']>, show = false) {
  const negotiate = negotiations(registry);
  const cookieName = show ? 'shohop_show' : 'encore_session';
  const path = show ? '/api/show' : '/api';
  function setCookie(res: ServerResponse, token: string) {
    res.setHeader('Set-Cookie', `${cookieName}=${token}; Path=${path}; HttpOnly; SameSite=Strict`);
  }
  const finish = show ? showFinish(registry, negotiate) : undefined;
  return { registry, service, negotiate, resell: resale(registry), cookieName, setCookie, finish };
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  if (req.headers['content-type']?.split(';')[0]?.trim() !== 'application/json') {
    throw new ClientError(415, 'Nieobsługiwany format. Wyślij dane jako JSON.');
  }
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    length += chunk.length;
    if (length > 24 * 1024) throw new ClientError(413, 'Wiadomość jest za długa. Skróć tekst.');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ClientError(400, 'Nie udało się odczytać danych. Spróbuj ponownie.');
  }
}

function sameMachine(req: IncomingMessage) {
  const { host, origin } = req.headers;
  if (!host || !local.test(host) || req.headers['sec-fetch-site'] === 'cross-site') return false;
  return !origin || origin === 'http://' + host;
}

function send(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  });
  res.end(JSON.stringify(data));
}

export function api(primary: Registry, shop: Shop, site?: Site, analyzer?: 'local' | 'claude', browser?: BrowserConnections) {
  const connections = analyzer === 'local' ? browser : undefined;
  const regular = context(primary, shop);
  const handleMcp = mcpEndpoint(shop.advisor);
  let presentation: Context | undefined;
  function isolated() {
    if (!presentation) {
      const memory = new Registry(':memory:');
      presentation = context(memory, shop.forPresentation(memory), true);
    }
    return presentation;
  }
  const server = createServer({ requestTimeout: 10_000, headersTimeout: 8_000 }, async (req, res) => {
    try {
      if (!sameMachine(req)) throw new ClientError(403, 'Użyj lokalnej wersji aplikacji.');
      if (req.url === '/mcp') {
        if (req.method !== 'POST') {
          res.setHeader('Allow', 'POST');
          return send(res, 405, { error: 'Użyj żądania POST.' });
        }
        return await handleMcp(req, res, await readJson(req));
      }
      if (site && !req.url?.startsWith('/api/')) return site(req, res);
      const url = req.url ?? '';
      const show = url.startsWith('/api/show/');
      const path = show ? url.replace('/api/show/', '/api/') : url;
      const current = show ? isolated() : regular;
      const { registry, negotiate, resell, cookieName, setCookie, finish } = current;
      const cookies = (req.headers.cookie ?? '').split(';').map(c => c.trim());
      const cookie = (name: string) => cookies.find(c => c.startsWith(name + '='))?.slice(name.length + 1);
      const actor = registry.find(cookie(cookieName));
      const sessionService = connections?.get(show ? primary.find(cookie(regular.cookieName)) : actor, show ? registry : undefined);
      const service = sessionService ?? current.service;
      if (analyzer) res.setHeader('X-sHoHop-Analyzer', sessionService ? 'session' : analyzer);
      if (req.method === 'GET' && path === '/api/trace') {
        // HTTP 204 tells EventSource to stop reconnecting with an invalidated session.
        if (!actor) return res.writeHead(204).end();
        res.writeHead(200, {
          'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store, no-transform',
          'x-content-type-options': 'nosniff', 'x-accel-buffering': 'no',
        });
        res.write(': connected\n\n');
        const unsubscribe = service.traces.watch(actor, {
          send: step => { if (!res.write('data: ' + JSON.stringify(step) + '\n\n')) res.end(); },
          close: () => { res.end(); },
        });
        res.once('close', unsubscribe);
        return;
      }
      if (req.method === 'GET' && path === '/api/watch' && finish && actor) {
        return send(res, 200, { watch: finish.status(actor) ?? null });
      }
      if (req.method === 'GET' && path === '/api/state') {
        if (actor) return send(res, 200, service.snapshot(actor));
        const first = registry.open();
        setCookie(res, first.token);
        return send(res, 200, service.snapshot(first.session));
      }
      if (req.method !== 'POST') throw new ClientError(404, 'Nie znaleziono zasobu.');
      if (!actor) throw new ClientError(401, 'Odśwież stronę, aby rozpocząć nową sesję.');
      const body = await readJson(req);
      if (path === '/api/connection' && connections && !show) {
        if (req.headers.origin !== 'http://' + req.headers.host || req.headers['x-shohop-setup'] !== '1') {
          throw new ClientError(403, 'Użyj ustawień w lokalnej aplikacji.');
        }
        const change = asInput(z.union([
          z.strictObject({ action: z.literal('connect'), key: z.string().trim().regex(/^sk-ant-[\w-]{16,380}$/) }),
          z.strictObject({ action: z.literal('disconnect') }),
        ]), body);
        if (change.action === 'connect') await connections.connect(actor, change.key);
        else connections.disconnect(actor);
        const mode = change.action === 'connect' ? 'session' : 'local';
        res.setHeader('X-sHoHop-Analyzer', mode);
        return send(res, 200, { mode });
      }
      if (path === '/api/finish' && finish) return send(res, 200, finish(actor, body));
      switch (path) {
        case '/api/reset': {
          asInput(z.strictObject({}), body);
          const fresh = registry.open(actor);
          if (!show && connections) {
            connections.disconnect(actor);
            res.setHeader('X-sHoHop-Analyzer', 'local');
          }
          service.traces.disconnect(actor);
          setCookie(res, fresh.token);
          return send(res, 200, service.snapshot(fresh.session));
        }
        case '/api/session': {
          const { user } = asInput(switchUser, body);
          const next = registry.switchTo(actor, user);
          if (!show && connections) {
            connections.disconnect(actor);
            res.setHeader('X-sHoHop-Analyzer', 'local');
          }
          service.traces.disconnect(actor);
          setCookie(res, next.token);
          return send(res, 200, service.snapshot(next.session));
        }
        case '/api/negotiation':
          return send(res, 200, negotiate(actor, body));
        case '/api/resale':
          return send(res, 200, resell(actor, body));
        case '/api/events':
          return send(res, 200, await service.events(actor, body));
        case '/api/wallet':
          return send(res, 200, updateWallet(registry, actor, body, service.snapshot));
        case '/api/market':
          return send(res, 200, service.reprice(actor, asInput(proposalRef, body).proposalId));
        case '/api/cancel':
          return send(res, 200, service.resolve(actor, asInput(proposalRef, body).proposalId, 'cancel'));
        case '/api/confirm': {
          const { proposalId, method, giftItemId } = asInput(confirmation, body);
          return send(res, 200, service.resolve(actor, proposalId, 'confirm', method, giftItemId));
        }
        case '/api/agent': {
          const aborted = new AbortController();
          res.once('close', () => aborted.abort());
          return send(res, 200, await service.ask(actor, asInput(request, body), aborted.signal));
        }
        default:
          throw new ClientError(404, 'Nie znaleziono operacji.');
      }
    } catch (error) {
      if (error instanceof ClientError) return send(res, error.status, { error: error.message });
      // Internal exceptions can include provider payloads, database paths or credentials.
      return send(res, 500, { error: 'Wystąpił błąd serwera. Odśwież portfel przed ponowieniem.' });
    }
  });
  server.once('close', () => {
    connections?.close();
    presentation?.finish?.stop();
    presentation?.registry.close();
  });
  return server;
}
