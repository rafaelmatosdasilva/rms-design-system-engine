// brand-modes.mjs - every brand through the checks the system's own colours get, in every mode.
//
// The engine checks each mode and every combination of modes. A brand kept as Figma's extended collections (or as a
// stylesheet of its own, figma-brands.mjs) is a skin over those modes: it overrides some of the system's variables, and
// everything that points at them follows. So brand B in Dark is a set of colours no mode of the system has, and a pair
// that holds in the system's Dark can fail there. This gives each brand its colours in each mode, so:
//   • token contrast measures every text and background pair in each brand × mode, and says the ones that fail only
//     in a brand (the system's own failures are said once, by the system's check);
//   • Figma's brands are compared with the code's brand stylesheets (brands.css), variable by variable and mode by
//     mode: a brand the code lacks, a value it does not set, and a value it sets otherwise.
//
//   brandColours(vars, brand, { modes, toVar }) → { [modeKey]: { [token]: colour } }
//   brandContrast({ pairs, vars, brands, modes, findings, toVar }) → [{ brand, mode, name, text, bg, ratio, threshold, textHex, bgHex }]
//   brandParity(figmaBrands, codeBrands, { modes, toVar }) → [{ brand, kind: 'brand'|'missing'|'differs', variable?, mode?, figma?, code? }]
//   brandVars(vars, brand, { modes, toVar }) → the variables snapshot with that brand's colours, for any check that reads one
//   offeredBrands(brands)                    → the brands a person can choose (one others are built on is only their base)
//   gapsByTheme(gaps, { [brandKey]: gaps })  → { base: [gap, with notIn when a brand does not have it], themed: [gap with themes] }
//   brandContrastLines(list, { brands, modes }) / brandParityLines(list)
import { colorHex } from './css-values.mjs';

// The mode a brand names (by Figma's mode name) as the snapshot keys it (light, dark): modes as ds-config.json lists
// them ({ name, snapshotKey }), else each key is its own name.
export function modeKeys(vars = {}, modes = []) {
  const keys = Object.keys(vars?.color ?? {});
  return keys.map((key) => {
    const m = modes.find((x) => x.snapshotKey === key) ?? modes.find((x) => String(x.name).toLowerCase() === key.toLowerCase());
    return { key, name: m?.name ?? key };
  });
}

// One brand's colour for every token of the system, in each mode: what the brand sets (a value, or a variable it
// points at, read in the brand too), else what the token points at, read in the brand (so a component's token follows
// the semantic token a brand changes), else the system's own value. A brand read from stylesheets names the code's
// variables, so each token is also looked up by its variable (toVar).
export function brandColours(vars = {}, brand = {}, { modes = [], toVar = null } = {}) {
  const over = brand.overrides ?? {};
  const byVar = new Map();
  if (toVar) for (const v of Object.keys(over)) if (v.startsWith('--')) byVar.set(v, over[v]);
  const out = {};
  for (const { key, name } of modeKeys(vars, modes)) {
    const colours = vars.color?.[key] ?? {}, prims = vars.primitives?.[key] ?? {}, aliases = vars.aliases?.[key] ?? {};
    const memo = new Map();
    const setBy = (t) => {
      const o = over[t] ?? over[`${t}/color`] ?? (toVar ? byVar.get(toVar(t)) : null);
      return o && Object.prototype.hasOwnProperty.call(o, name) ? o[name] : undefined;
    };
    const fromVar = toVar ? new Map(Object.keys(colours).map((t) => [toVar(t), t])) : new Map();
    const value = (t, seen = new Set()) => {
      if (memo.has(t)) return memo.get(t);
      if (seen.has(t)) return null;
      seen.add(t);
      let v;
      const own = setBy(t);
      if (own !== undefined) {
        const to = own && typeof own === 'object' ? own.alias : null;
        v = to ? value(fromVar.get(to) ?? to, seen) ?? colours[to] ?? prims[to] ?? null : own;
      } else {
        const up = aliases[t]?.[0];
        v = up && up !== t ? value(up, seen) : null;
        if (v == null) v = colours[t] ?? prims[t] ?? null;
      }
      memo.set(t, v);
      return v;
    };
    const tokens = {};
    for (const t of Object.keys(colours)) { const v = value(t); if (v != null) tokens[t] = v; }
    out[key] = tokens;
  }
  return out;
}

export const brandVars = (vars = {}, brand = {}, opts = {}) => ({ ...vars, color: brandColours(vars, brand, opts) });
export const offeredBrands = (brands = []) => brands.filter((b) => b.key && !brands.some((x) => x.parent === b.key));

// What a check of the design found, theme by theme: the system's own colours first, then each brand's. A finding every
// theme has is said once, with no theme named. One the system's own colours have and a brand does not carries that
// brand in notIn, and one only some brands have carries them in themes, so a page shows each where it is true.
// Two are the same when they say the same thing: the pair, its contrast and what to do about it.
export function gapsByTheme(gaps = [], byBrand = {}) {
  const id = (g) => [g.component, g.kind, g.text, g.fix].join('\u0000');
  const own = new Set(gaps.map(id)), themed = new Map(), has = {};
  for (const [brand, list] of Object.entries(byBrand)) {
    has[brand] = new Set(list.map(id));
    for (const g of list) {
      if (own.has(id(g))) continue;
      const seen = themed.get(id(g));
      if (!seen) themed.set(id(g), { ...g, themes: [brand] });
      else if (!seen.themes.includes(brand)) seen.themes.push(brand);
    }
  }
  const base = gaps.map((g) => { const notIn = Object.keys(has).filter((b) => !has[b].has(id(g))); return notIn.length ? { ...g, notIn } : g; });
  return { base, themed: [...themed.values()] };
}

// Each pair in each brand × mode, measured by the system's own contrast math (contrastFindings: contrast-check.mjs's
// tokenContrastFindings). findings: the system's own failures ([{ name, mode }]), said once by the system's check and
// so left out here. → the pairs that fail only in a brand.
export function brandContrast({ pairs = [], vars = {}, brands = [], modes = [], findings = [], toVar = null, contrastFindings, tinted } = {}) {
  const system = new Set(findings.map((f) => `${f.name}|${f.mode}`));
  const out = [];
  for (const b of brands) {
    const colours = brandColours(vars, b, { modes, toVar });
    for (const { key, name } of modeKeys(vars, modes)) {
      const look = (t) => colours[key]?.[t] ?? colours[key]?.[`${t}/color`] ?? null;
      for (const f of contrastFindings(pairs, look, { tinted }).findings) {
        if (system.has(`${f.name}|${key}`)) continue;
        out.push({ brand: b.name, mode: name, ...f });
      }
    }
  }
  return out;
}

// Figma's brands against the code's brand stylesheets: both read as brandList gives them. A variable is named as Figma
// names it on one side and as the code names it on the other (toVar), a value compared as a colour when it is one.
const same = (a, b, toVar) => {
  if (a && typeof a === 'object' && b && typeof b === 'object') return (toVar ? toVar(a.alias) : a.alias) === b.alias || a.alias === b.alias;
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ca = colorHex(a), cb = colorHex(b);
  if (ca && cb) return ca === cb;
  return a.trim().toLowerCase().replace(/\s+/g, '') === b.trim().toLowerCase().replace(/\s+/g, '');
};
const shown = (v) => (v && typeof v === 'object' ? `var(${v.alias})` : String(v));
export function brandParity(figmaBrands = [], codeBrands = [], { toVar = (v) => v } = {}) {
  const out = [];
  const code = new Map(codeBrands.map((b) => [b.key, b]));
  for (const f of figmaBrands) {
    const c = code.get(f.key);
    if (!c) { out.push({ brand: f.name, kind: 'brand' }); continue; }
    const theirs = c.ownOverrides ?? c.overrides ?? {};
    for (const [variable, byMode] of Object.entries(f.ownOverrides ?? f.overrides ?? {})) {
      const cv = theirs[toVar(variable)] ?? theirs[variable] ?? null;
      for (const [mode, value] of Object.entries(byMode)) {
        const got = cv?.[mode];
        if (got === undefined) out.push({ brand: f.name, kind: 'missing', variable, mode, figma: shown(value) });
        else if (!same(value, got, toVar)) out.push({ brand: f.name, kind: 'differs', variable, mode, figma: shown(value), code: shown(got) });
      }
    }
  }
  return out;
}

export function brandContrastLines(list = [], { brands = 0, modes = 0, max = 20 } = {}) {
  if (!list.length) return brands ? [`ℹ️  Token contrast in each brand: every pair holds in each of ${brands} brand${brands === 1 ? '' : 's'}, in ${modes === 1 ? 'its mode' : `all ${modes} modes`}.`] : [];
  const by = [...new Set(list.map((f) => f.brand))];
  const lines = [`⚠️  Token contrast in each brand: ${list.length} pair${list.length === 1 ? '' : 's'} below WCAG AA only in a brand (${by.join(', ')}), where the system's own colours pass.`];
  for (const f of list.slice(0, max)) lines.push(`     [${f.brand} · ${f.mode}] ${f.name}: ${f.ratio}:1 (needs ${f.threshold}:1)  ${f.textHex} on ${f.bgHex}`);
  if (list.length > max) lines.push(`     … ${list.length - max} more`);
  lines.push('   Advisory: a brand changes the colours each mode draws; whoever keeps the brand picks the value that passes.');
  return lines;
}

export function brandParityLines(list = [], { brands = 0, max = 20 } = {}) {
  if (!list.length) return brands ? [`ℹ️  Brands, Figma against the code: each of ${brands} brand${brands === 1 ? '' : 's'} sets in its stylesheet every value Figma gives it, in every mode.`] : [];
  const lines = [`⚠️  Brands, Figma against the code: ${list.length} difference${list.length === 1 ? '' : 's'} between Figma's brands and the brands' stylesheets.`];
  for (const d of list.slice(0, max)) {
    if (d.kind === 'brand') lines.push(`     ${d.brand}: in Figma, with no stylesheet in the code (brands.css)`);
    else if (d.kind === 'missing') lines.push(`     ${d.brand} · ${d.mode}: ${d.variable} is ${d.figma} in Figma, and the stylesheet does not set it`);
    else lines.push(`     ${d.brand} · ${d.mode}: ${d.variable} is ${d.figma} in Figma, ${d.code} in the stylesheet`);
  }
  if (list.length > max) lines.push(`     … ${list.length - max} more`);
  return lines;
}
