// decision-measures.mjs - what the engine can measure of the system for a decision: its colours, its sizes, its uses.
//
// The checks on decisions (decision-reasons.mjs, choices-followed.mjs) ask for one number at a time, about one token or
// one component. Each answer comes from what the project already has: Figma's snapshots, the code capture, each
// component's own styles, and the products' files. Read only when asked for, so a project with no such decision pays
// nothing. What cannot be read answers null, and is never guessed.
//
//   readMeasures(ROOT, cfg, { facts })  → the measures below, read from the project
//   measuresFrom({ … })                 → the same over given data (tests, proofs)
//     sameToken(a, b)                   one token however it is written, Figma's name or the code's variable
//     contrast(fg, bg, mode?)           { ratio, mode } in the mode where the two are closest, or null
//     surfaceOf(token) · colourOf(component, 'text' | 'fill')
//     length(token)                     px, or null
//     figma(component) · code(component) what each side draws: { slots: { text: [token] … }, sizes: { height: [px] … } }
//     options(side, component, prop) · defaultOf(side, component, prop)
//     holds(side, outer)                the components inside another
//     uses(component, { prop, value })  { uses, files, products: [{ name, uses }] } in the products' code, or null
//     tokenUses(token)                  times the code writes it, or null
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { codeSnapshotPath } from './names.mjs';
import { ratioOn } from './contrast-fix.mjs';
import { pairsOf, varsByMode } from './token-pairs.mjs';
import { lengthPx } from './css-values.mjs';
import { resolveNamingSpec, tokenToVar } from './naming-convention.mjs';
import { stylesOf } from './code-grammar.mjs';
import { rootClassOf } from './component-source.mjs';
import { productFiles, usageMap } from './usage-map.mjs';
import { tagsOf } from './lessons.mjs';
import { tokenKey } from './decision-claims.mjs';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const find = (o, name) => (o ? o[name] ?? Object.entries(o).find(([k]) => norm(k) === norm(name))?.[1] ?? null : null);

// The property of a slot, as CSS writes it.
export const SLOT_PROPS = { text: ['color'], fill: ['background', 'background-color'], border: ['border', 'border-color'], icon: ['fill'], padding: ['padding', 'padding-inline', 'padding-block', 'padding-left', 'padding-right', 'padding-top', 'padding-bottom'], gap: ['gap', 'column-gap', 'row-gap'], radius: ['border-radius'] };
const SIZE_PROPS = { height: ['height'], 'min-height': ['min-height'], 'max-height': ['max-height'], width: ['width'], 'min-width': ['min-width'], 'max-width': ['max-width'], radius: SLOT_PROPS.radius, padding: SLOT_PROPS.padding, gap: SLOT_PROPS.gap };

// Each declaration of a stylesheet with every selector and at-rule it sits in, and its line. → [{ prop, value, at: [head], line }]
export function declarations(css) {
  const out = [], stack = [];
  const text = String(css ?? '').replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|\s)\/\/[^\n]*/g, (m) => m.replace(/[^\n]/g, ' '));
  let buf = '', line = 1, from = 1, depth = 0;
  const end = () => { const m = /^\s*(--[\w-]+|[a-z-]+)\s*:\s*([\s\S]+?)\s*$/i.exec(buf); if (m && stack.length) out.push({ prop: m[1].toLowerCase(), value: m[2].replace(/\s*!important$/i, ''), at: [...stack], line: from }); buf = ''; };
  for (const c of text) {
    if (c === '\n') line++;
    if (c === '(') depth++; else if (c === ')') depth = Math.max(0, depth - 1);
    if (c === '{' && !depth) { stack.push(buf.trim()); buf = ''; } else if (c === '}' && !depth) { end(); stack.pop(); } else if (c === ';' && !depth) end();
    else { if (!buf.trim()) from = line; buf += c; }
  }
  return out;
}
// Whether a rule is the component itself at rest: its own class or :host, and no state, option, part or media query.
export function atRest(heads, classes) {
  const [first, ...more] = heads.filter((h) => !/^@(?:layer|scope)\b/.test(h));
  if (!first || more.some((h) => h !== '&')) return false;
  return first.split(',').map((s) => s.trim()).some((s) => s === ':host' || (/^\.[\w-]+$/.test(s) && classes.includes(norm(s))));
}

export function measuresFrom({ vars = {}, structure = {}, figmaProps = {}, api = {}, nesting = {}, composition = {}, theme = '', styles = () => [], classesOf = () => [], files = null, spec = resolveNamingSpec({}), text = '' } = {}) {
  const colours = Object.keys(vars.color ?? {}).length ? vars.color : varsByMode(theme);
  // One key for a token's every name: Figma's, the variable the convention gives it, and either with or without --.
  const names = [...new Set([...Object.values(vars.color ?? {}).flatMap((m) => Object.keys(m ?? {})), ...Object.keys(vars.sizing ?? {})])];
  const canon = new Map();
  for (const n of names) for (const raw of [false, true]) { try { const v = tokenToVar(n, spec, { raw }); if (v && !canon.has(tokenKey(v))) canon.set(tokenKey(v), tokenKey(n)); } catch { /* a name the convention does not map */ } }
  const key = (t) => { const k = tokenKey(t); return canon.get(k) ?? k; };
  // What a custom property points at: the theme's, and the component's own.
  const pointsAt = new Map();
  for (const d of declarations(theme)) if (d.prop.startsWith('--')) { const v = /^var\(\s*(--[\w-]+)/.exec(d.value)?.[1]; if (v) pointsAt.set(d.prop, v); }
  const chain = (name, own = new Map()) => { const out = []; let n = name; for (let i = 0; n && i < 8 && !out.includes(n); i++) { out.push(n); n = own.get(n) ?? pointsAt.get(n) ?? null; } return out; };
  const aliasesOf = (t) => Object.values(vars.aliases ?? {}).flatMap((m) => m?.[t] ?? []);
  const sameToken = (a, b) => { const all = (t) => [...(/^--/.test(t) ? chain(t) : [t]), ...aliasesOf(t)].map(key); return all(a).includes(key(b)) || all(b).includes(key(a)); };
  const valueIn = (map, t) => { const hit = Object.keys(map ?? {}).find((n) => key(n) === key(t)); return hit ? map[hit] : null; };

  const lengths = () => { const out = { ...(vars.sizing ?? {}) }; for (const d of declarations(theme)) if (d.prop.startsWith('--') && !(d.prop in out)) { const px = lengthPx(d.value); if (px != null) out[d.prop] = d.value; } return out; };
  let lengthMap = null;
  const length = (t) => { const v = valueIn(lengthMap ??= lengths(), t); const px = v == null ? null : lengthPx(v); return px ?? (pointsAt.has(t) ? length(pointsAt.get(t)) : null); };
  const contrast = (fg, bg, mode = null) => {
    let worst = null;
    for (const [m, map] of Object.entries(colours ?? {})) {
      if (mode && !norm(m).includes(norm(mode))) continue;
      const a = valueIn(map, fg), b = valueIn(map, bg);
      const r = a && b ? ratioOn(a, b) : null;
      if (r != null && (!worst || r < worst.ratio)) worst = { ratio: Math.round(r * 100) / 100, mode: m };
    }
    return worst;
  };
  let pairs = null;
  const surfaceOf = (t) => (pairs ??= pairsOf(colours ?? {})).find((p) => key(p.text) === key(t))?.surface ?? null;

  const figma = (name) => {
    const s = find(structure, name);
    if (!s) return null;
    const list = (...x) => [...new Set(x.flat().filter((v) => v != null && v !== ''))];
    const slots = { text: list(s.colors?.text?.token), fill: list(s.colors?.fill?.token), border: list(s.colors?.stroke?.token), icon: list(s.colors?.icon?.token), padding: list(s.paddingVar?.tb, s.paddingVar?.lr), gap: list(s.gapVar), radius: list(s.innerRadiusVar) };
    // A size a component draws in several ways is all of them: a decision about it holds while one of them is it.
    const heights = list(s.h, Object.values(s.variantHeight ?? {}), Object.values(s.variants ?? {}).map((v) => v?.h));
    const fixed = s.box?.sizing?.h === 'FIXED' ? [s.box.width] : [];
    return { slots, sizes: { height: heights, width: fixed, 'min-width': list(s.box?.minWidth), 'max-width': list(s.box?.maxWidth), 'min-height': list(s.minH), radius: list(s.radiusPx), padding: list(s.paddingPx), gap: list(s.gapPx), target: heights } };
  };
  const drawn = new Map();
  const code = (name) => {
    if (drawn.has(name)) return drawn.get(name);
    const sheets = styles(name) ?? [];
    const decls = sheets.flatMap((s) => declarations(s.text).map((d) => ({ ...d, file: s.file })));
    const classes = [norm(name), ...classesOf(name).filter(Boolean).map(norm)];
    const own = new Map(decls.filter((d) => d.prop.startsWith('--')).flatMap((d) => { const v = /^var\(\s*(--[\w-]+)/.exec(d.value)?.[1]; return v ? [[d.prop, v]] : []; }));
    const rest = decls.filter((d) => atRest(d.at, classes));
    const varsIn = (v) => [...String(v).matchAll(/var\(\s*(--[\w-]+)/g)].flatMap((m) => chain(m[1], own));
    const slots = Object.fromEntries(Object.entries(SLOT_PROPS).map(([slot, props]) => [slot, [...new Set(rest.filter((d) => props.includes(d.prop)).flatMap((d) => varsIn(d.value)))]]));
    const px = (v) => String(v).split(/\s+/).map((x) => { const t = /^var\(\s*(--[\w-]+)\s*\)$/.exec(x)?.[1]; return t ? chain(t, own).map(length).find((n) => n != null) ?? null : lengthPx(x); }).filter((n) => n != null);
    const sizes = Object.fromEntries(Object.entries(SIZE_PROPS).map(([k, props]) => [k, [...new Set(rest.filter((d) => props.includes(d.prop)).flatMap((d) => px(d.value)))]]));
    sizes.target = sizes.height;
    const out = sheets.length ? { slots, sizes, files: [...new Set(sheets.map((s) => s.file))], all: [...new Set(decls.flatMap((d) => varsIn(d.value)))], values: decls.map((d) => d.value.toLowerCase()) } : null;
    drawn.set(name, out);
    return out;
  };
  const figmaProp = (name, prop) => { const p = find(figmaProps, name)?.properties; const hit = Object.entries(p ?? {}).find(([k]) => norm(k.split('#')[0]) === norm(prop)); return hit ? hit[1] : null; };
  const codeProp = (name, prop) => find(find(api, name)?.props, prop);
  const options = (side, name, prop) => { const o = side === 'figma' ? figmaProp(name, prop)?.variantOptions : codeProp(name, prop)?.options; return Array.isArray(o) && o.length ? o.map(String) : null; };
  const defaultOf = (side, name, prop) => { const v = side === 'figma' ? figmaProp(name, prop)?.defaultValue : codeProp(name, prop)?.default; return v == null || v === '' ? null : String(v); };
  const holds = (side, outer) => (side === 'figma' ? find(composition, outer) ?? [] : Object.keys(find(nesting, outer)?.contains ?? {}));

  const list = () => (typeof files === 'function' ? files() : files) ?? null;
  let read; const markup = () => (read === undefined ? (read = list()) : read);
  const uses = (name, { prop = null, value = null } = {}) => {
    const all = markup();
    if (!all?.length) return null;
    if (!prop) {
      const u = usageMap([name], { files: all, classFor: (n) => classesOf(n)[0] ?? null, definedIn: { [name]: find(api, name)?.file ?? null } })[name];
      return { uses: u.products.reduce((n, p) => n + p.uses, 0), files: u.products.reduce((n, p) => n + p.files, 0), products: u.products.filter((p) => !p.own).map((p) => ({ name: p.name, uses: p.uses })) };
    }
    const own = String(find(api, name)?.file ?? '');
    const hits = all.filter((f) => !f.prototype && f.file !== own).map((f) => ({ f, n: tagsOf(f.text, name).filter((t) => norm(t.props[String(prop).toLowerCase()]) === norm(value)).length })).filter((x) => x.n);
    const by = new Map(); for (const { f, n } of hits) if (f.productName) by.set(f.productName, (by.get(f.productName) ?? 0) + n);
    return { uses: hits.reduce((s, x) => s + x.n, 0), files: hits.length, products: [...by].map(([n, u]) => ({ name: n, uses: u })) };
  };
  const tokenUses = (t) => {
    if (!text) return null;
    return [...text.matchAll(/var\(\s*(--[\w-]+)/g)].filter((m) => key(m[1]) === key(t)).length;
  };
  return { sameToken, contrast, surfaceOf, colourOf: (n, slot) => figma(n)?.slots[slot]?.[0] ?? code(n)?.slots[slot]?.[0] ?? null, length, figma, code, options, defaultOf, holds, uses, tokenUses, files: markup, styleFiles: (n) => code(n)?.files ?? [], classes: (n) => classesOf(n).filter(Boolean).map(norm) };
}

export function readMeasures(ROOT, cfg = {}, { facts = null } = {}) {
  const P = cfg.paths ?? {};
  const json = (p) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return {}; } };
  const read = (p) => { try { return readFileSync(p, 'utf8'); } catch { return ''; } };
  const first = (...c) => c.filter(Boolean).find((p) => existsSync(resolve(ROOT, p))) ?? c.find(Boolean);
  const code = json(codeSnapshotPath(cfg));
  const fileOf = (n) => find(code.api, n)?.file ?? facts?.components?.[n]?.file ?? null;
  const textOf = (n) => { const f = fileOf(n); return f ? read(resolve(ROOT, f)) : ''; };
  return measuresFrom({
    vars: json(P.snapshotVars || 'src/figma-vars.snapshot.json'),
    structure: json(first(P.snapshotStructure, 'figma-structure.snapshot.json', 'src/figma-structure.snapshot.json')).components ?? {},
    figmaProps: json(first(P.compPropsSnapshot, 'figma-component-props.snapshot.json', 'src/figma-component-props.snapshot.json')),
    api: code.api ?? {}, nesting: code.nesting ?? {}, composition: json(P.compositionSnapshot || 'component-composition.snapshot.json'),
    theme: [P.themeCSS ?? 'src/theme.css'].flat().filter((f) => !/^https?:/.test(f)).map((f) => read(resolve(ROOT, f))).join('\n'),
    styles: (n) => { const f = fileOf(n); return f ? stylesOf(ROOT, f, textOf(n), read) : []; },
    classesOf: (n) => { const f = fileOf(n), sel = cfg.componentSelectors?.[n]; return [sel ? String(sel).replace(/^\./, '') : null, f ? rootClassOf(f, textOf(n)) : null].filter(Boolean); },
    files: () => productFiles(ROOT, cfg, { definedIn: Object.fromEntries(Object.entries(code.api ?? {}).map(([n, a]) => [n, a?.file ?? null])) }),
    spec: resolveNamingSpec(cfg), text: facts?.text ?? '',
  });
}
