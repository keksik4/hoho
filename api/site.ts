import { readFileSync, readdirSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, relative, resolve, sep } from 'node:path';

export type Site = (request: IncomingMessage, response: ServerResponse) => void;

const mime = new Map(Object.entries({
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2', '.mp3': 'audio/mpeg',
}));

// Index the small, compiled bundle once. No request path ever reaches a filesystem call.
export function loadSite(directory = 'web/dist'): Site {
  const root = resolve(directory);
  const files = new Map<string, { bytes: Buffer; type: string }>();
  for (const entry of readdirSync(root, { withFileTypes: true, recursive: true })) {
    const type = mime.get(extname(entry.name));
    if (!type || !entry.isFile()) continue;
    const filename = join(entry.parentPath, entry.name);
    const parts = relative(root, filename).split(sep);
    if (parts.some(part => part.startsWith('.'))) continue;
    files.set('/' + parts.map(encodeURIComponent).join('/'), { bytes: readFileSync(filename), type });
  }
  if (!files.has('/index.html')) throw new Error('Najpierw uruchom npm run build.');

  return (req, res) => {
    const url = req.url?.split('?')[0] ?? '';
    const file = files.get(url === '/' ? '/index.html' : url);
    if (!file || (req.method !== 'GET' && req.method !== 'HEAD')) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      'content-type': file.type, 'content-length': file.bytes.length, 'cache-control': 'no-store',
      'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff',
      'permissions-policy': 'microphone=(), camera=(), geolocation=()',
      'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    });
    res.end(req.method === 'HEAD' ? undefined : file.bytes);
  };
}
