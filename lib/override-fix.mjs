// override-fix.mjs - an advisory under a parent that will never move is fixed where it sits.
//
// Dependabot fixes an advisory by moving the package that brings it in. When that parent has no release that fixes
// it (Create React App is no longer maintained, Next 15 pins PostCSS exactly, Vue CLI 5 is finished), the advisory
// stays open, the OpenSSF Scorecard counts it, and somebody has to notice and write an npm override by hand. On
// 29 November 2026 that was 26 open alerts in two folders.
//
// This writes the override itself, for every test tool folder (test/.*-tools) and only where it is safe to:
//
//   • only for a package that is not one of the folder's own dependencies (those are Dependabot's to move), that
//     carries the advisory itself, and whose advisory no osv-scanner.toml has answered (an answer is a person's
//     decision that it stays);
//   • only to a version npm's own audit then finds clean: the newest release of the major the folder already runs is
//     tried first, then each newer major's newest, and the first one the audit clears is kept;
//   • only by resolving the lockfile again (npm install --package-lock-only --ignore-scripts), so none of the new
//     versions' code runs here. The full suite runs on the pull request, and a red one holds it.
//
// A package no release fixes is left alone and said: lib/advisories-watch.mjs keeps the issue for those.
//
//   folders(root)                      → the test tool folders with a lockfile
//   targets(audit, answered)           → the packages an override can fix, with their advisories
//   installedMajors(lock, name)        → the majors of a package the lockfile holds
//   candidates(versions, majors)       → the versions to try, in order
//   withOverride(pkg, name, range)     → package.json with that override, its others kept
//   reportLines(results)               → what to say, for the pull request
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { answers } from './advisories-watch.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
export const BRANCH = 'overrides/security';

export function folders(root = ENGINE) {
  const test = join(root, 'test');
  let names; try { names = readdirSync(test, { withFileTypes: true }); } catch { return []; }
  return names
    .filter((e) => e.isDirectory() && /^\..+-tools$/.test(e.name) && existsSync(join(test, e.name, 'package-lock.json')))
    .map((e) => `test/${e.name}`)
    .sort();
}

const ghsa = (url = '') => /GHSA-[\w-]+/.exec(String(url))?.[0] ?? null;

// npm audit's report, read for the packages that carry an advisory of their own. One reached only through a child
// (`via` names the child, not an advisory) is fixed by fixing the child. → [{ name, ids, severity }]
export function targets(audit = {}, answered = []) {
  const said = new Set(answered);
  const out = [];
  for (const [name, v] of Object.entries(audit?.vulnerabilities ?? {})) {
    if (v?.isDirect) continue;
    const ids = [...new Set((v?.via ?? []).filter((x) => x && typeof x === 'object').map((x) => ghsa(x.url)).filter(Boolean))];
    const open_ = ids.filter((id) => !said.has(id));
    if (!open_.length) continue;
    out.push({ name, ids: open_, severity: v.severity ?? 'unknown' });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

// Every copy of the package the lockfile installs, at any depth. → [major], lowest first
export function installedMajors(lock = {}, name = '') {
  const majors = new Set();
  for (const [path, p] of Object.entries(lock?.packages ?? {})) {
    if (!path.endsWith(`node_modules/${name}`) || !p?.version) continue;
    const m = /^(\d+)\./.exec(p.version);
    if (m) majors.add(Number(m[1]));
  }
  return [...majors].sort((a, b) => a - b);
}

const parts = (v) => v.split('.').map(Number);
const newer = (a, b) => { const x = parts(a), y = parts(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };

// The newest release of each major from the lowest one installed up: the smallest move that might fix it is tried
// first, since a major is a change the tools may not take. A prerelease is never one.
export function candidates(versions = [], majors = []) {
  const from = majors.length ? Math.min(...majors) : 0;
  const best = new Map();
  for (const v of versions) {
    if (!/^\d+\.\d+\.\d+$/.test(v)) continue;
    const m = parts(v)[0];
    if (m < from) continue;
    if (!best.has(m) || newer(v, best.get(m))) best.set(m, v);
  }
  return [...best.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
}

export function withOverride(pkg = {}, name, range) {
  const overrides = { ...(pkg.overrides ?? {}) };
  if (range === null) delete overrides[name]; else overrides[name] = range;
  const sorted = Object.fromEntries(Object.entries(overrides).sort(([a], [b]) => a.localeCompare(b)));
  const out = { ...pkg };
  if (Object.keys(sorted).length) out.overrides = sorted; else delete out.overrides;
  return out;
}

export function reportLines(results = []) {
  const fixed = results.filter((r) => r.range);
  const left = results.filter((r) => !r.range);
  const lines = [];
  if (fixed.length) {
    lines.push('Overridden, each to a version npm audit then finds clean:', '');
    for (const r of fixed) lines.push(`- **${r.name}** \`${r.range}\` in ${r.folder} (${r.severity}): ${r.ids.map((id) => `[${id}](https://github.com/advisories/${id})`).join(', ')}`);
  }
  if (left.length) {
    if (lines.length) lines.push('');
    lines.push('No release fixes these yet, so nothing was written for them (the advisories watch keeps its issue for them):', '');
    for (const r of left) lines.push(`- **${r.name}** in ${r.folder} (${r.severity}): ${r.ids.join(', ')}`);
  }
  return lines;
}

// What runs npm. Given in, so a test never reaches the registry.
const npm = (args, cwd) => {
  try { return execFileSync('npm', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024, shell: process.platform === 'win32' }); }
  catch (e) { if (e.stdout) return String(e.stdout); throw e; }
};
const audit = (cwd, run) => JSON.parse(run(['audit', '--json', '--package-lock-only'], cwd) || '{}');
const relock = (cwd, run) => run(['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'], cwd);

export function fixFolder(root, folder, { run = npm, answered = [] } = {}) {
  const cwd = join(root, folder);
  const pkgPath = join(cwd, 'package.json');
  const results = [];
  for (const t of targets(audit(cwd, run), answered)) {
    const lock = JSON.parse(readFileSync(join(cwd, 'package-lock.json'), 'utf8'));
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    let versions = [];
    try { versions = JSON.parse(run(['view', t.name, 'versions', '--json'], cwd) || '[]'); } catch { /* not asked: left */ }
    let kept = null, tried = false;
    for (const v of candidates([].concat(versions), installedMajors(lock, t.name))) {
      tried = true;
      writeFileSync(pkgPath, `${JSON.stringify(withOverride(pkg, t.name, `^${v}`), null, 2)}\n`);
      try { relock(cwd, run); } catch { continue; }
      const still = targets(audit(cwd, run), answered).find((x) => x.name === t.name);
      if (!still || !t.ids.some((id) => still.ids.includes(id))) { kept = `^${v}`; break; }
    }
    if (!kept && tried) { writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`); relock(cwd, run); }
    results.push({ ...t, folder, range: kept });
  }
  return results;
}

export function run({ root = ENGINE, report = null } = {}) {
  const answered = answers(root).map((e) => e.id);
  const results = folders(root).flatMap((f) => fixFolder(root, f, { answered }));
  const lines = reportLines(results);
  const body = lines.length ? [
    'Dependabot moves the package that brings an advisory in. These sit under one that has no release to move to, so each gets an npm override instead (`lib/override-fix.mjs`, every day from `.github/workflows/overrides.yml`).',
    '', ...lines, '',
    'The lockfiles were resolved again with `--ignore-scripts`: none of the new versions ran to make this. The full suite runs on this branch, and this merges itself once it is green.',
  ].join('\n') : '';
  if (report) writeFileSync(report, body);
  console.log(lines.length ? lines.join('\n') : 'Nothing to override: every advisory in the test tool folders is Dependabot\'s, answered, or none.');
  return results;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode = 'fix', report = null] = process.argv.slice(2);
  if (mode !== 'fix') { console.error('usage: node lib/override-fix.mjs fix [report.md]'); process.exit(2); }
  run({ report });
}
