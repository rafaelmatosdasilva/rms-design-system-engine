// figma-created.mjs - when each component was made in Figma, and who saved the file between two reads, from the file's
// own version history (figma-versions.mjs). What a read says is only when the engine first looked: a component years
// old and one made yesterday were both "read for the first time" on the same day. Reads only; nothing is written in Figma.
//
//   readCreated(fileKey, token, ids, { kept, budget })
//       → { since, components: { name: { id, at, by } | { id, before } | { id, gone } }, saves: [{ from, to, by }] } | null (no token)
//     ids: { name: node id }. at: the day of the oldest version that holds it, by: who saved that version. before: it
//     was already in the oldest version Figma still keeps, so no day is said. Found by halving the versions, every
//     component asked for in the same calls; what is found never changes, so it is kept and each is looked up once.
//     gone: the file no longer holds it. At most `budget` versions a run, the components left waiting for the next one.
//     A component drawn again from nothing has a new id, and is dated by the new one.
//   undated(ids, kept)             → the names still to look up
//   peopleBetween(saves, from, to) → [name]   who saved the file in that time, a save of Figma's own left out
//   savedBetween(kept, before, at) → [name]   the same between two reads, nobody where the record does not reach
//   nameReads(logs, kept)          → the same logs, a read that named nobody filled in when one person alone saved
//   CREATED_FILE                   the file kept beside the snapshots, refreshed at each read with a token
import { makeFigmaFetch } from './figma-fetch.mjs';
import { versionsSince } from './figma-versions.mjs';
import { figmaPerson } from './component-changelog.mjs';

export const CREATED_FILE = 'figma-created.snapshot.json';
const FIGMA = makeFigmaFetch();
const AT_ONCE = 100, DAY = 864e5;

// Which of the nodes one version of the file holds.
async function heldIn(fileKey, token, ids, version, fetchImpl) {
  const held = new Set();
  for (let i = 0; i < ids.length; i += AT_ONCE) {
    const q = new URLSearchParams({ ids: ids.slice(i, i + AT_ONCE).join(','), depth: '1', version });
    const res = await fetchImpl(`https://api.figma.com/v1/files/${fileKey}/nodes?${q}`, { headers: { 'X-Figma-Token': token } });
    if (!res.ok) throw new Error(`Figma answered ${res.status} for its version history`);
    for (const [id, n] of Object.entries((await res.json())?.nodes ?? {})) if (n?.document) held.add(id);
  }
  return held;
}

// The versions as runs of one person's saves, oldest first: enough to say who was in the file, without every version.
function runsOf(versions, runs = []) {
  const out = runs.map((r) => ({ ...r }));
  for (const v of versions) {
    if (!v.at || !figmaPerson(v.by)) continue;
    const last = out.at(-1);
    if (last && last.by === v.by) last.to = v.at; else out.push({ from: v.at, to: v.at, by: v.by });
  }
  return out;
}

// Whether any component is still to be looked up: nothing is asked of Figma when none is.
export const undated = (ids = {}, kept = null) => Object.entries(ids).filter(([n, id]) => id && kept?.components?.[n]?.id !== id).map(([n]) => n);

export async function readCreated(fileKey, token, ids = {}, { kept = null, budget = 20, fetchImpl = FIGMA } = {}) {
  if (!fileKey || !token) return null;
  const components = {};
  for (const [n, id] of Object.entries(ids)) if (kept?.components?.[n]?.id === id) components[n] = kept.components[n];
  const want = Object.entries(ids).filter(([n, id]) => id && !components[n]);
  const last = kept?.saves?.at(-1)?.to ?? null;
  // Every version once, then only those saved since; all of them again when a component is still to be dated.
  const list = [...(await versionsSince(fileKey, token, want.length || !last ? '1970-01-01T00:00:00Z' : last, { fetchImpl, pages: 100 }) ?? [])].reverse();
  const saves = want.length || !last ? runsOf(list) : runsOf(list, kept.saves);
  const since = want.length || !last ? list[0]?.at ?? null : kept.since;
  const answer = { since, components, saves };
  if (!want.length || !list.length) return answer;
  // Each node stands between a version that lacks it (lo) and one that holds it (hi). The middle of an open pair is
  // read, one version at a time (Figma takes about fifteen a minute, and refuses the rest), and what one version holds
  // narrows every node, not only the one it was read for.
  const open = new Map([...new Set(want.map(([, id]) => id))].map((id) => [id, { lo: -1, hi: list.length }]));
  // Where an earlier run stopped, by the versions' own times: the search goes on from there.
  for (const [id, o] of open) { const w = kept?.open?.[id]; if (!w) continue; if (w.after) o.lo = list.findLastIndex((v) => v.at <= w.after); const h = list.findIndex((v) => v.at >= w.until); if (h >= 0) o.hi = h; }
  const ids1 = [...open.keys()];
  let calls = 0;
  const read = async (i) => {
    calls++;
    let has; try { has = await heldIn(fileKey, token, ids1, list[i].id, fetchImpl); } catch { return false; }
    for (const [id, o] of open) { if (has.has(id)) o.hi = Math.min(o.hi, i); else o.lo = Math.max(o.lo, i); }
    return true;
  };
  let going = [...open.values()].every((o) => o.hi < list.length) || await read(list.length - 1);
  while (going && calls < budget) {
    // The pair nearest its answer first, so a run that stops at its limit has found some and not only narrowed all.
    const next = [...open.values()].filter((o) => o.hi < list.length && o.hi - o.lo > 1).sort((a, b) => (a.hi - a.lo) - (b.hi - b.lo))[0];
    if (!next) break;
    going = await read((next.lo + next.hi) >> 1);
  }
  // The limit reached or the token refused: what was found is kept, and the rest waits for the next run.
  for (const [n, id] of want) {
    const { lo, hi } = open.get(id);
    if (hi === list.length) { if (lo === hi - 1) components[n] = { id, gone: true }; continue; }
    if (hi - lo > 1) { (answer.open ??= {})[id] = { ...(lo >= 0 ? { after: list[lo].at } : {}), until: list[hi].at }; continue; }
    components[n] = hi === 0 ? { id, before: list[0].at } : { id, at: list[hi].at, ...(figmaPerson(list[hi].by) ? { by: list[hi].by } : {}) };
  }
  return answer;
}

export function peopleBetween(saves = [], from, to) {
  const a = Date.parse(from), b = Date.parse(to);
  return [...new Set((saves ?? []).filter((r) => Date.parse(r.to) > a && Date.parse(r.from) <= b).map((r) => r.by))];
}

// Who saved the file between two reads, from what is kept (since, saves, _updated: when Figma was last asked). A read is
// dated by the commit that saved it, which can come after the read itself: the time looked at starts a day before the
// read it is compared with. Nobody when part of that time is older than the versions Figma keeps, or later than it was
// last asked: somebody else may have saved then.
export function savedBetween(kept, before, at) {
  const from = Date.parse(before) - DAY, to = Date.parse(at);
  if (!kept?.saves?.length || !(from >= Date.parse(kept.since)) || (kept._updated && to > Date.parse(kept._updated) + DAY)) return [];
  return peopleBetween(kept.saves, new Date(from).toISOString(), at);
}

// One person saving in all of it is who changed what the read brought in. Several, and it is not known which, as a read
// that could not tell already says it.
export function nameReads(logs = {}, kept = null) {
  if (!kept?.saves?.length) return logs;
  const days = [...new Set(Object.values(logs).flat().map((r) => String(r.date)))].sort((a, b) => Date.parse(a) - Date.parse(b));
  const out = {};
  for (const [name, rows] of Object.entries(logs)) {
    out[name] = rows.map((r) => {
      const before = days[days.indexOf(String(r.date)) - 1];
      if (r.editors?.length || r.editorsMaybe?.length || !before) return r;
      const who = savedBetween(kept, before, r.date);
      return who.length === 1 ? { ...r, editors: who, editorsExact: true } : who.length ? { ...r, editors: [], editorsExact: false, editorsMaybe: who } : r;
    });
  }
  return out;
}
