// Token values a product loads at runtime from hosted stylesheets, one per mode (light-desktop.css, dark-tablet.css):
// setup takes every one of them, so no mode is left out and nobody is asked which, and writes one local token file
// the checks can read. The base is the light (else first) colour mode at the desktop (else first) size; each other
// colour mode is a :root[data-theme="…"] block, each other size mode a :root[data-size="…"] block, and a file that
// is both (dark-tablet) adds what neither block gives it. Every block holds only what differs from what it builds on.

import { blockInMode, parseSheet } from './css-blocks.mjs';

const COLOUR = /^(light|dark|dim|night|day|contrast|high-?contrast|hc)$/i;
const BASE_COLOUR = /^light$/i, BASE_SIZE = /^(desktop|large|lg|xl|default|base)$/i;

// The words of a file's name that tell its mode apart from the others': a URL's last path part, without .css or a query.
const stemOf = (url) => decodeURIComponent(String(url).split(/[?#]/)[0].split('/').pop() || '').replace(/\.css$/i, '');
const wordsOf = (url) => stemOf(url).split(/[-_.]+/).filter(Boolean);

// Every custom property a stylesheet declares, last one wins: { '--x': 'value' }.
export function declaredVars(css) {
  const out = {};
  const clean = String(css).replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of clean.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)/g)) out[m[1]] = m[2].trim();
  return out;
}

// Which word of the names is which mode: → { axes: [{ at, kind: 'colour'|'size', values, base }], modeOf(url) }.
export function hostedAxes(urls) {
  const words = urls.map(wordsOf);
  const len = Math.max(0, ...words.map((w) => w.length));
  const axes = [];
  for (let at = 0; at < len; at++) {
    const values = [...new Set(words.map((w) => (w[at] ?? '').toLowerCase()))];
    if (values.length < 2) continue;
    const kind = values.some((v) => COLOUR.test(v)) ? 'colour' : 'size';
    const base = values.find((v) => (kind === 'colour' ? BASE_COLOUR : BASE_SIZE).test(v)) ?? (values.includes('') ? '' : null) ?? values.find((v) => !COLOUR.test(v)) ?? values[0];
    axes.push({ at, kind, values, base });
  }
  // One axis of each kind: a second varying word of the same kind joins the first (light-v2) as part of its value.
  const modeOf = (url) => { const w = wordsOf(url).map((x) => x.toLowerCase()); return Object.fromEntries(axes.map((a) => [a.kind, w[a.at] ?? ''])); };
  return { axes, modeOf };
}

const block = (sel, vars) => (Object.keys(vars).length ? `${sel} {\n${Object.entries(vars).map(([k, v]) => `  ${k}: ${v};`).join('\n')}\n}\n` : '');
const diff = (vars, from) => Object.fromEntries(Object.entries(vars).filter(([k, v]) => from[k] !== v));

// Whether a stylesheet gives one token two values: a mode is kept inside it.
const twice = (css) => { const seen = {}; for (const m of String(css).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)/g)) { const v = m[2].trim(); if (Object.hasOwn(seen, m[1]) && seen[m[1]] !== v) return true; seen[m[1]] = v; } return false; };
// A stylesheet's blocks that hold tokens: { media, sel, vars }.
const blocksIn = (css) => { const { decls } = parseSheet(css), by = new Map(); for (const d of decls) if (d.rule && d.prop.startsWith('--')) { if (!by.has(d.rule)) by.set(d.rule, { media: d.rule.media.join(' and ') || null, sel: (d.rule.sels ?? []).join(', '), vars: {} }); by.get(d.rule).vars[d.prop] = css.slice(d.from, d.to).trim(); } return [...by.values()]; };
const holds = (b, on) => blockInMode(b, { cssSelector: on }), SIZE = /^(desktop|laptop|tablet|phone|mobile|watch|tv|small|medium|large|xs|sm|md|lg|xl|xxl|wide|narrow)$/i;

// What each stylesheet, and each mode kept inside one, is for: → { units: [{ i, on, colour, size, part, vars }], base, colours, sizes }
//   i: which file; on: the block inside it, as ds-config.json writes a mode's selector, or null for the file itself
//   part: what it holds, where a system is split by content too (colours.css, sizes.css): two files with other tokens in them
// inner: [{ on, colour?, size? }] and rootSize, what innerModes found inside them.
export function hostedUnits(files, { inner = [], rootSize = '' } = {}) {
  const { axes, modeOf } = hostedAxes(files.map((f) => f.url)), vars = files.map((f) => {
    if (!twice(f.css)) return declaredVars(f.css);
    const own = blocksIn(f.css).filter((b) => !b.media && !inner.some((x) => holds(b, x.on))); return Object.assign({}, ...own.map((b) => b.vars));
  });
  const sizes = axes.find((a) => a.kind === 'size'), odd = sizes && !sizes.values.some((v) => SIZE.test(v) || BASE_SIZE.test(v));
  // Two files of one mode that say other tokens are two parts of it, not two sizes.
  const apart = odd && files.every((_, a) => files.every((__, b) => { if (a >= b) return true; const x = modeOf(files[a].url), y = modeOf(files[b].url); if (x.size === y.size) return true; const k = Object.keys(vars[a]), both = k.filter((n) => n in vars[b]).length; return both <= 0.2 * Math.min(k.length, Object.keys(vars[b]).length); }));
  const colourAxis = axes.find((a) => a.kind === 'colour'), sized = apart ? null : sizes, units = [];
  files.forEach((f, i) => {
    const m = modeOf(f.url), own = { i, on: null, colour: m.colour || colourAxis?.base || '', size: (sized ? m.size || sized.base : '') || rootSize, part: apart ? m.size : '', vars: vars[i] }; units.push(own);
    for (const x of inner) { const at = blocksIn(f.css).filter((b) => holds(b, x.on)); if (at.length) units.push({ ...own, on: x.on, colour: x.colour ?? own.colour, size: x.size ?? own.size, vars: Object.assign({ ...own.vars }, ...at.map((b) => b.vars)) }); }
  });
  const seen = (k) => [...new Set(units.map((u) => u[k]))], pick = (list, re) => list.find((v) => re.test(v)) ?? list.find((v) => v === '') ?? list[0] ?? '';
  const colours = seen('colour'), all = seen('size'), base = { colour: colourAxis && colours.includes(colourAxis.base) ? colourAxis.base : pick(colours, BASE_COLOUR), size: pick(all, BASE_SIZE) };
  return { units, base, colours: colours.filter((v) => v !== base.colour), sizes: all.filter((v) => v !== base.size) };
}

// The modes kept inside the stylesheets, told by their selector's word, and a width by its values: the block that says what
// the phone's file said is the phone's, whatever width it is written at. was: the merged copy from before.
// → { inner, rootSize, unread: [the conditions nothing says the mode of] }
const RANK = ['watch', 'phone', 'mobile', 'tablet', 'laptop', 'desktop'], rankOf = (s) => { const n = RANK.indexOf(s); return n < 0 ? RANK.length : n; };
export function innerModes(files, was = '') {
  const inner = new Map(), unread = new Set(), old = { '': {} }, wide = new Map();
  for (const b of blocksIn(was)) { const size = /\[data-size="([^"]+)"\]/.exec(b.sel)?.[1], colour = /\[data-theme=/.test(b.sel); if (!colour) Object.assign(old[size ?? ''] ??= {}, b.vars); }
  const oldBase = [...was.matchAll(/^ \*\s+(https?:\S+)/gm)].map((m) => wordsOf(m[1]).find((w) => BASE_SIZE.test(w))).find(Boolean)?.toLowerCase() ?? 'desktop';
  for (const f of files) {
    if (!twice(f.css)) continue; const mine = wordsOf(f.url).map((w) => w.toLowerCase());
    for (const b of blocksIn(f.css)) {
      if (/prefers-color-scheme:\s*dark/i.test(b.media ?? '')) { inner.set('dark-media', { on: 'dark-media', colour: 'dark' }); continue; }
      if (b.media) { const w = wide.get(b.media) ?? {}; wide.set(b.media, Object.assign(w, b.vars)); continue; }
      const sel = b.sel.replace(/:not\([^()]*\)/g, ''), said = [...[...sel.matchAll(/\[(data-[\w-]+)=["']?([\w-]+)["']?\]/g)].map((m) => [`data:${m[1]}=${m[2]}`, m[2]]), ...[...sel.matchAll(/\.([\w-]+)/g)].map((m) => [`class:${m[1]}`, m[1].replace(/^(theme|mode|size)-|-(theme|mode|size)$/g, '')])];
      for (const [on, word] of said) { const w = word.toLowerCase(); if (mine.includes(w) || BASE_COLOUR.test(w)) continue; if (COLOUR.test(w)) inner.set(on, { on, colour: w }); else if (SIZE.test(w) || w in old) inner.set(on, { on, size: w }); }
    }
  }
  const names = Object.keys(old).filter(Boolean), at = (size) => ({ ...old[''], ...(size === oldBase ? {} : old[size]) }), taken = new Set();
  const like = (vars, among) => {
    // Only tokens the sizes do not all agree on can tell one from another.
    const tell = Object.keys(vars).filter((n) => new Set([oldBase, ...names].map((s) => at(s)[n])).size > 1); if (!tell.length) return null;
    const best = among.filter((s) => !taken.has(s)).map((s) => [s, tell.filter((n) => at(s)[n] === vars[n]).length / tell.length]).sort((a, b) => b[1] - a[1] || rankOf(a[0]) - rankOf(b[0]))[0]; return best && best[1] >= 0.6 ? best[0] : null;
  };
  const px = (c) => { const m = /(\d*\.?\d+)(px|r?em)/.exec(c); return m ? m[1] * (m[2] === 'px' ? 1 : 16) : 0; };
  for (const [cond, vars] of [...wide].sort((a, b) => px(a[0]) - px(b[0]))) { const s = like(vars, [oldBase, ...names]); if (!s) { unread.add(cond); continue; } taken.add(s); inner.set(`media:${cond}`, { on: `media:${cond}`, size: s }); }
  // Written from the smallest up, the values outside every width are the smallest size's, not the base's.
  const rootSize = taken.has(oldBase) ? like(Object.assign({}, ...files.map((f) => Object.assign({}, ...blocksIn(f.css).filter((b) => !b.media).map((b) => b.vars)))), names) ?? '' : '';
  // One width left, and one size nobody claimed: they are each other's, though its values changed as well.
  const free = names.filter((s) => s !== oldBase && s !== rootSize && !taken.has(s)); if (unread.size === 1 && free.length === 1) { const [cond] = unread; unread.clear(); inner.set(`media:${cond}`, { on: `media:${cond}`, size: free[0] }); }
  return { inner: [...inner.values()], ...(rootSize ? { rootSize } : {}), unread: [...unread] };
}

// files: [{ url, css }] → { css, base: { colour, size }, colours: [], sizes: [] }. o: hostedUnits' inner and rootSize
export function mergeHosted(files, o = {}) {
  if (!files.length) return { css: '', base: {}, colours: [], sizes: [] };
  if (files.length === 1 && !o.inner?.length) return { css: `/* From ${files[0].url} */\n${files[0].css}\n`, base: {}, colours: [], sizes: [] };
  const { units, base, colours, sizes } = hostedUnits(files, o);
  const at = (colour, size) => { const mine = units.filter((u) => u.colour === colour && u.size === size); return mine.length ? Object.assign({}, ...mine.map((u) => u.vars)) : null; };
  const baseVars = at(base.colour, base.size) ?? units[0].vars;
  let css = `/* Written by rms-design-system-engine setup from the hosted token stylesheets, every mode:\n${files.map((f) => ` *   ${f.url}`).join('\n')}\n * Run setup again to take them afresh. */\n`;
  css += block(':root', baseVars);
  const colourVars = {}, sizeVars = {};
  for (const c of colours) { const f = at(c, base.size); if (f) { colourVars[c] = diff(f, baseVars); css += block(`:root[data-theme="${c}"]`, colourVars[c]); } }
  for (const s of sizes) { const f = at(base.colour, s); if (f) { sizeVars[s] = diff(f, baseVars); css += block(`:root[data-size="${s}"]`, sizeVars[s]); } }
  // Both at once: what the file sets that the two blocks together do not.
  for (const c of colours) for (const s of sizes) {
    const f = at(c, s); if (!f) continue;
    const layered = { ...baseVars, ...(colourVars[c] ?? {}), ...(sizeVars[s] ?? {}) };
    css += block(`:root[data-theme="${c}"][data-size="${s}"]`, diff(f, layered));
  }
  return { css, base, colours, sizes };
}

// The same address with every other mode word a product names its stylesheets with: a colour word (light, dark) and a
// size word (desktop, laptop, tablet, phone, mobile, and the breakpoint names Figma gives, names), each where the given
// addresses have one, in every combination. Only the ones not given; setup keeps each one that answers.
// light_desktop.css, dark_desktop.css → light_laptop.css, …, dark_phone.css.
const SIZE_WORDS = ['desktop', 'laptop', 'tablet', 'phone', 'mobile'], COLOUR_WORDS = ['light', 'dark'];
export function siblingUrls(urls = [], names = []) {
  if (!urls.length) return [];
  const split = (u) => stemOf(u).split(/([-_.]+)/);
  const first = urls[0], parts = split(first);
  const sizes = [...new Set([...SIZE_WORDS, ...names.map((n) => String(n).toLowerCase()).filter((n) => /^[a-z][\w]*$/.test(n))])];
  const choices = parts.map((w, i) => {
    if (i % 2) return [w];
    const seen = [...new Set(urls.map((u) => split(u)[i]).filter(Boolean))];
    const lw = w.toLowerCase();
    if (COLOUR.test(lw)) return [...new Set([...seen, ...COLOUR_WORDS])];
    if (sizes.includes(lw) || BASE_SIZE.test(lw)) return [...new Set([...seen, ...sizes.filter((s) => !seen.map((x) => x.toLowerCase()).includes(s))])];
    return seen.length > 1 ? seen : [w];
  });
  let stems = [''];
  for (const c of choices) { stems = stems.flatMap((s) => c.map((w) => s + w)); if (stems.length > 64) return []; }
  const at = first.lastIndexOf(stemOf(first));
  const given = new Set(urls);
  return stems.map((st) => first.slice(0, at) + st + first.slice(at + stemOf(first).length)).filter((u) => !given.has(u));
}

// The same addresses with one mode word left out (light_desktop.css → light.css, desktop.css): what a system that publishes
// fewer files than it did calls them most often.
export function shorterUrls(urls = []) {
  const out = new Set(); for (const u of urls) { const s = stemOf(u), p = s.split(/([-_.]+)/), at = u.lastIndexOf(s); if (p.length < 3) continue; for (let i = 0; i < p.length; i += 2) { const q = i ? [...p.slice(0, i - 1), ...p.slice(i + 1)] : p.slice(2); out.add(u.slice(0, at) + q.join('') + u.slice(at + s.length)); } }
  for (const u of urls) out.delete(u); return [...out].slice(0, 24);
}

// The hosted stylesheets setup can take: full URLs to .css files (a template with ${…} in it is not one), never a
// known CDN's (fonts, highlighters).
export function takeableUrls(hints) {
  return [...new Set(hints.filter((h) => /^https?:\/\/[^\s'"`]+\.css(\?[^\s'"`]*)?$/i.test(h) && !/\$\{|\{\{/.test(h) && !/cdnjs|jsdelivr|unpkg|googleapis|gstatic|cloudflare/i.test(h)))];
}

// Download each one (Node's own fetch) → [{ url, css }]; one that fails is left out and said.
export async function fetchHosted(urls, { fetchImpl = globalThis.fetch, log = () => {} } = {}) {
  const out = [];
  for (const url of urls) {
    try {
      const r = await fetchImpl(url);
      if (!r.ok) { log(`${url}: ${r.status}`); continue; }
      const css = await r.text();
      if (!/--[\w-]+\s*:/.test(css)) { log(`${url}: declares no token`); continue; }
      out.push({ url, css });
    } catch (e) { log(`${url}: ${e.message}`); }
  }
  return out;
}

// Beside the one merged file, the stylesheets themselves as they were taken, so a theme is handed back in the very files
// that are published (own-cells.mjs) and never as the engine's merged copy, which would take the place of nothing.
//   keptPath(file)          → where they are kept: tokens.hosted.css → tokens.hosted.snapshot.json
//   keptOf(files, modes)    → what is written there. modes: what innerModes found inside them
//   hostedSet(kept, merged) → [{ path, name, text, cells: [{ on, colour, size, part, base }] }] | null when the merged file
//                             is not made of them. cells: the file's own mode first, then each one kept inside it
export const keptPath = (file) => String(file).replace(/(\.css)?$/i, '') + '.snapshot.json';
export const keptOf = (files, { inner = [], rootSize = '' } = {}) => JSON.stringify({ ...(inner.length ? { inner } : {}), ...(rootSize ? { rootSize } : {}), files: files.map(({ url, css }) => ({ url, css })) }, null, 1) + '\n';
export function hostedSet(kept, merged) {
  const files = (kept?.files ?? []).filter((f) => typeof f?.url === 'string' && typeof f?.css === 'string'); if (!files.length || mergeHosted(files, kept).css !== merged) return null;
  // Each by the name it is published under, with the folders that tell two of one name apart.
  const parts = files.map((f) => String(f.url).split(/[?#]/)[0].replace(/^https?:\/\/[^/]*\/?/i, '').split('/').map((p) => { try { p = decodeURIComponent(p); } catch { /* as it is */ } return p.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/^\.+$/, '-'); }).filter(Boolean));
  let same = 0; while (parts.every((p) => p.length > same + 1 && p[same] === parts[0][same])) same++;
  const names = parts.map((p) => p.slice(same).join('/')); if (new Set(names).size !== names.length) return null;
  if (files.length === 1 && !kept.inner?.length) return [{ path: names[0], name: names[0], text: files[0].css }];
  const { units, base } = hostedUnits(files, kept);
  return files.map((f, i) => ({ path: names[i], name: names[i], text: f.css, cells: units.filter((u) => u.i === i).map(({ on, colour, size, part }) => ({ on, colour, size, part, ...(colour === base.colour && size === base.size ? { base: true } : {}) })) }));
}
