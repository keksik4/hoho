import { strict as assert } from 'node:assert';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test, type TestContext } from 'node:test';
import { api } from '../../api/http.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import type { ResaleResult } from '../../shared/resale.ts';

async function localApi(t: TestContext) {
  const db = new Registry(':memory:');
  const service = shop(db, async () => assert.fail('Unexpected model request'));
  const server = api(db, service);
  t.after(() => { server.close(); db.close(); });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  const { token } = db.open();
  return (path: string, data: object, key = token) => fetch(base + path, {
    method: 'POST', headers: { 'content-type': 'application/json', cookie: 'encore_session=' + key },
    body: JSON.stringify(data),
  });
}

test('tylko lokalna sesja dostaje listę odsprzedaży, publiczny link nie tworzy rezerwacji', async t => {
  const post = await localApi(t);
  const list = { kind: 'list' };
  assert.equal((await post('/api/resale', list, '')).status, 401);
  const response = await post('/api/resale', list);
  assert.equal(response.status, 200);
  const state = await response.json() as ResaleResult;
  assert.ok(state.simulated && state.stage === 'list' && state.listings.length > 0);
  assert.equal((await post('/api/resale', { kind: 'prepare', url: 'https://opener.pl/' })).status, 400);
  assert.deepEqual(await (await post('/api/resale', list)).json(), state);
});
