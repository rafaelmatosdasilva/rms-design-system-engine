// system-packages.mjs - what a design system keeps in packages of its own beside its components: its icons, imported by
// name from an icon package, and its motion, the durations and easings a motion package exports.
//
//   iconImports(files)          → [{ pkg, from, name }], each icon the code imports, once
//   packageIcons(root, files)   → [{ id, file, symbol }], as icon-folder.mjs folderSymbols gives them, sorted by id
//   packagePictograms(root)     → [{ id, svg }] the pictograms a package of its scope keeps as SVG files, sorted by id
//   motionPackages(root)        → the motion packages the system installs from its own scope (@acme/react → @acme/motion)
//   packageMotion(root)         → { durations: [{ name, value, ms }], easings: [{ name, value }], from } or null
//   codeBreakpoints(root, { css, files }) → the breakpoints the code names, wherever it keeps them: its tokens, a map in its
//                                 own source, a package of its own, else the widths its media queries are written with
//   systemBreakpoints(root, cfg) → the same, read from the system's own source (ownSources: never a product's)
//   packageBreakpoints(root)    → [{ value, label, px }] the breakpoints a package of its scope exports, narrowest first
//   packageRadii(root)          → [{ name, px }] the corner radii a package of its scope exports, smallest first
//   packageType(root)           → { style: { size, weight, lh, ls, at: { md: { … } } } } the text styles a package of its scope
//                                 exports, each with what it changes from a breakpoint up
//   packageColours(root)        → [{ name, steps: [[step, hex]] }] the colour ramps a package of its scope exports
//   systemTitle(root, { figmaFile }) → the system's name when its settings give none: as the team writes it, else its package's
//   packageTitle(name)          → a package's name made readable: @acme/react → Acme
//
// The packages are the project's own, installed in it, and are read as its build reads them: loaded in a process apart,
// with a time limit, so one that fails or never ends only leaves its icons or its motion out. An icon is drawn by the
// framework it is written for (React's and Vue's own server renderers), or read from what it holds: its markup, Lit's
// template, a description of its shapes (an object with elem, attrs and content, or a list of [tag, attributes]).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { svgFiles, svgToSymbol, symbolId } from './icon-folder.mjs';
import { timeMs } from './css-values.mjs';
import { breakpointsOf } from './media-widths.mjs';
import { ofAProduct, sourceFiles } from './code-roots.mjs';
import { isStoryFile, isTestFile } from './test-files.mjs';

const ICON_PKG = /(^|[/@-])(icons?|iconify|ng-icons|lucide|feather|heroicons|phosphor|tabler)([/-]|$)/i;
const MAX_ICONS = 600, TIMEOUT = 60000;
const packageOf = (from) => String(from).split('/').slice(0, from.startsWith('@') ? 2 : 1).join('/');

// A package's address is no name to show people: its scope is the system's, and what follows it is said only when it is
// more than the framework it is written for. A name with no scope is kept as written.
export function packageTitle(name) {
  const m = /^@([^/]+)\/(.+)$/.exec(String(name ?? ''));
  if (!m) return String(name ?? '');
  const words = (x) => x.split(/[-_.]+/).filter(Boolean), rest = words(m[2]).filter((w) => !/^(react|vue|angular|lit|svelte|web|components?|ui|core|js|ts|lib|library)$/i.test(w));
  const said = [...words(m[1]), ...rest].join(' ');
  return said.charAt(0).toUpperCase() + said.slice(1);
}

// The name the team writes for its system: words before "Design System" in its package's description, then in its
// README's title, then in its Figma file's name. Taken only when it says a word of the package's own name, so another
// system it mentions (one it is built on) is never taken for it. Else the package's name, made readable.
export function systemTitle(root, { figmaFile = '' } = {}) {
  let pkg = {}; try { pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) ?? {}; } catch { /* no package.json */ }
  const title = packageTitle(pkg.name), GENERIC = /^(design|system|ui|react|vue|angular|lit|web|components?|core|library|kit)$/i;
  const own = String(pkg.name ?? '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !GENERIC.test(w));
  let readme = ''; try { const f = readdirSync(root).find((n) => /^readme\.md$/i.test(n)); if (f) readme = /^#\s+(.+)$/m.exec(readFileSync(join(root, f), 'utf8'))?.[1] ?? ''; } catch { /* none */ }
  for (const text of [pkg.description, readme, figmaFile]) {
    const words = /((?:[\p{Lu}\d][\p{L}\d&'’-]*\s+){1,4})Design System\b/u.exec(String(text ?? ''))?.[1].trim().split(/\s+/) ?? [];
    const from = words.findIndex((w) => own.includes(w.toLowerCase()));
    if (from >= 0) return `${words.slice(from).join(' ')} Design System`;
  }
  return title;
}

// WarningAltFilled → warning-alt-filled, the form a sprite and a folder of files name an icon in.
export const iconId = (name) => String(name).replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2').replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();

// files: [{ file, text }], the system's own code.
export function iconImports(files = []) {
  const out = new Map();
  const add = (from, name) => { const k = `${from}\0${name}`; if (!out.has(k)) out.set(k, { pkg: packageOf(from), from, name }); };
  for (const { text } of files) {
    const t = String(text ?? '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of t.matchAll(/^[ \t]*import\s+(?!type\b)([^;'"]+?)\s+from\s+['"]([^'"]+)['"]/gm)) {
      const [, what, from] = m;
      if (/^[./]/.test(from) || !ICON_PKG.test(from)) continue;
      const braces = /\{([^}]*)\}/.exec(what)?.[1] ?? '';
      for (const part of braces.split(',')) { const n = part.trim(); if (n && !/^type\s/.test(n)) add(from, n.split(/\s+as\s+/)[0].trim()); }
      if (/^[A-Za-z_$][\w$]*\s*(,|$)/.test(what.trim())) add(from, 'default');   // one icon a file: import Add from '…/add'
    }
  }
  return [...out.values()];
}

// Runs this file apart to load the packages: ask → its answer, or null when it failed, was too slow or said nothing.
function readApart(root, ask) {
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--read'], { cwd: root, input: JSON.stringify(ask), encoding: 'utf8', timeout: TIMEOUT, maxBuffer: 64 * 1024 * 1024 });
  const line = String(r.stdout ?? '').split('\n').find((l) => l.startsWith('READ '));
  try { return line ? JSON.parse(line.slice(5)) : null; } catch { return null; }
}

export function packageIcons(root, files = []) {
  const asked = iconImports(files).filter((x) => existsSync(join(root, 'node_modules', x.pkg, 'package.json'))).slice(0, MAX_ICONS);
  if (!asked.length) return [];
  const read = readApart(root, { icons: asked }) ?? [];
  const out = new Map();
  for (const { from, name, svg } of read) {
    // One icon a file: the file's own path names it (@acme/icons/add/16 → add-16), past the folders of its build.
    const id = iconId(name === 'default' ? from.slice(packageOf(from).length + 1).replace(/\.\w+$/, '').split('/').filter((p) => !/^(es|lib|dist|esm|cjs|icons?)$/.test(p)).join('-') : name);
    const symbol = id && !out.has(id) ? svgToSymbol(id, svg) : null;
    if (symbol) out.set(id, { id, file: from, symbol });
  }
  return [...out.values()].sort((a, b) => a.id.localeCompare(b.id));
}

// The packages of the system's own scope whose name says what is looked for.
const ownPackages = (root, says) => {
  let name; try { name = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).name; } catch { return []; }
  const scope = /^(@[^/]+)\//.exec(name ?? '')?.[1];
  if (!scope) return [];
  let names; try { names = readdirSync(join(root, 'node_modules', scope)); } catch { return []; }
  return names.filter((n) => says.test(n)).sort().map((n) => `${scope}/${n}`);
};

// A picture larger than an icon (a pictogram, an illustration), one SVG file each in a package of the system's own scope:
// the whole set, since a page picks one by looking at it. The package with the most of them, from its svg folder when it
// has one. Each is ready to stand in the page, its own ids made its own.
export function packagePictograms(root) {
  let best = [];
  for (const pkg of ownPackages(root, /(^|-)(pictograms?|illustrations?|spot-icons?)(-|$)/i)) {
    const at = join(root, 'node_modules', pkg), dir = [join(at, 'svg'), join(at, 'dist', 'svg'), at].find((d) => svgFiles(d).length);
    if (!dir) continue;
    const out = new Map();
    for (const rel of svgFiles(dir)) {
      const id = symbolId(rel); if (!id || out.has(id)) continue;
      let svg; try { svg = svgToSymbol(`pictogram-${id}`, readFileSync(join(dir, rel), 'utf8')); } catch { continue; }
      if (svg) out.set(id, { id, svg: svg.replace(/^<symbol id="[^"]*"/, '<svg').replace(/<\/symbol>$/, '</svg>').replace(/\s+/g, ' ') });
    }
    if (out.size > best.length) best = [...out.values()];
  }
  return best.sort((a, b) => a.id.localeCompare(b.id));
}
export const motionPackages = (root) => ownPackages(root, /(^|-)(motion|animations?|easings?)(-|$)/i);

// Its radii, so a corner written by hand can be named by the token of its value.
export function packageRadii(root) {
  for (const pkg of ownPackages(root, /(^|-)(layout|radius|radii|shape|tokens?)(-|$)/i)) {
    const read = readApart(root, { radii: pkg });
    const list = Object.entries(read ?? {}).map(([name, v]) => ({ name, px: /^\d*\.?\d+(px|r?em)?$/.test(String(v).trim()) ? parseFloat(v) * (/em$/.test(String(v).trim()) ? 16 : 1) : NaN })).filter((r) => Number.isFinite(r.px)).sort((a, b) => a.px - b.px);
    if (list.length) return list;
  }
  return [];
}

// Its spaces and text styles as code exports them, each under the name a page imports it by, with the package it is in.
export function packageSizes(root) {
  const out = [];
  for (const pkg of ownPackages(root, /(^|-)(layout|spacing|space|sizes?|type|typography|tokens?)(-|$)/i)) for (const [name, value] of Object.entries(readApart(root, { sizes: pkg }) ?? {})) if (!out.some((x) => x.name === name)) out.push({ name, value, from: pkg });
  return out;
}

// Its base palette, for a system whose colours point at primitives kept in a Figma file of their own: each export that is
// a ramp (three numbered steps or more, each a colour), never the shades made for a hover.
export function packageColours(root) {
  for (const pkg of ownPackages(root, /(^|-)(colou?rs?|palettes?|primitives?|tokens?)(-|$)/i)) {
    const read = readApart(root, { colours: pkg }) ?? {}, out = [];
    for (const [name, v] of Object.entries(read)) {
      if (!v || typeof v !== 'object' || /hover|active|pressed|disabled/i.test(name)) continue;
      const steps = Object.entries(v).filter(([k, c]) => /^\d+$/.test(k) && /^#[0-9a-f]{3,8}$/i.test(String(c)));
      if (steps.length < 3 || steps.length !== Object.keys(v).length) continue;
      const words = name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').toLowerCase();
      out.push({ name: words.charAt(0).toUpperCase() + words.slice(1), steps });
    }
    if (out.length) return out;
  }
  return [];
}

// A breakpoint as its number of pixels: 672, '672px', '42rem', or an object that says its width.
const widthPx = (v) => { if (v && typeof v === 'object') return widthPx(v.width ?? v.minWidth ?? v.min ?? null); const m = /^(\d*\.?\d+)(px|r?em)?$/.exec(String(v ?? '').trim()); return m ? Math.round(m[1] * (/em/.test(m[2] ?? '') ? 16 : 1)) : 0; };
const asWidths = (pairs) => pairs.map(([k, v]) => ({ value: iconId(k), label: k, px: widthPx(v) })).filter((w) => w.px >= 200 && w.px <= 5000).sort((a, b) => a.px - b.px);

// A map named breakpoints (or screens) in the system's own source: a JavaScript object ({ sm: 640, md: '48rem',
// lg: { width: '64rem' } }) or a Sass one ($breakpoints: (sm: 640px, md: 768px)), read as written, never run.
export function sourceBreakpoints(files = []) {
  for (const { text } of files) {
    const t = String(text ?? '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
    for (const m of t.matchAll(/\b(?:[\w-]*break-?points?|screens)\b['"]?\s*(?::[^={(]*)?[=:]\s*(?:Object\.freeze\(\s*)?[{(]/gi)) {
      let depth = 1, i = m.index + m[0].length; const from = i;
      while (i < t.length && depth) { if (/[{(]/.test(t[i])) depth++; else if (/[})]/.test(t[i])) depth--; i++; }
      const body = t.slice(from, i - 1), pairs = [];
      for (const p of body.matchAll(/['"]?([\w-]+)['"]?\s*:\s*(?:['"]?(\d*\.?\d+(?:px|r?em)?)['"]?\s*(?=[,\n)}]|$)|\{([^{}]*)\})/g)) {
        const width = p[2] ?? /\b(?:min-?width|width|min)['"]?\s*:\s*['"]?(\d*\.?\d+(?:px|r?em)?)/i.exec(p[3] ?? '')?.[1];
        if (width) pairs.push([p[1], width]);
      }
      const list = asWidths(pairs);
      if (list.length > 1) return list;
    }
  }
  return [];
}

// The widths the media queries are written with, for a system that names none: those more than one rule starts at, each
// said by its pixels.
export function mediaBreakpoints(css = '') {
  const n = new Map();
  for (const m of String(css).matchAll(/@media[^{;]*?(?:min-width\s*:|width\s*>=)\s*(\d*\.?\d+(?:px|r?em))/gi)) { const px = widthPx(m[1]); n.set(px, (n.get(px) ?? 0) + 1); }
  return asWidths([...n].filter(([, k]) => k > 1).map(([px]) => [`${px}px`, px]));
}

export function codeBreakpoints(root, { css = '', files = [] } = {}) {
  const word = (v) => v.replace(/^--/, '').replace(/^.*?(break-?points?|bp|screens?|viewport)-?/i, '') || v.replace(/^--/, '');
  const named = asWidths([...breakpointsOf(css)].map(([px, [v]]) => [word(v), px]));
  if (named.length > 1) return named;
  for (const read of [() => sourceBreakpoints(files), () => packageBreakpoints(root), () => mediaBreakpoints(css)]) { const list = read(); if (list.length) return list; }
  return [];
}
// What the system's own source is: never a product's (one fetched, or beside the system), a test or a story. A product
// names breakpoints and draws icons of its own, and none of them are the system's.
export function ownSources(root, cfg = null) {
  const product = ofAProduct(root);
  return sourceFiles(root, cfg).filter((f) => !product(f.file) && !isTestFile(f.file) && !isStoryFile(f.file));
}
// The breakpoints the system's code names, for whoever draws a page at them with nothing read yet.
export function systemBreakpoints(root, cfg = null) {
  const files = ownSources(root, cfg);
  return codeBreakpoints(root, { css: files.filter((f) => /\.(css|scss|less)$/i.test(f.file)).map((f) => f.text).join('\n'), files });
}
export function packageBreakpoints(root) {
  for (const pkg of ownPackages(root, /(^|-)(layout|breakpoints?|grid|tokens?)(-|$)/i)) {
    const read = readApart(root, { breakpoints: pkg });
    const list = asWidths(Object.entries(read ?? {}));
    if (list.length > 1) return list;
  }
  return [];
}

// A text style is an object with a font size; what it changes at a breakpoint is under that breakpoint's name.
const TYPE_PARTS = { fontSize: 'size', fontWeight: 'weight', lineHeight: 'lh', letterSpacing: 'ls' };
export function packageType(root) {
  for (const pkg of ownPackages(root, /(^|-)(type|typography|text|fonts?|tokens?)(-|$)/i)) {
    const read = readApart(root, { type: pkg }), parts = (x) => Object.fromEntries(Object.entries(TYPE_PARTS).filter(([k]) => x[k] != null).map(([k, to]) => [to, String(x[k])]));
    const out = Object.fromEntries(Object.entries(read ?? {}).map(([n, x]) => {
      const at = Object.fromEntries(Object.entries(x.breakpoints ?? x.screens ?? {}).map(([b, y]) => [b, parts(y ?? {})]).filter(([, y]) => Object.keys(y).length));
      return [n, { ...parts(x), ...(Object.keys(at).length ? { at } : {}) }];
    }));
    if (Object.keys(out).length) return out;
  }
  return {};
}

// Each value once, under the name that says what it is (durationFast01 before fast01, an older name for the same).
export function packageMotion(root) {
  for (const pkg of motionPackages(root)) {
    const read = readApart(root, { motion: pkg });
    if (!read) continue;
    const once = (list, says) => { const by = new Map(); for (const x of list) { const had = by.get(x.value); if (!had || (says.test(x.name) && !says.test(had.name))) by.set(x.value, x); } return [...by.values()]; };
    const durations = once(read.filter((x) => timeMs(x.value) > 0).map((x) => ({ ...x, ms: timeMs(x.value) })), /duration/i).sort((a, b) => a.ms - b.ms);
    const easings = once(read.filter((x) => /^cubic-bezier\(/.test(x.value)), /eas/i);
    if (durations.length || easings.length) return { durations, easings, from: pkg };
  }
  return null;
}

// ── In the process apart ─────────────────────────────────────────────────────────────────────────────────────────────
const escAttr = (v) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const attrsOf = (o) => Object.entries(o ?? {}).filter(([k, v]) => k !== 'key' && ['string', 'number'].includes(typeof v)).map(([k, v]) => ` ${k}="${escAttr(v)}"`).join('');
const shape = (x) => Array.isArray(x) ? `<${x[0]}${attrsOf(x[1])}>${(x[2] ?? []).map(shape).join('')}</${x[0]}>` : `<${x.elem}${attrsOf(x.attrs)}>${(x.content ?? []).map(shape).join('')}</${x.elem}>`;
const isShape = (x) => Array.isArray(x) ? typeof x[0] === 'string' && /^[a-z]+$/i.test(x[0]) && x[1] && typeof x[1] === 'object' : !!x && typeof x.elem === 'string';
const litText = (x) => x == null || typeof x === 'symbol' || typeof x === 'function' || x === false ? '' : Array.isArray(x) ? x.map(litText).join('') : x.strings ? x.strings.map((s, i) => s + (i < (x.values ?? []).length ? litText(x.values[i]) : '')).join('') : typeof x === 'object' ? '' : String(x);

// What a package exports as an icon, as SVG markup, or null. draw: a component to markup, by its framework.
export async function svgOf(x, draw = async () => null) {
  if (x == null) return null;
  if (typeof x === 'string') return /<svg\b/i.test(x) ? x : null;
  if (x.elem === 'svg' || (Array.isArray(x) && x[0] === 'svg')) return shape(x);
  if (Array.isArray(x)) return x.length && x.every(isShape) ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${x.map(shape).join('')}</svg>` : null;
  // A description of one path with its box: { icon: [width, height, …, path] }.
  if (Array.isArray(x.icon) && typeof x.icon[0] === 'number') { const [w, h] = x.icon, d = [x.icon[x.icon.length - 1]].flat(); return d.every((p) => typeof p === 'string') ? `<svg viewBox="0 0 ${w} ${h}">${d.map((p) => `<path d="${escAttr(p)}"/>`).join('')}</svg>` : null; }
  if (x.strings && x._$litType$) return /<svg\b/i.test(litText(x)) ? litText(x) : null;
  if (typeof x !== 'function' && typeof x !== 'object') return null;
  const drawn = await draw(x).catch(() => null);
  if (/<svg\b/i.test(drawn ?? '')) return /<svg\b[\s\S]*<\/svg>/i.exec(drawn)?.[0] ?? null;
  // A function that gives its own template or markup (Lit's icons take their options and return one).
  if (typeof x === 'function') { let made; try { made = x({}); } catch { return null; } return made && typeof made !== 'function' && (typeof made === 'string' || made.strings || made.elem) ? svgOf(made) : null; }
  return null;
}

async function readHere(ask) {
  const need = createRequire(join(process.cwd(), 'package.json'));
  const load = async (from) => {
    let file; try { file = need.resolve(from); } catch { try { file = need.resolve(`${from}.js`); } catch { return null; } }
    try { return need(file); } catch { try { return await import(pathToFileURL(file).href); } catch { return null; } }
  };
  if (ask.breakpoints) {
    const m = await load(ask.breakpoints), b = m?.breakpoints ?? m?.default?.breakpoints ?? m?.screens ?? null;
    return b && typeof b === 'object' && !Array.isArray(b) ? JSON.parse(JSON.stringify(b)) : null;
  }
  if (ask.colours) { const m = { ...(await load(ask.colours)) }; return JSON.parse(JSON.stringify({ ...(m.default ?? {}), ...m })); }
  if (ask.type) {
    const m = { ...(await load(ask.type)) }, out = {};
    const walk = (x, depth) => { for (const [k, v] of Object.entries(x ?? {})) if (v && typeof v === 'object' && !Array.isArray(v)) { if (v.fontSize != null) out[k] ??= v; else if (depth < 2) walk(v, depth + 1); } };
    walk(m, 0);
    return JSON.parse(JSON.stringify(out));
  }
  if (ask.sizes) {
    const m = { ...(await load(ask.sizes)) }, all = { ...(typeof m.default === 'object' ? m.default : {}), ...m };
    return Object.fromEntries(Object.entries(all).filter(([k, v]) => /^[A-Za-z_$][\w$]*$/.test(k) && !/radius|breakpoint|icon/i.test(k) && ((typeof v === 'string' && /^\d*\.?\d+(px|r?em)$/.test(v)) || (v && typeof v === 'object' && !Array.isArray(v) && 'fontSize' in v))).map(([k, v]) => [k, typeof v === 'string' ? v : 'text style']));
  }
  if (ask.radii) {
    const m = { ...(await load(ask.radii)) }, all = { ...(m.default ?? {}), ...m };
    const key = Object.keys(all).find((k) => /^(border-?)?(radius|radii)$/i.test(k) && all[k] && typeof all[k] === 'object' && !Array.isArray(all[k]));
    return key ? JSON.parse(JSON.stringify(all[key])) : null;
  }
  if (ask.motion) {
    const out = [], seen = new Set();
    const walk = (x, name, depth) => {
      if (typeof x === 'string') { if (/^(\d*\.)?\d+m?s$|^cubic-bezier\([^)]*\)$/.test(x.trim())) out.push({ name, value: x.trim() }); return; }
      if (!x || typeof x !== 'object' || depth > 3 || seen.has(x)) return;
      seen.add(x); for (const [k, v] of Object.entries(x)) walk(v, name ? `${name}-${k}` : k, depth + 1);
    };
    walk({ ...(await load(ask.motion)) }, '', 0);
    return out.map((x) => ({ ...x, name: iconId(x.name).replace(/([a-z])(\d)/g, '$1-$2') }));
  }
  const react = await load('react'), dom = react && await load('react-dom/server');
  const vue = await load('vue'), server = vue && await load('vue/server-renderer');
  const draw = async (x) => {
    if (dom?.renderToStaticMarkup) { try { const h = dom.renderToStaticMarkup(react.createElement(x)); if (/<svg\b/i.test(h)) return h; } catch { /* not React's */ } }
    if (server?.renderToString) return server.renderToString(vue.createSSRApp({ render: () => vue.h(x) }));
    return null;
  };
  const out = [], mods = new Map();
  for (const { from, name } of ask.icons) {
    if (!mods.has(from)) mods.set(from, await load(from));
    const m = mods.get(from), x = name === 'default' ? (m?.default?.default ?? m?.default ?? m) : (m?.[name] ?? m?.default?.[name]);
    const svg = await svgOf(x, draw);
    if (svg) out.push({ from, name, svg });
  }
  return out;
}

if (process.argv[2] === '--read' && process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const k of ['log', 'info', 'warn', 'error', 'debug']) console[k] = () => {};   // a package's own words are no answer
  const answer = await readHere(JSON.parse(readFileSync(0, 'utf8')));
  process.stdout.write(`\nREAD ${JSON.stringify(answer)}\n`, () => process.exit(0));
}
