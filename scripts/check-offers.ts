import { strict as assert } from 'node:assert';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { Registry } from '../api/repository.ts';
import { openBudget, selectModel } from '../api/budget.ts';
import { claude } from '../api/claude.ts';
import { festival } from '../api/service.ts';
import { api } from '../api/http.ts';
import type { Result, Snapshot } from '../shared/contract.ts';

const registry = new Registry(':memory:');
const budget = openBudget();
const analyze = claude(process.env.ANTHROPIC_API_KEY, selectModel(process.env.CLAUDE_MODEL, true),
  usage => console.info(usage), budget.reserve);
const server = api(registry, festival(registry, analyze));
server.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  const response = await fetch(base + '/api/state');
  assert.equal(response.status, 200);
  const cookie = response.headers.get('set-cookie')?.split(';')[0];
  assert.ok(cookie);
  const initial = await response.json() as Snapshot;
  assert.equal(initial.offers.length, 2);
  for (const offer of initial.offers) {
    const reply: Response = await fetch(base + '/api/agent', {
      method: 'POST', headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'Sprawdź ofertę', intent: {
        kind: 'verify', offerId: offer.id, text: offer.text,
      } }),
    });
    assert.equal(reply.status, 200);
    const result = await reply.json() as Result;
    console.log(offer.id, result.decision, result.signals, result.evidence.reason);
    assert.equal(result.decision, offer.id === 'verified' ? 'allow' : 'deny');
    const after = await (await fetch(base + '/api/state', { headers: { cookie } })).json() as Snapshot;
    assert.deepEqual(after.wallet, initial.wallet);
    assert.deepEqual(after.events[0], result.evidence);
  }
} finally {
  server.close();
  registry.close();
  budget.close();
}
