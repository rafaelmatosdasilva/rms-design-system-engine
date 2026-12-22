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
//   • only to a version npm's own audit then finds clean: the newest release of the major the affected copies run is
//     tried first, then each newer major's newest, and the first one the audit clears is kept. A copy the advisory
//     does not reach counts for nothing: on 22 December 2026 an untouched parse5 4 set the floor, and every copy,
//     one already patched among them, was pinned down to 4;
//   • only for the copies the advisory reaches: when others are installed too, the override sits under the packages
//     the affected ones are installed for, and since npm applies it to everything beneath them, each other copy below
//     is held to the range its own package asks for, so the rest stay as they are;
//   • only by resolving the lockfile again (npm install --package-lock-only --ignore-scripts), so none of the new
//     versions' code runs here. The full suite runs on the pull request, and a red one holds it.
//
// A package no release fixes is left alone and said: lib/advisories-watch.mjs keeps the issue for those.
//
//   folders(root)                      → the test tool folders with a lockfile
//   targets(audit, answered)           → the packages an override can fix, with their advisories and affected copies
//   installedMajors(lock, name, only)  → the majors of a package the lockfile holds (only those copies, when named)
//   candidates(versions, majors)       → the versions to try, in order
//   scopeOf(lock, name, nodes)         → where an override reaches those copies alone, or null when they are all of them
//   withOverride(pkg, name, range, scope) → package.json with that override (under that scope), its others kept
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
    out.push({ name, ids: open_, severity: v.severity ?? 'unknown', nodes: [].concat(v.nodes ?? []).filter(Boolean) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

// Every copy of the package the lockfile installs, at any depth, or only the ones named. → [major], lowest first
export function installedMajors(lock = {}, name = '', only = null) {
  const majors = new Set();
  const named = only?.length ? new Set(only) : null;
  for (const [path, p] of Object.entries(lock?.packages ?? {})) {
    if (!path.endsWith(`node_modules/${name}`) || !p?.version) continue;
    if (named && !named.has(path)) continue;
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

// Where node resolves `name` from the package at `from`: its own node_modules, then each one above it.
function resolveFrom(packages, from, name) {
  let at = from;
  for (;;) {
    const here = `${at ? `${at}/` : ''}node_modules/${name}`;
    if (packages[here]) return here;
    if (!at) return null;
    const i = at.lastIndexOf('node_modules/');
    at = i <= 0 ? '' : at.slice(0, i - 1);
  }
}
const nameAt = (path) => path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);

const depsOf = (p) => ({ ...p?.dependencies, ...p?.optionalDependencies, ...p?.peerDependencies });

// Everything installed beneath the package at `from`, as node resolves each dependency, each with the package that
// first reached it. → Map(path → the path above it)
function subtree(packages, from) {
  const above = new Map([[from, null]]);
  const queue = [from];
  while (queue.length) {
    const at = queue.shift();
    for (const dep of Object.keys(depsOf(packages[at]))) {
      const to = resolveFrom(packages, at, dep);
      if (to && !above.has(to)) { above.set(to, at); queue.push(to); }
    }
  }
  return above;
}

// Where an override reaches the affected copies alone: { parent: holds }, each parent a package an affected copy is
// installed for. npm applies an override to everything beneath its parent, so each package beneath it whose copy the
// advisory does not reach is held to the range it asks for, nested by the chain of packages that leads to it: two
// packages of one name can ask for different ones (a parse5 6 and a parse5 8, each under its own tree adapter).
// null when the affected copies are every copy there is (or none is named): then the override is the folder's.
export function scopeOf(lock = {}, name = '', nodes = []) {
  const packages = lock?.packages ?? {};
  const affected = new Set(nodes);
  const all = Object.keys(packages).filter((p) => p.endsWith(`node_modules/${name}`) && nameAt(p) === name);
  if (!affected.size || all.every((p) => affected.has(p))) return null;
  const scope = {};
  for (const [path, p] of Object.entries(packages)) {
    if (!path || !(name in depsOf(p)) || !affected.has(resolveFrom(packages, path, name))) continue;
    const holds = scope[nameAt(path)] ?? {};
    const above = subtree(packages, path);
    for (const below of above.keys()) {
      if (below === path) continue;
      const asks = depsOf(packages[below])[name];
      if (!asks || affected.has(resolveFrom(packages, below, name))) continue;
      const chain = [];
      for (let at = below; at && at !== path; at = above.get(at)) chain.unshift(nameAt(at));
      let at = holds;
      for (const step of chain) at = (at[step] ??= {});
      at[name] = asks;
    }
    scope[nameAt(path)] = holds;
  }
  return Object.fromEntries(Object.entries(scope).sort(([x], [y]) => x.localeCompare(y)));
}

// The holds laid into an override's own object, and taken out again. A plain range there is npm's "." for the package.
const asObject = (v) => (typeof v === 'string' ? { '.': v } : { ...(v ?? {}) });
function hold(into, holds) {
  const out = asObject(into);
  for (const [k, v] of Object.entries(holds)) out[k] = typeof v === 'string' ? v : hold(out[k], v);
  return out;
}
function unhold(into, holds, name) {
  const out = asObject(into);
  for (const [k, v] of Object.entries(holds)) {
    if (typeof v === 'string') { if (k === name) delete out[k]; continue; }
    const inner = unhold(out[k], v, name);
    if (Object.keys(inner).length) out[k] = inner; else delete out[k];
  }
  return out;
}

export function withOverride(pkg = {}, name, range, scope = null) {
  const overrides = { ...(pkg.overrides ?? {}) };
  if (scope && Object.keys(scope).length) {
    for (const [parent, keep] of Object.entries(scope)) {
      const was = overrides[parent];
      const under = typeof was === 'string' ? { '.': was } : { ...(was ?? {}) };
      const merged = range === null ? unhold(under, keep, name) : hold(under, keep);
      if (range === null) delete merged[name]; else merged[name] = range;
      if (Object.keys(merged).length) overrides[parent] = merged; else delete overrides[parent];
    }
  } else if (range === null) delete overrides[name]; else overrides[name] = range;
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
    for (const r of fixed) lines.push(`- **${r.name}** \`${r.range}\`${r.parents ? ` under ${r.parents.join(' · ')}` : ''} in ${r.folder} (${r.severity}): ${r.ids.map((id) => `[${id}](https://github.com/advisories/${id})`).join(', ')}`);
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
    const scope = scopeOf(lock, t.name, t.nodes);
    const parents = scope ? Object.keys(scope) : null;
    if (parents && !parents.length) { results.push({ ...t, folder, range: null }); continue; }
    for (const v of candidates([].concat(versions), installedMajors(lock, t.name, t.nodes))) {
      tried = true;
      writeFileSync(pkgPath, `${JSON.stringify(withOverride(pkg, t.name, `^${v}`, scope), null, 2)}\n`);
      try { relock(cwd, run); } catch { continue; }
      const still = targets(audit(cwd, run), answered).find((x) => x.name === t.name);
      if (!still || !t.ids.some((id) => still.ids.includes(id))) { kept = `^${v}`; break; }
    }
    if (!kept && tried) { writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`); relock(cwd, run); }
    results.push({ ...t, folder, range: kept, ...(parents ? { parents } : {}) });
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
