// theme-from-file.mjs - a tokens file read as a theme of this system: each of its tokens matched to one of the system's own.
//
//   readTheme(files, sys, { theme }) → {
//       themes:    [{ key, name, parent }] the themes the file holds ('' its own values, named by none)
//       theme:     the key of the one read; name: what the file calls it, or '' when it says nothing
//       parent:    the theme of the system the one read is over, when the file says so, else null
//       filled:    [{ var, label, all?, modes: { mode: value }, similar? }] all: one value for every mode the system has
//                  for it; similar: true when the name is not the same and only means the same (theme-similar.mjs)
//       unmatched: [{ id, label, value }] a token the system has no name for
//       unread:    [{ label, value, why }] a value that is not taken, in the file's own words
//       leftModes: [mode] the modes the file has and the system has not; oneMode: whether it says no colour for the dark
//       notRead:   [path] the files that are no tokens file
//   }
//   files: [{ path, text }]. sys: { vars: [{ var, figma, modes, values }], axes: [[{ name, cssSelector }]], themes: [{ key, name }] }
//
// The reading itself is the system's own files' (own-format.mjs): CSS, SCSS, DTCG, and plain JSON. What is added here is
// what only an export has: Tokens Studio's sets, the themes a Figma file's extended collections make, and DTCG's tokens of
// no type. It runs in the page (token-maker.mjs), where a file is chosen, so nothing leaves the person's computer.
//
// Three rules hold whatever the file says. A token the system does not have is never added: it is handed back to
// be said. A value is never made up: one this cannot read, or that has no equal in the unit the system says it in, is
// handed back with the reason. And a theme's own values are the only ones taken from a file that holds several, so what it
// takes from the theme under it stays that theme's.
import { colorHex, outsideSrgb } from './css-values.mjs';
import { NS, SCREEN_ORDER } from './token-exports.mjs';
import { systemOf, readFiles } from './own-format.mjs';
import { jsonTree } from './own-json.mjs';
import { wordsKey } from './own-sheet.mjs';
import { keyOf, modeInName } from './theme-parts.mjs';
import { similarOf, turnedRamps, contrast, meaning } from './theme-similar.mjs';

const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const isRoot = (m) => (m?.cssSelector ?? 'root') === 'root';
// A mode that says how a theme is drawn (its light, its screen), never whose it is: one the system has not is left out.
const DRAWN = (n) => /\b(light|dark|dim|day|night|contrast|compact|cozy|comfortable|rtl|ltr|default|value|mode \d+)\b/i.test(n) || words(n).some((w) => SCREEN_ORDER.includes(w) || /^\d+$/.test(w));
const DARK = /\b(dark|night)\b/i;
const words = (n) => String(n).replace(/^(--|\$|@)/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w.toLowerCase());

// ── What a file holds ─────────────────────────────────────────────────────────────────────────────────────────────
// A JSON file as the documents the system's own reader knows: one a set, each with its mode and its themes.
function partsOf(file, sys) {
  const one = { docs: [file], themes: [], modes: [] };
  if (!/\.json$/i.test(file.path)) return one;
  let j; try { j = JSON.parse(file.text.replace(/^\uFEFF/, '')); } catch { return one; }
  if (!isObj(j)) return one;
  return Array.isArray(j.$metadata?.tokenSetOrder) || Array.isArray(j.$themes) ? studioParts(file, j, sys) : dtcgParts(file, j, sys);
}

function studioParts(file, j, sys) {
  const names = Object.keys(j).filter((k) => !k.startsWith('$') && isObj(j[k])), order = (j.$metadata?.tokenSetOrder ?? []).filter((n) => names.includes(n));
  const sets = [...order, ...names.filter((n) => !order.includes(n))], left = new Set(), docs = [];
  // A theme of theirs named Acme Dark is Acme, in Dark; one named for a mode alone is no theme.
  const themes = (Array.isArray(j.$themes) ? j.$themes : []).filter((t) => isObj(t) && t.name).map((t) => {
    const said = String(t.name).split(/[\s/:_-]+/), mode = [...said].reverse().map((w) => modeInName([w], sys.modes)).find(Boolean) ?? modeInName([t.name], sys.modes);
    const name = mode ? String(t.name).split(/[\s/:_-]+/).filter((w) => modeInName([w], sys.modes) !== mode).join(' ') : String(t.name);
    const on = Object.entries(isObj(t.selectedTokenSets) ? t.selectedTokenSets : {}).filter(([, v]) => v && v !== 'disabled').map(([k]) => k);
    // The engine writes each mode of a collection as a theme (group: the collection): named for a mode, or one the system lacks.
    const ofSet = !!t.group && on.some((s) => keyOf(s) === keyOf(`${t.group}/${t.name}`)) && (DRAWN(t.name) || sets.some((s) => s.split('/').length > 1 && keyOf(s.split('/').slice(0, -1).join('/')) === keyOf(t.group) && modeInName([s.split('/').at(-1)], sys.modes)));
    return { name: ofSet || !name || (t.group && keyOf(name) === keyOf(t.group)) ? null : name, key: keyOf(name), mode, on };
  });
  const own = themes.filter((t) => t.name), keys = [...new Set(own.map((t) => t.key))];
  for (const set of sets) {
    const last = set.split('/').at(-1), kin = set.includes('/') ? sets.filter((s) => s !== set && s.startsWith(`${set.split('/').slice(0, -1).join('/')}/`)) : [];
    const used = themes.filter((t) => t.on.includes(set)), inModes = [...new Set(used.map((t) => t.mode))];
    const mode = modeInName([last, ...last.split(/[-_\s]+/)], sys.modes) ?? (used.length && inModes.length === 1 && themes.some((t) => t.mode && t.mode !== inModes[0]) ? inModes[0] : null);
    if (!mode && kin.length && (kin.some((s) => modeInName([s.split('/').at(-1)], sys.modes)) || DRAWN(last))) { left.add(last); continue; }   // a mode this system has not
    const of = [...new Set(used.filter((t) => t.name).map((t) => t.key))], known = sys.themes.find((t) => t.key && set.split('/').some((w) => keyOf(w) === t.key));
    docs.push({ path: 'set.json', text: JSON.stringify(j[set]), mode: mode ?? undefined, of: of.length && of.length < keys.length ? of : known && !keys.length ? [known.key] : null });
  }
  const list = [...own.map((t) => ({ key: t.key, name: t.name, parent: null })), ...docs.flatMap((d) => d.of ?? []).map((k) => ({ key: k, name: sys.themes.find((t) => t.key === k)?.name ?? k, parent: null }))];
  return { docs, themes: list.filter((t, i) => docs.some((d) => d.of?.includes(t.key)) && list.findIndex((x) => x.key === t.key) === i), modes: [...left] };
}

function dtcgParts(file, j, sys) {
  const ext = isObj(j.$extensions?.[NS]) ? j.$extensions[NS] : {}, at = (root, path) => { let n = root; for (const k of path) { if (!Object.hasOwn(n, k) || !isObj(n[k])) Object.defineProperty(n, k, { value: {}, enumerable: true, configurable: true, writable: true }); n = n[k]; } return n; };
  // A token that is a group too is $root in DTCG: its group's own name.
  const plain = (n) => { if (!isObj(n) || '$value' in n) return; if (isObj(n.$root) && '$value' in n.$root) { n.root = n.$root; delete n.$root; } for (const [k, v] of Object.entries(n)) if (!k.startsWith('$')) plain(v); };
  plain(j);
  for (const kind of ['booleans', 'untyped']) for (const [dot, t] of Object.entries(isObj(ext[kind]) ? ext[kind] : {})) if (isObj(t)) Object.assign(at(j, dot.split('.')), { $value: t.value, ...(t.modes ? { $extensions: { [NS]: { modes: t.modes } } } : {}) });
  // A collection whose modes are themes (Reef, Moss): each of them is one to choose. Beside a mode the system has, a mode
  // it has not is left out and said.
  const by = new Map(), leaves = (n, path) => { if (!isObj(n)) return; if ('$value' in n) { const e = n.$extensions?.[NS]; if (isObj(e?.modes)) { const k = e.collection ?? ''; if (!by.has(k)) by.set(k, { names: new Set(), list: [] }); for (const m of Object.keys(e.modes)) by.get(k).names.add(m); by.get(k).list.push([path, e.modes]); } return; } for (const [k, v] of Object.entries(n)) if (!k.startsWith('$')) leaves(v, [...path, k]); };
  leaves(j, []);
  const modeThemes = [], modesLeft = [];
  for (const { names, list } of by.values()) {
    const no = [...names].filter((m) => !modeInName([m], sys.modes)); if (!no.length) continue;
    if (no.length < names.size || no.some(DRAWN)) { modesLeft.push(...no); continue; }
    for (const m of no) { const tree = {}; for (const [path, modes] of list) if (modes[m] != null) at(tree, path).$value = modes[m]; modeThemes.push({ key: keyOf(m), name: m, tree }); }
  }
  const { $extensions, ...rest } = j, docs = [{ ...file, text: JSON.stringify(rest) }], themes = [], left = new Set(modesLeft);
  for (const t of modeThemes) { if (!themes.some((x) => x.key === t.key)) themes.push({ key: t.key, name: t.name, parent: null }); docs.push({ path: 'set.json', text: JSON.stringify(t.tree), of: [t.key] }); }
  for (const t of Array.isArray(ext.themes) ? ext.themes : []) {
    if (!isObj(t) || !t.key || !isObj(t.tokens)) continue;
    const parts = new Map();
    for (const [dot, modes] of Object.entries(t.tokens)) for (const [m, v] of Object.entries(isObj(modes) ? modes : {})) {
      const mode = m ? modeInName([m], sys.modes) : ''; if (mode == null) { left.add(m); continue; }
      if (!parts.has(mode)) parts.set(mode, {}); at(parts.get(mode), dot.split('.')).$value = v;
    }
    themes.push({ key: keyOf(t.key), name: String(t.name ?? t.key), parent: t.parent ? keyOf(t.parent) : null });
    for (const [mode, tree] of parts) docs.push({ path: 'set.json', text: JSON.stringify(tree), mode: mode || undefined, of: [keyOf(t.key)] });
  }
  return { docs, themes, modes: [...left] };
}

// The modes of the system, each with every switch the file's own selectors say it by ([data-colour="dark"], .theme-dark).
function modesIn(files, sys) {
  const css = files.filter((f) => /\.(css|scss|less)$/i.test(f.path)).map((f) => f.text.replace(/\/\*[\s\S]*?\*\//g, '')).join('\n'), heads = [...css.matchAll(/([^{};]+)\{/g)].map((m) => m[1]), more = new Map(), attrs = new Map();
  const add = (mode, cssSelector) => { const had = more.get(mode) ?? []; if (!had.includes(cssSelector)) more.set(mode, [...had, cssSelector]); };
  for (const h of heads) {
    for (const [, attr, v] of h.matchAll(/\[(data-[\w-]+)\s*=\s*["']?([^"'\]]+)["']?\s*\]/g)) { const m = modeInName([v], sys.modes); if (!attrs.has(attr)) attrs.set(attr, new Set()); attrs.get(attr).add(v); if (m) add(m, `data:${attr}=${v}`); }
    for (const [, c] of h.matchAll(/\.([A-Za-z][\w-]*)/g)) { const m = modeInName([c, c.replace(/^(theme|mode|is|color-scheme|scheme)-+|-+(theme|mode|scheme)$/gi, '')], sys.modes); if (m) add(m, `class:${c}`); }
  }
  const left = [...attrs.values()].filter((vs) => [...vs].some((v) => modeInName([v], sys.modes))).flatMap((vs) => [...vs].filter((v) => !modeInName([v], sys.modes)));
  return { axes: sys.axes.map((a) => a.flatMap((m) => [m, ...(more.get(m.name) ?? []).filter((s) => s !== m.cssSelector).map((cssSelector) => ({ ...m, cssSelector }))])), left };
}

// ── One token, in the file ────────────────────────────────────────────────────────────────────────────────────────
const PARTS = { fontFamily: ['font-family', 'family'], fontSize: ['font-size', 'size'], fontWeight: ['font-weight', 'weight'], lineHeight: ['line-height', 'lh'], letterSpacing: ['letter-spacing', 'tracking'] };
function entriesOf(docs, sys) {
  const by = new Map(), codes = (leaf) => { let n = leaf; for (const k of ['$extensions', NS, 'code']) n = n?.t === 'obj' ? n.members.find((m) => m.key === k)?.v : null; return typeof n?.value === 'string' ? n.value : null; };
  const add = (id, label, o) => { if (!by.has(id)) by.set(id, { id, label, keys: [wordsKey(label)], words: words(label), vals: [], ...o }); return by.get(id); };
  docs.forEach((doc, order) => {
    for (const s of doc.slots) {
      const raw = s.end ?? s.raw;
      if (!s.path) { const e = add(s.name, s.name, { css: s.name }); for (const p of s.places) e.vals.push({ themes: p.themes, modes: p.modes, ctx: p.ctx, raw, order }); continue; }
      const [, place] = s.names.at(-1), from = s.set?.path.length ?? 0, ends = place.modes.length && s.path.length - from > 1 && modeInName([s.path.at(-1)], sys.modes) === place.modes[0] && s.names.length > (from ? 2 : 1), path = s.path.slice(from, ends ? -1 : undefined);
      const val = { themes: doc.of ?? place.themes, modes: place.modes, ctx: place.ctx, order }, dot = path.join('.');
      // A text style is one value of several: each part is a token of its own here, as it is in a stylesheet.
      let whole = null; if (raw.startsWith('{') && raw.endsWith('}') && raw.includes(':')) try { whole = JSON.parse(raw); } catch { /* a reference */ }
      const parts = isObj(whole) ? Object.entries(whole).filter(([k, v]) => PARTS[k] && v != null) : [];
      if (!parts.length) { const e = add(dot, path.join(' / '), { dot, code: codes(s.leaf) }); e.vals.push({ ...val, raw: isObj(whole) ? null : raw, said: raw }); continue; }
      for (const [k, v] of parts) { const e = add(`${dot}.${k}`, [...path, k].join(' / '), { dot: `${dot}.${k}`, keys: [k, ...PARTS[k]].map((p) => wordsKey([...path, p].join('-'))) }); e.vals.push({ ...val, raw: isObj(v) ? null : String(v), said: isObj(v) ? JSON.stringify(v) : String(v) }); }
    }
    // An SCSS file that says its tokens as variables alone.
    if (!doc.slots.length && doc.vars) for (const [name, list] of doc.vars) for (const d of list) { const raw = doc.text.slice(d.from, d.to); if (!/^\(/.test(raw)) add(name, name, { css: name }).vals.push({ themes: [], modes: [], ctx: 'base', raw, order }); }
  });
  return [...by.values()];
}

// ── The same token, in the system ─────────────────────────────────────────────────────────────────────────────────
const TAILS = ['', 'default', 'base', 'value', 'root'];
// The first word nearly every name starts with (--acme-color-x), which says whose they are and not what they are.
const headOf = (lists) => { const n = new Map(); for (const w of lists) if (w.length > 1) n.set(w[0], (n.get(w[0]) ?? 0) + 1); const [w, c] = [...n].sort((a, b) => b[1] - a[1])[0] ?? []; return lists.length > 2 && c >= lists.length * 0.8 ? w : null; };
function matcherOf(vars, entries) {
  const exact = new Map(vars.map((v) => [v.var, v])), keyed = new Map(), put = (k, v) => { if (!k) return; if (!keyed.has(k)) keyed.set(k, new Set()); keyed.get(k).add(v); };
  const sysHead = headOf(vars.map((v) => words(v.var))), head = headOf(entries.map((e) => e.words));
  for (const v of vars) { put(wordsKey(v.figma), v); put(wordsKey(v.var), v); const w = words(v.var); if (sysHead && w[0] === sysHead) put(w.slice(1).join(''), v); }
  const only = (k) => { const s = keyed.get(k); return s?.size === 1 ? [...s][0] : null; };
  const near = (keys) => { for (const t of TAILS) for (const k of keys) { const v = only(k + t) ?? (t && k.endsWith(t) && k !== t ? only(k.slice(0, -t.length)) : null); if (v) return v; } return null; };
  // → [how sure, the system's token]: its CSS name, the name its file says the code has, its words, then its words without the
  // first one all of the file's names share.
  return (e) => {
    if (e.css && exact.has(e.css)) return [0, exact.get(e.css)];
    if (e.code && exact.has(e.code)) return [0, exact.get(e.code)];
    for (const k of e.keys) { const v = only(k); if (v) return [1, v]; }
    const v = near(e.keys); if (v) return [2, v];
    const rest = head && e.words[0] === head ? near([e.words.slice(1).join('')]) : null; return rest ? [3, rest] : null;
  };
}

// ── A value, in the system's own unit ─────────────────────────────────────────────────────────────────────────────
const NUM = /^(-?(?:\d+\.?\d*|\.\d+))([a-z]+|%)?$/i, WEIGHTS = { thin: 100, hairline: 100, extralight: 200, ultralight: 200, light: 300, normal: 400, regular: 400, book: 400, medium: 500, semibold: 600, demibold: 600, bold: 700, extrabold: 800, ultrabold: 800, black: 900, heavy: 900 };
const num = (n) => String(+n.toFixed(4));
const kindOf = (v) => { const x = String((v.values ?? []).find((y) => y != null && y !== '') ?? '').trim(); return colorHex(x) ? { k: 'colour' } : /^(true|false)$/i.test(x) ? { k: 'switch' } : NUM.test(x) ? { k: 'number', unit: (NUM.exec(x)[2] ?? '').toLowerCase(), n: +NUM.exec(x)[1] } : { k: 'text' }; };
// → { v } the value, or { why } it is not taken.
export function fitValue(raw, sysVar) {
  const s = String(raw ?? '').trim(), kind = kindOf(sysVar), weight = /weight/i.test(`${sysVar.figma} ${sysVar.var}`);
  if (!s) return { why: 'No value' };
  if (/^(inherit|initial|unset|revert|none)$/i.test(s) && kind.k !== 'text') return { why: 'No value of its own' };
  if (kind.k === 'colour') { const h = colorHex(s); return h ? { v: h } : { why: outsideSrgb(s) ? 'A colour outside sRGB, which the editor cannot hold' : /gradient\(/i.test(s) ? 'A gradient, where the system has a colour' : 'Not a colour this can read' }; }
  if (kind.k === 'switch') return /^(true|false)$/i.test(s) ? { v: s.toLowerCase() } : { why: 'Not on or off, as the system has it' };
  if (kind.k === 'number') {
    if (/[({*+]/.test(s)) return { why: 'A sum, which only its own tool works out' };
    const named = weight && WEIGHTS[s.replace(/["'\s-]/g, '').toLowerCase()], m = NUM.exec(named ? String(named) : s);
    if (!m) return { why: 'Not a number, as the system has it' };
    const n = +m[1], from = (m[2] ?? '').toLowerCase(), to = kind.unit, px = { px: 1, rem: 16 }, ms = { ms: 1, s: 1000 };
    if (from === to) return { v: num(n) + to };
    if (n === 0 && !from) return { v: `0${to}` };
    if (px[to] && (px[from] || !from)) return { v: num((n * (px[from] ?? 1)) / px[to]) + to };
    if (ms[to] && (ms[from] || !from)) return { v: num((n * (ms[from] ?? 1)) / ms[to]) + to };
    if (from === '%' && !to && Math.abs(kind.n) <= 3) return { v: num(n / 100) };
    if (to === '%' && !from && Math.abs(n) <= 3) return { v: `${num(n * 100)}%` };
    // A system read from Figma alone says its sizes as bare numbers, which are pixels there.
    if (!to && px[from] && !weight && !/line.?height|opacity|ratio|scale|index/i.test(sysVar.figma) && Math.abs(kind.n) > 3) return { v: num(n * px[from]) };
    return { why: `In ${from || 'no unit'}, where the system says it in ${to || 'no unit'}` };
  }
  return /\{[^{}]+\}/.test(s) ? { why: 'Points at a token that is not in the file' } : colorHex(s) || (/^-?[\d.]+(px|rem)$/i.test(s) && !/shadow|blur/i.test(sysVar.figma)) ? { why: 'Not the kind of value the system has' } : { v: s };
}

// What a value names, when it is one name alone: a CSS variable, an SCSS one or a {reference}.
const pointsAt = (raw) => { const s = String(raw ?? '').trim(), css = /^var\(\s*(--[\w-]+)\s*(?:,([\s\S]*))?\)$/.exec(s), ref = /^\{([^{}]+)\}$/.exec(s), sass = /^(?:#\{\s*)?(?:[\w-]+\.)?(\$[\w-]+)\s*\}?$/.exec(s); return css ? { css: css[1], or: css[2]?.trim() } : ref ? { dot: ref[1].replace(/\.(\$?value)$/, '') } : sass ? { css: sass[1] } : null; };

export function readTheme(files, system, { theme = null } = {}) {
  const sys0 = { ...systemOf(system), themes: (system.themes ?? []).map((t) => ({ key: keyOf(t.key), name: t.name })) };
  const notRead = files.filter((f) => /\.json$/i.test(f.path) && !jsonTree(f.text)).map((f) => f.path), good = files.filter((f) => !notRead.includes(f.path));
  const found = good.map((f) => partsOf(f, sys0)), { axes, left } = modesIn(good, sys0), sys = { ...sys0, axes, modes: axes.flat() }, all = found.flatMap((x) => x.docs);
  // A block of no one's known name (.acme-look) is read only from a file that says nothing else.
  const docs = all.flatMap((f) => { const [d] = readFiles([f], sys); return [d.slots.length || d.kind === 'json' || d.vars?.size ? d : readFiles([{ ...f, theme: 'file' }], sys)[0]]; });
  const entries = entriesOf(docs, sys), vars = system.vars.filter((v) => v.var), match = matcherOf(vars, entries), hit = new Map();
  for (const f of good) if (!notRead.includes(f.path) && !docs.some((d) => d.path === f.path && (d.slots.length || d.vars?.size)) && !found[good.indexOf(f)].docs.some((x) => x !== f && docs.some((d) => d.text === x.text && d.slots.length))) notRead.push(f.path);

  // The themes the file holds, in its order: those it lists, then those its selectors and its sets name.
  const themes = found.flatMap((x) => x.themes), nameOf = (k) => sys0.themes.find((t) => t.key === k)?.name ?? k.replace(/(^|-)([a-z])/g, (_, a, c) => (a ? ' ' : '') + c.toUpperCase());
  for (const e of entries) for (const v of e.vals) for (const k of v.themes) if (!themes.some((t) => t.key === k)) themes.push({ key: k, name: nameOf(k), parent: null });
  if (entries.some((e) => e.vals.some((v) => !v.themes.length))) themes.push({ key: '', name: 'Values of no theme', parent: null });
  const known = (k) => sys0.themes.some((t) => t.key === k), pick = themes.find((t) => t.key === theme) ?? themes.find((t) => t.key && !known(t.key)) ?? themes[0] ?? { key: '', name: '', parent: null };
  // The themes under it that the system has not: what they set is the theme's too, its own over theirs.
  const chain = [pick.key]; let up = pick.parent; while (up && !known(up) && !chain.includes(up)) { const t = themes.find((x) => x.key === up); if (!t) break; chain.unshift(up); up = t.parent; }
  const rank = (v) => (v.themes.length ? Math.max(...v.themes.map((k) => chain.indexOf(k))) : pick.key ? -1 : 0), mineOf = (e) => e.vals.filter((v) => rank(v) >= 0);

  for (const e of entries) { const m = match(e); if (m) hit.set(e, m); }
  // Two of the file's tokens at one of the system's: the surer one is it, and two as sure are both left to a person.
  const claims = new Map(); for (const [e, [sure, v]] of hit) claims.set(v.var, [...(claims.get(v.var) ?? []), { e, sure }]);
  for (const list of claims.values()) { const best = Math.min(...list.map((x) => x.sure)), first = list.filter((x) => x.sure === best); for (const x of list) if (x.sure !== best || first.length > 1) hit.delete(x.e); }

  // What a token of the file comes to, in the first mode of the system's token it is held against.
  const plainOf = (e, v) => { const r = mineOf(e).length ? settle(valueIn(e, v.modes?.[0]), v.modes?.[0], v, 0, true) : null; return r?.v ?? null; };

  const byDot = new Map(entries.filter((e) => e.dot).map((e) => [e.dot.toLowerCase(), e])), byCss = new Map(entries.filter((e) => e.css).map((e) => [e.css, e]));
  const asked = (to) => { if (to.css) return byCss.get(to.css) ?? null; const d = to.dot.toLowerCase(); return byDot.get(d) ?? byDot.get(d.split('.').slice(1).join('.')) ?? null; };
  const bare = (to) => match({ css: to.css, keys: [wordsKey(to.css ?? to.dot)], words: words(to.css ?? to.dot) })?.[1] ?? null;
  const axisOf = (m) => sys.axes.find((a) => a.some((x) => x.name === m)), rootIn = (m) => isRoot(axisOf(m)?.find((x) => x.name === m)) || axisOf(m)?.[0].name === m;
  const last = (list) => list.reduce((a, b) => (!a || rank(b) > rank(a) || (rank(b) === rank(a) && (b.ctx === 'media') <= (a.ctx === 'media')) ? b : a), null);
  const own = (vals, m) => last(vals.filter((v) => v.modes.includes(m))), base = (vals) => last(vals.filter((v) => !v.modes.length));
  const valueIn = (e, m) => { const mine = mineOf(e), use = mine.length ? mine : e.vals.filter((v) => !v.themes.length); return (m && own(use, m)) ?? base(use) ?? null; };
  const colourAxis = sys.axes.find((a) => a.some((m) => DARK.test(m.name))), darkMode = colourAxis?.find((m) => DARK.test(m.name))?.name;
  const spoken = new Set(entries.flatMap((e) => mineOf(e).flatMap((v) => v.modes)).filter((m) => !rootIn(m)).map((m) => sys.axes.indexOf(axisOf(m))));

  // A value as the system takes it: a link where the token it names is the system's too, else what that one comes to.
  const settle = (val, m, sysVar, deep = 0, plain = false) => {
    if (!val) return null;
    const to = pointsAt(val.raw ?? val.said), said = val.said ?? val.raw;
    if (val.raw == null) return { why: 'Several values in one, where the system has one', said };
    if (!to) return { ...fitValue(val.raw, sysVar), said };
    const e = asked(to), v = (e && hit.get(e)?.[1]) ?? (e ? null : bare(to));
    if (!plain && v && v.var !== sysVar.var && kindOf(v).k === kindOf(sysVar).k) return { v: `var(${v.var})`, said };
    if (e && deep < 12) { const r = settle(valueIn(e, m), m, sysVar, deep + 1, plain); return r ? { ...r, said } : { why: 'Points at a token with no value here', said }; }
    if (!e && to.or) return { ...settle({ raw: to.or }, m, sysVar, deep + 1), said };
    return { why: deep < 12 ? 'Points at a token that is not in the file' : 'Points at itself', said };
  };
  // A token's values as one of the system's: in each mode that one has, or one for all of them.
  const take = (e, sysVar) => {
    const mine = mineOf(e), out = { modes: {}, left: [] }, names = (sysVar.modes ?? []).length > 1 ? sysVar.modes.map((n) => modeInName([n], sys.modes) ?? n) : null;
    const put = (m, val, linked) => { const r = settle(val, m, sysVar); if (!r || (linked && !/^var\(/.test(r.v ?? ''))) return; if (r.why) { if (!out.left.some((x) => x.why === r.why && x.value === r.said)) out.left.push({ label: e.label, value: r.said, why: r.why }); return; } if (m == null) out.all = r.v; else out.modes[m] = r.v; };
    const b = base(mine), said = [...new Set(mine.flatMap((v) => v.modes))];
    if (!names) { if (b) put(null, b); for (const m of said) if (colourAxis?.some((x) => x.name === m) || !b) { if (!b && said.length === 1) put(null, own(mine, m)); else put(m, own(mine, m)); } return out; }
    for (const m of new Set(names)) {
      const v = own(mine, m), ax = axisOf(m), still = b && (rootIn(m) || !ax || spoken.has(sys.axes.indexOf(ax)) || kindOf(sysVar).k !== 'colour');
      // A colour given once is the first mode's: the others keep their own, unless it follows another token, which has them.
      if (v || still) put(m, v ?? b); else if (b && pointsAt(b.raw)) put(m, b, true);
    }
    return out;
  };

  // A ramp that runs the other way is matched by how light its steps are, before anything follows one of them.
  const turned = turnedRamps(vars, [...hit].map(([e, [, v]]) => [e, v]), entries, plainOf), lit = new Set(turned.map(([e]) => e));
  if (turned.length) { const vs = new Set(turned.map(([, v]) => v.var)); for (const [e, [, v]] of hit) if (vs.has(v.var)) hit.delete(e); for (const [e, v] of turned) hit.set(e, [1, v]); }
  // Then what is left, on both sides, by what the names mean.
  const held = new Set([...hit.values()].map(([, v]) => v.var)), near = [];
  for (const [name, e] of similarOf(vars.filter((v) => !held.has(v.var)), entries.filter((e) => !hit.has(e) && mineOf(e).length), plainOf)) {
    const sysVar = vars.find((v) => v.var === name), t = take(e, sysVar);
    if (t.all != null || Object.keys(t.modes).length) near.push({ e, row: { var: name, label: e.label, ...(t.all != null ? { all: t.all } : {}), modes: t.modes, similar: true } });
  }

  const filled = [], unmatched = [], unread = [];
  for (const e of entries) {
    if (!mineOf(e).length) continue;
    const sysVar = hit.get(e)?.[1];
    if (sysVar) { const t = take(e, sysVar); unread.push(...t.left); if (t.all != null || Object.keys(t.modes).length) filled.push({ var: sysVar.var, label: e.label, ...(t.all != null ? { all: t.all } : {}), modes: t.modes, ...(lit.has(e) ? { similar: true } : {}) }); continue; }
    if (near.some((x) => x.e === e)) continue;
    // What it comes to, for a person to know it by.
    let v = valueIn(e, null) ?? mineOf(e)[0], deep = 0; for (let to; v && (to = pointsAt(v.raw)) && deep++ < 12;) { const n = asked(to); const next = n && valueIn(n, null); if (!next) break; v = next; }
    if (v.raw == null) { unread.push({ label: e.label, value: v.said, why: 'Several values in one, and no token of the system by its name' }); continue; }
    unmatched.push({ id: e.id, label: e.label, value: v.raw });
  }
  filled.push(...readable(vars, filled, near.map((x) => x.row)));
  const file = good[0]?.path.split(/[\\/]/).pop().replace(/\.[^.]+$/, '') ?? '', plainName = !/^(_?tokens?|theme(-tokens)?|tokens-studio|style-dictionary|variables?|index|main|global|root|design-tokens|light|dark)$/i.test(file) ? file.replace(/^_?(tokens?|theme)[-_.]+|[-_.]+(tokens?|theme|variables)$/gi, '').replace(/[-_.]+/g, ' ').trim().replace(/(^| )([a-z])/g, (_, a, c) => a + c.toUpperCase()) : '';
  return { themes, theme: pick.key, name: pick.key ? pick.name : plainName, parent: up && known(up) ? up : null, filled, unmatched, unread, notRead,
    leftModes: [...new Set([...found.flatMap((x) => x.modes), ...left])], oneMode: !!darkMode && !entries.some((e) => mineOf(e).some((v) => v.modes.includes(darkMode))) };
}

// The similar ones that leave what is written readable. Where a word or an icon could be told from what it sits on, and
// with the file's colours no longer can, that component keeps the system's.
function readable(vars, sure, near) {
  const byName = new Map(vars.flatMap((v) => [[v.var, v], [v.figma, v]])), set = new Map([...sure, ...near].map((f) => [f.var, f]));
  const at = (v, i, deep = 0) => { const f = set.get(v.var), m = v.modes?.[i], x = f && (f.modes[m] ?? f.all), to = /^var\((--[\w-]+)\)$/.exec(x ?? '')?.[1] ?? (x == null && v.aliases?.[i]); return to && byName.get(to) && deep < 12 ? at(byName.get(to), Math.min(i, (byName.get(to).modes?.length ?? 1) - 1), deep + 1) : x ?? v.values?.[i]; };
  const groups = new Map(); for (const v of vars) { const m = meaning(v.figma); if (!m.of.size || !['fill', 'words', 'icon', 'description'].includes(m.part)) continue; const k = [[...m.of].sort().join(' '), m.rank, m.tells, m.state].join('|'); groups.set(k, [...(groups.get(k) ?? []), { v, part: m.part }]); }
  const drop = new Set();
  for (const list of groups.values()) for (const fill of list.filter((x) => x.part === 'fill')) for (const on of list.filter((x) => x.part !== 'fill')) {
    if (!set.get(fill.v.var)?.similar && !set.get(on.v.var)?.similar) continue;
    const bad = (fill.v.values ?? []).some((c, i) => { const was = contrast(c, on.v.values?.[i]), is = contrast(at(fill.v, i), at(on.v, i)); return was >= 3 && is != null && is < 3; });
    if (bad) for (const x of [fill, on]) if (set.get(x.v.var)?.similar) drop.add(x.v.var);
  }
  return near.filter((f) => !drop.has(f.var));
}
