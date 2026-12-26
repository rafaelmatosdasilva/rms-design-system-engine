// gone-around.mjs - the components people go around, ranked, across the code and the design.
//
// A component that is imported and then overridden is adopted in name only, and nothing in the adoption figure shows
// it. The engine already reads each way of going around a component on its own: the same override in several products
// (proposals.mjs codeOverrides), an instance detached in a product's screen (proposals.mjs figmaDetaches), a near-copy
// of its styles in a product (system-advice.mjs productCopies), a component a product built beside it (product-departures.mjs
// parallelComponents). Here they are joined, with one more read here (a wrapper that only changes how it looks), into
// one ranking per component: how many products go around it, by which signals, what each changed, and whether it is
// rising or falling against the earlier runs the history keeps.
//
// The ranking directs the system's attention: the component most gone around is the one whose options, slots or
// defaults the products need most. It ranks components, never product teams: a product is named only as the place a
// signal was seen, and no figure here is a figure about a team.
//
//   lookWrappers(files, components, { pkg, classes, tags, product })
//                                              → [{ component, product, name, file, line, changed: [property] }]
//   goneAround({ overrides, detaches, copies, parallels, wrappers, reach })
//                                              → [{ component, products, score, signals: { overrides, detaches, wrappers, copies, own }, changed, seen }]
//   withHistory(file, at, ranking)             → the ranking, each with trend ('rising' | 'falling' | 'steady' | 'new') and before
//   goneAroundLines(ranking)                   → the lines of the full check
//   readGoneAround(ROOT)                       → the last run's { at, ranking } | null

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { OUT_DIR } from './names.mjs';
import { ownComponents } from './product-departures.mjs';
import { isUseOf } from './import-uses.mjs';
import { isTestFile, isStoryFile } from './test-files.mjs';

export const FILE = 'gone-around.json', HISTORY = 'gone-around-history.json';
const uniq = (l) => [...new Set(l)];
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const squash = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

// What makes a rule a look, never a behaviour: the properties a wrapper may set and still be only a wrapper.
const LOOK = /^(color|background(-[a-z]+)?|border(-[a-z-]+)?|box-shadow|border-radius|padding(-[a-z]+)?|margin(-[a-z]+)?|font(-[a-z]+)?|line-height|letter-spacing|text-[a-z-]+|opacity|width|height|min-[a-z]+|max-[a-z]+|gap|outline(-[a-z]+)?|transition(-[a-z]+)?|transform|filter)$/i;
// What a wrapper with behaviour of its own does, which makes it a component of its own and not a wrapper.
const BEHAVES = /\b(useState|useEffect|useReducer|useRef|useMemo|useCallback|ref\(|reactive\(|computed\(|watch\(|onMounted|ngOnInit|@Input|@Output|EventEmitter|addEventListener|fetch\(|axios|setTimeout|setInterval|\$emit|emit\()/;

// A component a product defines whose template is one of the system's components, with only looks changed around it: a
// class or style of its own on the system's tag, or a rule in the file's own styles. Everything else is passed through.
// files: [{ file, text }]. components: the system's names. classes: { component: '.class' }. tags: { component: 'tag' }
// for a system whose tags are not the capitalised names. → one row a wrapper, the properties it changed.
// Where a file's imports have been followed (links, usage-map.mjs productFiles), the system's component it draws is
// the one its tags lead to, under whatever name the file imports it.
export function lookWrappers(files = [], components = [], { pkg = null, classes = {}, tags = {}, product = '', linksOf = (f) => f.links ?? null } = {}) {
  const out = [];
  const sys = components.map((n) => ({ name: n, tag: tags[n] ?? n.charAt(0).toUpperCase() + n.slice(1), cls: typeof classes[n] === 'string' && /^\.[\w-]+$/.test(classes[n]) ? classes[n].slice(1) : null }));
  const imports = pkg ? new RegExp(`(?:from\\s+|import\\s*\\(?\\s*|require\\(\\s*)['"]${esc(pkg)}(?:/[^'"]*)?['"]`) : null;
  for (const f of files) {
    const { file, text } = f;
    if (isTestFile(file, { text }) || isStoryFile(file, { text })) continue;
    const t = String(text ?? '');
    const links = linksOf(f);
    if (BEHAVES.test(t)) continue;
    const defined = ownComponents(file, t);
    if (defined.length !== 1) continue;
    // The one system component it draws, as its tag or its class, and nothing else of the system's.
    const local = (s) => (links ? links.uses.find((u) => isUseOf(u, s.name))?.local ?? null : s.tag);
    const byClass = (s) => !!s.cls && new RegExp(`(?<![\\w-])${esc(s.cls)}(?![\\w-])`).test(t);
    const drawn = sys.filter((s) => byClass(s) || (links ? !!local(s) : new RegExp(`<${esc(s.tag)}(?=[\\s/>])`).test(t)));
    if (drawn.length !== 1) continue;
    const s = drawn[0];
    if (!links && imports && !imports.test(t) && !byClass(s)) continue;
    const tag = local(s) ?? s.tag;
    // What it changes: the properties its own styles set on it (a <style> block, a stylesheet of the same name is not read
    // here), and an inline style or a class of its own on the tag.
    const changed = [];
    for (const m of t.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) for (const r of m[1].matchAll(/\{([^{}]*)\}/g)) for (const d of r[1].matchAll(/([a-z-]+)\s*:/gi)) if (LOOK.test(d[1])) changed.push(d[1].toLowerCase());
    const tagAt = t.match(new RegExp(`<${esc(tag)}(?=[\\s/>])[^>]*>`));
    if (tagAt) {
      for (const d of tagAt[0].matchAll(/style\s*=\s*(?:"([^"]*)"|\{\{([^}]*)\}\})/g)) for (const p of (d[1] ?? d[2] ?? '').matchAll(/([A-Za-z-]+)\s*:/g)) changed.push(p[1].replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()));
      if (/\b(?:class(?:Name)?)\s*=\s*["'{`]/.test(tagAt[0]) && !(s.cls && new RegExp(`class(?:Name)?\\s*=\\s*["'{\`]\\s*${esc(s.cls)}\\s*["'}\`]`).test(tagAt[0]))) changed.push('class');
    }
    if (!changed.length) continue;
    const c = defined[0];
    if (c.names.some((n) => squash(n) === squash(s.name))) continue;   // the product's own component of that name is a parallel, read elsewhere
    out.push({ component: s.name, product, name: c.tag ?? c.name, file, line: c.line, changed: uniq(changed) });
  }
  return out;
}

// The ranking. overrides: codeOverrides rows ({ component, property, value, product, file, line }). detaches:
// figmaDetaches rows ({ component, product, screen }). copies: productCopies rows with the product's name
// ({ product, like, file, line, cls, differ }). parallels: { product: parallelComponents rows ({ like, name, file, line }) }.
// wrappers: lookWrappers rows. reach: { component: [products that use it] }, so a component gone around by every
// product that uses it stands above one gone around by one of ten.
export function goneAround({ overrides = [], detaches = [], copies = [], parallels = {}, wrappers = [], reach = {} } = {}) {
  const by = new Map();
  const at = (c) => { if (!by.has(c)) by.set(c, { overrides: [], detaches: [], wrappers: [], copies: [], own: [] }); return by.get(c); };
  for (const o of overrides) at(o.component).overrides.push(o);
  for (const d of detaches) at(d.component).detaches.push(d);
  for (const w of wrappers) at(w.component).wrappers.push(w);
  for (const c of copies) if (c.like && c.product) at(c.like).copies.push(c);
  for (const [product, rows] of Object.entries(parallels)) for (const x of rows ?? []) at(x.like).own.push({ ...x, product });
  const out = [];
  for (const [component, s] of by) {
    const rows = [...s.overrides, ...s.detaches, ...s.wrappers, ...s.copies, ...s.own];
    const products = uniq(rows.map((r) => r.product).filter(Boolean)).sort();
    if (!products.length) continue;
    const signals = { overrides: s.overrides.length, detaches: s.detaches.length, wrappers: s.wrappers.length, copies: s.copies.length, own: s.own.length };
    // What each changed, joined: a property overridden (with how many products set it), what a copy differs in, what a
    // wrapper sets. A detach says nothing of what changed: Figma keeps no diff of it.
    const changed = new Map();
    const add = (what, product) => { if (!changed.has(what)) changed.set(what, new Set()); if (product) changed.get(what).add(product); };
    for (const o of s.overrides) add(o.property, o.product);
    for (const c of s.copies) for (const p of c.differ ?? []) add(p, c.product);
    for (const w of s.wrappers) for (const p of w.changed) add(p, w.product);
    const uses = (reach[component] ?? []).length;
    out.push({
      component, products, uses: Math.max(uses, products.length),
      // The products going around it over the products using it, then how many ways: a tie-break, never a figure shown.
      score: Math.round((products.length / Math.max(uses, products.length)) * 1000) + rows.length,
      signals,
      changed: [...changed].map(([what, ps]) => ({ what, products: ps.size })),
      seen: [
        ...s.overrides.map((o) => ({ kind: 'override', product: o.product, at: `${o.file}:${o.line}`, what: `${o.property}: ${o.value}`, ...('was' in o ? { was: o.was } : {}), ...(o.part ? { part: o.part } : {}) })),
        ...s.detaches.map((d) => ({ kind: 'detach', product: d.product, at: d.screen })),
        ...s.wrappers.map((w) => ({ kind: 'wrapper', product: w.product, at: `${w.file}:${w.line}`, what: `${w.name} sets ${w.changed.join(', ')}` })),
        ...s.copies.map((c) => ({ kind: 'copy', product: c.product, at: `${c.file}:${c.line}`, what: c.differ?.length ? `differs in ${c.differ.slice(0, 4).join(', ')}` : 'a copy' })),
        ...s.own.map((x) => ({ kind: 'own', product: x.product, at: `${x.file}:${x.line}`, what: x.name })),
      ],
    });
  }
  // What each changed, what sets it apart first: a property changed on nearly every component (align-items, background,
  // the reset a product lays over everything it styles) says nothing of this one, so it weighs by how few of the others
  // it is changed on (across), times the products that change it here.
  const across = new Map();
  for (const r of out) for (const c of r.changed) across.set(c.what, (across.get(c.what) ?? 0) + 1);
  const weight = (c) => c.products * Math.log((out.length + 1) / c.across);
  for (const r of out) r.changed = r.changed.map((c) => ({ ...c, across: across.get(c.what) })).sort((a, b) => weight(b) - weight(a) || b.products - a.products || a.what.localeCompare(b.what));
  return out.sort((a, b) => b.products.length - a.products.length || b.score - a.score || a.component.localeCompare(b.component));
}

// The ranking against the runs before it: one entry a day in the history, the score of each component; the trend reads
// the latest entry at least seven days old (else the earliest), so a run twice in a day says nothing new.
export function withHistory(file, at, ranking, { days = 7 } = {}) {
  let h = null;
  try { h = JSON.parse(readFileSync(file, 'utf8')); } catch { /* the first run */ }
  const log = (Array.isArray(h?.log) ? h.log : []).filter((e) => e.at.slice(0, 10) !== at.slice(0, 10));
  const today = Object.fromEntries(ranking.map((r) => [r.component, r.products.length]));
  const cut = new Date(new Date(at).getTime() - days * 86400000).toISOString();
  const older = log.filter((e) => e.at <= cut);
  const base = older.length ? older.at(-1) : log[0] ?? null;
  const out = ranking.map((r) => {
    const before = base ? base.products?.[r.component] ?? 0 : null;
    const trend = before == null ? 'new' : r.products.length > before ? 'rising' : r.products.length < before ? 'falling' : 'steady';
    return { ...r, trend, ...(before != null ? { before, since: base.at.slice(0, 10) } : {}) };
  });
  // A component gone around before and no longer: said once, as falling to none.
  if (base) for (const [component, n] of Object.entries(base.products ?? {})) if (n && !today[component]) out.push({ component, products: [], uses: 0, score: 0, signals: { overrides: 0, detaches: 0, wrappers: 0, copies: 0, own: 0 }, changed: [], seen: [], trend: 'falling', before: n, since: base.at.slice(0, 10) });
  log.push({ at, products: today });
  const next = { _note: 'How many products went around each component, run by run (rms-design-system-engine). Kept beside the build; never edit it.', log: log.slice(-400) };
  try { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(next) + '\n'); } catch { /* a read-only output: the ranking still stands */ }
  return out;
}

const SIGNAL_WORDS = { overrides: ['override', 'overrides'], detaches: ['detached instance', 'detached instances'], wrappers: ['wrapper that only changes its look', 'wrappers that only change its look'], copies: ['copy', 'copies'], own: ['component of their own in its place', 'components of their own in its place'] };
const signalWords = (signals) => Object.entries(signals).filter(([, n]) => n).map(([k, n]) => `${n} ${SIGNAL_WORDS[k][n === 1 ? 0 : 1]}`).join(', ');
const trendWords = (r) => r.trend === 'new' ? 'first seen' : r.trend === 'steady' ? `steady since ${r.since}` : `${r.trend}, ${r.before} on ${r.since}`;

// The lines of the full check: a head, then one line a component, most gone around first.
export function goneAroundLines(ranking = [], { max = 8 } = {}) {
  const live = ranking.filter((r) => r.products.length);
  if (!live.length) return [];
  const lines = [`${plural(live.length, 'component is', 'components are')} gone around in the products, ranked by how many go around each (a component to give what the products reach for, never a figure about a team):`];
  for (const r of live.slice(0, max)) {
    const what = r.changed.slice(0, 4).map((c) => `${c.what}${c.products > 1 ? ` (${c.products})` : ''}`).join(', ');
    lines.push(`   · ${r.component}: ${plural(r.products.length, 'product')} of ${r.uses} go${r.products.length === 1 ? 'es' : ''} around it (${signalWords(r.signals)})${r.trend ? `, ${trendWords(r)}` : ''}${what ? `: they change ${what}` : ''}`);
  }
  const gone = ranking.filter((r) => !r.products.length);
  if (gone.length) lines.push(`   · no longer gone around: ${gone.map((r) => `${r.component} (${r.before} on ${r.since})`).join(', ')}`);
  if (live.length > max) lines.push(`   · and ${live.length - max} more, in ${OUT_DIR}/${FILE}`);
  return lines;
}

export function readGoneAround(ROOT) {
  try { return JSON.parse(readFileSync(join(ROOT, OUT_DIR, FILE), 'utf8')); } catch { return null; }
}

export function writeGoneAround(ROOT, at, ranking) {
  try { mkdirSync(join(ROOT, OUT_DIR), { recursive: true }); writeFileSync(join(ROOT, OUT_DIR, FILE), JSON.stringify({ at, ranking }, null, 1) + '\n'); } catch { /* advisory */ }
}

// The ranking as the Usage page reads it: every component, and for each product each place it goes around it, with
// what it does there, the declarations of one line together.
// → [{ component, products, by: { product: [{ kind, file?, line?, screen?, what: [...], set?: [{ property, to, from?, part? }] }] } }]
// set, for a style: from is the system's own value, null where the system does not set it, absent where it cannot be said.
export function goneAroundView(ranking) {
  return (ranking ?? []).map((r) => {
    const by = {};
    for (const x of r.seen ?? []) {
      const list = (by[x.product] ??= []), code = x.kind === 'detach' ? null : /^(.*):(\d+)$/.exec(x.at ?? '');
      const at = code ? { file: code[1].split('/').pop(), line: Number(code[2]) } : x.at ? { screen: x.at } : {};
      let row = list.find((w) => w.kind === x.kind && w.file === at.file && w.line === at.line && w.screen === at.screen);
      if (!row) list.push(row = { kind: x.kind, ...at, what: [] });
      if (x.what && !row.what.includes(x.what)) {
        row.what.push(x.what);
        const d = x.kind === 'override' && /^([a-z-]+): ([\s\S]*)$/i.exec(x.what);
        if (d) (row.set ??= []).push({ property: d[1], to: d[2], ...('was' in x ? { from: x.was } : {}), ...(x.part ? { part: x.part } : {}) });
      }
    }
    for (const list of Object.values(by)) list.sort((a, b) => String(a.file).localeCompare(String(b.file)) || (a.line ?? 0) - (b.line ?? 0));
    return { component: r.component, products: r.products.length, by };
  });
}
