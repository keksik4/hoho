import { mkdirSync } from 'node:fs';
import { claude } from './claude.ts';
import { api } from './http.ts';
import { Registry } from './repository.ts';
import { festival } from './service.ts';

const model = process.env.CLAUDE_MODEL || 'claude-haiku-5-5';
mkdirSync('.encore', { recursive: true, mode: 0o700 });
const registry = new Registry('.encore/demo.sqlite');
const analyze = claude(process.env.ANTHROPIC_API_KEY, model, usage =>
  console.info(JSON.stringify({ kind: 'usage', ...usage })));
const server = api(registry, festival(registry, analyze));
server.listen(3217, '127.0.0.1', () => {
  console.info('Encore Guard API http://127.0.0.1:3217/api/state');
  if (!process.env.ANTHROPIC_API_KEY) console.warn('Brak konfiguracji Claude. Agent jest niedostępny.');
});
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close(() => registry.close()));
}
