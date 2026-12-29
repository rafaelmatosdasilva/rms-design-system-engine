// control-center-check.mjs - the control center is held to the system it shows.
//
// The page's own CSS (every <style> block but the system's, which the template marks data-system) may use the
// system's tokens and nothing else for how it looks: no colour, font, text size, weight or line height of its own.
// Layout (widths, grids, positions, a 1px rule), spacing and corners are the template's: a space or a radius is one of
// its own steps (--cc-space-…, --cc-radius…), never a number written in place. A look role the system has no
// token for, left to the browser's own, is listed too.
//
// Built and published, it is also held to what a page owes its readers: every file it links to is there beside it (a
// missing one fails it, so a page with a hole is never published), and its weight, the page and every file it loads, is
// said, with a warning past WEIGHT_WARN_MB and where most of it goes.
//
// So are the token files its Export menu hands over: each is held to its format and read back into the values the Tokens
// page lists (export-check.mjs exportFaults). A value lost, changed or that is none fails the page.
//
//   import { checkControlCenterPage } from './control-center-check.mjs'   → [{ selector, property, value, why }]
//   node audit.mjs --control-center-check [page.html]                  prints them; exit 1 when there are any
import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { readPage, dataIn } from './control-center-files.mjs';
import { markupFindings } from './a11y-static.mjs';
import { slashed } from './shown-path.mjs';
import { noteFired } from './check-fires.mjs';
import { exportFaults } from './export-check.mjs';

const COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(|(?<![\w-])(?:white|black|red|green|blue|gray|grey|silver|orange|yellow|purple|pink|navy|teal)(?![\w-])/i;
const LENGTH = /(?<![\w-])-?\d*\.?\d+(?:px|rem|em|pt)\b/;
const OK_WORD = /^(?:inherit|initial|unset|revert|none|normal|0|auto|transparent|currentcolor)$/i;

// The CSS blocks the page itself wrote: every <style> but the one the template marks data-system.
export function pageOwnCss(html) {
  return [...String(html).matchAll(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi)].filter((m) => !/\bdata-system\b/i.test(m[1])).map((m) => m[2]).join('\n')
    .replace(/@font-face\s*\{[^}]*\}/g, '');   // a font file the page carries (its own, written in as data) is not a style it sets
}

// Every declaration with its selector, @media and nesting flattened: [{ selector, property, value }].
function declarations(css) {
  const out = [];
  const text = String(css).replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of text.matchAll(/([^{}@;]+)\{([^{}]*)\}/g)) {
    const selector = m[1].trim().replace(/\s+/g, ' ');
    for (const d of m[2].split(';')) {
      const i = d.indexOf(':');
      if (i < 0) continue;
      const property = d.slice(0, i).trim().toLowerCase(), value = d.slice(i + 1).trim().replace(/\s*!important$/, '');
      if (property && value) out.push({ selector, property, value });
    }
  }
  return out;
}

// The classes the page puts on its own buttons and links (in its markup and in the strings its script writes).
export function controlClasses(html) {
  const out = new Set();
  for (const m of String(html).matchAll(/<(?:a|button)\b[^>]*?\bclass\s*=\s*["']([^"'+]+)["']/gi)) m[1].split(/\s+/).forEach((c) => c && out.add(c));
  for (const m of String(html).matchAll(/createElement\(\s*['"](?:a|button)['"]\s*\)[^;]*;\s*\w+\.className\s*=\s*['"]([^'"]+)['"]/g)) m[1].split(/\s+/).forEach((c) => c && out.add(c));
  return out;
}

// A button or link the page draws itself: a rule of its own that gives one a box (a fill, a border, a corner radius
// or a raised shadow). The system's own button draws it, or the browser's plain one. The page's defaults for a control
// the system lacks (its segmented control, a property's switch, its dropdown, tooltip, card and the component grid's tile) are drawn only with the page's roles (--cc-*), so they
// pass when every value is one of those roles, a keyword or a round corner.
const BOX = /^(background(-color)?|border(-(top|right|bottom|left))?(-(width|style|color))?|border-radius|box-shadow)$/;
const DEFAULT_CONTROL = /\.(cc-switch--default|pg-switch|cc-select-trigger|cc-btn--info|cc-tip-bubble|cc-card|cc-cgrid-item|cc-nav|cc-chip|cc-chip--menu|cc-tab|cc-tk-alias|cc-btn--s|cc-mx-sort|cc-mx-cell|cc-mx-close|cc-mx-go|cc-btn|cc-btn--icon|cc-cp-tok|cc-te-comp|cc-te-tg|cc-dep-go|cc-search-clear|cc-about-btn|cc-results|cc-status|tl-pt|tl-ctl|tl-rel|tl-chart|cc-finder|cc-finder-x|cc-fd-try|cc-fd-rail|cc-fd-send|cc-fd-more|cc-fd-ph)(?![\w-])/;
const ROLES_ONLY = (v) => !v.replace(/var\(--cc-[\w-]+(?:,\s*[^()]*)?\)|calc|max|min|(?<![\w.%-])(?:solid|dashed|transparent|none|50%|0px|1px|0)(?![\w.%-])|[\s(),*+/-]/g, '');   // a slash: a corner wide and high apart, each of the roles
function drawsControl(d, classes) {
  if (!BOX.test(d.property) || /^(none|0|0px|transparent|inherit|initial|unset)$/i.test(d.value) || /\.pg-preview\b/.test(d.selector)) return false;
  if (DEFAULT_CONTROL.test(d.selector) && ROLES_ONLY(d.value)) return false;
  if (d.property === 'box-shadow' && /\binset\b/.test(d.value)) return false;   // a line marking the current item
  if (/^border-(top|bottom)$/.test(d.property) && ROLES_ONLY(d.value)) return false;   // a line between a list's items, in the page's own line: a divider, not a box
  // The current item of the page's own menu, or the one under the pointer, on one of the page's backgrounds: marked,
  // not drawn as a control.
  if (/^background(-color)?$/.test(d.property) && (/\.active\b|\[aria-current/.test(d.selector) || /\.cc-nav a:hover\b/.test(d.selector)) && /^var\(--cc-[\w-]+\)$/.test(d.value.trim())) return false;
  return d.selector.split(',').some((part) => {
    const subject = part.trim().split(/\s+|>|\+|~/).filter(Boolean).pop() ?? '';
    const tag = /^(a|button)(?![\w-])/i.test(subject);
    const cls = [...subject.matchAll(/\.([\w-]+)/g)].some((m) => classes.has(m[1]));
    return tag || cls;
  });
}

// Its findings say a property, not a kind: the check each is counted under (feature-checks.mjs, check-fires.mjs). A
// warning (the page's weight) is said, never a fault.
export const pageCheckKind = (f) => (f.warning || f.property === 'export' ? null : f.property === 'file' ? 'missing-file' : f.property === 'accessibility' ? 'page-accessibility' : f.property === 'preview' ? 'empty-preview' : 'off-system');

export function checkControlCenterPage(html) {
  const found = [];
  const add = (d, why) => found.push({ selector: d.selector, property: d.property, value: d.value, why });
  const classes = controlClasses(html);
  for (const d of declarations(pageOwnCss(html))) {
    const { property: p } = d;
    if (drawsControl(d, classes)) { add(d, 'a button or link the page draws itself: use the system\'s own button, or the browser\'s plain one'); continue; }
    // The role defaults (--cc-*: Canvas, CanvasText, the browser's sizes) are the fallback, not the look.
    if (p.startsWith('--')) continue;
    const v = d.value.replace(/var\([^()]*(?:\([^()]*\)[^()]*)*\)/g, 'VAR');
    if (COLOUR.test(v)) { add(d, 'a colour that is not one of the page\'s tokens'); continue; }
    // A code block's own monospace face is the page's on purpose: code is read in one, whatever the system's text is.
    const codeFace = p === 'font-family' && /(^|,)\s*monospace\s*$/i.test(v) && /(code|pre|kbd|samp)(?![\w-])/i.test(d.selector);
    // The template's own two faces (Schibsted Grotesk for its words, JetBrains Mono for its labels, names and values), the same on
    // every system and theme (the owner's, 1 December 2026), and the system's own font given back to its previews.
    const templateFace = p === 'font-family' && (/^\s*"?(Schibsted Grotesk|JetBrains Mono)"?\s*(,|$)/.test(v) || /^VAR$/.test(v.trim()));
    if (p === 'font-family' && !/^inherit$/i.test(v) && !codeFace && !templateFace) add(d, 'a font that is not one of the page\'s two faces (--cc-font-text, --cc-font-mono)');
    else if (p === 'font-size' && LENGTH.test(v)) add(d, 'a text size that is not one of the page\'s text sizes');
    // A step above the system's own weight (calc(var(--cc-m-weight) + 100)) is still its weight, a step heavier.
    else if (p === 'font-weight' && /\d/.test(v) && !/^calc\(VAR\s*[+-]\s*\d{3}\)$/.test(v)) add(d, 'a weight that is not one of the page\'s two weights');
    else if (p === 'line-height' && /\d/.test(v) && v !== '0') add(d, 'a line height that is not one of the page\'s');
    else if (/^border(-[a-z]+)*-radius$/.test(p) && LENGTH.test(v) && !/^0(px)?$/.test(v)) add(d, 'a corner radius that is not one of the page\'s radii');
    else if (/^(padding|margin|gap|row-gap|column-gap)(-[a-z]+)*$/.test(p) && v.split(/\s+/).some((x) => LENGTH.test(x) && Math.abs(parseFloat(x)) > 2 && !OK_WORD.test(x))) add(d, 'a space that is not one of the page\'s spacing tokens');
    else if (p === 'font' && !/^(VAR|inherit)$/i.test(v)) add(d, 'a font shorthand of its own');
  }
  // The page is held to the accessibility rules it checks others by: what the static check finds in its own markup.
  // The system's own icon sheet (#ds-icon-sheet) is the system's, not the page's: what the check finds in an icon there
  // (one that paints itself white) is listed for the system, never a failure of the page.
  const markup = String(html).replace(/<script\b[\s\S]*?(?:<\/script\b[^>]*>|$)/gi, '').replace(/<style\b[\s\S]*?(?:<\/style\b[^>]*>|$)/gi, '');
  const sheet = /<svg\b[^>]*\bid\s*=\s*["']ds-icon-sheet["'][^>]*>[\s\S]*?<\/svg>/i.exec(markup)?.[0] ?? '';
  const own = sheet ? markup.replace(sheet, (m) => m.replace(/[^\n]/g, ' ')) : markup;
  for (const f of markupFindings(own)) found.push({ selector: `line ${f.line ?? '?'}`, property: 'accessibility', value: f.kind ?? '', why: f.desc ?? 'an accessibility problem in the page itself' });
  if (sheet) for (const f of markupFindings(sheet)) found.push({ selector: 'the system\'s icons', property: 'accessibility', value: f.kind ?? '', why: f.desc ?? 'an accessibility problem in one of the system\'s icons', warning: true });
  return noteFired('control-center-check.mjs', found, { kinds: ['off-system', 'page-accessibility'], kindOf: pageCheckKind });
}

// A warning (one of the system's icons, a weight) is listed, never a failure.
export const failures = (found) => found.filter((f) => !f.warning);
export function checkLines(found) {
  const bad = failures(found), warn = found.filter((f) => f.warning);
  const icons = warn.filter((f) => f.property === 'accessibility'), weight = warn.filter((f) => f.property === 'weight'), notes = warn.filter((f) => f.property === 'export');
  const warnLines = [...icons.map((f) => `   ⚠️  ${f.why}`), ...weight.map((f) => `   ${f.info ? 'ℹ️ ' : '⚠️ '} ${f.why.charAt(0).toUpperCase()}${f.why.slice(1)}.`),
    ...(notes.length ? [`   ⚠️  ${notes.length} thing${notes.length === 1 ? '' : 's'} in the token files the page gives that their format has no place for as the system has ${notes.length === 1 ? 'it' : 'them'}:`, ...notes.slice(0, 5).map((f) => `      ${f.selector}: ${f.why}`), ...(notes.length > 5 ? [`      … and ${notes.length - 5} more`] : [])] : [])];
  if (!bad.length) return ["✅ Control center check: the page's look is its own, every colour, face, size, space and corner one of its tokens.", ...warnLines];
  const files = bad.filter((f) => f.property === 'file'), exported = bad.filter((f) => f.property === 'export'), look = bad.length - files.length - exported.length;
  return [`❌ Control center check: ${[look ? `${look} thing${look === 1 ? '' : 's'} on the page not from the system` : '', exported.length ? `${exported.length} value${exported.length === 1 ? '' : 's'} wrong in the tokens the page gives` : '', files.length ? `${files.length} file${files.length === 1 ? '' : 's'} the page links to not there` : ''].filter(Boolean).join(', ')}`,
    ...bad.slice(0, 40).map((f) => (f.property === 'export' ? `   • ${f.selector}: ${f.why}` : `   • ${f.selector} { ${f.property}: ${f.value} }: ${f.why}`)),
    ...(bad.length > 40 ? [`   … and ${bad.length - 40} more`] : []), ...warnLines];
}

// The local files a page names: each src and href that is not an anchor, a data URL or an address on the web.
const NOT_A_FILE = /^(#|data:|blob:|https?:|\/\/|mailto:|tel:|javascript:|about:|\{\{)/i;
export function localFiles(html) {
  const out = new Set();
  const markup = String(html).replace(/<(script|style)\b([^>]*)>[\s\S]*?<\/\1>/gi, '<$1$2></$1>');   // a tag's own attributes, never the code inside it
  for (const m of markup.matchAll(/<(?:script|link|img|a|source|iframe|video|audio)\b[^>]*?\s(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
    const ref = m[1].trim();
    if (!ref || NOT_A_FILE.test(ref)) continue;
    let path = ref.split(/[?#]/)[0];
    try { path = decodeURIComponent(path); } catch { /* kept as written */ }
    if (path) out.add(path);
  }
  // The page's data, which its loader writes in (control-center-files.mjs): named on that script as data-src.
  for (const m of markup.matchAll(/<script\b[^>]*\bid=["'](?:cc|sg)-data["'][^>]*\sdata-src\s*=\s*["']([^"']+)["']/gi)) if (!NOT_A_FILE.test(m[1])) out.add(m[1].split(/[?#]/)[0]);
  return [...out];
}

// The page's weight: its own file and each local file it names that is there, the largest first.
export const WEIGHT_WARN_MB = 25;
export function pageWeight(file) {
  const dir = dirname(resolve(file)), files = [{ file: slashed(relative(dir, resolve(file))), bytes: statSync(file).size }];
  for (const f of localFiles(readFileSync(file, 'utf8'))) {
    const abs = resolve(dir, f);
    if (abs !== resolve(file) && existsSync(abs) && statSync(abs).isFile()) files.push({ file: f, bytes: statSync(abs).size });
  }
  files.sort((a, b) => b.bytes - a.bytes);
  return { bytes: files.reduce((n, f) => n + f.bytes, 0), files };
}
const mb = (b) => `${(b / 1048576).toFixed(b < 10 * 1048576 ? 1 : 0)} MB`;

// What the built page owes its readers: every file it links to there, and its weight said (a warning past the budget).
export function pageFindings(file, { warnMB = WEIGHT_WARN_MB } = {}) {
  const found = [];
  const dir = dirname(resolve(file));
  for (const f of localFiles(readFileSync(file, 'utf8'))) {
    if (!existsSync(join(dir, f))) found.push({ selector: 'link', property: 'file', value: f, why: `a file the page links to is not there (${f}): publish the page with the files beside it, or build it again` });
  }
  const w = pageWeight(file);
  const top = w.files.slice(0, 3).map((f) => `${f.file} ${mb(f.bytes)}`).join(', ');
  found.push({ selector: 'page', property: 'weight', value: mb(w.bytes), bytes: w.bytes, warning: true, info: w.bytes <= warnMB * 1048576,
    why: w.bytes > warnMB * 1048576 ? `the page and its files weigh ${mb(w.bytes)}, past ${warnMB} MB, slow to open on a phone or a slow connection; the largest: ${top}` : `the page and its files weigh ${mb(w.bytes)} (the largest: ${top})` });
  return noteFired('control-center-check.mjs', found, { kinds: ['missing-file'], kindOf: pageCheckKind });
}

// The page with the files it links beside it written back in (its styles and code: control-center-files.mjs), and what the
// built page owes its readers.
export function checkFile(file, opts = {}) { const html = readPage(file); return [...checkControlCenterPage(html, opts), ...pageFindings(file), ...downloadFindings(dataIn(html)), ...editorFindings(html)]; }

// The theme editor's preview: with components the code draws, at least one is in it. A page whose editor would open on
// nothing is stopped before it is published.
export function editorFindings(html) {
  let plan = null; try { plan = JSON.parse(/<script type="application\/json" id="cc-theme-editor-data">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? 'null')?.specimen; } catch { /* no editor on this page */ }
  const found = plan && plan.drawn > 0 && !(plan.sections ?? []).length ? [{ selector: '#cc-theme-editor-data', property: 'preview', value: String(plan.drawn), why: `the theme editor's preview is empty, though the code draws ${plan.drawn} component${plan.drawn === 1 ? '' : 's'}: ${plan.unchecked ? 'no list of the components was made to check them with' : 'none of them is a component the system names'}. Build the page again, and read the components first if that does not fill it` }] : [];
  return noteFired('control-center-check.mjs', found, { kinds: ['empty-preview'], kindOf: pageCheckKind });
}

// The values of each theme the page offers, and the token files it carries against the tokens it lists. A page with no downloads has none to check.
export function downloadFindings(data) {
  const themes = (data?.brandFaults ?? []).map((f) => ({ selector: `the theme ${f.brand}`, property: 'export', value: f.variable, why: `${f.variable} is ${f.value === '' ? 'empty' : f.value} in ${f.mode}, which is no value: put it right where the theme is kept, then read the themes again` }));
  if (!data?.tokenFiles || !Array.isArray(data.allVars)) return themes;
  const { faults, notes } = exportFaults(data.allVars, data.tokenFiles, data.tokenMaker?.opts ?? {});
  const as = (warning) => (f) => ({ selector: f.file, property: 'export', value: f.token ?? '', why: `${f.token ? `${f.token} ` : ''}${f.says}`, ...(warning ? { warning } : {}) });
  return [...themes, ...faults.map(as(false)), ...notes.map(as(true))];
}
