// read-first.mjs - a UI edit held until the agent has read what governs the components it places.
//
// The edit check reads what an agent wrote once it is written. Nothing asked whether the agent looked at the system
// before writing: it can place a component from memory, with the props it remembers, without having opened its
// contract, its usage guidance or the catalog's answer for it. Before an edit that places or changes a component, the
// session is searched for a read of what governs it; where there is none, the edit is held with the one command that
// reads it, so the second try passes.
//
//   placedComponents(event, catalog, { root }) → [name]
//     The system's components (only those the catalog knows) whose tag the edit writes and the file did not already
//     hold as written: Vue and React (<OrbitCard …>), Angular and Web Components alike (<acme-orbit-card>, a Lit html``
//     template, the tag the catalog gives as its selector). A lower-case tag of one word is HTML's own (<button>), never
//     a component, and a component's own file is its definition, not a place it is used.
//   sessionReads(entries, extra) → [{ kind, text }]
//     What the session read, from the transcript (Claude Code) and from the shell commands and MCP calls a tool without
//     a transcript passed through the hooks (Cursor, Codex: agent-hooks.mjs remembers them).
//   governedBy(name, reads, entry) → boolean
//     Whether one of those reads is about the component: a file read of its contract or its page (its name in the
//     file's name), the whole catalog (catalog.json, llms.txt), the engine's --query or --catalog, or the engine's MCP
//     query or catalog tools with its name.
//   readFirstVerdict(event, { root, cfg, entries, reads }) → { decision: 'deny', reason } | null
//
// Precise before complete: a component the catalog does not know, a file the edit check never reads, or a session
// with nothing to read (no transcript, nothing remembered) passes untouched.
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve, basename, dirname } from 'node:path';
import { releaseFor } from './installed-release.mjs';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
// Where a component is placed: a template, a page, a component, or a script that writes one (a Lit template, an
// Angular component's inline template). Svelte is parked: nothing new reads it.
const PLACES = /\.(html?|vue|jsx|tsx|[cm]?[jt]s)$/i;
const SKIP = /(^|\/)(node_modules|dist|build|contracts|\.design-system-engine-out|\.design-system-engine-refs)\//;

// The catalog the last run wrote (contracts/catalog.json), or null.
export function readCatalog(root, cfg = {}) {
  try { return JSON.parse(readFileSync(resolve(root, cfg.contracts?.out ?? 'contracts', 'catalog.json'), 'utf8')); } catch { return null; }
}

// The opening tags a text writes, as written: [{ tag, text }].
const tagsIn = (text) => [...String(text ?? '').matchAll(/<([A-Za-z][\w.-]*)\b(?:[^>"'{}]|"[^"]*"|'[^']*'|\{[^{}]*\})*\/?>/g)].map((m) => ({ tag: m[1], text: m[0] }));

// Whether a tag is the component's: its name (OrbitCard), its name in kebab case with a short prefix (acme-orbit-card,
// orbit-card), or the tag its selector names.
export function tagIs(tag, name, entry = {}) {
  const t = String(tag), k = norm(name);
  if (!k) return false;
  const sel = String(entry?.selector ?? '').trim();
  if (sel && /^[a-z][\w]*-[\w-]+$/i.test(sel) && t.toLowerCase() === sel.toLowerCase()) return true;
  if (/^[a-z]+$/.test(t)) return false;   // <button>, <dialog>: HTML's own element, never the system's component
  const nt = norm(t.split('.').pop());
  if (nt === k) return true;
  return t.includes('-') && nt.endsWith(k) && /^[a-z]{1,4}$/.test(nt.slice(0, -k.length));
}

// The text an edit writes, and what the file held where it writes it.
function written(event, root) {
  const input = event?.tool_input ?? {};
  const file = input.file_path ?? input.path ?? null;
  let before = ''; try { before = file ? readFileSync(resolve(root, String(file)), 'utf8') : ''; } catch { /* a new file */ }
  if (event?.tool_name === 'Write') return { file, now: String(input.content ?? ''), was: before };
  if (event?.tool_name === 'Edit') return { file, now: String(input.new_string ?? (Array.isArray(input.added) ? input.added.join('\n') : '')), was: input.old_string != null ? String(input.old_string) : before };
  if (event?.tool_name === 'MultiEdit') return { file, now: (input.edits ?? []).map((e) => String(e.new_string ?? '')).join('\n'), was: (input.edits ?? []).map((e) => String(e.old_string ?? '')).join('\n') };
  return { file, now: '', was: '' };
}

export function placedComponents(event, catalog, { root = process.cwd() } = {}) {
  const comps = Object.entries(catalog?.components ?? {});
  if (!comps.length) return [];
  const { file, now, was } = written(event, root);
  const rel = String(file ?? '').split('\\').join('/');
  if (!file || !PLACES.test(rel) || SKIP.test(rel)) return [];
  const own = norm(basename(rel).replace(/\.[^.]+$/, '').replace(/\.(component|stories|story|spec|test)$/i, ''));
  const had = new Set(tagsIn(was).map((x) => x.text.replace(/\s+/g, ' ')));
  const out = [];
  for (const { tag, text } of tagsIn(now)) {
    if (had.has(text.replace(/\s+/g, ' '))) continue;   // a tag the edit leaves as it was: not placed nor changed
    const hit = comps.find(([n, e]) => tagIs(tag, n, e));
    if (hit && norm(hit[0]) !== own && !out.includes(hit[0])) out.push(hit[0]);
  }
  return out;
}

// ── What the session read ───────────────────────────────────────────────────────────────────────────────────────
const ENGINE_RUN = /(?:^|[\s;&|(/])(rms-design-system-engine|audit\.mjs|query\.mjs|prototype\.mjs)\b/;
export function sessionReads(entries = [], extra = []) {
  const out = [];
  for (const e of entries) {
    if (e?.type !== 'assistant' || !Array.isArray(e.message?.content)) continue;
    for (const b of e.message.content) {
      if (b?.type !== 'tool_use') continue;
      const name = String(b.name ?? ''), i = b.input ?? {};
      if (/^(Read|NotebookRead)$/.test(name)) out.push({ kind: 'file', text: String(i.file_path ?? i.notebook_path ?? '') });
      else if (name === 'Bash') out.push({ kind: 'shell', text: String(i.command ?? '') });
      else if (/^mcp__/.test(name)) out.push({ kind: 'mcp', text: `${name} ${JSON.stringify(i)}` });
    }
  }
  for (const r of extra ?? []) if (r && r.text) out.push({ kind: r.kind ?? 'shell', text: String(r.text) });
  return out;
}

// The words after --query, up to the next flag, and the terms of an MCP query.
const queryTerms = (cmd) => {
  const m = /\s--query((?:\s+(?!--)(?:"[^"]*"|'[^']*'|[^\s;&|]+))+)/.exec(cmd);
  if (m) return [...m[1].matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((x) => x[1] ?? x[2] ?? x[3]);
  const q = /query\.mjs((?:\s+(?!--)(?:"[^"]*"|'[^']*'|[^\s;&|]+))+)/.exec(cmd);
  return q ? [...q[1].matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((x) => x[1] ?? x[2] ?? x[3]) : [];
};
const WHOLE_FILE = /(^|[/\\])(catalog\.json|llms(-full)?\.txt)$/i;
const GUIDE_FILE = /\.(json|md|mdx|txt|ya?ml)$/i;

export function governedBy(name, reads = [], entry = {}) {
  const k = norm(name);
  const same = (s) => { const n = norm(s); return n === k || (entry?.selector && n === norm(entry.selector)); };
  for (const r of reads) {
    const t = String(r.text ?? '');
    if (r.kind === 'file') {
      const f = t.split('\\').join('/');
      if (WHOLE_FILE.test(f)) return true;
      // Its contract (contracts/OrbitCard.contract.json) or its page in the intent layer (orbit-card.md).
      if (GUIDE_FILE.test(f) && same(basename(f).replace(/\.[^.]+$/, '').replace(/\.(contract|intent|usage|guidelines?)$/i, ''))) return true;
      continue;
    }
    if (r.kind === 'shell') {
      if (ENGINE_RUN.test(t) && (queryTerms(t).some(same) || /\s--catalog\b/.test(t))) return true;
      // The same files read through the shell (cat, sed, head, grep in them).
      if ([...t.matchAll(/[^\s"'|;&<>]+/g)].map((m) => m[0].split('\\').join('/')).some((f) => WHOLE_FILE.test(f) || (GUIDE_FILE.test(f) && /contract|intent|guidel|usage|docs?\//i.test(f) && same(basename(f).replace(/\.[^.]+$/, '').replace(/\.(contract|intent|usage|guidelines?)$/i, ''))))) return true;
      continue;
    }
    if (r.kind === 'mcp') {
      // The engine's own tools (mcp.mjs): query with its name, or the catalog, which shows every component.
      const m = /^mcp__[^_]*?(?:rms|design-system-engine)[^_]*__(\w+)\s([\s\S]*)$/i.exec(t);
      if (!m) continue;
      if (m[1] === 'catalog') return true;
      let input = {}; try { input = JSON.parse(m[2]); } catch { /* as given */ }
      if (m[1] === 'query' && [input.terms ?? []].flat().some(same)) return true;
    }
  }
  return false;
}

// The command an agent runs to read what governs them: the same --query whatever the agent.
export const readCommand = (names) => `rms-design-system-engine --query ${names.map((n) => (/^[\w.-]+$/.test(n) ? n : JSON.stringify(n))).join(' ')}`;

export function readFirstVerdict(event, { root = process.cwd(), cfg = {}, entries = [], reads = null } = {}) {
  if (cfg.hooks === false) return null;
  // Nothing to read the session from: the rule cannot be judged, so it does not apply (as the message rules).
  if (!entries.length && reads == null) return null;
  // In a product, the components are those of the release it has installed (installed-release.mjs).
  const file_ = event?.tool_input?.file_path ?? event?.tool_input?.path;
  let release = null; try { release = file_ ? releaseFor(root, cfg, dirname(resolve(root, String(file_)))) : null; } catch { /* the system here */ }
  const catalog = (release?.dir ? readCatalog(release.dir, { contracts: { out: '.' } }) : null) ?? readCatalog(root, cfg);
  release?.done();
  if (!catalog) return null;
  const placed = placedComponents(event, catalog, { root });
  if (!placed.length) return null;
  const seen = sessionReads(entries, reads ?? []);
  const unread = placed.filter((n) => !governedBy(n, seen, catalog.components[n]));
  if (!unread.length) return null;
  const list = unread.length === 1 ? unread[0] : `${unread.slice(0, -1).join(', ')} and ${unread[unread.length - 1]}`;
  const file = basename(String(event?.tool_input?.file_path ?? event?.tool_input?.path ?? 'this file'));
  return { decision: 'deny', reason: `This edit places ${list} in ${file} before reading what governs ${unread.length === 1 ? 'it' : 'them'}: nothing in this session read ${unread.length === 1 ? 'its' : 'their'} contract, usage guidance or catalog answer. Read it first with ${readCommand(unread)} (the props and values as the code writes them, what never goes with ${unread.length === 1 ? 'it' : 'them'}, when not to use ${unread.length === 1 ? 'it' : 'them'} and what to use instead), then make the same edit again, as that answer says.` };
}

// Whether a project has what this check reads: a catalog. For the docs and --doctor.
export const readFirstReady = (root, cfg = {}) => existsSync(join(resolve(root), cfg.contracts?.out ?? 'contracts', 'catalog.json'));
