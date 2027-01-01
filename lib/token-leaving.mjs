// token-leaving.mjs - a token on its way out: the places that use it already pass, one added later is flagged.
//
// Before a token is deprecated, a team can keep it out of new work (not-for-new.mjs says how it is written and where). What
// was there that day is kept in design-system-engine-leaving.json, by product and by file, and every later reading is
// held against it. A use is never told apart by its line: a file is allowed as many as it had, so moving a line or laying
// the file out again changes nothing. Past that number, one that left another file of the same product for the same kind
// of place (a colour, a background) is the one that moved, and a file renamed or put in another folder is known by the
// words in it. What is left is new, and is said with the token to write, in the way that place writes it.
//
//   token-leaving-new-use         a product, or the system itself, uses it in a place that was not there
//   token-leaving-no-replacement  the words name no token the system has to use instead, or one on its way out too
//
// Both are advice in a full check: a product's new screen is no reason to stop the system's own work. --token-leaving ends
// with 1 on a new use and with 2 when one could not be told from an old one, for a team that wants it held. A product
// whose code is not on this computer, whose files could not all be read, or that was not read on the day of the record
// is said, never passed.
//
// A use is read as the engine reads a token's name today: its custom property, its Sass and Less names, its path and its
// one word in a script (writtenAs), and the utility class its theme variable gives in a Tailwind project. Styles and
// templates are the same text in Vue, React, Angular and Web Components, so each is read alike. What gives a name its
// value, a comment and a test are no use.
//
//   leavingTokens(ROOT, cfg)            → [{ id, name, use, file, line, … }] id: its custom property, in every place alike
//   usesIn(text, file, token)           → [{ at, line, kind, form, wrote, prefix? }]
//   newUses(was, now, here)             → { fresh, kept }, both { file: [use] }   was: the record of one product
//   tokenLeaving(ROOT, cfg, { record }) → { state, tokens, findings, fresh, unread, unrecorded, kept, wrote }
//   leavingLines(result, { top })       → the lines a run prints
//   newInEdit(edit, tokens)             → the uses one edit adds, for the edit check
//   leavingNamesIn(ROOT, cfg)           → every name they go by, as a Set
//   offerable(tokens)                   → (name) → whether an agent may be offered it
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { tokenSet, writtenAs, ownFiles } from './token-removals.mjs';
import { tokenFilesOf } from './token-file-check.mjs';
import { productsOf } from './releases.mjs';
import { appsInside } from './apps-inside.mjs';
import { appDir } from './code-roots.mjs';
import { dirsBeside } from './system-beside.mjs';
import { resolveNamingSpec, tokenToVar, tokenNames } from './naming-convention.mjs';
import { isLeaving, insteadIn, wordsIn } from './not-for-new.mjs';
import { parseStatusTags } from './decision-status.mjs';
import { writes, bare, SKIP, WRITTEN } from './usage-tokens.mjs';
import { leftOutOfGit } from './made-pages.mjs';
import { isTestFolder } from './test-files.mjs';
import { usesTailwind, projectTheme, utilityTakes } from './tailwind-check.mjs';
import { slashed } from './shown-path.mjs';
import { noteFired } from './check-fires.mjs';
import { newPath } from './names.mjs';

export const LEAVING_FILE = newPath('leaving');
export const KEPT_CHECK = 'Tokens on their way out';
export const SYSTEM = 'the system';

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const byName = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const json = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const STYLE = /\.(css|scss|sass|less|pcss|styl)$/i;

// ── The tokens the team keeps out of new work ─────────────────────────────────────────────────────────────────────
const themeTexts = (ROOT, cfg) => [cfg.paths?.themeCSS ?? 'src/theme.css'].flat().filter((f) => typeof f === 'string' && f).map((f) => { try { return { file: slashed(f), text: readFileSync(resolve(ROOT, f), 'utf8') }; } catch { return null; } }).filter(Boolean);

export function leavingTokens(ROOT, cfg = {}) {
  const spec = resolveNamingSpec(cfg), theme = themeTexts(ROOT, cfg), files = tokenFilesOf(ROOT, cfg), snapFile = cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json';
  const snap = json(resolve(ROOT, snapFile)) ?? {};
  // Nothing anywhere says so: nothing more is read.
  if (![...theme, ...files].some((f) => isLeaving(f.text)) && !Object.values(snap.tokenMeta ?? {}).some((m) => isLeaving(m?.description))) return [];
  const css = tokenSet(theme), own = tokenSet(files), declared = new Set(css.tokens.keys()), by = new Map();
  const idOf = (path) => { const forms = [tokenToVar(path, spec), tokenToVar(path, spec, { raw: true }), tokenToVar(path, { ...spec, case: 'kebab' })]; return forms.find((v) => declared.has(v)) ?? forms[0]; };
  const add = (id, name, side, at) => { const t = by.get(id) ?? { id, name, side, says: null, deprecated: false }; if (at.says && !t.says) Object.assign(t, { says: at.says, file: at.file, line: at.line }); t.deprecated ||= !!at.deprecated; t.names = [...new Set([...(t.names ?? []), name])]; by.set(id, t); };
  for (const [n, at] of own.tokens) for (const x of at) add(idOf(n.split('.').join('/')), n, 'file', { says: x.leaving, deprecated: x.deprecated, file: x.file, line: x.line });
  for (const [n, at] of css.tokens) for (const x of at) add(n, n, 'theme', { says: x.leaving, deprecated: x.deprecated, file: x.file, line: x.line });
  for (const n of new Set([...tokenNames(snap), ...Object.keys(snap.tokenMeta ?? {})])) { const m = snap.tokenMeta?.[n]; add(idOf(n), n, 'figma', { says: isLeaving(m?.description) ? m.description : null, deprecated: m?.deprecated === true || parseStatusTags(m?.description).state === 'deprecated', file: slashed(snapFile), line: null }); }

  const all = [...by.values()], known = all.flatMap((t) => [t.id, ...t.names].map((n) => [n, t.id]));
  const out = all.filter((t) => t.says && !t.deprecated), leaving = new Map(out.map((t) => [t.id, t]));
  const tail = new Set([...own.tokens.keys()].map((n) => n.toLowerCase()));
  for (const t of out) {
    const to = insteadIn(t.says, known);
    t.named = to?.name ?? null;
    if (!to) t.without = 'names no token to use instead';
    else if (!to.name) t.without = `says to use ${to.said}, which is no token of the system`;
    else if (to.name === t.id) { t.named = null; t.without = 'names itself as the token to use instead'; }
  }
  for (const t of out) {
    // One that leads to another on its way out leads on to where that one leads.
    const seen = new Set([t.id]); let to = t.named;
    while (to && leaving.has(to) && !seen.has(to)) { seen.add(to); to = leaving.get(to).named; }
    if (t.named && !to) t.without = `is replaced by ${by.get(t.named).name}, which is on its way out too`;
    else if (to && seen.has(to)) { to = null; t.without = 'is replaced by a token that leads back to it'; }
    else if (to && by.get(to).deprecated) { t.without = `is replaced by ${by.get(to).name}, which is deprecated`; to = null; }
    const at = to ? by.get(to) : null;
    t.use = at ? { id: at.id, name: at.name, side: at.side } : null;
    t.forms = [...new Set(t.names.flatMap((n) => (n.startsWith('--') ? [n] : writtenAs(n.split('/').join('.'), spec))).concat(t.id))];
    t.deeper = tail;
  }
  const tw = utilities(ROOT, theme.map((f) => f.text).join('\n'), out);
  return out.map(({ says, deprecated, named, ...t }) => ({ ...t, utilities: tw.get(t.id) ?? [], useUtilities: t.use ? utilities(ROOT, theme.map((f) => f.text).join('\n'), [t.use]).get(t.use.id) ?? [] : [] })).sort((a, b) => byName(a.id, b.id));
}

// The names a Tailwind project's classes say each token by: its own theme variable's (--color-ink gives bg-ink), and one
// the theme points at it (colors: { ink: 'var(--acme-ink)' }, or --color-ink: var(--acme-ink)). → Map(id → [{ ns, name }])
function utilities(dir, css, tokens) {
  const out = new Map();
  if (!usesTailwind(css, dir)) return out;
  const theme = projectTheme(dir, css);
  for (const t of tokens) {
    const names = [], m = /^--(font-weight|inset-shadow|drop-shadow|[a-z]+)-([\w-]+)$/.exec(t.id);
    if (m && utilityTakes(null, m[1])) names.push({ ns: m[1], name: m[2] });
    for (const [ns, byValue] of theme) for (const n of byValue.get(`var(${t.id.toLowerCase()})`) ?? []) names.push({ ns, name: n });
    if (names.length) out.set(t.id, names.filter((x, i) => names.findIndex((y) => y.ns === x.ns && y.name === x.name) === i));
  }
  return out;
}
// The same tokens with what a product's own theme calls them. texts: its stylesheets.
export function inProduct(tokens, dir, texts = []) {
  const css = texts.filter((t) => /@theme\b|tailwind/.test(t)).join('\n');
  if (!dir || !usesTailwind(css, dir)) return tokens;
  const more = utilities(dir, css, [...tokens, ...tokens.map((t) => t.use).filter(Boolean)]), join2 = (a, b = []) => [...a, ...b.filter((x) => !a.some((y) => y.ns === x.ns && y.name === x.name))];
  return tokens.map((t) => ({ ...t, utilities: join2(t.utilities, more.get(t.id)), useUtilities: t.use ? join2(t.useUtilities, more.get(t.use.id)) : [] }));
}

// ── The uses in one file ──────────────────────────────────────────────────────────────────────────────────────────
// The word a use is for, whatever line it stands on: the property it is given to, or the utility.
const NOISE = /^(?:var|tokens?|theme|vars?|props?|styles?|\$theme)$/i;
const kindAt = (t, i) => (t.slice(Math.max(0, i - 120), i).match(/[A-Za-z_][\w-]*/g) ?? []).filter((w) => !NOISE.test(w)).pop()?.toLowerCase() ?? '';
export function usesIn(text, file, token) {
  const raw = String(text ?? '');
  if (!raw || raw.length > WRITTEN) return [];
  const sheet = STYLE.test(file), t = bare(raw, !/\.(css|pcss|html?)$/i.test(file)), found = new Map();
  const put = (at, u) => { if (![...found.values()].some((x) => at < x.end && at + u.wrote.length > x.at)) found.set(at, { at, end: at + u.wrote.length, ...u }); };
  for (const f of token.forms) {
    const variable = /^(--|[$@])/.test(f);
    if (sheet && !variable) continue;   // .acme.ink in a stylesheet is two classes
    if (variable ? !t.includes(f) : !t.toLowerCase().includes(f.toLowerCase())) continue;
    for (const m of t.matchAll(new RegExp(`(?<![\\w-])${esc(f)}(?![\\w-])`, variable ? 'g' : 'gi'))) {
      const after = t.slice(m.index + m[0].length, m.index + m[0].length + 60), before = t.slice(Math.max(0, m.index - 40), m.index);
      // What gives the name a value is no use of it: a declaration, an object's key, @property, setProperty().
      if (variable && /^\s*["'`]?\s*:(?!:)/.test(after) && !/\?\s*["'`]?$/.test(before)) continue;
      if (/(?:@property\s+|(?:set|remove)Property\(\s*["'`])$/.test(before)) continue;
      // acme.ink.hover is another token, where the system has one of that name.
      const next = f.includes('.') ? /^\.(\w+)/.exec(after)?.[1]?.toLowerCase() : null;
      if (next && [...token.deeper].some((n) => n === `${f.toLowerCase()}.${next}` || n.startsWith(`${f.toLowerCase()}.${next}.`))) continue;
      put(m.index, { kind: kindAt(t, m.index), form: f.startsWith('--') ? 'var' : variable ? f[0] : f.includes('.') ? 'path' : 'word', wrote: m[0] });
    }
  }
  for (const u of token.utilities ?? []) {
    if (!t.includes(`-${u.name}`)) continue;
    for (const m of t.matchAll(new RegExp(`(?<![\\w-])-?([a-z]+(?:-[a-z]+)*)-${esc(u.name)}(?![\\w-])`, 'g'))) {
      if (!utilityTakes(m[1], u.ns) || (sheet && !/@apply\s[^;{}]*$/.test(t.slice(Math.max(0, m.index - 400), m.index)))) continue;
      put(m.index, { kind: m[1], form: 'utility', wrote: m[0], prefix: m[1], ns: u.ns });
    }
  }
  return [...found.values()].sort((a, b) => a.at - b.at).map(({ end, ...u }) => ({ ...u, line: t.slice(0, u.at).split('\n').length }));
}
// The token to use instead, written as that place writes it.
export function writeInstead(token, use) {
  const to = token.use;
  if (!to) return null;
  const bareName = to.id.replace(/^--/, '');
  if (use.form === 'utility') { const u = token.useUtilities.find((x) => x.ns === use.ns) ?? token.useUtilities.find((x) => utilityTakes(use.prefix, x.ns)); return u ? `${use.prefix}-${u.name}` : `${use.prefix}-(${to.id})`; }
  if (use.form === '$' || use.form === '@') return `${use.form}${bareName}`;
  if (use.form === 'path' && to.side === 'file') return to.name;
  if (use.form === 'word') return wordsIn(to.name).map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w)).join('');
  return `var(${to.id})`;
}

// ── A product's files ─────────────────────────────────────────────────────────────────────────────────────────────
function filesIn(dir, keep = () => true) {
  const files = [], unread = [], built = leftOutOfGit(dir);
  const walk = (d) => {
    let list; try { list = readdirSync(d, { withFileTypes: true }); } catch { unread.push(slashed(relative(dir, d)) || '.'); return; }
    for (const e of list.sort((a, b) => byName(a.name, b.name))) {
      const p = join(d, e.name), rel = slashed(relative(dir, p));
      if (built.has(p) || e.name.startsWith('.') || (!e.isDirectory() && !e.isFile())) continue;
      if (e.isDirectory()) { if (!SKIP.test(e.name) && !isTestFolder(e.name) && keep(`${rel}/`)) walk(p); continue; }
      if (!writes(rel) || !keep(rel)) continue;
      try { files.push({ file: rel, text: readFileSync(p, 'utf8') }); } catch { unread.push(rel); }
    }
  };
  walk(dir);
  return { files, unread };
}
// The places to read: each product, and the system itself, whose own components may take the token up as well.
function placesOf(ROOT, cfg) {
  const own = ownFiles(ROOT, cfg), listed = productsOf(ROOT, cfg).filter((p) => !p.dir || resolve(p.dir) !== resolve(ROOT));
  // Every other folder whose files are no part of the system (code-roots.mjs, ofAProduct) is read as well, or a use there
  // would be nobody's: an app inside the repository that nobody listed, one beside it, one the setup names.
  const inside = (dir, d) => !slashed(relative(resolve(d), dir)).startsWith('..'), theme = [cfg.paths?.themeCSS ?? []].flat().map((t) => resolve(ROOT, t)), places = [...listed];
  const named = [...(Array.isArray(cfg.codeRoots) ? cfg.codeRoots : []), ...(Array.isArray(cfg.paths?.plugins) ? cfg.paths.plugins : []).filter((p) => typeof p === 'string').map((p) => appDir(cfg, p))].filter((d) => typeof d === 'string' && d);
  for (const dir of [...Object.values(appsInside(ROOT)), ...Object.values(dirsBeside(ROOT)), ...named].map((d) => resolve(ROOT, d))) {
    if (inside(resolve(ROOT), dir) || theme.some((t) => inside(t, dir)) || places.some((p) => p.dir && inside(dir, p.dir))) continue;
    places.push({ name: places.some((p) => p.name === basename(dir)) ? slashed(relative(ROOT, dir)) : basename(dir), dir });
  }
  // A folder of a product the team names as the system's own is read with the system, once.
  const out = places.map((p) => ({ name: p.name, dir: p.dir, read: () => filesIn(p.dir, (f) => f.endsWith('/') || !own(slashed(relative(ROOT, join(p.dir, f))))) }));
  const system = () => {
    const r = filesIn(ROOT, (f) => own(f));
    const tokens = tokenSet(tokenFilesOf(ROOT, cfg).filter((f) => own(f.file)));
    return { ...r, aliases: tokens };
  };
  return [{ name: SYSTEM, dir: ROOT, read: system }, ...out];
}
// A token of the system's own files that points at it takes it up too. → { file: [use] }
function aliasUses(token, set) {
  const out = {};
  for (const n of token.names) for (const from of set?.refs.get(n) ?? []) for (const at of set.tokens.get(from) ?? []) (out[at.file] ??= []).push({ at: 0, line: at.line, kind: from, form: 'path', wrote: `{${n}}` });
  return out;
}

// ── The record, and what is new against it ────────────────────────────────────────────────────────────────────────
// A file by the words in it, so one renamed or moved is known: the smallest of their hashes, a fixed few.
// Two rules of one line share var and the token's own name: fewer than FEW words alike say nothing.
const SIZE = 24, WIDTH = 6, FEW = 4;
export function sketch(text) {
  const words = new Set(String(text).match(/[A-Za-z_][\w-]{2,}/g) ?? []);
  return [...words].map((w) => createHash('sha1').update(w).digest('hex').slice(0, WIDTH)).sort().slice(0, SIZE).join('');
}
const marks = (s) => new Set(String(s ?? '').match(new RegExp(`.{${WIDTH}}`, 'g')) ?? []);
export function alike(a, b) {
  const x = marks(a), y = marks(b), all = [...new Set([...x, ...y])].sort().slice(0, SIZE);
  const both = all.filter((h) => x.has(h) && y.has(h)).length;
  return both < FEW ? 0 : both / all.length;
}
const base = (f) => f.split('/').pop();

// was: { file: [kind] } on the day of the record, seen: { file: sketch } then. now: { file: [use] }, here: { file: text | sketch fn }
// every file of the product now, so a file that is gone is told from one that only lost its uses.
// → { fresh: { file: [use] }, kept: { file: [use] }, had: { file: n } }
export function newUses(was = {}, now = {}, { seen = {}, here = new Map() } = {}) {
  const fresh = {}, kept = {}, had = {}, pool = [], from = new Map();
  // A file that is gone, and one that was not there: the same file when its words are, the most alike first.
  const gone = Object.keys(was).filter((f) => !here.has(f)), added = Object.keys(now).filter((f) => !Object.hasOwn(was, f));
  const pairs = gone.flatMap((g) => added.map((a) => ({ g, a, like: alike(seen[g], sketch(here.get(a) ?? '')), same: base(g) === base(a) })))
    .filter((p) => p.like >= (p.same ? 0.2 : 0.5)).sort((x, y) => y.like - x.like || y.same - x.same || byName(x.g, y.g) || byName(x.a, y.a));
  const taken = new Set();
  for (const p of pairs) if (!from.has(p.a) && !taken.has(p.g)) { from.set(p.a, p.g); taken.add(p.g); }
  const over = [];
  for (const [file, uses] of Object.entries(now)) {
    const then = from.get(file) ?? file, left = [...(was[then] ?? [])], rest = [];
    had[file] = left.length;
    kept[file] = [];
    for (const u of uses) { const i = left.indexOf(u.kind); if (i >= 0) { left.splice(i, 1); kept[file].push(u); } else rest.push(u); }
    for (const u of rest) if (left.length) { left.shift(); kept[file].push(u); } else over.push({ file, u });
    pool.push(...left);
  }
  for (const f of Object.keys(was)) if (!Object.hasOwn(now, f) && !taken.has(f)) pool.push(...was[f]);
  // One more than the file had: the one that left another place of the product for the same kind of place moved here.
  for (const { file, u } of over) { const i = pool.indexOf(u.kind); if (i >= 0) { pool.splice(i, 1); kept[file].push(u); } else (fresh[file] ??= []).push(u); }
  return { fresh, kept: Object.fromEntries(Object.entries(kept).filter(([, l]) => l.length)), had };
}

export const readLeaving = (ROOT) => { const r = json(join(ROOT, LEAVING_FILE)); return r && typeof r.tokens === 'object' && r.tokens ? r : null; };
const write = (ROOT, rec) => writeFileSync(join(ROOT, LEAVING_FILE), `${JSON.stringify({ version: 1, $description: 'The tokens kept out of new work, and the places that used each one when that was set, by product and file. Written by --token-leaving: commit it.', ...rec }, null, 2)}\n`);
const inOrder = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => byName(a, b)));

// What a kept answer names a new use by: never its line, which moves.
export const keptWhat = (f) => (f.kind === 'token-leaving-new-use' ? `${f.token} in ${f.product}, ${f.file}` : `${f.token} ${f.says}`);

// record: 'first' keeps what is there for a token with no record yet, 'again' also takes up a product that was not read that
// day and drops what has gone since, and false writes nothing. A new use never enters the record by either.
// state: 'none' (no token is on its way out), 'compared', 'partial' (something could not be told).
export async function tokenLeaving(ROOT, cfg = {}, { record = false, today = new Date().toISOString().slice(0, 10) } = {}) {
  const tokens = leavingTokens(ROOT, cfg), rec = readLeaving(ROOT), findings = [], unread = [], unrecorded = [];
  if (!tokens.length) {
    // The step was taken back, or the token is deprecated now: its record has served.
    const wrote = !!record && !!rec && Object.keys(rec.tokens).length > 0;
    if (wrote) write(ROOT, { tokens: {}, files: {} });
    return { state: 'none', tokens: [], findings: [], fresh: [], advice: [], unread, unrecorded, kept: [], wrote };
  }
  const next = { tokens: {}, files: {} };
  for (const t of tokens) {
    const held = rec?.tokens[t.id];
    next.tokens[t.id] = { name: t.name, since: held?.since ?? today, products: { ...(held?.products ?? {}) } };
    if (t.without) findings.push({ kind: 'token-leaving-no-replacement', level: 'advice', token: t.name, file: t.file, line: t.line, says: `is kept out of new work and ${t.without}`, todo: 'Name the token to use instead beside it' });
  }
  const places = placesOf(ROOT, cfg), totals = new Map(tokens.map((t) => [t.id, 0]));
  for (const p of places) {
    if (!p.dir || !existsSync(p.dir)) { unread.push({ product: p.name, why: 'its code is not on this computer' }); if (rec?.files?.[p.name]) next.files[p.name] = rec.files[p.name]; continue; }
    const { files, unread: missed, aliases } = p.read(), here = new Map(files.map((f) => [f.file, f.text]));
    if (missed.length) unread.push({ product: p.name, why: `${count(missed.length, 'file', 'files')} could not be read (${missed.slice(0, 3).join(', ')})` });
    const seen = { ...(rec?.files?.[p.name] ?? {}) }, mine = inProduct(tokens, p.dir, files.filter((f) => STYLE.test(f.file)).map((f) => f.text)), sketches = {};
    for (const t of mine) {
      const now = Object.fromEntries(files.map((f) => [f.file, usesIn(f.text, f.file, t)]).filter(([, l]) => l.length));
      for (const [f, l] of Object.entries(aliasUses(t, aliases))) { now[f] = [...(now[f] ?? []), ...l]; here.set(f, here.get(f) ?? ''); }
      const n = Object.values(now).reduce((k, l) => k + l.length, 0), entry = next.tokens[t.id], held = entry.products[p.name];
      totals.set(t.id, totals.get(t.id) + n);
      const keep = (uses, at, more = {}) => {
        entry.products[p.name] = { at, files: inOrder(Object.fromEntries(Object.entries(uses).map(([f, l]) => [f, l.map((u) => u.kind)]))), ...more };
        for (const f of Object.keys(uses)) sketches[f] = sketch(here.get(f) ?? '');
      };
      if (!held) {
        // The first record of the token takes every product read. One that had none that day has none to tell apart.
        const first = !rec?.tokens[t.id];
        if ((first && record) || record === 'again' || (!n && record)) keep(now, today, missed.length ? { unread: missed } : {});
        else if (n) unrecorded.push({ token: t.name, product: p.name, uses: n, first });
        continue;
      }
      // A file that could not be read that day may have held its uses already.
      const blind = new Set((held.unread ?? []).filter((f) => now[f])), sure = Object.fromEntries(Object.entries(now).filter(([f]) => !blind.has(f)));
      for (const f of blind) unrecorded.push({ token: t.name, product: p.name, uses: now[f].length, file: f });
      const r = newUses(held.files, sure, { seen, here });
      for (const [file, uses] of Object.entries(r.fresh)) for (const u of uses) findings.push({ kind: 'token-leaving-new-use', level: 'advice', token: t.name, id: t.id, product: p.name, file, line: u.line, wrote: u.wrote, use: writeInstead(t, u), had: r.had[file] ?? 0, since: entry.since,
        says: `is used at ${file}:${u.line}, which was not there on ${entry.since}` });
      if (record === 'again' && !missed.length) keep({ ...r.kept, ...Object.fromEntries([...blind].map((f) => [f, now[f]])) }, held.at);
    }
    next.files[p.name] = { ...Object.fromEntries(Object.entries(seen).filter(([f]) => Object.values(next.tokens).some((t) => t.products[p.name]?.files[f]))), ...sketches };
  }
  for (const k of Object.keys(next.files)) { if (Object.keys(next.files[k]).length) next.files[k] = inOrder(next.files[k]); else delete next.files[k]; }
  const same = rec && JSON.stringify([rec.tokens, rec.files]) === JSON.stringify([next.tokens, next.files]);
  const wrote = !!record && !same;
  if (wrote) write(ROOT, next);
  noteFired('token-leaving.mjs', findings);

  const { readKept, keptKey } = await import('./kept.mjs'), byKey = new Map(readKept(ROOT).filter((d) => d.check === KEPT_CHECK).map((d) => [d.key, d]));
  const kept = [], open = [];
  for (const f of findings) { const d = byKey.get(keptKey(`${KEPT_CHECK} :: ${keptWhat(f)}`)); if (d) kept.push({ ...f, reason: d.reason, by: d.by ?? null }); else open.push(f); }
  return { state: unread.length || unrecorded.length ? 'partial' : 'compared', products: places.length - 1,
    tokens: tokens.map((t) => ({ name: t.name, id: t.id, use: t.use?.name ?? null, since: next.tokens[t.id].since, uses: totals.get(t.id), file: t.file, line: t.line })),
    findings: open, fresh: open.filter((f) => f.kind === 'token-leaving-new-use'), advice: open.filter((f) => f.kind !== 'token-leaving-new-use'), unread, unrecorded, kept, wrote };
}

// ── What a run prints ─────────────────────────────────────────────────────────────────────────────────────────────
export function leavingLines(r, { top = Infinity } = {}) {
  if (r.state === 'none') return ['No token is on its way out: none says it is not for new work.'];
  const out = [], more = (list) => { if (list.length > top) out.push(`  and ${list.length - top} more`); };
  out.push(`${count(r.tokens.length, 'token')} on ${r.tokens.length === 1 ? 'its' : 'their'} way out:`);
  for (const t of r.tokens.slice(0, top)) out.push(`  • ${t.name}${t.use ? `, replaced by ${t.use}` : ''}: ${t.uses ? `used in ${count(t.uses, 'place')}` : 'used nowhere that was read'}, since ${t.since}`);
  more(r.tokens);
  if (r.fresh.length) {
    out.push(`⚠️  ${count(r.fresh.length, 'new use')}, added after the step was set:`);
    for (const f of r.fresh.slice(0, top)) out.push(`  ✗ ${f.product === SYSTEM ? '' : `${f.product}: `}${f.file}:${f.line} uses ${f.wrote}${f.had ? ` (the file had ${f.had} already)` : ''}. ${f.use ? `Write ${f.use}` : 'The team names nothing to use instead yet'}.`);
    more(r.fresh);
  } else if (r.state === 'compared') out.push(`✅ Nothing uses ${r.tokens.length === 1 ? 'it' : 'them'} in a place that was not there already.`);
  for (const f of r.advice.slice(0, top)) out.push(`  • ${f.token} ${f.says} (${f.file}${f.line ? `:${f.line}` : ''}). ${f.todo}.`);
  for (const u of r.unread) out.push(`! Could not tell for ${u.product}: ${u.why}.`);
  const first = r.unrecorded.filter((u) => u.first), late = r.unrecorded.filter((u) => !u.first);
  if (first.length) out.push(`! What used ${[...new Set(first.map((u) => u.token))].slice(0, 3).join(', ')} is not kept yet, so a new use cannot be told: run rms-design-system-engine --token-leaving and commit ${LEAVING_FILE}.`);
  for (const u of late.slice(0, top)) out.push(`! ${u.product} uses ${u.token} in ${count(u.uses, 'place')}${u.file ? ` of ${u.file}` : ''}, and was not read on the day of the record, so old and new cannot be told apart. --token-leaving --record keeps them as they are now.`);
  if (r.kept.length) out.push(`✋ ${count(r.kept.length, 'new use')} kept on purpose: ${r.kept.slice(0, 3).map((k) => `${k.token} (${k.reason})`).join(', ')}${r.kept.length > 3 ? ` and ${r.kept.length - 3} more` : ''}`);
  if (r.wrote) out.push(`Kept what is there now in ${LEAVING_FILE}: commit it.`);
  return out;
}

// ── One edit ──────────────────────────────────────────────────────────────────────────────────────────────────────
// What left the other files of the same repository since the last commit: a use cut there and put here moved.
function leftElsewhere(abs, token) {
  const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] });
  const out = [];
  try {
    let at = dirname(abs); while (!existsSync(at)) at = dirname(at);
    const top = git(['rev-parse', '--show-toplevel'], at).trim(), self = slashed(join(git(['rev-parse', '--show-prefix'], at).trim(), relative(at, abs)));
    for (const f of git(['diff', '--name-only', '--no-renames', '--diff-filter=MD', '-z', 'HEAD'], top).split('\0').filter((x) => x && writes(x))) {
      const p = join(top, f);
      if (f === self) continue;
      const was = usesIn(git(['show', `HEAD:${f}`], top), f, token).map((u) => u.kind);
      if (!was.length) continue;
      for (const u of existsSync(p) ? usesIn(readFileSync(p, 'utf8'), f, token) : []) { const i = was.indexOf(u.kind); was.splice(i >= 0 ? i : 0, 1); }
      out.push(...was);
    }
  } catch { /* no git here: only the file itself is compared */ }
  return out;
}
// before: the file's texts before the edit (as committed, and as it stood), the one that held most counts. added: the lines
// it adds. abs: the file on disk, for what left the files beside it. → [{ line, text, token, use }]
export function newInEdit({ before = [], after = '', added = [], file = '', abs = null }, tokens = []) {
  const out = [], mine = new Set(added), lines = String(after).split('\n');
  for (const t of tokens) {
    const now = usesIn(after, file, t);
    if (!now.length) continue;
    const then = before.map((b) => usesIn(b, file, t).map((u) => u.kind)).sort((a, b) => b.length - a.length)[0] ?? [];
    let over = now.length - then.length;
    if (over <= 0) continue;
    // The ones unlike any it had come first, then the last ones.
    const left = [...then], unlike = [], like = [];
    for (const u of now) { const i = left.indexOf(u.kind); if (i >= 0) { left.splice(i, 1); like.push(u); } else unlike.push(u); }
    let may = [...unlike, ...like.reverse()].filter((u) => mine.has(lines[u.line - 1])).slice(0, over);
    if (may.length && abs) { const moved = leftElsewhere(abs, t); may = may.filter((u) => { const i = moved.indexOf(u.kind); if (i >= 0) moved.splice(i, 1); return i < 0; }); }
    for (const u of may) {
      const use = writeInstead(t, u);
      out.push({ line: u.line, token: t.name, use, text: `${u.form === 'var' ? `var(${t.id})` : u.wrote} is on its way out and not for new work; ${use ? `use ${use}` : 'the team names nothing to use instead yet, so ask the person which token to use'}` });
    }
  }
  return out.sort((a, b) => a.line - b.line);
}

// Every name they go by, for a place that proposes a token by the name its own file gives it (contrast-fix.mjs,
// token-match.mjs). Nothing readable keeps none out.
export function leavingNamesIn(ROOT, cfg = {}) {
  try { return new Set(leavingTokens(ROOT, cfg).flatMap((t) => [t.id, t.id.replace(/^--/, ''), ...t.names])); } catch { return new Set(); }
}
// Whether a token may be offered to an agent, by any of its names.
export function offerable(tokens = []) {
  const not = new Set(tokens.flatMap((t) => [t.id, ...t.names]));
  return (name) => !not.has(name);
}
