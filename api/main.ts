import { mkdirSync } from 'node:fs';
import { estimateUSD, openBudget, selectModel, type Usage } from './budget.ts';
import { claude } from './claude.ts';
import { localAnalyzer } from './local-analyzer.ts';
import { api } from './http.ts';
import { Registry } from './repository.ts';
import { shop, protections } from './service.ts';
import { publicPrices } from './public-prices.ts';
import { publicDiscovery } from './discovery.ts';
import { loadSite } from './site.ts';
import { closeOnSignal } from './trace.ts';
import { hostedSearch } from './hosted-search.ts';
import { webProducts } from './web-search.ts';

const key = process.env.ANTHROPIC_API_KEY?.trim();
const remote = key ? {
  key, model: selectModel(process.env.CLAUDE_MODEL, process.argv.includes('--development')), budget: openBudget(),
} : undefined;
mkdirSync('.encore', { recursive: true, mode: 0o700 });
const registry = new Registry('.encore/shop.sqlite');
const log = (usage: Usage) => console.info(JSON.stringify({ kind: 'usage', ...usage, estimatedUSD: estimateUSD(usage) }));
const analyze = remote ? claude(remote.key, remote.model, log, remote.budget.reserve) : localAnalyzer;
const site = process.argv.includes('--web') ? loadSite() : undefined;
const online = process.env.CATALOG_OFFLINE !== '1' ? remote : undefined;
const service = shop(registry, analyze, protections, online ? publicPrices() : undefined,
  online ? publicDiscovery() : undefined,
  online ? webProducts(hostedSearch(online.key, online.model, log, online.budget.reserve, 'product')) : undefined,
  online ? hostedSearch(online.key, online.model, log, online.budget.reserve, 'event') : undefined);
const server = api(registry, service, site, remote ? 'claude' : 'local');
server.listen(3217, '127.0.0.1', () => {
  console.info('sHoHop http://127.0.0.1:3217/' + (site ? '' : 'api/state'), remote?.model ?? 'Tryb lokalny, bez Claude i wyszukiwania online.');
});
closeOnSignal(server, service.traces, () => { registry.close(); remote?.budget.close(); });
