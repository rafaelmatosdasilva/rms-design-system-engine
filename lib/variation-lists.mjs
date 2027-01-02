// variation-lists.mjs - which tokens each variation of a system may change, and where one reaches past that.
//
// A variation is one thing a system can be switched to: a brand, light or dark, more contrast, a density, less motion, a
// language, a screen size. The engine knew which exist, whether each is complete and which draw right together, and
// nothing said what each is for, so a dark mode that changes a padding or a density that changes a colour went unsaid
// until somebody saw it. Each variation gets a list here: the kinds of token it may set again. The list is read from
// the system (what switches the variation says what it is for) unless the team wrote one, and what is outside it is a
// question for the team, never an edit. Where nothing says what a variation is for, that is said instead of a list.
//
//   KINDS     colour, shadow, opacity, size, weight, font, motion, text: what a token holds, told from its value
//   PURPOSES  what a variation is for: brand, mode (light and dark), contrast, density, motion, locale, screen
//
//   variation-outside   it sets a token its list leaves out
//   variation-raw       it writes a value by hand where the base points at a token, and the rest of it points at tokens
//   variation-repoints  it points a token at one made for another job (a text colour at a background), which the base does not
//   variation-renames   it sets a name the system does not have, one slip away from one it does
//   variation-order     the stylesheet applies two variations in the other order than the team wrote
//
// A team writes its own list in ds-config.json, by a variation's name or by what it is for, and both are read by name:
//   "variations": { "lists": { "dark": { "may": ["colour", "--acme-logo-*"], "never": ["--acme-brand-*"], "byHand": true } },
//                   "order": ["brand", "mode"] }        (the last one wins) · "variations": false turns it off
//
// It reads the theme's stylesheets, each brand's own, the token files with a file for each variation, and Figma's modes
// and brands. Each side is read alone, so a token is named as whoever changes it names it.
//
//   variationsOf(ROOT, cfg)                 → { lists, findings, kept, unclear, meets, could, wrong }
//   variationLists(ROOT, cfg)               → the lists alone, for any module that asks what may change
//       { key, name, purpose, from: 'team'|'system'|'unclear', why, may, names, never, byHand, changes: { kind: n }, tokens, sides: ['code'|'figma'] }
//   mayChange(list, token, { value, kind }) → true | false | null (nothing says)
//   readVariations(sides, { stated })       → the same answer from what was read, pure
//   variationLines(result, { top, all })    → the lines a run prints
import { existsSync, readFileSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { conditionsOf } from './change-reach.mjs';
import { loadCssSources, walkCss, specificity, VAR_NAME } from './css-source.mjs';
import { splitTop } from './css-blocks.mjs';
import { allModes, loadModes } from './mode-resolver.mjs';
import { parseColor, sameValue } from './css-values.mjs';
import { tokenText } from './dtcg.mjs';
import { tokenFilesOf, readJsonLines } from './token-file-check.mjs';
import { knownTokens, roleOf, JOB, KIN } from './token-layers.mjs';
import { varRoleOf, ofAComponent } from './var-roles.mjs';
import { brandList } from './figma-brands.mjs';
import { themeParts, keyOf } from './theme-parts.mjs';
import { resolveNamingSpec, tokenToVar } from './naming-convention.mjs';
import { slashed } from './shown-path.mjs';
import { noteFired } from './check-fires.mjs';

export const KINDS = ['colour', 'shadow', 'opacity', 'size', 'weight', 'font', 'motion', 'text'];
// What each purpose may set. A kind is left in where good systems do set it (a shadow in dark, a border's width for more
// contrast), so what is left out is plain. A brand is there to change whatever the system has.
export const PURPOSES = {
  brand: { may: KINDS, says: 'a brand' },
  mode: { may: ['colour', 'shadow', 'opacity', 'weight'], says: 'light or dark' },
  contrast: { may: ['colour', 'shadow', 'opacity', 'size', 'weight'], says: 'contrast' },
  density: { may: ['size', 'weight', 'shadow'], says: 'density' },
  motion: { may: ['motion', 'size', 'opacity'], says: 'motion' },
  locale: { may: ['font', 'size', 'weight', 'text'], says: 'a language' },
  screen: { may: ['size', 'weight', 'font', 'shadow', 'motion'], says: 'a screen size' },
};
export const VARIATION_KINDS = ['variation-outside', 'variation-raw', 'variation-repoints', 'variation-renames', 'variation-order'];
export const KEPT_CHECK = 'variation';
export const keptWhat = (f) => `${f.token} in ${f.variation} ${f.says}`;

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (xs, n = 4) => { const s = xs.slice(0, n), more = xs.length - s.length; return more ? `${s.join(', ')} and ${more} more` : s.length > 1 ? `${s.slice(0, -1).join(', ')} and ${s.at(-1)}` : s.join(''); };
// Each kind as a sentence says it: several of it, and one.
const SAYS = { colour: ['colours', 'a colour'], shadow: ['shadows', 'a shadow'], opacity: ['opacity', 'an opacity'], size: ['sizes', 'a size'], weight: ['font weights', 'a font weight'], font: ['fonts', 'a font'], motion: ['motion', 'a motion value'], text: ['text', 'a text'], other: ['other tokens', 'another token'] };
const some = (k) => SAYS[k]?.[0] ?? k, aKind = (k) => SAYS[k]?.[1] ?? k;
const counted = (k, n) => `${n} ${n === 1 ? aKind(k).replace(/^(an?|another) /, k === 'other' ? 'other ' : '') : k === 'motion' ? 'motion values' : k === 'text' ? 'texts' : k === 'opacity' ? 'opacities' : some(k)}`;
const wordsIn = (s) => String(s ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const squash = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '');

// ── What a token holds ─────────────────────────────────────────────────────────────────────────────────────────────
const POINTS = /\bvar\(|^\{[^{}]+\}$/;
// A file's name that says it is for the whole system.
const EVERYONES = /^(base|core|default|shared|common|index)$/i;
const OWN = new RegExp(`^${VAR_NAME}$`);
const PURE = /^var\(\s*(--[\w-]+)\s*(?:,[\s\S]*)?\)$/;
const NOTHING = /^(none|0|inherit|initial|unset|revert|auto|normal|currentcolor|transparent)$/i;
const has = (name, re) => wordsIn(name).some((w) => re.test(w));
// A number in Figma is written with px whatever it is for, so only its scopes or its name say which kind it is.
const LENGTHS = /^(width|height|size|sizes|sizing|space|spacing|gap|padding|margin|inset|radius|radii|corner|border|stroke|thickness|leading|breakpoint|min|max)$/;
const numberKind = (name, scopes) => {
  const said = (scopes ?? []).filter((x) => x !== 'ALL_SCOPES');
  if (said.length) return said.every((x) => x === 'OPACITY') ? 'opacity' : said.every((x) => x === 'FONT_WEIGHT' || x === 'FONT_STYLE') ? 'weight' : said.every((x) => x === 'EFFECT_FLOAT') ? 'shadow' : 'size';
  return has(name, /^shadow$/) ? 'shadow' : has(name, /^(opacity|alpha)$/) ? 'opacity' : has(name, /^weight$/) ? 'weight' : has(name, /^(duration|delay)$/) ? 'motion' : has(name, LENGTHS) ? 'size' : null;
};
function literalKind(name, value, figma = null, scopes = null) {
  if (figma === 'COLOR') return 'colour';
  if (figma === 'FLOAT') return numberKind(name, scopes);
  if (value == null || value === '') return null;
  const v = String(value).trim();
  if (/^-?[\d.]+m?s\b/.test(v) || /^(cubic-bezier|steps|linear)\(/.test(v) || /^(ease(-in)?(-out)?|linear)$/.test(v)) return 'motion';
  if (parseColor(v) || /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark|(repeating-)?(linear|radial|conic)-gradient)\(/i.test(v)) return 'colour';
  if (/^\d+(\.\d+)?(deg)?[\s,]+\d+(\.\d+)?%?[\s,]+\d+(\.\d+)?%?$/.test(v) && !/\.\d+\s/.test(v.split(/[\s,]+/)[0])) return 'colour';   // channels alone: 222 47% 11%
  if ((v.match(/-?[\d.]+(px|rem|em)\b|(?:^|\s)0(?=\s)/g) ?? []).length >= 2 && /#[0-9a-f]{3,8}\b|\b(rgb|hsl|oklch|color)/i.test(v)) return 'shadow';
  if (/^-?[\d.]+%?$/.test(v)) {
    if (has(name, /^(opacity|alpha)$/)) return 'opacity';
    if (has(name, /^weight$/)) return 'weight';
    if (has(name, /^(duration|delay)$/)) return 'motion';
    return v !== '0' && (v.endsWith('%') || has(name, /^(leading|height|lineheight|scale|size|space|spacing|gap|padding|radius)$/)) ? 'size' : null;
  }
  if (/^-?[\d.]+(px|r?em|ch|ex|r?lh|pt|d?v[whib]|svh|lvh)$/i.test(v) || /^(calc|clamp|min|max)\(/i.test(v)) return 'size';
  if (has(name, /^(font|family|typeface)$/) && /[a-z]{3}/i.test(v)) return 'font';
  return /^(["']).*\1$/.test(v) || figma === 'STRING' ? 'text' : null;
}

// ── What a variation is for ────────────────────────────────────────────────────────────────────────────────────────
// The words that say it, in what switches it (data-density) or in what it is switched to (compact).
const SAID = [
  ['contrast', /^(contrast|hc)$/], ['motion', /^(motion|animations?)$/],
  ['density', /^(density|compact|comfortable|cosy|cozy|condensed|spacious|dense)$/],
  ['locale', /^(lang|language|locale|dir|direction|script|rtl|ltr)$/],
  ['mode', /^(dark|light|night|day|dim)$/],
  ['screen', /^(breakpoints?|device|viewport|screen|phone|mobile|tablet|desktop|laptop)$/],
  ['brand', /^(brands?|themes?|skins?|tenants?)$/],
];
const PLAIN = /^(theme|themes|mode|modes|scheme|color|colors|colour|colours|ui|style|is|data|more|less|no|preference|reduced|reduce|high|low|default|on|true|set|semantic|tokens?|base|core|global|system)$/;
const MEDIA = [['mode', /prefers-color-scheme/], ['motion', /prefers-reduced-motion/], ['contrast', /prefers-contrast|forced-colors/], ['screen', /width|height|orientation|aspect-ratio/]];
const purposeOf = (words) => SAID.find(([, re]) => words.some((w) => re.test(w)))?.[0] ?? null;

// One condition (data-theme=dark, class:dark=on, media:prefers-color-scheme=…) as the variation it is.
function variationOf(atom, { modes = [], colours = false } = {}) {
  const at = atom.indexOf('='), axis = atom.slice(0, at), option = atom.slice(at + 1);
  if (axis.startsWith('media:')) {
    const purpose = MEDIA.find(([, re]) => re.test(option))?.[0] ?? null, query = option.replace(/\s*:\s*/g, ': ');
    const said = purpose === 'mode' ? (/dark/.test(option) ? 'dark' : 'light') : purpose === 'motion' ? 'reduced' : purpose === 'contrast' ? 'more' : query;
    return { purpose, said, extra: [], of: axis, why: `@media ${query}` };
  }
  if (axis === 'brand' || axis === 'figma-brand') return { purpose: 'brand', said: option, extra: [], of: null, why: axis === 'brand' ? 'a file of its own' : 'its own values in Figma' };
  const cls = axis.startsWith('class:') ? axis.slice(6) : null, own = wordsIn(cls ?? option), by = cls ? [] : wordsIn(axis.replace(/^data-/, ''));
  const why = cls ? `.${cls}` : axis.startsWith('file:') || axis.startsWith('figma:') ? axis.slice(axis.indexOf(':') + 1) + (axis.startsWith('figma:') ? ` in Figma, ${option}` : '') : `[${axis}="${option}"]`;
  // What it is switched to says it before what switches it: data-theme="compact" is a density.
  const declared = modes.some((m) => m.cssSelector === (cls ? `class:${cls}` : `data:${axis.replace(/^data-/, '')}=${option}`) || m.cssSelector === `data:${axis}=${option}`);
  const word = purposeOf(own.filter((w) => !/^(brand|theme)s?$/.test(w))), purpose = word ?? purposeOf([...by, ...own]) ?? (declared || colours ? 'brand' : null);
  const re = SAID.find(([p]) => p === purpose)?.[1];
  const extra = purpose && purpose !== 'brand' && purpose !== 'locale' ? own.filter((w) => !re.test(w) && !PLAIN.test(w) && !SAID.some(([, r]) => r.test(w)) && !/^\d+$/.test(w)) : [];
  const keep = purpose === 'brand' ? own.filter((w) => !/^(brand|theme)s?$/.test(w)) : own;
  return { purpose, said: (purpose === 'mode' ? own.find((w) => re.test(w)) : null) ?? (keep.join('-') || option), extra, why, of: declared ? 'modes' : cls ? axis : axis.startsWith('file:') ? null : axis, declared };
}
const called = (purpose, said) => ({ brand: `brand ${said}`, mode: `${said} mode`, contrast: 'high contrast', density: `${said} density`, motion: 'reduced motion', locale: /^(rtl|ltr)$/.test(said) ? (said === 'rtl' ? 'right to left' : 'left to right') : `${said} language`, screen: `screens ${said}` })[purpose] ?? null;

// ── A side as it is read: the base's tokens, and each place that sets one again ────────────────────────────────────
// entry: { name, value?, alias?, points, kind?, file, line, rank? }   base: Map(name → entry)
// sets: [{ atoms: [atom], entry, mode? }]   a set with two atoms or more applies only when both are on
const entryOf = (name, value, more = {}) => {
  const v = String(value ?? '').trim(), alias = PURE.exec(v)?.[1] ?? /^\{([^{}]+)\}$/.exec(v)?.[1] ?? null;
  return { name, value: v, alias, points: POINTS.test(v), ...more };
};
// light-dark(a, b) is two values: the base's, and dark's.
const halves = (value) => { const m = /^light-dark\(([\s\S]*)\)$/i.exec(String(value).trim()), two = m && splitTop(m[1]).map((x) => x.trim()); return two?.length === 2 ? two : null; };
const DARK = 'media:prefers-color-scheme=(prefers-color-scheme: dark)';

export function cssSide(sheets = [], { modes = [] } = {}) {
  const side = { side: 'code', base: new Map(), sets: [], uses: new Set(), modes };
  const classes = new Set(modes.map((m) => /^class:(.+)$/.exec(m.cssSelector ?? '')?.[1]).filter(Boolean));
  // A class alone, with no :root before it, is a component's unless its words say what a variation is for or the team lists it.
  const isMode = (c) => classes.has(c) || !wordsIn(c).some((w) => !PLAIN.test(w) && !SAID.some(([, re]) => re.test(w))) && !!purposeOf(wordsIn(c)) || /^(theme|brand|density|mode|lang)-/.test(c);
  let order = 0;
  for (const { file, text, whose = [], only = null, group = 'theme' } of sheets) for (const rule of walkCss(text, file)) {
    if (rule.atRules.some((a) => !/^@(media|layer|supports)\b/i.test(a))) continue;
    const decls = rule.decls.filter((d) => OWN.test(d.prop));
    for (const d of rule.decls) for (const m of d.value.matchAll(/var\(\s*(--[\w-]+)/g)) side.uses.add(m[1]);
    if (!decls.length) continue;
    const seen = new Set();
    for (const sel of rule.selectors) {
      let atoms = conditionsOf(sel, rule.atRules.filter((a) => /^@media\b/i.test(a)), { isMode });
      if (!atoms) continue;
      const mine = (a) => whose.some((w) => w.startsWith('brand=') && keyOf(a.replace(/^class:/, '').replace(/=on$/, '').split('=').pop()).replace(/^(theme|brand)-/, '') === w.slice(6));
      if (only && atoms.some((a) => variationOf(a, { modes }).purpose === 'brand') && !atoms.some(mine)) continue;
      atoms = [...new Set([...whose, ...atoms.filter((a) => !mine(a))])];
      // An attribute with no :root before it that says nothing of what it is for is a component's own.
      if (!/:root|\bhtml\b|\bbody\b|:host/.test(sel) && atoms.some((a) => !a.startsWith('media:') && !variationOf(a, { modes }).purpose)) continue;
      const key = atoms.join('\u0000');
      if (seen.has(key)) continue;
      seen.add(key);
      for (const d of decls) {
        const rank = { important: d.important, spec: specificity(sel), order: order++, group }, two = halves(d.value);
        const put = (at, value) => { const e = entryOf(d.prop, value, { file, line: d.line, rank }); if (at.length) side.sets.push({ atoms: at, entry: e }); else side.base.set(d.prop, e); };
        put(atoms, two ? two[0] : d.value);
        if (two) put([...atoms, DARK], two[1]);
      }
    }
  }
  return side;
}

// Token files with a file for each variation (dark.tokens.json beside light.tokens.json): the file's name says which.
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const TYPE_KIND = { color: 'colour', gradient: 'colour', dimension: 'size', duration: 'motion', cubicBezier: 'motion', transition: 'motion', fontFamily: 'font', fontWeight: 'weight', shadow: 'shadow' };
export function tokenFileSide(files = []) {
  const side = { side: 'code', base: new Map(), sets: [], uses: new Set(), modes: [] };
  for (const f of files) {
    const doc = readJsonLines(f.text);
    if (doc.error || !plain(doc.value)) continue;
    const parts = f.file.split('/'), stem = parts.pop().replace(/\.(tokens\.json|tokens|json)$/i, ''), words = wordsIn(stem), up = parts.at(-1) ?? '', above = parts.at(-2) ?? '';
    const said = words.filter((w) => !PLAIN.test(w)), purpose = purposeOf(said.filter((w) => !/^(brand|theme)s?$/.test(w)));
    const atoms = [];
    if (purpose) atoms.push(`file:${f.file}=${said.filter((w) => SAID.find(([p]) => p === purpose)[1].test(w)).join('-')}`);
    const brand = /^(brands?|themes?)$/i.test(above) ? up : /^(brands?|themes?)$/i.test(up) && !purpose ? stem : null;
    if (brand && !EVERYONES.test(brand) && !purposeOf(wordsIn(brand))) atoms.unshift(`brand=${keyOf(brand)}`);
    const walk = (node, path, type) => {
      const t = typeof node.$type === 'string' ? node.$type : type, value = '$value' in node ? node.$value : undefined;
      if (value !== undefined) {
        const text = tokenText(value), e = entryOf(path.join('.'), typeof text === 'object' ? '' : text, { file: f.file, line: doc.lineOf([...path, '$value']), kind: TYPE_KIND[t] ?? null });
        if (plain(text) || Array.isArray(text)) e.points = POINTS.test(JSON.stringify(text).replace(/"(\{[^{}]+\})"/g, 'var($1)'));
        if (e.alias) side.uses.add(e.alias);
        if (atoms.length) side.sets.push({ atoms, entry: e }); else side.base.set(e.name, e);
        return;
      }
      for (const [k, v] of Object.entries(node)) if (plain(v) && !k.startsWith('$')) walk(v, [...path, k], t);
    };
    walk(doc.value, [], null);
  }
  return side;
}

// Figma: each collection's modes after its first, and each brand over them. A mode there always has a value, so only one
// that differs from the first mode's is set again. Whether a token points at another is known only where the read kept it.
export function figmaSide(vars = {}, { modes = [], colorCollection = null, brands = [] } = {}) {
  const side = { side: 'figma', base: new Map(), sets: [], uses: new Set(), modes };
  const entry = (name, value, alias, known, kind) => ({ name, value: alias ? `{${alias}}` : value == null ? '' : String(value), alias: alias ?? null, points: known ? !!alias : null, kind });
  const put = (collection, names, name, by, colours) => {
    side.base.set(name, by(names[0]));
    for (const m of names.slice(1)) { const e = by(m), b = by(names[0]); if (e.value !== '' && (e.value !== b.value || e.alias !== b.alias)) side.sets.push({ atoms: [`figma:${collection}=${m}`], colours, entry: e, mode: m }); }
  };
  const at = new Map();   // name → mode → entry, for what a brand sets over it
  const ft = knownTokens(vars), held = new Set();
  if (ft?.tokens?.length) {
    const of = new Map((ft.collections ?? []).map((c) => [c.name, c.modes ?? []])), colourOf = (c) => { const t = ft.tokens.filter((x) => x.collection === c); return t.filter((x) => x.kind === 'COLOR').length > t.length * 0.9; }, memo = new Map();
    for (const t of ft.tokens) {
      const names = (of.get(t.collection) ?? Object.keys(t.values ?? {})).filter((m) => t.values && m in t.values);
      if (!names.length) continue;
      held.add(t.name);
      const by = (m) => { const e = entry(t.name, t.values[m], t.aliases?.[m], true, literalKind(t.name, t.values[m], t.kind, t.scopes)); return t.kind === 'FLOAT' && !e.kind && !e.alias ? { ...e, unsaid: true } : e; };
      at.set(t.name, new Map(names.map((m) => [m, by(m)])));
      if (!memo.has(t.collection)) memo.set(t.collection, colourOf(t.collection));
      put(t.collection, names, t.name, by, memo.get(t.collection));
    }
  } else {
    const keys = modes.filter((m) => vars.color?.[m.snapshotKey]), links = (k) => Object.keys(vars.aliases?.[k] ?? {}).length > 0;
    for (const n of new Set(keys.flatMap((m) => Object.keys(vars.color[m.snapshotKey])))) {
      if (n.startsWith('_')) continue;
      const names = keys.filter((m) => vars.color[m.snapshotKey][n] != null), by = (m) => entry(n, vars.color[m.snapshotKey][n], [vars.aliases?.[m.snapshotKey]?.[n]].flat()[0], links(m.snapshotKey), 'colour');
      if (!names.length) continue;
      held.add(n);
      at.set(n, new Map(names.map((m) => [m.name, by(m)])));
      const byName = (name) => by(names.find((m) => m.name === name));
      put(colorCollection ?? 'Colour', names.map((m) => m.name), n, byName, true);
    }
    for (const [c, s] of Object.entries(vars.modeVariants ?? {})) for (const [n, v] of Object.entries(s?.vars ?? {})) {
      const names = (s.modes ?? []).map((m) => m.name ?? m.snapshotKey), keyIn = (name) => (s.modes ?? []).find((m) => (m.name ?? m.snapshotKey) === name)?.snapshotKey;
      if (held.has(n) || names.length < 2) continue;
      put(c, names, n, (m) => entry(n, v?.values?.[keyIn(m)], null, false, v?.kind === 'color' ? 'colour' : literalKind(n, v?.values?.[keyIn(m)], v?.kind === 'string' ? 'STRING' : null)), false);
    }
  }
  for (const b of brands) for (const [n, by] of Object.entries(b.ownOverrides ?? {})) for (const [m, v] of Object.entries(by ?? {})) {
    const alias = v && typeof v === 'object' ? v.alias : null, under = at.get(n)?.get(m) ?? side.base.get(n) ?? null;
    side.sets.push({ atoms: [`figma-brand=${b.key}`], under, mode: m, entry: entry(n, alias ? null : v, alias, true, under?.kind ?? null) });
  }
  return side;
}

// ── The answer ─────────────────────────────────────────────────────────────────────────────────────────────────────
const globOf = (p) => new RegExp(`^${String(p).split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`, 'i');
const asKind = (w) => { const k = String(w).trim().toLowerCase().replace(/s$/, '').replace(/^color$/, 'colour').replace(/^opacitie$/, 'opacity'); return KINDS.includes(k) ? k : null; };
const ANYTHING = /^(anything|everything|all|\*)$/i;

// What the team wrote, told apart: kinds, names, and what reads as neither. → { lists: Map(key → list), order, wrong }
function statedLists(stated) {
  const lists = new Map(), wrong = [], order = Array.isArray(stated?.order) ? stated.order.map(keyOf) : null;
  for (const [name, said] of Object.entries(plain(stated?.lists) ? stated.lists : {})) {
    const may = new Set(), names = [], never = [];
    for (const w of [said?.may ?? []].flat()) {
      if (ANYTHING.test(w)) KINDS.forEach((k) => may.add(k)); else if (asKind(w)) may.add(asKind(w)); else if (/[*/.-]/.test(w)) names.push(String(w)); else wrong.push(`"${name}" may change "${w}", which is no kind of token (${KINDS.join(', ')}) and no token's name`);
    }
    for (const w of [said?.never ?? []].flat()) never.push(asKind(w) ?? String(w));
    lists.set(keyOf(name), { said: name, may: said && 'may' in said ? [...may] : null, names, never, byHand: typeof said?.byHand === 'boolean' ? said.byHand : null, used: false });
  }
  return { lists, order, wrong };
}
const fits = (patterns, names) => patterns.some((p) => { const re = globOf(p); return names.some((n) => re.test(n)); });

export function mayChange(l, token, { value = null, kind = literalKind(token, value), names = [token] } = {}) {
  if (fits(l.never.filter((p) => !KINDS.includes(p)), names) || l.never.includes(kind)) return false;
  if (fits(l.names, names)) return true;
  if (!l.may) return null;
  return l.may.length === KINDS.length ? true : kind == null ? null : l.may.includes(kind);
}

// One slip between two names: the same words in another order or spelling, or one word written one or two letters off
// that no other token of the system has.
function slip(name, all, vocabulary) {
  const words = wordsIn(name), key = squash(name), sorted = [...words].sort().join(' ');
  const off = (a, b) => { if (Math.abs(a.length - b.length) > 2) return 9; const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]), i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? d[i - 2][j - 2] + 1 : 99); return d[a.length][b.length]; };
  return all.find((n) => {
    if (squash(n) === key) return true;
    const w = wordsIn(n);
    if (w.length !== words.length) return false;
    if ([...w].sort().join(' ') === sorted) return true;
    const not = words.flatMap((x, i) => (x === w[i] ? [] : [i]));
    return not.length === 1 && words[not[0]].length >= 5 && !/\d/.test(words[not[0]] + w[not[0]]) && !vocabulary.has(words[not[0]]) && off(words[not[0]], w[not[0]]) <= 2;
  }) ?? null;
}
// Which of two places wins when both apply: 1 the first, -1 the second, 0 when nothing in the files says.
const wins = (a, b) => {
  if (!a || !b) return 0;
  const by = (a.important - b.important) || a.spec[0] - b.spec[0] || a.spec[1] - b.spec[1] || a.spec[2] - b.spec[2];
  return by ? Math.sign(by) : a.group === b.group ? Math.sign(a.order - b.order) : 0;
};
const place = (e) => (e.file ? `${e.file}:${e.line}` : null);

// sides: what cssSide, tokenFileSide and figmaSide read. stated: ds-config.json's variations. toVar: a Figma name in the
// code, so a list written with either name holds on both sides. components: names, whose own tokens the job rules read already.
export function readVariations(sides = [], { stated = null, toVar = null, components = [] } = {}) {
  // A token in Figma and its variable in the code are one token, counted once.
  const sameAs = (n, side) => squash(side === 'figma' && toVar ? toVar(n) : n), counts = new Map();
  const team = statedLists(stated), groups = new Map(), findings = [], unclear = [], meets = [];
  const atomOf = new Map();
  const identify = (atom, side, colours) => { const k = `${atom}\u0000${!!colours}`; if (!atomOf.has(k)) atomOf.set(k, variationOf(atom, { modes: side.modes, colours })); return atomOf.get(k); };
  // A word beside dark is the system's own prefix when every dark and light has it (acme-dark, acme-light), else a brand's.
  const extras = new Set(sides.flatMap((s) => s.sets.flatMap((x) => x.atoms.map((a) => identify(a, s, x.colours)))).filter((v) => v.purpose === 'mode').map((v) => v.extra.join('-')));
  // So is one in a list of modes that are themes (Chapel Dark beside Harvest).
  const themed = sides.some((s) => s.sets.some((x) => x.atoms.some((a) => { const v = identify(a, s, x.colours); return v.declared && v.purpose === 'brand'; })));
  const settle = (v) => { const own = v.extra.join('-'); return own && (extras.size > 1 || (v.declared && themed)) ? { ...v, purpose: 'brand', said: `${own}-${v.said}` } : v; };
  const listFor = (v) => {
    const key = `${v.purpose ?? '?'}:${keyOf(v.said)}`;
    if (groups.has(key)) return groups.get(key);
    const t = [keyOf(v.said), keyOf(called(v.purpose, v.said) ?? ''), v.purpose].map((k) => team.lists.get(k)).find(Boolean);
    if (t) t.used = true;
    const purpose = PURPOSES[v.purpose];
    const l = { key, name: called(v.purpose, v.said) ?? v.why, purpose: v.purpose, from: t && (t.may || t.names.length || t.never.length) ? 'team' : purpose ? 'system' : 'unclear', why: t ? `written by your team under "${t.said}"` : purpose ? `read from ${v.why}` : `${v.why} does not say what it is for`,
      may: t?.may ?? (t?.names.length ? [] : purpose?.may ?? null), names: t?.names ?? [], never: t?.never ?? [], byHand: t?.byHand ?? null, changes: {}, tokens: [], sides: [] };
    groups.set(key, l);
    return l;
  };
  for (const s of sides) {
    // A token the base does not hold (light and dark each in a block or a file of its own) is read over the light one, else
    // over the first read: that one stands for the base. name → { x, others }
    const first = new Map(), lit = (x) => x.atoms.some((a) => /^(light|day)$/.test(identify(a, s, x.colours).said));
    for (const x of s.sets) if (x.atoms.length === 1 && !s.base.has(x.entry.name)) {
      const v = settle(identify(x.atoms[0], s, x.colours)), k = `${v.purpose}\u0000${x.entry.name}`, f = first.get(k);
      if (!f) first.set(k, { x, said: v.said, others: false }); else { if (f.said !== v.said) f.others = true; if (!lit(f.x) && lit(x)) { f.x = x; f.said = v.said; } }
    }
    const literal = (e, env, d = 0) => { if (!e || d > 12) return null; if (!e.alias) return e; return literal(env.get(e.alias) ?? s.base.get(e.alias), env, d + 1); };
    const kindOf = (e, env) => { if (!e) return null; if (e.kind || e.unsaid) return e.kind; const l = literal(e, env); return l ? l.kind ?? literalKind(e.name, l.value) ?? (l.name !== e.name ? literalKind(l.name, l.value) : null) : null; };
    const units = new Map();   // what applies together → its places
    for (const x of s.sets) {
      const vs = x.atoms.map((a) => listFor(settle(identify(a, s, x.colours)))), uniq = [...new Set(vs)], key = uniq.map((l) => l.key).join('+');
      if (!units.has(key)) units.set(key, { lists: uniq, purposes: uniq.map((l) => l.purpose), sets: [], changed: new Set(), of: new Set(), env: new Map() });
      const u = units.get(key); u.sets.push(x); for (const a of x.atoms) { const g = identify(a, s, x.colours).of; if (g) u.of.add(g); } u.env.set(x.entry.name, x.entry);
    }
    const names = [...s.base.keys()], vocabulary = new Set(names.flatMap(wordsIn));
    const role = s.side === 'figma' || !names[0]?.startsWith('--') ? (n) => roleOf(String(n).replace(/\./g, '/')) : varRoleOf;
    const valueKey = (e, env) => { const l = literal(e, env); return l?.value && !POINTS.test(l.value) ? l.value : null; };
    for (const u of units.values()) {
      const byName = new Map();
      for (const x of u.sets) {
        const e = x.entry, f = u.purposes.map((p) => first.get(`${p}\u0000${e.name}`)).find(Boolean);
        const ref = x.under ?? s.base.get(e.name) ?? (f?.others ? f.x.entry : null);
        if (ref && ref.value === e.value && ref.alias === e.alias) continue;   // the base's own value said again
        const kind = kindOf(ref, s.base) ?? kindOf(e, u.env);
        if (!byName.has(e.name)) byName.set(e.name, { name: e.name, kind, at: [] });
        byName.get(e.name).at.push({ e, ref, mode: x.mode ?? null });
      }
      if (!byName.size) continue;
      const one = u.lists.length === 1 ? u.lists[0] : null, label = u.lists.map((l) => l.name).join(' with ');
      u.changed = new Set(byName.keys());
      for (const l of u.lists) if (!l.sides.includes(s.side)) l.sides.push(s.side);
      if (one) for (const t of byName.values()) {
        const c = counts.get(one) ?? counts.set(one, new Set()).get(one), k = sameAs(t.name, s.side);
        if (c.has(k)) continue;
        c.add(k); one.tokens.push(t.name); one.changes[t.kind ?? 'other'] = (one.changes[t.kind ?? 'other'] ?? 0) + 1;
      }
      const say = (kind, t, e, says, more = {}) => findings.push({ kind, side: s.side, variation: label, list: u.lists.map((l) => l.key), team: u.lists.some((l) => l.from === 'team'), token: t.name, says, file: e.file ?? null, line: e.line ?? null, ...(t.at.length > 1 && new Set(t.at.map((a) => `${a.e.value}`)).size > 1 ? { places: t.at.length } : {}), ...more });
      // Outside the list. One that holds no more of what it is for than of anything else is not for that: said, not listed.
      const judged = [...byName.values()].map((t) => ({ t, names: [t.name, ...(toVar && s.side === 'figma' ? [toVar(t.name)] : [])] })).map((x) => ({ ...x, may: u.lists.map((l) => mayChange(l, x.t.name, { kind: x.t.kind, names: x.names })) }));
      const out = judged.filter((x) => x.may.every((m) => m === false)), inside = judged.filter((x) => x.may.includes(true));
      const mixed = u.lists.every((l) => l.from === 'system') && out.length >= 3 && out.length >= inside.length;
      if (mixed) unclear.push({ side: s.side, variation: label, why: `it is switched as ${u.lists.map((l) => PURPOSES[l.purpose].says).join(' and ')}, and ${out.length} of the ${judged.length} tokens it sets again are something else (${list(KINDS.filter((k) => out.some((x) => x.t.kind === k)).map((k) => counted(k, out.filter((x) => x.t.kind === k).length)))})`, settle: 'may' });
      const gone = new Set();
      if (!mixed) for (const { t } of out) { gone.add(t.name); const l = u.lists[0]; say('variation-outside', t, t.at[0].e, `is ${t.kind ? aKind(t.kind) : 'not on its list'}, set to ${t.at[0].e.alias ?? t.at[0].e.value}`, { what: t.kind, may: l.may }); }
      // By hand where the base points at a token.
      const pointed = [...byName.values()].filter((t) => !gone.has(t.name) && t.at.some((a) => a.ref?.points && a.e.points != null));
      const hand = pointed.filter((t) => t.at.some((a) => a.ref?.points && a.e.points === false && a.e.value !== '' && !NOTHING.test(a.e.value)));
      const said = u.lists.map((l) => l.byHand).find((b) => b != null) ?? null, points = pointed.length - hand.length;
      if (hand.length && said !== true) {
        if (said === false || points > hand.length || (points && points >= hand.length && pointed.length < 4)) for (const t of hand) {
          const a = t.at.find((y) => y.ref?.points && y.e.points === false && !NOTHING.test(y.e.value)), same = names.filter((n) => n !== t.name && !s.base.get(n).points && kindOf(s.base.get(n), s.base) === t.kind && [valueKey(u.env.get(n) ?? s.base.get(n), u.env)].some((v) => v && (v.toLowerCase() === a.e.value.toLowerCase() || sameValue(v, a.e.value))));
          say('variation-raw', t, a.e, `is ${a.e.value}, written by hand, where the base points it at ${a.ref.alias ?? a.ref.value}`, { same: same.slice(0, 3), of: [points, pointed.length] });
        }
        else if (u.purposes.every((p) => p && p !== 'brand')) unclear.push({ side: s.side, variation: label, why: `${pointed.length === 1 ? 'the one token' : `${hand.length} of the ${pointed.length} tokens`} it sets that the base points at a token ${hand.length === 1 ? 'is' : 'are'} written by hand (${list(hand.map((t) => t.name), 3)}), so nothing shows which way is meant`, settle: 'byHand' });
      }
      // Pointed at a token of another job, or of another kind, where the base is not.
      for (const t of byName.values()) {
        if (gone.has(t.name) || ofAComponent(t.name.replace(/[/.]/g, '-'), components)) continue;
        const a = t.at.find((y) => y.e.alias && y.ref);
        if (!a) continue;
        // A token that holds a value of its own is a colour to point at, whatever its name (ink, paper): it has no job yet.
        const target = s.base.get(a.e.alias) ?? u.env.get(a.e.alias);
        const own = role(t.name), to = target?.alias ? role(a.e.alias) : null, was = a.ref.alias ? role(a.ref.alias) : null, other = (r) => r && r !== own && KIN[own] !== r;
        const k1 = kindOf(a.ref, s.base), k2 = kindOf(a.e, u.env);
        if (k1 && k2 && k1 !== k2) say('variation-repoints', t, a.e, `is ${aKind(k1)}, and points at ${a.e.alias}, ${aKind(k2)}`);
        else if (own && other(to) && !other(was)) say('variation-repoints', t, a.e, `points at ${a.e.alias}, ${JOB[to]}, where ${JOB[own]} belongs`, { was: a.ref.alias ?? a.ref.value });
      }
      // A name the system does not have, one slip from one it does and this variation leaves alone.
      for (const t of byName.values()) if (!s.base.has(t.name) && t.at.every((a) => !a.ref) && !s.uses.has(t.name)) { const near = slip(t.name, names.filter((n) => !byName.has(n)), vocabulary); if (near) say('variation-renames', t, t.at[0].e, `is a name the system does not have, and ${near} is one`, { near }); }
    }
    // Two variations of different purposes that set the same token again: which one the stylesheet applies last.
    const alone = [...units.values()].filter((u) => u.lists.length === 1), together = [...units.values()].filter((u) => u.lists.length > 1);
    alone.forEach((a, i) => alone.slice(i + 1).forEach((b) => {
      const [A, B] = [a.lists[0], b.lists[0]];
      // Two values of one switch (data-theme="dark" and "harvest", two modes of one collection) are never on together.
      if (A.purpose === B.purpose || [...a.of].some((g) => b.of.has(g))) return;
      const shared = [...a.changed].filter((n) => b.changed.has(n));
      if (!shared.length) return;
      const own = together.find((u) => u.lists.length === 2 && u.lists.includes(A) && u.lists.includes(B));
      const left = shared.filter((n) => !own?.env.has(n)), by = { 1: [], '-1': [], 0: [] };
      for (const n of left) by[wins(a.env.get(n).rank, b.env.get(n).rank)].push(n);
      // In Figma a brand has a value of its own for each mode, so what it sets stands in all of them.
      const over = s.side === 'figma' ? [A, B].find((l) => l.purpose === 'brand') : null;
      if (over) { meets.push({ side: s.side, pair: [A.name, B.name], tokens: shared, last: over.name, by: 'figma', at: null }); return; }
      const stand = (l) => (team.order ? Math.max(...[l.key.split(':')[1], keyOf(l.name), l.purpose].map((k) => team.order.indexOf(keyOf(k)))) : -1), sa = stand(A), sb = stand(B), want = sa >= 0 && sb >= 0 && sa !== sb ? (sa > sb ? A : B) : null;
      const meet = (tokens, last, settled) => tokens.length && meets.push({ side: s.side, pair: [A.name, B.name], tokens, last: last?.name ?? null, by: last ? 'stylesheet' : settled ? 'both' : want ? 'team' : null, ...(!last && !settled && want ? { last: want.name } : {}), at: last ? place((last === A ? a : b).env.get(tokens[0])) : settled ? place(own.env.get(tokens[0])) : null });
      meet(by[1], A); meet(by['-1'], B); meet(by[0], null); meet(shared.filter((n) => own?.env.has(n)), null, true);
      for (const [won, l] of [[A, by[1]], [B, by['-1']]]) if (want && won !== want && l.length) { const e = (won === A ? a : b).env.get(l[0]); findings.push({ kind: 'variation-order', side: s.side, variation: `${A.name} with ${B.name}`, list: [A.key, B.key], team: true, token: l[0], says: `is set by both, and ${won.name} applies last where your team wrote that ${want.name} does`, file: e.file, line: e.line, tokens: l }); }
    }));
  }
  const lists = [...groups.values()].filter((l) => l.tokens.length);
  for (const l of lists) if (l.from === 'unclear') unclear.push({ side: null, variation: l.name, why: `what switches it does not say what it is for, and it sets ${plural(l.tokens.length, 'token')} again (${list(Object.entries(l.changes).map(([k, n]) => counted(k, n)))})`, settle: 'may' });
  // Two purposes whose lists share a kind and that set no token both today: the next one to do it meets the other.
  const byPurpose = [...new Map(lists.filter((l) => l.purpose && l.may?.length).map((l) => [l.purpose, l])).values()], could = [];
  byPurpose.forEach((a, i) => byPurpose.slice(i + 1).forEach((b) => {
    const kinds = a.may.filter((k) => b.may.includes(k)), of = (l, n) => lists.some((x) => x.name === n && x.purpose === l.purpose);
    if (kinds.length && !meets.some((m) => m.pair.some((n) => of(a, n)) && m.pair.some((n) => of(b, n)))) could.push({ pair: [a.purpose, b.purpose], kinds });
  }));
  for (const t of team.lists.values()) if (!t.used && groups.size) team.wrong.push(`"${t.said}" names no variation this system has`);
  return { lists, findings: noteFired('variation-lists.mjs', findings), unclear, meets, could, wrong: team.wrong };
}

// ── The project ────────────────────────────────────────────────────────────────────────────────────────────────────
const json = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
export function projectSides(ROOT, cfg = {}, { figma = true } = {}) {
  const local = (p) => typeof p === 'string' && p && !/^https?:\/\//.test(p), modes = allModes(cfg), sides = [];
  const theme = loadCssSources(ROOT, [cfg.paths?.themeCSS ?? 'src/theme.css'].flat().filter(local)).files, seen = new Set(theme.map((f) => f.file));
  const sheets = theme.map((f) => ({ file: f.file, text: f.text }));
  // Each brand's own stylesheet: whose it is, and the mode its file's name says (theme-parts.mjs).
  const brandFiles = [cfg.brands?.css ?? []].flat().filter((p) => local(p) && existsSync(resolve(ROOT, p))).map((p) => slashed(p.replace(/^\.\//, ''))).filter((p) => !seen.has(p));
  for (const t of themeParts(brandFiles.map((p) => ({ name: p, source: p, css: readFileSync(resolve(ROOT, p), 'utf8') })), { modes })) for (const part of t.parts) {
    const m = part.mode ? modes.find((x) => x.name === part.mode) : null;
    sheets.push({ file: part.file.name, text: part.file.css, group: part.file.name, only: part.only, whose: [`brand=${keyOf(t.name)}`, ...(m && (m.cssSelector ?? 'root') !== 'root' ? [`file:${part.file.name}=${keyOf(m.name)}`] : [])] });
  }
  const code = cssSide(sheets, { modes }), files = tokenFileSide(tokenFilesOf(ROOT, cfg));
  // A stylesheet built from the token files says each value a second time: the file a person writes is the one to change.
  if (files.sets.length) { const told = files.sets.map((x) => squash(x.entry.name)); code.sets = code.sets.filter((x) => !told.some((n) => squash(x.entry.name).endsWith(n))); sides.push(files); }
  sides.push(code);
  const at = cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json', vars = figma ? json(resolve(ROOT, at)) : null;
  // A brand read from a stylesheet is on the code side already: in Figma it would be the same names written another way.
  const snap = json(resolve(ROOT, cfg.paths?.snapshotBrands ?? join(dirname(at), 'figma-brands.snapshot.json'))) ?? {};
  const inFigma = { ...snap, collections: snap._source === 'stylesheets' ? [] : (snap.collections ?? []).filter((c) => c.root !== 'stylesheet') };
  if (vars) sides.push(figmaSide(vars, { modes: loadModes(cfg), colorCollection: cfg.figma?.colorCollection, brands: brandList(inFigma) }));
  return sides;
}

export async function variationsOf(ROOT, cfg = {}, { figma = true } = {}) {
  const spec = resolveNamingSpec(cfg), props = json(resolve(ROOT, cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json')) ?? {};
  const components = [...new Set([...Object.keys(cfg.componentFiles ?? {}), ...Object.keys(props.components ?? props)])].filter((n) => !n.startsWith('_'));
  const r = readVariations(projectSides(ROOT, cfg, { figma }), { stated: cfg.variations || null, toVar: (n) => tokenToVar(n, spec), components });
  const { readKept, keptKey } = await import('./kept.mjs'), byKey = new Map(readKept(ROOT).filter((d) => d.check === KEPT_CHECK).map((d) => [d.key, d]));
  const kept = [], open = [];
  for (const f of r.findings) { const d = byKey.get(keptKey(`${KEPT_CHECK} :: ${keptWhat(f)}`)); if (d) kept.push({ ...f, reason: d.reason, by: d.by ?? null }); else open.push(f); }
  return { ...r, findings: open, kept };
}
export const variationLists = async (ROOT, cfg = {}, opts = {}) => (await variationsOf(ROOT, cfg, opts)).lists;

// ── What a run prints ──────────────────────────────────────────────────────────────────────────────────────────────
// What to settle with a finding, in one sentence.
export function askOf(f) {
  if (f.kind === 'variation-outside') return `May ${f.variation} change it? Add it to that list, or take it out of ${f.variation}`;
  if (f.kind === 'variation-raw') return f.same?.length ? `${list(f.same)} ${f.same.length === 1 ? 'holds' : 'hold'} that value: point it there, or keep it by hand on purpose` : 'No token of the system holds that value: point it at one that fits, or keep it by hand on purpose';
  if (f.kind === 'variation-repoints') return 'Point it at a token of its own job, or keep it on purpose';
  if (f.kind === 'variation-renames') return `Is it ${f.near}? Use that name, or keep this one on purpose`;
  return 'Change the order of the rules, or the order your team wrote';
}
const mays = (l) => (!l.may ? 'nothing says what it may change' : l.may.length === KINDS.length ? `may change anything${l.never.length ? ` but ${list(l.never.map(some), 12)}` : ''}` : `may change ${list([...l.may.map(some), ...l.names], 12) || 'nothing'}${l.never.length ? `, never ${list(l.never.map(some), 12)}` : ''}`);
const first = (x) => x.charAt(0).toUpperCase() + x.slice(1);
export function variationLines(r, { top = Infinity, all = false } = {}) {
  const out = [], n = r.findings.length;
  if (!r.lists.length) return all ? ['What each variation may change: this system sets no token again in a brand, a mode, a density, a language or any other variation.'] : [];
  if (!all && !n && !r.unclear.length && !r.wrong.length) return [];
  out.push(`What each variation may change: ${plural(r.lists.length, 'variation')} read, ${n ? `${plural(n, 'change')} to settle. Each is a question for your team, and nothing was changed.` : 'nothing outside its list.'}`);
  for (const w of r.wrong) out.push(`  ! In ds-config.json, ${w}.`);
  if (all) for (const l of r.lists) out.push(`  ${first(l.name)}: ${mays(l)} (${l.why}). It sets ${plural(l.tokens.length, 'token')} again: ${list(Object.entries(l.changes).map(([k, c]) => counted(k, c)), 9)}.`);
  const by = new Map();
  for (const f of r.findings.slice(0, top)) (by.get(f.variation) ?? by.set(f.variation, []).get(f.variation)).push(f);
  for (const [v, fs] of by) {
    out.push(`  ${first(v)}`);
    for (const f of fs) out.push(`    ? ${f.token} ${f.says} (${f.file ? `${f.file}:${f.line}` : 'in Figma'}). ${askOf(f)}.`);
  }
  if (n > top) out.push(`  and ${n - top} more`);
  for (const u of r.unclear) out.push(`  Not known for ${u.variation}${u.side === 'figma' ? ' in Figma' : ''}: ${u.why}. Say it in "variations" in ds-config.json${u.settle === 'byHand' ? ', with "byHand" true or false' : ''}.`);
  if (all) {
    // Several brands that meet one variation the same way are one line.
    const brand = new Set(r.lists.filter((l) => l.purpose === 'brand').map((l) => l.name)), rows = new Map();
    for (const m of r.meets) {
      const b = m.pair.find((n) => brand.has(n)), other = m.pair.find((n) => n !== b), key = b ? [other, m.side, m.by, m.last === b].join('\u0000') : m;
      (rows.get(key) ?? rows.set(key, []).get(key)).push({ ...m, b, other });
    }
    for (const ms of rows.values()) {
      const m = ms[0], many = ms.length > 1, who = many ? `${m.other} and ${ms.length} brands (${list(ms.map((x) => x.b.replace(/^brand /, '')), 5)})` : m.pair.join(' and '), last = many && m.last === m.b ? 'The brand' : m.last;
      const tokens = [...new Set(ms.flatMap((x) => x.tokens))];
      out.push(`  ${first(who)} both set ${list(tokens, 3)}${m.side === 'figma' ? ' in Figma' : ''}. ${m.by === 'both' ? `A rule for the two together decides (${m.at})` : m.by === 'stylesheet' ? `${first(last)} applies last (${m.at})` : m.by === 'figma' ? `${first(last)} applies last, with a value of its own for each mode` : m.by === 'team' ? `${first(last)} applies last, as your team wrote` : 'Nothing read says which applies last: write it in "order", under "variations" in ds-config.json'}.`);
    }
    if (r.could.length) out.push(`  These lists overlap, and no token is set by both today: ${r.could.map((c) => `${c.pair.map((p) => PURPOSES[p].says).join(' with ')} (${list(c.kinds.map(some), 9)})`).join(' · ')}.`);
  }
  if (r.kept?.length) out.push(`  ✋ ${plural(r.kept.length, 'change')} kept on purpose: ${list(r.kept.map((k) => `${k.token} (${k.reason})`))}`);
  return out;
}
