import { mkdirSync } from 'node:fs';
import { estimateUSD, openBudget, selectModel } from './budget.ts';
import { claude } from './claude.ts';
import { api } from './http.ts';
import { Registry } from './repository.ts';
import { shop, protections } from './service.ts';
import { publicPrices } from './public-prices.ts';
import { publicDiscovery } from './discovery.ts';
import { loadSite } from './site.ts';
import { closeOnSignal } from './trace.ts';

const model = selectModel(process.env.CLAUDE_MODEL, process.argv.includes('--development'));
const budget = openBudget();
mkdirSync('.encore', { recursive: true, mode: 0o700 });
const registry = new Registry('.encore/shop.sqlite');
const analyze = claude(process.env.ANTHROPIC_API_KEY, model, usage =>
  console.info(JSON.stringify({ kind: 'usage', ...usage, estimatedUSD: estimateUSD(usage) })), budget.reserve);
const site = process.argv.includes('--web') ? loadSite() : undefined;
const online = process.env.CATALOG_OFFLINE !== '1';
const service = shop(registry, analyze, protections, online ? publicPrices() : undefined,
  online ? publicDiscovery() : undefined);
const server = api(registry, service, site);
server.listen(3217, '127.0.0.1', () => {
  console.info('safe sHoHop http://127.0.0.1:3217/' + (site ? '' : 'api/state'), model);
  if (!process.env.ANTHROPIC_API_KEY) console.warn('Brak konfiguracji Claude. Agent jest niedostępny.');
});
closeOnSignal(server, service.traces, () => { registry.close(); budget.close(); });
