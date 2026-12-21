// var-fallbacks.mjs - a var() fallback that says something other than its token.
//
// var(--text-strong, #333) shows #333 exactly where the variable is missing: a theme that did not load, a component
// inside a shadow root the theme does not reach, a page that embeds it. A fallback written once and never touched again
// drifts from its token, and the drift is only ever seen where the theme already failed. The census leaves a value
// inside var() alone (it is the token's), so this reads each fallback against the token it stands in for.
//
// Each token is resolved in every mode the theme declares (mode-resolver.mjs: the modes in ds-config.json, else the
// ones the theme's own blocks override), through its aliases (css-source.mjs). A fallback that equals none of those
// values is a finding, with the file, the line, the fallback and the token's values, and what to write: the token's
// value when every mode agrees, else its base value, or no fallback at all.
//
// Left alone: a token the theme does not declare (a component's own property, whose fallback is its default), a
// fallback that is itself a var() (a chain, read where it is declared), one built from a template's ${…}, and a value
// no mode resolves. Read across the frameworks alike: style files, the <style> blocks and inline styles of Vue,
// Svelte and HTML files, and the strings of .js, .ts, .jsx and .tsx files (a React style object, an Angular
// component's styles, a Lit css`` block, a plain custom element's template).
//
//   fallbackUses(text)                        → [{ line, token, fallback, written }] every var() with a literal fallback
//   tokenValues(sources, modes)               → Map(token → [{ mode, value }]) each declared token in each mode
//   themeModes(themeText, cfg)                → the modes to resolve in
//   fallbackFindings(uses, values)            → [{ line, token, fallback, written, values, use, text }]
//   fallbacksOf(ROOT, cfg, { themePaths })    → [{ file, line, … }] the whole project's
//   fallbackLines(found, { top })             → the lines a run prints
// Pure apart from fallbacksOf (reads the project).
import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { projectStyleFiles, projectScriptFiles } from './a11y-static.mjs';
import { rootTokens, resolveVars, canonValue, blankComments } from './css-source.mjs';
import { loadModes, modeOverrides } from './mode-resolver.mjs';
import { sameValue } from './css-values.mjs';
import { slashed } from './shown-path.mjs';
import { noteFired } from './check-fires.mjs';

// Comments blanked, line breaks kept: a fallback quoted in a comment is prose. Block comments in every language read
// here, and // comments only where a line starts with one (a URL's // stays).
const blank = (t) => blankComments(String(t ?? '')).replace(/^(\s*)\/\/[^\n]*/gm, (m, s) => s + ' '.repeat(m.length - s.length));

// Every var(--name, fallback) whose fallback is a value written out. The fallback runs to the var()'s own closing
// parenthesis, so rgb(0 0 0 / 0.5) and a font stack with commas are read whole.
export function fallbackUses(text) {
  const src = blank(text), out = [];
  const lineAt = (i) => src.slice(0, i).split('\n').length;
  for (const m of src.matchAll(/var\(\s*(--[A-Za-z0-9][\w-]*)\s*,/g)) {
    let depth = 1, i = m.index + m[0].length;
    const start = i;
    for (; i < src.length && depth; i++) {
      if (src[i] === '(') depth++;
      else if (src[i] === ')') depth--;
      else if (src[i] === '\n' || src[i] === ';' || src[i] === '{' || src[i] === '}') break;
    }
    if (depth) continue;   // never closed on its line: not a var() this can read
    const fallback = src.slice(start, i - 1).trim();
    // A string the code puts together ('var(--x, ' + c + ')') is not a value written out: its quotes do not pair.
    const odd = (q) => (fallback.split(q).length - 1) % 2;
    if (!fallback || /var\(|\$\{|`|\s\+\s/.test(fallback) || odd("'") || odd('"')) continue;
    out.push({ line: lineAt(m.index), token: m[1], fallback, written: src.slice(m.index, i) });
  }
  return out;
}

// The modes a theme is resolved in: the ones ds-config.json names, else its base and every block it overrides in.
export function themeModes(themeText, cfg = {}) {
  if (cfg?.figma?.modes?.length) return loadModes(cfg).map((m) => ({ name: m.name, cssSelector: m.cssSelector }));
  const seen = new Set(['root']), modes = [{ name: 'base', cssSelector: 'root' }];
  for (const o of modeOverrides(themeText)) if (!seen.has(o.selector)) { seen.add(o.selector); modes.push({ name: o.words[0], cssSelector: o.selector }); }
  return modes;
}

// Each token the theme declares, resolved through its aliases in every mode. A light-dark() value counts as both.
export function tokenValues(sources, modes) {
  const src = sources.map((s) => ({ file: s.file ?? '', text: blankComments(s.text ?? '') }));
  const out = new Map();
  for (const mode of modes) {
    const vars = rootTokens(src, mode);
    for (const [name, decl] of vars) {
      const r = resolveVars(decl.value, vars);
      if (r.unresolved.length || /var\(/.test(r.value)) continue;
      const ld = r.value.match(/^light-dark\(\s*((?:[^(),]|\([^()]*\))+?)\s*,\s*((?:[^(),]|\([^()]*\))+?)\s*\)$/i);
      const list = out.get(name) ?? [];
      for (const value of ld ? [ld[1], ld[2]] : [r.value]) if (!list.some((x) => x.value === value)) list.push({ mode: mode.name, value });
      out.set(name, list);
    }
  }
  return out;
}

const same = (a, b) => sameValue(a, b, 'any') ?? (canonValue(a) === canonValue(b));
const listed = (values) => values.map((v) => `${v.mode} ${v.value}`).join(' · ');

// The uses whose fallback matches none of its token's values.
export function fallbackFindings(uses, values) {
  const out = [];
  for (const u of uses) {
    const vals = values.get(u.token);
    if (!vals?.length || vals.some((v) => same(u.fallback, v.value))) continue;
    const one = vals.every((v) => same(v.value, vals[0].value));
    const use = vals[0].value;
    out.push({ ...u, kind: 'fallback', values: vals, use,
      text: `${u.written} falls back to ${u.fallback}, which is none of ${u.token}'s values (${listed(vals)}). Write ${one ? use : `${use}, its ${vals[0].mode} value,`} as the fallback, or no fallback at all` });
  }
  return out;
}

// The whole project: every style file and script, against the theme (paths.themeCSS and paths.pluginCSS).
export function fallbacksOf(ROOT, cfg = {}, { themePaths = null } = {}) {
  const read = (f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } };
  const themes = (themePaths ?? [cfg.paths?.themeCSS ?? 'src/theme.css', ...[cfg.paths?.pluginCSS ?? []].flat()].flat()).map((p) => resolve(ROOT, p));
  const sources = themes.map((p) => ({ file: p, text: read(p) })).filter((s) => s.text);
  if (!sources.length) return noteFired('var-fallbacks.mjs', []);
  const values = tokenValues(sources, themeModes(sources.map((s) => s.text).join('\n'), cfg));
  const files = [...new Set([...projectStyleFiles(ROOT, { html: true }), ...projectScriptFiles(ROOT), ...themes.filter((p) => sources.some((s) => s.file === p))])];
  const found = [];
  for (const f of files) {
    const text = read(f);
    if (!/var\(\s*--[\w-]+\s*,/.test(text)) continue;
    for (const x of fallbackFindings(fallbackUses(text), values)) found.push({ file: slashed(relative(ROOT, f)), ...x });
  }
  found.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  return noteFired('var-fallbacks.mjs', found);
}

// The lines a run prints: nothing when every fallback agrees with its token.
export function fallbackLines(found, { top = 12 } = {}) {
  if (!found?.length) return [];
  const files = new Set(found.map((x) => x.file)).size;
  const out = [`${found.length} var() fallback${found.length === 1 ? '' : 's'} in ${files} file${files === 1 ? '' : 's'} say${found.length === 1 ? 's' : ''} something other than the token, and show${found.length === 1 ? 's' : ''} exactly where the theme did not load:`];
  for (const x of found.slice(0, top)) out.push(`  ! ${x.file}:${x.line}, ${x.text}`);
  if (found.length > top) out.push(`  and ${found.length - top} more`);
  return out;
}
