import assert from 'node:assert/strict';
import test from 'node:test';
import { type Assessment, modelRequest } from '../../api/claude.ts';
import { request } from '../../api/contracts.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import type { Inspiration, RequestBody } from '../../shared/shop.ts';

const buy: Assessment = { action: 'buy', productId: 'unknown', recommendation: 'proceed', concerns: [] };
const profile: Inspiration = { mode: 'product', interests: ['travel'], ageGroup: 'adult', gender: 'male', limitGrosz: 20_000 };
const gift = (message: string, inspiration = profile): RequestBody => ({ message, intent: { kind: 'assist', inspiration } });

test('profile is optional and contains only coarse, typed data in the model request', () => {
  const clean = gift('Plecak');
  assert.ok(request.safeParse(clean).success);
  assert.ok(request.safeParse(gift('Plecak', { mode: 'product', interests: [], limitGrosz: 20_000 })).success);
  const input = modelRequest(clean).input;
  assert.ok('preferences' in input);
  assert.deepEqual(input.preferences, { mode: 'product', interests: ['travel'], ageGroup: 'adult', gender: 'male' });
  for (const extra of [{ name: 'Ola' }, { age: 48 }, { description: 'Biega w parku' }, { history: ['G200'] }]) {
    const bad = gift('Plecak', { ...profile, ...extra });
    assert.equal(request.safeParse(bad).success, false);
    assert.deepEqual(modelRequest(bad).input, input);
  }
});

test('missing specific products never turn into unrelated ideas or disclose the profile to shops', async t => {
  const registry = new Registry(':memory:');
  t.after(() => registry.close());
  const actor = registry.open().session;
  const queries: string[] = [];
  const app = shop(registry, async ({ message }) => ({ ...buy, searchQuery: message }),
    undefined, undefined, undefined, async (query, _book, filters) => {
      queries.push(query);
      assert.equal('inspiration' in filters, false);
      assert.equal('interests' in filters, false);
      return undefined;
    });
  const before = app.snapshot(actor);
  for (const product of ['Lornetka', 'Mikroskop']) {
    const result = await app.ask(actor, gift(product));
    assert.equal(result.evidence.reason, 'NO_MATCH');
    assert.equal(result.evidence.writes, 0);
    assert.equal(result.catalog?.items.length ?? 0, 0);
    assert.equal(result.proposal, undefined);
  }
  assert.deepEqual(queries.map(q => q.toLowerCase()), ['lornetka', 'mikroskop']);
  const ideas = await app.ask(actor, gift('Pomysł na prezent', { mode: 'ideas', interests: [], limitGrosz: 20_000 }));
  assert.ok(ideas.catalog?.items.length);
  assert.equal(queries.length, 2);
  assert.deepEqual(app.snapshot(actor).wallet, before.wallet);
});

test('a simple backpack request in either language stays in budget with an uncertain category', async t => {
  const registry = new Registry(':memory:');
  t.after(() => registry.close());
  const actor = registry.open().session;
  const app = shop(registry, async () => ({ ...buy, amountPLN: '200' }));
  for (const input of ['Plecak do 200 zł', 'Backpack under 200 PLN']) {
    const result = await app.ask(actor, gift(input));
    assert.equal(result.evidence.reason, 'CATALOG_MATCH');
    assert.equal(result.evidence.writes, 0);
    assert.equal(result.proposal, undefined);
    assert.equal(result.catalog?.limitGrosz, 20_000);
    assert.ok(result.catalog?.items.length);
    assert.ok(result.catalog.items.every(item => item.category === 'backpack'));
  }
});
