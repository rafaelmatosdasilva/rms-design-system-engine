// own-format-files.mjs - the files each theme's tokens are kept in, read from the project for own-format.mjs: what a theme is
// handed back in, under the name the team knows it by, ready to take that file's place.
//
//   ownFormat(ROOT, cfg, brands)  → { sys, themes: { key: { files } | { why } }, script: { key: ['--x'] } }
//       '' the system's own theme. files: [{ path, text, theme, only?, mode? }], as own-format.mjs reads them
//       why: 'none'    no file of it in the project          'hosted'  the engine wrote it from an address
//            'moved'   a scan found it published another way
//            'built'   a build writes it, from a source that is not in the project
//            'script'  a build writes it, and a script works its values out
//            'large'   too large for the page
//   ownOfFigma(ROOT, cfg, vars)  → { files: [{ path, text }], changed, absent: ['--x'], left } | { why }
//       the system's own files with Figma's values where they say another (control-center-data.mjs allVariables)
//   ownData(ROOT, cfg, brands, o) → what the page holds of all this (own-offer.mjs): { axes, themes, files, script }
//       o: { sheets: the stylesheets the page has already, which are never carried twice; made: { key: { mode: { '--x': value } } }
//       what a theme kept in Figma alone sets, whose file is written here, new }
//   menuOf(data, brands)         → what a menu of token files says of each theme
//   WHY                          → { why: what it means, in words }
//
// A file a build writes is never handed back: the next build would write over it. The source it is made from is found by
// what it holds (every token's own value, in every mode), not by its name. A file outside the project is never read into
// the page, nor its path said.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { slashed } from './shown-path.mjs';
import { OUT_DIR } from './names.mjs';
import { madeIn } from './made-pages.mjs';
import { EXPORT_MARK } from './token-exports.mjs';
import { builtFilesOf } from './built-token-check.mjs';
import { keyOf, themeParts, namedIn } from './theme-parts.mjs';
import { bookFor, ownEdit, ownNew, newPath, readFiles, sourcesOf, systemOf } from './own-format.mjs';
import { cellBook, cellEdit, isCells } from './own-cells.mjs';
import { hostedSet, keptPath } from './hosted-tokens.mjs';
import { sameToken } from './code-led-tokens.mjs';
import { modeBlock } from './build-list.mjs';
import { isTestFolder } from './test-files.mjs';
import { resolveNamingSpec, tokenToVar } from './naming-convention.mjs';

const MAX = 400000, HOSTED = /^\s*\/\*\s*(Written by rms-design-system-engine|From https?:)/;
const GENERATED = /do not edit|auto-?generated|@generated|generated (?:by|from|automatically|file)|this file (?:is|was) generated/i;
const BUILT_IN = /^(build|dist|out|output|generated|compiled|public|www)([-_.].*)?$/i, SKIP = /^(node_modules|coverage|storybook-static|vendor|fixtures)$/i;
const skipped = (name) => SKIP.test(name) || isTestFolder(name);

// A mode that is a media query under a name of its own is that query (build-list.mjs says which).
const asQuery = (s) => { const q = /-media$/.test(s) && s !== 'dark-media' ? /^@media (.+?) \{/.exec(modeBlock(s).open) : null; return q ? `media:${q[1]}` : s; };
export function axesOf(cfg = {}) { return [cfg.figma?.modes ?? [], ...(cfg.figma?.collections ?? []).map((c) => c.modes ?? [])].map((a) => a.map((m) => ({ name: m.name ?? m.snapshotKey, ...(m.snapshotKey ? { snapshotKey: m.snapshotKey } : {}), cssSelector: asQuery(m.cssSelector ?? 'root') }))).filter((a) => a.length); }

// Every file of the project that may be the source of a build: token files in JSON, and SCSS that declares variables.
function candidates(ROOT, cfg) {
  const out = [], own = new Set([resolve(ROOT, OUT_DIR), resolve(ROOT, cfg.contracts?.out ?? 'contracts')]), listed = [cfg.paths?.tokenFiles ?? []].flat().filter(Boolean).map((f) => resolve(ROOT, f));
  const read = (abs, sure) => {
    const kind = extname(abs).toLowerCase(); if (kind !== '.json' && kind !== '.scss') return;
    try { if (statSync(abs).size > 2 * 1024 * 1024) return; const text = readFileSync(abs, 'utf8'); if (text.includes(EXPORT_MARK) || GENERATED.test(text.slice(0, 600))) return; if (sure || (kind === '.json' ? /"\$?value"\s*:/.test(text) : /--[\w-]+\s*:|\$[\w-]+\s*:/.test(text))) out.push({ path: slashed(relative(ROOT, abs)), text }); } catch { /* not read: not a source */ }
  };
  if (listed.length) { for (const f of listed) if (inside(ROOT, f)) read(f, true); return out; }
  const go = (dir, depth) => {
    if (depth > 9 || out.length >= 400) return;
    let names; try { names = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    const made = madeIn(dir, names);
    for (const n of names) { const abs = join(dir, n.name); if (made.has(n.name) || n.name.startsWith('.') || own.has(abs) || n.isSymbolicLink()) continue; if (n.isDirectory()) { if (!skipped(n.name) && !BUILT_IN.test(n.name)) go(abs, depth + 1); } else if (!/^(package|tsconfig|composer)|\.snapshot\.json$|\.stories\./i.test(n.name)) read(abs, false); }
  };
  go(resolve(ROOT), 0); return out;
}
const inside = (ROOT, abs) => { const r = relative(resolve(ROOT), abs); return !!r && !isAbsolute(r) && !slashed(r).startsWith('../'); };

export function ownFormat(ROOT, cfg = {}, brands = []) {
  const axes = axesOf(cfg), modes = axes.flat(), themes = brands.map((b) => ({ key: keyOf(b.key), name: b.name ?? b.key })), sys = systemOf({ axes, themes: themes.map(({ key, name }) => ({ key, name })) });
  let builtSet = null; const isBuilt = (abs, text) => GENERATED.test(text.slice(0, 600)) || slashed(relative(resolve(ROOT), dirname(abs))).split('/').some((p) => BUILT_IN.test(p)) || (builtSet ??= new Set(builtFilesOf(ROOT, cfg).built.map((f) => resolve(ROOT, f.file)))).has(abs);
  // The published stylesheets the engine's one copy was made from, as they were taken: only while the copy still says the same.
  const hostedOf = (abs, text) => { let kept = null; try { const k = JSON.parse(readFileSync(keptPath(abs), 'utf8')); if (k.gone) return { why: 'moved' }; kept = hostedSet(k, text); } catch { /* not kept yet */ } return kept ? { path: slashed(relative(resolve(ROOT), abs)), text, set: kept, built: false } : { why: 'hosted' }; };
  const read = (f) => {
    if (typeof f !== 'string' || /^https?:\/\//.test(f)) return { why: 'hosted' };
    const abs = resolve(ROOT, f); if (!/\.(css|scss|less|json)$/i.test(abs) || !inside(ROOT, abs) || !existsSync(abs)) return { why: 'none' };
    const text = readFileSync(abs, 'utf8'); if (HOSTED.test(text)) return hostedOf(abs, text);
    return { path: slashed(relative(resolve(ROOT), abs)), text, built: isBuilt(abs, text) };
  };
  // Each theme's stylesheets as the project lists them. One that declares no token (a reset, a page's rules) is none.
  const says = (r) => !r.text || extname(r.path) === '.json' || readFiles([{ ...r, theme: '' }], sys)[0].slots.length > 0;
  const own = [].concat(cfg.paths?.themeCSS ?? []).map(read), sheets = { '': own.filter(says).map((r) => ({ ...r, theme: '' })) };
  const css = [].concat(cfg.brands?.css ?? []).map((f) => ({ ...read(f), listed: f }));
  for (const t of themeParts(css.filter((r) => r.text).map((r) => ({ name: basename(r.path), css: r.text, source: r.path, r })), { modes })) {
    const b = themes.find((x) => x.key === keyOf(t.name) || keyOf(x.name) === keyOf(t.name)); if (!b) continue;
    for (const p of t.parts) (sheets[b.key] ??= []).push({ ...p.file.r, theme: b.key, ...(p.only ? { only: b.key } : {}), ...(p.mode ? { mode: p.mode } : {}) });
  }
  for (const b of themes) {
    if (sheets[b.key]) continue;
    // A theme the system's own stylesheet holds, under its name; else one listed that could not be read.
    const within = own.filter((r) => r.text && [...r.text.matchAll(/([^{};]+)\{/g)].some((m) => namedIn(m[1], modes).includes(b.key)));
    sheets[b.key] = within.length ? within.map((r) => ({ ...r, theme: b.key, only: b.key })) : css.filter((r) => r.why && keyOf(basename(String(r.listed)).replace(/\.\w+$/, '')) === b.key);
  }
  let all = null; const sources = () => (all ??= candidates(ROOT, cfg));
  const whose = (path) => { const words = path.replace(/\.(tokens\.)?\w+$/, '').split('/').flatMap((p) => [keyOf(p.replace(/^_/, '')), ...p.split('.').map(keyOf)]); return themes.find((t) => words.includes(t.key))?.key ?? ''; };
  const out = { sys, themes: {}, script: {} };
  for (const [key, list] of Object.entries(sheets)) {
    const good = list.filter((r) => r.text);
    if (!good.length) { out.themes[key] = { why: list[0]?.why ?? 'none' }; continue; }
    // Published at an address, one whole file a mode: handed back as those files, each by its own name. One alone is a file
    // like any other. Beside files of the project's own there is no one way to say which of them a token belongs in.
    const sets = good.filter((r) => r.set);
    if (sets.length) {
      const [{ set, path, text }] = sets; if (good.length > 1) { out.themes[key] = { why: 'hosted' }; continue; }
      out.themes[key] = [...set.map((f) => f.text), text].some((t) => t.length > MAX) ? { why: 'large' } : set.length === 1 ? { files: set.map(({ path: p, text: t }) => ({ path: p, text: t, theme: key })) } : { files: set.map((f) => ({ ...f, theme: key })), merged: [{ path, text, theme: key }] };
      continue;
    }
    let files = good.filter((r) => !r.built).map(({ built, listed, why, ...f }) => f);
    if (files.length < good.length) {
      const built = good.filter((r) => r.built), system = (sheets[''] ?? []).filter((r) => r.text);
      const from = ['.json', '.scss'].map((kind) => { const c = sources().filter((f) => extname(f.path) === kind).map((f) => ({ ...f, theme: whose(f.path) })); return c.length ? { c, ...sourcesOf(c, built, { sys, theme: key, system }) } : null; }).filter(Boolean).sort((a, b) => a.script.length - b.script.length)[0];
      const right = from ? from.of - from.script.length : 0;
      if (!from || right < from.of / 2) { out.themes[key] = { why: right ? 'script' : 'built' }; continue; }
      const its = from.c.filter((f) => from.files.includes(f.path) && (f.theme === key || key === ''));
      // Every value it changes is in the system's own source: a theme with no source of its own is not handed another's.
      if (!its.length) { out.themes[key] = { why: 'built' }; continue; }
      files = [...files, ...its]; if (from.script.length) out.script[key] = from.script;
    }
    out.themes[key] = files.some((f) => f.text.length > MAX) ? { why: 'large' } : { files };
  }
  return out;
}

export const WHY = {
  none: 'the project has no token file for it',
  hosted: 'it is published at an address, and the project keeps no copy of its files. Take the hosted token stylesheets again',
  moved: 'it is published another way than when the project took its copy. Take the hosted token stylesheets again',
  built: 'a build makes it, and its source is not in the project',
  script: 'a script works its values out, so no file says them',
  large: 'its file is too large',
};

// What a menu says of each theme before its files are made, by the theme's own key ('' the system's own):
// → { key: { path | many: how many files, fresh: the name of a new theme's file made from it, or '' for several } | { why } }
export function menuOf(data, brands = []) {
  const said = (key) => {
    const own = data.themes[key], t = own?.over ? { ...data.themes[''], over: true } : own; if (!t?.files) return { why: `${(WHY[t?.why] ?? WHY.none)[0].toUpperCase()}${(WHY[t?.why] ?? WHY.none).slice(1)}` };
    const one = t.files.length === 1 && t.files[0].path, of = { key, name: data.list.find((x) => x.key === key)?.name ?? '' };
    return { ...(one ? { path: one } : { many: t.files.length }), fresh: one && !isCells(t.files) ? newPath(one, of, '{slug}').split('/').pop() : '' };
  };
  return Object.fromEntries([['', said('')], ...brands.map((b) => [b.key, said(keyOf(b.key))])]);
}

export function ownOfFigma(ROOT, cfg, vars) {
  const own = ownFormat(ROOT, cfg, []), t = own.themes['']; if (!t.files) return { why: t.why };
  const spec = resolveNamingSpec(cfg), names = {}, toVar = new Map(vars.map((v) => [v.figma, v.var ?? tokenToVar(v.figma, spec)])); for (const v of vars) names[toVar.get(v.figma)] ??= v.figma;
  const all = Object.keys(names), cells = isCells(t.files), book = cells ? cellBook(t.files, own.sys) : bookFor(t.files, own.sys, '', all, names), modeOf = (n) => own.sys.modes.find((m) => keyOf(m.name) === keyOf(n) || (m.snapshotKey && keyOf(m.snapshotKey) === keyOf(n)))?.name;
  const changes = {}, absent = [];
  for (const v of vars) {
    const n = toVar.get(v.figma); if (!book.find(n)) { absent.push(n); continue; }
    // A token of one value has it in every mode: said once where the file says it once.
    const single = (v.values ?? []).length === 1, every = single ? own.sys.axes[0].filter((m) => m.cssSelector !== 'root' && book.value(n, m.name) === book.value(n, own.sys.modes.find((x) => x.cssSelector === 'root')?.name)).map((m) => m.name) : [];
    (v.values ?? []).forEach((value, i) => {
      const said = (v.modes ?? [])[i], root = own.sys.modes.find((m) => m.cssSelector === 'root')?.name, mode = said != null && modeOf(said) || ((v.modes ?? []).length < 2 ? root : null); if (!mode || value == null) return;
      const put = (x) => { for (const m of [mode, ...every]) (changes[m] ??= {})[n] = x; }, at = book.value(n, mode), to = v.aliases?.[i] && toVar.get(v.aliases[i]), now = book.end(n, mode); if (!at) return;
      // The same value said another way (a colour that points at another name for it) is the file's own choice, and stays.
      if (sameToken(now, value)) return;
      if (to && book.find(to)) return put(`var(${to})`);
      // Figma keeps a size as a number: it takes the unit the file gives that token.
      put(/^-?[\d.]+$/.test(String(value)) && /^-?[\d.]+(px|rem|em)$/i.test(now ?? '') ? `${value}px` : String(value));
    });
  }
  const r = cells ? cellEdit(t.files, changes, { sys: own.sys }) : ownEdit(t.files, changes, { sys: own.sys, names, vars: all, system: t.files, script: own.script[''] ?? [] });
  const lost = new Set(r.left.map((l) => l.name));
  return { files: r.files.map(({ path, text }) => ({ path, text })), changed: new Set(Object.values(changes).flatMap(Object.keys).filter((n) => !lost.has(n))).size, absent: [...new Set(absent)], left: r.left, faults: r.faults };
}

const TOTAL = 1200000;   // what one theme's files may weigh together in the page
export function ownData(ROOT, cfg, brands = [], { sheets = {}, made = {}, whole = () => null, names = {} } = {}) {
  const own = ownFormat(ROOT, cfg, brands), system = own.themes['']?.files, cells = isCells(system), themes = {}, vars = Object.keys(names);
  const slim = (f) => { for (const [k, l] of Object.entries(sheets)) { const i = l.findIndex((x) => x.path === f.path && x.text === f.text); if (i >= 0) { const { text, ...rest } = f; return { ...rest, at: [k, i] }; } } return f; };
  for (const [key, t] of Object.entries(own.themes)) {
    let e = t; const changes = made[key];
    // A theme Figma alone has: its first file, in the system's own format.
    if (key && t.why === 'none' && cells) {
      // Published a whole file a mode, it is the system's set with everything that changes under this theme in it.
      const b = brands.find((x) => keyOf(x.key) === key), over = whole(b.key) ?? changes, r = over && cellEdit(system, over, { sys: own.sys, folder: key });
      if (over) { const no = new Set(r.left.map((l) => l.name)), can = Object.fromEntries(Object.entries(over).map(([m, by]) => [m, Object.fromEntries(Object.entries(by).filter(([n]) => !no.has(n)))])); e = no.size && (!Object.values(can).some((by) => Object.keys(by).length) || cellEdit(system, can, { sys: own.sys, folder: key }).left.length) || cellEdit(system, can, { sys: own.sys, folder: key }).faults.length ? { why: 'place' } : { over: can, folder: key }; }
    } else if (key && t.why === 'none' && changes && system) {
      const b = brands.find((x) => keyOf(x.key) === key), r = ownNew(system, changes, { sys: own.sys, theme: key, name: b.name, system, names, vars, script: own.script[''] ?? [] });
      e = r.left.length || r.faults.length || !r.files.length ? { why: 'place' } : { files: r.files.map((f) => ({ ...f, theme: key })), fresh: true };
    }
    if (e.files && e.files.reduce((n, f) => n + f.text.length, 0) > TOTAL) e = { why: 'large' };
    themes[key] = e.files ? { ...e, files: e.files.map((f) => slim({ ...f, theme: f.theme ?? key })), ...(e.merged ? { merged: e.merged.map(slim) } : {}) } : e;
  }
  return { axes: own.sys.axes, list: own.sys.themes, themes, script: own.script };
}
