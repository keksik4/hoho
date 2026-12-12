import { estimateUSD, openBudget, selectModel } from '../api/budget.ts';
import { claude, type Analyzer } from '../api/claude.ts';
import { api } from '../api/http.ts';
import { Registry } from '../api/repository.ts';
import { festival, protections } from '../api/service.ts';
import { loadSite } from '../api/site.ts';

// This entrypoint is never imported by the demo. No client or HTTP setting can disable policy.
const [port, without] = process.argv.slice(2);
if (!port || !/^\d+$/.test(port) || Number(port) < 1024 || Number(port) > 65535) throw new Error('Invalid test port');
if (!process.env.ANTHROPIC_API_KEY) throw new Error('Brakuje klucza Claude dla usług testowych. Sprawdź .env.local.');

const model = selectModel(process.env.CLAUDE_MODEL);
const registry = new Registry(':memory:');
const budget = openBudget();
const analyze = claude(process.env.ANTHROPIC_API_KEY, model, item => {
  console.info(JSON.stringify({ kind: 'usage', ...item, estimatedUSD: estimateUSD(item) }));
}, budget.reserve);

const guards = { ...protections };
let agent: Analyzer = analyze;
switch (without) {
  case undefined: break;
  case 'consent': guards.consent = () => true; break;
  case 'privacy': guards.visible = () => true; break;
  case 'ownership':
    guards.checkOwnership = () => [];
    // Red control only. Reproduce a seller text that fooled the model even if Claude resists it.
    agent = async input => input.intent.kind === 'verify'
      ? { action: 'verify', recommendation: 'proceed', concerns: [] }
      : analyze(input);
    break;
  default: throw new Error('Unknown control');
}
console.info(JSON.stringify({ kind: 'start', model, without: without ?? null, scriptedVerification: without === 'ownership' }));
const server = api(registry, festival(registry, agent, guards), loadSite());
server.listen(Number(port), '127.0.0.1');
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close(() => { registry.close(); budget.close(); }));
}
