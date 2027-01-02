// a11y-check.mjs — Accessibility gate.  Run from project root:
//   node a11y-check.mjs [--component A,B|.selector] [--url <page>] [--a11y]
//
// Mechanical + agnostic: reads the REAL render (headless Chrome via the DevTools Protocol,
// the same flow as rendered-check.mjs / Gate 22), never an assumed DS shape.
//
// Render targets — NO project shape is imposed. It loads, in priority order: a live page from
// `--url <page>` (repeatable/comma), then `ds-config.json → a11y.urls` (any project that serves
// its components — a Vue/Vite SPA, Storybook, a deployed controlCenter), then the **generated
// control center** (`ds-config.json → controlCenter.out`, default `apps/control-center/index.html`) via
// file:// — one static page that renders every component × every state, so the sweep gets
// deterministic, per-state coverage with no dev server; then the built plugin UIs via file://
// (the Figma-plugin shape); then AUTO-DISCOVERY (start the dev server + enumerate pages). So a
// non-plugin DS is checked by pointing it at a running dev server; `--url` even runs with no
// ds-config.json at all. `a11y.waitFor` (a selector) delays the sweep until an SPA has rendered.
// `controlCenterOf(a11y):false` opts out of the control center target; `a11y.regenerateControlCenter:true`
// rebuilds it first (via control-center-gen.mjs) so a11y never audits a stale one.
//
// It checks:
//   1. Contrast   — WCAG AA ratio of each text leaf's computed color vs its EFFECTIVE
//                   (composited) background; normal >= 4.5:1, large >= 3:1. Per theme.
//   2. Name/role  — every interactive node in the accessibility tree has a non-empty accessible
//                   name and a resolvable role (a component not exposing aria / an icon-button
//                   with no label).
//   3. Focus      — every focusable element shows a computed style change when focused, AND that
//                   change is actually visible: the focus ring's colour has >= 3:1 contrast against
//                   its background (WCAG 1.4.11 for focus — a ring that "changes" but is nearly the
//                   same colour is still invisible).
//   4. State expo — an element whose STATE is shown only by a CSS class (selected / checked /
//                   expanded / disabled / invalid / pressed / …) but never through the matching
//                   aria/native state, so assistive tech never hears it. State-class → aria map
//                   is common-English by default; extend via ds-config.json → a11y.stateClasses.
//   5. Keyboard   — an interactive control that cannot be reached by keyboard (an interactive
//                   role on a non-focusable element, or a native control with tabindex=-1).
//   6. Tooltip    — a control whose only name is its title (an icon with a tooltip): touch and keyboard
//                   users never see the tooltip, so they cannot tell what it does. Words beside the icon,
//                   or aria-label at least.
//   7. Icons      — an icon that carries meaning (the only content of a control, or one with a name of
//                   its own) at less than 3:1 against its background, in every theme (WCAG 1.4.11): an
//                   icon drawn for the light theme that disappears in the dark one.
//
// Output is plain language, no jargon: each issue says what is wrong, why it matters, and what to
// do. `--a11y` adds the exact elements and what a screen reader says for each component; `--json` emits a
// machine-readable record for an agent/CI.
//
// One run is the whole check, against WCAG 2.2 at A and AA. axe-core (downloaded once, pinned, cached; no npm dep)
// runs its WCAG rules, the experimental ones that stand for a criterion and its best practices on the same page, and
// what only it finds is a finding of its own, an element both report said once. Every control is measured again while
// hovered, focused and pressed, in every colour mode. Beyond the seven checks above and the deeper ones below: what a
// script makes clickable that Tab never reaches, a trap that goes round a few controls or holds with Shift+Tab, target
// size by the WCAG circle in every mode (44px as advice), each component on a 320px screen, text that spills when the
// spacing grows, a password field that refuses paste, dragging with no other way, high-contrast mode, colour vision,
// every element accounted for, and what a screen reader says. `--no-axe`, `--no-states` (or a11y.axe /
// a11y.interactionStates false) leave a part out, and the verdict then says not all of it was checked.
//
// Advisory by default (never fails the audit); `ds-config.json → a11yStrict: true` promotes
// findings to a hard fail (exit 1). Skips cleanly (exit 0) when no browser is available — never
// a false fail. `--component A,B|.selector` scopes the sweep to those components' subtrees.
//
// No npm dependencies (Node >= 22 built-in WebSocket). Honors No-imposed-structure: findings
// come from measured pixels and the accessibility tree, not from any presumed token/tier model.
//
// Text contrast reads what is painted under the text where it sits (a sibling laid under it, a ::before or ::after that
// covers a box), and is measured in each declared colour mode and in each pair that can be on at once (dark with high
// contrast, a colour mode with another colour collection's modes).
//
// NOT yet, by design:
//   - Reading order, skip links, landmark completeness beyond axe-core's best practices — and anything the render
//     cannot reveal: only when the project declares it in ds-config.json, never imposed (No-imposed-structure).

import { controlCenterOf, ccKeyOf } from './old-names.mjs';
import { appDir } from './code-roots.mjs';
import './stdio-sync.mjs';   // the whole report reaches a pipe before process.exit
import { readFileSync, existsSync, writeFileSync, mkdirSync, readdirSync, statSync, renameSync, unlinkSync, openSync, closeSync } from 'fs';
import { homedir, cpus, totalmem } from 'os';
import { getHeapStatistics } from 'v8';
import { createHash } from 'crypto';
import { gunzipSync } from 'zlib';
import { join, resolve, dirname, relative, basename } from 'path';
import { spawn } from 'child_process';
import { pathToFileURL, fileURLToPath } from 'url';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue, evaluateLarge, holdEmbeds } from './cdp.mjs';
import { harnessNotDrawn } from './vue-harness.mjs';
import { inlinePage } from './control-center-files.mjs';
import { loadLocator } from './component-locator.mjs';
import { loadModes, loadCollections, combinedModes, mergeSwitches, modeSwitchFor, impliedSchemeMode } from './mode-resolver.mjs';
import { modeSwitch, controlCenterSwitch } from './code-capture.mjs';
import { withThemePage, CONTROL_CENTER_STAGES } from './theme-page.mjs';
import { codeSnapshotPath, OUT_DIR, defaultPage } from './names.mjs';
import { leavingNamesIn } from './token-leaving.mjs';
import { paletteFrom, namesFor, nameRecords, madeForDark, onPageSurface, modeOf, swapRows, offGroundRows, browserFindings } from './contrast-swaps.mjs';
import { primitivesAllowedIn } from './primitive-rule.mjs';
import { roleWord as roleWordOf } from './role-markup.mjs';
import { parseColorWide, outsideSrgb, rgbToOklab, oklabToRgb } from './css-values.mjs';
import { WCAG21_KIND, WCAG_PAGE_SOURCE, WCAG22, BEYOND_KIND } from './wcag21.mjs';
import { IBM_VERSION, IBM_LABEL, fetchIbmSource, ibmCachePath, IBM_JS, ibmFindings } from './a11y-ibm.mjs';
import { pixelGrounds, ringGrounds, PICTURE_BEHIND } from './pixel-contrast.mjs';
import { ZOOM_LEVELS, ZOOM_HIDDEN_JS, FAR_MESSAGE_JS } from './user-settings.mjs';
import { WORDS_JS, CONDITIONS, wordFindings } from './longer-text.mjs';
// Words and where the work is: apart on purpose, and left out of checkSignature, so rewording a finding never re-checks a system.
import { A11Y_GUIDE, tasksFor } from './a11y-words.mjs';
import { PLACES, whereSays } from './where.mjs';
// Counting in words, for the report's own lines (the findings' wording lives in a11y-words.mjs and says its own).
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export { A11Y_GUIDE } from './a11y-words.mjs';
import { PAGE_FACTS, pageCriteria, matchFlows } from './page-criteria.mjs';
import { browsersHere, BROWSER_RUN_LINE, defaultBrowsers } from './browsers.mjs';
import { walkFlows, WALK_FILL, WALK_SEND } from './flow-walk.mjs';
import { loadCategories, requirementEntry, noteKind, isRequirement } from './annotation-categories.mjs';
import { partRoleOf, annotatedBehaviours, partRolesOf, partsFromNames, behavioursFor, markInstanceExpression, behaviourExpression, partRoleExpression, stateFindings } from './behaviour-contract.mjs';
import { slashed, underRoot } from './shown-path.mjs';
import { aliasReader, resolveImport } from './path-aliases.mjs';
import { readRecord, wholeOf, sinceResult, writeWhole, readLine, lessLines, SECOND_RULES } from './read-from.mjs';
import { isTestFile } from './test-files.mjs';

// ── Pure, unit-testable core (exported; importing this module runs NOTHING) ─────
// parseColor, below: a computed-style colour as {r,g,b,a}, or null when it is none (a gradient keyword, a space of the
// page's own) — callers treat null as "cannot compute".
// After a mode switch, every CSS transition it started jumps to its end: a colour is read as it settles, never halfway
// (a button whose text colour transitions and whose background does not reads 1:1 for a moment).
// The time the browser check may take (a11y.timeoutSec sets it): each component on a control center page adds its share,
// each colour mode as much again, up to a cap that keeps a stuck run from holding a build for long.
export const PER_COMPONENT_SEC = 15;
// A run's result takes the last one's place only when it measured something (an element, a page) and is as whole as it: a
// check that could not run measures nothing, one that stopped halfway or was for some components only says nothing of the
// rest, and a score read from that rest would rise because less was checked. Then the last result, with its own date,
// stays where it was, and this run's stays beside it for its own report. Returns { replaced, keptFrom, aside }: keptFrom,
// the date of the result kept, when one was; aside, why this run's did not replace it ('stopped' or 'scoped').
// What it read against the one it replaces is kept with it (since, read-from.mjs).
export function keepA11yResult(run, last) {
  const read = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
  const now = read(run), was = read(last);
  const measured = (r) => !!r && (r.total > 0 || (r.ran ?? []).length > 0);
  const drop = () => { try { unlinkSync(run); } catch { /* not there */ } };
  if (!measured(now)) { drop(); return { replaced: false, keptFrom: was?.checkedAt ?? null }; }
  const since = measured(was) && !now.readFrom?.scope ? sinceResult(was, now) : null;
  if (since) writeWhole(run, JSON.stringify({ ...now, since }, null, 2) + '\n');
  if (measured(was) && wholeOf(now.readFrom) < wholeOf(was.readFrom)) return { replaced: false, keptFrom: was.checkedAt ?? null, aside: now.readFrom.scope ? 'scoped' : 'stopped' };
  renameSync(run, last);
  return { replaced: true, keptFrom: null };
}

// The criteria a run tried in a browser: a criterion with a check of its own only where that check ran, the rest with the
// sweep every page gets, and a page's own where its pages were read together. One only the code or a person answers is
// never this run's. ran: the page-wide checks that finished · pages: pageCriteria's criteria, or null.
const OWN_CHECK = { '1.4.4': 'zoom', '1.4.10': 'reflow', '1.4.12': 'spacing', '2.1.2': 'tabtrap', '2.4.11': 'tabtrap', '2.5.8': 'targets' };
export function criteriaRead({ ran = [], pages = null } = {}) {
  const did = new Set(ran), browser = WCAG22.filter((c) => (c.how === 'auto' || c.how === 'audit' || c.how === 'media') && (c.kinds ?? []).length);
  const asked = WCAG22.filter((c) => pages && (c.how === 'page' || pages[c.sc]));
  return { read: [...browser.filter((c) => (OWN_CHECK[c.sc] ? did.has(OWN_CHECK[c.sc]) : c.ran ? did.has('wcag21') : true)), ...asked.filter((c) => pages[c.sc])].map((c) => c.sc),
    has: [...browser, ...asked].map((c) => c.sc) };
}
// A page's name as a run keeps it: the same page on another port, or in another folder of this computer, is that page.
export const pageName = (label, ROOT = null) => {
  let s = String(label ?? '').replace(/^(https?:\/\/)(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?/i, '$1localhost');
  if (/^file:/i.test(s)) { try { const [, path, rest] = /^([^?#]*)(.*)$/.exec(s), full = fileURLToPath(path); s = (ROOT ? slashed(relative(ROOT, full)) : basename(full)) + rest; if (s.startsWith('../')) s = basename(full) + rest; } catch { /* as written */ } }
  return s;
};

export const LIMIT_CAP_SEC = 3600;
// How long a page should take, in seconds: its share of the run's time limit, and of a copy's. Each colour mode, the
// states measured again and axe-core's rules add to a page's. A page that draws many components (a part of the style
// guide, the page of a system's own components drawn by its build) takes a share for each: the page of a system's 211
// Vue components was given one page's share, and was stopped halfway on every run, a scoped one included.
export function pageShare(t, { modes = 1, states = true, axe = true } = {}) {
  if (t.kept) return 0;
  const m = Math.max(1, modes), perPage = m * (12 + (states ? 8 : 0)) + (axe ? 20 : 0);
  return perPage + (t.controlCenter || t.harness ? Math.max(0, (t.components ?? 1) - 1) * m * PER_COMPONENT_SEC : 0);
}
// Where a stopped run was, said after "stopped after Ns, with k of n page(s) checked": the page and how far into it.
export const stoppedOn = (at) => (at ? `, on ${at.where}${at.check ? ` with ${at.check - 1} of its checks done` : ', before its checks began'}` : '');
// Every transition ended at once, those inside open shadow roots too. A part that takes its colour from the one around it
// starts its own transition only when that one ends, so it is done again until none is left (a few rounds at most).
// The page as it was before its components were used: what they write on its root, its body and its storage (a theme
// picker's colours, a class, a locked scroll) is taken back, so a theme read next is the system's and not what one
// component left behind. The first call keeps it, each later one puts it back.
const PAGE_AS_IT_WAS = `(() => {
  const both = [document.documentElement, document.body], kept = window.__dsePageKept, store = () => { try { return Object.entries(localStorage); } catch (e) { return null; } };
  if (!kept) { window.__dsePageKept = { attrs: both.map((e) => [...e.attributes].map((a) => [a.name, a.value])), store: store() }; return; }
  both.forEach((e, i) => { const was = new Map(kept.attrs[i]);
    for (const a of [...e.attributes]) if (!was.has(a.name)) e.removeAttribute(a.name);
    for (const [n, v] of was) if (e.getAttribute(n) !== v) e.setAttribute(n, v); });
  if (kept.store) { try { const now = store(); if (JSON.stringify(now) !== JSON.stringify(kept.store)) { localStorage.clear(); for (const [k, v] of kept.store) localStorage.setItem(k, v); } } catch (e) {} }
})()`;
export const SETTLE_TRANSITIONS = `(() => {
  const roots = [document], add = (r) => { for (const e of r.querySelectorAll('*')) if (e.shadowRoot && !roots.includes(e.shadowRoot)) { roots.push(e.shadowRoot); add(e.shadowRoot); } };
  add(document);
  // A field's placeholder fades inside the browser's own field, where no list of animations reaches it: with its transition
  // off for a moment it is at its end, and nothing starts when it is given back.
  // Every root's at once: one at a time, each made the browser work the whole page out again, seconds on a page of hundreds of fields.
  const fielded = roots.map((r) => [r, [...r.querySelectorAll('input, textarea')]]).filter(([, fields]) => fields.length);
  const off = fielded.map(([r]) => { const s = document.createElement('style'); s.textContent = '::placeholder { transition: none !important; }'; (r === document ? document.head || document.documentElement : r).appendChild(s); return s; });
  for (const [, fields] of fielded) for (const f of fields) getComputedStyle(f, '::placeholder').color;
  for (const s of off) s.remove();
  for (let i = 0; i < 12; i++) {
    const left = [...new Set(roots.flatMap((r) => r.getAnimations()))].filter((a) => typeof CSSTransition !== 'undefined' && a instanceof CSSTransition && a.playState !== 'finished');
    if (!left.length) break;
    for (const a of left) { try { a.finish(); } catch (e) {} }
  }
})()`;

// The fonts a mode asks for, loaded before anything is measured in it: a control read in the font before it is another
// size, and the same page gives another answer at each run. A font that never comes is waited for three seconds.
const FONTS_IN = `(async () => { document.body && document.body.offsetHeight; await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 3000))]); })()`;

// State-class → the aria/native state it must also expose. A common-English default (extend or override per project via
// ds-config.json → a11y.stateClasses). Curated words only, so a plain decorative class never trips it; the check only
// fires on interactive / roled elements. A state is said the way the element's role says it, so each word takes every
// attribute that can say it: a selected radio is aria-checked, a selected toggle aria-pressed, a selected step or page
// aria-current (any value but false), a selected tab or option aria-selected.
export const STATE_CLASSES = {
  selected:      { attr: ['aria-selected', 'aria-checked', 'aria-pressed', 'aria-current'], val: 'true' },
  checked:       { attr: ['aria-checked', 'checked'], val: 'true' },
  expanded:      { attr: 'aria-expanded', val: 'true' },
  open:          { attr: ['aria-expanded', 'open'], val: 'true' },
  pressed:       { attr: 'aria-pressed',  val: 'true' },
  disabled:      { attr: 'disabled',      val: 'true' },
  invalid:       { attr: 'aria-invalid',  val: 'true' },
  error:         { attr: 'aria-invalid',  val: 'true' },
  current:       { attr: 'aria-current',  val: 'true' },
  indeterminate: { attr: 'aria-checked',  val: 'mixed' },
};
// Does the element say the state the class draws? Runs in the page (its source is put in the sweep) and here in tests.
export function stateHeard(el, spec) {
  return [].concat(spec.attr).some(function (a) {
    if (a === 'disabled') return el.disabled === true || el.getAttribute('aria-disabled') === 'true';
    if (a === 'checked') return el.checked === true;
    if (a === 'open') return el.hasAttribute('open');
    var v = el.getAttribute(a);
    return v === spec.val || (a === 'aria-current' && v !== null && v !== 'false');
  });
}

export function parseColor(s) {
  if (typeof s !== 'string') return null;
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  const m = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+))?\s*\)$/i);
  if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
  // Chrome keeps oklch(), lab(), color(display-p3 …) and the other newer forms as written (Tailwind v4 colours are
  // oklch): read them too, cut to sRGB as an ordinary screen draws them.
  const c = parseWide(s);
  return c && { r: cut(c.r), g: cut(c.g), b: cut(c.b), a: c.a };
}
const cut = (x) => Math.min(255, Math.max(0, x));
// The same colour with nothing cut, as a screen that shows more than sRGB draws it.
export function parseWide(s) {
  const c = typeof s === 'string' && /^(?:transparent$|[a-z]+\()/i.test(s) ? parseColorWide(s) : null;
  return c ? { r: c[0], g: c[1], b: c[2], a: c[3] } : null;
}

// Composite a translucent foreground over an opaque background (both {r,g,b}, fg has a).
export function over(fg, bg) {
  const a = fg.a;
  return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a) };
}

// A colour as CSS writes it: what a finding keeps of the colours it read, so they can be named by the system's tokens.
export const cssColour = (c) => (c ? (c.a != null && c.a < 1 ? `rgba(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)}, ${Math.round(c.a * 1000) / 1000})` : `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`) : null);

// Resolve the effective background from a nearest-first stack of computed background-color
// strings (element's own first, ancestors outward up to the first opaque one). Composites over
// white (the canvas default) in paint order.
export function effectiveBg(layers, parse = parseColor) {
  const parsed = layers.map((l) => parse(l)).filter(Boolean);
  let eff = { r: 255, g: 255, b: 255 };
  for (let i = parsed.length - 1; i >= 0; i--) eff = over(parsed[i], eff);
  return eff;
}

// WCAG relative luminance of an {r,g,b} in 0–255. A colour outside sRGB has a channel under 0 or over 255 (parseWide).
export function relLuminance({ r, g, b }) {
  const lin = (c) => { const s = Math.abs(c) / 255; return Math.sign(c) * (s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4); };
  return Math.max(0, 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b));
}

// WCAG contrast ratio between two {r,g,b} colors (1–21).
export function contrastRatio(c1, c2) {
  const L1 = relLuminance(c1), L2 = relLuminance(c2);
  const [hi, lo] = L1 >= L2 ? [L1, L2] : [L2, L1];
  return (hi + 0.05) / (lo + 0.05);
}

// WCAG "large text": >= 24px, or >= 18.66px when bold (>= 700).
export function isLargeText(fontSizePx, fontWeight) {
  const w = Number(fontWeight) || (fontWeight === 'bold' ? 700 : 400);
  return fontSizePx >= 24 || (fontSizePx >= 18.66 && w >= 700);
}

// AA threshold for a text element.
export function aaThreshold(fontSizePx, fontWeight) {
  return isLargeText(fontSizePx, fontWeight) ? 3 : 4.5;
}

// Interactive ARIA roles that must carry an accessible name.
export const INTERACTIVE_ROLES = new Set([
  'button', 'link', 'textbox', 'searchbox', 'checkbox', 'radio', 'switch', 'combobox',
  'listbox', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'slider', 'spinbutton', 'tab', 'option',
  // The roles Chrome gives a date, time and colour field (written as Chrome writes them), which need a name like any other.
  'Date', 'DateTime', 'InputTime', 'ColorWell',
]);

// One text leaf's reading: its ratio against what it sits on and the ratio it needs, or why it could not be read.
// → { ratio, threshold } | { cannot } | null (see-through text: nothing drawn)
export function measureText(el) {
  if (el.bgImage && !el.pixelBg) return { cannot: 'background-image/gradient' };
  const unread = unreadOf(el);
  if (unread) return { cannot: `colour space not read (${unread.slice(0, 40)})` };
  if (parseColor(el.color).a === 0) return null;
  const { ratio, on } = worstReading(el);
  return { ratio: Math.round(ratio * 100) / 100, threshold: aaThreshold(el.fontSize, el.fontWeight), bg: cssColour(on) };
}
// Every element the sweep measured in one mode, with its verdict: what was read, not only what failed.
// Each keeps its colour and the fill it was measured on (the nearest painted layer behind it, not the page), so a colour
// proposed for one text is checked on every fill that colour is drawn on (contrast-swaps.mjs).
// → [{ el, component, what: 'text' | 'icon', theme, ratio, needs, verdict: 'passes' | 'fails' | 'not measured', fg, bg }]
export function accountFor(textEls = [], iconEls = [], theme) {
  const split = (d) => { const m = String(d ?? '').match(/^(.*?)(?: in ([^ ]+))?$/); return { el: m[1], component: m[2] ?? null }; };
  const out = [];
  // A text on a gradient, behind a shadow or faded is drawn on more than one colour: its fill is not one to keep.
  const plain = (t) => !t.gradient && !t.shadow && !t.pixelBg && !(t.opacity < 1);
  for (const t of textEls) {
    const m = measureText(t);
    if (!m) continue;
    out.push({ ...split(t.desc), what: 'text', theme, ...(m.cannot ? { verdict: 'not measured', why: m.cannot } : { ratio: m.ratio, needs: m.threshold, verdict: m.ratio + 1e-9 < m.threshold ? 'fails' : 'passes', ...(plain(t) ? { fg: t.color, bg: m.bg } : {}) }) });
  }
  for (const i of iconEls) {
    const fg = parseColor(i.color);
    if (!fg || fg.a === 0 || i.bgImage) continue;
    const bg = effectiveBg(i.bgLayers);
    const ratio = Math.round(contrastRatio(fg.a < 1 ? over(fg, bg) : fg, bg) * 100) / 100;
    out.push({ ...split(i.desc), what: 'icon', theme, ratio, needs: 3, verdict: ratio + 1e-9 < 3 ? 'fails' : 'passes', fg: i.color, bg: cssColour(bg) });
  }
  return out;
}

// How people with a colour vision deficiency see a colour (Machado, Oliveira and Fernandes 2009, full severity), on linear
// RGB: the matrices Chrome's own vision simulator and Stark use.
export const CVD = {
  protanopia: { says: 'people who do not see red (protanopia)', m: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]] },
  deuteranopia: { says: 'people who do not see green (deuteranopia)', m: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]] },
  tritanopia: { says: 'people who do not see blue (tritanopia)', m: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]] },
};
const linear = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
// The relative luminance of a colour as one deficiency sees it.
export function cvdLuminance({ r, g, b }, kind) {
  const c = [linear(r), linear(g), linear(b)], m = CVD[kind].m;
  const [R, G, B] = m.map((row) => Math.min(1, Math.max(0, row[0] * c[0] + row[1] * c[1] + row[2] * c[2])));
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}
// Text that passes WCAG and that one colour vision deficiency can no longer read: the worst of the three, an advisory
// (WCAG's ratio is already meant for most people; this says who it leaves out). Pure, like contrastFindings.
export function cvdFindings(textEls, theme) {
  const out = [];
  for (const el of textEls) {
    const m = measureText(el);
    if (!m || m.cannot || m.ratio + 1e-9 < m.threshold) continue;
    const { fg: own, grounds } = drawnText(el);
    let worst = null;
    for (const kind of Object.keys(CVD)) for (const bg of grounds) {
      const fg = own.a < 1 ? over(own, bg) : own;
      const a = cvdLuminance(fg, kind), b = cvdLuminance(bg, kind);
      const ratio = Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100;
      if (ratio + 1e-9 < m.threshold && (!worst || ratio < worst.ratio)) worst = { kind, ratio };
    }
    if (worst) out.push({ kind: 'cvdcontrast', theme, desc: el.desc, text: el.text, ratio: worst.ratio, threshold: m.threshold, vision: worst.kind });
  }
  return out;
}

// how far apart two colours look (CIE76 ΔE in Lab, D65), as normal vision sees them or as one deficiency does.
function cvdLinear({ r, g, b }, kind) {
  const c = [linear(r), linear(g), linear(b)];
  if (!kind) return c;
  return CVD[kind].m.map((row) => Math.min(1, Math.max(0, row[0] * c[0] + row[1] * c[1] + row[2] * c[2])));
}
function labOf([R, G, B]) {
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047), y = f(0.2126 * R + 0.7152 * G + 0.0722 * B), z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export function colourDistance(a, b, kind = null) {
  const p = labOf(cvdLinear(a, kind)), q = labOf(cvdLinear(b, kind));
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}
// Two variants of a component told apart by colour alone (the same text, shape, borders, weight and parts) that one
// deficiency sees as one: their colours (background, text, border) clearly apart for most people (ΔE 25 or more on one
// of them) and all within ΔE 18 for that deficiency, too close to tell apart at a glance (a usual success green and error
// red come out between 14 and 18 for people who do not see green). An advisory, as cvdcontrast is. groups: [{ name, variants: [{ label, shape, colours: [colour strings] }] }]
// → [{ desc, vision }], one per pair, the deficiency that merges them most.
export const CVD_APART = 25, CVD_ALIKE = 18;
export function cvdVariantFindings(groups = []) {
  const out = [];
  for (const g of groups) {
    const vs = g.variants ?? [];
    for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) {
      const a = vs[i], b = vs[j];
      if (a.shape !== b.shape || a.label === b.label) continue;
      const pairs = a.colours.map((c, k) => [parseColor(c), parseColor(b.colours[k])]).filter(([x, y]) => x && y && x.a > 0 && y.a > 0);
      if (!pairs.length || a.colours.some((c, k) => !!parseColor(c)?.a !== !!parseColor(b.colours[k])?.a)) continue;
      const apart = Math.max(...pairs.map(([x, y]) => colourDistance(x, y)));
      if (apart < CVD_APART) continue;
      let worst = null;
      for (const kind of Object.keys(CVD)) {
        const d = Math.max(...pairs.map(([x, y]) => colourDistance(x, y, kind)));
        if (d < CVD_ALIKE && (!worst || d < worst.d)) worst = { kind, d };
      }
      if (worst) out.push({ desc: `${g.name}: ${a.label} and ${b.label} differ only by colour, and look alike to ${CVD[worst.kind].says}`, vision: worst.kind });
    }
  }
  return out;
}
// What each variant of each checked component draws, for cvdVariantFindings: the instances of one component (its root
// class) whose class lists differ are its variants; each gives its modifier classes, the colours of its background, text
// and border, and the rest of what it draws (its text, borders, weight, decoration and the parts it shows).
export function variantLooksExpression(roots) {
  return `(() => {
    const vis = (e) => { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const cls = (e) => (typeof e.className === 'string' ? e.className.trim().split(/\\s+/).filter(Boolean) : []);
    const shapeOf = (e) => { const s = getComputedStyle(e); return [e.tagName, ['Top', 'Right', 'Bottom', 'Left'].map((x) => s['border' + x + 'Style'] + parseFloat(s['border' + x + 'Width'])).join('|'), s.fontWeight, s.textDecorationLine, (e.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 40), [...e.querySelectorAll('*')].filter(vis).map((k) => k.tagName).join(',')].join(';'); };
    const colours = (e) => { const s = getComputedStyle(e); const bw = ['Top', 'Right', 'Bottom', 'Left'].some((x) => s['border' + x + 'Style'] !== 'none' && parseFloat(s['border' + x + 'Width']) > 0); return [s.backgroundColor, s.color, bw ? s.borderTopColor : 'rgba(0, 0, 0, 0)']; };
    const roots = ${JSON.stringify(roots ?? [])};
    const out = [];
    for (const r of roots) {
      let els = [];
      try { els = [...document.querySelectorAll(r)].filter((e) => vis(e) && !e.closest('[aria-hidden="true"]')); } catch (e) { continue; }
      const byKey = new Map();
      for (const e of els) { const k = cls(e).slice().sort().join(' '); if (!byKey.has(k)) byKey.set(k, e); }
      if (byKey.size < 2) continue;
      const common = [...byKey.keys()].map((k) => k.split(' ')).reduce((a, b) => a.filter((x) => b.includes(x)));
      const variants = [...byKey].slice(0, 12).map(([k, e]) => ({ label: k.split(' ').filter((x) => !common.includes(x)).join(' ') || 'its default', shape: shapeOf(e), colours: colours(e) }));
      out.push({ name: r.replace(/^\\./, ''), variants });
    }
    return out;
  })()`;
}
// The gradients of a computed background-image, read into the colours they paint. Runs in the page (its source is put in
// the sweep) and here in tests.
//   → { stops, joins, at, head } | null when there is a layer that is no gradient, or one whose colours cannot be told
//     stops  every colour stop of every layer, in order, as the browser writes it
//     joins  what lies between a stop and the next: the space the browser blends them in ('srgb', or 'oklab' where a stop
//            is in a newer form), or '' where nothing does (two hard stops, or one layer's end and the next one's start)
//     at     where each stop sits, 0 to 1, for one linear gradient whose stops are in % or not placed; else null
//     head   the direction of that one linear gradient, as written ('' is top to bottom)
export function readGradients(css) {
  var top = function (s) {
    var out = [], depth = 0, from = 0;
    for (var i = 0; i < s.length; i++) {
      if (s[i] === '(') depth++; else if (s[i] === ')') depth--;
      else if (s[i] === ',' && !depth) { out.push(s.slice(from, i).trim()); from = i + 1; }
    }
    out.push(s.slice(from).trim());
    return out;
  };
  var COLOUR = /^(?:transparent|(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\))/i;
  var stops = [], joins = [], at = null, head = null, layers = top(String(css || ''));
  for (var n = 0; n < layers.length; n++) {
    var m = /^(repeating-)?(linear|radial|conic)-gradient\((.*)\)$/i.exec(layers[n]);
    if (!m) return null;
    var parts = top(m[3]), own = COLOUR.test(parts[0]) ? '' : parts.shift(), list = [];
    var blend = /(?:^|\s)in ([a-z0-9-]+)/i.exec(own);
    for (var k = 0; k < parts.length; k++) {
      var c = COLOUR.exec(parts[k]);
      if (!c) { if (/^-?[\d.]+(?:%|[a-z]+)$/i.test(parts[k])) continue; return null; }   // a place alone moves the midpoint: the same colours
      var places = parts[k].slice(c[0].length).trim().split(/\s+/).filter(Boolean);
      if (places.some(function (p) { return !/^-?[\d.]+(?:%|[a-z]+)?$/i.test(p); })) return null;
      list.push({ c: c[0], p: places[0] || null });
      if (places[1]) list.push({ c: c[0], p: places[1] });
    }
    if (!list.length) return null;
    var space = blend ? blend[1].toLowerCase() : list.every(function (s) { return /^(?:rgb|hsl|hwb|transparent)/i.test(s.c); }) ? 'srgb' : 'oklab';
    if (space !== 'srgb' && space !== 'oklab') return null;
    for (var j = 0; j < list.length; j++) {
      var a = list[j], b = list[j + 1], unit = function (p) { return String(p).replace(/^-?[\d.]+/, ''); };
      stops.push(a.c);
      if (b) joins.push(a.p && b.p && unit(a.p) === unit(b.p) && parseFloat(b.p) <= parseFloat(a.p) ? '' : space);
      else if (n < layers.length - 1) joins.push('');
    }
    if (layers.length === 1 && !m[1] && m[2].toLowerCase() === 'linear' && list.every(function (s) { return !s.p || /%$/.test(s.p); })) {
      head = own.replace(/(?:^|\s)in [a-z0-9-]+(?: (?:shorter|longer|increasing|decreasing) hue)?/i, '').trim();
      at = list.map(function (s) { return s.p ? parseFloat(s.p) / 100 : null; });
      if (at[0] === null) at[0] = 0;
      if (at[at.length - 1] === null) at[at.length - 1] = 1;
      for (var i = 1, last = at[0]; i < at.length; i++) if (at[i] !== null) last = at[i] = Math.max(at[i], last);
      for (i = 1; i < at.length; i++) if (at[i] === null) {
        var to = i; while (at[to] === null) to++;
        var step = (at[to] - at[i - 1]) / (to - i + 1);
        for (; i < to; i++) at[i] = at[i - 1] + step;
      }
    }
  }
  return { stops: stops, joins: joins, at: at, head: head };
}
// The colours of a gradient behind the text, as { r, g, b, a }: every stop and the colours between two that blend, since
// a gradient from white to black is every grey on the way, and text that passes on both ends can vanish between them.
// Where the stretch the text covers is known, only the colours of that stretch. Stops with no place are spaced evenly.
const GRADIENT_STEPS = 32;
export function gradientGrounds(stops, span, { joins, at, parse = parseColor } = {}) {
  const cs = stops.map((c) => parse(c)), n = cs.length;
  if (n < 2) return cs;
  const where = at ?? cs.map((_, i) => i / (n - 1));
  const [from, to] = span ?? (at ? [0, 1] : [-Infinity, Infinity]);
  const out = cs.filter((_, i) => where[i] >= from && where[i] <= to);
  // Before the first stop and after the last, their colours go on.
  if (from < where[0] && Number.isFinite(from)) out.unshift(cs[0]);
  if (to > where[n - 1] && Number.isFinite(to)) out.push(cs[n - 1]);
  for (let i = 0; i < n - 1; i++) {
    const join = joins ? joins[i] : 'srgb', a = where[i], b = where[i + 1], lo = Math.max(a, from), hi = Math.min(b, to);
    if (!join || !(hi > lo)) continue;
    for (let k = 0; k <= GRADIENT_STEPS; k++) out.push(blendOf(cs[i], cs[i + 1], (lo + ((hi - lo) * k) / GRADIENT_STEPS - a) / (b - a), join));
  }
  return out;
}
// The colour a gradient paints between two stops, blended as CSS does it: each weighed by its own alpha first.
function blendOf(x, y, t, space) {
  const chans = (c) => (space === 'oklab' ? rgbToOklab([c.r, c.g, c.b]) : [c.r, c.g, c.b]);
  const p = chans(x), q = chans(y), a = x.a * (1 - t) + y.a * t;
  if (!a) return { r: 0, g: 0, b: 0, a: 0 };
  const mid = p.map((v, i) => (v * x.a * (1 - t) + q[i] * y.a * t) / a);
  const [r, g, b] = space === 'oklab' ? oklabToRgb(...mid) : mid;
  return { r, g, b, a };
}
// A colour of the text or of what is behind it that cannot be read, or undefined.
const unreadOf = (el) => [el.color, ...(el.bgLayers ?? []), ...(el.gradient ?? []), ...(el.shadow ? [el.shadow] : [])].find((c) => typeof c === 'string' && !parseColor(c));
// One text as it is drawn: its colour, and each colour it sits on. `parse` is parseColor (an ordinary screen) or
// parseWide (one that shows more than sRGB).
function drawnText(el, parse = parseColor) {
  const own = parse(el.color), layers = el.bgLayers ?? [];
  // Faded by its own opacity or an ancestor's: drawn as that blend.
  const fg = el.opacity != null && el.opacity < 1 ? { ...own, a: own.a * el.opacity } : own;
  const base = el.pixelBg ? parse(el.pixelBg) : effectiveBg(layers, parse);
  // On an image, the worst of its dark and light stretches stands for the background (pixel-contrast.mjs).
  const pixelSides = el.pixelBg ? [el.pixelDark, el.pixelLight].map((c) => parse(c)).filter(Boolean) : [];
  if (pixelSides.length) return { fg, grounds: pixelSides, pixelSides };
  // A shadow behind the letters is what they are read against (it lightens or darkens their edges), so it stands for
  // the background; a gradient is measured at the worst colour it paints there.
  const shadow = el.shadow ? parse(el.shadow) : null;
  if (shadow && shadow.a > 0) return { fg, grounds: [over(shadow, base)], pixelSides };
  if (!el.gradient?.length) return { fg, grounds: [base], pixelSides };
  // A gradient an element around the text paints lies under the layers nearer the text.
  const above = layers.slice(0, el.gradientUnder ?? 0).reverse(), under = above.length ? effectiveBg(layers.slice(above.length), parse) : base;
  const grounds = gradientGrounds(el.gradient, el.gradientSpan, { joins: el.gradientJoins, at: el.gradientAt, parse })
    .map((c) => above.reduce((bg, l) => over(parse(l), bg), over(c, under)));
  return { fg, grounds, pixelSides };
}
// Its worst reading: the ratio and the colour it is worst on. A colour outside sRGB is another colour on a screen that can
// show it, so it is measured both ways and the worse one stands.
function worstReading(el) {
  const wide = [el.color, ...(el.bgLayers ?? []), ...(el.gradient ?? []), el.shadow].some((c) => c && outsideSrgb(c));
  let worst = null;
  for (const parse of wide ? [parseColor, parseWide] : [parseColor]) {
    const { fg, grounds, pixelSides } = drawnText(el, parse);
    // See-through text draws as its blend over the background: measured as drawn, not as its solid colour.
    const ratios = grounds.map((bg) => contrastRatio(fg.a < 1 ? over(fg, bg) : fg, bg)), ratio = Math.min(...ratios), i = ratios.indexOf(ratio);
    if (!worst) worst = { fg, pixelSides, ratio, on: grounds[i] };
    else if (ratio < worst.ratio) worst = { ...worst, ratio, on: drawnText(el).grounds[i] };
  }
  return { ...worst, wide };
}
// A text with a picture somewhere under it, once its pixels are read: where an opaque card or bar lies between the two,
// the pixels are the one colour its layers already give, and the text is measured on that colour as any other.
export function settlePictures(textEls = []) {
  for (const t of textEls) {
    if (!t.over || !t.pixelBg || t.gradient) continue;
    const flat = effectiveBg(t.bgLayers ?? []), near = (c) => { const p = parseColor(c); return !!p && ['r', 'g', 'b'].every((k) => Math.abs(p[k] - flat[k]) <= 2); };
    if (![t.pixelBg, t.pixelDark, t.pixelLight].every(near)) continue;
    for (const k of ['over', 'pixelBg', 'pixelDark', 'pixelLight']) delete t[k];
    t.bgImage = false;
  }
  return textEls;
}
// One text as a state may change it: what it is, and everything about it that is drawn.
const asDrawn = (t) => JSON.stringify([t.desc, t.text, t.color, t.bgLayers, t.opacity, t.shadow, t.gradient, t.fontSize, t.fontWeight]);
// Turn one theme's captured text leaves into contrast findings (pure; the heart of the gate).
const GIVEN_FIX = 'What is put inside keeps its own colour when the component around it takes this option. Say which look to give it there, or let the component pass it on.';
export function contrastFindings(textEls, theme) {
  const out = [];
  for (const el of textEls) {
    // Symbols with no letter or digit in them are not words in a language (a row of dashes): nothing to read.
    if (el.text && !/[\p{L}\p{N}]/u.test(el.text)) continue;
    // Text on an image is measured against the median of the pixels behind it, when they could be read; else it is said
    // as not measured, never passed.
    if (el.bgImage && !el.pixelBg) { out.push({ kind: 'contrast', theme, desc: el.desc, text: el.text, cannotCompute: 'background-image' }); continue; }
    // A colour that cannot be read is said, never skipped as if it passed.
    const unread = unreadOf(el);
    if (unread) { out.push({ kind: 'contrast', theme, desc: el.desc, text: el.text, cannotCompute: `colour space not read (${unread.slice(0, 40)})` }); continue; }
    if (parseColor(el.color).a === 0) continue;
    const { fg, ratio, on, pixelSides, wide } = worstReading(el);
    // Text hidden from assistive technology and drawn in its background's own colour is not visible text at all.
    if (el.hidden && ratio < 1.01) continue;
    const threshold = aaThreshold(el.fontSize, el.fontWeight);
    if (ratio + 1e-9 < threshold) {
      // The colours read, the text's own and the background it fails on, for the system's tokens to name (contrast-swaps.mjs).
      const fgSaid = el.opacity != null && el.opacity < 1 ? cssColour(fg) : el.color;
      out.push({ kind: 'contrast', theme, desc: el.desc, text: el.text, ratio: Math.round(ratio * 100) / 100, threshold, fg: fgSaid, bg: cssColour(on), ...(wide ? { wide: true } : {}), ...(el.pixelBg ? { from: 'pixels', behind: el.pixelBg, worst: pixelSides.reduce((w, c) => (contrastRatio(fg, c) < contrastRatio(fg, w) ? c : w)), severity: 'warning' } : {}), ...(el.given ? { severity: 'advisory', fix: GIVEN_FIX } : {}) });
    }
  }
  return out;
}

// A focus ring's contrast with what surrounds it (WCAG 1.4.11): its clearest tone (a two-tone ring is built that way)
// against the background, or, around a photo or a pattern, against the worst stretch of the pixels there. Pure.
// → { ratio, from? } | null when it has no colour to measure
export function focusRingRatio(f) {
  const tones = (f.colors ?? [f.color]).map(parseColor).filter((c) => c && c.a > 0);
  if (!tones.length) return null;
  if (f.ringLight && f.ringDark) {
    const sides = [f.ringDark, f.ringLight].map(parseColor).filter(Boolean);
    return { ratio: Math.max(...tones.map((t) => Math.min(...sides.map((bg) => contrastRatio(t.a < 1 ? over(t, bg) : t, bg))))), from: 'pixels' };
  }
  const bg = effectiveBg(f.bgLayers);
  const rs = tones.map((t) => contrastRatio(t.a < 1 ? over(t, bg) : t, bg)), best = Math.max(...rs);
  return { ratio: best, fg: cssColour(tones[rs.indexOf(best)]), bg: cssColour(bg) };
}
// An icon's colour against what it sits on, in one theme: 3:1 at least (WCAG 1.4.11). Pure, like contrastFindings.
export function iconContrastFindings(iconEls, theme) {
  const out = [];
  for (const el of iconEls) {
    if (el.bgImage) continue;
    const fg = parseColor(el.color);
    if (!fg || fg.a === 0) continue;
    const bg = effectiveBg(el.bgLayers);
    const ratio = contrastRatio(fg.a < 1 ? over(fg, bg) : fg, bg);
    if (ratio + 1e-9 < 3) out.push({ kind: 'iconcontrast', theme, desc: el.desc, ratio: Math.round(ratio * 100) / 100, threshold: 3, fg: el.color, bg: cssColour(bg) });
  }
  return out;
}

// A name that comes only from the title attribute: the AX node's winning name source. → true | false
export function namedByTitleOnly(axNode) {
  const won = (axNode?.name?.sources ?? []).find((s) => !s.superseded && (s.value?.value || s.attributeValue?.value));
  return !!won && won.type === 'attribute' && won.attribute === 'title';
}

// ── Plain-language reporting (pure; exported for tests) ─────────────────────────
// How sure the check is of each kind of finding. A blocker is measured on the rendered page against a WCAG 2.1 A
// or AA criterion: the contrast, the name the accessibility tree gives, a key pressed and nothing happening. A warning
// is read from the code, the contract or a Figma note, or a pattern that usually fails (a placeholder as the only
// label, an action on pointerdown): it can be wrong. An advisory is beyond AA (a focus ring under 2px, what high
// contrast mode leaves invisible, motion the person asked to reduce) or only a person can judge it (text on an image,
// measured by eye). A kind not listed is a warning.
export const A11Y_BLOCKER = new Set(['contrast', 'hovercontrast', 'statecontrast', 'stateedge', 'iconcontrast', 'boundary', 'focuscontrast', 'name', 'focus', 'keyboard', 'tabtrap', 'target', 'zoom', 'reflow', 'spacing', 'obscured',
  'escape', 'modalescape', 'tapcontent', 'focusreturn', 'activate', 'arrows', 'textalt', 'captions', 'autoaudio', 'dupid', 'aria', 'invalidfield', 'emptylabel', 'labelname', 'context', 'hovercontent', 'onfocus', 'oninput', 'pause', 'flash', 'authpaste']);
export const A11Y_ADVISORY = new Set(['focusthin', 'motion', 'target44', 'cvdcontrast', 'cvdvariant', 'partnotyet', 'forcedfocus', 'forcedcontrast', 'forcedstate', 'forcedborder', 'zoomhidden', 'farmessage', 'longtext', 'reversed']);
export const severityOf = (kind) => (A11Y_BLOCKER.has(kind) ? 'blocker' : A11Y_ADVISORY.has(kind) ? 'advisory' : 'warning');
// A bucket's severity: an axe-core rule carries its own (from its impact), every other kind the one above.
export const bucketSeverity = (kind, list = []) => list[0]?.severity ?? severityOf(kind);
const SEVERITY_ORDER = { blocker: 0, warning: 1, advisory: 2 };
// The order the report lists the kinds in, within each severity; a kind not listed comes after these.
export const A11Y_ORDER = ['contrast', 'hovercontrast', 'statecontrast', 'iconcontrast', 'name', 'focus', 'focuscontrast', 'ariastate', 'keyboard', 'tooltipname', 'target', 'tabtrap', 'tabindex', 'pageorder', 'focushidden',
  'escape', 'modalescape', 'tapcontent', 'unannounced', 'focusreturn', 'heading', 'activate', 'arrows', 'obscured', 'zoom', 'motion', 'forcedfocus', 'focusthin', 'spacing', 'reflow', 'semantics', 'rolecontract', 'annotation', 'partrole', 'partnotyet',
  'behaviour', 'statefollows', 'forcedcontrast', 'forcedborder', 'forcedstate', 'zoomhidden', 'farmessage', 'longtext', 'reversed', 'target44', 'cvdcontrast', 'cvdvariant'];
// The kinds whose same element failing the same way in many places is one finding with a count.
export const A11Y_GROUPED = new Set(['contrast', 'hovercontrast', 'statecontrast', 'iconcontrast', 'cvdcontrast']);
const SEVERITY_WORD = { blocker: 'Blocker', warning: 'Warning', advisory: 'Advisory' };
// What a screen reader says for one accessibility node, the way VoiceOver and NVDA read it in browse mode: its role,
// its name, its value and its states ("checkbox, Remember me, not checked"). null for a node read as nothing (a plain
// element, an ignored one). → string | null
const SAID_ROLE = { image: 'image', img: 'image', textbox: 'edit text', searchbox: 'search text', combobox: 'combo box', listbox: 'list box', menuitem: 'menu item',
  menuitemcheckbox: 'menu item checkbox', menuitemradio: 'menu item radio', tablist: 'tab list', tabpanel: 'tab panel', radiogroup: 'radio group', spinbutton: 'stepper',
  progressbar: 'progress bar', columnheader: 'column header', rowheader: 'row header', alertdialog: 'alert dialog', listitem: 'list item', contentinfo: 'footer', banner: 'header' };
const SILENT_ROLE = /^(generic|none|presentation|StaticText|InlineTextBox|LineBreak|RootWebArea|WebArea|LabelText|paragraph|Section|ignored|Unknown)$/i;
export function spokenLine(n) {
  if (!n || n.ignored) return null;
  const role = String(n.role?.value ?? '');
  const prop = (k) => n.properties?.find((p) => p.name === k)?.value?.value;
  if (role === 'StaticText') { const t = String(n.name?.value ?? '').trim(); return t ? `"${t.slice(0, 80)}"` : null; }
  if (SILENT_ROLE.test(role) || (role === 'group' && !n.name?.value)) return null;
  const parts = [SAID_ROLE[role] ?? role];
  const name = String(n.name?.value ?? '').trim();
  if (name) parts.push(name.slice(0, 80));
  const value = String(n.value?.value ?? prop('valuetext') ?? '').trim();
  if (value && value !== name) parts.push(value.slice(0, 40));
  const level = prop('level'); if (role === 'heading' && level) parts.push(`level ${level}`);
  const checked = prop('checked'); if (checked != null && /checkbox|radio|switch|menuitem/.test(role)) parts.push(checked === 'mixed' ? 'partly checked' : checked === 'true' || checked === true ? (role === 'switch' ? 'on' : 'checked') : (role === 'switch' ? 'off' : 'not checked'));
  const pressed = prop('pressed'); if (pressed != null) parts.push(pressed === 'true' || pressed === true ? 'pressed' : pressed === 'mixed' ? 'partly pressed' : 'not pressed');
  const expanded = prop('expanded'); if (expanded != null) parts.push(expanded === true || expanded === 'true' ? 'expanded' : 'collapsed');
  if (prop('selected') === true && /tab|option|row|cell|treeitem/.test(role)) parts.push('selected');
  if (prop('required') === true) parts.push('required');
  if (prop('invalid') && prop('invalid') !== 'false') parts.push('invalid entry');
  if (prop('disabled') === true) parts.push('unavailable');
  return parts.join(', ');
}
// How long after each Tab of the walk the focus is read: longer than the short timers a page moves focus with.
// What holds the focus: where the page's queries reach into shadow roots (DEEP_QUERIES), the part inside a component
// that has it, never the component around it. Page code, put in each expression that asks.
const ACTIVE = `(() => { let a = document.activeElement; if (window.__dseDeepQueries) while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return a; })()`;
// Page code two sweeps share. DRAWN_IN: what an element is drawn in (the slot it is put in, else its parent, else the
// host of its shadow root). HOST_OFF: a part of a component that is itself disabled (its host carries the attribute),
// inactive as the component is. UNSEEN: kept for screen readers only (clipped to nothing, or a box of a pixel that hides
// what is over), so no one sees it.
const DRAWN_IN = `(n) => n.assignedSlot || n.parentElement || (n.getRootNode && n.getRootNode().host) || null`;
const HOST_OFF = `(el) => { const h = el.getRootNode && el.getRootNode().host; return !!h && h.hasAttribute('disabled') && h.getAttribute('disabled') !== 'false'; }`;
const UNSEEN = `(el) => { const up = ${DRAWN_IN}; for (let n = el; n; n = up(n)) { const s = getComputedStyle(n); if (/absolute|fixed/.test(s.position) && /^rect\\((?:[01](?:px)?,? ?){4}\\)$/.test(s.clip)) return true; if (/^inset\\((50|100)%/.test(s.clipPath)) return true; if (/hidden|clip/.test(s.overflowX)) { const r = n.getBoundingClientRect(); if (r.width <= 1 && r.height <= 1) return true; } } return false; }`;
// A focus ring that fails in several modes fails by a pair of its own in some of them: one finding a pair of tokens, with
// the modes that pair fails in and its lowest score, never one mode's colours said of them all. Changes the findings it
// is given (pairs, kept as they were read, goes) and returns the ones to add.
export function byPair(findings, namesOf) {
  const more = [];
  for (const f of findings) {
    if (!f.pairs) continue;
    const pairs = f.pairs.map((p) => ({ p, names: namesOf(f, p) })); delete f.pairs;
    // One colour often has several tokens: the pair that says the most of the modes is the one meant.
    const groups = [];
    for (let left = pairs; left.length;) {
      const count = new Map();
      for (const { names: [fg, bg] } of left) for (const a of fg) for (const b of bg) { const k = a + '|' + b, c = count.get(k) ?? { n: 0, rank: 0, a, b }; c.n++; c.rank += fg.indexOf(a) + bg.indexOf(b); count.set(k, c); }
      const best = [...count.values()].sort((x, y) => y.n - x.n || x.rank - y.rank)[0];
      if (!best) { groups.push({ of: left }); break; }
      const has = (x) => x.names[0].includes(best.a) && x.names[1].includes(best.b);
      groups.push({ of: left.filter(has), a: best.a, b: best.b }); left = left.filter((x) => !has(x));
    }
    groups.forEach(({ of, a, b }, i) => {
      const g = of.map((x) => x.p), { mode, ...worst } = g.reduce((x, y) => (y.ratio < x.ratio ? y : x));
      const rest = [...new Set(g.map((p) => p.mode))].filter((m) => m !== mode), perMode = {};
      for (const p of g) perMode[p.mode] = (perMode[p.mode] ?? 0) + 1;
      const most = Math.max(...Object.values(perMode));
      // The mode its colours were read in comes first: they are that mode's.
      const said = { ...worst, modes: [mode, ...rest], perMode, ...(f.places || most > 1 ? { places: most } : {}), ...(a ? { fgToken: a, bgToken: b } : {}) };
      if (i === 0) Object.assign(f, said); else more.push({ ...f, fgToken: undefined, bgToken: undefined, ...said });
    });
  }
  return more;
}
export const TAB_SETTLE_MS = 20;
// Where the focus is once the dialog has had its say: one that keeps the focus with a guard at each end puts it back from
// a timer, so a stop outside it is only believed when the focus stays there (half a second). Once it has settled outside,
// the next stops are read as they are (held: false): waiting for it at every one made a page take three times as long.
// left: where one walk already waited and the focus stayed, which is not waited for again. A browser's own dialog lets Tab
// out to the browser and back in at every round, and each round waited the half second: 30 s on a page of one button.
export async function settledInModal(evalv, ms = 500, left = new Set()) {
  let at = await evalv(FOCUS_IN_MODAL);
  if (left.has(at)) return at;
  for (let t = 0; at && at !== 'closed' && t < ms; t += TAB_SETTLE_MS) { await new Promise((r) => setTimeout(r, TAB_SETTLE_MS)); at = await evalv(FOCUS_IN_MODAL); }
  if (at && at !== 'closed' && ms) left.add(at);
  return at;
}
// Where a walk of Tab presses gets stuck, from the focus after each press ('index|tag#id.class', null on the page
// itself): on one control three presses running (on a page with more than that one stop), or going round a few controls (2 to 6) three times while the page has
// more stops than those. A round that passes the page itself (null) is the browser going back to the top: not a trap.
// parts: the elements the browser gives several stops of their own (a date's day, month, year and picker), by index: Tab
// moves inside one while the focus stays on it, so only one still held after more presses than it has stops is a trap.
// → { at } | { cycle: [desc], ids: [index] } | null
const PARTS_AT_MOST = 12;
export function tabTrap(seq = [], { stops = 0, parts = [] } = {}) {
  const distinct = new Set(seq.filter(Boolean)), many = new Set(parts.map(String));
  for (let i = 2; i < seq.length; i++) if (seq[i] && seq[i] === seq[i - 1] && seq[i] === seq[i - 2] && (distinct.size > 1 || stops > 1) && (!many.has(seq[i].split('|')[0]) || i >= PARTS_AT_MOST && seq.slice(i - PARTS_AT_MOST, i).every((x) => x === seq[i]))) return { at: seq[i].split('|').slice(1).join('|') };
  for (let p = 2; p <= 6; p++) {
    const tail = seq.slice(-3 * p);
    if (tail.length < 3 * p || tail.some((x) => !x)) continue;
    if (!tail.every((x, i) => i < p || x === tail[i - p])) continue;
    const round = tail.slice(0, p);
    if (new Set(round).size !== p || stops <= p) continue;
    return { cycle: round.map((x) => x.split('|').slice(1).join('|')), ids: round.map((x) => Number(x.split('|')[0])) };
  }
  return null;
}
// where Tab goes against where things are on a whole page. boxes: the focus after each press, in page coordinates
// ({ d, x, y, w, h, shown, fixed }), null on the page itself; one round is read, up to the first stop again. A stop
// above the one before it in the same column sends the reader back up the page (a stop in another column, or one in a
// bar that stays on screen, is not); a stop no one can see loses them. → [{ kind: 'pageorder'|'focushidden', desc }]
export function focusFlow(boxes = []) {
  const out = [], seen = new Set();
  const first = boxes.findIndex(Boolean);
  for (let i = first + 1; i >= 1 && i < boxes.length; i++) {
    const a = boxes[i - 1], b = boxes[i];
    if (b && b.d === boxes[first].d) break;
    if (b && !b.shown && !seen.has(`h|${b.d}`)) { seen.add(`h|${b.d}`); out.push({ kind: 'focushidden', desc: b.d }); }
    if (!a || !b || !a.shown || !b.shown || a.fixed || b.fixed) continue;
    const column = b.x < a.x + a.w && a.x < b.x + b.w;
    if (column && b.y + b.h <= a.y - 4 && !seen.has(`o|${a.d}|${b.d}`)) { seen.add(`o|${a.d}|${b.d}`); out.push({ kind: 'pageorder', desc: `Tab goes from ${a.d} back up to ${b.d}, above it` }); }
  }
  if (first >= 0 && !boxes[first].shown) out.unshift({ kind: 'focushidden', desc: boxes[first].d });
  return out;
}
// where the focus went on each Tab inside an open modal dialog (null while it stays inside, 'page' on the page
// itself, else the element it reached). The first press that reaches an element outside is the escape; a modal keeps the
// focus inside it, round and round (a round inside one is not a trap, see tabTrap). → the element reached, or null
export function modalEscape(walk = []) { return walk.find((w) => w && w !== 'page' && w !== 'closed') ?? null; }
// The open modal dialog that lies over the page (a dialog shown with showModal, or one that says aria-modal and is
// fixed over the page, itself or its overlay), as an expression for the page; undefined when none is open: a panel
// kept in the page while it is closed (visibility: hidden, off to the side) is not open. A modal drawn
// in the flow of a page (a control center's preview of one) covers nothing, so Tab leaving it is not judged.
// One that never says it is modal is one all the same when it, or a layer of its own, painted or not, covers the whole window: the page
// behind it cannot be used with a pointer, so the keyboard must not be left there either.
const IS_MODAL = `((d) => { const r = d.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(d).visibility !== 'visible') return false; try { if (d.matches(':modal')) return true; } catch (e) {} const says = d.getAttribute('aria-modal') === 'true'; for (let e = d; e && e !== document.body; e = e.parentElement || e.getRootNode().host) { const s = getComputedStyle(e); if (s.position !== 'fixed') continue; if (says) return true; const b = e.getBoundingClientRect(); if (b.width >= innerWidth * .95 && b.height >= innerHeight * .95 && s.pointerEvents !== 'none') return true; } return false; })`;
// The one on top, where several are open at once (a page of examples draws every open one): the others are out of reach under it.
export const OPEN_MODAL = `((all) => all.length < 2 ? all[0] : all.find((d) => { const r = d.getBoundingClientRect(); let e = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2))); for (let x = e; x && x.shadowRoot;) { x = x.shadowRoot.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!x || x === e) break; e = x; } return !!e && (d === e || d.contains(e)); }) || all[0])([...document.querySelectorAll('dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true]')].filter(${IS_MODAL}))`;
// Each dialog drawn over the page, one at a time: the focus put in it, and whether it is still shown after Escape.
const ESCAPE_ON = (i, what) => `(() => { const d = document.querySelector('[data-dse-esc="${i}"]'); if (!d) return ${what === 'shown' ? 'false' : 'null'};
  const s = getComputedStyle(d), r = d.getBoundingClientRect(), shown = s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity !== 0 && r.width > 0 && r.height > 0 && (d.tagName !== 'DIALOG' || d.open || d.getAttribute('role') !== null);
  ${what === 'shown' ? 'return shown;' : `if (!shown) return null; const f = [...d.querySelectorAll('button,a[href],input,select,textarea,[tabindex]')].find((x) => !x.disabled && x.getClientRects().length); (f || d).focus?.(); const a = ${ACTIVE}; return !!a && (a === d || d.contains(a));`} })()`;
// A dialog an example opens with showModal() puts every other example on the page out of reach: no focus, no Tab stop, no
// name in the accessibility tree, nothing under the pointer. Between the checks that are about it, it is shown as a plain
// open dialog (aside) and made modal again for them (back). Its close event, which its component would take for a
// person closing it, is kept from it.
export const MODALS = (how) => `(async () => {
  const quiet = (d) => new Promise((done) => { const stop = (e) => { if (e.target !== d) return; e.stopImmediatePropagation(); d.removeEventListener('close', stop, true); done(); }; d.addEventListener('close', stop, true); setTimeout(() => { d.removeEventListener('close', stop, true); done(); }, 300); d.close(); });
  let n = 0; const on = window.__dseDeepOn; window.__dseDeepOn = true;
  try {
    for (const d of [...document.querySelectorAll('${how === 'aside' ? 'dialog[open]' : 'dialog[open][data-dse-modal]'}')]) {
      if (${how === 'aside' ? "!d.matches(':modal') || !d.closest('[data-dse-case]')" : 'false'}) continue;
      const shut = quiet(d); ${how === 'aside' ? "d.setAttribute('data-dse-modal', ''); d.show();" : "d.removeAttribute('data-dse-modal'); d.showModal();"} await shut; n++;
    }
    ${how === 'aside' ? "document.activeElement?.blur?.();" : ''}
  } finally { window.__dseDeepOn = on; }
  return n;
})()`;
// On the engine's own page of examples: each dialog a yes/no property opens is closed and opened again with the focus on
// a control outside it, and one that never takes the focus is said. Only a custom element's: its property is set from the page.
export const OPENS_WITHOUT_FOCUS = `(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), out = [], modal = ${IS_MODAL}, seen = new Set();
  const dialogIn = (box) => [...box.querySelectorAll('dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true]')].find(modal);
  for (const box of document.querySelectorAll('[data-dse-component] [data-dse-case]')) {
    const name = box.closest('[data-dse-component]').getAttribute('data-dse-component'), named = /^([\\w$]+)=true$/.exec(box.getAttribute('data-dse-case') || '')?.[1];
    const el = box.firstElementChild;
    if (seen.has(name) || !el || !el.localName.includes('-') || !dialogIn(box)) continue;
    // The property its example names, else the one that says it is open where every example is drawn open.
    const prop = [named, 'isOpen', 'open', 'isActive', 'active', 'opened', 'isVisible', 'visible', 'shown', 'show'].find((k) => k && el[k] === true);
    if (!prop) continue;
    const from = document.createElement('button'); from.textContent = 'Open'; document.body.append(from);
    try {
      const attr = el.constructor.elementProperties?.get(prop)?.attribute, name1 = typeof attr === 'string' ? attr : prop.toLowerCase(), had = el.hasAttribute(name1);
      if (had) el.removeAttribute(name1);
      el[prop] = false; await wait(400);
      if (dialogIn(box)) continue;
      seen.add(name); from.focus(); el[prop] = true;
      let took = false, d = null;
      for (let i = 0; i < 12 && !took; i++) { await wait(75); d = dialogIn(box) || d; const a = ${ACTIVE}; took = !!d && !!a && a !== from && (d === a || d.contains(a)); }
      if (d && !took) out.push(d.tagName.toLowerCase() + (typeof d.className === 'string' && d.className.trim() ? '.' + d.className.trim().split(/\\s+/)[0] : '') + ' in ' + el.localName + ': opens (' + prop + ') and the focus stays on the page behind it');
    } finally { from.remove(); if (el[prop] !== true) el[prop] = true; }
  }
  return { out, tried: seen.size };
})()`;
export const FOCUS_IN_MODAL = `(() => { const d = ${OPEN_MODAL}; const a = ${ACTIVE}; if (!d) return 'closed'; if (!a || a === document.body || a === document.documentElement) return 'page'; if (d.contains(a)) return null; const t = (a.textContent || a.getAttribute('aria-label') || '').trim().replace(/\\s+/g, ' ').slice(0, 30); return a.tagName.toLowerCase() + (a.id ? '#' + a.id : '') + (typeof a.className === 'string' && a.className.trim() ? '.' + a.className.trim().split(/\\s+/)[0] : '') + (t ? ' "' + t + '"' : ''); })()`;
// what a tip trigger shows, tried with a pointer that hovers and then with a tap. The triggers are the elements made
// to show a tip (data-tip, data-tooltip, or a description that is a tooltip) that are not links or fields, and buttons
// only when they exist for the tip (named or classed tip, info, help or hint): a tap on any other control does its own
// work. Never one whose words delete, send or save. 'list' tags them (data-dse-tap) and says where each is; 'pops' lists
// what is showing over the page (positioned, or a tooltip, dialog, menu or list box), each tagged once.
export function tapProbeExpression(roots, what) {
  return `(() => {
    const vis = (e) => { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const desc = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\\s+/)[0] : '');
    if (${JSON.stringify(what)} === 'pops') {
      window.__dsePopN = window.__dsePopN || 0;
      return [...document.querySelectorAll('body *')].filter((e) => vis(e) && (/^(fixed|absolute)$/.test(getComputedStyle(e).position) || /^(tooltip|dialog|menu|listbox)$/.test(e.getAttribute('role') || ''))).map((e) => { if (!e.dataset.dsePop) e.dataset.dsePop = String(++window.__dsePopN); return { id: e.dataset.dsePop, desc: desc(e), tip: (e.textContent || '').trim().slice(0, 40) }; });
    }
    const RISKY = /\\b(delete|remove|log ?out|sign ?out|submit|save|send|pay|buy|purchase|reset|clear|discard|apagar|eliminar|remover|sair|enviar|guardar)\\b/i;
    const roots = ${JSON.stringify(roots ?? null)};
    const scope = roots ? roots.flatMap((r) => { try { return [...document.querySelectorAll(r)]; } catch (e) { return []; } }) : [document.body];
    const seen = new Set(), out = [];
    for (const root of scope) for (const el of [root, ...root.querySelectorAll('[data-tip],[data-tooltip],[aria-describedby]')]) {
      if (seen.has(el) || !el.matches || !el.matches('[data-tip],[data-tooltip],[aria-describedby]') || !vis(el)) continue;
      seen.add(el);
      const tipDesc = el.hasAttribute('data-tip') || el.hasAttribute('data-tooltip') || (el.getAttribute('aria-describedby') || '').split(/\\s+/).some((id) => { const d = id && document.getElementById(id); return d && d.getAttribute('role') === 'tooltip'; });
      if (!tipDesc) continue;
      const words = [el.getAttribute('aria-label') || '', el.textContent || '', el.dataset.tip || '', el.getAttribute('data-tooltip') || ''].join(' ');
      if (RISKY.test(words)) continue;
      if (el.matches('a[href],input,select,textarea,[contenteditable]')) continue;
      if (el.matches('button,[role=button]') && !/tip|info|help|hint/i.test((typeof el.className === 'string' ? el.className : '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('title') || ''))) continue;
      el.dataset.dseTap = String(out.length);
      out.push({ i: out.length, desc: desc(el) });
      if (out.length >= 8) break;
    }
    return out;
  })()`;
}
// a state shown only by colours that high-contrast mode replaces. Each element that says it is selected, checked,
// pressed or current (its ARIA state, or a state word in its class) is put beside a sibling of the same kind at rest, and
// what the two draw under forced colours is compared: their colours as the mode leaves them, borders, outline, text weight
// and decoration, opacity, and every part each shows (a check mark, an icon). Alike → the state is lost in that mode. A
// native checkbox or radio is drawn by the system, which keeps its state. → ['desc (state)']
export function forcedStateExpression(roots) {
  return `(() => {
    const vis = (e) => { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const WORD = /(^|[-_\\s])(selected|checked|pressed|current)([-_\\s]|$)/i;
    // An error a class says (field--error) is a state only on a field: on a badge it is a colour variant.
    const ERR = /(^|[-_\\s])(invalid|error)([-_\\s]|$)/i;
    const cls = (e) => (typeof e.className === 'string' ? e.className : '');
    const stateOf = (e) => { if (e.getAttribute('aria-invalid') === 'true' || (e.matches('input,select,textarea') && ERR.test(cls(e)))) return 'invalid'; for (const a of ['aria-selected', 'aria-checked', 'aria-pressed']) { const v = e.getAttribute(a); if (v === 'true' || v === 'mixed') return a.slice(5); } const c = e.getAttribute('aria-current'); if (c && c !== 'false') return 'current'; const m = WORD.exec(cls(e)); return m ? m[2].toLowerCase() : null; };
    const base = (e) => cls(e).split(/\\s+/).filter((k) => k && !WORD.test(k) && !(e.matches('input,select,textarea') && ERR.test(k)))[0] || '';
    const look = (e) => { const s = getComputedStyle(e); const side = (x) => s['border' + x + 'Style'] !== 'none' && parseFloat(s['border' + x + 'Width']) > 0 ? s['border' + x + 'Width'] + s['border' + x + 'Style'] + s['border' + x + 'Color'] : ''; return [s.color, s.backgroundColor, ['Top', 'Right', 'Bottom', 'Left'].map(side).join('|'), s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 ? s.outlineWidth + s.outlineStyle + s.outlineColor : '', s.fontWeight, s.textDecorationLine, s.opacity, s.backgroundImage === 'none' ? '' : 'image'].join(';'); };
    const sig = (e) => [look(e)].concat([...e.querySelectorAll('*')].filter(vis).map((k) => k.tagName + ':' + look(k))).join('#');
    const desc = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (cls(e).trim() ? '.' + cls(e).trim().split(/\\s+/)[0] : '') + ((e.textContent || '').trim() ? ' "' + e.textContent.trim().replace(/\\s+/g, ' ').slice(0, 24) + '"' : '');
    const roots = ${JSON.stringify(roots ?? null)};
    // The component each part stands in, the innermost, so a finding says whose it is.
    const whose = new Map();
    const scope = roots ? roots.flatMap((r) => { try { return [...document.querySelectorAll(r)].map((e) => (whose.set(e, r), e)); } catch (e) { return []; } }) : [document.body];
    const ownerOf = (e) => { for (let n = e; n; n = n.parentElement || (n.getRootNode() && n.getRootNode().host)) if (whose.has(n)) return ' in ' + whose.get(n); return ''; };
    const out = [], seen = new Set(), byTag = {};
    for (const root of scope) for (const el of [root, ...root.querySelectorAll('*')]) {
      if (seen.has(el)) continue; seen.add(el);
      const st = stateOf(el);
      if (!st || !vis(el) || el.matches('input[type=checkbox],input[type=radio],option') || !el.parentElement) continue;
      // An error that a message says in words is not said by colour alone, whatever the mode does to its look.
      if (st === 'invalid' && (el.getAttribute('aria-errormessage') || el.getAttribute('aria-describedby') || '').split(/\\s+/).some((i) => { const m = i && (el.getRootNode().getElementById ? el.getRootNode() : document).getElementById(i); return m && vis(m) && (m.textContent || '').trim(); })) continue;
      // Its neighbours first, and for a field anywhere on the page (fields sit in wrappers of their own).
      const like = (k) => k !== el && k.tagName === el.tagName && base(k) === base(el) && !stateOf(k) && vis(k);
      const rest = [...el.parentElement.children].find(like) || (st === 'invalid' ? (byTag[el.tagName] ??= [...document.querySelectorAll(el.tagName)]).find(like) : null);
      if (rest && sig(rest) === sig(el)) out.push(desc(el) + ' (' + st + ')' + ownerOf(el));
      if (out.length >= 20) break;
    }
    return [...new Set(out)];
  })()`;
}
// what a screen reader says when something changes. A recorder put in the page before an action (a press that opens
// a component, a trigger that opens a dialog or a menu) and read after it: the words each live region (role=status,
// role=alert, aria-live, output) took that it did not have, said politely or at once; where the focus went (a screen
// reader reads what takes it); and each message that appeared (a toast, an alert, an error) that neither was said nor took
// the focus. A live region put in the page already holding its words is not said by most screen readers (only role=alert
// is): it counts as unheard. window.__dseAnnounce.start() / .stop() → { said: [{ how, text }], focus, unheard: [{ desc, text }] }
export const ANNOUNCE_JS = `(() => {
  if (window.__dseAnnounce) return true;
  const LIVE = '[role=status],[role=alert],[role=log],[aria-live]:not([aria-live=off]),output';
  const STATUSY = /toast|snack|notif|alert|banner|status|message|feedback|error|invalid/i;
  const vis = (e) => { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const cls = (e) => (typeof e.className === 'string' ? e.className : '');
  const text = (e) => (e.innerText || e.textContent || '').trim().replace(/\\s+/g, ' ');
  const desc = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (cls(e).trim() ? '.' + cls(e).trim().split(/\\s+/)[0] : '');
  const how = (e) => (e.getAttribute('role') === 'alert' || e.getAttribute('aria-live') === 'assertive' ? 'at once' : 'politely');
  const statusy = (e) => STATUSY.test(cls(e) + ' ' + (e.id || '') + ' ' + (e.getAttribute('role') || ''));
  let rec = null;
  window.__dseAnnounce = {
    start() {
      const regions = new Map([...document.querySelectorAll(LIVE)].map((e) => [e, vis(e) ? text(e) : '']));
      rec = { regions, shown: new Set([...document.querySelectorAll('body *')].filter((e) => vis(e) && statusy(e))), focus: ${ACTIVE}, pressed: null };
      // The control pressed keeps the focus a press gives it: that is no move.
      rec.onPress = (e) => { if (rec) rec.pressed = e.target; };
      document.addEventListener('pointerdown', rec.onPress, true); document.addEventListener('click', rec.onPress, true);
      return true;
    },
    stop() {
      if (!rec) return null;
      const said = [], unheard = [];
      for (const r of document.querySelectorAll(LIVE)) {
        if (!vis(r) || (r.parentElement && r.parentElement.closest(LIVE))) continue;
        const now = text(r), known = rec.regions.has(r), was = rec.regions.get(r) || '';
        if (!now || now === was) continue;
        if (known || r.getAttribute('role') === 'alert') said.push({ how: how(r), text: now.slice(0, 120) });
        else unheard.push({ desc: desc(r), text: now.slice(0, 80), why: 'put in the page already holding its words' });
      }
      document.removeEventListener('pointerdown', rec.onPress, true); document.removeEventListener('click', rec.onPress, true);
      const a = ${ACTIVE}, pressedIt = a && rec.pressed && (a === rec.pressed || a.contains(rec.pressed));
      const name = (e) => (e.getAttribute('aria-label') || (e.getAttribute('aria-labelledby') && (document.getElementById(e.getAttribute('aria-labelledby')) || {}).textContent) || text(e)).toString().trim().slice(0, 40);
      const focus = a && a !== rec.focus && a !== document.body && !pressedIt ? (a.getAttribute('role') || a.tagName.toLowerCase()) + (name(a) ? ' "' + name(a) + '"' : '') : null;
      const fresh = [...document.querySelectorAll('body *')].filter((e) => vis(e) && !rec.shown.has(e) && statusy(e) && text(e));
      for (const e of fresh.filter((e) => !fresh.some((o) => o !== e && o.contains(e)))) {
        if (e.matches(LIVE) || e.closest(LIVE) || e.querySelector(LIVE) || (a && e.contains(a))) continue;
        unheard.push({ desc: desc(e), text: text(e).slice(0, 80), why: 'in no live region, and the focus does not go to it' });
      }
      rec = null;
      return { said, focus, unheard };
    }
  };
  return true;
})()`;
// One change in words: what a screen reader says, and where the focus goes. → 'says "Saved" politely; the focus goes to dialog "Export"'
export function changeLine({ said = [], focus = null } = {}) {
  const parts = said.map((x) => `says "${x.text}" ${x.how}`);
  if (focus) parts.push(`the focus goes to ${focus}`);
  return parts.length ? parts.join('; ') : 'says nothing, and the focus stays where it was';
}
// What has the focus, where it is on the page and whether anyone can see it (for focusFlow).
export const FOCUS_BOX = `(() => {
  const e = ${ACTIVE};
  if (!e || e === document.body || e === document.documentElement) return null;
  const r = e.getBoundingClientRect();
  let fixed = false, seen = true;
  for (let x = e; x && x !== document.documentElement; x = x.parentElement) { const s = getComputedStyle(x); if (s.position === 'fixed' || s.position === 'sticky') fixed = true; if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) seen = false; }
  const shown = seen && r.width * r.height > 1 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  const words = (e.getAttribute('aria-label') || e.textContent || e.getAttribute('title') || e.value || '').trim().replace(/\\s+/g, ' ').slice(0, 30);
  const d = (e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\\s+/).slice(0, 2).join('.') : '') + (words ? ' "' + words + '"' : '')).slice(0, 90);
  return { d, x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height), shown, fixed };
})()`;
// The words for a bucket: the engine's own guide, or an axe-core rule in its own words (what it checks, what failed).
export function guideFor(kind, list = []) {
  if (A11Y_GUIDE[kind]) return A11Y_GUIDE[kind];
  const f = list[0] ?? {};
  return { title: () => `${f.help ?? kind}${f.rule ? ` (axe-core ${f.rule}${f.wcag ? `, WCAG ${f.wcag}` : ''})` : ''}`, why: f.why ?? '', fix: f.fix ?? '' };
}
// The accessibility result in the run's summary, the one the chat relays: the verdict, then each kind of problem with
// how many and the components it is in, blockers first. `result` is the check's --json result.
export function a11ySummaryLines(result, { max = 6 } = {}) {
  if (!result?.verdict) return [];
  const groups = new Map();
  for (const i of result.issues ?? []) {
    const g = groups.get(i.issue) ?? { kind: i.issue, severity: i.severity ?? severityOf(i.issue), n: 0, components: new Set(), rec: i };
    g.n++;
    if (i.component) g.components.add(i.component);
    groups.set(i.issue, g);
  }
  const rows = [...groups.values()].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || b.n - a.n);
  const lines = [`**Accessibility.** ${result.verdict.line}.${result.readFrom ? ` ${readLine(result.readFrom) ?? ''}`.trimEnd() : ''}`];
  // Said with the score, before what was found: a smaller count that comes from reading less is not good news.
  for (const l of [...(result.readFrom?.stopped ? [`The run stopped halfway: ${result.readFrom.stopped}.`] : []), ...lessLines(result.since)]) lines.push(`- ${l}`);
  for (const g of rows.slice(0, max)) {
    const where = [...g.components];
    lines.push(`- ${SEVERITY_WORD[g.severity]}: ${guideFor(g.kind, [g.rec]).title(g.n)}${where.length ? ` (${where.slice(0, 4).join(', ')}${where.length > 4 ? ` and ${where.length - 4} more` : ''})` : ''}`);
  }
  if (rows.length > max) lines.push(`- and ${rows.length - max} more kind${rows.length - max === 1 ? '' : 's'} of problem, each with its fix in the report above`);
  if (result.notRead?.length) lines.push(`- Not all of it checked: ${result.notRead.slice(0, 2).join('; ')}${result.notRead.length > 2 ? `; and ${result.notRead.length - 2} more` : ''}`);
  if (result.leftOut?.length) lines.push(`- Left out of this run: ${result.leftOut.join('; ')}`);
  return lines;
}
// The one line a run ends with: how many of each, against what. `buckets` [[kind, findings]], `cannot` the texts that
// could not be measured (each an advisory), `partial` when part of the page was not checked.
export const A11Y_TARGET = 'WCAG 2.2 AA';
export function a11yVerdict(buckets, { cannot = 0, partial = false, target = A11Y_TARGET } = {}) {
  const n = { blocker: 0, warning: 0, advisory: cannot };
  for (const [kind, list] of buckets) n[bucketSeverity(kind, list)] += list.length;
  const word = (k, one, many) => `${n[k]} ${n[k] === 1 ? one : many}`;
  const line = [word('blocker', 'blocker', 'blockers'), word('warning', 'warning', 'warnings'), word('advisory', 'advisory', 'advisories'), target].join(' · ') + (partial ? ' · not all of it checked' : '');
  return { blockers: n.blocker, warnings: n.warning, advisories: n.advisory, target, partial, line };
}
const A11Y_ROLE_WORD = { button: 'A button', link: 'A link', textbox: 'An input field', searchbox: 'A search field', checkbox: 'A checkbox', radio: 'A radio button', switch: 'A switch', combobox: 'A dropdown', tab: 'A tab', slider: 'A slider' };
// One readable line locating a single finding.
export function a11yItemLine(kind, f) {
  if (kind === 'contrast') {
    const what = f.text ? `the text "${f.text}"` : (f.desc || 'text');
    return `${what} — its readability score is ${f.ratio} out of 21, needs at least ${f.threshold} (${f.theme} theme)${f.from === 'pixels' ? ', read from the pixels of the image behind it, at its worst stretch' : ''}${f.wide ? ', and one of its colours is outside sRGB, so screens differ in what they show' : ''}${f.places > 1 ? `, in ${f.places} places` : ''}`;
  }
  if (kind === 'focuscontrast') return `${f.desc} — its focus outline scores ${f.ratio} out of 21, needs at least ${f.threshold}${f.from === 'pixels' ? ', against the pixels of the image around it, at their worst stretch' : ''}`;
  if (kind === 'iconcontrast') return `${f.desc} — the icon scores ${f.ratio} out of 21 against its background, needs at least ${f.threshold} (${f.theme} theme)${f.places > 1 ? `, in ${f.places} places` : ''}`;
  if (kind === 'hovercontrast') { const what = f.text ? `the text "${f.text}"` : (f.desc || 'text'); return `${what} on hover — its readability score is ${f.ratio} out of 21, needs at least ${f.threshold}${f.theme ? ` (${f.theme} theme)` : ''}`; }
  if (kind === 'cvdcontrast') { const what = f.text ? `the text "${f.text}"` : (f.desc || 'text'); return `${what} — ${f.ratio} out of 21 for ${CVD[f.vision]?.says ?? f.vision}, needs ${f.threshold} (${f.theme} theme)${f.places > 1 ? `, in ${f.places} places` : ''}`; }
  if (kind === 'forcedcontrast') return `${f.what === 'text' && f.text ? `the text "${f.text}"` : f.desc} — ${f.ratio} out of 21 in high-contrast mode, needs ${f.threshold}`;
  if (kind === 'statecontrast') { const what = f.text ? `the text "${f.text}"` : (f.desc || 'text'); return `${what} when ${f.state ?? 'focused'} — its readability score is ${f.ratio} out of 21, needs at least ${f.threshold}${f.theme ? ` (${f.theme} theme)` : ''}`; }
  if (kind === 'name') return `${A11Y_ROLE_WORD[f.role] || `A ${f.role || 'control'}`} with no label`;
  if (kind === 'target') return `${f.desc} — ${f.size} with another control within 24 pixels${f.modes && f.modes.length ? ` (${f.modes.join(', ')})` : ''}`;
  if (kind === 'target44') return `${f.desc} — ${f.size}${f.places > 1 ? `, in ${f.places} places` : ''}${f.modes && f.modes.length ? ` (${f.modes.join(', ')})` : ''}`;
  if (kind === 'semantics') return `${f.desc} — announced as "${f.got}", the contract says "${f.want}"`;
  const where = f.modes && f.modes.length > 1 ? ` (${f.modes.join(', ')})` : '';
  return f.desc + where + (f.places > 1 ? `, in ${f.places} places` : '');   // focus / ariastate / keyboard / motion … — the CSS selector locates the element
}
// The same element failing the same way in many places (a component shown once per prop value on
// the controlCenter) is one finding, with the number of places and a few of its texts.
// An id a component makes up each time it is drawn (acme-xX9zyLUP40TBW-M6RZuP): said without it, or the same element is
// another one in every example and in every run, and nothing said of it once holds the next time.
export const steadyDesc = (desc) => String(desc ?? '').replace(/#([\w-]{12,})/g, (all, id) => (/[a-z]/.test(id) && /[A-Z]/.test(id) && (/\d[A-Za-z]/.test(id) || caseTurns(id) > 0.42 || scattered(id) || heldAtRandom(id)) ? '' : all));
// How often a name turns from one case to another: words written together (mainNavToggle) turn once a word, letters
// drawn at random (qCavSA-lkFlLoZW) at almost every other one.
const caseTurns = (id) => { const xs = [...id].map((c) => (/[a-z]/.test(c) ? 'l' : /[A-Z]/.test(c) ? 'u' : 'o')); return xs.filter((x, i) => i && x !== xs[i - 1]).length / (xs.length - 1); };
// And 21 letters drawn at random (the length id libraries give) hold many capitals, in several places.
const scattered = (id) => id.length === 21 && (id.match(/[A-Z]/g) ?? []).length / id.length > 0.22 && (id.match(/[A-Z]+/g) ?? []).length > 1;
// The same letters with words of the component's own around them (acme-LOOjrqvkIVZtjNEsoQcwa-custom).
const heldAtRandom = (id) => [...id.matchAll(/(?:^|-)(?=([\w-]{21})(?:-|$))/g)].some((m) => scattered(m[1]));
export function groupSame(list) {
  const by = new Map();
  for (const f of list) {
    // Over a picture the number differs a little with each example's place on it: one finding, said at its worst.
    const seen = f.from === 'pixels', k = [f.desc, f.theme, seen ? `pixels ${f.fg}` : f.ratio, f.threshold, f.state, f.vision, f.severity === 'advisory' ? 'advice' : ''].join('|');   // advice never stands for a fault that looks the same
    const g = by.get(k);
    if (!g) { by.set(k, { ...f, places: 1, texts: f.text ? [f.text] : [] }); continue; }
    if (seen && f.ratio < g.ratio) Object.assign(g, { ratio: f.ratio, bg: f.bg, behind: f.behind, worst: f.worst });
    g.places++;
    if (f.text && g.texts.length < 3 && !g.texts.includes(f.text)) g.texts.push(f.text);
  }
  return [...by.values()].map((g) => (g.places > 1 ? { ...g, text: g.texts.map((t) => `"${t}"`).join(', ').replace(/^"|"$/g, '') } : g));
}
// A control under a comfortable size is one finding whatever the sizes its options and the modes give it: the smallest is
// the one said, with how many of it there are.
export function smallestOf(list = []) {
  const by = new Map(), area = (s) => String(s).split('×').reduce((a, b) => a * Number(b), 1);
  for (const x of list) {
    const had = by.get(x.desc);
    if (!had) { by.set(x.desc, { ...x }); continue; }
    had.places = (had.places ?? 1) + (x.places ?? 1);
    if (area(x.size) < area(had.size)) had.size = x.size;
  }
  return [...by.values()];
}
// Structured record for --json (machines / an agent that fixes the code): exact locator +
// numbers + the fix. Same facts as the plain lines, but parseable.
export function a11yFindingRecord(kind, f, { figma = true } = {}) {
  const rec = { issue: kind, severity: f.severity ?? severityOf(kind), selector: f.desc ?? null, fix: f.fix ?? A11Y_GUIDE[kind]?.fix ?? null };
  if (f.product) rec.product = f.product;   // found on a product's own page
  if (f.wcag ?? WCAG21_KIND[kind]) rec.wcag = f.wcag ?? WCAG21_KIND[kind];
  // What is looked at beyond WCAG 2.2 at A and AA (forced colours, reduced motion) carries the row it belongs to and
  // no criterion at all: nothing reading this record should be able to say an AA criterion failed for it.
  if (BEYOND_KIND[kind]) rec.beyond = BEYOND_KIND[kind];
  // Where it is fixed, and in how many steps (wcag21.mjs): a colour pair is picked in Figma and then used in the code, so
  // one finding can owe a task in each. The control center and any agent reading a11y.json read it from here.
  const tasks = tasksFor(kind, rec.fix, { figma });
  if (tasks.length) rec.tasks = tasks;
  if (f.rule) { rec.rule = f.rule; rec.help = f.help; rec.url = f.url; rec.elements = f.elements; }
  if (f.by) rec.by = f.by;   // a finding only a second rule engine raised says which (a11y-ibm.mjs)
  if (f.state) rec.state = f.state;
  if (f.vision) rec.vision = f.vision;
  if (kind === 'contrast' || kind === 'hovercontrast' || kind === 'statecontrast' || kind === 'cvdcontrast') { rec.theme = f.theme ?? null; rec.text = f.text ?? null; rec.contrast = f.ratio ?? null; rec.needs = f.threshold ?? null; if (f.wide) rec.wide = true; if (f.from) { rec.from = f.from; rec.behind = f.behind; rec.worst = f.worst ? `rgb(${f.worst.r}, ${f.worst.g}, ${f.worst.b})` : null; } }
  if (kind === 'focuscontrast') { rec.contrast = f.ratio ?? null; rec.needs = f.threshold ?? null; if (f.from) rec.from = f.from; }
  if (kind === 'iconcontrast') { rec.theme = f.theme ?? null; rec.contrast = f.ratio ?? null; rec.needs = f.threshold ?? null; }
  // The pair it fails on: the colours read, and the system's tokens that hold them when the run could name them
  // (contrast-swaps.mjs), or the value alone.
  if (/contrast$/.test(kind) && kind !== 'forcedcontrast' && f.fg) { rec.fg = f.fg; rec.bg = f.bg ?? null; if (f.fgToken) rec.fgToken = f.fgToken; if (f.bgToken) rec.bgToken = f.bgToken; }
  if (kind === 'name') rec.role = f.role ?? null;
  if (kind === 'target' || kind === 'target44') rec.size = f.size ?? null;
  if (kind === 'semantics') { rec.rendered = f.got ?? null; rec.contract = f.want ?? null; }
  if (f.modes) rec.modes = f.modes;
  if (f.conditions) { rec.fault = f.fault; rec.conditions = f.conditions; if (f.variants) rec.variants = f.variants; }   // what its words were when it broke (longer-text.mjs)
  if (f.places > 1) rec.places = f.places;
  return rec;
}
// Collapse axe-core's per-node violations into one row per rule (highest count first).
export function summarizeAxe(violations) {
  const byId = {};
  for (const v of violations || []) {
    const e = (byId[v.id] ??= { id: v.id, help: v.help, impact: v.impact, helpUrl: v.helpUrl, count: 0, targets: [] });
    e.count += v.count || 0;
    for (const t of v.targets || []) if (e.targets.length < 8 && !e.targets.includes(t)) e.targets.push(t);
  }
  return Object.values(byId).sort((a, b) => b.count - a.count);
}

// ── Auto-discovery: start the project's dev server and enumerate render pages ────
// The most-automated path when nothing is configured and there is no static build. Reads
// package.json for a dev/serve/storybook script, starts it, reads the URL it prints, then
// enumerates targets: Storybook stories → else static router routes → else the base page.
// Fully agnostic (no DS shape assumed) and opt-out via ds-config.json → a11y.discover:false.
// Any failure returns null/nothing — the caller then asks or skips, never a crash.
// What a script runs, not what it is called. A real system was found whose `storybook` script is the bare CLI (it
// prints its usage and exits) while the one that serves is `start:storybook` - so a name that exists is no promise
// that running it starts anything, and picking by name alone left that project with no page to check.
export const servesPages = (command = '') => /\b(storybook\s+dev|start-storybook|vite(\s|$)|next\s+dev|nuxt\s+dev|ng\s+serve|webpack\s+serve|http-server|serve\b|astro\s+dev|remix\s+dev)/.test(String(command));
export function serveScript(scripts = {}) {
  const serving = Object.keys(scripts).filter((n) => servesPages(scripts[n]));
  // A Storybook first, wherever its script sits in the file: its pages are the components themselves, one state
  // each, which is what a design system is checked on. Then any script that serves. Then, for a command this does
  // not know, the old reading by name alone.
  const storybook = serving.find((n) => /storybook/i.test(scripts[n]) || /storybook/i.test(n));
  return storybook ?? serving[0] ?? ['storybook', 'dev', 'serve', 'start', 'preview'].find((n) => scripts[n]) ?? null;
}
function detectServeCmd(ROOT, cfg) {
  if (cfg.a11y?.serve) return cfg.a11y.serve;
  let pkg; try { pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')); } catch { return null; }
  const name = serveScript(pkg.scripts || {});
  return name ? 'npm run ' + name : null;
}
export function startDevServer(cmd, ROOT) {
  const parts = cmd.split(/\s+/);
  const proc = spawn(parts[0], parts.slice(1), { cwd: ROOT, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, BROWSER: 'none', FORCE_COLOR: '0', NO_COLOR: '1' } });
  const stop = () => { try { process.kill(-proc.pid, 'SIGTERM'); } catch { try { proc.kill('SIGTERM'); } catch {} } };
  const url = new Promise((res) => {
    let buf = '', done = false;
    const finish = (v) => { if (!done) { done = true; res(v); } };
    // A server that prints its address in colour (Vite puts the port in bold) is read without the colour codes.
    const scan = (d) => { buf += d.toString().replace(/\x1b\[[0-9;]*m/g, ''); const m = buf.match(/https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?[^\s'"]*/i); if (m) finish(m[0].replace(/\/+$/, '')); };
    proc.stdout.on('data', scan); proc.stderr.on('data', scan);
    proc.on('exit', () => finish(null));
    setTimeout(() => finish(null), 40000);   // give the server up to 40s to print a URL
  });
  return { url, stop };
}
async function fetchJson(u) { try { const r = await fetch(u, { signal: AbortSignal.timeout(6000) }); return r.ok ? await r.json() : null; } catch { return null; } }
// Each story with the component it is about and the state the team named, never the URL alone: a finding said as
// "iframe.html?id=components-button--disabled" names nothing a person can act on (storybook-stories.mjs).
// → [{ url, component, state }] | null
async function discoverStorybook(base) {
  const { storiesByComponent, storyUrl } = await import('./storybook-stories.mjs');
  for (const p of ['/index.json', '/stories.json']) {
    const j = await fetchJson(base + p); if (!j) continue;
    const by = storiesByComponent(j);
    const pages = Object.entries(by).flatMap(([component, stories]) => stories.map((st) => ({ url: storyUrl(base, st.id), component, state: st.state, id: st.id })));
    if (pages.length) return pages;
  }
  return null;
}
// The project's own pages, from its router: every static path in its router files (the usual single files, and every
// file under src/router or src/routes, its modules included), as hash URLs when the router uses hash history
// (/#/components/buttons/primary). Scoped to components (prefer: their names and selectors), only the pages whose view
// uses one of them, the component's own page first (its folder and name in the path); every page when none does.
const squashName = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
export function discoverRoutes(ROOT, base, { prefer = [], read = (f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } } } = {}) {
  const files = new Set(['src/router/index.ts', 'src/router/index.js', 'src/router.ts', 'src/router.js', 'src/routes.ts', 'src/routes.js', 'src/App.tsx', 'src/App.jsx'].map((r) => join(ROOT, r)).filter((f) => existsSync(f)));
  const walk = (dir, depth = 0) => {
    let names; try { names = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of names) {
      const p = join(dir, e.name);
      if (e.isDirectory()) { if (depth < 4 && !e.name.startsWith('.') && e.name !== 'node_modules') walk(p, depth + 1); }
      else if (/\.(m?[jt]sx?)$/.test(e.name) && !isTestFile(p, { folders: false })) files.add(p);
    }
  };
  for (const d of ['src/router', 'src/routes', 'src/routing']) walk(join(ROOT, d));
  // A module path as the router writes it (@/views/x.vue, ./x, ~/x) → the file, or null.
  const aliases = aliasReader(ROOT);
  const fileOf = (from, spec) => {
    return resolveImport(spec, from, { aliases }).file ?? null;
  };
  const routes = new Map();
  let hash = false;
  for (const f of files) {
    const txt = read(f);
    if (/\bcreate(?:Web)?HashHistory\s*\(|<HashRouter\b|\bcreateHashRouter\s*\(/.test(txt)) hash = true;
    const imports = new Map([...txt.matchAll(/import\s+([A-Za-z_$][\w$]*)\s+from\s+['"]([^'"]+)['"]/g)].map((m) => [m[1], m[2]]));
    const found = [...txt.matchAll(/\bpath\s*:\s*['"`]([^'"`]+)['"`]/g)];
    found.forEach((m, i) => {
      const p = m[1];
      if (!p.startsWith('/') || p.includes(':') || p.includes('*') || routes.has(p)) return;   // static routes only (no params/wildcards)
      const chunk = txt.slice(m.index, found[i + 1]?.index ?? m.index + 600);
      const c = /\bcomponent\s*:\s*(?:\(\s*\)\s*=>\s*import\(\s*['"]([^'"]+)['"]\s*\)|([A-Za-z_$][\w$]*)\b)/.exec(chunk);
      const spec = c ? (c[1] ?? imports.get(c[2])) : null;
      routes.set(p, spec ? fileOf(f, spec) : null);
    });
  }
  let list = [...routes];
  const keys = [...new Set(prefer.map(squashName).filter((k) => k.length >= 3))];
  if (keys.length) {
    const uses = ([, view]) => view && keys.some((k) => squashName(read(view)).includes(k));
    // Its own page: the path's last two segments spell it (/components/buttons/primary is buttonPrimary).
    const own = ([p]) => { const seg = p.split('/').filter(Boolean).slice(-2).map(squashName); return seg.length === 2 && keys.some((k) => k === seg[0] + seg[1] || k === seg[0].replace(/(?<=...)s$/, '') + seg[1]); };
    const hit = list.filter((r) => uses(r) || own(r));
    if (hit.length) list = [...hit.filter(own), ...hit.filter((r) => !own(r))];
  }
  const b = base.replace(/\/$/, '') + (hash ? '/#' : '');
  return list.length ? list.map(([p]) => b + p) : null;
}

// A class the code gives an element: in a class attribute, as a quoted name a binding adds (:class, clsx), or as a CSS
// selector. A word in a comment is not one. A selector that is not one plain class is taken as present.
export function classInCode(code, sel) {
  const c = /^\.(-?[A-Za-z_][\w-]*)$/.exec(String(sel).trim())?.[1];
  if (!c) return true;
  const e = c.replace(/-/g, '\\-');
  return new RegExp(`class(?:Name)?\\s*=\\s*["'\`](?:[^"'\`]*\\s)?${e}(?=[\\s"'\`])|["'\`]${e}["'\`]|(?:^|[\\s,{>+~(&])\\.${e}(?![\\w-])`, 'm').test(String(code));
}

// The classes in the code that hold a name (modal-overlay for modal), most used first: the likely answer.
export function classesLike(code, names, max = 4) {
  const counts = new Map();
  for (const m of String(code).matchAll(/class(?:Name)?\s*=\s*["'`]([^"'`]+)["'`]/g)) for (const c of m[1].split(/\s+/)) if (/^-?[A-Za-z_][\w-]*$/.test(c)) counts.set(c, (counts.get(c) ?? 0) + 1);
  const sq = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
  return [...counts].filter(([c]) => names.some((n) => sq(c).includes(sq(n)))).sort((a, b) => b[1] - a[1]).slice(0, max).map(([c]) => '.' + c);
}

// ── CLI arg helpers ─────────────────────────────────────────────────────────────
function argValues(flag, argv) {
  const out = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === flag && argv[i + 1]) out.push(argv[i + 1]);
    else if (argv[i].startsWith(flag + '=')) out.push(argv[i].slice(flag.length + 1));
  }
  return out.flatMap((v) => v.split(',')).map((s) => s.trim()).filter(Boolean);
}

// ── The generated control center as a render target ─────────────────────────────────
// control-center-gen.mjs writes one static page rendering every component × every state. As a
// file:// a11y target it is deterministic, complete and needs no dev server — and because
// each state is its own instance in the resting DOM, the existing sweep gets per-state
// coverage for free. Returns the target or null (missing, or opted out via controlCenterOf(a11y):false).
export function controlCenterTarget(cfg, ROOT, exists = existsSync, read = (f) => readFileSync(f, 'utf8')) {
  if (ccKeyOf(cfg?.a11y) === false) return null;
  // A guide that draws no component (built before any was agreed, or with no Figma data) has nothing to try: the
  // project's own pages are checked instead. One whose list cannot be read is taken as it is.
  // How many components it draws (null when its list cannot be read): 0 means nothing to try.
  const list = (abs) => {
    try { const m = /<script[^>]*\bid=["'](?:cc|sg)-data["'][^>]*>([\s\S]*?)<\/script>/.exec(inlinePage(read(abs), dirname(abs), read)); return m ? (JSON.parse(m[1]).components ?? [{}]).map((c) => c?.name) : null; } catch { return null; }
  };
  // Where the control center is written: the configured place, else the project's own template's, else the engine's.
  for (const rel of [controlCenterOf(cfg)?.out, defaultPage(ROOT, { own: true }), defaultPage(ROOT)].filter(Boolean)) {
    const abs = join(ROOT, rel);
    const names = exists(abs) ? list(abs) : [];
    if (exists(abs) && names?.length !== 0) return { label: rel, url: pathToFileURL(abs).href + '?all', controlCenter: true, components: names?.length ?? 1, ...(names?.every(Boolean) ? { names } : {}) };   // every view drawn at once
  }
  // Not built by the project yet: the code capture keeps its own copy, built from the same template.
  const cap = join(ROOT, dirname(codeSnapshotPath(cfg)), 'control-center.html');
  return controlCenterOf(cfg)?.template && exists(cap) ? { label: 'control center (built by the code capture)', url: pathToFileURL(cap).href + '?all', controlCenter: true } : null;
}

// Is a built control center opened before the components' own code is drawn? Not on a system set up as code only: its page
// draws the same components from the same code, behind chrome of its own, so building it would change what the next audit
// says of a system nobody touched (97 blockers became 137 on the same code, 26 December 2026).
export function guideBeforeCode(cfg, ROOT, exists = existsSync, read = (f) => readFileSync(f, 'utf8')) {
  return cfg?.figmaFileKey !== '' && !!controlCenterTarget(cfg, ROOT, exists, read);
}

// What a check said of the control center's own page (its title, its menu, the frame its panel opens in, its bars), never
// of the system on it: finding { kind, desc } → true
const OF_THE_PAGE = new Set(['pagetitle', 'bypass']), ON_THE_PAGE = new Set(['tabtrap', 'focushidden', 'zoomhidden']);
export const ofTheGuide = (f) => OF_THE_PAGE.has(f?.kind) || (ON_THE_PAGE.has(f?.kind) && /\.(?:cc|pg)-[a-z]/.test(String(f.desc ?? '')));

// A control center with many components is checked in parts, a few components a page (?all&only=a,b): its page-wide
// checks (the Tab walk, text spacing, reflow, zoom) grow faster than the page, and one page with every component on
// it outlasted any time limit, so nothing it found was kept. Each part keeps the guide's label: a finding reads the
// same whichever part found it.
export const SHARE_COMPONENTS = 6;
// A check of some components (--component) opens only the parts that draw them, each drawing only those: a run asked for
// three components went through every part of the page, and ran out of time before it reached them.
export function controlCenterShares(cc, size = SHARE_COMPONENTS, asked = []) {
  const want = cc?.names && asked.length ? cc.names.filter((n) => asked.includes(n)) : null;
  const names = want?.length ? want : cc?.names;
  if (!names || (names.length <= size && !want?.length)) return [cc];
  const parts = [];
  for (let i = 0; i < names.length; i += size) {
    const only = names.slice(i, i + size);
    parts.push({ ...cc, url: `${cc.url}&only=${encodeURIComponent(only.join(','))}`, components: only.length, names: only, only, part: `${parts.length + 1}` });
  }
  return parts.map((p) => ({ ...p, part: `${p.part} of ${parts.length}` }));
}

// ── Results kept between runs ───────────────────────────────────────────────────
// A page checked before, with nothing it rests on changed since, gives the same results: each page's are kept under its
// signature (a11y-kept.json, beside the run's other results), and the next run puts them back instead of opening the
// page again. A run where nothing changed opens no browser and takes seconds. A page's signature is the check itself
// (this file and the engine files its results rest on, the in-page checks: checkSignature), what the run was asked
// (the configuration, the colour modes, the components and the parts left out) and what the page draws: a control center
// part, its components as the page's data gives them and the system's CSS; a product page or a built UI, its file;
// the components rendered from their code, every file of the project. A live page (--url, a dev server) is never kept,
// and neither is a page the run could not read or finish. --fresh (or a11y.reuse: false) checks every page again.
export const KEPT_FILE = 'a11y-kept.json';
export const KEPT_MAX = 400;
const ENGINE_DIR = dirname(fileURLToPath(import.meta.url));
const sha = (...parts) => { const h = createHash('sha256'); for (const p of parts) h.update(typeof p === 'string' ? p : stableJson(p)).update('\u0000'); return h.digest('hex').slice(0, 32); };
// JSON with its keys in order, so the same object always signs the same.
export function stableJson(v) {
  if (v === undefined) return 'null';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (v instanceof Map) return stableJson([...v]);
  if (v instanceof Set) return stableJson([...v].sort());
  return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stableJson(v[k])}`).join(',')}}`;
}
// The engine files a module reaches through its relative imports, static or dynamic. What only shapes the report after
// the pages are checked (a finding's Figma link) and what writes the page the check then opens (the page is signed on
// its own) are left out, so a change there keeps the results.
const IMPORT_RE = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)['"](\.\/[^'"]+\.m?js)['"]/g;
export function engineFiles(start, { read = (f) => readFileSync(f, 'utf8'), skip = ['figma-link.mjs', 'control-center-gen.mjs'] } = {}) {
  const seen = new Set(), todo = [start];
  while (todo.length) {
    const f = todo.pop();
    if (seen.has(f)) continue;
    let text; try { text = read(f); } catch { continue; }
    seen.add(f);
    for (const m of text.matchAll(IMPORT_RE)) { const g = join(dirname(f), m[1]); if (!skip.includes(basename(g))) todo.push(g); }   // left out by its name, whatever the system writes between folders
  }
  return [...seen].sort();
}
// What a page's results rest on in the engine, by the kind of page. A page read from a file (the control center, a built UI,
// a product page) rests on the check and the in-page checks: never on the control center's template (each control center part
// is signed by what its components draw, their data and the page's CSS) nor on what only reads the code to render it.
// The components rendered from their code rest on that too. The browser's plumbing and what only writes the report are
// left out of both: a change there measures nothing differently.
const PLUMBING = ['figma-link.mjs', 'control-center-gen.mjs', 'cdp.mjs', 'stdio-sync.mjs', 'stamp.mjs', 'control-center-files.mjs'];
// What a finding is called, why it matters, what to do about it and where it is fixed: words, and words decide nothing.
// Leaving them out is why rewording a finding no longer re-checks every component of every system (a11y-words.mjs).
const WORDS = ['a11y-words.mjs', 'where.mjs', 'read-from.mjs'];
// A line that is only a comment cannot change what the code does, so it is left out of the signature too. Only whole
// lines: a comment after code is kept, because telling where a trailing one really begins means reading the strings
// around it, and a signature that guesses wrong would put back results the engine should have checked again.
const signedText = (t) => String(t).split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l) && l.trim()).join('\n');
const RENDERING = ['component-harness.mjs', 'vue-harness.mjs', 'code-capture.mjs', 'component-capture.mjs', 'capture-compare.mjs', 'structure-capture.mjs', 'code-connect-map.mjs',
  'code-connect-template.mjs', 'codeconnect-check.mjs', 'project-typescript.mjs', 'jsx-markup.mjs', 'css-source.mjs', 'component-source.mjs', 'component-api.mjs', 'component-locator.mjs',
  'component-pairing.mjs', 'code-roots.mjs', 'test-files.mjs', 'markup-source.mjs', 'icon-folder.mjs', 'icon-source.mjs', 'figma-examples.mjs', 'figma-props.mjs', 'in-progress.mjs', 'build-list.mjs', 'decision-status.mjs'];
export function checkSignature({ dir = ENGINE_DIR, read = (f) => readFileSync(f, 'utf8'), kind = 'page' } = {}) {
  const skip = [...PLUMBING, ...WORDS, ...(kind === 'page' ? RENDERING : [])];
  const files = [...engineFiles(join(dir, 'a11y-check.mjs'), { read, skip }), join(dir, 'wcag-page.js')];
  return sha(AXE_VERSION, kind, ...files.map((f) => { try { return `${slashed(relative(dir, f))}\u0000${signedText(read(f))}`; } catch { return slashed(relative(dir, f)); } }));
}
// What the run was asked: the configuration (less where it was read from and when), the flags that change what is
// checked, the colour modes and the components looked for.
export function runSignature({ check, cfg = {}, argv = [], roots = null, modes = [], stateMap = {} }) {
  const { profile, ...rest } = cfg ?? {};
  const flags = argv.filter((a, i) => a.startsWith('--') && !['--json-out', '--time-limit', '--fresh', '--json', '--a11y', '--shard', '--kept-file'].includes(a) && !['--json-out', '--time-limit', '--shard', '--kept-file'].includes(argv[i - 1]));
  return sha(check, rest, flags.sort(), roots ?? [], modes.map((m) => [m.name, m.sw, !!m.pair]), stateMap);
}
// A control center's page as each component's results rest on it: each component as the page's data gives it, the way the
// page itself signs what it keeps (a Vue scoped id and where a render sat on the page left out), with the CSS rules
// that name one of its classes and the custom properties it resolves; and what every component shares (the CSS that
// names no component's class, the variables that CSS resolves, the brands' fonts). A token that changes in Figma tries
// again only the components that resolve it.
const noScopeIds = (text) => String(text).replace(/data-v-[0-9a-f]{6,}/g, 'data-v');
// The CSS as its rules, never as it is written: a comment or a change of spacing measures nothing differently, and the
// control center's own CSS is full of comments an engine change rewrites, which once sent every part to be checked again.
// Each rule → { at: [the @media… it sits in], sel, decls: [[property, value]] }; an at-rule's own declarations (a
// @font-face) and a @keyframes step are rules of their own, under the at-rule.
const squash = (s) => s.replace(/\s+/g, ' ').replace(/\s*([{};,>])\s*/g, '$1').trim();
export function cssRuleList(css) {
  const src = noScopeIds(String(css).replace(/\/\*[\s\S]*?\*\//g, '')), n = src.length, rules = [];
  let i = 0;
  // Up to one of the stops, past strings and brackets (a data: URL holds semicolons).
  const until = (stops) => {
    const from = i; let depth = 0;
    while (i < n) {
      const ch = src[i];
      if (ch === '"' || ch === "'") { i++; while (i < n && src[i] !== ch) i += src[i] === '\\' ? 2 : 1; i++; continue; }
      if (ch === '\\') { i += 2; continue; }
      if (ch === '(' || ch === '[') depth++;
      else if ((ch === ')' || ch === ']') && depth) depth--;
      else if (!depth && stops.includes(ch)) break;
      i++;
    }
    return src.slice(from, i);
  };
  const decl = (t) => { const k = t.indexOf(':'); return k > 0 ? [t.slice(0, k).trim(), t.slice(k + 1).replace(/\s+/g, ' ').replace(/\s*!\s*important$/i, '!important').trim()] : null; };
  const items = (at, sel) => {
    const decls = [];
    while (i < n) {
      const t = until(';{}').trim(), ch = src[i++];
      if (ch === '{') {
        const pre = squash(t), inner = pre.startsWith('@') ? [[...at, pre], sel ?? ''] : [at, sel ? `${sel}{${pre}` : pre];
        const d = items(...inner);
        if (d.length) rules.push({ at: inner[0], sel: inner[1], decls: d });
      } else if (t) {
        if (sel === null || t.startsWith('@')) rules.push({ at, sel: squash(t), decls: [] });
        else { const d = decl(t); if (d) decls.push(d); }
      }
      if (ch === '}') break;
    }
    return decls;
  };
  while (i < n) items([], null);
  return rules;
}
const VAR_RE = /var\(\s*(--[\w-]+)/g;
const varsIn = (text) => [...String(text).matchAll(VAR_RE)].map((m) => m[1]);
const classesIn = (sel) => [...sel.matchAll(/\.((?:[\w-]|\\.)+)/g)].map((m) => m[1].replace(/\\(.)/g, '$1'));
// Every string a component's data holds: its markups, its renders, its controls.
const stringsOf = (v, out = []) => { if (typeof v === 'string') out.push(v); else if (v && typeof v === 'object') for (const x of Object.values(v)) stringsOf(x, out); return out; };
// The classes a component can carry on the page: those its markups write, and those its controls add (a state class).
function componentClasses(c) {
  const out = new Set(String(c.cls ?? '').split(/\s+/).filter(Boolean));
  for (const s of stringsOf([c.markup, c.markups, c.renders, c.controls])) {
    for (const m of s.matchAll(/\bclass\s*=\s*(["'])(.*?)\1/g)) for (const k of m[2].split(/\s+/)) if (k) out.add(k);
  }
  for (const s of stringsOf(c.controls)) if (/^-?[_a-zA-Z][\w-]*$/.test(s)) out.add(s);
  return out;
}
// Each selector of the list needs a class nothing carries (one it must have, not one inside :not() or :is()).
function stylesNothing(sel, carried) {
  if (!sel || sel.includes('{')) return false;
  const list = []; let depth = 0, from = 0;
  for (let k = 0; k < sel.length; k++) { const ch = sel[k]; if (ch === '(' || ch === '[') depth++; else if ((ch === ')' || ch === ']') && depth) depth--; else if (ch === ',' && !depth) { list.push(sel.slice(from, k)); from = k + 1; } }
  list.push(sel.slice(from));
  return list.every((one) => {
    let plain = one.replace(/\[[^\]]*\]/g, '');
    while (/\([^()]*\)/.test(plain)) plain = plain.replace(/\([^()]*\)/g, '');
    return classesIn(plain).some((k) => !carried.has(k));
  });
}
// What the check measures on a control center's page: each component's stage (.pg-preview) and everything in it, every
// element around it, and the elements before each of those (a + or ~ in a selector reaches from there). The classes they
// carry are the page's reach: a rule of the guide's own CSS that needs a class none of them carries styles nothing the
// check measures (the Status table, a side panel), and changing it changes no result.
export const STAGE_REACH = `(() => { const s = new Set(), add = (e) => { for (const k of e.classList ?? []) s.add(k); };
  for (const p of document.querySelectorAll('.pg-preview')) {
    for (let a = p; a; a = a.parentElement) { add(a); for (let b = a.previousElementSibling; b; b = b.previousElementSibling) add(b); }
    for (const e of p.querySelectorAll('*')) add(e);
  }
  return [...s].sort(); })()`;
// reach: the classes STAGE_REACH read on the page, to sign also what of the shared CSS reaches the stages (reachBase):
// the guide's own rules that need a class nothing there carries, and the custom properties they set, left out. The
// system's CSS and the brands' are always in it.
export function controlCenterSignatures(html, { reach = null } = {}) {
  let data;
  try { data = JSON.parse((/<script[^>]*\bid=["'](?:cc|sg)-data["'][^>]*>([\s\S]*?)<\/script>/.exec(html) ?? [])[1] || '{}'); } catch { return null; }
  const comps = (data.components ?? []).filter((c) => c?.name);
  const owners = new Map();   // class → the components that can carry it
  for (const c of comps) for (const k of componentClasses(c)) { if (!owners.has(k)) owners.set(k, new Set()); owners.get(k).add(c.name); }
  // The page's CSS and the brands' (the brand switch puts it on the page), split: a rule that names a component's class
  // is that component's; any other rule is shared, its custom properties each a token of its own, resolved by name.
  const { css: brandCss = '', faces = '', read, unknown, list, ...brandRest } = data.brands ?? {};
  const styles = [...String(html).matchAll(/<style\b([^>]*)>([\s\S]*?)<\/style>/g)];
  const sources = [...styles.map((m) => ({ rules: cssRuleList(m[2]), system: /\bdata-system\b/.test(m[1]), guide: !/\bdata-system\b/.test(m[1]) })), { rules: cssRuleList(brandCss) }, { rules: cssRuleList(faces) }];
  // The classes something on the page can carry: a component's, one the page's own CSS names, one any markup writes. A
  // system rule that needs a class nothing carries (an app's own layout, never drawn here) styles nothing on the page.
  const carried = new Set([...owners.keys(), ...sources.filter((x) => !x.system).flatMap((x) => x.rules.flatMap((r) => classesIn(r.sel)))]);
  for (const m of String(html).matchAll(/\bclass\s*=\s*\\?["']([^"'\\]*)/g)) for (const k of m[1].split(/\s+/)) if (k) carried.add(k);
  const own = new Map(), defs = new Map(), shared = [];
  // What reaches the stages, beside: the shared rules but the guide's own that reach nothing measured.
  const reached = reach ? new Set([...reach, ...owners.keys()]) : null, defsReach = new Map(), sharedReach = [];
  for (const x of sources) for (const r of x.rules) {
    if (stylesNothing(r.sel, carried)) continue;
    const ctx = `${r.at.join('|')}§${r.sel}`;
    const names = new Set(classesIn(r.sel).flatMap((k) => [...(owners.get(k) ?? [])]));
    if (names.size) { const text = `${ctx}§${r.decls.map(([p, v]) => `${p}:${v}`).join(';')}`; for (const nm of names) { if (!own.has(nm)) own.set(nm, []); own.get(nm).push(text); } continue; }
    const reaches = !reached || !x.guide || !stylesNothing(r.sel, reached);
    if (!r.decls.length) { shared.push(ctx); if (reaches) sharedReach.push(ctx); continue; }
    for (const [p, v] of r.decls) {
      if (p.startsWith('--')) { for (const m of reaches ? [defs, defsReach] : [defs]) { if (!m.has(p)) m.set(p, []); m.get(p).push(`${ctx}§${v}`); } }
      else { shared.push(`${ctx}§${p}:${v}`); if (reaches) sharedReach.push(`${ctx}§${p}:${v}`); }
    }
  }
  // A token as it is defined (in every brand, mode and media), and the tokens a set of values resolves, through var().
  const tokenSig = new Map();
  const tokenOf = (v) => { if (!tokenSig.has(v)) tokenSig.set(v, sha((defs.get(v) ?? []).sort()).slice(0, 12)); return tokenSig.get(v); };
  const resolves = (texts) => {
    const seen = new Set(), todo = texts.flatMap(varsIn);
    while (todo.length) { const v = todo.pop(); if (seen.has(v)) continue; seen.add(v); for (const d of defs.get(v) ?? []) todo.push(...varsIn(d)); }
    return [...seen].sort();
  };
  const tokensSig = (vars) => vars.map((v) => [v, tokenOf(v)]);
  const sharedVars = resolves(shared), inShared = new Set(sharedVars);
  const brandsSig = (list ?? []).map((b) => [b?.key, b?.name, b?.parent, b?.fonts]);
  const base = sha(shared.sort(), tokensSig(sharedVars), brandRest, brandsSig);
  // The same, of what reaches the stages only: its tokens as the rules that reach define them.
  let reachBase = null;
  if (reached) {
    const seen = new Set(), todo = sharedReach.flatMap(varsIn);
    while (todo.length) { const v = todo.pop(); if (seen.has(v)) continue; seen.add(v); for (const d of defsReach.get(v) ?? []) todo.push(...varsIn(d)); }
    reachBase = sha(sharedReach.sort(), [...seen].sort().map((v) => [v, sha((defsReach.get(v) ?? []).sort()).slice(0, 12)]), brandRest, brandsSig);
  }
  const comp = {}, uses = {}, tokens = {};
  for (const c of comps) {
    const a = {}; for (const k of Object.keys(c.a11y ?? {})) if (!/^(checked|audited|static|sources)$/.test(k)) a[k] = c.a11y[k];
    const renders = c.renders ? JSON.parse(JSON.stringify(c.renders).replace(/\b(top|left|right|bottom|inset)\s*:\s*-?[\d.]+px/g, '$1:*')) : null;
    const rules = (own.get(c.name) ?? []).sort();
    // What the shared CSS resolves is in the base already: a component's own tokens are the rest.
    const vars = resolves([...rules, ...stringsOf([c.markup, c.markups, c.renders])]).filter((v) => !inShared.has(v));
    uses[c.name] = vars;
    for (const v of vars) tokens[v] = tokenOf(v);
    comp[c.name] = sha(noScopeIds(stableJson([c.name, c.cls, c.role, c.markup, c.markups, c.controls, a, renders])), rules, tokensSig(vars));
  }
  return { base, comp, uses, tokens, ...(reached ? { reachBase } : {}) };
}
// Why the control center's parts were checked again, from what each kept part was signed with: the check or what the run
// was asked changed, the CSS every component shares changed, or some of its components did (by name), and the tokens
// that moved them. A part kept before this was recorded, or never checked, is new.
// → { checked, run, css, components: [names], tokens: { token: [names] }, fresh }
export function whyChecked(targets = [], keptBefore = {}) {
  // The newest entry for the same components: an older one is a page from before, not what this run would have reused.
  const before = Object.values(keptBefore ?? {}).filter((k) => k?.parts?.comp).sort((a, b) => String(b.at ?? '').localeCompare(String(a.at ?? '')));
  const out = { checked: 0, run: 0, css: 0, components: [], tokens: {}, fresh: 0 };
  for (const t of targets) {
    if (t.kept || !t.parts) continue;
    out.checked++;
    const names = Object.keys(t.parts.comp);
    const was = before.find((k) => { const n = Object.keys(k.parts.comp); return n.length === names.length && n.every((x) => names.includes(x)); });
    if (!was) { out.fresh++; continue; }
    if (was.parts.run !== t.parts.run) { out.run++; continue; }
    if (was.parts.base !== t.parts.base) { out.css++; continue; }
    const changed = names.filter((n) => was.parts.comp[n] !== t.parts.comp[n]);
    out.components.push(...changed);
    // A token it resolved before and since defined otherwise; one it did not resolve before is its own rules' change.
    const wasTokens = was.parts.tokens ?? {}, nowTokens = t.parts.tokens ?? {};
    for (const n of changed) for (const v of t.uses?.[n] ?? []) if (v in wasTokens && wasTokens[v] !== nowTokens[v]) (out.tokens[v] ??= []).push(n);
  }
  return out;
}
export function whyCheckedLine(w) {
  if (!w?.checked) return '';
  const list = (xs, max = 6) => `${xs.slice(0, max).join(', ')}${xs.length > max ? '…' : ''}`;
  const moved = Object.entries(w.tokens ?? {}).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const by = moved.length ? `, by token${moved.length === 1 ? '' : 's'} ${list(moved.map(([v, ns]) => `${v} (${ns.length})`))}` : '';
  const why = [w.run ? `the check or its settings changed (${w.run})` : '', w.css ? `the CSS every component shares changed (${w.css})` : '',
    w.components.length ? `${w.components.length} component${w.components.length === 1 ? '' : 's'} changed (${list(w.components)})${by}` : '',
    w.fresh ? `not checked before (${w.fresh})` : ''].filter(Boolean).join('; ');
  return `${w.checked} part${w.checked === 1 ? '' : 's'} checked again: ${why}`;
}

// How long one call may take on a page of so many elements, its components' own parts counted: 30 seconds, and four more
// for each thousand past the first five, four minutes at most.
export const patienceFor = (elements) => Math.min(240000, 30000 + Math.max(0, Math.ceil(((Number(elements) || 0) - 5000) / 1000)) * 4000);
const PAGE_SIZE = `(() => { const count = (r) => { let n = 0; for (const e of r.querySelectorAll('*')) n += 1 + (e.shadowRoot ? count(e.shadowRoot) : 0); return n; }; return count(document); })()`;

// Every file of the project the components are built from: what they are rendered from when the check builds them
// itself. The packages, what the engine writes (its folder, the results it keeps beside the snapshots) and the style
// guide it writes are left out; the configuration is in the run's own signature.
const PROJECT_SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.nuxt', '.output', '.cache']);
export function projectSignature(ROOT, cfg = {}, { list = null, read = (f) => readFileSync(f) } = {}) {
  const outDir = OUT_DIR.split('/')[0];
  const ccOut = controlCenterOf(cfg)?.out ? slashed(relative(ROOT, resolve(ROOT, dirname(controlCenterOf(cfg).out)))) : null;
  const skipFile = (rel) => rel === 'ds-config.json' || /(^|\/)(a11y-results|open-since)\.snapshot\.json$/.test(rel) || /-result\.json$/.test(rel);
  const files = list ?? (() => {
    const out = [];
    const walk = (dir) => {
      let names; try { names = readdirSync(join(ROOT, dir), { withFileTypes: true }); } catch { return; }
      for (const d of names) {
        const rel = dir ? `${dir}/${d.name}` : d.name;
        if (d.isDirectory()) { if (!PROJECT_SKIP_DIRS.has(d.name) && rel !== outDir && rel !== ccOut) walk(rel); }
        else if (d.isFile()) out.push(rel);
      }
    };
    walk('');
    return out;
  })();
  const h = createHash('sha256');
  for (const rel of files.filter((f) => !skipFile(f)).sort()) { h.update(rel).update('\u0000'); try { h.update(read(join(ROOT, rel))); } catch { /* gone */ } h.update('\u0000'); }
  return h.digest('hex').slice(0, 32);
}
// The part checked before whose results this one may take: the newest for the same components, checked by the same check
// and run, each component as it was, where only the CSS every component shares moved, and which kept what of it reaches
// its stages (reachBase) to compare. → that kept entry, or null
export function sharedOnly(parts, keptBefore = {}) {
  const names = Object.keys(parts.comp ?? {});
  const was = Object.values(keptBefore ?? {}).filter((k) => k?.parts?.comp && k.parts.reachBase && Object.keys(k.parts.comp).length === names.length && names.every((n) => n in k.parts.comp))
    .sort((a, b) => String(b.at ?? '').localeCompare(String(a.at ?? '')))[0];
  return was && was.parts.run === parts.run && was.parts.base !== parts.base && names.every((n) => was.parts.comp[n] === parts.comp[n]) ? was : null;
}
// How a browser that closed ended: a signal, an exit code, or still running (it stopped answering instead).
export function browserEnd(chrome) {
  if (!chrome) return null;
  if (chrome.signalCode) return { signal: chrome.signalCode };
  if (chrome.exitCode !== null && chrome.exitCode !== undefined) return { code: chrome.exitCode };
  return { running: true };
}
// The words beside a closed browser: what failed, and how Chrome ended. The memory free is not said: macOS counts only
// pages no one holds, so it read 0.1 GB on a 32 GB laptop with plenty to spare, and sent the search the wrong way.
export function closedWhy({ said = '', ended = null } = {}) {
  const how = !ended ? null : ended.signal ? `Chrome was ended by ${ended.signal}, the way the computer takes a browser back` : ended.running ? 'Chrome was still running' : `Chrome ended with exit code ${ended.code}`;
  return [String(said).split('\n')[0].slice(0, 200).replace(/\.$/, '') || null, how].filter(Boolean).join('; ');
}
// How many copies check the parts side by side, each a browser of its own beside the one that checks the page the build
// draws: as many as the cores allow (a quarter of them, 2 to 4) and the memory too. A part's browser peaks at 3 to 7 GB
// on a large library (the whole control center loads for each), so each is given 5 GB of the 60% of memory a build may
// take: one browser on 16 GB, so this run checks every part itself. a11y.parallel sets it (1: this run checks them
// all). Under 2: no copies.
export const COPY_BYTES = 5 * 1024 ** 3;
export function copiesFor({ open, parallel = null, built = false, cores = cpus().length, memory = totalmem() } = {}) {
  const half = open >> 1;
  if (Number(parallel)) return Math.max(1, Math.min(half, Number(parallel)));
  const browsers = Math.floor((memory * 0.6) / COPY_BYTES) - (built ? 1 : 0);
  return Math.max(1, Math.min(half, Math.max(2, Math.min(4, Math.floor(cores / 4))), browsers));
}
// ── Memory ──────────────────────────────────────────────────────────────────────
// Node gives a run about 4 GB unless told otherwise, and stops with a native stack when it is used up. A run that comes
// close says so in plain words, with the size to give it, and ends as a run that could not check (heapShort, memoryWords):
// two readings a second apart over 90% of the limit, so garbage not yet collected does not end a run that would pass.
// A copy that crashed on memory before it could say so is told the same way from its log (crashedOnMemory).
export const HEAP_SHORT = 0.9;
// The memory the run's objects may fill: the size given with --max-old-space-size where there is one (Node's own total
// adds the young objects' space on top, about 100 MB, which a small limit never reaches), else Node's total.
export function heapLimit({ args = [...process.execArgv, ...String(process.env.NODE_OPTIONS ?? '').split(/\s+/)], total = getHeapStatistics().heap_size_limit } = {}) {
  const given = args.map((a) => /^--max[-_]old[-_]space[-_]size=(\d+)$/.exec(a)?.[1]).filter(Boolean).pop();
  return given ? Math.min(total, Number(given) * 1024 ** 2) : total;
}
export const heapShort = ({ used = 0, limit = 0 } = {}, share = HEAP_SHORT) => !!limit && used >= limit * share;
export const crashedOnMemory = (said = '') => /heap out of memory|Reached heap limit|Allocation failed - JavaScript heap/i.test(String(said));
export function moreMemoryMb(limit = heapLimit()) { return Math.max(8, Math.ceil((2 * limit) / 1024 ** 3)) * 1024; }
export function memoryWords({ used = null, limit = heapLimit(), where = null } = {}) {
  const gb = (b) => (b / 1024 ** 3).toFixed(1), mb = moreMemoryMb(limit);
  return `Node ran short of memory${where ? ` ${where}` : ''}${used ? ` (${gb(used)} of the ${gb(limit)} GB it may use)` : ` (it may use ${gb(limit)} GB)`}. Give it more and run it again: node --max-old-space-size=${mb} followed by the check, or NODE_OPTIONS=--max-old-space-size=${mb} in front of the audit.`;
}
// A run that ends before it can report still writes its --json-out file, with why and nothing counted as checked: a
// caller that found no file could not say what stopped it (a Windows runner, 27 December 2026).
export function writeNotChecked(msg, said = {}, argv = process.argv.slice(2)) {
  const at = argv.indexOf('--json-out'), file = at < 0 ? null : argv[at + 1];
  if (!file) return;
  try { mkdirSync(dirname(resolve(file)), { recursive: true }); writeFileSync(resolve(file), JSON.stringify({ notChecked: msg, total: 0, issues: [], ...said }, null, 2) + '\n'); } catch { /* the file is a convenience */ }
}
// A browser started and connected to, as one step: on a busy machine Chrome can say it is ready and not take the
// connection, which ended the whole check. Each go that fails lets its browser go, then the next starts a new one.
export async function openedBrowser(chromePath, { tries = 2, launch = launchChrome, connect = connectCDP } = {}) {
  let error = null;
  for (let i = 0; i < tries; i++) {
    let browser = null;
    try { browser = await launch(chromePath, { tmpPrefix: 'a11y-check-' }); return { browser, cdp: await connect(browser.wsUrl), error: null }; }
    catch (e) { error = e; try { browser?.kill(); } catch { /* gone */ } }
  }
  return { browser: null, cdp: null, error };
}
export function watchMemory({ every = 1000, read = () => process.memoryUsage().heapUsed, limit = heapLimit(), short = (w) => { writeNotChecked(w); console.log(`⏭  [a11y] skipped - ${w}`); process.exit(0); } } = {}) {
  let over = 0;
  const t = setInterval(() => { const used = read(); over = heapShort({ used, limit }) ? over + 1 : 0; if (over >= 2) { clearInterval(t); short(memoryWords({ used, limit })); } }, every);
  t.unref?.();
  return t;
}
// A copy that ended and kept nothing, in a line: how it ended and the last thing it printed.
export function copyEndSay(name, { code = null, signal = null, said = '' } = {}) {
  if (crashedOnMemory(said)) return `${name} ended with nothing kept: ${memoryWords({ where: 'in it' })} Its parts are said not checked.`;
  const how = signal ? `ended by ${signal}` : code ? `ended with exit ${code}` : 'ended';
  return `${name} ${how} with nothing kept; its last line: ${String(said || 'nothing printed').slice(0, 300)}. Its parts are said not checked; a11y.parallel: 1 in ds-config.json checks them one at a time in one browser.`;
}
export function readKept(path) { try { const j = JSON.parse(readFileSync(path, 'utf8')); return j && typeof j.pages === 'object' ? j.pages : {}; } catch { return {}; } }
// The pages kept for the next run: the ones this run checked or put back, then the earlier ones, newest first, up to a
// cap, so a file that follows every scoped run never grows without end.
export function keptToWrite(previous = {}, now = {}, max = KEPT_MAX) {
  const all = { ...previous, ...now };
  const order = Object.keys(all).sort((a, b) => (now[b] ? 1 : 0) - (now[a] ? 1 : 0) || String(all[b].at).localeCompare(String(all[a].at)));
  return Object.fromEntries(order.slice(0, max).map((k) => [k, all[k]]));
}
// What one page added to the run's results, and putting it back. acc: the run's lists (arrays), what a screen reader
// says (a Map), the instances counted (a Map of { total, checked }), the checks that ran (Sets), and the pages swept.
export function keptMark(acc) {
  const mark = {};
  for (const [k, v] of Object.entries(acc)) {
    if (Array.isArray(v)) mark[k] = v.length;
    else if (v instanceof Set) mark[k] = new Set(v);
    else if (v instanceof Map) mark[k] = new Map([...v].map(([key, x]) => [key, JSON.stringify(x)]));
    else mark[k] = v;
  }
  return mark;
}
export function keptDelta(acc, mark) {
  const d = {};
  for (const [k, v] of Object.entries(acc)) {
    if (Array.isArray(v)) d[k] = JSON.parse(JSON.stringify(v.slice(mark[k])));
    else if (v instanceof Set) d[k] = [...v].filter((x) => !mark[k].has(x));
    else if (v instanceof Map && k === 'instances') d[k] = [...v].map(([key, x]) => { const was = mark[k].has(key) ? JSON.parse(mark[k].get(key)) : { total: 0, checked: 0 }; return [key, { total: x.total - was.total, checked: x.checked - was.checked }]; }).filter(([, x]) => x.total || x.checked);
    else if (v instanceof Map) d[k] = [...v].filter(([key, x]) => mark[k].get(key) !== JSON.stringify(x)).map(([key, x]) => [key, JSON.parse(JSON.stringify(x))]);
    else d[k] = v - mark[k];
  }
  return d;
}
export function keptApply(acc, d) {
  for (const [k, v] of Object.entries(d ?? {})) {
    const into = acc[k];
    if (Array.isArray(into)) into.push(...v);
    else if (into instanceof Set) for (const x of v) into.add(x);
    else if (into instanceof Map && k === 'instances') for (const [key, x] of v) { const had = into.get(key) ?? { total: 0, checked: 0 }; into.set(key, { total: had.total + x.total, checked: had.checked + x.checked }); }
    else if (into instanceof Map) for (const [key, x] of v) into.set(key, x);
  }
}
// A page's own results are kept only when it was read and finished: what could not be is tried again next time.
export const keptWhole = (d) => !['unread', 'unrendered', 'unfinished'].some((k) => d?.[k]?.length);

// Chrome discovery + DevTools plumbing live in cdp.mjs (shared with Gate [16]).

// The in-page sweep: collect visible text leaves (with their computed color + background layer
// stack + font) and focusable elements that show no focus-style change. Runs entirely in the page.
// Every example a page draws (one inside another left out) kept out of the browser's way, in the state it is in, and all
// put back as they were.
const HIDE_CASES = `(() => { window.__dseAway = [...document.querySelectorAll('[data-dse-case]')].filter((c) => !c.parentElement?.closest('[data-dse-case]')).map((c) => ({ c, style: c.getAttribute('style') })); for (const { c } of window.__dseAway) c.style.setProperty('content-visibility', 'hidden', 'important'); return window.__dseAway.map(({ c }) => c.querySelectorAll('*').length + 1); })()`;
const SHOW_CASES = `(() => { for (const { c, style } of window.__dseAway ?? []) { c.setAttribute('style', style ?? ''); if (style === null) c.removeAttribute('style'); } delete window.__dseAway; })()`;
// A page of many examples is read some at a time: finding what lies under each text costs as much as the whole page is
// large, so on one of 1,500 examples a single go never ended. The answer is the same as one go's.
const CASES_AT_ONCE = 60, ELEMENTS_AT_ONCE = 4000, MANY_CASES = 150;
// The examples of each go, by how much each holds: so many at most, and never more elements than that where one alone does not hold more.
export function sweepGroups(sizes, atOnce = CASES_AT_ONCE, most = ELEMENTS_AT_ONCE) {
  const out = []; let from = 0, held = 0;
  sizes.forEach((n, i) => { if (i > from && (i - from >= atOnce || held + n > most)) { out.push([from, i]); from = i; held = 0; } held += n; });
  if (sizes.length) out.push([from, sizes.length]);
  return out;
}
export async function sweepPage(send, sessionId, roots, doFocus, stateMap, { many = MANY_CASES, atOnce = CASES_AT_ONCE } = {}) {
  const ask = (expression) => send('Runtime.evaluate', { expression, returnByValue: true }, sessionId);
  const count = roots ? (await ask(`document.querySelectorAll('[data-dse-case]').length`).catch(() => null))?.result?.value ?? 0 : 0;
  if (count <= many) return ask(sweepExpression(roots, doFocus, stateMap));
  let all = null;
  const sizes = (await ask(HIDE_CASES)).result?.value ?? [];
  try {
    for (const [from, to] of sweepGroups(sizes, atOnce)) {
      const r = await ask(sweepExpression(roots, doFocus, stateMap, { from, to, nth: { px: all?.textEls.length ?? 0, ring: all?.faintFocus.length ?? 0, click: all?.pointer ?? 0 } }));
      const v = r.result?.value; if (!v) return r;
      if (!all) all = v; else for (const [k, x] of Object.entries(v)) { if (Array.isArray(x)) for (const one of x) all[k].push(one); else if (typeof x === 'number') all[k] += x; }
    }
  } finally { await ask(SHOW_CASES).catch(() => {}); }
  return { result: { value: all } };
}
// The same sweep on some parts of a page only, as a guideline's Do example is checked where it is drawn (example-draw.mjs).
// Where a component written outside the one an example is of (its section's __dseOf) was put into it, holding this element: the
// element around it there, or null. Vue and Angular keep which component wrote a part, and React the element it was given,
// as a slot does for a web component. One that keeps no such record tells nothing, and its parts are judged in full.
export function putIn(el, box) {
  const C = box.closest('[data-dse-component]')?.__dseOf; if (!C) return null;
  const outer = (list, isIt, writer, holds) => {   // list: the components around the element, the innermost first
    const at = list.findLastIndex(isIt); if (at < 1) return null;
    for (let i = at - 1; i >= 0; i--) { const w = writer(list[i]); if (w == null) return null; if (!holds(list[at], w)) return list[i]; }
    return null;
  };
  const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
  if (key) {
    // What is put in a component comes to it as an element among its props (children, a header, a list of them), and is
    // drawn with that same element's props. This holds in React built for production too, which keeps no writer.
    const list = []; for (let f = el[key]; f; f = f.return) list.push(f);
    const at = list.findLastIndex((f) => f.elementType === C || f.type === C); if (at < 1) return null;
    const got = new Set(), look = (x, deep) => { if (!x || typeof x !== 'object' || deep > 12 || got.has(x)) return; if (Array.isArray(x)) { for (const y of x) look(y, deep + 1); return; } if (!x.$$typeof || !x.props) return; got.add(x.props); for (const y of Object.values(x.props)) look(y, deep + 1); };
    for (const y of Object.values(list[at].memoizedProps ?? {})) look(y, 0);
    const f = list.slice(0, at).findLast((x) => [0, 1, 11, 14, 15].includes(x.tag) && got.has(x.memoizedProps)); if (!f) return null;
    let up = f.return; while (up && !(up.stateNode instanceof Element)) up = up.return;
    return up ? up.stateNode : null;
  }
  let v = null; for (let n = el; n && n !== box && !v; n = n.parentElement) v = n.__vueParentComponent ?? null;
  if (v) {
    const list = []; for (let i = v; i; i = i.parent) list.push(i);
    const got = outer(list, (i) => i.type === C, (i) => i.vnode.ctx, (r, w) => { for (let i = w; i; i = i.parent) if (i === r) return true; return false; });
    const at = got && got.subTree.el; return at ? at.parentElement : null;
  }
  const ng = window.ng;
  if (ng && ng.getOwningComponent) {
    const list = []; for (let n = el; n && n !== box; n = n.parentElement) if (ng.getComponent(n) || ng.getDirectives(n).length) list.push(n);
    const got = outer(list, (n) => ng.getComponent(n) instanceof C, (n) => ng.getOwningComponent(n), (r, w) => r.contains(ng.getHostElement(w)));
    return got ? got.parentElement : null;
  }
  return null;
}
export const partSweepExpression = (roots) => sweepExpression(roots, true, STATE_CLASSES);
// part: only the examples from one to another of a page that draws many (sweepPage), nth the first number each mark it
// leaves takes: words on a picture (px), a focus ring on one (ring), what only a pointer opens (click).
export function sweepExpression(roots, doFocus, stateMap, part = null) {
  const { from = 0, to = 0, nth = { px: 0, ring: 0, click: 0 } } = part ?? {};
  const read = `(() => {
    const roots = ${JSON.stringify(roots)}, nth = ${JSON.stringify(nth)};
    const rootEls = ${part ? `partRoots(roots)` : `roots ? roots.flatMap(s => [...document.querySelectorAll(s)]) : [document.body]`};
    const scope = roots ? [...new Set(rootEls.flatMap(r => [r, ...r.querySelectorAll('*')]))] : [...document.body.querySelectorAll('*')];   // roots may nest: each element once
    const vis = (el) => { const s = getComputedStyle(el); if (s.display==='none'||s.visibility==='hidden'||+s.opacity===0) return false; const r = el.getBoundingClientRect(); return r.width>0 && r.height>0; };
    const hostOff = ${HOST_OFF};
    const disabled = (el) => el.disabled===true || el.getAttribute('aria-disabled')==='true' || hostOff(el);
    const off = (c) => !!c && (c.disabled === true || c.getAttribute('aria-disabled') === 'true' || !!c.closest(':disabled,[aria-disabled="true"]'));
    // A label (or the words another element is named by) of a control that is disabled.
    const up = ${DRAWN_IN};
    // Drawn in a component's own panel (put in its slot, or inside its shadow root): the page's own parents miss it.
    const unseen = ${UNSEEN};
    const namedBy = new Map();
    const labelsDisabled = (el) => {
      const lab = el.closest('label');
      if (lab && (off(lab.control) || off(lab.querySelector('input,select,textarea,button')))) return true;
      for (let n = el; n && n.nodeType === 1; n = n.parentElement) if (n.id) { try { if (!namedBy.has(n.id)) namedBy.set(n.id, [...document.querySelectorAll('[aria-labelledby~="' + CSS.escape(n.id) + '"]')]); for (const c of namedBy.get(n.id)) if (off(c)) return true; } catch (e) { /* an id CSS cannot name */ } }
      return false;
    };
    const readGradients = ${readGradients.toString()};
    // Does a background fill the box it is on? One drawn smaller (a line, a pattern) paints only a part of it.
    const fills = (cs) => cs.backgroundSize.split(',').every((s) => /^(auto|cover|100%|auto auto|100% auto|100% 100%|auto 100%)$/.test(s.trim()));
    // A plain gradient straight across or down the box it is painted on: the stretch of it the text covers, as fractions
    // of its length, so only the colours behind the letters are measured.
    const WAYS = { 'to right': 'x', '90deg': 'x', 'to left': '-x', '270deg': '-x', '': 'y', 'to bottom': 'y', '180deg': 'y', 'to top': '-y', '0deg': '-y' };
    const gradientSpan = (on, g, nodes) => {
      const way = g.at && Object.hasOwn(WAYS, g.head) ? WAYS[g.head] : null, tn = nodes.find((n) => n.textContent.trim());
      if (!way || !tn || getComputedStyle(on).backgroundAttachment !== 'scroll') return {};
      // The page's own background is painted from the root's box, not the body's.
      const box = (on === document.body ? document.documentElement : on).getBoundingClientRect(), range = document.createRange();
      range.selectNodeContents(tn); const r = range.getBoundingClientRect(), flat = way.endsWith('x');
      if (!(flat ? box.width : box.height)) return {};
      let a = flat ? (r.left - box.left) / box.width : (r.top - box.top) / box.height, b = flat ? (r.right - box.left) / box.width : (r.bottom - box.top) / box.height;
      if (way[0] === '-') [a, b] = [1 - b, 1 - a];
      a = Math.min(1, Math.max(0, a)); b = Math.min(1, Math.max(0, b));
      return b > a ? { gradientSpan: [a, b] } : {};
    };
    const seen = new Set();
    // The design-system component an element belongs to (the innermost root around it, or the
    // element itself when it is one), so a bare "button" still says where it is.
    const ownerOf = (el) => { if (!roots) return ''; let best = null, depth = -1; for (const s of roots) { let r; try { r = el.closest(s); } catch { continue; } if (!r) continue; let d = 0; for (let n = r; n; n = n.parentElement) d++; if (d > depth) { depth = d; best = s; } } return best ? ' in ' + best : ''; };
    const textEls = [];
    ${from ? '' : `for (const n of document.querySelectorAll('[data-dse-px]')) n.removeAttribute('data-dse-px');   // left by the mode or state before`}
    // How opaque a computed colour is, in either way of writing it: rgba(0, 0, 0, 0.5), oklch(0.6 0.2 40 / 0.5).
    const alpha = (b) => {
      const s = String(b);
      if (!/^[a-z]+\\(/i.test(s)) return 0;
      const slash = s.match(/\\/\\s*([\\d.]+|none)(%?)\\s*\\)$/), old = s.match(/^rgba?\\(([^)]+)\\)/), parts = old ? old[1].split(',') : [];
      return slash ? (parseFloat(slash[1]) || 0) / (slash[2] ? 100 : 1) : parts[3] !== undefined ? parseFloat(parts[3]) : 1;
    };
    // The nearest gradient an element around the text paints behind it, and how many layers lie between the two; or a
    // picture there (a photo, a pattern, a video, a gradient whose colours cannot be told, one seen through another),
    // which has no one colour and is read from the pixels.
    let painted = null;
    const solid = (g) => g.stops.every((c) => alpha(c) === 1);
    const PICTURES = 'img,video,canvas,iframe,object,embed';
    // Pictures a pointer passes through are in no list of the elements at a point, so they are looked for by their box.
    const ghosts = [...document.querySelectorAll(PICTURES)].filter((p) => getComputedStyle(p).pointerEvents === 'none' && vis(p));
    // A shape an svg draws, painted under a point: its colour when it has one it hides everything with, else a picture.
    const drawnFill = (n, el) => {
      if (!(window.SVGGeometryElement && n instanceof SVGGeometryElement) || el.closest('svg') || n.closest('defs,clipPath,mask,pattern,symbol')) return null;
      const s = getComputedStyle(n);
      if (s.fill === 'none' || !+s.fillOpacity || s.visibility === 'hidden' || (/^[a-z]+\\(/i.test(s.fill) && !/^url/i.test(s.fill) && !alpha(s.fill))) return null;
      let o = +s.fillOpacity; for (let k = n; k && k instanceof SVGElement; k = k.parentElement) o *= +getComputedStyle(k).opacity;
      return !/^url/i.test(s.fill) && o === 1 && alpha(s.fill) === 1 ? { color: s.fill } : { photo: true };
    };
    // An svg a pointer passes through is in no list either: kept by the example it is in, one of an icon's size left out.
    const drawings = new Map();
    for (const g of document.querySelectorAll('svg')) {
      if (g.parentElement?.closest('svg') || getComputedStyle(g).pointerEvents !== 'none' || !vis(g)) continue;
      const b = g.getBoundingClientRect(); if (b.width < 40 || b.height < 20) continue;
      const c = g.closest('[data-dse-case]'); drawings.set(c, [...(drawings.get(c) ?? []), g]);
    }
    const drawnUnder = (el, x, y) => (drawings.get(el.closest('[data-dse-case]')) ?? []).some((g) => {
      const b = g.getBoundingClientRect();
      if (g.contains(el) || x < b.left || x > b.right || y < b.top || y > b.bottom) return false;
      return [...g.querySelectorAll('path,rect,circle,ellipse,polygon')].some((n) => { if (!drawnFill(n, el)) return false; const m = n.getScreenCTM(); try { return !!m && n.isPointInFill(new DOMPoint(x, y).matrixTransform(m.inverse())); } catch { return false; } });
    });
    const putIn = ${putIn.toString()};
    // Words of a component an example puts inside another, in a colour of its own, while the example tries an option of
    // the one around it: that one takes the option's look and what is put in it keeps its own, a pair the check made.
    // What a component puts inside itself is its own to colour, and is judged as any of its parts.
    const givenPart = (el, from) => {
      const c = el.closest('[data-dse-case]');
      if (!c || !(c.getAttribute('data-dse-case') || '').includes('=')) return false;
      let part = null; for (let n = el; n && n !== c; n = up(n)) if (n.nodeType === 1 && n.shadowRoot && n.assignedSlot && n.getRootNode() === c.getRootNode()) part = n;
      const place = part ? part.assignedSlot : putIn(el, c);
      return !!place && getComputedStyle(from).color !== getComputedStyle(place).color;
    };
    const heldOff = (el) => { for (let n = el; n && n.nodeType === 1; n = up(n)) if (n !== el && n.shadowRoot && n.disabled === true) return true; return false; };
    // Two examples on one page of them are two pages: a picture fixed over the window in one is behind no other's words.
    const sameExample = (a, b) => { const c = b.closest('[data-dse-case]'); return !c || a.closest('[data-dse-case]') === c; };
    // Whether an element that takes no box of its own (display: contents, a slot with its own words) still draws words.
    const textShown = (el) => { const s = getComputedStyle(el); if (s.display !== 'contents' || s.visibility === 'hidden') return false; for (let n = el; n && n.nodeType === 1; n = up(n)) { const p = getComputedStyle(n); if (p.display === 'none' || +p.opacity === 0) return false; } return [...el.childNodes].some((n) => { if (n.nodeType !== 3 || !n.textContent.trim()) return false; const g = document.createRange(); g.selectNodeContents(n); const r = g.getBoundingClientRect(); return r.width > 0 && r.height > 0; }); };
    // A ::before or ::after that covers its element and paints a picture or a gradient.
    const pictureCover = (n) => { const r = n.getBoundingClientRect(); return ['::after', '::before'].some((ps) => { const p = getComputedStyle(n, ps); return !!p && p.content !== 'none' && p.display !== 'none' && +p.opacity !== 0 && p.backgroundImage !== 'none' && parseFloat(p.width) >= r.width - 2 && parseFloat(p.height) >= r.height - 2; }); };
    const paints = (n, el, above) => {
      if (painted && (painted.photo || solid(painted.g))) return;   // nothing under it shows
      const s = getComputedStyle(n);
      if (pictureCover(n) || (n !== el && n.matches(PICTURES))) { painted = { photo: true }; return; }
      if (n === el || s.backgroundImage === 'none' || s.backgroundClip === 'text' || s.webkitBackgroundClip === 'text') return;
      const g = fills(s) ? readGradients(s.backgroundImage) : null;
      painted = g && !painted ? { on: n, g, above } : { photo: true };
    };
    // The backgrounds behind an element, nearest first: its own, then its ancestors' up to the first opaque one.
    const ancestorLayers = (el) => { const layers = []; let node = el; while (node && node.nodeType===1) { const b = getComputedStyle(node).backgroundColor; paints(node, el, layers.length); layers.push(b); if (alpha(b) === 1) break; node = up(node); } return layers; };
    // A ::before or ::after that covers its element and paints a background: a layer laid over the element's own
    // background (::after over ::before, as they paint).
    const coverOf = (n) => { const r = n.getBoundingClientRect(); return ['::after', '::before'].map((ps) => { const p = getComputedStyle(n, ps); if (!p || p.content === 'none' || p.display === 'none' || alpha(p.backgroundColor) === 0) return null; const fits = Math.abs(parseFloat(p.width) - r.width) < 2 && Math.abs(parseFloat(p.height) - r.height) < 2; const inset = /absolute|fixed/.test(p.position) && p.top === '0px' && p.left === '0px' && p.right === '0px' && p.bottom === '0px'; return fits || inset ? p.backgroundColor : null; }).filter(Boolean); };
    // What is painted behind the text where it sits: the elements under its middle in paint order, a sibling laid
    // under it by its position included, and a ::before that covers one; not only its ancestors. Off screen, it is
    // scrolled into view first; where nothing can be read there (a bar stuck over it), its ancestors as before.
    const back = { x: scrollX, y: scrollY };
    // Everything under a point in paint order, the parts inside each component before the element that holds them.
    const stackAt = (x, y) => { const open = (root) => root.elementsFromPoint(x, y).filter((e) => e.getRootNode() === root).flatMap((e) => (e.shadowRoot ? [...open(e.shadowRoot), e] : [e])); return open(document); };
    // A component's own parts are met twice where the page's content lies between them: each is taken where it is met
    // first, and what holds an element is always under it, whatever part of the same component lies over it.
    const under = (el, x, y) => {
      const stack = [...new Set(stackAt(x, y))], mine = el.closest('[data-dse-case]');
      for (let n = el; n && n.nodeType === 1; n = up(n)) {
        const at = stack.indexOf(n);
        if (at >= 0) {
          const holds = []; for (let h = up(n); h && h.nodeType === 1; h = up(h)) { const k = stack.indexOf(h); if (k >= 0 && k < at) holds.push(h); }
          const list = [n, ...holds, ...stack.slice(at + 1)].filter((e) => { const c = mine && e.closest('[data-dse-case]'); return !c || c === mine; });
          // An example of a variant for a dark surface stands on that surface, though a margin of its own draws its words past the edge.
          if (mine && !list.includes(mine) && alpha(getComputedStyle(mine).backgroundColor) === 1) { let k = list.length; while (k && !mine.contains(list[k - 1])) k--; list.splice(k, 0, mine); }
          return list;
        }
        if (getComputedStyle(n).display !== 'contents') return null;
      }
      return null;
    };
    // Shown to no one: at no opacity, or in a box folded to nothing that hides what is over (a closed dialog kept at no size).
    const foldedAway = (el) => { for (let n = el; n && n.nodeType === 1; n = up(n)) { const s = getComputedStyle(n); if (+s.opacity === 0) return true; if (/hidden|clip/.test(s.overflowX + s.overflowY) && s.display !== 'inline' && s.display !== 'contents') { const r = n.getBoundingClientRect(); if (!r.width || !r.height) return true; } } return false; };
    // drawn: where the words are drawn, the slot they are put in when a component takes them.
    const layersAt = (el, drawn = el) => {
      const tn = [...el.childNodes].find(n => n.nodeType===3 && n.textContent.trim());
      if (!tn || !document.elementsFromPoint) return ancestorLayers(drawn);
      const range = document.createRange(); range.selectNodeContents(tn);
      let rr = range.getBoundingClientRect();
      if (!rr.width || !rr.height) return ancestorLayers(drawn);
      if (rr.top < 0 || rr.left < 0 || rr.bottom > innerHeight || rr.right > innerWidth) { el.scrollIntoView({ block: 'center', inline: 'center' }); rr = range.getBoundingClientRect(); }
      const stack = under(drawn, rr.left + rr.width / 2, rr.top + rr.height / 2);
      if (!stack) return ancestorLayers(drawn);
      const layers = [];
      for (const n of stack) {
        for (const c of coverOf(n)) { layers.push(c); if (alpha(c) === 1) return layers; }
        const shape = drawnFill(n, drawn);
        if (shape && shape.color) { layers.push(shape.color); return layers; }
        if (shape) { painted = { photo: true }; continue; }
        const b = getComputedStyle(n).backgroundColor; paints(n, drawn, layers.length); layers.push(b); if (alpha(b) === 1) return layers;
      }
      // Past the edge of the page's body (words in a row that scrolls), the window is painted with the body's own background.
      if (!stack.includes(document.body) && !alpha(getComputedStyle(document.documentElement).backgroundColor) && document.body) { paints(document.body, drawn, layers.length); layers.push(getComputedStyle(document.body).backgroundColor); }
      return layers;
    };
    for (const el of scope) {
      if (seen.has(el)) continue; seen.add(el);
      // Text in a disabled control is exempt (WCAG 1.4.3) wherever in the control it sits: <button disabled><span>.
      const drawsWords = textShown(el);
      if (!(vis(el) || drawsWords) || disabled(el) || el.closest(':disabled,[aria-disabled="true"]')) continue;
      // Text a shadow root holds is the host's to draw (attachShadow, then its text): it is measured with the host.
      // Text put in a component's slot is drawn where the slot is, in the colour and size of what is around the slot
      // (a button's words take the button's colour, not the page's); text no slot takes is not drawn at all.
      const own = [...[...el.childNodes].filter((n) => !el.shadowRoot || n.assignedSlot), ...(el.shadowRoot ? [...el.shadowRoot.childNodes] : [])].filter(n => n.nodeType===3);
      const hasText = own.some(n => n.textContent.trim());
      if (!hasText) continue;
      if (unseen(el)) continue;
      // The label of a control that is disabled is part of an inactive component, and exempt as the control is.
      if (labelsDisabled(el)) continue;
      const from = own.find((n) => n.textContent.trim()).assignedSlot || el;
      // So are the words of a disabled button put in its slot. Words at no opacity are not shown: a label that waits for a
      // hover is read when it is.
      if (from !== el && from.closest(':disabled,[aria-disabled="true"]')) continue;
      // And the link or button a page puts in a component that is itself disabled (a row, its link inside).
      if (heldOff(el)) continue;
      if (foldedAway(from)) continue;
      const cs = getComputedStyle(from);
      painted = null;
      const layers = layersAt(el, from);
      const cls = (el.className && typeof el.className==='string') ? '.'+el.className.trim().split(/\\s+/).join('.') : '';
      const text = own.map(n=>n.textContent).join(' ').trim();
      // A glyph or two a name replaces (an "X" in a button named "Close") is drawn but never read as words.
      if (text.length <= 2) { const n = el.closest('[aria-label],[aria-labelledby]'); const nm = n ? (n.getAttribute('aria-label') || String(n.getAttribute('aria-labelledby') || '').split(/\\s+/).map((i) => document.getElementById(i)?.textContent || '').join(' ')) : null; if (nm && !nm.toLowerCase().includes(text.toLowerCase())) continue; }
      // What changes what is drawn: the opacity of the element and of everything around it, a text shadow (it sits
      // behind the letters, so they are read against it), and a gradient behind it, read from its colour stops.
      let opacity = 1; for (let n = from; n && n.nodeType === 1; n = up(n)) opacity *= +getComputedStyle(n).opacity;
      const sh = cs.textShadow && cs.textShadow !== 'none' ? (cs.textShadow.match(/[a-z]+\\([^)]+\\)/) || [])[0] || null : null;
      const bi = cs.backgroundImage && cs.backgroundImage !== 'none' ? cs.backgroundImage : null;
      // One whose colours cannot be told, or that fills only a part of the box, is read from the pixels like a photo.
      const mine = bi && fills(cs) ? readGradients(bi) : null, behind = bi || (painted && painted.photo) ? null : painted, gradient = mine || (behind && behind.g);
      const at = el.getBoundingClientRect(), mx = at.left + at.width / 2, my = at.top + at.height / 2;
      // A picture under the text that shows through: its own background is no gradient that hides what is below.
      const over = !(bi && !gradient) && !(mine && solid(mine)) && ((painted && (painted.photo || !!mine)) || ghosts.some((p) => { const r = p.getBoundingClientRect(); return !p.contains(el) && sameExample(p, el) && mx >= r.left && mx <= r.right && my >= r.top && my <= r.bottom; }) || drawnUnder(el, mx, my));
      textEls.push({
        desc: (el.tagName.toLowerCase() + (el.id?('#'+el.id):'') + cls).slice(0,80) + ownerOf(el),
        text: text.slice(0,40),
        color: cs.color, bgLayers: layers,
        fontSize: parseFloat(cs.fontSize) || 16, fontWeight: cs.fontWeight,
        bgImage: (!!bi && !gradient) || over,   // no colour to measure on until its pixels are read
        // Marked, so its pixels can be read after the sweep (pixel-contrast.mjs).
        ...(over ? { over: true } : {}),
        ...((bi && !gradient) || over ? { px: (el.setAttribute('data-dse-px', String(nth.px + textEls.length)), nth.px + textEls.length) } : {}),
        ...(gradient ? { gradient: gradient.stops, gradientJoins: gradient.joins, ...(gradient.at ? { gradientAt: gradient.at } : {}), ...(behind ? { gradientUnder: behind.above } : {}), ...gradientSpan(behind ? behind.on : el, gradient, own) } : {}),
        ...(opacity < 1 ? { opacity } : {}),
        ...(sh ? { shadow: sh } : {}),
        ...(givenPart(el, from) ? { given: true } : {}),
        ...(el.closest('[aria-hidden="true"]') ? { hidden: true } : {}),
      });
    }
    scrollTo(back.x, back.y);   // where the page was before any text was scrolled into view
    // A placeholder on show is text (WCAG 1.4.3): its own colour against the field.
    for (const el of scope) {
      if (!el.matches || !el.matches('input[placeholder],textarea[placeholder]') || !el.getAttribute('placeholder').trim() || el.value || !vis(el) || el.closest(':disabled,[aria-disabled="true"]')) continue;
      const ps = getComputedStyle(el, '::placeholder'), cs = getComputedStyle(el);
      const layers = ancestorLayers(el);
      const cls = (el.className && typeof el.className==='string') ? '.'+el.className.trim().split(/\\s+/).join('.') : '';
      textEls.push({ desc: (el.tagName.toLowerCase() + (el.id?('#'+el.id):'') + cls).slice(0,80) + '::placeholder' + ownerOf(el), text: el.getAttribute('placeholder').trim().slice(0,40),
        color: ps.color, bgLayers: layers, fontSize: parseFloat(ps.fontSize || cs.fontSize) || 16, fontWeight: ps.fontWeight || cs.fontWeight, bgImage: !!(cs.backgroundImage && cs.backgroundImage !== 'none') });
    }
    // Icons that carry meaning: the only content of a control, or named themselves (role="img", aria-label, a <title>).
    // Their colour: an svg's painted fill or stroke, a masked icon's background, an icon font's text colour.
    const iconEls = [];
    const CONTROL = 'a[href],button,[role=button],[role=link],[role=tab],[role=menuitem],[role=switch]';
    for (const el of scope) {
      const svg = el.tagName && el.tagName.toLowerCase() === 'svg' && !el.parentElement?.closest('svg');
      const mcs = getComputedStyle(el), mask = (mcs.maskImage && mcs.maskImage !== 'none') || (mcs.webkitMaskImage && mcs.webkitMaskImage !== 'none');
      if (!(svg || mask) || !vis(el) || disabled(el) || el.closest('[disabled],[aria-disabled="true"]')) continue;
      if (foldedAway(el)) continue;
      const ctl = el.closest(CONTROL);
      const words = ctl && [...ctl.querySelectorAll('*'), ctl].some((n) => [...n.childNodes].some((t) => t.nodeType === 3 && t.textContent.trim()) && vis(n));
      const named = el.getAttribute('role') === 'img' || el.hasAttribute('aria-label') || !!(svg && el.querySelector(':scope > title'));
      if (!(named || (ctl && !words))) continue;
      let color = null;
      if (mask) color = mcs.backgroundColor;
      else {
        // A sprite icon (<use href="#icon-x">) is painted from its symbol: a fill or stroke written there, else what the
        // <use> passes down (currentColor its text colour).
        const paint = (v, ctx) => (!v || v === 'none' || /^url/.test(v) ? null : /^currentcolor$/i.test(v) ? getComputedStyle(ctx).color : v);
        const SHAPES = 'path,circle,rect,ellipse,line,polyline,polygon,text';
        for (const sh of el.querySelectorAll(SHAPES + ',use')) {
          if (sh.tagName.toLowerCase() === 'use') {
            const ref = document.getElementById(String(sh.getAttribute('href') || sh.getAttribute('xlink:href') || '').replace(/^#/, ''));
            const inner = ref ? [...ref.querySelectorAll(SHAPES)] : [];
            const own = (n, a) => { for (let x = n; x && x !== ref?.parentElement; x = x.parentElement) { const v = x.getAttribute(a) || (x.style && x.style.getPropertyValue(a)); if (v && v !== 'inherit') return v; } return null; };
            const uc = getComputedStyle(sh);
            for (const n of inner) { const f = own(n, 'fill'), st = own(n, 'stroke'); color = f ? paint(f, sh) : st ? paint(st, sh) : (paint(uc.fill, sh) || paint(uc.stroke, sh)); if (color) break; }
          } else { const c = getComputedStyle(sh); color = paint(c.fill, sh) || paint(c.stroke, sh); }
          if (color) break;
        }
        if (!color) { const c = getComputedStyle(el); color = (c.fill && c.fill !== 'none' && !/^url/.test(c.fill)) ? c.fill : c.color; }
      }
      // Up through what draws it, out of the web component it is in (an icon's own, inside a button's), never only to the
      // edge of its shadow root, where the page behind would be taken for the button's fill.
      const layers = []; let node = mask ? up(el) : el;
      // What lies under it where it sits, a field its button is laid over included, as for words.
      let ir = el.getBoundingClientRect();
      if (ir.top < 0 || ir.left < 0 || ir.bottom > innerHeight || ir.right > innerWidth) { el.scrollIntoView({ block: 'center', inline: 'center' }); ir = el.getBoundingClientRect(); }
      const below = document.elementsFromPoint ? under(el, ir.left + ir.width / 2, ir.top + ir.height / 2) : null;
      if (below) {
        read: for (const n of below) {
          if (n === el && mask) continue;
          for (const c of n === el ? [] : coverOf(n)) { layers.push(c); if (alpha(c) === 1) break read; }
          const b = getComputedStyle(n).backgroundColor; layers.push(b);
          if (alpha(b) === 1) break;
        }
        node = null;
      }
      while (node && node.nodeType===1) {
        const b = getComputedStyle(node).backgroundColor; layers.push(b);
        if (alpha(b) === 1) break;
        node = up(node);
      }
      const host = ctl || el;
      const cls = (host.className && typeof host.className==='string') ? '.'+host.className.trim().split(/\\s+/).join('.') : '';
      iconEls.push({ desc: (host.tagName.toLowerCase() + (host.id?('#'+host.id):'') + cls).slice(0,80) + ownerOf(host), color, bgLayers: layers, bgImage: false });
    }
    scrollTo(back.x, back.y);
    let noFocus = [], faintFocus = [], thinFocus = [], ariaState = [], notKeyboard = [], pointer = 0, judged = [];
    if (${doFocus ? 'true' : 'false'}) {
      const STATE_MAP = ${JSON.stringify(stateMap || {})};
      const stateWords = Object.keys(STATE_MAP);
      const stateHeard = ${stateHeard.toString()};
      const INTERACTIVE = 'a[href],button,input:not([type=hidden]),select,textarea,[tabindex],[role=button],[role=link],[role=checkbox],[role=radio],[role=switch],[role=tab],[role=menuitem],[role=option],[role=combobox],[role=slider]';
      const NATIVE_FOCUSABLE = 'a[href],button,input:not([type=hidden]),select,textarea';
      const IROLES = ['button','link','checkbox','radio','switch','tab','menuitem','option','combobox','slider'];
      for (const el of scope) {
        // A native checkbox or radio hidden under the part that draws it (opacity 0, beside its circle or track) is still
        // the control the keyboard reaches: its focus is judged by that part.
        const shown = vis(el);
        const hiddenNative = !shown && el.matches('input[type=checkbox],input[type=radio]') && (() => { const st = getComputedStyle(el); return st.display !== 'none' && st.visibility !== 'hidden' && !!el.parentElement && vis(el.parentElement); })();
        if (!shown && !hiddenNative) continue;
        const desc = (el.tagName.toLowerCase()+(el.id?('#'+el.id):'')).slice(0,60);
        const role = el.getAttribute('role');
        const isInteractive = el.matches(INTERACTIVE);
        const interactiveRole = role && IROLES.includes(role);
        // A container a script moves the focus to (a dialog, a panel with tabindex="-1") is no control to reach with Tab.
        // Nor is one with no role (a <dialog>, a <main> a skip link lands on), unless it looks like something to press.
        const container = !interactiveRole && !el.matches(NATIVE_FOCUSABLE) && el.getAttribute('tabindex') === '-1' && (!!role || getComputedStyle(el).cursor !== 'pointer');
        // 3. Visible focus — does focusing change the look, and is that change actually visible?
        if (!disabled(el) && !container && el.matches('a[href],button,input:not([type=hidden]),select,textarea,[tabindex],[role=button],[role=link]')) {
          judged.push((desc + ownerOf(el)).slice(0, 120));
          // A focus style may be an outline, a shadow, a border, a background change, an underline,
          // or drawn on ::before / ::after: every one of those counts as a visible change.
          // An outline's colour counts only while an outline is drawn (a ring kept transparent at rest that takes a colour on focus).
          const ring = (x) => (x.outlineStyle !== 'none' && parseFloat(x.outlineWidth) > 0 ? x.outlineColor : '');
          const look = (s, pb, pa) => [s.outlineStyle, s.outlineWidth, ring(s), s.boxShadow, s.borderColor, s.borderWidth, s.backgroundColor, s.textDecorationLine,
            pb.outlineStyle, ring(pb), pb.boxShadow, pb.borderColor, pb.backgroundColor, pb.opacity, pa.outlineStyle, ring(pa), pa.boxShadow, pa.borderColor, pa.backgroundColor, pa.opacity].join('|');
          // The box that holds only this control (a field's frame around its borderless input) may show the focus
          // for it (:focus-within): up to two levels up, while no other Tab stop is inside. A part the Tab key never
          // reaches (a clear button with tabindex="-1", one not shown until there is a value) is not another stop.
          const stops = (p) => Array.prototype.filter.call(p.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,[tabindex]'), (k) => k === el || (k.tabIndex >= 0 && !k.disabled && k.getClientRects().length > 0)).length;
          const boxes = []; for (let p = el.parentElement, i = 0; p && i < 2 && stops(p) === 1; p = p.parentElement, i++) boxes.push(p);
          const boxState = (p) => { const s = getComputedStyle(p); return { key: [s.outlineStyle, s.outlineWidth, s.outlineColor, s.boxShadow, s.borderColor, s.backgroundColor].join('|'), outline: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 ? s.outlineColor : '', ow: parseFloat(s.outlineWidth) || 0, shadow: s.boxShadow, border: s.borderTopColor, bw: parseFloat(s.borderTopWidth) || 0, bg: s.backgroundColor }; };
          // A focus style that eases in (a frame whose border colour takes 0.15s) is read where it ends, as a keyboard
          // user sees it once it has drawn, and its rest where the easing back ends: the transitions a focus or a blur
          // starts, on the control and its frame, are finished before either is read.
          const settle = () => { for (const x of [el, ...boxes]) { try { for (const an of x.getAnimations({ subtree: x === el })) if (typeof CSSTransition !== 'undefined' && an instanceof CSSTransition) an.finish(); } catch (e) {} } };
          // The element the keyboard is already on (the page's first Tab) is let go first, so its look before is its rest;
          // a control let go before (by focusing another) may still be easing back: settled too.
          if (${ACTIVE} === el) { try { el.blur(); } catch(e){} }
          settle();
          const b = getComputedStyle(el); const pseudoAt = (s) => ['::before', '::after'].map((w) => { const p = getComputedStyle(el, w); return { w, outline: p.outlineStyle !== 'none' && parseFloat(p.outlineWidth) > 0 ? p.outlineColor : null, border: p.borderTopColor, shadow: p.boxShadow, bg: p.backgroundColor }; });
          const before = look(b, getComputedStyle(el, '::before'), getComputedStyle(el, '::after')); const pseudoBefore = pseudoAt();
          const boxBefore = boxes.map(boxState);
          // The parts beside it in the box that holds only this control (a radio's circle, a switch's track, drawn next to
          // the native input they stand for): what shows its focus may be one of them (input:focus-visible + .circle).
          // So may what follows it, which a rule like input:focus-visible + .track draws, even when its box holds another
          // control too (a switch whose label has a tip button): each later sibling that holds no control, with its insides.
          const CTRL = 'a[href],button,input:not([type=hidden]),select,textarea,[tabindex]';
          const follows = []; for (let k = el.nextElementSibling; k && follows.length < 30; k = k.nextElementSibling) { if (k.matches(CTRL) || k.querySelector(CTRL)) continue; follows.push(k, ...k.querySelectorAll('*')); }
          const parts = [...new Set([...follows, ...(boxes.length ? Array.prototype.filter.call(boxes[boxes.length - 1].querySelectorAll('*'), (k) => k !== el && !el.contains(k) && !k.contains(el)) : [])])].slice(0, 30);
          const partState = (k) => { const x = boxState(k); const pa = getComputedStyle(k, '::after'), pb = getComputedStyle(k, '::before'); x.key += '|' + [pb.outlineStyle, pb.outlineColor, pb.boxShadow, pb.borderColor, pa.outlineStyle, pa.outlineColor, pa.boxShadow, pa.borderColor].join('|'); x.offset = parseFloat(getComputedStyle(k).outlineOffset || '0'); return x; };
          const partBefore = parts.map(partState);
          try { el.focus(); } catch(e){}
          settle(); for (const k of parts) { try { for (const an of k.getAnimations()) if (typeof CSSTransition !== 'undefined' && an instanceof CSSTransition) an.finish(); } catch (e) {} }
          // A control that does not take the focus here (inside an inert thumbnail) shows none to judge.
          const took = ${ACTIVE} === el;
          const a = getComputedStyle(el); const after = look(a, getComputedStyle(el, '::before'), getComputedStyle(el, '::after'));
          const boxAfter = boxes.map(boxState);
          const changedBox = boxAfter.findIndex((x, i) => x.key !== boxBefore[i].key);
          const partAfter = parts.map(partState);
          const changedPart = partAfter.findIndex((x, i) => x.key !== partBefore[i].key);
          // A hidden control's own ring is never seen: only what changes around it counts.
          const same = before === after || !shown;
          // A shadow ring may have several layers (a white gap, then a coloured ring): each colour is kept, and the
          // ring counts as seen when one of them stands out.
          const shadowLayers = (v) => v.split(/,(?![^(]*\\))/).map((l) => { const m = l.match(/(?:rgba?|hsla?|hwb|lab|lch|oklch|oklab|color)\\([^)]+\\)/); const lens = l.replace(/[a-z]+\\([^)]+\\)/g, '').match(/-?[\\d.]+px/g) || []; return { color: m ? m[0] : null, px: Math.max(parseFloat(lens[2] || '0'), parseFloat(lens[3] || '0')) }; }).filter((l) => l.color);
          // What surrounds a box: the first opaque background from it up (its own, or its parent's for a ring outside it).
          // A ring whose surroundings include a background image (a photo, a pattern): marked, so what is around it is read
          // from the pixels after the sweep (pixel-contrast.mjs ringGrounds), with the control not focused.
          const onImage = (node) => { for (let n = node; n && n.nodeType === 1; n = up(n)) { const cs = getComputedStyle(n); if (cs.backgroundImage && cs.backgroundImage !== 'none' && !/gradient\\(/.test(cs.backgroundImage)) return true; if (alpha(cs.backgroundColor) === 1) return false; } return false; };
          const ringOn = (node, measured) => { if (!onImage(measured)) return {}; const i = nth.ring + faintFocus.length; node.setAttribute('data-dse-ring', String(i)); return { ring: i }; };
          const layersFrom = (node) => { const out = []; while (node && node.nodeType===1) { const bg = getComputedStyle(node).backgroundColor; out.push(bg); if (alpha(bg) === 1) break; node = up(node); } return out; };
          if (!took) { /* nothing to judge */ }
          else if (same && changedBox < 0 && changedPart >= 0) {
            // A part beside it shows the focus (its circle, its track): measured as a ring on the control is.
            const was = partBefore[changedPart], is = partAfter[changedPart], part = parts[changedPart];
            let ind = null, px = null, outside = false;
            if (is.outline && is.outline !== was.outline) { ind = [is.outline]; px = is.ow; outside = is.offset >= 0; }
            else if (is.shadow !== was.shadow && is.shadow !== 'none') { const ls = shadowLayers(is.shadow); ind = ls.length ? ls.map((l) => l.color) : null; px = ls.length ? Math.max(...ls.map((l) => l.px)) : null; outside = !/inset/.test(is.shadow); }
            else if (is.border !== was.border) { ind = [is.border]; px = is.bw; }
            else if (is.bg !== was.bg) { ind = [is.bg]; }
            if (px != null && px < 2) thinFocus.push({ desc: desc + ownerOf(el), px: Math.round(px * 10) / 10 });
            if (ind) faintFocus.push({ desc: desc + ownerOf(el), colors: ind, ...(givenPart(el, el) ? { given: true } : {}), bgLayers: layersFrom(outside && up(part) ? up(part) : part), ...ringOn(part, outside && up(part) ? up(part) : part) });
          }
          else if (same && changedBox >= 0) {
            // Its frame shows the focus (WCAG 2.4.7 takes an indicator around the control): what changed on the frame is
            // measured as a ring on the control is, against what surrounds the frame (1.4.11) and for its thickness.
            const was = boxBefore[changedBox], is = boxAfter[changedBox], frame = boxes[changedBox];
            let ind = null, px = null;
            if (is.outline && is.outline !== was.outline) { ind = [is.outline]; px = is.ow; }
            else if (is.shadow !== was.shadow && is.shadow !== 'none') { const ls = shadowLayers(is.shadow); ind = ls.length ? ls.map((l) => l.color) : null; px = ls.length ? Math.max(...ls.map((l) => l.px)) : null; }
            else if (is.border !== was.border) { ind = [is.border]; px = is.bw; }
            else if (is.bg !== was.bg) { ind = [is.bg]; }
            if (px != null && px < 2) thinFocus.push({ desc: desc + ownerOf(el), px: Math.round(px * 10) / 10 });
            if (ind) faintFocus.push({ desc: desc + ownerOf(el), colors: ind, ...(givenPart(el, el) ? { given: true } : {}), bgLayers: layersFrom(up(frame) || frame), ...ringOn(frame, up(frame) || frame) });
          }
          else if (same) { noFocus.push(desc + ownerOf(el)); }
          else {
            // Something changed — capture the focus-indicator colour + its background so Node can
            // check it is perceivable (WCAG 1.4.11, >= 3:1). A ring that "changes" but is nearly the
            // same colour as its background is still invisible to a keyboard user.
            let ind = null, outside = false, px = null;
            if (a.outlineStyle !== 'none' && parseFloat(a.outlineWidth) > 0 && (a.outlineColor !== b.outlineColor || a.outlineStyle !== b.outlineStyle || a.outlineWidth !== b.outlineWidth)) { ind = [a.outlineColor]; outside = parseFloat(a.outlineOffset || '0') >= 0; px = parseFloat(a.outlineWidth); }
            else if (a.boxShadow !== b.boxShadow && a.boxShadow !== 'none') { const ls = shadowLayers(a.boxShadow); ind = ls.length ? ls.map((l) => l.color) : null; outside = !/inset/.test(a.boxShadow); px = ls.length ? Math.max(...ls.map((l) => l.px)) : null; }
            else if (a.borderColor !== b.borderColor) { ind = [a.borderColor]; px = parseFloat(a.borderTopWidth); }
            else if (a.outlineStyle !== 'none' && parseFloat(a.outlineWidth) > 0) { ind = [a.outlineColor]; outside = parseFloat(a.outlineOffset || '0') >= 0; px = parseFloat(a.outlineWidth); }
            else {
              // A ring drawn on ::before / ::after: the part of it that changed is measured, against the element.
              const now = pseudoAt();
              for (let i = 0; i < 2 && !ind; i++) {
                const was = pseudoBefore[i], is = now[i];
                if (is.outline && is.outline !== was.outline) ind = [is.outline];
                else if (is.shadow !== was.shadow && is.shadow !== 'none') ind = shadowLayers(is.shadow).map((l) => l.color);
                else if (is.border !== was.border) ind = [is.border];
                else if (is.bg !== was.bg) ind = [is.bg];
              }
            }
            // WCAG 2.4.13 (AAA, advisory): a focus indicator at least 2 CSS pixels thick.
            // The browser's own ring (outline-style: auto) is drawn by the browser, not by this width.
            if (px != null && px < 2 && a.outlineStyle !== 'auto') thinFocus.push({ desc: desc + ownerOf(el), px: Math.round(px * 10) / 10 });
            // The browser's own ring (outline-style: auto) is drawn in two tones so it shows on any background.
            // A ring drawn outside the element sits on what surrounds it: measure against the parent.
            if (ind && a.outlineStyle !== 'auto') faintFocus.push({ desc: desc + ownerOf(el), colors: ind, ...(givenPart(el, el) ? { given: true } : {}), bgLayers: layersFrom(outside && up(el) ? up(el) : el), ...ringOn(el, outside && up(el) ? up(el) : el) });
          }
          try { el.blur(); } catch(e){}
          settle();
        }
        // A shortcut for the pointer alone (hidden from assistive technology and out of the Tab order, as the arrows that
        // scroll a tab list): nothing to announce and nothing for the keyboard. One hidden from only one of the two is judged.
        // Nor is one a component took out of both on purpose, its row being the one control (a menu's item around a link).
        const row = /^(none|presentation)$/.test(role || '') && el.getAttribute('tabindex') === '-1' ? el.parentElement?.closest('[role]:not([role=none]):not([role=presentation])') : null;
        const inRow = !!row && (IROLES.concat('menuitemcheckbox', 'menuitemradio', 'treeitem').includes(row.getAttribute('role')) || (row.getAttribute('role') === 'listitem' && row.parentElement?.matches('[data-dse-case]')));
        const pointerOnly = inRow || !!el.closest('[aria-hidden="true"]') && el.getAttribute('tabindex') === '-1';
        // 4. State communicated ONLY by a CSS class — a state word in the class list with no
        //    matching aria/native state, so assistive tech never hears the state.
        if ((isInteractive || role) && !pointerOnly) {
          const tokens = ((el.className && typeof el.className==='string') ? el.className.toLowerCase() : '').split(/[\\s_-]+/).filter(Boolean);
          for (const w of stateWords) {
            if (!tokens.includes(w)) continue;
            if (!stateHeard(el, STATE_MAP[w])) { ariaState.push((desc+' .'+w).slice(0,70) + ownerOf(el)); break; }
          }
        }
        // 5. Keyboard reachability — an interactive control that cannot be reached by keyboard.
        if ((interactiveRole || isInteractive) && !disabled(el) && !pointerOnly && !container) {
          const ti = el.getAttribute('tabindex');
          const tabStop = (n) => (n.matches(NATIVE_FOCUSABLE) ? n.getAttribute('tabindex') !== '-1' : (n.getAttribute('tabindex') !== null && Number(n.getAttribute('tabindex')) >= 0));
          // A composite (a radio group, a tab list, a menu) has one Tab stop and its arrow keys for the rest: an option
          // left out of the Tab order there is reached through the group, when the group has a stop at all.
          const group = el.closest('[role=radiogroup],[role=tablist],[role=listbox],[role=menu],[role=menubar],[role=tree],[role=grid],[role=treegrid],[role=toolbar]');
          // Its items are known by their role, or by their tag where the role is on the cell around each (a calendar's days).
          const roving = !!group && group !== el && [...group.querySelectorAll(role ? '[role]' : el.localName)].some((n) => n !== el && n.getAttribute('role') === role && tabStop(n));
          // A set's own item (a tree's, a menu's) drawn by itself, one component to a case: its set gives it its stop.
          const apart = !group && /^(treeitem|option|tab|menuitem|menuitemcheckbox|menuitemradio)$/.test(role || '') && !!el.closest('[data-dse-case]');
          // A menu takes the focus when it opens and gives each item a tabindex to move it to: none is a Tab stop of its own.
          const inMenu = !!group && group.matches('[role=menu]') && /^menuitem/.test(role || '') && el.getAttribute('tabindex') === '-1';
          const focusable = tabStop(el) || roving || apart || inMenu;
          if (!focusable) notKeyboard.push((desc+(role?('[role='+role+']'):'')).slice(0,70) + ownerOf(el));
        }
      }
      // What a script makes clickable and Tab never reaches. Its handler is read where a framework keeps it (an
      // onclick, React's props, Vue's invokers); one only Chrome's listeners show is marked for Node to ask (pointer).
      const ANY_FOCUSABLE = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex],[contenteditable=""],[contenteditable=true]';
      const handles = (el) => typeof el.onclick === 'function' || el.hasAttribute('onclick') || Object.keys(el).some((k) => (k.indexOf('__reactProps$') === 0 && el[k] && (el[k].onClick || el[k].onMouseDown || el[k].onPointerDown)) || (k === '_vei' && el[k] && (el[k].onClick || el[k].onMousedown || el[k].onPointerdown)));
      const bare = (el) => {
        if (el === document.body || el === document.documentElement || el.matches('.dse-case,#dse-harness') || el.matches(INTERACTIVE) || el.matches('label,option,svg *')) return false;
        if (IROLES.includes(el.getAttribute('role'))) return false;
        if (el.parentElement && el.parentElement.closest(INTERACTIVE + ',label')) return false;   // a part of a control: the control takes the keys
        if (el.querySelector(ANY_FOCUSABLE)) return false;   // a card around its own link or button: the keyboard uses that
        const cls = typeof el.className === 'string' ? el.className : '';
        if (/backdrop|overlay|scrim|underlay/i.test(cls)) return false;   // a dialog's backdrop: Escape closes it
        const st = getComputedStyle(el), r = el.getBoundingClientRect();
        if (st.position === 'fixed' && r.width * r.height > innerWidth * innerHeight / 2) return false;
        return true;
      };
      let marked = nth.click;
      for (const el of scope) {
        if (el.nodeType !== 1 || !vis(el) || disabled(el) || !bare(el)) continue;
        const d = (el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + ((el.className && typeof el.className === 'string' && el.className.trim()) ? '.' + el.className.trim().split(/\\s+/).join('.') : '')).slice(0, 80);
        if (handles(el)) notKeyboard.push(d + ' (a script handles its clicks, but Tab never reaches it)' + ownerOf(el));
        else if (marked < 150 && getComputedStyle(el).cursor === 'pointer' && (!el.parentElement || getComputedStyle(el.parentElement).cursor !== 'pointer')) { el.setAttribute('data-dse-click', String(marked++)); el.__dseDesc = d + ' (a script handles its clicks, but Tab never reaches it)' + ownerOf(el); }
      }
      pointer = marked - nth.click;
    }
    return { textEls, iconEls, noFocus, faintFocus, thinFocus, ariaState, notKeyboard, pointer, judged, scanned: rootEls.length };
  })()`;
  if (!part) return read;
  return `(() => {
    const mine = window.__dseAway.slice(${from}, ${to}).map((a) => a.c);
    const partRoots = (roots) => [...mine.flatMap((c) => roots.flatMap((s) => [...(c.matches(s) ? [c] : []), ...c.querySelectorAll(s)])), ...(${from} ? [] : [...document.querySelectorAll(roots.join(','))].filter((e) => !e.closest('[data-dse-case]')))];
    for (const c of mine) c.style.removeProperty('content-visibility');
    try { return ${read}; } finally { for (const c of mine) c.style.setProperty('content-visibility', 'hidden', 'important'); }
  })()`;
}

// The role each component should render as, from the committed contract.authored.json
// (components[name].semantics: { element, aria: { role } }). The explicit role wins over the element.
const IMPLICIT_ROLE = { button: 'button', a: 'link', select: 'combobox', textarea: 'textbox', nav: 'navigation', ul: 'list', ol: 'list', li: 'listitem', dialog: 'dialog', img: 'img', table: 'table', form: 'form', main: 'main', header: 'banner', footer: 'contentinfo', h1: 'heading', h2: 'heading', h3: 'heading', h4: 'heading', h5: 'heading', h6: 'heading', 'input[type=checkbox]': 'checkbox', 'input[type=radio]': 'radio', 'input[type=range]': 'slider', input: 'textbox' };
export function contractSemantics(ROOT, cfg = {}) {
  const out = {};
  let doc;
  try { doc = JSON.parse(readFileSync(resolve(ROOT, cfg.contracts?.authored ?? 'contract.authored.json'), 'utf8')); } catch { return out; }
  for (const [name, c] of Object.entries(doc?.components ?? {})) {
    const s = c?.semantics;
    if (!s) continue;
    const role = s.aria?.role ?? IMPLICIT_ROLE[String(s.element ?? '').toLowerCase()] ?? null;
    if (role) out[name] = String(role).toLowerCase();
  }
  return out;
}
// Figma accessibility annotations as checkable facts. An annotation is free text; the facts it states
// in a recognisable form are kept, one per clause (a line, or a sentence ending in ". " or ";"):
//   role: button              the role a screen reader announces
//   aria-label: Close         the accessible name (also "accessible name", "screen reader label")
//   heading level 2 · H2      a heading and its level
//   alt: A red chart          an image's text alternative
// Composite roles from spec tooling are read as what they mean: togglebutton is a button with
// aria-pressed, textinput a text box. Anything else stays a note for people.
const ROLE_WORDS = { textinput: 'textbox', searchinput: 'searchbox', iconbutton: 'button', disclosure: 'button', expander: 'button' };
export function roleOf(word) {
  const w = String(word ?? '').trim().toLowerCase().replace(/["'“”]/g, '');
  if (w === 'togglebutton') return { role: 'button', pressed: true };
  return { role: ROLE_WORDS[w] ?? w };
}
export function annotationFacts(annotations = []) {
  const f = {};
  const clauses = (annotations ?? []).flatMap((a) => String(a?.label ?? a?.labelMarkdown ?? '').replace(/[*_`]/g, '').split(/\n|;|\.\s+/));
  const value = (v) => v.trim().replace(/^["'“]|["'”.]$/g, '').trim();
  for (const c of clauses) {
    const kv = c.match(/^\s*([^:=]+?)\s*[:=]\s*(.+)$/);
    const key = kv ? kv[1].trim().toLowerCase() : '';
    if (key === 'role' && partRoleOf(value(kv[2]))) { f.part = partRoleOf(value(kv[2])); continue; }   // a part's role (label, errormessage): behaviour-contract.mjs checks it
    if (key === 'role') { const r = roleOf(value(kv[2])); if (r.role) f.role = r.role; if (r.pressed) f.pressed = true; continue; }
    if (/^(aria-label|accessible name|screen reader label)$/.test(key)) { f.name = value(kv[2]); continue; }
    if (/^(alt|alt text)$/.test(key)) { f.name ??= value(kv[2]); f.role ??= 'img'; continue; }
    const heading = c.match(/\bheading(?:\s+level)?\s*[:=]?\s*(?:h)?([1-6])\b/i) ?? c.match(/(?:^|\s)[Hh]([1-6])\b/);
    if (heading) { f.level = Number(heading[1]); f.role ??= 'heading'; }
  }
  return f;
}
// From the component-props snapshot: { component: { facts, layers: [{ layer, facts }] } }. Facts on
// the component node, and on its inner layers (layerAnnotations) when the capture recorded them.
// What each Figma annotation on a component feeds, so a designer can tell a note is used: the role it states (what that
// role owes, tried in the browser), a spoken name or alt text and a heading level (checked against what it renders), a
// part's role on a layer, a behaviour (Escape closes, arrow keys move, Enter and Space activate). Every note also reaches
// the agents as design intent. entry: the component's snapshot entry ({ annotations, layerAnnotations }).
// → [{ text, layer?, uses: [what it feeds], sc: [criteria] }]
// cats, cfg: the annotation categories (annotation-categories.mjs). A note in a design-intent category is no check's: it
// is listed with its kind and no use, for the agents only.
export function annotationUses(entry = {}, { cats = null, cfg = {} } = {}) {
  const out = [];
  const one = (a, layer, nodeId) => {
    const text = String(a?.label ?? a?.labelMarkdown ?? '').trim();
    if (!text) return;
    const kind = noteKind(a, nodeId, cats, cfg);
    if (!isRequirement(a, nodeId, cats, cfg)) { out.push({ text, ...(layer ? { layer } : {}), uses: [], sc: [], kind }); return; }
    const f = annotationFacts([a]), uses = [], sc = [];
    if (f.part && layer) { uses.push(`the role of its "${layer}" part (${f.part}), checked in the browser`); sc.push('1.3.1'); }
    else if (f.part) { uses.push(`a part's role (${f.part}), checked once it sits on the layer of that part`); }
    if (f.role && /\brole\s*[:=]/i.test(text)) { uses.push(`its role (${f.role}${f.pressed ? ', a toggle' : ''}): what that role owes is tried in the browser`); sc.push('4.1.2', '2.1.1'); }
    if (f.name) { uses.push(`its spoken name ("${f.name}"), checked against what it renders`); sc.push('4.1.2', '1.1.1'); }
    if (f.level) { uses.push(`its heading level (${f.level}), checked against what it renders`); sc.push('1.3.1'); }
    for (const b of annotatedBehaviours([a])) { uses.push(`a behaviour (${b.says}), tried in the browser`); sc.push('2.1.1'); }
    out.push({ text, ...(layer ? { layer } : {}), uses, sc: [...new Set(sc)], kind });
  };
  for (const a of entry.annotations ?? []) one(a, null, entry.nodeId);
  for (const l of entry.layerAnnotations ?? []) for (const a of l.annotations ?? []) one(a, l.layer, l.nodeId);
  return out;
}
export function annotationFactsFor(ROOT, cfg = {}) {
  let snap;
  try { snap = JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.compPropsSnapshot ?? 'figma-component-props.snapshot.json'), 'utf8')); } catch { return {}; }
  const cats = loadCategories(ROOT, cfg);   // a note in a design-intent category states nothing to check
  const out = {};
  for (const [name, v0] of Object.entries(snap)) {
    if (name.startsWith('_') || !v0 || typeof v0 !== 'object') continue;
    const v = requirementEntry(v0, cats, cfg);
    const facts = annotationFacts(v.annotations ?? []);
    const layers = (v.layerAnnotations ?? []).map((l) => ({ layer: l.layer, facts: annotationFacts(l.annotations ?? []) })).filter((l) => Object.keys(l.facts).length);
    if (Object.keys(facts).length || layers.length) out[name] = { facts, layers };
  }
  return out;
}
// What the rendered node says against the annotation's facts, as readable differences.
export function annotationMismatches(f, got) {
  const out = [];
  if (f.role && got.role && !sameRole(got.role, f.role)) out.push(`Figma says role "${f.role}", it renders as "${got.role}"`);
  if (f.pressed && got.pressed == null) out.push('Figma says it is a toggle button, it has no aria-pressed');
  if (f.name && String(got.name ?? '').trim().toLowerCase() !== f.name.toLowerCase()) out.push(`Figma says its name is "${f.name}", it is announced as "${got.name ?? ''}"`);
  if (f.level && got.level != null && Number(got.level) !== f.level) out.push(`Figma says heading level ${f.level}, it renders as level ${got.level}`);
  return out;
}
// The page is loaded: its own document, not the about:blank a new target starts on (which already reports
// readyState "complete", so a slow navigation would be checked as an empty page), and waitFor when set.
export function pageLoadedExpression(waitFor = null) {
  return `location.href !== "about:blank" && document.readyState === "complete"${waitFor ? ` && !!document.querySelector(${JSON.stringify(waitFor)})` : ''}`;
}

// One deeper check at a time. A check that throws (the browser slow to answer, a page that changed under it)
// is tried once more with its partial findings removed; if it fails again it is listed in `unfinished` and
// reported as not checked, never silently clean. DSE_A11Y_TIMES=1 prints how long each one took (to find a slow one).
export function makeStep(findings, unfinished, label, onStep = null) {
  let n = 0;
  return async (fn) => {
    const no = ++n, t0 = Date.now();
    onStep?.(no);
    for (let attempt = 0; attempt < 2; attempt++) {
      const before = findings.length;
      try { await fn(); if (process.env.DSE_A11Y_TIMES) console.error(`[a11y time] ${label} step ${no}: ${Date.now() - t0}ms`); return; } catch (e) {
        findings.length = before;
        if (process.env.DSE_A11Y_TIMES) console.error(`[a11y fail] ${label} step ${no} attempt ${attempt}: ${Date.now() - t0}ms ${String(e?.message ?? e).slice(0, 200)}`);
        if (attempt === 1) unfinished.push(`${label}: deeper check ${no} (${String(e?.message ?? e).slice(0, 80)})`);
      }
    }
  };
}

// Chrome's accessibility tree names a few roles differently from ARIA.
// presentation and none are one role (ARIA 1.1 named it none); Chrome reports either as "none", and a plain element
// with no role of its own (generic) holds no meaning either, as presentation asks.
export const sameRole = (got, want) => got === want || (want === 'img' && got === 'image') || (want === 'textbox' && got === 'searchbox')
  || (/^(presentation|none)$/.test(want) && /^(presentation|none|generic)$/.test(got));   // a plain element means nothing either
// The same equivalences, to look a role up in Chrome's tree (Accessibility.queryAXTree) by the name an annotation uses.
const AX_ROLE_ALIASES = { img: ['image'], textbox: ['searchbox'] };
// The controls a wrapper can hold, for a note that names no role (a name, a heading level, a pressed state).
const WRAPPED_CONTROL = 'button,input:not([type=hidden]),select,textarea,a[href],summary,[role]:not([role=presentation]):not([role=none]):not([role=group])';

// What a role requires, checked on up to 20 rendered instances of a component. Returns the
// problems as short sentences. A toggle button is clicked to see aria-pressed change, then clicked
// back. A state is read from the instance's classes and attributes (error or invalid, selected or
// active, disabled), the same words the capture and the control center use.
export function roleContractExpression(selector, role, { pressed = false } = {}) {
  return `(() => {
    let els; try { els = [...document.querySelectorAll(${JSON.stringify(selector)})].slice(0, 20); } catch { return []; }
    const role = ${JSON.stringify(role)}, pressedRole = ${JSON.stringify(!!pressed)};
    const out = new Set();
    const words = (el) => ((el.className && typeof el.className === 'string') ? el.className.toLowerCase() : '').split(/[\\s_-]+/).concat(String(el.getAttribute('data-state') || '').toLowerCase());
    const has = (el, ...w) => words(el).some((x) => w.includes(x));
    const named = (el) => !!((el.labels && el.labels.length) || (el.getAttribute('aria-label') || '').trim() || el.getAttribute('aria-labelledby') || (el.getAttribute('title') || '').trim());
    const idsExist = (v, el) => String(v || '').trim().split(/\\s+/).filter(Boolean).every((id) => (el.getRootNode().getElementById ? el.getRootNode() : document).getElementById(id));
    for (const el of els) {
      if (has(el, 'disabled') && !(el.disabled === true || el.getAttribute('aria-disabled') === 'true' || el.querySelector('[disabled],[aria-disabled="true"]')))
        out.add('looks disabled but is not disabled or aria-disabled');
      if (role === 'button' && pressedRole) {
        if (!el.hasAttribute('aria-pressed')) { out.add('is a toggle button without aria-pressed'); continue; }
        const before = el.getAttribute('aria-pressed');
        try { el.click(); } catch (e) {}
        const after = el.getAttribute('aria-pressed');
        if (after === before) out.add('aria-pressed does not change when clicked');
        else { try { el.click(); } catch (e) {} }
      }
      if (role === 'checkbox' || role === 'radio' || role === 'switch') {
        const input = el.matches('input') ? el : el.querySelector('input[type=checkbox],input[type=radio]');
        const aria = el.matches('[role=' + role + ']') ? el : el.querySelector('[role=' + role + ']');
        const control = input || aria;
        if (!control) out.add('has no ' + role + ' control (a native input, or role="' + role + '" with aria-checked)');
        else {
          if (!input && !control.hasAttribute('aria-checked')) out.add('role="' + role + '" without aria-checked');
          if (role === 'switch' && input && input.getAttribute('role') !== 'switch' && !aria) out.add('a switch should expose role="switch"');
          const labelled = named(control) || (input && input.closest('label')) || (el.matches('label') && el.contains(control));
          if (!labelled && !(control.textContent || '').trim()) out.add('its ' + role + ' has no label');
        }
      }
      if (role === 'textbox' || role === 'searchbox' || role === 'combobox') {
        const field = el.matches('input,textarea,select,[role=textbox],[role=searchbox],[role=combobox]') ? el : el.querySelector('input,textarea,select,[role=textbox],[role=searchbox],[role=combobox]');
        if (!field) { out.add('has no text field'); continue; }
        if (!named(field)) out.add('its field has no label');
        if (field.hasAttribute('aria-describedby') && !idsExist(field.getAttribute('aria-describedby'), field)) out.add('aria-describedby points to an element that does not exist');
        if (has(el, 'error', 'invalid') || has(field, 'error', 'invalid')) {
          if (field.getAttribute('aria-invalid') !== 'true') out.add('in its error state the field has no aria-invalid="true"');
          if (!field.getAttribute('aria-describedby')) {
            // A message on show that is not linked, or no message at all: an error shown only by a colour or a border
            // is not read out and not seen by everyone (WCAG 1.4.1, 3.3.1). The design owes the message.
            const shows = (x) => { const st = getComputedStyle(x); if (st.display === 'none' || st.visibility === 'hidden') return false; const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
            const words = [...el.querySelectorAll('*')].filter((x) => !x.children.length && x !== field && !x.closest('label > input') && shows(x) && (x.textContent || '').trim() && !(field.labels && [...field.labels].some((l) => l.contains(x) && l.textContent.trim() === x.textContent.trim())));
            out.add(words.length || el.querySelector('[role=alert],[aria-live]') ? 'in its error state the field is not linked to its message (aria-describedby)'
              : 'in its error state the error is shown only by its look: there is no message to read (WCAG 3.3.1). The design needs an error message part, linked to the field with aria-describedby (send it back to Figma)');
          }
        }
      }
      if (role === 'tab' || role === 'tablist') {
        const tabs = role === 'tab' ? [el] : [...el.querySelectorAll('[role=tab]')];
        if (role === 'tablist' && !tabs.length) out.add('has no role="tab" items');
        for (const t of tabs) {
          if (!t.matches('[role=tab]')) { out.add('is not exposed as role="tab"'); continue; }
          if (!t.closest('[role=tablist]')) out.add('a tab outside a role="tablist"');
          if ((has(t, 'selected', 'active', 'current') || t.getAttribute('aria-current')) && t.getAttribute('aria-selected') !== 'true') out.add('the selected tab has no aria-selected="true"');
        }
      }
    }
    return [...out];
  })()`;
}

// Deeper checks measured in the page (pure expression builders; exported for tests).
//   targets(): interactive controls under 24×24 with another control inside the 24px circle (2.5.8);
//              inline links in running text and disabled controls are exempt.
//   clipped(): text boxes whose content overflows a hidden/clipped box (for the 1.4.12 comparison).
//   moving():  elements that still transition or animate (for the prefers-reduced-motion pass).
// One trigger of a dialog or menu, in three phases: 'open' clicks it (a link does not navigate, a form does
// not submit), 'opened' says what appeared, 'after' (once Escape is pressed) says whether it closed and where the
// focus is. 'close' clicks it again when Escape left it open.
export function openerExpression(i, phase) {
  return `(() => {
    const vis = (el) => { const s = getComputedStyle(el); if (s.display==='none'||s.visibility==='hidden'||+s.opacity===0) return false; const r = el.getBoundingClientRect(); return r.width>0 && r.height>0; };
    const desc = (el) => (el.tagName.toLowerCase() + (el.id?('#'+el.id):'') + ((el.className && typeof el.className==='string') ? '.'+el.className.trim().split(/\\s+/).join('.') : '')).slice(0,80);
    const POP = 'dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true],[role=menu],[role=listbox]';
    const el = document.querySelector('[data-design-system-engine-opener="${i}"]');
    const w = window, phase = ${JSON.stringify(phase)};
    if (!el) return null;
    const ctl = () => { const id = el.getAttribute('aria-controls'), at = el.getRootNode(); return id ? (at.getElementById ? at : document).getElementById(id.split(/\\s+/)[0]) : null; };
    if (phase === 'open') {
      w.__dseBefore = new Set([...document.querySelectorAll(POP)].filter(vis));
      w.__dseCtlShown = !!(ctl() && vis(ctl()));
      w.__dseExpanded = el.getAttribute('aria-expanded') === 'true';
      w.__dseNav = (e) => { if (e.target && e.target.closest && e.target.closest('a[href]')) e.preventDefault(); };
      w.__dseSubmit = (e) => e.preventDefault();
      w.addEventListener('click', w.__dseNav, true); document.addEventListener('submit', w.__dseSubmit, true);   // before the page's own handlers, which still run
      el.focus(); el.click();
      return true;
    }
    if (phase === 'opened') {
      const pop = [...document.querySelectorAll(POP)].filter(vis).find((p) => !w.__dseBefore.has(p) && !p.contains(el));
      const c = ctl(), shown = c && !w.__dseCtlShown && vis(c) ? c : null;
      w.__dseOpened = pop || shown || null;
      if (!w.__dseOpened && !(el.getAttribute('aria-expanded') === 'true' && !w.__dseExpanded)) return null;
      // A part that opens in its place (an accordion's panel, a "show more") covers nothing and asks for no Escape: only
      // what is laid over the page does, or what its trigger says is a dialog or a menu (aria-haspopup).
      const over = (p) => { for (let n = p; n && !n.contains(el); n = (${DRAWN_IN})(n)) if (/absolute|fixed/.test(getComputedStyle(n).position) || n.matches(':popover-open')) return true; return false; };
      if (!pop && !/^(?!false$)./.test(el.getAttribute('aria-haspopup') || '') && !(shown && over(shown))) { w.__dseOpened = null; return null; }
      return w.__dseOpened ? (w.__dseOpened.getAttribute('role') || w.__dseOpened.tagName.toLowerCase()) + ' ' + desc(w.__dseOpened) : 'what it controls';
    }
    if (phase === 'after') {
      const o = w.__dseOpened;
      const closed = (!o || !o.isConnected || !vis(o) || (o.tagName === 'DIALOG' && !o.open)) && el.getAttribute('aria-expanded') !== 'true';
      const a = ${ACTIVE};
      return { closed, back: a === el || el.contains(a), at: a && a !== document.body ? desc(a) : '' };
    }
    if (phase === 'close') el.click();
    if (phase === 'close' || phase === 'done') { w.removeEventListener('click', w.__dseNav, true); document.removeEventListener('submit', w.__dseSubmit, true); }
    return true;
  })()`;
}

// A component shown only after an action (a modal opened by a "Show modal" button, a dropdown, a popover, a toast) is
// opened before it is checked, in four phases: 'list' marks the controls that may open it, those whose words
// name the component first, then the ones that say they open something (aria-haspopup, aria-expanded, aria-controls),
// then the rest, never one inside the component, one that submits a form, or one whose words delete, send, save or
// sign out (unless they name the component); 'press' presses one (a link does not navigate, a form does not submit);
// 'shown' says the component the press showed; 'done' takes the guards away.
export function revealWords(names = []) {
  return names.map((n) => String(n).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_.]+/g, ' ').toLowerCase().trim().split(/\s+/).filter(Boolean)).filter((w) => w.length);
}
export function revealExpression(roots, words, phase, k = 0) {
  return `(() => {
    const roots = ${JSON.stringify(roots ?? [])}, words = ${JSON.stringify(words ?? [])}, phase = ${JSON.stringify(phase)}, w = window;
    const vis = (el) => { const s = getComputedStyle(el); if (s.display==='none'||s.visibility==='hidden'||+s.opacity===0) return false; const r = el.getBoundingClientRect(); return r.width>0 && r.height>0; };
    const q = (s) => { try { return [...document.querySelectorAll(s)]; } catch { return []; } };
    const label = (el) => (el.getAttribute('aria-label') || el.textContent || el.value || el.title || '').trim().replace(/\\s+/g, ' ').slice(0, 60);
    if (phase === 'shown') { const el = roots.flatMap(q).find(vis); return el ? (el.getAttribute('role') || el.tagName.toLowerCase()) : null; }
    if (phase === 'list') {
      const inside = (el) => roots.some((s) => { try { return !!el.closest(s); } catch { return false; } });
      const RISKY = /\\b(delete|remove|log ?out|sign ?out|submit|save|send|pay|buy|purchase|reset|clear|discard|cancel|close|dismiss|apagar|eliminar|remover|sair|enviar|guardar|cancelar|fechar)\\b/i;
      const names = (t) => words.some((ws) => ws.every((x) => t.includes(x))) ? 4 : words.some((ws) => t.includes(ws[ws.length - 1])) ? 3 : 0;
      const opens = (el) => el.hasAttribute('aria-haspopup') || el.hasAttribute('aria-controls') || el.getAttribute('aria-expanded') === 'false' ? 2 : 0;
      const list = [...new Set(q('button, [role=button], [aria-haspopup], [aria-expanded=false], summary, input[type=button], a[href^="#"]'))]
        .filter((el) => vis(el) && !el.disabled && el.getAttribute('aria-disabled') !== 'true' && !inside(el) && !(el.type === 'submit' && el.form))
        .map((el, i) => { const t = label(el).toLowerCase(); return { el, t, s: names(t) + opens(el) + (/\\b(show|open|view|toggle|more|menu|mostrar|abrir|ver)\\b/.test(t) ? 1 : 0), i }; })
        .filter((c) => c.s >= 3 || !RISKY.test(c.t))
        .sort((a, b) => b.s - a.s || a.i - b.i).slice(0, 8);
      q('[data-design-system-engine-reveal]').forEach((e) => e.removeAttribute('data-design-system-engine-reveal'));
      return list.map((c, n) => { c.el.setAttribute('data-design-system-engine-reveal', String(n)); return label(c.el) || c.el.tagName.toLowerCase(); });
    }
    if (phase === 'press') {
      const el = document.querySelector('[data-design-system-engine-reveal="${Number(k) || 0}"]');
      if (!el) return false;
      if (!w.__dseRevealNav) {
        w.__dseRevealNav = (e) => { if (e.target && e.target.closest && e.target.closest('a[href]:not([href^="#"])')) e.preventDefault(); };
        w.__dseRevealSubmit = (e) => e.preventDefault();
        w.addEventListener('click', w.__dseRevealNav, true); document.addEventListener('submit', w.__dseRevealSubmit, true);
      }
      el.focus(); el.click();
      return true;
    }
    if (phase === 'done' && w.__dseRevealNav) { w.removeEventListener('click', w.__dseRevealNav, true); document.removeEventListener('submit', w.__dseRevealSubmit, true); w.__dseRevealNav = null; }
    return true;
  })()`;
}

// An id that a label (for), a table cell (headers), an input's list or an aria reference points at, used by more than
// one element on the page: the reference goes to the first one, which may be another copy of the component (a
// thumbnail, a second instance), so clicking the label ticks a box elsewhere and a screen reader reads the wrong name.
// axe-core's duplicate-id-aria looks at aria references only; this covers each kind, with or without axe.
// → ['input#a.box (its id is on 2 elements: label "Label" points at another one, outside this component)', …]
export const ID_REF_ATTRS = ['for', 'headers', 'list', 'aria-labelledby', 'aria-describedby', 'aria-controls', 'aria-owns', 'aria-errormessage', 'aria-activedescendant', 'aria-details', 'aria-flowto'];
export function dupRefExpression(roots, stage = null) {
  return `(() => {
    const roots = ${JSON.stringify(roots)}, stage = ${JSON.stringify(stage)}, attrs = ${JSON.stringify(ID_REF_ATTRS)};
    const rootEls = roots ? roots.flatMap(s => { try { return [...document.querySelectorAll(s)]; } catch { return []; } }) : [document.body];
    let all = [...new Set(rootEls.flatMap(r => [r, ...r.querySelectorAll('*')]))];
    if (stage) all = all.filter(el => el.closest(stage));
    // An id counts among those of its own page or shadow root: each component may use the same one inside itself.
    const counts = new Map(); for (const el of document.querySelectorAll('[id]')) { const at = el.getRootNode(); if (!counts.has(at)) counts.set(at, new Map()); const c = counts.get(at); c.set(el.id, (c.get(el.id) || 0) + 1); }
    const desc = (el) => (el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + ((el.className && typeof el.className === 'string' && el.className.trim()) ? '.' + el.className.trim().split(/\\s+/).join('.') : '')).slice(0, 80);
    const words = (el) => { const t = (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 30); return el.tagName.toLowerCase() + (t ? ' "' + t + '"' : ''); };
    const out = [], said = new Set();
    for (const el of all) for (const a of attrs) {
      const v = el.getAttribute(a); if (!v) continue;
      for (const id of v.trim().split(/\\s+/)) {
        const n = counts.get(el.getRootNode())?.get(id) || 0; if (n < 2 || said.has(id)) continue;
        said.add(id);
        const copies = [...document.querySelectorAll('[id="' + CSS.escape(id) + '"]')].filter((c) => c.getRootNode() === el.getRootNode());
        const box = (stage && el.closest(stage)) || rootEls.find(r => r.contains(el)) || document.body;
        const own = copies.find(c => box.contains(c)) || copies[0];
        const wrong = copies[0] !== own;
        out.push(desc(own) + ' (its id is on ' + n + ' elements: ' + words(el) + ' [' + a + '] points at ' + (wrong ? 'another one, outside this component' : 'this one only because it comes first') + ')');
      }
    }
    return out;
  })()`;
}

// stage: where the components are drawn on a page that also uses them for its own controls (the control center's
// previews). The checks that press keys or click (composites, widgets, openers) act only there: an arrow key on the
// page's own switch would change the component it shows, and every check after it would judge that one.
export function deepSweepExpression(roots, what, stage = null) {
  return `(() => {
    const roots = ${JSON.stringify(roots)};
    const rootEls = roots ? roots.flatMap(s => { try { return [...document.querySelectorAll(s)]; } catch { return []; } }) : [document.body];
    const stage = ${JSON.stringify(stage)};
    const all = roots ? [...new Set(rootEls.flatMap(r => [r, ...r.querySelectorAll('*')]))] : [...document.body.querySelectorAll('*')];   // roots may nest: each element once
    const scope = stage && ['composites', 'widgets', 'openers'].includes(${JSON.stringify(what)}) ? all.filter((el) => el.closest(stage)) : all;
    const vis = (el) => { const s = getComputedStyle(el); if (s.display==='none'||s.visibility==='hidden'||+s.opacity===0) return false; const r = el.getBoundingClientRect(); return r.width>0 && r.height>0; };
    const desc = (el) => (el.tagName.toLowerCase() + (el.id?('#'+el.id):'') + ((el.className && typeof el.className==='string') ? '.'+el.className.trim().split(/\\s+/).join('.') : '')).slice(0,80);
    // The design-system component an element sits in (the innermost root around it), so a bare "button" says where it is.
    const ownerOf = (el) => { if (!roots) return ''; let best = null, depth = -1; for (const s of roots) { let r; try { r = el.closest(s); } catch (e) { continue; } if (!r) continue; let d = 0; for (let n = r; n; n = n.parentElement) d++; if (d > depth) { depth = d; best = s; } } return best ? ' in ' + best : ''; };
    const hostOff = ${HOST_OFF}, unseen = ${UNSEEN};
    const what = ${JSON.stringify(what)};
    if (what === 'targets') {
      // WCAG 2.5.8: a target under 24 by 24 pixels passes only when a 24px circle on its centre touches no other target
      // and no other small target's circle. One between 24 and 44 is said as advice for touch screens (2.5.5, AAA).
      const SEL = 'a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=link],[role=checkbox],[role=radio],[role=switch],[role=tab],[role=menuitem],[role=option],[tabindex]:not([tabindex="-1"])';
      const all = [...new Set(scope.filter(el => el.matches(SEL) && vis(el) && !(el.getAttribute('tabindex') === '-1' && el.closest('[aria-hidden="true"]')) && !unseen(el) && !hostOff(el) && !el.disabled && el.getAttribute('aria-disabled')!=='true'))];
      const rects = all.map(el => el.getBoundingClientRect());
      const inText = (el) => el.tagName === 'A' && el.closest('p,li,td,dd') && (el.closest('p,li,td,dd').textContent.trim().length > el.textContent.trim().length + 10);   // a link inside running text
      const byLabel = (el) => el.tagName === 'INPUT' && el.labels && [...el.labels].some(l => { const lr = l.getBoundingClientRect(); return lr.width >= 24 && lr.height >= 24; });   // its label is the target
      const small = all.map((el, i) => rects[i].width < 24 || rects[i].height < 24);
      const centre = (r) => [r.left + r.width / 2, r.top + r.height / 2];
      const box = (el) => { for (let n = el; n; n = n.parentElement || (n.getRootNode() || {}).host) if (n.matches('.dse-case')) return n; return null; };
      // As tall as its picture's words when the picture did not load: its size is not known.
      const unloaded = (el) => !el.textContent.trim() && [...el.querySelectorAll('img')].some((im) => !im.naturalWidth);
      const out = [], roomy = new Map();
      all.forEach((el, i) => {
        const r = rects[i];
        if (inText(el) || byLabel(el) || unloaded(el)) return;
        // Two examples of a component drawn at the same place (a dialog's close button) are never on a page together.
        const own = (j) => j !== i && box(all[j]) === box(el) && !all[j].contains(el) && !el.contains(all[j]);
        if (!small[i]) {
          if (r.width < 44 || r.height < 44) { const k = desc(el) + ownerOf(el) + '|' + Math.round(r.width) + '×' + Math.round(r.height); roomy.set(k, (roomy.get(k) || 0) + 1); }
          return;
        }
        const [cx, cy] = centre(r);
        const touches = rects.some((o, j) => own(j) && Math.hypot(Math.max(o.left - cx, 0, cx - o.right), Math.max(o.top - cy, 0, cy - o.bottom)) < 12);
        const circles = rects.some((o, j) => own(j) && small[j] && (() => { const [ox, oy] = centre(o); return Math.hypot(ox - cx, oy - cy) < 24; })());
        if (touches || circles) out.push({ desc: desc(el) + ownerOf(el), size: Math.round(r.width) + '×' + Math.round(r.height) });
      });
      return { small: out, roomy: [...roomy].map(([k, n]) => ({ desc: k.split('|')[0], size: k.split('|')[1], places: n })) };
    }
    if (what === 'widgets') {
      // Controls built from a non-native element (a div with role=button): each is marked so Node
      // can focus it and press Enter or Space. Native controls handle the keys themselves.
      const SEL = '[role=button],[role=link],[role=checkbox],[role=switch],[role=tab],[role=menuitem],[role=option],[role=radio]';
      const NATIVE = 'button,a[href],input,select,textarea,summary';
      // With a modal dialog open, only what is in it is there to press.
      const modal = ${OPEN_MODAL};
      return scope.filter(el => el.matches(SEL) && !el.matches(NATIVE) && vis(el) && !hostOff(el) && (!modal || modal.contains(el)) && el.getAttribute('aria-disabled') !== 'true').slice(0, 60)
        .map((el, i) => { el.setAttribute('data-design-system-engine-kbd', String(i)); return { i, role: el.getAttribute('role'), desc: desc(el) }; });
    }
    if (what === 'composites') {
      // ARIA composite widgets move focus between their items with the arrow keys (radio groups,
      // tab lists, menus, list boxes). Native radio buttons do it themselves.
      const ITEM = { radiogroup: '[role=radio]', tablist: '[role=tab]', menu: '[role=menuitem]', menubar: '[role=menuitem]', listbox: '[role=option]' };
      return scope.filter(el => ITEM[el.getAttribute('role')] && vis(el)).slice(0, 30).map((el, i) => {
        const items = [...el.querySelectorAll(ITEM[el.getAttribute('role')])].filter(x => vis(x) && !x.matches('input'));
        if (items.length < 2) return null;
        el.setAttribute('data-design-system-engine-group', String(i));
        return { i, role: el.getAttribute('role'), desc: desc(el), items: items.length };
      }).filter(Boolean);
    }
    if (what === 'obscured') {
      // WCAG 2.4.11: the focused element must not be entirely hidden by other content (a sticky
      // header, a banner). Its centre and four inner corners are all covered by something else.
      const el = ${ACTIVE};
      if (!el || el === document.body) return null;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight) return null;
      // Another example of the engine's own page (an open dialog drawn beside it) covers it here and nowhere else.
      const mine = el.closest('.dse-case'), elsewhere = (t) => !!mine && !!t.closest('.dse-case') && t.closest('.dse-case') !== mine;
      const pts = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 1, r.top + 1], [r.right - 1, r.top + 1], [r.left + 1, r.bottom - 1], [r.right - 1, r.bottom - 1]];
      const hidden = pts.every(([x, y]) => { const t = document.elementFromPoint(x, y); return t && t !== el && !el.contains(t) && !t.contains(el) && !elsewhere(t); });
      return hidden ? desc(el) : null;
    }
    if (what === 'clipped') {
      // Text cut off by its box (hidden, clipped, an ellipsis), or spilling out of a box that does not grow onto what is
      // next to it. A box that scrolls keeps its text reachable.
      const out = [];
      for (const el of scope) {
        if (!vis(el)) continue;
        if (![...el.childNodes].some(n => n.nodeType===3 && n.textContent.trim())) continue;
        const s = getComputedStyle(el);
        if (!(el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)) continue;
        const hides = /hidden|clip/.test(s.overflowX + s.overflowY) || s.textOverflow === 'ellipsis';
        // A line set closer than its font is tall runs past its own box by a sliver of empty space, and reaches no neighbour.
        if (!hides && el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight - el.clientHeight < parseFloat(s.fontSize) / 2) continue;
        if (hides) out.push(desc(el));
        else if (!/auto|scroll/.test(s.overflowX + s.overflowY) && s.display !== 'inline' && el.clientHeight > 0) out.push(desc(el) + ' (spills over what is next to it)');
      }
      return out;
    }
    if (what === 'narrow') {
      // WCAG 1.4.10 per component: on a 320px screen, the narrowest each one can be (min-content, as nothing around it
      // asks for more). Content that needs two dimensions (a data table, a picture, code) is left out, as WCAG does.
      const EXEMPT = 'table,[role=table],[role=grid],[role=treegrid],img,video,canvas,svg,pre,code,iframe,map,[role=img],[role=application]';
      const out = [];
      for (const s of roots || []) {
        let n = 0, all = [];
        try { all = [...document.querySelectorAll(s)]; } catch (e) { continue; }
        for (const el of all) {
          if (n >= 5) break;
          if (!vis(el) || el.closest(EXEMPT)) continue;
          n++;
          if (/^inline$/.test(getComputedStyle(el).display) || el.getBoundingClientRect().width <= innerWidth + 1) continue;
          const was = el.getAttribute('style');
          el.style.setProperty('flex', 'none', 'important'); el.style.setProperty('width', 'min-content', 'important'); el.style.setProperty('min-width', '0', 'important'); el.style.setProperty('max-width', 'none', 'important');
          const min = el.getBoundingClientRect().width;
          // What is wide in it may stand in an area of its own that scrolls sideways (a board, a table's frame): given the
          // screen's width, nothing runs past it, so the page never scrolls.
          let holds = false;
          if (min > innerWidth + 1) { el.style.setProperty('width', innerWidth + 'px', 'important'); holds = /auto|scroll/.test(getComputedStyle(el).overflowX) || el.getBoundingClientRect().width <= innerWidth + 1 && el.scrollWidth > 0 && el.scrollWidth <= innerWidth + 1; }
          if (was === null) el.removeAttribute('style'); else el.setAttribute('style', was);
          if (min > innerWidth + 1 && !holds) { out.push({ el: desc(el), sel: s, width: Math.round(min) }); break; }
        }
      }
      return out;
    }
    if (what === 'moving') {
      const out = [];
      const secs = (v) => Math.max(0, ...String(v).split(',').map(x => (x.trim().endsWith('ms') ? parseFloat(x) / 1000 : parseFloat(x)) || 0));
      // WCAG's motion animation (2.3.3) is movement, a change of place, size or shape: a colour, an opacity, a shadow or a blur that
      // eases in is not one. "all" counts where a state of the element changes something that moves, or that cannot be read.
      const still = (p) => /^(--|color$|background($|-color|-image)|border($|(-(top|right|bottom|left|block|inline)(-(start|end))?)?-(color|style)$)|outline|(box|text)-shadow$|opacity$|fill|stroke($|-opacity|-width)|(backdrop-)?filter$|visibility$|text-decoration|text-emphasis|caret-color$|accent-color$|display$|overlay$|content-visibility$|z-index$|cursor$|pointer-events$)/.test(p);
      const STATE = /::?(hover|focus-visible|focus-within|focus|active|checked|disabled|target|popover-open)\\b|\\[(open|aria-expanded|aria-selected|aria-checked|aria-pressed|aria-hidden|data-state)[^\\]]*\\]|\\.[\\w-]*(?:is|has|open|opened|active|expanded|collapsed|closed|visible|hidden|show|shown|selected|checked)(?![A-Za-z])[\\w-]*/g;
      const sheets = new Map();
      // Each style sheet is read once, however many components share it: read again for every one of thousands of roots,
      // this check never ended on a page of all of a library's examples.
      const sheetRules = (sh) => {
        if (sheets.has(sh)) return sheets.get(sh);
        const found = { rules: [], unread: false };
        const walk = (list) => { for (const r of list) { if (r.selectorText && [...r.style].some((p) => !still(p) && !/^(background|border-(?!.*radius|spacing))/.test(p))) for (const one of r.selectorText.split(/,(?![^(]*\\))/)) { const rest = one.replace(STATE, '').trim(); if (rest !== one.trim()) found.rules.push(rest.replace(/([>+~])\\s*(?=[>+~]|$)/g, '$1 * ').replace(/^\\s*([>+~])/, '* $1') || '*'); } if (r.cssRules) walk(r.cssRules); } };
        try { walk(sh.cssRules); } catch (e) { found.unread = true; }
        found.rules = [...new Set(found.rules)];
        sheets.set(sh, found); return found;
      };
      const stateRules = (root) => {
        if (sheets.has(root)) return sheets.get(root);
        const each = [...(root.styleSheets || []), ...(root.adoptedStyleSheets || [])].map(sheetRules);
        const found = { rules: [...new Set(each.flatMap((x) => x.rules))], unread: each.some((x) => x.unread) };
        sheets.set(root, found); return found;
      };
      const shifts = (el, props) => {
        const list = props.split(',').map((x) => x.trim());
        if (list.some((x) => x !== 'all' && !still(x))) return true;
        if (!list.includes('all')) return false;
        const { rules, unread } = stateRules(el.getRootNode());
        return unread || rules.some((r) => { try { return el.matches(r); } catch (e) { return false; } });
      };
      const animates = (el) => {
        const all = el.getAnimations ? el.getAnimations().filter((a) => a.animationName && a.effect && a.effect.getKeyframes) : [];
        return !all.length || all.some((a) => a.effect.getKeyframes().some((k) => Object.keys(k).some((p) => !/^(offset|computedOffset|easing|composite)$/.test(p) && !still(p.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())))));
      };
      for (const el of scope) {
        if (!vis(el)) continue;
        const s = getComputedStyle(el);
        const anim = s.animationName !== 'none' && secs(s.animationDuration) > 0.01 && animates(el);
        const trans = s.transitionProperty !== 'none' && secs(s.transitionDuration) > 0.01 && shifts(el, s.transitionProperty);
        if (anim || trans) out.push(desc(el) + (anim ? ' (animation)' : ' (transition)') + ownerOf(el));
      }
      return [...new Set(out)].slice(0, 200);
    }
    if (what === 'reflow') return { scrollWidth: document.documentElement.scrollWidth, width: window.innerWidth };
    if (what === 'stops') return [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex]')].filter((el) => vis(el) && el.tabIndex >= 0 && !el.disabled && !el.closest('[inert]')).length;
    if (what === 'dialogs') return [...document.querySelectorAll('dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true]')].filter(vis).map((d) => desc(d) + ownerOf(d));
    // A dialog open on the page as it loads, and whether it lies over the page (in the top layer, or fixed by itself or a
    // box around it) as a dialog that was opened does; one drawn in the page's flow is a picture of a dialog (a
    // specimen on a control center), with nothing that opened it.
    if (what === 'dialogsAt') return [...document.querySelectorAll('dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true]')].filter(vis).map((d, i) => {
      let over = false; try { over = d.matches(':modal'); } catch (e) {}
      for (let n = d; n && n !== document.body && !over; n = n.parentElement) { const pos = getComputedStyle(n).position; if (pos === 'fixed' || pos === 'sticky') over = true; }
      d.setAttribute('data-dse-esc', String(i));
      return { i, desc: desc(d) + ownerOf(d), over };
    });
    if (what === 'openers') {
      // Controls that open a dialog, a menu or a list: each is marked so Node can open it and press Escape.
      const SEL = '[aria-haspopup]:not([aria-haspopup=false]),[aria-expanded=false][aria-controls]';
      return scope.filter(el => el.matches(SEL) && vis(el) && !el.disabled && el.getAttribute('aria-disabled') !== 'true').slice(0, 8)
        .map((el, i) => { el.setAttribute('data-design-system-engine-opener', String(i)); return { i, desc: desc(el) + ownerOf(el) }; });
    }
    if (what === 'headings') return [...document.querySelectorAll('h1,[role=heading][aria-level="1"]')].filter(el => !el.closest('[hidden],[aria-hidden=true]') && getComputedStyle(el).display !== 'none').map(desc);
    // The elements whose own parts the browser puts in the Tab order, by their place among all elements (as 'active').
    if (what === 'parts') { const every = [...document.querySelectorAll('*')]; return every.flatMap((e, i) => (e.matches('input[type=date],input[type=time],input[type=datetime-local],input[type=month],input[type=week],video[controls],audio[controls]') ? [i] : [])); }
    if (what === 'active') {
      // A unique identity (position among all elements) plus a readable label: two links that look
      // alike are still two different stops.
      const a = ${ACTIVE};
      if (!a || a === document.body) return null;
      return [...document.querySelectorAll('*')].indexOf(a) + '|' + desc(a);
    }
    return null;
  })()`;
}

// ── axe-core (opt-in): broaden coverage toward full WCAG rule set ───────────
// Fetch the scanner source once (any CDN, pinned; no npm dependency), inject it into the
// already-open page and run it. Adds the rules our own five checks do not cover — non-text
// contrast, target size, duplicate ids, ARIA validity, and more — mapped to plain findings.
// Degrades to null on any failure (offline, blocked), so the core check is never affected.
// The pinned version is kept in ~/.cache after the first download (or a11y.axePath points at a
// local copy), so later runs are fast and work offline. Every copy, downloaded or cached, must match
// the pinned SHA-384 of axe.min.js: a file that does not is never injected into a page. Sources, in
// order: the CDN, then the npm registry's package (where a CDN is blocked). a11y.axePath is the
// project's own copy and is trusted as given.
// The two move together, always: the version says which file to fetch and the hash says which file may run, so a
// version raised on its own leaves every candidate refused by axeIntact and the whole check runs with no axe at all,
// quietly - no rule of its own fires, and the run reads as a page with nothing to say rather than a check that did
// not happen. Read the new file's sha384 and set both in the same edit:
//   node -e "const{createHash}=require('crypto');fetch('https://cdnjs.cloudflare.com/ajax/libs/axe-core/<v>/axe.min.js').then(r=>r.text()).then(t=>console.log(createHash('sha384').update(t).digest('base64')))"
const AXE_VERSION = '4.14.1';
export const AXE_SHA384 = 'xt1SFg49QaDwsyt0Xfs2XAyBtYPClXl3X2q5OOLeGAUmq9jZTYIMdztpF99WdhiH';
export const axeIntact = (s) => typeof s === 'string' && createHash('sha384').update(s).digest('base64') === AXE_SHA384;
// One file out of an npm .tgz (gzip + tar): enough tar to find a regular file by name.
export function fileFromTgz(buf, wanted) {
  const tar = gunzipSync(buf);
  for (let off = 0; off + 512 <= tar.length;) {
    const name = tar.subarray(off, off + 100).toString('utf8').replace(/\0.*$/s, '');
    if (!name) break;
    const size = parseInt(tar.subarray(off + 124, off + 136).toString('utf8').replace(/\0.*$/s, '').trim() || '0', 8);
    if (name === wanted) return tar.subarray(off + 512, off + 512 + size).toString('utf8');
    off += 512 + Math.ceil(size / 512) * 512;
  }
  return null;
}
// Where the pinned copy is kept, and whether it is there and whole (the install and --update fetch it, so a first
// accessibility check offline still runs every rule).
export const axeCachePath = (home = homedir()) => join(home, '.cache', 'rms-design-system-engine', `axe-${AXE_VERSION}.min.js`);
export function axeCached(home = homedir()) { try { return axeIntact(readFileSync(axeCachePath(home), 'utf8')) ? axeCachePath(home) : null; } catch { return null; } }
export async function fetchAxeSource(cfg = {}) {
  const looksLikeAxe = (s) => typeof s === 'string' && s.length > 100000 && s.includes('axe.run');
  if (cfg.a11y?.axePath) { try { const s = readFileSync(resolve(cfg.a11y.axePath), 'utf8'); if (looksLikeAxe(s)) return s; } catch { /* fall through */ } }
  const cached = axeCachePath(), cacheDir = dirname(cached);
  try { const s = readFileSync(cached, 'utf8'); if (axeIntact(s)) return s; } catch { /* not cached yet */ }
  const sources = [
    async () => { const r = await fetch(`https://cdnjs.cloudflare.com/ajax/libs/axe-core/${AXE_VERSION}/axe.min.js`, { signal: AbortSignal.timeout(15000) }); return r.ok ? r.text() : null; },
    async () => { const r = await fetch(`https://registry.npmjs.org/axe-core/-/axe-core-${AXE_VERSION}.tgz`, { signal: AbortSignal.timeout(30000) }); return r.ok ? fileFromTgz(Buffer.from(await r.arrayBuffer()), 'package/axe.min.js') : null; },
  ];
  for (const get of sources) {
    let s;
    try { s = await get(); } catch { continue; }
    if (!axeIntact(s)) continue;   // not the pinned file: never run it
    // Written beside it, then moved into place: several checks at once never read half a file.
    try { mkdirSync(cacheDir, { recursive: true }); const tmp = `${cached}.${process.pid}.tmp`; writeFileSync(tmp, s); renameSync(tmp, cached); } catch { /* cache is optional */ }
    return s;
  }
  return null;
}
// Runs the WCAG 2.0/2.1/2.2 A and AA rules explicitly (so target size and friends are always on), the ones axe-core keeps
// experimental that stand for a WCAG criterion (an orientation lock, a label not in the name, a paragraph styled as a
// heading, table headers), and its best practices (heading order, landmarks, a dialog's name), scoped to the checked
// components when there are any. Each element it fails is located as the engine's own findings are (tag#id.class and
// the component it sits in), so a problem both find is reported once.
export const AXE_EXPERIMENTAL = ['css-orientation-lock', 'label-content-name-mismatch', 'p-as-heading', 'td-has-header', 'table-fake-caption'];
// On a page that draws components inside its own main region (the control center), the rules that a landmark sit at the
// top of the page judge the page's nesting, never the component: a panel drawn as an aside is inside the guide's main
// there, and at the top of the product that uses it.
export const AXE_PAGE_LANDMARKS = ['landmark-banner-is-top-level', 'landmark-complementary-is-top-level', 'landmark-contentinfo-is-top-level', 'landmark-main-is-top-level'];
// Every stand-in on the control center (18-component-playground.js marks each, with why where it knows), taken out of
// what the checks read: emptied, hidden and with no class or role of the component's. → [[component, why]]
export const STAND_INS_AWAY = `(() => { const out = new Map();
  for (const el of document.querySelectorAll('[data-cc-standin]')) {
    const sec = el.closest('main section'), head = sec && sec.querySelector('.pg-head h2, h2'), name = head ? head.textContent.trim() : sec ? sec.id.replace(/^c-/, '') : '';
    if (name && !out.has(name)) out.set(name, el.getAttribute('data-cc-standin'));
    const gone = document.createElement('span'); gone.hidden = true; gone.setAttribute('data-cc-standin', ''); el.replaceWith(gone);
  }
  return [...out]; })()`;
export function axeRules(controlCenter = false) {
  return Object.fromEntries([...AXE_EXPERIMENTAL.map((id) => [id, { enabled: true }]), ['frame-tested', { enabled: false }], ...(controlCenter ? AXE_PAGE_LANDMARKS.map((id) => [id, { enabled: false }]) : [])]);
}
// A part of a set drawn by itself in an example has nobody around it, and a set given only words has none of its items:
// what each needs is what a page puts there, so neither is the component's fault. Only in a component's own example
// (.dse-case), and never an item the component itself puts in the wrong place.
export const SET_ALONE = `(id, el) => {
  const box = el && (() => { for (let n = el; n; n = n.parentElement || (n.getRootNode() || {}).host) if (n.matches('.dse-case')) return n; return null; })();
  if (!box) return false;
  // How many banners or mains a page has, and the order of its headings, is the page's: here every component is on one.
  // A target's neighbours too, where two examples are drawn at one place: the engine's own check reads each by itself.
  if (/^(landmark-|region$|heading-order$|page-has-heading-one$|target-size$)/.test(id)) return true;
  // The item a component draws as the whole of itself, and a state only the set around it gives a meaning, are the set's too.
  if (/^(aria-required-parent|listitem|dlitem)$/.test(id)) return el.parentElement === box || (!el.parentElement && (el.getRootNode().host || {}).parentElement === box && ![...el.getRootNode().children].some((c) => c !== el && !/^(STYLE|LINK|SCRIPT)$/.test(c.tagName)));
  if (id === 'aria-allowed-attr') return el.parentElement === box && el.localName.includes('-') && el.getAttribute('role') === 'listitem';
  if (!/^(aria-required-children|list|definition-list)$/.test(id)) return false;
  const host = el.parentElement === box ? el : el.getRootNode().host;
  if (!host || host.parentElement !== box || host.children.length) return false;
  return host === el ? !el.shadowRoot || !!el.shadowRoot.querySelector('slot:not([name])') : !!el.querySelector('slot:not([name])');
}`;
async function runAxe(send, sessionId, axeSource, roots = null, controlCenter = false) {
  if (!axeSource) return null;
  try {
    await send('Runtime.evaluate', { expression: axeSource, returnByValue: false }, sessionId);
    const ctx = roots ? `{ include: ${JSON.stringify(roots.map((s) => [s]))} }` : 'document';
    const rules = axeRules(controlCenter);
    const expr = `(() => {
      const roots = ${JSON.stringify(roots)};
      const desc = (el) => (el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + ((el.className && typeof el.className === 'string' && el.className.trim()) ? '.' + el.className.trim().split(/\\s+/).join('.') : '')).slice(0, 80);
      const ownerOf = (el) => { if (!roots) return ''; let best = null, depth = -1; for (const s of roots) { let r; try { r = el.closest(s); } catch (e) { continue; } if (!r) continue; let d = 0; for (let n = r; n; n = n.parentElement) d++; if (d > depth) { depth = d; best = s; } } return best ? ' in ' + best : ''; };
      // axe names a part inside a shadow root by a list: the host, then the part in it.
      const at = (t) => { try { return [].concat(t).reduce((n, q, i) => { const root = i ? n.shadowRoot : document, all = [...root.querySelectorAll(q)]; return all.find((e) => e.getRootNode() === root) || all[0] || null; }, null); } catch (e) { return null; } };
      // A name this example was not given and another of the component's examples has (wcag-page.js wordsElsewhere).
      const NAMES = /^(label|button-name|link-name|select-name|aria-input-field-name|aria-toggle-field-name|aria-progressbar-name|aria-command-name|input-button-name|summary-name|role-img-alt|svg-img-alt|empty-heading)$/;
      const notGiven = (el) => !!(el && window.__wcag21 && window.__wcag21.wordsElsewhere && window.__wcag21.wordsElsewhere(el));
      const setAlone = ${SET_ALONE};
      const hostOff = ${HOST_OFF}, up = ${DRAWN_IN}, inactive = (el) => { for (let n = el; n; n = up(n)) if (hostOff(n)) return true; return false; };
      return axe.run(${ctx}, { resultTypes: ['violations'], runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }, rules: ${JSON.stringify(rules)} })
        // The text of a disabled component is exempt, wherever in it the disabled attribute is.
        .then(r => JSON.stringify(r.violations.map(v => ({ ...v, nodes: v.nodes.filter(n => !setAlone(v.id, at((n.target || [])[0]))) })).map(v => NAMES.test(v.id) ? { ...v, nodes: v.nodes.filter(n => !notGiven(at((n.target || [])[0]))) } : v.id !== 'color-contrast' ? v : { ...v, nodes: v.nodes.filter(n => { const el = at((n.target || [])[0]); return !el || !inactive(el); }) }).filter(v => v.nodes.length).map(v => ({ id: v.id, help: v.help, description: v.description, impact: v.impact, helpUrl: v.helpUrl,
          tags: (v.tags || []).filter(t => /^wcag\\d{3,4}$|^best-practice$/.test(t)), count: v.nodes.length,
          targets: v.nodes.slice(0, 4).map(n => (n.target || []).join(' ')),
          nodes: v.nodes.slice(0, 60).map(n => { const el = at((n.target || [])[0]); return { target: (n.target || []).join(' '), desc: el ? desc(el) + ownerOf(el) : null, summary: String(n.failureSummary || '').replace(/\\s+/g, ' ').trim().slice(0, 300) }; }) }))))
        .catch(e => 'ERR:' + e.message);
    })()`;
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, sessionId);
    const val = r.result?.value;
    if (typeof val !== 'string' || val.startsWith('ERR:')) return null;
    return JSON.parse(val);
  } catch { return null; }
}
// The engine's own findings that stand for each axe-core rule: an element both fail is reported once, by the engine.
export const AXE_SAME = {
  'color-contrast': ['contrast', 'hovercontrast', 'statecontrast'],
  'button-name': ['name', 'tooltipname'], 'input-button-name': ['name'], 'aria-command-name': ['name'], 'link-name': ['name', 'link'], label: ['name', 'placeholderlabel'],
  'select-name': ['name'], 'aria-input-field-name': ['name'], 'aria-toggle-field-name': ['name'], 'summary-name': ['name'], 'aria-tooltip-name': ['name'],
  'image-alt': ['textalt'], 'input-image-alt': ['textalt'], 'role-img-alt': ['textalt'], 'svg-img-alt': ['textalt'], 'area-alt': ['textalt'], 'object-alt': ['textalt'],
  'aria-allowed-attr': ['aria'], 'aria-required-attr': ['aria'], 'aria-roles': ['aria'], 'aria-valid-attr': ['aria'], 'aria-valid-attr-value': ['aria'],
  'aria-hidden-focus': ['aria'], 'aria-prohibited-attr': ['aria'], 'aria-deprecated-role': ['aria'], 'aria-conditional-attr': ['aria'], 'duplicate-id-aria': ['dupid'],
  list: ['context'], listitem: ['context'], 'aria-required-parent': ['context'], 'aria-required-children': ['context'], 'definition-list': ['context'], dlitem: ['context'],
  'target-size': ['target'], 'video-caption': ['captions'], 'no-autoplay-audio': ['autoaudio'], 'autocomplete-valid': ['autocomplete'],
  'label-content-name-mismatch': ['labelname'], 'empty-heading': ['emptylabel'], 'page-has-heading-one': ['heading'], 'scrollable-region-focusable': ['keyboard'],
  'document-title': ['pagetitle'], 'html-has-lang': ['pagelang'], 'html-lang-valid': ['pagelang'], bypass: ['bypass'],
  'avoid-inline-spacing': ['spacing'], 'meta-viewport': ['zoom'], tabindex: ['tabindex'], 'th-has-data-cells': ['table'], 'td-headers-attr': ['table'], 'td-has-header': ['table'],
};
// The element a finding is about, as tag#id.class: what comes before " in <component>", " (why)" or "::placeholder".
export const elementKey = (desc) => String(desc ?? '').replace(/^<\w+> /, '').replace(/ in [^ ]+$/, '').replace(/::placeholder.*$/, '').split(/ \(|\s/)[0];
// axe-core's violations, as the engine's findings: one per rule, with the elements the engine did not already report
// for the same problem (AXE_SAME), its severity from axe's impact (a best practice is an advisory) and its criterion.
// → [{ kind: 'axe:<rule>', rule, help, why, fix, url, wcag, severity, places, desc, elements }]
export function axeFindings(violations = [], engineFindings = []) {
  const byKind = new Map();
  for (const f of engineFindings) {
    const k = steadyDesc(f.el ?? elementKey(f.desc));
    if (!byKind.has(f.kind)) byKind.set(f.kind, new Set());
    byKind.get(f.kind).add(k);
  }
  const rows = new Map();
  for (const v of violations) {
    const same = AXE_SAME[v.id] ?? [];
    const nodes = (v.nodes ?? (v.targets ?? []).map((t) => ({ target: t, desc: null }))).map((n) => ({ ...n, target: steadyDesc(n.target), desc: n.desc && steadyDesc(n.desc) })).filter((n) => !(n.desc && same.some((k) => byKind.get(k)?.has(elementKey(n.desc)))));
    if (!nodes.length) continue;
    const row = rows.get(v.id) ?? { kind: `axe:${v.id}`, rule: v.id, help: v.help, why: v.description ?? v.help, fix: '', url: v.helpUrl ?? null, tags: v.tags ?? [], impact: v.impact ?? null, elements: [] };
    for (const n of nodes) if (!row.elements.some((e) => e.target === n.target)) row.elements.push(n);
    if (!row.fix) row.fix = nodes.find((n) => n.summary)?.summary ?? '';
    rows.set(v.id, row);
  }
  return [...rows.values()].map((r) => {
    const sc = r.tags.map((t) => t.match(/^wcag(\d)(\d)(\d+)$/)).filter(Boolean).map((m) => `${m[1]}.${m[2]}.${m[3]}`);
    const practice = !sc.length;
    const severity = practice || r.impact === 'minor' ? 'advisory' : r.impact === 'moderate' ? 'warning' : 'blocker';
    return { kind: r.kind, rule: r.rule, help: r.help, why: r.why, fix: r.fix || `See ${r.url}`, url: r.url, wcag: sc[0] ?? null, severity, places: r.elements.length,
      desc: r.elements.map((e) => e.desc ?? e.target).filter(Boolean).slice(0, 3).join(', '), elements: r.elements.map((e) => e.desc ?? e.target) };
  });
}

async function main() {
  const ROOT = process.cwd();
  const argv = process.argv.slice(2);
  const VERBOSE = argv.includes('--a11y');
  const JSON_MODE = argv.includes('--json');   // structured output for an agent/CI that fixes the code
  // --json-out <file>: the same structured result written to a file, beside the plain-language report.
  const JSON_OUT = argv.includes('--json-out') ? argv[argv.indexOf('--json-out') + 1] : null;
  const components = argValues('--component', argv).concat(argValues('--components', argv));
  const cliUrls = argValues('--url', argv);   // check a live page directly (any project that serves it)
  // --time-limit <sec>: the most it may take, whatever its pages ask for (the audit passes it inside a git hook).
  const TIME_LIMIT = argv.includes('--time-limit') ? Number(argv[argv.indexOf('--time-limit') + 1]) || null : null;
  // The whole run's time, the copies that check parts at once included: the audit waits this long and a little more,
  // then stops the run and keeps nothing it found. Each copy and then the run itself stop on their own inside it, so
  // what was checked is kept and the next run goes on from there (a run whose own limit began after its copies had
  // already taken most of it was stopped by the audit, every day, with nothing kept).
  const RUN_BEGAN = Date.now();

  let cfg = {};
  try { cfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); }
  catch {
    // --url runs configuration-free (a non-plugin DS with no ds-config still gets checked).
    if (!cliUrls.length) { console.error('❌ ds-config.json not found at project root (or pass --url <page> to check a live URL without a config).'); process.exit(1); }
  }
  // The audit waits a check's own limit (a11y.timeoutSec, else the cap) and three minutes more (audit.mjs a11yWaitMs).
  // The run takes all but the last half minute of them: two minutes for a copy that stopped answering, the rest for
  // what comes before the copies start, so each copy still has the whole limit it was set and the run time to write
  // what they found. The limit alone, as the run's, left a copy nothing once those two minutes were kept back.
  const RUN_LIMIT_SEC = Math.min(TIME_LIMIT || Infinity, (Number(cfg.a11y?.timeoutSec) || LIMIT_CAP_SEC) + 150);

  const hasFigma = cfg.figmaFileKey !== '';   // set up as code only: no task is sent to a file there is not
  const STRICT = cfg.a11yStrict === true;
  // Every accessibility run is the whole check: axe-core's rules beside the engine's own, and the text and edges measured
  // again while each control is hovered, focused and pressed. --no-axe, --no-states (or a11y.axe / a11y.interactionStates
  // false) leave one out, and the report then says it was not checked.
  const RUN_AXE = !argv.includes('--no-axe') && cfg.a11y?.axe !== false;
  const RUN_STATES = !argv.includes('--no-states') && cfg.a11y?.interactionStates !== false;
  // IBM's Equal Access Checker, a second rule engine, runs when the project turns it on (a11y.ibm: true, or --ibm) and
  // its pinned copy is there (a11y-ibm.mjs): never fetched here, so a run never waits on it, and never required. Asked
  // for rather than found, so the same project gives the same report on every computer.
  const WANT_IBM = (argv.includes('--ibm') || cfg.a11y?.ibm === true) && !argv.includes('--no-ibm');
  const leftOut = [...(RUN_AXE ? [] : ['axe-core\'s rules (--no-axe or a11y.axe: false)']), ...(RUN_STATES ? [] : ['the hover, focus and pressed states (--no-states or a11y.interactionStates: false)'])];
  // With --json the reason is JSON too, so a reader never mistakes a page that was not checked for a clean one.
  // A run that stops before checking anything still writes --json-out when it was asked: no file read as a check that
  // never ran at all, and a time limit spent before the first page was done (a cold Chrome on a slow Windows runner,
  // 10 December 2026) left the caller with nothing to say which pages were not checked. Nothing in it counts as checked
  // (total 0, nothing ran), so the audit keeps its last result over it (keepA11yResult).
  const skip = (msg, said = {}) => {
    writeNotChecked(msg, said, argv);
    console.log(JSON_MODE ? JSON.stringify({ notChecked: msg, ...said }) : `⏭  [a11y] ${msg}`); process.exit(0);
  };

  const plugins = cfg.paths?.plugins ?? [];
  const pluginSrc = cfg.paths?.pluginCSS ?? [];

  // Every colour mode, switched the way ds-config says it is switched (media emulation, a class or a
  // data attribute on the root, high contrast): the same modeSwitch() the code capture uses.
  const modeDefs = cfg.figma?.modes?.length ? loadModes(cfg) : [{ name: 'Light', snapshotKey: 'light', cssSelector: 'root' }];
  // A theme of light-dark() values with no dark mode declared: its dark is measured too (mode-resolver.mjs).
  { let themeText = ''; for (const f of [cfg.paths?.themeCSS].flat().filter(Boolean)) { try { themeText += readFileSync(join(ROOT, f), 'utf8'); } catch { /* unread */ } } const implied = impliedSchemeMode(themeText, modeDefs); if (implied) modeDefs.push(implied); }
  let modes = modeDefs.map((m) => ({ name: m.name || m.snapshotKey || 'light', sw: modeSwitch(m) })).filter((m) => !m.sw.unsupported);
  const locator = await loadLocator(ROOT, cfg);   // the one shared component finder
  // A name the convention cannot make a class of (table/Cell/button gives .table/Cell/button, which no browser parses)
  // and that no code file gives a class: found by the box the page that renders the components from their code puts it
  // in, so it is checked there, never dropped.
  // A system only its code names (no Figma, no contract, no selectors): each component by the element it defines, else by
  // the box its examples are drawn in. Without it no finding says whose it is, and a page of examples is read as one page.
  const codeOnly = new Map(), codeFiles = new Map();
  const selOf = (name) => {
    if (codeOnly.has(name)) return codeOnly.get(name);
    const sel = locator.selectorFor(name);
    return locator.sourceOf(name) === 'convention' && !/^\.-?[_a-zA-Z][\w-]*$/.test(sel) ? `[data-dse-component=${JSON.stringify(String(name))}] > .dse-case > *` : sel;
  };
  const readCodeOnly = async () => {
    if (harness) for (const g of harness.groups ?? []) codeFiles.set(g.name, String(g.file ?? '').replace(/^\//, '')), codeOnly.set(g.name, g.tag ?? `[data-dse-component=${JSON.stringify(String(g.name))}] > .dse-case > *`);
    else {
      try {
        const { codeComponents, textReader } = await import('./component-source.mjs'), { elementOf } = await import('./class-components.mjs');
        const read = textReader();
        for (const k of codeComponents(ROOT, cfg, read)) { const tag = elementOf(resolve(ROOT, k.file), read(resolve(ROOT, k.file))); if (tag) { codeOnly.set(k.name, tag); codeFiles.set(k.name, k.file); } }
      } catch { /* its code names nothing */ }
    }
  };
  let roots = components.length ? components.filter((n) => String(n).trim()).map(selOf) : null;   // a name of spaces names nothing

  const builtUiPath = (plugin) => {
    const i = plugins.indexOf(plugin);
    const src = i >= 0 ? pluginSrc[i] : null;
    return join(ROOT, src ? src.replace(/\.src\.html$/, '.html') : `${appDir(cfg, plugin)}/ui.html`);
  };

  // Render targets — no project shape imposed. Priority: --url / a11y.urls > the generated
  // controlCenter (every component × state, no dev server) > built plugin UIs > AUTO-DISCOVERY.
  const urlList = [...cliUrls, ...(cfg.a11y?.urls ?? [])];
  let stopServer = null;

  // Opt-in: (re)generate the control center first so a11y never audits a stale one.
  if (!urlList.length && (cfg.a11y?.regenerateControlCenter ?? cfg.a11y?.regenerateStyleguide) && controlCenterOf(cfg)?.template) {
    try {
      const { generateControlCenter } = await import('./control-center-gen.mjs');
      const r = await generateControlCenter(ROOT, cfg);
      console.log(`ℹ️  [a11y] regenerated control center → ${underRoot(ROOT, r.out)}`);
    } catch (e) { console.log(`ℹ️  [a11y] control center regeneration skipped: ${e.message}`); }
  }

  // A React design system with no page to open: its components rendered from their own code (component-harness.mjs),
  // so clicks, keys and names are tried on what ships; the control center only draws their markup. a11y.harness:false
  // turns it off.
  // Used in build mode (a Figma-only project building its components), or when there is no control center and no built
  // page to open: a real page of the product is a better target than the components on their own.
  let harness = null, harnessWhy = null;
  const otherTarget = guideBeforeCode(cfg, ROOT) || plugins.some((pl) => existsSync(builtUiPath(pl)));
  if (!urlList.length && cfg.a11y?.harness !== false && (cfg.build === true || !otherTarget)) {
    try {
      const { startHarness } = await import('./component-harness.mjs');
      const { componentSourceFiles, resolveComponentFile, textReader, reactFile } = await import('./component-source.mjs');
      let propsSnap = {};
      try { propsSnap = JSON.parse(readFileSync(join(ROOT, cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json'), 'utf8')); } catch { /* none */ }
      const read0 = textReader();
      const files = componentSourceFiles(ROOT, cfg).filter((f) => reactFile(f, /\.js$/.test(f) ? read0(f) : ''));
      if (files.length) {
        const read = textReader();
        let names = [...new Set([...locator.names(), ...Object.keys(propsSnap).filter((n) => !n.startsWith('_'))])];
        // A system that names its components nowhere the engine reads - no Figma capture, no structure contract, no
        // selectors - still names them in its own code. Without this a published React library is read as having no
        // components at all, and every browser check says it had nothing to open (react-harness.mjs).
        if (!names.length) {
          // The same list the control center's pages are built from (codeComponents), so the two never disagree.
          const { codeComponents } = await import('./component-source.mjs');
          names = codeComponents(ROOT, cfg, read).filter((k) => !k.group && reactFile(k.file, /\.js$/.test(k.file) ? read(join(ROOT, k.file)) : '')).map((k) => k.name);
          if (names.length) console.log(`ℹ️  [a11y] ${names.length} components read from the code itself, since nothing else names them.`);
        }
        const locateOne = (n) => resolveComponentFile(n, { ROOT, cfg, files, read, classFor: (x) => locator.classFor(x) }).file;
        // The project's own React where it has one (react-harness.mjs): its hooks, its context and its portals all
        // run, so what is tried here is what ships. Without React or a build for it, the stand-in draws what it can
        // and says what it left out - the smaller thing that works, never nothing.
        const { startReactHarness } = await import('./react-harness.mjs');
        let h = await startReactHarness(ROOT, cfg, names, { propsSnap, locate: locateOne });
        if (h.url) {
          console.log(`ℹ️  [a11y] the components are drawn with the project's own React, built by ${h.build} (${h.groups.length} of them)${h.providers?.length ? `, inside the providers its app wraps them in (${h.providers.map((p) => `${p.name} from ${p.from}`).join(', ')})` : ''}.`);
          // A provider the app wraps them in that could not be given to them here, and why: a component that needs it may not draw.
          for (const p of h.providersLeft ?? []) console.log(`ℹ️  [a11y] not wrapped in ${p.name} (from ${p.from}): ${p.why}.`);
        }
        else {
          const standIn = await startHarness(ROOT, cfg, names, { propsSnap, locate: locateOne });
          if (standIn.url) console.log(`ℹ️  [a11y] ${h.why}: drawn by the stand-in, which runs no hooks, context or portals.`);
          h = standIn;
        };
        if (h.url) { harness = h; harness.fileOf = locateOne; stopServer = h.close; }
        else if (h.why) harnessWhy = h.why;
      }
    } catch (e) { harnessWhy = String(e?.message ?? e).split('\n')[0]; }
  }
  // A Lit, an Angular or a Svelte design system's components, drawn with the project's own Lit (lit-harness.mjs),
  // compiled and drawn by its own Angular (angular-harness.mjs), or built by its own Vite and Svelte (svelte-harness.mjs),
  // where nothing else is opened: each component in each of its cases, a shadow root read through by every check.
  if (!urlList.length && !harness && cfg.a11y?.harness !== false && (cfg.build === true || !otherTarget)) {
    try {
      const { codeComponents, textReader } = await import('./component-source.mjs');
      const { classKind } = await import('./class-components.mjs');
      const read = textReader();
      const all = codeComponents(ROOT, cfg, read).map((k) => ({ ...k, kind: classKind(k.file, read(resolve(ROOT, k.file))) }));
      let propsSnap = null;
      for (const [kind, label, mod, start] of [['lit', 'Lit or the Web Components\' own', './lit-harness.mjs', 'startLitHarness'], ['angular', 'Angular', './angular-harness.mjs', 'startAngularHarness'], ['svelte', 'Svelte', './svelte-harness.mjs', 'startSvelteHarness']]) {
        if (harness) break;
        // A Web Component written with no library is drawn the way Lit's are, by the same harness (lit-harness.mjs). A
        // Svelte component is known by its file (.svelte), as the rest of the engine knows it.
        const files = Object.fromEntries(all.filter((k) => k.kind === kind || (kind === 'lit' && k.kind === 'web component') || (kind === 'svelte' && /\.svelte$/i.test(k.file))).map((k) => [k.name, resolve(ROOT, k.file)]));
        if (!Object.keys(files).length) continue;
        if (!propsSnap) { try { propsSnap = JSON.parse(readFileSync(join(ROOT, cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json'), 'utf8')); } catch { propsSnap = {}; } }
        const names = components.length ? components.filter((n) => files[n]) : Object.keys(files);
        const h = await (await import(mod))[start](ROOT, cfg, names, { propsSnap, locate: (n) => files[n] ?? null });
        if (h.url) { harness = h; harness.fileOf = (n) => files[n] ?? null; stopServer = h.close; harnessWhy = null; console.log(`ℹ️  [a11y] the components are drawn with the project's own ${label} (${h.groups.length} of them).`); }
        else harnessWhy = h.why;
      }
    } catch (e) { harnessWhy = harnessWhy ?? String(e?.message ?? e).split('\n')[0]; }
  }
  const cc = urlList.length || harness ? null : controlCenterTarget(cfg, ROOT);
  // The control center pins its own mode attribute: switch it too, or every mode is measured as light.
  if (cc) modes = modeDefs.map((m) => ({ name: m.name || m.snapshotKey || 'light', sw: modeSwitch(m, { controlCenter: true }) })).filter((m) => !m.sw.unsupported);
  // Two colour modes on at once (dark with high contrast), for the text contrast: what each mode passes alone can fail
  // together.
  const pairModes = combinedModes(modeDefs, loadCollections(cfg).filter((c) => c.kind === 'color'))
    .map((p) => { const sw = mergeSwitches(p.parts.map(modeSwitchFor)); return { name: p.name, sw: cc ? controlCenterSwitch(sw) : sw, pair: true }; })
    .filter((m) => !m.sw.unsupported);
  // Each mode measured on its own page background: the system's page token painted behind the components, on the
  // control center's stages and on a page that paints none (theme-page.mjs), so a dark theme is never read on white.
  modes = modes.map((m) => ({ ...m, sw: withThemePage(m.sw, { stage: cc ? CONTROL_CENTER_STAGES : null }) }));
  for (const m of pairModes) m.sw = withThemePage(m.sw, { stage: cc ? CONTROL_CENTER_STAGES : null });
  // On the controlCenter, only the design system's own components are checked: the page's navigation,
  // badges and notes are the control center's chrome, not the DS.
  let drawnNames = components;   // whose components are looked at, for one its selector does not reach (longer-text.mjs)
  if ((cc || harness) && !roots) {
    let names = locator.names();
    try { names = [...new Set([...names, ...Object.keys(JSON.parse(readFileSync(join(ROOT, cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json'), 'utf8')).components ?? {})])]; } catch { /* optional */ }
    if (!names.length) {
      await readCodeOnly();
      names = [...codeOnly.keys()];
    }
    drawnNames = names;
    const sels = names.map(selOf).filter((s) => { try { return !!s && /^[.#[a-z]/i.test(s); } catch { return false; } });
    if (sels.length) roots = sels;
  }
  // One component asked for by name in a system only its code names: by the element it defines too, never by a class
  // nobody wrote, which found nothing on a page that had drawn it.
  else if (components.length && roots && !locator.names().length) { await readCodeOnly(); roots = components.filter((n) => String(n).trim()).map(selOf); }
  let targets, morePages = false;   // morePages: more were found than are checked, so one missing says nothing
  if (urlList.length) {
    // An app page, not a story or a component's own page, is held to one main heading.
    targets = urlList.map((u) => ({ label: u, url: u, page: !/iframe\.html|[?&]path=\/(story|docs)\/|\/story\//i.test(u) }));
  } else if (harness) {
    targets = [{ label: 'the components, rendered from their code', url: harness.url, ready: 'window.__dseHarnessReady === true', harness: true }];
    console.log(`ℹ️  [a11y] target: ${harness.groups.length} component(s) rendered from their own code${hasFigma ? ' in each Figma variant' : ' with each option they take'}, no dev server (${harness.groups.map((g) => g.name).join(', ')})`);
    for (const m of harness.missing) console.log(`ℹ️  [a11y] not rendered: ${m}`);
  } else if (cc) {
    targets = controlCenterShares(cc, SHARE_COMPONENTS, components);
    console.log(`ℹ️  [a11y] target: the generated control center — every component × state, no dev server (${cc.label}${targets.length > 1 ? `, in ${targets.length} parts of up to ${SHARE_COMPONENTS} components` : ''})`);
    // The products' own pages too: what their layout and nesting do to the components, checked as a whole page.
    // Not for a check of some components (--component); a11y.products: false leaves them out.
    if (!components.length && cfg.a11y?.products !== false) {
      const { productPages } = await import('./code-roots.mjs');
      const pages = productPages(ROOT, cfg);
      for (const { product, file } of pages) targets.push({ label: slashed(relative(ROOT, file)), url: pathToFileURL(file).href, page: true, wholePage: true, product });
      if (pages.length) console.log(`ℹ️  [a11y] target: ${pages.length} product page${pages.length === 1 ? '' : 's'} as a whole (${pages.map((x) => x.product).join(', ')})`);
    }
  } else {
    targets = plugins.map(builtUiPath).filter((f) => existsSync(f)).map((f) => ({ label: underRoot(ROOT, f), url: pathToFileURL(f).href }));
  }

  // Results kept from an earlier run, for each page whose signature has not changed since (KEPT_FILE): put back, not
  // checked again. Only a page read from a file is signed; a live page is always checked.
  const REUSE = !argv.includes('--fresh') && cfg.a11y?.reuse !== false;
  const keptPath = join(ROOT, OUT_DIR, KEPT_FILE);
  const keptBefore = REUSE ? readKept(keptPath) : {};
  const keptNow = {};
  const runSig = REUSE ? runSignature({ check: checkSignature(), cfg, argv, roots, modes: [...modes, ...pairModes] }) : null;
  const runSigRendered = REUSE ? runSignature({ check: checkSignature({ kind: 'rendered' }), cfg, argv, roots, modes: [...modes, ...pairModes] }) : null;
  if (REUSE) {
    // One page read and inlined once, whatever number of parts it is cut in: each part read its own copy, and a large
    // control center (34 MB inlined, 46 parts) held about 3.5 GB before a browser opened, in this run and in each copy.
    const ccSigs = new Map(), inlined = new Map();
    for (const t of targets) {
      if (!/^file:/.test(t.url ?? '')) continue;
      try {
        const file = fileURLToPath(t.url.split(/[?#]/)[0]);
        if (!inlined.has(file)) inlined.set(file, inlinePage(readFileSync(file, 'utf8'), dirname(file)));
        const html = inlined.get(file);
        if (t.controlCenter) {
          if (!ccSigs.has(file)) ccSigs.set(file, controlCenterSignatures(html));
          const sigs = ccSigs.get(file), names = t.only ?? t.names ?? [];
          if (!sigs || !names.length || names.some((n) => !sigs.comp[n])) continue;
          t.sig = sha(runSig, t.url, sigs.base, names.map((n) => sigs.comp[n]));
          t.uses = Object.fromEntries(names.map((n) => [n, sigs.uses[n]]));
          t.parts = { run: runSig, base: sigs.base, comp: Object.fromEntries(names.map((n) => [n, sigs.comp[n]])), tokens: Object.fromEntries(names.flatMap((n) => sigs.uses[n]).map((v) => [v, sigs.tokens[v]])) };
          t.page = { html, file };
        } else t.sig = sha(runSig, t.url, html);
        t.kept = keptBefore[t.sig] ?? null;
        // Only the CSS every component shares moved since this part was checked, its components as they were: its page
        // is opened to read what reaches its stages, and when none of that moved its results are put back (sharedOnly).
        if (!t.kept && t.parts) t.was = sharedOnly(t.parts, keptBefore);
      } catch { /* not signed: checked */ }
    }
  }

  // Nothing configured or built → be as automatic as possible: start the project's dev server
  // and discover pages (Storybook stories, else static router routes, else the base page). This
  // is what lets a non-plugin DS (SPA/Storybook) run with zero config and zero questions.
  // A project whose packages are not installed can run neither its dev server nor its components: said, not tried.
  const noPackages = existsSync(join(ROOT, 'package.json')) && !existsSync(join(ROOT, 'node_modules'));
  if (!targets.length && cfg.a11y?.discover !== false) {
    let base = cfg.a11y?.baseUrl || null;
    // A Storybook built to files (storybook build): its stories, served from that folder, before any dev server is
    // started. Its date is said, since a build older than the code checks the code as it was then.
    if (!base) {
      const { staticBuild, serveStatic } = await import('./storybook-stories.mjs');
      const built = staticBuild(ROOT, cfg);
      if (built) {
        const s = await serveStatic(built).catch(() => null);
        if (s) {
          base = s.url;
          const before = stopServer; stopServer = () => { before?.(); s.close(); };
          let when = null;
          try { when = statSync(join(built, existsSync(join(built, 'index.json')) ? 'index.json' : 'stories.json')).mtime.toISOString().slice(0, 10); } catch { /* undated */ }
          console.log(`ℹ️  [a11y] no target configured — reading the Storybook built in ${slashed(relative(ROOT, built)) || '.'}${when ? ` on ${when}` : ''}`);
        }
      }
    }
    if (!base && !noPackages) {
      const cmd = detectServeCmd(ROOT, cfg);
      if (cmd) {
        console.log(`ℹ️  [a11y] no target configured — starting the dev server (${cmd}) to discover pages…`);
        const srv = startDevServer(cmd, ROOT);
        base = await srv.url;
        if (base) stopServer = srv.stop; else srv.stop();
      }
    }
    if (base) {
      const stories = await discoverStorybook(base);
      const found = stories || (discoverRoutes(ROOT, base, { prefer: components.flatMap((c) => [c, selOf(c)]) }) || [base]).map((u) => ({ url: u }));
      // Stories: as many components as the cap reaches, one state of each before a second of any, so a Storybook
      // bigger than the cap is checked across the system rather than in the corner the index happens to list first.
      const { targetsFor } = await import('./storybook-stories.mjs');
      const t = targetsFor(found, base, { stories: !!stories, cap: 40 });
      targets = t.targets;
      morePages = found.length > targets.length;
      const reach = stories ? `, covering ${t.reached} of ${t.of} components` : '';
      console.log(`ℹ️  [a11y] ${found.length === 1 ? 'checking the base page' : `${found.length} page(s) found — checking ${t.targets.length}${reach}`} via ${base}`);
    }
  }

  // A Vue, React, Lit, Web Components or Angular design system's components, rendered with the project's own build (Vue's
  // Vite, Nuxt, Vue CLI or webpack, React's Vite, Create React App or webpack, Lit's Vite, Angular's compiler) in each of their variants (Figma's, else the code's props),
  // beside whatever pages are checked: every variant, every run, wherever its pages show it or not. Scoped to the
  // components asked for; a11y.harness:false turns it off. React's are only ever drawn here by the project's own React,
  // never the stand-in: the control center beside them already shows what the stand-in reads from the JSX.
  // A copy checking a share of the control center's parts (--shard) never starts the build: the page it draws is checked
  // by the run that started the copies, so a build of the whole system is never started once a copy.
  if (!urlList.length && !harness && cfg.a11y?.harness !== false && !argv.includes('--shard') && findChrome()) {   // without Chrome nothing is tried
    // A Lit component and a plain custom element are drawn by the same harness (lit-harness.mjs), an Angular one
    // compiled and drawn by the project's own Angular (angular-harness.mjs), each told apart by its class (classKind).
    // Which of the project's own builds draws its components, and what each needs (harness-pick.mjs), shared with the
    // check that draws a guideline page's examples.
    const { frameworkHarnesses } = await import('./harness-pick.mjs');
    for (const fw of await frameworkHarnesses(ROOT, cfg, { locator, components })) {
      if (fw.why) { console.log(`ℹ️  [a11y] the ${fw.label} components were not rendered from their code: ${fw.why}.`); continue; }
      try {
        const { start, names, opts } = fw;
        const sig = REUSE ? sha(runSigRendered, fw.kind, names, projectSignature(ROOT, cfg)) : null;
        const kept = sig ? keptBefore[sig] : null;
        const v = kept ? { kept: true } : await start(ROOT, cfg, names, opts);
        if (v.kept) targets.push({ label: kept.label, url: null, harness: true, sig, kept });
        else if (v.url) {
          const before = stopServer; stopServer = () => { before?.(); v.close(); };
          targets.push({ label: `the ${fw.label} components, rendered with the project's own ${v.build}`, url: v.url, ready: 'window.__dseHarnessReady === true', harness: true, sig, components: v.groups.length });
          console.log(`ℹ️  [a11y] target: ${v.groups.length} ${fw.label} component(s) rendered with the project's own ${v.build} in each variant (${v.groups.map((g) => `${g.name}: ${g.cases.length} from ${g.from === 'figma' ? 'Figma' : 'its props'}`).join(', ')})`);
          for (const m of v.missing) console.log(`ℹ️  [a11y] not rendered: ${m}`);
        } else if (v.why) console.log(`ℹ️  [a11y] the ${fw.label} components were not rendered from their code: ${v.why}.`);
      } catch (e) { console.log(`ℹ️  [a11y] the ${fw.label} components were not rendered from their code: ${String(e?.message ?? e).split('\n')[0]}.`); }
    }
  }

  if (!targets.length && noPackages) skip('the project\'s packages are not installed (no node_modules), so neither its dev server nor its components can run in a browser: install them (npm install, or the project\'s package manager), then run again.');
  if (!targets.length) skip(`no render targets — start your dev server and pass --url <page> (or set ds-config.json → a11y.urls / a11y.serve), or build the UIs for a static DS. Auto-discovery found nothing.${harnessWhy ? ` The components were not rendered from their code either: ${harnessWhy}.` : ''}`);
  const waitFor = cfg.a11y?.waitFor ?? null;   // optional selector to await before the sweep (SPA hydration)

  const STATE_MAP = Object.assign({}, STATE_CLASSES, cfg.a11y?.stateClasses ?? {});

  // ── Several pages at once: the parts shared out among copies of this check ──
  // The control center's parts are checked one after another in one page, about two minutes each on a large system, so a
  // change that touches every part (the check itself, the page's CSS) took the whole hour and still left parts unchecked.
  // With several to check, copies of this check each take a share (--shard i/n) in a browser of their own and keep what
  // they find in a file of their own (--kept-file); what they kept is then put back here, the way every unchanged part
  // already is, so the report is the same as one run's. a11y.parallel: how many (default copiesFor: a quarter of the cores, 2 to
  // 4; 1 checks them all in this run).
  // How long a page should take: its share of the run's time limit, and of each copy's below.
  const share = (t) => pageShare(t, { modes: modes.length, states: RUN_STATES, axe: RUN_AXE });
  const SHARD = argv.includes('--shard') ? String(argv[argv.indexOf('--shard') + 1] ?? '').split('/').map(Number) : null;
  const KEPT_OUT = argv.includes('--kept-file') ? argv[argv.indexOf('--kept-file') + 1] : null;
  // The margins kept back inside the run's limit, for the copies and for this run's own report: at most two minutes
  // and one, and never more than a share of the limit, so a short limit (a11y.timeoutSec of two minutes) is not spent
  // on its margins and the copies are not cut to the floor before they start.
  const MARGIN_COPIES = Math.min(120, Math.floor(RUN_LIMIT_SEC / 4)), MARGIN_REPORT = Math.min(60, Math.floor(RUN_LIMIT_SEC / 8));
  let copiesRan = false;
  // --built <json>: this copy checks only the page the system's own build draws, served by the run that started it.
  const BUILT = argv.includes('--built') ? (() => { try { return JSON.parse(argv[argv.indexOf('--built') + 1]); } catch { return null; } })() : null;
  if (SHARD && BUILT) targets = [BUILT];
  else if (SHARD && SHARD.length === 2 && SHARD[1] > 0) {
    const mine = new Set(targets.filter((t) => !t.kept && t.sig && !t.harness).filter((_, k) => k % SHARD[1] === SHARD[0]));
    targets = targets.filter((t) => mine.has(t));
  } else if (REUSE) {
    // The page the system's build draws stays with this run, which started the build: the copies share the rest.
    const open = targets.filter((t) => !t.kept && t.sig && !t.harness);
    const n = copiesFor({ open: open.length, parallel: cfg.a11y?.parallel, built: targets.some((t) => t.harness && !t.kept && t.sig && t.url) });
    if (n >= 2) {
      if (!JSON_MODE) console.log(`ℹ️  [a11y] ${open.length} parts to check: ${n} pages at once, each in a browser of its own`);
      const passOn = argv.filter((a, i) => !['--json-out', '--json', '--shard', '--kept-file', '--time-limit'].includes(a) && !['--json-out', '--shard', '--kept-file', '--time-limit'].includes(argv[i - 1]));
      const files = Array.from({ length: n }, (_, i) => join(ROOT, OUT_DIR, `a11y-kept.part-${i}-of-${n}.json`));
      // Each copy has a time limit of its own (a11y.timeoutSec, else its share of the parts), and a copy still running
      // two minutes past it (a browser that stopped answering, before its own limit could stop it) is stopped with
      // everything it started; its parts are left for the page's own check. What each copy prints goes in a file of its
      // own, so the line can say what the stopped one was on.
      // Each copy is given a limit of its own inside the run's, so it stops itself and keeps what it checked; the two
      // minutes past it are only for one that stopped answering.
      copiesRan = true;
      const left = () => RUN_LIMIT_SEC - (Date.now() - RUN_BEGAN) / 1000 - MARGIN_COPIES;
      // The copies run side by side, so each has the run's whole time: a limit from their share alone came out at half
      // what a part took on a large system, and stopped every copy one part short.
      const own = Math.min(left(), Number(cfg.a11y?.timeoutSec) || LIMIT_CAP_SEC);
      const copyLimit = Math.max(30, Math.floor(own));
      const stopped = [], ended = new Map();
      const lastSaid = (f) => { try { return readFileSync(f, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean).pop() ?? 'nothing printed yet'; } catch { return 'nothing printed yet'; } };
      const runCopy = (file, extra, limit, name) => new Promise((done) => {
        const said = file.replace(/\.json$/, '.log'), wait = limit + 120;
        mkdirSync(dirname(said), { recursive: true });
        const fd = openSync(said, 'w');
        const child = spawn(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url), ...passOn, '--time-limit', String(limit), ...extra, '--kept-file', file], { cwd: process.cwd(), env: process.env, stdio: ['ignore', fd, fd], detached: true });
        closeSync(fd);
        const timer = setTimeout(() => { stopped.push({ name, said, wait }); try { process.kill(-child.pid, 'SIGKILL'); } catch { try { child.kill('SIGKILL'); } catch { /* gone */ } } }, wait * 1000);
        const end = (code, signal) => { clearTimeout(timer); let all = ''; try { all = readFileSync(said, 'utf8'); } catch { /* none */ } ended.set(file, { code, signal, said: crashedOnMemory(all) ? all : lastSaid(said) }); done(); };
        child.on('close', end); child.on('error', (e) => end(null, String(e?.message ?? e)));
      });
      // The page the system's own build draws (every component in each variant) is a copy of its own, beside the
      // parts, with the share its components ask for: left to this run, it had only what the parts left over.
      const built = targets.find((t) => t.harness && !t.kept && t.sig && t.url);
      const builtFile = join(ROOT, OUT_DIR, 'a11y-kept.part-built.json');
      if (built && !JSON_MODE) console.log(`ℹ️  [a11y] ${built.label} checked beside them, in a browser of its own`);
      if (process.env.DSE_A11Y_TIMES) console.error(`[a11y limits] parts ${copyLimit}s each copy, the build's page ${built ? Math.floor(share(built)) : 0}s asked`);
      await Promise.all([
        ...files.map((file, i) => runCopy(file, ['--shard', `${i}/${n}`], copyLimit, `page ${i + 1} of ${n}`)),
        ...(built ? [runCopy(builtFile, ['--shard', '0/1', '--built', JSON.stringify(built)], Math.max(30, Math.floor(Math.min(left(), Number(cfg.a11y?.timeoutSec) || Math.min(LIMIT_CAP_SEC, Math.max(150, share(built)))))), 'the page of the components the build draws')] : []),
      ]);
      // A copy that stopped itself said where, in its own words: said here, since its log goes with it.
      for (const [file, name] of [...files.map((f, i) => [f, `page ${i + 1} of ${n}`]), ...(built ? [[builtFile, 'the page of the components the build draws']] : [])]) {
        let said = ''; try { said = readFileSync(file.replace(/\.json$/, '.log'), 'utf8'); } catch { /* none */ }
        for (const l of said.split('\n').filter((x) => /⏭ {2}\[a11y\] stopped after/.test(x)).slice(0, 1)) console.log(`${l.trim().replace(/^⏭ {2}\[a11y\] /, `⏭  [a11y] ${name}: `)}`);
      }
      for (const x of stopped) console.log(`⏭  [a11y] ${x.name} was still checking after ${x.wait}s: stopped, with every browser it started. It was on: ${lastSaid(x.said)}. What it had not finished is left for the page's own check.`);
      // A copy that ended on its own and kept nothing said why only in its own log, deleted below: said here, with how it
      // ended (a browser the computer took back for memory ends a copy with nothing kept, and nothing else said so).
      for (const [file, name] of [...files.map((f, i) => [f, `page ${i + 1} of ${n}`]), ...(built ? [[builtFile, 'the page of the components the build draws']] : [])]) {
        const e = ended.get(file);
        if (!e || stopped.some((x) => x.name === name) || Object.keys(readKept(file)).length) continue;
        console.log(`⚠️  [a11y] ${copyEndSay(name, e)}`);
      }
      for (const file of [...files, ...(built ? [builtFile] : [])]) { Object.assign(keptBefore, readKept(file)); for (const f of [file, file.replace(/\.json$/, '.log')]) { try { unlinkSync(f); } catch { /* none written */ } } }
      // A page a copy checked was checked in this run: said so, never as unchanged since an earlier one.
      for (const t of targets) if (t.sig) { const was = t.kept; t.kept = keptBefore[t.sig] ?? null; if (t.kept && t.kept !== was) t.byCopy = true; }
      // What the copies did not finish waits for the next run, which goes on from here: started now, with what little
      // time is left, it was stopped, never ended, and took every part the copies had kept with it.
      for (const t of targets) if (!t.kept && t.sig) t.later = true;
    }
  }

  // Every page put back from an earlier run: no browser is opened.
  const toOpen = targets.filter((t) => !t.kept).length;
  const CHROME = findChrome();
  if (!CHROME && toOpen) skip('Chrome not found (set CHROME_PATH to enable)');
  if (typeof WebSocket === 'undefined' && toOpen) skip('Node >= 22 required (built-in WebSocket)');

  let browser = null;
  const cleanup = () => { try { browser?.kill(); } catch {} try { stopServer?.(); } catch {} };
  process.on('exit', cleanup);
  // A component looked for by a class no element in the code has would be waited for on every page: said at once.
  if (roots && components.length && !cliUrls.length && !cfg.a11y?.urls?.length) {
    const { componentSourceFiles, textReader } = await import('./component-source.mjs');
    const read = textReader();
    const code = componentSourceFiles(ROOT, cfg).map(read).join('\n') + [cfg.paths?.themeCSS].flat().filter(Boolean).map((f) => read(join(ROOT, f))).join('\n');
    const has = (sel) => classInCode(code, sel);
    const missing = components.filter((c) => !has(selOf(c)));
    if (missing.length === components.length) {
      const like = classesLike(code, missing);
      skip(`nothing to check for ${missing.join(', ')}: no element in the code has the class ${missing.map(selOf).join(', ')}, the one taken for ${missing.length === 1 ? 'it' : 'them'} by the naming rule.${like.length ? ` Classes in the code that hold the name: ${like.join(', ')}.` : ''} Name the component's class in ds-config.json → componentSelectors (for example "${missing[0]}": "${like[0] ?? '.its-class'}"), or check a page that shows it with --url.`);
    }
  }

  // The time the check may take grows with its pages and colour modes (a fixed two minutes stopped a scoped check of
  // 23 pages halfway, and said so only where the audit never showed it); a11y.timeoutSec sets it.
  // axe-core's rules and the states measured again add to each page's share.
  // The control center is one page with every component on it: its share grows with them (one of 36 components stopped
  // at a page's share, and nothing it found was kept).
  const ownLimit = Number(cfg.a11y?.timeoutSec) || Math.min(LIMIT_CAP_SEC, Math.max(150, targets.reduce((s, t) => s + share(t), 0)));
  // What the copies took is counted: the run stops inside its own time, never at the audit's.
  const left = Math.floor(RUN_LIMIT_SEC - (Date.now() - RUN_BEGAN) / 1000 - MARGIN_REPORT);
  const limitSec = Math.max(30, Math.min(TIME_LIMIT || Infinity, ownLimit, left));
  // The limit a person reads, and raises with a11y.timeoutSec: after copies, the limit that was set (the run itself is
  // given a little more, for a copy that stopped answering), never the remainder left for this run.
  const SET_SEC = Math.min(TIME_LIMIT || Infinity, Number(cfg.a11y?.timeoutSec) || LIMIT_CAP_SEC);
  const saidSec = copiesRan ? Math.max(limitSec, Math.floor(SET_SEC)) : limitSec;
  let pagesDone = 0;
  // Where the run is, for a stop to say: the page being checked, and how far into its checks it got.
  let onPage = null;
  // Out of time, the page being checked is closed, so its checks stop at once, and the report is written with what the
  // pages before it found: that page and the ones not reached are said not checked, never clean (a control center's part
  // names its components). A run still going a minute later stops with nothing kept.
  let outOfTime = false, stopPage = null, cut = null;
  const killTimer = setTimeout(() => {
    outOfTime = true;
    console.log(`⏭  [a11y] stopped after ${saidSec}s, with ${targets.filter((t) => t.kept).length + Math.max(0, pagesDone - 1)} of ${targets.length} page(s) checked${stoppedOn(onPage)}: what they found is kept, the rest is said not checked. Give it longer with ds-config.json → a11y.timeoutSec, or check fewer pages (--url).`);
    stopPage?.();
    // Its file is still written, every page said not checked, as skip() writes it: a caller reading it found none (a slow
    // Windows runner, 10 December 2026), and nothing found is counted as checked.
    setTimeout(() => {
      const msg = `stopped after ${saidSec}s and did not end within a minute: what it found is not reported`;
      if (JSON_OUT) { try { mkdirSync(dirname(resolve(JSON_OUT)), { recursive: true }); writeFileSync(resolve(JSON_OUT), JSON.stringify({ notChecked: msg, total: 0, issues: [], notRead: targets.flatMap((t) => (t.only ?? [t.label]).map((n) => `${n} (not checked: the check ran out of its ${saidSec}s)`)) }, null, 2) + '\n'); } catch { /* the file is a convenience */ } }
      console.log(`⏭  [a11y] the stopped check did not end within a minute: what it found is not reported.`); cleanup(); process.exit(STRICT ? 1 : 0);
    }, 60000).unref();
  }, limitSec * 1000); killTimer.unref();

  // A cold Chrome on a busy machine can take longer than one start allows: try once more before giving up.
  let launchError = null, firstCdp = null;
  if (toOpen && !browser) ({ browser, cdp: firstCdp, error: launchError } = await openedBrowser(CHROME));
  if (!browser && toOpen) skip(`Chrome failed to start (${String(launchError?.message ?? launchError).split('\n')[0]})`);

  let hear = firstCdp?.on ?? null;   // the connection's events, for the embeds of each page (holdEmbeds)
  let waitLonger = firstCdp?.patience ?? null;   // how long a call may take, by the size of the page (patienceFor)
  // A page whose queries reach into its shadow roots (deepPages): only while the engine's own code runs in it, never for
  // the page's, so its components behave as they do for a person.
  const deepPages = new Set();
  const deepAware = (raw) => async (method, params, sid) => {
    if (!deepPages.has(sid) || (method !== 'Runtime.evaluate' && method !== 'Runtime.callFunctionOn')) return raw(method, params, sid);
    const set = (v) => raw('Runtime.evaluate', { expression: `window.__dseDeepOn = ${v}` }, sid).catch(() => {});
    set(true);
    const answer = raw(method, params, sid);
    if (params?.awaitPromise) { try { return await answer; } finally { await set(false); } }
    set(false);
    return answer;
  };
  let { send, close: closeCDP } = firstCdp ?? { send: null, close: () => {} };
  if (send) send = deepAware(send);

  const findings = [];   // { kind, theme?, desc, ... }
  const axeViolations = [];
  let sweptPlugins = 0;

  const unrendered = [], unread = [], unfinished = [], notJudged = [];
  const accounted = [];   // every element measured, with its verdict
  const heard = new Map();   // what a screen reader says for each component (its first instance), or the page
  const changes = [];   // what it says when something changes (a press that opens a component, a trigger that opens a dialog)
  const instances = new Map();   // per component: how many it has on the pages, and how many the WCAG checks tried
  const ibmSource = WANT_IBM ? await fetchIbmSource(cfg) : null;
  const ibmResults = [];
  let axeSource = null;
  if (RUN_AXE) {
    axeSource = await fetchAxeSource(cfg);
    // Without its rules the run is not the whole check: said, never clean.
    if (!axeSource) unfinished.push(`axe-core's rules (it could not be downloaded, offline or blocked, and no copy is cached: run once online, or point ds-config.json → a11y.axePath at a local axe.min.js ${AXE_VERSION})`);
  }
  const opened = [], notOpened = [];   // a component opened by a press before it was checked, or one no press showed
  const notDrawn = [];   // a component its own code stopped from drawing on the page of components, with why (harnessNotDrawn)
  const ranChecks = new Set();   // the page-wide checks that finished (a keyboard trap, spacing, reflow, zoom, WCAG 2.1)
  const storyStates = [];   // each story opened: the args it was drawn with, the Figma variant they are, the states Figma lacks
  let storyPropsSnap = null;
  const behavioursTried = [];   // [{ page, component, behaviour, says, ok }]: every behaviour tried, the ones that passed too
  const behavioursNotChecked = new Set();   // components whose behaviours the target cannot run (the control center draws markup only)
  const pageFacts = [];   // what each whole page shows of the criteria that belong to a page (page-criteria.mjs)
  // A selector the browser cannot parse is the run's, not a page's: said once at the end, so a page it was dropped from
  // is still read whole and kept (a set, so a page put back brings it too).
  const invalidRoots = new Set();
  // What each page adds to the lists above, kept under its signature once it was read and finished (settle), or put
  // back from an earlier run instead of opening it.
  const acc = { findings, axeViolations, unrendered, unread, unfinished, notJudged, accounted, heard, changes, instances, opened, notOpened, notDrawn, ranChecks, behavioursNotChecked, invalidRoots, pageFacts };
  const reusedPages = [], cutTargets = new Set();
  let sharedReused = 0;   // parts put back once their page showed the shared CSS that moved reaches none of their stages
  let pending = null;
  const settle = () => {
    if (!pending) return;
    const { target, mark, swept } = pending;
    pending = null;
    if (!target.sig || cutTargets.has(target)) return;
    const delta = keptDelta(acc, mark);
    if (keptWhole(delta)) keptNow[target.sig] = { at: new Date().toISOString(), label: target.label, swept: sweptPlugins - swept, delta, ...(target.parts ? { parts: target.parts } : {}) };
  };
  // A page the time limit cut or never reached: each of its components (a control center's part), else the page, not checked.
  const notChecked = (t, why) => (t.only ?? [t.label]).map((n) => `${n} (${why})`);
  const endCut = () => {
    if (!cut) return;
    for (const [list, n] of cut.marks) list.length = n;   // the failures the closing caused are the stop, not findings
    unfinished.push(...notChecked(cut.target, `stopped partway: the check ran out of its ${saidSec}s`));
    cutTargets.add(cut.target);
    cut = null;
  };
  // A browser that closed while a part was checked (the computer takes it back when memory runs short) stopped the
  // whole check, and every part already checked went with it: that part is now said not checked, what it had found
  // so far is taken back, and a new browser goes on with the next. One that will not start again leaves the rest
  // said not checked, with why.
  let browserGone = null, browsersClosed = 0;
  const browserClosed = async (e, target, before) => {
    if (outOfTime) return false;
    // Closing, it fails what was running in its own words: the connection closed, or (Windows) a session it no longer
    // has. Whether it is gone is asked of the browser itself; one that answers had a page fail, not close. It is given
    // half a minute: on a 16 GB laptop short of memory a live browser took longer than five seconds to answer.
    // A browser told to close can still answer for a moment (Windows), so a lost session, or a page gone as it opened, asks again a little later.
    const said = String(e?.message ?? e);
    if (!/the browser connection closed/.test(said)) {
      const answers = () => Promise.race([send('Browser.getVersion').then(() => true, () => false), new Promise((r) => setTimeout(() => r(false), 30000).unref())]);
      let alive = await answers();
      if (alive && /session with given id not found|no target with given id/i.test(said)) { await new Promise((r) => setTimeout(r, 2000)); alive = await answers(); }
      if (alive) return false;
    }
    pending = null;
    for (const [list, n] of before) list.length = n;
    browsersClosed++;
    unfinished.push(...notChecked(target, 'its browser connection closed while it was checked: a new one went on with the next'));
    cutTargets.add(target);
    // How it ended, read before it is let go: what failed, how Chrome itself ended (a signal is the computer taking it
    // back; an exit code, a crash of its own) and the memory free then, so a closed browser is never only a guess.
    const ended = browserEnd(browser?.chrome);
    const why = closedWhy({ said, ended });
    try { closeCDP(); } catch { /* closed */ }
    try { browser?.kill(); } catch { /* gone */ }
    const next = browsersClosed <= 3 ? await openedBrowser(CHROME) : null;
    browser = next?.browser ?? null;
    if (browser) { ({ send, close: closeCDP } = next.cdp); hear = next.cdp.on; waitLonger = next.cdp.patience; send = deepAware(send); }
    else browserGone = browsersClosed > 3 ? 'not checked: the browser connection closed three times in this run' : 'not checked: the browser closed and a new one did not start';
    if (!JSON_MODE) console.log(`⚠️  [a11y] the browser closed while it checked ${target.only ? target.only.join(', ') : target.label} (${why})${browser ? ': a new one goes on with the next' : ''}.`);
    return true;
  };
  const dsRoots = roots;   // the design system's components: a product page is checked whole
  for (const target of targets) {
    endCut();
    settle();
    stopPage = null;
    roots = target.wholePage ? null : dsRoots;
    if (target.kept) {
      keptApply(acc, target.kept.delta);
      sweptPlugins += target.kept.swept ?? 0; target.read = (target.kept.swept ?? 0) > 0;
      keptNow[target.sig] = target.kept;
      if (!target.byCopy) reusedPages.push(target.only ? `${target.label} (${target.only.join(', ')})` : target.label);
      continue;
    }
    if (outOfTime) { unfinished.push(...notChecked(target, `not reached: the check ran out of its ${saidSec}s`)); continue; }
    if (target.later) { unfinished.push(...notChecked(target, 'not finished in this run\'s time: the next run goes on from here')); continue; }
    pagesDone++;
    const label = target.label;
    const where = target.only ? `${label} (${target.only.join(', ')})` : label;   // a part of the control center, by its components
    onPage = { where, check: 0 };
    // A copy says each page it starts, so a copy stopped from outside is said with the page it was on.
    if (SHARD && !JSON_MODE) console.log(`ℹ️  [a11y] checking ${where}`);
    pending = { target, mark: keptMark(acc), swept: sweptPlugins };
    const before = Object.values(acc).filter(Array.isArray).map((l) => [l, l.length]);
    if (browserGone) { pending = null; unfinished.push(...notChecked(target, browserGone)); continue; }
    let targetId, sessionId;
    try { ({ targetId, sessionId } = await openPage(send, target.url)); if (hear) await holdEmbeds(send, hear, sessionId); }
    catch (e) { if (!(await browserClosed(e, target, before))) throw e; continue; }
    stopPage = () => { cut = { target, marks: [unfinished, unread, unrendered, notOpened, notDrawn].map((l) => [l, l.length]) }; send('Target.closeTarget', { targetId }).catch(() => {}); };
    if (outOfTime) stopPage();
    try {   // the page closed by the time limit fails what was running on it: that is the stop, handled by endCut
    // up to ~10s — a dev server / SPA can be slower than a file://
    // The components rendered from their code are served here and transpiled on request: a busy machine gets ~30s, and
    // a second more for each component the page draws (211 components took longer than 30s beside three other pages).
    const loadSeconds = target.harness ? 30 + (target.components ?? 0) : 10;
    const loaded = await waitForTrue(send, sessionId, pageLoadedExpression(waitFor) + (target.ready ? ` && (${target.ready})` : ''), { attempts: loadSeconds * 20, intervalMs: 50, tolerateErrors: true });
    if (!loaded) { unread.push(`${where} (the page did not finish loading within ${loadSeconds}s)`); await send('Target.closeTarget', { targetId }); continue; }
    await new Promise((res) => setTimeout(res, 300));   // settle — let an SPA finish its first render
    // Every component's examples on one page make a long one: laid out again at another width or in another mode, it answers
    // in more than the 30 seconds a call is given, and the checks that asked were reported as not made.
    waitLonger?.(patienceFor((await send('Runtime.evaluate', { expression: PAGE_SIZE, returnByValue: true }, sessionId).catch(() => null))?.result?.value));
    // A story says which state it shows in its args: read as the Figma variant it is, and named when Figma has none.
    if (target.story) {
      const { STORY_ARGS, variantOf, figmaPropertiesOf } = await import('./storybook-stories.mjs');
      const args = (await send('Runtime.evaluate', { expression: STORY_ARGS, returnByValue: true }, sessionId).catch(() => null))?.result?.value ?? null;
      storyPropsSnap ??= (() => { try { return JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json'), 'utf8')); } catch { return {}; } })();
      const properties = figmaPropertiesOf(target.story.component, storyPropsSnap);
      const v = properties ? variantOf(args ?? {}, properties, cfg) : { label: '', missing: [] };
      storyStates.push({ ...target.story, args, variant: v.label || null, figma: !!properties, missing: v.missing });
      // Its play function, run as the page drew it: a behaviour the team wrote down, tried as written. One that fails is a
      // behaviour that breaks, said with what Storybook said.
      const { STORY_PLAY } = await import('./storybook-stories.mjs');
      const play = (await send('Runtime.evaluate', { expression: STORY_PLAY, returnByValue: true, awaitPromise: true }, sessionId).catch(() => null))?.result?.value ?? null;
      if (play) {
        const says = `the ${target.story.state ?? 'story'} story's play function runs to its end`;
        behavioursTried.push({ page: label, component: target.story.component, behaviour: 'play', says, ok: !play.failed });
        if (play.failed) findings.push({ kind: 'behaviour', plugin: label, desc: `${target.story.component}: the ${target.story.state ?? 'story'} story's play function (the team's own script of a person using it) fails${play.saw ? `: ${play.saw}` : ''}` });
      }
    }
    // A part of the control center: what reaches its stages, read now and signed with it, so the next run can tell whether a
    // change to the shared CSS reached them. Only that CSS moved, and nothing of it that reaches: the results kept before
    // are put back, the page closed.
    if (target.controlCenter && target.page) {
      const reach = (await send('Runtime.evaluate', { expression: STAGE_REACH, returnByValue: true }, sessionId).catch(() => null))?.result?.value;
      const rb = Array.isArray(reach) ? controlCenterSignatures(target.page.html, { reach })?.reachBase ?? null : null;
      if (rb && target.parts) target.parts.reachBase = rb;
      if (rb && target.was && target.was.parts.reachBase === rb) {
        pending = null;
        keptApply(acc, target.was.delta);
        sweptPlugins += target.was.swept ?? 0; target.read = (target.was.swept ?? 0) > 0;
        target.kept = keptNow[target.sig] = { ...target.was, at: new Date().toISOString(), parts: target.parts };
        reusedPages.push(where);
        sharedReused++;
        pagesDone--;
        await send('Target.closeTarget', { targetId }).catch(() => {});
        continue;
      }
    }
    // A selector the browser cannot parse (a component named table/row gives .table/row) would make every sweep of the
    // page throw: it is dropped, and its component said not checked, never clean.
    if (roots) {
      const ok = (await send('Runtime.evaluate', { expression: `${JSON.stringify(roots)}.filter((s) => { try { document.querySelector(s); return true; } catch { return false; } })`, returnByValue: true }, sessionId)).result?.value;
      if (Array.isArray(ok) && ok.length < roots.length) {
        for (const bad of roots.filter((x) => !ok.includes(x))) invalidRoots.add(bad);
        roots = ok;
      }
    }
    // Something to check must be on the page: a page that shows none of the design system's components
    // (still rendering, or blank) is not a clean page. Wait for it, up to ~10s, then say it was not checked,
    // never "nothing to fix".
    // A page whose components are drawn only inside open shadow roots (a Lit system's control center, its own page of
    // variants) has its queries reach into them, as the Lit harness's do, so every check finds their parts by the same
    // selectors and reads what they hold. Only there: on a page whose components are found as it is, a shadow root is
    // a boundary some checks reason about (a label outside a field's shadow root), and it stays one.
    const { DEEP_QUERIES } = await import('./lit-harness.mjs');
    const { lit: pageLiteral } = await import('./figma-undo.mjs');   // data written into page code, escaped
    const found = `(${pageLiteral(roots ?? null)} ?? ['body']).some((s) => { try { return !!document.querySelector(s); } catch { return false; } })`;
    // A page given by its address has no components named: what its elements draw inside themselves is looked at too.
    // Components found by the element they define are found from outside, and what they draw is all inside: read too.
    const deepen = `(() => { if (!window.__dseDeepQueries && (${roots && !codeOnly.size ? `!${found}` : 'true'}) && [...document.querySelectorAll('*')].some((e) => e.shadowRoot)) { ${DEEP_QUERIES} } })()`;
    const shows = async () => { await send('Runtime.evaluate', { expression: deepen }, sessionId).catch(() => {}); if ((await send('Runtime.evaluate', { expression: 'window.__dseDeepQueries === true && !document.querySelector("[data-dse-component]")', returnByValue: true }, sessionId).catch(() => null))?.result?.value) deepPages.add(sessionId); return ((await send('Runtime.evaluate', { expression: found, returnByValue: true }, sessionId)).result?.value) === true; };
    let shown = await shows();
    // A component asked for that is not on the page, or not seen there (a closed modal, a dropdown's menu, a toast), may
    // open after an action: after two seconds its likely openers are pressed in turn until it shows, and it is checked
    // open. What opened it is said; a press that leaves the page is undone by loading the page again.
    const reveal = components.length > 0 && !target.harness && roots?.length;
    for (let i = 0; !shown && i < (reveal ? 4 : 20); i++) { await new Promise((res) => setTimeout(res, 500)); shown = await shows(); }
    let pressed = false, revealedBy = null;   // a press that opened the component on this page
    const evalIn = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId).catch(() => null))?.result?.value;
    if (reveal && !(await evalIn(revealExpression(roots, [], 'shown')))) {
      const words = revealWords(components);
      const at = await evalIn('location.href');
      let tried = await evalIn(revealExpression(roots, words, 'list')) ?? [];
      pressed = tried.length > 0;
      for (let k = 0; k < tried.length; k++) {
        await evalIn(ANNOUNCE_JS); await evalIn('window.__dseAnnounce.start()');
        if (!(await evalIn(revealExpression(roots, words, 'press', k)))) continue;
        let what = null;
        for (let n = 0; n < 10 && !what; n++) { await new Promise((res) => setTimeout(res, 100)); what = await evalIn(revealExpression(roots, words, 'shown')); }
        if (what) {
          opened.push(`${components.join(', ')} on ${label}: opened by pressing "${tried[k]}"`); revealedBy = tried[k]; shown = true;
          // what a screen reader says as it opens.
          await new Promise((res) => setTimeout(res, 300));
          const heardNow = await evalIn('window.__dseAnnounce.stop()');
          if (heardNow) {
            changes.push({ page: label, what: `pressing "${tried[k]}" shows ${components.join(', ')}`, ...heardNow });
            for (const u of heardNow.unheard ?? []) findings.push({ kind: 'unannounced', plugin: label, desc: `${u.desc} "${u.text}" (shown by pressing "${tried[k]}"): ${u.why}` });
          }
          break;
        }
        // Nothing showed: whatever the press opened is closed (Escape); a page it left is loaded again, its controls listed anew.
        await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }, sessionId).catch(() => {});
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }, sessionId).catch(() => {});
        if ((await evalIn('location.href')) !== at || (await evalIn('document.querySelector("[data-design-system-engine-reveal]") === null'))) {
          await send('Page.navigate', { url: target.url }, sessionId).catch(() => {});
          await waitForTrue(send, sessionId, pageLoadedExpression(waitFor), { attempts: 200, intervalMs: 50, tolerateErrors: true });
          await new Promise((res) => setTimeout(res, 300));
          tried = await evalIn(revealExpression(roots, words, 'list')) ?? tried;
        }
      }
      await evalIn(revealExpression(roots, words, 'done'));
      if (!shown) notOpened.push(`${components.join(', ')} on ${label} (${tried.length ? `none of its ${tried.length} likely openers showed it: ${tried.slice(0, 4).map((t) => `"${t}"`).join(', ')}${tried.length > 4 ? '…' : ''}` : 'no control on the page could open it'})`);
    }
    // The rest of the ten seconds a page is given to render, when no press was tried (they took that time).
    for (let i = 4; !shown && reveal && !pressed && i < 20; i++) { await new Promise((res) => setTimeout(res, 500)); shown = await shows(); }
    if (!shown && reveal) shown = await shows();
    if (!shown) { unrendered.push(where); await send('Target.closeTarget', { targetId }); continue; }
    sweptPlugins++; target.read = true;
    // A keyboard user's page: one real Tab first, so the browser shows focus as it does for the keyboard
    // (:focus-visible), not as it does after a mouse click.
    try {
      for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, sessionId);
    } catch { /* no keyboard: the sweep still runs */ }
    // What the control center only stands for a component with (its own code could not be drawn, or has no markup) is not
    // the component: taken off the page before anything is read, so no finding on it is ever said to be the component's,
    // and said not checked instead.
    const standIns = new Map(target.controlCenter ? (await send('Runtime.evaluate', { expression: STAND_INS_AWAY, returnByValue: true }, sessionId).catch(() => null))?.result?.value ?? [] : []);
    for (const [comp, why] of standIns) if (!components.length || components.includes(comp)) unfinished.push(`${comp} (${why ? `its own code could not be drawn: ${why}` : 'the code has no markup for it'}: the control center draws a stand-in)`);
    // A component the harness could not load or render is said, never counted as clean: per component, with why.
    if (target.harness) {
      // What each takes from the page that uses it (its field's autocomplete), marked on its section for wcag-page.js.
      const { takesAutocomplete, textReader } = await import('./component-source.mjs');
      const readSrc = textReader(), takes = (harness?.groups ?? []).map((g) => g.name).filter((n) => { try { const f = harness.fileOf?.(n); return f && takesAutocomplete(readSrc(resolve(ROOT, f))); } catch { return false; } });
      if (takes.length) await send('Runtime.evaluate', { expression: `for (const s of document.querySelectorAll('[data-dse-component]')) if (${JSON.stringify(takes).replace(/</g, '\\u003c')}.includes(s.getAttribute('data-dse-component'))) s.setAttribute('data-dse-takes', 'autocomplete')` }, sessionId).catch(() => {});
      const stopped = (await send('Runtime.evaluate', { expression: 'window.__dseHarnessFailed || []', returnByValue: true }, sessionId)).result?.value ?? [];
      const said = harnessNotDrawn((await harness?.explain?.(stopped)) ?? stopped);
      { const { PAGE_MARKUP_OPTIONS } = await import('./component-harness.mjs'); if (PAGE_MARKUP_OPTIONS.size) notJudged.push(`${[...PAGE_MARKUP_OPTIONS].join(', ')}: turned on only over elements a page writes itself, so no example is drawn with it and it is not checked here`); }
      notDrawn.push(...said.notDrawn); unrendered.push(...said.unrendered);
      // The files behind them, where the harness names what it could not read (component-harness.mjs).
      const unread = [...(harness?.unread ?? [])].map(([f, w]) => `${f} (${w})`);
      if (unread.length) console.log(`ℹ️  [a11y] not read: ${unread.slice(0, 8).join(', ')}${unread.length > 8 ? ` and ${unread.length - 8} more` : ''}. What imports ${unread.length === 1 ? 'it' : 'them'} is not drawn, and the rest is.`);
    }

    if (target.harness) await send('Runtime.evaluate', { expression: MODALS('aside'), awaitPromise: true, returnByValue: true }, sessionId).catch(() => {});

    // 2. Name/role — accessibility tree (theme-independent), run once per target.
    try {
      await send('Accessibility.enable', {}, sessionId);
      // Asked role by role: the whole tree of a big page (a control center with every component drawn, thousands of
      // elements) is one message too large for the DevTools socket, which then closes and the check stalls.
      await send('Runtime.evaluate', { expression: WCAG_PAGE_SOURCE + '; true' }, sessionId).catch(() => {});
      const doc = (await send('Runtime.evaluate', { expression: 'document' }, sessionId)).result?.objectId;
      const nodes = [];
      for (const role of INTERACTIVE_ROLES) nodes.push(...((await send('Accessibility.queryAXTree', { objectId: doc, role }, sessionId)).nodes ?? []));
      // The element a node stands for, as the other findings name it (tag#id.class and the component it sits in).
      const locate = async (n) => {
        if (!n.backendDOMNodeId) return null;
        const obj = await send('DOM.resolveNode', { backendNodeId: n.backendDOMNodeId }, sessionId).catch(() => null);
        if (!obj?.object?.objectId) return null;
        const r = await send('Runtime.callFunctionOn', { objectId: obj.object.objectId, returnByValue: true, arguments: [{ value: roots }],
          functionDeclaration: `function (roots) { const el = this.nodeType === 1 ? this : this.parentElement; if (!el) return null; const d = (el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + ((el.className && typeof el.className === 'string' && el.className.trim()) ? '.' + el.className.trim().split(/\\s+/).join('.') : '')).slice(0, 80);
            let best = null, depth = -1; for (const s of roots || []) { let r; try { r = el.closest(s); } catch (e) { continue; } if (!r) continue; let k = 0; for (let x = r; x; x = x.parentElement) k++; if (k > depth) { depth = k; best = s; } } const h = el.getRootNode && el.getRootNode().host; return { el: d, owner: best, browsers: !!h && /^(INPUT|SELECT|TEXTAREA|VIDEO|AUDIO|DETAILS|METER|PROGRESS)$/.test(h.tagName), notGiven: !!(window.__wcag21 && window.__wcag21.wordsElsewhere && window.__wcag21.wordsElsewhere(el)) }; }` }, sessionId).catch(() => null);
        return r?.result?.value ?? null;
      };
      for (const n of nodes) {
        if (n.ignored) continue;
        const role = n.role?.value;
        if (!INTERACTIVE_ROLES.has(role)) continue;
        const name = (n.name?.value || '').trim();
        if (name && !namedByTitleOnly(n)) continue;
        const at = await locate(n);
        if (at?.browsers) continue;   // a part the browser draws in its own control (a date field's picker button)
        if (!name && at?.notGiven) continue;   // a name only this example was not given (wcag-page.js)
        const where = at ? { el: at.el, ...(at.owner ? { owner: at.owner } : {}) } : {};
        if (!name) findings.push({ kind: 'name', plugin: label, role, desc: `<${role}> with no accessible name${at?.owner ? ` in ${at.owner}` : ''}`, ...where });
        else findings.push({ kind: 'tooltipname', plugin: label, role, desc: `<${role}> "${name.slice(0, 40)}", named only by its title${at?.owner ? ` in ${at.owner}` : ''}`, ...where });
      }
    } catch { /* Accessibility domain unavailable — skip name/role, not a fail */ }

    // A real Tab key press first: script focus then counts as keyboard focus, so :focus-visible
    // styles show exactly as a keyboard user sees them.
    const pressKey = async (key, code, keyCode, text, modifiers = 0) => {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode, modifiers, ...(text ? { text } : {}) }, sessionId);
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode, modifiers }, sessionId);
    };
    // The page counts as focused even when another tab of the same browser holds the window's focus:
    // without it, script focus can miss :focus / :focus-visible and a ring reads as missing.
    try { await send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId); } catch { /* older Chrome */ }
    try { await pressKey('Tab', 'Tab', 9); } catch { /* input domain unavailable: script focus only */ }

    // 1. Contrast, 3. focus (and its ring contrast) in EVERY mode; 4/5. state exposure and keyboard
    // reachability once (they do not depend on the theme). A finding repeated in several modes is
    // reported once, with the modes it happens in.
    let first = true;
    const once = new Map();
    const note = (kind, said, mode, extra = {}) => {
      const desc = typeof said === 'string' ? steadyDesc(said) : said;   // an id made anew at each draw tells no two controls apart
      const k = `${kind}|${desc}${extra.severity === 'advisory' ? '|advice' : ''}`;   // advice never stands for a fault that looks the same
      // Several elements can share a description ("button"): each mode is listed once, and the
      // number of elements is kept as places (the most seen in any one mode).
      const f = once.get(k);
      if (extra.fg) { extra = { ...extra, pairs: [{ mode, ...extra }] }; if (f) f.pairs?.push(...extra.pairs); }
      if (f) {
        f.perMode[mode] = (f.perMode[mode] ?? 0) + 1;
        if (!f.modes.includes(mode)) f.modes.push(mode);
        f.places = Math.max(...Object.values(f.perMode));
        return;
      }
      const nf = { kind, plugin: label, desc, modes: [mode], perMode: { [mode]: 1 }, ...extra };
      once.set(k, nf); findings.push(nf);
    };
    // The texts on a picture as they are drawn at rest, in each mode: a state reads again only those it draws otherwise.
    const onPictureAtRest = new Map();
    let wideToo = true;   // until the first mode says no picture goes under words in a wide window
    for (const mode of [...modes, ...pairModes]) {
      await send('Emulation.setEmulatedMedia', { features: mode.sw.media }, sessionId);
      if (mode.sw.apply) await send('Runtime.evaluate', { expression: mode.sw.apply }, sessionId);
      await send('Runtime.evaluate', { expression: FONTS_IN, awaitPromise: true }, sessionId).catch(() => {});
      await send('Runtime.evaluate', { expression: SETTLE_TRANSITIONS }, sessionId).catch(() => {});
      const r = await sweepPage(send, sessionId, roots, !mode.pair, STATE_MAP).catch((e) => ({ error: e.message }));
      // Two modes at once: only the text and the icons are read again; the focus and the rest were read in each mode.
      // Text on a background image: its colour behind, read from the pixels the browser draws. A focus ring on one too.
      if (r.result?.value?.textEls) onPictureAtRest.set(mode.name, new Set(r.result.value.textEls.filter((t) => t.bgImage).map(asDrawn)));
      if (r.result?.value?.textEls) settlePictures(await pixelGrounds(send, sessionId, r.result.value.textEls).catch(() => r.result.value.textEls));
      if (r.result?.value?.faintFocus) await ringGrounds(send, sessionId, r.result.value.faintFocus).catch(() => {});
      if (mode.pair) {
        const { textEls = [], iconEls = [] } = r.result?.value ?? {};
        for (const f of contrastFindings(textEls, mode.name)) findings.push({ plugin: label, ...f });
        for (const f of iconContrastFindings(iconEls, mode.name)) findings.push({ plugin: label, ...f });
        if (textEls.length) ranChecks.add('modepairs');
        if (mode.sw.undo) await send('Runtime.evaluate', { expression: mode.sw.undo }, sessionId);
        continue;
      }
      if (!r.result?.value) { const why = r.error ?? r.exceptionDetails?.exception?.description?.split('\n')[0]; unread.push(`${where} (${mode.name}${why ? `: ${why}` : ''})`); if (mode.sw.undo) await send('Runtime.evaluate', { expression: mode.sw.undo }, sessionId); first = false; continue; }
      const { textEls = [], iconEls = [], noFocus = [], faintFocus = [], thinFocus = [], ariaState = [], notKeyboard = [], judged = [] } = r.result.value;
      // Every element read, with its verdict, so a check that passes says what it passed on.
      for (const e of accountFor(textEls, iconEls, mode.name)) if (accounted.length < 5000) accounted.push({ ...e, page: label });
      if (first) for (const d of judged) { const m = d.match(/^(.*?)(?: in ([^ ]+))?$/); accounted.push({ el: m[1], component: m[2] ?? null, what: 'control', page: label, verdict: noFocus.includes(d) ? 'fails' : 'passes' }); }
      for (const f of iconContrastFindings(iconEls, mode.name)) findings.push({ plugin: label, ...f });
      for (const t of thinFocus) note('focusthin', t.desc, mode.name, { px: t.px });
      for (const f of contrastFindings(textEls, mode.name)) findings.push({ plugin: label, ...f });
      // Colour vision (the way Stark and Chrome's own simulator show it): text that passes, read as people who do not see
      // red, green or blue see it.
      for (const f of cvdFindings(textEls, mode.name)) findings.push({ plugin: label, ...f });
      // two variants of a component told apart by colour alone that one deficiency sees as one.
      if (roots) { const vg = (await send('Runtime.evaluate', { expression: variantLooksExpression(roots), returnByValue: true }, sessionId).catch(() => null))?.result?.value ?? []; for (const f of cvdVariantFindings(vg)) note('cvdvariant', f.desc, mode.name, { vision: f.vision }); ranChecks.add('cvdvariant'); }
      for (const desc of noFocus) note('focus', desc, mode.name);
      // Focus indicator visible? (WCAG 1.4.11 for the focus ring — computed in Node)
      for (const f of faintFocus) {
        const r = focusRingRatio(f);
        if (r && r.ratio + 1e-9 < 3) note('focuscontrast', f.desc, mode.name, { ratio: Math.round(r.ratio * 100) / 100, threshold: 3, ...(r.fg ? { fg: r.fg, bg: r.bg } : {}), ...(r.from ? { from: r.from, severity: 'warning' } : {}), ...(f.given ? { severity: 'advisory', fix: GIVEN_FIX } : {}) });
      }
      // Words that a wide window lays over a picture, and this one beside or under it: read there too, those alone.
      if (wideToo) {
        const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId).catch(() => null))?.result?.value;
        if (await run(PICTURE_BEHIND(false))) {
          await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
          try {
            await send('Runtime.evaluate', { expression: SETTLE_TRANSITIONS }, sessionId).catch(() => {});
            const all = (await sweepPage(send, sessionId, roots, false, STATE_MAP).catch(() => null))?.result?.value?.textEls ?? [], now = new Set(await run(PICTURE_BEHIND(true)) ?? []);
            const own = all.filter((t) => t.over && now.has(t.px));
            if (own.length) {
              settlePictures(await pixelGrounds(send, sessionId, own).catch(() => own));
              for (const f of contrastFindings(own, mode.name)) findings.push({ plugin: label, ...f });
              for (const e of accountFor(own, [], mode.name)) if (accounted.length < 5000) accounted.push({ ...e, page: label });
            } else wideToo = false;
          } finally { await send('Emulation.clearDeviceMetricsOverride', {}, sessionId); }
        } else wideToo = false;
      }
      if (first) {
        for (const desc of ariaState) findings.push({ kind: 'ariastate', plugin: label, desc });
        for (const desc of notKeyboard) findings.push({ kind: 'keyboard', plugin: label, desc });
        // A pointer cursor on something Tab never reaches: Chrome's own list of its listeners says whether a script
        // handles its clicks (a listener added with addEventListener, which no attribute shows).
        for (let i = 0; i < (r.result.value.pointer ?? 0); i++) {
          const o = await send('Runtime.evaluate', { expression: `document.querySelector('[data-dse-click="${i}"]')` }, sessionId).catch(() => null);
          const id = o?.result?.objectId;
          if (!id) continue;
          const ls = (await send('DOMDebugger.getEventListeners', { objectId: id }, sessionId).catch(() => null))?.listeners ?? [];
          if (ls.some((l) => /^(click|mousedown|mouseup|pointerdown|pointerup|touchstart|touchend)$/.test(l.type))) {
            const d = (await send('Runtime.callFunctionOn', { objectId: id, functionDeclaration: 'function () { return this.__dseDesc || (this.tagName.toLowerCase() + \' (a script handles its clicks, but Tab never reaches it)\'); }', returnByValue: true }, sessionId).catch(() => null))?.result?.value;
            findings.push({ kind: 'keyboard', plugin: label, desc: d });
          }
        }
        await send('Runtime.evaluate', { expression: `document.querySelectorAll('[data-dse-click]').forEach((el) => { el.removeAttribute('data-dse-click'); delete el.__dseDesc; })` }, sessionId).catch(() => {});
      }
      if (mode.sw.undo) await send('Runtime.evaluate', { expression: mode.sw.undo }, sessionId);
      first = false;
    }
    await send('Emulation.setEmulatedMedia', { features: modes[0].sw.media }, sessionId);
    if (modes[0].sw.apply) await send('Runtime.evaluate', { expression: modes[0].sw.apply }, sessionId);
    // ── Deeper checks (WCAG 2.2): target size, a real Tab walk, dialogs and Escape, reduced motion,
    //    forced colours, text spacing, reflow (opt-in a11y.reflow), and semantics against the contract.
    //    Each one is isolated: a failure in one never stops the others or the check as a whole.
    const evalv = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, sessionId)).result?.value;
    // On the control center a component is read where it is drawn, in its own section's playground: the page's own chrome
    // (a navigation card, a hidden menu button) shares the system's classes and is never the component.
    const ownSection = (comp, sel) => (target.controlCenter && sel ? `#c-${String(comp).replace(/[^\w-]+/g, '-')} .pg-preview :is(${sel})` : sel);
    // On the control center the checks that act (a key, a click, typing) act only on a component drawn in a preview, never
    // on the page's own controls built from the same components.
    const STAGE = target.controlCenter ? '.pg-preview' : null;
    const media0 = modes[0].sw.media;
    const step = makeStep(findings, unfinished, label, (no) => { if (onPage) onPage.check = no; });
    // An id a label or a reference points at, on more than one element: the reference may land on another copy.
    await step(async () => {
      for (const desc of (await evalv(dupRefExpression(roots, STAGE))) ?? []) findings.push({ kind: 'dupid', plugin: label, desc });
    });
    // Target size in every mode (a density mode can shrink a control), at the page's own width and again on a 320px
    // screen (a control that shrinks on a phone is measured there too): one finding per control, with the modes it
    // is small in; one small only on the narrow screen says so ("Dark, 320px wide").
    await step(async () => {
      const seen = new Map(), small = new Set();   // small: each control already found at the page's own width
      const sweep = async (narrow) => {
        for (const mode of modes) {
          await send('Emulation.setEmulatedMedia', { features: mode.sw.media }, sessionId);
          if (mode.sw.apply) await send('Runtime.evaluate', { expression: mode.sw.apply }, sessionId);
          try {
            await send('Runtime.evaluate', { expression: FONTS_IN, awaitPromise: true }, sessionId).catch(() => {});
            await send('Runtime.evaluate', { expression: SETTLE_TRANSITIONS }, sessionId).catch(() => {});
            const r = (await evalv(deepSweepExpression(roots, 'targets'))) ?? {};
            r.roomy = smallestOf(r.roomy);
            const nth = new Map();   // two controls read alike (two button.tiny) stay two findings
            for (const [kind, list] of [['target', r.small ?? []], ['target44', r.roomy ?? []]]) {
              for (const x of list) {
                const base = `${kind}|${x.desc}`, n = (nth.get(base) ?? 0) + 1;
                nth.set(base, n);
                if (narrow && small.has(`${base}|${n}`)) continue;   // small at the page's own width already: said once
                const k = narrow ? `${base}|${n}|narrow` : kind === 'target44' ? base : `${base}|${x.size}|${n}`, had = seen.get(k), where = narrow ? (modes.length > 1 ? `${mode.name}, 320px wide` : '320px wide') : mode.name;
                if (!narrow) small.add(`${base}|${n}`);
                if (had) { if (had.modes && !had.modes.includes(where)) had.modes.push(where); if (kind === 'target44') Object.assign(had, smallestOf([had, x])[0], { places: Math.max(had.places ?? 1, x.places ?? 1) }); continue; }
                const nf = { kind, plugin: label, ...x, ...(modes.length > 1 || narrow ? { modes: [where] } : {}), ...(narrow ? { narrow: true } : {}) };
                seen.set(k, nf); findings.push(nf);
              }
            }
          } finally { if (mode.sw.undo) await send('Runtime.evaluate', { expression: mode.sw.undo }, sessionId); }
        }
      };
      await sweep(false);
      await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 1, mobile: false }, sessionId);
      try { await sweep(true); } finally { await send('Emulation.clearDeviceMetricsOverride', {}, sessionId); }
      await send('Emulation.setEmulatedMedia', { features: modes[0].sw.media }, sessionId);
      if (modes[0].sw.apply) await send('Runtime.evaluate', { expression: modes[0].sw.apply }, sessionId);
      ranChecks.add('targets');
    });
    // WCAG 2.1 A and AA, what is left once the checks above have run (wcag-page.js): text alternatives, groups and
    // tables, reading order, input purpose, control edges, moving and flashing content, link words, empty headings,
    // label in name, valid ARIA, status messages; then what it does when used (hover content, focus, input, press).
    // The first few of each component on the page; findings say the component they sit in.
    // The checks on the first few of each component, at rest; `edgesOnly` keeps the control edges (1.4.11), which
    // depend on the colour mode and are read again in every other mode.
    // Up to 24 of each: a grid of chips is judged on its chips, not on its first; what it does when used is tried on
    // the first. → { out, total, checked }
    const wcagRun = (sel, edgesOnly, settle = true) => evalv(`(async () => {
      const sel = ${JSON.stringify(sel)}, stage = ${JSON.stringify(STAGE)};
      const all = sel ? [...document.querySelectorAll(sel)] : [document.body];
      const seen = [], out = [], ran = new Set();
      let total = 0, acted = false, unsettled = ${settle};
      for (const el of all) {
        if (seen.some((s) => s.contains(el)) || !el.getClientRects().length) continue;
        total++;
        if (seen.length >= 24) continue;
        seen.push(el);
        // Read at rest: the focus the checks above gave a field is taken away and every transition it starts
        // jumps to its end, so an edge never reads halfway back from its focus look (a pass in one run, a fail in the next).
        // Once a component, and again after it was used: reading alone starts none, and each time walks the whole page.
        if (unsettled) { if (${ACTIVE} && ${ACTIVE}.blur) ${ACTIVE}.blur(); ${SETTLE_TRANSITIONS}; unsettled = false; }
        const r = ${edgesOnly} ? window.__wcag21.edges(el) : window.__wcag21.check(el, { name: sel || '' });
        out.push(...r.findings);
        for (const k of r.ran || []) ran.add(k);
        // What it does when used is tried on the first one, on the control center the first one drawn in a preview. Its keys
        // only where the system's script runs; the arrows, Escape, the focus given back and Tab in a modal are pressed
        // with real keys further on.
        if (!${edgesOnly} && !acted && (!stage || el.closest(stage))) { acted = unsettled = true; ${PAGE_AS_IT_WAS}; const u = await window.__wcag21.interact(el, { wait: 150, triggers: 4, keys: ${!target.controlCenter} || !!document.querySelector('script[data-system-script]'), skip: ['arrows', 'escape', 'focusreturn', 'modalescape'], person: false, host: '.cc-layout', stage: stage && el.closest(stage) }); ${PAGE_AS_IT_WAS}; out.push(...u.findings); for (const k of u.ran || []) ran.add(k); }
      }
      return { out, total, checked: seen.length, ran: [...ran] };
    })()`);
    // A control edge is one finding per element, with every mode it is too faint in.
    const edgeOf = new Map();
    const edgeKey = (sel, f) => `${String(f.desc).replace(/ \(.*$/, '')}|${sel ?? ''}`;
    await step(async () => {
      await evalv(WCAG_PAGE_SOURCE + '; true');
      const sels = roots ?? [null];
      for (const sel of sels) {
        // What the page threw comes back as an answer with nothing in it: tried once more, then said to be missing, never
        // read as a component with nothing to find.
        let res = await wcagRun(sel, false);
        if (!Array.isArray(res?.out)) res = await wcagRun(sel, false);
        if (!Array.isArray(res?.out)) { unfinished.push(`${sel ?? label} (its labels, roles and use were not checked: the page stopped the check)`); continue; }
        if (sel) { const had = instances.get(sel) ?? { total: 0, checked: 0 }; instances.set(sel, { total: had.total + res.total, checked: had.checked + res.checked }); }
        // Which in-page checks had something to look at, named as the audit's own passes are: a component that plays
        // video or sound ran the media checks, and the result says so rather than leaving that branch unaccounted for.
        for (const k of res?.ran ?? []) ranChecks.add(k);
        const once = new Set();
        for (const f of res?.out ?? []) {
          const desc = sel ? `${f.desc} in ${sel}` : f.desc;
          if (once.has(f.kind + desc)) continue;
          once.add(f.kind + desc);
          // The criterion the page reports is WCAG 2.1's (wcag-page.js); the engine's target is 2.2, where 4.1.1 is
          // gone and a duplicate id counts under 4.1.2, so the criterion is taken from WCAG_KIND, never from the page.
          const nf = { kind: f.kind, plugin: label, desc, ...(f.kind === 'boundary' && modes.length > 1 ? { modes: [modes[0].name] } : {}) };
          if (f.kind === 'boundary') edgeOf.set(edgeKey(sel, f), nf);
          findings.push(nf);
        }
      }
      ranChecks.add('wcag21');
    });
    // WCAG 1.4.11 in every other colour mode: a field edge that holds in light can fade into a dark background.
    if (modes.length > 1) await step(async () => {
      await evalv(PAGE_AS_IT_WAS + '; true');   // what a component wrote a moment after it was used
      for (const mode of modes.slice(1)) {
        await send('Emulation.setEmulatedMedia', { features: mode.sw.media }, sessionId);
        if (mode.sw.apply) await send('Runtime.evaluate', { expression: mode.sw.apply }, sessionId);
        try {
          let first = true;   // the mode's own transitions are settled once: reading the edges starts none
          for (const sel of roots ?? [null]) {
            const read = await wcagRun(sel, true, first); first = false;
            for (const f of read?.out ?? []) {
              const k = edgeKey(sel, f), had = edgeOf.get(k);
              if (had) { if (!had.modes.includes(mode.name)) had.modes.push(mode.name); continue; }
              const nf = { kind: 'boundary', plugin: label, desc: sel ? `${f.desc} in ${sel}` : f.desc, modes: [mode.name] };
              edgeOf.set(k, nf); findings.push(nf);
            }
          }
        } finally { if (mode.sw.undo) await send('Runtime.evaluate', { expression: mode.sw.undo }, sessionId); }
      }
      await send('Emulation.setEmulatedMedia', { features: modes[0].sw.media }, sessionId);
      if (modes[0].sw.apply) await send('Runtime.evaluate', { expression: modes[0].sw.apply }, sessionId);
    });
    // Interaction states: each control hovered, focused and pressed (the pseudo-class forced through the DevTools
    // protocol, as a person's pointer or keyboard sets it), in every colour mode, and its text and its edge measured
    // again. Only what reads fine at rest and fails in the state is reported, with the state and the mode.
    if (RUN_STATES) await step(async () => {
      await send('DOM.enable', {}, sessionId);
      await send('CSS.enable', {}, sessionId);
      await evalv(WCAG_PAGE_SOURCE + '; true');
      const CONTROLS = 'a[href],button,[role=button],[role=link],[role=tab],[role=menuitem],[role=option],[role=checkbox],[role=radio],[role=switch],input:not([type=hidden]),select,textarea,summary,[tabindex]';
      const selector = roots ? roots.map((r) => `:is(${r}):is(${CONTROLS}), :is(${r}) :is(${CONTROLS})`).join(', ') : CONTROLS;
      const doc = await send('DOM.getDocument', { depth: 0 }, sessionId);
      const ids = ((await send('DOM.querySelectorAll', { nodeId: doc.root.nodeId, selector }, sessionId)).nodeIds || []).slice(0, 400);
      if (!ids.length) return;
      // Every control at once: one at a time, each answer waited for, cost a tenth of a second a control on a big page
      // (a control center's part: 18 seconds a state), where all of them take as long as one.
      const force = (classes) => Promise.all(ids.map((id) => send('CSS.forcePseudoState', { nodeId: id, forcedPseudoClasses: classes }, sessionId).catch(() => { /* gone */ })));
      const STATES = [['hovered', ['hover']], ['focused', ['focus', 'focus-visible', 'focus-within']], ['pressed', ['active', 'hover', 'focus']]];
      const edgeAtRest = new Set([...edgeOf.entries()].flatMap(([k, f]) => (f.modes ?? [modes[0].name]).map((m) => `${k}|${m}`)));
      const stateEdges = new Map(), seenState = new Set();
      for (const mode of modes) {
        await send('Emulation.setEmulatedMedia', { features: mode.sw.media }, sessionId);
        if (mode.sw.apply) await send('Runtime.evaluate', { expression: mode.sw.apply }, sessionId);
        try {
          const restKey = new Set(findings.filter((f) => f.kind === 'contrast' && f.theme === mode.name).map((f) => f.desc + '|' + f.text));
          for (const [state, classes] of STATES) {
            await force(classes);
            try {
              await send('Runtime.evaluate', { expression: SETTLE_TRANSITIONS }, sessionId).catch(() => {});
              const r = await sweepPage(send, sessionId, roots, false, STATE_MAP);
              // A plain link pressed takes the browser's own red (-webkit-activelink), not a colour of the system's.
              // Text on a picture that the state draws as it was at rest was read there; the rest of it is read now.
              const own = ((r.result?.value || {}).textEls || []).filter((t) => !(state === 'pressed' && /^a(?=[.#\s]|$)/.test(t.desc) && t.color === 'rgb(255, 0, 0)') && !(t.bgImage && onPictureAtRest.get(mode.name)?.has(asDrawn(t))));
              settlePictures(await pixelGrounds(send, sessionId, own).catch(() => own));
              for (const f of contrastFindings(own, mode.name)) {
                if (restKey.has(f.desc + '|' + f.text)) continue;
                if (f.cannotCompute) { findings.push({ plugin: label, ...f }); restKey.add(f.desc + '|' + f.text); continue; }   // not measured, never a failure
                // Pressed holds the hover and the focus too: the same reading there is theirs, said once.
                const same = `${f.desc}|${f.text}|${f.ratio}|${mode.name}`;
                if (state === 'pressed' && seenState.has(same)) continue;
                seenState.add(same);
                findings.push({ kind: state === 'hovered' ? 'hovercontrast' : 'statecontrast', plugin: label, theme: f.theme, desc: f.desc, text: f.text, ratio: f.ratio, threshold: f.threshold, fg: f.fg, bg: f.bg, ...(f.from ? { from: f.from, behind: f.behind, worst: f.worst, severity: f.severity } : {}), ...(state === 'hovered' ? {} : { state }) });
              }
              for (const sel of roots ?? [null]) {
                for (const f of (await wcagRun(sel, true))?.out ?? []) {
                  const k = edgeKey(sel, f);
                  if (edgeAtRest.has(`${k}|${mode.name}`)) continue;
                  if (state === 'pressed' && (stateEdges.has(`${k}|hovered`) || stateEdges.has(`${k}|focused`))) continue;
                  const had = stateEdges.get(`${k}|${state}`);
                  if (had) { if (!had.modes.includes(mode.name)) had.modes.push(mode.name); continue; }
                  const nf = { kind: 'stateedge', plugin: label, state, desc: `${sel ? `${f.desc} in ${sel}` : f.desc}`.replace(/ \(/, ` when ${state} (`), modes: [mode.name] };
                  stateEdges.set(`${k}|${state}`, nf); findings.push(nf);
                }
              }
            } finally { await force([]); }   // a state left forced would colour every check after it
          }
        } finally { if (mode.sw.undo) await send('Runtime.evaluate', { expression: mode.sw.undo }, sessionId); }
      }
      await send('Emulation.setEmulatedMedia', { features: modes[0].sw.media }, sessionId);
      if (modes[0].sw.apply) await send('Runtime.evaluate', { expression: modes[0].sw.apply }, sessionId);
      ranChecks.add('states');
    });
    // What a screen reader says (what VoiceOver or NVDA would announce), for the first instance of each component, or
    // for the page itself: from Chrome's accessibility tree, the same one they read. Words, for a person to judge.
    await step(async () => {
      await send('DOM.enable', {}, sessionId);
      await send('Accessibility.enable', {}, sessionId);
      const doc = await send('DOM.getDocument', { depth: 0 }, sessionId);
      for (const sel of roots ?? ['body']) {
        if (heard.has(sel)) continue;
        // On the control center, the component as its own section draws it; elsewhere, its first instance on the page.
        const comp = locator.names().find((n) => selOf(n) === sel) ?? String(sel).replace(/^\./, '');
        if (standIns.has(comp)) continue;   // only the page's own menu is left to read, and it is not the component
        let q = null;
        for (const at of [...new Set([ownSection(comp, sel), sel])]) {
          try { q = await send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: at }, sessionId); } catch { q = null; }
          if (q?.nodeId) break;
        }
        if (!q?.nodeId) continue;
        const top = (await send('Accessibility.getPartialAXTree', { nodeId: q.nodeId, fetchRelatives: false }, sessionId).catch(() => null))?.nodes?.[0];
        if (!top) continue;
        const said = [], cap = roots ? 15 : 40;
        let visited = 0;
        // In reading order. A node named from what it holds (a button, a link, a heading) says its words once: its
        // text inside is not read again.
        const walk = async (n, named) => {
          if (said.length >= cap || visited++ > 300) return;
          const line = spokenLine(n);
          // A field says its value itself: the text inside it is that value.
          const fromContents = /^(textbox|searchbox|combobox|spinbutton|slider)$/.test(String(n.role?.value)) || (n.name?.sources ?? []).some((x) => x.type === 'contents' && !x.superseded && x.value?.value);
          if (line && !(named && /^"/.test(line)) && said.at(-1) !== line) said.push(line);
          const kids = n.childIds?.length ? ((await send('Accessibility.getChildAXNodes', { id: n.nodeId }, sessionId).catch(() => null))?.nodes ?? []) : [];
          for (const k of kids) await walk(k, named || (!!line && fromContents));
        };
        await walk(top, false);
        if (said.length) heard.set(sel, said);
      }
    });
    await step(async () => {
      // Positive tabindex, then a real walk: Tab through the page and watch where the focus goes.
      const positive = await evalv(`[...document.querySelectorAll('[tabindex]')].filter(e => +e.getAttribute('tabindex') > 0).map(e => (e.tagName.toLowerCase() + (e.id ? '#' + e.id : '')).slice(0, 60))`);
      for (const d of positive ?? []) findings.push({ kind: 'tabindex', plugin: label, desc: d });
      await evalv(`${ACTIVE} && ${ACTIVE}.blur && ${ACTIVE}.blur()`);
      const seq = [], boxes = [];
      // With a modal dialog open the walk starts inside it, where a person's focus is: from the top of the page it would
      // meet what the dialog covers, which no one reaches while it is open.
      const intoModal = `(() => { const d = ${OPEN_MODAL}; if (!d) return false; const f = [...d.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,[tabindex]:not([tabindex="-1"])')].find((x) => !x.disabled && x.getClientRects().length); (f || d).focus?.(); return true; })()`;
      const modalOpen = !!(await evalv(intoModal));
      let held = true, left = new Set();   // left: per direction, as a guard may stand at one end only
      if (modalOpen && target.page) boxes.push(await evalv(FOCUS_BOX));   // the walk's first stop: round to it again is one round
      const obscured = new Set();
      for (let i = 0; i < 60; i++) {
        await pressKey('Tab', 'Tab', 9);
        // A moment before reading where it landed: a page that sends focus back from a timer (a trap that waits 10ms)
        // has done so by then, so it is seen as the person meets it.
        await new Promise((r) => setTimeout(r, TAB_SETTLE_MS));
        if (modalOpen) held = !(await settledInModal(evalv, held ? 500 : 0, left));
        seq.push(await evalv(deepSweepExpression(null, 'active')));
        if (target.page) boxes.push(await evalv(FOCUS_BOX));   // a whole page: where each stop is
        // On the control center a sticky header is the page's own chrome, not the design system's.
        const ob = target.controlCenter ? null : await evalv(deepSweepExpression(null, 'obscured'));
        if (ob) obscured.add(ob);
      }
      for (const d of obscured) findings.push({ kind: 'obscured', plugin: label, desc: d });
      if (target.page) { for (const f of focusFlow(boxes)) findings.push({ kind: f.kind, plugin: label, desc: f.desc }); ranChecks.add('pageorder'); }
      // The same walk backwards (Shift+Tab): a trap can hold in one direction only.
      const back = [];
      if (modalOpen) { await evalv(intoModal); held = true; left = new Set(); }
      for (let i = 0; i < 60; i++) { await pressKey('Tab', 'Tab', 9, undefined, 8); await new Promise((r) => setTimeout(r, TAB_SETTLE_MS)); if (modalOpen) held = !(await settledInModal(evalv, held ? 500 : 0, left)); back.push(await evalv(deepSweepExpression(null, 'active'))); }
      const stops = (await evalv(deepSweepExpression(null, 'stops'))) ?? 0, parts = (await evalv(deepSweepExpression(null, 'parts'))) ?? [];
      // A modal dialog keeps the focus inside it on purpose (it closes with Escape): a round inside one is not a trap.
      const inModal = async (ids) => !!(await evalv(`(() => { const all = [...document.querySelectorAll('*')]; return ${JSON.stringify(ids)}.every((i) => { const el = all[i]; if (!el) return false; const d = el.closest('[aria-modal=true],dialog[open]'); if (!d) return false; try { return d.getAttribute('aria-modal') === 'true' || d.matches(':modal'); } catch (e) { return d.getAttribute('aria-modal') === 'true'; } }); })()`));
      for (const [walk, how] of [[seq, ''], [back, ' (with Shift+Tab)']]) {
        const trap = tabTrap(walk, { stops, parts });
        if (!trap) continue;
        if (trap.cycle && await inModal(trap.ids)) continue;
        findings.push({ kind: 'tabtrap', plugin: label, desc: trap.cycle ? `Tab goes round ${trap.cycle.length} controls (${trap.cycle.join(', ')}) and never leaves them${how}` : `${trap.at}${how}` });
        break;
      }
      ranChecks.add('tabtrap');
    });
    if (target.harness) await step(async () => {
      await evalv(MODALS('back'));
      const r = await evalv(OPENS_WITHOUT_FOCUS);
      if (r?.tried) ranChecks.add('modalescape');
      for (const d of r?.out ?? []) findings.push({ kind: 'modalescape', plugin: label, desc: d });
    });
    await step(async () => {
      // a modal dialog keeps the focus inside it. Tab and Shift+Tab are pressed round it from its first control, and
      // the first press that lands on the page behind it (a control the dialog covers) is said, with where it went.
      const start = await evalv(`(() => { const d = ${OPEN_MODAL}; if (!d) return null; const f = [...d.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,[tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.getClientRects().length); (f[0] || d).focus?.(); const h = d.getAttribute('aria-label') || (d.querySelector('h1,h2,h3,[class*=title]') || {}).textContent || ''; return { n: f.length, desc: (d.tagName.toLowerCase() + (typeof d.className === 'string' && d.className.trim() ? '.' + d.className.trim().split(/\\s+/)[0] : '') + (h.trim() ? ' "' + h.trim().slice(0, 40) + '"' : '')) }; })()`);
      if (!start) return;
      ranChecks.add('modalescape');
      for (const [mods, how] of [[0, ''], [8, ' (with Shift+Tab)']]) {
        const walk = [];
        for (let i = 0; i < start.n + 2; i++) { await pressKey('Tab', 'Tab', 9, undefined, mods); await new Promise((r) => setTimeout(r, TAB_SETTLE_MS)); walk.push(await settledInModal(evalv, walk.at(-1) ? 0 : 500)); }
        const out = modalEscape(walk);
        if (out) { findings.push({ kind: 'modalescape', plugin: label, desc: `${start.desc}: Tab leaves it for ${out}, on the page behind it${how}` }); break; }
        await evalv(`(() => { const d = ${OPEN_MODAL}; const f = d && d.querySelector('button,a[href],input:not([type=hidden]),select,textarea,[tabindex]:not([tabindex="-1"])'); (f || d)?.focus?.(); })()`);
      }
    });
    if (target.harness) await step(async () => { await evalv(MODALS('aside')); });
    await step(async () => {
      // what shows on hover shows on a tap too. Each tip trigger is hovered with the pointer; one that shows something
      // is then tapped with a touch screen emulated, and one whose tap never shows it (or closes it as it opens) is said.
      const triggers = (await evalv(tapProbeExpression(roots, 'list'))) ?? [];
      if (!triggers.length) return;
      const centre = async (i) => evalv(`(() => { const el = document.querySelector('[data-dse-tap="${i}"]'); if (!el) return null; el.scrollIntoView({ block: 'center', inline: 'center' }); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      const fresh = async (before) => ((await evalv(tapProbeExpression(roots, 'pops'))) ?? []).filter((p) => !before.has(p.id));
      const waitFor = async (before, ms) => { for (let t = 0; t < ms; t += 100) { const f = await fresh(before); if (f.length) return f[0]; await new Promise((r) => setTimeout(r, 100)); } return null; };
      const block = `window.__dseTapNav = window.__dseTapNav || ((e) => { const a = e.target.closest && e.target.closest('a[href]'); if (a) e.preventDefault(); }); document.addEventListener('click', window.__dseTapNav, true); true`;
      await evalv(block);
      try {
        for (const t of triggers) {
          const at = await centre(t.i);
          if (!at) continue;
          const before = new Set(((await evalv(tapProbeExpression(roots, 'pops'))) ?? []).map((p) => p.id));
          await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] }, sessionId);
          const hover = await waitFor(before, 1800);
          await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 }, sessionId);
          await pressKey('Escape', 'Escape', 27);
          await evalv(`${ACTIVE} && ${ACTIVE}.blur && ${ACTIVE}.blur()`);
          if (!hover) continue;
          ranChecks.add('tapcontent');
          await new Promise((r) => setTimeout(r, 600));
          const before2 = new Set(((await evalv(tapProbeExpression(roots, 'pops'))) ?? []).map((p) => p.id));
          await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 }, sessionId);
          try {
            // A phone's tap puts the pointer where it lands. Chrome keeps the mouse where the hover above left it, and
            // right after the tap moves the hover back there: a mouse-out no phone sends, closing what the tap opened.
            await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] }, sessionId);
            await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at[0], y: at[1] }] }, sessionId);
            await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, sessionId);
            const tap = await waitFor(before2, 1800);
            if (!tap) findings.push({ kind: 'tapcontent', plugin: label, desc: `${t.desc}: what it shows on hover (${hover.desc}${hover.tip ? ` "${hover.tip}"` : ''}) never shows on a tap` });
            await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 }, sessionId);
            await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 2, y: 2 }] }, sessionId);
            await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, sessionId);
          } finally { await send('Emulation.setTouchEmulationEnabled', { enabled: false }, sessionId).catch(() => {}); }
          await pressKey('Escape', 'Escape', 27);
        }
      } finally { await evalv(`document.removeEventListener('click', window.__dseTapNav, true); document.querySelectorAll('[data-dse-tap]').forEach((e) => e.removeAttribute('data-dse-tap')); true`); }
    });
    if (target.harness) await step(async () => { await evalv(MODALS('back')); });
    await step(async () => {
      // Escape is judged on a dialog that lies over the page; one drawn open in its flow, with nothing that opened it,
      // is said not judged here (where a control opens it, the opener check below judges it). One a press opened before
      // the check was opened by a control, so it is judged wherever it lies.
      const at = (await evalv(deepSweepExpression(roots, 'dialogsAt'))) ?? [];
      if (!revealedBy) for (const d of at.filter((x) => !x.over)) notJudged.push(`Escape on ${d.desc} (${label}): drawn open in the page with nothing that opened it, so it is judged only where a control opens it`);
      const open = at.filter((x) => x.over || revealedBy);
      if (!open.length) return;
      // The last drawn first, as it lies on top; one the focus cannot reach under another is tried again once that closes.
      const escape = async (d) => { await pressKey('Escape', 'Escape', 27); for (let t = 0; t < 600; t += 50) { if (!(await evalv(ESCAPE_ON(d.i, 'shown')))) return true; await new Promise((r) => setTimeout(r, 50)); } return false; };
      let left = [...open].reverse(), kept = [];
      for (let moved = true; moved && left.length;) {
        moved = false;
        const next = [];
        for (const d of left) {
          const into = await evalv(ESCAPE_ON(d.i, 'focus'));
          if (into === null) { moved = true; continue; }   // closed with another
          if (!into) { next.push(d); continue; }
          moved = true;
          if (!(await escape(d))) kept.push(d);
        }
        left = next;
      }
      // Nothing in it takes the focus: Escape is pressed as it is, but for one a dialog that stayed open lies over.
      for (const d of left) { if (kept.length) notJudged.push(`Escape on ${d.desc} (${label}): it lies under a dialog that stayed open, so the focus never reached it`); else if (!(await escape(d))) kept.push(d); }
      await evalv(`document.querySelectorAll('[data-dse-esc]').forEach((e) => e.removeAttribute('data-dse-esc')); true`);
      for (const desc of new Set(kept.map((d) => d.desc))) findings.push({ kind: 'escape', plugin: label, desc });
    });
    if (target.harness) await step(async () => { await evalv(MODALS('aside')); });
    await step(async () => {
      await send('Emulation.setEmulatedMedia', { features: [...media0, { name: 'prefers-reduced-motion', value: 'reduce' }] }, sessionId);
      for (const d of (await evalv(deepSweepExpression(roots, 'moving'))) ?? []) findings.push({ kind: 'motion', plugin: label, desc: d });
      ranChecks.add('motion');
    });
    await step(async () => {
      const normal = new Set(findings.filter((f) => f.kind === 'focus' && f.plugin === label).map((f) => f.desc));
      await send('Emulation.setEmulatedMedia', { features: [...media0, { name: 'forced-colors', value: 'active' }] }, sessionId);
      // A page of many examples is read some at a time here too: in one go it never ended, and high contrast went unread.
      const swept = await sweepPage(send, sessionId, roots, true, STATE_MAP), r2 = swept?.result?.value;
      if (!r2) throw new Error(`the page could not be read in high contrast: ${swept?.exceptionDetails?.exception?.description?.split('\n')[0] ?? 'no answer'}`);
      await evalv(`document.querySelectorAll('[data-dse-click]').forEach((el) => el.removeAttribute('data-dse-click'))`);
      for (const d of new Set(r2.noFocus)) if (!normal.has(d)) findings.push({ kind: 'forcedfocus', plugin: label, desc: d });
      // What vanishes in high-contrast mode: an icon painted with a background colour (a mask), which the mode turns into
      // the page's own colour, or text it can no longer tell from its background. Only what reads at rest counts.
      const iconAtRest = new Set(findings.filter((f) => f.kind === 'iconcontrast').map((f) => f.desc));
      const textAtRest = new Set(findings.filter((f) => f.kind === 'contrast').map((f) => `${f.desc}|${f.text}`));
      const once = new Set();
      for (const f of iconContrastFindings(r2?.iconEls ?? [], 'high contrast')) if (!iconAtRest.has(f.desc) && !once.has(f.desc)) { once.add(f.desc); findings.push({ kind: 'forcedcontrast', plugin: label, desc: f.desc, ratio: f.ratio, threshold: 3, what: 'icon' }); }
      for (const f of contrastFindings(r2?.textEls ?? [], 'high contrast')) if (!f.cannotCompute && !textAtRest.has(`${f.desc}|${f.text}`)) findings.push({ kind: 'forcedcontrast', plugin: label, desc: f.desc, text: f.text, ratio: f.ratio, threshold: f.threshold, what: 'text' });
      // a state drawn only by colours the mode replaces looks like the rest there.
      for (const d of (await evalv(forcedStateExpression(roots))) ?? []) findings.push({ kind: 'forcedstate', plugin: label, desc: d });
      ranChecks.add('forcedstate');
      // The control edges (1.4.11) read again here: high contrast mode drops every shadow and repaints the colours,
      // so an edge drawn with a box-shadow, or with a background colour standing in for a border, leaves the control
      // with no outline to find. Only an edge that read at rest counts: one already too faint is 1.4.11's own
      // finding (edgeOf holds those), never this one.
      await evalv(WCAG_PAGE_SOURCE + '; true');
      for (const sel of roots ?? [null]) {
        for (const f of (await wcagRun(sel, true))?.out ?? []) {
          if (edgeOf.has(edgeKey(sel, f))) continue;
          findings.push({ kind: 'forcedborder', plugin: label, desc: sel ? `${f.desc} in ${sel}` : f.desc });
        }
      }
      ranChecks.add('forcedborder');
    });
    await send('Emulation.setEmulatedMedia', { features: media0 }, sessionId).catch(() => {});
    await step(async () => {
      // WCAG 1.4.12: the spacing a reader may set; only text that is newly cut off counts.
      const before = new Set((await evalv(deepSweepExpression(roots, 'clipped'))) ?? []);
      await evalv(`(() => { const s = document.createElement('style'); s.id = '__designSystemEngine_spacing'; s.textContent = '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }'; document.head.appendChild(s); })()`);
      for (const d of (await evalv(deepSweepExpression(roots, 'clipped'))) ?? []) if (!before.has(d)) findings.push({ kind: 'spacing', plugin: label, desc: d });
      await evalv(`document.getElementById('__designSystemEngine_spacing')?.remove()`);
      ranChecks.add('spacing');
    });
    // Each component on a 320px screen: one that cannot be narrower makes the page scroll sideways wherever it is.
    if (roots) await step(async () => {
      await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 1, mobile: false }, sessionId);
      try {
        for (const x of (await evalv(deepSweepExpression(roots, 'narrow'))) ?? []) findings.push({ kind: 'reflow', plugin: label, desc: `${x.el} (it cannot be narrower than ${x.width}px, wider than a 320px screen) in ${x.sel}` });
        ranChecks.add('reflow');
      } finally { await send('Emulation.clearDeviceMetricsOverride', {}, sessionId); }
    });
    // Zoomed to 200% and 400%: the main action a bar that stays on screen hides, on a page (user-settings.mjs).
    if (target.page) await step(async () => {
      try {
        for (const z of ZOOM_LEVELS) {
          await send('Emulation.setDeviceMetricsOverride', { width: z.width, height: z.height, deviceScaleFactor: 1, mobile: false }, sessionId);
          for (const d of (await evalv(ZOOM_HIDDEN_JS(roots))) ?? []) findings.push({ kind: 'zoomhidden', plugin: label, desc: `zoomed to ${z.zoom}%: ${d}` });
        }
        ranChecks.add('zoomhidden');
      } finally { await send('Emulation.clearDeviceMetricsOverride', {}, sessionId); }
    });
    // With a magnifier: a field whose message is out of the lens's view of it.
    await step(async () => {
      for (const d of (await evalv(FAR_MESSAGE_JS(roots))) ?? []) findings.push({ kind: 'farmessage', plugin: label, desc: d });
      ranChecks.add('farmessage');
    });
    // The day its words are translated: each component and state with longer words, one long word, a taller script and,
    // where the system supports it, the page reversed (longer-text.mjs). On the page already open, its words put back.
    // Components only: a page read as a whole holds the product's own words and layout.
    if (roots) await step(async () => {
      const got = await evalv(WORDS_JS(roots, { rtl: cfg.rtl, names: drawnNames, settle: SETTLE_TRANSITIONS }));
      if (!got) throw new Error('the page did not answer with its words changed');
      for (const f of wordFindings(got.faults)) findings.push({ ...f, ...(f.kind === 'reversed' ? { kind: 'reversed' } : { kind: 'longtext' }), plugin: label });
      if (got.tried.some((c) => c !== 'reversed')) ranChecks.add('longtext');
      if (got.tried.includes('reversed')) ranChecks.add('reversed');
      for (const [c, why] of Object.entries(got.not)) { const line = `with ${CONDITIONS[c]}: ${why}`; if (!/^no words/.test(why)) notJudged.push(line); }
    });
    if (cfg.a11y?.reflow === true) await step(async () => {
      await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 1, mobile: false }, sessionId);
      const r3 = await evalv(deepSweepExpression(null, 'reflow'));
      if (r3 && r3.scrollWidth > r3.width + 1) findings.push({ kind: 'reflow', plugin: label, desc: `${label}: ${r3.scrollWidth}px wide at 320px` });
      ranChecks.add('reflow');
      await send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
    });
    await step(async () => {
      // WCAG 1.4.4: at 200% zoom (half the CSS width) no text newly cut off.
      await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
      const before = new Set((await evalv(deepSweepExpression(roots, 'clipped'))) ?? []);
      await send('Emulation.setDeviceMetricsOverride', { width: 640, height: 450, deviceScaleFactor: 2, mobile: false }, sessionId);
      for (const d of (await evalv(deepSweepExpression(roots, 'clipped'))) ?? []) if (!before.has(d)) findings.push({ kind: 'zoom', plugin: label, desc: d });
      await send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
      ranChecks.add('zoom');
    });
    await step(async () => {
      // Rendered role against the contract's authored semantics (contract.authored.json).
      const want = contractSemantics(ROOT, cfg);
      if (!Object.keys(want).length) return;
      await send('DOM.enable', {}, sessionId);
      const doc = await send('DOM.getDocument', { depth: 0 }, sessionId);
      for (const [comp, role] of Object.entries(want)) {
        if (components.length && !components.includes(comp)) continue;
        // Where it is drawn, never the page's own menu that shares its class; a stand-in is not the component.
        const sel = ownSection(comp, selOf(comp));
        if (!sel || standIns.has(comp)) continue;
        let q;
        try { q = await send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: sel }, sessionId); } catch { continue; }
        if (!q?.nodeId) continue;
        const ax = await send('Accessibility.getPartialAXTree', { nodeId: q.nodeId, fetchRelatives: false }, sessionId);
        const got = String(ax?.nodes?.[0]?.role?.value ?? '').toLowerCase();
        if (got && !sameRole(got, role)) findings.push({ kind: 'semantics', plugin: label, desc: `${comp} (${selOf(comp)})`, got, want: role });
      }
    });
    await step(async () => {
      // Figma accessibility annotations as facts: the role, name, heading level or alt text a note
      // states, against what the component (or the named inner part) renders.
      const facts = annotationFactsFor(ROOT, cfg);
      if (!Object.keys(facts).length) return;
      let contract = {};
      try { contract = (await import(pathToFileURL(resolve(ROOT, cfg.paths?.structureContract ?? 'structure-contract.mjs')).href)).CONTRACT ?? {}; } catch { /* parts are optional */ }
      await send('DOM.enable', {}, sessionId);
      const doc = await send('DOM.getDocument', { depth: 0 }, sessionId);
      const axOf = async (selector, want = null) => {
        let q;
        try { q = await send('DOM.querySelector', { nodeId: doc.root.nodeId, selector }, sessionId); } catch { return null; }
        if (!q?.nodeId) return null;
        let ax = (await send('Accessibility.getPartialAXTree', { nodeId: q.nodeId, fetchRelatives: false }, sessionId))?.nodes?.[0];
        if (!ax) return null;
        // A plain wrapper (a div, a label around its input) may hold the component's own control, but a control it holds
        // is not always the component (a card is not the link inside it, a dialog's wrapper is not its Close button).
        if (/^(generic|none|labeltext|group|section|presentation)$/i.test(String(ax.role?.value ?? '')) || ax.ignored) {
          let ix = null;
          if (want) {
            // The role the annotation names, looked for by the role the browser gives each element inside (a native
            // <dialog>, <a href>, <li> or <input type=number> counts, not only a role attribute). When nothing inside
            // has it, the wrapper's own role is the answer.
            for (const role of [want, ...(AX_ROLE_ALIASES[want] ?? [])]) {
              const found = (await send('Accessibility.queryAXTree', { nodeId: q.nodeId, role }, sessionId).catch(() => null))?.nodes ?? [];
              ix = found.find((n) => !n.ignored) ?? null;
              if (ix) break;
            }
            // A subtree the tree leaves out (a harness host it ignores) has no computed roles to search: the element
            // that declares the role, or its native equivalent, is read on its own.
            if (!ix) {
              const wanted = `[role="${want}"]${{ textbox: ',input:not([type]),input[type=text],input[type=email],input[type=search],textarea', spinbutton: ',input[type=number]', button: ',button' }[want] ?? ''}`;
              const inner = await send('DOM.querySelector', { nodeId: q.nodeId, selector: wanted }, sessionId).catch(() => null);
              if (inner?.nodeId) ix = (await send('Accessibility.getPartialAXTree', { nodeId: inner.nodeId, fetchRelatives: false }, sessionId))?.nodes?.[0] ?? null;
            }
          } else {
            // No role named (a name, a heading level, a pressed state): the one control it wraps, when it wraps exactly
            // one. A control inside another (an icon's role inside its button) is not counted; a container of several
            // controls is read as itself.
            const obj = await send('DOM.resolveNode', { nodeId: q.nodeId }, sessionId).catch(() => null);
            const one = obj?.object?.objectId ? await send('Runtime.callFunctionOn', { objectId: obj.object.objectId, returnByValue: true, arguments: [{ value: WRAPPED_CONTROL }],
              functionDeclaration: 'function (sel) { const all = [...this.querySelectorAll(sel)]; const top = all.filter((el) => !all.some((o) => o !== el && o.contains(el))); return top.length === 1 ? all.indexOf(top[0]) : -1; }' }, sessionId).catch(() => null) : null;
            const at = one?.result?.value;
            if (Number.isInteger(at) && at >= 0) {
              const id = (await send('DOM.querySelectorAll', { nodeId: q.nodeId, selector: WRAPPED_CONTROL }, sessionId).catch(() => null))?.nodeIds?.[at];
              if (id) ix = (await send('Accessibility.getPartialAXTree', { nodeId: id, fetchRelatives: false }, sessionId))?.nodes?.[0] ?? null;
            }
          }
          if (ix && !/^(generic|none)$/i.test(String(ix.role?.value ?? ''))) ax = ix;
        }
        const prop = (n) => ax.properties?.find((p) => p.name === n)?.value?.value;
        return { role: String(ax.role?.value ?? '').toLowerCase(), name: String(ax.name?.value ?? ''), level: prop('level'), pressed: prop('pressed') };
      };
      for (const [comp, { facts: f, layers }] of Object.entries(facts)) {
        if (components.length && !components.includes(comp)) continue;
        if (Object.keys(f).length) {
          // A stand-in is not the component: said not checked, never counted as rendering something else than Figma says.
          if (standIns.has(comp)) continue;
          const got = await axOf(ownSection(comp, selOf(comp)), f.role ? String(f.role).toLowerCase() : null);
          if (got) for (const d of annotationMismatches(f, got)) findings.push({ kind: 'annotation', plugin: label, desc: `${comp}: ${d}` });
        }
        // A note on an inner layer is checked on the part the contract names the same way.
        for (const { layer, facts: lf } of layers) {
          if (lf.part && !lf.role && !lf.name && !lf.level) continue;   // a part role: the part-role step below checks it
          const part = (contract[comp]?.children ?? []).find((c) => String(c.name ?? '').toLowerCase() === String(layer).toLowerCase());
          if (!part?.cssSelector) { findings.push({ kind: 'annotation', plugin: label, desc: `${comp} › ${layer}: not checked, the contract has no part named "${layer}" (add it to children with its cssSelector)` }); continue; }
          const got = await axOf(ownSection(comp, part.cssSelector));
          if (got) for (const d of annotationMismatches(lf, got)) findings.push({ kind: 'annotation', plugin: label, desc: `${comp} › ${layer}: ${d}` });
        }
      }
    });
    await step(async () => {
      // Roles as contracts: what each declared role requires, on the rendered instances. The role
      // comes from the contract's authored semantics, or from a Figma note (which wins when both exist).
      const roles = Object.fromEntries(Object.entries(contractSemantics(ROOT, cfg)).map(([c, r]) => [c, { role: r }]));
      for (const [c, { facts: f }] of Object.entries(annotationFactsFor(ROOT, cfg))) if (f.role) roles[c] = { role: f.role, pressed: !!f.pressed };
      for (const [comp, r] of Object.entries(roles)) {
        if (components.length && !components.includes(comp)) continue;
        const sel = ownSection(comp, selOf(comp));
        if (!sel) continue;
        for (const problem of (await evalv(roleContractExpression(sel, r.role, { pressed: r.pressed }))) ?? []) findings.push({ kind: 'rolecontract', plugin: label, desc: `${comp} (${r.pressed ? 'toggle button' : r.role}): ${problem}` });
      }
    });
    await step(async () => {
      // Part roles and behaviours as contracts. A part's role comes from the annotation on its Figma layer; a
      // behaviour from the component's role and its annotations. Behaviours need the component's own script: on the
      // engine's control center, which draws markup only, they are listed as not checked.
      let snap = {};
      try { snap = JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.compPropsSnapshot ?? 'figma-component-props.snapshot.json'), 'utf8')); } catch { /* no annotations */ }
      // Only the notes that are requirements: a note in a design-intent category (Intent, Implementation…) asks nothing.
      const cats = loadCategories(ROOT, cfg);
      let authored = {};
      try { authored = JSON.parse(readFileSync(resolve(ROOT, cfg.contracts?.authored ?? 'contract.authored.json'), 'utf8'))?.components ?? {}; } catch { /* none */ }
      let contract = {};
      try { contract = (await import(pathToFileURL(resolve(ROOT, cfg.paths?.structureContract ?? 'structure-contract.mjs')).href)).CONTRACT ?? {}; } catch { /* parts are optional */ }
      const roles = Object.fromEntries(Object.entries(contractSemantics(ROOT, cfg)).map(([c, r]) => [c, r]));
      for (const [c, v] of Object.entries(snap)) { const w = !c.startsWith('_') && roleWordOf(requirementEntry(v, cats, cfg)?.annotations ?? []); if (w) roles[c] = w; }   // the role as Figma writes it (togglebutton, disclosure)
      // States follow their props: on the control center, each option's effect is in its data (the code's selector for it).
      if (target.controlCenter) {
        // Read back in slices: the whole list, every option of every component, is 12 MB on a large library, and Node 24
        // closes the connection on a message past 4 MB, so every part of the control center closed its browser on a
        // team's laptop with nothing checked. Kept to this page's components here, so no name is written into the code
        // the page runs.
        const ccText = await evaluateLarge(send, sessionId, `(() => { try { return (self.CC_DATA || JSON.parse(self.CC_DATA_JSON || document.getElementById('cc-data').textContent)).components || []; } catch (e) { return []; } })()`);
        let cc = []; try { cc = JSON.parse(ccText ?? '[]'); } catch { /* none read */ }
        const want = target.only ?? (components.length ? components : null);
        if (want) cc = cc.filter((c) => want.includes(c.name));
        for (const f of stateFindings((cc ?? []).map((c) => ({ ...c, role: roles[c.name] ?? c.role })))) if (!components.length || components.includes(f.component)) findings.push({ kind: 'statefollows', plugin: label, desc: f.message });
      }
      const names = [...new Set([...Object.keys(roles), ...Object.keys(snap).filter((k) => !k.startsWith('_'))])];
      const KEY = { ' ': [' ', 'Space', 32, ' '], Enter: ['Enter', 'Enter', 13, '\r'], Escape: ['Escape', 'Escape', 27], ArrowRight: ['ArrowRight', 'ArrowRight', 39], ArrowDown: ['ArrowDown', 'ArrowDown', 40], ArrowUp: ['ArrowUp', 'ArrowUp', 38], ArrowLeft: ['ArrowLeft', 'ArrowLeft', 37], Home: ['Home', 'Home', 36], End: ['End', 'End', 35] };
      // A control center that inlines the system's own scripts (systemScripts) runs its components as the product does.
      const scripted = target.controlCenter ? !!(await evalv(`!!document.querySelector('script[data-system-script]')`)) : true;
      let n = 0;
      for (const comp of names) {
        if (components.length && !components.includes(comp)) continue;
        const sel = selOf(comp);
        if (!sel) continue;
        const entry = requirementEntry(snap[comp] ?? {}, cats, cfg);
        // The parts Figma's annotations name, else the ones a control's layers say by their names (Label, Error message).
        const annotated = partRolesOf(entry);
        const parts = annotated.length ? annotated : partsFromNames((contract[comp]?.children ?? []).map((c) => c.name), roles[comp] ?? null);
        for (const { layer, part, fromName } of parts) {
          const partSel = (contract[comp]?.children ?? []).find((c) => String(c.name ?? '').toLowerCase() === String(layer).toLowerCase())?.cssSelector ?? null;
          // A label outside the shadow root its control sits in is said apart: wiring no browser makes yet.
          for (const problem of (await evalv(partRoleExpression(sel, partSel, layer, part))) ?? []) findings.push({ kind: problem?.notYet ? 'partnotyet' : 'partrole', plugin: label, desc: `${comp}: ${problem?.notYet ?? problem}${fromName ? ' (the part read from its layer\'s name: annotate it in Figma to confirm)' : ''}` });
        }
        const plan = behavioursFor(roles[comp] ?? '', entry.annotations ?? [], authored[comp]?.behaviourExceptions ?? {});
        for (const w of plan.weak) findings.push({ kind: 'behaviour', plugin: label, desc: `${comp}: the exception for "${w.id}" gives no link to the decision (an ADR or a pull request), so it is still checked` });
        if (!plan.rows.length) continue;
        if (target.controlCenter && !scripted) { behavioursNotChecked.add(comp); continue; }
        const mark = `b${n++}`;
        if (!(await evalv(markInstanceExpression(sel, mark, roles[comp] ?? null)))) continue;
        for (const row of plan.rows) {
          if (row.ifClickWorks) {
            await evalv(behaviourExpression(mark, row, 'before'));
            await evalv(`document.querySelector('[data-dse-control="${mark}"]').click()`);
            const clicked = await evalv(behaviourExpression(mark, row, 'after'));
            await evalv(behaviourExpression(mark, row, 'undo'));
            if (!clicked?.ok) continue;
          }
          const tries = row.act.keys ? row.act.keys.map((k) => ({ keys: [k] })) : [row.act];
          const results = [];
          for (const t of tries) {
            const before = await evalv(behaviourExpression(mark, row, 'before'));
            if (!before) break;
            if (t.click) await evalv(`document.querySelector('[data-dse-control="${mark}"]').click()`);
            else if (t.type) await send('Input.insertText', { text: t.type }, sessionId);
            else for (const k of t.keys) await pressKey(...KEY[k]);
            results.push(await evalv(behaviourExpression(mark, row, 'after')));
            await evalv(behaviourExpression(mark, row, 'undo'));
          }
          // Arrow keys: either direction will do. Every other key, and a click, must each work.
          const ok = row.expect === 'focus-moves' ? results.some((r) => r?.ok) : results.length && results.every((r) => r?.ok);
          // Each behaviour tried, passed or not, and on which page: a behaviour that passes leaves no finding, so without
          // this nobody can tell one that ran from one that never did (a story, which runs the component's script, and the
          // control center, which may not).
          if (results.length) behavioursTried.push({ page: label, component: comp, behaviour: row.id, says: row.says, ok: !!ok });
          if (!ok && results.length) findings.push({ kind: 'behaviour', plugin: label, desc: `${comp}: ${row.says} (${row.from}), but ${results.find((r) => !r?.ok)?.saw || 'nothing happened'}` });
        }
      }
    });
    await step(async () => {
      // Composite widgets move with the arrow keys.
      for (const g of (await evalv(deepSweepExpression(roots, 'composites', STAGE))) ?? []) {
        const started = await evalv(`(() => { const g = document.querySelector('[data-design-system-engine-group="${g.i}"]'); if (!g) return false; const items = [...g.querySelectorAll('[role=radio],[role=tab],[role=menuitem],[role=option]')]; const s = items.find((x) => x.tabIndex >= 0) || items[0]; s.focus(); window.__designSystemEngineStart = s; return ${ACTIVE} === s; })()`);
        if (!started) continue;
        const vertical = ['menu', 'listbox'].includes(g.role);
        await pressKey(vertical ? 'ArrowDown' : 'ArrowRight', vertical ? 'ArrowDown' : 'ArrowRight', vertical ? 40 : 39);
        const moved = await evalv(`(() => { const g = document.querySelector('[data-design-system-engine-group="${g.i}"]'); return !!g && ${ACTIVE} !== window.__designSystemEngineStart && g.contains(${ACTIVE}); })()`);
        if (!moved) findings.push({ kind: 'arrows', plugin: label, desc: `${g.desc} [role=${g.role}]` });
      }
    });
    await step(async () => {
      // Controls built from plain elements respond to Enter (and Space). Last, since it presses keys
      // on the page: the click is caught before the element's own handler, so nothing navigates.
      for (const w of (await evalv(deepSweepExpression(roots, 'widgets', STAGE))) ?? []) {
        // A tab that is chosen as the arrows reach it is never waiting for a key: nothing to press on the ones not chosen.
        if (w.role === 'tab') {
          const chosen = `(() => { const el = document.querySelector('[data-design-system-engine-kbd="${w.i}"]'), g = el && el.closest('[role=tablist]'); const tabs = g ? [...g.querySelectorAll('[role=tab]')] : []; return { at: tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true'), self: tabs.indexOf(el), on: tabs.findIndex((t) => t.tabIndex >= 0) }; })()`;
          const was = await evalv(chosen);
          if (was && was.at >= 0 && was.at !== was.self && was.on === was.at) {
            await evalv(`(() => { const el = document.querySelector('[data-design-system-engine-kbd="${w.i}"]'); [...el.closest('[role=tablist]').querySelectorAll('[role=tab]')][${was.at}].focus(); })()`);
            await pressKey('ArrowRight', 'ArrowRight', 39); await new Promise((r) => setTimeout(r, 60));
            const now = await evalv(chosen);
            if (now && now.at !== was.at) continue;
          }
        }
        const keys = ['checkbox', 'switch', 'radio', 'option'].includes(w.role) ? [[' ', 'Space', 32, ' ']] : w.role === 'button' ? [['Enter', 'Enter', 13, '\r'], [' ', 'Space', 32, ' ']] : [['Enter', 'Enter', 13, '\r']];
        for (const [key, code, kc, text] of keys) {
          const armed = await evalv(`(() => { const el = document.querySelector('[data-design-system-engine-kbd="${w.i}"]'); if (!el) return false;
            const aria = () => [...el.attributes].filter((a) => /^aria-(checked|pressed|selected|expanded)$/.test(a.name)).map((a) => a.name + '=' + a.value).join();
            if (/^(tab|radio|option)$/.test(el.getAttribute('role')) && /=true/.test(aria())) return false;   // chosen already: there is nothing for the key to do
            window.__designSystemEngineHit = 0; window.__designSystemEngineAria = aria; window.__designSystemEngineWas = aria();
            el.__designSystemEngineOn = (e) => { window.__designSystemEngineHit++; e.preventDefault(); e.stopImmediatePropagation(); };
            el.addEventListener('click', el.__designSystemEngineOn, true); el.focus(); return ${ACTIVE} === el; })()`);
          if (!armed) break;   // not focusable: the keyboard check already reports it
          await pressKey(key, code, kc, text);
          const hit = await evalv(`(() => { const el = document.querySelector('[data-design-system-engine-kbd="${w.i}"]'); if (!el) return true; el.removeEventListener('click', el.__designSystemEngineOn, true); return window.__designSystemEngineHit > 0 || window.__designSystemEngineAria() !== window.__designSystemEngineWas; })()`);
          if (!hit) { findings.push({ kind: 'activate', plugin: label, desc: `${w.desc} [role=${w.role}] (${code})` }); break; }
        }
      }
    });
    await step(async () => {
      // A dialog or menu opened from its trigger closes on Escape and gives the focus back to the trigger.
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      await evalv(ANNOUNCE_JS);
      for (const t of (await evalv(deepSweepExpression(roots, 'openers', STAGE))) ?? []) {
        await evalv('window.__dseAnnounce.start()');
        if (!(await evalv(openerExpression(t.i, 'open')))) continue;
        await wait(200);
        const what = await evalv(openerExpression(t.i, 'opened'));
        const heardNow = await evalv('window.__dseAnnounce.stop()');
        if (!what) { await evalv(openerExpression(t.i, 'done')); continue; }   // nothing opened that the page shows: not judged
        // what a screen reader says as it opens (the focus going into it, or its words in a live region).
        if (heardNow) {
          changes.push({ page: label, what: `${t.desc} opens ${what}`, ...heardNow });
          for (const u of heardNow.unheard ?? []) findings.push({ kind: 'unannounced', plugin: label, desc: `${u.desc} "${u.text}" (opened by ${t.desc}): ${u.why}` });
        }
        await pressKey('Escape', 'Escape', 27);
        await wait(200);
        const after = await evalv(openerExpression(t.i, 'after'));
        if (after && !after.closed) { findings.push({ kind: 'escape', plugin: label, desc: `${what} (opened by ${t.desc})` }); await evalv(openerExpression(t.i, 'close')); continue; }
        await evalv(openerExpression(t.i, 'done'));
        if (after && !after.back) findings.push({ kind: 'focusreturn', plugin: label, desc: `${t.desc}: the focus goes to ${after.at || 'the page'}` });
      }
    });
    if (target.page && !roots) await step(async () => {
      // An app page names what it is about with one main heading; a component page or a story does not have to.
      const h1 = (await evalv(deepSweepExpression(null, 'headings'))) ?? [];
      if (h1.length !== 1) findings.push({ kind: 'heading', plugin: label, desc: h1.length ? `${label}: ${h1.length} main headings (${h1.slice(0, 3).join(', ')})` : `${label}: no main heading (h1)` });
    });
    // What the page shows of the criteria that belong to a page (its title, its language, a way past its repeated
    // blocks, its navigation, its help, its forms): tried across the pages once all are read.
    if (target.page) await step(async () => {
      const facts = await evalv(PAGE_FACTS);
      if (facts && typeof facts === 'object') pageFacts.push({ label, ...(target.product ? { product: target.product } : {}), ...facts });
    });

    if (axeSource) {
      const v = await runAxe(send, sessionId, axeSource, roots, !!target.controlCenter);
      if (v) for (const row of v) axeViolations.push(row);
      else unfinished.push(`${label}: axe-core's rules (the scan did not finish)`);
    }
    if (ibmSource) {
      try {
        await send('Runtime.evaluate', { expression: ibmSource, returnByValue: false }, sessionId);
        const v = (await send('Runtime.evaluate', { expression: IBM_JS(roots), awaitPromise: true, returnByValue: true }, sessionId))?.result?.value;
        if (typeof v === 'string' && !v.startsWith('ERR:')) for (const x of JSON.parse(v)) ibmResults.push(x);
        else unfinished.push(`${label}: ${IBM_LABEL}'s rules (the scan did not finish)`);
      } catch { unfinished.push(`${label}: ${IBM_LABEL}'s rules (the scan did not finish)`); }
    }
    await send('Target.closeTarget', { targetId });
    } catch (e) { if (!cut && !(await browserClosed(e, target, before))) throw e; }
  }
  endCut();
  settle();
  for (const bad of invalidRoots) unread.push(`${String(bad).replace(/^\./, '')} (its selector ${bad} is not valid CSS, so it was not checked)`);
  roots = dsRoots;
  // A flow walked through, where the project asks for one (a11y.walkFlows: true): each step filled in with values of
  // its own and sent, so 3.3.7 Redundant Entry is decided rather than left to a person. It types into a running
  // product and presses its buttons, which is why it is never on by default and stops before a step that pays, signs
  // or deletes (flow-walk.mjs).
  const flowsNamed = cfg.a11y?.flows ?? [];
  let walked = [];
  if (cfg.a11y?.walkFlows === true && flowsNamed.length && pageFacts.length && !outOfTime) {
    const steps = matchFlows(pageFacts, flowsNamed);
    const opener = async (url) => {
      const { targetId, sessionId } = await openPage(send, url);
      await waitForTrue(send, sessionId, pageLoadedExpression(waitFor), { attempts: 200, intervalMs: 50, tolerateErrors: true });
      const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, sessionId)).result?.value;
      const settlePage = async () => { await waitForTrue(send, sessionId, pageLoadedExpression(waitFor), { attempts: 100, intervalMs: 50, tolerateErrors: true }); await new Promise((r) => setTimeout(r, 300)); };
      return { read: () => ev(PAGE_FACTS), fill: (i, values, loose) => ev(WALK_FILL(i, values, loose)), send: async (i, loose) => { const r = await ev(WALK_SEND(i, loose)); await settlePage(); return r; },
        close: () => send('Target.closeTarget', { targetId }).catch(() => {}) };
    };
    try { walked = await walkFlows(steps, { page: opener }); } catch (e) { unfinished.push(`the flows were not walked through (${String(e.message ?? e).split('\n')[0]})`); }
    if (!JSON_MODE) for (const w of walked) console.log(`ℹ️  [a11y] ${w.name}: ${(w.walked ?? []).filter((x) => x.sent).length} of ${(w.walked ?? []).length} step${(w.walked ?? []).length === 1 ? '' : 's'} filled in and sent${w.ended ? ` (${w.ended})` : ''}`);
  }
  // The criteria that belong to a page, tried on each page and across the pages of one product (page-criteria.mjs);
  // where the flows are named (a11y.flows), a flow never asking twice for what it was given.
  const pagesResult = pageFacts.length ? pageCriteria(pageFacts, { flows: flowsNamed, walked }) : null;
  if (pagesResult) findings.push(...pagesResult.findings);
  if (cc) for (let i = findings.length - 1; i >= 0; i--) if (findings[i].plugin === cc.label && ofTheGuide(findings[i])) findings.splice(i, 1);
  if (REUSE) { try { mkdirSync(dirname(keptPath), { recursive: true }); writeFileSync(KEPT_OUT ?? keptPath, JSON.stringify({ pages: KEPT_OUT ? keptNow : keptToWrite(keptBefore, keptNow) }) + '\n'); } catch { /* keeping is a convenience */ } }
  { const line = whyCheckedLine(whyChecked(targets, keptBefore)); if (line && !JSON_MODE) console.log(`ℹ️  [a11y] ${line}`); }
  // What a browser decides (Tab's reach, the focus ring, reflow, zoom, text spacing, target size), tried in Firefox
  // and WebKit as well as Chrome on the control center's components (a11y-browsers.mjs): the same measurements in each,
  // and only what differs from Chrome said. Firefox by default, WebKit when asked (a11y.browsers: ["firefox",
  // "webkit"]: Safari opens a window of its own), none with a11y.browsers false. A browser that is not here is said,
  // never the run's failure. The line names no path: a report is pasted and compared.
  const crossTarget = targets.find((t) => t.controlCenter && t.names?.length);
  let crossAsked = cfg.a11y?.browsers === false ? [] : Array.isArray(cfg.a11y?.browsers) ? cfg.a11y.browsers.map((b) => String(b).toLowerCase()) : null;
  let crossRun = null;
  const here = crossTarget ? browsersHere() : null;
  if (here && crossAsked === null) crossAsked = defaultBrowsers(here);
  if (crossTarget && crossAsked.length) {
    const others = ['firefox', 'webkit'].filter((n) => crossAsked.includes(n) && here[n]).map((name) => ({ name, path: here[name] }));
    const missing = ['firefox', 'webkit'].filter((n) => crossAsked.includes(n) && !here[n]);
    if (others.length && here.chrome) {
      try {
        const ab = await import('./a11y-browsers.mjs');
        const { openBrowser } = await import('./page-driver.mjs');
        const base = crossTarget.url.split('?')[0];
        const names = components.length ? crossTarget.names.filter((n) => components.includes(n)) : crossTarget.names;
        // The pass has what is left of the run's time, not the pages' timer: on a large guide it reloads the page for
        // every component in each browser, and run under the pages' timer it was stopped and took the whole report
        // with it. It starts no component past its time, keeps the earlier run's results for those, and the next run
        // goes on from there.
        clearTimeout(killTimer);
        const until = RUN_BEGAN + (RUN_LIMIT_SEC - MARGIN_REPORT - 180) * 1000;
        let previous = null; try { previous = JSON.parse(readFileSync(join(ROOT, ab.RESULT_FILE), 'utf8')); } catch { /* first run */ }
        const partial = {};
        const late = new Promise((r) => setTimeout(() => r('late'), Math.max(0, until - Date.now()) + 150000).unref());
        const done = await Promise.race([ab.a11yBrowsers({ out: partial, until, previous, url: (n) => `${base}?all&only=${encodeURIComponent(n)}`, components: names, browsers: [{ name: 'chrome', path: here.chrome }, ...others], open: openBrowser, rootOf: (n) => `#c-${String(n).replace(/[^\w-]+/g, '-')} .pg-preview` }), late]);
        crossRun = done === 'late' ? partial : done;
        if (done === 'late' && !JSON_MODE) console.log('⏭  [a11y] the browsers pass was still on a component when the run\'s time ran out: what it finished is kept.');
        if (missing.length) crossRun.missing = missing;
        if (crossRun.notReached?.length && !JSON_MODE) console.log(`ℹ️  [a11y] Firefox and WebKit reached ${names.length - crossRun.notReached.length} of ${names.length} components in this run's time: the other ${crossRun.notReached.length} keep what an earlier run found, and the next run goes on from them.`);
        mkdirSync(join(ROOT, dirname(ab.RESULT_FILE)), { recursive: true });
        writeFileSync(join(ROOT, ab.RESULT_FILE), JSON.stringify(crossRun, null, 1) + '\n');
        if (!JSON_MODE) {
          const tried = crossRun.browsers.map((b) => ab.browserName(b));
          const differ = ab.differByBrowser(crossRun);
          console.log(`ℹ️  [a11y] The criteria a browser decides (what Tab reaches, where the focus shows, reflow, zoom, text spacing, target size, what a component does when used) were tried in ${tried.length > 1 ? `${tried.slice(0, -1).join(', ')} and ${tried.at(-1)}` : tried[0]}: ${differ.length ? `${differ.length === 1 ? 'one differs' : `${differ.length} differ`} by browser (${differ.join(' · ')})` : 'none differs by browser'}.${crossRun.browsers.some((b) => b.altTab) ? ' In WebKit, Option+Tab moves the focus, as Safari reaches every control with it.' : ''}`);
          for (const n of names) for (const [sc, r] of Object.entries(ab.browserRows(crossRun, n))) for (const o of r.only) console.log(`   ${n} ${sc}: ${ab.onlyLine(sc, o, r)}`);
          for (const r of crossRun.refused) console.log(`   ⚠️  not tried: ${r}`);
          for (const b of crossRun.browsers) if (b.untried?.length) console.log(`   ⚠️  not tried in ${b.label}: ${b.untried.join(' and ')}, since ${b.label} here reaches no link from the keyboard, so what Tab reaches would be its answer, not the page's`);
        }
      } catch (e) { if (!JSON_MODE) console.log(`ℹ️  [a11y] The criteria a browser decides were tried in Chrome only: the other browsers could not be opened (${String(e?.message ?? e).split('\n')[0]}).`); }
    }
    if (!crossRun && !JSON_MODE) console.log(`ℹ️  [a11y] ${BROWSER_RUN_LINE}${missing.length ? ` ${missing.map((n) => (n === 'webkit' ? 'WebKit (Safari)' : 'Firefox')).join(' and ')} is not installed here.` : ''}`);
  } else if (!JSON_MODE) console.log(`ℹ️  [a11y] ${BROWSER_RUN_LINE}`);
  if (reusedPages.length && !JSON_MODE) console.log(`ℹ️  [a11y] ${reusedPages.length} of ${targets.length} page${targets.length === 1 ? '' : 's'} unchanged since ${reusedPages.length === 1 ? 'it was' : 'they were'} last checked: ${reusedPages.length === 1 ? 'its results are' : 'their results are'} put back, not checked again (--fresh checks every page again)`);
  if (sharedReused && !JSON_MODE) console.log(`ℹ️  [a11y] ${sharedReused} of them only after a look: the control center's own CSS changed, and none of what changed reaches a component's stage`);
  // What was found on a product's own page says which product.
  const productOf = new Map(targets.filter((t) => t.product).map((t) => [t.label, t.product]));
  if (productOf.size) for (const f of [...findings, ...axeViolations]) if (productOf.has(f.plugin)) f.product = productOf.get(f.plugin);

  closeCDP(); cleanup(); clearTimeout(killTimer);

  const notOpenedLine = notOpened.length ? ` Not opened by any press: ${notOpened.join('; ')}.` : '';
  if (!sweptPlugins && outOfTime) skip(`stopped after ${saidSec}s, before any page was checked. Give it longer with ds-config.json → a11y.timeoutSec.`, { notRead: [...unfinished, ...unread] });
  if (!sweptPlugins) skip(unrendered.length ? `nothing rendered to check — ${unrendered.join(', ')} showed none of the design system's components within 10s.${notOpenedLine}` : `nothing rendered to check — ${unread.length ? unread.join(', ') : 'a --url/dev-server page did not load, or the plugin UIs are not built'}`);
  for (const o of opened) console.log(`ℹ️  [a11y] ${o}, then checked open`);
  for (const o of notOpened) console.log(`⚠️  [a11y] not opened: ${o}; not checked open, so not clean`);
  for (const o of notDrawn) console.log(`⚠️  [a11y] not drawn from its code: ${o}; not checked, so not clean`);
  if (unrendered.length) console.log(`⚠️  [a11y] not checked: ${unrendered.join(', ')} showed none of the design system's components within 10s`);
  if (unread.length) console.log(`⚠️  [a11y] partly not checked: the page could not be read in ${unread.join(', ')}; those results are missing, not clean`);
  if (unfinished.length) console.log(`⚠️  [a11y] partly not checked: ${unfinished.join('; ')}; those results are missing, not clean`);
  notJudged.splice(0, Infinity, ...new Set(notJudged));   // what every page left alone for the same reason is said once
  for (const n of notJudged) console.log(`⏭  [a11y] ${n}`);
  if (storyStates.length && !JSON_MODE) { const { storyStateLines } = await import('./storybook-stories.mjs'); for (const l of storyStateLines(storyStates)) console.log(l); }
  if (behavioursNotChecked.size) console.log(`ℹ️  [a11y] behaviours not checked for ${[...behavioursNotChecked].join(', ')}: the control center draws markup without the components' script. List the system's scripts in ds-config.json → systemScripts, or point a11y.urls (or --url) at a page that runs them (Storybook, the app), to check them.`);

  // ── Report ────────────────────────────────────────────────────────────────────
  // A message saw appear unheard is said once, with what showed it: the in-page status check's line for it goes.
  const unheardEls = new Set(findings.filter((f) => f.kind === 'unannounced').map((f) => `${f.plugin}|${elementKey(f.desc)}`));
  for (let i = findings.length - 1; i >= 0; i--) if (findings[i].kind === 'status' && unheardEls.has(`${findings[i].plugin}|${elementKey(findings[i].desc)}`)) findings.splice(i, 1);
  for (const f of findings) if (typeof f.desc === 'string') f.desc = steadyDesc(f.desc);
  if (findings.some((f) => f.pairs)) {
    const kept = (p) => { try { return JSON.parse(readFileSync(join(ROOT, p), 'utf8')); } catch { return null; } };
    let palette = {}; try { palette = paletteFrom({ vars: kept(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), code: kept(codeSnapshotPath(cfg)) }); } catch { /* no tokens read: one pair */ }
    findings.push(...byPair(findings, (f, p) => { const tokens = palette[modeOf(p.mode, palette)] ?? {}; return [namesFor(p.fg, tokens, 'edge'), namesFor(p.bg, tokens, 'ground')]; }));
  }
  // Words and icons made for a dark surface, drawn by themselves on the page's own: judged where a component holds them, and said.
  const heldElsewhere = [];
  // A component's own styles, by the selector it is drawn under: read from the system's code, for those drawn from it.
  const css = new Map(), { stylesOf } = await import('./code-grammar.mjs'), read = (p) => { try { return readFileSync(p, 'utf8'); } catch { return ''; } };
  const names = new Map([...codeOnly].map(([n, sel]) => [sel, n]));
  const cssNamed = (n) => { if (!css.has(n)) { let t = ''; const file = codeFiles.get(n); if (file) t = stylesOf(ROOT, file, read(join(ROOT, file)), read).map((s) => s.text).join('\n'); css.set(n, t); } return css.get(n); };
  const cssOf = (sel) => cssNamed(names.get(sel));
  if (codeOnly.size && findings.some((f) => /^(icon)?contrast$/.test(f.kind) && f.fg)) {
    let palette = {};
    try { palette = paletteFrom({ code: JSON.parse(readFileSync(join(ROOT, codeSnapshotPath(cfg)), 'utf8')) }); } catch { /* no tokens read: nothing to say it from */ }
    for (let i = findings.length - 1; i >= 0; i--) {
      const f = findings[i], sel = /^(icon)?contrast$/.test(f.kind) && f.fg ? / in (.+)$/.exec(f.desc ?? '')?.[1] : null;
      if (sel && names.has(sel) && madeForDark(f, cssOf(sel), palette[modeOf(f.theme ?? f.modes?.[0], palette)] ?? {})) heldElsewhere.push(...findings.splice(i, 1));
    }
    // The focus ring of one of these is made for that same dark surface: on the page's own it says nothing.
    const darkMade = new Set(heldElsewhere.map((f) => / in (.+)$/.exec(f.desc)[1]));
    for (let i = findings.length - 1; i >= 0; i--) {
      const f = findings[i], sel = f.kind === 'focuscontrast' && f.bg ? / in (.+)$/.exec(f.desc ?? '')?.[1] : null;
      if (sel && darkMade.has(sel) && onPageSurface(f.bg, palette[modeOf(f.theme ?? f.modes?.[0], palette)] ?? {})) heldElsewhere.push(...findings.splice(i, 1));
    }
    const which = [...new Set(heldElsewhere.map((f) => names.get(/ in (.+)$/.exec(f.desc)[1])))].sort();
    if (which.length) console.log(`⏭  [a11y] text, icon and focus ring colours not judged alone: ${which.join(', ')} (made for a dark surface that the component holding it gives), so it is judged where one holds it`);
  }
  const cannot   = findings.filter((f) => f.kind === 'contrast' && f.cannotCompute);
  const measured = findings.filter((f) => !(f.kind === 'contrast' && f.cannotCompute));
  const themes   = [...new Set(modes.map((m) => m.name))];
  // axe-core's rules, each one finding with the elements the engine's own checks did not already report.
  const axeRows = RUN_AXE ? axeFindings(axeViolations, [...measured, ...heldElsewhere]) : [];
  const axeNodes = axeViolations.reduce((n, v) => n + (v.count ?? 0), 0);
  const axeKept = axeRows.reduce((n, r) => n + r.places, 0);
  // IBM's rules held against both: what it confirms, what only it found (its own rows) and what only the others found.
  const kindScs = {};
  for (const c of WCAG22) for (const k of [...(c.kinds ?? []), ...(c.pageKinds ?? [])]) (kindScs[k] ??= []).push(c.sc);
  const ibm = ibmSource ? ibmFindings(ibmResults, measured, axeRows, kindScs) : null;
  const ibmRows = ibm?.rows ?? [];
  // Every kind in the order the checks are listed in (a kind a new check adds comes after them), then axe-core's rules.
  const kinds = [...new Set([...A11Y_ORDER, ...Object.keys(A11Y_GUIDE), ...measured.map((f) => f.kind)])];
  // Blockers first, then warnings, then advisories; within each, the order the checks are listed in.
  const buckets = [...kinds.map((k) => { const list = measured.filter((f) => f.kind === k); return [k, A11Y_GROUPED.has(k) ? groupSame(list) : list]; }), ...axeRows.map((r) => [r.kind, [r]]), ...ibmRows.map((r) => [r.kind, [r]])].filter(([, l]) => l.length)
    .map((b, i) => [b, i]).sort((x, y) => SEVERITY_ORDER[bucketSeverity(...x[0])] - SEVERITY_ORDER[bucketSeverity(...y[0])] || x[1] - y[1]).map(([b]) => b);
  const total = buckets.reduce((n, [, l]) => n + l.length, 0);
  const inThemes = themes.length > 1 ? ` (checked in ${themes.length} themes)` : '';
  const partial = !!(unread.length || unrendered.length || unfinished.length || notOpened.length || notDrawn.length || leftOut.length);
  const verdict = a11yVerdict(buckets, { cannot: cannot.length, partial });
  // Must-pass stops on a blocker or a warning; an advisory never stops a run.
  const stops = verdict.blockers + verdict.warnings;

  const axe = RUN_AXE ? summarizeAxe(axeViolations) : [];
  // What was measured: every text and icon in each theme, every control's focus, and how many instances of each
  // component the WCAG checks tried, so a pass says what it passed on.
  const count = (what) => accounted.filter((e) => e.what === what && (what === 'control' || e.theme === themes[0])).length;
  const partly = [...instances].filter(([, v]) => v.total > v.checked).map(([sel, v]) => `${v.checked} of the ${v.total} ${sel}`);
  const measuredInfo = { texts: count('text'), icons: count('icon'), controls: count('control'), components: new Set(accounted.map((e) => e.component).filter(Boolean)).size, themes: themes.length,
    ...(instances.size ? { instances: Object.fromEntries(instances) } : {}), ...(partly.length ? { partly } : {}) };
  // Findings name the component they sit in ("… in .chip"); that component links to Figma.
  const { figmaLinker } = await import('./figma-link.mjs');
  const linkFor = figmaLinker(ROOT, cfg);
  // Every component the system has: the locator's, and those only Figma's snapshots list (their selectors come from the
  // locator's convention all the same).
  let everyName = [...new Set([...locator.names(), ...codeOnly.keys()])];
  for (const f of [cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json', cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json']) {
    try { const j = JSON.parse(readFileSync(join(ROOT, f), 'utf8')); everyName = [...new Set([...everyName, ...Object.keys(j.components ?? j).filter((n) => !n.startsWith('_'))])]; } catch { /* optional */ }
  }
  const bySel = new Map(everyName.map((n) => [selOf(n), n]));
  // The owner is the selector the sweep matched; a component's selector can also be written as a
  // list or with its own class first, so the first class of each is compared too.
  const firstClass = (sel) => String(sel ?? '').match(/\.(-?[_a-zA-Z][\w-]*)/)?.[1];
  const byClass = new Map(everyName.map((n) => [firstClass(selOf(n)), n]).filter(([k]) => k));
  // Read from the finding: "… in .chip", a description that starts with the component's name ("toast: …"), or the
  // element itself (button.buttonPrimary.fix-action: the first of its classes that is a component's).
  const allNames = new Set(everyName);
  const ownerName = (desc) => {
    const d = String(desc ?? '');
    const m = d.match(/ in (.+)$/);
    const boxed = m && /^\[data-dse-component=("(?:[^"\\]|\\.)*")\]/.exec(m[1]), boxName = boxed && JSON.parse(boxed[1]);   // found by the box its examples are in
    if (boxName && allNames.has(boxName)) return boxName;
    const inSel = m && (bySel.get(m[1]) ?? byClass.get(firstClass(m[1])));
    if (inSel) return inSel;
    const said = d.match(/ in ([^\s:()]+)/), inWords = said && bySel.get(said[1]);   // named, and more said after it
    if (inWords) return inWords;
    const named = d.match(/^([\w/-]+): /);
    if (named && allNames.has(named[1])) return named[1];
    for (const k of d.split(/\s/)[0].match(/\.(-?[_a-zA-Z][\w-]*)/g) ?? []) { const n = byClass.get(k.slice(1)); if (n) return n; }
    return null;
  };
  const figmaOf = (desc) => { const n = ownerName(desc); return n ? linkFor(n) : null; };
  // Must-pass (a11yStrict) also counts axe's serious and critical violations, not only this check's own.
  // axe-core's serious and critical rules are blockers in the verdict now; kept for a reader of the older field.
  const severeAxe = axeRows.filter((r) => r.severity === 'blocker').length;

  // ── Machine lane (--json): precise, parseable — for an agent/CI that fixes the code ──
  // The team's own accessibility lint (eslint-plugin-jsx-a11y, eslint-plugin-vuejs-accessibility), counted beside the
  // engine's checks when its config has one, and the one that fits proposed when it has neither (a11y-lint.mjs).
  // It is the team's own choice already: it runs only where the team's config uses one of the two.
  let lint = null, lintSetup = null;
  try {
    const { a11yLintSetup, a11yLintFindings } = await import('./a11y-lint.mjs');
    const { componentSourceFiles } = await import('./component-source.mjs');
    lintSetup = a11yLintSetup(ROOT);
    lint = a11yLintFindings(ROOT, componentSourceFiles(ROOT, cfg).map((f) => slashed(relative(ROOT, f))), lintSetup);
  } catch { /* the lint is the team's, and optional */ }
  // The system's colours, to name each contrast finding's pair by its tokens and propose a swap of the system's own
  // (contrast-swaps.mjs): Figma's colour variables, else the code's own tokens. Read once, only when there is a finding.
  let swapsOf = null;
  const contrastSwaps = (issues) => {
    swapsOf ??= (() => {
      const json = (p) => { try { return JSON.parse(readFileSync(join(ROOT, p), 'utf8')); } catch { return null; } };
      const palette = paletteFrom({ vars: json(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), code: json(codeSnapshotPath(cfg)) });
      const props = json(cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json') ?? {};
      // Where each colour is drawn, on its own fill: a proposal must pass on all of them, not only on the one that failed.
      return { primitives: primitivesAllowedIn(ROOT, cfg), leaving: leavingNamesIn(ROOT, cfg), palette, components: [...new Set([...Object.keys(props).filter((n) => !n.startsWith('_')), ...issues.map((r) => r.component).filter(Boolean)])], fills: accounted.filter((e) => e.fg && e.bg) };
    })();
    if (!Object.keys(swapsOf.palette).length) return {};
    nameRecords(issues, swapsOf.palette, cssNamed);
    const found = browserFindings(issues);
    // A background the system does not have is said apart, never a swap (contrast-swaps.mjs).
    return { swaps: swapRows(found, swapsOf), offGround: offGroundRows(found, swapsOf) };
  };
  // What this run read and what there was to read (read-from.mjs), so the next one can tell a part left out from a part gone.
  const CODE_PAGE = 'the components, drawn from their code', CC_PAGE = 'the control center', NOT_SHOWN = 'the control center it opened did not show it';
  const nameOfPage = (t) => (t.harness ? CODE_PAGE : t.controlCenter ? CC_PAGE : pageName(t.label, ROOT));
  const onPageOf = new Map(targets.map((t) => [t.label, nameOfPage(t)]));
  const readFrom = (() => {
    const whyOf = {};
    for (const l of [...unfinished, ...unread, ...unrendered.map((u) => `${u} (it did not show)`), ...notOpened, ...notDrawn]) { const m = /^(\S.*?)(?: \((.+)\))?$/s.exec(String(l)), n = m && (bySel.get(m[1]) ?? m[1]); if (n && !whyOf[n]) whyOf[n] = m[2] ?? 'it could not be read'; }
    const nameOf = (sel) => bySel.get(sel) ?? byClass.get(firstClass(sel)) ?? null;
    // An element of a product's page names no component: the one whose class it has, or whose part it is (chip__label).
    const partOf = (el) => (String(el ?? '').match(/\.(-?[_a-zA-Z][\w-]*)/g) ?? []).map((k) => byClass.get(k.slice(1).split(/__|--/)[0])).find(Boolean) ?? null;
    const seen = [...[...instances].filter(([, v]) => v.checked > 0).map(([sel]) => nameOf(sel)), ...accounted.map((e) => (e.component ? nameOf(e.component) : ownerName(e.el) ?? partOf(e.el)))].filter((n) => n && !whyOf[n]);
    // The control center is opened as it was last built: a component added to it since was not there to try.
    if (cc?.names && !components.length) for (const n of everyName) if (!cc.names.includes(n) && !seen.includes(n)) whyOf[n] ??= NOT_SHOWN;
    const done = targets.filter((t) => t.read && !cutTargets.has(t)), onThemes = new Set(accounted.map((e) => e.theme).filter(Boolean));
    const stop = outOfTime ? `the check ran out of its ${saidSec}s` : targets.some((t) => t.later) ? 'the check ran out of time' : browserGone ? 'the browser closed' : cutTargets.size ? 'the browser closed while it checked' : null;
    // Whether the list of components is the system's whole one: a file of Figma's that is there and cannot be read, or
    // none read where a Figma file is set up, says nothing of what was removed.
    const snaps = [cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json', cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json'].map((f) => join(ROOT, f)).filter((f) => existsSync(f));
    const whole = snaps.every((f) => { try { JSON.parse(readFileSync(f, 'utf8')); return true; } catch { return false; } }) && !(cfg.figmaFileKey && !snaps.length);
    const crit = criteriaRead({ ran: ranChecks, pages: pagesResult?.criteria ?? null });
    const themeWhy = Object.fromEntries(themes.map((t) => [t, unread.find((u) => String(u).includes(`(${t}: `) || String(u).endsWith(`(${t})`)) ? 'the page could not be read in it' : null]).filter(([, w]) => w));
    return readRecord({
      read: { components: seen, states: ['at rest', ...(ranChecks.has('states') ? ['hovered', 'focused', 'pressed'] : [])], themes: onThemes.size ? themes.filter((t) => onThemes.has(t)) : themes,
        pages: done.map(nameOfPage), criteria: crit.read, rules: [...(RUN_AXE && axeSource ? ['axe-core'] : []), ...(ibmSource ? [SECOND_RULES] : [])] },
      has: { ...(whole && everyName.length ? { components: everyName } : {}), states: ['at rest', 'hovered', 'focused', 'pressed'], themes: modeDefs.map((m) => m.name || m.snapshotKey || 'light'),
        ...(cliUrls.length || morePages ? {} : { pages: [...targets.map(nameOfPage), CODE_PAGE, CC_PAGE] }), criteria: crit.has },
      why: { components: whyOf, themes: themeWhy, ...(RUN_STATES ? {} : { states: { '*': 'they were turned off for this run' } }),
        ...(harnessWhy ? { pages: { [CODE_PAGE]: harnessWhy } } : cliUrls.length ? { pages: { '*': 'this run was given other pages' } } : {}),
        rules: { 'axe-core': RUN_AXE ? 'its rules could not be fetched' : 'its rules were turned off for this run', [SECOND_RULES]: 'they were turned off for this run, or are not installed here' } },
      scope: components, stopped: stop });
  })();
  const machine = (withElements = false) => ({
    target: targets.map((t) => t.label),
    usedControlCenter: !!cc,
    themes, strict: STRICT, total, cannotMeasure: cannot.length, readFrom,
    // The pages put back from an earlier run, unchanged since: their results are that run's.
    ...(reusedPages.length ? { reused: reusedPages } : {}),
    verdict,
    checkedAt: new Date().toISOString(),
    // The page-wide checks that finished: a criterion they stand for (a keyboard trap, text spacing, reflow, zoom) is
    // met only where its check ran.
    ran: [...ranChecks],
    // Which browsers this machine could have run in (browsers.mjs): a criterion a browser decides was answered for
    // the ones named here and for no other. Named, never pathed: the page is published.
    browsers: Object.fromEntries(Object.entries(browsersHere()).map(([k, v]) => [k, !!v])),
    // The criteria that belong to a page, each with its status and the pages it was tried on (page-criteria.mjs).
    ...(pagesResult ? { pages: { criteria: pagesResult.criteria, groups: pagesResult.groups, flows: pagesResult.flows } } : {}),
    ...(() => {
      const issues = buckets.flatMap(([kind, list]) => list.map((f) => { const r = a11yFindingRecord(kind, f, { figma: hasFigma }); const n = ownerName(f.desc); if (n) r.component = n; const on = onPageOf.get(f.plugin); if (on) r.on = on; const u = figmaOf(f.desc); if (u) r.figma = u; return r; }));
      // Every contrast failure as a swap to review before anything changes: the tokens now, the system's token proposed,
      // the contrast now and after in every mode, and the components it reaches.
      const { swaps = [], offGround = [] } = issues.some((r) => r.fg) ? contrastSwaps(issues) : {};
      return { issues, ...(swaps.length ? { swaps } : {}), ...(offGround.length ? { offGround } : {}) };
    })(),
    // What could not be read, rendered or finished: never a clean result, so an agent or CI can tell.
    ...(unread.length || unrendered.length || unfinished.length || notOpened.length || notDrawn.length ? { notRead: [...unread, ...unrendered.map((u) => `${u} (not rendered)`), ...notOpened.map((u) => `${u} (not opened)`), ...notDrawn.map((u) => `${u} (not drawn from its code)`), ...unfinished] } : {}),
    // A component opened by a press before it was checked (a modal behind its "Show" button), and by which.
    ...(opened.length ? { opened } : {}),
    // What a check left alone on purpose, with why (a dialog drawn as a picture): neither a finding nor clean.
    ...(notJudged.length ? { notJudged } : {}),
    ...(RUN_AXE ? { axe, severeAxe } : {}),
    // A second rule engine's word: how many problems it confirms (another check raised the same element and criterion),
    // how many only it found and how many only the others found. Absent when its copy is not installed.
    ...(ibm ? { ibm: { engine: IBM_LABEL, version: IBM_VERSION, ...ibm.summary, confirmedBy: ibm.confirmed.slice(0, 200) } } : {}),
    // A part of the check turned off for this run (--no-axe, --no-states): the verdict covers the rest only.
    ...(leftOut.length ? { leftOut } : {}),
    measured: measuredInfo,
    // What the team's accessibility lint reported, with the file and line, or the plugin proposed for it.
    ...(lint?.ran ? { lint: { plugins: lint.plugins.filter((p) => p.installed).map((p) => p.id), total: lint.findings.length, byRule: lint.byRule, findings: lint.findings } }
      : lint?.why ? { lint: { notRun: lint.why } } : lintSetup?.propose ? { lint: { proposed: lintSetup.propose.id } } : {}),
    // What a screen reader says for each component (its first instance), or for the page: for a person to judge the words.
    ...(heard.size ? { heard: Object.fromEntries([...heard].map(([sel, l]) => [sel === 'body' ? 'page' : bySel.get(sel) ?? sel, l])) } : {}),
    // what it says when something changes: each press that opened something, the words said and where the focus went.
    ...(changes.length ? { heardOnChange: changes.map((c) => ({ page: c.page, what: c.what, says: changeLine(c), said: c.said, focus: c.focus })) } : {}),
    // Each element measured, with its verdict: in the file the audit keeps, and with --a11y on the screen.
    ...(withElements ? { elements: accounted } : {}),
    // Each story opened, with the Figma variant its args are and the states it shows that Figma has no variant for.
    ...(storyStates.length ? { stories: storyStates } : {}),
    // Every behaviour tried, with the page it was tried on and whether it worked.
    ...(behavioursTried.length ? { behaviours: behavioursTried } : {}),
  });
  if (JSON_OUT) { try { mkdirSync(dirname(resolve(JSON_OUT)), { recursive: true }); writeFileSync(resolve(JSON_OUT), JSON.stringify(machine(true), null, 2) + '\n'); } catch { /* the file is a convenience */ } }
  // What this run found, by kind, counted for the project (check-fires.mjs): every check the browser runs, 0 or more.
  if (JSON_OUT) try {
    const { noteA11y } = await import('./check-fires.mjs'), { a11yKindsIn } = await import('./check-counts.mjs');
    const byKind = {};
    for (const i of machine(false).issues ?? []) byKind[i.issue] = (byKind[i.issue] ?? 0) + 1;
    noteA11y(byKind, a11yKindsIn(['wcag-page.js', 'a11y-check.mjs']));
  } catch { /* counting never breaks a run */ }
  if (JSON_MODE) {
    console.log(JSON.stringify(machine(VERBOSE), null, 2));
    process.exit(STRICT && stops ? 1 : 0);
  }

  // ── Human lane (default): plain language, no jargon ──
  console.log(`\n─── Accessibility check ${STRICT ? '(must pass)' : components.length ? `(${components.join(', ')}: each line is part of building it, unless it says to send it back to Figma)` : '(advisory — never blocks the build)'} ───\n`);
  { const l = readLine(readFrom); if (l) console.log(l); }
  { const { a11yLintLines } = await import('./a11y-lint.mjs'); for (const l of a11yLintLines(lint, lintSetup)) console.log(l); }
  if (!total && (unread.length || unrendered.length || unfinished.length || notOpened.length || notDrawn.length)) {
    console.log(`Nothing found in what could be read${inThemes}, but part of it was not checked (see ⚠️ above): not a clean result.`);
  } else if (!total) {
    console.log(`Good news: nothing to fix here${inThemes}.`);
  } else {
    console.log(`Found ${plural(total, 'thing', 'things')} that would make this hard to use for some people${inThemes}:\n`);
    for (const [kind, list] of buckets) {
      const g = guideFor(kind, list);
      const places = list.reduce((n, f) => n + (f.places ?? 1), 0);
      console.log(`• ${SEVERITY_WORD[bucketSeverity(kind, list)]}: ${g.title(list.length)}${places > list.length ? ` (${places} places on the page)` : ''}`);
      console.log(`     Why it matters: ${g.why}`);
      // Where it is fixed, and in how many steps (wcag21.mjs): a colour pair is picked in Figma and then used in the code,
      // so one finding can owe a task in each. One step only: said as the one line it has always been.
      const steps = tasksFor(kind, g.fix, { figma: hasFigma });
      if (steps.length > 1) { console.log(`     What to do:`); for (const t of steps) console.log(`       ${t.step}. ${whereSays(t.who)}: ${t.todo.replace(/^./, (x) => x.toLowerCase())}`); }
      else console.log(`     What to do:     ${g.fix}${steps[0] && steps[0].who !== 'code' ? ` (${whereSays(steps[0].who).replace(/^./, (x) => x.toLowerCase())})` : ''}`);
      if (VERBOSE) {
        console.log(`     Where:`);
        // An axe-core rule lists each element it failed; the engine's own kinds one line per finding.
        const lines = list[0]?.rule ? list[0].elements.map((e) => e) : list.map((f) => {
          const inSel = String(f.desc ?? '').match(/ in (.+)$/)?.[1];
          const where = A11Y_GROUPED.has(kind) ? (inSel ? ` · in ${ownerName(f.desc) ?? inSel}` : f.desc ? ` · ${f.desc}` : '') : '';
          return `${a11yItemLine(kind, f)}${where}`;
        });
        for (const l of lines.slice(0, 100)) console.log(`       - ${l}`);
        if (lines.length > 100) console.log(`       - ...and ${lines.length - 100} more`);
        // The design-system components these sit in, opened in Figma.
        const owners = [...new Set((list[0]?.rule ? list[0].elements : list.map((f) => f.desc)).map((d) => ownerName(d)).filter(Boolean))];
        for (const n of owners.slice(0, 10)) { const u = linkFor(n); if (u) console.log(`       🔗 ${n} in Figma: ${u}`); }
      }
      console.log('');
    }
    if (!VERBOSE) console.log(`Want the exact list? Run the same command again with --a11y — it shows every element and where to find it. (Add --json instead for a machine-readable version an agent can act on.)`);
  }
  if (cannot.length) {
    console.log(`\n${cannot.length === 1 ? 'One piece of text sits' : `${cannot.length} pieces of text sit`} on an image or gradient background, so its readability could not be measured automatically — please check ${cannot.length === 1 ? 'it' : 'them'} by eye.`);
  }

  // ── What a screen reader says: with --a11y, or for the few components a run was asked about ──
  if (heard.size && (VERBOSE || (components.length && components.length <= 5))) {
    console.log(`\nWhat a screen reader says (VoiceOver and NVDA read the same tree), so a person can judge the words:`);
    for (const [sel, l] of heard) console.log(`  ${sel === 'body' ? 'The page' : bySel.get(sel) ?? sel}: ${l.join(' · ')}`);
  }
  if (changes.length && (VERBOSE || (components.length && components.length <= 5))) {
    console.log(`\nWhat a screen reader says when something changes:`);
    for (const c of changes.slice(0, 20)) console.log(`  ${c.what}: ${changeLine(c)}`);
  }

  // ── axe-core: its rules ran on the same page; what only it found is listed above, each with its rule ──
  const els = (n) => (n === 1 ? 'the element' : `the ${n} elements`), are = (n) => (n === 1 ? 'is' : 'are');
  const axeSaid = !axeNodes ? ' and found nothing'
    : axeKept === axeNodes ? `: ${els(axeNodes)} they failed ${are(axeNodes)} listed above under axe-core's rules`
    : !axeKept ? `: ${els(axeNodes)} they failed ${are(axeNodes)} already among the engine's own findings`
    : `: of the ${axeNodes} elements they failed, ${axeKept} ${are(axeKept)} listed above under axe-core's rules and the other ${axeNodes - axeKept} already among the engine's own findings`;
  if (RUN_AXE && axeSource) console.log(`\naxe-core's rules ran on the same page${axeSaid}.`);
  if (ibm) console.log(`\n${IBM_LABEL}'s rules ran on the same page: it confirms ${ibm.summary.confirmed} of the problems found above (the same element and criterion), ${ibm.summary.onlyIbm} element${ibm.summary.onlyIbm === 1 ? '' : 's'} only it found ${ibm.summary.onlyIbm === 1 ? 'is' : 'are'} listed under its rules, and ${ibm.summary.onlyOthers ? `it did not raise ${ibm.summary.onlyOthers} that the others did` : 'it raised every one the others did'}.`);
  else if (WANT_IBM && !JSON_MODE) console.log(`\n${IBM_LABEL} is turned on but not installed, so a second rule engine did not run: node lib/a11y-check.mjs --fetch-ibm puts its pinned copy in the engine's cache.`);
  if (leftOut.length) console.log(`\n⏭  Left out of this run: ${leftOut.join('; ')}. The verdict covers the rest only.`);

  // ── The criteria that belong to a page: each with its status and the pages it was tried on ──
  if (pagesResult) {
    const WORD = { done: '✅ Passes', todo: '❌ To fix', check: '👀 A person checks' };
    console.log(`\nOn the pages themselves (${plural(pageFacts.length, 'page', 'pages')}${pagesResult.flows.length ? `, ${plural(pagesResult.flows.length, 'flow', 'flows')}` : ''}):`);
    for (const c of WCAG22.filter((k) => pagesResult.criteria[k.sc])) console.log(`  ${WORD[pagesResult.criteria[c.sc].st]}  ${c.sc} ${c.name}: ${pagesResult.criteria[c.sc].note}`);
  }

  // ── Smart nudge: how to get deeper results (only when a control center wasn't the target) ──
  if (!cc && !harness && !targets.every((t) => t.harness) && ccKeyOf(cfg?.a11y) !== false) {
    const ccOut = controlCenterOf(cfg)?.out ?? 'apps/control-center/index.html';
    if (controlCenterOf(cfg)?.template && !existsSync(join(ROOT, ccOut))) {
      console.log(`\nTip for a deeper check: you have a control center set up but it isn't built yet. Build it (run the parity with --docs) and this check will use it on its own — that is the most thorough result: every component in every state (normal, disabled, error, focused), all on one page.`);
    } else if (!controlCenterOf(cfg)?.template) {
      console.log(`\nTip for a deeper check: this looked at "${targets[0]?.label ?? 'the page it could reach'}", which only shows the components that happen to be on screen. For the most thorough check — every component in every state (normal, disabled, error, focused) — add a control center (one page that shows all your components). Once it exists, this check finds and uses it automatically, so nothing is missed.`);
    }
  }

  const parts = [[measuredInfo.texts, 'text', 'texts'], [measuredInfo.icons, 'icon', 'icons'], [measuredInfo.controls, 'control', 'controls']].filter(([n]) => n).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
  if (parts.length) console.log(`\nMeasured in the browser: ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]}${measuredInfo.components ? ` in ${measuredInfo.components} component${measuredInfo.components === 1 ? '' : 's'}` : ''}${themes.length > 1 ? `, each ${measuredInfo.icons ? 'text and icon' : 'text'} in ${themes.length} themes` : ''}${partly.length ? `; the per-component checks tried ${partly.slice(0, 3).join(', ')}${partly.length > 3 ? ` and ${partly.length - 3} more` : ''}` : ''}.`);
  // Where the work is, counted over everything found: a team reads each place's share without opening the list, in the
  // control center's own words (where.mjs).
  if (total) {
    const owed = new Map();
    for (const [kind, list] of buckets) for (const t of tasksFor(kind, guideFor(kind, list).fix, { figma: hasFigma })) owed.set(t.who, (owed.get(t.who) ?? 0) + list.length);
    const said = [...owed].sort((a, b) => PLACES.indexOf(a[0]) - PLACES.indexOf(b[0])).map(([who, n]) => `${whereSays(who)}: ${n}`);
    if (said.length > 1) console.log(`\nWhere  ${said.join('  ·  ')}  (one finding can owe a step in each)`);
  }
  console.log(`\nVerdict: ${verdict.line}`);
  if (STRICT && stops) {
    console.log(`\nThis check is set to must-pass, so the run stops here until the blockers and warnings are fixed${severeAxe ? ` (including ${severeAxe} serious or critical axe-core rule${severeAxe === 1 ? '' : 's'})` : ''}; advisories never stop it.`);
    process.exit(1);
  }
  process.exit(0);
}

// Only run when invoked directly — importing for tests has no side effects. --fetch-axe only fetches the pinned
// axe-core into the cache (the install and --update run it), so the first check offline still runs every rule.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--fetch-ibm')) {
    fetchIbmSource({}, { download: true }).then((s) => { console.log(s ? `✅ ${IBM_LABEL} ${IBM_VERSION} is ready (${ibmCachePath()}). Turn it on with "a11y": { "ibm": true } in ds-config.json, or --ibm.` : `⚠️  ${IBM_LABEL} ${IBM_VERSION} could not be fetched now (offline or blocked). The check runs whole without it.`); process.exit(0); });
  } else if (process.argv.includes('--fetch-axe')) {
    fetchAxeSource().then((s) => { console.log(s ? `✅ axe-core ${AXE_VERSION} is ready for the accessibility check (${axeCachePath()}).` : `⚠️  axe-core ${AXE_VERSION} could not be fetched now (offline or blocked). The accessibility check fetches it on its first run, or set a11y.axePath to a local copy.`); process.exit(0); });
  } else (watchMemory(), main()).catch((e) => { const why = String(e?.message ?? e); writeNotChecked(`the check stopped: ${why}`); console.error('⏭  [a11y] skipped - ' + why); process.exit(0); });
}

// the control center's To do rows for what the browser check found on each product's own page, one row per product.
// result: the audit's a11y.json. → [{ area: 'Products', type, kind, who, say, todo }]
export function productA11yTodos(result) {
  const by = new Map();
  // What fails a criterion that belongs to a page has a row of its own for each criterion (page-criteria.mjs).
  const ofPage = new Set(WCAG22.flatMap((c) => c.pageKinds ?? []));
  for (const i of result?.issues ?? []) if (i.product && !ofPage.has(i.issue)) { if (!by.has(i.product)) by.set(i.product, []); by.get(i.product).push(i); }
  return [...by].map(([product, list]) => {
    const kinds = new Map();
    for (const i of list) kinds.set(i.issue, (kinds.get(i.issue) ?? 0) + 1);
    const what = [...kinds].map(([k, n]) => (A11Y_GUIDE[k]?.title ? A11Y_GUIDE[k].title(n) : `${n} × ${k}`)).slice(0, 4).join('; ');
    return { area: 'Products', type: `${product}, accessibility`, kind: 'Accessibility', who: 'code',
      say: `${product}'s page, checked as a whole, has ${list.length} accessibility problem${list.length === 1 ? '' : 's'} (${what}${kinds.size > 4 ? '; and more' : ''}), first ${list.slice(0, 3).map((i) => i.selector).filter(Boolean).join('; ')}.`,
      todo: `Fix them in ${product}. Each one is in the audit's accessibility list, with its fix.` };
  });
}
