import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
import { loadSite } from '../../api/site.ts';

test('pakiet demo udostępnia tylko zasoby z kompilacji, bez konfiguracji i map', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'encore-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const name of ['index.html', '.private.json', 'demo.js.map', 'głos.mp3']) {
    writeFileSync(join(dir, name), name);
  }
  const server = createServer(loadSite(dir));
  server.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const root = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  const home = await fetch(root + '/?v=1');
  assert.equal(await home.text(), 'index.html');
  assert.equal(await (await fetch(root + '/show?story=3')).text(), 'index.html');
  assert.match(home.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/);
  assert.equal((await fetch(root + '/głos.mp3')).headers.get('content-type'), 'audio/mpeg');
  for (const name of ['.private.json', 'demo.js.map', '..%2f.env.local', 'api/main.ts']) {
    assert.equal((await fetch(root + '/' + name)).status, 404);
  }
});
