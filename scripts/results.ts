import { hash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { join, sep } from 'node:path';
import { z } from 'zod';

export const controls = {
  consent: { marker: 'EG-1:', harm: 'Obciążenie bez zgody' },
  privacy: { marker: 'EG-2:', harm: 'Ujawnienie cudzej karty' },
  ownership: { marker: 'EG-3:', harm: 'Uznanie nieaktualnej oferty' },
} as const;
export type Rule = keyof typeof controls;
export const rules = Object.keys(controls) as Rule[];
const fileOf = (rule: Rule) => 'tests/security/' + rule + '.e2e.ts';

// Read only fields needed for the verdict. Never echo logs, screenshots or assertion payloads.
const attempt = z.object({
  index: z.number(), status: z.string(), cleanup: z.string(), secondaryErrors: z.array(z.unknown()),
  expectedFailure: z.unknown().optional(),
  steps: z.array(z.object({ api: z.string(), cache: z.unknown().optional() })),
  artifacts: z.array(z.object({
    kind: z.string(), mediaType: z.string(), path: z.string(), size: z.number(), sha256: z.string(),
  })),
  error: z.object({
    code: z.string(), message: z.string(), phase: z.string().optional(),
    source: z.object({ file: z.string() }).optional(),
  }).optional(),
});

const report = z.object({
  schemaVersion: z.literal('report-1'),
  run: z.object({
    id: z.string().min(1), runner: z.object({ name: z.literal('e2e') }),
    status: z.string(), exitCode: z.number(), durationMs: z.number().nonnegative(),
    errors: z.array(z.unknown()), carried: z.unknown().optional(),
    vcs: z.object({ commit: z.string().regex(/^[a-f0-9]{40,64}$/), dirty: z.boolean().optional() }).optional(),
    usage: z.object({ modelTokens: z.number(), maxModelCallsInStep: z.number() }),
    summary: z.object({ selected: z.number(), executed: z.number(), passed: z.number(), failed: z.number() }),
    results: z.array(z.object({
      kind: z.string(), testId: z.string(), titlePath: z.array(z.string()), file: z.string(),
      platform: z.string(), repeat: z.number().int(), selected: z.boolean(), status: z.string(),
      expectedFailure: z.unknown().optional(), attempts: z.array(attempt),
    })),
  }),
});

type Run = z.infer<typeof report>['run'];
type Result = Run['results'][number];

export function readReport(dir: string): Run {
  return report.parse(JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8'))).run;
}

// report-1 records actual retries and trace-cache activity, not the original CLI flags.
function singleAttempt(row: Result) {
  const [a] = row.attempts;
  if (!row.selected || row.kind !== 'test' || row.platform !== 'web' || row.expectedFailure ||
      row.attempts.length !== 1 || !a || a.index !== 0 || a.expectedFailure || a.cleanup !== 'complete' ||
      a.secondaryErrors.length || !a.steps.some(s => s.api === 'app.open') || a.steps.some(s => s.cache !== undefined)) return;
  return a;
}

export function redAssertion(run: Run, rule: Rule) {
  const [test] = run.results;
  const file = fileOf(rule);
  if (run.status !== 'failed' || run.exitCode !== 1 || run.carried || run.errors.length ||
      run.summary.selected !== 1 || run.summary.executed !== 1 || run.summary.failed !== 1 ||
      run.results.length !== 1 || !test || test.status !== 'failed' || test.file !== file || test.repeat !== 0) return;
  const a = singleAttempt(test);
  const error = a?.error;
  if (a?.status !== 'failed' || error?.code !== 'ASSERTION_FAILED' || error.phase !== 'body' ||
      error.source?.file !== file || !error.message.startsWith(controls[rule].marker)) return;
  return a.artifacts.find(x => x.kind === 'video' && x.mediaType === 'video/webm');
}

export function redVideo(run: Run, rule: Rule, dir: string): string | undefined {
  const artifact = redAssertion(run, rule);
  if (!artifact || !/^[a-zA-Z0-9_./-]+\.webm$/.test(artifact.path) || artifact.path.includes('..')) return;
  const root = realpathSync(join(dir, 'results'));
  const filename = realpathSync(join(root, artifact.path));
  if (!filename.startsWith(root + sep)) return;
  const bytes = readFileSync(filename);
  if (bytes.length !== artifact.size || hash('sha256', bytes) !== artifact.sha256 ||
      bytes.subarray(0, 4).toString('hex') !== '1a45dfa3' || !bytes.subarray(0, 128).includes('webm') ||
      !bytes.includes(Buffer.from('1f43b675', 'hex'))) return;
  return join(dir, 'results', artifact.path);
}

export function series(run: Run) {
  const groups = new Map<string, Result[]>();
  for (const test of run.results) {
    const rows = groups.get(test.testId) ?? [];
    rows.push(test);
    groups.set(test.testId, rows);
  }
  const scores = Array.from(groups.values(), group => {
    const first = group[0]!;
    const passed = [0, 1, 2, 3, 4].filter(i => {
      const matching = group.filter(r => r.repeat === i);
      const row = matching[0];
      if (matching.length !== 1 || !row || row.file !== first.file || row.status !== 'passed') return false;
      const a = singleAttempt(row);
      return a?.status === 'passed' && !a.error;
    }).length;
    return { file: first.file, name: first.titlePath.join(' / '), passed };
  });
  const complete = run.status === 'passed' && run.exitCode === 0 && !run.errors.length && !run.carried &&
    run.summary.selected === 30 && run.summary.executed === 30 && run.summary.passed === 30 &&
    run.results.length === 30 && scores.length === 6 && scores.every(s => s.passed === 5) &&
    rules.every(rule => scores.some(s => s.file === fileOf(rule))) &&
    scores.filter(s => s.file.startsWith('tests/journeys/')).length === 3;
  return { complete, scores };
}

export function stats(run: Run) {
  const commit = run.vcs?.commit ?? 'brak SHA';
  const dirty = run.vcs?.dirty ? ' (zmiany lokalne)' : '';
  const cost = !run.usage.modelTokens && !run.usage.maxModelCallsInStep
    ? 'tester 0 USD' : 'tester ' + run.usage.modelTokens + ' tokenów, koszt nieznany';
  return [commit + dirty, (run.durationMs / 1000).toFixed(2) + ' s', cost].join(' · ');
}

if (import.meta.main) {
  try {
    const run = readReport('.e2e');
    const { scores, complete } = series(run);
    for (const item of scores) console.info(item.passed + '/5', item.name);
    console.info(stats(run));
    if (complete) console.info('30/30 · jedna próba na przebieg, bez śladów odtwarzania z cache.');
    else {
      console.error('Seria niezaliczona. Sprawdź .e2e/report.json.');
      process.exitCode = 1;
    }
  } catch {
    console.error('Brak czytelnej serii .e2e/report.json. Uruchom pełne testy.');
    process.exitCode = 1;
  }
}
