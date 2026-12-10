// intent-changes.mjs - the changes the Intent layer review asks for, made in the layer's own files and offered to the
// team as one merge request: never written to its branch directly.
//
// What it changes, page by page (useReport and the content check, intent-truth.mjs):
//   - the lines written on every page alike are taken out (mechanical);
//   - a sentence the system contradicts (a name it does not have, a value a prop does not take) is written again
//     with only what the system has, as a draft; one nothing in the system can say is left for a person;
//   - a component page that does not say what it is for, or when (not) to use it, and two pages that say the same,
//     get lines drafted for what is missing.
// A drafted line starts with **Draft:** (doc-source-dsds.mjs → DRAFT): it reaches no agent until a person removes the
// marker, and the control center lists it under Review. Every drafted line passes the content check before it is written.
//
// Where a change is written: the page's own source when it is generated from one (a Markdown spec whose metadata
// names the page's code file, or whose title is its name) and the page itself too, so both say the same until the
// layer is generated again; else the page's DSDS file. A spec several pages are written from (a family's) takes a
// change that is true of all of them (a line taken out), never one drafted for one page: that page needs its own spec
// first, and is said.
//
// Drafts are written by Claude Code (the claude command, headless), told only what the system has; with no claude
// command, or --no-drafts, only the mechanical changes are made.

import { gunzipSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { OUT_DIR } from './names.mjs';
import { partLines } from './component-parts.mjs';
import { intentLayerConfig, DRAFT } from './doc-source-dsds.mjs';
import { STATE_FILE, parseGitlabProject, tokenFrom, writeTokenFrom, hostEnvFrom, plainGet, plainSend, untar, projectApi } from './gitlab-source.mjs';
export { writeTokenFrom };
import { tokenAllowedFor } from './gitlab-fetch.mjs';
import { layerWriter, TOOLS, toolRefusal } from './doc-host.mjs';
import { linesOf, checkPage } from './intent-truth.mjs';
import { exampleText } from './intent-examples.mjs';
import { listFields } from './prop-shapes.mjs';
import { figmaOnlyNamed, FIGMA_ONLY_RULE, saidAgain } from './draft-sources.mjs';
import { onPath } from './project-bin.mjs';

export const CHANGES_DIR = `${OUT_DIR}/intent-changes`;
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
// A line the engine drafts never holds a ";" (the owner's rule for the control center's own words, 12 November 2026): two
// sentences are two sentences. A drafter's "Passing a plain value; pass the object" becomes "Passing a plain value. Pass
// the object".
export const noSemicolon = (t) => String(t ?? '').replace(/\s*;\s*(\S)/g, (m, c) => '. ' + c.toUpperCase());
const MARK = '**Draft:** ';

// ── The layer, where it lives ───────────────────────────────────────────────────────────────────────────────────────
// → { p, base, ref, get(path), send(method, path, body) }, or { error }. A layer on GitHub or in a folder of the project
// gets its own access (doc-host.mjs → layerWriter: files, commit, request), which the functions below hand over to.
export function layerAccess(ROOT, cfg, { env = process.env, fetchImpl, sendImpl } = {}) {
  const c = intentLayerConfig(cfg);
  if (!c) return { error: 'ds-config.json names no intent layer (intentLayer)' };
  if (c.host !== 'gitlab') return layerWriter(ROOT, c, { env, ...(fetchImpl ? { fetchImpl } : {}), ...(sendImpl ? { sendImpl } : {}) });
  const e = { ...env };
  const folders = [ROOT, ...(existsSync(join(ROOT, STATE_FILE)) ? [dirname(resolve(ROOT))] : [])];
  e.GITLAB_HOST = hostEnvFrom(e, folders);
  let host = ''; try { host = new URL(c.url).host; } catch { /* not a link */ }
  const p = parseGitlabProject(c.url, e) ?? (host ? parseGitlabProject(c.url, { ...e, GITLAB_HOST: [e.GITLAB_HOST, host].filter(Boolean).join(',') }) : null);
  if (!p) return { error: `${c.url} is not a GitLab project link` };
  const token = tokenFrom(e, folders);
  const headers = token && tokenAllowedFor(p.host, e) ? { 'PRIVATE-TOKEN': token } : {};
  // What writes (the merge request) takes GITLAB_WRITE_TOKEN when there is one: a token that may write only where it is
  // meant to (a project's or a group's own token), while GITLAB_TOKEN keeps reading everything the engine reads.
  const write = writeTokenFrom(e, folders);
  const writeHeaders = write && tokenAllowedFor(p.host, e) ? { 'PRIVATE-TOKEN': write } : headers;
  // The layer by its id, found from the link even when it moved or names the project (gitlab-source.mjs).
  let ready = null;
  const base = () => (ready ??= projectApi(p.origin, p.path, (u) => plainGet(u, { headers: headers['PRIVATE-TOKEN'] ? headers : writeHeaders })).then((x) => x.base));
  return {
    p, hasToken: !!headers['PRIVATE-TOKEN'], writesWith: writeHeaders === headers ? 'GITLAB_TOKEN' : 'GITLAB_WRITE_TOKEN',
    // A read refused with GITLAB_TOKEN (revoked, expired) is asked again with the write token, which reads its project.
    get: async (path) => { const b = await base(); const r = await plainGet(b + path, { headers }); return (r.status === 401 || r.status === 403) && writeHeaders !== headers ? plainGet(b + path, { headers: writeHeaders }) : r; },
    send: async (method, path, body) => plainSend((await base()) + path, { method, headers: writeHeaders, body }),
  };
}

// Every text file of the layer at a commit. → Map(path → text)
export async function layerFiles(access, sha) {
  if (access.files) return access.files(sha);
  const r = await access.get(`/repository/archive.tar.gz?sha=${encodeURIComponent(sha)}`);
  if (!r.ok) throw new Error(`GitLab answered ${r.status} for the layer's files`);
  const out = new Map();
  for (const f of untar(gunzipSync(Buffer.from(await r.arrayBuffer())))) if (/\.(md|json|mjs|js|ya?ml|txt)$/i.test(f.path)) out.set(f.path, f.data.toString('utf8'));
  return out;
}

// ── Where a page is written ─────────────────────────────────────────────────────────────────────────────────────────
// The Markdown specs, by the code file their metadata names (a file, or a family's folder) and by their title.
// codes: the code files of the layer's pages, when known: a folder's spec that only one of them falls under is that
// page's own, not shared.
export function specIndex(files, { codes = [] } = {}) {
  const byCode = new Map(), byFolder = [], byTitle = new Map();
  for (const [f, t] of files) {
    if (!/\.md$/i.test(f)) continue;
    const src = /^\s*[-*]\s*Source:\s*`([^`]+)`/mi.exec(t)?.[1]?.replace(/^\.?\//, '');
    const h1 = /^#\s+(.+)$/m.exec(t)?.[1]?.trim();
    // A component's own spec wins over a pattern's that names the same code as its source; a pattern never owns a
    // component's code (its drafts would land in the pattern, and leave the component's page when it is generated again).
    if (src && /\.\w+$/.test(src)) { if (/(^|\/)patterns\//.test(f)) continue; if (!byCode.has(src) || (/\/components\//.test(f) && !/\/components\//.test(byCode.get(src)))) byCode.set(src, f); }
    else if (src) byFolder.push([src.replace(/\/?$/, '/'), f]);
    if (h1 && !byTitle.has(norm(h1))) byTitle.set(norm(h1), f);
  }
  return { byCode, byFolder, byTitle, files: new Set(files.keys()), codes: codes.map((c) => String(c ?? '').replace(/^\.?\//, '')).filter(Boolean) };
}
// → { spec, shared } (shared: a family's spec, written into several pages), or null. A Markdown page (a layer written as
// Markdown) is its own spec.
export function specOf(e, idx) {
  if (/\.(md|mdx|markdown)$/i.test(String(e.file ?? '')) && idx.files?.has(e.file)) return { spec: e.file, shared: false };
  const code = String(e.code ?? '').replace(/^\.?\//, '');
  if (code && idx.byCode.has(code)) return { spec: idx.byCode.get(code), shared: false };
  if (idx.byTitle.has(norm(e.name))) return { spec: idx.byTitle.get(norm(e.name)), shared: false };
  const fam = code && idx.byFolder.filter(([d]) => code.startsWith(d)).sort((a, b) => b[0].length - a[0].length)[0];
  return fam ? { spec: fam[1], shared: (idx.codes ?? []).filter((c) => c.startsWith(fam[0])).length !== 1 } : null;
}

// ── Editing a Markdown spec ─────────────────────────────────────────────────────────────────────────────────────────
// The written sections first, in the order a spec keeps them (Purpose to Limitations), then the reference ones (its role,
// do and don't, an example): a spec checked for its section order takes a new one in its place.
const ORDER = ['purpose', 'when to use', 'when not to use', 'rules', 'common mistakes', 'limitations', 'role', 'do and don\'t', 'example', 'examples', 'properties', 'data', 'events', 'slots', 'parts', 'decisions'];   // Decisions last: the team's record, apart from what it documents
// The role of the element a component's code renders, as a screen reader names it (none for an element with no role).
// An example of a component in use: its tag, and each prop that takes named values with the first of them (up to three),
// so every name and value in it is one the code takes.
// Each component's first use in the product's own code, as the last prototype check read it (page-check.mjs keeps it in
// OUT_DIR/prototypes/page-system.json): an example that is the code itself, its product's own attributes (data-*,
// class) left out. Sets facts.components[name].realUse.
export function withRealUses(ROOT, facts) {
  let cache;
  try { cache = JSON.parse(readFileSync(join(ROOT, OUT_DIR, 'prototypes', 'page-system.json'), 'utf8')); } catch { return facts; }
  const key = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
  const byKey = new Map(Object.keys(facts.components ?? {}).map((n) => [key(n), n]));
  for (const [name, u] of Object.entries(cache.firstUse ?? {})) {
    const n = [name, ...(cache.components?.[name]?.aliases ?? [])].map((a) => byKey.get(key(a))).find(Boolean);
    const code = String(u?.code ?? '').replace(/\s+(?:data-[\w-]+|class|className)=(?:"[^"]*"|'[^']*')/g, '').replace(/\s+/g, ' ').trim();
    // A tag that holds children is shown open and closed, its children left out.
    const tag = /^<([\w.:-]+)/.exec(code)?.[1];
    const whole = /\/>$/.test(code) || !tag ? code : `${code} … </${tag}>`;
    if (n && code && whole.length <= 320 && !code.includes('`')) facts.components[n].realUse = whole;
  }
  return facts;
}
// The section the engine keeps as the code is: Data, what each list or object holds. Events, props and slots are the
// generator's own definitions (from the code), never written twice.
const OWNED = ['Data'];
// As a rule its reader gives it: led by the section's title ("Data: …").
const OWNED_RULE = /^(Data):\s*([\s\S]*)$/;
// A page's lines of the engine's own section, one by one, without their bullet or the title they are led by.
// → [{ where, text }]
export function ownedLines(e) {
  const out = [];
  for (const l of linesOf(e)) {
    const m = OWNED_RULE.exec(l.text);
    const texts = OWNED.includes(l.where) ? String(l.text).split('\n') : m ? [m[2]] : [];
    for (const t of texts.map((x) => x.replace(/^\s*[-*]\s+/, '').trim()).filter(Boolean)) out.push({ where: OWNED.includes(l.where) ? l.where : m[1], text: t });
  }
  return out;
}
// Their lines for a component, from its code facts (codeFactsFor), leaving out what the rest of its page already names
// (said: the words of its other lines). → [{ where, text }]
export function factLines(k, said = new Set()) {
  const unsaid = (x) => !said.has(String(x).toLowerCase());
  const out = [];
  for (const p of Object.keys(k.data ?? {}).filter((p) => (k.data[p] ?? []).some(unsaid))) out.push({ where: 'Data', text: `\`${p}\` holds ${k.listy?.[p] ? 'a list of items, each with' : 'an object with'} ${k.data[p].map((f) => `\`${f}\``).join(', ')}.` });
  return out;
}

// What the code says of each component, from the system the last prototype check read (page-check.mjs keeps it in
// OUT_DIR/prototypes/page-system.json), and what the stress tests found (stress.json): by its code file →
// { events, payloads, slots, props (no comment explains them), propFacts, data: { prop: fields }, listy, ownless, shared,
// confusedWith (the other component, by the name the facts know it) }
export function codeFactsFor(ROOT, facts) {
  const out = new Map();
  let cache = null, stress = null;
  try { cache = JSON.parse(readFileSync(join(ROOT, OUT_DIR, 'prototypes', 'page-system.json'), 'utf8')); } catch { return out; }
  try { stress = JSON.parse(readFileSync(join(ROOT, OUT_DIR, 'prototypes', 'stress.json'), 'utf8')); } catch { /* no stress test yet */ }
  const key = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
  const factName = new Map(Object.keys(facts.components ?? {}).map((n) => [key(n), n]));
  const asFact = (n) => [n, ...(cache.components?.[n]?.aliases ?? [])].map((a) => factName.get(key(a))).find(Boolean) ?? null;
  const ownless = new Set(stress?.scenarios?.ownless ?? []);
  const sharedOf = (n) => (stress?.scenarios?.shared ?? []).filter((x) => x.components.includes(n)).map((x) => x.text);
  for (const [n, c] of Object.entries(cache.components ?? {})) {
    if (!c?.file) continue;
    const props = Object.entries(c.props ?? {});
    // What each list or object holds: the fields its comment names, and those the product's own code gives it.
    const { listy, data } = listFields(n, c, cache.uses);
    const confused = stress?.scenarios?.confusions?.[n]?.map((x) => x.chose).filter(Boolean) ?? [];
    out.set(String(c.file).replace(/^\.?\//, ''), {
      name: n, events: c.events ?? [], payloads: c.eventPayloads ?? {}, slots: c.slots?.named ?? [],
      props: props.filter(([, d]) => !d.description && !listy[d]).map(([p]) => p).filter((p) => !(p in listy)),
      propFacts: Object.fromEntries(props.map(([p, d]) => [p, { type: d.type ?? null, default: d.default ?? null, options: d.options ?? null }])),
      data, listy, ownless: ownless.has(n), shared: sharedOf(n),
      confusedWith: confused.length ? asFact(confused.sort((a, b) => confused.filter((x) => x === b).length - confused.filter((x) => x === a).length)[0]) : null,
    });
  }
  return out;
}
export function exampleOf(b) {
  // A use in the product's own code is the surest example there is: it is the code.
  if (b.realUse) return '`' + b.realUse + '`';
  // Only the code's own props (a name only Figma uses is not one the component takes).
  const set = Object.entries(b.props ?? {}).filter(([p, v]) => (!b.codeProps || b.codeProps.includes(p)) && Array.isArray(v) && v.length && v.every((x) => typeof x === 'string' && !/^(true|false)$/.test(x))).slice(0, 3);
  return '`<' + b.tag + set.map(([p, v]) => ` ${p}="${v[0]}"`).join('') + ' />`';
}
// The roles a drafted one may be: the ARIA roles a component takes as a whole (a drafter's other answer is not kept).
const ROLES = new Set(['button', 'link', 'checkbox', 'radio', 'radiogroup', 'switch', 'tab', 'tablist', 'tabpanel', 'menu', 'menubar', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'listbox', 'option', 'combobox', 'textbox', 'searchbox', 'spinbutton', 'slider', 'progressbar', 'meter', 'dialog', 'alertdialog', 'alert', 'status', 'log', 'tooltip', 'navigation', 'list', 'listitem', 'table', 'row', 'cell', 'columnheader', 'grid', 'gridcell', 'tree', 'treeitem', 'region', 'group', 'toolbar', 'separator', 'img', 'figure', 'heading', 'banner', 'contentinfo', 'complementary', 'form', 'search', 'article', 'feed', 'timer', 'none']);
const ROLE_OF = { button: 'button', a: 'link', nav: 'navigation', ul: 'list', ol: 'list', table: 'table', dialog: 'dialog', select: 'combobox', textarea: 'textbox', form: 'form', header: 'banner', footer: 'contentinfo', aside: 'complementary', progress: 'progressbar' };
const headKey = (h) => h.replace(/^#+\s*/, '').replace(/^\d+(\.\d+)*[.)]?\s+/, '').trim().toLowerCase();
// Take a line out (a list item or a paragraph line equal to it); a heading left with nothing under it goes too.
// A line as the reader gives it: a line of a component page's own titled section comes led by that title ("Data: …" for
// a line under Data, doc-source-dsds.mjs), while its file holds it without. → [title, the line as written] or null
const ledOf = (line) => { const m = /^([^:`*\n]{1,60}):\s+(\S[\s\S]*)$/.exec(flat(line)); return m ? [m[1].trim().toLowerCase(), flat(m[2])] : null; };
// The text a line has where it is written (under a heading, in a titled block): as it is, or without the title it is led by.
const isLine = (written, want, under) => { const t = flat(written); if (t === flat(want)) return true; const led = ledOf(want); return !!led && led[0] === String(under ?? '').toLowerCase() && t === led[1]; };
const unled = (next, under) => { const led = ledOf(next); return led && led[0] === String(under ?? '').toLowerCase() ? led[1] : next; };
// Each line of a Markdown spec with the heading it sits under. → [{ l, under }]
const underOf = (lines) => { let h = ''; return lines.map((l) => { if (/^#{2,6}\s/.test(l)) h = headKey(l); return { l, under: h }; }); };
export function mdRemove(text, line) {
  const lines = text.split('\n');
  const keep = underOf(lines).filter(({ l, under }) => /^#{1,6}\s/.test(l) || !isLine(l.replace(/^\s*[-*]\s+/, ''), line, under)).map((x) => x.l);
  if (keep.length === lines.length) return text;
  return dropEmptyHeadings(keep).join('\n');
}
function dropEmptyHeadings(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (/^##\s/.test(lines[i])) {
      let j = i + 1; while (j < lines.length && !lines[j].trim()) j++;
      if (j >= lines.length || /^#{1,2}\s/.test(lines[j])) { i = j - 1; while (out.length && !out.at(-1).trim() && out.length > 1 && !out.at(-2).trim()) out.pop(); continue; }
    }
    out.push(lines[i]);
  }
  return out;
}
// Write a line again (the list item or line that holds it): its new text, marked a draft.
export function mdReplace(text, line, next) {
  let done = false;
  const out = underOf(text.split('\n')).map(({ l, under }) => {
    const m = /^(\s*[-*]\s+)?(.*)$/.exec(l);
    if (!done && !/^#{1,6}\s/.test(l) && isLine(m[2], line, under)) { done = true; return (m[1] ?? '') + MARK + (flat(m[2]) === flat(line) ? next : unled(next, under)); }
    return l;
  });
  return done ? out.join('\n') : text;
}
// Add a drafted line under its heading (made where it belongs in the spec's order when it is not there).
// sure: a line taken from the code or Figma as it is (a role, an example from its own props): written as the team's,
// with no Draft marker, since nothing in it was judged.
export function mdAdd(text, where, line, { sure = false } = {}) {
  const lines = text.split('\n');
  const key = where.toLowerCase(), mark = sure ? '' : MARK;
  const bullet = key === 'purpose' ? mark + line : `- ${mark}${line}`;
  const at = lines.findIndex((l) => /^##\s/.test(l) && headKey(l) === key);
  if (at >= 0) {
    let end = at + 1; while (end < lines.length && !/^#{1,2}\s/.test(lines[end])) end++;
    let last = end - 1; while (last > at && !lines[last].trim()) last--;
    lines.splice(last + 1, 0, ...(key === 'purpose' ? ['', bullet] : [bullet]));
    return lines.join('\n');
  }
  const rank = ORDER.indexOf(key);
  const later = lines.findIndex((l, i) => i > 0 && /^##\s/.test(l) && (ORDER.indexOf(headKey(l)) > rank || (ORDER.indexOf(headKey(l)) < 0 && headKey(l) !== 'metadata')));
  const block = [`## ${where}`, '', bullet, ''];
  if (later < 0) return text.replace(/\s*$/, '\n\n') + block.join('\n');
  lines.splice(later, 0, ...block);
  return lines.join('\n');
}

// An example drafted for a page (intent-examples.mjs): its line, marked a draft, and the code under it in a fenced block,
// at the end of the page's Example or Examples section (made, titled Examples, where the spec's order puts it).
const fenceOf = (d) => ['```' + (d.lang ?? ''), ...String(d.code).split('\n'), '```'];
export function mdAddExample(text, d) {
  const lines = text.split('\n'), block = [MARK + d.text, '', ...fenceOf(d)];
  const at = lines.findIndex((l) => /^##\s/.test(l) && /^examples?$/.test(headKey(l)));
  if (at >= 0) {
    let end = at + 1; while (end < lines.length && !/^#{1,2}\s/.test(lines[end])) end++;
    let last = end - 1; while (last > at && !lines[last].trim()) last--;
    lines.splice(last + 1, 0, '', ...block);
    return lines.join('\n');
  }
  const rank = ORDER.indexOf('examples');
  const later = lines.findIndex((l, i) => i > 0 && /^##\s/.test(l) && (ORDER.indexOf(headKey(l)) > rank || (ORDER.indexOf(headKey(l)) < 0 && headKey(l) !== 'metadata')));
  const all = ['## Examples', '', ...block];
  if (later < 0) return text.replace(/\s*$/, '\n\n') + all.join('\n') + '\n';
  lines.splice(later, 0, ...all, '');
  return lines.join('\n');
}

// ── Editing a DSDS page ─────────────────────────────────────────────────────────────────────────────────────────────
const SECTION = { 'when to use': ['when-to-use', 'should'], 'when not to use': ['when-to-use', 'should-not'], rules: ['how-to-use', 'should'], 'common mistakes': ['how-to-use', 'must-not'], limitations: ['how-to-use', 'should'] };
const indentOf = (text) => (/\n(\t+)"/.exec(text)?.[1]?.slice(0, 1)) ?? ' '.repeat((/\n( +)"/.exec(text)?.[1] ?? '  ').length);
export function jsonText(doc, before) { return JSON.stringify(doc, null, indentOf(before)) + (before.endsWith('\n') ? '\n' : ''); }
const entriesOf = (doc) => (Array.isArray(doc?.entries) ? doc.entries : [doc]);
// Take a line out of the entry: a rule equal to it (its section too when nothing is left), a line of a section's text.
// A line is matched as it is, or without the title it is led by when it sits in the section or block of that title.
export function jsonRemove(entry, line) {
  let n = 0;
  entry.sections = (entry.sections ?? []).filter((s) => {
    if (Array.isArray(s.items) && s.kind === 'guidelines') { const k = s.items.length; s.items = s.items.filter((it) => !isLine(it.statement, line, s.title)); n += k - s.items.length; return s.items.length > 0; }
    for (const f of s.freeform ?? []) if (typeof f.body === 'string') { const b = f.body.split('\n').filter((l) => !isLine(l.replace(/^\s*[-*]\s+/, ''), line, f.title)).join('\n'); if (b !== f.body) { f.body = b; n++; } }
    return true;
  });
  return n;
}
export function jsonReplace(entry, line, next) {
  const want = flat(line); let n = 0;
  const to = (was, under) => MARK + (flat(was) === want ? next : unled(next, under));
  for (const s of entry.sections ?? []) {
    for (const it of s.items ?? []) if (isLine(it.statement, line, s.title)) { it.statement = to(it.statement, s.title); n++; }
    for (const f of s.freeform ?? []) if (typeof f.body === 'string') f.body = f.body.split('\n').map((l) => { const m = /^(\s*[-*]\s+)?(.*)$/.exec(l); if (isLine(m[2], line, f.title)) { n++; return (m[1] ?? '') + to(m[2], f.title); } return l; }).join('\n');
  }
  if (flat(entry.description) === want) { entry.description = MARK + next; n++; }
  return n;
}
// How the layer's own pages hold each heading, so a line goes where the layer's generator would put it, and generating the
// pages again moves nothing: as a guidelines section, as a section of its own (its text under the same title), or as a
// block of text inside another section. The shape most pages use wins. files: Map(path → text) → { shapes, parents }
export function layoutOf(files) {
  const votes = new Map(), parents = new Set();
  const vote = (title, shape) => { const k = String(title ?? '').toLowerCase(); if (!k) return; const v = votes.get(k) ?? new Map(); v.set(shape, (v.get(shape) ?? 0) + 1); votes.set(k, v); };
  for (const [f, t] of files) {
    if (!/\.json$/i.test(f)) continue;
    let doc; try { doc = JSON.parse(t); } catch { continue; }
    for (const e of entriesOf(doc)) for (const s of e?.sections ?? []) {
      if (s.kind === 'guidelines') { vote(s.title, 'guidelines'); continue; }
      for (const b of s.freeform ?? []) {
        if (String(b.title ?? '').toLowerCase() === String(s.title ?? '').toLowerCase()) vote(b.title, 'own');
        else { vote(b.title, `in:${s.title}`); parents.add(String(s.title).toLowerCase()); }
      }
    }
  }
  const shapes = new Map([...votes].map(([k, v]) => [k, [...v].sort((a, b) => b[1] - a[1])[0][0]]));
  return { shapes, parents };
}
export function jsonAdd(entry, where, line, { sure = false, layout = null } = {}) {
  const key = where.toLowerCase(), mark = sure ? '' : MARK;
  if (key === 'purpose') { if (!flat(entry.description)) entry.description = mark + line; return; }
  const shape = layout?.shapes.get(key);
  // Never twice: a line the page has already, as a rule or a line of its text, is not added again.
  const want = flat(mark + line);
  if ((entry.sections ?? []).some((x) => (x.items ?? []).some((it) => flat(it.statement) === want) || (x.freeform ?? []).some((b) => String(b.body ?? '').split('\n').some((l) => flat(l.replace(/^\s*[-*]\s+/, '')) === want)))) return;
  if (shape && shape !== 'guidelines') {
    entry.sections ??= [];
    const host = shape === 'own' ? where : shape.slice(3);
    let s = entry.sections.find((x) => x.kind !== 'guidelines' && String(x.title ?? '').toLowerCase() === host.toLowerCase());
    if (!s) {
      s = { kind: 'section', for: 'all', title: host, freeform: [] };
      // A section of its own goes before the sections that hold the rest of the text, as the generator places it.
      const later = shape === 'own' ? entry.sections.findIndex((x) => x.kind === 'section' && layout.parents.has(String(x.title ?? '').toLowerCase())) : -1;
      entry.sections.splice(later < 0 ? entry.sections.length : later, 0, s);
    }
    s.freeform ??= [];
    let b = s.freeform.find((x) => String(x.title ?? '').toLowerCase() === key);
    if (!b) { b = { title: where, body: '' }; s.freeform.push(b); }
    b.body = (b.body ? b.body + '\n' : '') + '- ' + mark + line;
    return;
  }
  const [framing, level] = SECTION[key] ?? ['how-to-use', 'should'];
  entry.sections ??= [];
  let s = entry.sections.find((x) => x.kind === 'guidelines' && String(x.title ?? '').toLowerCase() === key);
  if (!s) {
    s = { kind: 'guidelines', for: 'all', framing, title: where, items: [] };
    const rank = ORDER.indexOf(key);
    const later = entry.sections.findIndex((x) => x.kind !== 'guidelines' || ORDER.indexOf(String(x.title ?? '').toLowerCase()) > rank);
    entry.sections.splice(later < 0 ? entry.sections.length : later, 0, s);
  }
  s.items.push({ level, statement: mark + line });
}

// The same in a DSDS page: a block of text titled Examples, where the layer's pages hold their examples (a section of its
// own, or a block inside another section, as layoutOf reads them), else a section of its own. Never twice.
export function jsonAddExample(entry, d, { layout = null } = {}) {
  const body = [MARK + d.text, '', ...fenceOf(d)].join('\n');
  const all = (entry.sections ?? []).flatMap((x) => x.freeform ?? []);
  if (all.some((b) => String(b.body ?? '').includes(String(d.code)))) return;
  const shape = layout?.shapes.get('examples') ?? layout?.shapes.get('example') ?? 'own';
  const host = shape.startsWith('in:') ? shape.slice(3) : null;
  entry.sections ??= [];
  let s = entry.sections.find((x) => x.kind === 'section' && (host ? String(x.title ?? '').toLowerCase() === host.toLowerCase() : /^examples?$/i.test(String(x.title ?? '').trim())));
  if (!s) { s = { kind: 'section', for: 'all', title: host ?? 'Examples', freeform: [] }; entry.sections.push(s); }
  s.freeform ??= [];
  const b = s.freeform.find((x) => /^examples?$/i.test(String(x.title ?? '').trim()));
  if (b) b.body = (String(b.body ?? '').trim() ? String(b.body).replace(/\s*$/, '\n\n') : '') + body;
  else s.freeform.push({ title: 'Examples', body });
}

// ── What to change ──────────────────────────────────────────────────────────────────────────────────────────────────
// report: useReport's, with the content check's findings (wrong) on each page. → [{ entity, page, remove, rewrite, need }]
//   rewrite: [{ line (as written), finding }]; need: ['purpose' | 'whenToUse' | 'whenNotToUse' | 'mistakes' | 'limitations'
//   | 'example' | 'role' | 'doDont' | 'differ']
// leftForPeople: the lines a drafter said nothing in the system can say (kept, so they are not asked about again).
// partOf: Map(page name → the code files that use it), for each page of an internal part (intent-proposals.mjs → partsOf).
// hold: the keys of the Fix proposals the team has not answered (intent-answers.mjs): their sentences wait for the answer.
// The part a waiting draft is in, by the heading it sits under.
const DRAFT_PART = { purpose: 'purpose', 'when to use': 'whenToUse', 'when not to use': 'whenNotToUse', 'common mistakes': 'mistakes', limitations: 'limitations', role: 'role', example: 'example', examples: 'example', "do and don't": 'doDont' };
// The parts a project asks the engine not to draft, by the name a page heads them with or the engine's own key
// ("role", "Do and don't", "doDont"). → Set of the plan's need keys
export function noDraftsOf(cfg) {
  const list = typeof cfg?.intentLayer === 'object' && Array.isArray(cfg.intentLayer.noDrafts) ? cfg.intentLayer.noDrafts : [];
  const keys = new Set(Object.values(DRAFT_PART));
  return new Set(list.map((x) => String(x).trim()).map((x) => DRAFT_PART[x.toLowerCase()] ?? (keys.has(x) ? x : null)).filter(Boolean));
}
export function planOf(snap, report, { leftForPeople = new Set(), code = null, partOf = new Map(), hold = new Set() } = {}) {
  const byKey = new Map(snap.entities.map((e) => [`${e.file}#${e.name}`, e]));
  const nameOfCode = (f) => snap.entities.find((x) => x.code && String(x.code).replace(/^\.?\//, '') === String(f).replace(/^\.?\//, ''))?.name ?? String(f).split('/').pop().replace(/\.\w+$/, '');
  const out = [];
  for (const page of report.pages) {
    const e = byKey.get(`${page.file}#${page.name}`); if (!e) continue;
    // An internal part's page says, for certain, that it is not used on its own and what to use: the components that use it.
    if (page.action === 'move' && partOf.get(page.name)?.length) {
      const users = [...new Set(partOf.get(page.name).map(nameOfCode))];
      const text = `Not used on its own: it is an internal part of ${users.join(' and ')}; use ${users.length > 1 ? 'one of them' : users[0]} instead.`;
      // Lines written on every page alike come out of it as out of any page.
      const remove = [...new Set(e.repeatedLines ?? [])];
      const said = linesOf(e).some((l) => /internal part of/i.test(l.text));
      if (!said || remove.length) out.push({ entity: e, page, remove, rewrite: [], need: said ? [] : [{ write: [{ where: 'When not to use', text }] }] });
      continue;
    }
    if (['delete', 'move', 'rename', 'name'].includes(page.action)) continue;   // a page to remove or name first
    const remove = [...new Set(e.repeatedLines ?? [])];
    const rewrite = [], kept = [];
    const k = page.component ? code?.(e) ?? null : null;
    // The engine's own lines (its Data section, as a section or as rules led by its title), as written.
    const owned = page.component ? ownedLines(e) : [];
    const mine = new Set(owned.flatMap((o) => [flat(o.text), flat(`${o.where}: ${o.text}`)]));
    for (const f of page.wrong ?? []) {
      if (f.kind !== 'name' && f.kind !== 'claim' || !f.line) continue;
      if (f.kind === 'name' && hold.has(`fix:${page.name}:${String(f.says).replace(/`/g, '')}`)) continue;
      // The line as written that holds the sentence: a list item, or a line of a section's text.
      const held = linesOf(e).flatMap((l) => l.text.split('\n')).map((l) => l.replace(/^\s*[-*]\s+/, '').trim()).find((l) => flat(l).includes(flat(f.line)));
      // One the engine wrote from the code is never drafted for a person: it follows the code (below), written again
      // as the code says it now. With the code not read this run, it waits for the run that reads it.
      if (held && mine.has(flat(held))) { if (!k && !kept.some((x) => x.line === held)) kept.push({ line: held, why: `"${held}" was written by the engine from the code and ${f.truth ? `the system now says otherwise (${flat(f.truth).replace(/\.$/, '')})` : 'the system now says otherwise'}; the code was not read this run (the prototype check reads it), so it is written again from the code on the next run that has read it` }); continue; }
      if (held && leftForPeople.has(flat(held))) continue;
      if (held && !rewrite.some((r) => r.line === held)) rewrite.push({ line: held, findings: [f] });
      else if (held) rewrite.find((r) => r.line === held).findings.push(f);
    }
    const need = [];
    // A part that already has a draft waiting for the team is not drafted again; every other part it lacks still is,
    // so a page with drafts to review does not keep the rest of its gaps (a role, an example) open until then.
    // A draft is known by the part it sits in, or by what it says when it leads with a part's name: a team that keeps
    // its "Role: button" draft under Rules has a role waiting, and is never offered a second one.
    const draftPart = (d) => DRAFT_PART[String(d?.where ?? '').toLowerCase()] ?? DRAFT_PART[(/^\s*(?:accessibility\s+)?([a-z' ]+?)\s*:/i.exec(String(d?.text ?? ''))?.[1] ?? '').toLowerCase()];
    const waiting = new Set((page.drafts ?? e.drafts ?? []).map(draftPart).filter(Boolean));
    if (page.component) {
      const lacks = (part, has) => !has && !waiting.has(part) && need.push(part);
      lacks('purpose', e.purpose.length);
      lacks('whenToUse', e.whenToUse.length);
      lacks('whenNotToUse', e.whenNotToUse.length);
      lacks('mistakes', e.mistakes.length);
      lacks('limitations', e.limitations.length);
      const said = linesOf(e).map((l) => `${l.where}: ${l.text}`);
      lacks('example', said.some((t) => /^examples?\b/i.test(t) || /```|`<[A-Za-z][\w-]*[\s/>]/.test(t)));
      lacks('role', said.some((t) => /(^|:\s*)role\s*[:\u2014-]|^(accessibility )?role\b/i.test(t)));
      lacks('doDont', said.some((t) => /^do'?s?\s*(and|&)\s*don'?t'?s?\b/i.test(t) || /(^|:\s*)(do|don'?t|do not)\s*:/i.test(t)));
      // Telling it apart from a twin, and a "when to use" of its own, are judged afresh only while no draft of either waits.
      const free = !waiting.has('whenToUse') && !waiting.has('whenNotToUse');
      const twin = (page.wrong ?? []).find((f) => f.kind === 'twin');
      if (twin && free) need.push({ differ: twin.other });
      // What the stress tests found: no "when to use" of its own (every line shared), or agents picking another
      // component for what its page names (drafted: telling them apart is a judgement).
      if (k?.ownless && free && !need.includes('whenToUse')) need.push('whenToUse', { ownUse: k.shared ?? [] });
      if (k?.confusedWith && !twin && free) need.push({ differ: k.confusedWith });
    }
    // What the code says for certain, kept as the code is: what each list or object holds. That section is the engine's:
    // each run writes what the page does not say yet and takes out a line the code no longer says (a field gone), with
    // nothing to review.
    // stale: those of its lines the code no longer says, taken out as the new ones go in.
    const stale = [];
    if (page.component && k) {
      const free = linesOf(e).filter((l) => !OWNED.includes(l.where) && !OWNED_RULE.test(l.text));
      const said = new Set(free.flatMap((l) => String(l.text).toLowerCase().match(/[a-z_$][\w$:-]*/g) ?? []));
      const now = factLines(k, said);
      for (const o of owned) if (!now.some((x) => x.where === o.where && flat(x.text) === flat(o.text))) { remove.push(o.text); stale.push(o.text); }
      const write = now.filter((x) => !owned.some((o) => o.where === x.where && flat(o.text) === flat(x.text)));
      if (write.length) need.push({ write });
    }
    if (remove.length || rewrite.length || need.length || kept.length) out.push({ entity: e, page, remove, rewrite, need, ...(stale.length ? { stale } : {}), ...(kept.length ? { kept } : {}) });
  }
  return out;
}

// ── Drafting ────────────────────────────────────────────────────────────────────────────────────────────────────────
// What the system says of a component, for whoever drafts: its props and the values each takes, its code file, what
// Figma says it is, and what its page says now.
export function briefOf(name, facts, e = null) {
  const c = facts.components[name] ?? {};
  return {
    component: name, file: c.file ?? null, status: c.status ?? null,
    // The tag an example writes it with (its file's name), and the element it renders: what its role starts from.
    tag: c.file ? String(c.file).split('/').pop().replace(/\.[^.]+$/, '') : null, root: c.root ?? null,
    codeProps: Object.values(c.props ?? {}).some((d) => d.from) ? Object.keys(c.props).filter((p) => c.props[p].from === 'the code') : null,
    // A property only the Figma component has: never one the code takes, so a line names it as Figma's or not at all.
    ...(Object.values(c.props ?? {}).some((d) => d.from === 'Figma') ? { figmaOnly: Object.keys(c.props).filter((p) => c.props[p].from === 'Figma') } : {}),
    props: Object.fromEntries(Object.entries(c.props ?? {}).map(([p, d]) => [p, d.options?.length ? d.options : d.type ?? 'any'])),
    page: e ? linesOf(e).map((l) => `${l.where}: ${l.text}`).slice(0, 40) : [],
    ...(c.realUse ? { realUse: c.realUse } : {}),
  };
}
const RULES = `Rules for every line you write:
- Name only components, props and values listed in the facts given, in backticks, exactly as written there. Never invent one.
- One sentence a line, plain and specific to this component; never a sentence that would be true of any component.
- Say what a person or an agent should do, not what the component is made of; no token or pixel values.
- When nothing true can be said from the facts, give null (or an empty list).
${FIGMA_ONLY_RULE}`;
// The claude command, headless, one prompt at a time. → text; throws with claude's own words when it cannot answer (not
// signed in, say). null when there is no claude command.
export function claudeRunner({ model = 'claude-sonnet-5-5', bin = 'claude', timeout = 600000 } = {}) {
  if (!onPath(bin)) return null;   // found on every system: Windows has no which
  return (prompt) => {
    const r = spawnSync(bin, ['-p', prompt, '--output-format', 'json', '--model', model, '--max-turns', '1', '--disallowedTools', 'Bash,Edit,Write,Read,Glob,Grep,WebFetch,WebSearch,Task'], { encoding: 'utf8', timeout, maxBuffer: 64e6 });
    let out = null; try { out = JSON.parse(r.stdout); } catch { /* not JSON */ }
    if (r.status !== 0 || out?.is_error) throw new Error(`claude could not answer: ${flat(out?.result ?? r.stderr ?? r.stdout).slice(0, 200)}`);
    return out?.result ?? r.stdout;
  };
}
const jsonIn = (text) => { const m = /\{[\s\S]*\}/.exec(String(text ?? '')); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } };

// What to ask for, one request per sentence to write again and one per page that lacks a part. → [{ key, kind, it, r?, ask }]
export function draftJobs(plan, facts) {
  const jobs = [];
  for (const [i, it] of plan.entries()) {
    const name = it.page.component;
    for (const [j, r] of it.rewrite.entries()) jobs.push({ key: `${i}.r${j}`, kind: 'rewrite', it, r, ask: { key: `${i}.r${j}`, task: 'rewrite', line: r.line, problems: r.findings.map((f) => f.truth), facts: name ? briefOf(name, facts) : null, layer: it.entity.layer, page: it.entity.name } });
    // An example is taken from the code, never asked; so is its role when the element its code renders has one
    // (sureParts). When it does not (a div, a span), the role is asked, and comes back a draft for the team to review.
    const root = name ? briefOf(name, facts).root : null;
    const parts = it.need.filter((n) => typeof n === 'string' && n !== 'example' && (n !== 'role' || !ROLE_OF[root]));
    const differ = it.need.find((n) => n?.differ)?.differ;
    const ownUse = it.need.find((n) => n?.ownUse)?.ownUse;
    if (name && (parts.length || differ)) jobs.push({ key: `${i}.d`, kind: 'draft', it, ask: { key: `${i}.d`, task: 'draft', need: parts, differFrom: differ ?? null, facts: briefOf(name, facts, it.entity), other: differ ? briefOf(differ, facts) : null, ...(ownUse ? { ownUse: true, shared: ownUse } : {}) } });
  }
  return jobs;
}
// The words a drafter is given for some requests: what to answer, the rules, the requests.
export function draftPrompt(asks) {
  return `You write the documentation of a design system's components, for the people and agents who build with it. Answer with one JSON object and nothing else: { "<key>": <answer> } for every key below.

For a "rewrite": the line has the problems listed. Write it again so that it says what it meant with only what the facts have: { "text": "<the line>" }. If nothing in the facts can say it, { "text": null, "why": "<one short sentence>" }.
For a "draft": write the parts listed in need, for the component in facts: { "purpose": "<one sentence: what it is for>", "whenToUse": "<line>", "whenNotToUse": "<line>", "mistakes": "<a mistake people make with it, and what to do instead>", "limitations": "<what it does not do, or only does when a prop is set>", "doDont": "Do: <…>. Don't: <…>.", "role": "<the ARIA role the component has as a whole, from what it does in facts (button, link, checkbox, tab, dialog, list…), or none when it only lays out or shows content>" } (one line each, the most useful one, never a second for the same part, never a semicolon: two thoughts are two sentences; only the parts asked; never a line the page already says). With differFrom: also say when to use this one and not the other component (facts in other), in whenToUse, and when to use the other one instead, in whenNotToUse, naming it in backticks. With ownUse: every "when to use" line it has now is shared word for word with other components (in shared): write a whenToUse line that only this one meets, never one of those.

${RULES}

${JSON.stringify(asks, null, 1)}`;
}
// Each rewrite and each missing part drafted (run: prompt → text; or answers: { key: answer } already given), and
// checked: a line the content check finds anything in is not kept.
// → plan items with { rewritten: [{ line, text|null, why }], drafted: [{ where, text }], dropped: [{ text, why }] }
// plan.answers: every answer the drafter gave, by key, so the same drafts can be sent later (--drafts-from) instead of
// asked again.
// What the code says as it is, written as the team's (sure): its role, from the element it renders; an example of it,
// from the product's own use or its own tag and props; its events and what each sends; what each list holds; its slots;
// the props no comment explains. Nothing in them is judged, so nothing to review. → plan, each item's drafted holding them
export function sureParts(plan, facts) {
  for (const it of plan) {
    it.drafted = (it.drafted ?? []).filter((d) => !d.sure && !d.example && !d.seed);
    for (const x of it.need.find((n) => n?.write)?.write ?? []) it.drafted.push({ ...x, sure: true });
    // Lines started from the component's contract for a page the engine started (pages-to-write.mjs): drafts.
    for (const x of it.need.find((n) => n?.seed)?.seed ?? []) it.drafted.push({ ...x, seed: true });
    const name = it.page.component, b = name ? briefOf(name, facts) : null;
    if (!b) { if (it.need.includes('example') && it.example) it.drafted.push({ where: 'Examples', text: exampleText(it.example), code: it.example.code, lang: it.example.lang, example: true }); continue; }
    // Written "Role: button", not "button": a reader that keeps a section's lines as rules, and not its title, still says what it is.
    if (it.need.includes('role') && ROLE_OF[b.root]) it.drafted.push({ where: 'Role', text: `Role: ${ROLE_OF[b.root]}`, sure: true });
    // The way the products use it most (intent-examples.mjs), when it was found: a draft, the code under its line. Else
    // one from its own use or its own tag and props, as the code is.
    if (it.need.includes('example') && it.example) it.drafted.push({ where: 'Examples', text: exampleText(it.example), code: it.example.code, lang: it.example.lang, example: true });
    else if (it.need.includes('example') && b.tag) it.drafted.push({ where: 'Example', text: exampleOf(b), sure: true });
  }
  return plan;
}
export function draftPlan(plan, facts, run, { batch = 12, answers = null } = {}) {
  const jobs = draftJobs(plan, facts);
  plan.answers = {};
  for (const it of plan) Object.assign(it, { rewritten: [], drafted: [], dropped: [] });
  sureParts(plan, facts);
  for (let k = 0; k < jobs.length; k += batch) {
    const part = jobs.slice(k, k + batch);
    const answer = answers ?? jsonIn(run(draftPrompt(part.map((j) => j.ask)))) ?? {};
    for (const j of part) if (answer[j.key] !== undefined) plan.answers[j.key] = answer[j.key];
    for (const j of part) {
      const a = answer[j.key]; const name = j.it.page.component;
      // A line that names a property only Figma has as though the code took it is not kept either.
      const ok = (text) => !checkPage({ kind: 'component', layer: j.it.entity.layer, name: j.it.entity.name, file: j.it.entity.file, purpose: [], whenToUse: [text], whenNotToUse: [], mistakes: [], limitations: [], rules: [], sections: [] }, facts, { component: name, strict: true }).some((f) => f.kind === 'name' || f.kind === 'claim')
        && !(name && figmaOnlyNamed(text, facts, name).length);
      if (j.kind === 'rewrite') {
        const text = typeof a?.text === 'string' ? noSemicolon(flat(a.text)) : null;
        if (text && ok(text)) j.it.rewritten.push({ line: j.r.line, text });
        else if (!text && a?.why) j.it.rewritten.push({ line: j.r.line, text: null, why: flat(a.why) });
        else j.it.dropped.push({ text: text ?? j.r.line, why: text ? 'the rewrite still names what the system does not have' : 'no answer' });
        continue;
      }
      // A drafted role: only one of the ARIA roles, written as a sure one is ("Role: button"), but as a draft.
      if (j.ask.need.includes('role') && typeof a?.role === 'string') {
        const role = a.role.trim().toLowerCase().replace(/^role:\s*/, '');
        if (ROLES.has(role)) j.it.drafted.push({ where: 'Role', text: `Role: ${role}` });
        else j.it.dropped.push({ text: `Role: ${a.role}`, why: 'it is not one of the ARIA roles' });
      }
      for (const [k, where] of [['purpose', 'Purpose'], ['whenToUse', 'When to use'], ['whenNotToUse', 'When not to use'], ['mistakes', 'Common mistakes'], ['limitations', 'Limitations'], ['doDont', 'Do and don\'t']]) {
        if (!j.ask.need.includes(k) && !['purpose', 'whenToUse', 'whenNotToUse'].includes(k)) continue;   // these three also say how it differs from its twin
        // One line a part, the first that holds: a second for the same part, or one that says again a line the page
        // already has (half its words and four at least), is not kept, so the review never offers the same thing twice.
        for (const t of [a?.[k]].flat().filter((x) => typeof x === 'string').map(flat).map(noSemicolon).filter(Boolean)) {
          const again = ok(t) ? saidAgain(t, linesOf(j.it.entity), { words: 4 }) : null;
          const why = !ok(t) ? (name && figmaOnlyNamed(t, facts, name).length ? `it names ${figmaOnlyNamed(t, facts, name).map((p) => `\`${p}\``).join(', ')}, a property of the Figma component that the code does not take` : 'it names what the system does not have')
            : again ? `the page already says it: "${flat(again.text)}"`
            : j.it.drafted.some((d) => d.where === where && !d.sure && !d.seed && !d.example) ? `${where} has a draft already: one a part` : null;
          if (why) j.it.dropped.push({ text: t, why }); else j.it.drafted.push({ where, text: t });
        }
      }
    }
  }
  return plan;
}

// ── Making the changes ──────────────────────────────────────────────────────────────────────────────────────────────
// plan (drafted or not) and the layer's files → { files: Map(path → new text), pages: [summary], held: [why not],
// missed: [{ name, line, to? }] (a line to take out or write again that none of its page's files holds: not made) }
// Only what was made in a file is said: a change none of the page's files took is missed, never counted as made.
export function applyPlan(plan, files, { codes = [] } = {}) {
  const idx = specIndex(files, { codes }), layout = layoutOf(files);
  const next = new Map();
  const text = (f) => next.get(f) ?? files.get(f);
  const pages = [], held = [], missed = [];
  for (const it of plan) {
    const e = it.entity;
    const src = specOf(e, idx);
    const page = files.has(e.file) ? e.file : null;
    const did = { name: e.name, file: e.file, spec: src?.spec ?? null, removed: [], rewritten: [], drafted: [], stale: [] };
    // → how many of the page's files it changed
    const edit = (fnMd, fnJson) => {
      let n = 0;
      if (src && files.has(src.spec)) { const t = text(src.spec), x = fnMd(t); if (x !== t) { next.set(src.spec, x); n++; } }
      if (page && page !== src?.spec) {
        const before = text(page); let doc; try { doc = JSON.parse(before); } catch { return n; }
        const entry = entriesOf(doc).find((x) => (x.id ?? x.name) === (e.id ?? e.name)) ?? entriesOf(doc)[0];
        if (fnJson(entry)) { next.set(page, jsonText(doc, files.get(page))); n++; }
      }
      return n;
    };
    for (const h of it.kept ?? []) held.push({ name: e.name, why: h.why });
    const stale = new Set((it.stale ?? []).map(flat));
    for (const l of it.remove) {
      // A line of the engine's own section may be written led by its title ("Data: …") where the page keeps it as a rule.
      const own = stale.has(flat(l));
      const n = edit((t) => mdRemove(t, l), (x) => jsonRemove(x, l)) || (own ? edit((t) => mdRemove(t, `Data: ${l}`), (x) => jsonRemove(x, `Data: ${l}`)) : 0);
      if (!n) missed.push({ name: e.name, line: l });
      else (own ? did.stale : did.removed).push(l);
    }
    for (const r of it.rewritten ?? []) {
      // One the drafter could not write with what the system has is left as it is, for a person: never taken out here.
      if (r.text) { if (edit((t) => mdReplace(t, r.line, r.text), (x) => jsonReplace(x, r.line, r.text))) did.rewritten.push(r); else missed.push({ name: e.name, line: r.line, to: r.text }); }
      else held.push({ name: e.name, why: `"${r.line}" names what the system does not have, and nothing it has says it: ${r.why ?? 'a person decides'}` });
    }
    if ((it.drafted ?? []).length && src?.shared) held.push({ name: e.name, why: `it is written from ${src.spec}, which other pages are written from too: give it a spec of its own, then draft it` });
    else for (const d of it.drafted ?? []) {
      if (d.example) edit((t) => mdAddExample(t, d), (x) => (jsonAddExample(x, d, { layout }), true));
      else edit((t) => mdAdd(t, d.where, d.text, { sure: d.sure }), (x) => (jsonAdd(x, d.where, d.text, { sure: d.sure, layout }), true));
      did.drafted.push(d);
    }
    if (did.removed.length || did.rewritten.length || did.drafted.length || did.stale.length) pages.push(did);
  }
  return { files: next, pages, held, missed };
}

// ── Reviewing drafts ────────────────────────────────────────────────────────────────────────────────────────────────
// What a person decides for each draft: approve it (its marker comes off), change it (new text, marker off) or drop it
// (the line is deleted). In the page's spec and its DSDS page alike, as the changes are made.
const draftOf = (raw, text) => DRAFT.test(raw) && flat(raw.replace(DRAFT, '')) === flat(text);
// to: undefined approves, a string changes, null drops.
// A drafted example (a line of its own, not a list item, then its code in a fenced block) goes whole when it is dropped.
const withBlock = (lines, i) => {
  let j = i + 1; while (j < lines.length && !lines[j].trim()) j++;
  if (!/^\s*(```|~~~)/.test(lines[j] ?? '')) return i;
  let k = j + 1; while (k < lines.length && !/^\s*(```|~~~)\s*$/.test(lines[k])) k++;
  return k < lines.length ? k : i;
};
export function mdReview(src, text, to) {
  let hit = false;
  const out = [], all = src.split('\n');
  for (let i = 0; i < all.length; i++) {
    const l = all[i], m = /^(\s*[-*]\s+)?(.*)$/.exec(l);
    if (!draftOf(m[2], text)) { out.push(l); continue; }
    hit = true;
    if (to !== null) out.push((m[1] ?? '') + (to ?? m[2].replace(DRAFT, '').trim()));
    else { if (!m[1]) i = withBlock(all, i); while (out.length && !out.at(-1).trim() && !(all[i + 1] ?? '').trim()) out.pop(); }
  }
  return !hit ? src : (to === null ? dropEmptyHeadings(out) : out).join('\n');
}
export function jsonReview(entry, text, to) {
  let n = 0;
  const next = (s) => to ?? String(s).replace(DRAFT, '').trim();
  entry.sections = (entry.sections ?? []).filter((s) => {
    if (Array.isArray(s.items)) {
      s.items = s.items.filter((it) => { if (!draftOf(String(it.statement ?? ''), text)) return true; n++; if (to === null) return false; it.statement = next(it.statement); return true; });
      if (s.kind === 'guidelines' && !s.items.length) return false;
    }
    let emptied = false;
    for (const f of s.freeform ?? []) if (typeof f.body === 'string') {
      const all = f.body.split('\n'), out = [];
      let hit = false;
      for (let i = 0; i < all.length; i++) {
        const l = all[i], m = /^(\s*[-*]\s+)?(.*)$/.exec(l);
        if (!draftOf(m[2], text)) { out.push(l); continue; }
        n++; hit = true;
        if (to !== null) out.push((m[1] ?? '') + next(m[2])); else if (!m[1]) i = withBlock(all, i);
      }
      if (!hit) continue;
      f.body = to === null ? out.join('\n').replace(/\n{3,}/g, '\n\n').trim() : out.join('\n');
      if (!f.body) emptied = true;
    }
    // A block left with no text at all (a drafted example dropped) goes, and its section when it held nothing else.
    if (emptied) { s.freeform = s.freeform.filter((f) => typeof f.body !== 'string' || f.body.trim()); if (s.kind === 'section' && !s.freeform.length && !s.body && !s.content) return false; }
    return true;
  });
  if (draftOf(String(entry.description ?? ''), text)) { n++; if (to === null) delete entry.description; else entry.description = next(entry.description); }
  return n;
}
// A page a person reviewed drafts on, in DSDS's terms (metadata.origin and metadata.reviewed): written with help, since
// a tool drafted those lines and a person checked them (author assisted, unless a tool wrote the whole page, which stays
// generated), and the review kept, with who made it as DSDS writes a person (human:<name>) and the day. An agent then
// weighs the page as one a person stands behind (doc-source-dsds.mjs → originOf). → the entry
export function markReviewed(entry, { by = null, at = new Date().toISOString().slice(0, 10) } = {}) {
  const md = (entry.metadata ??= {});
  const origin = (md.origin ??= {});
  if ((origin.author ?? 'human') === 'human') origin.author = 'assisted';
  const who = by ? `human:${String(by).trim()}` : null;
  const reviewed = (md.reviewed ??= []);
  if (!reviewed.some((r) => r?.date === at && (r?.by ?? null) === who)) reviewed.push({ date: at, ...(who ? { by: who } : {}), note: 'Lines the engine proposed, approved or rewritten by a person.' });
  return entry;
}
// The system's own page, as a page with drafts: its entry in the layer's index (doc-source-dsds.mjs → readDsds).
export const SYSTEM_PAGE = 'the System page';
// Its file: the one the snapshot names, else the layer's index (a snapshot an older engine wrote names only that).
const systemFile = (snap) => snap?.system?.file ?? snap?._source?.entry ?? null;
export const systemPage = (snap) => (snap?.system?.drafts?.length ? { name: SYSTEM_PAGE, id: snap.system.id ?? snap.system.name, file: systemFile(snap), drafts: snap.system.drafts } : null);
const isSystemPage = (page) => ['thesystempage', 'systempage', 'thesystem'].includes(norm(page));
// decisions: [{ page (its name or file, or the System page), line (a draft's text; left out: every draft of the page),
// do: 'approve' | 'change' | 'drop', to (change's new text), task (only the drafts that task wrote), expect (how many
// drafts the person saw: any other number is not done) }]. check(entity, text) → why the new text is wrong, or null.
// → { files: Map(path → new text), pages: [{ name, file, spec, approved, changed, dropped }], problems: [why not] }
// by, at: who decided and the day, kept on each DSDS page a draft was approved or rewritten on (markReviewed).
export function reviewPlan(snap, decisions, files, { check = () => null, by = null, at } = {}) {
  const idx = specIndex(files);
  const next = new Map();
  const text = (f) => next.get(f) ?? files.get(f);
  const byPage = new Map(), problems = [];
  for (const d of decisions) {
    const say = (why) => problems.push(`${d.page}${d.line ? `, "${d.line}"` : ''}${d.task ? ` (the task "${d.task}")` : ''}: ${why}`);
    if (!['approve', 'change', 'drop'].includes(d.do)) { say('say approve, change or drop'); continue; }
    const e = isSystemPage(d.page) ? systemPage(snap) : snap.entities.find((x) => (norm(x.name) === norm(d.page) || (d.page && String(x.file).endsWith(d.page))) && (x.drafts ?? []).length);
    if (!e) { say('no page of that name has drafts'); continue; }
    const ofTask = d.task ? e.drafts.filter((x) => flat(x.task).toLowerCase() === flat(d.task).toLowerCase()) : e.drafts;
    if (d.task && !ofTask.length) { say(`no draft on it is from that task${[...new Set(e.drafts.map((x) => x.task).filter(Boolean))].length ? ` (its drafts are from ${[...new Set(e.drafts.map((x) => x.task).filter(Boolean))].map((t) => `"${t}"`).join(', ')})` : ''}`); continue; }
    if (d.expect != null && !d.line && ofTask.length !== Number(d.expect)) { say(`it has ${ofTask.length} draft${ofTask.length === 1 ? '' : 's'}${d.task ? ' from that task' : ''}, not ${d.expect}: the page changed since it was read, so ask the person again`); continue; }
    const lines = d.line ? ofTask.filter((x) => flat(x.text) === flat(d.line)) : ofTask;
    if (!lines.length) { say('the page has no draft with that text (--review-drafts lists them)'); continue; }
    if (d.do === 'change' && (!d.line || !flat(d.to))) { say('a change takes the line and its new text (to)'); continue; }
    if (d.do === 'change') { const why = check(e, flat(d.to)); if (why) { say(`the new text is not kept: ${why}`); continue; } }
    const src = specOf(e, idx);
    const page = files.has(e.file) ? e.file : null;
    const did = byPage.get(e) ?? byPage.set(e, { name: e.name, file: e.file, spec: src?.spec ?? null, approved: [], changed: [], dropped: [] }).get(e);
    for (const l of lines) {
      const to = d.do === 'approve' ? undefined : d.do === 'drop' ? null : flat(d.to);
      if (src) { const t = text(src.spec), n = mdReview(t, l.text, to); if (n !== t) next.set(src.spec, n); }
      if (page) {
        const before = text(page); let doc; try { doc = JSON.parse(before); } catch { doc = null; }
        const entry = doc && (entriesOf(doc).find((x) => (x.id ?? x.name) === (e.id ?? e.name)) ?? entriesOf(doc)[0]);
        if (entry && jsonReview(entry, l.text, to)) { if (to !== null) markReviewed(entry, { by, at }); next.set(page, jsonText(doc, files.get(page))); }
      }
      if (d.do === 'approve') did.approved.push(l.text); else if (d.do === 'drop') did.dropped.push(l.text); else did.changed.push({ line: l.text, to: flat(d.to) });
    }
  }
  return { files: next, pages: [...byPage.values()], problems };
}
// A decision written on the page it is about (decisions.mjs): its line under the page's Decisions heading, in the
// Markdown spec a person edits (a new heading goes last), else in the page's own DSDS file as a section of that title.
// Never a draft: a person stated it. → { files: Map(path → text), page, file } | { error }
export function decisionPlan(snap, subject, line, files, { codes = [] } = {}) {
  const want = norm(subject);
  const e = (snap?.entities ?? []).find((x) => x.kind !== 'token' && (norm(x.name) === want || norm(String(x.file).replace(/^.*\//, '').replace(/\.dsds\.json$/, '')) === want));
  if (!e) return { error: `no page in the intent layer is about "${subject}": name a component, a pattern, a template or a foundation as its page is titled` };
  const idx = specIndex(files, { codes }), src = specOf(e, idx), next = new Map();
  if (src && files.has(src.spec) && !src.shared) {
    next.set(src.spec, mdAdd(files.get(src.spec), 'Decisions', line, { sure: true }));
    return { files: next, page: e.name, file: src.spec };
  }
  const before = files.get(e.file); let doc = null; try { doc = JSON.parse(before); } catch { /* not JSON */ }
  const entry = doc && (entriesOf(doc).find((x) => (x.id ?? x.name) === (e.id ?? e.name)) ?? entriesOf(doc)[0]);
  if (!entry) return { error: `the page for "${subject}" (${e.file}) could not be read to write it` };
  entry.sections ??= [];
  let sec = entry.sections.find((x) => /^(decisions?|decided|design decisions)$/i.test(String(x.title ?? '').trim()));
  if (!sec) { sec = { kind: 'section', for: 'all', title: 'Decisions', freeform: [{ title: 'Decisions', body: '' }] }; entry.sections.push(sec); }
  sec.freeform ??= [{ title: 'Decisions', body: '' }];
  const b = sec.freeform[0];
  b.body = (String(b.body ?? '').replace(/\s*$/, '') + `\n- ${line}`).replace(/^\n/, '');
  next.set(e.file, jsonText(doc, before));
  return { files: next, page: e.name, file: e.file };
}

// Lines drafted on a page for a person to review (--draft): under the section they answer, each marked as a draft with
// the task that wrote it (**Draft (<task>, <day>):** …), so no agent gets them until a person approves them and the
// decision copied from the control center names that task. On a component, pattern, template or foundation's page, or on
// the System page (the system's own entry in the layer's index). Never changes a line already there.
// → { files: Map(path → text), page, file, lines: [marked] } | { error }
export function draftLinesPlan(snap, subject, section, lines, files, { task = null, at = new Date().toISOString().slice(0, 10), codes = [] } = {}) {
  const title = String(section ?? '').replace(/^#+\s*/, '').trim();
  if (!title) return { error: 'name the section the drafts go under' };
  const said = (lines ?? []).map((l) => flat(String(l).replace(DRAFT, ''))).filter(Boolean);
  if (!said.length) return { error: 'give the lines to draft' };
  const mark = `**Draft${task ? ` (${flat(task).replace(/[()]/g, '')}, ${at})` : ''}:** `;
  const marked = said.map((l) => mark + l);
  const system = isSystemPage(subject) && !!snap?.system && !!systemFile(snap);
  const want = norm(subject);
  const e = system ? { name: SYSTEM_PAGE, id: snap.system.id ?? snap.system.name, file: systemFile(snap) }
    : (snap?.entities ?? []).find((x) => x.kind !== 'token' && (norm(x.name) === want || norm(String(x.file).replace(/^.*\//, '').replace(/\.dsds\.json$/, '')) === want));
  if (!e) return { error: `no page in the intent layer is about "${subject}": name a component, a pattern, a template, a foundation as its page is titled, or the System page` };
  const idx = specIndex(files, { codes }), src = system ? null : specOf(e, idx), next = new Map();
  if (src && files.has(src.spec) && !src.shared) {
    let t = files.get(src.spec);
    for (const l of marked) t = mdAdd(t, title, l, { sure: true });
    next.set(src.spec, t);
    return { files: next, page: e.name, file: src.spec, lines: marked };
  }
  const before = files.get(e.file); let doc = null; try { doc = JSON.parse(before); } catch { /* not JSON */ }
  const entry = doc && (system ? (doc.entries ?? []).find((x) => x?.kind === 'system') : (entriesOf(doc).find((x) => (x.id ?? x.name) === (e.id ?? e.name)) ?? entriesOf(doc)[0]));
  if (!entry) return { error: `the page for "${subject}" (${e.file}) could not be read to write it` };
  entry.sections ??= [];
  let sec = entry.sections.find((x) => x?.kind === 'section' && flat(x.title).toLowerCase() === title.toLowerCase());
  if (!sec) { sec = { kind: 'section', for: 'all', title, freeform: [{ title, body: '' }] }; entry.sections.push(sec); }
  sec.freeform ??= [{ title, body: '' }];
  const b = sec.freeform[0];
  b.title ??= title;
  b.body = (String(b.body ?? '').replace(/\s*$/, '') + marked.map((l) => `\n- ${l}`).join('')).replace(/^\n/, '');
  next.set(e.file, jsonText(doc, before));
  return { files: next, page: e.name, file: e.file, lines: marked };
}

// A part's place under its root's Parts, in a Markdown spec: its own ### heading under ## Parts (made before Decisions
// when the page has none yet), with the line that says it is a part.
export function mdAddPart(text, part, said) {
  const lines = text.split('\n');
  const at = lines.findIndex((l) => /^##\s/.test(l) && !/^###/.test(l) && headKey(l) === 'parts');
  const block = [`### ${part}`, '', said, ''];
  if (at >= 0) {
    if (lines.some((l, i) => i > at && /^###\s/.test(l) && l.replace(/^###\s+/, '').replace(/`/g, '').trim() === part)) return text;
    let end = at + 1; while (end < lines.length && !/^#{1,2}\s/.test(lines[end])) end++;
    let last = end - 1; while (last > at && !lines[last].trim()) last--;
    lines.splice(last + 1, 0, '', ...block.slice(0, -1));
    return lines.join('\n');
  }
  const later = lines.findIndex((l, i) => i > 0 && /^##\s/.test(l) && headKey(l) === 'decisions');
  const head = ['## Parts', '', ...block];
  if (later < 0) return text.replace(/\s*$/, '\n\n') + head.join('\n');
  lines.splice(later, 0, ...head);
  return lines.join('\n');
}

// The team's answer to "is <part> a part of <root>?" (component-parts.mjs): yes, written on the root's page (the part
// under Parts, and the decision); no, a decision on its own page, else on the page of the root it was asked about.
export function partPlan(snap, part, root, files, { codes = [], askedRoot = null } = {}) {
  const said = partLines(part, root);
  if (!root) {
    for (const on of [part, askedRoot].filter(Boolean)) { const p = decisionPlan(snap, on, said.decision, files, { codes }); if (!p.error) return p; }
    return { error: `no page in the intent layer is about ${part}${askedRoot ? ` or ${askedRoot}` : ''}: write "A component of its own." in its Figma description instead` };
  }
  const plan = decisionPlan(snap, root, said.decision, files, { codes });
  if (plan.error) return plan;
  const now = plan.files.get(plan.file);
  if (/\.md$/i.test(plan.file)) { plan.files.set(plan.file, mdAddPart(now, part, said.said)); return plan; }
  let doc; try { doc = JSON.parse(now); } catch { return plan; }
  const entry = entriesOf(doc)[0];
  entry.sections ??= [];
  let sec = entry.sections.find((x) => /^parts?$/i.test(String(x.title ?? '').trim()));
  if (!sec) { sec = { kind: 'section', for: 'all', title: 'Parts', freeform: [] }; const di = entry.sections.findIndex((x) => /^(decisions?|decided)$/i.test(String(x.title ?? '').trim())); if (di < 0) entry.sections.push(sec); else entry.sections.splice(di, 0, sec); }
  sec.freeform ??= [];
  if (!sec.freeform.some((f) => f.title === part)) sec.freeform.push({ title: part, body: said.said });
  plan.files.set(plan.file, jsonText(doc, files.get(plan.file)));
  return plan;
}

export function describeReview({ pages, problems }) {
  const n = (k) => pages.reduce((t, p) => t + p[k].length, 0);
  const out = [`Drafts reviewed on ${pages.length} page${pages.length === 1 ? '' : 's'}: ${n('approved')} approved, ${n('changed')} changed, ${n('dropped')} dropped.`, ''];
  for (const p of pages) {
    out.push(`### ${p.name}`, `\`${p.spec ?? p.file}\`${p.spec && p.spec !== p.file ? ` (and \`${p.file}\`)` : ''}`, '');
    for (const l of p.approved) out.push(`- Approved: "${l}"`);
    for (const c of p.changed) out.push(`- Changed: "${c.line}" → "${c.to}"`);
    for (const l of p.dropped) out.push(`- Dropped: "${l}"`);
    out.push('');
  }
  if (problems.length) out.push('### Not done', '', ...problems.map((p) => `- ${p}`), '');
  return out.join('\n');
}

// What changed, for the person and for the merge request's description.
export function describeChanges({ pages, held, missed = [], merged = [], started = [], ownSpecs = [], regathered = [] }, { dropped = [] } = {}) {
  const n = (k) => pages.reduce((t, p) => t + (p[k] ?? []).length, 0);
  const s = (k, one, many) => (k === 1 ? one : many);
  const stale = n('stale');
  // What could not be made, said in the same line as what was: the summary and the files always agree.
  const notFound = missed.length ? ` ${missed.length} ${s(missed.length, 'line', 'lines')} could not be found in ${s(new Set(missed.map((m) => m.name)).size, 'its page', 'their pages')}: ${missed.slice(0, 3).map((m) => `"${m.line}" (${m.name})`).join(', ')}${missed.length > 3 ? `, … (${missed.length})` : ''}.` : '';
  // What was done, each part only when it happened: "16 lines drafted", never "0 lines … taken out, 0 sentences …".
  const count = (k, one, many) => { const c = n(k); return c ? `${c} ${c === 1 ? one : many}` : null; };
  const done = [count('removed', 'line written on every page alike taken out', 'lines written on every page alike taken out'), count('rewritten', 'sentence the system contradicts written again as a draft', 'sentences the system contradicts written again as drafts'), count('drafted', 'line drafted', 'lines drafted'), stale ? `${stale} ${s(stale, 'line', 'lines')} the code no longer says taken out` : null].filter(Boolean);
  const out = [`${regathered.length ? `${regathered.length} specs completed from their family's, ` : ''}${ownSpecs.length ? `${ownSpecs.length} page${ownSpecs.length === 1 ? '' : 's'} given a spec of ${ownSpecs.length === 1 ? 'its' : 'their'} own, ` : ''}${merged.length ? `${merged.length} page${merged.length === 1 ? '' : 's'} merged into another's, ` : ''}${started.length ? `${started.length} new page${started.length === 1 ? '' : 's'}, ` : ''}${pages.length} page${pages.length === 1 ? '' : 's'} changed${done.length ? `: ${done.join(', ')}` : ''}.${notFound}`,
    '', 'A line that starts with **Draft:** is not the team\'s word yet: no agent gets it until a person reads it, changes what is not right and removes the marker (or deletes it to turn it down). rms-design-system-engine lists each under Review on the Documentation page.', ''];
  for (const m of merged) out.push(`### ${m.name} → ${m.into}`, `The team said no to keeping its page: ${m.moved.length} line${m.moved.length === 1 ? '' : 's'} only it said drafted on ${m.into}'s page, \`${m.file}\` taken out, and it is noted as a part of ${m.into}.`, ...m.moved.map((d) => `- Drafted, ${d.where}: "${d.text}"`), '');
  if (regathered.length) out.push('### Specs of their own, completed', 'Each spec of its own nobody had written yet takes its family\'s sections the layer does not give it (as its page showed them before), and the drafts its family\'s spec held for it alone.', ...regathered.map((f) => `- \`${f}\``), '');
  if (ownSpecs.length) out.push('### Specs of their own', 'Each was written from a spec several pages share; it now has its own beside it (the family\'s shared sections still reach it), so what is written for it is its own.', ...ownSpecs.map((x) => `- ${x.name}: \`${x.spec}\` (family \`${x.family}\`)`), '');
  for (const x of started) out.push(`### ${x.name} (new page)`, `Started from its code (\`${x.code}\`): \`${x.spec}\`${x.file !== x.spec ? ` and \`${x.file}\`` : ''}${x.rank ? `, number ${x.rank} of the pages to write, most used first (${x.reach.products.join(', ') || 'no product'}: ${x.reach.files} file${x.reach.files === 1 ? '' : 's'}, ${x.reach.uses} use${x.reach.uses === 1 ? '' : 's'})` : ''}; its lines are below, drafts to review.`, '');
  for (const p of pages) {
    out.push(`### ${p.name}`, `\`${p.spec ?? p.file}\`${p.spec && p.spec !== p.file ? ` (and \`${p.file}\`)` : ''}`, '');
    for (const r of p.rewritten) out.push(`- Written again (draft): "${r.line}" → "${r.text}"`);
    for (const d of p.drafted) out.push(d.sure ? `- Written from the code, ${d.where}: "${d.text}"` : `- Drafted, ${d.where}: "${d.text}"`, ...(d.example ? ['', '  ```' + (d.lang ?? ''), ...String(d.code).split('\n').map((l) => '  ' + l), '  ```', ''] : []));
    if (p.removed.length) out.push(`- Taken out, written on every page alike: ${p.removed.map((l) => `"${l}"`).join(', ')}`);
    if (p.stale?.length) out.push(`- Taken out, the code no longer says it: ${p.stale.map((l) => `"${l}"`).join(', ')}`);
    out.push('');
  }
  if (missed.length) out.push('### Not found in the page', 'Planned, but none of the page\'s files holds the line as it was read, so nothing was changed for it: a person changes it by hand, or the next run, once the layer is read again.', '', ...missed.map((m) => `- ${m.name}: "${m.line}"${m.to ? ` (to be written again as "${m.to}")` : ' (to be taken out)'}`), '');
  if (held.length) out.push('### Not changed', '', ...held.map((h) => `- ${h.name}: ${h.why}.`), '');
  if (dropped.length) out.push('### Drafts not kept (the content check found them wrong)', '', ...dropped.map((d) => `- ${d.page}: "${d.text}" (${d.why})`), '');
  return out.join('\n');
}

// The changed files, written under the engine's folder to read before anything is sent. → the folder
export function writeLocal(ROOT, files, summary) {
  const dir = resolve(ROOT, CHANGES_DIR);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const [f, t] of files) { if (t === null) continue; const p = join(dir, f); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, t); }   // a file taken out: CHANGES.md says it
  writeFileSync(join(dir, 'CHANGES.md'), summary + '\n');
  return dir;
}

// One branch, one commit, one merge request, from the commit the changes were made on: the team merges it, or not.
// → { url, branch } | { error }
export async function openMergeRequest(access, { files, sha, target, title, description, branch, message, created = new Set() }) {
  if (access.request) return access.request({ files, sha, target, title, description, branch, message, created });
  const b = await access.send('POST', `/repository/branches?branch=${encodeURIComponent(branch)}&ref=${encodeURIComponent(sha)}`);
  if (!b.ok) return { error: b.status === 403 || b.status === 401 ? `GitLab refused (${b.status}) the token in ${access.writesWith}: it needs Commit Create (and Merge request Create) on the layer, and your role there Developer or more. Add the layer to your token's projects, or ask a Maintainer of it for the role` : `GitLab answered ${b.status} when making the branch` };
  const c = await access.send('POST', '/repository/commits', { branch, commit_message: message, actions: [...files].map(([file_path, content]) => (content === null ? { action: 'delete', file_path } : { action: created.has(file_path) ? 'create' : 'update', file_path, content })) });
  if (!c.ok) return { error: `GitLab answered ${c.status} to the commit (the branch ${branch} was made; delete it before trying again)` };
  const m = await access.send('POST', '/merge_requests', { source_branch: branch, target_branch: target, title, description, remove_source_branch: true });
  if (!m.ok) return { error: `GitLab answered ${m.status} to the merge request (the branch ${branch} holds the changes)` };
  return { url: (await m.json())?.web_url ?? null, branch };
}

// The same changes as one commit straight on the layer's branch, for a team that reviews in the layer itself rather
// than in a merge request: only when the branch is still at the commit the changes were made on, so nothing written
// since is overwritten. Drafted lines keep their marker either way. → { url, sha } | { error }
// files: Map(path → text, or null for a file taken out); created: the paths that are new.
// Every commit this run made on the layer's branch, so what follows (guide-follow.mjs) builds and publishes the style
// guide from it. → [{ sha, ref }]
const committed = [];
export const committedThisRun = () => [...committed];
export async function commitToBranch(access, { files, sha, target, message, created = new Set() }) {
  if (access.commit) {
    // GitHub, or a folder (written there, not committed: local, so the published guide waits for a push).
    const r = await access.commit({ files, sha, target, message, created });
    if (!r?.error) committed.push({ sha: r?.sha ? String(r.sha) : null, ref: target, ...(r?.sha ? {} : { local: true }) });
    return r;
  }
  const h = await access.get(`/repository/commits/${encodeURIComponent(target)}`);
  if (!h.ok) return { error: `GitLab answered ${h.status} for ${target}` };
  const head = String((await h.json())?.id ?? '');
  if (!head.startsWith(sha) && !sha.startsWith(head)) return { error: `${target} moved since the layer was read (now ${head.slice(0, 8)}): run --intent-changes again, so the changes are made on what is there now` };
  // A large change goes as several commits, one after another (GitLab closes a request that is too large): each made on
  // the one before it, and none once someone else committed in between.
  const parts = [], LIMIT = 400000;
  for (const [file_path, content] of files) {
    const last = parts.at(-1);
    const size = content?.length ?? 0;
    if (!last || last.size + size > LIMIT || last.actions.length >= 40) parts.push({ size: 0, actions: [] });
    parts.at(-1).actions.push(content === null ? { action: 'delete', file_path } : { action: created.has(file_path) ? 'create' : 'update', file_path, content }); parts.at(-1).size += size;
  }
  let base = head, out = null;
  for (const [k, part] of parts.entries()) {
    if (k) { const now = await access.get(`/repository/commits/${encodeURIComponent(target)}`); const at = now.ok ? String((await now.json())?.id ?? '') : ''; if (at !== base) return { error: `${target} moved while the changes were sent (${k} of ${parts.length} parts sent): run --intent-changes again for the rest`, sent: k }; }
    let c; try { c = await access.send('POST', '/repository/commits', { branch: target, commit_message: parts.length > 1 ? `${message.split('\n')[0]} (part ${k + 1} of ${parts.length})${message.includes('\n') ? '\n' + message.split('\n').slice(1).join('\n') : ''}` : message, actions: part.actions }); }
    catch (e) { return { error: `the connection to GitLab broke while sending part ${k + 1} of ${parts.length} (${e.code ?? e.message}): run again to send what is left`, sent: k }; }
    if (!c.ok) return { error: c.status === 403 || c.status === 401 ? `GitLab refused (${c.status}) a commit on ${target} with the token in ${access.writesWith}: it is a protected branch, or the token may not create commits there` : `GitLab answered ${c.status} to the commit` };
    out = await c.json(); base = String(out?.id ?? '');
  }
  if (out?.id) committed.push({ sha: String(out.id), ref: target });
  return { url: out?.web_url ?? null, sha: out?.id ?? null, parts: parts.length };
}

// ── The whole of it, for the command and for each run ───────────────────────────────────────────────────────────────
// The layer as last read, checked, its changes planned, drafted (answers given, else the claude command; when neither
// can, the requests are written for whoever runs the engine) and made in its files. → { snap, access, result, summary,
// note, plan } or { error }. Nothing is sent.
// May this person send changes to the layer, as a commit on its branch or a merge request? GitLab answers, from the
// write token's role in the layer and whether it may push to the branch (stores.mjs → writeAccess); what the setup or
// the person says is never enough. → { ok } | { ok: false, why, mergeRequest? (a merge request would be accepted) }
export async function mayWrite(ROOT, cfg, want = 'commit', opts = {}) {
  // A folder of the project: its changes are written there for a person to commit. GitHub answers for its own token.
  const c = intentLayerConfig(cfg);
  if (c?.host === 'folder') return { ok: true };
  if (TOOLS[c?.host]) return { ok: false, readOnly: true, why: toolRefusal(c.host) };
  if (c?.host === 'github') { const { envFrom } = await import('./gitlab-source.mjs'); return envFrom('GITHUB_TOKEN', opts.env ?? process.env, [ROOT]) || envFrom('GH_TOKEN', opts.env ?? process.env, [ROOT]) ? { ok: true } : { ok: false, why: 'no GITHUB_TOKEN in .env that may write to the layer\'s repository' }; }
  const { writeAccess } = await import('./stores.mjs');
  const a = await writeAccess(ROOT, cfg, 'intentLayer', opts);
  if (!a.mode) return { ok: false, why: a.why };
  if (want === 'commit' && a.mode === 'merge-request' && a.why) return { ok: false, why: a.why, mergeRequest: true };
  return { ok: true };
}

// only: the pages to work on (the ones the team just answered for), with any page their answers start or merge.
export async function prepareLayerFix(ROOT, cfg, { drafts = true, answers = null, model, only = null } = {}) {
  const il = await import('./intent-layer.mjs');
  const truth = await import('./intent-truth.mjs');
  const snap = il.readIntentLayer(ROOT, cfg);
  if (!snap?._source?.sha) return { error: 'no intent layer read yet' };
  const facts = truth.systemFacts(ROOT, cfg, { record: false });
  withRealUses(ROOT, facts);
  // Every component the system has, the ones only its code has among them: a page that names a code-only component's
  // file is that component's page, as the control center reads it, never a page to name.
  const codeFiles = il.codeFilesOf(ROOT, cfg);
  const names = [...new Set([...il.systemNames(ROOT, cfg), ...Object.keys(facts.components), ...Object.keys(codeFiles)])];
  const matched = il.matchComponents(names, snap.entities, codeFiles);
  const found = truth.checkLayer(snap, matched, facts);
  const report = il.useReport(snap, matched, { names, codeExists: (f) => existsSync(resolve(ROOT, f)), from: il.namesFrom(ROOT, cfg), wrongOf: (e) => found.get(e) ?? [] });
  const access = layerAccess(ROOT, cfg);
  if (access.error) return { error: access.error };
  const leftFile = resolve(ROOT, OUT_DIR, 'intent-left-for-people.json');
  let left = []; try { left = JSON.parse(readFileSync(leftFile, 'utf8')); } catch { /* none yet */ }
  const code = codeFactsFor(ROOT, facts);
  const pr = await import('./intent-proposals.mjs'), ia = await import('./intent-answers.mjs');
  // codeFiles: read above, with the names.
  const partOf = pr.partsOf(ROOT, report, codeFiles);
  // The team's answers to the engine's proposals: a fix still to answer waits, a merge or a new page is made here.
  const decided = await pr.decidedLayer(ROOT, cfg);
  const ans = decided ? ia.answersFor({ snap, report, proposals: decided.proposals, decisions: decided.decisions, codeFiles }) : { hold: new Set(), merges: [], creates: [] };
  const codeOf = (e) => code.get(String(e.code ?? '').replace(/^\.?\//, '')) ?? null;
  const plan = planOf(snap, report, { leftForPeople: new Set(left.map((x) => flat(x.line))), code: codeOf, partOf, hold: ans.hold }).filter((it) => !only || only.has(it.entity.name));
  if (only) ans.merges = ans.merges.filter((m) => only.has(m.part.name));
  // The layer's files are read even with nothing planned: the specs are checked against the pages below.
  let files; try { files = await layerFiles(access, snap._source.sha); } catch (e) { return { error: e.message }; }
  // A page to start: its files beside its siblings', then drafted as any page with nothing written.
  const created = new Set(), started = [];
  for (const c of ans.creates) {
    const s = ia.startPage(c, snap, files, { api: ia.apiOf(ROOT, c.code) }); if (!s) continue;
    for (const [f, t] of s.files) { files.set(f, t); created.add(f); }
    started.push({ name: s.entity.name, codeName: c.name, code: c.code, spec: s.spec, file: s.file });
    plan.push({ entity: s.entity, page: { name: s.entity.name, file: s.file, component: c.name }, remove: [], rewrite: [], need: ['purpose', 'whenToUse', 'whenNotToUse', 'mistakes', 'limitations', 'example', 'role', 'doDont'] });
  }
  // The pages to write the products use most (pages-to-write.mjs): the first ones a run starts the same way, what they
  // are for and when to use them drafted from their contracts, the rest drafted as any page with nothing written.
  const ptw = await import('./pages-to-write.mjs'), limit = ptw.startLimit(cfg);
  if (!only && decided && limit > 0) {
    const contracts = new Map([...(await import('./sign-off.mjs')).contractsByFile(ROOT, cfg).values()].map((c) => [c.name, c]));
    const usage = (await import('./local-shared.mjs')).usageFrom(ROOT, cfg);
    const { ranked } = await ptw.pagesToWriteOf(ROOT, cfg, { decided });
    const ok = (name, e) => (text) => !checkPage({ kind: 'component', layer: e.layer, name: e.name, file: e.file, purpose: [], whenToUse: [text], whenNotToUse: [], mistakes: [], limitations: [], rules: [], sections: [] }, facts, { component: name, strict: true }).some((f) => f.kind === 'name' || f.kind === 'claim');
    for (const r of ptw.toStart(ranked.filter((x) => !started.some((s) => s.codeName === x.name)), limit)) {
      const s = ia.startPage({ name: r.name, code: r.code }, snap, files, { api: ia.apiOf(ROOT, r.code) }); if (!s) continue;
      for (const [f, t] of s.files) { files.set(f, t); created.add(f); }
      started.push({ name: s.entity.name, codeName: r.name, code: r.code, spec: s.spec, file: s.file, rank: r.rank, reach: r.reach });
      const seed = ptw.seedLines(contracts.get(r.name), r.reach, { check: ok(r.name, s.entity), lives: usage[r.name] ?? null });
      const has = (w) => seed.some((x) => x.where === w);
      plan.push({ entity: s.entity, page: { name: s.entity.name, file: s.file, component: r.name }, remove: [], rewrite: [], need: [...(seed.length ? [{ seed }] : []), ...(has('Purpose') ? [] : ['purpose']), ...(has('When to use') ? [] : ['whenToUse']), 'whenNotToUse', 'mistakes', 'limitations', 'example', 'role', 'doDont'] });
    }
  }
  for (const it of plan) it.code = codeOf(it.entity);
  // The parts the team asked not to be drafted (ds-config.json → intentLayer.noDrafts: ["role"], the part's name as a
  // page heads it): a team that took every Role line out of its pages until accessibility is reviewed as a whole is
  // never offered them again. A page that has the part keeps it; only drafting it stops.
  const noDrafts = noDraftsOf(cfg);
  if (noDrafts.size) for (const it of plan) it.need = it.need.filter((n) => typeof n !== 'string' || !noDrafts.has(n));
  // An example for each page that shows none: the way the products use it most, from the files the usage map names
  // (intent-examples.mjs), drafted. One the products do not use takes the team's own story, else the example from its code.
  if (plan.some((it) => it.need.includes('example'))) {
    const ex = await import('./intent-examples.mjs');
    const contracts = (await import('./sign-off.mjs')).contractsByFile(ROOT, cfg), usage = (await import('./local-shared.mjs')).usageFrom(ROOT, cfg);
    const texts = new Map();
    const textOf = (f) => { if (!texts.has(f)) { let t = null; try { t = readFileSync(resolve(ROOT, f), 'utf8'); } catch { /* moved since the audit */ } texts.set(f, t); } return texts.get(f); };
    for (const it of plan.filter((x) => x.need.includes('example') && x.entity.code)) {
      const c = contracts.get(String(it.entity.code).replace(/^\.?\//, '')); if (!c) continue;
      const lives = usage[c.name] ?? usage[it.page.component] ?? null;
      const call = ex.commonCall({ contract: c, files: (lives?.files ?? []).map((f) => ({ file: f.file, product: f.product ?? null, text: textOf(f.file) })) });
      if (call) it.example = call;
      // None of the products uses it: the team's own first story, written as a call (storybook-docs.mjs).
      else if (c.storybook?.examples?.length) { const st = (await import('./storybook-docs.mjs')).storyExample(c, c.storybook.examples[0]); if (st) it.example = st; }
    }
  }
  const codes = snap.entities.map((e) => e.code);
  // The engine's own section (Data) as its page shows it and its spec does not: written in the spec too, or the next
  // time the layer generates its pages from the specs, the line is gone from the page.
  if (!only) {
    const byKey = new Map(snap.entities.map((e) => [`${e.file}#${e.name}`, e]));
    for (const page of report.pages.filter((x) => x.component)) {
      const e = byKey.get(`${page.file}#${page.name}`); if (!e) continue;
      const src = specOf(e, specIndex(files, { codes })); const md = src && files.get(src.spec); if (!md) continue;
      const mdLines = new Set(md.split('\n').map((l) => flat(l.replace(/^\s*[-*]\s+/, ''))));
      // As a section of its own, or as a rule that starts with its title ("Data: …"), as the reader may give it. One the
      // code no longer says is not: it comes out of the page, and the code's own goes into both.
      let it = plan.find((x) => x.entity === e);
      const gone = new Set((it?.stale ?? []).map(flat));
      const lost = ownedLines(e).map((o) => o.text).filter((t) => !mdLines.has(flat(t)) && !gone.has(flat(t)));
      if (!lost.length) continue;
      if (!it) { it = { entity: e, page, remove: [], rewrite: [], need: [], code: codeOf(e) }; plan.push(it); }
      const w = it.need.find((n) => n?.write); const add = lost.map((text) => ({ where: 'Data', text }));
      if (w) w.write.push(...add.filter((a) => !w.write.some((x) => flat(x.text) === flat(a.text)))); else it.need.push({ write: add });
    }
  }
  // A page with a spec of its own beside its family's: the drafts the family's spec still holds for it alone move to its own.
  const regathered = new Map();
  if (!only) {
    const idx = specIndex(files, { codes }), carried = ia.familyCarried(files);
    for (const e of snap.entities) {
      const src = specOf(e, idx); const own = src && !src.shared && files.get(src.spec);
      const fam = own && /^\s*[-*]\s*Family spec:\s*`([^`]+)`/mi.exec(own)?.[1];
      if (!fam || !files.has(fam)) continue;
      const famText = regathered.get(fam) ?? files.get(fam);
      const m = ia.ownDrafts(e, ia.seedFromFamily(regathered.get(src.spec) ?? own, famText, carried), famText, snap.entities);
      if (m.own !== own) { regathered.set(src.spec, m.own); regathered.set(fam, m.family); }
    }
    for (const [f, t] of regathered) files.set(f, t);
  }
  if (!plan.length && !ans.merges.length && !regathered.size) return { snap, access, plan, answers: {}, result: { files: new Map(), pages: [], held: [], missed: [] }, summary: '', note: '' };
  // A page written from a spec several pages share gets one of its own first, so what is written for it is its own.
  const split = new Set(), ownSpecs = [];
  for (const it of plan) {
    if (!specOf(it.entity, specIndex(files, { codes }))?.shared) continue;
    const s = ia.ownSpec(it.entity, files, { api: ia.apiOf(ROOT, it.entity.code), entities: snap.entities }); if (!s) continue;
    for (const [f, t] of s.files) { if (!files.has(f)) created.add(f); files.set(f, t); split.add(f); }
    ownSpecs.push({ name: it.entity.name, spec: s.spec, family: s.family });
  }
  let note = '';
  sureParts(plan, facts);
  if (drafts && draftJobs(plan, facts).length) {
    if (answers) draftPlan(plan, facts, null, { answers, batch: Infinity });
    else {
      const run = claudeRunner({ model: model ?? ((typeof cfg.intentLayer === 'object' && cfg.intentLayer.draftModel) || undefined) });
      try { if (!run) throw new Error('the claude command is not installed'); draftPlan(plan, facts, run); }
      catch (e) {
        for (const it of plan) Object.assign(it, { rewritten: [], drafted: [], dropped: [] });
        sureParts(plan, facts);   // what the code says for certain is written all the same
        const ask = resolve(ROOT, OUT_DIR, 'intent-draft-request.md');
        mkdirSync(dirname(ask), { recursive: true });
        writeFileSync(ask, draftPrompt(draftJobs(plan, facts).map((j) => j.ask)) + '\n');
        note = `No drafts this run (${e.message}): the requests are in ${OUT_DIR}/intent-draft-request.md. Answer them as one JSON object in a file, then run --intent-changes --drafts-from <that file>.`;
      }
    }
  }
  const dropped = plan.flatMap((i) => (i.dropped ?? []).map((d) => ({ page: i.entity.name, ...d })));
  const result = applyPlan(plan, files, { codes });
  for (const f of [...created, ...split, ...regathered.keys()]) if (!result.files.has(f)) result.files.set(f, files.get(f));
  result.regathered = [...regathered.keys()];
  const table = ia.tableOfCode(files);
  if (table) for (const x of started) result.files.set(table, ia.addRow(result.files.get(table) ?? files.get(table), x.codeName, x.code, 'Started from the code by rms-design-system-engine; its lines are drafts to review.'));
  const merged = ia.applyMerges(ans.merges, files, result.files, { layout: layoutOf(files), common: ia.commonLines(snap.entities, { files }) });
  result.created = created; result.started = started; result.merged = merged; result.ownSpecs = ownSpecs;
  // What the drafter left for a person: kept, so later runs do not ask about it again (it stays on the page as Fix).
  const now = plan.flatMap((i) => (i.rewritten ?? []).filter((r) => !r.text).map((r) => ({ page: i.entity.name, line: r.line, why: r.why ?? null })));
  if (now.length) { mkdirSync(dirname(leftFile), { recursive: true }); writeFileSync(leftFile, JSON.stringify([...left, ...now.filter((n) => !left.some((l) => flat(l.line) === flat(n.line)))], null, 1) + '\n'); }
  return { snap, access, plan, answers: plan.answers ?? {}, result, summary: describeChanges(result, { dropped }), note };
}

// Right after the team answers (--intent-decide): what the answers change in the layer, made and committed on its branch
// at once, on the pages they were about only, so an answer is all a person gives. → the line to say.
export async function actOnAnswers(ROOT, cfg, { only }) {
  try {
    const may = await mayWrite(ROOT, cfg, 'commit');
    if (!may.ok) return may.readOnly ? `ℹ️  The layer is not changed: ${may.why}. --intent-changes writes the change there for them to read.` : `ℹ️  The layer is not changed yet: ${may.why}. The next run that may write to it (--intent-changes) makes the change.`;
    const p = await prepareLayerFix(ROOT, cfg, { only });
    if (p.error) return `⚠️  The layer is not changed yet: ${p.error}`;
    if (!p.result.files.size) return '✅ Nothing to change in the layer for this answer.';
    writeLocal(ROOT, p.result.files, p.summary);
    const done = await commitToBranch(p.access, { files: p.result.files, created: p.result.created, sha: p.snap._source.sha, target: p.snap._source.ref, message: 'Intent layer: the team\'s answers made by rms-design-system-engine (' + p.summary.split('\n')[0].replace(/\.$/, '') + ')\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>' });
    if (done.error) return `⚠️  The layer is not changed yet: ${done.error}`;
    try { const il = await import('./intent-layer.mjs'); await il.syncSources(ROOT, cfg); } catch { /* next run reads it */ }
    return `🔧 Made in the layer and ${done.said ?? `committed on ${p.snap._source.ref}: ${done.url ?? done.sha}`}: ${p.summary.split('\n')[0]} (${OUT_DIR}/intent-changes/CHANGES.md says each change)${p.note ? `\n   ${p.note}` : ''}`;
  } catch (e) { return `⚠️  The layer is not changed yet: ${e.message}`; }
}

// On each run (the audit, the control center), when ds-config.json → intentLayer.autoFix is "commit": what the engine can
// fix in the layer is fixed and committed straight on its branch, drafted lines marked for the team to review, and what
// it did is said in one line. Once per run; never when the run is offline; never fails the run. → the line, or null.
let fixedThisRun = false;
// A run that promises to send nothing (--no-publish, --quick) fixes the layer on no branch either: a commit is sent
// too. Said once, so the person knows the fixes wait for a run that sends.
export async function autoFix(ROOT, cfg, { offline = false, sendsNothing = ['--no-publish', '--quick'].some((f) => process.argv.includes(f)) } = {}) {
  const mode = typeof cfg.intentLayer === 'object' ? cfg.intentLayer.autoFix : null;
  if (mode !== 'commit' || offline || fixedThisRun) return null;
  if (sendsNothing) { fixedThisRun = true; return 'ℹ️  Intent layer not fixed this run: it sends nothing, so it commits nothing either. A run without --no-publish or --quick fixes it.'; }
  fixedThisRun = true;
  try {
    const may = await mayWrite(ROOT, cfg, 'commit');
    if (!may.ok) return `ℹ️  Intent layer not fixed this run: ${may.why}${may.mergeRequest ? ' (--intent-changes --merge-request sends the fixes for review)' : ''}.`;
    const p = await prepareLayerFix(ROOT, cfg);
    if (p.error) return `⚠️  Intent layer not fixed this run: ${p.error}`;
    if (!p.result.files.size) return p.note ? `🔧 Intent layer: nothing to fix that needs no drafting. ${p.note}` : null;
    writeLocal(ROOT, p.result.files, p.summary);
    const done = await commitToBranch(p.access, { files: p.result.files, created: p.result.created, sha: p.snap._source.sha, target: p.snap._source.ref, message: 'Intent layer: fixed by rms-design-system-engine (' + p.summary.split('\n')[0].replace(/\.$/, '') + ')\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>' });
    if (done.error) return `⚠️  Intent layer not fixed this run: ${done.error}`;
    // Read again, so what this run builds shows the layer as it is now.
    try { const il = await import('./intent-layer.mjs'); await il.syncSources(ROOT, cfg); } catch { /* next run reads it */ }
    return `🔧 Intent layer fixed and ${done.said ?? `committed on ${p.snap._source.ref}: ${done.url ?? done.sha}`}: ${p.summary.split('\n')[0]} (${OUT_DIR}/intent-changes/CHANGES.md says each change)${p.note ? `\n   ${p.note}` : ''}`;
  } catch (e) { return `⚠️  Intent layer not fixed this run: ${e.message}`; }
}
