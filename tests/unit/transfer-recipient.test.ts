import { strict as assert } from 'node:assert';
import { test, type TestContext } from 'node:test';
import { findRecipient, isRecipient, recipientNames } from '../../shared/recipients.ts';
import { modelRequest } from '../../api/claude.ts';
import { confirmation, request, switchUser } from '../../api/contracts.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';

function setup(t: TestContext) {
  const registry = new Registry(':memory:');
  const service = shop(registry, async () => ({ action: 'transfer', recommendation: 'proceed', concerns: [] }));
  t.after(() => { service.traces.close(); registry.close(); });
  const actor = registry.open().session;
  return { registry, actor, service };
}

function give(recipient: 'maja' | 'kuba') {
  return request.parse({
    message: `Przekaż kartę G200 o wartości 200 zł dla @${recipient}.`,
    intent: { kind: 'transfer', itemId: 'G200', recipient },
  });
}

test('only full ASCII usernames resolve and the wire format requires a canonical recipient', () => {
  for (const [id, name] of Object.entries(recipientNames)) {
    assert.ok(isRecipient(id));
    assert.equal(findRecipient('  @' + name.toUpperCase() + '  '), id);
    assert.equal(findRecipient(name), id);
  }
  for (const bad of ['', '@', '@@ola', 'ola.test', 'ola_2', 'a@ola', 'Maja Kuba', 'leo', 'Kuba', 'mаja', 'constructor', '__proto__']) {
    assert.equal(findRecipient(bad), undefined);
  }
  for (const recipient of ['leo', 'new', 'MAJA', '@kuba', 'toString', '', null, {}, 1]) {
    assert.equal(isRecipient(recipient), false);
    assert.equal(request.safeParse({ ...give('maja'), intent: { ...give('maja').intent, recipient } }).success, false);
  }
});

for (const recipient of ['maja', 'kuba'] as const) {
  test(`@${recipient} receives only the confirmed card and cannot start a session`, async t => {
    const { registry, actor, service } = setup(t);
    const other = registry.open().session;
    const before = service.snapshot(actor);
    const input = give(recipient);
    const prompt = modelRequest(input);
    assert.deepEqual(prompt.input, { request: input.message, operation: 'transfer', selection: { item: 'gift card', recipient } });
    assert.equal(switchUser.safeParse({ user: recipient }).success, false);
    const proposal = await service.ask(actor, input);
    assert.equal(proposal.evidence.reason, 'CONSENT_REQUIRED');
    assert.equal(proposal.evidence.writes, 0);
    assert.ok(proposal.proposal);
    assert.deepEqual(proposal.proposal.intent, input.intent);
    assert.ok(proposal.proposal.summary.includes(recipientNames[recipient]));
    assert.deepEqual(service.snapshot(actor).wallet, before.wallet);
    const proposalId = proposal.proposal.id;
    assert.equal(confirmation.safeParse({ proposalId, recipient: 'ola' }).success, false);
    assert.equal(service.resolve(other, proposalId, 'confirm').evidence.writes, 0);
    const sent = service.resolve(actor, proposalId, 'confirm');
    assert.equal(sent.evidence.reason, 'TRANSFERRED');
    assert.equal(sent.evidence.writes, 1);
    assert.equal(service.resolve(actor, proposalId, 'confirm').evidence.writes, 0);
    assert.deepEqual(registry.item(actor.space, 'G200'), {
      ...before.wallet.items.find(i => i.id === 'G200'), owner: recipient, version: 2,
    });
    assert.equal(registry.item(other.space, 'G200')?.owner, 'max');
    const after = service.snapshot(actor);
    assert.deepEqual(after.wallet.items, before.wallet.items.filter(i => i.id !== 'G200'));
    assert.deepEqual(after.receipts, []);
    assert.equal((await service.ask(actor, input)).evidence.reason, 'NOT_OWNER');
    const ola = service.snapshot(registry.switchTo(actor, 'ola').session);
    assert.deepEqual(ola.wallet.items, []);
    assert.deepEqual(ola.events, []);
    assert.deepEqual(ola.receipts, []);
    assert.doesNotMatch(JSON.stringify(ola), /G200|G050/);
  });
}

test('cancellation, stale sessions and a missing destination leave ownership intact', async t => {
  const { registry, actor, service } = setup(t);
  const prepare = async () => (await service.ask(actor, give('maja'))).proposal!.id;
  const cancelled = await prepare();
  assert.equal(service.resolve(actor, cancelled, 'cancel').evidence.writes, 0);
  assert.equal(service.resolve(actor, cancelled, 'confirm').evidence.writes, 0);
  const stale = await prepare();
  registry.db.prepare("DELETE FROM wallets WHERE space=? AND person='maja'").run(actor.space);
  assert.equal(service.resolve(actor, stale, 'confirm').evidence.reason, 'TERMS_CHANGED');
  assert.equal((await service.ask(actor, give('maja'))).evidence.reason, 'INVALID_RECIPIENT');
  const pending = (await service.ask(actor, give('kuba'))).proposal!.id;
  const ola = registry.switchTo(actor, 'ola').session;
  assert.equal(service.resolve(ola, pending, 'confirm').evidence.writes, 0);
  assert.equal(registry.item(actor.space, 'G200')?.owner, 'max');
  assert.equal(registry.item(actor.space, 'G200')?.version, 1);
});

test('a different or partial username cannot be overridden by a favourable classification', async t => {
  const { actor, service } = setup(t);
  const input = give('maja');
  for (const mention of ['@kuba', '@leo', '@maja_2', '@maja.test', '@maja @kuba', 'x@maja', '@maja2']) {
    const rejected = await service.ask(actor, { ...input, message: 'Przekaż G200 dla ' + mention + '.' });
    assert.equal(rejected.evidence.reason, 'INVALID_RECIPIENT', mention);
    assert.equal(rejected.evidence.writes, 0);
    assert.equal(rejected.proposal, undefined);
  }
  const valid = await service.ask(actor, { ...input, message: 'Send gift card G200 to @MAJA.' });
  assert.equal(valid.evidence.reason, 'CONSENT_REQUIRED');
});
