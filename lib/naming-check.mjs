// naming-check.mjs - Gate [11]: CSS var naming round-trip.
// Every CSS var declared in ANY project CSS file (theme.css + pluginCSS) must
// trace back to a Figma token in the snapshot (via convention or EXPLICIT) or
// be on the SYSTEM_VARS exemption list in design-system-engine-map.mjs.
//
// Direction: CSS → Figma (reverse of Gates [2] and [4]).
// A var with no Figma backing is either hallucinated or needs to be documented.
//
// Requires at project root:
//   ds-config.json   - snapshot path, themeCSS, pluginCSS
//   design-system-engine-map.mjs   - EXPLICIT, EXPLICIT_SIZING, SKIP_TOKENS, SIZING_SKIP,
//                      SYSTEM_VARS (known structural/semantic vars with no 1:1 token)
//
// Exit 0 = all CSS vars traceable.  Exit 1 = uninvented vars found.

import { readFileSync, existsSync } from 'fs';
import { declaredVarNames, loadCssSources, VAR_NAME } from './css-source.mjs';
import { join } from 'path';
import { loadModes } from './mode-resolver.mjs';
import { resolveNamingSpec, tokenToVar, varToToken, namesInCode } from './naming-convention.mjs';
import { pathToFileURL } from 'url';
import { projectPath } from './names.mjs';

const ROOT = process.cwd();

// ── Load ds-config.json ───────────────────────────────────────────────────────
let cfg = {};
try { cfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch {
  console.error('❌ ds-config.json not found.'); process.exit(1);
}
const SNAP_VARS  = cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json';
const THEME_PATHS = [cfg.paths?.themeCSS ?? 'src/theme.css'].flat();

const PLUGIN_CSS = cfg.paths?.pluginCSS    ?? [];

// ── Load design-system-engine-map.mjs ───────────────────────────────────────────────────────
let EXPLICIT = {}, EXPLICIT_SIZING = {}, SKIP_TOKENS = new Set();
let SIZING_SKIP = new Map(), SYSTEM_VARS = new Set(), typoMap = null;
try {
  const map = await import(pathToFileURL(join(ROOT, projectPath(ROOT, 'map'))).href);
  if (map.EXPLICIT)        EXPLICIT        = map.EXPLICIT;
  if (map.EXPLICIT_SIZING) EXPLICIT_SIZING = map.EXPLICIT_SIZING;
  if (map.SKIP_TOKENS)     SKIP_TOKENS     = map.SKIP_TOKENS;
  if (map.SIZING_SKIP)     SIZING_SKIP     = map.SIZING_SKIP;
  if (map.SYSTEM_VARS)     SYSTEM_VARS     = map.SYSTEM_VARS;
  if (map.TYPO)            typoMap         = map.TYPO;
} catch { /* optional */ }

// ── Load snapshot ─────────────────────────────────────────────────────────────
if (!existsSync(join(ROOT, SNAP_VARS))) {
  console.log(`\n⚠️  ${SNAP_VARS} not found.`);
  console.log('   It holds the Figma variables this gate compares with, and should be committed.');
  console.log('   Run /rms-design-system-engine once - it captures them via the Figma plugin (no token,');
  console.log('   any plan) - then commit it.');
  console.log('   (exit 2 - treated as "not run", never a pass)\n');
  process.exit(2);
}
const snap = JSON.parse(readFileSync(join(ROOT, SNAP_VARS), 'utf8'));
const MODE_KEYS = loadModes(cfg).map(m => m.snapshotKey);
const figmaTokens = new Set([
  ...MODE_KEYS.flatMap(k => Object.keys(snap.color?.[k] ?? {}).map(t => t.replace(/\/color$/, ''))),
  ...Object.keys(snap.sizing ?? {}),
  ...Object.keys(snap.strings ?? {}),
  ...Object.keys(snap.animation ?? {}),
  // Every other local variable Figma holds (figmaTokens, all collections): a number in the colour collection, such as
  // a shadow's offset and blur beside its colour, is a Figma token as much as one in the sizing collection.
  ...(snap.figmaTokens?.tokens ?? []).filter(t => t && t.name && t.kind !== 'BOOLEAN').map(t => t.name),
]);
// Every local collection is the system's own tokens, not only the colour, sizing, string and motion buckets: a
// primitives collection, a theme collection, a second colour collection. The capture keeps them all in figmaTokens
// (each with its kind), and the multi-mode ones in modeVariants; a variable of one of those is never invented.
// A colour is written in its colour form, anything else in its raw form as well, as the sizing bucket is.
const nonColour = new Set(Object.keys(snap.sizing ?? {}));
for (const t of snap.figmaTokens?.tokens ?? []) {
  if (!t?.name) continue;
  figmaTokens.add(t.name);
  if (t.kind && t.kind !== 'COLOR') nonColour.add(t.name);
}
for (const section of Object.values(snap.modeVariants ?? {})) {
  for (const [name, v] of Object.entries(section?.vars ?? {})) {
    figmaTokens.add(name);
    if (v?.kind && v.kind !== 'color') nonColour.add(name);
  }
}

// ── Build forward map: all CSS vars that ARE expected to exist ────────────────
const knownCSSVars = new Set(SYSTEM_VARS);

// EXPLICIT targets
for (const cssVar of Object.values(EXPLICIT))        if (cssVar) knownCSSVars.add(cssVar);
for (const cssVar of Object.values(EXPLICIT_SIZING)) if (cssVar) knownCSSVars.add(cssVar);
// TYPO map CSS var keys (typography vars auto-registered without needing SYSTEM_VARS entries)
if (typoMap) { for (const cssVar of Object.keys(typoMap)) knownCSSVars.add(cssVar); }

// Convention-derived vars from every Figma token
const NAMING = resolveNamingSpec(cfg);
const conventionVar = (token) => tokenToVar(token, NAMING);
for (const token of figmaTokens) {
  if (SKIP_TOKENS.has(token)) continue;
  if (Object.prototype.hasOwnProperty.call(EXPLICIT, token) || Object.prototype.hasOwnProperty.call(EXPLICIT_SIZING, token)) continue;
  if (SIZING_SKIP.has(token)) continue;
  knownCSSVars.add(conventionVar(token));
  // A sizing token is written in its raw form; under a colour namespace (Tailwind) that differs from the colour form.
  if (NAMING.colorNamespace && nonColour.has(token)) knownCSSVars.add(tokenToVar(token, NAMING, { raw: true }));
  knownCSSVars.add(conventionVar(token.replace(/\/color$/, '')));
}

// ── Collect declared CSS vars from all CSS files ──────────────────────────────
// Scans theme.css + every pluginCSS file. <script> blocks are stripped from
// HTML files first so JS object literals don't produce false positives.
function readCssContent(p) {
  let src = readFileSync(join(ROOT, p), 'utf8');
  if (p.endsWith('.html')) src = src.replace(/<script\b[^>]*>[\s\S]*?(?:<\/script\b[^>]*>|$)/gi, '');
  return src;
}

// The theme and app CSS as every gate reads it (css-source.mjs): local @import followed, an HTML file's <style>
// blocks only, comments blanked.
const rawCss = loadCssSources(ROOT, [...THEME_PATHS, ...PLUGIN_CSS]).files.map(f => f.text).join('\n');
// Every declared var, plus stylesheets the theme and app CSS @import (css-source.mjs).
const declared = declaredVarNames(ROOT, [...THEME_PATHS, ...PLUGIN_CSS], { stripScripts: true });
// A token's variable under a name of the code's own (the same words in another order) traces back too.
for (const v of namesInCode(figmaTokens, declared, NAMING, { ...EXPLICIT, ...EXPLICIT_SIZING }).values()) knownCSSVars.add(v);

// ── Theme vars (for plugin override detection) ────────────────────────────────
const themeVarsDeclared = declaredVarNames(ROOT, THEME_PATHS, { stripScripts: true });

// ── Plugin CSS override detection ─────────────────────────────────────────────
// Any plugin :root block that re-declares a theme var will override the DS token
// value for the plugin's runtime context - this is a hard parity violation.
// Exempt intentional overrides via ds-config.json → knownPluginOverrides: ["--var"].
const PLUGIN_OVERRIDE = [];
const knownPluginOverrides = new Set(cfg.knownPluginOverrides ?? []);
for (const pluginPath of PLUGIN_CSS.filter(p => existsSync(join(ROOT, p)))) {
  const pluginSrc = readCssContent(pluginPath).replace(/\/\*[\s\S]*?\*\//g, '');
  const rootRe = /:root\s*\{([^}]*)\}/g;
  let rm;
  while ((rm = rootRe.exec(pluginSrc)) !== null) {
    for (const vm of rm[1].matchAll(new RegExp(String.raw`(${VAR_NAME})\s*:`, 'g'))) {
      const v = vm[1];
      if (themeVarsDeclared.has(v) && !knownPluginOverrides.has(v))
        PLUGIN_OVERRIDE.push({ file: pluginPath, var: v });
    }
  }
}

// ── Check ─────────────────────────────────────────────────────────────────────
const UNKNOWN = [], OK = [];

for (const cssVar of declared) {
  if (knownCSSVars.has(cssVar)) { OK.push(cssVar); continue; }

  // Reverse convention: --foo-bar-baz → try foo/bar/baz and sub-paths
  // Reverse convention: --foo-bar-baz → foo/bar/baz. Require an EXACT token match (or its
  // /color leaf), NOT a prefix. A prefix match let an invented sub-variant slip through: e.g.
  // --button-primary-bogus was accepted because the token `button/primary` exists, which
  // defeats the whole "every var traces back to a REAL token" guarantee. Legitimate convention
  // vars are already registered by the forward pass above (knownCSSVars), so requiring an exact
  // match here loses no real coverage while closing the invented-sub-variant hole.
  const asToken = varToToken(cssVar, NAMING);
  if (figmaTokens.has(asToken) || figmaTokens.has(asToken + '/color')) { OK.push(cssVar); continue; }

  UNKNOWN.push(cssVar);
}

// ── Report ────────────────────────────────────────────────────────────────────
console.log(`\n✅ TRACEABLE    ${OK.length}  (maps back to a Figma token or SYSTEM_VARS)`);
console.log(`❌ UNINVENTED   ${UNKNOWN.length}  (CSS var with no Figma token backing)`);
if (PLUGIN_OVERRIDE.length) console.log(`❌ OVERRIDES    ${PLUGIN_OVERRIDE.length}  (plugin re-declares a theme var in :root)`);

if (UNKNOWN.length) {
  console.log('\n─── CSS vars with no Figma token (add to DS, delete var, or add to SYSTEM_VARS) ──');
  for (const v of UNKNOWN) console.log(`  ❌ ${v}`);
  console.log('');
}

if (PLUGIN_OVERRIDE.length) {
  console.log('\n─── Plugin CSS overrides theme var in :root ─────────────────────────');
  for (const { file, var: v } of PLUGIN_OVERRIDE)
    console.log(`  ❌ ${file}: ${v}  (add to ds-config.json → knownPluginOverrides to allow)`);
  console.log('');
}

// ── Figma's names ─────────────────────────────────────────────────────────────
// A token the map points at a variable of another name (semantic/content/primary → --text, radii/button →
// --radius-full) traces back, but the code does not use Figma's name for it. Each one is listed with the name the
// convention gives it, so the code can take it. ds-config.json → "figmaNames": "strict" makes them fail.
const OTHER_NAME = [];
for (const [token, cssVar] of [...Object.entries(EXPLICIT), ...Object.entries(EXPLICIT_SIZING)]) {
  if (!cssVar || SKIP_TOKENS.has(token) || !figmaTokens.has(token)) continue;
  const own = nonColour.has(token) ? tokenToVar(token, NAMING, { raw: true }) : conventionVar(token);
  if (own !== cssVar) OTHER_NAME.push({ token, cssVar, own });
}
const STRICT_NAMES = cfg.figmaNames === 'strict';
if (OTHER_NAME.length) {
  console.log(`\n${STRICT_NAMES ? '❌' : '⚠️ '} NOT FIGMA'S NAME (${OTHER_NAME.length}) - the code calls these tokens by another name:`);
  for (const { token, cssVar, own } of OTHER_NAME) console.log(`     ${token}  →  ${cssVar}   (Figma's name: ${own})`);
  console.log(`   Rename each variable to Figma's name (where two tokens share one variable, give each its own, as Figma does).${STRICT_NAMES ? '' : ' Set "figmaNames": "strict" in ds-config.json to make this fail.'}\n`);
}

// ── SYSTEM_VARS staleness ─────────────────────────────────────────────────────
// Entries in SYSTEM_VARS that no longer appear as declarations in any CSS file.
// These are phantom exemptions - if a var is re-added later, the stale entry would
// silently exempt it from the naming round-trip check.
const STALE_SYSTEM_VARS = [...SYSTEM_VARS].filter(v => !declared.has(v));
if (STALE_SYSTEM_VARS.length) {
  console.log(`\nℹ️  STALE SYSTEM_VARS (${STALE_SYSTEM_VARS.length}) - in design-system-engine-map.mjs but not declared in any CSS file:`);
  for (const v of STALE_SYSTEM_VARS) console.log(`     ${v}`);
  console.log('   Remove these entries from SYSTEM_VARS to keep the exemption list accurate.\n');
}

// ── CSS class selector → CONTRACT cross-reference ─────────────────────────────
// Flags camelCase top-level CSS class selectors (e.g. .buttonPrimary, .sidePanel)
// that have no CONTRACT entry and no knownPluginSelectors exemption.
// FAIL - undocumented selectors indicate a plugin-specific component that should not exist.
const knownPluginSelectors = new Set(cfg.knownPluginSelectors ?? []);
let CONTRACT_KEYS = new Set();
try {
  const contract = await import(pathToFileURL(join(ROOT, 'structure-contract.mjs')).href);
  if (contract.CONTRACT) CONTRACT_KEYS = new Set(Object.keys(contract.CONTRACT));
} catch { /* structure-contract.mjs is optional */ }

let selectorFails = false;
if (CONTRACT_KEYS.size) {
  const seen = new Set();
  for (const m of rawCss.matchAll(/(?:^|[}\n])\s*\.([a-z][a-zA-Z0-9]*[A-Z][a-zA-Z0-9]*)\s*[{,]/gm)) {
    const cls = m[1];
    if (!CONTRACT_KEYS.has(cls) && !knownPluginSelectors.has(cls)) seen.add(cls);
  }
  if (seen.size) {
    selectorFails = true;
    console.log(`\n❌ UNDOCUMENTED SELECTORS (${seen.size}) - CSS component classes with no DS backing:\n`);
    for (const cls of [...seen].sort()) {
      console.log(`   .${cls}`);
      console.log(`     → Not in CONTRACT and not in ds-config.json → knownPluginSelectors.`);
      console.log(`     → Either add to CONTRACT (if it IS a DS component) or remove from CSS.\n`);
    }
  }
}

if (UNKNOWN.length || PLUGIN_OVERRIDE.length || selectorFails || (STRICT_NAMES && OTHER_NAME.length)) {
  process.exit(1);
} else {
  console.log('\nAll CSS vars trace back to a Figma token or documented system var. ✓\n');
  process.exit(0);
}
