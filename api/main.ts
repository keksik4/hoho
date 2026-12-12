import { mkdirSync } from 'node:fs';
import { estimateUSD, openBudget, selectModel, type Usage } from './budget.ts';
import { claude } from './claude.ts';
import { BrowserConnections, verifyModel } from './browser-connection.ts';
import type { TraceBus } from './trace.ts';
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
const model = selectModel(process.env.CLAUDE_MODEL, process.argv.includes('--development'));
const remote = key ? { key, model, budget: openBudget() } : undefined;
mkdirSync('.encore', { recursive: true, mode: 0o700 });
const registry = new Registry('.encore/shop.sqlite');
const log = (usage: Usage) => console.info(JSON.stringify({ kind: 'usage', ...usage, estimatedUSD: estimateUSD(usage) }));
const site = process.argv.includes('--web') ? loadSite() : undefined;
function connected(config: NonNullable<typeof remote>, traces?: TraceBus) {
  const { key, model, budget } = config;
  const online = process.env.CATALOG_OFFLINE !== '1';
  return shop(registry, claude(key, model, log, budget.reserve), protections,
    online ? publicPrices() : undefined, online ? publicDiscovery() : undefined,
    online ? webProducts(hostedSearch(key, model, log, budget.reserve, 'product')) : undefined,
    online ? hostedSearch(key, model, log, budget.reserve, 'event') : undefined, traces);
}
const service = remote ? connected(remote) : shop(registry, localAnalyzer);
let browserBudget: ReturnType<typeof openBudget> | undefined;
const connections = remote ? undefined : new BrowserConnections(
  token => verifyModel(token, model),
  token => connected({ key: token, model, budget: browserBudget ??= openBudget() }, service.traces),
);
const server = api(registry, service, site, remote ? 'claude' : 'local', connections);
server.listen(3217, '127.0.0.1', () => {
  console.info('sHoHop http://127.0.0.1:3217/' + (site ? '' : 'api/state'), remote?.model ?? 'Tryb lokalny, bez Claude i wyszukiwania online.');
});
closeOnSignal(server, service.traces, () => { registry.close(); remote?.budget.close(); browserBudget?.close(); });
