// run-history.mjs - each run's checks, kept with what the run read, so two runs are only compared on what both read.
//
// The history kept whether each check passed. A check that did not run passes too (nothing was found), so a run with
// Figma out of reach read as better than the one before it, and the trend said FAIL→PASS for a check nobody ran. Each
// entry now says which checks did not run, which components and themes it read, and, when it read less than the last run
// of the same scope, what was left out and why (read-from.mjs).
//
//   auditRead(ROOT, cfg, { gates, scope })   → the run's record (readRecord)
//   historyEntry({ date, gates, scope, read }) → one entry
//   withEntry(history, entry)   → the history with it, `since` worked out against the last run of its scope. The names
//                                 are kept on the last entry of each scope alone, and counted on the ones before it
//   lastOfScope(history, before) → the run a run is compared with: the last earlier one of the same scope, or null
//   changedChecks(before, now)  → { worse: [label], better: [label] }, on the checks both ran
//   sinceLines(history)         → what to say of the last run against it, nothing when it read as much
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { readRecord, compareReads, sameName, lessLines, removedLines, DIMS } from './read-from.mjs';
import { loadModes } from './mode-resolver.mjs';

export const MAX = 100;
const label = (l) => String(l ?? '').replace(/\s{2,}\(.*$/, '').trim();
// Why a check did not run, as its own line says it, without the line's marks ("[name] …", "… (skipped)").
const whyNot = (g) => String(g.notRun || g.why || 'Figma did not give what it reads').split('; ')[0].replace(/^\[[^\]]*\]\s*/, '').replace(/[\s.(-]*\bskipped\)?\.?$/i, '').replace(/\.$/, '');
const scopeOf = (e) => (e?.scope ?? []).join(',');

export async function auditRead(ROOT, cfg = {}, { gates = [], scope = [] } = {}) {
  const snaps = [cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json', cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json'].map((f) => join(ROOT, f));
  const names = (o) => Object.keys(o ?? {}).filter((n) => !n.startsWith('_'));
  let figma = [], whole = true;
  for (const f of snaps) {
    if (!existsSync(f)) continue;
    try { const j = JSON.parse(readFileSync(f, 'utf8')); figma.push(...names(j.components ?? j)); } catch { whole = false; }
  }
  if (cfg.figmaFileKey && !figma.length) whole = false;   // nothing of Figma's read: nothing is known to be removed
  let code = [];
  try { code = Object.keys((await import('./intent-layer.mjs')).codeFilesOf(ROOT, cfg)); } catch { whole = false; }
  const inFigma = new Set(figma.map(sameName));
  const all = [...new Set([...figma, ...code.filter((n) => !inFigma.has(sameName(n)))])], read = figma.length ? figma : code;
  let themes = []; try { themes = cfg.figma?.modes?.length ? loadModes(cfg).map((m) => m.name || m.snapshotKey).filter(Boolean) : []; } catch { /* none declared */ }
  const ran = gates.filter((g) => !g.notRun && !g.planLimited);
  return readRecord({
    read: { components: scope.length ? scope : read, ...(themes.length ? { themes } : {}), checks: ran.map((g) => label(g.label)) },
    has: { ...(whole ? { components: all } : {}), themes, checks: gates.map((g) => label(g.label)) },
    why: { components: { '*': whole ? 'Figma no longer has it and the code still does' : 'the list of components could not be read whole' },
      checks: Object.fromEntries(gates.filter((g) => g.notRun || g.planLimited).map((g) => [label(g.label), whyNot(g)])) },
    scope,
  });
}

export function historyEntry({ date, at = new Date().toISOString(), gates = [], scope = [], read = null }) {
  const ran = (g) => !g.notRun && !g.planLimited;
  return { date, timestamp: at, pass: gates.filter((g) => g.pass && ran(g)).length, planLimited: gates.filter((g) => g.planLimited).length,
    notRun: gates.filter((g) => g.notRun).length, fail: gates.filter((g) => !g.pass && !g.planLimited && !g.advisoryFirst).length, total: gates.length,
    gates: gates.map((g) => ({ label: g.label, pass: g.pass, planLimited: g.planLimited ?? false, ...(g.notRun ? { notRun: true } : {}) })),
    ...(scope.length ? { scope: [...scope].sort() } : {}), ...(read ? { read } : {}) };
}

export const lastOfScope = (history, now) => [...history].reverse().find((e) => e !== now && scopeOf(e) === scopeOf(now)) ?? null;
// An entry before this was kept says nothing of a check that did not run, so nothing is said of its checks' runs either.
const ranIn = (e) => new Map((e?.gates ?? []).filter((g) => !g.planLimited && !g.notRun).map((g) => [label(g.label), !!g.pass]));
export function changedChecks(before, now) {
  const was = ranIn(before), worse = [], better = [];
  for (const g of now?.gates ?? []) {
    const k = label(g.label);
    if (g.planLimited || g.notRun || !was.has(k) || was.get(k) === !!g.pass) continue;
    (g.pass ? better : worse).push(g.label);
  }
  return { worse, better };
}

export function withEntry(history = [], entry) {
  const list = Array.isArray(history) ? history : [], last = lastOfScope(list, entry);
  const counts = (r) => Object.fromEntries(Object.keys(DIMS).filter((d) => r[d]).map((d) => [d, r[d].length]));
  const next = { ...entry };
  if (last && entry.read) {
    const c = compareReads(last.read, entry.read), a = ranIn(last), b = ranIn(entry), both = [...b.keys()].filter((k) => a.has(k));
    next.since = { at: last.timestamp ?? last.date ?? null, ...c, ...(c.known ? { both: { checks: both.length, pass: both.filter((k) => b.get(k)).length, before: both.filter((k) => a.get(k)).length } } : {}) };
  }
  return [...list.map((e) => (e === last && e.read ? (({ read, ...rest }) => ({ ...rest, readCount: counts(read) }))(e) : e)), next].slice(-MAX);
}

export function sinceLines(history = []) {
  const s = history[history.length - 1]?.since;
  if (!s) return [];
  const said = lessLines(s, { who: 'This run' });
  if (s.known && s.less && s.both) said.push(`On the ${s.both.checks} ${s.both.checks === 1 ? 'check' : 'checks'} both ran, ${s.both.pass} pass now and ${s.both.before} did then.`);
  return [...said, ...removedLines(s)];
}
