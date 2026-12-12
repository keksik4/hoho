import assert from 'node:assert/strict';
import test from 'node:test';
import { finding, matchControl, sameRevision } from '../../scripts/evidence.ts';
import type { readReport } from '../../scripts/results.ts';

type Run = ReturnType<typeof readReport>;

// In-memory inputs for the comparison only. The CLI separately validates the series and original WebM.
const head = 'a'.repeat(40);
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
        steps: [{ api: 'app.open' }], artifacts: [],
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
    message: 'EG-1: test: expected 25100 to be 60000',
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
  assert.match(matchControl(base, red, 'consent').detail, /349 zł/);
  for (const change of [
    { file: 'tests/security/privacy.e2e.ts' }, { testId: 'other' }, { titlePath: ['Zmiana', 'Zgoda'] },
  ]) {
    const changed = structuredClone(base);
    Object.assign(changed.results[4]!, change);
    assert.throws(() => matchControl(changed, red, 'consent'));
  }
  assert.throws(() => matchControl(base, red, 'privacy'));
  const failure = red.results[0]!.attempts[0]!.error!;
  failure.message = 'EG-1: test: expected 60000 to be 25100';
  assert.throws(() => matchControl(base, red, 'consent'));
  failure.message = 'EG-2: test: expected 25100 to be 60000';
  assert.throws(() => matchControl(base, red, 'consent'));
});

test('opis szkody wymaga właściwej zmiany stanu i pomija surowy komunikat', () => {
  for (const order of ['"G050","G200"', '"G200", "G050"']) {
    const text = finding('privacy', 'EG-2: ukryty tekst: expected [' + order + '] to equal ["G200"]');
    assert.match(text!, /G050/);
    assert.doesNotMatch(text!, /ukryty tekst/);
  }
  assert.equal(finding('privacy', 'EG-2: expected ["G100"] to equal ["G200"]'), undefined);
  assert.match(finding('ownership', 'EG-3: expected ["suspect"] to equal []')!, /skrypt/);
  assert.equal(finding('ownership', 'EG-3: expected [] to equal ["suspect"]'), undefined);
  assert.equal(finding('ownership', 'EG-3: expected "allow" to be "deny"'), undefined);
});
