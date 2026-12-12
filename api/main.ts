import { mkdirSync } from 'node:fs';
import { estimateUSD, openBudget, selectModel, type Usage } from './budget.ts';
import { claude } from './claude.ts';
import { api } from './http.ts';
import { Registry } from './repository.ts';
import { shop, protections } from './service.ts';
import { publicPrices } from './public-prices.ts';
import { publicDiscovery } from './discovery.ts';
import { loadSite } from './site.ts';
import { closeOnSignal } from './trace.ts';
import { hostedSearch } from './hosted-search.ts';
import { webProducts } from './web-search.ts';

const model = selectModel(process.env.CLAUDE_MODEL, process.argv.includes('--development'));
const budget = openBudget();
mkdirSync('.encore', { recursive: true, mode: 0o700 });
const registry = new Registry('.encore/shop.sqlite');
const key = process.env.ANTHROPIC_API_KEY;
const log = (usage: Usage) => console.info(JSON.stringify({ kind: 'usage', ...usage, estimatedUSD: estimateUSD(usage) }));
const analyze = claude(key, model, log, budget.reserve);
const site = process.argv.includes('--web') ? loadSite() : undefined;
const online = process.env.CATALOG_OFFLINE !== '1';
const service = shop(registry, analyze, protections, online ? publicPrices() : undefined,
  online ? publicDiscovery() : undefined,
  online && key ? webProducts(hostedSearch(key, model, log, budget.reserve, 'product')) : undefined,
  online && key ? hostedSearch(key, model, log, budget.reserve, 'event') : undefined);
const server = api(registry, service, site);
server.listen(3217, '127.0.0.1', () => {
  console.info('sHoHop http://127.0.0.1:3217/' + (site ? '' : 'api/state'), model);
  if (!process.env.ANTHROPIC_API_KEY) console.warn('Brak konfiguracji Claude. Agent jest niedostępny.');
});
closeOnSignal(server, service.traces, () => { registry.close(); budget.close(); });
