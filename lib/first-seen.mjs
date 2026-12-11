// first-seen.mjs - which side had each component first: Figma or the code. One of the facts under the truth question
// (truth-clues.mjs), never a verdict on which side is right.
//
// With no token, for everybody. The Figma side is the team's own record of its Figma reads: the snapshot store's
// commits (snapshot-history.mjs), else the snapshots' own git history when the project commits them. A read says what
// Figma held at that moment, so the first read that holds a component says only "no later than"; the read before it,
// which did not hold it, says "not yet". The code side is git: the commit that added the component's file. Then:
//
//   the code's file added before the read that lacked it        → the code first
//   the code's file added after the read that first held it     → Figma first
//   added between those two reads                               → cannot tell, never a coin toss
//   in the very first read, the file added before it too        → older than the record, never a guessed date
//   in the very first read, the file added after it             → Figma first
//
// With a Figma token, for whoever adds one. Figma's own history (figma-versions.mjs) narrows a "cannot tell" or an
// "older than the record" to the version that brought the component in: a binary search over the versions between the
// two reads (or before the first), a few calls a component. What it finds never changes, so it is kept
// (FIRST_SEEN) and each component is looked up once; at most `budget` lookups a run, the rest said as still to look up.
//
//   figmaReads(ROOT, cfg, { git })          → [{ date, names: Set }] oldest first | null   the team's record
//   codeAdded(ROOT, home, { git })          → Map file → ISO date | null                    git, one call
//   verdictOf({ before, first, code, exact }) → 'code' | 'figma' | 'unknown' | 'older'
//   firstSeen({ reads, added, pairs })      → { counts, items, since }
//   sharpen(result, { fileKey, token, … })  → the same, with Figma's own dates where a token found them

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';
import { OUT_DIR } from './names.mjs';

export const FIRST_SEEN = `${OUT_DIR}/figma-first-seen.json`;
const gitOf = (ROOT) => (args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
const namesOf = (snap) => new Set(Object.keys(snap ?? {}).filter((n) => !n.startsWith('_')));

// The team's record of its Figma reads, oldest first. The store's, when the engine has read it; else the props
// snapshot's own commits; null when neither holds a read.
export function figmaReads(ROOT, cfg = {}, { git = gitOf(ROOT), most = 200 } = {}) {
  try {
    const rec = JSON.parse(readFileSync(join(ROOT, OUT_DIR, 'snapshots-history.json'), 'utf8'));
    const reads = (rec.commits ?? []).filter((c) => rec.at?.[c.sha]).map((c) => ({ date: String(c.date), names: namesOf(rec.at[c.sha]) }))
      .sort((a, b) => a.date.localeCompare(b.date));
    if (reads.length) return reads;
  } catch { /* no store record */ }
  const props = cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json';
  if (!existsSync(resolve(ROOT, props))) return null;
  try {
    const log = git(['log', '--reverse', `--max-count=${most}`, '--format=%H %cI', '--', props]).trim();
    if (!log) return null;
    const out = [];
    for (const line of log.split('\n')) {
      const [sha, date] = line.split(' ');
      try { out.push({ date, names: namesOf(JSON.parse(git(['show', `${sha}:${props.replace(/\\/g, '/')}`]))) }); } catch { /* not readable at that commit */ }
    }
    return out.length ? out : null;
  } catch { return null; }
}

// When each file under the library's folder (or each file named, when the folder is not known) was added, from one git call. A file moved since reads as added when it
// moved: said in the report's limits, never followed file by file.
export function codeAdded(ROOT, where, { git = gitOf(ROOT) } = {}) {
  const paths = [where].flat().filter(Boolean);
  if (!paths.length) return null;
  try {
    const log = git(['-c', 'core.quotepath=off', 'log', '--relative', '--diff-filter=A', '--name-only', '--format=@%cI', '--', ...paths]);
    const out = new Map();
    let at = null;
    for (const l of log.split('\n')) {
      if (l.startsWith('@')) at = l.slice(1);
      else if (l.trim() && at) out.set(l.trim(), at);   // newest first: the oldest add of a path wins, written last
    }
    return out.size ? out : null;
  } catch { return null; }
}

const t = (d) => (d ? Date.parse(d) : NaN);

// before: the read before the first that held it (null: it was in the very first read); first: that first read; code:
// when its file was added; exact: Figma's own date for it, when a token found one.
export function verdictOf({ before = null, first, code, exact = null }) {
  if (!code || !first) return null;
  if (exact) return t(code) < t(exact) ? 'code' : t(code) > t(exact) ? 'figma' : 'unknown';
  if (t(code) > t(first)) return 'figma';
  if (before == null) return 'older';
  if (t(code) <= t(before)) return 'code';
  return 'unknown';
}

// pairs: [{ name, file (relative to ROOT), nodeId }] for each component paired with its file.
export function firstSeen({ reads = [], added = new Map(), pairs = [] } = {}) {
  const items = [];
  for (const p of pairs) {
    const i = reads.findIndex((r) => r.names.has(p.name));
    const code = added.get(p.file) ?? null;
    if (i < 0 || !code) continue;
    const it = { name: p.name, nodeId: p.nodeId ?? null, before: i > 0 ? reads[i - 1].date : null, first: reads[i].date, code };
    it.verdict = verdictOf(it);
    items.push(it);
  }
  return tally(items, reads[0]?.date ?? null);
}

function tally(items, since) {
  const counts = { code: 0, figma: 0, unknown: 0, older: 0, exact: 0, pending: 0 };
  for (const it of items) { counts[it.verdict]++; if (it.exact) counts.exact++; }
  return { counts, items, since };
}

// The oldest version among `versions` (oldest first) whose file holds the node, by binary search. null when even the
// newest of them does not hold it.
export async function oldestHolding(versions, holds) {
  if (!versions.length || !(await holds(versions.at(-1)))) return null;
  let lo = 0, hi = versions.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (await holds(versions[mid])) hi = mid; else lo = mid + 1; }
  return versions[lo];
}

// With a token: each "cannot tell" or "older than the record" looked up in Figma's own history, once. Kept by node id.
export async function sharpen(result, { ROOT, fileKey, token, budget = 20, fetchImpl, versionsSince, componentAt } = {}) {
  if (!token || !fileKey || !result?.items?.length) return result;
  const path = join(ROOT, FIRST_SEEN);
  let kept = {};
  try { const k = JSON.parse(readFileSync(path, 'utf8')); if (k.fileKey === fileKey) kept = k.at ?? {}; } catch { /* none yet */ }
  let all = null, looked = 0, changed = false, pending = result.counts?.pending ?? 0;
  const want = result.items.filter((it) => (it.verdict === 'unknown' || it.verdict === 'older') && it.nodeId);
  for (const it of want) {
    if (kept[it.nodeId] !== undefined) { if (kept[it.nodeId]) it.exact = kept[it.nodeId]; continue; }
    if (looked >= budget) { pending++; continue; }
    try {
      all ??= [...(await versionsSince(fileKey, token, '1970-01-01T00:00:00Z', { fetchImpl, pages: 100 }) ?? [])].reverse();
      const window = all.filter((v) => (!it.before || t(v.at) > t(it.before)) && t(v.at) <= t(it.first));
      const v = await oldestHolding(window, async (x) => !!(await componentAt(fileKey, token, it.nodeId, x.id, { fetchImpl, depth: 1 }).catch(() => null)));
      // Found in the first version Figma still keeps: it may be older still, so nothing exact is said.
      kept[it.nodeId] = v && !(v === all[0] && !it.before) ? v.at : null;
      if (kept[it.nodeId]) it.exact = kept[it.nodeId];
      looked++; changed = true;
    } catch { break; }   // the token refused or the limit reached: the rest stay as the record says
  }
  if (changed) { try { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, JSON.stringify({ fileKey, at: kept })); } catch { /* not kept: looked up again next run */ } }
  for (const it of result.items) if (it.exact) it.verdict = verdictOf(it);
  const out = tally(result.items, result.since);
  out.counts.pending = pending;
  return out;
}

// The pairs the clue needs, from the engine's pairing: each Figma component paired (or pinned) with its file.
export function pairsOf(ROOT, pairing, snap = {}) {
  const out = [];
  for (const n of pairing?.names ?? []) {
    const p = pairing.pairOf(n);
    if (!p?.file || !['paired', 'pinned'].includes(p.status)) continue;
    out.push({ name: n, file: relative(ROOT, resolve(ROOT, p.file)).replace(/\\/g, '/'), nodeId: snap?.[n]?.nodeId ?? null });
  }
  return out;
}
