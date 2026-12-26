// export-check.mjs - every token export held to its own format's rules, and read back into the tokens it came from.
//
// The engine writes one dictionary and several views of it (token-exports.mjs): W3C DTCG JSON, Style Dictionary,
// Tokens Studio, CSS, SCSS and a WordPress theme. A view the receiving tool rejects, or one that quietly lost a token
// or a mode on the way, was found only by the team that imported it. So each file is checked here before it is
// handed over, by the engine's own rules for its format (no tool and no schema is needed on anyone's machine; the tests
// also check every theme.json against WordPress's own published schema), and then read back: each token of the
// dictionary looked for in the file, with its value in each mode the format can hold.
//
// What a finding says, by kind:
//   export-format      the file breaks its format's own rules (a DTCG token with no type it can be read as, a
//                      colour DTCG 2025.10 has no shape for, a Style Dictionary leaf with no value, a theme.json preset
//                      with no slug, a Tokens Studio theme that turns on a set the file does not have, a colour in a
//                      stylesheet no browser reads)
//   export-broken-ref  a reference in the file to something the file does not hold (var(--x) no rule declares, an
//                      SCSS variable used before it is set, {a.b} that names no token), a reference a stylesheet
//                      holds as its own words ("{a.b}", which nothing reads), and a token a stylesheet leaves out
//                      because its reference ends at no value
//   export-lost        a token of the dictionary the file does not carry
//   export-changed     a token the file carries with another value than the dictionary's
//   export-mode-lost   a token's value in another mode that a format able to hold modes does not carry
//   export-unread      a value that is none: NaN, undefined, null or an object put into words, wherever it came from
// What a format has no place for is no finding: Style Dictionary's file holds one mode (the run says how many tokens
// have more), and theme.json's screen widths are fluid font sizes (the run says what is left).
//
//   KINDS
//   exportFindings(tokens, files)   → [{ kind, file, token?, mode?, says }] for files as filesFor makes them
//                                     ([{ file, text, format }]: css, scss, json, style-dictionary, tokens-studio,
//                                     wordpress)
//   exportFaults(allVars, out, opts) → { faults, notes }: the control center's downloads (exportFiles' own answer) held to
//                                     all of this and to the values of the list they were made from. A fault is a value
//                                     lost or changed on the way, which only the engine can have done: the build fails and
//                                     the page does not save the file. A note is what the system's own names or values have
//                                     no place for in a format, said and never a failure.
//   themeFaults(allVars, own)       → [finding] a theme's values that are none where the system's own list has one
//   dtcgFindings(tokens, file)      → the DTCG 2025.10 rules alone, for a dictionary in memory
//   findingLines(findings, max)     → the lines a run prints
import { leaves, modesOf, resolveValue, refPath, valueNames, fromVariables, pathOf, stylesheetModel, modeBlocks, mapRows, cssValueText, scssValueText,
  modeSelector, slug, wordpressTheme, wordpressFiles, wpKebab, WP_PRESETS, NS } from './token-exports.mjs';
import { tokenText, isUnread } from './dtcg.mjs';
import { parseColorWide, sameColor } from './css-values.mjs';
import { noteFired } from './check-fires.mjs';

export const KINDS = ['export-format', 'export-broken-ref', 'export-lost', 'export-changed', 'export-mode-lost', 'export-unread'];

const dotted = (path) => path.join('.');
const AS_IS = { path: (p) => p, text: (v) => v };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const parse = (text) => { try { return { value: JSON.parse(text) }; } catch (e) { return { error: e.message }; } };
const plain = (v) => v && typeof v === 'object' && !Array.isArray(v);
// A colour of the dictionary that its stylesheet writes as something no browser reads as a colour.
const unreadColour = (v, text) => plain(v) && 'colorSpace' in v && !parseColorWide(text);
const extOf = (leaf) => (leaf?.$extensions && leaf.$extensions[NS]) || {};
// A token's value in each other mode that differs from its first, by mode.
const otherModes = (leaf) => Object.entries(modesOf(leaf) ?? {}).slice(1).filter(([, v]) => !same(tokenText(v), tokenText(leaf.$value)));

// --- W3C DTCG 2025.10 (designtokens.org/TR/2025.10): the Format and Color modules' rules for a file of tokens.
const DTCG_TYPES = new Set(['color', 'dimension', 'fontFamily', 'fontWeight', 'duration', 'cubicBezier', 'number',
  'strokeStyle', 'border', 'transition', 'shadow', 'gradient', 'typography']);
const COLOR_SPACES = new Set(['srgb', 'srgb-linear', 'hsl', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'display-p3', 'a98-rgb',
  'prophoto-rgb', 'rec2020', 'xyz-d65', 'xyz-d50']);
const shapeFault = (type, v) => {
  if (type === 'color') {
    if (!plain(v)) return 'a colour is an object of its colour space and components in DTCG 2025.10, never text';
    if (!COLOR_SPACES.has(v.colorSpace)) return `its colour space ${JSON.stringify(v.colorSpace)} is not one DTCG names`;
    if (!Array.isArray(v.components) || v.components.length !== 3 || !v.components.every((c) => typeof c === 'number' || c === 'none')) return 'a colour has three components, each a number or none';
    if ('alpha' in v && (typeof v.alpha !== 'number' || v.alpha < 0 || v.alpha > 1)) return 'its alpha is a number from 0 to 1';
    return null;
  }
  if (type === 'dimension') return plain(v) && typeof v.value === 'number' && ['px', 'rem'].includes(v.unit) ? null : 'a dimension is a number with px or rem as its unit';
  if (type === 'duration') return plain(v) && typeof v.value === 'number' && ['ms', 's'].includes(v.unit) ? null : 'a duration is a number with ms or s as its unit';
  if (type === 'number') return typeof v === 'number' ? null : 'a number token holds a number';
  if (type === 'cubicBezier') return Array.isArray(v) && v.length === 4 && v.every((n) => typeof n === 'number') ? null : 'a cubic Bézier is four numbers';
  return null;
};

export function dtcgFindings(tokens = {}, file = 'tokens.json') {
  const out = [], at = (path) => { let x = tokens; for (const k of path) x = plain(x) ? x[k] : undefined; return x; };
  const say = (kind, path, says) => out.push({ kind, file, token: dotted(path), says });
  // The type a token is read as: its own, else the nearest group's, else the token it refers to.
  const typeOf = (path, seen = new Set()) => {
    const leaf = at(path);
    if (leaf?.$type) return leaf.$type;
    for (let i = path.length - 1; i > 0; i--) { const g = at(path.slice(0, i)); if (g?.$type) return g.$type; }
    const ref = refPath(leaf?.$value);
    if (!ref || seen.has(dotted(path))) return null;
    seen.add(dotted(path));
    return at(ref) && '$value' in at(ref) ? typeOf(ref, seen) : null;
  };
  const refTarget = (path) => {
    const seen = new Set([dotted(path)]);
    let ref = refPath(at(path)?.$value);
    while (ref) {
      const t = at(ref);
      if (!plain(t) || !('$value' in t)) return { broken: dotted(ref) };
      if (seen.has(dotted(ref))) return { loop: dotted(ref) };
      seen.add(dotted(ref));
      ref = refPath(t.$value);
    }
    return {};
  };
  const walk = (node, path) => {
    for (const [key, value] of Object.entries(node)) {
      if (key.startsWith('$')) continue;
      const p = [...path, key];
      if (/[{}.]/.test(key)) say('export-format', p, `the name ${JSON.stringify(key)} holds a character DTCG keeps for references ({, } or .)`);
      if (!plain(value)) { say('export-format', p, 'is neither a token (an object with $value) nor a group'); continue; }
      if (!('$value' in value)) { walk(value, p); continue; }
      if (value.$type && !DTCG_TYPES.has(value.$type)) say('export-format', p, `its type ${JSON.stringify(value.$type)} is not one DTCG defines`);
      const ref = refPath(value.$value);
      if (ref) {
        const t = refTarget(p);
        if (t.broken) say('export-broken-ref', p, `refers to {${t.broken}}, which is no token of the file`);
        else if (t.loop) say('export-broken-ref', p, `its references go round in a loop through {${t.loop}}`);
        continue;
      }
      const type = typeOf(p);
      if (!type) { say('export-format', p, 'has no type: none of its own, of a group around it or of a token it refers to'); continue; }
      const fault = DTCG_TYPES.has(type) ? shapeFault(type, value.$value) : null;
      if (fault) say('export-format', p, `${fault} (it holds ${JSON.stringify(value.$value)})`);
    }
  };
  if (plain(tokens)) walk(tokens, []);
  else out.push({ kind: 'export-format', file, says: 'is not a JSON object of tokens' });
  return out;
}

// --- Style Dictionary: the same tree with `value` (and `type`, `comment`), references as {a.b}, one mode.
function styleDictionaryFindings(tokens, file, text) {
  const out = [], read = parse(text), say = (kind, token, says) => out.push({ kind, file, ...(token ? { token } : {}), says });
  if (read.error || !plain(read.value)) return [{ kind: 'export-format', file, says: `is not JSON Style Dictionary can read${read.error ? `: ${read.error}` : ''}` }];
  const found = new Map();
  const walk = (node, path) => {
    for (const [key, value] of Object.entries(node)) {
      if (path.length === 0 && key === '$metadata') continue;
      const p = [...path, key];
      if (!plain(value)) { say('export-format', dotted(p), 'is neither a token (an object with value) nor a group'); continue; }
      if ('value' in value) found.set(dotted(p), value.value); else walk(value, p);
    }
  };
  walk(read.value, []);
  for (const [token, v] of found) {
    for (const m of String(typeof v === 'string' ? v : '').matchAll(/\{([^}]+)\}/g)) if (!found.has(m[1])) say('export-broken-ref', token, `refers to {${m[1]}}, which is no token of the file`);
  }
  const names = valueNames(tokens) ?? AS_IS;
  for (const { path, leaf } of leaves(tokens)) {
    const token = dotted(path), here = dotted(names.path(path)), want = names.text(tokenText(leaf.$value));
    if (!found.has(here)) say('export-lost', token, 'is a token of the dictionary the file does not carry');
    else if (!same(found.get(here), want)) say('export-changed', token, `holds ${JSON.stringify(found.get(here))}, where the dictionary holds ${JSON.stringify(want)}`);
  }
  return out;
}

// --- Tokens Studio: a set per collection, a set per other mode with what differs, themes choosing them.
function tokensStudioFindings(tokens, file, text) {
  const out = [], read = parse(text), say = (kind, token, says, mode) => out.push({ kind, file, ...(token ? { token } : {}), ...(mode ? { mode } : {}), says });
  if (read.error || !plain(read.value)) return [{ kind: 'export-format', file, says: `is not JSON Tokens Studio can read${read.error ? `: ${read.error}` : ''}` }];
  const doc = read.value, sets = new Map();
  for (const [name, set] of Object.entries(doc)) {
    if (name.startsWith('$')) continue;
    const values = new Map();
    const walk = (node, path) => {
      for (const [key, value] of Object.entries(node ?? {})) {
        const p = [...path, key];
        if (!plain(value)) { say('export-format', `${name}:${dotted(p)}`, 'is neither a token (an object with value) nor a group'); continue; }
        if ('value' in value) values.set(dotted(p), value.value); else walk(value, p);
      }
    };
    if (!plain(set)) { say('export-format', name, 'is a set that is not an object of tokens'); continue; }
    walk(set, []);
    sets.set(name, values);
  }
  for (const theme of Array.isArray(doc.$themes) ? doc.$themes : doc.$themes == null ? [] : [null]) {
    if (!plain(theme) || !theme.name || !plain(theme.selectedTokenSets)) { say('export-format', null, 'has a theme with no name or no sets chosen'); continue; }
    for (const s of Object.keys(theme.selectedTokenSets)) if (!sets.has(s)) say('export-format', null, `its theme ${JSON.stringify(theme.name)} turns on the set ${JSON.stringify(s)}, which the file does not have`);
  }
  for (const s of doc.$metadata?.tokenSetOrder ?? []) if (!sets.has(s)) say('export-format', null, `its set order names ${JSON.stringify(s)}, which the file does not have`);
  const every = new Set([...sets.values()].flatMap((m) => [...m.keys()]));
  for (const [name, values] of sets) for (const [token, v] of values) {
    for (const m of String(typeof v === 'string' ? v : '').matchAll(/\{([^}]+)\}/g)) if (!every.has(m[1])) say('export-broken-ref', `${name}:${token}`, `refers to {${m[1]}}, which no set of the file holds`);
  }
  const names = valueNames(tokens) ?? AS_IS, said = (v) => names.text(tokenText(v));
  for (const { path, leaf } of leaves(tokens)) {
    const token = dotted(path), here = dotted(names.path(path)), col = extOf(leaf).collection || 'global', base = sets.get(col);
    if (!base?.has(here)) { say('export-lost', token, `is a token of the dictionary the set ${JSON.stringify(col)} does not carry`); continue; }
    if (!same(base.get(here), said(leaf.$value))) say('export-changed', token, `holds ${JSON.stringify(base.get(here))}, where the dictionary holds ${JSON.stringify(said(leaf.$value))}`);
    for (const [mode, v] of otherModes(leaf)) {
      const set = sets.get(`${col}/${mode}`);
      if (!set?.has(here)) say('export-mode-lost', token, `its value in ${mode} is in no set (${col}/${mode})`, mode);
      else if (!same(set.get(here), said(v))) say('export-changed', token, `holds ${JSON.stringify(set.get(here))} in ${mode}, where the dictionary holds ${JSON.stringify(said(v))}`, mode);
    }
  }
  return out;
}

// Each value of a stylesheet that is the words of a reference ("{color.brand}"): text to whatever reads the file, so the
// colour or size is lost with no error. Read from the file alone, whatever the dictionary says. → [{ name, ref }]
const refWords = (text) => [...String(text).matchAll(/^\s*((?:--|\$)?[A-Za-z0-9_-]+):\s*"\{([^{}"]+)\}"\s*[;,]/gm)].map((m) => ({ name: m[1], ref: m[2] }));
// The characters a rule is read by, hidden while they stand in a quoted string, and put back in the value read.
const HIDDEN = { '{': '\u0001', '}': '\u0002', ';': '\u0003' };
const hideInStrings = (text) => text.replace(/"(?:[^"\\]|\\.)*"/g, (s) => s.replace(/[{};]/g, (c) => HIDDEN[c]));
const shown = (text) => Object.entries(HIDDEN).reduce((t, [c, h]) => t.replaceAll(h, c), text);

// --- CSS: :root holds every token's first mode, a block per other mode holds what differs in it.
function cssFindings(tokens, file, text) {
  const out = [], say = (kind, token, says, mode) => out.push({ kind, file, ...(token ? { token } : {}), ...(mode ? { mode } : {}), says });
  const bare = hideInStrings(String(text).replace(/\/\*[\s\S]*?\*\//g, ''));
  const blocks = new Map();
  for (const m of bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = m[1].trim(), decls = blocks.get(selector) ?? new Map();
    for (const d of m[2].matchAll(/(--[A-Za-z0-9_-]+)\s*:\s*([^;]+);/g)) decls.set(d[1], shown(d[2].trim()));
    blocks.set(selector, decls);
  }
  const declared = new Set([...blocks.values()].flatMap((d) => [...d.keys()]));
  for (const [selector, decls] of blocks) for (const [name, v] of decls) {
    for (const r of v.matchAll(/var\(\s*(--[A-Za-z0-9_-]+)/g)) if (!declared.has(r[1])) say('export-broken-ref', name, `uses ${r[1]} (in ${selector}), which no rule of the file declares`);
  }
  for (const w of refWords(text)) say('export-broken-ref', w.name, `holds the words {${w.ref}}, not the token they name: nothing reads them as a value`);
  const model = stylesheetModel(tokens), { rows, at, dropped, left } = model;
  const refName = (p) => `var(--${at(p).name})`;
  const root = blocks.get(':root') ?? new Map();
  for (const token of dropped) say('export-lost', token, 'has no variable: its CSS name is another token\'s, or it has none');
  for (const { token, why } of left) say('export-broken-ref', token, `has no variable: ${why}`);
  for (const r of rows) {
    const want = cssValueText(r.value, r.type, refName), has = root.get(`--${r.name}`);
    if (has == null) say('export-lost', dotted(r.path), `is a token of the dictionary :root does not declare (--${r.name})`);
    else if (has !== want) say('export-changed', dotted(r.path), `--${r.name} is ${has}, where the dictionary holds ${want}`);
    else if (unreadColour(r.value, has)) say('export-format', dotted(r.path), `--${r.name} is ${has}, which no browser reads as a colour`);
  }
  for (const { on, own } of modeBlocks(model)) {
    const selector = on.map(([c, m]) => modeSelector(c, m)).join(''), mode = on.map(([, m]) => m).join(' and '), block = blocks.get(selector) ?? new Map();
    for (const { row: r, value, type } of own) {
      const want = cssValueText(value, type, refName), has = block.get(`--${r.name}`);
      if (has == null) say('export-mode-lost', dotted(r.path), `its value in ${mode} is not declared in ${selector}`, mode);
      else if (has !== want) say('export-changed', dotted(r.path), `--${r.name} is ${has} in ${mode}, where the dictionary holds ${want}`, mode);
      else if (unreadColour(value, has)) say('export-format', dotted(r.path), `--${r.name} is ${has} in ${mode}, which no browser reads as a colour`, mode);
    }
  }
  return out;
}

// --- SCSS: a $variable per token, each after the ones it uses, and a map of maps per collection with modes.
function scssFindings(tokens, file, text) {
  const out = [], say = (kind, token, says, mode) => out.push({ kind, file, ...(token ? { token } : {}), ...(mode ? { mode } : {}), says });
  const set = new Map(), order = [];
  for (const m of String(text).matchAll(/^\$([A-Za-z0-9_-]+):\s*(.+);\s*$/gm)) { set.set(m[1], m[2].trim()); order.push(m[1]); }
  const seen = new Set();
  for (const name of order) {
    const v = set.get(name).replace(/"(?:[^"\\]|\\.)*"/g, '""');
    for (const r of v.matchAll(/\$([A-Za-z0-9_-]+)/g)) {
      if (!set.has(r[1])) say('export-broken-ref', `$${name}`, `uses $${r[1]}, which the file never sets`);
      else if (!seen.has(r[1])) say('export-broken-ref', `$${name}`, `uses $${r[1]} before the file sets it, which SCSS refuses`);
    }
    seen.add(name);
  }
  for (const w of refWords(text)) say('export-broken-ref', w.name, `holds the words {${w.ref}}, not the token they name: nothing reads them as a value`);
  const { rows, at, dropped, left, collections, literal } = stylesheetModel(tokens);
  const refName = (p) => `$${at(p).name}`;
  for (const token of dropped) say('export-lost', token, 'has no variable: its name is another token\'s, or it has none');
  for (const { token, why } of left) say('export-broken-ref', token, `has no variable: ${why}`);
  for (const r of rows) {
    const want = scssValueText(r.value, r.type, refName), has = set.get(r.name);
    if (has == null) say('export-lost', dotted(r.path), `is a token of the dictionary the file does not set ($${r.name})`);
    else if (has !== want) say('export-changed', dotted(r.path), `$${r.name} is ${has}, where the dictionary holds ${want}`);
    else if (unreadColour(r.value, has)) say('export-format', dotted(r.path), `$${r.name} is ${has}, which no browser reads as a colour`);
  }
  for (const [col, names] of collections) {
    const map = `$${slug(col ?? 'mode')}-modes`, at = String(text).indexOf(`${map}: (`);
    const body = at < 0 ? '' : String(text).slice(at, String(text).indexOf('\n);', at));
    for (const mode of names) {
      const from = body.indexOf(`\n  ${slug(mode)}: (\n`);
      if (from < 0) { say('export-mode-lost', null, `${map} has no entry for ${mode}`, mode); continue; }
      const entry = new Map([...body.slice(from, body.indexOf('\n  ),', from)).matchAll(/^ {4}([A-Za-z0-9_-]+): (.*),$/gm)].map((m) => [m[1], m[2]]));
      for (const r of mapRows(rows, col)) {
        const { value, type } = literal(r, mode), want = scssValueText(value, type, refName), has = entry.get(r.name);
        if (has == null) say('export-mode-lost', dotted(r.path), `its value in ${mode} is not in ${map}`, mode);
        else if (has !== want) say('export-changed', dotted(r.path), `${r.name} is ${has} in ${mode} (${map}), where the dictionary holds ${want}`, mode);
      }
    }
  }
  return out;
}

// --- WordPress: theme.json's presets and custom values, a style variation per other look a site switches to.
const WP_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
function wordpressFindings(tokens, files) {
  const out = [], themeFile = files.find((f) => f.file === 'wordpress/theme.json');
  const say = (kind, file, token, says, mode) => out.push({ kind, file, ...(token ? { token } : {}), ...(mode ? { mode } : {}), says });
  const read = (f) => {
    const r = parse(f.text);
    if (r.error || !plain(r.value)) { say('export-format', f.file, null, `is not JSON WordPress can read${r.error ? `: ${r.error}` : ''}`); return null; }
    const doc = r.value;
    if (doc.version !== 3) say('export-format', f.file, null, `says version ${JSON.stringify(doc.version)}, where theme.json is version 3`);
    if (!plain(doc.settings)) { say('export-format', f.file, null, 'has no settings'); return doc; }
    for (const [group, key, field] of WP_PRESETS) {
      const list = doc.settings[group]?.[key];
      if (list == null) continue;
      if (!Array.isArray(list)) { say('export-format', f.file, null, `settings.${group}.${key} is not a list of presets`); continue; }
      const slugs = new Set();
      for (const p of list) {
        const where = `settings.${group}.${key}`;
        if (!plain(p) || typeof p.slug !== 'string' || !WP_SLUG.test(p.slug)) { say('export-format', f.file, null, `${where} has a preset whose slug is not lowercase words joined by dashes (${JSON.stringify(p?.slug)})`); continue; }
        if (slugs.has(p.slug)) say('export-format', f.file, null, `${where} has the slug ${p.slug} twice, and WordPress keeps one`);
        slugs.add(p.slug);
        if (typeof p.name !== 'string' || !p.name) say('export-format', f.file, null, `${where}: ${p.slug} has no name, which the Site Editor shows`);
        if (p[field] == null || p[field] === '') say('export-format', f.file, null, `${where}: ${p.slug} has no ${field}`);
      }
    }
    // Every custom value is text or a number: WordPress writes each as a CSS variable, and its schema refuses the rest.
    const customs = (node, path) => {
      for (const [k, v] of Object.entries(node ?? {})) {
        if (plain(v)) customs(v, [...path, k]);
        else if (typeof v !== 'string' && typeof v !== 'number') say('export-format', f.file, [...path, k].join('.'), `is ${JSON.stringify(v)} under settings.custom, where WordPress takes only text or a number`);
      }
    };
    customs(doc.settings.custom, []);
    return doc;
  };
  if (!themeFile) return [{ kind: 'export-lost', file: 'wordpress/theme.json', says: 'is not among the files written' }];
  const doc = read(themeFile);
  if (!doc) return out;
  const want = wordpressTheme(tokens);
  const listOf = { color: ['color', 'palette'], 'font-size': ['typography', 'fontSizes'], 'font-family': ['typography', 'fontFamilies'], spacing: ['spacing', 'spacingSizes'], 'border-radius': ['border', 'radiusSizes'], shadow: ['shadow', 'presets'] };
  const customAt = (names) => {
    let at = doc.settings?.custom;
    for (const n of names) {
      if (!plain(at)) return undefined;
      const key = Object.keys(at).find((k) => wpKebab(k) === n);
      if (key == null) return undefined;
      at = at[key];
    }
    return at;
  };
  for (const { path, leaf } of leaves(tokens)) {
    const token = dotted(path), ref = want.refs[token];
    if (!ref) continue;
    const preset = /^var:preset\|([a-z-]+)\|(.+)$/.exec(ref), custom = /^var\(--wp--custom--(.+)\)$/.exec(ref);
    if (preset) {
      const [g, k] = listOf[preset[1]] ?? [];
      const p = (doc.settings?.[g]?.[k] ?? []).find((x) => x?.slug === preset[2]) ?? null;
      if (!p) { say('export-lost', themeFile.file, token, `has no ${preset[1]} preset (${preset[2]})`); continue; }
      if (leaf.$type === 'color') {
        const v = tokenText(resolveValue(tokens, leaf.$value));
        if (!same(p.color, v)) say('export-changed', themeFile.file, token, `its colour preset ${preset[2]} is ${JSON.stringify(p.color)}, where the dictionary holds ${JSON.stringify(v)}`);
      }
    } else if (custom && customAt(custom[1].split('--')) === undefined) say('export-lost', themeFile.file, token, `is not under settings.custom (--wp--custom--${custom[1]})`);
  }
  // Each other look a site switches to (a mode that is no screen width) is a style variation, when anything differs.
  const variations = wordpressFiles(tokens).variations;
  for (const v of variations) {
    const f = files.find((x) => x.file === `wordpress/${v.file}`);
    if (!f) { say('export-mode-lost', `wordpress/${v.file}`, null, `the look ${v.mode} has no style variation`, v.mode); continue; }
    read(f);
  }
  return out;
}

// --- Every format: no value of a file is none. Read from the file alone, so whatever left it there is caught, known or not:
// a value that is only that (isUnread), and the word anywhere in a value the format reads as one of its own (a typed
// token's, a stylesheet's outside its quotes) or in one made of nothing but amounts ("0 NaNpx"), never in a text that
// says it ("Nothing undefined here").
const NONE = /(?<![\w-])[-+]?(?:NaN|undefined|null|Infinity)(?:px|rem|em|ms|s|%)?(?![\w-])|#\w*NaN|\[object \w+\]/;
const amounts = (v) => v.trim().split(/[\s,/]+/).every((w) => /^[-+.#\d]/.test(w) || NONE.test(w));
// What a file says about a token rather than its value: never read as one.
const ABOUT = new Set(['$description', 'description', 'comment', 'name', 'label', 'title', '$deprecated', 'deprecated', 'collection', 'code', 'styles', 'type', '$type']);
const readable = (v) => (v == null ? 'nothing' : JSON.stringify(v));
function unreadFindings({ file, text, format }) {
  const out = [], say = (token, v) => out.push({ kind: 'export-unread', file, ...(token ? { token } : {}), says: `holds ${readable(v)}, which is no value` });
  if (format === 'css' || format === 'scss') {
    const bare = hideInStrings(String(text).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''));
    for (const m of bare.matchAll(/^\s*((?:--|\$)?[A-Za-z0-9_-]+):\s*([^;(][^;]*|[^;]*?)[;,]\s*$/gm)) {
      const v = shown(m[2]).trim(), own = v.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/var\([^)]*\)|\$[\w-]+/g, 'x');
      const words = v.replace(/^"|"$/g, '');   // a value with no type is written in quotes, whatever it holds
      if (!v || NONE.test(own) || isUnread(words) || (amounts(words) && NONE.test(words))) say(m[1], v);
    }
    return out;
  }
  const doc = parse(text).value;
  const walk = (node, path, typed) => {
    if (plain(node) || Array.isArray(node)) {
      const own = typed || (plain(node) && typeof (node.$type ?? node.type) === 'string');
      for (const [k, v] of Object.entries(node)) if (!(ABOUT.has(k) && typeof v !== 'object')) walk(v, [...path, k], own);
    } else if (node == null || isUnread(node) || (typeof node === 'string' && (typed || amounts(node)) && !/^\{[^{}]+\}$/.test(node) && NONE.test(node))) say(dotted(path.filter((k) => !/^\$?value$/.test(k))), node);
  };
  walk(doc, [], false);
  return out;
}

export function exportFindings(tokens = {}, files = []) {
  const out = files.flatMap(unreadFindings);
  for (const f of files) {
    if (f.format === 'json') {
      const r = parse(f.text);
      out.push(...(r.error ? [{ kind: 'export-format', file: f.file, says: `is not JSON: ${r.error}` }] : dtcgFindings(r.value, f.file)));
    }
    if (f.format === 'style-dictionary') out.push(...styleDictionaryFindings(tokens, f.file, f.text));
    if (f.format === 'tokens-studio') out.push(...tokensStudioFindings(tokens, f.file, f.text));
    if (f.format === 'css') out.push(...cssFindings(tokens, f.file, f.text));
    if (f.format === 'scss') out.push(...scssFindings(tokens, f.file, f.text));
  }
  const wp = files.filter((f) => f.format === 'wordpress');
  if (wp.length) out.push(...wordpressFindings(tokens, wp));
  return noteFired('export-check.mjs', out);
}

// Two values of one token, the list's own text and the dictionary's: a colour by the colour it is, a number by its
// amount (a size with no unit is in px), an easing by its four numbers, and anything else as it is written.
const amount = (s) => /^(-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?)(px|ms)?$/i.exec(s);
function sameText(raw, value) {
  const a = String(raw).trim(), t = tokenText(value), b = Array.isArray(t) ? t.join(', ') : plain(t) ? JSON.stringify(t) : String(t).trim();
  if (a === b || a.toLowerCase() === b.toLowerCase() || sameColor(a, b)) return true;
  const x = amount(a), y = amount(b);
  if (x && y) return Math.abs(Number(x[1]) - Number(y[1])) < 1e-3;
  if (Array.isArray(t)) return same((a.match(/-?[\d.]+/g) ?? []).map(Number), t);
  return false;
}
// Whether a value's references all end in this mode: each token on the way has one value, or one for the mode by its name.
function endsIn(tokens, value, mode) {
  const at = (path) => path.reduce((n, k) => (plain(n) && Object.hasOwn(n, k) ? n[k] : undefined), tokens);
  for (let v = value, n = 0; n < 16; n++) {
    const ref = refPath(v); if (!ref) return true;
    const leaf = at(ref), modes = plain(leaf) && '$value' in leaf ? modesOf(leaf) : null;
    if (!plain(leaf) || !('$value' in leaf) || (modes && !Object.hasOwn(modes, mode))) return false;
    v = modes ? modes[mode] : leaf.$value;
  }
  return false;
}
// The dictionary against the list it was made from: what the Tokens page's table shows is what the files are written from.
// Every format is written from the dictionary, so what is wrong here is wrong in each (every).
function sourceFindings(allVars, tokens, told) {
  const out = [], byName = new Map(), file = 'tokens.json';
  for (const { path, leaf } of leaves(tokens)) byName.set(path.join('/'), leaf);
  for (const v of allVars) {
    const key = pathOf(v.figma).join('/'), leaf = byName.get(key), token = key.replaceAll('/', '.');
    if (told.has(v.figma) || !key) continue;
    if (!leaf) { out.push({ kind: 'export-lost', file, token, says: 'is a token of the system the files do not carry', every: true }); continue; }
    ((v.modes ?? []).length ? v.modes : ['Value']).forEach((mode, i) => {
      const raw = v.values?.[i]; if (raw == null || typeof raw === 'object' || isUnread(raw)) return;
      const value = modesOf(leaf)?.[mode] ?? leaf.$value;
      if (refPath(value) && !endsIn(tokens, value, mode)) return;   // a mode only the page's own choice settles
      const has = resolveValue(tokens, value, mode);
      if (!sameText(raw, has)) out.push({ kind: 'export-changed', file, token, mode, says: `holds ${JSON.stringify(tokenText(has))} in ${mode}, where the system has ${JSON.stringify(raw)}`, every: true });
    });
  }
  return noteFired('export-check.mjs', out, { kinds: ['export-lost', 'export-changed'] });
}

// A theme's values against the system's own list: one that is none where the system has one would be left out of every file
// (fromVariables), so it is a fault of the theme, never a token missing with nothing said. own: the system's list, the
// theme's made from it, in the same order.
export function themeFaults(allVars = [], own = []) {
  return allVars.flatMap((v, n) => (v.values ?? []).flatMap((x, i) => (isUnread(x) && !isUnread(own[n]?.values?.[i])
    ? [{ kind: 'export-unread', file: 'tokens.json', token: pathOf(v.figma).join('.'), mode: v.modes?.[i], says: `is ${readable(x)} in this theme, which is no value`, every: true }] : [])));
}

// The file each of the menu's formats is, as the checks above know it (exportFiles' own keys).
const OF_PAGE = { css: ['tokens.css', 'css'], scss: ['_tokens.scss', 'scss'], dtcg: ['tokens.json', 'json'], styleDictionary: ['style-dictionary.json', 'style-dictionary'],
  tokensStudio: ['tokens-studio.json', 'tokens-studio'], wordpress: ['wordpress/theme.json', 'wordpress'] };
const OURS = new Set(['export-unread', 'export-changed', 'export-lost', 'export-mode-lost']);
export function exportFaults(allVars = [], out = {}, opts = {}) {
  const { tokens, dropped, unread } = fromVariables(allVars, opts), sheet = stylesheetModel(tokens);
  const files = Object.entries(OF_PAGE).filter(([k]) => out[k]).map(([k, [file, format]]) => ({ file, format, text: typeof out[k] === 'string' ? out[k] : JSON.stringify(out[k]) }));
  // The page offers the theme.json alone, and says it is each token's first mode.
  const found = exportFindings(tokens, files).filter((f) => !(f.kind === 'export-mode-lost' && f.file.startsWith('wordpress/')));
  // What a stylesheet leaves out is said in the menu already, with why (sheetNotes).
  const told = new Set([...sheet.dropped, ...sheet.left.map((l) => l.token)]);
  const all = [...sourceFindings(allVars, tokens, new Set([...dropped, ...unread])), ...found.filter((f) => !(/css$/.test(f.file) && told.has(f.token) && f.kind !== 'export-unread'))];
  return { faults: all.filter((f) => OURS.has(f.kind)), notes: all.filter((f) => !OURS.has(f.kind)) };
}

// The lines a run prints: each finding with its file and token, at most `max`, and how many more.
export function findingLines(findings = [], max = 12) {
  if (!findings.length) return [];
  const lines = findings.slice(0, max).map((f) => `   ✗ ${f.file}${f.token ? `: ${f.token}` : ''} ${f.says}`);
  if (findings.length > max) lines.push(`   … and ${findings.length - max} more`);
  return [`⚠️  ${findings.length} thing${findings.length === 1 ? '' : 's'} in the files written would not reach the tool reading them as the tokens are:`, ...lines];
}
