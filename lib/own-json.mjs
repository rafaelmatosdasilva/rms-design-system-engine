// own-json.mjs - a JSON token file (DTCG, the Style Dictionary shape, or plain names and values) read as the places its
// values stand, for own-format.mjs to change in place. The file is never written out again from what was read: its spaces,
// its order, its number formats and any comment in it stay as they are.
//
//   readJson(file, sys)              → doc, its slots at the path of each token (own-format.mjs says what a slot is)
//   jsonEdit(slot, value, o)         → [edit] the value in the shape it had (a hex text, a colour object, a size's number)
//   jsonInsert(docs, o)              → [edit] a token the theme does not say yet, copied in shape from the system's own
//   jsonPrune(doc, keep)             → the text with only the tokens kept, and the groups that hold them
//   jsonText(node)                   → a value as CSS says it; a reference stays {a.b}
import { tokenText, colorValue } from './dtcg.mjs';
import { writeAs, sameText } from './own-values.mjs';
import { keyOf, modeInName } from './theme-parts.mjs';
import { wordsKey } from './own-sheet.mjs';

// The text as a tree with the place of everything in it: { t: 'obj', members: [{ key, from, to, v }] }, 'arr' (items), or
// 'lit' (value). Comments and a comma at the end are stepped over. null when it is not JSON.
export function jsonTree(text) {
  let i = text.charCodeAt(0) === 0xFEFF ? 1 : 0;
  const bad = () => { throw new Error('not JSON'); };
  const space = () => { for (;;) { while (/\s/.test(text[i] ?? '')) i++; if (text.startsWith('//', i)) { while (i < text.length && text[i] !== '\n') i++; } else if (text.startsWith('/*', i)) { const e = text.indexOf('*/', i); if (e < 0) bad(); i = e + 2; } else return; } };
  const str = () => { const from = i; if (text[i] !== '"') bad(); for (i++; text[i] !== '"'; i++) { if (i >= text.length || text[i] === '\n') bad(); if (text[i] === '\\') i++; } i++; return JSON.parse(text.slice(from, i)); };
  const value = () => {
    space(); const from = i, c = text[i];
    if (c === '{') { i++; const members = []; for (;;) { space(); if (text[i] === '}') { i++; return { t: 'obj', from, to: i, members }; } const at = i, key = str(); space(); if (text[i++] !== ':') bad(); const v = value(); members.push({ key, from: at, to: v.to, v }); space(); if (text[i] === ',') i++; else if (text[i] !== '}') bad(); } }
    if (c === '[') { i++; const items = []; for (;;) { space(); if (text[i] === ']') { i++; return { t: 'arr', from, to: i, items }; } items.push(value()); space(); if (text[i] === ',') i++; else if (text[i] !== ']') bad(); } }
    if (c === '"') { const v = str(); return { t: 'lit', from, to: i, value: v }; }
    const m = /^(?:-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?|true|false|null)/.exec(text.slice(i, i + 40)); if (!m) bad();
    i += m[0].length; return { t: 'lit', from, to: i, value: JSON.parse(m[0]) };
  };
  try { const v = value(); space(); return i < text.length || v.t !== 'obj' ? null : v; } catch { return null; }
}
const get = (n, k) => (n?.t === 'obj' ? n.members.find((m) => m.key === k)?.v ?? null : null);
const plain = (n) => (n.t === 'lit' ? n.value : n.t === 'arr' ? n.items.map(plain) : Object.fromEntries(n.members.map((m) => [m.key, plain(m.v)])));
export function jsonText(n) {
  const v = plain(n);
  if (n.t === 'arr') return v.length === 4 && v.every((x) => typeof x === 'number') ? `cubic-bezier(${v.join(', ')})` : v.join(', ');
  if (n.t === 'obj' && 'r' in v && 'g' in v && 'b' in v) { const k = [v.r, v.g, v.b].every((x) => x <= 1) ? 255 : 1; return `rgb(${v.r * k} ${v.g * k} ${v.b * k}${v.a != null && v.a < 1 ? ` / ${v.a}` : ''})`; }
  const t = tokenText(v); return typeof t === 'object' && t ? JSON.stringify(t) : String(t);
}

const INNER = new Set(['$type', '$description', '$extensions', '$deprecated']);
export function readJson(file, sys) {
  const { path, text } = file, tree = jsonTree(text);
  const doc = { ...file, kind: 'json', tree, slots: [], nl: text.includes('\r\n') ? '\r\n' : '\n', refs: [] };
  if (!tree) return doc;
  const dtcg = /"\$value"\s*:/.test(text), old = !dtcg && /"value"\s*:/.test(text), own = dtcg ? '$value' : old ? 'value' : null;
  doc.own = own;
  const keys = sys.themes.map((t) => t.key).filter(Boolean), modeOf = (w) => modeInName([w], sys.modes);
  const words = path.replace(/\.(tokens\.)?json$/i, '').split(/[/._-]+/), fileMode = file.mode ?? [...words].reverse().map(modeOf).find(Boolean) ?? null;
  doc.fileMode = fileMode;
  const add = (path, node, o) => {
    const segs = [...path], alt = [];
    // A theme or a mode named at the start of the path (a set of its own), or the modes side by side at its end.
    let themes = [], mode = o.mode ?? null, k = 0;
    while (k < segs.length - 1 && k < 2) { const parts = segs[k].split(/[/.]/), t = keys.find((x) => parts.some((p) => keyOf(p) === x)), m = parts.map(modeOf).find(Boolean); if (!t && !m) break; if (t) themes = [t]; if (m) mode ??= m; k++; }
    if (k) alt.push(segs.slice(k));
    if (o.modesAtEnd) { const m = modeOf(segs.at(-1)); if (m) { mode ??= m; alt.push(segs.slice(k, -1)); } }
    const at = mode ?? fileMode, place = at ? { themes, modes: [at], base: false, ctx: o.ext ? 'ext' : 'sel', loose: false } : { themes, modes: [], base: true, ctx: 'base', loose: false };
    const full = { themes: [], modes: fileMode ? [fileMode] : [], base: !fileMode, ctx: fileMode ? 'sel' : 'base', loose: false };
    const names = [[wordsKey(segs.join('-')), alt.length && !o.mode ? full : place], ...alt.map((a) => [wordsKey(a.join('-')), place])];
    const s = { name: segs.join('.'), path: segs, doc, node, type: o.type, leaf: o.leaf, from: node.from, to: node.to, raw: jsonText(node), names, ...(k ? { set: { path: segs.slice(0, k), themes, mode } } : {}), ...(o.box ? { box: o.box } : {}) };
    doc.slots.push(s); if (node.t === 'lit' && typeof node.value === 'string') for (const m of node.value.matchAll(/\{([^{}]+)\}/g)) doc.refs.push(m[1]);
  };
  const leaf = (node, path, type, modesAtEnd) => {
    const v = own ? get(node, own) : node, o = { type, leaf: node, modesAtEnd };
    if (v.t === 'obj' && v.members.length > 1 && v.members.every((m) => modeOf(m.key))) { for (const m of v.members) add(path, m.v, { ...o, mode: modeOf(m.key) }); return; }
    add(path, v, o);
    // Each mode's value beside the first, wherever the file's extensions keep it.
    const ext = own && get(node, '$extensions');
    const look = (n, d, trail) => { if (n?.t !== 'obj' || d > 3) return; for (const m of n.members) { if (/^modes?$/i.test(m.key) && m.v.t === 'obj' && m.v.members.some((x) => modeOf(x.key))) { for (const x of m.v.members) { const to = modeOf(x.key); if (to) add(path, get(x.v, own) ?? x.v, { ...o, mode: to, ext: true, box: { node: m.v, trail: [...trail, m.key], inner: !!get(x.v, own) } }); } } else look(m.v, d + 1, [...trail, m.key]); } };
    look(ext, 0, []);
  };
  const walk = (node, path, type) => {
    const t = get(node, dtcg ? '$type' : 'type'), here = t?.t === 'lit' && typeof t.value === 'string' ? t.value : type;
    if (own && path.length && get(node, own) && (dtcg || get(node, own).t !== 'obj' || !get(get(node, own), own))) { leaf(node, path, here, false); return; }
    const kids = node.members.filter((m) => !m.key.startsWith('$')), modesAtEnd = kids.length > 1 && kids.filter((m) => modeOf(m.key)).length > 1 && kids.every((m) => modeOf(m.key));
    for (const m of kids) {
      if (m.v.t === 'obj') { if (own && get(m.v, own) && !(old && get(m.v, own).t === 'obj' && get(get(m.v, own), own))) { const x = get(m.v, dtcg ? '$type' : 'type'); leaf(m.v, [...path, m.key], x?.t === 'lit' ? x.value : here, modesAtEnd); } else walk(m.v, [...path, m.key], here); }
      else if (!own && m.v.t === 'lit' && (typeof m.v.value === 'string' || typeof m.v.value === 'number')) add([...path, m.key], m.v, { type: here, leaf: m.v, modesAtEnd });
    }
  };
  walk(tree, [], null);
  return doc;
}

const quoted = (s) => JSON.stringify(s);
// The reference a file would write to a token: {a.b}, or {a.b.value} where the file's own say so.
export function refTo(slot, docs) {
  const refs = docs.flatMap((d) => d.refs ?? []), full = slot.path.join('.');
  const known = refs.find((r) => r.replace(/\.value$/, '') === full); if (known) return `{${known}}`;
  const tail = refs.length && refs.every((r) => /\.value$/.test(r)) ? '.value' : '', rooted = !refs.length || refs.some((r) => docs.some((d) => d.slots.some((s) => s.path.join('.') === r.replace(/\.value$/, ''))));
  return `{${rooted ? full : slot.path.slice(1).join('.')}${tail}}`;
}

const numberIn = (s) => { const m = /^(-?\d*\.?\d+)([a-z%]*)$/i.exec(String(s).trim()); return m ? { n: Number(m[1]), u: m[2].toLowerCase() } : null; };
const PX = { px: 1, rem: 16, em: 16 }, MS = { ms: 1, s: 1000 };
// The value in the shape `node` has, as text; null when that shape cannot hold it.
export function shaped(doc, node, now, { ref = null, like = null } = {}) {
  const { text } = doc;
  if (ref) return quoted(ref);
  if (node.t === 'lit' && typeof node.value === 'string') return quoted(writeAs(/\{/.test(node.value) ? '' : node.value, now, like));
  if (node.t === 'lit' && typeof node.value === 'number') {
    const x = numberIn(now); if (!x) return quoted(now);
    const n = x.u === 'rem' || x.u === 'em' ? x.n * 16 : x.u === '%' ? x.n / 100 : x.u === 's' ? x.n * 1000 : x.n; return n === node.value ? text.slice(node.from, node.to) : String(+n.toFixed(6));
  }
  const put = (edits) => edits.sort((a, b) => b[0].from - a[0].from).reduce((s, [n, t]) => s.slice(0, n.from - node.from) + t + s.slice(n.to - node.from), text.slice(node.from, node.to));
  if (node.t === 'arr') {
    const b = /^cubic-bezier\(([^)]*)\)$/.exec(String(now).trim())?.[1].split(',').map(Number);
    if (b?.length === 4 && node.items.length === 4) return put(node.items.map((n, i) => [n, n.value === b[i] ? text.slice(n.from, n.to) : String(b[i])]));
    if (node.items.every((n) => typeof n.value === 'string')) { const gap = node.items.length > 1 ? text.slice(node.items[0].to, node.items[1].from) : ', '; return '[' + text.slice(node.from + 1, node.items[0]?.from ?? node.from + 1) + String(now).split(',').map((x) => quoted(x.trim().replace(/^["']|["']$/g, ''))).join(gap) + text.slice(node.items.at(-1)?.to ?? node.to - 1, node.to); }
    return null;
  }
  const unit = get(node, 'unit'), value = get(node, 'value');
  if (unit && value) { const x = numberIn(now), t = PX[unit.value] && PX[x?.u] ? PX : MS[unit.value] && MS[x?.u] ? MS : null; if (!x) return null; if (x.n === 0 && !x.u) return put([[value, '0']]); return t ? put([[value, String(+((x.n * t[x.u]) / t[unit.value]).toFixed(6))]]) : null; }
  const c = colorValue(writeAs('', now, '#000000')), rgb = c?.components;
  if (get(node, 'colorSpace') && rgb) {
    const comp = get(node, 'components'), a = get(node, 'alpha'), hex = get(node, 'hex'), space = get(node, 'colorSpace'), edits = [];
    if (space.value !== 'srgb') edits.push([space, '"srgb"']);
    if (comp?.items?.length !== 3) return null;
    const digits = Math.max(4, ...comp.items.map((n) => (/\.(\d+)/.exec(text.slice(n.from, n.to))?.[1].length ?? 0)));
    const eight = [0, 1, 2].map((i) => parseInt(c.hex.slice(1 + i * 2, 3 + i * 2), 16) / 255);
    comp.items.forEach((n, i) => edits.push([n, String(+eight[i].toFixed(digits))]));
    const alpha = c.alpha ?? 1;
    if (a) edits.push([a, String(alpha)]); if (hex) edits.push([hex, quoted(/[A-F]/.test(hex.value) ? c.hex.toUpperCase() : c.hex)]);
    const out = put(edits); if (a || alpha === 1) return out;
    const at = comp.to - node.from + (put(edits.filter(([n]) => n.from < comp.to)).length - (node.to - node.from));
    return `${out.slice(0, at)}, "alpha": ${alpha}${out.slice(at)}`;
  }
  if (get(node, 'r') && rgb) { const k = ['r', 'g', 'b'].every((x) => get(node, x).value <= 1) ? 1 : 255; const e = ['r', 'g', 'b'].map((x, i) => [get(node, x), String(k === 1 ? +rgb[i].toFixed(6) : Math.round(rgb[i] * 255))]); if (get(node, 'a')) e.push([get(node, 'a'), String(c.alpha ?? 1)]); else if (c.alpha != null) return null; return put(e); }
  return null;
}

export function jsonEdit(slot, now, { ref = null, sample = null, like = null } = {}) {
  const { doc, node } = slot, isRef = node.t === 'lit' && typeof node.value === 'string' && /^\{[^{}]+\}$/.test(node.value.trim());
  if (!ref && !isRef && sameText(slot.raw, now)) return [];
  // One that pointed at another takes the shape the value it came to is written in.
  const from = isRef && sample && !ref ? sample : slot, t = shaped(from.doc, from.node, now, { ref, like });
  return t == null ? null : t === doc.text.slice(node.from, node.to) ? [] : [{ doc, from: node.from, to: node.to, text: from === slot ? t : reindent(t, from.doc, from.node, doc, node.from) }];
}

const colAt = (t, i) => /^[ \t]*/.exec(t.slice(t.lastIndexOf('\n', i - 1) + 1))[0];
// A text of several lines taken from one place to another: its lines moved to the new place's depth.
const reindent = (s, d1, n1, d2, at) => { const a = colAt(d1.text, n1.from), b = colAt(d2.text, at); return s.split(/\r?\n/).map((l, i) => (i && l.startsWith(a) ? b + l.slice(a.length) : l)).join(d2.nl); };

// o: { slot: the system's own slot of the token, value, ref, mode, order: [path joined] as the system lists them }
// set: the set of the file (its first names) it goes into, where the file keeps a theme or a mode in one.
export function jsonInsert(docs, o) {
  const { slot, value, ref, set = null } = o, path = set ? [...set, ...slot.path.slice(slot.set?.path.length ?? 0)] : slot.path, host = docs.map((d) => ({ d, n: d.slots.filter((s) => s.path[0] === path[0]).length, same: d.path.split('/').pop() === slot.doc.path.split('/').pop() })).sort((a, b) => b.same - a.same || b.n - a.n)[0]?.d;
  if (!host?.tree) return null;
  const v = shaped(slot.doc, slot.node, value, { ref, like: o.like }); if (v == null) return null;
  // Its type and its value, in the words of the system's own; what is only said of the system's (its description) stays there.
  let made = v;
  if (slot.doc.own) { const t = slot.leaf.members.find((m) => m.key === (slot.doc.own === '$value' ? '$type' : 'type')), pad = /\n/.test(slot.doc.text.slice(slot.leaf.from, slot.leaf.members[0].from)); const said = [...(t ? [`"${t.key}": ${slot.doc.text.slice(t.v.from, t.v.to)}`] : []), `"${slot.doc.own}": ${v}`]; made = { said, pad }; }
  let node = host.tree, k = 0;
  while (k < path.length - 1) { const next = get(node, path[k]); if (next?.t !== 'obj') break; node = next; k++; }
  if (get(node, path[k])) return null;
  const t = host.text, unit = (/\n([ \t]+)"/.exec(t)?.[1]) ?? '  ', multi = !node.members.length || /\n/.test(t.slice(node.from, node.members[0].from)), depth = node.members.length ? colAt(t, node.members[0].from) : colAt(t, node.from) + unit;
  const write = (i, pad) => { if (i === path.length) { if (typeof made === 'string') return made; return made.pad && multi ? `{${host.nl}${made.said.map((x) => pad + unit + x).join(`,${host.nl}`)}${host.nl}${pad}}` : `{ ${made.said.join(', ')} }`; } return multi ? `{${host.nl}${pad + unit}${quoted(path[i])}: ${write(i + 1, pad + unit)}${host.nl}${pad}}` : `{ ${quoted(path[i])}: ${write(i + 1, pad)} }`; };
  const text = `${quoted(path[k])}: ${write(k + 1, depth)}`;
  if (!node.members.length) return [{ doc: host, from: node.from + 1, to: node.to - 1, text: `${host.nl}${depth}${text}${host.nl}${colAt(t, node.from)}` }];
  // After the nearest name the system lists before it.
  let sys = slot.doc.tree; for (let i = 0; i < k; i++) sys = get(sys, slot.path[i]);
  const list = (sys?.members ?? []).map((m) => m.key), here = list.indexOf(path[k]), before = [...node.members].reverse().find((m) => { const i = list.indexOf(m.key); return m.key.startsWith('$') || (i >= 0 && i < here); });
  return before ? [{ doc: host, from: before.to, to: before.to, text: multi ? `,${host.nl}${depth}${text}` : `, ${text}` }] : [{ doc: host, from: node.members[0].from, to: node.members[0].from, text: multi ? `${text},${host.nl}${depth}` : `${text}, ` }];
}

// A mode's value put beside the first, where the files keep their modes under a token's own $extensions: in the place and the
// words another token of theirs says it. o: { value, ref, like, base: the base mode's name, docs }. null when none says one.
export function jsonMode(slot, mode, o) {
  const { doc, leaf } = slot, t = doc.text, all = o.docs.flatMap((d) => d.slots.filter((s) => s.box)), mine = all.find((s) => s.leaf === leaf), box = (mine ?? all.find((s) => s.doc === doc) ?? all[0])?.box;
  if (!box || leaf.t !== 'obj') return null;
  const v = shaped(doc, slot.node, o.value, o), wrap = (x) => (box.inner ? `{ "${doc.own}": ${x} }` : x); if (v == null) return null;
  const member = (m, x) => `${quoted(m)}: ${wrap(x)}`, says = box.node.members.map((m) => m.key), name = says.find((k) => keyOf(k) === keyOf(mode)) ?? mode, first = says.find((k) => keyOf(k) === keyOf(o.base ?? ''));
  const after = (node, text) => { const last = node.members.at(-1), many = /\n/.test(t.slice(node.from, node.members[0].from)); return [{ doc, from: last.to, to: last.to, text: many ? `,${doc.nl}${colAt(t, last.from)}${text}` : `, ${text}` }]; };
  if (mine) return after(box.node, member(name, v));
  let node = leaf, trail = ['$extensions', ...box.trail]; while (trail.length && get(node, trail[0])?.t === 'obj') node = get(node, trail.shift());
  let text = `{ ${[...(first ? [member(first, t.slice(slot.node.from, slot.node.to))] : []), member(name, v)].join(', ')} }`;
  for (const k of trail.slice(1).reverse()) text = `{ ${quoted(k)}: ${text} }`;
  return trail.length ? after(node, `${quoted(trail[0])}: ${text}`) : null;
}

export function jsonPrune(doc, keep) {
  const { text, tree } = doc, stay = new Set(doc.slots.filter(keep).map((s) => s.node)), leaves = new Map(); for (const s of doc.slots) leaves.set(s.leaf, [...(leaves.get(s.leaf) ?? []), s.node]);
  const build = (node) => {
    if (leaves.has(node)) return leaves.get(node).some((n) => stay.has(n)) ? text.slice(node.from, node.to) : null;
    if (node.t !== 'obj') return null;
    const kept = node.members.map((m, i) => { if (INNER.has(m.key) || m.key.startsWith('$')) return { m, i, s: text.slice(m.from, m.to), inner: true }; const s = build(m.v); return s == null ? null : { m, i, s: text.slice(m.from, m.v.from) + s }; }).filter(Boolean);
    if (!kept.some((x) => !x.inner)) return node === tree ? `{}` : null;
    return kept.reduce((s, x, n) => s + (n ? text.slice(node.members[x.i - 1].to, x.m.from) : text.slice(node.from, node.members[0].from)) + x.s, '') + text.slice(node.members.at(-1).to, node.to);
  };
  return text.slice(0, tree.from) + build(tree) + text.slice(tree.to);
}
