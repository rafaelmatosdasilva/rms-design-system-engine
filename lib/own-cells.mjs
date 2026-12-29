// own-cells.mjs - a system published as one whole stylesheet a mode (light_desktop.css, dark_phone.css), handed back the
// same way: every file under its own name, each holding all of its tokens, with only the changed values different.
//
//   isCells(files)               → whether these files are such a set: each says the colour and the size it is for (cell)
//   cellBook(files, sys)         → { find, value, end, pointsAt }, as own-format.mjs bookFor, over the whole set
//   cellEdit(files, changes, o)  → { files, left, faults }, as own-format.mjs ownEdit. o: { sys, folder: a new theme's own }
//
// files: [{ path, name, text, theme, cell: { colour, size }, base }], base: the one the others are measured from.
//
// A product loads one of them at a time, so a new theme is a whole set too: a file with only what it changes would leave
// every other token without a value. A value changed in one mode goes to each file of that mode that held the same value,
// and one that has its own (a size of its own on a phone) keeps it. Where no file points at a token, none starts to: the
// value itself is written. Each file is changed and read back by own-format.mjs.
import { bookFor, ownEdit } from './own-format.mjs';
import { sameText } from './own-values.mjs';
import { parseColorWide } from './css-values.mjs';
import { keyOf } from './theme-parts.mjs';

const ONE = { axes: [[{ name: 'Base', cssSelector: 'root' }]], modes: [{ name: 'Base', cssSelector: 'root' }], themes: [] }, KINDS = ['colour', 'size'];
export const isCells = (files) => !!files?.length && files.every((f) => f.cell);

const read = new WeakMap();   // each file is read once: a menu asks of the same ones again and again
const bookOf = (f) => { if (!read.has(f)) read.set(f, bookFor([{ path: f.path, text: f.text, theme: 'set' }], ONE, 'set', [], {})); return read.get(f); };
const has = (f, n) => bookOf(f).value(n, 'Base'), says = (f, n) => { const s = has(f, n); return s ? s.end ?? s.raw : null; };

function gridOf(files, sys) {
  const base = files.find((f) => f.base) ?? files[0], held = (f, n) => says(f, n) ?? says(base, n);
  const wordsOf = (m) => [m.name, m.snapshotKey, /=(.+)$/.exec(m.cssSelector ?? '')?.[1], /^class:(.+)$/.exec(m.cssSelector ?? '')?.[1]].filter(Boolean).map(keyOf);
  const at = (m) => { for (const kind of KINDS) for (const f of files) if (f.cell[kind] && wordsOf(m).includes(keyOf(f.cell[kind]))) return { kind, word: f.cell[kind] }; return null; };
  // Which files a mode is, and the one that says its values: null where the set has no such mode.
  const modeOf = (name) => {
    const axis = sys.axes.find((a) => a.some((m) => m.name === name)), m = axis?.find((x) => x.name === name); if (!m) return null;
    let on = at(m);
    if (!on) { if ((m.cssSelector ?? 'root') !== 'root') return null; const kin = axis.map(at).find(Boolean); on = kin ? { kind: kin.kind, word: base.cell[kin.kind] } : { kind: null }; }
    const mine = files.filter((f) => !on.kind || f.cell[on.kind] === on.word), ref = mine.find((f) => KINDS.every((k) => k === on.kind || f.cell[k] === base.cell[k])) ?? mine[0];
    return { ...on, files: mine, ref };
  };
  return { base, held, modeOf };
}

export function cellBook(files, sys) {
  const g = gridOf(files, sys), ref = (mode) => g.modeOf(mode)?.ref ?? null;
  const value = (n, mode) => { const f = ref(mode); return f ? has(f, n) ?? has(g.base, n) : null; };
  const pointsAt = (n, mode) => /^var\(\s*(--[\w-]+)\s*\)$/.exec(value(n, mode)?.raw ?? '')?.[1] ?? null;
  const end = (n, mode, deep = 0) => { const s = value(n, mode), to = deep < 12 && pointsAt(n, mode); return to ? end(to, mode, deep + 1) : s ? s.end ?? s.raw : null; };
  return { find: (n) => files.some((f) => has(f, n)) || null, value, end, pointsAt };
}

// color-mix(in srgb, <colour> 24%, transparent), as Figma's opacity on an alias is written, is that colour at that share.
const mixed = (v) => String(v).replace(/^color-mix\(in srgb, (.+) ([\d.]+)%, transparent\)$/, (all, c, share) => {
  const p = parseColorWide(c.trim()); if (!p) return all;
  return `rgba(${p.slice(0, 3).map((x) => Math.round(x)).join(', ')}, ${+(p[3] * share / 100).toFixed(4)})`;
});

export function cellEdit(files, changes, { sys, folder = null } = {}) {
  const g = gridOf(files, sys), set = new Map(files.map((f) => [f, new Map()])), left = [], faults = [], out = [];
  const flat = !files.some((f) => /:\s*[^;{}]*var\(\s*--/.test(f.text.replace(/\/\*[\s\S]*?\*\//g, '')));
  const modes = Object.keys(changes).map((m) => [m, g.modeOf(m)]), rank = ([, m]) => (m ? KINDS.indexOf(m.kind) * 2 + (m.word && m.word !== g.base.cell[m.kind] ? 1 : 0) : 0);
  // A size wins over a colour, as the last block of a stylesheet does.
  for (const [mode, m] of modes.sort((a, b) => rank(a) - rank(b))) for (const [n, v] of Object.entries(changes[mode] ?? {})) {
    if (!m) { left.push({ name: n, why: 'place' }); continue; }
    const was = g.held(m.ref, n), holders = m.files.filter((f) => { const h = g.held(f, n); return h != null && (was == null || sameText(h, was)); });
    if (!holders.length) left.push({ name: n, why: 'none' }); for (const f of holders) set.get(f).set(n, String(v));
  }
  if (left.length) return { files: [], left, faults };
  // What a token comes to in one file once everything is changed, with no name left in it where the files name none.
  const comes = (f, n, deep = 0) => { const v = set.get(f).get(n) ?? says(f, n) ?? (f === g.base ? null : set.get(g.base).get(n) ?? says(g.base, n)); return v == null || !flat ? v : solid(f, v, deep); };
  const solid = (f, v, deep = 0) => { let lost = false; const s = String(v).replace(/var\(\s*(--[\w-]+)\s*(?:,[^()]*)?\)/g, (all, to) => { const x = deep < 12 ? comes(f, to, deep + 1) : null; if (x == null) lost = true; return x ?? all; }); return lost ? null : mixed(s); };
  const names = new Set([...set.values()].flatMap((m) => [...m.keys()]));
  for (const f of files) {
    const mine = {};
    for (const n of names) {
      const now = comes(f, n); if (now == null) { if (set.get(f).has(n)) left.push({ name: n, why: 'place' }); continue; }
      if (says(f, n) != null) { if (!sameText(says(f, n), now)) mine[n] = now; continue; }
      // It says nothing of its own and follows the first file: said here only where the two part.
      const kept = set.get(f).has(n) ? now : says(g.base, n), first = comes(g.base, n); if (kept != null && first != null && !sameText(kept, first)) mine[n] = kept;
    }
    const r = ownEdit([{ path: f.path, text: f.text, theme: 'set' }], { Base: mine }, { sys: ONE, theme: 'set', system: [{ path: g.base.path, text: g.base.text, theme: '' }] });
    left.push(...r.left); faults.push(...r.faults.map((x) => x.replace(' in Base', ` in ${f.name}`)));
    out.push({ ...f, path: folder ? `${folder}/${f.name}` : f.path, text: r.files[0].text, was: f.text });
  }
  return { files: out, left: [...new Map(left.map((l) => [l.name, l])).values()], faults };
}
