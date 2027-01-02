// edit-check.mjs - every UI edit an agent makes is checked when it is made.
//
// The audit checks when someone runs it; the agents that write most of the drift never do. measured it:
// rules and an MCP server changed nothing for a small model (it never called the MCP), a hook that checked each
// edit took invented values to zero in 14 of 15 runs. So, as a Claude Code PostToolUse hook (installed with the
// guard), after an Edit, MultiEdit or Write on a UI file this reads only what the edit ADDED and returns what in
// it the design system does not have, with the right name:
//   • var(--x) that is declared nowhere (not in the theme, not in the file itself);
//   • a colour written as a literal (#hex, rgb(), hsl(), oklch(), a CSS name like green): the token that has that
//     value when one does, or "not a design-system colour";
//   • on a design-system component's tag, a prop value it does not take or a prop name written another way
//     (the catalog and the code API, exactly as the steering check reads them). A web component's tag is held to its
//     own component's options, and a tag one letter off one of the system's is said with the right one (tag-use.mjs);
//   • in a Tailwind project, a class with a value in brackets (rounded-[4px]): the theme's utility when a theme
//     value is the same, or that it is not a design-system value (tailwind-check.mjs);
//   • a hover, press, focus or disabled written with something other than the system's state token, where it has one
//     (state-token-use.mjs), with the token to write;
//   • a date, a number or a price formatted by hand (a locale in the code, a date pattern, a currency symbol joined to a
//     number) where the system keeps its formats per market (format-tokens.mjs);
//   • a comment that switches a check off: eslint-disable, stylelint-disable, @ts-ignore, @ts-expect-error,
//     @ts-nocheck, biome-ignore, oxlint-disable. It is a way round a finding, not a fix;
//   • what the static accessibility check finds (a11y-static.mjs) where the edit added the line, with its fix:
//     a button or link with only an icon and no name, an image with no alt, a click handler on a div, a focus
//     outline removed with none put back anywhere in the project, an aria-* that does not exist;
//   • a size written by hand: a padding, margin, gap, corner radius or font size in px or rem, with the token
//     that has that value, or the nearest ones when none has it. Only a kind of size the theme names (no spacing
//     tokens, no spacing finding); 0, 1px hairlines, a pill's 999px, negatives and calc() are left alone.
//   • a token the team keeps out of new work (token-leaving.mjs), where the edit uses it once more than the file did, with
//     the one to write instead. One moved here from another file is no new use, and neither is offered for a value;
//   • an import a product should no longer write, with the import to write: from a library the system replaced
//     (ds-config.json → imports.replaced), or from inside the system's package (imports.system) past what its
//     package.json exports. The system's own repository imports its insides freely;
//   • a component put inside another the way the system never does: the catalog's rules, the same the prototype
//     check applies (check-ui): one it must never contain, or one outside what Figma has it hold when it has no open
//     slot. Read from the component tags, the edit's added lines only;
//   • a class rule the edit added that nearly copies one of the system's components (system-advice.mjs): a new
//     component is a decision, so it goes back to use that component, with a new option if it needs one, or to ask
//     the person whether the new one belongs in the system;
//   • what a lesson ruled out (lessons.mjs): a prop combination on a component, or a value, that a person corrected
//     once and said yes to holding as a check (the authored contract's guards), and a component a lesson keeps out
//     of another (neverCombineWith), or a component the team places only inside others (onlyInside), read straight
//     from the authored contract so it holds before the next build. A
//     rule of an intent-layer page a person said yes to holding as a check is a guard the same way (rule-checks.mjs),
//     with two more kinds: a prop or slot a component always has, and at most so many of a component on one screen.
// Silent when the edit added none of these. Precise before complete: component tags the catalog does not know
// are the app's own components, never flagged; a custom-property declaration is a token being defined, and
// the theme file's own literals are its values.
import { breakpointsOf, offBreakpoint } from './media-widths.mjs';
import { varLoops } from './var-loops.mjs';
import { resolveNamingSpec, tokenToVar } from './naming-convention.mjs';
import { varsByMode, pairsOf, pairsInCss, wrongPairs } from './token-pairs.mjs';
import { styleNames } from './text-styles.mjs';
import { TOKENS_TO_BUILD } from './build-list.mjs';   // build mode: the tokens still to build
import { readFileSync, existsSync } from 'node:fs';
import { join, relative, resolve, basename, dirname, sep } from 'node:path';
import { execFileSync } from 'node:child_process';
import { steeringTruth, steeringFindings } from './steering-check.mjs';
import { usesTailwind, themeValues, arbitraryFindings } from './tailwind-check.mjs';
import { primitiveTable, projectClassRules, primitiveFindings, primitiveTag } from './primitives.mjs';
import { markupFindings, cssFindings, styleOnly, projectStyleText } from './a11y-static.mjs';
import { stateTokenBreaks } from './state-token-use.mjs';
import { nearestColour, semanticFirst } from './token-match.mjs';
import { formatCollections, formatFindings } from './format-tokens.mjs';
import { errorOrGap } from './error-or-gap.mjs';
import { noteEditFindings } from './edit-findings.mjs';
import { dirsBeside, projectOf } from './system-beside.mjs';
import { scratchFindings } from './scratch-built.mjs';
import { truthAtPin, truthAtCommit, readLine } from './pinned-release.mjs';
import { truthInstalled } from './installed-release.mjs';
import { tagFor } from './release-track.mjs';
import { useForRules, useForFindings, appliesHere } from './use-for.mjs';
import { notePageGaps } from './requests.mjs';
import { codeSnapshotPath } from './names.mjs';
import { textComponentApi, ownPartOf } from './component-source.mjs';
import { colorHex, COLOUR_NAMES } from './css-values.mjs';
import { classRules, nearCopies, systemRules } from './system-advice.mjs';
import { gatherDecisions } from './decisions.mjs';
import { editValues, editReturns } from './ruled-out-returns.mjs';
import { editChoices, chosenEdits } from './choices-followed.mjs';
import { readMeasures } from './decision-measures.mjs';
import { guardsOf, guardFindings } from './lessons.mjs';
import { editScope, usageFrom } from './local-shared.mjs';
import { themeFiles, contractsByFile } from './sign-off.mjs';
import { productResolver } from './usage-map.mjs';
import { slashed } from './shown-path.mjs';
import { tokenRenames, renamedTo } from './system-renames.mjs';
import { repoOf, refInfo } from './fixed-point.mjs';
import { pairFindings } from './never-together.mjs';
import { noteFired, uncounted } from './check-fires.mjs';
import { frameworkOfFile, installedLibraries, behaviourFindings } from './own-behaviour.mjs';
import { factsOf, namedTagsIn, tagFindings, tagsIn } from './tag-use.mjs';
import { retiredLine } from './retired-props.mjs';
import { takesName, takesValue } from './open-lists.mjs';
import { wholeApi } from './prop-reach.mjs';
import { leavingTokens, offerable, newInEdit, inProduct } from './token-leaving.mjs';
import { isTestFile, isStoryFile } from './test-files.mjs';

const UI = /\.(css|scss|sass|less|html?|vue|svelte|jsx|tsx)$/i;
// A component's own script (Angular, Lit, a plain custom element) is read too, for what its code writes by hand.
const SCRIPT = /\.(m?[jt]s)$/i;
const OWN_WHAT = { 'own-focus-trap': 'keeps the focus inside on Tab', 'own-outside-click': 'closes on a click outside', 'own-anchor-position': 'places a panel beside its control', 'own-arrow-keys': 'moves the focus with the arrow keys' };
const SKIP = /(^|\/)(node_modules|dist|build|contracts|\.design-system-engine-out|\.design-system-engine-refs)\//;
// A file the check reads: a style, markup or component file outside what is built or generated.
export const checkedFile = (rel) => UI.test(String(rel)) && !SKIP.test(String(rel)) && !/\.snapshot\.json$/.test(String(rel));
const HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g;
const NOT_COLOUR = /(href|to|src|action|xlink:href)\s*=\s*\{?\s*["'`]$|url\(\s*["']?$|&$/i;   // #add in a link is a fragment
// Outside a style sheet, a colour counts only where it styles something: after a colour-bearing property
// (color, background, border-color, fill, stroke, box-shadow; a JS style key like backgroundColor). A colour in a
// data table or a comment is data.
const STYLE_PROP = /(colou?r|background|border|fill|stroke|shadow|outline|caret|accent|decoration)[\w-]*["'`]?\s*[:=]\s*\{?\s*[^;:=]*$/i;
const COMMENT = /^\s*(\/\/|\/?\*|<!--)/;
// A colour written another way than hex: a colour function, or one of the 148 CSS colour names. A name counts only as
// a whole word (not .green, white-space, --red or bg-white), and transparent, currentColor and the system colours
// (Canvas, Highlight) are no colour of the page's own.
const FUNC_COLOUR = /\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\((?:[^()]|\([^()]*\))*\)/gi;
const NAMED_COLOUR = new RegExp(`(?<![\\w#.$@/-])(${[...COLOUR_NAMES].sort((a, b) => b.length - a.length).join('|')})(?![\\w(-])`, 'gi');
const VAR_SPAN = /var\((?:[^()]|\([^()]*\))*\)/g;
// An SVG paint attribute takes a colour (fill="white"); any other attribute (color="green" on a component) is a prop.
const PAINT_ATTR = /^(fill|stroke|stop-color|flood-color|lighting-color)$/i;
// Outside a style sheet, a colour name is styling only in a style: a style attribute or object (style=, sx=, css=,
// .style.), or a declaration that starts its line (a <style> block, a styled template, a style object's key).
const STYLE_PLACE = /\bstyle\b|\bsx\s*=|\bcss\b|^\s*["'`]?[\w-]+["'`]?\s*:/i;
// A directive starts its comment (// eslint-disable-next-line, /* stylelint-disable */, {/* @ts-ignore */}); the
// same words later in a comment are prose about it.
const SILENCER = /(?:\/\/+|\/\*+|<!--)\s*(eslint-disable(?:-next-line|-line)?|stylelint-disable(?:-next-line|-line)?|oxlint-disable(?:-next-line|-line)?|biome-ignore(?:-all|-start)?|@ts-(?:ignore|expect-error|nocheck))(?![\w-])/;
const normName = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

// The kind of size a token holds, by its name, and the kind a style property takes.
const SIZE_KIND = [
  ['radius', /radi|rounded|corner/],
  ['font size', /font-?size|text-?size|type-?size|(^|-)fs(-|$)|^--text-(2xs|xs|sm|md|base|lg|xl|[2-9]xl)$|(body|heading|title|label|caption|display|headline)[\w-]*-size/],
  ['spacing', /spac|gap|gutter|inset|padding|margin/],
];
export const tokenKind = (name) => SIZE_KIND.find(([, re]) => re.test(String(name).toLowerCase()))?.[0] ?? null;
const propKind = (prop) => (/radius/i.test(prop) ? 'radius' : /font-?size/i.test(prop) ? 'font size' : /^(padding|margin|gap|row-?gap|column-?gap)/i.test(prop) ? 'spacing' : null);
const toPx = (n, unit) => +(Number(n) * (/rem/i.test(unit) ? 16 : 1)).toFixed(3);

// The sizes the theme defines, by kind, in px (a rem is 16px): { spacing: Map(px → [token]), radius, 'font size' }.
export function themeSizes(css) {
  const out = { spacing: new Map(), radius: new Map(), 'font size': new Map() };
  for (const m of String(css ?? '').matchAll(/(--[\w-]+)\s*:\s*(\d*\.?\d+)(px|rem)\s*(?:!important\s*)?(?=[;}\n]|$)/g)) {
    const kind = tokenKind(m[1]);
    if (!kind || m[1] === '--spacing') continue;   // Tailwind's --spacing is the step every spacing multiplies, not a value
    const px = toPx(m[2], m[3]), list = out[kind].get(px) ?? [];
    if (!list.includes(m[1])) list.push(m[1]);
    out[kind].set(px, list);
  }
  for (const k of Object.keys(out)) for (const [px, list] of out[k]) out[k].set(px, semanticFirst(list));
  return out;
}

const SIZE_CSS = /(?:^|[\s;{"'`(])((?:padding|margin)(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?|gap|row-gap|column-gap|border(?:-(?:top|bottom|start|end)-(?:left|right|start|end))?-radius|font-size)\s*:\s*([^;}"'`\n]+)/gi;
const SIZE_JS = /(?:^|[\s{,(])((?:padding|margin)(?:Top|Right|Bottom|Left|Inline|Block|InlineStart|InlineEnd|BlockStart|BlockEnd)?|gap|rowGap|columnGap|border(?:TopLeft|TopRight|BottomLeft|BottomRight|StartStart|StartEnd|EndStart|EndEnd)?Radius|fontSize)\s*:\s*(?:(["'`])([^"'`]+)\2|(\d+(?:\.\d+)?)(?![\w.%]))/g;

// → the text of each size written by hand on this line. `styled`: the line sets a style attribute, where a bare
// number is px (React's style={{ padding: 12 }}).
export function sizeFindings(line, sizes, { styled = false } = {}) {
  const out = [];
  const check = (prop, raw, values) => {
    const kind = propKind(prop), table = sizes?.[kind];
    if (!table?.size) return;   // the system names no sizes of this kind
    for (const [text, px] of values) {
      if (px <= 1) continue;
      const names = table.get(px);
      if (names) { out.push(`${prop}: ${text} is written by hand; use var(${names[0]})${names.length > 1 ? ` (or ${names.slice(1, 3).map((t) => `var(${t})`).join(', ')})` : ''}`); continue; }
      if (px >= 999) continue;   // a pill's radius, when no token holds it
      const all = [...table.keys()].sort((a, b) => a - b);
      const below = all.filter((v) => v < px).pop(), above = all.find((v) => v > px);
      const near = [below, above].filter((v) => v !== undefined).map((v) => `var(${table.get(v)[0]}) (${v}px)`);
      out.push(`${prop}: ${text} is not a ${kind === 'spacing' ? 'spacing value' : kind} of the design system${near.length ? `; the nearest ${near.length > 1 ? 'are' : 'is'} ${near.join(' and ')}` : ''}`);
    }
  };
  const lengths = (v) => (/calc\(|min\(|max\(|clamp\(/i.test(v) ? [] : [...v.matchAll(/(^|[\s,(])(\d*\.?\d+)(px|rem)\b/gi)].map((m) => [`${m[2]}${m[3]}`, toPx(m[2], m[3])]));
  for (const m of String(line).matchAll(SIZE_CSS)) check(m[1], m[2], lengths(m[2]));
  for (const m of String(line).matchAll(SIZE_JS)) {
    if (m[3] !== undefined) check(m[1], m[3], lengths(m[3]));
    else if (styled) check(m[1], m[4], [[m[4], Number(m[4])]]);
  }
  return out;
}

// A design-system component's tag on this line: <Chip>, <ButtonPrimary>, <hb-chip>. A lowercase single word
// (<button>, <input>) is the HTML element, whose attributes are the platform's, never the system's props.
// tags: each component's own tag in the code (normalized → its name), so a system whose code names its components
// with a prefix (AcmeButton for button) is read by the names its code writes.
export function componentTagIn(line, components, tags = null) {
  const names = new Set(components.map(normName));
  for (const m of String(line).matchAll(/<([A-Za-z][\w.-]*)/g)) {
    const tag = m[1];
    if (/^[A-Z]/.test(tag) && (names.has(normName(tag)) || tags?.has(normName(tag)))) return tag;
    if (tag.includes('-')) { const n = normName(tag); for (const c of names) if (n.endsWith(c) && /^[a-z]{1,4}$/.test(n.slice(0, -c.length))) return tag; }
  }
  return null;
}

// #abc → #aabbcc, lower case; 8-digit keeps its alpha.
export function normHex(h) {
  let x = String(h).toLowerCase().replace('#', '');
  if (x.length === 3 || x.length === 4) x = [...x].map((c) => c + c).join('');
  return `#${x}`;
}

// The lines an edit added, as the tool call states them. Edit and MultiEdit: lines of the new text that the old
// text did not have. Write: lines the committed version did not have (all of them for a new file).
export function addedLines(event, { headText = null } = {}) {
  const input = event?.tool_input ?? {};
  const diff = (oldT, newT) => {
    const before = new Map();
    for (const l of String(oldT ?? '').split('\n')) before.set(l, (before.get(l) ?? 0) + 1);
    return String(newT ?? '').split('\n').filter((l) => {
      const n = before.get(l) ?? 0;
      if (n > 0) { before.set(l, n - 1); return false; }
      return l.trim().length > 0;
    });
  };
  if (event?.tool_name === 'Edit') return diff(input.old_string, input.new_string);
  if (event?.tool_name === 'MultiEdit') return (input.edits ?? []).flatMap((e) => diff(e.old_string, e.new_string));
  if (event?.tool_name === 'Write') return diff(headText ?? '', input.content);
  return [];
}

// ── Imports ───────────────────────────────────────────────────────────────────────────────────────────────
// Every module a line imports: import … from, a bare import, export … from, require(), import(), and CSS @import.
const IMPORT_SPEC = /\bimport\s+(?:[^'"`;]*?\s+from\s+)?['"]([^'"]+)['"]|\bexport\s+[^'";]*?\s+from\s+['"]([^'"]+)['"]|\brequire\(\s*['"]([^'"]+)['"]\s*\)|\bimport\(\s*['"]([^'"]+)['"]\s*\)|@import\s+(?:url\(\s*)?['"]?([^'")\s;]+)/g;
// A package's insides when its package.json lists no exports: its sources, its build output, a private folder.
const INSIDES = /(^|\/)(src|internal|private|dist|lib|esm|cjs|build)(\/|$)|(^|\/)_/;
// Whether a subpath ("./ui/button") is one the package's exports map lets a product import. A string or a map of
// conditions exports only the package itself; keys may end in a pattern ("./icons/*").
function exportedPath(exports, sub) {
  if (!exports || typeof exports !== 'object') return false;
  const keys = Object.keys(exports).filter((k) => k.startsWith('.'));
  return keys.some((k) => k === sub || (k.includes('*') && new RegExp(`^${k.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace('*', '.*')}$`).test(sub)));
}
// The public path to write instead: an exported subpath whose file has the same name, else the package itself.
function publicPath(exports, sub, pkg) {
  const base = (p) => String(p).split('/').pop().replace(/\.[^.]+$/, '');
  const want = base(sub);
  const hit = exports && typeof exports === 'object' ? Object.entries(exports).find(([k, v]) => k !== '.' && k.startsWith('.') && !k.includes('*') && (base(k) === want || (typeof v === 'string' && base(v) === want))) : null;
  return hit ? `${pkg}${hit[0].slice(1)}` : pkg;
}
// → the findings for one line. imports: { replaced: { old: new }, system: name | null, exports: object | null }.
export function importFindings(line, imports) {
  if (!imports) return [];
  const out = [];
  const old = Object.keys(imports.replaced ?? {}).sort((a, b) => b.length - a.length);
  for (const m of String(line).matchAll(IMPORT_SPEC)) {
    const spec = m.slice(1).find(Boolean);
    if (!spec) continue;
    const was = old.find((k) => spec === k || spec.startsWith(`${k}/`));
    if (was) { out.push(`'${spec}' is from the library the system replaced; import from '${imports.replaced[was]}'`); continue; }
    const sys = imports.system;
    if (!sys || !spec.startsWith(`${sys}/`)) continue;
    const sub = `./${spec.slice(sys.length + 1)}`;
    if (exportedPath(imports.exports, sub) || (!imports.exports && !INSIDES.test(sub.slice(2)))) continue;
    out.push(`'${spec}' reaches inside ${sys}; import from '${publicPath(imports.exports, sub, sys)}'`);
  }
  return out;
}

// ── How components are put together ─────────────────────────────────────────────────────────────────────────
// Each design-system component tag directly inside another (HTML elements between are layout, an app's own component
// between is unknown and ends the chain), with its line: [{ parent, child, line }]. JSX inside an attribute ({icon} or
// render props) is not a child. components: the catalog's components.
export function nestedComponents(text, components, tags = null, placed = null) {
  const src = String(text ?? ''), names = new Map(Object.keys(components ?? {}).map((n) => [normName(n), n]));
  const byTag = (tag) => { const n = tags?.get(normName(tag)); return n && components?.[n] ? n : null; };
  const dsName = (tag) => {
    if (/^[A-Z]/.test(tag)) return names.get(normName(tag)) ?? byTag(tag);
    if (tag.includes('-')) { const n = normName(tag); for (const [k, v] of names) if (n.endsWith(k) && /^[a-z]{1,4}$/.test(n.slice(0, -k.length))) return v; }
    return null;
  };
  const out = [], stack = [];
  const lineAt = (i) => src.slice(0, i).split('\n').length;
  const re = /<(\/?)([A-Za-z][\w.-]*)/g;
  let m;
  while ((m = re.exec(src))) {
    const [, close, tag] = m;
    if (!/^[A-Z]/.test(tag) && !tag.includes('-')) continue;   // an HTML element: layout, not a component
    if (close) { const at = stack.map((x) => x.tag).lastIndexOf(tag); if (at >= 0) stack.length = at; continue; }
    // The end of the opening tag, past attribute strings and {expressions}.
    let i = re.lastIndex, depth = 0, q = null;
    for (; i < src.length; i++) {
      const c = src[i];
      if (q) { if (c === q && src[i - 1] !== '\\') q = null; continue; }
      if (c === '"' || c === "'" || c === '`') q = c;
      else if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth <= 0) break;
    }
    const self = src[i - 1] === '/', name = dsName(tag), top = stack[stack.length - 1];
    if (name && top && top.name) out.push({ parent: top.name, child: name, line: lineAt(m.index) });
    if (name && placed) placed.push({ name, line: lineAt(m.index), within: stack.map((x) => x.name).filter(Boolean) });
    re.lastIndex = i + 1;
    if (!self) stack.push({ tag, name });
  }
  return out;
}
// The catalog's rules on each pair, worded as the prototype check words them.
// ownCode: (name) → what that component's own file takes: one that draws whatever is put inside it holds more than the
// parts it is made of, which is all a list read from its code or its drawing says.
export function nestingFindings(text, components, tags = null, ownCode = null) {
  const out = [], placed = [];
  const pairs = nestedComponents(text, components, tags, placed);
  // A component the team placed only inside others (onlyInside, in the authored contract), put where none of them is
  // around it. Every component between counts, so a search bar in a row of a toolbar is inside the toolbar.
  for (const { name, line, within } of placed) {
    const only = components[name]?.onlyInside ?? [];
    if (!only.length || within.some((w) => only.some((o) => normName(o) === normName(w)))) continue;
    out.push({ line, text: `${name} goes only inside ${only.join(' or ')}, by the team's rule, and here it is ${within.length ? `inside ${within[within.length - 1]}` : 'on the page itself'}; put it inside ${only[0]}, or mark this wrong if this file is only ever used inside one` });
  }
  for (const { parent, child, line } of pairs) {
    const def = components[parent] ?? {};
    if ((def.neverCombineWith ?? []).includes(child)) { out.push({ line, text: `${parent} must never contain ${child}; put the ${child} beside it` }); continue; }
    const open = Object.values(def.props ?? {}).some((e) => e.type === 'children' && !e.slot?.preferredOnly);
    if (def.children?.length && !def.livesIn?.holdsUnread && !def.children.includes(child) && !open && child !== parent && !ownCode?.(parent)?.slots?.default) {
      out.push({ line, text: `the design system never puts ${child} inside ${parent} (it holds only ${def.children.join(', ')}): put it beside ${parent}, not inside it` });
    }
  }
  return out;
}

// The theme's colour tokens by value: a token's colour, however the theme writes it (#hex, rgb(), oklch(), a name),
// keyed as hex. → Map(hex → [token]), the one the layers mean an agent to write first: a semantic one before a primitive.
export function colourTokens(theme) {
  const out = new Map();
  for (const m of String(theme ?? '').matchAll(/(--[\w-]+)\s*:\s*([^;}\n]+)/g)) {
    const v = m[2].trim(), k = /^#[0-9a-fA-F]{3,8}$/.test(v) ? normHex(v) : colorHex(v);
    if (!k) continue;
    const list = out.get(k) ?? [];
    if (!list.includes(m[1])) list.push(m[1]);
    out.set(k, list);
  }
  for (const [k, list] of out) out.set(k, semanticFirst(list));
  return out;
}

// What the check compares against, read once per edit from what the audit already wrote.
export function editTruth(ROOT, cfg = {}) {
  const read = (p) => { try { return readFileSync(resolve(ROOT, p), 'utf8'); } catch { return ''; } };
  const json = (p) => { try { return JSON.parse(read(p)); } catch { return {}; } };
  const themePaths = [cfg.paths?.themeCSS ?? 'src/theme.css', ...[cfg.paths?.pluginCSS ?? []].flat()].flat();
  // Build mode: the tokens Figma defines and the theme does not declare yet (written by the token check) count as the
  // system's own, so a component written before or alongside its tokens is still checked against them.
  const theme = [...themePaths.map(read), cfg.build === true ? read(TOKENS_TO_BUILD) : ''].join('\n');
  const cssVars = [...new Set([...theme.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))];
  // What the team keeps out of new work is never what an agent is told to write (token-leaving.mjs). outgoing: the values
  // only such a token holds, so one written by hand is answered with the token to use instead.
  const leaving = leavingTokens(ROOT, cfg), may = offerable(leaving), outgoing = new Map();
  const tokenByValue = colourTokens(theme);
  if (leaving.length) for (const [hex, names] of [...tokenByValue]) {
    const left = names.filter(may);
    if (left.length) { tokenByValue.set(hex, left); continue; }
    tokenByValue.delete(hex);
    outgoing.set(hex, leaving.find((t) => t.id === names[0]));
  }
  // The colours a Figma component paints with no variable bound: Figma's own value, written as it is (the build sheet
  // says so, and the audit's literal check accepts it), so not an invented colour.
  const figmaRaw = new Set();
  const walkRaw = (o) => { if (typeof o === 'string') { if (/^#[0-9a-f]{3,8}$/i.test(o)) figmaRaw.add(normHex(o)); } else if (o && typeof o === 'object') Object.values(o).forEach(walkRaw); };
  walkRaw(json(cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json').components ?? {});
  // Every CSS variable Figma's variables map to (the naming convention), so a token an edit invents is told apart from
  // one the system has.
  const figmaVars = new Set();
  const vars = json(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json');
  const spec = resolveNamingSpec(cfg);
  // Both conventions the token check uses: colours drop their trailing segment (`button/background/color` →
  // --button-background), sizing and other scalars keep every segment (`stroke/default` → --stroke-default).
  const addName = (n) => {
    if (typeof n !== 'string' || n.startsWith('_')) return;
    for (const opts of [{}, { raw: true }]) { try { const v = tokenToVar(n, spec, opts); if (v) figmaVars.add(v); } catch { /* a name the convention cannot map */ } }
  };
  for (const mode of Object.values(vars.color ?? {})) Object.keys(mode ?? {}).forEach(addName);
  for (const k of ['sizing', 'strings', 'booleans', 'primitives', 'breakpoints']) Object.keys(vars[k] ?? {}).forEach(addName);
  styleNames(vars.typography ?? {}).forEach(addName);   // a text style by its full name and its short one
  for (const c of Object.values(vars.modeVariants ?? {})) Object.keys(c?.vars ?? {}).forEach(addName);
  // Build mode: every token the engine wrote out to build is Figma's, whatever the project's own mapping does.
  if (cfg.build === true) for (const m of read(TOKENS_TO_BUILD).matchAll(/(--[\w-]+)\s*:/g)) figmaVars.add(m[1]);
  // Figma's own values: a new name holding one of them is a rename at most, not a value the system lacks.
  const figmaValues = new Set();
  for (const mode of Object.values(vars.color ?? {})) for (const v of Object.values(mode ?? {})) if (/^#[0-9a-f]{3,8}$/i.test(String(v))) figmaValues.add(normHex(v));
  for (const v of Object.values(vars.sizing ?? {})) if (typeof v === 'string') figmaValues.add(v.trim().toLowerCase());
  const contracts = cfg.contracts?.out ?? 'contracts';
  const catalog = json(join(contracts, 'catalog.json'));
  const api = json(codeSnapshotPath(cfg)).api ?? {};
  const truth = steeringTruth({ catalog, api, cssVars });
  // What the team ruled out, by the component file it would come back in (ruled-out-returns.mjs): read only when an edit
  // touches a component's own file or declares a token, since the decisions are gathered from several files.
  const componentFiles = new Set(Object.values(api).map((a) => a?.file && String(a.file).replace(/^\.\//, '')).filter(Boolean));
  let ruledOutValues;
  const ruledOut = { files: componentFiles, values: () => (ruledOutValues ??= (() => {
    try {
      const facts = { components: Object.fromEntries(Object.entries(api).map(([n, a]) => [n, { file: a?.file ?? null, props: a?.props ?? {} }])) };
      return editValues(gatherDecisions(ROOT), facts);
    } catch { return { byFile: {}, tokens: [] }; }
  })()) };
  // What the team chose for a component's own styles (choices-followed.mjs), by the file that holds them: read only when an
  // edit touches a stylesheet or a component's own file and writes a token.
  let chosenHere;
  const chosen = { of: () => (chosenHere ??= (() => {
    try {
      const facts = { components: Object.fromEntries(Object.entries(api).map(([n, a]) => [n, { file: a?.file ?? null, props: a?.props ?? {} }])), tokens: new Set([...cssVars, ...Object.values(vars.color ?? {}).flatMap((mode) => Object.keys(mode ?? {})), ...Object.keys(vars.sizing ?? {})]) };
      const m = readMeasures(ROOT, cfg, { facts });
      return { byFile: editChoices(gatherDecisions(ROOT), facts, m), same: m.sameToken };
    } catch { return { byFile: {} }; }
  })()) };
  // Each component's tag in the code (its contract's source.code.tag), for a system whose code names them otherwise.
  // A token the system renamed, read from its history only when an edit uses one nothing declares (system-renames.mjs).
  truth.renamedToken = (name) => renamedTo(tokenRenames(repoOf(ROOT)), name);
  truth.codeTags = new Map();
  truth.ownFiles = new Set(contractsByFile(ROOT, cfg).keys());   // the system's own component files, by path
  for (const c of contractsByFile(ROOT, cfg).values()) { const tag = c?.source?.code?.tag; if (tag && c.name && truth.components.includes(c.name)) truth.codeTags.set(normName(tag), c.name); }
  // What one component's own file takes (its props' values, whether it draws what is put inside), by its name or its tag,
  // read once and only when a finding is about it: the catalog holds no code of a system read from Figma alone.
  const fileOf = new Map(), codeRead = new Map();
  for (const [f, c] of contractsByFile(ROOT, cfg)) for (const n of [basename(f).replace(/\.[^.]+$/, ''), c?.name, c?.source?.code?.tag]) if (n) fileOf.set(normName(n), { file: f, as: c.source?.code?.tag ?? n });
  truth.ownCode = (name) => {
    const k = normName(name), at = fileOf.get(k);
    if (!at) return null;
    if (!codeRead.has(k)) { let api = null; try { const abs = join(ROOT, at.file), text = ownPartOf(readFileSync(abs, 'utf8'), at.as); api = wholeApi(abs, text, textComponentApi(abs, text), { name: at.as }); } catch { /* a file that is gone says nothing */ } codeRead.set(k, api); }
    return codeRead.get(k);
  };
  const tailwind = cfg.tailwind !== false && usesTailwind(theme, ROOT) ? themeValues(theme) : null;
  if (tailwind && leaving.length) for (const [ns, byValue] of tailwind) for (const [v, names] of [...byValue]) { const left = names.filter((n) => may(`--${ns}-${n}`)); if (left.length) byValue.set(v, left); else byValue.delete(v); }
  const sizes = themeSizes(theme);
  if (leaving.length) for (const byPx of [sizes.spacing, sizes.radius, sizes['font size']]) for (const [px, names] of [...byPx]) { const left = names.filter(may); if (left.length) byPx.set(px, left); else byPx.delete(px); }
  // The owner's primitives table, with the project's class rules to read a styled element by its classes.
  const primitives = primitiveTable(cfg);
  const rules = primitives.length ? projectClassRules(ROOT) : new Map();
  // The static accessibility rules, with the project's styles read only when an edit removes an outline.
  let styles = null;
  const a11y = cfg.a11yStatic === false ? null : { styles: () => (styles ??= projectStyleText(ROOT)) };
  // The imports a product should no longer write: the system's own repository imports its insides freely.
  const ic = cfg.imports ?? {};
  const sys = typeof ic.system === 'string' && ic.system && ic.system !== json('package.json').name ? ic.system : null;
  const replaced = ic.replaced && typeof ic.replaced === 'object' ? ic.replaced : {};
  const imports = sys || Object.keys(replaced).length ? { replaced, system: sys, exports: sys ? json(join('node_modules', sys, 'package.json')).exports ?? null : null } : null;
  // The authored contract: a component a lesson keeps out of another holds now, not after the next build of the
  // catalog, and the guards lessons became are checked on every edit.
  const authored = json(cfg.contracts?.authored ?? 'contract.authored.json');
  const never = Object.entries(authored.components ?? {}).filter(([, e]) => (Array.isArray(e?.neverCombineWith) && e.neverCombineWith.length) || (Array.isArray(e?.onlyInside) && e.onlyInside.length));
  let nesting = Object.keys(catalog.components ?? {}).length ? catalog.components : null;
  if (never.length) {
    nesting = { ...(nesting ?? {}) };
    for (const [name, e] of never) {
      const at = Object.keys(nesting).find((n) => normName(n) === normName(name)) ?? name;
      nesting[at] = { ...(nesting[at] ?? {}), neverCombineWith: [...new Set([...(nesting[at]?.neverCombineWith ?? []), ...(e.neverCombineWith ?? [])])], onlyInside: [...new Set([...(nesting[at]?.onlyInside ?? []), ...(e.onlyInside ?? [])])] };
      for (const c of [...(e.neverCombineWith ?? []), ...(e.onlyInside ?? [])]) if (!Object.keys(nesting).some((n) => normName(n) === normName(c))) nesting[c] = {};
    }
  }
  const guards = guardsOf(authored);
  // Which component the team names for a purpose (use-for.mjs): a list on one kind of page, a read-only value.
  const useFor = useForRules(authored);
  // The system's components as near-copy targets, read only once an edit adds a class rule.
  const names = [...new Set([...Object.keys(catalog.components ?? {}), ...Object.keys(json(cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json').components ?? {})])].filter((n) => !n.startsWith('_'));
  const classes = Object.fromEntries(names.map((n) => [n, cfg.componentSelectors?.[n] ?? `.${n.charAt(0).toLowerCase()}${n.slice(1)}`]));
  let targets = null;
  const copies = names.length && cfg.systemHealth !== false ? { targets: () => (targets ??= systemRules(`${theme}\n${projectStyleText(ROOT)}`, classes)) } : null;
  // The colour pairs the theme itself declares: which surface each text or icon colour was made for, read from the
  // custom property names and confirmed against their values. An edit that puts a colour on another surface is
  // writing a pair the system never made, and it is told so with the contrast the two give.
  const colorVars = varsByMode(theme);
  const pairs = Object.keys(colorVars).length ? pairsOf(colorVars) : [];
  // The option pairs each component never takes, as the code writes them (never-together.mjs).
  const neverTogether = Object.fromEntries(Object.entries(catalog.components ?? {}).filter(([, e]) => e?.neverTogether?.length).map(([n, e]) => [n, { neverTogether: e.neverTogether }]));
  // The libraries the project installs that give a behaviour a component might write by hand (own-behaviour.mjs),
  // read only when an edit writes a component's script.
  let libs = null;
  const libraries = () => (libs ??= (() => { try { return installedLibraries(ROOT); } catch { return []; } })());
  return { tags: factsOf(ROOT, cfg, contractsByFile(ROOT, cfg)), libraries, ruledOut, chosen, formats: formatCollections(vars), truth, tokenByValue, figmaRaw, figmaVars, figmaValues, tailwind, primitives, rules, a11y, imports, nesting, copies, colorVars, pairs, guards, neverTogether, useFor, leaving, outgoing, sizes, themeFiles: new Set(themePaths.map((p) => resolve(ROOT, p))), breakpoints: breakpointsOf(theme), themeText: theme };
}

// What the edit check says with no kind of its own, as the label each is registered under (feature-checks.mjs): its
// findings are counted under their kind, or under the label what they say gives them (check-fires.mjs).
export const EDIT_SAID = [
  ['size-by-hand', /^[\w-]+: [\d.]+(px|rem)? is (written by hand|not a [\w ]+ of the design system)/],
  ['colour-by-hand', /is written by hand; use var\(--/],
  ['colour-not-in-system', /is not a design-system colour/],
  ['undeclared-variable', /is not a declared CSS variable/],
  ['prop-name', /is not the prop's name as the code writes it/],
  ['prop-value', /is not a value this prop takes/],
  ['tailwind-arbitrary', /is outside the theme/],
  ['figma-new-token', /is a new token Figma has no variable for/],
  ['primitive-by-hand', /styled by hand is the system's/],
];
export const editKind = (f) => f.kind ?? EDIT_SAID.find(([, re]) => re.test(f.text))?.[0] ?? null;

// → [{ line, text }] for the lines the edit added. `fullText` is the file after the edit (for line numbers and
// the variables it declares itself).
export function editFindings(added, fullText, { breakpoints = new Map(), themeText = '', ruledOut = null, chosen = null, formats = [], truth, tokenByValue, figmaRaw = new Set(), figmaVars = null, figmaValues = new Set(), tailwind = null, primitives = [], rules = new Map(), a11y = null, sizes = null, imports = null, nesting = null, copies = null, colorVars = null, pairs = [], guards = [], neverTogether = null, useFor = null, libraries = null, tags = null, leaving = [], outgoing = new Map() }, { before = null, abs = null, isTheme = false, sheet = false, component = false, declaredBefore = null, file = null } = {}) {
  const out = [];
  const all = String(fullText ?? '').split('\n');
  const declared = new Set([...String(fullText ?? '').matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const lineOf = (l) => { const i = all.indexOf(l); return i >= 0 ? i + 1 : null; };
  const seen = new Set();
  // A colour no token holds: the nearest the system has, by how it looks (token-match.mjs), named with how far it is.
  let colourEntries = null;
  const nearWords = (hex) => {
    colourEntries ??= [...(tokenByValue ?? new Map())].flatMap(([h, ns]) => ns.map((n) => [n, h]));
    const m = hex ? nearestColour(hex, colourEntries) : null;
    return m ? `the nearest is var(${m.name}) (${m.hex}, ΔE ${m.delta}): use it if it is the one meant, or ask the person` : 'use one of its colour tokens';
  };
  const push = (line, text, extra = {}) => { const k = `${line}|${text}`; if (!seen.has(k)) { seen.add(k); out.push({ line, text, ...extra }); } };
  // A token the team keeps out of new work, used once more than the file did (token-leaving.mjs).
  if (leaving.length && before) for (const f of newInEdit({ before, after: fullText, added, file: file ?? '', abs }, leaving)) push(f.line, f.text, { kind: 'leaving-token' });
  const may = offerable(leaving), instead = new Map(leaving.map((t) => [t.id, t.use?.id ?? null]));
  // A colour no token offered holds: one on its way out does, or none does.
  const noToken = (raw, hex) => { const t = outgoing.get(hex); return t ? [`${raw} is the value of ${t.id}, which is on its way out and not for new work; ${t.use ? `use var(${t.use.id})` : 'ask the person which token to use'}`, { kind: 'colour-by-hand' }] : [`${raw} is not a design-system colour; ${nearWords(hex)}`, { kind: 'colour-not-in-system' }]; };
  // A media query written with a width none of the theme's breakpoints holds (media-widths.mjs).
  for (const l of added) for (const w of offBreakpoint(l, breakpoints)) push(lineOf(l), `@media ${w.value} is not a breakpoint of the design system; use ${w.near.name} (${w.near.px}px) if it is the one meant, or ask the person`, { kind: 'breakpoint' });
  // A CSS variable the edit declares that comes back to itself through var(), with the theme's own (var-loops.mjs).
  {
    const mine = new Set(added.flatMap((l) => [...l.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1])));
    // The edit's own loops are this check's: the theme's are not counted again on every edit.
    if (mine.size) for (const lp of uncounted(() => varLoops([{ file: 'the theme', text: themeText }, { file: 'this file', text: fullText }]))) {
      if (lp.loop.some((n) => mine.has(n))) push(lp.where.find((w) => w.startsWith('this file:')) ? Number(lp.where.find((w) => w.startsWith('this file:')).split(':')[1]) : null, `${[...lp.loop, lp.loop[0]].join(' → ')} comes back to itself, so the browser drops it: point one of them at a value`, { kind: 'var loop' });
    }
  }
  // A web component's tag says which component is meant, so each option is held to that one alone (tag-use.mjs): the
  // reading by name below knows only the values any component gives an option of that name. A tag nobody knows and near
  // none of the system's is the app's own component.
  const exact = new Set();
  if (tags?.size && !sheet) {
    const mine = new Set(added);
    for (const u of tagsIn(fullText)) if (tags.has(u.tag)) { exact.add(u.line); for (const a of u.attrs) exact.add(a.line); }
    for (const f of tagFindings(fullText, tags, { unknownTags: false })) {
      if (!mine.has(all[f.line - 1])) continue;
      if (f.kind === 'retired') { push(f.line, f.said, { kind: 'retired-prop' }); continue; }
      const takes = f.kind === 'prop name' ? [...tags.get(f.tag).props.values()].map((p) => p.name) : f.valid;
      push(f.line, f.kind === 'component' ? `${f.found} is not a component of the system; write ${f.want}`
        : f.kind === 'prop name' ? (f.want ? `${f.found}= is not the prop's name as the code writes it; write ${f.want}=` : `${f.found}= is not a prop <${f.tag}> takes; it takes ${takes.join(', ')}`)
          : `${f.found} is not a value this prop takes${f.want ? `; write ${f.want}` : `; it takes ${takes.join(', ')}`}`, { kind: f.kind === 'component' ? 'unknown-tag' : f.kind === 'prop name' ? 'prop-name' : 'prop-value' });
    }
  }
  // A prop the code marks as on its way out, or a value of one, on a component written by its name.
  if (!sheet && truth?.ownCode) {
    const mine = new Set(added);
    for (const u of namedTagsIn(fullText)) for (const a of u.attrs) {
      if (!mine.has(all[a.line - 1])) continue;
      const [p, d] = Object.entries(truth.ownCode(u.tag)?.props ?? {}).find(([n]) => normName(n) === normName(a.name)) ?? [];
      if (d?.retired) push(a.line, retiredLine(`<${u.tag}> "${p}"`, d.retired), { kind: 'retired-prop' });
      else if (!a.bound && d?.retiredValues?.[a.value]) push(a.line, retiredLine(`<${u.tag}> ${p}="${a.value}"`, d.retiredValues[a.value], { value: true }), { kind: 'retired-prop' });
    }
  }
  for (const l of added) {
    const line = lineOf(l);
    const off = SILENCER.exec(l);
    if (off) {
      // The rules it names, so the agent knows what to fix (eslint's "-- why" and biome's ": why" are left out).
      const rules = off[1].startsWith('@ts-') ? '' : l.slice(off.index + off[0].length).replace(/\*\/[\s\S]*|-->[\s\S]*|\s--\s[\s\S]*|:[\s\S]*/, '').trim().slice(0, 80);
      push(line, `${off[1]}${rules ? ` ${rules}` : ''} switches a check off; fix what the check reports, or ask the person first`, { kind: 'silencer' });
    }
    for (const f of steeringFindings(l, truth)) {
      if (f.kind === 'variable' && !declared.has(f.found)) {
        if (f.want && !may(f.want)) f.want = instead.get(f.want);
        const to = truth.renamedToken?.(f.found);
        push(line, to ? `var(${f.found}) was renamed to var(${to}) in the system: write var(${to})` : `var(${f.found}) is not a declared CSS variable${f.want ? `; the system has ${f.want}` : ''}`, { kind: 'undeclared-variable' });
      }
      else if ((f.kind === 'prop value' || f.kind === 'prop name') && !exact.has(line) && componentTagIn(l, truth.components, truth.codeTags)) {
        // The values are gathered from every component: what this one's own file takes is right on it.
        if (f.kind === 'prop name') {
          const on = [...l.matchAll(/<([A-Z][\w.]*)/g)].filter((m) => m.index < l.search(new RegExp(`[\\s:]${f.found}\\s*=`))).pop()?.[1], own = on && truth.ownCode?.(on);
          if (own && (own.props?.[f.found] || takesName(own.propList, f.found))) continue;
        }
        const said = /^([\w-]+)="([^"]*)"$/.exec(f.found), at = f.kind === 'prop value' && said ? [...l.matchAll(/<([A-Z][\w.]*)/g)].filter((m) => m.index < l.indexOf(said[2])).pop()?.[1] : null;
        const mine = at && Object.entries(truth.ownCode?.(at)?.props ?? {}).find(([p]) => normName(p) === normName(said[1]))?.[1], own = mine?.options;
        if ((own && takesValue(mine, said[2]) !== 'no') || (mine && !own && (!mine.type || /string|number|any/i.test(String(mine.type))))) continue;
        if (own?.length) { f.valid = own.map(String); f.want = null; }
        push(line, f.kind === 'prop name'
          ? `${f.found}= is not the prop's name as the code writes it; write ${f.want}=`
          : `${f.found} is not a value this prop takes${f.want ? `; write ${f.want}` : f.valid?.length ? `; it takes ${f.valid.join(', ')}` : ''}`, { kind: f.kind === 'prop name' ? 'prop-name' : 'prop-value' });
      }
    }
    if (tailwind) for (const f of arbitraryFindings(l, tailwind)) push(line, `${f.cls} is outside the theme; ${f.fix ? `write ${f.fix}` : `${f.value} is not a design-system value`}`, { kind: 'tailwind-arbitrary' });
    // A token the edit adds with a value of its own (a colour, a size) that Figma has no variable for: a value the
    // system does not have, wherever it is declared. One that only points at the system's tokens is composition.
    if (figmaVars?.size && declaredBefore && !COMMENT.test(l)) {
      for (const d of l.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) {
        const [, name, value] = d;
        if (declaredBefore.has(name) || figmaVars.has(name) || !/#[0-9a-f]{3,8}\b|\b(rgb|hsl|oklch|lab)a?\(|\d(px|rem|em)\b/i.test(value) || /^\s*var\(/.test(value)) continue;
        const v = value.trim().toLowerCase(), hex = /^#[0-9a-f]{3,8}$/.test(v) ? normHex(v) : null;
        if (figmaValues.has(hex ?? v)) continue;   // one of Figma's own values under a name of the project's
        push(line, `${name} is a new token Figma has no variable for; use one of the system's tokens, or tell the person the system has no such value (rms-design-system-engine --query <name>)`, { kind: 'figma-new-token' });
      }
    }
    if (/^\s*--[\w-]+\s*:/.test(l) || COMMENT.test(l)) continue;   // a token being defined, a comment
    for (const f of importFindings(l, imports)) push(line, f, { kind: 'import' });
    // A custom-property declaration anywhere on the line (a minified :root{--x: #fff;…}) defines a token.
    const scan = l.replace(/--[\w-]+\s*:[^;}]*/g, ' ').replace(/var\([^)]*\)/g, ' ').replace(/&#x?[0-9a-fA-F]+;/g, ' ');
    for (const m of scan.matchAll(HEX)) {
      if (NOT_COLOUR.test(scan.slice(Math.max(0, m.index - 14), m.index))) continue;
      if (tailwind && scan[m.index - 1] === '[') continue;   // a Tailwind arbitrary value, reported above
      if (!sheet && !STYLE_PROP.test(scan.slice(0, m.index))) continue;
      if (/\.(fill|stroke|shadow)(Style|Color)\s*=\s*[^;]*$/.test(scan.slice(0, m.index))) continue;   // a canvas being painted, not the page
      const tokens = tokenByValue.get(normHex(m[0])) ?? [];
      if (!tokens.length && figmaRaw.has(normHex(m[0]))) continue;   // Figma paints it raw: reported, not invented
      // The theme file holds the system's own values: one Figma has is its to write; one Figma has nowhere is not.
      if (isTheme && (tokens.length || outgoing.has(normHex(m[0])) || figmaValues.has(normHex(m[0])))) continue;
      push(line, ...(tokens.length
        ? [`${m[0]} is written by hand; use var(${tokens[0]})${tokens.length > 1 ? ` (or ${tokens.slice(1, 3).map((t) => `var(${t})`).join(', ')})` : ''}`, { kind: 'colour-by-hand' }]
        : noToken(m[0], normHex(m[0]))));
    }
    // A colour written another way: rgb(), hsl(), oklch() and the rest, or a CSS name (green, white). One built on a
    // token (rgb(var(--x) / .5), rgb(from var(--x) …)) or a token's fallback (var(--x, white)) goes through the token.
    const decl = l.replace(/--[\w-]+\s*:[^;}]*/g, (x) => ' '.repeat(x.length)).replace(/&#x?[0-9a-fA-F]+;/g, (x) => ' '.repeat(x.length));
    const inVar = [...decl.matchAll(VAR_SPAN)].map((v) => [v.index, v.index + v[0].length]);
    const colour = (raw) => {
      const hex = colorHex(raw), tokens = hex ? tokenByValue.get(hex) ?? [] : [];
      if (!tokens.length && hex && figmaRaw.has(hex)) return;   // Figma paints it raw: reported, not invented
      if (isTheme && (tokens.length || (hex && (outgoing.has(hex) || figmaValues.has(hex))))) return;
      push(line, ...(tokens.length
        ? [`${raw} is written by hand; use var(${tokens[0]})${tokens.length > 1 ? ` (or ${tokens.slice(1, 3).map((t) => `var(${t})`).join(', ')})` : ''}`, { kind: 'colour-by-hand' }]
        : noToken(raw, hex)));
    };
    const canvas = (before) => /\.(fill|stroke|shadow)(Style|Color)\s*=\s*[^;]*$/.test(before);
    for (const m of decl.matchAll(FUNC_COLOUR)) {
      if (/var\(|\bfrom\b|calc\(/i.test(m[0]) || inVar.some(([a, b]) => m.index >= a && m.index < b)) continue;
      const before = decl.slice(0, m.index);
      if ((!sheet && !STYLE_PROP.test(before)) || canvas(before)) continue;
      colour(m[0]);
    }
    const words = decl.replace(VAR_SPAN, (x) => ' '.repeat(x.length)).replace(FUNC_COLOUR, (x) => ' '.repeat(x.length));
    for (const m of words.matchAll(NAMED_COLOUR)) {
      const before = words.slice(0, m.index);
      const at = before.match(/(\.style\.)?([\w-]+)["'`]?\s*([:=])\s*\{?\s*[^;:=]*$/);
      if (!at || !STYLE_PROP.test(before) || canvas(before)) continue;
      if (at[3] === '=' ? !at[1] && !PAINT_ATTR.test(at[2]) : !sheet && !STYLE_PLACE.test(l)) continue;
      colour(m[1]);
    }
    if (sizes && !isTheme) for (const f of sizeFindings(scan, sizes, { styled: /\bstyle\s*=/.test(l) })) push(line, f, { kind: 'size-by-hand' });   // MUI's sx={{ padding: 2 }} is a theme step, not 2px
  }
  // A plain element the edit added that is styled as a primitive the owner declared.
  if (primitives.length && !sheet) {
    const addedAt = new Set(added.map(lineOf).filter(Boolean));
    for (const f of primitiveFindings(fullText, primitives, { rules })) {
      if (addedAt.has(f.line)) push(f.line, `<${f.tag}> styled by hand is the system's ${primitiveTag(f.primitive)}; use the component`, { kind: 'primitive-by-hand' });
    }
  }
  // What the static accessibility check finds where the edit added the line. A rule that removes the focus
  // outline counts only when no style in the project puts focus back.
  if (a11y) {
    const addedAt = new Set(added.map(lineOf).filter(Boolean)), text = String(fullText ?? '');
    const found = sheet ? [] : markupFindings(text);
    if ((sheet || component) && /outline(-style)?\s*:\s*(none|0)\b/i.test(added.join('\n'))) {
      const css = sheet ? text : styleOnly(text);
      found.push(...cssFindings(css, `${css}\n${a11y.styles()}`));
    }
    for (const f of found) if (addedAt.has(f.line)) push(f.line, `${f.desc}${f.fix ? `; ${f.fix}` : ''}`, { kind: 'a11y' });
  }
  // A component put inside another the way the system never does, where the edit added the inner one.
  if (nesting && !sheet) {
    const addedAt = new Set(added.map(lineOf).filter(Boolean));
    for (const f of nestingFindings(fullText, nesting, truth.codeTags, truth.ownCode)) if (addedAt.has(f.line)) push(f.line, f.text, { kind: 'nesting' });
  }
  // A component built from scratch where the system has one for the same purpose (scratch-built.mjs): a table of divs,
  // a search field or a tab list of its own copies none of the system's styles, so the near-copy check below never
  // sees it. Read from what the markup says it is for, never from how it looks.
  if ((truth?.components?.length || useFor?.length) && !isTheme && !sheet) {
    const addedAt = new Set(added.map(lineOf).filter(Boolean));
    // The team's own rules come first: a purpose they named a component for is theirs, never the engine's guess by name.
    const ownFile = !!(file && truth.ownFiles?.has(file));
    const ruled = new Set((useFor ?? []).filter((r) => appliesHere(r, fullText, file ?? '')).map((r) => r.purpose));
    for (const f of useForFindings(fullText, addedAt, useFor ?? [], { file: file ?? '', ownFile })) push(f.line, f.text, { kind: 'use-for', component: f.component });
    for (const f of scratchFindings(fullText, addedAt, { components: truth.components, ownFile, skip: ruled })) push(f.line, f.text, { kind: 'scratch', component: f.component });
  }
  // A class rule the edit added that nearly copies one of the system's components: a new component is a decision.
  if (copies && (sheet || /<style\b/i.test(String(fullText ?? '')))) {
    const addedAt = new Set(added.map(lineOf).filter(Boolean));
    const found = classRules(sheet ? fullText : styleOnly(fullText));
    if ([...found.values()].some((r) => addedAt.has(r.line))) {
      const { system, own } = copies.targets();
      for (const x of nearCopies(found, system, { own })) if (addedAt.has(x.line)) push(x.line, `.${x.cls} nearly copies the system's ${x.like} (${x.same} of ${x.of} declarations alike); a new component is a decision: use ${x.like}, with a new option if it needs one, or ask the person whether to add .${x.cls} to the system`, { kind: 'copy' });
    }
  }
  // A text or icon colour put on a surface it was not made for. Every token is the system's own, so nothing here is
  // invented: it is the pairing that was never made, and a wrong pair reads as a different grey on every card long
  // before anyone notices. Said with the contrast the two give, because one that no longer reads is the urgent one.
  if (pairs.length && !isTheme) {
    const addedAt = new Set(added.map(lineOf).filter(Boolean));
    const written = pairsInCss(sheet ? fullText : styleOnly(fullText)).filter((p) => addedAt.has(p.line));
    for (const w of wrongPairs(written, pairs, colorVars ?? {})) {
      push(w.line, `${w.text} is the system's colour for ${w.meant}, not for ${w.surface}${w.ratio == null ? '' : ` (${w.ratio}:1 there${w.readable ? '' : ', under 4.5:1'})`}: put it on ${w.meant}, or use the colour made for ${w.surface}`, { kind: 'pair' });
    }
  }
  // A hover, press, focus or disabled the edit wrote with something other than the system's own state token, where it
  // has one (state-token-use.mjs): the system decided what that state looks like.
  if (!isTheme && (sheet || /<style\b/i.test(String(fullText ?? '')))) {
    const addedAt = new Set(added.map(lineOf).filter(Boolean));
    const known = new Set([...(truth.vars ?? []), ...declared].filter(may));
    for (const b of stateTokenBreaks([{ file: sheet ? 'edit.css' : 'edit.vue', text: fullText }], known).breaks) if (addedAt.has(b.line)) push(b.line, `${b.selector} sets ${b.prop}: ${b.wrote}, where the system has a token for that state: write var(${b.want})`, { kind: 'state token' });
  }
  // A date, a number or a price formatted by hand where the system keeps its formats per market (format-tokens.mjs).
  if (formats.length && !sheet && !isTheme) {
    const addedAt = new Set(added.map(lineOf).filter(Boolean));
    for (const f of formatFindings(fullText, formats)) if (addedAt.has(f.line)) push(f.line, f.says, { kind: 'format' });
  }
  // What a lesson ruled out, where the edit added it: a person corrected it once and said yes to holding it as a check.
  if (guards.length && !isTheme) {
    const addedAt = new Set(added.map(lineOf).filter(Boolean));
    for (const f of guardFindings(fullText, addedAt, guards, { file, entryOf: (n) => nesting?.[n] ?? null })) push(f.line, f.text, { kind: 'lesson', lesson: f.lesson, ...(f.rule ? { rule: f.rule } : {}) });
  }
  // An option pair its component never takes, on a tag the edit added or changed (never-together.mjs).
  if (neverTogether && Object.keys(neverTogether).length && !isTheme) {
    const addedAt = new Set(added.map(lineOf).filter(Boolean));
    for (const f of pairFindings(fullText, addedAt, neverTogether)) push(f.line, f.text, { kind: 'pair' });
  }
  // What a decision ruled out, written back: a value into its component's own file, or a token declared again
  // (ruled-out-returns.mjs). A decision only shown on a page is overruled by the next edit that never opened it.
  const rel = String(file ?? '').replace(/^\.\//, '');
  if (ruledOut && (ruledOut.files.has(rel) || added.some((l) => /--[\w-]+\s*:/.test(l)))) {
    for (const f of editReturns(added, rel, ruledOut.values())) push(lineOf(f.line), f.text, { kind: 'ruled-out' });
  }
  // A token other than the one the team chose, given to that part of a component at rest (choices-followed.mjs).
  if (chosen && !isTheme && (sheet || ruledOut?.files.has(rel)) && added.some((l) => /var\(\s*--/.test(l))) {
    const c = chosen.of();
    for (const f of chosenEdits(added, fullText, rel, c.byFile, c.same)) push(lineOf(f.line), f.text, { kind: 'not-chosen' });
  }
  // Behaviour the edit writes by hand that a library the project already installs gives (own-behaviour.mjs): a focus
  // trap, a dismissal on a click outside, a panel placed from its control's box, arrow keys through a list. Said only
  // where the edit added the line that shows it, and only for a library the project has.
  if (!isTheme && !sheet) for (const f of behaviourEdits(added, fullText, libraries, file)) push(f.line, f.text, { kind: f.kind });
  // A ruled-out value is counted where it is found (ruled-out-returns.mjs editReturns), so not twice.
  return noteFired('edit-check.mjs', out, { except: ['ruled-out', 'not-chosen'], kindOf: editKind });
}

// The behaviour an edit writes by hand that an installed library gives, on the lines the edit added. libraries: the
// truth's lazy list (editTruth), read only for a component's file.
export function behaviourEdits(added, fullText, libraries, file) {
  if (!libraries || !frameworkOfFile(file ?? '', fullText)) return [];
  const libs = libraries();
  if (!libs.length) return [];
  const all = String(fullText ?? '').split('\n');
  const addedAt = new Set(added.map((l) => all.indexOf(l) + 1).filter((n) => n > 0));
  return uncounted(() => behaviourFindings([{ name: 'this component', file: file ?? '', text: fullText }], libs)).filter((f) => addedAt.has(f.line))
    .map((f) => ({ line: f.line, kind: 'own-behaviour', text: `this ${OWN_WHAT[f.kind]} by hand, and the project installs ${f.library}, whose ${f.name} does it: use it, or ask the person why this one is its own` }));
}

// The hook's answer: the reason Claude Code hands back to the agent, or null to stay silent.
// opts.run: the check already made for this edit (editCheckRun), so the hook does not make it twice.
export function editCheck(event, opts = {}) {
  return editReason(opts.run !== undefined ? opts.run : editCheckRun(event, opts));
}
// The check itself: the file it read, the lines the edit added and what it found in them, for the hook's answer and
// for what is kept across edits (lessons.mjs). → { rel, added, found } or null when the edit is not one to check.
// headOf(rel): the file as it was before (a git hook passes the base it compares against); truth: editTruth already
// read, when one run checks many files.
// The file as its last commit has it: in this project's repository, or, for a file of a product checked out beside
// the system (ds-config.json pluginDirs or products), in that product's own. null for a file no commit has.
export function committedText(root, abs) {
  const rel = slashed(relative(root, abs));
  const [cwd, spec] = rel.startsWith('..') ? [dirname(abs), `HEAD:./${basename(abs)}`] : [root, `HEAD:${rel}`];
  try { return execFileSync('git', ['show', spec], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; }
}

// The project a file is in, with what its own theme calls each token.
const inProductOf = (abs, tokens) => { const dir = projectOf(dirname(abs)); return inProduct(tokens, dir, [projectStyleText(dir)]); };

// The system's own repository at the release a product has installed, where its tag is there. → { truth, tag } | null
function atRelease(root, cfg, version) {
  const repo = repoOf(root), tag = repo ? tagFor(repo, version) : null, commit = tag ? refInfo(repo, tag)?.commit : null;
  const got = commit ? truthAtCommit(root, cfg, commit, editTruth) : null;
  return got ? { truth: got.truth, tag, absent: got.absent } : null;
}

export function editCheckRun(event, { root, cfg = {}, headOf = null, truth = null } = {}) {
  if (cfg.hooks === false || cfg.editCheck === false) return null;
  const file = event?.tool_input?.file_path;
  if (!file || !(UI.test(file) || (SCRIPT.test(file) && !isStoryFile(file) && !/\.(d|config)\.[mc]?[jt]s$/i.test(file)))) return null;
  const abs = resolve(root, file), rel = slashed(relative(root, abs));
  // Outside the project only in a product or a prototype beside it: an agent building there is building on the system.
  const besideDir = () => Object.values(dirsBeside(root)).some((d) => abs === d || abs.startsWith(d + sep));
  if ((rel.startsWith('..') && !productResolver(root, cfg)(abs) && !besideDir()) || SKIP.test(rel) || /\.snapshot\.json$/.test(rel) || isTestFile(rel, { root, text: event?.tool_input?.content ?? null })) return null;
  if (/\.html?$/i.test(abs) && existsSync(abs.replace(/\.(html?)$/i, '.src.$1'))) return null;   // built from the .src beside it
  // A script is read only when it is a component's (Angular, Lit, a plain custom element).
  if (!UI.test(abs)) { let t = ''; try { t = event?.tool_name === 'Write' ? String(event.tool_input?.content ?? '') : readFileSync(abs, 'utf8'); } catch { /* nothing to read */ } if (!frameworkOfFile(rel, t)) return null; }
  const head = headOf ? headOf(rel) : committedText(root, abs);
  const added = addedLines(event, { headText: head });
  if (!added.length) return { rel, added, found: [] };
  // Work that pinned a release of the system is checked against that release, whatever truth the caller shares
  // (pinned-release.mjs): a release made in the middle of the work never brings findings that do not apply to it yet.
  let pinned = null; try { pinned = truthAtPin(root, cfg, abs, editTruth); } catch { /* read against the system here */ }
  // A product's own file is checked against the release that product has installed (installed-release.mjs).
  if (!pinned) try { pinned = truthInstalled(root, cfg, abs, editTruth, { atVersion: (v) => atRelease(root, cfg, v) }); } catch { /* read against the system here */ }
  const alone = !!pinned?.read?.installed && !existsSync(join(root, 'ds-config.json'));   // a product with no system beside it: nothing is kept there
  const ctx = pinned?.truth ?? truth ?? editTruth(root, cfg);
  // A Write states the whole file: that is the text checked, even where the disk holds another (a commit's staged text).
  let full = ''; try { full = event?.tool_name === 'Write' ? String(event.tool_input?.content ?? '') : existsSync(abs) ? readFileSync(abs, 'utf8') : ''; } catch { /* the edit's own text is enough */ }
  // The tokens the file declared before this edit (its committed text, else the text the edit replaced).
  const before = head ?? (event?.tool_name === 'Edit' ? String(event.tool_input?.old_string ?? '') : event?.tool_name === 'MultiEdit' ? (event.tool_input?.edits ?? []).map((e) => e.old_string).join('\n') : '');
  const declaredBefore = new Set([...String(before).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  // A component's own script (Angular, Lit, a plain custom element) is read for what its code writes by hand only.
  // Before the edit, whole: the committed file, and the file as it stood with the edit taken back out.
  const input = event?.tool_input ?? {}, undo = (t, e) => (e.replace_all && e.new_string ? t.replaceAll(String(e.new_string), () => String(e.old_string ?? '')) : t.replace(String(e.new_string ?? ''), () => String(e.old_string ?? '')));
  const stood = full && event?.tool_name === 'Edit' ? undo(full, input) : full && event?.tool_name === 'MultiEdit' ? [...(input.edits ?? [])].reverse().reduce(undo, full) : null;
  const whole = head ?? stood ?? before;
  const texts = [head, stood ?? (head == null ? before : null)].filter((t) => t != null);
  // A product's own Tailwind theme may say the token by a name of its own.
  const leaving = ctx.leaving?.length && rel.startsWith('..') || ctx.leaving?.some((t) => t.utilities.length) ? inProductOf(abs, ctx.leaving) : ctx.leaving ?? [];
  const found = !UI.test(abs)
    ? noteFired('edit-check.mjs', [...behaviourEdits(added, full || added.join('\n'), ctx.libraries, rel),
      ...newInEdit({ before: texts, after: full || added.join('\n'), added, file: rel, abs }, leaving).map((f) => ({ line: f.line, kind: 'leaving-token', text: f.text }))], { kindOf: editKind })
    : editFindings(added, full || added.join('\n'), { ...ctx, leaving }, { before: texts, abs, isTheme: ctx.themeFiles.has(abs), sheet: /\.(css|scss|sass|less)$/i.test(abs), component: /\.(vue|svelte)$/i.test(abs), declaredBefore, file: rel });
  // Each finding says whether the system has the answer (an error, and what to use) or has nothing for it (a gap, kept
  // as a request), so a team deciding a handoff from them never guesses (error-or-gap.mjs).
  for (const f of found) Object.assign(f, errorOrGap(f.text, f.kind));
  if (!alone) try { notePageGaps(root, rel, found, full || added.join('\n')); } catch { /* Requests is a help, never a blocker */ }
  // Every finding kept as data, by file, so a team's tooling reads what stands in each file now (edit-findings.mjs).
  if (!alone) try { noteEditFindings(root, rel, found, full || added.join('\n')); } catch { /* a help, never a blocker */ }
  // Local or shared (local-shared.mjs): whether what this edit changes stays in one product or every product gets it,
  // and on whom a shared one waits. Read only when there is something to say.
  let scope = null;
  if (found.length) try { scope = editScope({ file: rel, before: whole ?? '', after: full || added.join('\n'), root, files: { theme: new Set(themeFiles(cfg)), components: contractsByFile(root, cfg) }, productOf: productResolver(root, cfg) }, { usage: usageFrom(root, cfg), owners: cfg.owners }); } catch { /* said without it */ }
  return { rel, added, found, scope, ...(pinned?.read ? { release: pinned.read } : {}) };
}
// The scope's line for the agent: a local edit is its product team's and waits on nobody; a shared one changes what
// every product that uses it gets, and what it adds to the system waits on the one who decides.
// A near copy of a component is the product's to swap for it; putting the copy into the system instead is shared.
export function scopeSay(scope, found = []) {
  if (!scope) return '';
  const copy = found.some((f) => f.kind === 'copy');
  return scope.scope === 'local'
    ? `${scope.reason} It is this product team's to fix: nothing here waits on the system's owner${copy ? '. Adding the copy to the system instead would be shared, and waits on the one who decides for the system' : ''}.`
    : `${scope.reason} Every product that uses it gets this edit${scope.decider ? `; what it adds to the system waits on ${scope.decider.name} to sign it off` : '; what it adds to the system waits on a named person to sign it off'}.`;
}
// What each line says of the system, after its own words: a gap or an unsure one is marked; an error is every line
// that is not, since it names what to use.
export const GAP_MARK = ' (gap: the system has nothing for it)';
const dsMark = (f) => (f.ds === 'gap' ? GAP_MARK : f.ds === 'unsure' ? ` (unsure: the system has something near${f.use ? `, ${f.use}` : ''}, not this)` : '');
function editReason(run) {
  if (!run?.found?.length) return null;
  const { rel, found } = run;
  const lines = found.slice(0, 12).map((f) => `  ${basename(rel)}${f.line ? `:${f.line}` : ''}  ${f.text}${dsMark(f)}`);
  const n = found.length, them = n === 1 ? 'it' : 'them', count = (k) => found.filter((f) => f.kind === k).length;
  const system = n - count('silencer') - count('a11y') - count('lesson') - count('own-behaviour');
  const title = system === n
    ? `rms-design-system-engine checked this edit against the design system: ${n} thing${n === 1 ? '' : 's'} it added the system does not have.`
    : `rms-design-system-engine checked this edit: ${n} thing${n === 1 ? '' : 's'} to fix.`;
  const next = count('silencer') === n
    ? `Take ${them} out and fix what the check reports. When that cannot be done, ask the person before switching a check off.`
    : count('copy') === n
    ? `Use the system's component instead, or ask the person whether the new one belongs in the system. Never keep a copy without asking.`
    : count('own-behaviour') === n
    ? `Use the library the project already installs, or ask the person why this one is its own. Never add a library for it.`
    : `Fix ${them} in this file now.${system ? ' Not sure of a name? rms-design-system-engine --query <name>.' : ''}${found.some((f) => f.kind === 'lesson' && !f.rule) ? ' What a lesson ruled out was corrected by a person before: write it another way, or ask them.' : ''}${found.some((f) => f.kind === 'lesson' && f.rule) ? ' What a rule of the team rules out was written on its page and held as a check by a person\'s yes: follow it, or ask them.' : ''}${count('silencer') ? ' A comment that switches a check off comes out; when what it hides cannot be fixed, ask the person.' : ''}${count('copy') ? ' A rule that nearly copies a system component: use the component, or ask the person whether to add the new one to the system.' : ''}`;
  // A gap is the system's to answer, never the agent's: it is kept as a request, and the person decides on it there.
  const gaps = found.filter((f) => f.ds === 'gap').length;
  const gapSay = gaps ? ` ${gaps === n ? (n === 1 ? 'It is a gap' : 'They are gaps') : `${gaps} of them ${gaps === 1 ? 'is a gap' : 'are gaps'}`}: the system has nothing for ${gaps === 1 ? 'it' : 'them'}, so ${gaps === 1 ? 'it is' : 'they are'} kept as a request for the system's team (rms-design-system-engine --requests). Do not invent a value for a gap: tell the person.` : '';
  const at = readLine(run.release);
  return `${title}${at ? `\n${at}` : ''}\n${lines.join('\n')}${n > 12 ? `\n  and ${n - 12} more` : ''}\n${next}${gapSay}${run.scope ? `\n${scopeSay(run.scope, found)}` : ''}`;
}

export function editHookOutput(reason) {
  return reason ? JSON.stringify({ decision: 'block', reason }) : '';
}

// Before the agent says it is done (the Stop hook, second part): the same check over every UI file the session
// changed against the last commit, so a value the system does not have that an edit left in place (the agent asked
// the person instead of taking it out) is handed back once. dir: the folder whose changes are read, when it is a
// product beside the system. reads: filled with the release each file was read against.
// → [lines] ('ui.html:12  #2d8659 is not …'), [] when clean.
export function sessionLeftovers(root, cfg = {}, { dir = root, reads = null } = {}) {
  if (cfg.hooks === false || cfg.editCheck === false) return [];
  const git = (args) => { try { return execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } };
  const changed = [...new Set([...git(['diff', '--name-only', ...(dir === root ? [] : ['--relative']), 'HEAD']).split('\n'), ...git(['ls-files', '--others', '--exclude-standard']).split('\n')])]
    .map((f) => f.trim()).filter((f) => f && UI.test(f) && !SKIP.test(f) && existsSync(join(dir, f))).slice(0, 40);
  const out = [];
  for (const rel of changed) {
    let now; try { now = readFileSync(join(dir, rel), 'utf8'); } catch { continue; }
    const head = (() => { try { return execFileSync('git', ['show', dir === root ? `HEAD:${rel}` : `HEAD:./${rel}`], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; } })();
    const run = editCheckRun({ tool_name: 'Write', tool_input: { file_path: join(dir, rel), content: now } }, { root, cfg, headOf: () => head });
    if (run?.release) reads?.push(run.release);
    const reason = editCheck({ tool_name: 'Write', tool_input: { file_path: join(dir, rel), content: now } }, { root, cfg, run });
    if (reason) out.push(...reason.split('\n').filter((l) => /^ {2}\S/.test(l)).map((l) => `  ${rel}${l.trim().replace(/^[^\s:]+/, '')}`));
  }
  return out;
}
