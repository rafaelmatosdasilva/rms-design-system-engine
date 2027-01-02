// replacement-patch.mjs - each use of a retired component, held to what its replacement can do, and rewritten where all
// of it can (replacement-gaps.mjs says what each part becomes).
//
// A use is one of three, and never two:
//   ready    everything it writes has an equivalent: its tag, its options, its slots, its events and its import are
//            rewritten, as its own framework writes them (Vue, React, Angular, Lit and plain custom elements)
//   held     something it writes has none, or a question nobody answered: said with the part that holds it back
//   person   it cannot be read for certain (options spread from an object, a value or a name worked out as the page
//            runs, a component handed on in code), or its rewrite cannot be told from the code: said with why
// The import is only written where it is seen to lead to the replacement's own file (import-uses.mjs), so no patch
// names a file or an export that is not there.
//
//   readUses(pair, { ROOT, files, linker, definedIn, cls }) → { ready, held, person, splices: Map(file → [{ at, end, text }]) }
//   applySplices(text, splices)                            → { lines, changes, noEnd } as linesDiff takes it
//
// Reads files, writes none.
import { readFileSync } from 'node:fs';
import { resolve, dirname, basename } from 'node:path';
import { usesOfComponent, readTag } from './release-uses.mjs';
import { splitSource, parseMarkup, walk } from './page-markup.mjs';
import { pathFrom } from './path-aliases.mjs';
import { angularSelectors, registeredTags, isUseOf } from './import-uses.mjs';
import { classComponentApi, picksContent, registeredTag } from './class-components.mjs';
import { definedComponents } from './product-departures.mjs';

const fold = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pascal = (s) => String(s).replace(/(^|[-_\s/]+)(\w)/g, (m, x, c) => c.toUpperCase());
const kebab = (n) => String(n).replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/[\s_/]+/g, '-').toLowerCase();
const stem = (p) => basename(String(p)).replace(/\.[^.]+$/, '');
const readOr = (p) => { try { return readFileSync(p, 'utf8'); } catch { return ''; } };

// ── Rewriting a file ────────────────────────────────────────────────────────────
// Its text with every splice made, said as the lines that change (null for one that goes), so the patch holds those only.
export function applySplices(text, splices) {
  const t = String(text), noEnd = !t.endsWith('\n'), lines = t.split('\n');
  if (!noEnd) lines.pop();
  const starts = []; let at = 0;
  for (const l of lines) { starts.push(at); at += l.length + 1; }
  const lineOf = (i) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= i) lo = m; else hi = m - 1; } return lo; };
  const groups = [], seen = new Set();
  for (const s of [...splices].sort((a, b) => a.at - b.at || a.end - b.end)) {
    const key = `${s.at} ${s.end} ${s.text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const from = lineOf(s.at), to = lineOf(s.end), g = groups.at(-1);
    if (g && from <= g.to) { g.to = Math.max(g.to, to); g.splices.push(s); } else groups.push({ from, to, splices: [s] });
  }
  const changes = new Map();
  for (const g of groups) {
    const base = starts[g.from], was = lines.slice(g.from, g.to + 1).join('\n');
    let now = '', i = 0;
    for (const s of g.splices) { now += was.slice(i, s.at - base) + s.text; i = s.end - base; }
    now += was.slice(i);
    if (now === was) continue;
    // A line left with nothing but its indent, where something stood, goes with it.
    now = now.split('\n').filter((l) => l.trim() || !was.trim()).join('\n');
    changes.set(g.from + 1, now === '' ? null : now);
    for (let k = g.from + 1; k <= g.to; k++) changes.set(k + 1, null);
  }
  return { lines, changes, ...(noEnd ? { noEnd } : {}) };
}

// ── Writing an option as each framework does ────────────────────────────────────
// opt: { name, attribute } the option there. null when a page cannot write it that way.
function written(opt, v, syntax, { script = false } = {}) {
  const s = String(v), quoted = s.includes('"') ? null : `"${s}"`, bare = typeof v === 'string' && !/^(true|false)$/.test(s) && !opt.boolean && !opt.number;
  if (bare && quoted == null) return null;
  const yes = s === 'true', no = s === 'false';
  if (syntax === 'jsx') return bare ? `${opt.name}=${quoted}` : yes ? opt.name : `${opt.name}={${s}}`;
  if (syntax === 'vue') { const n = kebab(opt.name); return bare ? `${n}=${quoted}` : yes ? n : `:${n}="${s}"`; }
  if (syntax === 'angular') return bare ? `${opt.name}=${quoted}` : `[${opt.name}]="${s}"`;
  // A page writes attributes, and only a template of a script can set a property.
  if (opt.attribute === false || no) return script ? `.${opt.name}=\${${bare ? `'${s.replace(/[\\']/g, '\\$&')}'` : s}}` : null;
  return yes && !bare ? opt.attribute : `${opt.attribute}="${s}"`;
}
// The same way of writing it, under its name there: :kind → :tone, [(open)] → [(shown)], ?dense → ?tight.
function renamed(raw, from, to, syntax) {
  const m = /^(v-bind:|v-on:|v-model:|v-slot:|\[\(|[:@#.?[(])?([^\s.)\]]+)([\s\S]*)$/.exec(raw);
  if (!m) return null;
  const [, lead = '', name, rest] = m;
  if (syntax === 'html') return lead === '.' ? `.${to.name}${rest}` : to.attribute === false ? null : `${lead}${to.attribute ?? to.name}${rest}`;
  return `${lead}${syntax === 'vue' && name.includes('-') && fold(name) === fold(from) ? kebab(to.name) : to.name}${rest}`;
}

const DOM_EVENTS = new Set(`click dblclick mousedown mouseup mouseenter mouseleave mouseover mouseout mousemove pointerdown pointerup pointerenter
  pointerleave pointermove touchstart touchend keydown keyup keypress focus blur focusin focusout input change submit reset contextmenu
  wheel scroll dragstart dragend dragover dragenter dragleave drop transitionend animationend`.split(/\s+/));
// What any element takes, so what a use writes there stays on the element that replaces it.
const EVERY_ELEMENT = /^(?:class|style|id|role|tabindex|hidden|lang|dir|slot|part|key|data-.+|aria-.+)$/i;
const DIRECTIVES = /^(?:v-(?:if|else|else-if|for|show|once|memo|cloak|pre)|\*ng\w+|\[(?:attr|class|style)\.[^\]]+\])$/;

// ── The uses ────────────────────────────────────────────────────────────────────
export function readUses(pair, { ROOT, files, linker, definedIn = {}, cls = null }) {
  const defined = definedIn[pair.from] ?? null, target = definedIn[pair.to] ?? null;
  const oldText = defined ? readOr(resolve(ROOT, defined)) : '', newText = target ? readOr(resolve(ROOT, target)) : '';
  const links = new Map(), linksOf = (f) => { if (!links.has(f.file)) { let l = null; try { l = linker.linksOf(f.file, f.text); } catch { /* the tags' names alone */ } links.set(f.file, l); } return links.get(f.file); };
  const read = files.filter((f) => f.file !== defined && f.file !== target);
  const uses = usesOfComponent(pair.from, read, { linksOf, cls, defined });
  const ctx = { ROOT, linker, defined, target, oldText, newText, classFacts: factsOf(pair, { ROOT, defined, target, oldText, newText }), files: new Map(files.map((f) => [f.file, f])) };
  const out = { ready: [], held: [], person: [], splices: new Map() };
  const byFile = new Map();
  for (const u of uses) byFile.set(u.file, [...(byFile.get(u.file) ?? []), u]);
  for (const [file, list] of byFile) {
    const f = ctx.files.get(file), page = pageOf(f, linksOf(f), pair, defined);
    const judged = [], seen = new Set();
    for (const u of list.sort((a, b) => a.line - b.line || (a.at ?? -1) - (b.at ?? -1))) {
      // An Angular component whose template is a file of its own: its uses are read in that file, once.
      if (page.elsewhere && u.at != null) continue;
      const key = u.at ?? `line ${u.line}`;
      if (seen.has(key)) continue;
      seen.add(key);
      judged.push({ u, ...judgeUse(pair, u, page, ctx) });
    }
    // The import is one for the whole file, so it is settled once its uses are.
    const ready = judged.filter((j) => !j.why && !j.by.length), door = ready.length ? bringIn(pair, page, ctx, { all: ready.length === judged.length, tags: ready.map((j) => j.tag) }) : null;
    for (const j of judged) {
      const at = { file, line: j.u.line };
      if (j.why || (door?.why && !j.by.length)) out.person.push({ ...at, why: j.why ?? door.why, ...(j.by.length ? { by: j.by } : {}) });
      else if (j.by.length) out.held.push({ ...at, by: j.by });
      else {
        out.ready.push({ ...at, ...(door.note ? { note: door.note } : {}) });
        put(out.splices, file, [...j.splices, ...tagSplices(j, page, door)]);
      }
    }
    if (door && !door.why) for (const [to, s] of door.splices ?? []) put(out.splices, to, s);
  }
  return out;
}
const put = (map, file, s) => { if (s.length) map.set(file, [...(map.get(file) ?? []), ...s]); };

// What the two files say of how a page writes each: its tag or selector, its slots' selects, each option's attribute.
function factsOf(pair, { ROOT, defined, target, oldText, newText }) {
  const of = (file, text) => {
    if (!file) return { selectors: [], tags: [], attribute: () => undefined, selects: [] };
    const abs = resolve(ROOT, file); let api = null;
    try { api = classComponentApi(abs, text, { read: (p) => readFileSync(p, 'utf8') }); } catch { /* not a class */ }
    const own = registeredTags(text), beside = own.length || !api || api.kind === 'angular' ? null : registeredTag(abs, stem(file));
    return { kind: api?.kind ?? null, selectors: angularSelectors(text), tags: beside ? [beside] : own, selects: api?.selects ?? [], cls: /export\s+(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/.exec(text)?.[1] ?? null,
      attribute: (n) => { const p = api?.props?.[n]; return p ? p.attribute ?? p.attr ?? n.toLowerCase() : undefined; } };
  };
  return { old: of(defined, oldText), next: of(target, newText) };
}

// A file as its uses are read: its markup where it stands in the file, its elements, how its options are written.
function pageOf(f, links, pair, defined) {
  const src = splitSource(f.path ?? f.file, f.text), at = new Map();
  if (!src.syntax) return { f, src, at, links };
  const selector = (links?.uses ?? []).some((u) => u.via === 'selector' && isUseOf(u, pair.from, defined));
  const syntax = src.syntax === 'html' && selector ? 'angular' : src.syntax;
  const offset = src.markup.length === f.text.length ? 0 : f.text.indexOf(src.markup);
  const elsewhere = src.syntax === 'angular' && /\.[cm]?[jt]s$/i.test(f.file) && !/@Component\s*\(\s*\{[\s\S]*?\btemplate\s*:/.test(f.text);
  if (offset >= 0 && !elsewhere) walk(parseMarkup(src.markup, { syntax }), (n, parents) => { if (n.at != null) at.set(n.at, { node: n, parents }); });
  return { f, src, at, links, syntax, offset, elsewhere, script: syntax === 'html' && /\.[cm]?[jt]s$/i.test(f.file) };
}

const LATER = 'takes a value only known when the page runs';
// One use against what each part becomes. → { why } a person has to look · { by: [what holds it back] } · { splices }
function judgeUse(pair, u, page, ctx) {
  const by = [], no = (why) => ({ why, by });
  if (u.unread || u.at == null) return no(u.unread ?? 'its tag could not be read');
  const hit = page.at.get(u.at);
  if (!hit || page.offset < 0) return no('where it stands in the file could not be told');
  const { node } = hit, { syntax, offset } = page, text = page.f.text, from = offset + node.at;
  const tag = readTag(text.slice(from), syntax);
  if (!tag) return no('its tag could not be read to its end');
  if (tag.spread >= 0) return no('its options come from an object, read only when the page runs');
  const link = (page.links?.uses ?? []).find((x) => x.at === u.at) ?? null;
  const parts = (kind) => pair.parts.filter((p) => p.kind === kind);
  const find = (kind, name) => parts(kind).find((p) => p.name === name) ?? parts(kind).find((p) => fold(p.name) === fold(name)) ?? (kind === 'option' ? parts('option').find((p) => ctx.classFacts.old.attribute(p.name) && fold(ctx.classFacts.old.attribute(p.name)) === fold(name)) : null) ?? null;
  const there = (name) => { const o = pair.next.options.get(name); return { name, attribute: o?.attribute ?? ctx.classFacts.next.attribute(name) ?? name.toLowerCase(), boolean: /^bool/i.test(o?.type ?? '') || typeof o?.default === 'boolean', number: /^number$/i.test(o?.type ?? '') }; };
  const hold = (p, why, more = {}) => { if (!by.some((x) => x.kind === p.kind && x.name === p.name && x.value === more.value)) by.push({ kind: p.kind, name: p.name, why, ...more, ...(p.instead ? { instead: p.instead } : {}) }); };
  const set = new Map(), splices = [], add = [];   // set: each option written there, by what of the old one
  const given = (name, by_, v) => { if (set.has(name) && set.get(name).by !== by_) return `${set.get(name).by} and ${by_} both become ${name} there, and this use writes the two`; set.set(name, { by: by_, v }); return null; };
  const cut = (a) => { let s = offset + a.at; while (s > 0 && /[ \t]/.test(text[s - 1])) s--; if (text[s - 1] === '\n') s = offset + a.at; splices.push({ at: s, end: offset + a.end, text: '' }); };
  const name = (a, to) => splices.push({ at: offset + a.at, end: offset + a.at + a.raw.length, text: to });
  // The attribute an Angular selector asks for is the component itself, not an option of it.
  const own = syntax === 'angular' ? ctx.classFacts.old.selectors.find((s) => s.attrs.length && (!s.tag || s.tag === node.tag.toLowerCase()) && s.attrs.every((x) => node.attrs.some((a) => bareName(a.raw) === x))) : null;
  const wrote = new Set();
  for (const a of node.attrs) {
    const raw = a.raw;
    if (own && own.attrs.includes(bareName(raw)) && !find('option', bareName(raw))) continue;
    if (raw === 'ref' || raw === ':ref' || (syntax === 'angular' && raw[0] === '#')) return no('the page holds on to it by a reference, and what it asks of it is not read here');
    if (DIRECTIVES.test(raw) || (a.kind === 'directive' && syntax === 'vue' && raw !== 'v-bind')) { if (/^v-(?:html|text)$/.test(raw)) return no(`${raw} writes over what it holds`); continue; }
    if (a.kind === 'directive') return no(`${raw} is not read`);
    if (a.kind === 'slotTarget') continue;   // the place it fills in the element around it
    if (a.kind === 'slot') continue;         // read with its content below
    if (a.kind === 'event') { const w = eventAt(a); if (w) return no(w); continue; }
    if (a.kind === 'model') {
      const p = find('option', a.name), e = find('event', syntax === 'angular' ? `${a.name}Change` : `update:${a.name}`);
      if (!p) return no(`${raw} is bound both ways, and the old one's contract has no option ${a.name}`);
      wrote.add(p.name);
      if (!e) return no(`${raw} is bound both ways, and the old one's contract does not say it hands ${a.name} back`);
      if (stops(p)) continue;
      if (e.state !== 'same' && e.state !== 'renamed') { hold(e, e.why ?? 'a use may lose it, and this one reads it back'); continue; }
      const back = syntax === 'angular' ? `${p.to}Change` : `update:${p.to}`;
      if (e.to !== back) return no(`${raw} is bound both ways, and the new one hands ${p.to} back as ${e.to}`);
      if (!p.carries) return no(`${p.name} ${LATER}, and not every value is the same there`);
      const clash = given(p.to, p.name); if (clash) return no(clash);
      if (p.to !== p.name) name(a, syntax === 'angular' ? `[(${p.to})]` : `v-model${p.to === 'modelValue' ? '' : `:${raw.slice(8).split('.')[0].includes('-') ? kebab(p.to) : p.to}`}${/^v-model[^.]*((?:\.[\w-]+)*)$/.exec(raw)?.[1] ?? ''}`);
      continue;
    }
    // An option, a slot written as one (React), or an event written as one.
    const event = syntax === 'jsx' ? find('event', a.name) : null, slot = syntax === 'jsx' ? parts('slot').find((p) => p.name === (a.name === 'children' ? 'default' : a.name)) : null;
    if (event) { const w = eventAt(a, event); if (w) return no(w); continue; }
    if (slot) {
      wrote.add(slot.name);
      if (slot.state === 'dropped') return no(`the slot ${slot.name} goes, and this use fills it`);
      if (slot.state === 'none' || slot.state === 'question') { hold(slot, slot.why); continue; }
      const to = slot.to === 'default' ? 'children' : slot.to, clash = given(to, slot.name); if (clash) return no(clash);
      if (to !== a.name) name(a, to);
      continue;
    }
    const p = find('option', a.name);
    if (!p) {
      if (passes(a, raw)) continue;
      return no(`${raw} is not in the old one's contract, so what it does there cannot be told`);
    }
    if (wrote.has(p.name)) return no(`${p.name} is written twice`);
    wrote.add(p.name);
    if (stops(p)) continue;
    if (p.state === 'dropped') { cut(a); continue; }
    const g = tag.given[fold(a.name)];
    if (!g) return no(`${raw} could not be read`);
    // A value nobody can see, or one of several: it goes as it is only where every value is the same there.
    const vals = [...new Set(yesNo(p) ? g.values.map((v) => (v === '' ? 'true' : v)) : g.values.length > 1 && g.values[0] === '' ? [''] : g.values)];
    if (syntax === 'html' && yesNo(p) && !a.bound && !g.open && !/\$\{/.test(text.slice(offset + a.at, offset + a.end)) && vals.some((v) => v === 'false')) return no(`${raw}="false" is an attribute that is there, which a page may read as a yes`);
    const become = vals.map((v) => [v, p.becomes(v)]), off = become.filter(([, b]) => b.none || b.ask);
    if (off.length) { for (const [v, b] of off) hold(p, b.none ?? b.ask, { value: v }); continue; }
    if (g.open && !p.carries) return no(`${p.name} ${LATER}, and not every value is the same there`);
    if (g.unset && (p.leftOut?.write || p.leftOut?.ask)) return no(`${p.name} may come to nothing when the page runs, and left out it is not the same there`);
    if (become.every(([, b]) => b.same)) {
      const clash = given(p.to, p.name, vals.length === 1 && !g.open ? vals[0] : undefined); if (clash) return no(clash);
      if (p.to !== p.name) { const n = renamed(raw, a.name, there(p.to), syntax); if (!n) return no(`${p.to} cannot be written in a page, only set by a script`); name(a, n); }
      continue;
    }
    if (become.length > 1 || g.open) return no(`the value of ${p.name} is picked as the page runs, and ${become.filter(([, b]) => !b.same).map(([v]) => JSON.stringify(v)).join(', ')} is written another way there`);
    const parts_ = [];
    for (const [k, v] of Object.entries(become[0][1].write)) {
      const clash = given(k, p.name, v); if (clash) return no(clash);
      const w = written(there(k), v, syntax, page); if (!w) return no(`${k} ${JSON.stringify(v)} cannot be written in a page`);
      parts_.push(w);
    }
    if (parts_.length) splices.push({ at: offset + a.at, end: offset + a.end, text: parts_.join(' ') }); else cut(a);
  }
  // What a page further out hands it, with nothing written here to say so (a Vue root).
  for (const [k, why] of Object.entries(u.outside ?? {})) { const p = k === '*' ? null : find('option', k); if (k === '*' || (p && !(p.state === 'same' && p.carries))) return no(why); }
  // An option left out that is not the same there when left out.
  for (const p of parts('option')) {
    if (wrote.has(p.name) || !p.leftOut) continue;
    if (p.leftOut.ask) { hold(p, p.leftOut.ask, p.leftOut.value !== undefined ? { value: p.leftOut.value } : {}); continue; }
    for (const [k, v] of Object.entries(p.leftOut.write ?? {})) {
      if (set.has(k)) continue;
      const w = written(there(k), v, syntax, page); if (!w) return no(`${k} ${JSON.stringify(v)} cannot be written in a page`);
      set.set(k, { by: p.name, v }); add.push(w);
    }
  }
  const inside = contentOf(node, page, ctx, text);
  if (inside.why) return no(inside.why);
  for (const s of inside.slots) {
    const p = parts('slot').find((x) => x.name === s.name) ?? parts('slot').find((x) => fold(x.name) === fold(s.name));
    if (!p) { if (s.name === 'default' && !parts('slot').length && !by.length) { hold({ kind: 'slot', name: 'default' }, 'the old one\'s contract lists no place for content, and this use puts some inside'); } else if (s.name === 'default') return no('it holds content, and the old one\'s contract has no place for it'); else return no(`it fills ${s.name}, which is not in the old one's contract`); continue; }
    if (p.state === 'dropped') return no(`${p.name === 'default' ? 'its content' : `the slot ${p.name}`} has nowhere to go there, and this use fills it`);
    if (p.state === 'none' || p.state === 'question') { hold(p, p.why); continue; }
    const lost = s.reads === true ? p.notHanded ?? [] : (p.notHanded ?? []).filter((n) => (s.reads || []).some((x) => fold(x) === fold(n)));
    if (lost.length) { hold(p, `the new one does not hand its content ${lost.join(', ')}`); continue; }
    set.set(p.to === 'default' ? 'children' : p.to, { by: p.name });
    if (p.to === p.name) continue;
    if (p.name === 'default' || p.to === 'default' || !s.move) return no(`its content goes from ${p.name === 'default' ? 'inside it' : p.name} to ${p.to === 'default' ? 'inside it' : p.to}, which is moved by hand`);
    const moved = s.move(p.to);
    if (!moved) return no(`the content of ${p.name} is picked in a way that is moved by hand`);
    splices.push(...moved);
  }
  for (const n of pair.needs) {
    if (set.has(n.name) || (n.name === 'default' && set.has('children'))) continue;
    if (n.write === undefined) { hold({ kind: 'needs', name: n.name }, 'the new one cannot be used without it, and nothing here gives it', n.content ? { content: true } : {}); continue; }
    const w = written(there(n.name), n.write, syntax, page); if (!w) return no(`${n.name} ${JSON.stringify(n.write)} cannot be written in a page`);
    set.set(n.name, { by: 'what the new one asks for', v: n.write }); add.push(w);
  }
  // Two the new one never takes together.
  for (const rule of pair.next.neverTogether ?? []) {
    const props = rule?.props ?? {}, keys = Object.keys(props);
    if (keys.length > 1 && keys.every((k) => { const s = [...set].find(([n]) => fold(n) === fold(k))?.[1]; return s && (props[k] === '*' || String(s.v).toLowerCase() === String(props[k]).toLowerCase()); })) return no(`the new one never takes ${keys.map((k) => `${k} ${JSON.stringify(props[k])}`).join(' with ')}`);
  }
  if (by.length) return { by };
  return { by, splices, add, node, link, tag: node.tag, own };

  function yesNo(p) { const o = pair.old.options.get(p.name); return /^bool/i.test(o?.type ?? '') || typeof o?.default === 'boolean'; }
  function stops(p) { if (p.state === 'none' || p.state === 'question') { hold(p, p.why); return true; } return false; }
  function eventAt(a, as = null) {
    const p = as ?? find('event', a.name);
    if (!p) return DOM_EVENTS.has(a.name.toLowerCase()) ? null : `it listens to ${a.name}, which is not in the old one's contract`;
    if (stops(p)) return null;
    if (p.state === 'dropped') { cut(a); return null; }
    const clash = given(p.to, p.name); if (clash) return clash;
    if (p.to !== p.name) { const n = syntax === 'jsx' ? p.to : renamed(a.raw, a.name, { name: p.to, attribute: p.to }, syntax === 'html' ? 'event' : syntax); name(a, syntax === 'jsx' ? n : p.to.includes(':') && syntax === 'vue' ? a.raw.replace(a.name, p.to) : n); }
    return null;
  }
  // What the page puts on it that no contract lists: what any element takes stays on the element that is drawn. In
  // React a component hands on only what it says it does.
  function passes(a, raw) {
    if ([...pair.next.options.keys()].some((k) => fold(k) === fold(a.name))) return false;
    if (own && !/^\[?ng/i.test(raw)) return true;   // chosen by an attribute: the element is the page's own and stays
    if (syntax === 'jsx') return raw === 'key' || (hands(pair.old, raw) && hands(pair.next, raw));
    return EVERY_ELEMENT.test(raw.replace(/^(?::|v-bind:|\[(?=.*\]$)|[.?])/, '').replace(/\]$/, ''));
  }
}
const bareName = (raw) => String(raw).replace(/^\[\((.+)\)\]$|^\[(.+)\]$/, (_, a, b) => a ?? b).toLowerCase();
function hands(c, name) {
  const l = c.propList; if (!l) return false;
  if (l.names?.some((x) => x === name)) return true;
  return !!l.elements?.length && !l.without?.includes(name) && (EVERY_ELEMENT.test(name) || /^(?:className|tabIndex)$/.test(name));
}

// ── What a use holds ────────────────────────────────────────────────────────────
// Every place its content fills. move(to): the splices that give a named place its name there.
function contentOf(node, page, ctx, text) {
  const { syntax, offset } = page, slots = [];
  const direct = node.attrs.find((a) => a.kind === 'slot');
  const nameOf = (a) => a.raw.replace(/^(?:#|v-slot:?)/, '') || 'default';
  // What the content reads of what it is handed: names picked out one by one, or all of it (true).
  const reads = (a) => {
    if (a.valueAt == null) return false;
    const m = /^["']?\s*\{([\w$\s,:]*)\}\s*["']?$/.exec(text.slice(offset + a.valueAt, offset + a.end).trim());
    return m ? m[1].split(',').map((x) => x.split(':')[0].trim()).filter(Boolean) : true;
  };
  if (node.close == null) return { slots };
  const from = node.end, to = node.close, blank = [];
  const named = (n) => {
    if (syntax === 'vue') {
      const a = n.tag === 'template' ? n.attrs.find((x) => x.kind === 'slot') : null;
      if (!a) return null;
      const name = nameOf(a);
      if (/^\[/.test(name)) return { why: 'which slot it fills is worked out as the page runs' };
      return { name, reads: reads(a), move: (next) => [{ at: offset + a.at + a.raw.length - name.length, end: offset + a.at + a.raw.length, text: next }] };
    }
    if (syntax === 'html') {
      const a = n.attrs.find((x) => x.kind === 'slotTarget');
      if (!a) return null;
      const said = text.slice(offset + a.valueAt, offset + a.end);
      if (/\$\{/.test(said)) return { why: 'which slot it fills is worked out as the page runs' };
      return { name: a.name || 'default', move: (next) => [{ at: offset + a.valueAt, end: offset + a.end, text: `"${next}"` }] };
    }
    if (syntax === 'angular') {
      for (const s of ctx.classFacts.old.selects ?? []) {
        const sel = typeof s === 'string' ? s : s.select ?? s.selector; if (!sel) continue;
        const picked = picksContent(sel, n);
        if (picked === null) return { why: `whether it goes in ${sel} cannot be told` };
        if (!picked) continue;
        const one = /^\s*\[([\w-]+)\]\s*$/.exec(sel)?.[1], name = one ?? /^\s*\[\s*slot\s*=\s*['"]?([\w-]+)['"]?\s*\]\s*$/.exec(sel)?.[1] ?? sel;
        return { name, move: (next) => {
          const there = (ctx.classFacts.next.selects ?? []).map((x) => (typeof x === 'string' ? x : x.select ?? x.selector)).find((x) => new RegExp(`^\\s*\\[(?:slot\\s*=\\s*['"]?)?${esc(next)}['"]?\\]\\s*$`).test(x ?? ''));
          const a = n.attrs.find((x) => x.raw === (one ?? 'slot'));
          if (!there || !a) return null;
          const slotted = /slot\s*=/.test(there);
          return [{ at: offset + a.at, end: offset + a.end, text: slotted ? `slot="${next}"` : `${next}${a.valueAt != null && one ? text.slice(offset + a.at + a.raw.length, offset + a.end) : ''}` }];
        } };
      }
    }
    return null;
  };
  for (const c of node.children) {
    const s = named(c);
    if (s?.why) return s;
    if (!s) continue;
    slots.push(s);
    blank.push([c.at, c.close != null ? page.src.markup.indexOf('>', c.close) + 1 : c.end]);
  }
  let rest = '', i = from;
  for (const [a, b] of blank) { rest += page.src.markup.slice(i, a); i = b; }
  rest += page.src.markup.slice(i, to);
  // What stands in ${…} is blanked in the markup of a script: read as it is written there.
  const drawn = page.script || (syntax === 'angular' && page.src.markup.length === text.length) ? blankOut(text.slice(offset + from, offset + to), blank.map(([a, b]) => [a - from, b - from])) : rest;
  if (drawn.replace(/<!--[\s\S]*?-->/g, ' ').replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, '').trim()) slots.push({ name: direct ? nameOf(direct) : 'default', reads: !!direct && reads(direct), ...(direct ? { move: (next) => [{ at: offset + direct.at, end: offset + direct.at + direct.raw.length, text: direct.raw[0] === '#' ? `#${next}` : `v-slot:${next}` }] } : {}) });
  return { slots };
}
const blankOut = (s, spans) => { let out = '', i = 0; for (const [a, b] of spans) { out += s.slice(i, a); i = b; } return out + s.slice(i); };

// ── The tag, and what brings it in ──────────────────────────────────────────────
function tagSplices(j, page, door) {
  const { node, own } = j, { offset, syntax } = page, at = offset + node.at + 1, out = [];
  if (own) {
    const a = node.attrs.find((x) => bareName(x.raw) === own.attrs[0]);
    out.push({ at: offset + a.at, end: offset + a.at + a.raw.length, text: a.raw.replace(/[\w-]+/, door.attr) });
    if (j.add.length) out.push({ at: at + node.tag.length, end: at + node.tag.length, text: ` ${j.add.join(' ')}` });
    return out;
  }
  const tag = syntax === 'vue' && node.tag.includes('-') ? kebab(door.tag) : node.tag.includes('.') ? `${node.tag.split('.').slice(0, -1).join('.')}.${door.tag}` : door.tag;
  out.push({ at, end: at + node.tag.length, text: `${tag}${j.add.length ? ` ${j.add.join(' ')}` : ''}` });
  if (node.close != null) out.push({ at: offset + node.close + 2, end: offset + node.close + 2 + node.tag.length, text: tag });
  return out;
}

// The names a file's own code gives the replacement: as it is exported there.
function exportedNames(pair, page, ctx, was) {
  const file = ctx.target, own = [];
  if (file) { try { own.push(...definedComponents(resolve(ctx.ROOT, file), ctx.newText).map((c) => c.name)); } catch { /* none read */ } if (ctx.classFacts.next.cls) own.push(ctx.classFacts.next.cls); }
  // Named as the old one is, with the new name in it: AcmeOldCard and AcmeCard, OldCardComponent and CardComponent.
  const like = was && was.toLowerCase().includes(fold(pair.from)) ? was.replace(new RegExp(esc(pascal(pair.from)), 'i'), pascal(pair.to)) : null;
  return [...new Set([like, pascal(pair.to), ...own.filter((n) => fold(n).includes(fold(pair.to)))].filter(Boolean))];
}

// Whether an import leads to the replacement: followed as every import is, to its own file. With no build of a
// package to follow into, the name it is exported by there is what says so, as it is for the old one.
function leads(pair, page, ctx, spec, name) {
  const local = 'ReplacementAsked', script = name === 'default' ? `import ${local} from '${spec}';` : `import { ${name} as ${local} } from '${spec}';`;
  try {
    const u = ctx.linker.linksOf(page.f.file, '', { src: { syntax: 'jsx', markup: '', line: 1, script }, also: [local] }).uses.find((x) => x.local === local);
    if (!u || !isUseOf(u, pair.to, ctx.target)) return false;
    return u.file ? !ctx.target || resolve(u.file) === resolve(ctx.ROOT, ctx.target) : !!u.pkg && !ctx.fileKnown;
  } catch { return false; }
}

// Every import statement of a script, with where its names and its address stand in the file.
function statements(text) {
  const out = [];
  for (const m of text.matchAll(/^[ \t]*import\s+(?!type\b)(?:([^'";]*?)\s*from\s*)?(['"])([^'"\n]+)\2[ \t]*;?/gm)) {
    const names = m[1] ?? '', namesAt = m.index + m[0].indexOf(names, m[0].indexOf('import') + 6), specAt = m.index + m[0].lastIndexOf(m[2] + m[3]) + 1;
    const items = [], open = names.indexOf('{');
    if (open >= 0) for (let i = open + 1, list = names.slice(open + 1, names.lastIndexOf('}')); list != null;) { const k = list.indexOf(','), one = k < 0 ? list : list.slice(0, k), said = one.trim(); if (said && !/^type\s/.test(said)) { const [as, local] = said.split(/\s+as\s+/); items.push({ as, local: local ?? as, at: namesAt + i + one.indexOf(said), end: namesAt + i + one.indexOf(said) + said.length }); } if (k < 0) list = null; else { i += k + 1; list = list.slice(k + 1); } }
    const head = names.slice(0, open < 0 ? undefined : open).replace(/,\s*$/, '').trim(), first = /^[A-Za-z_$][\w$]*$/.test(head) ? { as: 'default', local: head, at: namesAt + names.indexOf(head), end: namesAt + names.indexOf(head) + head.length } : null;
    out.push({ at: m.index, end: m.index + m[0].length, spec: m[3], specAt, quote: m[2], items, first, bare: m[1] === undefined, text: m[0] });
  }
  return out;
}

// The address of the replacement's file, written as the old one's was: the same folder, alias or package, and an ending
// only where that one had one.
function addressBeside(spec, ctx) {
  if (!ctx.defined || !ctx.target) return [];
  const way = pathFrom(dirname(resolve(ctx.ROOT, ctx.defined)), resolve(ctx.ROOT, ctx.target)), noEnd = (p) => p.replace(/\.[^./]+$/, '');
  const last = spec.split('/').pop(), had = /\.(?:[cm]?[jt]sx?|vue)$/.exec(last)?.[0] ?? '', out = [];
  const join_ = (base, step) => { const parts = base.split('/'); for (const x of step.split('/')) { if (x === '..') { if (!parts.length || parts.at(-1) === '..' || parts.at(-1) === '.') return null; parts.pop(); } else if (x !== '.') parts.push(x); } return parts.join('/'); };
  const old = stem(ctx.defined), folder = dirname(ctx.defined).split('/').pop();
  if (fold(last.slice(0, last.length - had.length)) === fold(old)) { const at = join_(spec.split('/').slice(0, -1).join('/') || '.', way); if (at) out.push(had && !had.includes(ctx.target.slice(ctx.target.lastIndexOf('.'))) ? noEnd(at) + had : had ? at : noEnd(at)); }
  // The folder's own address (./old-card for ./old-card/index.ts): the folder beside it.
  else if (/^index$/i.test(old) && fold(last) === fold(folder)) { const at = join_(spec, way); if (at) out.push(at.replace(/\/index\.[^.]+$/i, '')); }
  return out;
}

// A name for the replacement no other thing in the file has.
const freeName = (text, name) => [name, `System${name}`].find((n) => !new RegExp(`(?<![\\w$.-])${esc(n)}(?![\\w$-])`).test(text)) ?? null;
const mentions = (text, name, spans) => [...text.matchAll(new RegExp(`(?<![\\w$.'"\`/-])${esc(name)}(?![\\w$-])`, 'g'))].filter((m) => !spans.some(([a, b]) => m.index >= a && m.index < b)).length;
// Comments and quoted words, blanked where they stand: a name in them is no use of it.
const codeOnly = (t) => t.replace(/\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/[^\n]*/g, (x) => x.replace(/[^\n]/g, ' '));

// What the file has to say for the new tag to be the replacement. → { tag | attr, splices: [[file, splices]], note? } | { why }
function bringIn(pair, page, ctx, { all, tags }) {
  const { f, links, syntax } = page, facts = ctx.classFacts;
  ctx.fileKnown = (links?.uses ?? []).some((u) => isUseOf(u, pair.from, ctx.defined) && u.via === 'import' && u.file);
  if (syntax === 'angular') return angularDoor(pair, page, ctx, { all });
  if (syntax === 'html' || facts.next.tags.length) {
    const tag = facts.next.tags[0];
    if (!tag) return { why: `the tag ${pair.to} is written with could not be read from its code` };
    if (!facts.old.tags.includes(tags[0].toLowerCase())) return { why: `the tag ${pair.from} is written with could not be read from its code` };
    const out = [];
    let brought = false;
    for (const s of statements(f.text)) {
      if (leads(pair, page, ctx, s.spec, 'default') || leads(pair, page, ctx, s.spec, facts.next.cls ?? pascal(pair.to))) { brought = true; continue; }
      const to = addressBeside(s.spec, ctx).find((x) => leads(pair, page, ctx, x, 'default'));
      if (!to) continue;
      brought = true;
      if (all && s.bare) out.push({ at: s.specAt, end: s.specAt + s.spec.length, text: to });
      else out.push({ at: s.end, end: s.end, text: `\n${/^[ \t]*/.exec(s.text)[0]}import ${s.quote}${to}${s.quote}${/;$/.test(s.text) ? ';' : ''}` });
    }
    return { tag, splices: [[f.file, out]], ...(brought ? {} : { note: `nothing in this file loads <${tag}>: load it where <${facts.old.tags[0]}> is loaded` }) };
  }
  // Vue and React: the import, by the name the file gives it.
  const text = f.text, local = tags[0].split('.')[0], sts = statements(text);
  const names = new Set([...tags.map((t) => t.split('.')[0]), ...tags.map((t) => pascal(t.split('.')[0]))]);
  const hit = sts.flatMap((s) => [...(s.first ? [s.first] : []), ...s.items].map((i) => ({ s, i }))).filter(({ i }) => names.has(i.local));
  const space = [...text.matchAll(/import\s+\*\s+as\s+([A-Za-z_$][\w$]*)\s+from\s+['"]([^'"]+)['"]/g)].find((m) => m[1] === local);
  if (space) {
    const as = exportedNames(pair, page, ctx, tags[0].split('.')[1]).find((n) => leads(pair, page, ctx, space[2], n));
    return as ? { tag: as, splices: [] } : { why: `${space[2]} is not seen to hand on ${pair.to}` };
  }
  if (new Set(hit.map((h) => h.i.local)).size > 1) return { why: 'the file brings it in under two names' };
  // Already brought in by another statement of the file.
  for (const s of sts) for (const i of [...(s.first ? [s.first] : []), ...s.items]) if (leads(pair, page, ctx, s.spec, i.as)) return { tag: i.local, splices: [[f.file, [...listed(text, hit[0]?.i.local, i.local, all), ...(all && hit.length ? leave(text, hit[0], page) : [])]]] };
  if (!hit.length) {
    // Nothing in the file imports it. One the build brings in by its name is seen where the build says so.
    const tag = exportedNames(pair, page, ctx, pascal(local))[0], auto = links?.uses.some((u) => isUseOf(u, pair.from, ctx.defined) && u.via === 'import');
    if (syntax !== 'vue') return { why: 'where the file brings it in from could not be told' };
    if (auto) { try { const u = ctx.linker.linksOf(f.file, text, { src: page.src, also: [tag] }).uses.find((x) => x.local === tag); if (u && isUseOf(u, pair.to, ctx.target)) return { tag, splices: [] }; } catch { /* not seen */ } }
    return { tag, splices: [], note: `nothing in this file imports ${tag}: register it where ${pascal(local)} is registered` };
  }
  const { s, i } = hit[0], from = i.as === 'default' ? [] : exportedNames(pair, page, ctx, i.as), beside = addressBeside(s.spec, ctx);
  let found = null;
  for (const spec of [s.spec, ...beside]) { for (const as of [...(i.as === 'default' ? ['default'] : from)]) if (leads(pair, page, ctx, spec, as)) { found = { spec, as }; break; } if (found) break; }
  if (!found) return { why: `${s.spec} is not seen to hand on ${pair.to}, so its import is written by hand` };
  const wanted = found.as === 'default' ? pascal(pair.to) : found.as, name = freeName(text, wanted);
  if (!name) return { why: `the file has other things called ${wanted}` };
  const item = found.as === 'default' ? name : name === found.as ? name : `${found.as} as ${name}`, gone = all && unused(text, i, s, page, tags);
  const out = listed(text, i.local, name, gone), whole = found.as === 'default' ? item : `{ ${item} }`, end = /;$/.test(s.text) ? ';' : '';
  const after = { at: s.end, end: s.end, text: `\n${/^[ \t]*/.exec(s.text)[0]}import ${whole} from ${s.quote}${found.spec}${s.quote}${end}` };
  const alone = [...(s.first ? [s.first] : []), ...s.items].length === 1;
  if (found.spec === s.spec && i.as !== 'default') out.push({ at: i.at, end: i.end, text: gone ? item : `${text.slice(i.at, i.end)}, ${item}` });
  else if (gone && alone) out.push({ at: i.at, end: i.end, text: item }, { at: s.specAt, end: s.specAt + s.spec.length, text: found.spec });
  else out.push(after, ...(gone && i.as !== 'default' ? without(text, s, i) : []));
  return { tag: name, splices: [[f.file, out]] };
}

// Whether nothing but the uses that move and the list of components names it, so its import can go.
function unused(text, i, s, page, tags) {
  const code = codeOnly(text), spans = [[s.at, s.end], ...regions(code)];
  const tagsAt = [...code.matchAll(new RegExp(`</?(?:${[...new Set(tags)].map(esc).join('|')})(?![\\w$-])`, 'g'))].map((m) => [m.index, m.index + m[0].length]);
  return mentions(page.syntax === 'vue' ? code.replace(/<template\b[\s\S]*<\/template>/, (x) => x.replace(/[^\n]/g, ' ')) : code, i.local, [...spans, ...tagsAt]) === 0;
}
const regions = (code) => [...code.matchAll(/\bcomponents\s*:\s*\{[^}]*\}/g)].map((m) => [m.index, m.index + m[0].length]);
// Vue's own list of components ({ components: { OldCard } }), with the new one in it.
function listed(text, was, name, gone) {
  if (!was) return [];
  for (const [a, b] of regions(text)) {
    const m = new RegExp(`(?<![\\w$:'"-])(?:(['"]?)([\\w-]+)\\1\\s*:\\s*)?${esc(was)}(?![\\w$-])(?=\\s*[,}])`).exec(text.slice(a, b));
    if (m) return [{ at: a + m.index, end: a + m.index + m[0].length, text: gone ? name : `${m[0]}, ${name}` }];
  }
  return [];
}
// One name taken out of an import that keeps others, or the whole statement where it was the only one.
function without(text, s, i) {
  if ([...(s.first ? [s.first] : []), ...s.items].length === 1) return [{ at: s.at, end: s.end, text: '' }];
  if (i.as === 'default') return [{ at: i.at, end: i.end + /^\s*,\s*/.exec(text.slice(i.end))[0].length, text: '' }];
  const after = /^\s*,[ \t]*/.exec(text.slice(i.end))?.[0], before = /,\s*$/.exec(text.slice(s.at, i.at))?.[0];
  return s.items.length === 1 ? [{ at: s.first.end, end: text.indexOf('}', i.end) + 1, text: '' }] : after ? [{ at: i.at, end: i.end + after.length, text: '' }] : [{ at: i.at - (before?.length ?? 0), end: i.end, text: '' }];
}
const leave = (text, hit, page) => (unused(text, hit.i, hit.s, page, [hit.i.local, kebab(hit.i.local)]) ? without(text, hit.s, hit.i) : []);

// Angular: the selector it is chosen by, and the imports of the component whose template this is.
function angularDoor(pair, page, ctx, { all }) {
  const { old, next } = ctx.classFacts, f = page.f;
  const was = old.selectors[0], is = next.selectors.find((s) => !!s.attrs.length === !!was?.attrs.length && (!s.attrs.length || (s.tag ?? null) === (was.tag ?? null)));
  if (!was || !is || old.selectors.length > 1 || was.attrs.length > 1 || is.attrs.length > 1) return { why: `${pair.from} and ${pair.to} are chosen by selectors of another kind, so the element is changed by hand` };
  const door = was.attrs.length ? { attr: new RegExp(`\\[(${esc(is.attrs[0])})[\\]=~|^$*]`, 'i').exec(ctx.newText)?.[1] ?? is.attrs[0] } : { tag: is.tag };
  const beside = /\.html?$/i.test(f.file) ? f.file.replace(/\.html?$/i, '.ts') : f.file, ts = ctx.files.get(beside);
  const note = `${next.cls ?? pair.to} is brought in by a module: add it where ${old.cls ?? pair.from} is declared or imported`;
  if (!ts || !old.cls || !next.cls) return { ...door, splices: [], note };
  const text = ts.text, code = codeOnly(text), sts = statements(text), hit = sts.flatMap((s) => s.items.map((i) => ({ s, i }))).find(({ i }) => i.as === old.cls);
  const list = /\bimports\s*:\s*\[([\s\S]*?)\]/.exec(code), at = list ? list.index + list[0].indexOf('[') + 1 : -1, inList = hit && list ? new RegExp(`(?<![\\w$.])${esc(hit.i.local)}(?![\\w$])`).exec(list[1]) : null;
  if (!hit || !inList) return { ...door, splices: [], note };
  // Asked for by its class elsewhere in the file (a query of the view): what is asked of it is not read here.
  if (mentions(code, hit.i.local, [[hit.s.at, hit.s.end], [at, at + list[1].length]])) return { why: `${beside} asks for ${hit.i.local} by its class, and what it asks of it is not read here` };
  const there = { ...page, f: ts }, had = sts.flatMap((s) => s.items.map((i) => ({ s, i }))).find(({ s, i }) => leads(pair, there, ctx, s.spec, i.as));
  const itemAt = at + inList.index, itemEnd = itemAt + hit.i.local.length, listedNew = had && new RegExp(`(?<![\\w$.])${esc(had.i.local)}(?![\\w$])`).test(list[1]);
  ctx.fileKnown = !!ctx.target;
  if (had) return { ...door, splices: [[beside, [...(listedNew ? [] : [{ at: itemAt, end: itemEnd, text: all ? had.i.local : `${hit.i.local}, ${had.i.local}` }]), ...(all && !listedNew ? without(text, hit.s, hit.i) : [])]]] };
  const spec = [hit.s.spec, ...addressBeside(hit.s.spec, ctx)].find((x) => leads(pair, there, ctx, x, next.cls)), name = freeName(text, next.cls);
  if (!spec) return { why: `${hit.s.spec} is not seen to hand on ${next.cls}, so its import is written by hand` };
  if (!name) return { why: `the file has other things called ${next.cls}` };
  const item = name === next.cls ? name : `${next.cls} as ${name}`, out = [{ at: itemAt, end: itemEnd, text: all ? name : `${hit.i.local}, ${name}` }];
  if (spec === hit.s.spec) out.push({ at: hit.i.at, end: hit.i.end, text: all ? item : `${text.slice(hit.i.at, hit.i.end)}, ${item}` });
  else if (all && hit.s.items.length === 1 && !hit.s.first) out.push({ at: hit.i.at, end: hit.i.end, text: item }, { at: hit.s.specAt, end: hit.s.specAt + hit.s.spec.length, text: spec });
  else out.push({ at: hit.s.end, end: hit.s.end, text: `\nimport { ${item} } from ${hit.s.quote}${spec}${hit.s.quote}${/;$/.test(hit.s.text) ? ';' : ''}` }, ...(all ? without(text, hit.s, hit.i) : []));
  return { ...door, splices: [[beside, out]] };
}
