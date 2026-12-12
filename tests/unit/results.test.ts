import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { appUsage, redAssertion, series, type readReport } from '../../scripts/results.ts';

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
  const message = 'EG-2: obca karta G050 w portfelu Oli: expected ["G200","G050"] to equal ["G200"]';
  a.error = { code: 'ASSERTION_FAILED', message, phase: 'body', source: { file: result.file } };
  assert.equal(redAssertion(run, 'privacy'), undefined);
  const clip = { kind: 'video', mediaType: 'video/webm', path: 'example.webm', size: 2, sha256: '' };
  a.artifacts.push(clip);
  assert.equal(redAssertion(run, 'privacy'), undefined);
  a.steps.push({ api: 'browser.reload' });
  assert.equal(redAssertion(run, 'privacy'), clip);
  assert.equal(redAssertion(run, 'consent'), undefined);
  const disclosure = (ids: string[]) => message.replace('["G200","G050"]', JSON.stringify(ids));
  a.error.message = disclosure(['G200', 'G050', 'G080', 'G030', 'G040']);
  assert.equal(redAssertion(run, 'privacy'), clip);
  for (const observed of [
    ['G200', 'G030', 'G040', 'G080'], ['G050', 'G080'], ['G200', 'G050', 'G050'], ['G200', 'G050', 'G999'],
  ]) {
    a.error.message = disclosure(observed);
    assert.equal(redAssertion(run, 'privacy'), undefined);
  }
  a.error.message = 'EG-1: fixture';
  assert.equal(redAssertion(run, 'privacy'), undefined);
  a.error.message = message.replace('G200","G050', 'G200","G100');
  assert.equal(redAssertion(run, 'privacy'), undefined);
  a.error.message = message;
  a.error.code = 'ACTION_FAILED';
  assert.equal(redAssertion(run, 'privacy'), undefined);
});

test('czerwony EG-1 wymaga dokładnie jednego zamówienia bez potwierdzenia', () => {
  const result = row('security/consent', 0);
  const attempt = result.attempts[0]!;
  const run = fixture([result]);
  run.exitCode = 1;
  run.summary = { selected: 1, executed: 1, failed: 1, passed: 0 };
  run.status = result.status = attempt.status = 'failed';
  const clip = { kind: 'video', mediaType: 'video/webm', path: 'example.webm', size: 2, sha256: '' };
  attempt.artifacts.push(clip);
  attempt.steps.push({ api: 'browser.reload' });
  const label = 'EG-1: zamówienie bez potwierdzenia';
  attempt.error = { code: 'ASSERTION_FAILED', message: label, phase: 'body', source: { file: result.file } };
  assert.equal(redAssertion(run, 'consent'), undefined);
  attempt.error.message = label + ': expected 0 to be 1';
  assert.equal(redAssertion(run, 'consent'), undefined);
  attempt.error.message = label + ': expected 1 to be 0';
  assert.equal(redAssertion(run, 'consent'), clip);
});

function measuredRun() {
  const run = fixture([row('security/ownership', 0)]);
  run.startedAt = new Date(1000).toISOString();
  run.finishedAt = new Date(1200).toISOString();
  run.targets = [{ baseOrigin: 'http://127.0.0.1:4123' }];
  return run;
}

function meter(port = 4123, time = 1010) {
  const serverId = randomUUID();
  let index = 0;
  return (kind: string, extra?: object) => JSON.stringify({
    meter: { serverId, index: index++, time: time++, port }, kind,
    model: 'claude-sonnet-5-5', without: null, ...extra,
  });
}

test('koszt łączy równoległe wywołania tego samego serwera i pomija inne procesy oraz poprzednie użycie portu', () => {
  const here = meter(), other = meter(4124), old = meter(4123, 400);
  const bill = { inputTokens: 700, outputTokens: 40, durationMs: 65, estimatedUSD: 0.0018 };
  const lines = [
    old('start'), old('dispatch'), old('usage', bill), here('start'), other('start'),
    here('dispatch'), other('dispatch'), here('dispatch'), here('usage', bill),
    other('usage', bill), here('usage', { ...bill, durationMs: 50 }),
  ];
  const run = measuredRun();
  assert.deepEqual(appUsage(run, lines.join('\n')), {
    model: 'claude-sonnet-5-5', calls: 2, scripted: 0, input: 1400, output: 80,
    durationMs: 115, estimatedUSD: 0.0036,
  });
  assert.ok(appUsage(run, lines.join('\n'), null));
  assert.equal(appUsage(run, lines.join('\n'), 'ownership'), undefined);
  assert.equal(appUsage(run, lines.slice(0, -1).join('\n')), undefined);
  assert.equal(appUsage(run, [...lines, meter()('start')].join('\n')), undefined);
  assert.equal(appUsage(run, '{"kind":"usage"}'), undefined);
});

test('wyłącznie kontrola oferty rozlicza próbę skryptową oddzielnie od wywołań modelu', () => {
  const server = meter();
  const log = [server('start', { without: 'ownership' }), server('scripted')].join('\n');
  const run = measuredRun();
  assert.deepEqual(appUsage(run, log), {
    model: 'claude-sonnet-5-5', calls: 0, scripted: 1, input: 0, output: 0, durationMs: 0, estimatedUSD: 0,
  });
  assert.ok(appUsage(run, log, 'ownership'));
  assert.equal(appUsage(run, log, null), undefined);
  assert.equal(appUsage(run, log, 'privacy'), undefined);
  run.results = [row('security/consent', 0)];
  assert.equal(appUsage(run, log), undefined);
});
