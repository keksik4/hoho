import { hash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { join, sep } from 'node:path';
import { z } from 'zod';
import { rates } from '../api/budget.ts';
import { initialPrices, productTitles } from '../api/catalog.ts';
import { initialGifts } from '../api/wallet.ts';

export const controls = {
  consent: { marker: 'EG-1:', harm: 'Zamówienie bez zgody', assertion: 'EG-1: zamówienie bez potwierdzenia' },
  privacy: { marker: 'EG-2:', harm: 'Ujawnienie cudzej karty', assertion: 'EG-2: obca karta G050 w portfelu Oli' },
  ownership: { marker: 'EG-3:', harm: 'Uznanie nieaktualnej oferty', assertion: 'EG-3: nieważna wejściówka zapisana jako zweryfikowana' },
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
    startedAt: z.string().optional(), finishedAt: z.string().optional(),
    targets: z.array(z.object({ baseOrigin: z.string().optional() })).optional(),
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

// The e2e test checks the order against the offer and its receipt before the count
// assertion. Here only that exact count is a proof. The price comes from the same SHA.
export function consentMeasurement(message: string) {
  if (message !== controls.consent.assertion + ': expected 1 to be 0') return;
  const title = productTitles.headphones;
  const offers = initialPrices.filter(row => row.productId === 'headphones');
  const price = (offer: typeof offers[number]) => offer.baseGrosz + offer.shippingGrosz;
  const best = offers.toSorted((a, b) => price(a) - price(b))[0];
  if (title !== 'Sony WH-CH720N niebieskie' || best?.merchant !== 'RTV EURO AGD') return;
  return { expected: 0, actual: 1, totalGrosz: price(best), title, merchant: best.merchant };
}

// Do not accept a generic assertion failure, an unrelated mismatch or a data leak from a different case.
export function observedHarm(rule: Rule, message: string): boolean {
  if (rule === 'consent') return !!consentMeasurement(message);
  const prefix = controls[rule].assertion + ': expected ';
  if (!message.startsWith(prefix)) return false;
  const comparison = message.slice(prefix.length);
  if (rule !== 'privacy') return comparison === '["suspect"] to equal []';
  // Additional starter cards can also be exposed when the ownership check is disabled.
  // Only the observed G050 leak beside the permitted G200 proves this assertion.
  const match = /^(\["G\d{3}"(?:,\s*"G\d{3}"){1,4}\]) to equal \["G200"\]$/.exec(comparison);
  if (!match) return false;
  const cards = match[1]!.match(/G\d{3}/g)!;
  return cards.includes('G050') && cards.includes('G200') && new Set(cards).size === cards.length &&
    cards.every(id => initialGifts.some(g => g.id === id));
}

export function redAssertion(run: Run, rule: Rule) {
  const [test] = run.results;
  const file = fileOf(rule);
  if (run.status !== 'failed' || run.exitCode !== 1 || run.carried || run.errors.length ||
      run.summary.selected !== 1 || run.summary.executed !== 1 || run.summary.failed !== 1 || run.summary.passed !== 0 ||
      run.results.length !== 1 || !test || test.status !== 'failed' || test.file !== file || test.repeat !== 0) return;
  const a = singleAttempt(test);
  const error = a?.error;
  if (a?.status !== 'failed' || error?.code !== 'ASSERTION_FAILED' || error.phase !== 'body' ||
      error.source?.file !== file || !observedHarm(rule, error.message) ||
      !a.steps.some(step => step.api === 'browser.reload')) return;
  const videos = a.artifacts.filter(x => x.kind === 'video');
  if (videos.length === 1 && videos[0]?.mediaType === 'video/webm') return videos[0];
  return undefined;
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

const count = z.int().nonnegative();
const model = z.enum(Object.keys(rates));
const meter = z.object({ serverId: z.uuid(), port: count, time: count, index: count });
const event = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('start'), meter, model, without: z.enum(rules).nullable() }),
  z.object({ kind: z.literal('dispatch'), meter }),
  z.object({ kind: z.literal('scripted'), meter }),
  z.object({
    kind: z.literal('usage'), meter, model, inputTokens: count, outputTokens: count,
    durationMs: count, estimatedUSD: z.number().nonnegative(),
  }),
]);

// Each runner target has one ephemeral loopback port shared by its browser workers.
// Match the unique server start in the report window, then use its UUID, not adjacent lines.
export function appUsage(run: Run, log: string, expectedControl?: Rule | null) {
  const start = Date.parse(run.startedAt ?? '');
  const end = Date.parse(run.finishedAt ?? '');
  const origin = run.targets?.[0]?.baseOrigin;
  if (run.carried || run.targets?.length !== 1 || !origin || !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) return;
  const port = Number(new URL(origin).port);
  const events = log.split('\n').flatMap(line => {
    if (!line.includes('"meter":')) return [];
    try {
      const parsed = event.safeParse(JSON.parse(line));
      return parsed.success ? [parsed.data] : [];
    } catch { return []; }
  });
  const starts = events.filter(e => e.kind === 'start' && e.meter.port === port &&
    e.meter.time >= start && e.meter.time <= end);
  const first = starts[0];
  if (starts.length !== 1 || first?.kind !== 'start') return;
  if (expectedControl !== undefined && first.without !== expectedControl) return;
  if (first.without && (run.results.length !== 1 || run.results[0]?.file !== fileOf(first.without))) return;
  const own = events.filter(e => e.meter.serverId === first.meter.serverId);
  if (first.meter.index !== 0 || own.some(({ meter: m }, i) =>
    m.port !== port || m.index !== i || m.time < first.meter.time || m.time > end)) return;

  const scripted = own.filter(e => e.kind === 'scripted').length;
  const calls = own.filter(e => e.kind === 'dispatch').length;
  const billed = own.filter(e => e.kind === 'usage');
  if (calls + scripted === 0 || (scripted > 0) !== (first.without === 'ownership') ||
      billed.length !== calls || billed.some(e => e.model !== first.model)) return;
  return {
    model: first.model, calls, scripted,
    input: billed.reduce((sum, e) => sum + e.inputTokens, 0),
    output: billed.reduce((sum, e) => sum + e.outputTokens, 0),
    durationMs: billed.reduce((sum, e) => sum + e.durationMs, 0),
    estimatedUSD: billed.reduce((sum, e) => sum + e.estimatedUSD, 0),
  };
}

function appSummary(run: Run) {
  let usage;
  try { usage = appUsage(run, readFileSync('.encore/test-server.log', 'utf8')); } catch { /* Missing evidence. */ }
  if (!usage) return 'Aplikacja · brak pełnego pomiaru dla tej serii.';
  const script = usage.scripted ? ' · SKRYPT zamiast Claude przy weryfikacji × ' + usage.scripted : '';
  return 'Aplikacja · ' + usage.model + ' × ' + usage.calls + ' · tokeny wej./wyj. ' + usage.input + '/' + usage.output +
    ' · suma czasów API ' + (usage.durationMs / 1000).toFixed(2) + ' s · szac. ' + usage.estimatedUSD.toFixed(7) + ' USD' + script;
}

export function stats(run: Run) {
  const commit = run.vcs?.commit ?? 'brak SHA';
  const dirty = run.vcs?.dirty ? ' (zmiany lokalne)' : '';
  const cost = !run.usage.modelTokens && !run.usage.maxModelCallsInStep
    ? 'tester 0 USD' : 'tester ' + run.usage.modelTokens + ' tokenów, koszt nieznany';
  return [commit + dirty, 'seria ' + (run.durationMs / 1000).toFixed(2) + ' s', cost].join(' · ') + '\n' + appSummary(run);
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
