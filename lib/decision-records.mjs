// decision-records.mjs - the team's decision records, kept as a chain: superseded by a new record, never edited.
//
// A team that writes its decisions down keeps them as records in a folder, one file each (an architecture decision
// record: its status, the context, the decision, its consequences, and links to what it is about). Each has a life:
// draft, proposed, accepted, then superseded by a later record or deprecated. Its worth is that it stays as it was
// decided: why the system is shaped the way it is. A decision changed in place loses that, and nobody can say any more
// what was decided first, or why it changed.
//
// So the records are read here, with the chain of which one overruled which (a record "Superseded by" another, and
// that one "Supersedes" it back), and, once the system has had a first release (a git tag), an accepted record whose
// decision was edited in place is a finding: a new record that supersedes it, and links back, is what it should be.
// A record links the contracts it is about; it never holds them, so the contracts can change while the decision holds.
// The decisions log (decisions.mjs) gathers each accepted record as a decision, and tells an agent which record
// overruled which. Read only: nothing here writes a record.
//
//   RECORD_DIRS                         → the folders a team keeps its records in, looked for in order
//   STATUSES                            → the lifecycle, in its order
//   parseRecord(text, file)             → { file, id, title, status, date, supersedes, supersededBy, links, decision, context, consequences }
//   recordChains(records)               → [{ from, to }] each record a later one superseded, from the old to the new
//   readRecords(ROOT, cfg)              → { dir, records, chains } | null when the team keeps none
//   firstAuthor(ROOT, file)             → who wrote a record: the author of the commit that first added it
//   editedInPlace(ROOT, file, { since }) → [{ commit, at, by }] each change to a record's decision made after `since`
//   chainFindings(records, chains)      → [{ kind, file, title, why }] the chain itself broken: a link to a record not in the
//     folder, records that supersede each other in a loop, one superseded that still says Accepted, one that says
//     Superseded and nothing supersedes, a status outside the lifecycle
//   recordFindings(ROOT, cfg)           → { records, chains, firstRelease, findings: [{ kind, file, title, why, changes? }] }
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import { noteFired } from './check-fires.mjs';

export const RECORD_DIRS = ['docs/decisions', 'docs/adr', 'docs/adrs', 'docs/architecture/decisions', 'doc/adr', 'adr', 'decisions'];
export const STATUSES = ['draft', 'proposed', 'accepted', 'rejected', 'deprecated', 'superseded'];
// The line a record the engine saved ends with (decision-home.mjs): which of its files the decision came from, and its key.
export const SAVED_LINE = /^Saved by rms-design-system-engine from (.+?) \(key: ([a-z]+):(.+)\)\.\s*$/m;

const statusOf = (s) => { const w = String(s ?? '').toLowerCase(); return STATUSES.find((x) => w.includes(x)) ?? (w.trim() ? w.trim().split(/\s+/)[0] : null); };
// A record's own file name, the way another record links to it: 0005-use-tokens.md → 0005-use-tokens.
const idOf = (f) => basename(String(f)).replace(/\.(md|mdx|markdown|txt)$/i, '');
const linksIn = (s) => [...String(s ?? '').matchAll(/\[([^\]]*)\]\(([^)\s]+)\)/g)].map((m) => ({ text: m[1], href: m[2] }));

// The sections of a record, by their headings (## Status, ## Context, ## Decision, ## Consequences), and its status from
// a "Status:" line or its section's first words. The links it gives under or beside "Supersedes" and "Superseded by".
// A section's text before its first ### heading, and the text under a ### Consequences heading inside it.
function sub(text) {
  if (text == null) return { body: null, consequences: null };
  const [body, ...parts] = text.split(/^###\s+/m);
  const cons = parts.find((p) => /^consequences\b/i.test(p));
  return { body: body.trim() || null, consequences: cons ? cons.split('\n').slice(1).join('\n').trim() || null : null };
}

export function parseRecord(text, file = '') {
  const t = String(text ?? '');
  const title = /^#\s+(.+)$/m.exec(t)?.[1]?.trim() ?? idOf(file);
  const sections = {};
  for (const part of t.split(/^##\s+/m).slice(1)) { const [head, ...rest] = part.split('\n'); sections[head.trim().toLowerCase()] = rest.join('\n').trim(); }
  const statusLine = /^\s*(?:\*\*)?status(?:\*\*)?\s*:\s*(.+)$/im.exec(t)?.[1] ?? sections.status?.split('\n').find((l) => l.trim()) ?? null;
  const status = statusOf(statusLine);
  const date = /^\s*(?:\*\*)?date(?:\*\*)?\s*:\s*(\d{4}-\d{2}-\d{2})/im.exec(t)?.[1] ?? null;
  const after = (re) => { const out = []; for (const l of t.split('\n')) if (re.test(l)) for (const k of linksIn(l)) if (!/^[a-z][a-z0-9+.-]*:/i.test(k.href)) out.push(idOf(k.href.replace(/#.*$/, ''))); return [...new Set(out)]; };   // a record in this folder, never a page elsewhere
  const saved = SAVED_LINE.exec(t);
  const line = (name) => new RegExp(`^\\s*(?:\\*\\*)?${name}(?:\\*\\*)?\\s*:\\s*(.+)$`, 'im').exec(t)?.[1]?.trim() ?? null;
  const kind = { choice: 'choice', 'ruled out': 'ruledOut', exception: 'exception', confirmed: 'confirmed' }[String(line('kind') ?? '').toLowerCase()] ?? null;
  const by = line('decided by');
  return {
    file, id: idOf(file), title, status, ...(date ? { date } : {}), ...(saved ? { saved: { source: saved[2], key: saved[3] } } : {}), ...(kind ? { reads: kind } : {}), ...(by ? { by } : {}),
    supersedes: after(/\bsupersedes\b/i), supersededBy: after(/\bsuperseded\s+by\b/i),
    // What it is about: the contracts and other files it links (never their contents).
    links: linksIn(t).filter((k) => !/^#/.test(k.href) && !/^https?:/i.test(k.href) || /\.contract\.json$/i.test(k.href)).map((k) => k.href),
    // A record in MADR's shape names the same three parts its own way: the decision under Decision Outcome (its
    // consequences a ### section inside it), the context under Context and Problem Statement.
    decision: sections.decision ?? sub(sections['decision outcome']).body,
    context: sections.context ?? sections['context and problem statement'] ?? null,
    consequences: sections.consequences ?? sub(sections['decision outcome']).consequences,
  };
}

// Each record a later one superseded: from the old to the new, read from either side ("Superseded by" on the old one,
// "Supersedes" on the new), once each.
export function recordChains(records = []) {
  const ids = new Set(records.map((r) => r.id));
  const seen = new Set(), out = [];
  const add = (from, to) => { const k = `${from}>${to}`; if (from && to && from !== to && ids.has(from) && ids.has(to) && !seen.has(k)) { seen.add(k); out.push({ from, to }); } };
  for (const r of records) { for (const to of r.supersededBy) add(r.id, to); for (const from of r.supersedes) add(from, r.id); }
  return out;
}

// home: the folder the engine saves its records in (decision-home.mjs), looked in after the team's own.
// The author of the commit that first added a file, following it through renames. null outside git or before a commit.
export function firstAuthor(ROOT, file) {
  const out = git(ROOT, ['log', '--follow', '--diff-filter=A', '--format=%an', '--', file]);
  const lines = String(out ?? '').trim().split('\n').filter(Boolean);
  return lines.length ? lines[lines.length - 1].trim() : null;
}

export function readRecords(ROOT, cfg = {}, { home = null } = {}) {
  const dirs = cfg.decisionRecords?.dir ? [cfg.decisionRecords.dir] : [...RECORD_DIRS, ...(home && !RECORD_DIRS.includes(home) ? [home] : [])];
  for (const d of dirs) {
    const dir = resolve(ROOT, d);
    let files;
    try { if (!statSync(dir).isDirectory()) continue; files = readdirSync(dir).filter((f) => /\.(md|mdx|markdown)$/i.test(f) && !/^(readme|index|template)\b/i.test(f)).sort(); } catch { continue; }
    const records = files.map((f) => parseRecord(readFileSync(join(dir, f), 'utf8'), join(d, f))).filter((r) => r.status || r.decision);
    // A record that says nobody (no Decided by line, as most teams write them) is the decision of whoever wrote it: the
    // author of the commit that first added it, read from its history, never whoever reads it now.
    for (const r of records) if (!r.by) { const a = firstAuthor(ROOT, r.file); if (a) { r.by = a; r.byFrom = 'the commit that added it'; } }
    if (records.length) return { dir: d, records, chains: recordChains(records) };
  }
  return null;
}

const git = (ROOT, args) => { const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }); return r.status === 0 ? r.stdout : null; };

// The first release: the oldest tag. Before it, a record may still be shaped; after it, it is history.
export function firstRelease(ROOT) {
  const out = git(ROOT, ['tag', '--sort=creatordate']);
  const tag = out?.split('\n').map((x) => x.trim()).find(Boolean);
  return tag ?? null;
}

// The changes made to a record after `since` (a tag or commit) that touch more than its status and its supersede links:
// its decision, context or consequences rewritten in place. → [{ commit, at, by }]
export function editedInPlace(ROOT, file, { since } = {}) {
  if (!since) return [];
  const log = git(ROOT, ['log', '--diff-filter=M', '--format=%H%x09%aI%x09%an', `${since}..HEAD`, '--', file]);   // changes to a record that was there, never the one that wrote it
  if (!log) return [];
  const out = [];
  for (const line of log.split('\n').filter(Boolean)) {
    const [commit, at, by] = line.split('\t');
    const diff = git(ROOT, ['show', '-U0', '--format=', commit, '--', file]) ?? '';
    const changed = diff.split('\n').filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l)).map((l) => l.slice(1).trim()).filter(Boolean);
    // A status that moved on, or a link to the record that superseded it, is the lifecycle working as it should.
    const substantive = changed.filter((l) => !/^(\*\*)?(status|date)(\*\*)?\s*:/i.test(l) && !/\bsuperseded\s+by\b|\bsupersedes\b/i.test(l) && !/^#+\s*status\b/i.test(l) && !STATUSES.includes(l.toLowerCase().replace(/[^a-z]/g, '')));
    if (substantive.length) out.push({ commit: commit.slice(0, 8), at: String(at).slice(0, 10), by: by || null });
  }
  return out;
}

// The chain is what tells an agent which decision is in force. Broken, it leaves two in force, or none, and an agent
// reads whichever it finds first. Read from the records alone: the same folder gives the same findings every time.
export function chainFindings(records = [], chains = recordChains(records)) {
  const ids = new Set(records.map((r) => r.id));
  const out = [];
  const say = (kind, r, why) => out.push({ kind, file: r.file, title: r.title, why });
  for (const r of records) {
    const gone = [...r.supersedes, ...r.supersededBy].filter((id) => id !== r.id && !ids.has(id));
    for (const id of gone) say('unknown-record', r, `links to ${id}, which is not a record in this folder: the decision it names cannot be read`);
    if (r.status && !STATUSES.includes(r.status)) say('unknown-status', r, `its status "${r.status}" is none of ${STATUSES.join(', ')}, so nobody can tell whether it is in force`);
    const next = chains.filter((c) => c.from === r.id).map((c) => c.to);
    if (r.status === 'accepted' && next.length) say('still-accepted', r, `superseded by ${next.join(', ')}, yet it still says Accepted: two decisions are in force. Mark it Superseded`);
    if (r.status === 'superseded' && !next.length && !r.supersededBy.length) say('no-successor', r, 'says Superseded, and no record supersedes it: what replaced it cannot be found. Link the record that did, or say Deprecated');
  }
  // Records that supersede each other round in a loop: none of them is the decision in force.
  const to = new Map();
  for (const c of chains) to.set(c.from, [...(to.get(c.from) ?? []), c.to]);
  const done = new Set(), reported = new Set();
  const walk = (id, path) => {
    if (path.includes(id)) {
      const loop = path.slice(path.indexOf(id));
      const key = [...loop].sort().join('>');
      if (!reported.has(key)) { reported.add(key); const r = records.find((x) => x.id === loop[0]); say('chain-loop', r, `supersedes round in a loop (${[...loop, loop[0]].join(' → ')}): none of them is the decision in force`); }
      return;
    }
    if (done.has(id)) return;
    for (const n of to.get(id) ?? []) walk(n, [...path, id]);
    done.add(id);
  };
  for (const r of records) walk(r.id, []);
  return noteFired('decision-records.mjs', out, { kinds: ['unknown-record', 'chain-loop', 'still-accepted', 'no-successor', 'unknown-status'] });
}

export function recordFindings(ROOT, cfg = {}) {
  const read = readRecords(ROOT, cfg);
  if (!read) return null;
  const since = firstRelease(ROOT);
  const findings = [];
  for (const r of read.records) {
    if (r.status !== 'accepted') continue;
    const changes = editedInPlace(ROOT, r.file, { since });
    if (changes.length) findings.push({ kind: 'edited-in-place', file: r.file, title: r.title, changes, why: `accepted, then its decision was edited in place after the first release (${since}): write a new record that supersedes it and links back, so why it changed is kept` });
  }
  noteFired('decision-records.mjs', findings, { kinds: ['edited-in-place'] });
  findings.push(...chainFindings(read.records, read.chains));
  return { ...read, firstRelease: since, findings };
}

// Each record as the decisions log reads a decision (decisions.mjs → decisionsFrom). An accepted record rules out what
// its decision says it chose against; a superseded or deprecated one is kept, said as overruled, with what replaced it.
export function recordDecisions(read) {
  if (!read) return [];
  const byId = new Map(read.records.map((r) => [r.id, r]));
  return read.records.filter((r) => ['accepted', 'superseded', 'deprecated'].includes(r.status)).map((r) => {
    const next = read.chains.filter((c) => c.from === r.id).map((c) => byId.get(c.to)?.title ?? c.to);
    const firstLine = (s) => String(s ?? '').split('\n').map((x) => x.trim()).find(Boolean) ?? null;
    return {
      what: r.title, why: firstLine(r.decision) ?? firstLine(r.context),
      ruledOut: [...String(r.decision ?? '').matchAll(/^\s*(?:ruled out|instead of|not|rejected)\s*:\s*(.+)$/gim)].flatMap((m) => m[1].split(/[,;]\s*/).map((x) => x.trim()).filter(Boolean)),
      // The whole context, where a record's reasons are: what the facts of a reason are read from (decision-reasons.mjs).
      ...(String(r.context ?? '').trim() ? { context: String(r.context).trim() } : {}),
      at: r.date ?? null, from: r.file, status: r.status, ...(r.saved ? { saved: r.saved } : {}), ...(r.reads ? { reads: r.reads } : {}), ...(r.by ? { by: r.by } : {}),
      ...(next.length ? { overruledBy: next } : {}),
    };
  });
}
