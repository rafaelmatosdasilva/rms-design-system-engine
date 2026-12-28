// own-format.mjs - a theme's tokens in the files the system itself keeps them in, ready to take the place of those files.
//
// Every other export (token-exports.mjs) is written the engine's way. This one is the team's own file with only the
// changed values changed: each stands where it stood, in the notation, the unit and the case it was in, and every other
// byte is the file's own. A token the theme did not say yet goes into the block of its mode, in the order the system says
// it. A new theme is another theme's file (the one it starts from, else the system's own) with only what it changes left
// in it. Each result is read again before it is handed over, and a value lost, changed or moved to another mode stops it.
//
//   systemOf({ axes, themes })   → sys: axes, the modes ([{ name, cssSelector }]) one list a choice; themes, [{ key, name }]
//   readFiles(files, sys)        → docs. files: [{ path, text, theme, only?, mode? }] (own-sheet.mjs)
//   ownEdit(files, changes, o)   → { files: [{ path, text, was }], left: [{ name, why }], faults: [text] }
//   ownNew(files, changes, o)    → the same, for a theme that has no file yet
//   bookFor(files, sys, theme, vars, names) → { find, value, end, pointsAt }   one theme's tokens, looked up
//   sourcesOf(sources, built, o) → { files, of, script }      which files a build's stylesheet comes from
//       files: the theme's own (ownNew: the mould's); changes: { mode: { '--x': value } }, a value as CSS says it
//       o: { sys, theme: its key, system: [file] the system's own, names: { '--x': the name it has in Figma } }
//       script: names whose value a build works out, never written
//       ownNew also takes: name, from: the mould's { key, name } ('' the system's own), base: the theme it is drawn over
//
// A slot is one token's value in one place: { name, raw, doc, from, to, places } with where it counts: { themes, modes,
// base (what every mode falls back to), ctx }. A mode written in two places (its attribute, and the computer's own dark
// setting) is changed in both.
import { readSheet, followScss, sheetEdit, sheetInsert, sheetPrune, renamed, wordsKey } from './own-sheet.mjs';
import { readJson, jsonEdit, jsonInsert, jsonMode, jsonPrune, refTo } from './own-json.mjs';
import { sameText, notationOf } from './own-values.mjs';
import { keyOf } from './theme-parts.mjs';

const isRoot = (m) => (m?.cssSelector ?? 'root') === 'root';
export function systemOf({ axes = [], themes = [] } = {}) {
  const real = axes.filter((a) => a?.length), list = real.length ? real : [[{ name: 'Light', cssSelector: 'root' }]];
  return { axes: list, modes: list.flat(), themes };
}
export function readFiles(files, sys) {
  const docs = files.map((f) => (/\.(css|scss|less)$/i.test(f.path) ? readSheet(f, sys) : readJson(f, sys)));
  followScss(docs); return docs;
}

const varOf = (raw) => /^var\(\s*(--[\w-]+)\s*(?:,[\s\S]*)?\)$/.exec(String(raw).trim())?.[1] ?? null;
const refOf = (raw) => /^\{([^{}]+)\}$/.exec(String(raw).trim())?.[1]?.replace(/\.value$/, '') ?? null;

// The files as one theme's tokens: what each is, in each mode, and where.
function bookOf(docs, theme, sys, o = {}) {
  const css = docs.filter((d) => d.kind !== 'json'), json = docs.filter((d) => d.kind === 'json'), mineIn = (doc, p) => (p.themes.length ? p.themes.includes(theme) : doc.theme === theme && !doc.only) || (doc.only === theme && !p.themes.length);
  const by = new Map(), add = (k, slot, place) => { if (!by.has(k)) by.set(k, []); by.get(k).push({ slot, place }); };
  for (const d of css) for (const s of d.slots) for (const p of s.places) if (mineIn(d, p)) add(s.name, s, p);
  const keyed = new Map();
  for (const d of json) for (const s of d.slots) s.names.forEach(([k, p], i) => { if (!(p.themes.length ? p.themes.includes(theme) : d.theme === theme)) return; if (!keyed.has(k)) keyed.set(k, []); keyed.get(k).push({ slot: s, place: p, alt: i > 0 }); });
  // The words a build puts before every name (--acme-color-x for color.x), as most of the names say it.
  const prefix = o.prefix ?? 0, parts = (n) => String(n).replace(/^--/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean);
  const find = (name) => {
    if (by.has(name)) return by.get(name);
    const keys = [parts(name).slice(prefix).join('').toLowerCase(), wordsKey(name), ...(o.names?.[name] ? [wordsKey(o.names[name])] : [])];
    for (const k of keys) for (const tail of ['', 'default', 'base', 'value']) { const hit = keyed.get(k + tail); if (hit) { const own = hit.filter((x) => !x.alt); return own.length ? own : hit; } }
    return null;
  };
  const strict = (list) => { const t = list.filter((x) => !x.place.loose); return t.length ? t : list; };
  // The one that wins for a mode: its own last, else what every mode falls back to. every: one in each place it is written.
  const lastOf = (list) => { const m = new Map(); for (const x of list) m.set(`${x.place.ctx}`, x); return [...m.values()]; };
  const own = (name, mode) => lastOf(strict(find(name) ?? []).filter((x) => x.place.modes.includes(mode)));
  const base = (name) => lastOf(strict(find(name) ?? []).filter((x) => x.place.base)).at(-1) ?? null;
  const value = (name, mode) => { const o1 = own(name, mode), first = o1.find((x) => x.place.ctx === 'sel') ?? o1[0], axis = sys.axes.find((a) => a.some((m) => m.name === mode)), b = base(name); return (axis?.some((m) => m.name === mode && isRoot(m)) ? b ?? first : first ?? b)?.slot ?? null; };
  return { find, own, base, value, names: [...by.keys()], json: json.length > 0, docs };
}
const prefixOf = (docs, vars) => {
  const keys = new Set(docs.filter((d) => d.kind === 'json').flatMap((d) => d.slots.flatMap((s) => s.names.map(([k]) => k)))); if (!keys.size || !vars.length) return 0;
  const parts = vars.map((n) => String(n).replace(/^--/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean));
  return [0, 1, 2].map((n) => [n, parts.filter((p) => p.length > n && keys.has(p.slice(n).join('').toLowerCase())).length]).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
};
// One theme's tokens to look things up in: value(name, mode) the slot, end() what it comes to, pointsAt() the variable it names.
export function bookFor(files, sys, theme, vars, names) {
  const docs = readFiles(files, sys), prefix = prefixOf(docs, vars), b = bookOf(docs, theme, sys, { prefix, names }), said = (s) => s?.end ?? s?.raw ?? null;
  const at = (path) => docs.flatMap((d) => d.slots).find((s) => s.path && (s.path.join('.') === path || s.path.slice(1).join('.') === path)), varAt = (s) => s && vars.find((v) => (b.find(v) ?? []).some((x) => x.slot === s));
  const pointsAt = (n, m) => { const raw = said(b.value(n, m)); return raw == null ? null : varOf(raw) ?? (refOf(raw) ? varAt(at(refOf(raw))) ?? null : null); };
  const end = (n, m, deep = 0) => { const raw = said(b.value(n, m)), to = raw != null && deep < 12 ? pointsAt(n, m) : null; return to ? end(to, m, deep + 1) : raw; };
  return { find: b.find, value: b.value, end, pointsAt };
}

const PX_NUMBER = /^-?\d*\.?\d+$/;
// Whether a source's value and the one its build wrote are one value: 16 in the source and 16px or 1rem in what it wrote are.
const cameTo = (raw, built) => { if (raw == null || built == null) return false; if (sameText(raw, built)) return true; if (!PX_NUMBER.test(raw)) return false; const m = /^(-?\d*\.?\d+)(px|rem|ms|s|%)?$/.exec(built); return !!m && Math.abs(+raw - m[1] * ({ rem: 16, s: 1000, '%': 0.01 }[m[2]] ?? 1)) < 0.001; };
// The source files a built stylesheet's values come from: those that hold one of its tokens, and the tokens whose value is
// not in them as it is (a script worked it out), so nothing is ever written over one. built, system: files of a theme and of
// the system as built; sources: every file that may be one. → { files: [path], of, script: ['--x'] }
export function sourcesOf(sources, built, { sys, theme = '', system = [], names = {} }) {
  const css = readFiles(built, sys), own = bookOf(css, theme, sys), docs = readFiles(sources, sys), vars = own.names, prefix = prefixOf(docs, vars), o = { prefix, names };
  const mine = bookOf(docs, theme, sys, o), up = theme === '' ? mine : bookOf(docs, '', sys, o), sysCss = theme === '' ? own : bookOf(readFiles(system, sys), '', sys), used = new Set(), script = [];
  const paths = new Map(); for (const d of docs) if (d.kind === 'json') for (const s of d.slots) { const k = s.path.join('.'); if (!paths.has(k)) paths.set(k, s); }
  const cssEnd = (n, m) => { let s = own.value(n, m) ?? sysCss.value(n, m), i = 0; while (s && i++ < 12) { const v = varOf(s.end ?? s.raw); if (!v) break; s = own.value(v, m) ?? sysCss.value(v, m); } return s ? s.end ?? s.raw : null; };
  const end = (s, m) => { let i = 0; while (s && i++ < 12) { const raw = s.end ?? s.raw, v = varOf(raw), r = refOf(raw); if (!v && !r) return raw; const at = r && paths.get(r); s = v ? mine.value(v, m) ?? up.value(v, m) : at ? (at.names.map(([k]) => mine.value(`--${k}`, m) ?? null).find(Boolean) ?? at) : null; } return null; };
  for (const n of vars) {
    const modes = sys.modes.filter((m) => own.value(n, m.name)), slots = modes.map((m) => [m.name, mine.value(n, m.name) ?? up.value(n, m.name)]);
    if (modes.length && slots.every(([m, s]) => s && cameTo(end(s, m), cssEnd(n, m)))) for (const [, s] of slots) used.add(s.doc); else script.push(n);
  }
  return { files: docs.filter((d) => used.has(d)).map((d) => d.path), of: vars.length, script };
}

const put = (docs, edits) => docs.map((doc) => {
  const mine = edits.filter((e) => e.doc === doc), blocks = new Map(), flat = [];
  mine.forEach((e, i) => { if (!e.block) { flat.push({ ...e, i }); return; } if (!blocks.has(e.block)) { blocks.set(e.block, { ...e, i, body: '' }); flat.push(blocks.get(e.block)); } blocks.get(e.block).body += e.text; });
  let text = doc.text;
  // From the end, so a place stays where it was read. Two at one place keep their order.
  for (const e of flat.sort((a, b) => b.from - a.from || b.to - a.to || b.i - a.i)) text = text.slice(0, e.from) + (e.block ? e.open + e.body + e.close : e.text) + text.slice(e.to);
  return { ...fileOf(doc), text, ...(doc.fresh ? {} : { was: doc.text }) };
});
const fileOf = (d) => ({ path: d.path, theme: d.theme, ...(d.only ? { only: d.only } : {}), ...(d.mode ? { mode: d.mode } : {}) });

function edit(files, changes, o, fixed) {
  const { sys, theme = '', system = [], names = {}, also = [], script = [] } = o, docs = readFiles(files, sys), sysDocs = theme === '' ? docs : readFiles(system, sys), others = readFiles(also, sys);
  const vars = o.vars ?? [...new Set([...Object.values(changes).flatMap(Object.keys), ...Object.keys(names)])], prefix = prefixOf([...docs, ...sysDocs, ...others], vars);
  const mine = bookOf(docs, theme, sys, { prefix, names }), up = theme === '' ? mine : bookOf(sysDocs, '', sys, { prefix, names });
  const every = [...docs, ...others, ...sysDocs.filter((d) => !docs.includes(d))], order = up.names.length ? [...up.names, ...mine.names.filter((n) => !up.names.includes(n))] : mine.names;
  const edits = [], left = [], later = [], json = docs.length ? docs.every((d) => d.kind === 'json') : sysDocs.some((d) => d.kind === 'json');
  // The notation most of the files' colours are in, for a value with none of its own to follow.
  const count = {}; for (const d of every) for (const s of d.slots) { const n = notationOf(s.end ?? s.raw); if (n && !(n === 'hex' && s.raw.length < 7)) (count[n] ??= []).push(s.end ?? s.raw); }
  const usual = Object.values(count).sort((a, b) => b.length - a.length)[0]?.[0] ?? null;
  const likeOf = (name, mode) => { let s = mine.value(name, mode) ?? up.value(name, mode), n = 0; while (s && n++ < 12) { const raw = s.end ?? s.raw, v = varOf(raw), r = refOf(raw), next = v ? mine.value(v, mode) ?? up.value(v, mode) : r ? slotAt(r) : null; if (!next || next === s) break; s = next; } return s && !varOf(s.raw) && !refOf(s.raw) ? s : null; };
  const slotAt = (path) => { for (const d of every) for (const s of d.slots) if (s.path && (s.path.join('.') === path || s.path.slice(1).join('.') === path)) return s; return null; };
  const refIn = (value, mode) => { const v = varOf(value); if (refOf(value)) return String(value).trim(); if (!v) return null; const s = mine.value(v, mode) ?? up.value(v, mode); return s?.path ? refTo(s, every) : undefined; };
  const isColour = (v) => !!notationOf(v), as = (name, mode, value) => { const s = likeOf(name, mode); return s ? s.end ?? s.raw : isColour(value) ? usual : null; };
  const change = (x, mode, name, value) => {
    const { slot } = x;
    if (slot.doc.kind === 'json') { const ref = refIn(value, mode); if (ref === undefined) return 'ref'; const e = jsonEdit(slot, value, { ref, sample: likeOf(name, mode), like: as(name, mode, value) }); if (!e) return 'shape'; edits.push(...e); return null; }
    edits.push(...sheetEdit(slot, value, as(name, mode, value))); return null;
  };
  const insert = (mode, name, value, after = null) => {
    const made = every.some((d) => (d.made ?? []).some((re) => re.test(name))) && !mine.find(name) && !(theme !== '' && up.find(name));
    if (made) return 'script';
    if (json) {
      const slot = up.value(name, mode ?? sys.modes.find(isRoot)?.name) ?? mine.value(name, mode ?? sys.modes.find(isRoot)?.name); if (!slot?.path) return 'none';
      const ref = refIn(value, mode); if (ref === undefined) return 'ref';
      const o1 = { slot, value, ref, like: as(name, mode, value) }, root = sys.modes.find(isRoot)?.name;
      // The files that are of this mode (or of none), or hold a set that is: { path: the set's own names }.
      const setIn = (d, t) => d.slots.find((s) => s.set && (s.set.themes.length ? s.set.themes.includes(t) : d.theme === t) && (mode == null ? !s.set.mode || s.set.mode === root : s.set.mode === mode))?.set ?? null;
      const says = (d) => !!setIn(d, d.theme) || (!d.slots.some((s) => s.set) && (d.fileMode ?? null) === mode), at = docs.filter((d) => setIn(d, theme) || says(d));
      const here = mode == null ? null : mine.base(name)?.slot, axis = sys.axes.find((x) => x.some((m) => m.name === mode)), like = mode == null ? null : sysDocs.find(says);
      // Written after the rest, each into the files as the last one left them: two of one new group share the group.
      const into = at.length ? at : mode == null && !docs.some((d) => d.slots.some((s) => s.set)) ? docs : [], set = into.map((d) => setIn(d, theme)?.path).find(Boolean) ?? null;
      const inside = into.length ? (list) => jsonInsert(list.filter((_, i) => into.includes(docs[i])), { ...o1, set }) : null;
      if (inside?.(docs)) { later.push([name, inside]); return null; }
      const beside = here && ((list) => { const d = list[docs.indexOf(here.doc)], s = d?.slots.find((x) => !x.box && x.path.join('.') === here.path.join('.')); return s ? jsonMode(s, mode, { ...o1, base: axis?.find(isRoot)?.name, docs: [...list, ...every] }) : null; });
      if (beside?.(docs)) { later.push([name, beside]); return null; }
      // The mode is a file of its own in the system, and this theme has none yet: it gets one beside its others.
      if (like && docs.length) {
        const host = docs[0].path, path = `${host.includes('/') ? host.slice(0, host.lastIndexOf('/') + 1) : ''}${like.path.split('/').pop()}`;
        if (!docs.some((d) => d.path === path)) { const d = readFiles([{ path, theme, mode, fresh: true, text: `{}${like.nl}` }], sys)[0], n = docs.push(d) - 1, add = (list) => jsonInsert([list[n]], o1); if (add(docs)) { later.push([name, add]); return null; } docs.pop(); }
      }
      return 'place';
    }
    if (theme === '' && !mine.find(name)) return 'none';   // the system's own files never say it: nothing of a system is made up
    const host = mode == null ? docs : docs.filter((d) => !d.mode || d.mode === mode), e = sheetInsert(host.length ? host : docs, { theme, mode, name, value, like: as(name, mode, value), order, sys, docs: every, after });
    if (!e) return 'place'; edits.push(...e); return null;
  };
  const want = {};   // name → axis → mode → value
  for (const [mode, by] of Object.entries(changes)) { const a = sys.axes.findIndex((x) => x.some((m) => m.name === mode)); if (a < 0) continue; for (const [n, v] of Object.entries(by)) if (v != null) ((want[n] ??= {})[a] ??= {})[mode] = String(v); }
  const expected = [];
  for (const n of script) if (want[n]) { left.push({ name: n, why: 'script' }); delete want[n]; }
  for (const [name, axes] of Object.entries(want)) for (const [a, wanted] of Object.entries(axes)) {
    const axis = sys.axes[a], root = axis.find(isRoot)?.name ?? null, whys = [], say = (w) => { if (w) whys.push(w); };
    const now = {}; for (const m of axis) { const s = mine.value(name, m.name); now[m.name] = s ? s.raw : null; }
    const B = mine.base(name), goal = (m) => wanted[m] ?? now[m];
    const matches = (x, m) => sameValue(x.slot, wanted[m], m);
    // No mode is the one the others fall back to, and every one is given the same: said once, where it stood.
    const one = !root && B && !B.slot.places?.some((p) => p.modes.length) && axis.every((m) => m.name in wanted && sameText(wanted[m.name], wanted[axis[0].name]) && !mine.own(name, m.name).length);
    if (one) { for (const m of axis) expected.push([name, m.name, wanted[m.name]]); if (!matches(B, axis[0].name)) say(change(B, axis[0].name, name, wanted[axis[0].name])); if (whys.length) left.push({ name, why: whys[0] }); continue; }
    for (const m of axis.map((x) => x.name).sort((p, q) => (q === root) - (p === root))) {
      if (!(m in wanted)) {
        // It follows the value every mode falls back to: once that one moves, it is given what it had.
        if (fixed || !root || !(root in wanted) || mine.own(name, m).length) continue;
        if (B && (B.slot.places?.some((p) => p.modes.length) || (theme !== '' && up.own(name, m).length))) continue;
        const h = B ? B.slot : up.value(name, m), had = h?.end ?? h?.raw; if (had == null || sameText(had, wanted[root])) continue;
        say(insert(m, name, had)); expected.push([name, m, had]); continue;
      }
      const v = wanted[m]; expected.push([name, m, v]);
      const own = mine.own(name, m), shared = (x) => { const p = x.slot.places ?? x.slot.names.map((y) => y[1]); return p.some((q) => (q.themes.length > 1 || (q.themes.length === 1 && q.themes[0] !== theme) || q.modes.some((k) => k !== m && !(k in wanted && sameText(wanted[k], v))) || (q.base && m !== root))) && x.slot.places; };
      if (own.length && own.some(shared)) { say(insert(m, name, v, own.find(shared).slot)); if (m === root && B && !shared(B)) say(change(B, m, name, v)); continue; }
      for (const x of own) if (!matches(x, m)) say(change(x, m, name, v));
      if (m === root) { if (B) { if (!matches(B, m)) say(shared(B) ? insert(null, name, v, B.slot) : change(B, m, name, v)); } else if (!own.length) say(insert(null, name, v)); continue; }
      if (own.length) continue;
      if (B && sameText(root && root in wanted ? wanted[root] : B.slot.raw, v)) continue;
      if (!B && root && root in wanted && sameText(wanted[root], v) && !up.own(name, m).length) continue;
      say(insert(m, name, v));
    }
    if (whys.length) left.push({ name, why: whys[0] });
  }
  function sameValue(slot, v, mode) { const raw = slot.end ?? slot.raw; if (sameText(slot.raw, v) || (!varOf(v) && sameText(raw, v))) return true; const r = refOf(slot.raw); return !!r && !!varOf(v) && refIn(v, mode)?.replace(/[{}]|\.value\}$/g, '') === r; }
  // One place asked for the same thing twice (a mixin two modes include) is changed once.
  const seen = new Set(), once = edits.filter((e) => { const k = e.from === e.to ? null : `${docs.indexOf(e.doc)} ${e.from}`; if (k && seen.has(k)) return false; if (k) seen.add(k); return true; });
  let out = put(docs, once);
  if (later.length) {
    let list = readFiles(out, sys);
    for (const [name, run] of later) {
      const e = run(list); if (!e) { left.push({ name, why: 'place' }); continue; }
      list = list.map((d, i) => { const mineOf = e.filter((x) => x.doc === d); if (!mineOf.length) return d; const [now] = put([d], mineOf); out[i] = { ...out[i], text: now.text }; return readFiles([out[i]], sys)[0]; });
    }
  }
  return { out, left, faults: left.length ? [] : readBack(docs, out, { theme, sys, prefix, names, expected, refIn, up }) };
}

// The files read again: every token asked for says its value in its mode, and every other says what it said.
function readBack(docs, out, { theme, sys, prefix, names, expected, refIn, up }) {
  const after = readFiles(out, sys), faults = [], broken = after.filter((d) => d.kind === 'json' && !d.tree); if (broken.length) return broken.map((d) => `${d.path} could not be read again`);
  const all = ['', ...new Set([theme, ...sys.themes.map((t) => t.key), ...docs.flatMap((d) => d.slots.flatMap((s) => (s.places ?? s.names.map((x) => x[1])).flatMap((p) => p.themes)))].filter(Boolean))], asked = new Map(expected.map(([n, m, v]) => [`${n} ${m}`, v]));
  const said = (s) => (s ? (s.path ? s.raw : s.end ?? s.raw) : null), like = (a, b) => a === b || (a != null && b != null && (sameText(a, b) || (/^-?[\d.]+$/.test(a) && parseFloat(b) === +a)));
  for (const t of all) {
    const was = bookOf(docs, t, sys, { prefix, names }), is = bookOf(after, t, sys, { prefix, names });
    const listed = new Set([...was.names, ...is.names, ...(t === theme ? expected.map((x) => x[0]) : []), ...(was.json ? Object.keys(names) : [])]);
    for (const n of listed) for (const m of sys.modes) {
      const now = is.value(n, m.name), then = was.value(n, m.name), k = `${n} ${m.name}`;
      if (t === theme && asked.has(k)) { const v = asked.get(k), ref = now?.path && varOf(v) ? refIn(v, m.name) : null; if (ref ? now.raw !== ref : !(like(now?.raw, v) || like(said(now), v))) faults.push(`${n} in ${m.name} came out as ${now ? now.raw : 'nothing'}, not ${v}`); continue; }
      if (t && t === theme && !is.own(n, m.name).length && !was.own(n, m.name).length && up.own(n, m.name).length) continue;   // the system's own for that mode, as it was
      if (then && !now) faults.push(`${n} in ${m.name} was lost`);
      // A mode of another choice (a screen's size) follows the base it always followed.
      else if (then && !like(said(now), said(then)) && !(t === theme && expected.some(([x, y]) => x === n && sys.modes.some((z) => z.name === y && isRoot(z)) && !sys.axes.some((a) => a.some((z) => z.name === y) && a.includes(m))))) faults.push(`${n} in ${m.name} went from ${then.raw} to ${now.raw}`);
    }
  }
  return [...new Set(faults)];
}

export function ownEdit(files, changes, o) { const r = edit(files, changes, o, false); return { files: r.out.map(({ path, text, was }) => ({ path, text, was })), left: r.left, faults: r.faults }; }

// Where a new theme's file goes: beside the mould's, with its own name where the mould's was.
export function newPath(path, from, slug, { alone = true, folder = '' } = {}) {
  const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '', file = path.slice(dir.length);
  if (from.key) {
    const swap = (s) => s.split('/').map((p) => p.split('.').map((x, i) => (i === 0 && keyOf(x.replace(/^_/, '')) === from.key ? (x.startsWith('_') ? '_' : '') + slug : renamed(x, from.key, slug, { from: from.name, to: slug }))).join('.')).join('/'), now = swap(path);
    if (now !== path) return now;
  }
  const ending = /(\.tokens)?\.[^.]+$/i.exec(file)[0], under = /^_/.test(file) ? '_' : '';
  return alone ? `${dir}${under}${slug}${ending}` : `${folder || dir}${slug}/${path.slice((folder || dir).length)}`;
}

export function ownNew(files, changes, o) {
  const { sys, theme, name = theme, from = { key: '', name: '' }, base = '', system = [], names = {} } = o;
  const known = { ...sys, themes: sys.themes.some((t) => t.key === theme) ? sys.themes : [...sys.themes, { key: theme, name }] };
  const docs = readFiles(files, sys), sysDocs = readFiles(system, sys), vars = o.vars ?? [...new Set([...Object.values(changes).flatMap(Object.keys), ...Object.keys(names)])], prefix = prefixOf([...docs, ...sysDocs], vars);
  const up = bookOf(sysDocs, '', sys, { prefix, names }), mould = bookOf(docs, from.key, sys, { prefix, names });
  // A mode the theme says nothing of keeps what the system gives it, said here: the theme's own base, read after the
  // system's files, would win over it in a browser.
  const full = Object.fromEntries(Object.entries(changes).map(([m, by]) => [m, { ...by }]));
  for (const axis of sys.axes) { const root = axis.find(isRoot)?.name; if (!root || !full[root]) continue; for (const m of axis) if (m.name !== root) for (const [n, v] of Object.entries(changes[root] ?? {})) if (changes[m.name]?.[n] == null) { const had = up.value(n, m.name); if (had && !sameText(had.raw, v)) (full[m.name] ??= {})[n] = had.end ?? had.raw; } }
  const keep = new Set(); for (const [m, by] of Object.entries(full)) for (const n of Object.keys(by)) { for (const x of mould.own(n, m)) keep.add(x.slot); if (sys.modes.some((k) => k.name === m && isRoot(k))) { const b = mould.base(n); if (b) keep.add(b.slot); } }
  const rename = (s) => (from.key ? renamed(s, from.key, theme, { from: from.name, to: name }) : s), sheets = docs.length > 0 && docs[0].kind !== 'json';
  const folder = docs.length > 1 ? (() => { const d = docs.map((x) => x.path.split('/').slice(0, -1)); let n = 0; while (d[0][n] != null && d.every((x) => x[n] === d[0][n])) n++; return n ? `${d[0].slice(0, n).join('/')}/` : ''; })() : '';
  let made = docs.filter((d) => d.kind === 'json' ? d.tree : true).map((d) => ({ path: newPath(d.path, from, theme, { alone: docs.length === 1 || (sheets && !from.key), folder }), theme, ...(d.mode ? { mode: d.mode } : {}), ...(d.only ? { only: theme } : {}),
    text: d.kind === 'json' ? jsonPrune(d, (s) => keep.has(s)) : sheetPrune(d, (s) => keep.has(s), { rename, head: !!from.key }) }));
  // Several of the system's own stylesheets come to one: a theme is a file of its own.
  if (sheets && !from.key) made = [{ ...made[0], path: newPath(docs.at(-1).path, from, theme), text: made.map((x) => x.text).filter((t) => t.trim()).join('\n') }];
  // Two themes in one file: the new one's is named for it alone.
  if (from.key && made.length === 1 && docs[0].only) made = [{ ...made[0], path: newPath(docs[0].path, { key: '' }, theme) }];
  const r = edit(made, full, { sys: known, theme, system, names, vars, also: files }, true);
  let out = r.out.filter((f) => (/json$/i.test(f.path) ? /[^\s{}]/.test(f.text) : /--[\w-]+\s*:/.test(f.text)));
  if (base && sheets && out.length) out = out.map((f, i) => (i ? f : { ...f, text: /^\s*@charset[^;]*;/i.test(f.text) ? f.text.replace(/^(\s*@charset[^;]*;)\s*/i, `$1\n\n/* extends: ${base} */\n`) : `/* extends: ${base} */\n${f.text}` }));
  return { files: out.map(({ path, text }) => ({ path, text })), left: r.left, faults: r.faults };
}
