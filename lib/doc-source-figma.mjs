// doc-source-figma.mjs - a design library's own guideline files, kept in Figma beside the library, read as one more
// source of the intent layer (intent-layer.mjs → SOURCES).
//
// Figma keeps text files with a library: one per subject (a component, a foundation, what not to do), edited in the
// editor or by an agent, published with the library. Only Figma's own MCP server reads them (its library guidelines
// tools): the REST API has no route to them, and neither a FIGMA_TOKEN, figma-cli nor Figma Console MCP reaches them.
// So an agent reads them, the way it reads the variables through the Figma tool of its session, and saves each answer
// as it came; `--figma-guidelines <answers…>` turns them into this source's snapshot. A terminal with no agent is told
// what it needs (terminal-session.mjs), and the guidelines read last stay in use.
//
// ds-config.json → figmaGuidelines:
//   true                                   the library is the system's own Figma file (figmaFileKey)
//   "https://www.figma.com/design/<key>/…" (or the bare key): another library's file
//   { "file": <one of the above>, "out": "figma-guidelines.snapshot.json" }
//
// Each file is read by the same Markdown reader as any other page (doc-source-markdown.mjs), after it is matched to
// what it covers: a file named for a component (its name, its # title or its front matter's, a word such as
// "guidelines" or "usage" aside, and a custom element's prefix too: Button is acme-button) is that component's page; one named for a foundation (colour, spacing, type…) is a
// foundation's; any other is guidance for the whole system. Two files for one component make one page.
//
// What is published is what the library's users see, so it is the guidance. When the library has changes not yet
// published, the files that differ (changed, added, removed) are named in the snapshot and on each page they touch,
// so the agents and the person know the guidance is about to move. READ-ONLY: nothing is written to Figma here.
// DEGRADE-SAFE: an answer that cannot be read is named, never thrown.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname, posix } from 'node:path';
import { createHash } from 'node:crypto';
import { readMarkdown, frontMatter, PAGE_FILE } from './doc-source-markdown.mjs';
import { figmaFileKeyOf, figmaMainKeyOf } from './figma-link.mjs';
import { OUT_DIR } from './names.mjs';

export const ID = 'figma-guidelines';
// Its pages are the team's own written guidance, so they count as the intent layer wherever they live: said with where.
export const LABEL = 'the intent layer in Figma';
export const DEFAULT_OUT = 'figma-guidelines.snapshot.json';
// Raise it with every change to what is read.
export const READER = 2;   // 2: the tables of words kept as tables (wordLists)
// Where the agent saves each answer, as it came.
export const CAPTURE_DIR = `${OUT_DIR}/figma-capture`;
// The most names one read of the files may ask for (the MCP tool's own limit).
export const PER_READ = 20;

const KEY = /^[0-9a-zA-Z]{22,128}$/;
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

// ── Config ──────────────────────────────────────────────────────────────────────────────────────────────────────────
// → { fileKey, url, out } | null. A branch's link reads its main file: the guidelines are the library's.
export function figmaGuidelinesConfig(cfg) {
  const raw = cfg?.figmaGuidelines;
  if (!raw) return null;
  const o = typeof raw === 'object' ? raw : { file: raw };
  const given = o.file === true || o.file == null ? cfg?.figmaFileKey : o.file;
  const key = figmaMainKeyOf(given) ?? figmaFileKeyOf(given);
  if (!key || !KEY.test(key)) return null;
  return { fileKey: key, url: `https://www.figma.com/design/${key}`, out: o.out || DEFAULT_OUT };
}

// ── What the agent does ─────────────────────────────────────────────────────────────────────────────────────────────
// The steps, said once, for the NEXT line and the guide. The words "library guidelines" are what a terminal knows the
// step by (terminal-session.mjs): only an agent with Figma's MCP server takes it.
export function agentSteps(fileKey, cmd = 'rms-design-system-engine') {
  return `with the Figma MCP server's library guidelines tools, read the guideline files of the library (fileKey ${fileKey}): list_library_guidelines, then get_library_guidelines with every name it lists, at most ${PER_READ} names a call; do both with version "published", and again with version "latest" when the answer says hasUnpublishedChanges. Save each answer exactly as it came, one file each, as ${CAPTURE_DIR}/figma-guidelines-<version>-<n>.json, then run ${cmd} --figma-guidelines <every file saved>`;
}

// ── Reading the answers ─────────────────────────────────────────────────────────────────────────────────────────────
// One answer as saved: the tool's JSON, or the MCP result around it ({ content: [{ type: 'text', text }] }).
export function answerOf(raw) {
  let x = raw;
  if (typeof x === 'string') { try { x = JSON.parse(x); } catch { return null; } }
  if (Array.isArray(x?.content)) {
    const text = x.content.filter((c) => c?.type === 'text').map((c) => c.text).join('');
    try { x = JSON.parse(text); } catch { return null; }
  }
  return x && typeof x === 'object' && Array.isArray(x.files) ? x : null;
}

// The answers, put together. → { pages: Map(name → text), version, hasUnpublishedChanges, versionToken,
//   unpublished: { changed, added, removed } | null, missing: [name], unread: [why] }
// pages: the published text when it was read, else the latest (the library said nothing is unpublished, or the
// published text was not read: then which files differ is not known).
export function readAnswers(answers) {
  const got = { published: new Map(), latest: new Map() };
  const listed = { published: new Set(), latest: new Set() };
  const unread = [];
  let hasUnpublishedChanges = false, versionToken = null;
  for (const raw of answers) {
    const a = answerOf(raw);
    if (!a) { unread.push('an answer that is not one of the library guidelines tools\''); continue; }
    const v = a.version === 'latest' ? 'latest' : 'published';
    if (v === 'latest') { hasUnpublishedChanges ||= a.hasUnpublishedChanges === true; versionToken = a.versionToken ?? versionToken; }
    for (const f of a.files) {
      if (!f?.name) continue;
      if (typeof f.content === 'string') got[v].set(String(f.name), f.content);
      else listed[v].add(String(f.name));
    }
    for (const n of a.notReturned ?? []) unread.push(`${typeof n === 'string' ? n : n?.name ?? '?'}${n?.reason ? ` (${n.reason})` : ''}`);
  }
  const version = got.published.size || !got.latest.size ? 'published' : 'latest';
  const pages = got[version];
  const missing = [...listed[version]].filter((n) => !pages.has(n)).sort();
  let unpublished = null;
  if (got.published.size && got.latest.size) {
    const changed = [], added = [], removed = [];
    for (const [n, t] of got.latest) { if (!got.published.has(n)) added.push(n); else if (got.published.get(n) !== t) changed.push(n); }
    for (const n of got.published.keys()) if (!got.latest.has(n)) removed.push(n);
    // A file the latest list names that was not read again is not known to be removed.
    unpublished = { changed: changed.sort(), added: added.sort(), removed: removed.filter((n) => !listed.latest.has(n)).sort() };
    hasUnpublishedChanges ||= changed.length + added.length + unpublished.removed.length > 0;
  }
  return { pages, version, hasUnpublishedChanges, versionToken, unpublished, missing, unread };
}

// ── Each file to what it covers ─────────────────────────────────────────────────────────────────────────────────────
const SUFFIX = /[\s_-]*(guidelines?|guidance|usage|rules?|guide|docs?|documentation|spec|notes?)$/i;
const FOUNDATION = /^(colou?rs?|palette|typography|type|fonts?|text styles?|spacing|space|sizes?|sizing|elevation|shadows?|motion|animation|icons?|iconography|layout|grids?|radius|radii|corners?|borders?|tokens?|themes?|theming|breakpoints?|foundations?)$/i;
// A file's own title: its front matter's, else its # heading.
const titleOf = (text) => { const { data, body } = frontMatter(text); return data.title ?? data.name ?? /^#\s+(.+?)\s*#*\s*$/m.exec(body)?.[1] ?? null; };

// → the path the Markdown reader reads the file at: components/<Component>.md, foundations/<stem>.md or <stem>.md.
// components: the system's component names.
export function placeOf(name, text, components = []) {
  const file = posix.basename(String(name)).replace(PAGE_FILE, '').replace(/\.txt$/i, '');
  const byNorm = new Map(components.map((c) => [norm(c), c]));
  // A custom element's name carries the system's prefix (acme-button, HbButton) that Figma leaves off: the rest of
  // the name matches too, when one component alone has it.
  const byRest = new Map();
  for (const c of components) {
    const rest = /^[a-z][a-z0-9]*-(.+)$/.exec(c)?.[1] ?? /^[A-Z][a-z]{1,2}([A-Z][a-z].*)$/.exec(c)?.[1];
    if (rest) byRest.set(norm(rest), byRest.has(norm(rest)) ? null : c);
  }
  for (const cand of [file, titleOf(text)].filter(Boolean)) {
    const bare = String(cand).replace(/[`*]/g, '').trim().replace(SUFFIX, '');
    const hit = byNorm.get(norm(bare)) ?? byNorm.get(norm(cand)) ?? byRest.get(norm(bare)) ?? byRest.get(norm(cand));
    if (hit) return { path: `components/${hit}.md`, component: hit };
    if (FOUNDATION.test(bare.trim())) return { path: `foundations/${file}.md`, component: null };
  }
  const dir = posix.dirname(String(name)) === '.' ? '' : `${posix.dirname(String(name))}/`;
  return { path: `${dir}${file}.md`, component: null };
}

// A second file for a page already placed: its own # title becomes a section of the page.
const asSection = (text) => frontMatter(text).body.replace(/^#\s+(.+)$/m, '## $1');

// The snapshot from what readAnswers gave. components: the system's names; now: when it was read.
export function figmaGuidelinesSnapshot(read, { components = [], fileKey, url, now = new Date().toISOString() } = {}) {
  const texts = new Map(), fromFile = new Map();
  for (const [name, text] of [...read.pages].sort(([a], [b]) => a.localeCompare(b))) {
    const { path } = placeOf(name, text, components);
    if (texts.has(path)) { texts.set(path, `${texts.get(path)}\n\n${asSection(text)}`); fromFile.get(path).push(name); }
    else { texts.set(path, String(text)); fromFile.set(path, [name]); }
  }
  const { system, entities } = readMarkdown(texts);
  const un = read.unpublished;
  const state = (n) => (un?.changed.includes(n) ? 'changed' : un?.added.includes(n) ? 'added' : null);
  for (const e of entities) {
    // Each page is known by the file's own name in Figma, as the person sees it there.
    const names = fromFile.get(e.file) ?? [];
    if (names.length) {
      const heads = e.headings?.[e.file];
      e.file = names[0];
      if (names.length > 1) e.files = names;
      if (heads) e.headings = { [names[0]]: heads };
    }
    e.url = url;
    const pending = names.map((n) => [n, state(n)]).filter(([, s]) => s);
    if (pending.length) e.unpublished = Object.fromEntries(pending);
  }
  const sha = createHash('sha1').update([...read.pages].sort(([a], [b]) => a.localeCompare(b)).map(([n, t]) => `${n}\n${t}`).join('\n---\n')).digest('hex').slice(0, 12);
  return {
    _source: {
      id: ID, label: LABEL, host: 'figma', url, fileKey, version: read.version, versionToken: read.versionToken ?? null,
      hasUnpublishedChanges: read.hasUnpublishedChanges, ...(un ? { unpublished: un } : {}), ...(read.missing.length ? { missing: read.missing } : {}),
      sha, fetchedAt: now, files: [...read.pages.keys()].sort(),
    },
    _reader: READER,
    system: system ? { ...system, format: 'markdown' } : null,
    boilerplate: 0,
    entities,
    layerFiles: [...read.pages.keys()].sort(),
  };
}

// ── The snapshot in the project ─────────────────────────────────────────────────────────────────────────────────────
export function snapshotPath(ROOT, cfg) { const c = figmaGuidelinesConfig(cfg); return c ? resolve(ROOT, c.out) : null; }
export function readSnapshot(ROOT, cfg) {
  const p = snapshotPath(ROOT, cfg);
  if (!p || !existsSync(p)) return null;
  try { const s = JSON.parse(readFileSync(p, 'utf8')); return Array.isArray(s?.entities) ? s : null; } catch { return null; }
}

// The answers saved by the agent, made into the snapshot. files: the answers' paths. components: the system's names.
// → { ok, out, snapshot, read } | { error }
export function importAnswers(ROOT, cfg, files, { components = [], now } = {}) {
  const c = figmaGuidelinesConfig(cfg);
  if (!c) return { error: 'no Figma library is set for its guideline files: figmaGuidelines in ds-config.json (true for the system\'s own Figma file, or a link to the library\'s)' };
  const answers = [], unreadable = [];
  for (const f of files) { try { answers.push(readFileSync(resolve(ROOT, f), 'utf8')); } catch { unreadable.push(f); } }
  const read = readAnswers(answers);
  if (unreadable.length) read.unread.push(...unreadable.map((f) => `${f} (not found)`));
  if (!read.pages.size) return { error: read.unread.length ? `nothing in these answers holds a guideline file's text: ${read.unread.join(', ')}` : 'no answer holds a guideline file\'s text (get_library_guidelines gives it, not list_library_guidelines)', read };
  const snapshot = figmaGuidelinesSnapshot(read, { components, fileKey: c.fileKey, url: c.url, now });
  const out = resolve(ROOT, c.out);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(snapshot, null, 2) + '\n');
  return { ok: true, out: c.out, snapshot, read };
}

// What the import says: the pages, what is not published yet, what was not read.
export function importLines(r) {
  const s = r.snapshot._source, n = r.snapshot.entities.length;
  const comps = r.snapshot.entities.filter((e) => e.layer === 'components').length;
  const lines = [`✅ Read ${s.files.length} guideline file${s.files.length === 1 ? '' : 's'} of the Figma library (${s.version}) → ${r.out}: ${n} page${n === 1 ? '' : 's'}, ${comps} of them a component's.`];
  const un = s.unpublished;
  if (un && un.changed.length + un.added.length + un.removed.length) {
    const parts = [un.changed.length && `changed: ${un.changed.join(', ')}`, un.added.length && `new: ${un.added.join(', ')}`, un.removed.length && `removed: ${un.removed.join(', ')}`].filter(Boolean);
    lines.push(`   Not published yet in Figma (${parts.join(' · ')}). The published text is what the agents get until the library is published.`);
  } else if (s.hasUnpublishedChanges) lines.push('   The library has changes not published yet, and its published text was not read, so which files differ is not known: read both versions to say.');
  if (s.missing?.length) lines.push(`   Listed but not read: ${s.missing.join(', ')}. Read them with get_library_guidelines and run this again with every answer.`);
  if (r.read.unread.length) lines.push(`   Not read: ${r.read.unread.join(', ')}.`);
  return lines;
}

// ── The adapter, as intent-layer.mjs's SOURCES take it ──────────────────────────────────────────────────────────────
// Nothing to fetch from here: the agent reads the files. A sync says how old the snapshot is and how to read it again.
function syncFigmaGuidelines(ROOT, cfg) {
  const c = figmaGuidelinesConfig(cfg);
  const snap = readSnapshot(ROOT, cfg);
  if (!snap) return { kept: false, out: c?.out ?? DEFAULT_OUT, note: 'not read yet: its files are read through an agent with Figma\'s MCP server (rms-design-system-engine --figma-guidelines)', source: { url: c?.url } };
  return { kept: true, out: c.out, source: snap._source, entities: snap.entities.length };
}
function describeSync(r) {
  if (r?.error) return `🧭 Figma library guidelines: ${r.error}`;
  if (!r?.kept) return `🧭 Figma library guidelines: ${r?.note ?? 'not read yet'}`;
  const s = r.source ?? {};
  const pending = s.unpublished ? s.unpublished.changed.length + s.unpublished.added.length + s.unpublished.removed.length : 0;
  return `🧭 Figma library guidelines: ${r.entities} page${r.entities === 1 ? '' : 's'}, read ${String(s.fetchedAt ?? '').slice(0, 10)} → ${r.out}${pending ? ` · ${pending} file${pending === 1 ? '' : 's'} not published yet` : s.hasUnpublishedChanges ? ' · changes not published yet' : ''} (read again: rms-design-system-engine --figma-guidelines)`;
}

export const source = {
  id: ID, label: LABEL, configKey: 'figmaGuidelines',
  configured: (cfg) => !!figmaGuidelinesConfig(cfg),
  read: readSnapshot,
  sync: (ROOT, cfg) => syncFigmaGuidelines(ROOT, cfg),
  describe: (r) => describeSync(r),
};

