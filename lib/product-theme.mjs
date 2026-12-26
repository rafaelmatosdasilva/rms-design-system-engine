// product-theme.mjs - whether a product's own theme is behind the system's.
//
// A product that carries a copy of the system (product-copy.mjs) usually carries a token file of its own too, generated
// from the system's tokens at some point. When the system's tokens move, that file only follows once it is generated
// again, so a change made in the system does not reach the product until then. The comparison is by custom property
// name, and the same for Vue, React, Angular and Web Components alike, since it reads the product's stylesheets and not
// its components:
//
//   - the custom properties the product DECLARES, in every CSS or SCSS file of it that declares any (the files the copy of
//     the system's components came with left out), against the ones the system's theme files declare (paths.themeCSS);
//   - behind: in the system and not in the product · ahead: in the product and not in the system · renamed: pairs that
//     differ only by letter case or a separator, which CSS treats as different tokens · undeclared: custom properties the
//     product's code uses with var() that neither side declares (said as not declared by the files read, never an error,
//     since a script or a component may set them).
//
//   themeOf(ROOT, cfg, productDir, copy, { system }) → { files, declared, system, behind, ahead, renamed, undeclared } | null
//   systemThemeNames(ROOT, cfg)                       → Set of the custom properties the system's theme files declare
//
// null when the product carries no copy of the system, declares no custom property of its own, or the system's theme
// declares none. Nothing of the product's is ever changed.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { declaredVarNames, blankComments, VAR_NAME } from './css-source.mjs';
import { walkProduct } from './product-copy.mjs';
import { noteFired } from './check-fires.mjs';

const SHOWN = 6, MAX_BYTES = 2 * 1024 * 1024;
const STYLE = /\.(css|scss)$/i;
const read = (f) => { try { const t = readFileSync(f, 'utf8'); return t.length > MAX_BYTES ? null : t; } catch { return null; } };
const isUrl = (p) => /^https?:\/\//.test(String(p));

// The custom properties the system's theme files declare (and the stylesheets they import).
export function systemThemeNames(ROOT, cfg = {}) {
  const paths = [cfg.paths?.themeCSS].flat().filter((p) => p && !isUrl(p)).map(String);
  return paths.length ? declaredVarNames(ROOT, paths) : new Set();
}

// A name with its case and separators taken out: two names with the same one are the same token written differently.
const squash = (n) => n.toLowerCase().replace(/[-_]/g, '');
const some = (names) => ({ count: names.length, names: names.slice(0, SHOWN) });

export function themeOf(ROOT, cfg, productDir, copy, { system = null } = {}) {
  if (!copy || !productDir) return null;
  const sys = system ?? systemThemeNames(ROOT, cfg);
  if (!sys.size) return null;
  const copied = new Set(copy._paths ?? []);
  const declRe = new RegExp(String.raw`(${VAR_NAME})\s*:`, 'g'), useRe = new RegExp(String.raw`var\(\s*(${VAR_NAME})`, 'g');
  const own = new Set(), every = new Set(), files = [], used = new Set();
  for (const rel of walkProduct(productDir)) {
    const text = read(join(productDir, rel)); if (text == null) continue;
    const css = STYLE.test(rel);
    const clean = blankComments(text);
    if (css) {
      const found = [...clean.matchAll(declRe)].map((m) => m[1]);
      for (const n of found) every.add(n);
      if (found.length && !copied.has(rel)) { files.push(rel); for (const n of found) own.add(n); }
    }
    for (const m of clean.matchAll(useRe)) used.add(m[1]);
  }
  if (!own.size) return null;
  const behind = [...sys].filter((n) => !own.has(n)).sort(), ahead = [...own].filter((n) => !sys.has(n)).sort();
  // Pairs only the letter case or a separator tells apart: one name of each side, taken out of both lists.
  const aheadBy = new Map();
  for (const n of ahead) (aheadBy.get(squash(n)) ?? aheadBy.set(squash(n), []).get(squash(n))).push(n);
  const renamed = [], gone = new Set(), taken = new Set();
  for (const s of behind) {
    const other = (aheadBy.get(squash(s)) ?? []).find((n) => !taken.has(n));
    if (other) { renamed.push({ system: s, product: other }); gone.add(s); taken.add(other); }
  }
  const late = behind.filter((n) => !gone.has(n));
  noteFired('product-theme.mjs', [...late.map(() => 'theme-behind'), ...renamed.map(() => 'theme-other-name')]);
  const undeclared = [...used].filter((n) => !sys.has(n) && !every.has(n)).sort();
  return {
    files: files.sort().slice(0, SHOWN), fileCount: files.length, declared: own.size, system: sys.size,
    behind: some(late), ahead: some(ahead.filter((n) => !taken.has(n))),
    renamed: { count: renamed.length, pairs: renamed.slice(0, SHOWN) }, undeclared: some(undeclared),
  };
}
