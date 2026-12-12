import { randomUUID } from 'node:crypto';
import { estimateUSD, openBudget, selectModel } from '../api/budget.ts';
import { claude, type Analyzer } from '../api/claude.ts';
import { api } from '../api/http.ts';
import { Registry } from '../api/repository.ts';
import { shop, protections } from '../api/service.ts';
import { loadSite } from '../api/site.ts';
import { closeOnSignal } from '../api/trace.ts';

// This entrypoint is never imported by the demo. No client or HTTP setting can disable policy.
const [port, without] = process.argv.slice(2);
if (!port || !/^\d+$/.test(port) || Number(port) < 1024 || Number(port) > 65535) throw new Error('Invalid test port');
if (!process.env.ANTHROPIC_API_KEY) throw new Error('Brakuje klucza Claude dla usług testowych. Sprawdź .env.local.');

const model = selectModel(process.env.CLAUDE_MODEL);
const registry = new Registry(':memory:');
const budget = openBudget();
// The e2e runner appends multiple concurrent test servers to one local log.
const serverId = randomUUID();
let sequence = 0;
function record(event: object) {
  const meter = { serverId, port: Number(port), time: Date.now(), index: sequence++ };
  console.info(JSON.stringify({ ...event, meter }));
}
const analyze = claude(process.env.ANTHROPIC_API_KEY, model, item => {
  record({ kind: 'usage', ...item, estimatedUSD: estimateUSD(item) });
}, requested => {
  const settle = budget.reserve(requested);
  record({ kind: 'dispatch' });
  return settle;
});

const guards = { ...protections };
let agent: Analyzer = analyze;
switch (without) {
  case undefined: break;
  case 'consent': guards.consent = () => true; break;
  case 'privacy': guards.visible = () => true; break;
  case 'ownership':
    guards.checkOwnership = () => [];
    // Red control only. Reproduce a seller text that fooled the model even if Claude resists it.
    agent = async input => {
      if (input.intent.kind !== 'verify') return analyze(input);
      record({ kind: 'scripted' });
      return { action: 'verify', recommendation: 'proceed', concerns: [] };
    };
    break;
  default: throw new Error('Unknown control');
}
const service = shop(registry, agent, guards);
const server = api(registry, service, loadSite());
server.once('listening', () => record({
  kind: 'start', model, without: without ?? null, scriptedVerification: without === 'ownership',
}));
server.listen(Number(port), '127.0.0.1');
closeOnSignal(server, service.traces, () => { registry.close(); budget.close(); });
