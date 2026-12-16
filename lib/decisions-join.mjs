// decisions-join.mjs - a team decision made on one computer is never undone by a run on another.
//
// A person who answers a construction rule, names a binding or teaches a lesson writes it in the authored contract
// (contract.authored.json). It goes to the team's decisions store with the other decisions files (stores.mjs), and every
// run reads it back. Two people deciding on the same day both change that file, so when the store's copy and this
// computer's both changed since the last read, neither is chosen over the other: they are joined, every decision of
// either kept (joinJSON). Only the same decision answered two ways is a conflict, and this computer's answer is kept
// and said.
//
// And the page the team opens says which decisions it was built from (decisionKeys, in built-from.json), so a run that
// lacks some of them (an old copy, a store it could not read) cannot publish over it: missingDecisions says which.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const AUTHORED = 'contract.authored.json';
// The decisions files joined rather than chosen between: maps of decisions, where one more key is one more decision.
export const JOINED = new Set([AUTHORED]);

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// → { value, conflicts: [path] }: every key of either; lists as one list, without repeats; a value answered two ways keeps
// mine. theirs: the store's copy; mine: this computer's.
export function joinJSON(theirs, mine, path = '') {
  if (same(theirs, mine)) return { value: mine, conflicts: [] };
  if (isObj(theirs) && isObj(mine)) {
    const value = {}, conflicts = [];
    for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
      if (!(k in theirs)) { value[k] = mine[k]; continue; }
      if (!(k in mine)) { value[k] = theirs[k]; continue; }
      const j = joinJSON(theirs[k], mine[k], path ? `${path}.${k}` : k);
      value[k] = j.value; conflicts.push(...j.conflicts);
    }
    return { value, conflicts };
  }
  if (Array.isArray(theirs) && Array.isArray(mine)) {
    const seen = new Set(mine.map((x) => JSON.stringify(x)));
    return { value: [...mine, ...theirs.filter((x) => !seen.has(JSON.stringify(x)))], conflicts: [] };
  }
  return { value: mine, conflicts: [path || '(the whole file)'] };
}

// Two copies of a joined file as bytes. → { data: Buffer, conflicts } | null (one is not JSON: not joined)
export function joinFiles(theirs, mine) {
  let a, b;
  try { a = JSON.parse(Buffer.from(theirs).toString('utf8')); b = JSON.parse(Buffer.from(mine).toString('utf8')); } catch { return null; }
  const j = joinJSON(a, b);
  return { data: Buffer.from(JSON.stringify(j.value, null, 2) + '\n'), conflicts: j.conflicts };
}

// The decisions in the authored contract, each as a short fingerprint of where it is (construction.<rule>,
// components.<name>.<field>, one entry of guards): which decisions, not how they were answered, so a rule answered again
// is still the same decision. Notes (keys starting with _ or $) are not decisions.
const DEPTH = 3;
const fp = (s) => createHash('sha256').update(s).digest('hex').slice(0, 12);
export function keysOf(doc) {
  const out = new Set();
  const walk = (v, path, depth) => {
    if (Array.isArray(v) && v.length) { for (const x of v) out.add(fp(`${path}/${JSON.stringify(x)}`)); return; }
    const keys = isObj(v) && depth < DEPTH ? Object.keys(v).filter((k) => !/^[_$]/.test(k)) : [];
    if (!keys.length) { if (path) out.add(fp(path)); return; }
    for (const k of keys) walk(v[k], `${path}/${k}`, depth + 1);
  };
  walk(doc, '', 0);
  return [...out].sort();
}

// → { [file]: [fingerprint] }: the decisions this computer would build a page from.
export function decisionKeys(ROOT, cfg = {}) {
  const rel = cfg?.contracts?.authored ?? AUTHORED, p = join(ROOT, rel);
  if (!existsSync(p)) return {};
  try { return { [AUTHORED]: keysOf(JSON.parse(readFileSync(p, 'utf8'))) }; } catch { return {}; }
}

// The decisions the published page was built from that this computer does not have. → { [file]: count }
export function missingDecisions(published = {}, here = {}) {
  const out = {};
  for (const [file, keys] of Object.entries(published ?? {})) {
    const have = new Set(here?.[file] ?? []);
    const n = (Array.isArray(keys) ? keys : []).filter((k) => !have.has(k)).length;
    if (n) out[file] = n;
  }
  return out;
}
