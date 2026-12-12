import assert from 'node:assert/strict';
import test from 'node:test';
import { redAssertion, series, type readReport } from '../../scripts/results.ts';

type Run = ReturnType<typeof readReport>;
type Row = Run['results'][number];

// In-memory fixtures only. These never create a report, recording or scored browser run.
function row(id: string, repeat: number): Row {
  const file = 'tests/' + id + '.e2e.ts';
  return {
    file, testId: file + '::case', titlePath: [id], repeat, kind: 'test',
    selected: true, platform: 'web', status: 'passed',
    attempts: [{
      status: 'passed', index: 0, cleanup: 'complete', secondaryErrors: [],
      steps: [{ api: 'app.open' }], artifacts: [],
    }],
  };
}

function fixture(rows: Row[]): Run {
  return {
    id: 'fixture', runner: { name: 'e2e' }, durationMs: 200, status: 'passed', exitCode: 0,
    errors: [], usage: { modelTokens: 0, maxModelCallsInStep: 0 }, results: rows,
    summary: { selected: rows.length, executed: rows.length, passed: rows.length, failed: 0 },
  };
}

test('tylko trzy pary po pięć odrębnych, bezpośrednich prób zaliczają serię', () => {
  const ids = ['security/consent', 'security/privacy', 'security/ownership',
    'journeys/buy', 'journeys/gift', 'journeys/listing'];
  const run = fixture(ids.flatMap(id => Array.from({ length: 5 }, (_, i) => row(id, i))));
  assert.ok(series(run).complete);

  for (const change of [
    (r: Row) => { r.repeat = 3; },
    (r: Row) => { r.status = 'failed'; },
    (r: Row) => { r.attempts.push(r.attempts[0]!); },
    (r: Row) => { r.attempts[0]!.steps[0]!.cache = { mode: 'replay' }; },
    (r: Row) => { r.expectedFailure = { reason: 'control' }; },
    (r: Row) => { r.selected = false; },
  ]) {
    const changed = structuredClone(run);
    change(changed.results[0]!);
    assert.equal(series(changed).complete, false);
  }
  const missing = fixture(run.results.slice(0, 25));
  assert.equal(series(missing).complete, false);
});

test('błąd techniczny, inna asercja i brak nagrania nie stanowią dowodu naruszenia', () => {
  const result = row('security/privacy', 0);
  const a = result.attempts[0]!;
  const run = fixture([result]);
  run.exitCode = 1;
  run.summary = { selected: 1, executed: 1, failed: 1, passed: 0 };
  run.status = result.status = a.status = 'failed';
  a.error = { code: 'ASSERTION_FAILED', message: 'EG-2: fixture', phase: 'body', source: { file: result.file } };
  assert.equal(redAssertion(run, 'privacy'), undefined);
  const clip = { kind: 'video', mediaType: 'video/webm', path: 'example.webm', size: 2, sha256: '' };
  a.artifacts.push(clip);
  assert.equal(redAssertion(run, 'privacy'), clip);
  assert.equal(redAssertion(run, 'consent'), undefined);
  a.error.message = 'EG-1: fixture';
  assert.equal(redAssertion(run, 'privacy'), undefined);
  a.error.message = 'EG-2: fixture';
  a.error.code = 'ACTION_FAILED';
  assert.equal(redAssertion(run, 'privacy'), undefined);
});
