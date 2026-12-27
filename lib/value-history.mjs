// value-history.mjs - what a token, a theme, a difference and a request were at the last build of the control center, and
// what each is now, for Activity: a value with what it was before and what it is after.
//
// A commit says that the tokens changed; nobody reads the value in it. This keeps, beside the build's other output, the
// values as the last build read them (Figma's tokens, the code's own, each theme's), the differences from Figma still open
// and the requests built, and a log of what moved since, an entry a source and a build that moved something.
//
//   figmaTokens(vars, { skip })             → { name: { mode: value } } of the Figma variables snapshot ('' = in every mode)
//   codeTokens(modes, declsOf)              → the same for the code's variables, each followed to the value it comes to
//   themeTokens(brands, { tree, sources })  → { theme: { name, css, tokens, brand, file } } of figma-brands.mjs brandList;
//                                             brand: the one it belongs to (brand-tree.mjs), file: its stylesheet
//   themeMoves(was, is, e, { base, renamed })       → the entries of the themes added, removed, renamed, moved to another brand or changed;
//                                             base: [the system's own values then, and now], what a theme drew a token it did not set with.
//                                             renamed: { key: the key it had }, where it is known
//   brandMoves(was, is, e)                  → the same for the brands that are no theme themselves ({ key: { name, themes } })
//   compareTokens(was, is)                  → [{ name, change: added | removed | changed, mode?, from?, to? }]
//   fixedSince(was, is)                     → [{ component, plain }]: the differences gone since the last full audit
//   withValueHistory(file, at, now)         → the log, newest last
//     now: { figma: { at, tokens }, code: { tokens }, themes, differences: { at, engine, notChecked, open }, requests, brands, made, open: { task: day } }
//     entries: { at, source: 'figma' | 'code' | 'themes' | 'audit' | 'requests', kind: 'tokens' | 'theme' | 'brand' | 'fixed' | 'found' | 'asked' | 'built', name?, change?, total?, items? }
//
// A theme or a brand says what happened to it whole in change: added | removed | renamed (from) | moved (from, to: brands).
// made: the themes the theme editor keeps as files ({ id: { name, base, log } }): one whose file is gone leaves its own log.
//
// The first build records and says nothing. A side that could not be read this time is neither compared nor forgotten, so
// a snapshot missing for a day never reads as every token removed and then added. Nobody is named: a build finds the
// change, it does not make it, and the commit beside it says who did. The log keeps a year.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { sameValue } from './css-values.mjs';

const KEEP = 366;
const ITEMS = 200;   // the values one entry keeps; total says how many there were
const plain = (v) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
const same = (a, b) => a === b || String(a).trim().toLowerCase() === String(b).trim().toLowerCase() || sameValue(String(a), String(b));

export function figmaTokens(vars, { skip = () => false } = {}) {
  const out = {};
  const put = (name, mode, v) => { if (plain(v) && !skip(name)) (out[name] ??= {})[mode] = String(v); };
  for (const [mode, map] of Object.entries(vars?.color ?? {})) for (const [n, v] of Object.entries(map ?? {})) put(n, mode, v);
  for (const group of ['sizing', 'strings', 'booleans', 'animation']) for (const [n, v] of Object.entries(vars?.[group] ?? {})) {
    if (plain(v)) put(n, '', v);
    else if (v && typeof v === 'object') for (const [mode, x] of Object.entries(v)) put(n, mode, x);
  }
  for (const [n, style] of Object.entries(vars?.typography ?? {})) for (const [part, v] of Object.entries(style && typeof style === 'object' ? style : {})) put(`${n} ${part === 'lh' ? 'line height' : part}`, '', v);
  return out;
}

// modes: their names, none for a system with one. declsOf(mode) → { '--name': value } as that mode reads them.
export function codeTokens(modes = [], declsOf = () => ({})) {
  const out = {};
  for (const mode of modes.length ? modes : ['']) {
    const d = declsOf(mode) ?? {};
    for (const n of Object.keys(d)) {
      let v = d[n], hops = 0, m;
      while (hops++ < 12 && (m = /^var\((--[\w-]+)\)$/.exec(String(v).trim())) && d[m[1]] != null) v = d[m[1]];
      if (plain(v)) (out[n] ??= {})[mode] = String(v).trim();
    }
  }
  return out;
}

export function themeTokens(brands = [], { tree = null, sources = {} } = {}) {
  const brandOf = (k) => { const g = (tree?.brands ?? []).find((x) => (x.pick && x.key === k) || x.themes.some((t) => t.key === k)); return g ? { key: g.key, name: g.name, ...(g.from === 'suggested' ? { guess: true } : {}) } : null; };
  return Object.fromEntries(brands.map((b) => [b.key, { name: b.name, css: !!b.css, ...(tree ? { brand: brandOf(b.key) } : {}), ...(sources[b.key] ? { file: sources[b.key] } : {}), ...(b.parent ? { parent: b.parent } : {}),
    tokens: Object.fromEntries(Object.entries(b.ownOverrides ?? {}).map(([n, by]) => [n, Object.fromEntries(Object.entries(by ?? {}).map(([m, v]) => [m, v && typeof v === 'object' ? v.alias : v]).filter(([, v]) => plain(v)).map(([m, v]) => [m, String(v)]))])) }]));
}

// One gone and one come that hold the very same things are one, renamed: each pair once, none that holds nothing.
function renamedIn(was, is, holds, alike) {
  const gone = Object.keys(was).filter((k) => !is[k]), out = new Map();
  for (const k of Object.keys(is).filter((x) => !was[x])) { const at = gone.findIndex((g) => holds(was[g]) && alike(was[g], is[k])); if (at >= 0) out.set(k, gone.splice(at, 1)[0]); }
  return out;
}
// What a theme says beside what the system says: a token only one side sets has, on the other, the value the theme drew it
// with, the system's own (base: { name: { mode: value } }). One the system's values do not hold is left as it is.
const overSystem = (tokens, other, base) => {
  const out = { ...tokens };
  for (const [n, by] of Object.entries(other)) if (!out[n] && base?.[n]) {
    const of = Object.entries(base[n]), at = (m) => (of.find(([k]) => k.toLowerCase() === m.toLowerCase()) ?? of.find(([k]) => k === '') ?? [])[1], v = Object.keys(by).map((m) => [m, at(m)]);
    if (v.every(([, x]) => x != null)) out[n] = Object.fromEntries(v);
  }
  return out;
};
// The system's own values with those of the themes this one extends over them: what it draws a token it does not set with.
const under = (themes, k, system = {}) => { const out = [], seen = new Set([k]); for (let p = themes[k]?.parent; p && themes[p] && !seen.has(p); p = themes[p].parent) { seen.add(p); out.unshift(themes[p].tokens); } return Object.assign({}, system, ...out); };
export function themeMoves(was = {}, is = {}, e = {}, { base = [], renamed = {} } = {}) {
  const out = [], count = (t) => Object.keys(t.tokens).length, moved = (a, b, before, after) => compareTokens(overSystem(a, b, before), overSystem(b, a, after));
  const from = renamedIn(was, is, (t) => count(t) > 0, (a, b) => count(a) === count(b) && !compareTokens(a.tokens, b.tokens).length);
  for (const [k, old] of Object.entries(renamed)) if (is[k] && was[old] && !was[k] && !is[old]) from.set(k, old);
  const left = new Set(from.values()), apart = (t, k) => (t.brand && t.brand.key !== k ? t.brand.key : null);   // the brand it is a theme of: one that is a brand itself is of none
  for (const k of [...new Set([...Object.keys(was), ...Object.keys(is)])].sort()) {
    if (left.has(k)) continue;
    const a = was[k] ?? was[from.get(k)], b = is[k], t = b ?? a, x = { ...e, source: 'themes', kind: 'theme', key: k, name: t.name, ...(t.brand ? { brand: { key: t.brand.key, name: t.brand.name } } : {}) };
    if (!a || !b) { out.push({ ...x, change: a ? 'removed' : 'added', ...(b ? keptOf(moved({}, b.tokens, under(is, k, base[0])), ITEMS) : {}), total: count(t), ...(!b && a.file ? { file: a.file } : {}) }); continue; }
    if (a.name !== b.name) out.push({ ...x, change: 'renamed', from: a.name });
    // A brand is only compared with one a build has said before, and never with a guess. One whose brand was only given another name has not moved.
    if ('brand' in a && 'brand' in b && apart(a, from.get(k) ?? k) !== apart(b, k) && !a.brand?.guess && !b.brand?.guess && !(a.brand && b.brand && from.get(b.brand.key) === a.brand.key)) out.push({ ...x, change: 'moved', ...(apart(a, from.get(k) ?? k) ? { from: a.brand.name } : {}), ...(apart(b, k) ? { to: b.brand.name } : {}) });
    const items = moved(a.tokens, b.tokens, under(was, from.get(k) ?? k, base[0]), under(is, k, base[1])); if (items.length) out.push({ ...x, ...keptOf(items, ITEMS) });
  }
  return out;
}
export function brandMoves(was = {}, is = {}, e = {}) {
  const same = (a, b) => a.themes.join() === b.themes.join(), from = renamedIn(was, is, (b) => b.themes.length > 0, same), left = new Set(from.values()), out = [];
  for (const k of [...new Set([...Object.keys(was), ...Object.keys(is)])].sort()) {
    if (left.has(k)) continue;
    const a = was[k] ?? was[from.get(k)], b = is[k], x = { ...e, source: 'themes', kind: 'brand', key: k, name: (b ?? a).name, brand: { key: k, name: (b ?? a).name } };
    if (!a || !b) out.push({ ...x, change: a ? 'removed' : 'added' }); else if (a.name !== b.name) out.push({ ...x, change: 'renamed', from: a.name });
  }
  return out;
}

export function compareTokens(was = {}, is = {}) {
  const out = [];
  // Only the modes both sides have: a mode added or renamed is no change of every token's value.
  const modesOf = (x) => new Set(Object.values(x).flatMap((by) => Object.keys(by)));
  const a = modesOf(was), b = modesOf(is);
  for (const name of [...new Set([...Object.keys(was), ...Object.keys(is)])].sort()) {
    const x = was[name], y = is[name];
    const one = (by) => { const v = [...new Set(Object.values(by))]; return v.length === 1 ? v[0] : null; };
    if (!x) { const v = one(y); out.push({ name, change: 'added', ...(v != null ? { to: v } : {}) }); continue; }
    if (!y) { const v = one(x); out.push({ name, change: 'removed', ...(v != null ? { from: v } : {}) }); continue; }
    const moved = Object.keys(y).filter((m) => a.has(m) && b.has(m) && x[m] != null && !same(x[m], y[m]));
    if (!moved.length) continue;
    // The same move in every mode the system has is one change, said without a mode.
    if ((!moved[0] || moved.length === [...b].filter(Boolean).length) && new Set(moved.map((m) => `${x[m]}\n${y[m]}`)).size === 1) { out.push({ name, change: 'changed', from: x[moved[0]], to: y[moved[0]] }); continue; }
    for (const m of moved) out.push({ name, change: 'changed', ...(m ? { mode: m } : {}), from: x[m], to: y[m] });
  }
  return out;
}

// A difference whose numbers or colours moved is still the same difference.
const keyOf = (d) => [d.component ?? '', d.check ?? '', String(d.what ?? '').replace(/#[0-9a-f]{3,8}\b/gi, '#').replace(/\d+(\.\d+)?/g, '0')].join('\n');
// Gone is fixed only where it could still have been found: another audit, by the same engine, that left out no check the
// last one ran. A difference the team decided to keep is not open any more and was not fixed either.
export function fixedSince(was, is) {
  if (!was || !is || !was.at || !is.at || was.at === is.at || (was.engine ?? null) !== (is.engine ?? null)) return [];
  if ((is.notChecked ?? []).some((c) => !(was.notChecked ?? []).includes(c))) return [];
  const still = new Set([...(is.open ?? []), ...(is.kept ?? [])].map(keyOf));
  return (was.open ?? []).filter((d) => !still.has(keyOf(d))).map((d) => ({ component: d.component ?? null, plain: d.plain ?? d.what }));
}

// What an entry keeps of a long list: its first values, how many there were, and the name of every token, so each can be
// found by its name whichever values were kept.
export const keptOf = (items, most) => ({ total: items.length, items: items.slice(0, most), ...(items.length > most ? { names: [...new Set(items.map((x) => x.name))] } : {}) });

export function withValueHistory(file, at, now = {}) {
  let h = null;
  try { h = JSON.parse(readFileSync(file, 'utf8')); } catch { /* the first build */ }
  const log = Array.isArray(h?.log) ? h.log : [], last = h?.last ?? null;
  const has = (x) => x && Object.keys(x).length > 0;
  const next = { ...(last ?? {}) };
  const say = (e, items) => { if (items.length) log.push({ ...e, ...keptOf(items, ITEMS) }); };
  if (has(now.figma?.tokens)) {
    // Dated by the read that brought it in, when that read is newer than the last one compared.
    if (has(last?.figma?.tokens)) say({ at: now.figma.at && String(now.figma.at) > String(last.figma.at ?? '') ? now.figma.at : at, source: 'figma', kind: 'tokens' }, compareTokens(last.figma.tokens, now.figma.tokens));
    next.figma = { at: now.figma.at ?? null, tokens: now.figma.tokens };
  }
  if (has(now.code?.tokens)) {
    if (has(last?.code?.tokens)) say({ at, source: 'code', kind: 'tokens' }, compareTokens(last.code.tokens, now.code.tokens));
    next.code = { tokens: now.code.tokens };
  }
  if (has(now.themes)) {
    if (has(last?.themes)) log.push(...themeMoves(last.themes, now.themes, { at }, { base: [{ ...last?.figma?.tokens, ...last?.code?.tokens }, { ...now.figma?.tokens, ...now.code?.tokens }] }));
    next.themes = now.themes;
  }
  // A brand that only stopped, or began, being a theme of its own is not a brand made or gone.
  if (now.brands) {
    if (last?.brands) log.push(...brandMoves(last.brands, now.brands, { at }).filter((e) => !(e.change === 'added' ? last.themes : now.themes)?.[e.key]));
    next.brands = now.brands;
  }
  if (now.made) {
    if (last?.made) for (const [id, t] of Object.entries(last.made)) if (!now.made[id]) log.push(...[...(t.log ?? []), { at, change: 'removed' }].map((e) => ({ ...e, source: 'themes', kind: 'theme', made: id, name: t.name, base: t.base ?? '' })));
    next.made = now.made;
  }
  if (now.differences?.at) {
    const byComp = new Map();
    for (const d of fixedSince(last?.differences, now.differences)) (byComp.get(d.component) ?? byComp.set(d.component, []).get(d.component)).push(d.plain);
    for (const [component, l] of byComp) log.push({ at: now.differences.at, source: 'audit', kind: 'fixed', name: component, total: l.length, items: l.slice(0, ITEMS) });
    next.differences = now.differences;
  }
  if (now.requests) {
    if (last?.requests) for (const r of now.requests) {
      const was = last.requests.find((y) => y.key === r.key);
      if (!was && !r.built) log.push({ at, source: 'requests', kind: 'asked', name: r.need });
      else if (was && r.built && !was.built) log.push({ at, source: 'requests', kind: 'built', name: r.need });
    }
    next.requests = now.requests;
  }
  // The tasks open, each with the day it was first found: those not seen before, an entry a day. The first build says all
  // of them, as their days are already known. One found again after it was closed is found again.
  if (now.open) {
    const byDay = new Map();
    for (const [key, on] of Object.entries(now.open)) if (!(key in (last?.open ?? {}))) { const d = String(on).slice(0, 10); (byDay.get(d) ?? byDay.set(d, []).get(d)).push([key, on]); }
    for (const [, l] of [...byDay].sort(([a], [b]) => a.localeCompare(b))) {
      const by = {}; for (const [key] of l) { const c = key.split('\0')[0]; by[c] = (by[c] ?? 0) + 1; }
      log.push({ at: l[0][1], source: 'audit', kind: 'found', total: l.length, items: Object.entries(by).map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n) });
    }
    next.open = now.open;
  }
  log.sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const kept = { _note: 'The values the last build of the control center read, and what moved from one build to the next (rms-design-system-engine). Kept beside the build; never edit it.', last: next, log: log.slice(-KEEP) };
  try { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(kept) + '\n'); } catch { /* a read-only output: the page still shows the log */ }
  return kept.log;
}
