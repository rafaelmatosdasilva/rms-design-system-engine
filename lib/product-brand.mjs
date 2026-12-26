// product-brand.mjs - which of the system's themes (its brands) a product uses.
//
// Asked only of a system with themes of its own beside its standard one. Three answers, the first that says something:
//
//   1. What the team wrote: "theme" in the product's entry in products.json, one name or a list.
//   2. What its code names: a theme set on the page (data-theme="acme", data-brand="acme", a theme-acme class) or the
//      theme's own stylesheet imported or linked. More than one named is more than one used.
//   3. The values it carries: a product built with a theme holds that theme's values in its own stylesheets or its built
//      page. The tokens a theme changes are compared with the theme's value and with the standard one, and the side most of
//      them are on is the theme. Two themes that fit alike settle nothing: carrying them all is not using one.
//
// Nothing found is not known, never the standard theme. The same for Vue, React, Angular and Web Components, since it
// reads names and stylesheets, never components. Nothing of the product's is ever changed.
//
//   productThemes(ROOT, cfg, productDir, { brands, css, said }) → { names: [name], from: 'products.json' | 'code' | 'values' } | null
//     brands: [{ key, name, parent }] · css: the themes' stylesheet as the control center holds it ([data-brand="key"]) · said: 1
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { cssBlocks } from './figma-brands.mjs';
import { walkProduct } from './product-copy.mjs';
import { isTestFile } from './test-files.mjs';

export const STANDARD = 'Standard';
const MAX_BYTES = 2 * 1024 * 1024, ENOUGH = 3, MOST = 0.6;
const read = (f) => { try { const t = readFileSync(f, 'utf8'); return t.length > MAX_BYTES ? '' : t; } catch { return ''; } };
const isUrl = (p) => /^https?:\/\//.test(String(p));
const rx = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const same = (a, b) => String(a).toLowerCase().replace(/[^a-z0-9]/g, '') === String(b).toLowerCase().replace(/[^a-z0-9]/g, '');

// A stylesheet's values outside any mode: the root's, in no media query, with nothing set on it. → { '--x': [value] }
const ROOT_SEL = /(^|,)\s*(:root|html|:host)\s*($|,)/;
function rootValues(css, into = {}) {
  for (const b of cssBlocks(css)) if (!b.media && ROOT_SEL.test(b.sel)) for (const [k, v] of Object.entries(b.decls)) (into[k] ??= []).push(v);
  return into;
}
// A value followed to what it holds, in its own set, and written one way.
function settle(set, name) {
  let v = set[name]?.at(-1), hops = 0;
  while (v != null && hops++ < 16) { const m = /^var\((--[\w-]+)\s*\)$/.exec(v.trim()); if (!m) break; v = set[m[1]]?.at(-1); }
  return v == null ? null : v.trim().toLowerCase().replace(/\s+/g, ' ').replace(/["']/g, '');
}

export function productThemes(ROOT, cfg = {}, dir, { brands = [], css = '', said = null } = {}) {
  const nameOf = (b) => { const up = b.parent && brands.find((x) => x.key === b.parent || x.name === b.parent); return up ? `${up.name} · ${b.name}` : b.name; };
  const told = [said ?? []].flat().filter((x) => typeof x === 'string' && x.trim()).map((x) => x.replace(/\s+/g, ' ').trim());
  if (told.length) {
    const hit = told.map((t) => { const b = brands.find((x) => same(x.key, t) || same(x.name, t)); return b ? { n: nameOf(b), k: b.key } : /^(standard|default)$/i.test(t) ? { n: STANDARD, k: '' } : { n: t, k: null }; }).filter((x, i, all) => all.findIndex((y) => y.n === x.n) === i);
    return { names: hit.map((x) => x.n), keys: hit.map((x) => x.k), from: 'products.json' };
  }
  if (!brands.length || !dir) return null;

  const files = walkProduct(dir).filter((f) => !isTestFile(f)), texts = files.map((f) => ({ f, t: read(join(dir, f)) })).filter((x) => x.t);
  const code = texts.map((x) => x.t).join('\n');
  // 2. A theme named: set on the page (never a stylesheet's own selector for it, which only carries it), or its file brought in.
  const named = brands.filter((b) => [b.key, b.name].some((k) => {
    const w = rx(k);
    return new RegExp(`(?<!\\[)\\bdata-(?:brand|theme)=\\{?["']${w}["']`, 'i').test(code)
      || new RegExp(`setAttribute\\(\\s*["']data-(?:brand|theme)["']\\s*,\\s*["']${w}["']`, 'i').test(code)
      || new RegExp(`dataset\\.(?:brand|theme)\\s*=\\s*["']${w}["']`, 'i').test(code)
      || new RegExp(`class(?:Name)?=["'][^"']*\\b(?:theme|brand)-${w}(?![\\w-])`, 'i').test(code)
      || new RegExp(`(?:import|@import|@use|from|href=)[^;\\n]{0,200}[/"']${w}\\.(?:css|scss)\\b`, 'i').test(code);
  }));
  if (named.length) return { names: named.map(nameOf), keys: named.map((b) => b.key), from: 'code' };

  // 3. The values it carries.
  const base = {}; for (const p of [cfg.paths?.themeCSS].flat().filter((p) => p && !isUrl(p))) rootValues(read(join(ROOT, String(p))), base);
  if (!Object.keys(base).length) return null;
  const own = {};
  const page = (t) => { for (const m of t.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) rootValues(m[1], own); };
  for (const { f, t } of texts) if (/\.(css|scss)$/i.test(f)) rootValues(t, own); else if (/\.(html?|vue)$/i.test(f)) page(t);
  for (const f of ['ui.html', 'web/index.html', 'dist/index.html']) if (!files.includes(f) && existsSync(join(dir, f))) page(read(join(dir, f)));
  const blocks = cssBlocks(css);
  const fits = brands.map((b) => {
    const set = { ...base };
    for (const x of blocks) if (!x.media && x.sel.includes(`[data-brand="${b.key}"]`) && !/\[data-brand="[^"]*"\]\s*\[data-(?!brand)[\w-]+="|\[data-brand="[^"]*"\]\[data-/.test(x.sel)) for (const [k, v] of Object.entries(x.decls)) set[k] = [v];
    const told = Object.keys(own).map((k) => [settle(own, k), settle(set, k), settle(base, k)]).filter(([o, t, s]) => o != null && t != null && s != null && t !== s);
    return { b, n: told.length, theme: told.filter(([o, t]) => o === t).length, standard: told.filter(([o, , s]) => o === s).length };
  }).filter((x) => x.n >= ENOUGH);
  const on = fits.filter((x) => x.theme / x.n >= MOST).sort((a, b) => b.theme / b.n - a.theme / a.n);
  if (on.length) return on.length > 1 && on[0].theme / on[0].n === on[1].theme / on[1].n ? null : { names: [nameOf(on[0].b)], keys: [on[0].b.key], from: 'values' };
  return fits.length === brands.length && fits.every((x) => x.standard / x.n >= MOST) ? { names: [STANDARD], keys: [''], from: 'values' } : null;
}
