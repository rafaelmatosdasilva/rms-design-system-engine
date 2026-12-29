// own-cells.mjs - a system published as whole stylesheets, one a mode (light_desktop.css, dark_phone.css) or a few with modes
// inside them, handed back the same way: every file under its own name, with only the changed values different.
//
//   isCells(files)               → whether these files are such a set: each says what it is for (cells)
//   cellBook(files, sys)         → { find, value, end, pointsAt }, as own-format.mjs bookFor, over the whole set
//   cellEdit(files, changes, o)  → { files, left, faults }, as own-format.mjs ownEdit. o: { sys, folder: a new theme's own }
//
// files: [{ path, name, text, theme, cells }] (hosted-tokens.mjs hostedSet). A cell is one mode in one file: the file itself
// (on: null) or a block inside it (on: its selector), its colour, its size, and the part of the tokens it holds. base: the
// ones the others are measured from. What a cell does not say it takes from its file, and a file from the base of its part.
//
// A product loads one of them at a time, so a new theme is a whole set too: a file with only what it changes would leave
// every other token without a value. A value changed in one mode goes to each cell of that mode that held the same value,
// and one that has its own (a size of its own on a phone) keeps it. Where no file points at a token, none starts to: the
// value itself is written. Each file is changed and read back by own-format.mjs.
import { bookFor, ownEdit } from './own-format.mjs';
import { sameText } from './own-values.mjs';
import { parseColorWide } from './css-values.mjs';
import { keyOf } from './theme-parts.mjs';

const KINDS = ['colour', 'size'], OWN = 'Base';
export const isCells = (files) => !!files?.length && files.every((f) => f.cells);

// A file on its own: its own mode, and each one inside it a choice apart, so none is held to another.
const sysOf = (f) => { const axes = f.cells.map((c) => [{ name: c.on ?? OWN, cssSelector: c.on ?? 'root' }]); return { axes, modes: axes.flat(), themes: [] }; };
const asDoc = (f) => ({ path: f.path, text: f.text, theme: 'set' }), read = new WeakMap();   // each file is read once: a menu asks of the same ones again and again
const bookOf = (f) => { if (!read.has(f)) read.set(f, bookFor([asDoc(f)], sysOf(f), 'set', [], {})); return read.get(f); };

function gridOf(files, sys) {
  const cells = files.flatMap((f) => f.cells.map((c) => ({ ...c, f }))), base = cells.find((c) => c.base) ?? cells[0];
  for (const c of cells) { const top = cells.find((x) => x.f === c.f && !x.on); c.up = c !== top ? top : [cells.find((x) => x.base && !x.on && x.part === c.part), cells.find((x) => x.part === c.part)].find((x) => x && x !== c && x.f !== c.f && !c.base) ?? null; }
  const slot = (c, n) => { const s = bookOf(c.f).value(n, c.on ?? OWN); return s && c.on && s === bookOf(c.f).value(n, OWN) ? null : s; };
  const says = (c, n) => { const s = slot(c, n); return s ? s.end ?? s.raw : null; }, held = (c, n) => says(c, n) ?? (c.up ? held(c.up, n) : null), slotAt = (c, n) => slot(c, n) ?? (c.up ? slotAt(c.up, n) : null);
  const wordsOf = (m) => [m.name, m.snapshotKey, /=(.+)$/.exec(m.cssSelector ?? '')?.[1], /^class:(.+)$/.exec(m.cssSelector ?? '')?.[1]].filter(Boolean).map(keyOf);
  const at = (m) => { for (const kind of KINDS) for (const c of cells) if (c[kind] && wordsOf(m).includes(keyOf(c[kind]))) return { kind, word: c[kind] }; return null; };
  // Which cells a mode is, those that say its values first: null where the set has no such mode.
  const modeOf = (name) => {
    const axis = sys.axes.find((a) => a.some((m) => m.name === name)), m = axis?.find((x) => x.name === name); if (!m) return null;
    let on = at(m);
    if (!on) { if ((m.cssSelector ?? 'root') !== 'root') return null; const kin = axis.map(at).find(Boolean); on = kin ? { kind: kin.kind, word: base[kin.kind] } : { kind: null }; }
    const mine = cells.filter((c) => !on.kind || c[on.kind] === on.word), first = (c) => KINDS.every((k) => k === on.kind || c[k] === base[k]);
    return { ...on, cells: mine, refs: [...mine.filter(first), ...mine.filter((c) => !first(c))] };
  };
  const refOf = (m, n) => m.refs.find((c) => held(c, n) != null) ?? null;
  return { cells, base, says, held, slotAt, modeOf, refOf };
}

export function cellBook(files, sys) {
  const g = gridOf(files, sys), value = (n, mode) => { const m = g.modeOf(mode), c = m && (g.refOf(m, n) ?? g.cells.find((x) => x.base && g.held(x, n) != null)); return c ? g.slotAt(c, n) : null; };
  const pointsAt = (n, mode) => /^var\(\s*(--[\w-]+)\s*\)$/.exec(value(n, mode)?.raw ?? '')?.[1] ?? null;
  const end = (n, mode, deep = 0) => { const s = value(n, mode), to = deep < 12 && pointsAt(n, mode); return to ? end(to, mode, deep + 1) : s ? s.end ?? s.raw : null; };
  return { find: (n) => g.cells.some((c) => g.says(c, n) != null) || null, value, end, pointsAt };
}

// color-mix(in srgb, <colour> 24%, transparent), as Figma's opacity on an alias is written, is that colour at that share.
const mixed = (v) => String(v).replace(/^color-mix\(in srgb, (.+) ([\d.]+)%, transparent\)$/, (all, c, share) => {
  const p = parseColorWide(c.trim()); if (!p) return all;
  return `rgba(${p.slice(0, 3).map((x) => Math.round(x)).join(', ')}, ${+(p[3] * share / 100).toFixed(4)})`;
});

export function cellEdit(files, changes, { sys, folder = null } = {}) {
  const g = gridOf(files, sys), set = new Map(g.cells.map((c) => [c, new Map()])), left = [], faults = [], out = [];
  const flat = !files.some((f) => /:\s*[^;{}]*var\(\s*--/.test(f.text.replace(/\/\*[\s\S]*?\*\//g, '')));
  const modes = Object.keys(changes).map((m) => [m, g.modeOf(m)]), rank = ([, m]) => (m ? KINDS.indexOf(m.kind) * 2 + (m.word && m.word !== g.base[m.kind] ? 1 : 0) : 0);
  // A size wins over a colour, as the last block of a stylesheet does.
  for (const [mode, m] of modes.sort((a, b) => rank(a) - rank(b))) for (const [n, v] of Object.entries(changes[mode] ?? {})) {
    const ref = m && g.refOf(m, n); if (!ref) { left.push({ name: n, why: m ? 'none' : 'place' }); continue; }
    const was = g.held(ref, n); for (const c of m.cells) { const h = g.held(c, n); if (h != null && sameText(h, was)) set.get(c).set(n, String(v)); }
  }
  if (left.length) return { files: [], left, faults };
  // What a token comes to in one cell once everything is changed, with no name left in it where the files name none.
  const near = (c, n) => g.cells.find((x) => x.colour === c.colour && x.size === c.size && g.held(x, n) != null) ?? g.cells.find((x) => x.base && g.held(x, n) != null) ?? null;
  const raw = (c, n) => set.get(c).get(n) ?? g.says(c, n) ?? (c.up ? raw(c.up, n) : null);
  const comes = (c, n, deep = 0) => { const v = raw(c, n); return v == null || !flat ? v : solid(c, v, deep); };
  const solid = (c, v, deep) => { let lost = false; const s = String(v).replace(/var\(\s*(--[\w-]+)\s*(?:,[^()]*)?\)/g, (all, to) => { const at = g.held(c, to) != null ? c : near(c, to), x = at && deep < 12 ? comes(at, to, deep + 1) : null; if (x == null) lost = true; return x ?? all; }); return lost ? null : mixed(s); };
  const names = new Set([...set.values()].flatMap((m) => [...m.keys()]));
  for (const f of files) {
    const mine = {};
    for (const c of g.cells.filter((x) => x.f === f)) for (const n of names) {
      const own = g.says(c, n), put = (v) => { (mine[c.on ?? OWN] ??= {})[n] = v; }, now = comes(c, n);
      if (now == null) { if (set.get(c).has(n)) left.push({ name: n, why: 'place' }); continue; }
      if (own != null) { if (!sameText(own, now)) put(now); continue; }
      // It says nothing of its own and follows another: said here only where the two part.
      const kept = set.get(c).has(n) ? now : g.held(c, n), first = c.up && comes(c.up, n); if (kept != null && first != null && !sameText(kept, first)) put(kept);
    }
    const from = files.find((x) => x.cells.some((c) => c.base && !c.on && c.part === f.cells[0].part)) ?? files[0], r = ownEdit([asDoc(f)], mine, { sys: sysOf(f), theme: 'set', system: [{ path: from.path, text: from.text, theme: '' }] });
    left.push(...r.left); faults.push(...r.faults.map((x) => x.replace(` in ${OWN}`, ` in ${f.name}`)));
    out.push({ ...f, path: folder ? `${folder}/${f.name}` : f.path, text: r.files[0].text, was: f.text });
  }
  return { files: out, left: [...new Map(left.map((l) => [l.name, l])).values()], faults };
}
