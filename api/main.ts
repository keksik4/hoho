import { mkdirSync } from 'node:fs';
import { estimateUSD, openBudget, selectModel } from './budget.ts';
import { claude } from './claude.ts';
import { api } from './http.ts';
import { Registry } from './repository.ts';
import { festival } from './service.ts';
import { loadSite } from './site.ts';

const model = selectModel(process.env.CLAUDE_MODEL, process.argv.includes('--development'));
const budget = openBudget();
mkdirSync('.encore', { recursive: true, mode: 0o700 });
const registry = new Registry('.encore/demo.sqlite');
const analyze = claude(process.env.ANTHROPIC_API_KEY, model, usage =>
  console.info(JSON.stringify({ kind: 'usage', ...usage, estimatedUSD: estimateUSD(usage) })), budget.reserve);
const site = process.argv.includes('--web') ? loadSite() : undefined;
const server = api(registry, festival(registry, analyze), site);
server.listen(3217, '127.0.0.1', () => {
  console.info('Encore Guard http://127.0.0.1:3217/' + (site ? '' : 'api/state'), model);
  if (!process.env.ANTHROPIC_API_KEY) console.warn('Brak konfiguracji Claude. Agent jest niedostępny.');
});
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close(() => { registry.close(); budget.close(); }));
}
