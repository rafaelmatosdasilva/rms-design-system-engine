// decision-home.mjs - each decision made through the engine, saved as a decision record in the team's intent layer.
//
// A difference kept, a proposal answered, a request decided, a change signed off, a criterion checked by hand: each was
// kept in one of the engine's own files, so a team could not keep its decisions with its documentation or move them
// with it. Now each is also written as a decision record, one file each, in the folder the team keeps its records in
// (decision-records.mjs reads that folder), or a `decisions` folder in a local intent layer, or `docs/decisions`.
//
// A record is never edited. When the same decision changes (a difference kept for another reason, a request decided
// again, a check taken back), a new record is written that supersedes the earlier one, so the chain says what was
// decided first and what replaced it. The engine's own entry keeps a pointer to its record (`record`), and the
// decisions log reads each decision once: from the entry while the engine's file is there, from the records the
// engine saved when it is not (the team took its documentation elsewhere). Nothing is committed: the record is the
// team's to commit with its documentation, as every page of the intent layer is.
//
//   recordsHome(ROOT, cfg)                     → the folder records are written in, relative to ROOT
//   saveDecision(ROOT, decision, { cfg })      → { file, id, supersedes } the record written (relative paths)
//   withdrawDecision(ROOT, source, key, { … }) → the record saying a decision was taken back, superseding its last one
//   savedBy(record)                            → { source, key } for a record the engine saved, else null
//   SOURCES                                    → each engine file a decision can come from, and its words
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { join, resolve, relative, isAbsolute, posix } from 'node:path';
import { slashed } from './shown-path.mjs';
import { RECORD_DIRS, SAVED_LINE, parseRecord } from './decision-records.mjs';

export const SOURCES = {
  kept: { said: 'the kept differences', reads: 'Exception' },
  answered: { said: 'the answered proposals', reads: 'Choice' },
  request: { said: 'the requests', reads: 'Ruled out' },
  signed: { said: 'the sign-offs', reads: 'Confirmed' },
  checked: { said: 'the checks made by hand', reads: 'Confirmed' },
  history: { said: 'a reason found in the history', reads: 'Choice' },
};
// The line that says a record was saved by the engine, and for which decision: how the decisions log knows not to
// read the same decision twice, and how a changed decision finds the record it supersedes.
const SAVED = SAVED_LINE;

const isDir = (p) => { try { return statSync(p).isDirectory(); } catch { return false; } };
const local = (p) => typeof p === 'string' && p && !/^[a-z][a-z0-9+.-]*:/i.test(p) && !/^git@/.test(p);
const config = (ROOT, cfg) => { if (cfg) return cfg; try { return JSON.parse(readFileSync(resolve(ROOT, 'ds-config.json'), 'utf8')); } catch { return {}; } };

// Where the team keeps its records: the folder it named, the first folder that already holds records, a `decisions`
// folder inside an intent layer kept in this project, or docs/decisions.
export function recordsHome(ROOT, cfg = null) {
  const c = config(ROOT, cfg);
  if (c.decisionRecords?.dir) return slashed(c.decisionRecords.dir);
  for (const d of RECORD_DIRS) if (isDir(resolve(ROOT, d))) return d;
  const layer = typeof c.intentLayer === 'string' ? c.intentLayer : c.intentLayer?.dir ?? c.intentLayer?.path ?? null;
  if (local(layer)) {
    const abs = isAbsolute(layer) ? layer : resolve(ROOT, layer);
    const rel = relative(ROOT, abs);
    if (isDir(abs) && rel && !rel.startsWith('..')) return posix.join(slashed(rel), 'decisions');
  }
  return 'docs/decisions';
}

export function savedBy(record) {
  const m = SAVED.exec(String(record?.text ?? record ?? ''));
  return m ? { source: m[2], key: m[3] } : null;
}

const slug = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'decision';
const day = (at) => String(at ?? new Date().toISOString()).slice(0, 10);

// The records in a folder, each with its text, in their order.
function recordsIn(dir) {
  try { return readdirSync(dir).filter((f) => /^\d+-.+\.md$/i.test(f)).sort().map((f) => ({ f, text: readFileSync(join(dir, f), 'utf8') })); } catch { return []; }
}
// The last record the engine saved for this decision, which a new one supersedes.
function lastFor(dir, source, key) {
  const mine = recordsIn(dir).filter((r) => { const s = savedBy(r.text); return s && s.source === source && s.key === key; });
  return mine.length ? mine[mine.length - 1].f : null;
}
function nextNumber(dir) {
  const nums = (isDir(dir) ? readdirSync(dir) : []).map((f) => Number(/^(\d+)-/.exec(f)?.[1])).filter((n) => Number.isFinite(n));
  return String((nums.length ? Math.max(...nums) : 0) + 1).padStart(4, '0');
}

// One decision, as a record a person reads and decision-records.mjs reads back.
// decision: { source, key, title, about?, chosen, ruledOut?: [string], why?, by?, at?, until?, status? }
export function saveDecision(ROOT, d, { cfg = null } = {}) {
  if (!SOURCES[d.source]) throw new Error(`no such source of decisions: ${d.source}`);
  const home = recordsHome(ROOT, cfg), dir = resolve(ROOT, home);
  mkdirSync(dir, { recursive: true });
  const before = lastFor(dir, d.source, d.key);
  const id = `${nextNumber(dir)}-${slug(d.title)}`;
  const lines = [
    `# ${String(d.title).replace(/\s+/g, ' ').trim()}`, '',
    `Status: ${d.status ?? 'accepted'}`,
    `Date: ${day(d.at)}`,
    ...(d.by ? [`Decided by: ${d.by}`] : []),
    `Kind: ${d.reads ?? SOURCES[d.source].reads}`,
    ...(d.about ? [`About: ${d.about}`] : []),
    ...(d.until ? [`Until: ${d.until}`] : []),
    ...(before ? [`Supersedes: [${before.replace(/\.md$/i, '')}](${before})`] : []),
    '', '## Decision', '', String(d.chosen ?? d.title).trim(),
    ...((d.ruledOut ?? []).length ? ['', `Ruled out: ${d.ruledOut.join(', ')}`] : []),
    ...(d.why ? ['', '## Context', '', String(d.why).trim()] : []),
    '', '---', '',
    `Saved by rms-design-system-engine from ${SOURCES[d.source].said} (key: ${d.source}:${d.key}).`, '',
  ];
  // With forward slashes on every system: the pointer is committed with the engine's file and read on any computer.
  const file = posix.join(home, `${id}.md`);
  writeFileSync(resolve(ROOT, file), lines.join('\n'));
  return { file, id, ...(before ? { supersedes: posix.join(home, before) } : {}) };
}

// A decision taken back (a kept difference dropped, a check removed): a record that says so and supersedes its last
// one, never an edit of it. Nothing is written when the engine saved no record for it.
export function withdrawDecision(ROOT, source, key, { title, by = null, at = null, why = null, cfg = null } = {}) {
  const dir = resolve(ROOT, recordsHome(ROOT, cfg));
  if (!lastFor(dir, source, key)) return null;
  return saveDecision(ROOT, { source, key, title: `Taken back: ${title}`, chosen: `Taken back: ${title}`, why, by, at, status: 'deprecated' }, { cfg });
}

// Whether the engine's own file for a source is there: while it is, its entries are the decisions, and the records
// the engine saved from it are not read again.
export function sourceFileThere(ROOT, file) { return !!file && existsSync(resolve(ROOT, file)); }

// The records the engine saved, read from a folder: for decision-records.mjs to leave out while their file is there.
export function savedRecords(ROOT, cfg = null) {
  const home = recordsHome(ROOT, cfg);
  return recordsIn(resolve(ROOT, home)).map((r) => ({ ...parseRecord(r.text, posix.join(home, r.f)), saved: savedBy(r.text) })).filter((r) => r.saved);
}
