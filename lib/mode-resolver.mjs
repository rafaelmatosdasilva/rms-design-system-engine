// mode-resolver.mjs - shared, N-mode CSS variable resolution for the mode-aware gates
// (Gate [5] mode-completeness, Gate [6] exemption validity, and any future consumer).
//
// A DS is NOT necessarily light/dark, and NOT necessarily one global mode axis. Two things vary:
//   1. `ds-config.json → figma.modes` may list any number of COLOR modes (light/dark, plus
//      high-contrast, …), each with a `cssSelector` saying where that mode's overrides live.
//   2. `ds-config.json → figma.collections` (optional) may declare OTHER typed collections - a
//      sizing collection whose values change per breakpoint, a string collection that changes per
//      locale - each with ITS OWN mode set and cssSelectors, independent of the color axis.
//
// `cssSelector` values (mobile-first / base-first: the first mode is usually `root`, the rest override):
//   'root'                 → :root { }                              (base, no override layer)
//   'dark-media'           → @media (prefers-color-scheme: dark) { :root { } }
//   'high-contrast-media'  → @media (prefers-contrast: more) { :root { } }
//   'media:<condition>'    → @media <condition> { :root { } }       (e.g. 'media:(min-width: 768px)')
//   'class:<name>'         → :root.<name> { }   (the older .<name> :root { } is read too, but no browser applies it)
//   'data:<attr>=<val>'    → :root[data-<attr>="<val>"] { }   (the older [data-…] :root { } likewise)
//   'color-scheme'         → the page's own color-scheme set to dark: a theme of light-dark() values, which follow
//                            the colour scheme, not a media query or a class (Angular Material's themes are written so)
//
// The 2-mode light/dark case is a strict subset - resolution is byte-identical there. This
// module is the ONE place that hardcodes nothing about a specific DS's modes or collections.

import { rootTokens, blankComments, VAR_NAME } from './css-source.mjs';

export function loadModes(cfg) {
  const modes = (cfg?.figma?.modes && cfg.figma.modes.length)
    ? cfg.figma.modes
    // Legacy two-mode fallback (honours figma.lightMode / figma.darkMode overrides).
    : [
        { name: cfg?.figma?.lightMode ?? 'Light', snapshotKey: 'light', cssSelector: 'root' },
        { name: cfg?.figma?.darkMode  ?? 'Dark',  snapshotKey: 'dark',  cssSelector: 'dark-media' },
      ];
  // Derive snapshotKey / cssSelector exactly as parity-check.mjs does, so a config that
  // omits snapshotKey (which parity-check tolerates) doesn't silently turn the mode gates
  // into a no-op: every mode.snapshotKey would be undefined and dedupe to one empty mode.
  return modes.map(m => ({
    ...m,
    snapshotKey: (m.snapshotKey ?? m.name).toLowerCase().replace(/\s+/g, '-'),
    cssSelector: m.cssSelector ?? 'root',
  }));
}

// loadCollections(cfg) → the OTHER typed collections a DS wants mode-checked, beyond the color axis.
// Each: { name, kind: 'color'|'scalar'|'string', modes: [{ name, snapshotKey, cssSelector }] }.
// Absent (or empty) → [] - the legacy single-axis behaviour, so a DS that never declares this is
// unaffected. `kind` decides how a resolved value is compared: hex for color, literal otherwise.
export function loadCollections(cfg) {
  const cols = cfg?.figma?.collections;
  if (!Array.isArray(cols)) return [];
  return cols
    .filter(c => c && c.name && Array.isArray(c.modes) && c.modes.length)
    .map(c => ({ name: c.name, kind: c.kind || 'scalar', modes: c.modes }));
}

// The union of every mode across the color axis + declared collections, deduped by snapshotKey, so
// ONE resolver can resolve any snapshotKey the gates ask for (snapshotKeys are unique per DS).
export function allModes(cfg) {
  const seen = new Set();
  const out = [];
  for (const m of [...loadModes(cfg), ...loadCollections(cfg).flatMap(c => c.modes)]) {
    if (!m || seen.has(m.snapshotKey)) continue;
    seen.add(m.snapshotKey);
    out.push(m);
  }
  return out;
}

export function parseVarBlock(block) {
  const vars = {};
  for (const m of block.matchAll(new RegExp(String.raw`(${VAR_NAME}):\s*([^;]+);`, 'g')))
    vars[m[1].trim()] = m[2].trim();
  return vars;
}

// Base :root must come from a TOP-LEVEL :root, not the first :root in file order - an
// @media/@supports block physically preceding it would otherwise poison every base value.
export function stripAtRules(s) {
  let out = s, prev;
  do { prev = out; out = out.replace(/@[a-zA-Z-]+[^{};]*\{(?:[^{}]|\{[^{}]*\})*\}/g, ' '); } while (out !== prev);
  return out;
}

// buildResolver(rawCss, MODES, { NL, ND, NEUTRAL_MAPS, NEUTRAL_VAR_RE })
//   → { resolve(varName, modeKey) → hex|null,
//       resolveRaw(varName, modeKey) → literal|null,   // hex OR scalar ('8px') OR string ('Inter')
//       rootVars, modeBlocks }
// A var resolves in a mode via that mode's override block, falling back to :root (CSS cascade).
// Neutral primitives resolve through NEUTRAL_MAPS[modeKey] (N-mode) or the legacy NL/ND (2-mode).
//
// The CSS is read by css-source.mjs, the reader the code capture uses: every :root block (not only
// the first), each mode resolved by the real cascade (importance, specificity, source order). Pass
// the theme as text, or as [{ file, text }] sources (loadCssSources) so local @import is followed.
// rootVars = every token's declared value in the base; modeBlocks[key] = every token's declared value
// in that mode (the base where the mode does not override it, as the browser does).
export function buildResolver(rawCss, MODES, prims = {}) {
  const { NL = {}, ND = {}, NEUTRAL_MAPS = null, NEUTRAL_VAR_RE = /^--neutral-(\d+)$/ } = prims;
  const sources = Array.isArray(rawCss) ? rawCss.map((s) => ({ file: s.file ?? '', text: blankComments(s.text ?? '') })) : [{ file: '', text: blankComments(String(rawCss ?? '')) }];
  const asObject = (m) => Object.fromEntries([...m].map(([k, v]) => [k, v.value]));
  const rootVars = asObject(rootTokens(sources, { cssSelector: 'root' }));
  const modeBlocks = Object.fromEntries(MODES.map(m => [m.snapshotKey, asObject(rootTokens(sources, m))]));
  // NEUTRAL_MAPS may be an array (by mode index) or an object keyed by mode NAME (as
  // design-system-engine-map.mjs writes it) or by snapshotKey. Resolve it to snapshotKey → map so the
  // lookup below (which only knows the snapshotKey) works for every form; fall back to the
  // legacy NL/ND for the 2-mode light/dark case.
  const neutralByKey = {};
  if (Array.isArray(NEUTRAL_MAPS)) {
    MODES.forEach((m, i) => { if (NEUTRAL_MAPS[i]) neutralByKey[m.snapshotKey] = NEUTRAL_MAPS[i]; });
  } else if (NEUTRAL_MAPS) {
    for (const m of MODES) { const nm = NEUTRAL_MAPS[m.snapshotKey] ?? NEUTRAL_MAPS[m.name]; if (nm) neutralByKey[m.snapshotKey] = nm; }
  }
  const neutralFor = (key) => neutralByKey[key] || (key === 'light' ? NL : ND);

  // resolveRaw follows var() chains + the mode's override block and returns the LITERAL it lands on
  // (a hex, a '8px', an 'Inter', …). Neutral primitives short-circuit to their mapped hex.
  function resolveRaw(varName, modeKey, depth = 0) {
    if (depth > 8) return null;
    const nm = varName.match(NEUTRAL_VAR_RE);
    if (nm) return neutralFor(modeKey)[nm[1]] ?? null;
    const block = modeBlocks[modeKey];
    const raw = (block && block[varName]) ? block[varName] : rootVars[varName];
    if (!raw) return null;
    const t = raw.trim();
    const v = t.match(/^var\((--.+?)\)$/);
    if (v) return resolveRaw(v[1], modeKey, depth + 1);
    return t;
  }
  // resolve stays hex-only (unchanged semantics: lowercased hex, or null for anything else).
  function resolve(varName, modeKey) {
    const r = resolveRaw(varName, modeKey);
    return (r && /^#[0-9a-fA-F]{3,8}$/.test(r)) ? r.toLowerCase() : null;
  }
  return { resolve, resolveRaw, rootVars, modeBlocks };
}

// modeOverrides(cssText) → each block the theme CSS overrides its variables in: [{ selector, words, how }].
export function modeOverrides(cssText) {
  const css = blankComments(String(cssText ?? ''));
  const overrides = [];   // { selector, words, how }
  // A block that only switches the colour scheme (.dark-theme { color-scheme: dark }) switches a light-dark() theme.
  const hasVars = (body) => new RegExp(VAR_NAME).test(body) || /\bcolor-scheme\s*:\s*dark\b/.test(body);
  for (const m of css.matchAll(/@media\s*([^{]+)\{((?:[^{}]|\{[^{}]*\})*)\}/g)) {
    if (!hasVars(m[2])) continue;
    const cond = m[1].trim().replace(/\s+/g, ' ');
    if (/prefers-color-scheme:\s*dark/.test(cond)) overrides.push({ selector: 'dark-media', words: ['dark'], how: '@media (prefers-color-scheme: dark)' });
    else if (/prefers-contrast:\s*more/.test(cond)) overrides.push({ selector: 'high-contrast-media', words: ['high-contrast', 'contrast'], how: '@media (prefers-contrast: more)' });
  }
  for (const m of stripAtRules(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!hasVars(m[2])) continue;
    for (const sel of m[1].split(',').map((s) => s.trim())) {
      const data = sel.match(/^(?::root|html)?\[data-([\w-]+)=["']?([\w-]+)["']?\](?:\s+:root)?$/);
      const cls = sel.match(/^(?::root|html)?\.([\w-]+)(?:\s+:root)?$/);
      if (data) overrides.push({ selector: `data:${data[1]}=${data[2]}`, words: [data[2]], how: `:root[data-${data[1]}="${data[2]}"]` });
      else if (cls) overrides.push({ selector: `class:${cls[1]}`, words: cls[1].split(/[-_]+/).filter(Boolean).concat(cls[1]), how: `:root.${cls[1]}` });
    }
  }
  // Values written as light-dark(light, dark) follow the page's colour scheme: a dark mode of its own, unless a media
  // query or a selector above already gives one.
  if (/\blight-dark\(/.test(css) && !overrides.some((o) => o.words.includes('dark'))) overrides.push({ selector: 'color-scheme', words: ['dark'], how: 'light-dark() values, by the colour scheme' });
  return overrides;
}
// A theme of light-dark() values the system declares no dark mode for: its dark mode, implied, so it is measured and
// shown in dark too. → the mode | null
export function impliedSchemeMode(cssText, modes = []) {
  if (!/\blight-dark\(/.test(blankComments(String(cssText ?? '')))) return null;
  const darkDeclared = modes.some((m) => m.cssSelector && m.cssSelector !== 'root' && (/dark/i.test(m.cssSelector) || /dark/i.test(m.name ?? '') || m.cssSelector === 'color-scheme'));
  return darkDeclared ? null : { name: 'Dark', snapshotKey: 'dark', cssSelector: 'color-scheme', implied: true };
}
const norm = (s) => String(s).toLowerCase().replace(/[\s_]+/g, '-');
// The colour mode the theme CSS sets in :root itself: the one key no override block names, when exactly one is
// (a file whose Figma order puts Dark first still has Light as its CSS base). Else the first key, Figma's own base.
export function baseModeKey(cssText, modeKeys = []) {
  const words = modeOverrides(cssText).flatMap((o) => o.words.map(norm));
  const named = (k) => words.some((w) => w === norm(k) || norm(k).includes(w) || w.includes(norm(k)));
  const unnamed = modeKeys.filter((k) => !named(k));
  return unnamed.length === 1 ? unnamed[0] : modeKeys[0];
}

// What each override block sets: selector → { names, colours }, a block written in several parts read as one. `base` is
// the same for :root itself. A colour is a value written as one, or a reference to another variable with one behind it.
const COLOUR_VALUE = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(/i;
function blockVars(cssText) {
  const css = stripAtRules(blankComments(String(cssText ?? ''))), out = new Map();
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const vars = Object.entries(parseVarBlock(`${m[2]};`));
    if (!vars.length) continue;
    for (const sel of m[1].split(',').map((x) => x.trim())) {
      const data = sel.match(/^(?::root|html)?\[data-([\w-]+)=["']?([\w-]+)["']?\](?:\s+:root)?$/), cls = sel.match(/^(?::root|html)?\.([\w-]+)(?:\s+:root)?$/);
      const key = sel === ':root' || sel === 'html' ? 'root' : data ? `data:${data[1]}=${data[2]}` : cls ? `class:${cls[1]}` : null;
      if (!key) continue;
      if (!out.has(key)) out.set(key, { names: new Set(), colours: new Map(), values: new Map() });
      const b = out.get(key);
      for (const [n, v] of vars) { b.names.add(n); b.values.set(n, v); }
    }
  }
  // A theme often holds the palette every theme has and points its own names at different steps of it, so a reference
  // is read as the colour it lands on in that block (the base behind it): two themes with one palette are still two.
  const base = out.get('root')?.values;
  const colourOf = (values, v, depth = 0) => {
    if (COLOUR_VALUE.test(v)) return v.toLowerCase().replace(/\s+/g, '');
    const to = depth < 12 ? /^var\(\s*(--[\w-]+)\s*(?:,[\s\S]*)?\)$/.exec(v.trim())?.[1] : null;
    const next = to && (values.get(to) ?? base?.get(to));
    return next ? colourOf(values, next, depth + 1) : null;
  };
  for (const b of out.values()) for (const [n, v] of b.values) { const c = colourOf(b.values, v); if (c) b.colours.set(n, c); }
  return out;
}

// themeBlocks(cssText) → the class and data-attribute blocks that are themes by what they do: each sets most of the
// colours the others set (or the base sets), never by its name. A layout class that sets three spacing variables is
// none, and neither are two variants of one component that share a colour or two. A block that says again what the base
// says is the base under a name of its own (`isBase`). → { themes: [{ selector, name, isBase }], baseHasThem }
const THEME_COLOURS = 4;   // fewer colours in common is a component's variants, not a theme
export function themeBlocks(cssText) {
  const vars = blockVars(cssText), root = vars.get('root')?.colours ?? new Map();
  const blocks = [...vars].filter(([k]) => k !== 'root').map(([selector, b]) => ({ selector, names: b.names, colours: b.colours }));
  const shares = (a, b) => [...a.keys()].filter((n) => b.has(n)).length;
  const most = Math.max(0, ...blocks.map((b) => Math.max(shares(b.colours, root), ...blocks.filter((o) => o !== b).map((o) => shares(b.colours, o.colours)))));
  const need = Math.max(THEME_COLOURS, most / 2);
  const kept = blocks.filter((b) => shares(b.colours, root) >= need || blocks.some((o) => o !== b && shares(b.colours, o.colours) >= need));
  const label = (sel) => (sel.startsWith('class:') ? sel.slice(6) : sel.slice(sel.indexOf('=') + 1));
  // Two blocks with the same value for every colour they share are one theme said twice: a component always drawn in it
  // (a banner that is dark on every page) sets its own variables beside the theme's, so the one that sets less is the theme.
  const same = (a, b) => shares(a.colours, b.colours) >= need && [...a.colours].every(([n, v]) => !b.colours.has(n) || b.colours.get(n) === v);
  for (let i = kept.length - 1; i >= 0; i--) if (kept.some((o, k) => k !== i && same(kept[i], o) && (o.names.size < kept[i].names.size || (o.names.size === kept[i].names.size && k < i)))) kept.splice(i, 1);
  const parts = kept.map((b) => label(b.selector).split(/[-_]+/).filter(Boolean));
  // What every theme's name starts or ends with is the system's prefix, not the theme's name (acme--white, acme--night).
  let from = 0, to = 0;
  if (parts.length > 1) {
    const short = Math.min(...parts.map((p) => p.length));
    while (from < short - 1 && parts.every((p) => p[from] === parts[0][from])) from++;
    while (to < short - 1 - from && parts.every((p) => p[p.length - 1 - to] === parts[0][parts[0].length - 1 - to])) to++;
  }
  const themes = kept.map((b, i) => ({ selector: b.selector, name: parts[i].slice(from, parts[i].length - to).join('-'), isBase: shares(b.colours, root) >= need && [...b.colours].every(([n, v]) => !root.has(n) || root.get(n) === v) }));
  return { themes, baseHasThem: kept.some((b) => shares(b.colours, root) >= need) };
}
// A mode's name and a selector's word that are the same thing said short: Gray 10 and g10.
const shortOf = (key) => { const m = /^([a-z])[a-z]*-?(\d+)$/.exec(key); return m ? m[1] + m[2] : null; };

// detectModes(cssText, modeKeys) → the colour modes for a new ds-config.json (--init), read from where the
// theme CSS really puts each mode's overrides, instead of assuming a prefers-color-scheme media query.
// `modeKeys` are the Figma snapshot's colour modes (["light", "dark"]; the first is the base). Returns
// { modes: [{ name, snapshotKey, cssSelector }], found: [{ key, selector, how }], unsure: [key] }: a mode
// with no override block of its own falls back to the old default and is listed in `unsure`, so the setup
// says which one to check. With no snapshot yet the keys are only a guess (`guessed`), so the themes the CSS holds are
// taken as they are, each under its own name, when it holds any that light and dark do not say.
export function detectModes(cssText, modeKeys = ['light', 'dark'], { guessed = false } = {}) {
  const overrides = modeOverrides(cssText);
  const { themes, baseHasThem } = themeBlocks(cssText);
  const title = (k) => String(k).replace(/(^|[-_\s])(\w)/g, (_, p, c) => (p ? ' ' : '') + c.toUpperCase());
  const found = [], unsure = [];
  if (guessed) {
    const own = themes.filter((t) => !t.isBase), base = themes.find((t) => t.isBase);
    const said = modeKeys.map(norm), plain = own.length === 1 && baseHasThem && norm(own[0].name).split('-').some((w) => said.includes(w));
    if (own.length && !plain) {
      // The colours are the base's own too: the base is the first mode, by its own name when a block gives it one.
      const first = baseHasThem ? [{ name: title(base?.name ?? modeKeys[0]), snapshotKey: norm(base?.name ?? modeKeys[0]), cssSelector: 'root' }] : [];
      // A dark set by a media query is one more, unless a block of that name already is.
      const media = overrides.filter((o) => /-media$/.test(o.selector) && !own.some((t) => norm(t.name).split('-').includes(o.words[0])));
      const rest = [...own, ...media.map((o) => ({ selector: o.selector, name: o.words[0] }))];
      for (const t of rest) found.push({ key: norm(t.name), selector: t.selector, how: overrides.find((o) => o.selector === t.selector)?.how ?? t.selector });
      return { modes: [...first, ...rest.map((t) => ({ name: title(t.name), snapshotKey: norm(t.name), cssSelector: t.selector }))], found, unsure };
    }
  }
  const used = new Set();
  // A block that shares no variable with the base or with another block overrides nothing, whatever it is called.
  const vars = blockVars(cssText);
  const overriding = (o) => !vars.has(o.selector) || [...vars].some(([k, b]) => k !== o.selector && [...vars.get(o.selector).names].some((n) => b.names.has(n)));
  const isTheme = (o) => themes.some((t) => t.selector === o.selector);
  // A word every mode's name has ("White theme", "Night theme") names none of them, so a mode is looked for without it.
  const split = modeKeys.map((k) => norm(k).split('-').filter(Boolean));
  const shared = split.length > 1 ? new Set(split[0].filter((w) => !/^\d+$/.test(w) && split.every((p) => p.includes(w)))) : new Set();
  const asked = split.map((p, i) => p.filter((w) => !shared.has(w)).join('-') || norm(modeKeys[i]));
  // With themes in the CSS, a mode is one of them before it is any other block that happens to share its word.
  const inOrder = [...overrides.filter(isTheme), ...overrides.filter((o) => !isTheme(o))];
  const modes = modeKeys.map((key, i) => {
    const snapshotKey = norm(key), want = asked[i], short = shortOf(want);
    // The first mode is the base, unless the base holds none of the themes' colours and a theme is named for it.
    const named = (list) => list.find((o) => !used.has(o.selector) && (overriding(o) || new Set(o.words).size === 1) && o.words.some((w) => norm(w) === want || norm(w) === snapshotKey || (short && norm(w) === short)));
    if (i === 0) {
      const own = themes.length > 1 && !baseHasThem ? named(overrides.filter(isTheme)) : null;
      if (!own) return { name: title(key), snapshotKey, cssSelector: 'root' };
      used.add(own.selector); found.push({ key, selector: own.selector, how: own.how });
      return { name: title(key), snapshotKey, cssSelector: own.selector };
    }
    let hit = named(inOrder);
    if (!hit) hit = inOrder.find((o) => !used.has(o.selector) && overriding(o) && o.words.some((w) => norm(w).length > 2 && (want.includes(norm(w)) || norm(w).includes(want))));
    if (!hit && modeKeys.length === 2) { const left = overrides.filter((o) => !used.has(o.selector) && overriding(o)); if (left.length === 1) hit = left[0]; }
    if (hit) { used.add(hit.selector); found.push({ key, selector: hit.selector, how: hit.how }); return { name: title(key), snapshotKey, cssSelector: hit.selector }; }
    unsure.push(key);
    return { name: title(key), snapshotKey, cssSelector: snapshotKey === 'dark' ? 'dark-media' : `class:${snapshotKey}` };
  });
  return { modes, found, unsure };
}

// How a browser puts a mode on: the media features to emulate, and a script that sets (and one that takes off) the class
// or data attribute the mode's cssSelector names. { unsupported: why } for a switch no browser can be told to make.
export function modeSwitchFor(mode) {
  const sel = mode.cssSelector ?? 'root';
  const base = [{ name: 'prefers-color-scheme', value: 'light' }, { name: 'prefers-contrast', value: 'no-preference' }];
  if (sel === 'root') return { media: base };
  if (sel === 'dark-media') return { media: [{ name: 'prefers-color-scheme', value: 'dark' }, base[1]] };
  // light-dark() follows the colour scheme the page uses: set to dark on the root (an inline style, taken off after),
  // and the preferred scheme emulated too, for a theme that says color-scheme: light dark.
  if (sel === 'color-scheme') return { media: [{ name: 'prefers-color-scheme', value: 'dark' }, base[1]], apply: `document.documentElement.style.setProperty('color-scheme', 'dark')`, undo: `document.documentElement.style.removeProperty('color-scheme')` };
  if (sel === 'high-contrast-media') return { media: [base[0], { name: 'prefers-contrast', value: 'more' }] };
  if (sel.startsWith('class:')) {
    const c = JSON.stringify(sel.slice(6));
    return { media: base, apply: `document.documentElement.classList.add(${c})`, undo: `document.documentElement.classList.remove(${c})` };
  }
  if (sel.startsWith('data:')) {
    const [attr, val = ''] = sel.slice(5).split('=');
    const a = JSON.stringify(attr.startsWith('data-') ? attr : `data-${attr}`);
    return { media: base, apply: `document.documentElement.setAttribute(${a}, ${JSON.stringify(val)})`, undo: `document.documentElement.removeAttribute(${a})` };
  }
  if (sel.startsWith('media:')) {
    const cond = sel.slice(6);
    const feats = [...cond.matchAll(/\(\s*(prefers-color-scheme|prefers-contrast|prefers-reduced-motion|forced-colors)\s*:\s*([\w-]+)\s*\)/g)].map((m) => ({ name: m[1], value: m[2] }));
    const width = cond.match(/\(\s*min-width\s*:\s*(\d+)px\s*\)/)?.[1] ?? cond.match(/\(\s*max-width\s*:\s*(\d+)px\s*\)/)?.[1];
    const rest = cond.replace(/\(\s*(prefers-color-scheme|prefers-contrast|prefers-reduced-motion|forced-colors|min-width|max-width)\s*:[^)]*\)/g, '').replace(/\band\b|\s/g, '');
    if (rest) return { unsupported: `cannot emulate media condition ${cond}` };
    return { media: feats.length ? feats : base, viewport: width ? +width : null };
  }
  return { unsupported: `unknown mode switch ${sel}` };
}

// Two colour modes on at once (dark with high contrast), where each switches something the other does not: two media
// features of different names, two data attributes of different names, a media mode with a class or a data mode, and
// each colour mode with each mode of another colour collection. Two classes are left apart: nothing says whether they
// are one axis (light, dark) or two. → [{ name: 'Dark + High contrast', parts: [modeA, modeB] }]
const BASE_MEDIA = { 'prefers-color-scheme': 'light', 'prefers-contrast': 'no-preference' };
function axesOf(mode) {
  const sel = mode.cssSelector ?? 'root';
  if (sel.startsWith('class:')) return { kind: 'class', keys: [sel] };
  if (sel.startsWith('data:')) return { kind: 'data', keys: ['data:' + sel.slice(5).split('=')[0].replace(/^data-/, '')] };
  const sw = modeSwitchFor(mode);
  if (sw.unsupported || sw.viewport) return null;
  const keys = (sw.media ?? []).filter((f) => BASE_MEDIA[f.name] !== f.value).map((f) => f.name);
  return keys.length ? { kind: 'media', keys } : null;
}
export function combinedModes(modes, collections = []) {
  const out = [], seen = new Set();
  const add = (a, b) => {
    const x = axesOf(a), y = axesOf(b);
    if (!x || !y || (x.kind === 'class' && y.kind === 'class') || x.keys.some((k) => y.keys.includes(k))) return;
    const key = [a.snapshotKey ?? a.name, b.snapshotKey ?? b.name].sort().join('|');
    if (seen.has(key)) return;
    seen.add(key); out.push({ name: `${a.name} + ${b.name}`, parts: [a, b] });
  };
  modes.forEach((a, i) => modes.slice(i + 1).forEach((b) => add(a, b)));
  for (const c of collections) for (const a of modes) for (const b of c.modes ?? []) add(a, b);
  return out;
}
// One switch from several: the media features each sets, and each one's script, undone in reverse.
export function mergeSwitches(sws) {
  if (sws.some((s) => s.unsupported)) return { unsupported: sws.find((s) => s.unsupported).unsupported };
  const media = { ...BASE_MEDIA };
  for (const s of sws) for (const f of s.media ?? []) if (BASE_MEDIA[f.name] !== f.value || !(f.name in media)) media[f.name] = f.value;
  const apply = sws.map((s) => s.apply).filter(Boolean), undo = sws.map((s) => s.undo).filter(Boolean).reverse();
  return { media: Object.entries(media).map(([name, value]) => ({ name, value })), ...(apply.length ? { apply: apply.join('; ') } : {}), ...(undo.length ? { undo: undo.join('; ') } : {}) };
}

// The breakpoints Figma sets: its breakpoint collection (vars.breakpoints, { mode: { token: value } }), else a multi-mode
// collection whose modes each give the viewport a width (a Sizing collection with Desktop and Phone, read into
// modeVariants), as the same shape. Empty when the file sets no breakpoint.
export function breakpointModes(vars = {}) {
  if (Object.keys(vars.breakpoints ?? {}).length) return vars.breakpoints;
  for (const section of Object.values(vars.modeVariants ?? {})) {
    const v = section?.vars ?? {};
    if (!(section?.modes?.length > 1) || !(v['viewport/min-width'] || v['viewport/width'])) continue;
    return Object.fromEntries(section.modes.map((m) => [m.snapshotKey, Object.fromEntries(Object.entries(v).map(([t, d]) => [t, d?.values?.[m.snapshotKey]]).filter(([, x]) => x != null))]));
  }
  return {};
}
