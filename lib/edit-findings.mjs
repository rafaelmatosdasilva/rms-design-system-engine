// edit-findings.mjs - what the edit check found on each file, kept as data a team's tooling reads.
//
// The edit check speaks to the agent after each edit, in the hooks and --edit-check, and its words were all that was
// left of it: a team that builds its list of what the system lacks, or decides a handoff, from the edit check had
// only text to read. This keeps every finding, by file, beside the full run's findings.json, in the same words:
//
//   { "byFile": { "<path>": { "at": "<when it was last checked>", "findings": [
//       { "id", "line", "kind", "component"?, "text", "ds": "error" | "gap" | "unsure", "use"?, "gap"?: { kind, need },
//         "source": "<the line as it stands>", "at": "<when it was found>" } ] } } }
//
// The edit check reads only the lines an edit adds, so a file's list is what it held before, less each finding whose
// line is no longer in the file (fixed, or taken out) and each one this check found again, plus what this check
// found. A finding whose line moved keeps its identity and takes its new line number. So the list says what stands
// in each file now, never only what the last edit added, and a file that is gone leaves it.
//
//   EDIT_FINDINGS                                   the file, under the engine's output folder
//   noteEditFindings(ROOT, rel, found, text, opts)  → whether the list changed; opts.at for the time
//   editFindingsNow(ROOT)                           → { byFile } for the files still there
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { OUT_DIR } from './names.mjs';

export const EDIT_FINDINGS = join(OUT_DIR, 'edit-findings.json');

const read = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return {}; } };
const idOf = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const keyOf = (rel, f) => `${rel}|${f.kind ?? ''}|${f.text}`;

export function noteEditFindings(ROOT, rel, found = [], text = '', { at = new Date().toISOString() } = {}) {
  const file = join(ROOT, EDIT_FINDINGS);
  const all = read(file).byFile ?? {};
  const had = all[rel]?.findings ?? [];
  const lines = String(text).split('\n');
  const lineOf = (src, near) => {
    // The line nearest where it was, so two equal lines keep their own findings.
    let best = null;
    lines.forEach((l, i) => { if (l.trim() === src && (best === null || Math.abs(i + 1 - near) < Math.abs(best - near))) best = i + 1; });
    return best;
  };
  const now = found.filter((f) => f?.text).map((f) => ({
    id: idOf(keyOf(rel, f)), line: f.line ?? null, kind: f.kind ?? null, ...(f.component ? { component: f.component } : {}), text: f.text,
    ds: f.ds ?? 'unsure', ...(f.use ? { use: f.use } : {}), ...(f.gap ? { gap: f.gap } : {}),
    source: f.line ? String(lines[f.line - 1] ?? '').trim() : '',
    at: had.find((h) => h.id === idOf(keyOf(rel, f)))?.at ?? at,
  }));
  const again = new Set(now.map((f) => f.id));
  const kept = had.filter((h) => !again.has(h.id) && h.source).map((h) => ({ ...h, line: lineOf(h.source, h.line ?? 0) })).filter((h) => h.line);
  const list = [...kept, ...now].sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  if (!had.length && !list.length) return false;
  if (list.length) all[rel] = { at, findings: list }; else delete all[rel];
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ byFile: all }, null, 1) + '\n');
  return true;
}

export function editFindingsNow(ROOT) {
  const all = read(join(ROOT, EDIT_FINDINGS)).byFile ?? {};
  return { byFile: Object.fromEntries(Object.entries(all).filter(([rel, e]) => e?.findings?.length && existsSync(resolve(ROOT, rel)))) };
}
