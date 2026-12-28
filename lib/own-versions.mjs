// A product's own version of a system component: a piece it draws for itself where the component would do (a loading
// state with its own spinner beside the system's loader). Gate [10] (reimplementation-check.mjs) reports them, and the
// Usage page counts them week by week from each product's history, both with this one rule:
//   by what it draws: a class the product puts on an element (its own, or a class the system's CSS holds that no
//     component owns) that loops the same animation a component's part loops (a spinner, a pulse, a shimmer);
//   by its name: a class of the product's own, styled by the product, whose name starts with a component's name
//     (loading-state for loader, tooltip-box for tooltip).
// A class on an element that also carries a system class (an input the system styles, with a class of the product's
// beside it), or in a product that uses the component too (its footer, a row around it), is the system's component
// dressed by the product, not a version of its own.
import { usedClasses } from './class-use.mjs';

export const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
export const stripComments = (t) => String(t ?? '').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');

// class token (or "#id") → its declarations, every rule that names it, joined.
export function collectClassDecls(css, map) {
  if (!css) return;
  for (const b of css.match(/(?<![^{}])[^{}]+\{[^{}]*\}/g) || []) {
    const i = b.indexOf('{'), selector = b.slice(0, i), decls = b.slice(i + 1, b.lastIndexOf('}'));
    for (const m of selector.matchAll(/\.([A-Za-z0-9_-]+)/g)) { const k = norm(m[1]); map.set(k, (map.get(k) || '') + ';' + decls); }
    for (const m of selector.matchAll(/#([A-Za-z][A-Za-z0-9_-]*)/g)) { const k = '#' + m[1]; map.set(k, (map.get(k) || '') + ';' + decls); }
  }
}

// What the rule needs from the system, read once: themeText (its CSS, comments out), universe (its components' names)
// and selOf(name) (each one's class or id).
export function ownSetup({ themeText = '', universe = [], selOf = () => null }) {
  const keyframes = new Map();
  const readKeyframes = (css) => { for (const m of String(css).matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*[^{}]*)\}/g)) keyframes.set(m[1], m[2].replace(/\s+/g, '')); };
  readKeyframes(themeText);
  // The looping animations a rule plays: the keyframes' body for each animation it runs forever.
  const loops = (decls) => {
    const out = [];
    for (const m of String(decls).matchAll(/animation(?:-name)?\s*:\s*([^;]+)/gi)) {
      const v = m[1];
      if (!/\binfinite\b/i.test(v) && !/animation-iteration-count\s*:\s*infinite/i.test(decls)) continue;
      for (const n of v.split(',').map((x) => x.trim().split(/\s+/)).flat()) if (keyframes.has(n)) out.push(keyframes.get(n));
    }
    return out;
  };
  const names = [...universe];
  const dsAll = new Set(names.map((n) => norm(String(selOf(n) ?? '').replace(/^[.#]/, ''))).filter(Boolean));
  // A component's own parts: classes the theme only styles inside a component (".field .field-icon").
  const dsParts = new Set();
  for (const blk of themeText.match(/(?<![^{}])[^{}]+\{/g) || []) for (const sel of blk.slice(0, -1).split(',')) {
    const toks = [...sel.matchAll(/\.([A-Za-z][A-Za-z0-9_-]*)/g)].map((m) => norm(m[1]));
    const at = toks.findIndex((t) => dsAll.has(t));
    if (at >= 0) for (const t of toks.slice(at + 1)) if (!dsAll.has(t)) dsParts.add(t);
  }
  // Each component: its own class, its parts' classes (what the theme styles inside it) and the loops they play.
  const themeDecls = new Map();
  collectClassDecls(themeText, themeDecls);
  // Every selector of the theme's rules as the classes it names, read once: a large theme read again for each component
  // took longer than all the products.
  const chains = (themeText.match(/(?<![^{}])[^{}]+\{/g) || []).flatMap((blk) => blk.slice(0, -1).split(',').map((sel) => [...sel.matchAll(/\.([A-Za-z][A-Za-z0-9_-]*)/g)].map((m) => norm(m[1]))));
  const comps = [];
  for (const name of names) {
    const own = norm(String(selOf(name) ?? '').replace(/^[.#]/, ''));
    if (!own || !themeDecls.has(own)) continue;
    const parts = new Set([own]);
    for (const toks of chains) if (toks[0] === own) for (const t of toks.slice(1)) if (!dsAll.has(t)) parts.add(t);
    // A part named after the component (loader-spinner) is its part even where the theme styles it on its own.
    for (const k of themeDecls.keys()) if (!k.startsWith('#') && k !== own && k.startsWith(own) && !dsAll.has(k)) parts.add(k);
    const plays = new Set();
    for (const t of parts) for (const b of loops(themeDecls.get(t) ?? '')) plays.add(b);
    comps.push({ name, own, parts, plays });
  }
  return { keyframes, readKeyframes, loops, dsAll, dsParts, themeDecls, comps, partOfAny: new Set(comps.flatMap((c) => [...c.parts])), selOf };
}

const stem = (w) => w.toLowerCase().replace(/(ings?|ers?|s)$/, '');
const nameWords = (n) => String(n).replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean).map(stem).filter((w) => w.length >= 3);
const OWN_RULE = /(?:^|;)\s*[a-z-]+\s*:/i;
// The rest of its name only says it is the whole thing (loading-state, tooltip-box), never a part of something else
// (overlay-title is a title).
const WHOLE = /^(state|box|wrap|wrapper|container|root|view|block|area|holder|indicator|el|element|ui|main|custom)$/;

// One product page's own versions. → Map(component → Set(its classes))
export function ownIn(raw, ctx) {
  const { readKeyframes, loops, dsAll, dsParts, themeDecls, comps, partOfAny, selOf } = ctx;
  const hits = new Map();
  if (!raw) return hits;
  const doc = stripComments(raw);
  const local = new Map();
  collectClassDecls(doc, local);
  readKeyframes(doc);
  const used = usedClasses(raw);
  const isSystem = (k) => dsAll.has(k) || partOfAny.has(k) || dsParts.has(k);
  const dressed = new Set();   // classes that sit beside a system class on an element
  for (const m of raw.matchAll(/\bclass(?:Name)?\s*=\s*\\?(["'`])([\s\S]*?)\\?\1/g)) {
    const toks = m[2].replace(/\$\{[^}]*\}/g, ' ').split(/[^A-Za-z0-9_-]+/).filter(Boolean).map(norm);
    if (toks.some(isSystem)) for (const t of toks) dressed.add(t);
  }
  for (const cls of used) {
    const k = norm(cls);
    if (isSystem(k) || dressed.has(k)) continue;   // the system's own component, one of its parts, or one it dresses
    const decls = (local.get(k) ?? '') + ';' + (themeDecls.get(k) ?? '');
    // By what it draws: the same loop a component's part plays.
    const mine = loops(decls);
    let match = mine.length ? comps.filter((c) => mine.some((b) => c.plays.has(b))) : [];
    // Several components play it (a toast's spinner and the loader's): the one its name points at, else the one built
    // of the fewest parts, the plainest that draws it.
    if (match.length > 1) {
      const byName = match.filter((c) => nameWords(c.name).some((w) => stem(cls).includes(w) || cls.toLowerCase().includes(w)));
      match = byName.length ? byName : [match.sort((a, b) => a.parts.size - b.parts.size)[0]];
    }
    // By its name: a rule of the product's own, on a class whose name starts with a component's name.
    if (!match.length && OWN_RULE.test(local.get(k) ?? '')) {
      const toks = cls.split(/[^A-Za-z0-9]+|(?<=[a-z])(?=[A-Z])/).filter(Boolean).map(stem);
      match = comps.filter((c) => { const ws = nameWords(c.name); return ws.length && ws.length <= toks.length && ws.every((w, i) => toks[i] === w) && toks.slice(ws.length).every((t) => WHOLE.test(t)); });
    }
    // A product that uses the component too is dressing it (its footer, a row around it), not drawing its own.
    match = match.filter((c) => !used.has(String(selOf(c.name) ?? '').replace(/^[.#]/, '')));
    for (const c of match.slice(0, 1)) (hits.get(c.name) ?? hits.set(c.name, new Set()).get(c.name)).add(cls);
  }
  return hits;
}
