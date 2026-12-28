// raw-census.mjs - every value written by hand in the project's styles, counted.
//
// The edit check reads what one edit adds; Gate 11 flags a literal only when it contradicts Figma. This reads
// every style file the project has (.css, .scss, .less, the <style> blocks of .vue and .svelte files) and lists each
// literal a token should carry, with its line and the token to use when the theme has one with that value:
//   • a colour (#hex, rgb(), hsl(), oklch(), a CSS name like green): an error, a token or not;
//   • a spacing (padding, margin, gap): an error, when the theme names spacing at all;
//   • a corner radius or a font size: an error when a token holds the value, a warning when none does;
//   • a duration (transition, animation): a warning, with the token when one holds it;
//   • a media query width that is none of the theme's breakpoints (nor one pixel below one, its other side): an
//     error with the nearest, when the theme names breakpoints at all. CSS cannot use a variable in a media query, so a
//     width equal to a breakpoint is the system's own value and no finding;
//   • a z-index other than -1, 0 or 1, and a shadow written out: warnings (uncommon values), with the token when one
//     holds the same.
// Every style file and every page's <style> blocks are read. In the theme files (paths.themeCSS, paths.pluginCSS) the
// custom properties are the tokens given their values, so only their other rules are read. A brand's own stylesheet
// (brands.css) gives the same tokens other values, so it is read the same way, and its values are never the system's.
// 0, a 1px hairline, a pill's 999px radius, calc(), and a value inside var() (a token, or a token's fallback) are left
// alone. Files are listed with the ones that guess most first.
//
// A baseline keeps the count falling (design-system-engine-census.json at the project root): the first run writes it;
// a run with fewer errors lowers it; a run where a file has more errors than the baseline says which and fails.
// Pure apart from censusOf (reads the project) and the baseline helpers (read and write the file).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative, resolve, extname } from 'node:path';
import { projectStyleFiles, styleOnly } from './a11y-static.mjs';
export { styleOnly };   // the census reads a component file's styles alone, and the patch proof reads them the same way
import { editTruth, themeSizes, normHex } from './edit-check.mjs';
import { colorHex, timeMs, COLOUR_NAMES } from './css-values.mjs';
import { newPath } from './names.mjs';
import { slashed } from './shown-path.mjs';
import { varLoops } from './var-loops.mjs';
import { varRoles, KEPT_CHECK as ROLE_KEPT, keptWhat as roleKeptWhat } from './var-roles.mjs';
import { componentNamesOf } from './lessons.mjs';
import { readKept, keptKey } from './kept.mjs';
import { breakpointsOf, offBreakpoint } from './media-widths.mjs';
import { nearestColour, semanticFirst } from './token-match.mjs';
import { noteFired } from './check-fires.mjs';

const HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g;
const FUNC_COLOUR = /\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\((?:[^()]|\([^()]*\))*\)/gi;
const NAMED_COLOUR = new RegExp(`(?<![\\w#.$@/-])(${[...COLOUR_NAMES].sort((a, b) => b.length - a.length).join('|')})(?![\\w(-])`, 'gi');
const VAR_SPAN = /var\((?:[^()]|\([^()]*\))*\)/g;
const SPACING = /^(padding|margin)(-(top|right|bottom|left|inline|block)(-(start|end))?)?$|^(row-|column-)?gap$/i;
const RADIUS = /^border(-(top|bottom|start|end)-(left|right|start|end))?-radius$/i;
const DURATION = /^(transition|animation)(-(duration|delay))?$/i;
// The kind of size a property takes, as the census counts it: spacing, radius, font size, or null.
export const sizeKind = (prop) => (SPACING.test(prop) ? 'spacing' : RADIUS.test(prop) ? 'radius' : prop === 'font-size' ? 'font size' : null);

// Comments blanked, line breaks kept, so every line keeps its number.
const blank = (t) => String(t).replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:\\])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
const px = (n, unit) => +(Number(n) * (/rem/i.test(unit) ? 16 : 1)).toFixed(3);
const norm = (v) => String(v).trim().toLowerCase().replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ');

// The tokens a value can be written with, from the theme: colours (by hex), sizes (by kind, in px), durations (in ms),
// z-indexes and shadows (as written). → { colours, sizes, durations, layers, shadows }
export function censusTokens(themeText, tokenByValue = null) {
  const durations = new Map(), layers = new Map(), shadows = new Map(), colours = tokenByValue ?? new Map();
  const add = (map, k, name) => { const l = map.get(k) ?? []; if (!l.includes(name)) l.push(name); map.set(k, l); };
  for (const m of String(themeText ?? '').matchAll(/(--[\w-]+)\s*:\s*([^;}\n]+)/g)) {
    const [name, raw] = [m[1], m[2].trim()];
    if (/^-?\d*\.?\d+m?s$/.test(raw)) { const ms = timeMs(raw); if (ms != null) add(durations, ms, name); continue; }
    if (/^-?\d+$/.test(raw) && /z-?index|layer|elevation|stack/i.test(name)) { add(layers, Number(raw), name); continue; }
    if (/break-?point|(^|-)bp(-|$)|screen|viewport/i.test(name) && /^\d*\.?\d+(px|rem|em)$/i.test(raw)) continue;   // a breakpoint (media-widths.mjs)
    if (/shadow|elevation/i.test(name) && /\d(px|rem)/.test(raw) && !/^var\(/.test(raw)) { add(shadows, norm(raw), name); continue; }
    if (!tokenByValue) { const k = /^#[0-9a-fA-F]{3,8}$/.test(raw) ? normHex(raw) : colorHex(raw); if (k) add(colours, k, name); }
  }
  // A semantic token named before a primitive that holds the same (token-match.mjs).
  for (const map of [colours, durations, layers, shadows]) for (const [k, list] of map) map.set(k, semanticFirst(list));
  return { colours, sizes: themeSizes(themeText), durations, layers, shadows, breakpoints: breakpointsOf(themeText) };
}

// The kinds one file's text is read for; a loop of variables is found across files, by censusOf.
const CENSUS_KINDS = ['colour', 'spacing', 'radius', 'font size', 'duration', 'z-index', 'shadow', 'breakpoint'];

const use = (names) => `var(${names[0]})${names.length > 1 ? ` (or ${names.slice(1, 3).map((t) => `var(${t})`).join(', ')})` : ''}`;

// One file's text → [{ line, kind, level: 'error'|'warning', prop, value, token, text }]. theme: a theme file, whose
// custom properties are the tokens themselves.
// exact: only the values a token holds, each with every token that does (names): the Usage page's count over a year of
// files, which needs no nearest colour and is no check of the project.
export function censusText(text, tokens, { theme = false, exact = false } = {}) {
  // A colour no token holds: the nearest the system has, by how it looks (token-match.mjs), for the person to choose.
  const entries = exact ? [] : [...(tokens?.colours ?? new Map())].flatMap(([h, ns]) => ns.map((n) => [n, h]));
  const nearOf = (hex) => { const m = hex ? nearestColour(hex, entries) : null; return m ? { near: { token: `var(${m.name})`, hex: m.hex, delta: m.delta } } : {}; };
  const nearText = (hex) => { const m = hex ? nearestColour(hex, entries) : null; return m ? `; the nearest is var(${m.name}) (${m.hex}, ΔE ${m.delta})` : ''; };
  const out = [], seen = new Set();
  const lines = blank(text).split('\n');
  lines.forEach((raw, i) => {
    const line = i + 1;
    // A media query's widths, held to the theme's breakpoints: one equal to a breakpoint, or a pixel below it (the
    // max-width that pairs with its min-width), is the system's own. The rest of the line (a rule written on it) is still
    // read below, where a media query's width is no spacing, radius or font size.
    if (!exact) for (const w of offBreakpoint(raw, tokens?.breakpoints)) {
      out.push({ line, kind: 'breakpoint', level: 'error', prop: '@media', value: w.value, same: w.px, token: null, near: { token: `var(${w.near.name})`, value: w.near.px },
        text: `@media ${w.value} is not a breakpoint of the design system; the nearest is ${w.near.name} (${w.near.px}px)` });
    }
    for (const m of raw.matchAll(/(?:^|[\s;{])(--[\w-]+|[a-z-]+)\s*:\s*([^;{}]+)/gi)) {
      const prop = m[1].toLowerCase(), value = m[2].trim();
      // A selector's pseudo-class (a:hover) has no value worth reading; a declaration has a property name.
      if (/^(hover|focus|active|visited|before|after|not|is|where|has|root|nth-child|first-child|last-child|focus-visible|focus-within|checked|disabled)$/i.test(prop)) continue;
      const bare = value.replace(VAR_SPAN, ' ');
      const custom = prop.startsWith('--');
      if (custom && theme) continue;
      // Colours, anywhere in a value (a border, a shadow, a gradient), the custom properties of a component file included.
      const colours = [...bare.matchAll(HEX)].map((x) => x[0]).concat([...bare.matchAll(FUNC_COLOUR)].map((x) => x[0]), /url\(/i.test(bare) ? [] : [...bare.matchAll(NAMED_COLOUR)].map((x) => x[0]));
      for (const c of colours) {
        const k = /^#/.test(c) ? normHex(c) : colorHex(c);
        if (!k) continue;
        const names = tokens.colours.get(k);
        if (exact) { if (names) out.push({ line, kind: 'colour', prop, value: c, same: k, token: names[0], names }); continue; }
        out.push({ line, kind: 'colour', level: 'error', prop, value: c, same: k, token: names?.[0] ?? null, ...(names ? {} : nearOf(k)), text: names ? `${prop}: ${c} is written by hand; use ${use(names)}` : `${prop}: ${c} is not a colour of the design system${nearText(k)}` });
      }
      if (custom || /calc\(|min\(|max\(|clamp\(/i.test(bare)) continue;
      const kind = sizeKind(prop);
      if (kind) {
        const table = tokens.sizes?.[kind];
        for (const x of bare.matchAll(/(^|[\s,(/])(-?\d*\.?\d+)(px|rem)\b/gi)) {
          const v = px(x[2], x[3]);
          if (Math.abs(v) <= 1 || v < 0) continue;
          const names = table?.get(v);
          if (!names && kind === 'radius' && v >= 999) continue;
          if (!names && kind === 'spacing' && !table?.size) continue;   // the system names no spacing
          const text = `${x[2]}${x[3]}`;
          out.push({ line, kind, level: names || kind === 'spacing' ? 'error' : 'warning', prop, value: text, same: v, token: names?.[0] ?? null, ...(exact ? { names } : {}),
            text: names ? `${prop}: ${text} is written by hand; use ${use(names)}` : `${prop}: ${text} is not a ${kind === 'spacing' ? 'spacing value' : kind} of the design system` });
        }
      }
      if (DURATION.test(prop)) {
        for (const x of bare.matchAll(/(^|[\s,])(\d*\.?\d+m?s)\b/gi)) {
          const ms = timeMs(x[2]);
          if (!ms) continue;
          const names = tokens.durations.get(ms);
          out.push({ line, kind: 'duration', level: 'warning', prop, value: x[2], same: ms, token: names?.[0] ?? null, ...(exact ? { names } : {}), text: names ? `${prop}: ${x[2]} is written by hand; use ${use(names)}` : `${prop}: ${x[2]} is not a duration of the design system` });
        }
      }
      if (prop === 'z-index' && /^-?\d+$/.test(bare.trim())) {
        const n = Number(bare.trim());
        if (Math.abs(n) > 1) { const names = tokens.layers.get(n); out.push({ line, kind: 'z-index', level: 'warning', prop, value: String(n), token: names?.[0] ?? null, ...(exact ? { names } : {}), text: names ? `z-index: ${n} is written by hand; use ${use(names)}` : `z-index: ${n} is a layer the design system does not name` }); }
      }
      if (/^(box|text)-shadow$/.test(prop) && /\d(px|rem)/.test(bare) && !/^\s*none\s*$/i.test(bare)) {
        const names = tokens.shadows.get(norm(value));
        out.push({ line, kind: 'shadow', level: 'warning', prop, value: value.slice(0, 60), token: names?.[0] ?? null, ...(exact ? { names } : {}), text: names ? `${prop} is written out by hand; use ${use(names)}` : `${prop}: ${value.slice(0, 60)} is a shadow the design system does not name` });
      }
    }
  });
  // The same value on one line (a transition listing three properties at 0.15s, or at 0.15s and 150ms) is one finding.
  const found = out.filter((x) => { const k = `${x.line}|${x.kind}|${x.prop}|${x.same ?? x.value}`; if (seen.has(k)) return false; seen.add(k); return true; });
  return exact ? found.filter((x) => x.token) : noteFired('raw-census.mjs', found, { kinds: CENSUS_KINDS });
}

// The whole project: { files: [{ file, errors, warnings, findings }], errors, warnings, byKind } with the files that
// guess most first.
export function censusOf(ROOT, cfg = {}) {
  const truth = editTruth(ROOT, cfg);
  const themePaths = [cfg.paths?.themeCSS ?? 'src/theme.css', ...[cfg.paths?.pluginCSS ?? []].flat()].flat().map((p) => resolve(ROOT, p));
  const read = (f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } };
  const tokens = censusTokens(themePaths.map(read).join('\n'), truth.tokenByValue);
  tokens.sizes = truth.sizes;
  const brandSheets = [cfg.brands?.css ?? []].flat().filter((f) => typeof f === 'string' && !/^https?:/.test(f)).map((p) => resolve(ROOT, p));
  const valued = new Set([...themePaths, ...brandSheets]);
  const files = [], texts = [], byFile = new Map();
  const all = [...new Set([...projectStyleFiles(ROOT, { html: true }), ...themePaths.filter((p) => existsSync(p))])];
  for (const f of all) {
    const text = ['.vue', '.svelte', '.html', '.htm'].includes(extname(f).toLowerCase()) ? styleOnly(read(f)) : read(f);
    const file = slashed(relative(ROOT, f));
    texts.push({ file, text });
    const findings = censusText(text, tokens, { theme: valued.has(resolve(f)) });
    if (findings.length) byFile.set(file, findings);
  }
  // A CSS variable that comes back to itself through its var(), across the theme and the component styles
  // (var-loops.mjs): an error at the first property of the loop, with every other file and line in its text.
  const loops = varLoops(texts);
  noteFired('raw-census.mjs', loops.map(() => 'var loop'), { kinds: ['var loop'] });
  for (const l of loops) {
    const list = byFile.get(l.file) ?? [];
    list.push({ line: l.line, kind: 'var loop', level: 'error', prop: l.loop[0], value: l.loop.join(' → '), token: null, text: `${l.text} (${l.where.join(', ')})` });
    byFile.set(l.file, list);
  }
  // A component's custom property set from one made for another job (var-roles.mjs): a warning at its line, with the
  // token of its own job that holds the same value when the theme has one, so the patch writes that one in its place.
  const roles = varRoles(texts, { themeFiles: [...valued].map((p) => slashed(relative(ROOT, p))), components: componentNamesOf(ROOT, cfg) });
  noteFired('raw-census.mjs', roles.map(() => 'role'), { kinds: ['role'] });
  // What the team keeps on purpose drops out, and is said apart with its reason.
  const keptBy = new Map(readKept(ROOT).filter((d) => d.check === ROLE_KEPT).map((d) => [d.key, d]));
  const kept = [];
  for (const r of roles) {
    const d = keptBy.get(keptKey(`${ROLE_KEPT} :: ${roleKeptWhat(r)}`));
    if (d) { kept.push({ ...r, reason: d.reason, by: d.by ?? null }); continue; }
    const list = byFile.get(r.file) ?? [];
    list.push({ line: r.line, kind: 'role', level: 'warning', prop: r.name, value: r.to ? r.value : null, token: r.to && r.value ? `var(${r.to})` : null, text: r.text, uses: r.uses, role: r.role, to: r.to });
    byFile.set(r.file, list);
  }
  for (const [file, findings] of byFile) files.push({ file, errors: findings.filter((x) => x.level === 'error').length, warnings: findings.filter((x) => x.level === 'warning').length, findings });
  files.sort((a, b) => b.errors - a.errors || b.warnings - a.warnings || a.file.localeCompare(b.file));
  const byKind = {};
  for (const f of files) for (const x of f.findings) byKind[x.kind] = (byKind[x.kind] ?? 0) + 1;
  return { files, errors: files.reduce((n, f) => n + f.errors, 0), warnings: files.reduce((n, f) => n + f.warnings, 0), byKind, tokens, themePaths: [...valued].map((p) => slashed(relative(ROOT, p))), kept };
}

// ── The baseline: the count only falls ──────────────────────────────────────────────────────────────────────────────
export const CENSUS_FILE = newPath('census');
export function censusSnapshot(census, at = new Date().toISOString()) {
  return { at, errors: census.errors, warnings: census.warnings, files: Object.fromEntries(census.files.map((f) => [f.file, { errors: f.errors, warnings: f.warnings }])) };
}
// census against the baseline (or null) → { first, grew: [{ file, was, now }], fell, total: { was, now } }
export function censusAgainst(census, base) {
  if (!base) return { first: true, grew: [], fell: false, total: { was: null, now: census.errors } };
  const grew = census.files.filter((f) => f.errors > (base.files?.[f.file]?.errors ?? 0)).map((f) => ({ file: f.file, was: base.files?.[f.file]?.errors ?? 0, now: f.errors }));
  return { first: false, grew, fell: !grew.length && census.errors < base.errors, total: { was: base.errors, now: census.errors } };
}
export function readCensusBaseline(ROOT) { try { return JSON.parse(readFileSync(join(ROOT, CENSUS_FILE), 'utf8')); } catch { return null; } }
export function writeCensusBaseline(ROOT, census) { writeFileSync(join(ROOT, CENSUS_FILE), JSON.stringify(censusSnapshot(census), null, 2) + '\n'); }

// The lines a run prints. top: how many files to list in full (the rest counted).
export function censusLines(census, against, { top = 10, each = 8 } = {}) {
  const kinds = Object.entries(census.byKind).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ');
  if (!census.files.length) return ['✅ No value written by hand in the project\'s styles: every colour, size, duration, layer and shadow is a token.'];
  const out = [`Values written by hand in the project's styles: ${census.errors} error${census.errors === 1 ? '' : 's'}, ${census.warnings} warning${census.warnings === 1 ? '' : 's'} in ${census.files.length} file${census.files.length === 1 ? '' : 's'} (${kinds}), the files that guess most first:`];
  for (const f of census.files.slice(0, top)) {
    out.push(`  ${f.file}: ${f.errors} error${f.errors === 1 ? '' : 's'}, ${f.warnings} warning${f.warnings === 1 ? '' : 's'}`);
    for (const x of f.findings.slice(0, each)) out.push(`    ${x.level === 'error' ? '✗' : '!'} line ${x.line}, ${x.text}`);
    if (f.findings.length > each) out.push(`    and ${f.findings.length - each} more`);
  }
  if (census.files.length > top) out.push(`  and ${census.files.length - top} more file${census.files.length - top === 1 ? '' : 's'}`);
  if (against.first) out.push(`The count is now the baseline (${CENSUS_FILE}): from here it only falls. Commit the file with the change.`);
  else if (against.grew.length) out.push(`✗ More values written by hand than the baseline in ${against.grew.length} file${against.grew.length === 1 ? '' : 's'}: ${against.grew.map((g) => `${g.file} (${g.was} → ${g.now})`).join(', ')}. Use the tokens named above.`);
  else if (against.fell) out.push(`✓ Down from ${against.total.was} to ${against.total.now} errors: the baseline is lowered (${CENSUS_FILE}). Commit the file with the change.`);
  else out.push(`No file has more than the baseline (${against.total.was} errors).`);
  return out;
}
