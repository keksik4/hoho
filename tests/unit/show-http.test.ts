import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { api } from '../../api/http.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import { listings } from '../../api/tickets.ts';
import type { Result, Snapshot } from '../../shared/shop.ts';
import type { ShowResult } from '../../shared/show.ts';

test('pokaz ma oddzielną bazę, ciasteczko i ścieżkę zgody, również w jednej przeglądarce', async t => {
  const db = new Registry(':memory:');
  let calls = 0;
  const live = shop(db, async () => { calls++; return { action: 'verify', recommendation: 'proceed', concerns: [] }; });
  const server = api(db, live);
  t.after(() => { live.traces.close(); server.close(); db.close(); });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const root = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/';
  const app = await fetch(root + 'state');
  const base = app.headers.get('set-cookie')!.split(';')[0]!;
  const before = await app.json() as Snapshot;
  const demo = await fetch(root + 'show/state', { headers: { cookie: base } });
  assert.match(demo.headers.get('set-cookie')!, /^shohop_show=[0-9a-f]+; Path=\/api\/show; HttpOnly; SameSite=Strict$/);
  const showing = demo.headers.get('set-cookie')!.split(';')[0]!;
  const both = showing + '; ' + base;
  const post = (path: string, value: unknown, cookie = both) => fetch(root + path, {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(value),
  });
  const reserve = { kind: 'reserve', ticketId: 'SF-205', version: 1, priceGrosz: 0 };
  assert.equal((await post('finish', reserve)).status, 404);
  assert.equal((await post('show/finish', reserve)).status, 409);
  assert.equal((await post('show/reset', {}, base)).status, 401);
  assert.equal((await post('reset', {}, showing)).status, 401);
  assert.equal((await post('show/reset', {}, base.replace('encore_session=', 'shohop_show='))).status, 401);
  assert.equal((await post('reset', {}, showing.replace('shohop_show=', 'encore_session='))).status, 401);
  for (const offerId of ['suspect', 'verified']) {
    const text = listings().find(o => o.id === offerId)!.text;
    const result = await (await post('show/agent', { message: 'Sprawdź ofertę', intent: { kind: 'verify', text, offerId } })).json() as Result;
    assert.equal(result.evidence.reason, offerId === 'suspect' ? 'UNVERIFIED_SELLER' : 'REGISTRY_MATCH');
  }
  assert.equal(calls, 2);
  const pending = await (await post('show/finish', reserve)).json() as ShowResult;
  assert.equal(pending.stage, 'consent');
  const confirm = { kind: 'confirm', proposalId: pending.proposalId, confirmed: true };
  assert.equal((await post('finish', confirm)).status, 404);
  const receipt = await (await post('show/finish', confirm)).json() as ShowResult;
  assert.equal(receipt.stage, 'completed');
  assert.equal(receipt.simulated, true);
  assert.equal(receipt.totalGrosz, 0);
  assert.equal((await post('show/finish', confirm)).status, 409);
  assert.equal((await post('show/reset', {})).status, 200);
  assert.equal((await post('show/finish', reserve)).status, 401);
  assert.deepEqual(await (await fetch(root + 'state', { headers: { cookie: both } })).json(), before);
  assert.equal(db.db.prepare('SELECT count(*) AS n FROM spaces').get()?.n, 1);
  assert.equal(db.db.prepare("SELECT 1 FROM sqlite_schema WHERE name='show_orders'").get(), undefined);
});
