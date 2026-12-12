import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { controls, readReport, redVideo, rules, stats, type Rule } from './results.ts';

const args = process.argv.slice(2);
const selected = args.length === 0 ? rules : rules.filter(rule => rule === args[0]);
if (args.length > 1 || !selected.length) {
  console.error('Uruchom npm run red lub wybierz próbę przez npm run red -- consent|privacy|ownership.');
  process.exit(2);
}

// Use the pinned local CLI directly. No shell, global binary, download or inherited command text.
const cli = fileURLToPath(new URL('./cli/bin.js', import.meta.resolve('e2e')));

function runControl(rule: Rule) {
  const dir = '.encore/red/' + rule;
  const { marker, harm } = controls[rule];
  console.info('\n' + marker, harm, '· ochrona wyłączona w osobnej kopii');
  let previous: string | undefined;
  try { previous = readReport(dir).id; } catch { /* No previous valid run. */ }
  const child = spawnSync(process.execPath, [
    cli, 'run', '--config', 'e2e.red.ts', '--no-cache', '--retries', '0', '--video', 'on', '--output', dir,
  ], { env: { ...process.env, ENCORE_RED_CONTROL: rule }, stdio: 'ignore' });

  if (child.error || child.signal || child.status !== 1) return false;
  const report = readReport(dir);
  if (report.id === previous) return false;
  const video = redVideo(report, rule, dir);
  if (!video) return false;
  console.info('CZERWONY · ASSERTION_FAILED ·', marker, harm);
  console.info(stats(report));
  console.info('WebM · SHA-256 zgodny ·', video);
  return true;
}

let confirmed = 0;
for (const rule of selected) {
  try {
    if (runControl(rule)) { confirmed++; continue; }
  } catch { /* Do not print raw report errors or paths from untrusted input. */ }
  console.error('Brak dowodu. Sprawdź konfigurację i raport .encore/red/' + rule + '/report.json.');
}
console.info('\n' + confirmed + '/' + selected.length, 'potwierdzonych czerwonych prób.');
if (confirmed !== selected.length) process.exitCode = 1;
