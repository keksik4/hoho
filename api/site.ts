import { readFileSync, readdirSync } from 'node:fs';
import type { IncomingMessage, OutgoingHttpHeaders, ServerResponse } from 'node:http';
import { extname, join, relative, resolve, sep } from 'node:path';
import { imageOrigins } from './market.ts';

export type Site = (request: IncomingMessage, response: ServerResponse) => void;

const images = new Set(imageOrigins);
for (const origin of images) {
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(origin) || new URL(origin).origin !== origin) {
    throw new Error('Nieprawidłowa domena zdjęć w katalogu.');
  }
}
const policy = [
  "default-src 'self'", "style-src 'self' 'unsafe-inline'", ["img-src 'self' data:", ...images].join(' '),
  "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'",
].join('; ');

const mime = new Map(Object.entries({
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2', '.mp3': 'audio/mpeg',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
}));

// Support a single byte range. Unknown units and multipart requests get the complete asset.
function byteRange(header: string | undefined, length: number) {
  const match = header?.match(/^bytes=(\d*)-(\d*)$/i);
  if (!match || (!match[1] && !match[2])) return;
  const first = match[1] ? Number(match[1]) : Math.max(0, length - Number(match[2]));
  const last = match[1] && match[2] ? Math.min(Number(match[2]), length - 1) : length - 1;
  return { first, last };
}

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
    const file = files.get(url === '/' || url === '/show' ? '/index.html' : url);
    if (!file || (req.method !== 'GET' && req.method !== 'HEAD')) {
      res.writeHead(404).end();
      return;
    }
    const headers: OutgoingHttpHeaders = {
      'content-type': file.type, 'content-length': file.bytes.length, 'cache-control': 'no-store',
      'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff',
      'permissions-policy': 'microphone=(), camera=(), geolocation=()',
      'content-security-policy': policy,
    };
    if (file.type === 'audio/mpeg' || file.type === 'model/gltf-binary') {
      headers['accept-ranges'] = 'bytes';
      // We send no validator, so an If-Range request must fall back to the full representation.
      const length = file.bytes.length;
      const range = req.method === 'GET' && req.headers['if-range'] === undefined
        ? byteRange(req.headers.range, length) : undefined;
      if (range) {
        const { first, last } = range;
        if (first > last) {
          res.writeHead(416, { ...headers, 'content-range': 'bytes */' + length, 'content-length': 0 }).end();
          return;
        }
        res.writeHead(206, { ...headers, 'content-range': 'bytes ' + first + '-' + last + '/' + length,
          'content-length': last - first + 1 }).end(file.bytes.subarray(first, last + 1));
        return;
      }
    }
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : file.bytes);
  };
}
