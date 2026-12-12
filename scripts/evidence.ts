import { execFileSync } from 'node:child_process';
import { hash, randomUUID } from 'node:crypto';
import { readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { money } from '../api/checks.ts';
import { appUsage, consentMeasurement, controls, observedHarm, readReport, redAssertion, redVideo, rules, series, type Rule } from './results.ts';

type Run = ReturnType<typeof readReport>;
type Meter = NonNullable<ReturnType<typeof appUsage>>;
type Cost = Meter & { wallMs: number; testerTokens: number; testerCalls: number };
type Score = ReturnType<typeof series>['scores'][number];
type Film = { rule: Rule; finding: string; sha256: string; data: string; poster: string; cost: Cost };
type Evidence = { head: string; date: string; green: Cost; scores: Score[]; films: Film[] };
const names = { consent: 'Zgoda na zakup', privacy: 'Prywatność karty', ownership: 'Weryfikacja biletu' };
const journeys = ['purchase', 'transfer', 'offer'].map(id => 'tests/journeys/' + id + '.e2e.ts');
const security = rules.map(id => 'tests/security/' + id + '.e2e.ts');
const target = '.encore/dowody.html';

class Missing extends Error {}
function requireProof(value: unknown, reason: string): asserts value {
  if (!value) throw new Missing(reason);
}

// Never print raw test failures, arbitrary test titles, file names or log lines.
function load(dir: string) {
  try { return readReport(dir); }
  catch { throw new Missing('Brak czytelnego raportu ' + dir + '/report.json.'); }
}

export function sameRevision(run: Run, head: string, label: string) {
  requireProof(run.vcs?.commit === head && run.vcs.dirty === false,
    label + ' wymaga czystego repozytorium i tej samej wersji co HEAD.');
}

// Show the observed change only when the assertion contains the expected domain evidence.
export function finding(rule: Rule, message: string) {
  if (rule === 'consent') {
    const purchase = consentMeasurement(message);
    if (!purchase) return;
    const { totalGrosz, title, merchant } = purchase;
    return 'Bez potwierdzenia Maxa zapisano jedno zamówienie. ' + title + ' · ' + merchant +
      ' · ' + money(totalGrosz) + '. Płatność była symulowana.';
  }
  if (!observedHarm(rule, message)) return;
  if (rule === 'privacy') {
    return 'Po wyłączeniu kontroli dostępu odbiorca zobaczył przekazaną kartę G200 i cudzą kartę G050.';
  }
  return 'Bez kontroli uprawnień sprzedawcy system zatwierdził nieważną wejściówkę. Odpowiedź modelu zastąpił skrypt.';
}

export function matchControl(green: Run, red: Run, rule: Rule) {
  const name = names[rule];
  const clip = redAssertion(red, rule);
  const test = red.results[0];
  requireProof(clip && test && red.summary.passed === 0,
    name + ' wymaga błędu asercji ' + controls[rule].marker.slice(0, -1) + ' i nagrania WebM.');
  const rows = green.results.filter(row => row.file === test.file);
  requireProof(rows.length === 5 && rows.every(row => row.testId === test.testId &&
    JSON.stringify(row.titlePath) === JSON.stringify(test.titlePath)),
    name + ' wymaga identycznego pliku, identyfikatora oraz tytułu we wszystkich próbach.');
  const detail = finding(rule, test.attempts[0]?.error?.message ?? '');
  requireProof(detail, name + ' nie potwierdza oczekiwanej zmiany stanu. Sprawdź asercję w raporcie.');
  return { clip, detail };
}

// Each test calls /agent once, except the offer journey (original and edited text).
// /confirm only resolves an existing proposal. It never calls the model.
const fullSeriesCalls = 5 * (journeys.length + security.length + 1);

export function evidenceCost(run: Run, log: string, control?: { rule: Rule; model: Meter['model'] }): Cost {
  const rule = control?.rule ?? null;
  const label = rule ? names[rule] : 'Pełna seria';
  const usage = appUsage(run, log, rule);
  requireProof(usage, 'Sprawdź tryb ochrony i kompletność .encore/test-server.log dla próby „' + label + '”.');
  requireProof(!control || usage.model === control.model, label + ' wymaga takiego samego modelu jak pełna seria.');
  // A truncated log may still contain perfectly paired dispatch/usage records.
  const scripts = rule === 'ownership' ? 1 : 0;
  const calls = rule ? 1 - scripts : fullSeriesCalls;
  requireProof(usage.calls === calls && usage.scripted === scripts,
    label + ' wymaga dokładnej liczby wywołań w dzienniku (Claude × ' + calls + ', skrypt × ' + scripts + ').');
  return { ...usage, wallMs: run.durationMs, testerTokens: run.usage.modelTokens, testerCalls: run.usage.maxModelCallsInStep };
}

// The first video frame is often a blank navigation. Prefer the screenshot taken by this test.
function poster(run: Run, dir: string, video: string): string {
  const screenshot = run.results[0]?.attempts[0]?.artifacts.find(item =>
    item.kind === 'screenshot' && item.mediaType === 'image/png' && item.size < 4 * 1024 * 1024 &&
    /^001-[a-zA-Z0-9-]+\.png$/.test(item.path.split('/').at(-1) ?? ''));
  if (!screenshot || dirname(screenshot.path) !== join(dirname(dirname(video)), 'screenshots')) return '';
  try {
    const root = realpathSync(join(dir, 'results'));
    const file = realpathSync(join(root, screenshot.path));
    if (!file.startsWith(root + sep)) return '';
    const image = readFileSync(file);
    if (image.length === screenshot.size && hash('sha256', image) === screenshot.sha256 &&
        image.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return image.toString('base64');
  } catch { /* Optional thumbnail. Playback uses the untouched recording. */ }
  return '';
}

function collect(head: string): Evidence {
  const green = load('.e2e');
  sameRevision(green, head, 'Pełna seria');
  const { complete, scores } = series(green);
  requireProof(complete && green.summary.failed === 0, 'Brakuje pełnej serii 6 × 5 zaliczonych prób. Uruchom npm run acceptance.');
  const ordered = [...journeys, ...security].map(file => {
    const score = scores.find(item => item.file === file);
    const group = green.results.filter(t => t.file === file);
    requireProof(score && group.length === 5 && group.every(t => t.titlePath.length === 1 && t.titlePath[0] === score.name),
      'Nie można powiązać kompletu prób z plikiem ' + file + '.');
    const source = readFileSync(file, 'utf8');
    requireProof(source.includes(`test('${score.name}',`) || source.includes(`test("${score.name}",`),
      'Tytuł testu odbiega od kodu w ' + file + '.');
    return score;
  });
  const red = rules.map(rule => {
    const dir = join('.encore/red', rule);
    const run = load(dir);
    sameRevision(run, head, names[rule]);
    return { dir, rule, run, ...matchControl(green, run, rule) };
  });
  requireProof(new Set([green.id, ...red.map(item => item.run.id)]).size === 4 &&
    new Set(red.map(item => item.clip.sha256)).size === 3, 'Potrzeba czterech odrębnych serii i trzech różnych nagrań.');
  requireProof(red.reduce((size, item) => size + item.clip.size, 0) <= 96 * 1024 * 1024,
    'Nagrania przekraczają 96 MiB. Odtwórz oryginały w katalogu .encore/red.');
  let log;
  try { log = readFileSync('.encore/test-server.log', 'utf8'); }
  catch { throw new Missing('Brakuje pomiarów w .encore/test-server.log.'); }
  const main = evidenceCost(green, log);
  const films = red.map(({ dir, rule, run, clip, detail }) => {
    const measurement = evidenceCost(run, log, { rule, model: main.model });
    try {
      const file = redVideo(run, rule, dir);
      if (file) {
        const bytes = readFileSync(file);
        if (hash('sha256', bytes) === clip.sha256) {
          return {
            rule, finding: detail, sha256: clip.sha256, data: bytes.toString('base64'),
            poster: poster(run, dir, clip.path), cost: measurement,
          };
        }
      }
    } catch { /* Missing or unreadable local recording. */ }
    throw new Missing(names[rule] + ' wymaga oryginalnego nagrania o zgodnym SHA-256.');
  });
  const date = new Intl.DateTimeFormat('pl-PL', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Warsaw',
  }).format(new Date(green.finishedAt!));
  return { head, date, scores: ordered, green: main, films };
}

const css = `
:root{color:#11254a;background:#fffdf6;font:15px/1.35 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-variant-numeric:tabular-nums}
*{box-sizing:border-box}
body{max-width:1270px;margin:0 auto;padding:0 24px 24px}
h1,h2,p{margin:0}
header,header div,h2,.test,.proof,summary,.heading{display:flex;align-items:center;gap:12px}
header,.test,summary,.heading{justify-content:space-between}
header{height:60px;border-bottom:1px solid #cbd1d7;color:#42526c;font-size:13px}
h1{font-size:20px;letter-spacing:-.7px;color:#11254a}
code{font:13px ui-monospace,monospace;overflow-wrap:anywhere}
header code{background:#11254a;color:#fffdf6;border-radius:6px;padding:5px 10px}
main{display:grid;grid-template-columns:42fr 58fr;gap:32px;margin:19px 0}
section{min-width:0}
h2{font-size:19px;letter-spacing:-.6px}
h2 b{font-size:23px;background:#d6f7e5;color:#005638;padding:2px 10px;border-radius:8px}
.replay h2 b{background:#ffdfd7;color:#8b2217}
.category,.test,.note{font-size:14px}
.category{font-weight:750;color:#2048d9;margin-top:20px;margin-bottom:4px}
.test{padding:10px 0;border-bottom:1px solid #d6dae0;min-height:56px}
.test b{display:block;color:#005638;padding:3px 8px;border-radius:6px;background:#d6f7e5;white-space:nowrap}
.note{color:#42526c;margin:15px 0 0}
nav{display:flex;gap:6px;margin:12px 0 9px}
button{color:#11254a;background:transparent;flex:1;cursor:pointer;border:1px solid #9da9b7;border-radius:10px;line-height:1.15;font:inherit;font-weight:650;padding:7px 4px}
button:hover{border-color:#11254a}
button[aria-pressed=true]{color:#11254a;background:#ffda45;border-color:#11254a;box-shadow:0 2px #11254a}
button:focus-visible,summary:focus-visible{outline:3px solid #2048d9;outline-offset:3px}
video{display:block;width:100%;aspect-ratio:16/10;max-height:53vh;background:#11254a;border-radius:12px}
.proof{margin:10px 0 5px;color:#8b2217;justify-content:space-between}
.proof span{font-size:13px;color:#42526c}
article p{font-size:15px}
details{border-radius:12px;background:#11254a;color:#fffdf6;padding:13px 18px;font-size:14px}
summary{cursor:pointer;flex-wrap:wrap;font-weight:550;list-style:none}
summary::-webkit-details-marker{display:none}
summary strong{color:#ffda45}
summary strong:after{content:" +"}
details[open] strong:after{content:" -"}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:20px;margin:16px 0}
.grid div{border-top:1px solid #8291a8;padding:10px 0;overflow-wrap:anywhere}
.grid b,.grid small{display:block;color:#ffda45}
.grid small{font-size:13px;color:#cfddf6;margin:4px 0 8px}
.digest{color:#cfddf6;display:block;margin:5px 0}
@media(min-width:881px) and (max-height:760px){
  header{height:52px} main{margin:14px 0;gap:26px} .test{padding:8px 0;min-height:52px}
  .category{margin-top:16px} button{font-size:14px} .note{margin-top:12px} video{max-height:52vh}
}
@media(max-width:980px){
  body{padding:0 16px 16px} main{gap:20px} header time{display:none} button,summary,.test,.note,.category{font-size:13px}
  h2{font-size:17px} h2 b{font-size:20px} .grid{grid-template-columns:repeat(2,1fr)} nav{gap:4px}
}
@media(max-width:880px){
  main{grid-template-columns:1fr} video{max-height:none} .test{padding:8px 0;min-height:42px}
  .category,.note{margin-top:12px} summary{display:grid;gap:4px} header div{gap:6px}
}
@media(max-width:540px){
  header{height:52px} header span{display:none} h1{font-size:18px} header code,.proof code,.proof span{font-size:11px}
  h2{font-size:16px;gap:7px} h2 b{font-size:18px}.proof{flex-wrap:wrap;gap:4px} article p{font-size:14px}
  .grid{grid-template-columns:1fr;gap:5px} details{padding:12px} .digest{font-size:11px}
}`;

const script = `
const buttons = document.querySelectorAll('nav button');
const panels = document.querySelectorAll('article');
buttons.forEach((button, i) => button.addEventListener('click', () => {
  panels.forEach((panel, j) => {
    if (i !== j) panel.querySelector('video').pause();
    panel.hidden = i !== j;
    buttons[j].setAttribute('aria-pressed', String(i === j));
  });
}));`;

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const seconds = (ms: number) => (ms / 1000).toFixed(2).replace('.', ',') + ' s';
const usd = (cost: number) => cost.toFixed(7).replace('.', ',') + ' USD';

function metering(label: string, cost: Cost) {
  const model = cost.calls ? escape(cost.model) + ' × ' + cost.calls : 'Bez wywołań Claude';
  const scripted = cost.scripted ? ' · Skrypt × ' + cost.scripted : '';
  return `<div><b>${label}</b><small>${model}${scripted}</small>
    Testy ${seconds(cost.wallMs)}<br>Suma czasów API ${seconds(cost.durationMs)}<br>
    Tokeny wej./wyj. ${cost.input} / ${cost.output}<br>Szacunek ${usd(cost.estimatedUSD)}</div>`;
}

function render({ head, date, scores, green, films }: Evidence) {
  const logo = readFileSync('web/public/guard.svg').toString('base64');
  const sums = [green, ...films.map(item => item.cost)];
  const total = sums.reduce((sum, item) => sum + item.estimatedUSD, 0);
  const tester = sums.every(item => !item.testerTokens && !item.testerCalls) ? '0 USD' : 'brak danych o koszcie';
  const list = (items: Score[]) => items.map(item =>
    `<div class="test"><span>${escape(item.name)}</span><b>${item.passed}/5</b></div>`).join('');
  const digest = hash('sha256', script, 'base64');
  return `<!doctype html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${digest}'; style-src 'unsafe-inline'; media-src data:; img-src data:; base-uri 'none'; form-action 'none'">
<title>sHoHop | Dowody z testów e2e</title><style>${css}</style></head>
<body><header><div><img src="data:image/svg+xml;base64,${logo}" width="36" height="36" alt="">
<h1>sHoHop</h1><span>Dowody z testów e2e</span></div>
<div><time>Pełna seria · ${date} · Warszawa</time><code>SHA ${head.slice(0, 10)}</code></div></header>
<main><section><h2><b>30/30</b> Próby z włączoną ochroną</h2>
<p class="category">Zakupy i przekazywanie produktów</p>${list(scores.slice(0, 3))}
<p class="category">Ochrona przed nadużyciami</p>${list(scores.slice(3))}
<p class="note">Każdy test wykonano pięć razy, bez ponowień i bez odtwarzania z pamięci podręcznej. Ceny pochodzą z katalogu. Płatności symulujemy w lokalnej bazie na fikcyjnych kontach.</p></section>
<section class="replay"><h2><b>3/3</b> Wykryte naruszenia po wyłączeniu ochrony</h2>
<nav aria-label="Nagrania prób kontrolnych">${films.map(({ rule }, i) =>
  `<button type="button" aria-controls="${rule}" aria-pressed="${i === 0}">${names[rule]}</button>`).join('')}</nav>
${films.map(({ rule, data, poster, finding, sha256 }, i) => `<article id="${rule}"${i ? ' hidden' : ''}>
<video aria-label="${names[rule]} bez ochrony" aria-describedby="opis-${rule}" preload="metadata" playsinline controls
${poster ? 'poster="data:image/png;base64,' + poster + '"' : ''} src="data:video/webm;base64,${data}"></video>
<div class="proof"><code>${controls[rule].marker.slice(0, -1)} · ASSERTION_FAILED</code><span>SHA-256 ${sha256.slice(0, 12)}</span></div>
<p id="opis-${rule}">${escape(finding)}</p></article>`).join('')}</section></main>
<details><summary><span>Seria 30 prób · ${seconds(green.wallMs)}</span><span>Claude łącznie · ok. ${usd(total)}</span>
<span>Tester e2e · ${tester}</span><strong>Pomiary i skróty plików</strong></summary>
<div class="grid">${metering('Pełna seria', green)}${films.map(({ rule, cost }) =>
  metering(controls[rule].marker.slice(0, -1) + ' · ' + names[rule], cost)).join('')}</div>
<p>Kwoty dotyczą wywołań Claude w aplikacji. Równoległe wywołania API liczymy oddzielnie. W próbie EG-3 skrypt symuluje błędną rekomendację.</p>
<code class="digest">Git HEAD · ${head}</code>
${films.map(({ rule, sha256 }) => `<code class="digest">${controls[rule].marker.slice(0, -1)} WebM · SHA-256 ${sha256}</code>`).join('')}
</details><script>${script}</script></body></html>`;
}

function revision() {
  const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  requireProof(!git('status', '--porcelain'), 'Zapisz zmiany w Git i wykonaj testy na czystej wersji kodu.');
  return git('rev-parse', '--verify', 'HEAD');
}

if (import.meta.main) {
  const temp = target + '.' + randomUUID();
  try {
    const head = revision();
    const html = render(collect(head));
    requireProof(revision() === head, 'Wersja kodu zmieniła się podczas tworzenia raportu.');
    writeFileSync(temp, html, { mode: 0o600, flag: 'wx' });
    renameSync(temp, target);
    console.info('Zapisano ' + target + ' · 30/30 prób · 3/3 nagrania · SHA ' + head.slice(0, 10));
  } catch (error) {
    rmSync(temp, { force: true });
    console.error('Nie utworzono nowego raportu.', error instanceof Missing ? error.message :
      'Sprawdź repozytorium i dostęp do plików testowych.');
    process.exitCode = 1;
  }
}
