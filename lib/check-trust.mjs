// check-trust.mjs - a check people have stopped trusting, found from how often it is muted, and a new check that starts
// as advice.
//
// A check is muted in five ways, each one a decision the project already records: its whole gate accepted as debt
// (the baseline's gates, so the check no longer fails: it has been made advisory), one of its findings accepted as
// debt (the baseline's findings: suppressed), a difference it found kept on purpose (design-system-engine-kept.json),
// a value or selector it would find excused in ds-config.json (the exception lists), or the check switched off there
// ("workarounds": false). Counted per check, with who did it and since when, the checks rank by how little they are
// trusted: a check people keep going around is one to make right, or to retire, never one to keep failing in silence.
//
// And a check the project has not run before starts as advice (advisoryFirst): what it finds on its first run is
// open, and fails nothing; each of those findings, once fixed, binds (it fails from then on if it comes back), and a
// finding it had not found on the first run fails at once. So a new check binds only the places converted to it,
// and a team is never handed a wall of red it did not cause. The checks the project has are recorded in
// design-system-engine-checks.json (committed): created by --baseline, when the team adopts the checks, with every
// check it has as bound, then kept up to date by each full run when it changes. A project without it binds every
// check, as before.
//
//   mutes({ baseline, kept, cfg, git })      → [{ check, kind, by, at, what }]
//   trustRanking(events)                     → [{ check, n, kinds, by, since, last, whole }] least trusted first
//   trustLines(ranking)                      → the lines of the full check
//   advisoryFirst(gates, record, { now })    → { record, changed, advisory: [{ label, open, whole }] }
//   readChecks(ROOT) / writeChecks(ROOT, record), readTrust(ROOT) / writeTrust(ROOT, ranking)

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { PROJECT, OUT_DIR } from './names.mjs';
import { findingKeys } from './baseline.mjs';

export const TRUST_FILE = 'check-trust.json';
export const KINDS = ['off', 'advisory', 'suppressed', 'kept', 'excused'];
const ANSI = /\x1b\[[0-9;]*m/g;
const COUNT_LINE = / :: ❌\s*FAIL\s+\d+\s*$/;   // a gate's count of what failed is no finding of its own
export const gateName = (label) => String(label ?? '').replace(ANSI, '').replace(/\s{2}\(.*$/, '').trim();
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const day = (at) => (at ? String(at).slice(0, 10) : null);

// The exception lists of ds-config.json, each with the check whose findings it excuses.
export const EXCUSE_LISTS = {
  knownHardcodedExceptions: 'Clean CSS',
  knownFontSizeExceptions: 'Clean CSS',
  knownPropExceptions: 'Component props match Figma',
  knownPhantomBorderExceptions: 'Structure',
  knownPhantomFillExceptions: 'Structure',
};
// The checks ds-config.json can switch off, by the name the docs give each.
export const SWITCHES = {
  workarounds: 'Workarounds', tailwind: 'Tailwind', steering: 'Instructions for AI agents', figmaHygiene: 'The Figma file itself',
  census: 'Values written by hand', systemHealth: 'System health', proposals: 'Proposals from how the system is used',
  sameJobs: 'The same job done differently', screenParity: 'Screens against their designs', modeCombinations: 'Every combination of modes', variations: 'What each variation may change',
  webFeatures: 'Browser support', editCheck: 'The edit check', reimplementationStrict: null,
};

// Who switched a check off and when: the commit that first wrote "<key>": false into ds-config.json.
export function switchedBy(ROOT, key) {
  const r = spawnSync('git', ['log', '--reverse', `-S"${key}": false`, '--format=%an%x09%aI', '--', 'ds-config.json'], { cwd: ROOT, encoding: 'utf8', timeout: 5000 });
  const [by, at] = String(r.status === 0 ? r.stdout : '').split('\n')[0].split('\t');
  return by ? { by, at } : { by: null, at: null };
}

// Every mute the project records. baseline: the baseline file's JSON. kept: readKept's decisions. cfg: ds-config.json.
// git(key) → { by, at } for a check switched off (switchedBy by default).
export function mutes({ baseline = null, kept = [], cfg = {}, git = () => ({ by: null, at: null }) } = {}) {
  const out = [];
  const who = (k) => baseline?.accepted?.[k] ?? {};
  for (const label of Array.isArray(baseline?.gates) ? baseline.gates : []) out.push({ check: gateName(label), kind: 'advisory', by: who(label).by ?? null, at: who(label).at ?? null, what: 'the whole check accepted as debt' });
  for (const k of Array.isArray(baseline?.findings) ? baseline.findings : []) {
    const i = k.indexOf(' :: ');
    if (i > 0) out.push({ check: gateName(k.slice(0, i)), kind: 'suppressed', by: who(k).by ?? null, at: who(k).at ?? null, what: k.slice(i + 4).replace(/^❌\s*/, '') });
  }
  for (const d of kept ?? []) {
    const i = String(d.key ?? '').indexOf(' :: ');
    const check = d.check ?? (i > 0 ? d.key.slice(0, i) : null);
    if (check) out.push({ check: gateName(check), kind: 'kept', by: d.by ?? null, at: d.at ?? null, what: d.what ?? d.key.slice(i + 4) });
  }
  for (const [list, check] of Object.entries(EXCUSE_LISTS)) for (const e of Array.isArray(cfg[list]) ? cfg[list] : []) {
    out.push({ check, kind: 'excused', by: (typeof e === 'object' && e?.owner) || null, at: (typeof e === 'object' && e?.since) || null, what: typeof e === 'string' ? e : e?.pattern ?? e?.key ?? e?.file ?? JSON.stringify(e) });
  }
  for (const [key, check] of Object.entries(SWITCHES)) if (check && cfg[key] === false) out.push({ check, kind: 'off', ...git(key), what: `"${key}": false in ds-config.json` });
  return out;
}

// Per check: how many mutes of each kind, by whom, since when. A check switched off or accepted whole comes first (it
// says nothing at all any more), then by how many mutes it carries.
export function trustRanking(events = []) {
  const by = new Map();
  for (const e of events) {
    if (!by.has(e.check)) by.set(e.check, []);
    by.get(e.check).push(e);
  }
  const out = [...by].map(([check, list]) => {
    const kinds = Object.fromEntries(KINDS.map((k) => [k, list.filter((e) => e.kind === k).length]));
    const people = {};
    for (const e of list) if (e.by) people[e.by] = (people[e.by] ?? 0) + 1;
    const days = list.map((e) => day(e.at)).filter(Boolean).sort();
    return { check, n: list.length, kinds, by: Object.entries(people).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name, n]) => ({ name, n })),
      since: days[0] ?? null, last: days.at(-1) ?? null, whole: kinds.off > 0 || kinds.advisory > 0 };
  });
  return out.sort((a, b) => Number(b.whole) - Number(a.whole) || b.n - a.n || a.check.localeCompare(b.check));
}

const KIND_WORDS = {
  off: ['switched off', 'switched off'], advisory: ['accepted whole as debt', 'accepted whole as debt'],
  suppressed: ['finding accepted as debt', 'findings accepted as debt'], kept: ['difference kept on purpose', 'differences kept on purpose'],
  excused: ['entry excused in ds-config.json', 'entries excused in ds-config.json'],
};
const kindWords = (kinds) => KINDS.filter((k) => kinds[k]).map((k) => (k === 'off' || k === 'advisory' ? KIND_WORDS[k][0] : `${kinds[k]} ${KIND_WORDS[k][kinds[k] === 1 ? 0 : 1]}`)).join(', ');

export function trustLines(ranking = [], { max = 8 } = {}) {
  if (!ranking.length) return [];
  const lines = [`${plural(ranking.length, 'check is', 'checks are')} muted rather than trusted, least trusted first (a check people keep going around is one to make right, or to retire):`];
  for (const r of ranking.slice(0, max)) {
    const who = r.by.length ? `, by ${r.by.slice(0, 3).map((p) => `${p.name} (${p.n})`).join(', ')}${r.by.length > 3 ? ` and ${r.by.length - 3} more` : ''}` : ', by nobody recorded';
    lines.push(`   · ${r.check}: ${kindWords(r.kinds)}${r.since ? `, since ${r.since}` : ''}${who}`);
  }
  if (ranking.length > max) lines.push(`   · and ${ranking.length - max} more, in ${OUT_DIR}/${TRUST_FILE}`);
  return lines;
}

// A check the project has not run before starts as advice. record: design-system-engine-checks.json's JSON, or null.
// → the record to keep (changed when it should be written), and the gates whose failure is advice on this run.
export function advisoryFirst(gates = [], record = null, { now = new Date().toISOString() } = {}) {
  const ran = gates.filter((g) => !g.planLimited && !g.notRun);
  if (!record?.checks) {
    return { record: { checks: Object.fromEntries(ran.map((g) => [gateName(g.label), { since: day(now) }])) }, changed: ran.length > 0, advisory: [] };
  }
  const checks = structuredClone(record.checks);
  let changed = false;
  const advisory = [];
  for (const g of ran) {
    const name = gateName(g.label), keys = g.pass ? [] : findingKeys(g).filter((k) => !COUNT_LINE.test(k));
    let r = checks[name];
    if (!r) {
      r = checks[name] = { since: day(now), ...(keys.length ? { open: keys } : !g.pass ? { whole: true } : {}) };
      changed = true;
    } else if (r.open || r.whole) {
      if (g.pass) { delete r.open; delete r.whole; changed = true; continue; }
      if (r.whole && keys.length) { delete r.whole; r.open = keys; changed = true; }
    }
    if (g.pass || !(r.open || r.whole)) continue;
    if (r.whole) { advisory.push({ label: g.label, open: [], whole: true }); continue; }
    const open = new Set(r.open), still = keys.filter((k) => open.has(k));
    if (still.length < r.open.length) { r.open = still; changed = true; }
    if (!r.open.length) { delete r.open; changed = true; }
    // Every finding still one it had on its first run: advice. One it had not: the check fails, as any other.
    if (keys.length && keys.every((k) => open.has(k))) advisory.push({ label: g.label, open: still, whole: false });
  }
  return { record: { checks }, changed, advisory };
}

const checksPath = (ROOT) => join(ROOT, PROJECT.checks.now);
export function readChecks(ROOT) { try { return JSON.parse(readFileSync(checksPath(ROOT), 'utf8')); } catch { return null; } }
export function writeChecks(ROOT, record) {
  const sorted = Object.fromEntries(Object.entries(record.checks).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(checksPath(ROOT), JSON.stringify({ version: 1, $description: 'The checks this project runs, and since when (rms-design-system-engine). A check new to the project starts as advice: what it found on its first run is open and fails nothing until it is fixed, then binds. Commit it; never edit it by hand.', checks: sorted }, null, 1) + '\n');
}
export function readTrust(ROOT) { try { return JSON.parse(readFileSync(join(ROOT, OUT_DIR, TRUST_FILE), 'utf8')); } catch { return null; } }
export function writeTrust(ROOT, ranking, at = new Date().toISOString()) {
  try { mkdirSync(join(ROOT, OUT_DIR), { recursive: true }); writeFileSync(join(ROOT, OUT_DIR, TRUST_FILE), JSON.stringify({ at, ranking }, null, 1) + '\n'); } catch { /* advisory */ }
}
