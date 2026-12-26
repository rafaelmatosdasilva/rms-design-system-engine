// token-layers.mjs - how a system layers its tokens, read from its own aliases.
//
// The tier check (tier-check.mjs) runs only where a team declares its tiers, and few do, so the engine never said how a
// system's tokens are layered. They say it themselves: a collection whose tokens point nowhere is a base, one whose
// tokens point at another sits on it. So each collection's layer is read from where its aliases go, as the
// construction grammar reads how components are built, and nothing is imposed: what most of a collection's tokens do is
// the rule, and a system whose tokens point at nothing has no layers and no rule.
//
//   tokenLayers(figmaTokens) → { collections: [{ name, tokens, aliasing, through, layer }], targetsOf(token), depthOf(token) }
//     figmaTokens: the vars snapshot's figmaTokens ({ collections, tokens: [{ name, collection, aliases?: { mode: name } }] })
//     through: the collection most of its aliasing tokens point at, other than its own (null: none clearly)
//     layer: 1 for a base, one more than the layer it goes through (null: a ring of collections pointing at each other)
//   knownTokens(vars)                                      → figmaTokens, each mode's value filled in from where the capture kept it
//   tokenRules(figmaTokens, { components, broken }) → [{ id, says, items: [{ where, value, fits }] }], for the construction
//     grammar to judge: an alias that goes nowhere or loops (aliasRules, every system), the layer rules here (a token points down its layers, never past one, up or across at another
//     component's, read from the library's component names), a component token that borrows another role's token in
//     any mode (roleRules, with the token of its own role that holds the same value as its item's to, when there is
//     one), and the name rules of token-grammar.mjs
//   roleOf(name) → the role a token's name gives it (text, icon, surface, border, shadow), or null
//
// Pure: nothing is read or written here.
import { nameRules } from './token-grammar.mjs';

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const SHARE = 0.8;   // the share of a collection's names that makes their first word its own (FIX_SHARE, as the grammar)

const firstWord = (n) => String(n).split(/[/.]/)[0].toLowerCase();

export function tokenLayers(figmaTokens) {
  const all = (figmaTokens?.tokens ?? []).filter((t) => t?.name && t.collection);
  const byName = new Map();
  for (const t of all) { if (!byName.has(t.name)) byName.set(t.name, []); byName.get(t.name).push(t); }
  // The tokens a token points at, in any mode. A name two collections share resolves to the first; never to itself.
  const targetsOf = (t) => [...new Set(Object.values(t.aliases ?? {}))].map((n) => (byName.get(n) ?? []).find((x) => x !== t)).filter(Boolean);
  // Where a system keeps its layers: in collections of their own (Primitives, Semantic), or inside one collection as
  // groups of names (primitives/…, semantic/…). A collection whose aliases mostly stay inside it keeps them as groups,
  // so its first words are its layers; any other is one layer.
  const inside = {}, aliasingIn = {};
  for (const t of all) { const ts = targetsOf(t); if (!ts.length) continue; aliasingIn[t.collection] = (aliasingIn[t.collection] ?? 0) + 1; if (ts.some((x) => x.collection === t.collection)) inside[t.collection] = (inside[t.collection] ?? 0) + 1; }
  // Layers are few and large (primitives, semantic, component): two to six groups of three or more names that hold
  // nearly all of it. A collection of many small groups, one per component, is one layer that names its components.
  const layered = (c) => {
    const own = all.filter((t) => t.collection === c), count = {};
    for (const t of own) count[firstWord(t.name)] = (count[firstWord(t.name)] ?? 0) + 1;
    const big = Object.values(count).filter((n) => n >= 3);
    return big.length >= 2 && big.length <= 6 && big.reduce((x, y) => x + y, 0) >= own.length * 0.9;
  };
  const grouped = new Set(Object.keys(aliasingIn).filter((c) => inside[c] >= aliasingIn[c] / 2 && layered(c)));
  const unitOf = (t) => (grouped.has(t.collection) ? `${t.collection} › ${firstWord(t.name)}` : t.collection);
  const labelOf = (u) => (u.includes(' › ') ? u.split(' › ')[1] : u);
  const tokens = all.map((t) => ({ ...t, unit: unitOf(t) }));
  const unitByName = new Map(tokens.map((t) => [t.name, t.unit]));
  const targetsWithUnit = (t) => targetsOf(t).map((x) => ({ ...x, unit: unitByName.get(x.name) ?? x.collection }));
  const info = new Map();
  for (const t of tokens) {
    if (!info.has(t.unit)) info.set(t.unit, { name: t.unit, label: labelOf(t.unit), collection: t.collection, tokens: 0, aliasing: 0, to: {} });
    const i = info.get(t.unit), ts = targetsWithUnit(t);
    i.tokens++;
    if (ts.length) i.aliasing++;
    for (const u of new Set(ts.map((x) => x.unit))) if (u !== t.unit) i.to[u] = (i.to[u] ?? 0) + 1;
  }
  for (const i of info.values()) {
    const [top, n] = Object.entries(i.to).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] ?? [];
    i.through = top && n >= i.aliasing / 2 ? top : null;
  }
  // Two that go through each other: the one whose tokens mostly hold values is the base, and its few aliases point up.
  for (const i of info.values()) {
    const o = i.through && info.get(i.through);
    if (o?.through !== i.name) continue;
    const share = (x) => x.aliasing / x.tokens;
    if (share(i) < share(o) || (share(i) === share(o) && i.name < o.name)) i.through = null;
  }
  const layerOf = (name, seen = new Set()) => {
    const i = info.get(name);
    if (!i) return null;
    if ('layer' in i) return i.layer;
    if (!i.through) { i.layer = 1; return 1; }
    if (seen.has(name)) return null;
    seen.add(name);
    const l = layerOf(i.through, seen);
    i.layer = l == null ? null : l + 1;
    return i.layer;
  };
  for (const name of info.keys()) layerOf(name);
  // How many steps a token's alias takes to reach a value, in its longest mode; Infinity when it comes back on itself.
  const depthOf = (t) => {
    let most = 0;
    for (const start of new Set(Object.values(t.aliases ?? {}))) {
      const seen = new Set([t.name]);
      let at = start, steps = 0;
      for (;;) {
        steps++;
        if (seen.has(at)) return Infinity;
        seen.add(at);
        const next = (byName.get(at) ?? [])[0];
        const on = next ? Object.values(next.aliases ?? {})[0] : null;
        if (!on) break;
        at = on;
      }
      most = Math.max(most, steps);
    }
    return most;
  };
  return { collections: [...info.values()], targetsOf: targetsWithUnit, depthOf, tokens };
}

export function tokenRules(figmaTokens, { components = [], broken = null } = {}) {
  return [...aliasRules(figmaTokens, broken), ...layerRules(figmaTokens, components), ...roleRules(figmaTokens, components), ...nameRules(figmaTokens)];
}

// The role a token's name gives it: what it colours or draws (text, icon, surface, border, shadow). "on" names what
// sits on a surface (on-surface, onPrimary), a text colour. The last role word decides (surface/border is a border);
// a name with none has no role here, and a base token (blue/500) has none.
const ROLES = {
  text: /^(text|foreground|fg|label|ink|copy)$/,
  icon: /^(icon|glyph)$/,
  surface: /^(background|bg|surface|backdrop|canvas|fill|container)$/,
  border: /^(border|stroke|outline|divider|separator)$/,
  shadow: /^shadow$/,
};
// A word that says a role only when no other role word does: elevation names a shadow (elevation/2), but a surface's
// level in surface/elevationTop, a background colour.
const WEAK = { elevation: 'shadow' };
export const KIN = { text: 'icon', icon: 'text' };
export const JOB = { text: 'a text colour', icon: 'an icon colour', surface: 'a background colour', border: 'a border colour', shadow: 'a shadow' };   // an icon in the text's colour is one colour, not one borrowed
export function roleOf(name) {
  const words = String(name).split(/[/.]/).flatMap((p) => p.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/)).filter(Boolean);
  // "on" opens a part of the name (on-surface, onPrimary, on/primary): at a word's end it says when (lockedOn).
  if (String(name).split(/[/.]/).some((p) => /^on([-_A-Z0-9]|$)/.test(p) || /^on$/i.test(p))) return 'text';
  for (let i = words.length - 1; i >= 0; i--) for (const [r, re] of Object.entries(ROLES)) if (re.test(words[i])) return r;
  for (let i = words.length - 1; i >= 0; i--) if (WEAK[words[i]]) return WEAK[words[i]];
  return null;
}

// A component's token points at a token made for its own role (button/label at text/…), never at another role's
// (button/label at surface/inverse): it looks right until that role is restyled, most often in one mode (Dark), and the
// component changes with it, unsaid. Every mode is read. Only a component's own tokens, named for the library's
// components; a target with no role (a base value) is no role's.
function roleRules(figmaTokens, components = []) {
  const all = (figmaTokens?.tokens ?? []).filter((t) => t?.name);
  const byName = new Map();
  for (const t of all) if (!byName.has(t.name)) byName.set(t.name, t);
  const squash = (w) => String(w).toLowerCase().replace(/[^a-z0-9]/g, '');
  const named = new Set((components ?? []).map(squash).filter(Boolean));
  if (!named.size) return [];
  const items = all.filter((t) => named.has(squash(firstWord(t.name))) && Object.keys(t.aliases ?? {}).length).map((t) => {
    const own = roleOf(t.name.split(/[/.]/).slice(1).join('/'));
    if (!own) return null;
    const off = [], judged = [], borrowed = [];
    for (const [mode, to] of Object.entries(t.aliases)) {
      const role = byName.has(to) ? roleOf(to) : null;
      if (!role) continue;
      judged.push(mode);
      if (role !== own && KIN[own] !== role) { off.push([mode, to, role]); borrowed.push(byName.get(to)); }
    }
    if (!judged.length) return null;
    if (!off.length) return { where: t.name, value: '', fits: true };
    const to = sameValueOfRole(t, own, borrowed, all, named, squash);
    // Said once: a token that borrows one token in every mode names no mode, and one that borrows in some names
    // each, so a row never says the same borrowing twice.
    const one = off.length === Object.keys(t.aliases).length && new Set(off.map(([, x]) => x)).size === 1;
    // What it borrows goes in the action (not a background colour), so the places that borrow alike share one action,
    // said once above them, and each says only the token it uses.
    const not = [...new Set(off.map(([, , r]) => JOB[r]))].join(' or ');
    const uses = one ? `it uses ${off[0][1]}` : off.map(([m, x]) => `in ${m} it uses ${x}`).join(', and ');
    return { where: t.name, value: `Point it at a token of its own job, not ${not}: ${uses}${to ? `, and ${to} holds the same value` : ''}.`, fits: false, ...(to ? { to } : {}) };
  }).filter(Boolean);
  return items.length ? [{ id: 'token-role', says: 'Colours keep to their job', items,
    detail: 'A text colour that points at a background colour changes, unnoticed, whenever the backgrounds are restyled, most often in dark mode only.' }] : [];
}

// The token of the borrower's own role that holds its value in every mode it has one, so pointing at it changes nothing
// on screen today. Only a sibling of what it borrows, in its collection and under its first word (color/…, semantic/…),
// so the answer is a token of the same layer: never a component's token, never one of another kind, none when what it
// borrows is itself a component's, and none when no such token exists, since a token of the right role that draws
// another colour is a decision, not a fix. Of several, the one whose name shares the most words with what it borrows
// (surface/inverse finds text/inverse), then the shortest name.
function sameValueOfRole(t, own, borrowed, all, named, squash) {
  const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
  const modes = Object.keys(t.values ?? {}).filter((m) => t.values[m] != null);
  if (!modes.length) return null;
  const wordsOf = (n) => new Set(String(n).split(/[/.]/).flatMap((p) => p.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/)).filter(Boolean));
  if (borrowed.some((b) => named.has(squash(firstWord(b.name))))) return null;
  const near = wordsOf(borrowed.map((b) => b.name).join('/')), at = new Set(borrowed.map((b) => `${b.collection}\u0000${firstWord(b.name)}`));
  const fits = all.filter((x) => x !== t && at.has(`${x.collection}\u0000${firstWord(x.name)}`) && roleOf(x.name) === own
    && (!t.kind || !x.kind || x.kind === t.kind) && modes.every((m) => x.values?.[m] != null && same(x.values[m], t.values[m])));
  const rank = (x) => [-[...wordsOf(x.name)].filter((w) => near.has(w)).length, x.name.length];
  const order = (a, b) => { const ra = rank(a), rb = rank(b); return ra[0] - rb[0] || ra[1] - rb[1] || a.name.localeCompare(b.name); };
  return fits.sort(order)[0]?.name ?? null;
}

// Figma's own tokens (figmaTokens) with the value of each mode filled in where the capture keeps it elsewhere. A token
// that points at a library, a Figma file of its own, has no value beside its alias: the value read for that mode is in
// the colours (vars.color), in the variables that change with a mode (modeVariants), or in a token that reaches its own
// value through this one (its chain in vars.aliases names it). Only one with no value in any of them leads nowhere.
export function knownTokens(vars = {}) {
  const ft = vars?.figmaTokens; if (!ft?.tokens?.some((t) => Object.values(t.values ?? {}).some((v) => v == null))) return ft ?? null;
  const flat = (x) => String(x).toLowerCase().replace(/[^a-z0-9]+/g, ''), modeKey = new Map(Object.keys(vars.color ?? {}).map((k) => [flat(k), k]));
  const through = new Map();
  for (const [m, l] of Object.entries(vars.aliases ?? {})) for (const [n, chain] of Object.entries(l ?? {})) { const v = vars.color?.[m]?.[n]; if (v != null) for (const x of [chain].flat()) if (x) (through.get(x) ?? through.set(x, new Set()).get(x)).add(v); }
  const valueIn = (t, m) => {
    if (t.kind === 'COLOR' || t.kind == null) { const v = vars.color?.[modeKey.get(flat(m))]?.[t.name]; if (v != null) return v; }
    for (const [c, d] of Object.entries(vars.modeVariants ?? {})) if (!t.collection || c === t.collection) { const k = (d.modes ?? []).find((x) => x.name === m)?.snapshotKey, v = k && d.vars?.[t.name]?.values?.[k]; if (v != null && v !== '') return v; }
    // One mode, and every token that goes through it ends at one value: that is what it holds.
    const ends = Object.keys(t.values).length === 1 ? through.get(t.name) : null;
    return ends?.size === 1 ? [...ends][0] : null;
  };
  return { ...ft, tokens: ft.tokens.map((t) => (Object.values(t.values ?? {}).some((v) => v == null) ? { ...t, values: Object.fromEntries(Object.entries(t.values).map(([m, v]) => [m, v ?? valueIn(t, m)])) } : t)) };
}

// An alias that goes nowhere, and one that comes back on itself, in any system, layered or not, in every mode. The
// layers' chain rule follows a token's first mode only, and only where there are layers, so a loop in Dark alone, or a
// target deleted from the file, went unsaid. broken: what the Figma capture recorded as pointing at a variable no longer
// in the file ([{ name, mode, target }], the vars snapshot's brokenAliases), beside the names read here.
export function aliasRules(figmaTokens, broken = null) {
  const all = (figmaTokens?.tokens ?? []).filter((t) => t?.name);
  const byName = new Map();
  for (const t of all) if (!byName.has(t.name)) byName.set(t.name, t);
  const gone = new Map();
  for (const b of [...(Array.isArray(broken) ? broken : []), ...(Array.isArray(figmaTokens?.brokenAliases) ? figmaTokens.brokenAliases : [])]) {
    if (b?.name) (gone.get(b.name) ?? gone.set(b.name, []).get(b.name)).push(`${b.mode ? `${b.mode}: ` : ''}points at ${b.target && !/^VariableID:/.test(b.target) ? b.target : 'a variable'} no longer in the file`);
  }
  const aliasing = all.filter((t) => Object.keys(t.aliases ?? {}).length || gone.has(t.name));
  for (const n of gone.keys()) if (!byName.has(n)) aliasing.push({ name: n, aliases: {} });
  if (!aliasing.length) return [];
  // In one mode: the token a name points at, then its alias in that mode (its only one when it has no such mode).
  const stepOf = (name, mode) => {
    const t = byName.get(name);
    const a = t?.aliases ?? {};
    return a[mode] ?? (Object.keys(a).length === 1 ? Object.values(a)[0] : null);
  };
  const loopIn = (t, mode) => {
    const seen = [t.name];
    let at = t.aliases[mode];
    while (at != null) {
      if (seen.includes(at)) return [...seen.slice(seen.indexOf(at)), at];
      if (!byName.has(at)) return null;
      seen.push(at);
      at = stepOf(at, mode);
    }
    return null;
  };
  // A token of a library, in a Figma file of its own: Figma still gives the value it holds, so it is there. One that is
  // gone gives none (Figma keeps the name alone, or lists the alias as broken).
  const elsewhere = (t, m, n) => { const v = t.values?.[m]; return v != null && v !== '' && String(v) !== String(n); };
  return [
    { id: 'token-alias-gone', says: 'An alias points at a token that is in the file', items: aliasing.map((t) => {
      const missing = Object.entries(t.aliases ?? {}).filter(([m, n]) => !byName.has(n) && !elsewhere(t, m, n)).map(([m, n]) => `${m}: points at ${n}, which is not in the file`);
      const off = [...missing, ...(gone.get(t.name) ?? [])];
      return { where: t.name, value: off.join(', '), fits: !off.length };
    }) },
    { id: 'token-alias-loop', says: 'An alias reaches a value in every mode, never coming back on itself', items: aliasing.map((t) => {
      const loops = [...new Set(Object.keys(t.aliases ?? {}).map((m) => { const l = loopIn(t, m); return l ? `${m}: ${l.join(' → ')}` : null; }).filter(Boolean))];
      return { where: t.name, value: loops.join(', '), fits: !loops.length };
    }) },
  ];
}

function layerRules(figmaTokens, components = []) {
  const { collections, targetsOf, depthOf, tokens } = tokenLayers(figmaTokens);
  const col = new Map(collections.map((c) => [c.name, c]));
  const label = (u) => col.get(u)?.label ?? u;
  const rules = [];
  // A system with one layer, or none, has no layer to skip.
  if (!collections.some((c) => (c.layer ?? 0) >= 2)) return rules;

  // A component token names its component first (button/bg). One that points at a token named for another component
  // points across, at that component's, and a change to one moves the other. Read only from the library's own component
  // names: a semantic token pointing at another semantic group (text/… at surface/…) is no component's.
  const squash = (w) => String(w).toLowerCase().replace(/[^a-z0-9]/g, '');
  const named = new Set((components ?? []).map(squash).filter(Boolean));
  const componentOf = (n) => (named.has(squash(firstWord(n))) ? squash(firstWord(n)) : null);
  const layerOfUnit = (u) => col.get(u)?.layer ?? null;
  // Each collection that goes through another: its tokens point at that one (or at their own), never past it, up, or
  // across at another component's.
  for (const c of collections.filter((x) => x.through && x.layer >= 2).sort((a, b) => b.layer - a.layer || a.name.localeCompare(b.name))) {
    const items = tokens.filter((t) => t.unit === c.name).map((t) => {
      const ts = targetsOf(t);
      if (!ts.length) return null;
      const off = ts.filter((x) => (componentOf(t.name) && componentOf(x.name) && componentOf(x.name) !== componentOf(t.name)) || (x.unit !== c.name && x.unit !== c.through));
      const how = (x) => {
        if (componentOf(t.name) && componentOf(x.name) && componentOf(x.name) !== componentOf(t.name)) return 'another component\'s';
        const l = layerOfUnit(x.unit);
        return l != null && l < (layerOfUnit(c.through) ?? 0) ? 'past it' : l != null && l > c.layer ? 'up' : 'elsewhere';
      };
      return { where: t.name, value: off.map((x) => `${x.name} (${label(x.unit)}, ${how(x)})`).join(', '), fits: !off.length };
    }).filter(Boolean);
    rules.push({ id: `token-layer-${slug(c.name)}`, says: `A ${c.label} token points at a ${label(c.through)} token`, items });
  }

  // A base holds values: what sits on it points down at it, and a base token that points up at one of them makes the
  // layer below move with the one above (a primitive named after a semantic token).
  for (const c of collections.filter((x) => x.layer === 1 && collections.some((y) => y.through === x.name)).sort((a, b) => a.name.localeCompare(b.name))) {
    const items = tokens.filter((t) => t.unit === c.name).map((t) => {   // a token that holds its value fits too
      const up = targetsOf(t).filter((x) => x.unit !== c.name && (layerOfUnit(x.unit) ?? 0) > 1);
      return { where: t.name, value: up.map((x) => `${x.name} (${label(x.unit)}, up)`).join(', '), fits: !up.length };
    });
    if (items.length) rules.push({ id: `token-base-${slug(c.name)}`, says: `A ${c.label} token points at no token of a layer above it`, items });
  }

  // Alias chains: no longer than most of the system's, and never back on themselves.
  const aliasing = tokens.filter((t) => targetsOf(t).length).map((t) => ({ t, d: depthOf(t) }));
  const finite = aliasing.map((x) => x.d).filter(Number.isFinite).sort((a, b) => a - b);
  if (finite.length) {
    const norm = finite[Math.min(finite.length - 1, Math.ceil(finite.length * SHARE) - 1)];
    rules.push({ id: 'token-alias-chains', says: `An alias reaches its value in ${norm} ${norm === 1 ? 'step' : 'steps'} or fewer, and never comes back on itself`,
      items: aliasing.map(({ t, d }) => ({ where: t.name, value: d === Infinity ? 'comes back on itself' : `${d} steps`, fits: Number.isFinite(d) && d <= norm })) });
  }

  // A token's name begins as its collection's names do: the first word most of a collection's tokens share.
  const first = firstWord;
  const prefix = new Map();
  for (const c of collections.filter((x) => x.name === x.collection)) {
    const own = tokens.filter((t) => t.collection === c.name), count = {};
    for (const t of own) count[first(t.name)] = (count[first(t.name)] ?? 0) + 1;
    const [w, n] = Object.entries(count).sort((a, b) => b[1] - a[1])[0] ?? [];
    if (w && own.length >= 3 && n / own.length >= SHARE) prefix.set(c.name, w);
  }
  const words = new Set(prefix.values());
  if (prefix.size >= 2 && words.size === prefix.size) {
    const owner = new Map([...prefix].map(([c, w]) => [w, c]));
    rules.push({ id: 'token-name-collection', says: 'A token\'s name begins as its collection\'s names do',
      items: tokens.filter((t) => prefix.has(t.collection)).map((t) => {
        const w = first(t.name), other = w !== prefix.get(t.collection) && owner.get(w);
        return { where: t.name, value: other ? `in ${t.collection}, named like ${other} (${w}/…)` : '', fits: !other };
      }) });
  }
  return rules;
}
