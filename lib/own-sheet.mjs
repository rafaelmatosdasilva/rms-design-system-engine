// own-sheet.mjs - a CSS or SCSS token file read as the places its values stand, for own-format.mjs to change in place.
//
//   readSheet(file, sys)            → doc: { path, text, kind, slots, … } (own-format.mjs says what a slot is)
//   sheetEdit(doc, slot, value, to) → [edit] the slot's value written the way it was ({ from, to, text }, in `doc`)
//   sheetInsert(doc, o)             → [edit] a token the theme does not say yet, in its mode's own block, in the order the
//                                     system says it, else in a block of its own at the end; null when no selector is known
//   sheetPrune(doc, keep, o)        → the text with only the tokens kept, their comments and the blocks around them
// file: { path, text, theme, only, mode }. theme: whose file it is ('' the system's own); only: the one theme read in a
// file several share; mode: the one the file's own name says. sys: { modes, axes, themes } (own-format.mjs systemOf).
import { parseSheet, blockInMode, splitTop } from './css-blocks.mjs';
import { namedIn, keyOf } from './theme-parts.mjs';
import { writeAs } from './own-values.mjs';

const isRoot = (m) => (m?.cssSelector ?? 'root') === 'root';
const NOT = /:not\((?:[^()]|\([^()]*\))*\)/g;
export const wordsKey = (n) => String(n).replace(/^(--|\$|@)/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean).join('').toLowerCase();

// :is(a, b) and :where(a, b) as the selectors they stand for.
function plainSels(sel) {
  const m = /:(?:is|where)\(((?:[^()]|\([^()]*\))*)\)/.exec(sel);
  return m ? splitTop(m[1]).flatMap((x) => plainSels(sel.slice(0, m.index) + x.trim() + sel.slice(m.index + m[0].length))) : [sel];
}
// The attribute or class a mode is switched by, and what the same switch says for the base mode ([data-theme="light"]
// beside [data-theme="dark"]).
function baseTwin(sel, sys) {
  for (const axis of sys.axes) {
    const base = axis.find(isRoot); if (!base) continue;
    for (const m of axis) {
      const at = /^data:([\w-]+)=/.exec(m.cssSelector ?? ''), cls = /^class:([\w-]+)$/.exec(m.cssSelector ?? '');
      const word = keyOf(base.name), attr = at && (at[1].startsWith('data-') ? at[1] : `data-${at[1]}`);
      if (attr && new RegExp(`\\[${attr}=["']?${word}["']?\\]`, 'i').test(sel)) return base.name;
      if (cls && keyOf(cls[1]).includes(keyOf(m.name)) && new RegExp(`\\.${cls[1].toLowerCase().replace(keyOf(m.name), word)}(?![\\w-])`, 'i').test(sel)) return base.name;
    }
  }
  return null;
}
const darkOf = (sys) => { for (const a of sys.axes) { const m = a.find((x) => /dark|night/i.test(`${x.name} ${x.cssSelector ?? ''}`)); if (m) return { dark: m, base: a.find((x) => x !== m && (isRoot(x) || /light|day/i.test(x.name))) }; } return null; };

// Where a block's values count: for which themes and in which modes. → [{ themes, modes, base, ctx, loose }]
function placesOf(sels, media, file, sys) {
  const out = [], cond = media.join(' and ') || null;
  for (const whole of sels.flatMap(plainSels)) {
    const sel = whole.replace(NOT, ''), known = sys.themes.map((t) => t.key).filter(Boolean);
    const themes = [...new Set([...namedIn(whole, sys.modes), ...[...sel.matchAll(/\.([\w-]+)|\[[\w-]+=["']?([^"'\]]+)["']?\]/g)].map((m) => keyOf(m[1] ?? m[2])).filter((k) => known.includes(k) && !sys.modes.some((m) => keyOf(m.name) === k))])];
    const hit = sys.modes.filter((m) => !isRoot(m) && blockInMode({ media: cond, sel: whole }, m)), twin = hit.length ? null : baseTwin(sel, sys);
    if (new Set(hit.map((m) => sys.axes.findIndex((a) => a.includes(m)))).size > 1) continue;   // two switches at once: no one mode's block
    let rest = sel.replace(/:root|:host(?:\([^()]*\))?|(^|[\s>+~])(?:html|body|\*)(?![\w-])/gi, ' ');
    for (const m of sys.modes) { const at = /^data:([\w-]+)=/.exec(m.cssSelector ?? ''), c = /^class:([\w-]+)$/.exec(m.cssSelector ?? ''); if (at) rest = rest.replace(new RegExp(`\\[(?:data-)?${at[1].replace(/^data-/, '')}=[^\\]]*\\]`, 'g'), ' '); if (c) rest = rest.replace(new RegExp(`\\.${c[1]}(?![\\w-])`, 'g'), ' '); }
    if (themes.length) rest = rest.replace(/\[[\w-]+=["']?([^"'\]]+)["']?\]|\.([\w-]+)/g, (x, a, b) => (themes.some((t) => keyOf(a ?? b) === t || keyOf(b ?? '').replace(/^(theme|brand)-|-(theme|brand)$/g, '') === t) ? ' ' : x));
    if (twin) rest = rest.replace(/\[[^\]]*\]|\.[\w-]+/g, ' ');
    const loose = /[^\s,>+~&]/.test(rest);
    if (loose && !file.theme) continue;   // the system's own tokens are the root's, a component's private ones are not
    const pair = cond && darkOf(sys), scheme = cond && /^\(?\s*(?:screen and )?\(?prefers-color-scheme:\s*(dark|light)\s*\)+$/i.exec(cond)?.[1]?.toLowerCase();
    if (hit.length) out.push({ themes, modes: hit.map((m) => m.name), base: false, ctx: cond ? 'media' : 'sel', loose });
    else if (scheme && pair && (scheme === 'dark' ? pair.dark : pair.base)) out.push({ themes, modes: [(scheme === 'dark' ? pair.dark : pair.base).name], base: false, ctx: 'media', loose });
    else if (cond) continue;
    else if (twin) out.push({ themes, modes: [twin], base: false, ctx: 'twin', loose });
    else if (file.mode) out.push({ themes, modes: [file.mode], base: false, ctx: 'sel', loose });
    else out.push({ themes, modes: [], base: true, ctx: 'base', loose });
  }
  return out;
}

export function readSheet(file, sys) {
  const { path, text } = file, scss = /\.(scss|less)$/i.test(path), sheet = parseSheet(text, { scss });
  const doc = { ...file, kind: scss ? 'scss' : 'css', sheet, slots: [], vars: new Map(), made: [], nl: text.includes('\r\n') ? '\r\n' : '\n' };
  const at = new Map(), keep = (r) => { if (!at.has(r)) at.set(r, spots(r)); return at.get(r); };
  // A mixin's values count where it is included.
  const spots = (r) => {
    const mixin = r.inside.map((x) => /^@mixin\s+([\w-]+)\s*(?:\(\s*\))?$/.exec(x)?.[1]);
    if (!r.inside.length) return r.sels ? placesOf(r.sels, r.media, file, sys) : [];
    if (r.inside.length > 1 || !mixin[0]) return [];
    return sheet.statements.filter((s) => s.rule && new RegExp(`^@include\\s+${mixin[0]}\\s*(?:\\(\\s*\\))?$`).test(s.text) && !s.rule.inside.length && s.rule.sels)
      .flatMap((s) => placesOf(r.sels ? r.sels.flatMap((x) => s.rule.sels.map((p) => (x.includes('&') ? x.replace(/&/g, p) : `${p} ${x}`))) : s.rule.sels, [...s.rule.media, ...r.media], file, sys));
  };
  for (const d of sheet.decls) {
    if (/^\$/.test(d.prop) && !d.rule) { doc.vars.set(d.prop, [...(doc.vars.get(d.prop) ?? []), d]); continue; }
    if (!d.prop.startsWith('--')) continue;
    if (d.prop.includes('#{')) { doc.made.push(new RegExp(`^${d.prop.replace(/#\{[^}]*\}/g, '\u0001').replace(/[^\w\u0001-]/g, '').replace(/\u0001/g, '[\\w-]+')}$`)); continue; }
    const places = d.rule ? keep(d.rule) : [];
    if (places.length) doc.slots.push({ name: d.prop, key: d.prop, doc, d, from: d.from, to: d.to, raw: text.slice(d.from, d.to), places });
  }
  return doc;
}

// A value that is one SCSS variable, written in one place and read in this one alone, is changed where it is written.
const VAR = /^#\{\s*(?:[\w-]+\.)?(\$[\w-]+)\s*\}$|^(?:[\w-]+\.)?(\$[\w-]+)$/;
export function followScss(docs) {
  const all = docs.filter((d) => d.kind === 'scss'); if (!all.length) return;
  const where = (n) => all.flatMap((d) => (d.vars.get(n) ?? []).map((v) => ({ doc: d, v })));
  for (const doc of all) for (const s of doc.slots) {
    let raw = s.raw, last = null, alone = true;
    for (let i = 0; i < 8; i++) {
      const n = VAR.exec(raw), name = n?.[1] ?? n?.[2]; if (!name) break;
      const w = where(name); if (w.length !== 1) { last = null; break; }
      const uses = all.reduce((c, d) => c + (d.text.match(new RegExp(`\\${name}(?![\\w-])`, 'g')) ?? []).length, 0);
      alone = alone && uses === 2; last = w[0]; raw = last.doc.text.slice(last.v.from, last.v.to);
      s.through = [...(s.through ?? []), name];
    }
    if (last) { s.end = raw; if (alone) s.at = { doc: last.doc, from: last.v.from, to: last.v.to }; }
  }
}

export function sheetEdit(slot, value, like) {
  const at = slot.at ?? { doc: slot.doc, from: slot.from, to: slot.to }, was = at.doc.text.slice(at.from, at.to), text = writeAs(was, value, slot.end ?? like);
  return text === was ? [] : [{ doc: at.doc, from: at.from, to: at.to, text }];
}

const lineStart = (t, i) => t.lastIndexOf('\n', i - 1) + 1;
const indentOf = (t, i) => /^[ \t]*/.exec(t.slice(lineStart(t, i)))[0];
// The selectors and queries around a rule, outermost first, as they are written.
const chainOf = (r) => { const out = []; for (let x = r; x; x = x.parent) out.unshift(x); return out; };

// o: { theme, mode (null: what every mode falls back to), name, value, like, order, sys, docs (every file there is to learn a
// selector from), after: a slot it has to win over, so it stands later than that one }
// A mode written in two places, for its attribute and for the computer's own setting, is given the token in both.
export function sheetInsert(docs, o) {
  const ways = o.mode == null ? [null] : [...new Set([docs, o.docs].map((l) => l.flatMap((d) => d.slots.flatMap((s) => (s.d?.rule?.inside.length ? [] : s.places.filter((p) => p.modes.length === 1 && p.modes[0] === o.mode && p.ctx !== 'twin' && !p.loose && (l === docs || !p.themes.length || p.themes.includes(o.theme))).map((p) => p.ctx))))).find((x) => x.length) ?? [null])];
  const all = ways.map((ctx) => insertOne(docs, { ...o, ctx })); return all.some((x) => !x) ? null : all.flat();
}
function insertOne(docs, o) {
  const { theme, mode, name, order, ctx, after } = o, base = mode == null;
  const mine = (p) => (ctx == null || p.ctx === ctx) && (p.themes.length ? p.themes.length === 1 && p.themes[0] === theme : true) && !p.loose && (base ? p.base : p.modes.length === 1 && p.modes[0] === mode);
  const rules = [];
  for (const doc of docs) for (const s of doc.slots) { const r = s.d.rule; if (!rules.some((x) => x.r === r) && s.places.every(mine) && !r.inside.length && !(after && (docs.indexOf(doc) < docs.indexOf(after.doc) || (doc === after.doc && r.open < after.d.rule.open)))) rules.push({ doc, r }); }
  const rank = new Map(order.map((n, i) => [n, i])), here = rank.get(name) ?? Infinity;
  if (rules.length) {
    // Beside the nearest token the system says before it, else before the first it says after, else at the block's end.
    let near = null;
    for (const { doc, r } of rules) for (const d of doc.sheet.decls) if (d.rule === r && d.prop.startsWith('--')) { const k = rank.get(d.prop) ?? -1; if (k <= here && (!near || k >= near.k)) near = { doc, d, k }; }
    if (!near) { const { doc, r } = rules[0], d = doc.sheet.decls.find((x) => x.rule === r && x.prop.startsWith('--')); return [{ doc, from: d.at, to: d.at, text: line(doc, d, o) + (alone(doc.text, d) ? doc.nl + indentOf(doc.text, d.at) : ' ') }]; }
    const { doc } = near, t = doc.text; let { d } = near;
    // Several on one line of a block of many: the new one goes under that line, on its own.
    if (lineStart(t, d.at) > d.rule.open) { const stop = t.indexOf('\n', d.end), last = doc.sheet.decls.filter((x) => x.rule === d.rule && x.at > d.at && x.end <= (stop < 0 ? t.length : stop)).at(-1); d = last ?? d; }
    const own = lineStart(t, d.at) > d.rule.open;
    const stop = own ? endOfLine(doc, d.end) : d.end;
    return [...(d.open ? [{ doc, from: d.end, to: d.end, text: ';' }] : []), { doc, from: stop, to: stop, text: own ? doc.nl + indentOf(t, d.at) + line(doc, d, o) : ' ' + line(doc, d, o) }];
  }
  const made = newBlock(docs, o); return made && [made];
}
const alone = (t, d) => !t.slice(lineStart(t, d.at), d.at).trim();
const endOfLine = (doc, i) => { const t = doc.text, n = t.indexOf('\n', i), stop = n < 0 ? t.length : n - (t[n - 1] === '\r' ? 1 : 0), rest = t.slice(i, stop); return !rest.trim() || doc.sheet.comments.some(([a, b]) => b <= stop && !t.slice(i, a).trim() && a >= i && !t.slice(b, stop).trim()) ? stop : i; };
const line = (doc, d, o) => { const gap = doc.text.slice(d.colon, d.from); return `${o.name}${/^:\s?$/.test(gap) ? gap : ': '}${writeAs('', o.value, o.like)};`; };

// A block of its own: written as this theme, another theme or the system writes that mode's, with the theme's own name.
function newBlock(docs, o) {
  const { theme, mode, sys, ctx, docs: every } = o, base = mode == null, host = docs.at(-1);
  if (!host) return null;
  const has = (p) => (base ? p.base : p.modes.includes(mode)) && !p.loose && (ctx == null || p.ctx === ctx), rename = (s, from) => (from && from !== theme ? renamed(s, from, theme) : s);
  let heads = null;
  // host.mode: the file is that mode's, so its blocks need no selector of the mode.
  const want = (whose) => { for (const doc of every) for (const s of doc.slots) { const r = s.d.rule, p = s.places.find((x) => has(x) && whose(x, doc)); if (p && !r.inside.length) return { doc, r, from: p.themes[0] ?? null }; } return null; };
  const themed = docs.some((d) => d.slots.some((s) => s.places.some((p) => p.themes.includes(theme)))) || (host.only != null);
  const like = host.mode ? null : want((p) => p.themes.length === 1 && p.themes[0] === theme) ?? (themed ? want((p) => p.themes.length === 1) : null) ?? (!themed ? want((p, d) => !p.themes.length && d.theme === theme) ?? want((p) => !p.themes.length) : null);
  if (like) heads = chainOf(like.r).map((x) => (x.at ? x.head : rename(own(like.doc, x, like, has, sys, theme), like.from)));
  else {
    const m = sys.modes.find((x) => x.name === mode), sel = host.mode || base ? '' : selectorOf(m);
    if (sel == null) return null;
    const self = themed ? want((p) => p.themes.length === 1 && p.themes[0] === theme) ?? want((p) => p.themes.length === 1) : null;
    const root = self ? rename(own(self.doc, self.r, self, () => true, sys, theme), self.from) : themed ? `[data-theme="${theme}"]` : host.kind === 'scss' && !docs.length ? ':root' : ':root';
    heads = sel.startsWith('@') ? [sel, root] : [root === ':root' ? sel || root : `${root}${sel}`];
  }
  const t = host.text, nl = host.nl, step = /\n([ \t]+)--/.exec(t)?.[1] ?? /\n([ \t]+)--/.exec(every.find((d) => /\n[ \t]+--/.test(d.text ?? ''))?.text ?? '')?.[1] ?? '  ', unit = step.includes('\t') ? '\t' : step.length > 4 ? step.slice(0, step.length / 2) : step;
  const open = heads.map((h, i) => `${unit.repeat(i)}${h} {`).join(nl), close = heads.map((_, i) => `${unit.repeat(heads.length - 1 - i)}}`).join(nl);
  const last = host.sheet.rules.filter((r) => !r.parent && host.slots.some((s) => chainOf(s.d.rule)[0] === r && s.places.some((p) => !p.themes.length || p.themes.includes(theme)))).at(-1);
  const at = last ? last.end : t.trimEnd().length;
  return { doc: host, from: at, to: at, block: heads.join(' { '), open: (t.slice(0, at).trim() ? nl + nl : '') + open, text: nl + unit.repeat(heads.length) + `${o.name}: ${writeAs('', o.value, o.like)};`, close: nl + close + (last || /\n$/.test(t) ? '' : nl) };
}
// A rule's own words, with only the selectors that are this mode's and one theme's.
function own(doc, r, like, has, sys) {
  const parts = splitTop(r.head).map((x) => x.trim()); if (parts.length < 2 || r.parent) return r.head;
  const kept = parts.filter((x) => { const p = placesOf([x], r.media, doc, sys); return p.length && p.every((q) => has(q) && (like.from ? q.themes.includes(like.from) : true)); });
  return (kept.length ? kept : parts).join(', ');
}
export function selectorOf(m) {
  const s = String(m?.cssSelector ?? 'root'), at = /^data:([\w-]+)=(.+)$/.exec(s), cls = /^class:([\w-]+)$/.exec(s);
  if (s === 'root') return '';
  if (at) return `[${at[1].startsWith('data-') ? at[1] : `data-${at[1]}`}="${at[2].replace(/^["']|["']$/g, '')}"]`;
  if (cls) return `.${cls[1]}`;
  return s === 'dark-media' || s === 'color-scheme' ? '@media (prefers-color-scheme: dark)' : s.startsWith('media:') ? `@media ${s.slice(6)}` : null;
}
// A theme's name in a selector, a path or a comment, changed to another's, in the case it was written in.
export function renamed(s, from, to, names = {}) {
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), put = (x, re, y) => x.replace(re, (m, a) => a + y);
  let out = put(String(s), new RegExp(`(^|[^A-Za-z0-9])${esc(from)}(?![A-Za-z0-9])`, 'g'), to);
  if (names.from && names.to && names.from !== from) out = put(out, new RegExp(`(^|[^A-Za-z0-9])${esc(names.from)}(?![A-Za-z0-9])`, 'gi'), names.to);
  return out;
}

// Only what is kept: keep(slot) says whether a token's line stays. A comment on a line of its own goes with the lines right
// under it, one at a line's end with its own line. o: { rename(text) for selectors and comments, head: keep what opens the
// file (its first comment, @charset, @use) }.
export function sheetPrune(doc, keep, { rename = (x) => x, head = true } = {}) {
  const { text, sheet } = doc, stay = new Set(doc.slots.filter(keep).map((s) => s.d)), used = new Set();
  const need = (raw) => { for (const m of String(raw).matchAll(/\$[\w-]+/g)) if (!used.has(m[0])) { used.add(m[0]); for (const d of doc.vars.get(m[0]) ?? []) { stay.add(d); need(text.slice(d.from, d.to)); } } };
  for (const s of doc.slots) if (stay.has(s.d)) need(s.raw);
  const live = new Set(); for (const d of stay) for (let r = d.rule; r; r = r.parent) live.add(r);
  const mixins = new Set([...live].map((r) => /^@mixin\s+([\w-]+)/.exec(r.head)?.[1]).filter(Boolean));
  const says = sheet.statements.filter((s) => { const inc = /^@include\s+([\w-]+)/.exec(s.text); if (inc) return mixins.has(inc[1]) && !!s.rule; return head && !s.rule && (/^@charset/i.test(s.text) || (/^@use|^@forward/i.test(s.text) && (used.size || mixins.size))); });
  for (const s of says) for (let r = s.rule; r; r = r.parent) live.add(r);
  const unit = (rule) => {
    // What stands directly in this rule (or in the file), in order: tokens, blocks, statements and comments.
    const kids = [...sheet.decls.filter((d) => (d.rule ?? null) === rule).map((d) => ({ from: d.at, to: d.end, keep: stay.has(d) })),
      ...sheet.rules.filter((r) => r.parent === rule).map((r) => ({ from: r.headAt, to: r.end, rule: r, keep: live.has(r) })),
      ...sheet.statements.filter((s) => (s.rule ?? null) === rule).map((s) => ({ from: s.from, to: s.to, keep: says.includes(s) }))].sort((a, b) => a.from - b.from);
    const a = rule ? rule.open + 1 : 0, b = rule ? rule.close : text.length;
    const notes = sheet.comments.filter(([x, y]) => x >= a && y <= b && !kids.some((k) => x >= k.from && y <= k.to)).map(([x, y]) => {
      const sol = lineStart(text, x), before = kids.filter((k) => k.to <= x && k.to > sol).at(-1), next = kids.find((k) => k.from >= y), first = !rule && !text.slice(0, x).replace(/@(?:charset|use|forward|import)[^;]*;/gi, '').trim();
      // One that says a value (a number, a colour) says the other theme's, and one about tokens this one does not set is not its own.
      const words = text.slice(x, y), named = words.match(/--[\w-]*\w/g);
      if (before) return { from: x, to: y, keep: before.keep && !/\d/.test(words), tail: true };
      if (first) return { from: x, to: y, keep: head && !/\bextends:/.test(text.slice(x, y)) };
      // The lines under it, up to an empty one or another comment on a line of its own.
      let ok = false; for (let k = kids.indexOf(next), end = y; k >= 0 && k < kids.length; k++) { const gap = text.slice(end, kids[k].from); if (/\n[ \t\r]*\n/.test(gap) || (end !== y && /\/\*|\/\//.test(gap.slice(gap.indexOf('\n') + 1)) && gap.includes('\n'))) break; if (kids[k].keep) { ok = true; break; } end = kids[k].to; }
      return { from: x, to: y, keep: ok && !/\bextends:/.test(words) && !(named && !named.some((n) => [...stay].some((d) => d.prop === n))) };
    });
    const all = [...kids, ...notes].sort((p, q) => p.from - q.from), said = [];
    let gapFrom = a, any = false, dropped = false;
    for (const k of all) {
      const gap = text.slice(gapFrom, k.from); gapFrom = k.to;
      if (!k.keep) { dropped = true; if (/\n[ \t\r]*\n/.test(gap)) said.push({ blank: true }); continue; }
      said.push({ gap, dropped, k, any }); dropped = false; any = true;
    }
    let s = '', blank = false;
    for (const x of said) {
      if (x.blank) { blank = true; continue; }
      let gap = x.gap;
      if (x.dropped || blank) { const lead = /\n[ \t]*$/.exec(gap)?.[0]; if (!s) gap = lead && rule ? doc.nl + lead.slice(1) : lead ? '' : gap; else if (lead) gap = (blank || /\n[ \t\r]*\n/.test(gap) ? doc.nl : '') + doc.nl + lead.slice(1); }
      blank = false;
      if (!s && !rule) gap = gap.replace(/^\s+/, '');
      s += gap + (x.k.rule ? rename(text.slice(x.k.from, x.k.rule.open)) + '{' + unit(x.k.rule) + text.slice(x.k.rule.close, x.k.to) : x.k.tail || /^(\/\*|\/\/)/.test(text.slice(x.k.from, x.k.from + 2)) ? rename(text.slice(x.k.from, x.k.to)) : text.slice(x.k.from, x.k.to));
    }
    const end = text.slice(gapFrom, b), tail = /\n[ \t]*$/.exec(end)?.[0];
    return s + (rule ? (tail ? doc.nl + tail.slice(1) : end) : s ? doc.nl : '');
  };
  // A file written a step in throughout starts at the margin here, every line alike.
  const out = unit(null), first = sheet.rules.find((r) => !r.parent && live.has(r)), step = first ? indentOf(text, first.headAt) : '';
  return step && !text.slice(lineStart(text, first.headAt), first.headAt).trim() ? out.split('\n').map((l) => (l.startsWith(step) ? l.slice(step.length) : l)).join('\n') : out;
}
