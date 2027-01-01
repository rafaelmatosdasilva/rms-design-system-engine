// token-exports.mjs - the same tokens, in the shape a team's own pipeline reads.
//
// The engine writes its tokens once, as a W3C DTCG dictionary (contract-gen.mjs): groups nested by dot-path, each
// leaf a $type and a $value, every other mode under $extensions. A team whose pipeline is built on Style Dictionary
// or Tokens Studio reads neither directly and converts it by hand, which goes stale on the first change.
//
// Every format is written from that one dictionary and nothing else, so there is one model and several views of it:
//
//   fromVariables(allVars)   → the dictionary itself, from the control center's list of Figma's variables (every
//                              collection, every mode, each alias as a reference): what its Export menu saves
//   exportFiles(allVars)     → what the control center's Export menu saves: every format, as text, from that dictionary
//   styleDictionary(tokens)  → its own nested JSON: `value`, `type`, `comment` - the same tree without the $
//   tokensStudio(tokens)     → a set per collection, a set per other mode holding what differs in it, and a theme
//                              per mode choosing them (Tokens Studio's own way of keeping modes)
//   wordpressTheme(tokens)   → a WordPress theme.json: colours, font sizes, font families, spacing, radii and
//                              shadows in its presets, everything else under settings.custom
//   wordpressFiles(tokens)   → that theme.json and a style variation per other mode (styles/<mode>.json)
//   mergeTheme(theirs, ours) → a theme's own theme.json with the system's presets in it, the rest of it kept
//
// What neither invents: a value the dictionary does not hold. A type the engine does not emit has no mapping here
// and the token keeps its own word rather than being guessed into one of theirs - a wrong type silently changes what
// a pipeline builds, where an unknown one stops it and asks.
//
// Modes: the dictionary keeps every mode under $extensions (com.rms.design-system-engine.modes). Tokens Studio carries
// them as sets and themes. WordPress carries a look a site switches to (Dark) as a style variation, and screen widths as
// fluid font sizes. Style Dictionary has no place for them: there the first mode is written, and the count of tokens
// with another is said, so a team reading dark values knows that file does not carry them.

// Tokens Studio names its types its own way, and only the three the engine emits are mapped (`color`, `dimension`,
// `typography`). A dimension is `sizing` there unless the group it sits in says otherwise - spacing and radius are
// its own types, and a pipeline given `sizing` for a radius builds the wrong thing.
import { tokenText, colorValue, spaceValue, dimensionValue, isUnread, DTCG_VERSION } from './dtcg.mjs';
import { parseColorWide, colorHex } from './css-values.mjs';

// The engine's own place in a token's $extensions (contract-gen.mjs writes the same).
export const NS = 'com.rms.design-system-engine';
const ext = (leaf) => (leaf?.$extensions && leaf.$extensions[NS]) || {};

// Where the tokens came from: the Figma file, and its version and the day that version was saved when Figma said them
// (its API gives both, GET /v1/files/:key?depth=1). Never the day of the export or of the read: an export of tokens that
// did not change is the same file to the byte, so it is no change in a team's history, and what the stamp answers is
// which Figma they are, which only the file's own version says. → { fileKey, name?, version?, saved? } | null
export function sourceOf(s) {
  if (!s || !s.fileKey) return null;
  const saved = s.saved && !Number.isNaN(Date.parse(s.saved)) ? new Date(s.saved).toISOString().slice(0, 10) : null;
  return { fileKey: String(s.fileKey), ...(s.name ? { name: String(s.name) } : {}), ...(s.version ? { version: String(s.version) } : {}), ...(saved ? { saved } : {}) };
}
export const sourceOfTokens = (tokens = {}) => ext(tokens).source ?? null;
// The stamp as one line of words: "From Figma: Acme (AbC123), version 123, saved 2026-11-29".
export function sourceLine(src) {
  if (!src) return null;
  return `From Figma: ${src.name ? `${src.name} (${src.fileKey})` : src.fileKey}${src.version ? `, version ${src.version}` : ''}${src.saved ? `, saved ${src.saved}` : ''}.`;
}

const STUDIO_BY_GROUP = [[/^spacing(\.|$)/, 'spacing'], [/^(radius|corner|borderRadius)(\.|$)/, 'borderRadius'],
  [/^(border|stroke)(\.|$)/, 'borderWidth'], [/^(breakpoint|screen)(\.|$)/, 'sizing'], [/^opacity(\.|$)/, 'opacity']];
const STUDIO_TYPE = { color: 'color', typography: 'typography', fontFamily: 'fontFamilies', fontWeight: 'fontWeights', number: 'number' };
export function studioType(dtcgType, path = '') {
  if (STUDIO_TYPE[dtcgType]) return STUDIO_TYPE[dtcgType];
  if (dtcgType === 'dimension') return STUDIO_BY_GROUP.find(([re]) => re.test(path))?.[1] ?? 'sizing';
  return dtcgType ?? null;   // one the engine does not emit: its own word, never a guess at theirs
}

const isLeaf = (v) => v && typeof v === 'object' && '$value' in v;
const isGroup = (v) => v && typeof v === 'object' && !Array.isArray(v) && !('$value' in v);

// Walk the dictionary, leaf by leaf, with the dot-path each sits at. $-prefixed keys are the format's own
// ($description on a group, $extensions), never a token.
export function* leaves(tokens = {}, path = []) {
  for (const [key, value] of Object.entries(tokens)) {
    if (key.startsWith('$')) continue;
    if (isLeaf(value)) yield { path: [...path, key], leaf: value };
    else if (isGroup(value)) yield* leaves(value, [...path, key]);
  }
}

// A key that would reach an object's prototype rather than the object (a token or a theme's custom key named
// __proto__): never written. Every key here comes from a design file or a theme someone else wrote.
// Said as comparisons, which is how the code scanner reads a guard against it (a Set it does not follow).
const unsafeKey = (k) => k === '__proto__' || k === 'constructor' || k === 'prototype';
const UNSAFE_KEY = { has: unsafeKey };
const setDeep = (root, path, leaf) => {
  if (path.some((k) => UNSAFE_KEY.has(k))) return;
  let at = root;
  for (const k of path.slice(0, -1)) at = Object.hasOwn(at, k) ? at[k] : (at[k] = {});
  at[path.at(-1)] = leaf;
};

// Style Dictionary and Tokens Studio tell a token from a group by one key, `value`: a group of that name (input/value/filled)
// makes a token of the group it sits in, and every token under it is lost. So those two formats write it `Value`, which
// both read as any other group and Style Dictionary's own kebab names write as `value` again: in each path and in each
// reference to one. Another spelling is taken where the dictionary has a group or a token of that name already.
// → { to, path(path), text(value) } | null when no name of the dictionary needs it
export function valueNames(tokens = {}) {
  const used = new Set(); for (const { path } of leaves(tokens)) for (const k of path) used.add(k);
  if (!used.has('value')) return null;
  let to = 'Value'; for (const next of ['VALUE', 'value-']) if (used.has(to)) to = next;
  while (used.has(to)) to += '-';
  const path = (p) => p.map((k) => (k === 'value' ? to : k));
  const text = (v) => (typeof v === 'string' ? v.replace(/\{([^{}]+)\}/g, (_, r) => `{${path(r.split('.')).join('.')}}`) : Array.isArray(v) ? v.map(text)
    : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, text(x)])) : v);
  return { to, path, text };
}
// The same, said on the two files that write it so.
export const valueNote = (tokens) => { const n = valueNames(tokens); return n ? `A group or a token named value is written ${n.to} here, since this format reads value as the word for a token's own value` : null; };
const AS_IS = { path: (p) => p, text: (v) => v };

// Style Dictionary's own JSON: the same tree, `value` and `type` without the $, and a description as `comment`,
// which is the word it has always used.
export function styleDictionary(tokens = {}) {
  const out = {}, names = valueNames(tokens) ?? AS_IS;
  for (const { path, leaf } of leaves(tokens)) {
    setDeep(out, names.path(path), { value: names.text(tokenText(leaf.$value)), ...(leaf.$type ? { type: leaf.$type } : {}),
      ...(leaf.$description ? { comment: leaf.$description } : {}),
      ...(leaf.$deprecated ? { deprecated: leaf.$deprecated } : {}) });
  }
  // Where they came from, beside the tokens: a group with no `value` in it, which Style Dictionary builds nothing from.
  const src = sourceOfTokens(tokens);
  if (src) out.$metadata = { source: src };
  return out;
}

// A leaf's value in each mode, by the mode's name (none when it has one value). The first is its $value.
export function modesOf(leaf) {
  const m = ext(leaf).modes;
  return m && typeof m === 'object' && Object.keys(m).length > 1 ? m : null;
}
const sameValue = (a, b) => JSON.stringify(tokenText(a)) === JSON.stringify(tokenText(b));

// Tokens Studio: a set per collection (the dictionary's own `set` when a token names none), nested as the dictionary
// nests, each leaf its `value` and its `type`. A collection with modes has its first mode in its own set, and a set
// for each other mode holding only the tokens whose value differs in it ("Theme/Dark"); a theme per mode chooses them,
// grouped by the collection, which is how Tokens Studio itself keeps Figma's modes. Every set is named, because the
// format keeps sets by name and a file with none is read as having lost it.
export function tokensStudio(tokens = {}, { set = 'global' } = {}) {
  const sets = new Map(), cols = [], modesIn = new Map(), names = valueNames(tokens) ?? AS_IS;
  const into = (name, path, leaf) => { if (!sets.has(name)) sets.set(name, {}); setDeep(sets.get(name), names.path(path), leaf); };
  for (const { path, leaf } of leaves(tokens)) {
    const col = ext(leaf).collection || set;
    if (!cols.includes(col)) cols.push(col);
    const type = studioType(leaf.$type, path.join('.'));
    const one = (v) => ({ value: names.text(tokenText(v)), ...(type ? { type } : {}), ...(leaf.$description ? { description: leaf.$description } : {}) });
    into(col, path, one(leaf.$value));
    const modes = modesOf(leaf);
    if (!modes) continue;
    const known = modesIn.get(col) ?? [];
    for (const n of Object.keys(modes)) if (!known.includes(n)) known.push(n);
    modesIn.set(col, known);
    for (const n of Object.keys(modes).slice(1)) if (!sameValue(modes[n], leaf.$value)) into(`${col}/${n}`, path, one(modes[n]));
  }
  // Each collection's set, then its modes' sets in its modes' order: a later set is laid over an earlier one.
  const order = cols.flatMap((col) => [col, ...(modesIn.get(col) ?? []).map((n) => `${col}/${n}`).filter((x) => sets.has(x))]);
  const out = Object.fromEntries(order.map((name) => [name, sets.get(name)]));
  const themes = [...modesIn].flatMap(([col, names]) => names.map((n, i) => ({ id: `${col}-${n}`.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name: n, group: col,
    selectedTokenSets: { [col]: 'enabled', ...(i > 0 && sets.has(`${col}/${n}`) ? { [`${col}/${n}`]: 'enabled' } : {}) } })));
  if (themes.length) out.$themes = themes;
  const src = sourceOfTokens(tokens);
  out.$metadata = { tokenSetOrder: order, ...(src ? { source: src } : {}) };
  return out;
}

// What it styles, as the control center reads it (a token from Figma's variables says it), else its first group's word.
const stylesOf = (path, leaf) => ext(leaf).styles || (/^(spacing|space|gap|padding|margin)$/i.test(path[0]) ? 'spacing' : /^(radius|radii|corner)/i.test(path[0]) ? 'radius' : /^(type|typography|font|text)/i.test(path[0]) ? 'typography' : null);

// The token at a reference's words, whether a dot in them parts two groups or is in a name (space/1.5 → space.1.5).
function tokenAt(node, words) {
  if (!words.length) return isLeaf(node) ? node : null;
  if (!isGroup(node)) return null;
  for (let i = 1; i <= words.length; i++) {
    const key = words.slice(0, i).join('.');
    const found = Object.hasOwn(node, key) ? tokenAt(node[key], words.slice(i)) : null;
    if (found) return found;
  }
  return null;
}
// A reference ("{edge.left}") read to the value it stands for, in a mode when the token it names has that mode.
export function resolveValue(tokens, value, mode = null, depth = 0) {
  const ref = typeof value === 'string' && /^\{([^}]+)\}$/.exec(value.trim());
  if (!ref || depth > 16) return value;
  const at = tokenAt(tokens, ref[1].split('.'));
  if (!at) return value;
  const m = mode && modesOf(at)?.[mode];
  return resolveValue(tokens, m !== undefined && m !== null && mode ? m : at.$value, mode, depth + 1);
}

// Screen widths, narrowest first: the words the Tokens page sorts a collection's modes by (10-tokens.js TK_SCREEN).
export const SCREEN_ORDER = ['watch', 'phone', 'mobile', 'small', 'tablet', 'medium', 'laptop', 'large', 'desktop', 'wide', 'xl'];
// A token's modes when every one is a screen width (a word of SCREEN_ORDER, or a number of pixels), narrowest first.
// Those are not looks a site switches between: they are one value growing with the screen. Any other modes are null.
export function screenModes(leaf) {
  const m = modesOf(leaf);
  if (!m) return null;
  const names = Object.keys(m), word = (n) => String(n).trim().toLowerCase();
  const px = (n) => { const x = /^(\d{3,4})\s*(px)?$/i.exec(String(n).trim()); return x ? Number(x[1]) : null; };
  if (names.every((n) => px(n) != null)) return [...names].sort((a, b) => px(a) - px(b));
  if (names.every((n) => SCREEN_ORDER.includes(word(n)))) return [...names].sort((a, b) => SCREEN_ORDER.indexOf(word(a)) - SCREEN_ORDER.indexOf(word(b)));
  return null;
}

// The schema of WordPress's latest release, never trunk's, which is the next version still being written (the
// finished-standards rule). The tests check every theme.json the engine writes against it (export-check.mjs).
export const WP_VERSION = '7.1';
export const WP_SCHEMA = `https://schemas.wp.org/wp/${WP_VERSION}/theme.json`;
// theme.json's presets, each a list kept by slug: where it sits under settings, and the field that holds its value.
export const WP_PRESETS = [['color', 'palette', 'color'], ['typography', 'fontSizes', 'size'], ['typography', 'fontFamilies', 'fontFamily'],
  ['spacing', 'spacingSizes', 'size'], ['border', 'radiusSizes', 'size'], ['shadow', 'presets', 'shadow']];
// A custom key as WordPress writes it in its variable: camelCase and digits split by dashes (lineHeight → line-height,
// gap2 → gap-2), as WordPress's own kebab case does.
export const wpKebab = (s) => String(s).replace(/([a-z])([A-Z])/g, '$1-$2').replace(/([A-Za-z])(\d)/g, '$1-$2').replace(/(\d)([A-Za-z])/g, '$1-$2').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
const wpSlug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// A shadow as CSS writes it: DTCG's shadow (one or a list), or a token that already holds the CSS ("0 1px 2px #0003").
const SHADOW_CSS = /^(inset\s+)?-?[\d.]+(px|rem|em)?\s+-?[\d.]+(px|rem|em)?(\s|$)/i;
function shadowCss(v) {
  if (Array.isArray(v)) return v.map(shadowCss).join(', ');
  if (!v || typeof v !== 'object') return String(v);
  return [v.inset ? 'inset' : '', v.offsetX, v.offsetY, v.blur, v.spread, v.color].filter((x) => x !== '' && x != null).map((x) => tokenText(x)).join(' ');
}

// WordPress's theme.json (version 3). Its presets are closed lists: a colour goes in the palette, a font size in
// fontSizes, a family in fontFamilies, a spacing in spacingSizes, a radius in border.radiusSizes (WordPress 6.9) and a
// shadow in shadow.presets, each of which the editor offers by name. What has none of those homes (a border, a
// duration, a number) goes under settings.custom, which WordPress writes as --wp--custom--… variables. Each preset's
// slug is the code's own variable without its dashes when the code declares one, so the names a team already uses
// carry over.
// Modes: `mode` writes every token in that mode (a token without it keeps its value, a reference reads its target in
// it), which is what a style variation holds. A font size whose modes are screen widths is written fluid, from its
// narrowest screen's value to its widest, so WordPress scales it between them, and every other font size is said not
// fluid, since fluid on would scale them all. modes counts the tokens with a value in another mode this one file still
// does not carry; screensLeft, the ones of those whose modes are screen widths (no variation carries those).
export function wordpressTheme(tokens = {}, { name = null, mode = null } = {}) {
  const palette = [], fontSizes = [], fontFamilies = [], spacingSizes = [], radiusSizes = [], shadows = [], custom = {}, slugs = new Set();
  // How a style names each token (the contracts' WordPress view, contract-wordpress.mjs): its preset as theme.json
  // references one, else the --wp--custom--… variable WordPress writes for it. By the token's dot path.
  const refs = {};
  const preset = (kind, path, entry) => { refs[path.join('.')] = `var:preset|${kind}|${entry.slug}`; return entry; };
  const slugOf = (path, leaf) => {
    const base = wpSlug(ext(leaf).code ? String(ext(leaf).code).replace(/^--/, '') : path.join('-')) || 'token';
    let s = base, i = 2; while (slugs.has(s)) s = `${base}-${i++}`; slugs.add(s); return s;
  };
  const label = (path) => path.join(' ');
  const inMode = (leaf, m) => { const ms = modesOf(leaf); return resolveValue(tokens, m && ms && m in ms ? ms[m] : leaf.$value, m); };
  // A font size, fluid when its modes are screen widths and it differs between the narrowest and the widest.
  let modes = 0, screensLeft = 0, fluid = 0;
  const fontSize = (path, leaf, sizeOf) => {
    const screens = screenModes(leaf);
    const entry = preset('font-size', path, { slug: slugOf(path, leaf), size: tokenText(sizeOf(inMode(leaf, mode))), name: label(path) });
    if (leaf.$type === 'typography') refs[`${path.join('.')}.fontSize`] = refs[path.join('.')];
    if (screens) {
      const min = tokenText(sizeOf(inMode(leaf, screens[0]))), max = tokenText(sizeOf(inMode(leaf, screens.at(-1))));
      if (min != null && max != null && min !== max) { fluid++; modes--; screensLeft--; Object.assign(entry, { size: max, fluid: { min, max } }); }
    }
    fontSizes.push(entry);
  };
  for (const { path, leaf } of leaves(tokens)) {
    if (modesOf(leaf)) { modes++; if (screenModes(leaf)) screensLeft++; }
    const value = inMode(leaf, mode), text = tokenText(value), styles = stylesOf(path, leaf);
    if (leaf.$type === 'color') { palette.push(preset('color', path, { slug: slugOf(path, leaf), color: text, name: label(path) })); continue; }
    if (leaf.$type === 'typography' && value && typeof value === 'object') {
      if (value.fontSize != null) fontSize(path, leaf, (v) => v?.fontSize);
      if (value.fontFamily) { const fam = Array.isArray(value.fontFamily) ? value.fontFamily.join(', ') : String(value.fontFamily); if (!fontFamilies.some((f) => f.fontFamily === fam)) fontFamilies.push({ slug: slugOf([fam], {}), fontFamily: fam, name: String(fam).split(',')[0].trim() }); }
      continue;
    }
    if (leaf.$type === 'fontFamily') { const fam = Array.isArray(text) ? text.join(', ') : String(text); fontFamilies.push(preset('font-family', path, { slug: slugOf(path, leaf), fontFamily: fam, name: label(path) })); continue; }
    if (leaf.$type === 'dimension' && styles === 'spacing') { spacingSizes.push(preset('spacing', path, { slug: slugOf(path, leaf), size: text, name: label(path) })); continue; }
    if (leaf.$type === 'dimension' && styles === 'radius') { radiusSizes.push(preset('border-radius', path, { slug: slugOf(path, leaf), size: text, name: label(path) })); continue; }
    if (leaf.$type === 'dimension' && styles === 'typography' && /size/i.test(path.join(' '))) { fontSize(path, leaf, (v) => v); continue; }
    if (leaf.$type === 'shadow' || (styles === 'shadow' && typeof text === 'string' && SHADOW_CSS.test(text.trim()))) { shadows.push(preset('shadow', path, { slug: slugOf(path, leaf), shadow: leaf.$type === 'shadow' ? shadowCss(value) : text.trim(), name: label(path) })); continue; }
    // theme.json's custom values are text or numbers (WordPress's schema refuses anything else): a boolean is its word.
    setDeep(custom, path, typeof text === 'object' && text !== null ? JSON.stringify(text) : typeof text === 'boolean' ? String(text) : text);
    refs[path.join('.')] = `var(--wp--custom--${path.map(wpKebab).join('--')})`;
  }
  if (fluid) for (const f of fontSizes) if (!f.fluid) f.fluid = false;
  const settings = {};
  if (palette.length) settings.color = { palette };
  if (fontSizes.length || fontFamilies.length) settings.typography = { ...(fluid ? { fluid: true } : {}), ...(fontFamilies.length ? { fontFamilies } : {}), ...(fontSizes.length ? { fontSizes } : {}) };
  if (spacingSizes.length) settings.spacing = { spacingSizes };
  if (radiusSizes.length) settings.border = { radiusSizes };
  if (shadows.length) settings.shadow = { presets: shadows };
  if (Object.keys(custom).length) settings.custom = custom;
  return { theme: { $schema: WP_SCHEMA, version: 3, ...(name ? { title: name } : {}), settings }, modes, screensLeft, fluid, refs };
}

// What one settings object holds that another does not: each preset list that differs, whole (a style variation's
// list replaces the theme's, so a partial one would lose the rest), and each custom value that differs, alone (custom
// is merged key by key).
function settingsThatDiffer(base = {}, other = {}) {
  const out = {};
  for (const [g, k] of WP_PRESETS) {
    if (!other[g]?.[k] || JSON.stringify(other[g][k]) === JSON.stringify(base[g]?.[k])) continue;
    (out[g] ??= {})[k] = other[g][k];
    if (g === 'typography' && other.typography.fluid) out.typography.fluid = other.typography.fluid;
  }
  const walk = (a, b, path) => {
    for (const [key, v] of Object.entries(b ?? {})) {
      if (v && typeof v === 'object' && !Array.isArray(v)) walk(a?.[key], v, [...path, key]);
      else if (JSON.stringify(v) !== JSON.stringify(a?.[key])) setDeep((out.custom ??= {}), [...path, key], v);
    }
  };
  walk(base.custom, other.custom, []);
  return out;
}

// Every file a WordPress theme takes from the dictionary: theme.json with each token's first mode, and a style
// variation for each other mode a site can switch to (styles/<mode>.json: Dark, High contrast, a second brand), holding
// what differs in it, which the Site Editor offers under Styles. Modes that are screen widths are no look to switch to:
// their font sizes are fluid in theme.json, and left counts the tokens whose other screens no file carries (a
// spacing that grows with the screen, which theme.json has no fluid form for).
export function wordpressFiles(tokens = {}, { name = null } = {}) {
  const one = wordpressTheme(tokens, { name });
  const names = [];
  for (const { leaf } of leaves(tokens)) {
    const m = modesOf(leaf);
    if (!m || screenModes(leaf)) continue;
    for (const n of Object.keys(m).slice(1)) if (!names.includes(n)) names.push(n);
  }
  const variations = [], used = new Set();
  for (const n of names) {
    const settings = settingsThatDiffer(one.theme.settings, wordpressTheme(tokens, { name, mode: n }).theme.settings);
    if (!Object.keys(settings).length) continue;
    const base = wpSlug(n) || 'mode';
    let slug = base, i = 2; while (used.has(slug)) slug = `${base}-${i++}`; used.add(slug);
    variations.push({ file: `styles/${slug}.json`, mode: n, theme: { $schema: WP_SCHEMA, version: 3, title: n, settings } });
  }
  return { theme: one.theme, variations, fluid: one.fluid, left: one.screensLeft, refs: one.refs };
}

// The theme's own theme.json (or style variation) with the system's presets in it, and nothing of the theme's lost:
// each preset the system has, by its slug, takes the system's value (its name, and anything else the theme gave it,
// a font's files among them, are kept), a preset the theme lacks is added, and one only the theme has stays, named in
// onlyTheirs for a person to take to Figma or remove. custom takes the system's values key by key. Everything else in
// the file (styles, templates, layout, the theme's own settings) is left as it is. Nothing is written here.
export function mergeTheme(theirs = null, ours = {}) {
  const out = theirs && typeof theirs === 'object' ? structuredClone(theirs) : {};
  const changed = [], added = [], onlyTheirs = [];
  if (!theirs) Object.assign(out, { $schema: ours.$schema ?? WP_SCHEMA, version: ours.version ?? 3, ...(ours.title ? { title: ours.title } : {}),
    ...(ours.slug ? { slug: ours.slug } : {}), ...(ours.blockTypes ? { blockTypes: ours.blockTypes } : {}) });
  const os = ours.settings ?? {}, ts = (out.settings ??= {});
  for (const [g, k, field] of WP_PRESETS) {
    const mine = os[g]?.[k];
    if (!Array.isArray(mine) || !mine.length) continue;
    const group = (ts[g] && typeof ts[g] === 'object') ? ts[g] : (ts[g] = {});
    const list = Array.isArray(group[k]) ? group[k] : (group[k] = []);
    for (const p of mine) {
      const at = list.find((x) => x && x.slug === p.slug);
      if (!at) { list.push({ ...p }); added.push(`${k} ${p.slug}`); continue; }
      let moved = false;
      if (JSON.stringify(at[field]) !== JSON.stringify(p[field])) { at[field] = p[field]; moved = true; }
      if ('fluid' in p && JSON.stringify(at.fluid) !== JSON.stringify(p.fluid)) { at.fluid = p.fluid; moved = true; }
      if (moved) changed.push(`${k} ${p.slug}`);
    }
    for (const x of list) if (x?.slug && !mine.some((p) => p.slug === x.slug)) onlyTheirs.push(`${k} ${x.slug}`);
  }
  // Fluid turned on makes every font size scale that does not say otherwise: the theme's own keep their size.
  if (os.typography?.fluid && !ts.typography?.fluid) {
    ts.typography.fluid = os.typography.fluid;
    for (const x of ts.typography.fontSizes ?? []) if (x && !('fluid' in x)) x.fluid = false;
    changed.push('typography fluid');
  }
  const walk = (b, at, path) => {
    for (const [key, v] of Object.entries(b ?? {})) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      if (v && typeof v === 'object' && !Array.isArray(v)) { if (!Object.hasOwn(at, key) || !at[key] || typeof at[key] !== 'object') at[key] = {}; walk(v, at[key], [...path, key]); continue; }
      if (!Object.hasOwn(at, key)) { at[key] = v; added.push(`custom ${[...path, key].join('.')}`); }
      else if (JSON.stringify(at[key]) !== JSON.stringify(v)) { at[key] = v; changed.push(`custom ${[...path, key].join('.')}`); }
    }
  };
  if (os.custom) { if (!ts.custom || typeof ts.custom !== 'object') ts.custom = {}; walk(os.custom, ts.custom, []); }
  // The components' styles (styles.elements.button, a Button block style's own): the system's values on the keys it
  // writes, everything else the theme styles kept. Said by what they style (an element, a state), not value by value.
  const styled = (b, at, path) => {
    for (const [key, v] of Object.entries(b ?? {})) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      const here = [...path, key], said = here.slice(0, path[0] === 'elements' ? 3 : 1).join('.');
      if (v && typeof v === 'object' && !Array.isArray(v)) { if (!Object.hasOwn(at, key) || !at[key] || typeof at[key] !== 'object') at[key] = {}; styled(v, at[key], here); continue; }
      if (!Object.hasOwn(at, key)) { at[key] = v; if (!added.includes(`styles ${said}`)) added.push(`styles ${said}`); }
      else if (JSON.stringify(at[key]) !== JSON.stringify(v)) { at[key] = v; if (!changed.includes(`styles ${said}`)) changed.push(`styles ${said}`); }
    }
  };
  if (ours.styles) { if (!out.styles || typeof out.styles !== 'object') out.styles = {}; styled(ours.styles, out.styles, []); }
  return { theme: out, changed, added, onlyTheirs };
}

// The dictionary from the control center's list of Figma's variables (control-center-data.mjs allVariables): each token at its
// Figma name's path, its value in DTCG's official shape (dtcg.mjs), an alias as the standard reference to the token it
// points at, every mode of its collection under $extensions with the collection, what it styles and the code's
// variable. A value DTCG has no type for (a word, a yes or no) is kept as it is with no $type, never typed by a guess.
// Two tokens at one path (a leaf and a group, or the same name in two collections) cannot both be written: the second
// is left out and named in dropped, never lost in silence. An alias of one left out has no token to refer to, so it
// takes the value Figma resolved for it, in each mode, and is named in valued ([{ token, target }]).
// A mode with no value that could be read (isUnread) is left out of the token, and a token with none in any mode is left
// out whole and named in unread: no file ever holds NaN, undefined or [object Object].
// source: the Figma file the variables were read from ({ fileKey, name, version, saved }, sourceOf), kept once at the
// dictionary's root so every format made from it says where it came from.
export function fromVariables(allVars = [], opts = {}) {
  const all = new Set(allVars.map((v) => v.figma)), first = dictionaryOf(allVars, all, opts);
  const pointsAtLeftOut = (v) => (v.aliases ?? []).filter((t) => t && t !== v.figma && all.has(t) && !first.written.has(t));
  const valued = allVars.filter((v) => first.written.has(v.figma)).flatMap((v) => [...new Set(pointsAtLeftOut(v))].map((target) => ({ token: v.figma, target })));
  const { tokens, dropped, unread } = valued.length ? dictionaryOf(allVars, first.written, opts) : first;
  return { tokens, dropped, valued, unread };
}
// The path a token sits at: its Figma name's parts. DTCG keeps {, } and . for references and a leading $ for its own
// words, so a name that holds one could be in no reference and in no strict tool's file: each is a dash (space/1.5 →
// space, 1-5), the name every stylesheet gives it already.
export const pathOf = (name) => String(name).split('/').map((x) => x.trim().replace(/^\.(?=\d)/, '0-').replace(/^[.{}$]+|[.{}]+$/g, '').replace(/[.{}]+/g, '-')).filter(Boolean);
// The dictionary with an alias kept as a reference only where `names` holds the variable it points at.
function dictionaryOf(allVars, names, { name = null, from = 'figma', source = null }) {
  const out = { $description: `${name ? `${name} tokens` : 'Design-system tokens'} (W3C DTCG ${DTCG_VERSION}), from ${from === 'code' ? "the code's own token files" : "Figma's variables"}.` };
  const src = from === 'code' ? null : sourceOf(source);
  if (src) out.$extensions = { [NS]: { source: src } };
  const dropped = [], unread = [], written = new Set();
  // A colour that points at another and is seen through more or less than it: a reference carries no transparency of its
  // own, so the colour is written as it is, or every file would paint it solid.
  const byName = new Map(allVars.map((v) => [v.figma, v]));
  const seenThrough = (raw, to, mode) => {
    if (typeof raw !== 'string' || !to) return false;
    const modes = to.modes ?? [], at = modes.indexOf(mode), its = to.values?.[at < 0 ? 0 : at];
    if ((at < 0 && modes.length > 1) || typeof its !== 'string') return false;
    const a = parseColorWide(raw), b = parseColorWide(its);
    return !!a && !!b && Math.abs((a[3] ?? 1) - (b[3] ?? 1)) > 0.002;
  };
  const typed = (v, raw) => {
    const s = String(raw ?? '').trim(), n = String(v.figma).toLowerCase(), type = v.type;
    if (raw === true || raw === false || /^(true|false)$/i.test(s)) return { value: /^true$/i.test(s) };
    if (type === 'colour' || /^(#[0-9a-f]{3,8}|rgba?\(.+\)|transparent)$/i.test(s)) { const c = colorValue(s); const o = typeof c === 'object' ? c : spaceValue(s) ?? (parseColorWide(s) && colorValue(colorHex(s))); return o ? { $type: 'color', value: o } : { value: s }; }
    if (/cubic-bezier\(/i.test(s)) { const p = s.match(/-?[\d.]+/g)?.map(Number); return p?.length === 4 ? { $type: 'cubicBezier', value: p } : { value: s }; }
    if (/^-?[\d.]+m?s$/i.test(s) || (type === 'motion' && /duration|delay/.test(n) && /^-?[\d.]+$/.test(s))) { const m = /^(-?[\d.]+)(m?s)?$/i.exec(s); return { $type: 'duration', value: { value: Number(m[1]), unit: (m[2] || 'ms').toLowerCase() } }; }
    if (/^-?[\d.]+(px|rem)?$/i.test(s) || typeof raw === 'number') {
      if (type === 'typography' && /weight/.test(n)) return { $type: 'fontWeight', value: Number(parseFloat(s)) };
      if (/px|rem/i.test(s) || ['spacing', 'radius', 'border', 'size', 'shadow'].includes(type) || (type === 'typography' && !/line-?height|weight/.test(n))) return { $type: 'dimension', value: dimensionValue(s) };
      return { $type: 'number', value: Number(s) };
    }
    if (/family|^font$|\/font$/.test(n)) return { $type: 'fontFamily', value: s };
    return { value: s };
  };
  for (const v of allVars) {
    const path = pathOf(v.figma);
    if (!path.length) continue;
    // A name that would reach an object's prototype (__proto__/x) is no path a token can sit at: named, never written.
    if (path.some((k) => UNSAFE_KEY.has(k))) { dropped.push(v.figma); continue; }
    const modes = (v.modes ?? []).length ? v.modes : ['Value'];
    const per = modes.map((m, i) => {
      const target = v.aliases?.[i];
      if (target && names.has(target) && target !== v.figma && !seenThrough(v.values?.[i], byName.get(target), m)) return { ref: `{${pathOf(target).join('.')}}`, ...typed(v, v.values?.[i]) };
      return typed(v, v.values?.[i]);
    }).map((x, i) => ({ ...x, mode: modes[i], raw: v.values?.[i] }));
    const known = per.filter((x) => x.raw !== null && x.raw !== undefined && typeof x.raw !== 'object' && !isUnread(x.raw));
    if (!known.length) { unread.push(v.figma); continue; }
    const valueOf = (x) => x.ref ?? x.value, first = known[0];
    const leaf = { ...(first.$type ? { $type: first.$type } : {}), $value: valueOf(first) };
    if (v.description) leaf.$description = v.description;
    const mine = { ...(v.collection ? { collection: v.collection } : {}), ...(v.type ? { styles: v.type } : {}), ...(v.var ? { code: v.var } : {}) };
    if (known.length > 1 && known.some((x) => !sameValue(valueOf(x), valueOf(first)))) mine.modes = Object.fromEntries(known.map((x) => [x.mode, valueOf(x)]));
    if (Object.keys(mine).length) leaf.$extensions = { [NS]: mine };
    let at = out, ok = true;
    for (const k of path.slice(0, -1)) { if (!Object.hasOwn(at, k)) at[k] = {}; else if (!at[k] || typeof at[k] !== 'object' || '$value' in at[k]) { ok = false; break; } at = at[k]; }
    if (!ok || Object.hasOwn(at, path.at(-1))) { dropped.push(v.figma); continue; }
    at[path.at(-1)] = leaf; written.add(v.figma);
  }
  return { tokens: out, dropped, unread, written };
}

// The files the control center's Export menu saves, each as the text it holds, and what they leave out or write another
// way. Made at the build for the system's own values, and in the page for a theme chosen there (token-maker.mjs), by this
// one function, so a theme's file is written as the system's own is. opts: fromVariables' (name, from, source).
export function exportFiles(allVars = [], opts = {}) {
  const { tokens, dropped, valued, unread } = fromVariables(allVars, opts);
  const wp = wordpressTheme(tokens, { name: opts.name ?? null }), notes = sheetNotes(stylesheetModel(tokens));
  return { dtcg: dtcgFile(tokens).tokens, css: cssVariables(tokens).css, scss: scssVariables(tokens).scss, styleDictionary: styleDictionary(tokens),
    tokensStudio: tokensStudio(tokens), wordpress: wp.theme, modes: wp.modes, dropped, ...(valued.length ? { valued } : {}), ...(unread.length ? { unread } : {}), ...(notes.length ? { sheetNotes: notes } : {}), ...(valueNote(tokens) ? { valueNote: valueNote(tokens) } : {}) };
}

// How many tokens carry a mode the one-mode formats do not: said by the run, never left for somebody to notice.
export const withOtherModes = (tokens = {}) => [...leaves(tokens)].filter(({ leaf }) => modesOf(leaf)).length;

// The DTCG file as it is handed over. DTCG 2025.10 has no type for a boolean (a Figma variable that turns something on
// or off), a text (a label), or a size in a unit it has not (1.5em, 150%), and a token with no type a strict DTCG tool can
// read may make it refuse the whole file. So each such token is kept under the file's own $extensions
// (com.rms.design-system-engine.booleans, and .untyped for the rest: its value, its collection and its value in each
// mode), which is where the format keeps what it does not define, and the groups it leaves empty go with it. A token that
// refers to one holds the value itself, since nothing is left at the place it points to.
// The dictionary itself is not changed: every other format carries each of them as it always did.
// → { tokens, kept: [dot path], untyped: [dot path] }
export function dtcgFile(tokens = {}) {
  const out = structuredClone(tokens), kept = {}, untyped = {};
  const typeless = (leaf, depth = 0) => { const to = !leaf.$type && refPath(leaf.$value), at = to && tokenAt(tokens, to); return !leaf.$type && (!to || (!!at && depth < 16 && typeless(at, depth + 1))); };
  const gone = (v) => { const to = refPath(v), at = to && tokenAt(tokens, to); return !!at && typeless(at); };
  for (const { leaf } of [...leaves(out)]) {
    const m = ext(leaf).modes;
    if (m) for (const [n, v] of Object.entries(m)) if (gone(v)) m[n] = resolveValue(tokens, v, n);
    leaf._typeless = typeless(leaf);
    if (!gone(leaf.$value)) continue;
    // One that only follows another has that one's modes: they are written with the value, since the reference is not.
    let to = tokenAt(tokens, refPath(leaf.$value));
    for (let i = 0; i < 16 && to && !modesOf(to) && refPath(to.$value); i++) to = tokenAt(tokens, refPath(to.$value));
    if (!m && to && modesOf(to)) leaf.$extensions = { ...leaf.$extensions, [NS]: { ...ext(leaf), modes: Object.fromEntries(Object.keys(modesOf(to)).map((n) => [n, resolveValue(tokens, leaf.$value, n)])) } };
    leaf.$value = resolveValue(tokens, leaf.$value);
  }
  for (const { path, leaf } of [...leaves(out)]) {
    const move = leaf._typeless; delete leaf._typeless;
    if (!move) continue;
    const e = ext(leaf);
    (typeof leaf.$value === 'boolean' ? kept : untyped)[path.join('.')] = { value: leaf.$value, ...(e.collection ? { collection: e.collection } : {}), ...(modesOf(leaf) ? { modes: e.modes } : {}) };
    for (let i = path.length; i > 0; i--) {
      let parent = out;
      for (const k of path.slice(0, i - 1)) parent = parent[k];
      const node = parent[path[i - 1]];
      if (i === path.length || Object.keys(node).every((k) => k.startsWith('$'))) delete parent[path[i - 1]];
      else break;
    }
  }
  for (const [name, held] of [['booleans', kept], ['untyped', untyped]]) if (Object.keys(held).length) out.$extensions = { ...(out.$extensions ?? {}), [NS]: { ...(out.$extensions?.[NS] ?? {}), [name]: held } };
  return { tokens: out, kept: Object.keys(kept), untyped: Object.keys(untyped) };
}

export function exportLines({ styleDictionaryFile = null, tokensStudioFile = null, count = 0, modes = 0 } = {}) {
  const out = [];
  if (styleDictionaryFile) out.push(`🎨 ${count} token${count === 1 ? '' : 's'} for Style Dictionary → ${styleDictionaryFile}`);
  if (tokensStudioFile) out.push(`🎨 ${count} token${count === 1 ? '' : 's'} for Tokens Studio → ${tokensStudioFile}${modes ? ', every mode a set of its own' : ''}`);
  if (styleDictionaryFile && modes) out.push(`   ${modes} of them have a value in another mode, which Style Dictionary's file does not carry: those stay in tokens.json`);
  return out;
}

// ── Stylesheets: CSS custom properties and SCSS variables, from the same dictionary ─────────────────────────────────
// A token's name in a stylesheet is its dot-path in kebab case (color.brand.primary → color-brand-primary), the same in
// both, so a team that moves from SCSS to CSS renames nothing. A token the code already has keeps the code's own name
// (--advanced-shelfItem-background-color stays so, never advanced-shelf-item-…): an export never renames a variable the
// code uses (the owner's, 15 December 2026). Two paths that come out as one name cannot both be
// written: the second is left out and named in dropped. A reference stays a reference (var(--x) in CSS, $x in SCSS),
// so a chain of aliases in Figma is still one in the code. A composite (typography) is a variable per part.
export const cssName = (path) => path.map((p) => String(p).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')).filter(Boolean).join('-');
// The code's own name of a token, without its --: only a name a stylesheet can write that says the token's own path in
// the code's own case and joins (advanced/shelfItem/background → --advanced-shelfItem-background). A variable the code
// uses for it that is another token's (--base-accentHue-color for base/login/background) is no name of its own.
const pathWords = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '');
export const codeNameOf = (leaf, path) => { const c = ext(leaf).code; return typeof c === 'string' && /^--[A-Za-z_][A-Za-z0-9_-]*$/.test(c) && pathWords(c) === pathWords(path.join('/')) ? c.slice(2) : null; };
export const refPath = (v) => { const m = typeof v === 'string' && /^\{([^}]+)\}$/.exec(v.trim()); return m ? m[1].split('.') : null; };
const isComposite = (v) => v && typeof v === 'object' && !Array.isArray(v) && !('colorSpace' in v) && !('unit' in v);
// Every variable a stylesheet writes, the collection each sits in, and every collection's modes in Figma's order (the
// first is $value's).
//
// A reference is written as one only when the token it names is written too. One left out because its name is another
// token's (dropped) has no variable to refer to, so a token that points at it takes what it holds: its value, or the
// reference it holds itself (valued says which). When what it holds changes with a mode, so does the token, whatever
// collection the token is in. A reference that ends nowhere, at a name no token has or in a loop, in any mode, leaves its
// token out, with why (left), and so every token that points at that one. No stylesheet ever holds a reference's words.
//
// → { rows: [{ name, path, type, value, collection, dims, valueIn }], byName, at, dropped, left: [{ token, why }],
//     valued: [{ token, target }], collections, literal }
//   dims              the collections whose mode changes the row's value
//   valueIn(setting)  → { value, type } with each collection in the mode the setting (a Map) names, else in its first
//   literal(row, m)   → { value, type } read through every reference, each token in the mode named m when it has it
export function stylesheetModel(tokens) {
  const byName = new Map(), byPath = new Map(), collections = new Map(), found = [...leaves(tokens)];
  const leafAt = new Map();
  for (const { path, leaf } of found) if (!leafAt.has(path.join('.'))) leafAt.set(path.join('.'), leaf);
  const keyOf = (v) => refPath(v)?.join('.') ?? null;
  // The composite a value is, or the one its references end at: an alias of a typography is a variable per part too.
  const compositeOf = (v, seen = []) => {
    const key = keyOf(v);
    if (key == null) return isComposite(v) ? v : null;
    return seen.includes(key) ? null : compositeOf(leafAt.get(key)?.$value, [...seen, key]);
  };
  const all = [];
  for (const { path, leaf } of found) {
    const col = ext(leaf).collection || null, modes = modesOf(leaf), whole = compositeOf(leaf.$value);
    if (modes) { const known = collections.get(col) ?? []; for (const n of Object.keys(modes)) if (!known.includes(n)) known.push(n); collections.set(col, known); }
    for (const part of whole ? Object.keys(whole) : [null]) {
      const at = (v) => (part == null ? v : keyOf(v) != null ? `{${keyOf(v)}.${part}}` : v && typeof v === 'object' ? v[part] : v);
      const p = part == null ? path : [...path, part], key = p.join('.');
      const t = { name: (part == null && codeNameOf(leaf, p)) || cssName(p), path: p, key, type: part == null ? leaf.$type ?? null : 'part', value: at(leaf.$value), collection: col,
        modes: modes ? Object.fromEntries(Object.entries(modes).map(([n, v]) => [n, at(v)]).filter(([, v]) => v !== undefined)) : null };
      all.push(t); if (!byPath.has(key)) byPath.set(key, t);
    }
  }
  const pick = (t, mode) => (mode != null && t.modes && Object.hasOwn(t.modes, mode) ? t.modes[mode] : t.value);
  // Where a token's references end, once for each mode of every collection they pass through (null: its first mode),
  // stopping at a reference `stop` says to keep. → [{ set: Map(collection → mode), value, type } | { set, why }]
  const endsOf = (t, stop, set = new Map(), seen = [t.key], type = null) => {
    const kind = t.type ?? type, choices = !t.modes ? [undefined] : set.has(t.collection) ? [set.get(t.collection)] : [null, ...collections.get(t.collection).slice(1)];
    return choices.flatMap((mode) => {
      const now = mode === undefined || set.has(t.collection) ? set : new Map([...set, [t.collection, mode]]);
      const value = pick(t, mode), key = keyOf(value);
      if (key == null) return [{ set: now, value, type: kind }];
      const to = byPath.get(key), where = [...now.values()].filter((m) => m != null), inMode = where.length ? `in ${where.join(' and ')}, ` : '';
      if (!to) return [{ set: now, why: `${inMode}${seen.length > 1 ? 'its references end at' : 'it refers to'} {${key}}, which is no token of the file` }];
      if (seen.includes(key)) return [{ set: now, why: `${inMode}its references go round in a loop through {${key}}` }];
      return stop(to) ? [{ set: now, value, type: kind }] : endsOf(to, stop, now, [...seen, key], kind);
    });
  };
  const rows = [], dropped = [], left = [], written = new Set();
  for (const t of all) {
    const why = endsOf(t, () => false).find((e) => e.why)?.why;
    if (why) { left.push({ token: t.key, why }); continue; }
    if (!t.name || byName.has(t.name)) { dropped.push(t.key); continue; }
    written.add(t); byName.set(t.name, t); rows.push(t);
  }
  const kept = (t) => written.has(t), valued = [];
  for (const t of rows) {
    const direct = [t.value, ...Object.values(t.modes ?? {})].map((v) => byPath.get(keyOf(v))).filter((to) => to && !kept(to));
    for (const target of new Set(direct.map((to) => to.key))) valued.push({ token: t.key, target });
    const passed = new Set(endsOf(t, kept).flatMap((e) => [...e.set.keys()]));
    t.dims = [...collections.keys()].filter((c) => passed.has(c));
    t.valueIn = (setting = new Map()) => { const { value, type } = endsOf(t, kept, new Map(t.dims.map((c) => [c, setting.get(c) ?? null])))[0]; return { value, type }; };
  }
  const rowOf = new Map(rows.map((t) => [t, { name: t.name, path: t.path, collection: t.collection, dims: t.dims, valueIn: t.valueIn, ...t.valueIn() }]));
  const out = [...rowOf.values()], tokenOf = new Map([...rowOf].map(([t, r]) => [r, t]));
  const literal = (row, mode = null) => {
    let t = tokenOf.get(row), type = null;
    for (const seen = new Set(); ; ) {
      const value = pick(t, mode), to = byPath.get(keyOf(value));
      type = t.type ?? type; seen.add(t);
      if (!to || seen.has(to)) return { value, type };
      t = to;
    }
  };
  // A reference names the row it points at, by its path: its name may be the code's own.
  const at = (p) => rowOf.get(byPath.get(p.join('.'))) ?? null;
  return { rows: out, byName: new Map(out.map((r) => [r.name, r])), at, dropped, left, valued, collections, literal };
}
// What a stylesheet holds beside each token's first value, in the order it is written: a block per other mode of each
// collection, with the tokens whose value differs in it, then, for a token whose value two collections change at once, a
// block per pair of their modes (and per three), since neither collection's own block says what it is in both.
// → [{ on: [[collection, mode]], own: [{ row, value, type }] }]
export function modeBlocks({ rows, collections }) {
  const others = (c) => collections.get(c).slice(1), blocks = [];
  const add = (on, among) => blocks.push({ on, own: among.map((row) => ({ row, ...row.valueIn(new Map(on)) })) });
  for (const c of collections.keys()) for (const mode of others(c)) {
    add([[c, mode]], rows.filter((r) => r.dims.includes(c)));
    blocks.at(-1).own = blocks.at(-1).own.filter((o) => JSON.stringify(o.value) !== JSON.stringify(o.row.value));
  }
  const several = new Map();
  for (const r of rows) if (r.dims.length > 1) { const k = JSON.stringify(r.dims); several.set(k, [...(several.get(k) ?? []), r]); }
  const together = new Map();
  for (const among of several.values()) {
    const settings = among[0].dims.reduce((sets, c) => sets.flatMap((on) => [on, ...others(c).map((mode) => [...on, [c, mode]])]), [[]]);
    for (const on of settings.filter((x) => x.length > 1)) { const k = JSON.stringify(on); together.set(k, { on, among: [...(together.get(k)?.among ?? []), ...among] }); }
  }
  for (const { on, among } of [...together.values()].sort((a, b) => a.on.length - b.on.length)) add(on, among);
  return blocks.filter((b) => b.own.length);
}
// What the stylesheets left out and why, and what was written in its place, each in a line of plain words.
export function sheetNotes({ dropped, left, valued }, max = 5) {
  const few = (list) => `${list.slice(0, max).join(', ')}${list.length > max ? ', …' : ''}`, n = (list) => `${list.length} token${list.length === 1 ? '' : 's'}`;
  const nameless = dropped.filter((d) => !cssName(d.split('.'))), taken = dropped.filter((d) => !nameless.includes(d));
  const who = [...new Set(valued.map((v) => v.token))];
  return [
    ...(taken.length ? [`${n(taken)} left out: another token has the same name in the code (${few(taken)})`] : []),
    ...(nameless.length ? [`${n(nameless)} left out: nothing in the name can be written in the code (${few(nameless)})`] : []),
    ...(left.length ? [`${n(left)} left out: ${left.slice(0, max).map((l) => `${l.token} (${l.why})`).join(', ')}${left.length > max ? ', …' : ''}`] : []),
    ...(who.length ? [`${n(who)} pointing at one left out ${who.length === 1 ? 'takes' : 'take'} what it holds instead: ${few(valued.map((v) => `${v.token} (pointed at ${v.target})`))}`] : []),
  ];
}
const quoted = (s) => JSON.stringify(String(s));
const BARE = /^(#[0-9a-f]{3,8}|-?[\d.]+[a-z%]*|[a-z-]+\(.*\))$/i;
// A value as CSS writes it. A word with no type (a label, a URL) is quoted: written bare it would be read as a keyword.
export function cssValueText(v, type, refName) {
  const ref = refPath(v);
  if (ref) return refName(ref);
  if (Array.isArray(v)) return type === 'cubicBezier' && v.length === 4 ? `cubic-bezier(${v.join(', ')})` : v.join(', ');
  const t = tokenText(v);
  if (typeof t === 'number' || typeof t === 'boolean') return String(t);
  if (t && typeof t === 'object') return quoted(JSON.stringify(t));
  if (!type && !BARE.test(String(t))) return quoted(t);
  return String(t);
}
export const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'mode';
// The selector a collection's mode is switched on with: a data attribute named after the collection
// ([data-theme="dark"]), or data-mode for a token in no collection.
export const modeAttribute = (collection) => `data-${collection ? slug(collection) : 'mode'}`;
export const modeSelector = (collection, mode) => `[${modeAttribute(collection)}="${slug(mode)}"]`;
const DARK = /^dark/i;
// Where a dark mode follows the reader's own setting: the page has chosen no mode of its collection. Of several modes at
// once, each dark one may be the reader's while the others are the page's.
const readerSelectors = (on) => on.reduce((made, [c, m]) => made.flatMap((s) => [`${s}${modeSelector(c, m)}`, ...(DARK.test(m) ? [`${s}:not([${modeAttribute(c)}])`] : [])]), [':root']).slice(1);
const HEAD = 'Written by rms-design-system-engine --export-tokens: change them in Figma, then export again.';
export const EXPORT_MARK = 'rms-design-system-engine --export-tokens';

// → { css, count, dropped, left, valued, modes: [{ collection, mode, selector }] }. :root holds every token's first mode, and each
// other mode is a block of what differs in it. A mode named dark also follows the reader's own setting
// (prefers-color-scheme), unless the page has chosen a mode of that collection itself.
export function cssVariables(tokens = {}, { prefix = '--' } = {}) {
  const model = stylesheetModel(tokens), { rows, at, dropped, left, valued } = model;
  const refName = (p) => `var(${prefix}${at(p).name})`;
  const decl = (r, { value, type }) => `  ${prefix}${r.name}: ${cssValueText(value, type, refName)};`;
  const from = sourceLine(sourceOfTokens(tokens));
  const blocks = [`/* ${tokens.$description ?? 'Design tokens.'}${from ? ` ${from}` : ''} ${HEAD} */\n:root {\n${rows.map((r) => decl(r, r)).join('\n')}\n}`];
  const modes = [];
  for (const { on, own } of modeBlocks(model)) {
    const lines = own.map((o) => decl(o.row, o)).join('\n'), selector = on.map(([c, m]) => modeSelector(c, m)).join('');
    blocks.push(`${selector} {\n${lines}\n}`);
    for (const reader of readerSelectors(on)) blocks.push(`@media (prefers-color-scheme: dark) {\n  ${reader} {\n${lines.replace(/^/gm, '  ')}\n  }\n}`);
    if (on.length === 1) modes.push({ collection: on[0][0], mode: on[0][1], selector });
  }
  return { css: blocks.join('\n\n') + '\n', count: rows.length, dropped, left, valued, modes };
}

// A value as SCSS writes it: a reference is the variable it names, and a word that is not a number, a colour or a
// function is unquote("…"), so a font stack keeps its commas and is still written bare into the CSS.
export function scssValueText(v, type, refName) {
  const ref = refPath(v);
  if (ref) return refName(ref);
  if (Array.isArray(v)) return type === 'cubicBezier' && v.length === 4 ? `cubic-bezier(${v.join(', ')})` : `(${v.join(', ')})`;
  const t = tokenText(v);
  if (typeof t === 'number' || typeof t === 'boolean') return String(t);
  if (t && typeof t === 'object') return `unquote(${quoted(JSON.stringify(t))})`;
  if (!type) return BARE.test(String(t)) ? String(t) : quoted(t);   // a word with no type stays a quoted string, as in CSS
  return BARE.test(String(t)) ? String(t) : `unquote(${quoted(t)})`;
}

// → { scss, count, dropped, left, valued, maps: [name] }. A $variable per token in its first mode, each written after the ones it
// refers to (SCSS reads a variable only once it is set). A collection with more modes is also a map of maps,
// $<collection>-modes: (light: (…), dark: (…)), each value in it read through its references in that mode, so a
// team's own mixin can loop over the modes.
// The rows a collection's map holds: its own, and any other whose value its mode changes.
export const mapRows = (rows, col) => rows.filter((r) => r.collection === col || r.dims.includes(col));
export function scssVariables(tokens = {}) {
  const { rows, at, dropped, left, valued, collections, literal } = stylesheetModel(tokens);
  const refName = (p) => `$${at(p).name}`;
  const done = new Set(), visiting = new Set(), order = [];
  const visit = (r) => {
    if (done.has(r.name) || visiting.has(r.name)) return;
    visiting.add(r.name);
    const ref = refPath(r.value), to = ref && at(ref);
    if (to) visit(to);
    visiting.delete(r.name); done.add(r.name); order.push(r);
  };
  rows.forEach(visit);
  const from = sourceLine(sourceOfTokens(tokens));
  const out = [`// ${tokens.$description ?? 'Design tokens.'}\n${from ? `// ${from}\n` : ''}// ${HEAD}`, order.map((r) => `$${r.name}: ${scssValueText(r.value, r.type, refName)};`).join('\n')];
  const maps = [];
  for (const [col, names] of collections) {
    const own = mapRows(rows, col), map = `$${slug(col ?? 'mode')}-modes`;
    const valueIn = (r, mode) => { const { value, type } = literal(r, mode); return scssValueText(value, type, refName); };
    const entry = (mode) => `  ${slug(mode)}: (\n${own.map((r) => `    ${r.name}: ${valueIn(r, mode)},`).join('\n')}\n  ),`;
    out.push(`${map}: (\n${names.map(entry).join('\n')}\n);`);
    maps.push(map);
  }
  return { scss: out.join('\n\n') + '\n', count: rows.length, dropped, left, valued, maps };
}
