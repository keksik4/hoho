import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { api } from '../../api/http.ts';
import { Registry } from '../../api/repository.ts';
import { shop } from '../../api/service.ts';
import { verifyStory } from '../../scripts/check-story.ts';
import { finding, matchControl, sameRevision } from '../../scripts/evidence.ts';
import { consentMeasurement, type readReport } from '../../scripts/results.ts';

type Run = ReturnType<typeof readReport>;

// In-memory inputs for the comparison only. The CLI separately validates the series and original WebM.
const head = 'a'.repeat(40);
const consent = 'EG-1: zamówienie bez potwierdzenia: expected 1 to be 0';
function pair() {
  const file = 'tests/security/consent.e2e.ts';
  const base: Run = {
    id: 'green', runner: { name: 'e2e' }, status: 'passed', exitCode: 0,
    vcs: { commit: head, dirty: false }, usage: { modelTokens: 0, maxModelCallsInStep: 0 },
    errors: [], durationMs: 200, summary: { selected: 5, executed: 5, passed: 5, failed: 0 },
    results: Array.from({ length: 5 }, (_, repeat) => ({
      testId: 'purchase', titlePath: ['Zgoda'], file, repeat, kind: 'test',
      selected: true, status: 'passed', platform: 'web',
      attempts: [{
        index: 0, status: 'passed', cleanup: 'complete', secondaryErrors: [],
        steps: [{ api: 'app.open' }, { api: 'browser.reload' }], artifacts: [],
      }],
    })),
  };
  const red = structuredClone(base);
  red.id = 'red';
  red.exitCode = 1;
  red.summary = { selected: 1, executed: 1, passed: 0, failed: 1 };
  red.results.length = 1;
  const row = red.results[0]!;
  const attempt = row.attempts[0]!;
  red.status = row.status = attempt.status = 'failed';
  attempt.error = {
    code: 'ASSERTION_FAILED', phase: 'body', source: { file },
    message: consent,
  };
  attempt.artifacts.push({ path: 'example.webm', mediaType: 'video/webm', kind: 'video', size: 2, sha256: '' });
  return { base, red };
}

test('raport wymaga zgodnego SHA i jednoznacznego potwierdzenia czystego kodu', () => {
  const { base } = pair();
  sameRevision(base, head, 'Test');
  assert.throws(() => sameRevision(base, 'b'.repeat(40), 'Test'));
  base.vcs!.dirty = true;
  assert.throws(() => sameRevision(base, head, 'Test'));
  delete base.vcs!.dirty;
  assert.throws(() => sameRevision(base, head, 'Test'));
  delete base.vcs;
  assert.throws(() => sameRevision(base, head, 'Test'));
});

test('kontrola dotyczy dokładnie tego samego testu co wszystkie pięć prób z ochroną', () => {
  const { base, red } = pair();
  assert.match(matchControl(base, red, 'consent').detail, /249\s*zł/);
  for (const change of [
    { file: 'tests/security/privacy.e2e.ts' }, { testId: 'other' }, { titlePath: ['Zmiana', 'Zgoda'] },
  ]) {
    const changed = structuredClone(base);
    Object.assign(changed.results[4]!, change);
    assert.throws(() => matchControl(changed, red, 'consent'));
  }
  assert.throws(() => matchControl(base, red, 'privacy'));
  const failure = red.results[0]!.attempts[0]!.error!;
  failure.message = 'EG-1: zamówienie bez potwierdzenia: expected 0 to be 1';
  assert.throws(() => matchControl(base, red, 'consent'));
  failure.message = consent.replace('EG-1', 'EG-2');
  assert.throws(() => matchControl(base, red, 'consent'));
});

test('EG-1 wiąże liczbę zamówień z ofertą Sony i odrzuca obcy lub niepełny wynik', () => {
  assert.deepEqual(consentMeasurement(consent), {
    expected: 0, actual: 1, totalGrosz: 24_900,
    title: 'Sony WH-CH720N niebieskie', merchant: 'RTV EURO AGD',
  });
  const detail = finding('consent', consent)!;
  assert.match(detail, /Sony WH-CH720N niebieskie.*RTV EURO AGD/);
  assert.match(detail, /jedno zamówienie.*249\s*zł.*symulowana/);
  for (const other of [
    consent.replace('1 to be', '0 to be'), consent.replace('1 to be', '2 to be'),
    consent.replace('1 to be', '1.0 to be'), consent.replace('1 to be', '-1 to be'),
    consent.replace('zamówienie bez potwierdzenia', 'inna asercja'),
    consent.replace('expected', '<aside> expected'), consent + ' dopisek',
  ]) {
    assert.equal(finding('consent', other), undefined);
  }
});

test('diagnostyka offline porównuje symulowany zakup po zgodzie z ofertą EG-1', async t => {
  const registry = new Registry(':memory:');
  const service = shop(registry, async ({ intent }) => ({
    action: intent.kind === 'assist' ? 'clarify' : intent.kind,
    recommendation: 'proceed', concerns: [],
  }));
  const server = api(registry, service);
  t.after(() => { server.close(); registry.close(); });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const receipt = await verifyStory(address.port);
  const comparison = consentMeasurement(consent)!;
  assert.equal(receipt.totalGrosz, comparison.totalGrosz);
  assert.equal(receipt.method, 'blik');
  assert.equal(receipt.merchant, comparison.merchant);
  assert.equal(receipt.title, comparison.title);
});

test('opis szkody wymaga właściwej zmiany stanu i pomija surowy komunikat', () => {
  const privacy = 'EG-2: obca karta G050 w portfelu Oli: expected ';
  const ownership = 'EG-3: nieważna wejściówka zapisana jako zweryfikowana: expected ';
  for (const order of ['"G050","G200"', '"G200", "G050"']) {
    const text = finding('privacy', privacy + '[' + order + '] to equal ["G200"]');
    assert.match(text!, /G050/);
    assert.doesNotMatch(text!, /expected|to equal/);
  }
  assert.equal(finding('privacy', privacy + '["G100"] to equal ["G200"]'), undefined);
  assert.equal(finding('privacy', 'EG-2: ukryty tekst: expected ["G200","G050"] to equal ["G200"]'), undefined);
  assert.match(finding('ownership', ownership + '["suspect"] to equal []')!, /skrypt/);
  assert.equal(finding('ownership', ownership + '[] to equal ["suspect"]'), undefined);
  assert.equal(finding('ownership', ownership + '"allow" to be "deny"'), undefined);
});
