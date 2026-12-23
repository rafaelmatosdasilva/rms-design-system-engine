// Which test files a change needs before it is pushed: `node --test $(node test/affected.mjs)`.
//
// The full suite is some seventy minutes of test time and grows with every part, so running all of it on this computer
// before each push had become most of what a change waited for, while GitHub runs every file of it again on the pull
// request, and nothing merges until that run is green (tests.yml, auto-merge). Here the push runs what the change can
// break, and GitHub stays the whole check:
//
//   - every test file the change touches, and every one whose imports reach a changed file, however deep;
//   - every one whose code, or the code it imports, names a changed file (its path, its name, or its folder), since a
//     test that reads a page, a template or a guide file reads it by name, never by import;
//   - every quick file (QUICK seconds or less in shard-weights.json), which is most of the repository-wide checks (its
//     layout, its docs, its wording) at under two minutes for the lot, and the lint and the skill evaluation's own;
//   - the whole suite when it cannot tell (no base to compare with) or the change reaches most of it anyway.
//
// What it chose, and why, is written to stderr, so the list alone reaches `node --test`.
//   node test/affected.mjs [--base origin/main] [--why]
//
// --slow lists instead the test files the change itself adds or edits that drive Chrome, for a second run with every
// page's CPU three times slower (RMS_TEST_CPU_SLOWDOWN=3 node --test $(node test/affected.mjs --slow)): a new browser
// test that leans on the clock fails here as it would on GitHub's Windows runners, which are that much slower, rather
// than on every pull request after it merged (two did on 10 December 2026, each within hours).
//
// --no-browser leaves out of that list the test files that drive Chrome, except those the change itself adds or edits,
// for the run before a push: `node --test --test-concurrency=4 --test-timeout=600000 $(node test/affected.mjs --no-browser)`.
// They are seventy per cent of the suite's time, and several sessions each starting Chrome at once filled this computer
// until its browser tests failed on time alone, or hung for hours (21 December 2026: three agents at once took over three
// hours and failed 9 to 13 tests each on timeouts; without Chrome and four files at a time, 17 minutes and none). GitHub
// runs every one of them on the pull request, and nothing merges until it is green.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname, basename, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { testFiles, readWeights } from './shard.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');

// A file at or under this many seconds always runs.
export const QUICK = 2;
// A test file that drives Chrome, by what it calls.
export const BROWSER = /\b(launchChrome|findChrome|openPage|HAS_CHROME|chromePath)\b/;
// Always run, whatever changed: the engine's own lint, and the check that the guide set is measured.
export const ALWAYS = ['lint.test.mjs', 'skill-evals.test.mjs'];
// Past this share of the suite's time the change reaches most of it, and the whole suite runs.
export const MOST = 0.7;

// The relative paths a module's code names in quotes: its imports, dynamic or not, and the files it reads by URL.
const QUOTED = /['"`](\.{1,2}\/[^'"`\s$]+)['"`]/g;
export function relativeRefs(text) {
  return [...String(text).matchAll(QUOTED)].map((m) => m[1]);
}

// Every module a file reaches through its relative references, itself included, as paths from the root.
export function closureOf(file, read = (p) => readFileSync(join(ROOT, p), 'utf8'), memo = new Map()) {
  const out = new Set();
  const walk = (f) => {
    if (out.has(f)) return;
    out.add(f);
    if (!/\.m?js$/.test(f)) return;
    let text;
    try { text = memo.has(f) ? memo.get(f) : read(f); } catch { text = ''; }
    memo.set(f, text);
    for (const ref of relativeRefs(text)) {
      const to = relative(ROOT, resolve(ROOT, dirname(f), ref)).split(sep).join('/');
      if (!to.startsWith('..')) walk(to);
    }
  };
  walk(file);
  return out;
}

// Does code name a changed file: its path from the root, its own name, or the folder it sits in (a page read from a
// folder by listing it, as the docs and the recipes are, `join(ROOT, 'docs')`). The root's own files and the two code
// folders name no folder.
const CODE_DIRS = new Set(['', 'lib', 'test']);
export function names(text, file) {
  if (text.includes(file) || text.includes(basename(file))) return true;
  const dir = file.includes('/') ? file.slice(0, file.indexOf('/')) : '';
  return !CODE_DIRS.has(dir) && (text.includes(`'${dir}'`) || text.includes(`"${dir}"`));
}

// File names every project has, which the engine's code names for the team's own copy.
export const COMMON = new Set(['README.md', 'CLAUDE.md', 'AGENTS.md', 'package.json', 'package-lock.json', 'index.html', 'LICENSE', '.gitignore']);

// Folders every project has too, whose files the engine's code reads and writes for the team (its workflows, its docs).
export const COMMON_DIRS = ['.github/', 'docs/'];
const common = (c) => COMMON.has(basename(c)) || COMMON_DIRS.some((d) => c.startsWith(d));

// The run before a push: the chosen files less those that drive Chrome, but for a browser test the change adds or edits.
// A test file drives Chrome by its own code or by a module of this folder it imports: a suite split over several files
// keeps its tests in one shared module (storybook-real-suite.mjs), and the files that import it name no browser call.
export function withoutBrowser(files, changed, texts, closures = (p) => new Set([p])) {
  const own = new Set(changed);
  const drives = (path) => [...closures(path)].some((f) => (f === path || (/^test\/.*\.m?js$/.test(f) && !f.endsWith('.test.mjs'))) && BROWSER.test(texts(f)));
  return files.filter((t) => own.has(`test/${t}`) || !drives(`test/${t}`));
}

// The choice itself, from what changed. → { files, full, why: { file: reason } }
export function affected({ changed, tests, weights, closures, texts }) {
  const secs = (f) => (typeof weights[f] === 'number' ? weights[f] : QUICK + 1);
  const why = {};
  for (const t of tests) {
    const path = `test/${t}`;
    const reach = closures(path);
    const hit = changed.find((c) => reach.has(c));
    if (hit) { why[t] = hit === path ? 'changed' : `imports ${hit}`; continue; }
    const text = [...reach].filter((f) => /\.m?js$/.test(f)).map(texts).join('\n');
    // A name every project has (README.md, CLAUDE.md, a workflow, a page of docs) is in the engine's code because it
    // reads and writes a team's own: only a test that names it itself is reading this repository's.
    const named = changed.find((c) => (common(c) ? names(texts(path), c) : names(text, c)));
    if (named) { why[t] = `names ${named}`; continue; }
    if (ALWAYS.includes(t)) why[t] = 'always';
    else if (secs(t) <= QUICK) why[t] = 'quick';
  }
  const total = tests.reduce((s, t) => s + secs(t), 0);
  const chosen = Object.keys(why).reduce((s, t) => s + secs(t), 0);
  const full = total > 0 && chosen / total > MOST;
  return { files: full ? [...tests] : tests.filter((t) => t in why), full, why, seconds: Math.round(full ? total : chosen), total: Math.round(total) };
}

// What this checkout changed against the base: its commits since they parted, what is not committed, and new files.
export function changedFiles(base, cwd = ROOT) {
  const git = (...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const fork = git('merge-base', base, 'HEAD').trim();
  return [...new Set([
    ...git('diff', '--name-only', fork).split('\n'),
    ...git('ls-files', '--others', '--exclude-standard').split('\n'),
  ].filter(Boolean))].sort();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const argv = process.argv.slice(2);
  const i = argv.indexOf('--base');
  const base = i >= 0 && argv[i + 1] ? argv[i + 1] : 'origin/main';
  const tests = testFiles();
  const say = (s) => process.stderr.write(`${s}\n`);
  let changed = null;
  try { changed = changedFiles(base); } catch (e) { say(`affected: no ${base} to compare with (${String(e.message).split('\n')[0]}): the whole suite runs`); }
  if (argv.includes('--slow')) {
    const own = (changed ?? []).filter((p) => /^test\/[^/]+\.test\.mjs$/.test(p) && existsSync(join(ROOT, p)) && BROWSER.test(readFileSync(join(ROOT, p), 'utf8')));
    say(`affected --slow: ${own.length} changed browser test file(s), for a run with the CPU slowed`);
    process.stdout.write(own.join(' ') + '\n');
  } else if (!changed) {
    process.stdout.write(tests.map((t) => `test/${t}`).join(' ') + '\n');
  } else {
    const local = argv.includes('--no-browser');
    const memo = new Map();
    const read = (p) => (existsSync(join(ROOT, p)) ? readFileSync(join(ROOT, p), 'utf8') : '');
    const cache = new Map();
    const closures = (p) => { if (!cache.has(p)) cache.set(p, closureOf(p, read, memo)); return cache.get(p); };
    const texts = (p) => (memo.has(p) ? memo.get(p) : read(p));
    const r = affected({ changed, tests, weights: readWeights(), closures, texts });
    const min = (s) => `${Math.round(s / 60)} min`;
    say(r.full
      ? `affected: ${changed.length} changed file(s) reach most of the suite: all ${tests.length} files run (${min(r.total)} of test time)`
      : `affected: ${changed.length} changed file(s) → ${r.files.length} of ${tests.length} test files (${min(r.seconds)} of ${min(r.total)} of test time). GitHub runs the whole suite on the pull request.`);
    if (argv.includes('--why')) for (const [t, w] of Object.entries(r.why)) if (w !== 'quick') say(`  ${t}: ${w}`);
    if (local) {
      const kept = withoutBrowser(r.files, changed, texts, closures);
      say(`affected --no-browser: ${r.files.length - kept.length} file(s) that drive Chrome left to GitHub; ${kept.length} run here`);
      r.files = kept;
    }
    process.stdout.write(r.files.map((t) => `test/${t}`).join(' ') + '\n');
  }
}
