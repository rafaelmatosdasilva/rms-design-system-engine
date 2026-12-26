// check-fires.mjs - how many times each check found something, run by run, kept in the project's own output folder.
//
// Every check is proved with a fault planted on purpose (feature-checks.mjs), but nothing said which of them a team
// actually meets: which fire on every run, which fire once in a while, and which have never fired on this system. So
// each check counts itself where it runs, inside the module that finds it, and every caller (an audit, the guard's hook,
// an MCP tool, a test of a prototype) is counted alike with nothing more to wire. A check added to a module later is
// counted the moment it is registered, because only the kinds FEATURE_CHECKS registers for a module are kept.
//
// What is kept, in .design-system-engine-out/check-fires.json, per check ('module:kind', as checkId names it):
//   feature, says   which part it belongs to and what it finds, in the registry's own words
//   n, at           how many times it found something in the last run that ran it, and when that was
//   runs, total     how many runs ran it, and everything it found across them
//   history         the last HISTORY runs, each { at, n }
// A check whose module ran and found nothing is kept with n: 0, so "which never fires" has an answer. Nothing leaves
// the computer: no number is sent anywhere, and the file holds only the engine's own ids and counts, never a name or a
// value of the project.
//
// A run is one process. Counts are added up in memory while it works and written once, as it ends, so a module asked
// a thousand times in one audit costs one read and one write. The file is only written where the engine has already
// made its output folder, so a hook running in some other repository never leaves one behind, and never under
// node --test (NODE_TEST_CONTEXT), so a test never adds to a project's counts; DESIGN_SYSTEM_ENGINE_NO_FIRES=1 turns it
// off. Counting never throws: a check that could not be counted still gives its findings.
//
//   noteFired(module, result, { kinds, except, kindOf }) → result, untouched; its findings counted by kind, every kind
//                                     the module registers kept, 0 or more: only `kinds`, the ones this finder checks,
//                                     when given, and never those in `except`, which another finder of it counts
//   noteRule(id, n, check)            a construction grammar rule judged (construction-grammar.mjs judge), n to fix
//   noteGate(label, n)                a parity gate (audit.mjs addGate), n lines it found, 0 when it passed
//   noteA11y(counts, ran)             accessibility issues by kind ({ kind: n }), each kind in `ran` kept, 0 or more
//   uncounted(fn)                     fn's result, with nothing it finds counted: a check run again on a scratch copy
//                                     (a patch tried before it is offered) finds nothing in the project
//   firedThisRun()                    { id: n } counted so far in this process
//   resetFires()                      forget this run's counts (tests)
//   writeFires(root, { now, tally })  merge this run's counts into the file; false when it is not written
//   readFires(root)                   the file, { checks: {} } when there is none
//   firesView(root)                   [{ feature, id, says, n, at }] for the control center, most found first
import { readFileSync, writeFileSync, renameSync, existsSync, statSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { FEATURE_CHECKS, checkId } from './feature-checks.mjs';
import { A11Y_CHECKS } from './check-counts.mjs';
import { OUT_DIR, envVar } from './names.mjs';

export const FIRES = 'check-fires.json';
export const HISTORY = 20;
export const PARITY = 'measure-figma-code-parity';
export const A11Y = 'test-accessibility';

// The modules whose rules the construction grammar judges, and so are counted by judge rather than by noteFired.
export const JUDGED = new Set(['construction-grammar.mjs', 'family-rules.mjs', 'build-rules.mjs', 'part-rules.mjs', 'use-rules.mjs',
  'shape-rules.mjs', 'need-rules.mjs', 'content-rules.mjs', 'library-rules.mjs', 'token-layers.mjs', 'layout-faults.mjs',
  'layout-names.mjs', 'token-grammar.mjs', 'variant-axes.mjs']);

// Every registered check, by id and by module.
const BY_ID = new Map();
const BY_MODULE = new Map();
for (const [feature, list] of Object.entries(FEATURE_CHECKS)) {
  for (const [module, kind, says] of list) {
    BY_ID.set(checkId(module, kind), { feature, says });
    if (!BY_MODULE.has(module)) BY_MODULE.set(module, []);
    BY_MODULE.get(module).push(kind);
  }
}
// A judged rule's id, to the module that registers it.
const RULES = new Map();
for (const m of JUDGED) for (const k of BY_MODULE.get(m) ?? []) if (!RULES.has(k)) RULES.set(k, m);

// This run's counts, and what each id is (for the ones the registry does not hold: gates, accessibility).
let tally = new Map();
const extra = new Map();
let root = null;
let quiet = 0;

const wanted = (env = process.env) => !env.NODE_TEST_CONTEXT && envVar(env, 'NO_FIRES') !== '1';

function add(id, n) {
  if (quiet) return;
  tally.set(id, (tally.get(id) ?? 0) + n);
  if (root === null) {
    root = process.cwd();
    if (wanted()) process.once('exit', () => writeFires(root));
  }
}
const whole = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; };

// The kind of each finding a module gave: an array of findings, of kinds, or { findings }, as the proofs read them.
const findingsOf = (r) => (Array.isArray(r) ? r : Array.isArray(r?.findings) ? r.findings : []);
const kindOfFinding = (x) => (typeof x === 'string' ? x : x?.kind);

export function noteFired(module, result, { kinds = null, except = [], kindOf = kindOfFinding } = {}) {
  try {
    const registered = BY_MODULE.get(module);
    if (!registered) return result;
    const ran = registered.filter((k) => (!kinds || kinds.includes(k)) && !except.includes(k));
    const counts = new Map(ran.map((k) => [k, 0]));
    for (const x of findingsOf(result)) {
      const k = kindOf(x);
      if (counts.has(k)) counts.set(k, counts.get(k) + 1);
    }
    for (const [k, n] of counts) add(checkId(module, k), n);
  } catch { /* counting never breaks a run */ }
  return result;
}

// A rule the construction grammar judged: its id is the kind, the module the one that registers it. `check` names the
// registered rule when the id carries a name of the system's own (family-button is the family-shape rule).
export function noteRule(id, n, check = null) {
  try {
    const kind = check ?? id;
    const module = RULES.get(kind);
    if (module) add(checkId(module, kind), whole(n));
  } catch { /* counting never breaks a run */ }
}

// A gate is known by its name, before the two spaces that open what it covers (as findings.json names it, run-diff.mjs).
export function noteGate(label, n) {
  try {
    const name = String(label ?? '').replace(/\s{2,}\(.*$/, '').trim();
    if (!name) return;
    const id = checkId('audit.mjs', name);
    extra.set(id, { feature: PARITY, says: String(label).trim() });
    add(id, whole(n));
  } catch { /* counting never breaks a run */ }
}

export function noteA11y(counts = {}, ran = Object.keys(A11Y_CHECKS)) {
  try {
    const kinds = new Set([...ran, ...Object.keys(counts ?? {})].filter((k) => A11Y_CHECKS[k]));
    for (const k of kinds) {
      const id = checkId('a11y-check.mjs', k);
      extra.set(id, { feature: A11Y, says: A11Y_CHECKS[k] });
      add(id, whole(counts?.[k]));
    }
  } catch { /* counting never breaks a run */ }
}

// fn runs at once (synchronously): what it finds before it returns is not counted.
export function uncounted(fn) {
  quiet++;
  try { return fn(); } finally { quiet--; }
}

export const firedThisRun = () => Object.fromEntries(tally);
export function resetFires() { tally = new Map(); root = null; }

export function readFires(dir = process.cwd()) {
  try {
    const j = JSON.parse(readFileSync(join(dir, OUT_DIR, FIRES), 'utf8'));
    return j && typeof j.checks === 'object' && j.checks ? j : { checks: {} };
  } catch { return { checks: {} }; }
}

// One writer at a time: the audit's checks run in processes of their own (the browser's, the parity check's), which may
// end together, and two that read before either wrote would lose one run. A lock older than LOCK_MS is a crashed run's.
const LOCK_MS = 10000;
function oneAtATime(file, fn) {
  const lock = `${file}.lock`, pause = new Int32Array(new SharedArrayBuffer(4));
  for (let i = 0; i < 100; i++) {
    let mine = false;
    try { writeFileSync(lock, String(process.pid), { flag: 'wx' }); mine = true; } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      try { if (Date.now() - statSync(lock).mtimeMs > LOCK_MS) unlinkSync(lock); } catch { /* let go meanwhile */ }
    }
    if (mine) { try { return fn(); } finally { try { unlinkSync(lock); } catch { /* gone already */ } } }
    Atomics.wait(pause, 0, 0, 20);
  }
  return false;
}

export function writeFires(dir = process.cwd(), { now = () => new Date().toISOString(), tally: counts = tally } = {}) {
  try {
    const out = join(dir, OUT_DIR);
    const list = counts instanceof Map ? [...counts] : Object.entries(counts ?? {});
    if (!list.length || !existsSync(out)) return false;
    const target = join(out, FIRES);
    const wrote = oneAtATime(target, () => {
      const at = now();
      const file = readFires(dir);
      for (const [id, n] of list) {
        const what = BY_ID.get(id) ?? extra.get(id);
        if (!what) continue;
        const was = file.checks[id] ?? {};
        const history = [...(Array.isArray(was.history) ? was.history : []), { at, n }].slice(-HISTORY);
        file.checks[id] = { feature: what.feature, says: what.says, n, at, runs: whole(was.runs) + 1, total: whole(was.total) + n, history };
      }
      // One check a line: a person can read it, and it stays small.
      const lines = Object.entries(file.checks).sort(([a], [b]) => a.localeCompare(b)).map(([id, c]) => `    ${JSON.stringify(id)}: ${JSON.stringify(c)}`);
      const tmp = `${target}.${process.pid}.tmp`;
      writeFileSync(tmp, `{\n  "checks": {\n${lines.join(',\n')}\n  }\n}\n`);
      renameSync(tmp, target);
      return true;
    });
    if (wrote && counts === tally) tally = new Map();
    return wrote;
  } catch { return false; }
}

// What the control center shows: each check counted so far, most found in all first, then by part and id.
export function firesView(dir = process.cwd()) {
  return Object.entries(readFires(dir).checks)
    .filter(([, c]) => c && c.feature && Number.isFinite(c.n))
    // A part renamed since a check last ran is said by its name now.
    .map(([id, c]) => ({ feature: BY_ID.get(id)?.feature ?? c.feature, id, says: c.says, n: c.n, at: c.at, total: whole(c.total) }))
    .sort((a, b) => b.total - a.total || b.n - a.n || a.feature.localeCompare(b.feature) || a.id.localeCompare(b.id));
}
