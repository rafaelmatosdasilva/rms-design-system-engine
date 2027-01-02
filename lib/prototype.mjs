// prototype.mjs - draw a prototype from the design system's own components, and list what the system lacks.
// Run from project root:  rms-design-system-engine --prototype <composition.json> [--json]
//
// The composition is the format --check-ui reads (a nested { component, props, children } tree or an A2UI-style flat
// list). It may only use the catalog's components with their own options, plus the engine's neutral layout pieces
// (prototype-pieces.mjs). It is checked first; a composition with errors is not drawn. A valid one is drawn with the
// components' own markup and CSS, in every mode the system has, as one page under .design-system-engine-out/prototypes/.
// What the system lacks (a Missing box, a stand-in, the engine's layout, a component not built yet) goes on the gaps
// list, kept for every prototype in prototypes/gaps.json, the most needed first.
//
// Exit 0 = drawn. Exit 1 = the composition breaks a rule (nothing drawn). Exit 2 = no input, no catalog.

import { besideExample, choicesExample, columnExample, followExample, groupsExample, namesExample, layoutLines, FINISHED } from './page-layout.mjs';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { projectBin, runBin } from './project-bin.mjs';
import { join, resolve, basename, dirname, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { RULES, catalogTable, nearName } from './ui-catalog.mjs';
import { placementNames, placementSaid } from './side-by-side.mjs';
import { checkPrototype, systemScales, nodesOf, mergeGaps, groupLayout, gapLine, pageGaps, pieceCatalog } from './prototype-pieces.mjs';
import { byJob, builtAgain, repeatedLines } from './repeated-parts.mjs';
import { OUT_DIR, SKILL as CLI, envVar } from './names.mjs';
import { handoffFacts, handoffFactsLines, handoffFactsErrors } from './handoff-facts.mjs';
import { repoOf, readPin, writePin, pinNow, PIN_FILE, fileAt } from './fixed-point.mjs';
import { copyCheck, copyLines } from './system-copy.mjs';
import { pageSystem, pageContext, checkPage, syntaxOf, usageCards, pageConventions, pageCache, importedComponents, recordInventions, exportedComponent } from './page-check.mjs';
import { pathFrom } from './path-aliases.mjs';
import { codePageFiles, codePages } from './product-code-pages.mjs';
import { importOf } from './control-center-data.mjs';
import { loadContext, purposeLines, ruleLines, detailFor, usesAgainstPurpose, requestFocus, focusLines, cut, screenUses } from './prototype-context.mjs';
import { directionsFor, directionLines } from './prototype-directions.mjs';
import { sayNothing, sayNothingLines } from './says-nothing.mjs';
import { shellJudgmentLines } from './shell-judgment.mjs';
import { noteCardsRead } from './cards-read.mjs';
import { decidedBy } from './decided-by.mjs';

// A system this small is shown whole in the catalog.
const SMALL_SYSTEM = 30;
import { pageFacts, deriveConventions, consistencyFindings, consistencyLine } from './product-conventions.mjs';
import { splitStates, applyState, statesOwed, stateFindings, normaliseValues } from './prototype-states.mjs';
import { linksOf, flowGraph, teamFlows, flowFindings } from './prototype-flows.mjs';
import { wiringFindings } from './page-wiring.mjs';
import { sameDrawnLines } from './width-facts.mjs';
import { reviewProblems, readGrades, withGrades, gradeLines } from './review-severity.mjs';
import { pretendsOf, pretendsFindings } from './pretends.mjs';
import { screenFor, renderPrototype, compareWithScreen, screenLines, owedFromScreen, interactionLines, screenWidths, fitLines } from './prototype-render.mjs';
import { visualLines } from './prototype-visual.mjs';
import { screenSizing, screenFills } from './screen-layout.mjs';
import { slashed, underRoot } from './shown-path.mjs';
import { examplesFor } from './page-files.mjs';
import { notRunLines, browserWhy, NO_SCREEN } from './not-run.mjs';
import { uncounted } from './check-fires.mjs';

const ENGINE = dirname(fileURLToPath(import.meta.url));
// The page's file, named in the framework the system's own components are written in: a Vue, Svelte or JSX page, an
// Angular component (<name>.component.ts), a Lit page or a plain custom element in the language its components use
// (.ts or .js), and plain HTML for a system whose components are HTML with custom elements and no class file, or arrive
// already built (a published package): a page there only uses the tags, with nothing of its own to build.
export function pageFileName(components = []) {
  const c = components[0] ?? {};
  const ext = String(c.file ?? '').match(/\.(m?js|ts)$/i)?.[0] ?? null;
  if (c.syntax === 'angular') return '<name>.component.ts';
  if (c.syntax === 'html' && ext && !c.published) return `<name>${ext}`;
  return `<Name>${({ vue: '.vue', svelte: '.svelte', jsx: '.jsx', html: '.html' })[c.syntax] ?? '.vue'}`;
}

export const PROTOTYPE_TEMPLATE = join(ENGINE, '..', 'templates', 'prototype.template.html');

// The nested tree the page draws, from either form.
export function treeOf(ui) {
  const { root, nodes } = nodesOf(ui);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const build = (id) => { const n = byId.get(id); return n ? { id: n.id, component: n.component, props: n.props, children: (n.children ?? []).map((k) => build(typeof k === 'object' ? k.id : k)).filter(Boolean) } : null; };
  return build(root);
}

// The page itself: the engine's template filled with the system's CSS, its icons and the prototype.
// catalog: each component's text and on/off options, drawn by the part their name points to when the code has no prop
// of that name.
// The families the design sets its text in (Figma's text styles, else the system's own), first names only; a generic or
// system family is skipped.
const GENERIC = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-[\w-]+|-apple-system|blinkmacsystemfont|segoe ui|roboto|helvetica( neue)?|arial|sf pro[\w ]*|inherit|initial)$/i;
export function designFamilies(scales = {}) {
  const fams = new Map();
  for (const f of [scales.family, ...(scales.text ?? []).map((t) => t.family)]) {
    const first = String(f ?? '').split(',')[0].trim().replace(/^["']|["']$/g, '');
    if (first && !/^var\(/.test(first) && !GENERIC.test(first) && !fams.has(first.toLowerCase())) fams.set(first.toLowerCase(), first);
  }
  return [...fams.values()].slice(0, 3);
}

// The families the system's own CSS ships with @font-face: its files, never another copy.
export function shippedFamilies(css = '') {
  return [...String(css).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/@font-face\s*\{[^}]*?font-family\s*:\s*([^;}]+)/g)].map((m) => m[1].trim().replace(/^["']|["']$/g, ''));
}

// Where the page finds each design family, without ever holding the page up: a family installed on the machine is used as
// it is (a canvas measures it against two generic families, no network); one the system's CSS ships comes from its
// @font-face; any other is asked of Google Fonts, in the background. Until it arrives, or when it never does (not one of
// Google's fonts, a machine without network), the page is set in the system's own stack, and says so. window.PT_FONTS
// holds each family's state: installed, system, loading, google or missing (broken: the system's @font-face files did
// not load); a "pt-fonts" event says it changed.
// ds-config.json → prototypeFonts: false never asks Google.
const FONT_LOADER = `function (fams, google) {
  var st = window.PT_FONTS = {}, asked = [], ctx = document.createElement('canvas').getContext('2d'), probe = 'mmmmmmmmmmlli1WQ@#';
  function told() { try { window.dispatchEvent(new Event('pt-fonts')); } catch (e) {} }
  function wide(f) { ctx.font = '72px ' + f; return ctx.measureText(probe).width; }
  fams.forEach(function (x) {
    var f = x.family, q = '"' + f.replace(/"/g, '') + '"';
    if (x.shipped) { st[f] = 'system'; return; }
    if (wide(q + ', monospace') !== wide('monospace') || wide(q + ', serif') !== wide('serif')) { st[f] = 'installed'; return; }
    if (!google) { st[f] = 'missing'; return; }
    st[f] = 'loading';
    asked.push(f);
  });
  // Asked once the page has loaded: a sheet that never answers then holds up nothing, not even the page's load event.
  function ask() {
    asked.forEach(function (f) {
      var l = document.createElement('link');
      l.rel = 'stylesheet'; l.setAttribute('data-pt-font', f);
      l.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(f).replace(/%20/g, '+') + ':wght@300;400;500;600;700&display=swap';
      l.onload = function () { st[f] = 'google'; told(); };
      l.onerror = function () { st[f] = 'missing'; told(); };
      document.head.appendChild(l);
    });
  }
  if (asked.length) { if (document.readyState === 'complete') ask(); else window.addEventListener('load', ask); }
}`;
export function fontLoader(scales = {}, { google = true, css = '' } = {}) {
  const fams = designFamilies(scales);
  if (!fams.length) return '';
  const shipped = new Set(shippedFamilies(css).map((f) => f.toLowerCase()));
  return `<script data-pt-fonts>(${FONT_LOADER})(${JSON.stringify(fams.map((family) => ({ family, ...(shipped.has(family.toLowerCase()) ? { shipped: true } : {}) }))).replace(/</g, '\\u003c')}, ${google ? 'true' : 'false'});</script>`;
}

// What the engine says of a design family the page could not set its text in, from the states the page ended with.
export function fontLines(states = {}, { family = '', google = true } = {}) {
  const fams = Object.keys(states);
  const rest = String(family ?? '').split(',').map((x) => x.trim()).filter((x) => x && !fams.some((f) => x.replace(/^["']|["']$/g, '').toLowerCase() === f.toLowerCase()));
  const why = { missing: google ? 'is not installed on this machine, and Google Fonts did not serve it (not one of its fonts, or no network)' : 'is not installed on this machine (prototypeFonts: false, so Google Fonts is not asked)', loading: 'is not installed on this machine, and Google Fonts did not answer within 3s', broken: 'is shipped by the system\'s @font-face, whose files did not load from the page' };
  return fams.filter((f) => why[states[f]]).map((f) => `🔤 ${f} ${why[states[f]]}: the page and its picture are set in the system's fallback${rest.length ? ` (${rest.join(', ')})` : ''}. Install it to see the page in it.`);
}

// A component its CSS makes fill its container (width: 100%, or flex: 1 that grows it into the room left, on its own
// class): it fills the arrangement it is in, as a component Figma sizes to fill its container.
export function fillsWidth(css, cls) {
  if (!cls || !/^[\w-]+$/.test(cls)) return false;
  for (const r of String(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!r[1].split(',').some((sel) => sel.trim() === `.${cls}`)) continue;
    if (/(^|;)\s*width\s*:\s*100%/.test(r[2]) || /(^|;)\s*flex(-grow)?\s*:\s*[1-9]/.test(r[2])) return true;
  }
  return false;
}

export function prototypePage({ name, tree, states = [], parts, scales, gaps, note = '', catalog = { components: {} }, fonts = true }) {
  const opts = (n, type) => Object.fromEntries(Object.entries(catalog.components?.[n]?.props ?? {}).filter(([, e]) => e.type === type && !e.codeOnly).map(([k, e]) => [k, typeof e.default === 'string' ? e.default : '']));
  // The classes the system's CSS adds to a component's own class (.node.node-selected): what an option value can turn on.
  // The theme's rules count as much as the components' own sheets: a system often writes its states there.
  const css = `${parts.themeCSS ?? ''}\n${parts.componentCSS ?? ''}`.replace(/\/\*[\s\S]*?\*\//g, '');
  const modsOf = (cls) => { if (!cls) return []; const out = new Set(); for (const m of css.matchAll(new RegExp(`\\.${cls.replace(/[^\w-]/g, '')}((?:\\.[A-Za-z][\\w-]*)+)`, 'g'))) for (const k of m[1].split('.').filter(Boolean)) out.add(k); return [...out]; };
  // The variables each of those classes' rules use (.badge.high { color: var(--semantic-negative) }): an option whose
  // value names none of the classes can still name the colour one of them uses.
  const modVarsOf = (cls, mods) => Object.fromEntries(mods.map((k) => { const vars = new Set(); const sel = new RegExp(`\\.${cls.replace(/[^\w-]/g, '')}\\.${k.replace(/[^\w-]/g, '')}(?![\\w-])`); for (const r of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (sel.test(r[1])) for (const v of r[2].matchAll(/var\(\s*(--[\w-]+)/g)) vars.add(v[1]); return [k, [...vars]]; }).filter(([, v]) => v.length));
  const drawable = Object.fromEntries((parts.view.components ?? []).map((c) => { const mods = modsOf(c.cls); return [c.name, { name: c.name, cls: c.cls, role: c.role, markup: c.markup, markups: c.markups, controls: c.controls, textProps: opts(c.name, 'text'), boolProps: opts(c.name, 'boolean'), enumProps: opts(c.name, 'enum'), slotProps: opts(c.name, 'slot'), mods, modVars: modVarsOf(c.cls ?? '', mods), ...(c.only ? { only: c.only } : {}), ...(fillsWidth(css, c.cls) || (screenFills(parts.screenSizing?.[c.name], 'fillW') ?? parts.sizing?.[c.name]?.h === 'FILL') ? { fills: true } : {}), ...(screenFills(parts.screenSizing?.[c.name], 'fillH') ?? parts.sizing?.[c.name]?.v === 'FILL' ? { grows: true } : {}), ...(c.slots?.length ? { slots: c.slots.map((x) => x.name) } : {}), ...(Object.keys(opts(c.name, 'children')).length ? { slotWords: Object.keys(opts(c.name, 'children')) } : {}), ...(c.motion ? { motion: c.motion } : {}) }]; }));
  // The classes the system's own CSS styles: a copy taken from a product's page keeps only these, so the product's own
  // layout (its panel's width, its rows' spacing) stays in the product.
  const sysClasses = parts.systemCSS ? [...new Set([...String(parts.systemCSS).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]))] : null;
  const data = { name, tree, states, components: drawable, scales, modes: parts.view.modes ?? [], pieces: ['Page', 'Stack', 'Row', 'Columns', 'Text', 'Missing'].filter((p) => !drawable[p]), gaps, note, sysClasses };
  return readFileSync(PROTOTYPE_TEMPLATE, 'utf8')
    .split('/*{{THEME_CSS}}*/').join(parts.themeCSS ?? '')
    .split('/*{{COMPONENT_CSS}}*/').join(parts.componentCSS ?? '')
    .split('<!--{{ICON_SHEET}}-->').join(parts.iconSheet ?? '')
    .split('/*{{PROTOTYPE}}*/').join(JSON.stringify(data).replace(/</g, '\\u003c'))
    .split('<!--{{SYSTEM_SCRIPTS}}-->').join(parts.scripts ?? '')
    .replace('</head>', () => `${fontLoader(scales, { google: fonts, css })}\n</head>`);
}

// Every Figma colour the code has a variable for, added to the colour scale, so a surface or a text colour a designed
// screen binds to one is drawn with the code's variable, as building the screen would: the variable the naming rule
// gives it (agreed or not); else the one whose comment names it (--bg: …; /* semantic/surface/elevationMedium */);
// else, for a colour Figma makes from another (panel/background/primary → semantic/surface/elevationMedium), that
// one's. toVar(name) → the CSS variable the naming rule gives a Figma name.
export function codeColours(scales, figmaVars = {}, themeCSS = '', allCSS = themeCSS, toVar = () => null) {
  const declared = new Set([...String(allCSS).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const have = new Set(scales.colors.map((t) => t.name));
  const figmaNames = new Map([...new Set(Object.values(figmaVars.color ?? {}).flatMap((m) => Object.keys(m ?? {})))].map((n) => [n.replace(/\/colou?r$/, ''), n]));
  for (const [short, name] of figmaNames) {
    if (have.has(short)) continue;
    const v = [toVar(name), toVar(short)].find((x) => x && declared.has(x));
    if (v) { scales.colors.push({ name: short, var: v }); have.add(short); }
  }
  for (const m of String(themeCSS).matchAll(/(--[\w-]+)\s*:[^;{}]*;[ \t]*\/\*([^*]*(?:\*(?!\/)[^*]*)*)\*\//g)) {
    const said = [...m[2].matchAll(/[A-Za-z][\w-]*(?:\/[\w-]+)+/g)].map((x) => x[0].replace(/\/colou?r$/, '')).find((n) => figmaNames.has(n));
    if (said && !have.has(said)) { scales.colors.push({ name: said, var: m[1] }); have.add(said); }
  }
  for (const [short, full] of figmaNames) {
    if (have.has(short)) continue;
    const chain = Object.values(figmaVars.aliases ?? {}).map((m) => m?.[full]).find(Array.isArray) ?? [];
    const via = chain.map((n) => String(n).replace(/\/colou?r$/, '')).map((n) => scales.colors.find((t) => t.name === n)).find(Boolean);
    if (via) { scales.colors.push({ name: short, var: via.var }); have.add(short); }
  }
  return scales;
}

// What every drawing needs once: the catalog, the system's parts (CSS, drawable components, modes) and its scales.
// inCode: the system is asked for by a page written in the system's own code, or for its catalog of such a page. That page
// is held to the code itself (page-check.mjs) and drawn by the system's own build, so nothing is drawn from here and
// the control center's data, the slowest part of a check, is not built: only the names it can draw are given.
async function systemFor(ROOT, cfg, { inCode = null } = {}) {
  const contractsDir = resolve(ROOT, cfg.contracts?.out ?? 'contracts');
  // No catalog yet: the audit writes it, so run it once instead of handing that step to the agent.
  // A page of code is held to the components' own files, read in place, and waits for no catalog: a system with nothing
  // but its code answered the first request after a whole audit, minutes long and without a word.
  if (!inCode && !existsSync(join(contractsDir, 'catalog.json')) && existsSync(join(ROOT, 'ds-config.json')) && envVar(process.env, 'QUERY_NO_AUDIT') !== '1') {
    console.log('\n⏳ First time here: the engine reads the whole system once to write its catalog. It takes a few minutes, and only now.');
    spawnSync(process.execPath, [join(ENGINE, 'audit.mjs')], { cwd: ROOT, stdio: 'ignore', timeout: 600000 });
  }
  const written = existsSync(join(contractsDir, 'catalog.json'));
  if (!written && !inCode) return null;
  const catalog = written ? JSON.parse(readFileSync(join(contractsDir, 'catalog.json'), 'utf8')) : { components: Object.fromEntries(inCode.map((n) => [n, { props: {} }])) };
  const parts = inCode ? { view: { components: inCode.map((name) => ({ name })) }, themeCSS: '', componentCSS: '' }
    : await (await import('./control-center-gen.mjs')).generateControlCenter(ROOT, cfg, { partsOnly: true, offline: process.argv.includes('--offline'), names: Object.keys(catalog.components ?? {}) });
  // How Figma sizes each component in its parent (fill or fixed, across and down): a list row that fills its column, a
  // panel that fills the window's height.
  try { parts.sizing = Object.fromEntries(Object.entries(JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json'), 'utf8')).components ?? {}).map(([n, c]) => [n, c?.box?.sizing ?? { v: c?.sizingV }])); } catch { parts.sizing = {}; }
  let figmaVars = {};
  try { figmaVars = JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'utf8')); } catch { /* no text styles */ }
  const scales = systemScales(parts.view, figmaVars, `${parts.themeCSS ?? ''}\n${parts.componentCSS ?? ''}`);
  {
    const { resolveNamingSpec, tokenToVar } = await import('./naming-convention.mjs');
    const spec = resolveNamingSpec(cfg);
    codeColours(scales, figmaVars, parts.themeCSS ?? '', `${parts.themeCSS ?? ''}\n${parts.componentCSS ?? ''}`, (n) => tokenToVar(n, spec));
  }
  // What the team wrote about each component and its product (descriptions, annotations, notes, guidelines, layers).
  const context = await loadContext(ROOT, cfg, catalog, { fetchLinks: envVar(process.env, 'NO_FETCH') !== '1' });
  // How the products' screens size each component: what they show wins over the master's own sizing.
  parts.screenSizing = screenSizing(context.screens, catalog);
  const actionNames = Object.entries(context.components).filter(([, k]) => /^button$/i.test(k.role ?? '') || /\b(main )?action\b/i.test(k.purpose ?? '')).map(([n]) => n);
  // The screens designers made, read as compositions (a screen already in prototypes/ is read from there instead).
  let designed = [];
  if (context.screens.length) {
    const { screenToPrototype } = await import('./screen-layout.mjs');
    designed = context.screens.map((sc) => { try { return { name: slug(sc.name), label: sc.name, id: sc.id, prototype: screenToPrototype(sc, { catalog, scales, drawable: new Set((parts.view.components ?? []).map((c) => c.name)) }).prototype }; } catch { return null; } }).filter(Boolean);
  }
  const { placements } = (await import('./side-by-side.mjs')).heldPlacements(ROOT, cfg);
  return { catalog, parts, scales, context, actionNames, designed, placements, fonts: cfg.prototypeFonts !== false };
}

// The same, for a reader that draws without the route around it (a product's screens as stories, product-stories.mjs).
export const prototypeSystem = (ROOT, cfg) => systemFor(ROOT, cfg);
// A composition drawn as the route draws it: the page alone, the system's own CSS, components and scripts in it. No
// check is run and nothing is recorded (the gaps file, the reply the Stop hook holds): it is a picture of the
// composition, and the route's own --prototype is what checks one. → the page's HTML
export function drawnPage(sys, name, raw, { note = '' } = {}) {
  return prototypePage({ name, tree: treeOf(splitStates(raw).ui), states: [], parts: sys.parts, scales: sys.scales, gaps: [], catalog: sys.catalog, fonts: sys.fonts !== false, note });
}

// The texts a composition shows (headings, labels, stand-ins), to match it with a request.
const textsOf = (tree) => { const out = []; const walk = (n) => { if (!n) return; const p = n.props ?? {}; for (const k of ['text', 'Label', 'label', 'need', 'standInFor']) if (typeof p[k] === 'string') out.push(p[k]); (n.children ?? []).forEach(walk); }; walk(tree); return out.join(' '); };

// The request the prototype is for: --for "<text>", or what the person asked in the last hour (the prompt hook keeps it).
// The ask in full: what was asked, by whom and when. --for "<text>" is asked now, by whoever runs it (decided-by.mjs:
// --by "<name>", else the name Git has here); else what the prompt hook kept in the last hour, with the person it kept.
// → { request, by, askedAt }
function askOf(ROOT, args) {
  const forAt = args.indexOf('--for');
  const by = args.includes('--by') ? decidedBy(ROOT, args) : null;
  if (forAt >= 0 && args[forAt + 1]) return { request: args[forAt + 1], by: by ?? decidedBy(ROOT, []), askedAt: new Date().toISOString() };
  const kept = keptRequest(ROOT);
  if (kept) return { request: kept.text, by: by ?? kept.by, askedAt: kept.at };
  return { request: null, by: null, askedAt: null };
}
function requestOf(ROOT, args) {
  const at = args.indexOf('--for');
  if (at >= 0 && args[at + 1]) return args[at + 1];
  return keptRequest(ROOT)?.text ?? null;
}

// What the prompt hook kept (guard.mjs writes { at, text, by? } to request.json), read only when it has that shape and
// is from the last hour. The file sits in the project and anything can write there, so a text that is not a string, a
// date that does not parse or one from the future, or a name that is not a string is no request at all, rather than
// something handed on to the page, the record and the review as if it were what the person asked.
// → { text, by, at } or null
export function keptRequest(ROOT, now = Date.now()) {
  let r;
  try { r = JSON.parse(readFileSync(join(ROOT, OUT_DIR, 'prototypes', 'request.json'), 'utf8')); } catch { return null; }
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  if (typeof r.text !== 'string' || !r.text.trim() || typeof r.at !== 'string') return null;
  const at = Date.parse(r.at), age = now - at;
  if (Number.isNaN(at) || age < 0 || age >= 3600 * 1000) return null;
  return { text: r.text, by: typeof r.by === 'string' && r.by.trim() ? r.by : null, at: r.at };
}

// The product's other pages: every prototype in prototypes/ but the one named, as page facts, and what the team wrote
// in prototypes/conventions.json.
export function productPages(ROOT, sys, except = null) {
  const dir = join(ROOT, 'prototypes');
  const pages = {};
  let authored = {};
  try { authored = JSON.parse(readFileSync(join(dir, 'conventions.json'), 'utf8')); } catch { /* none written */ }
  let files = [];
  try { files = readdirSync(dir).filter(isComposition); } catch { /* no prototypes yet */ }
  for (const f of files) {
    const name = f.replace(/\.json$/, '');
    if (name === except) continue;
    try {
      const raw = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      // A starting point read from a designed screen carries the designer's decisions.
      const tree = treeOf(splitStates(raw).ui);
      // When it was first made: where nothing is shared yet, the first page made sets the product's decisions.
      let made = null; try { const st = statSync(join(dir, f)); made = st.birthtimeMs || st.mtimeMs; } catch { /* unknown */ }
      pages[name] = { ...pageFacts(tree, { actionNames: sys.actionNames }), designed: /^Starting point read from the screen/.test(raw?.$note ?? ''), label: name, text: textsOf(tree), file: `prototypes/${f}`, made };
    } catch { /* not a composition */ }
  }
  // And the product's own pages, read from its code (product-code-pages.mjs). A project with no prototypes and no
  // designed screens - which is every project on its first day - still has these, built by the people whose system
  // this is. A prototype already drawn wins: it is what the team chose for a page of this kind.
  if (sys.page) {
    try {
      const read = (f) => { try { const text = readFileSync(join(ROOT, f), 'utf8'); const r = uncounted(() => checkPage(f, text, sys.page, { context: sys.page.context })); return { tree: r.tree, markup: r.markup }; } catch { return null; } };
      for (const [name, facts] of Object.entries(codePages(ROOT, codePageFiles(ROOT), read, (tree) => pageFacts(tree, { actionNames: sys.actionNames }), { actionNames: sys.actionNames ?? [] }))) {
        if (!pages[name] && name !== except) pages[name] = facts;
      }
    } catch { /* the product's pages are not readable: the prototypes and the screens still say it */ }
  }
  // A screen designed in Figma and not brought into prototypes/ yet still says how the product's pages look.
  for (const d of sys.designed ?? []) {
    if (pages[d.name] || d.name === except) continue;
    const tree = treeOf(d.prototype);
    pages[d.name] = { ...pageFacts(tree, { actionNames: sys.actionNames }), designed: true, label: `${d.label} (designed in Figma; ${CLI} --prototype --from-screens brings it into prototypes/)`, text: textsOf(tree), file: null };
  }
  return { pages, authored };
}

// Check one prototype and, when it holds, draw it and keep its gaps. raw is the composition, or { prototype, gaps }.
// starting: a page made from a designed screen rather than one somebody finished. It is incomplete on purpose, so
// the states it owes are said and never failed: failing a starting point for not being finished is how a check
// comes to be turned off.
function drawOne(ROOT, name, raw, sys, { starting = false } = {}) {
  normaliseValues(raw, sys.catalog);   // "false" for False: what was meant, never a stop
  const split = splitStates(raw);
  const ui = split.ui;
  const declared = Array.isArray(raw?.gaps) ? raw.gaps : [];
  const request = sys.request ?? requestOf(ROOT, []);
  const opts = { catalog: sys.catalog, view: sys.parts.view, scales: sys.scales, name, limits: sys.context.limits, breakpoints: sys.context.breakpoints, context: sys.context, css: `${sys.parts.themeCSS ?? ''}\n${sys.parts.componentCSS ?? ''}` };
  const r = checkPrototype(ui, { ...opts, declared, request });
  // Each other state is a whole page too: checked as one, its gaps the prototype's.
  const states = [];
  r.findings.push(...split.findings);
  for (const s of split.states) {
    const { ui: sui, unknown } = applyState(ui, s.overrides);
    for (const id of unknown) r.findings.push({ rule: 2, level: 'error', id, message: `state "${s.name}" names "${id}", and no part has that id: give the part that differs an "id" and name it there` });
    // The request holds each state too: a part a state adds is checked against what the documentation rules out.
    const rs = checkPrototype(sui, { ...opts, request });
    for (const f of rs.findings) { const message = `state "${s.name}": ${f.message}`; if (!r.findings.some((x) => x.message === f.message || x.message === message)) r.findings.push({ ...f, message, ...(f.said ? { said: `${s.name}:${f.said}` } : {}) }); }
    for (const g of rs.gaps) if (!r.gaps.some((x) => x.kind === g.kind && x.need === g.need)) r.gaps.push(g);
    states.push({ name: s.name, tree: treeOf(sui) });
  }
  // The states the page owes (an empty list, a form sent with a mistake, what the request and the guidelines name).
  r.findings.push(...stateFindings(statesOwed(ui, { context: sys.context, request, catalog: sys.catalog }), split.states, split.excused)
    .map((f) => (starting ? { ...f, level: 'warning', message: `${f.message} (a starting point owes nothing yet)` } : f)));
  // What the page it was rebuilt from was wired to, and what of it is gone since (page-wiring.mjs).
  if (raw?.wiring) r.findings.push(...wiringFindings(ui, raw.wiring, raw.wiringDropped));
  // What the prototype only pretends to do (a success with nothing sent, a figure, a quote or a logo nobody gave):
  // said, and kept with the check, so nobody reads it as working or true (pretends.mjs).
  let protoNames = []; try { protoNames = readdirSync(join(ROOT, 'prototypes')).filter((f) => f.endsWith('.json') && !f.endsWith('.check.json')).map((f) => f.replace(/\.json$/, '')); } catch { /* none yet */ }
  r.pretends = pretendsOf(ui, { request, states: split.states, pages: protoNames });
  r.findings.push(...pretendsFindings(r.pretends));
  // A link to a page of the flow that is not drawn yet.
  for (const l of linksOf(name, ui)) if (l.to !== name && !existsSync(join(ROOT, 'prototypes', `${l.to}.json`))) r.findings.push({ rule: null, source: 'the flow', level: 'warning', id: l.id, kind: 'flow', need: `${l.to} page`, message: `"${l.label}" goes to "${l.to}", which is not drawn yet: draw prototypes/${l.to}.json, or the flow stops there` });
  r.counts.errors = r.findings.filter((f) => f.level === 'error').length;
  // A state the page owes is neither an error nor a note: counted on its own, so the drawing is never gated on it.
  r.counts.owed = r.findings.filter((f) => f.level === 'owed').length;
  r.counts.warnings = r.findings.length - r.counts.errors - r.counts.owed;
  r.ok = r.counts.errors === 0;
  r.ready = r.ok && !r.counts.owed;
  // The same decisions as the product's other pages (frame, heading, actions, the answer to each missing need).
  const { pages, authored } = productPages(ROOT, sys, name);
  // This page votes too: where the other pages are split, the decision most pages share wins, never the first page
  // made over two that agree.
  let made = Date.now(); try { const st = statSync(join(ROOT, 'prototypes', `${name}.json`)); made = st.birthtimeMs || st.mtimeMs; } catch { /* not saved yet */ }
  const self = { ...pageFacts(treeOf(ui), { actionNames: sys.actionNames }), made };
  const conventions = deriveConventions({ ...pages, [name]: self }, authored);
  const differs = r.ok ? consistencyFindings(self, conventions) : [];
  // What the documentation says about each component this prototype uses, beside what it uses it for.
  const uses = usesAgainstPurpose(sys.context, nodesOf(ui).nodes);
  const outDir = join(ROOT, OUT_DIR, 'prototypes');
  const gapsFile = join(outDir, 'gaps.json');
  let store = { byPrototype: {} };
  try { store = JSON.parse(readFileSync(gapsFile, 'utf8')); } catch { /* first prototype */ }
  let page = null;
  if (r.ok) {
    store.byPrototype[name] = r.gaps;
    mkdirSync(outDir, { recursive: true });
    writeFileSync(gapsFile, JSON.stringify(gapsFileBody(store.byPrototype, 'drawn'), null, 2) + '\n');
    page = join(outDir, `${name}.html`);
    const mine = pageGaps(r.gaps);
    // What the reply owes the person: every gap of the prototype just drawn (the Stop hook holds the reply to it).
    writeFileSync(join(outDir, 'last.json'), JSON.stringify({ at: new Date().toISOString(), name, pending: true, gaps: [...mergeGaps({ [name]: r.gaps }).map((g) => ({ need: g.need, kind: g.kind, line: gapLine(g) })), ...differs.map((d) => ({ need: `${d.what} ${d.product}`, kind: 'consistency', line: consistencyLine(d) })), ...r.findings.filter((f) => f.kind === 'request').map((f) => ({ need: f.message.replace(/^the request asks for /, '').split(' and ')[0], kind: 'request', line: f.message })), ...r.findings.filter((f) => f.kind === 'state').map((f) => ({ need: `${f.state} state`, kind: 'state', line: f.message })), ...r.findings.filter((f) => f.kind === 'flow').map((f) => ({ need: f.need, kind: 'flow', line: f.message }))] }, null, 2) + '\n');
    writeFileSync(page, prototypePage({ name, tree: treeOf(ui), states, parts: sys.parts, scales: sys.scales, gaps: mine, catalog: sys.catalog, fonts: sys.fonts !== false, note: `${r.counts.components} parts · only the design system's own components${r.gaps.some((g) => g.kind === 'layout') ? ', with the engine\'s neutral layout' : ''}` }));
  }
  return { ...r, page, differs, uses, used: [...new Set(nodesOf(ui).nodes.map((n) => n.component))] };
}

// What the context was read from, for the catalog: so the person sees what the prototype knows, and what is missing.
export function sourceLines(ctx) {
  if (!ctx?.sources?.length) return [];
  return ['', 'Read from:', ...ctx.sources.map((s) => `  ${s.missing ? '⚠️ ' : '• '}${s.what}: ${s.detail}`)];
}

// How the product's pages are arranged, for the catalog (only what at least two pages, or the team, agree on).
export function conventionLines(conv) {
  if (!conv) return [];
  const LABEL = { padding: 'page padding', gap: 'space between sections', width: 'screen width', align: 'alignment' };
  const src = (c) => (c.authored ? 'the team' : c.first ? `${c.pages.join(', ')}, the first page made` : c.pages.join(', '));
  const lines = [
    ...Object.entries(conv.page ?? {}).map(([k, c]) => `${LABEL[k]} ${c.value} (${src(c)})`),
    ...(conv.heading?.style ? [`page heading in ${conv.heading.style.value} (${src(conv.heading.style)})`] : []),
    ...(conv.actions?.at ? [`actions at the ${conv.actions.at.value}${conv.actions.justify ? `, lined up ${conv.actions.justify.value}` : ''} (${src(conv.actions.at)})`] : []),
    ...((conv.frame ?? []).length ? [`frame: ${conv.frame.map((c) => c.component).join(', ')} (${src(conv.frame[0])})`] : []),
    ...(conv.text?.body ? [`body text in ${conv.text.body.value} (${src(conv.text.body)})`] : []),
    ...(conv.text?.section ? [`section headings in ${conv.text.section.value} (${src(conv.text.section)})`] : []),
    ...Object.entries(conv.intents ?? {}).map(([intent, c]) => `the action for ${({ save: 'saving', cancel: 'cancelling', next: 'going on', back: 'going back', delete: 'deleting', create: 'creating' })[intent]}: ${[c.label ? `"${c.label.value}"` : null, c.component ? c.component.value : null].filter(Boolean).join(', a ')} (${src(c.label ?? c.component)})`),
    ...(conv.needs ?? []).map((n) => `"${n.need}" is ${n.answer} (${src(n)})`),
  ];
  return lines.length ? ['', 'How this product\'s pages are arranged (keep a new page the same):', ...lines.map((l) => `  ${l}`)] : [];
}

// The theme's own spacing variables (--space-m: 8px), as a page writes them: var(--space-m) (8px).
export function themeSpacing(css) {
  const out = new Map();
  for (const m of String(css).matchAll(/(--[\w-]*(?:spacing|space|gap|padding|margin)[\w-]*)\s*:\s*([\d.]+(?:px|rem))\s*[;}]/gi)) if (!out.has(m[1])) out.set(m[1], m[2]);
  // The system's general spacing first; a variable one component owns (--advanced-…, --button-…) is that component's.
  const general = [...out].filter(([v]) => /^--(?:spacing|space|gap|padding|margin)\b|^--[\w]+-(?:spacing|space)-/i.test(v) && !/advanced/i.test(v));
  return (general.length ? general : [...out]).slice(0, 24).map(([v, x]) => `var(${v}) (${x})`);
}

// How components sit together, as the team approved it (side-by-side.mjs): said before anything is placed. names: only the
// rules about one of these.
const sitLines = (placements, names) => {
  const mine = [...new Set((placements ?? []).filter((g) => !names || placementNames(g).some((n) => names.some((x) => plainName(x) === plainName(n)))).map(placementSaid))];
  return mine.length ? ['', 'How components sit together, in the order the page is read (the check holds every page to it):', ...mine.map((l) => `  ${l}`)] : [];
};
// --catalog: everything a prototype may use, in one screen: the system's components and options, the engine's pieces
// with the tokens they take, the format, and the starting points already made.
// The system's own examples of components put together: named for the request where one meets it, the rest in a line.
// With no product to read, they are the only pages there are.
function exampleLines(page, focus) {
  const all = page.seen?.examples ?? [];
  if (!all.length) return [];
  const near = focus ? examplesFor(all, [focus.request, (focus.words ?? []).join(' '), ...(focus.sections ?? []).map((s) => s.title)]) : [];
  const rest = all.filter((e) => !near.some((n) => n.name === e.name));
  return ['', 'The system\'s own examples of components put together (read one before making the same thing; copy how it is made, never its styles, and import nothing from it: it is no component of the system):',
    ...near.map((e) => `  ${e.name}, near this request: ${e.files.slice(0, 3).join(' · ')}`),
    ...(rest.length ? [`  ${near.length ? 'also ' : ''}${rest.map((e) => e.name).join(', ')} (in ${slashed(dirname(rest[0].files[0])).split('/').slice(0, 2).join('/')}/)`] : [])];
}
// The page a finding is in: a state page's errors can be in the page it shows ("prototypes/Orders.jsx:12  …").
export function pagesToFix(input, findings = []) {
  const in_ = findings.filter((f) => f.level === 'error').map((f) => /^([^\s:]+\.(?:[jt]sx|vue|html|svelte)):\d+ {2}/.exec(f.message)?.[1] ?? input);
  return [...new Set(in_.length ? in_ : [input])].join(' and ');
}
const plainName = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
export function catalogText(sys, { cmd = CLI, starts = [], conventions = null, focus = null, detail = [], pages = [], onServed = null, decided = null, judgedShells = null } = {}) {
  const drawable = new Set((sys.parts.view.components ?? []).map((c) => c.name));
  const comps = Object.fromEntries(Object.entries(sys.catalog.components ?? {}).map(([n, c]) => [n, { ...c, ...(drawable.has(n) ? {} : { status: c.status ? `${c.status}, not built in code` : 'not built in code: drawn as a box' }) }]));
  // A small system is shown whole. A large one in full only where the request (and what it names) needs it, every other
  // component and rule in a line: a catalog read whole is followed; one too long to read is skimmed, and guessed.
  // A system whose components are code reads only the code and the intent layer: never Figma.
  const page = sys.page && Object.keys(sys.page.components).length ? sys.page : null;
  const ctx = (page ? page.context : sys.context) ?? { components: {}, rules: [] };
  const names = page ? Object.keys(page.components) : Object.keys(comps);
  const small = names.length <= SMALL_SYSTEM && (ctx.rules ?? []).length <= SMALL_SYSTEM;
  const first = page && focus ? [...new Set((focus.sections ?? []).flatMap((x) => importedComponents(page, x.text)))] : [];
  const want = small ? null : detailFor(ctx, focus, detail, { pages, first });
  // Which components this hands over in full, for whoever wants to know later what was actually read (cards-read.mjs,
  // and rule 6 of --check-ui). Told here rather than guessed from the arguments: what a request is given in full is
  // worked out from the request, not only from the names a person typed after --detail.
  if (want && onServed) onServed([...want.components]);
  const pieces = pieceCatalog(sys.scales, Object.keys(comps));
  const pieceRows = Object.entries(pieces).map(([n, d]) => `${n.padEnd(8)}  ${Object.entries(d.props).map(([k, e]) => `${k}=${e.type === 'enum' ? (e.values.length > 6 ? `<${k === 'style' ? 'text style' : 'spacing token'}>` : e.values.join('|')) : e.type === 'boolean' ? 'true|false' : `<${k === 'width' ? 'screen width in px' : k === 'need' ? 'what is needed' : k === 'closest' ? 'nearest system component' : 'text'}>`}`).join('  ')}`);
  const importLine = (c) => {
        if (page.importSeen?.[c.name]) return page.importSeen[c.name];
        // Prototypes written in a product beside the system import it as a product does: from its package, when the
        // package's entry hands this component on (a path into the system's folder does not resolve from there).
        if (page.protoOutside && page.pkg && c.tag && exportedComponent(page.entry, c.tag, { ROOT: page.ROOT, aliases: page.aliases, byFile: page.byFile }) === c.name) return `import { ${c.tag} } from '${page.pkg}'`;
        // Written as the code writes its other imports: with or without the file's extension, with or without a semicolon.
        const seen = Object.values(page.importSeen ?? {});
        const bare = seen.length && seen.filter((l) => !/\.(vue|svelte|jsx|tsx)'/.test(l)).length > seen.length / 2, semi = seen.filter((l) => l.endsWith(';')).length > seen.length / 2;
        let text = ''; try { text = readFileSync(resolve(page.ROOT, c.file), 'utf8'); } catch { /* the tag is enough */ }
        const line = importOf({ tag: c.tag, syntax: c.syntax, file: c.file, text })?.line ?? null;
        // The short path (@/) is written only where the project has it: elsewhere, from the prototypes' own folder.
        const from = /from '@\/([^']+)'/.exec(line ?? '')?.[1], short = page.aliases?.find((a) => a.from === '@' && !a.exact);
        const written = from && short?.assumed && !short.used ? line.replace(`'@/${from}'`, `'${pathFrom(page.protoDir, join(short.to, from))}'`) : line;
        return written && seen.length ? written.replace(bare ? /\.(vue|svelte)'/ : /(?!)/, "'").replace(/;$/, semi ? ';' : '') : written; };
  const cards = (list) => usageCards(page, list.filter((n) => page.components[n]), { importLine, context: ctx });
  // A name asked for in full that is neither a component nor a rule is said, with the nearest that is.
  const unknown = detail.map((d) => String(d).trim()).filter((d) => d && !names.some((n) => plainName(n) === plainName(d)) && !(ctx.rules ?? []).some((r) => r.title.toLowerCase().includes(d.toLowerCase())))
    .map((d) => { const near = nearName(d, names), own = (page?.seen?.examples ?? []).find((e) => plainName(e.name) === plainName(d));
      if (own) return `  "${d}" is not a component a page can import: it is one of the system's own examples, made of its components. Read how it is made and make the same with the components: ${own.files.slice(0, 3).join(' · ')}`;
      return `  no card for "${d}": the system has no component or rule of that name${near ? ` (did you mean ${near}?)` : ''}`; });
  // A few cards asked for by name are those cards: a second look at one component printed the whole catalog again, a
  // megabyte of the team's rules around thirteen kilobytes of what was asked.
  if (page && detail.length && !focus) {
    const asked = detail.map((d) => String(d).trim()).filter(Boolean), list = names.filter((n) => asked.some((d) => plainName(d) === plainName(n)));
    const about = (ctx.rules ?? []).filter((r) => asked.some((d) => r.title.toLowerCase().includes(d.toLowerCase()) && !list.some((n) => plainName(n) === plainName(d))));
    const theirs = (ctx.rules ?? []).filter((r) => !about.includes(r) && list.some((n) => plainName(r.title.split(' · ')[0]) === plainName(n)));
    const what = purposeLines(ctx, list, { decided }), said = (r, width) => `  ${r.title}: ${cut(r.text.replace(/\s+/g, ' '), width)}`;
    if (onServed) onServed(list);
    return ['WHAT WAS ASKED FOR  ·  the rest of the catalog is as it was', ...unknown, '', ...cards(list), ...sitLines(sys.placements, list),
      ...(what.length ? ['', 'What each is for; use it only for that:', ...what] : []),
      ...(about.length ? ['', 'The rules asked for:', ...about.slice(0, 8).map((r) => said(r, 4000)), ...(about.length > 8 ? [`  and ${about.length - 8} more with those words: ask by a longer part of the title (${about.slice(8, 12).map((r) => r.title).join('; ')})`] : [])] : []),
      ...(theirs.length ? ['', `What the team writes about ${list.length === 1 ? 'it' : 'them'} (any one in full with --detail "<title>"):`, ...theirs.slice(0, 24).map((r) => said(r, 400)), ...(theirs.length > 24 ? [`  and ${theirs.length - 24} more`] : [])] : []), ''].join('\n');
  }
  const lines = [
    'PROTOTYPE CATALOG  ·  everything a prototype may use; nothing else exists for it',
    ...sourceLines(page ? page.context : sys.context),
    ...focusLines(focus),
    ...unknown,
    // The directions the system already supports for this request, named before anything is written: whoever reads
    // this otherwise picks the first shell that fits, and a reviewer never sees what else was possible.
    ...directionLines(directionsFor(page ? page.context : sys.context, focus, { judged: judgedShells })),
    // And which of them a model says the request starts from, when it was asked (shell-judgment.mjs). The
    // counted order above stands on its own; this is laid over it and says where each reason came from.
    ...shellJudgmentLines(judgedShells),
    // Which of its components are documented in name only: an agent choosing between those has the name and no
    // more, and an empty field is visibly empty where a sentence that says nothing is not (says-nothing.mjs).
    ...sayNothingLines(sayNothing(comps), { total: Object.keys(comps).length }),
    '',
    ...(page ? [
      `How to write each component the request needs, as the code writes it (import, props with each list's fields, events, slots, a use from the code)${want ? '; any other one with --detail <name>,…' : ''}. A page gives a component only what its card lists:`,
      ...cards(want ? [...want.components] : names),
      ...exampleLines(page, focus),
      '',
      page.seen && !page.seen.product ? 'How a page is written here:' : 'How this project writes a page (read from its code):',
      ...pageConventions(page, { cmd, names: want ? [...want.components] : null }),
    ] : [
      want ? `The design system's components in full (name, options; code: is a prop only the code has, written as the code names it; any other one's options with --detail <name>,…):` : 'The design system\'s components (name, options; code: is a prop only the code has, written as the code names it):',
      catalogTable({ components: want ? Object.fromEntries(Object.entries(comps).filter(([n]) => want.components.has(n))) : comps }),
    ]),
    ...(() => { const l = purposeLines(ctx, names, { full: want?.components ?? null, decided }); return l.length ? ['', `What each component is for (${page ? 'the intent layer' : 'Figma descriptions and annotations, code notes, the team\'s guidelines, the intent layer'}); use it only for that${want ? `. In full: ${want.components.size ? [...want.components].join(', ') : 'none yet'}; every other one in a line, in full with --detail <name>,…` : ''}:`, ...l] : []; })(),
    ...(() => { const l = ruleLines(ctx, { full: want?.rules ?? null, above: want?.shownAbove ?? null, width: want ? 4000 : 500 }); return l.length ? ['', `The team's rules for the product${want ? ' (the ones this request touches in full; any other with --detail "<title>")' : ''}:`, ...l] : []; })(),
    ...sitLines(sys.placements, want ? [...want.components] : null),
    ...(want && !focus && !detail.length ? ['', `This system is large: run ${cmd} --prototype --catalog --for "<the request>" to see in full what the request needs.`] : []),
    ...((sys.context?.limits ?? []).length ? ['', 'Rules the check holds every prototype to (read from the guidelines):', ...sys.context.limits.map((l) => `  at most ${l.max} ${l.component} per ${l.per}: "${cut(l.sentence, 160)}" (${l.from})`)] : []),
    ...(!page && (sys.context?.templates ?? []).length ? ['', 'Templates in Figma (the components each composes, in order):', ...sys.context.templates.map((t) => `  ${t.name}: ${t.components.join(', ')}`)] : []),
    ...(!page && (sys.context?.productScreens ?? []).length ? ['', 'The product\'s screens in Figma (the components each one uses, the most used first; a new page for a product is made of the same):', ...sys.context.productScreens.map((s) => `  ${s.name}: ${screenUses(s)}`)] : []),
    ...(page ? [] : conventionLines(conventions)),
    ...(page ? [
      '',
      ...(page.layout ? layoutLines(page.layout, Object.keys(page.components)) : []),
      '',
      ...FINISHED,
      '',
      ...(page.layout ? ['Ready frames, for the pages they fit (another kind of page takes the nearest one or the system\'s own grid):', '', ...[groupsExample, choicesExample, besideExample, followExample].flatMap((frame) => [...frame(page.layout, Object.values(page.components)[0]?.syntax ?? 'jsx'), ''])] : []),
      'Nothing else of the page\'s own: no <style>, no colour or size the system does not have, no HTML element that draws: a heading, a text, a button and an image are the system\'s components too. A paragraph or a link inside a component whose own styles dress it is the content of that component.',
      '  a component that fits but lacks a part the request needs (its words in the request\'s language with no prop for them) is used as it is, inside <div data-gap="<what it lacks>" data-gap-part="<the part\'s selector>" data-searched="…" data-why="…">: never left out, never worked around.',
      'A page with a list owes an empty state, one that takes input an error state: show them with the system\'s own components for it (its empty and error states, the template\'s error params), each as its card writes it. A list that can never be empty, because its lines are fixed, says so on itself: data-no-empty="<why>".',
      '',
      `NEXT: write prototypes/${pageFileName(Object.values(page.components))} from the cards above, then run ${cmd} --prototype prototypes/${pageFileName(Object.values(page.components))} and fix each ❌ line until it says the page is ready.`,
    ] : [
      '',
      'The engine\'s pieces (only where the system has none of its own):',
      ...pieceRows.map((r) => `  ${r}`),
      `Spacing tokens: ${sys.scales.spacing.map((t) => `${t.name} (${t.value})`).join(', ') || 'none'}`,
      `Text styles: ${sys.scales.text.map((t) => `${t.name} (${t.size}/${t.lh} ${t.weight})`).join(', ') || 'none'}`,
      ...((sys.context?.breakpoints ?? []).length ? [`Screen widths (Page.width): ${sys.context.breakpoints.map((b) => `${b.name} (${b.px})`).join(', ')}`] : []),
      '',
      'Format: { "component": "Page", "props": { "padding": "<spacing token>" }, "children": [ { "component": "<name>", "props": { "<option>": "<value>" } } ] }',
      'A system component used for a need it does not quite meet carries "standInFor": "<the need>" in its props; a need nothing fits is { "component": "Missing", "props": { "need": "…" } }.',
      `A flow is one prototype per page, linked: a part that leads to the next page carries "goesTo": "<prototype name>" ("<name>#<state>" for one of its states); ${cmd} --prototype --flow checks the links against the flows the team wrote down.`,
      'It works as in the product (the system\'s scripts run, a selection moves, a field takes typing). A part that opens another (a dialog, a menu, a popover) carries "opens": "<id>" in its props, and the part it opens has that "id": it is drawn closed and opens on a click. A part that shows no words or holds a group of choices (an icon button, a segmented control) carries "name": "<what it is for>": what a screen reader says. A part with a tooltip carries "tip": "<its words>". A part that fills its parent carries "stretch": true (across) or "grow": true (the room left), as Figma\'s fill container; one of several slots goes in the one it names with "inSlot": "<slot>".',
      'Its other states go beside it: "states": { "empty": { "<id>": { …that part in this state… } }, "error": { … }, "loading": { … } }, each naming by "id" only the parts that differ (null leaves one out). A page with a list owes an empty state, one that takes input an error state, and each state the request or the guidelines name.',
      'It is reviewed as drawn: the parts of a column start on one line, one spacing per arrangement, one primary action in view, the main heading the largest text and each heading above its text, lines under 90 characters.',
      'It is tried at every screen width, in every state, with the words as written and 40% longer: nothing may run past the screen, be cut or spill, a control\'s label stays on one line, and on a phone every target is 24px or more. Row "wrap" and Columns "minWidth" let a layout fit a narrow screen.',
      ...(starts.length ? ['', `Prototypes already here (starting points read from designed screens among them): ${starts.map((f) => `prototypes/${f}`).join(', ')}; copy the closest one`] : []),
      '',
      `NEXT: write prototypes/<name>.json with only the parts above, then run ${cmd} --prototype prototypes/<name>.json and fix each ❌ line until it is drawn.`,
    ]),
  ];
  // What the request leaves undecided is asked before anything is written: the person's answer, not a guess.
  if (focus?.ask?.length) {
    const at = lines.findLastIndex((l) => l.startsWith('NEXT:'));
    lines[at] = `NEXT: ask the person the questions under ASK FIRST, in one message, and wait for the answers; then run ${cmd} --prototype --catalog --for "<the request, with the answers>" --answered, and write the page from what it prints. With no one to answer, take the first option of each and say so.`;
  }
  // A request the documentation's words never meet is put again in them before anything is asked or written: the
  // agent reads both languages, and the terms it lands on are the team's own.
  if (focus?.foreign) {
    const at = lines.findLastIndex((l) => l.startsWith('NEXT:'));
    lines[at] = `NEXT: put the request again in the system's words listed under IN THE SYSTEM'S WORDS, keeping what the person meant, then run ${cmd} --prototype --catalog --for "<the request, in those words>" --reworded, and go on from what it prints. Say back to the person in their own words, never in the documentation's.`;
  }
  return lines.join('\n');
}

const slug = (s) => String(s).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'screen';

// After a test: what it found that the code says for certain is written into the intent layer (an example, each event and
// what it sends, what each list holds, its slots, the props no comment explains), and what needs judgement is drafted
// for review (intent-changes.mjs autoFix, when intentLayer.autoFix is "commit" and GitLab lets this person write).
async function closeGaps(ROOT, cfg) {
  const mode = typeof cfg.intentLayer === 'object' ? cfg.intentLayer.autoFix : null;
  if (mode !== 'commit') { console.log(`ℹ️  The intent layer is not fixed by itself (intentLayer.autoFix is not "commit"): ${CLI} --intent-changes shows what would be written.`); return; }
  try { const said = await (await import('./intent-changes.mjs')).autoFix(ROOT, cfg); if (said) console.log(said); } catch (e) { console.log(`⚠️  Intent layer not fixed this run: ${e.message}`); }
  // Committed to the layer: the team's control center follows now (guide-follow.mjs); in CI the pipeline builds it next.
  try {
    const made = (await import('./intent-changes.mjs')).committedThisRun();
    if (made.length && !process.env.CI) {
      const { guideFollow } = await import('./guide-follow.mjs');
      for (const l of await guideFollow(ROOT, cfg, { sha: made[made.length - 1].sha, engine: dirname(fileURLToPath(import.meta.url)) })) console.log(l);
    }
  } catch (e) { console.log(`⚠️  The control center was not built again: ${e.message}`); }
}

// The results of the documentation's stress tests, kept together: OUT_DIR/prototypes/stress.json.
function keepStress(ROOT, part, value) {
  const file = join(ROOT, OUT_DIR, 'prototypes', 'stress.json');
  let rec = {}; try { rec = JSON.parse(readFileSync(file, 'utf8')); } catch { /* the first */ }
  rec[part] = { at: new Date().toISOString(), ...value };
  try { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify({ $description: `The documentation's stress tests (${CLI} --prototype --scenarios, --sweep). Generated.`, ...rec }, null, 2) + '\n'); } catch { /* the report still says it */ }
}
async function runnerFor(model) {
  const { claudeRunner } = await import('./intent-changes.mjs');
  return claudeRunner(model ? { model } : {});
}

// --prototype --scenarios: can an agent tell, from what each component is for, which one a need calls for?
async function scenariosReport(ROOT, sys, { model, cfg = {} } = {}) {
  if (!sys.page) { console.log('\n⏭  the system\'s components were not found in code.\n'); return 2; }
  const { scenariosFrom, menuOf, runChoices, gradeChoices, sharedLines, withoutOwnUse } = await import('./doc-stress.mjs');
  const scenarios = scenariosFrom(sys.page.context, sys.page);
  if (!scenarios.length) { console.log('\n⏭  no component says when to use it: there is nothing to ask. Write each one\'s "when to use" in its intent layer page.\n'); return 0; }
  const run = await runnerFor(model);
  if (!run) { console.log('\n⏭  the claude command is not installed here: the scenarios need an agent to answer them.\n'); return 2; }
  let answers;
  try { answers = runChoices(scenarios, menuOf(sys.page.context, sys.page), run); } catch (e) { console.log(`\n⏭  ${e.message}\n`); return 2; }
  const g = gradeChoices(scenarios, answers, sys.page);
  const shared = sharedLines(sys.page.context, sys.page), ownless = withoutOwnUse(sys.page.context, sys.page);
  keepStress(ROOT, 'scenarios', { model: model ?? null, right: g.right, total: g.total, confusions: g.confusions, shared, ownless });
  console.log(`\nWHICH COMPONENT?  ·  ${g.right} of ${g.total} needs led an agent to the component whose page names them (${Math.round((100 * g.right) / g.total)}%)`);
  for (const [n, list] of Object.entries(g.confusions).sort((a, b) => b[1].length - a[1].length).slice(0, 30)) console.log(`   ⚠️  ${n}: picked ${[...new Set(list.map((x) => x.chose ?? 'nothing'))].join(', ')} for "${cut(list[0].text, 110)}"${list.length > 1 ? ` (+${list.length - 1})` : ''}`);
  if (shared.length) { console.log(`\n${shared.length} "when to use" line${shared.length === 1 ? '' : 's'} several components share word for word: they cannot tell an agent which one to use.`); for (const x of shared.slice(0, 10)) console.log(`   📓 "${cut(x.text, 90)}": ${x.components.slice(0, 6).join(', ')}${x.components.length > 6 ? ` +${x.components.length - 6}` : ''}`); }
  if (ownless.length) console.log(`\n📓 ${ownless.length} component${ownless.length === 1 ? ' has' : 's have'} no "when to use" of ${ownless.length === 1 ? 'its' : 'their'} own (every line is shared): ${ownless.slice(0, 20).join(', ')}${ownless.length > 20 ? ` +${ownless.length - 20}` : ''}. Write one that sets each apart from its siblings.`);
  await closeGaps(ROOT, cfg);
  console.log(`\nNEXT: each ⚠️ and 📓 is drafted into the intent layer for review (when to use it and not its sibling); the Documentation page lists them as Review (${CLI} --control-center).\n`);
  return 0;
}

// --prototype --sweep: pages built for the intent layer's own templates and pages, each in one go from the catalog, and
// scored by the page check: how much agents invent, where, and why (inventions.json, by "sweep").
async function sweepReport(ROOT, cfg, sys, { model, most = 12 } = {}) {
  if (!sys.page) { console.log('\n⏭  the system\'s components were not found in code.\n'); return 2; }
  const { sweepRequests, pagePrompt, detailPrompt, codeOf } = await import('./doc-stress.mjs');
  const requests = sweepRequests(sys.page.context, { most });
  if (!requests.length) { console.log('\n⏭  the intent layer has no template, pattern or page that says what it is for: nothing to ask for.\n'); return 0; }
  const run = await runnerFor(model);
  if (!run) { console.log('\n⏭  the claude command is not installed here: the sweep needs an agent to write the pages.\n'); return 2; }
  // Each page in the system's own framework, named as the catalog tells an agent to name one (an Angular page is a
  // .component.ts, a Lit one a .ts), never a .vue for a system with no Vue in it.
  const ext = pageFileName(Object.values(sys.page.components)).replace(/^<[Nn]ame>/, '');
  const dir = join(ROOT, cfg.prototype?.dir ?? 'prototypes', 'sweep');
  mkdirSync(dir, { recursive: true });
  const results = [];
  console.log(`\nREQUEST SWEEP  ·  ${requests.length} page${requests.length === 1 ? '' : 's'}, each written once from the catalog${model ? ` by ${model}` : ''}`);
  for (const q of requests) {
    const focus = requestFocus(sys.page.context, q.request, []);
    let code, detail = [];
    try {
      // First the cards it asks for (as an agent runs --detail), then the page.
      const ask = run(detailPrompt(q.request, catalogText(sys, { focus })));
      try { detail = (JSON.parse(/\{[\s\S]*\}/.exec(String(ask))?.[0] ?? '{}').detail ?? []).filter((n) => sys.page.components[n]).slice(0, 12); } catch { /* none asked */ }
      code = codeOf(run(pagePrompt(q.request, catalogText(sys, { focus, detail }), ext)));
    } catch (e) { console.log(`   ⏭  ${q.from}: ${e.message}`); continue; }
    if (!code) { console.log(`   ⏭  ${q.from}: no page came back`); continue; }
    const file = join(dir, `${q.id}-${slug(q.from)}${ext}`);
    writeFileSync(file, code);
    const rel = slashed(file.slice(ROOT.length + 1));
    const r = checkPage(rel, code, sys.page, { context: sys.page.context });
    const inv = recordInventions(ROOT, OUT_DIR, rel, r, { page: sys.page, context: sys.page.context, by: 'sweep' });
    const gaps = inv.items.filter((x) => x.gap).length;
    results.push({ from: q.from, request: q.request, page: rel, errors: inv.items.length, gaps, missing: r.gaps.length, used: Object.keys(r.used) });
    console.log(`   ${inv.items.length ? '❌' : '✅'} ${q.from}: ${inv.items.length} mistake${inv.items.length === 1 ? '' : 's'}${gaps ? `, ${gaps} where the documentation lacks it` : ''}${r.gaps.length ? `, ${r.gaps.length} need${r.gaps.length === 1 ? '' : 's'} the system lacks` : ''} (${rel})`);
  }
  const total = results.reduce((t, x) => t + x.errors, 0), clean = results.filter((x) => !x.errors).length;
  keepStress(ROOT, 'sweep', { model: model ?? null, pages: results.length, clean, mistakes: total, results });
  console.log(`\n${clean} of ${results.length} pages written with nothing invented; ${total} mistake${total === 1 ? '' : 's'} in all (${results.length ? (total / results.length).toFixed(1) : 0} a page).`);
  await closeGaps(ROOT, cfg);
  console.log(`NEXT: what the code says for certain is written into the intent layer, the rest drafted for review (the Documentation page, ${CLI} --control-center); sweep again to see the count fall.\n`);
  return 0;
}

// --prototype --coverage: what an agent cannot learn about each component from its documentation (doc-coverage.mjs),
// kept in OUT_DIR/prototypes/doc-coverage.json for the Documentation page; what the code says for certain is then written
// into the intent layer (closeGaps).
async function coverageReport(ROOT, sys, cfg = {}) {
  if (!sys.page) { console.log(`\n⏭  the system's components were not found in code: --coverage reads each component's own file.\n`); return 2; }
  const { docCoverage, coverageLines } = await import('./doc-coverage.mjs');
  const cov = docCoverage(sys.page, sys.page.context);
  try { mkdirSync(join(ROOT, OUT_DIR, 'prototypes'), { recursive: true }); writeFileSync(join(ROOT, OUT_DIR, 'prototypes', 'doc-coverage.json'), JSON.stringify({ $description: `What an agent cannot learn about each component from its documentation. Generated by ${CLI} --prototype --coverage.`, at: new Date().toISOString(), ...cov }, null, 2) + '\n'); } catch { /* the report still says it */ }
  console.log('\n' + coverageLines(cov).join('\n'));
  await closeGaps(ROOT, cfg);
  console.log(`\nNEXT: what the code says for certain is written into the intent layer; the rest is on the Documentation page as Missing or Review (build it with ${CLI} --control-center).\n`);
  return 0;
}

// --prototype --loop: the whole loop on one screen (prototype-loop.mjs). Every number comes from a file an earlier
// run wrote; a step with nothing yet says what to run rather than showing a zero, because a zero and "not yet" look
// the same and mean opposite things.
async function loopReport(ROOT, sys, cfg = {}) {
  const { loopState, loopLines } = await import('./prototype-loop.mjs');
  const { cardsRead } = await import('./cards-read.mjs');
  const read = (p) => { try { return JSON.parse(readFileSync(join(ROOT, OUT_DIR, 'prototypes', p), 'utf8')); } catch { return null; } };
  const { pages, authored } = productPages(ROOT, sys);
  const state = loopState({
    conventions: deriveConventions(pages, authored), pages: Object.keys(pages).length,
    inventions: read('inventions.json'), checks: (await import('./prototype-record.mjs')).readChecks(ROOT), coverage: read('doc-coverage.json'),
    cards: cardsRead(ROOT), autoFix: (typeof cfg.intentLayer === 'object' ? cfg.intentLayer.autoFix : null) === 'commit', cmd: CLI,
  });
  console.log('\n' + loopLines(state, { cmd: CLI }).join('\n'));
  const next = state.find((s) => s.next);
  console.log(`\nNEXT: ${next ? next.next : 'nothing is waiting: draw another page and run this again to see the number move.'}\n`);
  return 0;
}

// --prototype --rules: everything written for the agent, read against itself (rules-sweep.mjs) - a pair of rules that
// cannot both be followed, one rule said twice in two places, and a rule that is advice rather than something a check
// reads. Nothing is rewritten: each line is a pair for a person to settle or a sentence to place.
async function rulesReport(ROOT, sys) {
  const context = sys.page?.context ?? sys.context;
  if (!context) { console.log(`\n⏭  nothing is written for the agent yet: --rules reads the team's guidelines and the intent layer.\n`); return 2; }
  const { sweepRules, sweepLines } = await import('./rules-sweep.mjs');
  // The project's own instruction file for agents is read with the rest: a rule it gives about the system is one more
  // rule the agent carries. The engine's own section in it is left out - it is the engine's to change, not the team's.
  const { ruleTargets, START, END } = await import('./agent-rules.mjs');
  const agents = [];
  for (const f of ruleTargets(ROOT)) {
    try {
      const text = readFileSync(join(ROOT, f), 'utf8');
      const a = text.indexOf(START), b = text.indexOf(END);
      agents.push({ file: f, text: a >= 0 && b > a ? text.slice(0, a) + text.slice(b + END.length) : text });
    } catch { /* offered but never written */ }
  }
  const s = sweepRules(context, { agents });
  try { mkdirSync(join(ROOT, OUT_DIR, 'prototypes'), { recursive: true }); writeFileSync(join(ROOT, OUT_DIR, 'prototypes', 'rules-sweep.json'), JSON.stringify({ $description: `The rules the agent reads, held against each other. Generated by ${CLI} --prototype --rules.`, at: new Date().toISOString(), ...s }, null, 2) + '\n'); } catch { /* the report still says it */ }
  const lines = sweepLines(s);
  console.log('\n' + (lines.length ? lines.join('\n') : 'nothing is written for the agent yet.'));
  const n = s.contradictions.length + s.twice.length;
  console.log(`\nNEXT: ${n ? 'settle each pair where it is written (the engine never rewrites a team\'s own words); the Documentation page lists them beside each component.' : 'nothing to settle.'}\n`);
  return 0;
}

// A lint rule about how the lines are laid out, which its own run sorts out: never a fault of the page, fixable at once or not.
const LAYOUT_RULE = /(?:indent|newline|spacing|max-attributes-per-line|padding|linebreak|max-len|comma-dangle|semi|quotes|brace-style)[\w-]*$/;

// The project's own lint on one file, as the project runs it but never fixing anything: ESLint, and Stylelint for a file
// with styles. → [{ level, line, message, tool }]
export function projectLint(ROOT, abs) {
  const out = [];
  const eslint = projectBin(ROOT, 'eslint');
  if (eslint) {
    const r = runBin(eslint, ['--format', 'json', '--no-warn-ignored', abs], spawnSync, { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
    // A finding the lint fixes itself (indentation, quotes, semicolons) is the project's formatting, not a mistake: counted
    // apart, for the project's own lint run (npm run lint) to fix.
    try { for (const f of JSON.parse(r.stdout || '[]')) for (const m of f.messages ?? []) out.push({ level: m.fix || LAYOUT_RULE.test(m.ruleId ?? '') ? 'format' : m.severity === 2 ? 'error' : 'warning', line: m.line ?? 1, message: `${m.message}${m.ruleId ? ` (${m.ruleId})` : ''}`, tool: 'eslint' }); } catch { /* no JSON: the lint did not run */ }
  }
  const stylelint = /\.(vue|svelte|css|scss|less|html?)$/i.test(abs) ? projectBin(ROOT, 'stylelint') : null;
  if (stylelint) {
    const r = runBin(stylelint, ['--formatter', 'json', abs], spawnSync, { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
    try { for (const f of JSON.parse(r.stdout || r.stderr || '[]')) for (const w of f.warnings ?? []) out.push({ level: /^@stylistic\/|indentation|whitespace|newline|empty-line|quotes|semicolon/i.test(w.rule ?? '') ? 'format' : w.severity === 'error' ? 'error' : 'warning', line: w.line ?? 1, message: w.text, tool: 'stylelint' }); } catch { /* the lint did not run */ }
  }
  return out;
}

// --prototype <page>: a page in the system's own code (Vue, Svelte, JSX, HTML), held to the system (page-check.mjs), to
// what every edit is held to (edit-check.mjs), and to the project's lint. Nothing is changed: each ❌ is the agent's to fix.
// args: the command line, for the flags this reads (--comment, --close, --handoff). Passed in rather than reached
// for: reaching for one that was not in scope crashed every check of a page in code, on every project, for a week.
// --pin: write down, in the prototypes' own repository, the system and the intent layer they are built on and the commit
// the work starts from, so every later check can be held to them. The system's version is the one in front of the
// engine (its tag, else its commit), or the one named with --system. Kept when it is already there, unless --system
// says otherwise: a pin moves only when someone moves it.
async function pinReport(ROOT, cfg, args) {
  const dir = resolve(ROOT, cfg.prototype?.dir ?? 'prototypes');
  const repo = repoOf(dir);
  if (!repo) { console.log(`\n❌ ${slashed(relative(ROOT, dir)) || '.'} is in no git repository: a pin is a file committed with the prototypes, so they need one.\n`); return 2; }
  const i = args.indexOf('--system'), system = i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null;
  const before = readPin(repo);
  // The release the products building with the system use (their lockfile, package.json or ds-config.json products).
  const { productReleases, pinAdvice, newerReleases, trackLines } = await import('./release-track.mjs');
  const products = productReleases(ROOT, cfg);
  const advice = pinAdvice(products, before?.system?.ref ?? null);
  if (!before && !system && advice.several.length) {
    console.log(`\n❓ The products use different releases of the system (${products.filter((p) => p.tag).map((p) => `${p.name} ${p.tag}`).join(' · ')}): name the one this prototype is for, --prototype --pin --system <tag>.\n`);
    return 2;
  }
  if (before && !system) {
    for (const t of trackLines({ pinned: before.system?.ref, disagree: advice.disagree, newer: newerReleases(ROOT, before.system?.ref) })) console.log(`\n⚠️  ${t}`);
    console.log(`\n📌 ${slashed(relative(ROOT, join(repo, PIN_FILE))) || PIN_FILE} already pins the system at ${before.system?.ref ?? 'nothing'}${before.intentLayer ? `, the intent layer at ${String(before.intentLayer.commit ?? before.intentLayer.ref).slice(0, 8)}` : ''}${before.from ? `, from ${String(before.from).slice(0, 8)}` : ''}. To move the system: --pin --system <tag>.\n`);
    return 0;
  }
  const offered = !system && !before ? advice.offer : null;
  if (offered) console.log(`\n📦 ${products.filter((p) => p.tag === offered).map((p) => `${p.name} uses ${p.uses} (${p.from})`).join(' · ')}: the prototype is pinned to ${offered}, the release the team building it uses.`);
  const pin = pinNow({ ROOT, cfg, protoRepo: repo, system: system ?? offered, before });
  if (!pin.system) { console.log(`\n❌ ${system ?? 'HEAD'} is not a version of the system's repository.\n`); return 2; }
  const file = writePin(repo, pin);
  console.log(`\n📌 Pinned in ${slashed(relative(ROOT, file)) || PIN_FILE}: the system at ${pin.system.ref}${pin.intentLayer ? `, the intent layer at ${String(pin.intentLayer.commit ?? pin.intentLayer.ref).slice(0, 8)}` : ', no intent layer the engine can pin'}${pin.from ? `, the work from ${pin.from.slice(0, 8)}` : ''}.`);
  console.log('NEXT: commit it with the prototypes. Every check after this is held to it, and one at a tag stands as evidence only when the system in front of it is the one pinned.\n');
  return 0;
}

// What the work on a prototype should know of the system's releases before it starts: a release newer than the
// pinned one, with the prototypes it would break, and a product that builds with another release than the pin.
async function releaseNotice(ROOT, cfg) {
  const repo = repoOf(resolve(ROOT, cfg.prototype?.dir ?? 'prototypes'));
  const pin = repo ? readPin(repo) : null;
  const pinned = pin?.system?.ref;
  if (!pinned) return [];
  const { productReleases, pinAdvice, newerReleases } = await import('./release-track.mjs');
  const newer = newerReleases(ROOT, pinned), disagree = pinAdvice(productReleases(ROOT, cfg), pinned).disagree;
  const out = [];
  if (newer.length) {
    const latest = newer.at(-1);
    let breaks = null;
    try { const r = await (await import('./release-impact.mjs')).releaseImpact({ ROOT, cfg, release: latest }); if (!r.error) breaks = { n: r.pages.filter((x) => x.breaks.length).length, of: r.pages.length }; } catch { /* said without the count */ }
    out.push(`⚠️  A newer release of the system is out: ${latest}, and the prototypes are pinned to ${pinned}.${breaks ? ` It would break ${breaks.n} of ${breaks.of} prototype${breaks.of === 1 ? '' : 's'}.` : ''} Decide before building on ${pinned}: ${CLI} --prototype --against ${latest} says what it breaks, ${CLI} --prototype --pin --system ${latest} moves to it.`);
  }
  for (const p of disagree) out.push(`⚠️  ${p.name} builds with ${p.tag} (${p.from}), and the prototypes are pinned to ${pinned}.`);
  return out;
}

// --against <release>: every prototype held to another release of the system, before anyone moves to it.
async function againstReport(ROOT, cfg, args) {
  const i = args.indexOf('--against'), release = i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null;
  if (!release) { console.log('\nName the release: --prototype --against <tag>.\n'); return 2; }
  const { releaseImpact, releaseLines } = await import('./release-impact.mjs');
  const r = await releaseImpact({ ROOT, cfg, release });
  console.log('');
  for (const l of releaseLines(r)) console.log(l);
  if (r.error) { console.log(''); return 2; }
  const broken = r.pages.filter((p) => p.breaks.length).length;
  console.log(broken ? `\nNEXT: fix each ❌ in its prototype before moving to ${release}, or keep the pin where it is until the system's team says what replaces it.\n` : `\n✅ Moving to ${release} breaks none of the prototypes: pin it with --prototype --pin --system ${release}.\n`);
  return broken ? 1 : 0;
}

// --copies: each copy of the system a product holds (ds-config.json → copies), held to the release it was copied from.
async function copiesReport(ROOT, cfg) {
  const copies = Array.isArray(cfg.copies) ? cfg.copies.filter((c) => c && c.dir) : [];
  if (!copies.length) { console.log('\nNo copy of the system is set (ds-config.json → copies: [{ "dir": "<the copy>", "from": "<the folder it copies>" }]).\n'); return 0; }
  let bad = 0;
  console.log('');
  for (const c of copies) {
    const r = copyCheck(ROOT, c);
    for (const l of copyLines(r)) console.log(l);
    if (r.error) bad++; else bad += (r.counts.older ?? 0) + (r.counts['in a later release'] ?? 0) + (r.counts['missing from the copy'] ?? 0) + r.changes.length;
  }
  console.log(bad ? '\nNEXT: bring each copy up to its release, and send each change made inside a copy to the system as a request: it is the system\'s to take or refuse.\n' : '\n✅ Every copy is the release it was copied from.\n');
  return bad ? 1 : 0;
}

async function pageReport(ROOT, cfg, input, sys, args = []) {
  const abs = resolve(ROOT, input);
  const JSON_MODE = process.argv.includes('--json');
  // --at <ref>: the page as that ref of its own repository has it, not as the folder has it today.
  const atIndex = args.indexOf('--at'), atRef = atIndex >= 0 && args[atIndex + 1] && !args[atIndex + 1].startsWith('--') ? args[atIndex + 1] : null;
  const pageRepo = atRef ? repoOf(dirname(abs)) : null;
  const atText = atRef && pageRepo ? fileAt(pageRepo, atRef, slashed(relative(pageRepo, abs))) : null;
  if (atRef && atText == null) { console.log(`\n❌ ${input} is not in ${atRef}${pageRepo ? '' : ': the page is in no git repository'}.\n`); return 2; }
  if (!atRef && !existsSync(abs)) { console.log(`\n❌ ${input} does not exist.\n`); return 2; }
  if (!sys.page) { console.log(`\n⏭  ${input}: the system's components were not found in code, so a page cannot be checked against them. Write the prototype as prototypes/<name>.json instead.\n`); return 2; }
  const text = atText ?? readFileSync(abs, 'utf8');
  const name = basename(input).replace(/\.[^.]+$/, '');
  const protoRel = slashed(relative(ROOT, dirname(abs)));   // its folder: a product's, or the prototypes folder itself

  // --comment / --close: what a person said about this page, kept with it. Done before the check, so saying something
  // and reading the page are one step: a person who has just looked at it is the person with something to say.
  const { addComment, closeComment, readComments, commentLines } = await import('./comments.mjs');
  const at = (flag) => { const i = args.indexOf(flag); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null; };
  if (at('--comment')) {
    try {
      const c = addComment(ROOT, name, at('--comment'), { by: decidedBy(ROOT, args), on: { component: at('--on'), line: at('--line') }, dir: protoRel });
      console.log(`\n💬 ${c.id} on ${name}: "${c.says}"${c.on?.component ? ` (${c.on.component})` : ''}. It is shown to whoever works on this page next.\n`);
    } catch (e) { console.log(`\n❌ ${e.message}\n`); return 2; }
    return 0;
  }
  if (at('--close')) {
    try {
      const c = closeComment(ROOT, name, at('--close'), { answer: at('--answer'), by: decidedBy(ROOT, args), dir: protoRel });
      if (!c) { console.log(`\n❌ ${name} has no comment ${at('--close')}.\n`); return 2; }
      console.log(`\n✅ ${c.id} closed: ${c.done.answer}\n`);
    } catch (e) { console.log(`\n❌ ${e.message}\n`); return 2; }
    return 0;
  }
  const r = checkPage(input, text, sys.page, { context: sys.page.context });
  const inv = recordInventions(ROOT, OUT_DIR, input, r, { page: sys.page, context: sys.page.context, by: 'command' });
  const { editCheck, editCheckRun } = await import('./edit-check.mjs');
  const editEvent = { tool_name: 'Write', tool_input: { file_path: abs, content: text } }, editOpts = { root: ROOT, cfg: { ...cfg, hooks: true, editCheck: true }, headOf: () => null };
  const editRun = editCheckRun(editEvent, editOpts);
  const edit = editCheck(editEvent, { ...editOpts, run: editRun });
  // A gap is the system's to answer, kept as a request: it is said, and it never makes the page not ready.
  const editErrors = (editRun?.found ?? []).some((f) => f.ds !== 'gap');
  const lint = projectLint(ROOT, abs);
  // Read before the verdict so a state the page owes can be said with it. The drawing is never gated on one: the
  // page somebody still has to finish is exactly the one worth looking at.
  const { habitReview, owedStates, fromPageTree, habitLines, stateLines } = await import('./page-quality.mjs');
  const shape = fromPageTree(r.tree ?? { children: [] }, r.markup ?? '', { script: r.script ?? '', syntax: r.syntax });
  // The team's rules on how two components sit together are in the edit check too: what it said is not said again.
  const sits = { ...(await import('./side-by-side.mjs')).heldPlacements(ROOT, cfg, { catalog: sys.catalog }), said: (m) => String(edit ?? '').includes(m) };
  const review = habitReview(shape, { templates: sys.page.context?.templates ?? [], markup: r.markup ?? '', script: r.script ?? '', ...sits });
  const owed = notShownBeside(abs, owedStates(shape, { markup: r.markup ?? '', script: r.script ?? '', components: Object.keys(sys.page.components), templates: sys.page.context?.templates ?? [] }));
  // Where it was read, what the work added, its demonstration code and the copy of the system it holds.
  const facts = handoffFacts({ ROOT, cfg, file: input, at: atRef });
  const errors = r.findings.filter((f) => f.level === 'error').length + (edit && editErrors ? 1 : 0) + lint.filter((l) => l.level === 'error').length + handoffFactsErrors(facts);
  // The gaps go on the design team's list beside every other prototype's.
  const outDir = join(ROOT, OUT_DIR, 'prototypes');
  const gapsFile = join(outDir, 'gaps.json');
  let store = { byPrototype: {} };
  try { store = JSON.parse(readFileSync(gapsFile, 'utf8')); } catch { /* first prototype */ }
  // The style values the last drawing missed stay on the list until the page is drawn again: only a drawing can tell.
  const missed = (store.byPrototype[name] ?? []).filter((g) => g.values?.length);
  const keepGaps = (values) => {
    try { store = JSON.parse(readFileSync(gapsFile, 'utf8')); store.byPrototype ??= {}; } catch { /* the first */ }   // read again: another page may have been checked meanwhile
    store.byPrototype[name] = [...r.gaps.map((g) => ({ need: g.need, kind: g.kind ?? 'component', closest: null, used: null, prototype: name, ...(g.searched ? { searched: g.searched } : {}), ...(g.why ? { why: g.why } : {}) })), ...values];
    try { mkdirSync(outDir, { recursive: true }); writeFileSync(gapsFile, JSON.stringify(gapsFileBody(store.byPrototype, 'checked'), null, 2) + '\n'); } catch { /* the reply still lists them */ }
  };
  keepGaps(missed);
  if (JSON_MODE) {
    const { habitReview, owedStates, fromPageTree } = await import('./page-quality.mjs');
    const shape = fromPageTree(r.tree ?? { children: [] }, r.markup ?? '', { script: r.script ?? '', syntax: r.syntax });
    const quality = { ...habitReview(shape, { templates: sys.page.context?.templates ?? [], markup: r.markup ?? '', script: r.script ?? '', ...sits }), owed: notShownBeside(abs, owedStates(shape, { markup: r.markup ?? '', script: r.script ?? '', components: Object.keys(sys.page.components), templates: sys.page.context?.templates ?? [] })) };
    process.stdout.write(JSON.stringify({ ok: !errors, page: input, syntax: r.syntax, findings: r.findings, edit: edit ?? null, lint, gaps: r.gaps, used: r.used, quality, checkedAt: facts.fixed, dependencies: facts.dependencies, demo: facts.demo, copies: facts.copies }, null, 2) + '\n'); return errors ? 1 : 0;
  }
  const usedList = Object.keys(r.used);
  console.log(`\nPAGE CHECK  ·  ${input}  ·  ${r.syntax}  ·  ${usedList.length} system component${usedList.length === 1 ? '' : 's'}${usedList.length ? ` (${usedList.join(', ')})` : ''}`);
  for (const f of r.findings) console.log(`   ${f.level === 'error' ? '❌' : '⚠️ '} line ${f.line}: ${f.message}`);
  // What people said, before what the check found: a person's words outrank a rule, and whoever reads this is
  // about to change the page.
  const said = commentLines(readComments(ROOT, name, { dir: protoRel }));
  if (said.length) { console.log(`\n💬 ${said[0]}`); for (const l of said.slice(1)) console.log(`   ${l}`); }
  if (edit) console.log(`\nWhat every edit is held to:\n${edit.split('\n').map((l) => `   ${l}`).join('\n')}`);
  for (const l of handoffFactsLines(facts)) console.log(l);
  const format = lint.filter((l) => l.level === 'format'), told = lint.filter((l) => l.level !== 'format');
  if (told.length || format.length) console.log('\nThe project\'s lint (nothing fixed):');
  for (const l of told) console.log(`   ${l.level === 'error' ? '❌' : '⚠️ '} line ${l.line}: ${l.message} [${l.tool}]`);
  if (format.length) console.log(`   ✏️  ${format.length} formatting finding${format.length === 1 ? '' : 's'} its lint fixes itself (${[...new Set(format.map((l) => l.message.replace(/^.*\(([^)]+)\)$/, '$1')))].slice(0, 4).join(', ')}): the project's own lint run fixes them`);
  // Why each mistake happened: what the documentation lacked (written into the intent layer where the code is sure,
  // listed on the Documentation page where it is not), or what was written and not followed.
  const lacking = new Map();
  for (const it of inv.items.filter((x) => x.gap)) { const k = `${it.component}\u0000${it.need}`; lacking.set(k, { ...it, n: (lacking.get(k)?.n ?? 0) + 1 }); }
  const followed = inv.items.filter((x) => !x.gap && x.component).length;
  if (inv.items.length) {
    console.log(`\nWhy (${inv.items.length} mistake${inv.items.length === 1 ? '' : 's'}: ${lacking.size ? `${[...lacking.values()].reduce((t, x) => t + x.n, 0)} where the documentation lacks what the agent needed` : 'none where the documentation lacks it'}${followed ? `, ${followed} where it is written and was not followed` : ''}):`);
    for (const x of lacking.values()) console.log(`   📓 ${x.component}: ${x.why} (${x.n})${x.need === 'example' ? ' → the intent layer gets one from the code\'s own use (--intent-changes; written as final, it is the code)' : x.need === 'fields' ? ' → its code comment needs the fields; listed on the Documentation page' : ' → listed on the Documentation page as Missing'}`);
  }
  // As a page: the habits agents fall into, and the states it owes (page-quality.mjs), read the same for every framework.
  console.log(`\n🎨 AS A PAGE  ${review.score}/10${review.findings.length ? '' : ': one main action, nothing destructive in front, headings in order, labels that stay, one alert at most'}`);
  for (const l of habitLines(review)) console.log(`   ${l}`);
  const { outsideLines } = await import('./only-the-system.mjs'), others = r.outside ?? [], loose = others.filter((x) => !x.given).length;
  console.log(`\n🧩 ONLY THE SYSTEM  ${loose && !sys.page?.layout ? `${loose} element${loose === 1 ? '' : 's'} of the page's own` : 'nothing drawn, styled or added by a script is the page\'s own'}`);
  for (const l of outsideLines(others, { layout: !!sys.page?.layout })) console.log(`   ${l}`);
  if (owed.length) { console.log(`\n🧪 STATES IT OWES  ${owed.length}`); for (const l of stateLines(owed)) console.log(`   ${l}`); }
  if (r.gaps.length) { console.log('\nGaps (the design team decides each; never build one):'); for (const g of r.gaps) console.log(`   • ${g.need}${g.searched ? `: looked at ${g.searched}` : ''}${g.why ? `; ${g.why}` : ''}`); }
  // Drawn as a person meets it: every screen width, its words as written and 40% longer (page-render.mjs). Only a page
  // the checks above pass is drawn; one that cannot be says why.
  const drawn = errors || process.argv.includes('--no-browser') ? null : await (await import('./page-render.mjs')).stressPage(ROOT, cfg, input, { fromScreen: !!sys.fromScreen, breakpoints: sys.codeWidths ?? sys.context?.breakpoints ?? [], components: Object.fromEntries(Object.values(sys.page?.components ?? {}).map((c) => [c.name, c])), used: Object.keys(r.used ?? {}) });
  const { sameAsBase, sameStateFindings } = await import('./prototype-visual.mjs');
  const same = drawn?.visual ? sameAsBase(abs, drawn.pictures) : null;
  drawn?.visual?.push(...sameStateFindings(same));
  // Why the browser-measured sections below did not run, when they did not. A section printed only `if (result)` is
  // absent both when it found nothing and when it never ran, and the first reading is the reassuring one.
  const browserOff = browserWhy({ asked: !process.argv.includes('--no-browser'), errors, seen: drawn });
  if (drawn?.lines) { console.log(`\n📱 EVERY SIZE  ${drawn.widths.join(', ')} · the words as written and 40% longer${drawn.lines.length ? `: ${drawn.lines.length}` : ': nothing runs past the screen, is cut or wraps in a control'}`); for (const l of drawn.lines) console.log(`   ${l}`); }
  // And the page itself, where a person can open it. A prototype measured and thrown away is a report about a thing
  // nobody can see: a designer hands over the thing, not the report.
  for (const l of notRunLines([{ label: '📱 EVERY SIZE', ran: !!drawn?.lines, why: browserOff }])) console.log(`\n${l}`);
  for (const l of drawn?.sameLines ?? []) console.log(`   ${l}`);
  for (const l of drawn?.lostLines ?? []) console.log(`\n🕳  THE SYSTEM'S OWN VALUES\n   ⚠️  ${l}`);
  if (drawn?.lost) {
    const { lostGaps } = await import('./lost-values.mjs');
    const sources = !drawn.lost.length ? [] : Object.values(sys.page.components).map((c) => { try { return { name: c.name, file: c.file, text: readFileSync(resolve(sys.page.ROOT ?? ROOT, c.file), 'utf8') }; } catch { return null; } }).filter(Boolean);
    const asked = lostGaps(drawn.lost, sources, Object.keys(r.used ?? {}));
    keepGaps(asked.map((g) => ({ ...g, closest: null, prototype: name })));
    if (asked.length) console.log(`   ${asked.length === 1 ? 'Kept as a request' : `Kept as ${asked.length} requests, one a component`} for the system's team, on the control center's Requests page.`);
  }
  if (drawn?.faults) { const fl = drawn.faults.lines; console.log(`\n🧱 AS DRAWN  light and dark, at each width, scrolled for real${fl.length ? `: ${fl.length}` : ': no cut shadow or ring, spilled corner, text over text, stand-in font, scroll trap or hidden end'}`); for (const l of fl) console.log(`   ${l}`); }
  // Thrown and caught by nothing: the page is drawn, and what threw is missing from it or shows none of its data.
  const thrown = drawn?.thrown ?? [];
  if (thrown.length) { console.log(`\n💥 IT THREW  ${thrown.length} as the page drew`); for (const t of thrown) console.log(`   ❌ ${t.component ? `${t.component}: ` : 'the page: '}${t.said}${t.component ? ` (see what it takes: ${CLI} --prototype --catalog --detail ${t.component})` : ''}`); }
  if (drawn?.visual) { console.log(`\n🎨 DESIGN REVIEW${drawn.visual.length ? `  ${drawn.visual.length}` : '  titled, room at its edges and between its fields, every column in sight, lines that read'}`); for (const f of drawn.visual) console.log(`   ⚠️  ${f.message}`); }
  if (drawn?.lines && !drawn.visual) for (const l of notRunLines([{ label: '🎨 DESIGN REVIEW', ran: false, why: 'the drawn page could not be measured' }])) console.log(`\n${l}`);
  if (drawn?.pictures?.length) console.log(`   the page, as a person sees it: ${drawn.pictures.map((p) => underRoot(ROOT, p)).join(', ')}`);
  // --preview: the same page, left open for a person. The route wrote it and checked it and left nowhere to look at
  // it, so the one run this came from built a viewer by hand - and reviewing the page in it is where most of what the
  // check missed was found. Only when asked: a server nobody wants is a server nobody closes.
  if (process.argv.includes('--preview')) {
    const { previewPage, previewLines } = await import('./page-preview.mjs');
    const shown = await previewPage(ROOT, cfg, input, { gaps: r.gaps });
    if (shown.why) console.log(`\n   ⏭  no preview: ${shown.why}`);
    else {
      for (const l of previewLines(shown)) console.log(`\n${l}`.replace(/^\n {3}/, '   '));
      await new Promise((keepOpen) => { process.on('SIGINT', () => { shown.close(); keepOpen(); }); });
    }
  }
  // And used, not only drawn: a page that looks right and does nothing when clicked is what a reviewer otherwise
  // finds by hand. The same section a composition has had all along.
  const pageWorks = interactionLines(drawn?.interactions ?? []);
  const pageTried = (drawn?.interactions ?? []).length;
  if (pageTried) { console.log(`\n🖱  HOW IT WORKS  ${pageTried} tried in the browser${pageWorks.length ? '' : ', all as in a product'}`); for (const l of pageWorks) console.log(`   ${l}`); }
  else for (const l of notRunLines([{ label: '🖱  HOW IT WORKS', ran: false, why: browserOff ?? (drawn ? unclicked(drawn.interactions) : null) }])) console.log(`\n${l}`);
  // --handoff: the page a developer gets instead of the prototype file. Written whatever the check said, because
  // a page that is not ready is exactly the one someone else needs the facts about; the package says so itself.
  if (args.includes('--handoff')) {
    const { handoffPackage, handoffLines } = await import('./handoff.mjs');
    const { keepHandoff, recordHandoff } = await import('./handoff-versions.mjs');
    const { ensureNotes, readNotes } = await import('./handoff-notes.mjs');
    // Beside the prototypes, wherever the team keeps them (prototype.dir), not in the system's own folder.
    const protoDir = dirname(abs);   // beside the prototype, in its product's folder when it has one
    // What only people can say, in the notes beside the prototype: written once for them when there are none, and read
    // as the tag holds them when the handoff is given at one, so a version says what was true when it was given.
    const notesAt = ensureNotes(protoDir, name, { write: !atRef });
    const notesFile = slashed(relative(ROOT, notesAt.file));
    const notesText = atRef ? (pageRepo ? fileAt(pageRepo, atRef, slashed(relative(pageRepo, notesAt.file))) : null) ?? '' : notesAt.text;
    if (notesAt.created) console.log(`\n📝 ${notesFile} is the people's part of the handoff: how it behaves where the prototype does not show it, who owns each rule, the data to try it with, what to watch for, what is still open. Written once, now yours.`);
    // What the product this page is for has installed, held to what the page uses (prototype-needs.mjs).
    const { prototypeNeeds, needsSummary } = await import('./prototype-needs.mjs');
    let needs = null; try { needs = await prototypeNeeds({ ROOT, cfg, file: input, result: r, page: sys.page, text }); } catch (e) { console.log(`\n⚠️  What the product can install was not read: ${e.message}`); }
    let pkg = handoffPackage({ name, file: input, syntax: r.syntax, used: r.used, gaps: r.gaps, findings: r.findings, page: sys.page, request: requestOf(ROOT, args), facts, notes: readNotes(notesText), notesFile, needs });
    if (needs) console.log(`\n🚚 ${needsSummary(needs)}`);
    // A handoff at a tag is a version of its own, kept, and says what changed since the one before it.
    pkg = keepHandoff(protoDir, pkg);
    const out = join(protoDir, `${name}.handoff.md`);
    const handoffText = handoffLines(pkg);
    // The version given at a tag, as the page it was: written once, never again.
    const record = recordHandoff(protoDir, pkg, handoffText);
    if (record) console.log(record.kept ? `\n📌 ${pkg.version} was given before: its page stays as it was (${slashed(relative(ROOT, record.file))}).` : `\n📌 ${pkg.version} recorded as given: ${slashed(relative(ROOT, record.file))}, never rewritten.`);
    if (pkg.version && pkg.notes?.empty.length) console.log(`   given with ${pkg.notes.empty.length} part${pkg.notes.empty.length === 1 ? '' : 's'} of ${notesFile} empty.`);
    try { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, handoffText.join('\n') + '\n'); console.log(`\n📦 Handoff written to ${slashed(relative(ROOT, out))}: what it is made of, what the system lacks for it, and what is still open.`); }
    catch (e) { console.log(`\n⚠️  The handoff was not written: ${e.message}`); }
  }
  if (errors) {
    console.log(`\n❌ Not ready: ${errors} error${errors === 1 ? '' : 's'}.`);
    console.log(`NEXT: fix each ❌ line in ${pagesToFix(input, [...r.findings, ...(errors > r.findings.filter((f) => f.level === 'error').length ? [{ level: 'error', message: '' }] : [])])} (only the system's components, each given only what its card in ${CLI} --prototype --catalog --detail <name> lists; a need nothing fits is a data-missing box), then run ${CLI} --prototype ${input} again.\n`);
    return 1;
  }
  // A page that threw as it drew is not ready, whatever its code says: nobody could open it.
  if (drawn?.threw) {
    console.log(`\n❌ Not ready: ${drawn.why}.`);
    console.log(`NEXT: fix what stops ${input} from drawing, then run ${CLI} --prototype ${input} again.\n`);
    return 1;
  }
  if (thrown.length) {
    console.log(`\n❌ Not ready: ${thrown.length} error${thrown.length === 1 ? '' : 's'} thrown as the page drew, so a part of it is missing or empty.`);
    console.log(`NEXT: fix each ❌ line under 💥 in ${input} (most often data that is not in the shape the component reads), then run ${CLI} --prototype ${input} again.\n`);
    return 1;
  }
  // Ready is said once, of a page nothing is left to do on. Said above a list of faults a person would see, it was the
  // word that was read: the page was handed over with the faults on it.
  const stuck = pageWorks.filter((l) => reviewProblems({ interactions: [l] })[0]?.proposed.grade === 'Blocker');
  // Nor is one whose own code keeps it from ever working: a button nothing turns on, a file nobody takes.
  const never = (review?.findings ?? []).filter((f) => /^(?:off|deaf)$/.test(f.kind));
  const unfinished = [...never, ...(drawn?.visual ?? []), ...(drawn?.findings ?? []).filter((f) => !systemTarget(f)), ...stuck].length;
  console.log(`\n${owed.length || unfinished ? '✓ Made of the system' : '✅ Ready'}: only the system's components, written as their code writes them, given only what they take, where the documentation puts them${told.length ? '' : format.length ? ', and the project\'s lint finds only spacing and quotes it fixes itself' : ', and the project\'s lint is clean'}.${r.gaps.length ? ` ${r.gaps.length} gap${r.gaps.length === 1 ? '' : 's'} for the design team.` : ''}`);
  // And kept beside the page, where the handoff and the comments are, so the team's store carries it: what this
  // check found, for whoever opens the prototype later without running anything.
  try {
    const { checkRecord, writeCheck, checkLine } = await import('./prototype-record.mjs');
    // What was invented writing this page, kept where the catalog reads it back (invented.mjs). It was noted only
    // when a generated UI was checked (--check-ui), so prototyping - which is where most of it happens - taught the
    // catalog nothing, and the loop had no idea any page had ever been checked.
    (await import('./invented.mjs')).noteInvented(ROOT, (inv.items ?? []).map((i) => ({ message: i.message })));
    const fp = facts.fixed;
    const checkedAt = fp ? { system: fp.system?.pinned ?? fp.system?.here ?? null, systemCommit: fp.system?.hereCommit ?? null, intentLayer: fp.intentLayer?.here ?? null, commit: fp.prototype?.commit ?? null, tag: fp.prototype?.tag ?? null, evidence: fp.evidence } : null;
    const { widthResults } = await import('./prototype-record.mjs');
    // The copy held to the content guidance the team wrote in its intent layer (content-guidance.mjs).
    let copy = { findings: [], lines: [] };
    try { const cg = await import('./content-guidance.mjs'); const { readIntentLayer } = await import('./intent-layer.mjs'); copy = cg.copyCheck(readIntentLayer(ROOT, cfg), cg.textsOfMarkup(text)); } catch { /* no intent layer: nothing to hold it to */ }
    if (copy.lines.length) console.log('\n' + copy.lines.join('\n'));
    const graded = gradedProblems(ROOT, name, { fit: (drawn?.findings ?? []).filter((f) => !systemTarget(f)), owed, interactions: pageWorks });
    const gl = gradeLines(graded, { prototype: input, cmd: CLI });
    if (gl.length) console.log(`\n${gl.join('\n')}`);
    const rec = checkRecord({ name, file: input, used: r.used ?? {}, items: [...(inv.items ?? []), ...copy.findings.map((f) => ({ component: f.component ?? null, kind: 'copy', message: f.message }))], gaps: r.gaps ?? [], owed, ok: errors === 0 && !owed.length && !copy.findings.length && !drawn?.threw, checkedAt, ...askOf(ROOT, args), widths: widthResults(drawn), problems: graded });
    const at = writeCheck(ROOT, dirname(input), rec);
    if (at) { const pr = await import('./prototype-record.mjs'); console.log(`\n${checkLine(rec, slashed(relative(ROOT, at)))}`); if (rec.widths) console.log(pr.widthLine(rec.widths)); if (!owed.length && !unfinished) for (const l of pr.storeLines(ROOT, CLI)) console.log(l); }
  } catch { /* the report above said it all the same */ }

  // A state the page owes comes back as unfinished, with the state named. The page is drawn either way.
  if (owed.length) {
    console.log(`\n❌ Not ready: ${owed.length} state${owed.length === 1 ? '' : 's'} the page owes.`);
    console.log(`NEXT: add ${owed.length === 1 ? 'it' : 'each one'} to ${input} with the system's own components${warnedIn(review, drawn).where.length ? `, fix each ⚠️ line under ${warnedIn(review, drawn).where.join(' and ')}` : ''}, or say why the page needs none (data-no-${owed[0].kind}="<why>"), then run ${CLI} --prototype ${input} again.\n`);
    return 1;
  }
  // What the system draws small is its own to change: said above, never asked of the page.
  const warned = fixWarned(review, drawn?.lines ? { ...drawn, lines: (drawn.findings ?? []).filter((f) => !systemTarget(f)) } : drawn, { input });
  if (unfinished) {
    console.log(`\n🟠 Not finished: ${unfinished} thing${unfinished === 1 ? '' : 's'} a person would see on it.`);
    for (const f of [...never, ...(drawn?.visual ?? [])]) console.log(`   • ${f.message}`);
    for (const l of (drawn?.findings ?? []).length ? fitLines(drawn?.findings.filter((f) => !systemTarget(f))) : []) console.log(`   • ${l.replace(/^\s*⚠️\s*/, '')}`);
    for (const l of stuck) console.log(`   • ${l.replace(/^\s*⚠️\s*/, '')}`);
    const example = (drawn?.visual ?? []).some((f) => /^(?:edge|stretched|aslant)$/.test(f.kind)) ? columnExample(sys.page?.layout, r.syntax, { form: (drawn?.visual ?? []).some((f) => f.kind === 'stretched') }) : '';
    const names = (drawn?.visual ?? []).some((f) => /^(?:flat|shout)$/.test(f.kind)) ? namesExample(sys.page?.layout, r.syntax) : '';
    if (names) console.log(`   A name and what explains it, in this system's text styles: ${names}`);
    if (example) console.log(`   A column in the middle with room around it, in this system's values: ${example}`);
  }
  if (unfinished) console.log(`NEXT: fix each line above in ${input} with the system's own components and values (or tell the person which one stays, and why), then run ${CLI} --prototype ${input} again until it says Ready.\n`);
  else if (warned) console.log(`${lookLines(drawn?.pictures ?? [], (p) => underRoot(ROOT, p)).join('\n')}NEXT: ${warned}; then tell the person where the page is${r.gaps.length ? ', every gap above as written' : ''}.\n`);
  else console.log(`${lookLines(drawn?.pictures ?? [], (p) => underRoot(ROOT, p)).join('\n')}NEXT: tell the person where the page is (${input})${r.gaps.length ? `, every gap above as written${sys.fromScreen ? ', and offer to send them to Figma as the design team\'s to do list (--recipe figma-edits), written only after they say yes' : ': each is a request to the system\'s team, and nothing is made up in its place'}` : ''}.\n`);
  return 0;
}

// A page every check passes can still be one nobody would hand over: what a check cannot measure is asked of whoever
// can see it, with the pictures to open, before the person is told it is done.
export function lookLines(pictures, at = (p) => p) {
  const clean = pictures.filter((p) => !/-gaps@/.test(p)); if (!clean.length) return [];
  return [`NEXT: before telling anyone, open ${at(clean[clean.length - 1])} and ${at(clean[0])} and look as the client who asked for it would. For each "no", change the page and check it again:`,
    '      does what matters most come first and largest? are related things grouped under a heading, and is the space between groups larger than inside them?',
    '      do things in one column share its width, and does the page use the screen it is on? is there one heavy button, and are the others quieter?',
    '      is the content believable and complete (names, dates, amounts, limits), with nothing said twice and no filler?',
    '      press everything on it: does each action end in something (working, then done; a wrong or oversized input refused; what opened closed again, with the page as it was before)?',
    '      do the states hold together: the empty one says what was looked for, the loading one is the same page in shapes, a complete part no longer asks?',
    '      on the phone, is it still easy to do what the page is for, with nothing important cut, hidden or squeezed?', ''];
}

// Which of the two ⚠️ sections actually found something, and whether a score is the thing to chase.
// 🎨 AS A PAGE is scored out of 10; 📱 EVERY SIZE is not, it is a list of what was cut. The advice used to name
// both and ask for a 10 whatever it found, so a page that already scored 10 and had only a word cut on a phone
// was sent to fix 🎨, which held nothing, and to run it again until it reached a score it was already at.
export function warnedIn(review, drawn) {
  return { where: [review?.findings?.length || drawn?.visual?.length ? '🎨' : null, drawn?.lines?.length ? '📱' : null].filter(Boolean),
    scored: Boolean(review?.findings?.length) };
}

// A state shown by a page beside this one (SignInWrongPassword.jsx beside SignIn.jsx, or one that shows this page with a
// prop) is not owed again here.
const STATE_WORDS = { error: /error|wrong|invalid|fail|incorrect|errad|falh|inv[aá]lid/i, empty: /empty|none|no-?(?:results|items|data)|nothing|vazi|sem-?[A-Z]/i, loading: /load|skeleton|pending|carreg/i };
export function notShownBeside(abs, owed) {
  if (!owed.length) return owed;
  const own = basename(abs).replace(/\.[^.]+$/, ''); let others = [];
  try { others = readdirSync(dirname(abs)).filter((f) => /\.(?:jsx|tsx|vue|js|ts)$/.test(f) && f !== basename(abs)); } catch { return owed; }
  const shows = (kind) => others.some((f) => {
    const name = f.replace(/\.[^.]+$/, '');
    if (name.startsWith(own) && STATE_WORDS[kind]?.test(name.slice(own.length))) return true;
    let text; try { text = readFileSync(join(dirname(abs), f), 'utf8'); } catch { return false; }
    return [...text.matchAll(/from\s+['"]\.\/([^'"]+)['"]/g)].some((m) => m[1] === own || m[1].replace(/\.\w+$/, '') === own) && STATE_WORDS[kind]?.test(text);
  });
  return owed.filter((o) => o.thin || !shows(o.kind));
}

// What to do about them, in one phrase, or '' when neither found anything.
export function fixWarned(review, drawn, { cli = CLI, input = '' } = {}) {
  const { where, scored } = warnedIn(review, drawn);
  if (!where.length) return '';
  return `fix each ⚠️ line under ${where.join(' and ')} in ${input} with the system's own components (or tell the person why one stays), run ${cli} --prototype ${input} again${scored ? ' until it scores 10' : ' until no line is left'}`;
}

// The drawn page in the browser: its picture, and against the designed screen it redraws or the product's closest one.
// What differs in the page's own arrangement is added to what the reply owes the person (last.json). Without Chrome,
// or with --no-browser, nothing is measured and the prototype stands as checked.
// keepIn: the prototype's own folder, where its pictures are kept beside it to travel with it (prototype-pages.mjs).
async function againstScreens(ROOT, cfg, name, raw, sys, page, { browser = true, screens = null, keepIn = null } = {}) {
  if (!browser || !page) return null;
  const tree = treeOf(splitStates(raw).ui);
  const pick = screenFor(name, raw, tree, screens ?? sys.context.screens ?? [], sys.catalog, slug);
  const r = await renderPrototype(ROOT, cfg, page, { name, screen: pick?.screen ?? null, mode: pick?.mode ?? 'sibling', widths: screenWidths(sys.context.breakpoints, { own: /^\d+$/.test(String(tree?.props?.width ?? '')) ? Number(tree.props.width) : null }), textStyles: sys.scales?.text ?? [] }).catch((e) => ({ why: String(e?.message ?? e).split('\n')[0] }));
  if (r.why) return { why: r.why };
  // The same widths, states and longer words in Firefox and WebKit, and only what differs from Chrome said.
  if (r.fit) try {
    const { browsersHere } = await import('./browsers.mjs');
    const pb = await import('./prototype-browsers.mjs');
    const here = browsersHere(), others = pb.prototypeBrowserList(here, cfg);
    if (others.length && here.chrome) {
      const { openBrowser } = await import('./page-driver.mjs');
      const run = await pb.prototypeBrowsers({ url: pathToFileURL(page).href, widths: screenWidths(sys.context.breakpoints, { own: /^\d+$/.test(String(tree?.props?.width ?? '')) ? Number(tree.props.width) : null }), browsers: [{ name: 'chrome', path: here.chrome }, ...others], open: openBrowser, dir: join(ROOT, OUT_DIR, 'prototypes'), name });
      r.fit.browsers = { tried: run.browsers.map((b) => b.label), lines: pb.browserFitLines(run, { states: r.fit.states }), pictures: run.pictures, refused: run.refused };
    }
  } catch (e) { r.fit.browsers = { tried: [], lines: [], pictures: [], refused: [String(e?.message ?? e).split('\n')[0]] }; }
  if (keepIn) try { (await import('./prototype-pages.mjs')).keepScreens(ROOT, name, keepIn); } catch { /* the pictures stay in the engine's folder */ }
  // What does not fit at some width, in some state, is owed in the reply as the words are written; with longer words, listed.
  const fitOwed = (r.fit?.findings ?? []).filter((f) => f.asWritten && !systemTarget(f));
  if (fitOwed.length) {
    const file = join(ROOT, OUT_DIR, 'prototypes', 'last.json');
    const lines = fitLines(fitOwed, { states: r.fit.states });
    try { const last = JSON.parse(readFileSync(file, 'utf8')); if (last.name === name) writeFileSync(file, JSON.stringify({ ...last, gaps: [...(last.gaps ?? []), ...fitOwed.map((f, i) => ({ need: f.text || f.component || f.path, kind: 'fit', line: lines[i].replace(/^⚠️\s+/, '') }))] }, null, 2) + '\n'); } catch { /* drawn without a record */ }
  }
  // The design review's findings are owed in the reply too: fixed in the composition, or said.
  if (r.review?.findings?.length) {
    const file = join(ROOT, OUT_DIR, 'prototypes', 'last.json');
    try { const last = JSON.parse(readFileSync(file, 'utf8')); if (last.name === name) writeFileSync(file, JSON.stringify({ ...last, gaps: [...(last.gaps ?? []), ...r.review.findings.map((f) => ({ need: f.message.split(':')[0], kind: 'visual', line: f.message }))] }, null, 2) + '\n'); } catch { /* drawn without a record */ }
  }
  // What the system cannot give the page (no heading style above its body text) is a gap the reply names.
  if (r.review?.limits?.length) {
    const file = join(ROOT, OUT_DIR, 'prototypes', 'last.json');
    try { const last = JSON.parse(readFileSync(file, 'utf8')); if (last.name === name) writeFileSync(file, JSON.stringify({ ...last, gaps: [...(last.gaps ?? []), ...r.review.limits.map((l) => ({ need: l.need, kind: 'text style', line: l.message }))] }, null, 2) + '\n'); } catch { /* drawn without a record */ }
  }
  if (!pick) return { picture: r.picture, cmp: [], a11y: prototypeA11y(ROOT, page, usedIn(tree)), interactions: r.interactions, fit: r.fit, review: r.review, fonts: r.fonts };
  const cmp = compareWithScreen(tree, r.rendered, pick.screen, { mode: pick.mode, catalog: sys.catalog, drawn: new Set((sys.parts.view.components ?? []).map((c) => c.name)) });
  const owed = owedFromScreen(cmp);
  if (owed.length) {
    const file = join(ROOT, OUT_DIR, 'prototypes', 'last.json');
    try { const last = JSON.parse(readFileSync(file, 'utf8')); if (last.name === name) writeFileSync(file, JSON.stringify({ ...last, gaps: [...(last.gaps ?? []), ...owed.map((d) => ({ need: `${d.what} ${pick.screen.name}`, kind: 'screen', line: d.message }))] }, null, 2) + '\n'); } catch { /* drawn without a record */ }
  }
  const a11y = prototypeA11y(ROOT, page, usedIn(tree));
  const ownA11y = (a11y ?? []).filter((i) => i.own);
  if (ownA11y.length) {
    const file = join(ROOT, OUT_DIR, 'prototypes', 'last.json');
    try { const last = JSON.parse(readFileSync(file, 'utf8')); if (last.name === name) writeFileSync(file, JSON.stringify({ ...last, gaps: [...(last.gaps ?? []), ...ownA11y.map((i) => ({ need: `accessibility ${i.issue}`, kind: 'a11y', line: `${i.issue}: ${i.selector} (${i.fix})` }))] }, null, 2) + '\n'); } catch { /* drawn without a record */ }
  }
  return { ...pick, cmp, picture: r.picture, visual: r.visual, a11y, interactions: r.interactions, fit: r.fit, review: r.review, fonts: r.fonts };
}

// A target too small to tap that is a system component's own size (its checkbox, its radio), not this page's doing.
const systemTarget = (f) => f.kind === 'target' && !!f.component;
// The components a composition uses, by name.
const usedIn = (tree) => { const out = new Set(); const walk = (n) => { if (!n) return; if (n.component) out.add(n.component); (n.children ?? []).forEach(walk); }; walk(tree); return out; };
// The drawn page through the accessibility check: contrast in every mode, names, one main heading, the keyboard. The
// engine's own bar (pt-…) is left out. Returns [{ issue, selector, fix }] or null when the check could not run.
// The page's own composition (its main heading, a text's colour on its surface) is owed in the reply; what a system
// component does is the component's, for the audit.
export function prototypeA11y(ROOT, page, used = null) {
  const r = spawnSync(process.execPath, [join(ENGINE, 'a11y-check.mjs'), '--url', pathToFileURL(page).href, '--json'], { cwd: ROOT, encoding: 'utf8', timeout: 240000, env: process.env });
  const out = String(r.stdout ?? '');
  const at = out.indexOf('{');
  if (at < 0) return null;
  try {
    const d = JSON.parse(out.slice(at));
    if (d.notChecked) return null;
    // Only what is on the page: a note that a component the page does not use was not checked is not about it.
    return (d.issues ?? []).filter((i) => !/(^|[#. ])pt-(bar|outline|gaps|gap-show|chip|modes|title|note|font-note|seg|standins|marks?|mark-box)/.test(String(i.selector ?? '')) && !/no instance shows its .*not checked/.test(String(i.selector ?? ''))
      && !(used && /^([\w-]+): /.test(String(i.selector ?? '')) && !used.has(/^([\w-]+): /.exec(String(i.selector))[1]))).map((i) => {
      // A control or a group with no name is the page's to name: the composition gives it "name".
      const named = i.issue === 'name' || i.issue === 'group';
      return { issue: i.issue, selector: String(i.selector ?? ''), fix: named ? 'give it "name": "<what it is for>" in its props' : i.fix, own: named || i.issue === 'heading' || (i.issue === 'contrast' && /pt-text/.test(String(i.selector ?? ''))) };
    });
  } catch { return null; }
}
export function a11yLines(list) {
  if (!list) return [];
  if (!list.length) return ['♿ ACCESSIBILITY OF THE DRAWN PAGE: nothing found'];
  // The page's own, each with its fix; what the system's components do themselves, one line for the audit.
  const own = list.filter((i) => i.own), sys = list.filter((i) => !i.own);
  const kinds = [...sys.reduce((m, i) => m.set(i.issue, (m.get(i.issue) ?? 0) + 1), new Map())].map(([k, n]) => (n > 1 ? `${k} ×${n}` : k)).join(', ');
  return [`♿ ACCESSIBILITY OF THE DRAWN PAGE: ${own.length ? `${own.length} the page's own` : 'nothing of the page\'s own'}${sys.length ? `, ${sys.length} about the system's components` : ''}`,
    ...own.slice(0, 10).map((i) => `   ⚠️  ${i.issue}: ${i.selector} (${i.fix})`), ...(own.length > 10 ? [`   … ${own.length - 10} more`] : []),
    ...(sys.length ? [`   • the system's components themselves (${kinds}): for the audit (rms-design-system-engine --a11y), not this page`] : [])];
}

// Nothing to click is an answer (an empty list); no answer is the engine's own pass that stopped, and says so.
export const unclicked = (interactions) => (Array.isArray(interactions) ? 'nothing on this page can be clicked' : 'the clicks stopped before they were done, so what each control does was not read: run it again');

// Each problem the check found with the grade proposed for it, and the reviewer's where they gave one.
function gradedProblems(ROOT, name, { visual = null, fit = [], states = ['default'], owed = [], interactions = [] } = {}) {
  const problems = reviewProblems({ visual, fit: fit.map((f) => ({ finding: f, line: fitLines([f], { states })[0] })), owed, interactions });
  return withGrades(problems, readGrades(ROOT), name);
}

// --from-page <page.html | URL>: a page made outside the system rebuilt from its components (page-rebuild.mjs), written
// as a starting point in prototypes/ and drawn at once, with what the page wrote by hand before and what it holds after.
// The page itself is only read.
async function fromPage(ROOT, cfg, source, sys, { force = false, browser = true, text = false } = {}) {
  const pr = await import('./page-rebuild.mjs');
  let html;
  const isUrl = /^https?:\/\//i.test(source);
  try {
    if (isUrl) { const res = await fetch(source, { signal: AbortSignal.timeout(20000) }); if (!res.ok) throw new Error(`the server answered ${res.status}`); html = await res.text(); }
    else html = readFileSync(resolve(ROOT, source), 'utf8');
  } catch (e) { console.log(`\n❌ ${source} could not be read (${String(e.message).split('\n')[0]}). Nothing was rebuilt.\n`); return 1; }
  const name = slug(isUrl ? new URL(source).pathname.split('/').filter(Boolean).pop() ?? new URL(source).hostname : basename(source).replace(/\.[^.]+$/, ''));
  const pw = await import('./page-wiring.mjs');
  const tree = pr.readHtml(html);
  const wiring = pw.wiringOf(tree, html);
  const r = pr.rebuild(tree, { catalog: sys.catalog, name, lookups: wiring.lookups });
  r.wiring = wiring;
  let tokens = null;
  try {
    const { censusTokens } = await import('./raw-census.mjs'), { editTruth } = await import('./edit-check.mjs');
    const theme = [cfg.paths?.themeCSS ?? 'src/theme.css'].flat().map((p) => { try { return readFileSync(resolve(ROOT, p), 'utf8'); } catch { return ''; } }).join('\n');
    tokens = censusTokens(theme, editTruth(ROOT, cfg).tokenByValue);
  } catch { /* counted without the system's tokens */ }
  r.before = pr.pageCounts(html, tokens);
  r.source = source;
  r.unseen = /<link[^>]+rel=["']?stylesheet/i.test(html) ? ['the stylesheets the page links to, so its counts are of what it writes inside itself'] : [];
  mkdirSync(join(ROOT, 'prototypes'), { recursive: true });
  const target = join(ROOT, 'prototypes', `${name}.json`);
  const kept = existsSync(target) && !force;
  if (kept) { console.log(`\n⏭  prototypes/${name}.json is already there and may hold your own edits: it was left as it is. --force writes it again from ${source}.\n`); return 2; }
  const composition = { $note: `Rebuilt from ${source} with the system's own components. Edit it freely: only the system's components and the engine's layout pieces. The page itself was not changed.`, prototype: r.prototype, gaps: r.gaps,
    $wiring: 'What the page was wired to: each link, form, field name, handler and test id, and each element its scripts look up. Each part keeps its own under "wiring", and the check fails when one is gone. A loss you mean goes in wiringDropped, with why: [{ "kind": "link", "value": "/old", "why": "…" }]',
    wiring: { wires: wiring.wires, said: wiring.said }, wiringDropped: [] };
  writeFileSync(target, JSON.stringify(composition, null, 2) + '\n');
  const drawn = drawOne(ROOT, name, composition, sys, { starting: true });
  console.log('\n' + pr.rebuildLines(r).join('\n'));
  try { mkdirSync(join(ROOT, OUT_DIR, 'prototypes'), { recursive: true }); writeFileSync(join(ROOT, OUT_DIR, 'prototypes', `${name}.rebuild.md`), pr.rebuildMarkdown(r)); } catch { /* the chat has it */ }
  if (text) {
    const { textWireframe, wireframeText } = await import('./prototype-text.mjs');
    console.log('\n' + wireframeText(name, textWireframe(treeOf(splitStates(composition).ui), { findings: drawn.findings, gaps: drawn.gaps, width: 72 })));
  }
  if (drawn.page) console.log(`   → ${slashed(relative(ROOT, drawn.page))}`);
  if (!drawn.ok) for (const f of drawn.findings.filter((x) => x.level === 'error').slice(0, 6)) console.log(`   ❌ ${f.message}`);
  console.log(`\nNEXT: show the person the rebuilt page beside the original and what the system lacks; edit prototypes/${name}.json where a part was matched wrongly, then run ${CLI} --prototype prototypes/${name}.json`);
  return drawn.ok ? 0 : 1;
}

// --from-screens <capture.json>: each designed screen becomes a starting point in prototypes/, drawn at once.
async function fromScreens(ROOT, cfg, file, sys, { force = false, browser = true } = {}) {
  const { screenToPrototype, layoutHabits } = await import('./screen-layout.mjs');
  let capture;
  try { capture = JSON.parse(readFileSync(resolve(ROOT, file), 'utf8')); } catch (e) { console.log(`\n❌ ${file} is not a screen capture (${String(e.message).split('\n')[0]}).\n`); return 1; }
  const screens = capture.screens ?? [];
  if (!screens.length) { console.log(`\n⏭  ${file} holds no screens.\n`); return 2; }
  mkdirSync(join(ROOT, 'prototypes'), { recursive: true });
  const results = [];
  console.log(`\nScreens to prototypes  ·  ${screens.length} screen(s) from ${file}`);
  for (const sc of screens) {
    const { prototype, gaps } = screenToPrototype(sc, { catalog: sys.catalog, scales: sys.scales, drawable: new Set((sys.parts.view.components ?? []).map((c) => c.name)) });
    const name = slug(sc.name);
    const target = join(ROOT, 'prototypes', `${name}.json`);
    const kept = existsSync(target) && !force;
    if (!kept) writeFileSync(target, JSON.stringify({ $note: `Starting point read from the screen "${sc.name}" in Figma (${sc.id}). Edit it freely: only the system's components and the engine's layout pieces.`, prototype, gaps }, null, 2) + '\n');
    // The kept file is the person's own, edited by hand: a trailing comma or a note left in it is a mistake to
    // name, never a stack trace. Read once, where the screen capture above is read once, and the screen it came
    // from is still drawn so the rest of the run stands.
    let composition = { prototype, gaps };
    if (kept) {
      try { composition = JSON.parse(readFileSync(target, 'utf8')); } catch (e) {
        console.log(`   ❌ ${sc.name} → prototypes/${name}.json is not valid JSON (${String(e.message).split('\n')[0]}): fix it, or --force to write it again from the screen`);
        results.push({ name: sc.name, prototype, ok: false });
        continue;
      }
    }
    const r = drawOne(ROOT, name, composition, sys, { starting: true });
    results.push({ name: sc.name, prototype, ok: r.ok });
    console.log(`   ${r.ok ? '✅' : '❌'} ${sc.name} → prototypes/${name}.json${kept ? ' (kept as it was; --force replaces it)' : ''}${r.page ? ` · drawn ${underRoot(ROOT, r.page)}` : ''}`);
    for (const f of r.findings.filter((x) => x.level === 'error')) console.log(`      ❌ ${f.message}`);
    const seen = await againstScreens(ROOT, cfg, name, composition, sys, r.page, { browser, screens, keepIn: dirname(target) });
    if (seen?.screen) for (const l of screenLines(seen.cmp, { ...seen, root: ROOT })) console.log(`      ${l}`);
    // Every screen here has a designed screen by construction, so a missing comparison is always the browser's: it
    // says so in the same words the other two routes use.
    else for (const l of notRunLines([{ label: '📏 AGAINST THE DESIGNED SCREEN', ran: false, why: browserWhy({ asked: browser, seen }) }])) console.log(`      ${l}`);
  }
  const h = layoutHabits(results);
  console.log('\n📐 HOW THESE SCREENS ARRANGE THINGS');
  if (h.pagePadding.length) console.log(`   page padding: ${h.pagePadding.join(', ')}`);
  if (h.gaps.length) console.log(`   spacing between parts: ${h.gaps.map((g) => `${g.name} ×${g.n}`).join(', ')}`);
  if (h.components.length) console.log(`   components used: ${h.components.map((c) => `${c.name} (${c.screens.length})`).join(', ')}`);
  if (h.repeated.length) { console.log('   structures that repeat (template candidates):'); for (const t of h.repeated) console.log(`     • ${t.structure} in ${t.screens.join(', ')}`); }
  const merged = groupLayout(mergeGaps(JSON.parse(readFileSync(join(ROOT, OUT_DIR, 'prototypes', 'gaps.json'), 'utf8')).byPrototype));
  if (merged.length) {
    console.log(`\n🧩 GAPS  ${merged.length}  (what the design system would need; nothing was invented)`);
    for (const g of merged.slice(0, 30)) console.log(`   • ${gapLine(g)}`);
    if (merged.length > 30) console.log(`   … ${merged.length - 30} more in ${slashed(join(OUT_DIR, 'prototypes', 'gaps.json'))}`);
    // And which of them is the same part built by hand again, gathered by what the needs say rather than by how
    // they are spelled: one prototype's gap is its own, the same part in several is the system asking for a
    // component (repeated-parts.mjs). A count for a person, never a component.
    for (const l of repeatedLines(byJob(merged))) console.log(l);
  }
  console.log(`\nNEXT: open the drawn screens to compare them with Figma; start a new prototype from the closest one in prototypes/, then run ${CLI} --prototype prototypes/<name>.json.\n`);
  return results.every((r) => r.ok) ? 0 : 1;
}

// The parts built by hand in more than one prototype, read from what every run so far kept (gaps.json). Said
// where a person is already being shown this prototype's gaps: the recap reached only the Figma starting-points
// report, so a designer drawing prototypes one at a time never saw it and the count sat in a file nobody opens.
function repeatedSoFar(ROOT) {
  try {
    const kept = JSON.parse(readFileSync(join(ROOT, OUT_DIR, 'prototypes', 'gaps.json'), 'utf8'));
    return repeatedLines(byJob(groupLayout(mergeGaps(kept.byPrototype ?? {}))));
  } catch { return []; }   // no run before this one: nothing repeats yet
}

// What goes in gaps.json: every need as it was written, merged across prototypes, and the parts built by hand in
// more than one of them - the same need written two ways counted once (repeated-parts.mjs). `repeated` is a
// reading of `merged`, never a list of its own: a person deciding reads the needs, and this says which recur.
function gapsFileBody(byPrototype, how) {
  const merged = mergeGaps(byPrototype);
  return {
    $description: `What the design system lacks, from every prototype ${how} with ${CLI} --prototype. Generated; the design team decides each one.`,
    byPrototype,
    merged,
    repeated: builtAgain(byJob(merged)).map((g) => ({ need: g.need, kind: g.kind, prototypes: g.prototypes, alsoWrittenAs: [...new Set(g.wordings)].filter((w) => w !== g.need), closest: g.closest })),
  };
}

// --flow: how the prototypes link, against the flows the team wrote down.
// --judge-shell: which of the system's own shells this request starts from. The shells come from the same place
// the directions do, so the model is asked about exactly what the catalog listed and never about a component.
async function judgeShellsFor(ROOT, sys, cfg, request) {
  const { shellsFor } = await import('./prototype-directions.mjs');
  const { judgeShells } = await import('./shell-judgment.mjs');
  const ctx = sys.page && Object.keys(sys.page.components).length ? sys.page.context : sys.context;
  const shells = shellsFor(ctx, { request: request ?? '', components: [], sections: [] }).map((s) => ({ name: s.name, purpose: s.purpose }));
  return judgeShells(ROOT, cfg, { request: request ?? '', shells });
}

// --judge: what the request asked for, against what was drawn. The pictures come from the same place the flow
// report reads its pages, and the request is given on the command line, as the designer wrote it.
async function judgeReport(ROOT, sys, cfg, args) {
  const pj = await import('./prototype-judgment.mjs');
  const at = args.indexOf('--for');
  const request = at >= 0 && args[at + 1] && !args[at + 1].startsWith('--') ? args[at + 1] : '';
  const dir = join(ROOT, 'prototypes');
  let files = [];
  try { files = readdirSync(dir).filter(isComposition); } catch { /* none yet */ }
  const shotOf = (name) => join(OUT_DIR, 'prototypes', `${name}.png`);
  const pages = [];
  for (const f of files) {
    const name = f.replace(/\.json$/, '');
    let ui; try { ui = JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch { continue; }
    pages.push({ name, shot: shotOf(name), outline: JSON.stringify(ui?.prototype ?? ui).slice(0, 2000), leadsTo: linksOf(name, ui?.prototype ?? ui).map((l) => l.to) });
  }
  // What the system says a page is built from, so "nothing nobody asked for" is judged against the documentation
  // rather than against what a model supposes a page needs (prototype-judgment.mjs).
  const { shellsFor } = await import('./prototype-directions.mjs');
  const ctx = sys.page && Object.keys(sys.page.components).length ? sys.page.context : sys.context;
  const says = shellsFor(ctx, { request, components: [], sections: [] }).map((t) => ({ name: t.name, purpose: t.purpose }));
  const run = await pj.judgePrototype(ROOT, cfg, { request, pages, says });
  for (const l of pj.judgmentLines(run)) console.log(l);
  // And which of these judgements has been made often enough to be a rule the team never wrote down.
  for (const l of pj.dueLines(await pj.dueFromJudging(ROOT))) console.log(l);
  if (run.why) console.log(`NEXT: ${/no request/.test(run.why) ? 'say what was asked for: --prototype --judge --for "<the request>"' : /picture/.test(run.why) ? 'draw the pages first (rms-design-system-engine --prototype prototypes/<name>.json), then judge them' : 'fix what it says and run it again'}`);
  return 0;
}

// How the prototypes link, from the pages already read. Pulled out of the flow report so a page just drawn can be
// told what it did to the flow without a person asking: a page that leads nowhere is the designer's business the
// moment it is drawn, not when somebody remembers there is a command for it.
// Every composition in prototypes/, read as the flow report reads them. Kept beside flowOf so the two never drift.
export function flowPages(ROOT) {
  const dir = join(ROOT, 'prototypes');
  const pages = {};
  let files;
  try { files = readdirSync(dir).filter(isComposition); } catch { return pages; }
  for (const f of files) {
    try {
      const ui = splitStates(JSON.parse(readFileSync(join(dir, f), 'utf8'))).ui;
      const tree = treeOf(ui);
      if (!tree?.component) continue;
      const head = (function find(n) { if (!n) return null; if (n.component === 'Text' && /^h[12]$/.test(n.props?.as ?? '')) return n.props.text; for (const k of n.children ?? []) { const h = find(k); if (h) return h; } return null; })(tree);
      pages[f.replace(/\.json$/, '')] = { ui, heading: head };
    } catch { /* not a composition */ }
  }
  return pages;
}

// What a page just drawn did to the flow it is part of: where it leads, where it ends, and anything broken. Said
// without being asked, because a page that leads nowhere is the designer's business the moment it is drawn, and a
// flow is what they are building - not a page. Silent on a folder with one page: there is no flow to speak of yet.
export function flowNowLines(ROOT, sys, name) {
  const pages = flowPages(ROOT);
  if (Object.keys(pages).length < 2) return [];
  const { g, findings } = flowOf(pages, sys);
  const leads = (g.links ?? []).filter((l) => l.from === name).map((l) => l.to);
  const out = ['', `🔗 IN THE FLOW  ${Object.keys(pages).length} page(s), ${(g.links ?? []).length} link(s)`];
  out.push(`   ${name} ${leads.length ? `→ ${[...new Set(leads)].join(', ')}` : 'leads nowhere'}`);
  if (g.deadEnds?.length) out.push(`   ends: ${g.deadEnds.join(', ')} (nothing leads on: the end of a flow, or a page owed a way on or back)`);
  if (g.missing?.length) out.push(`   ❌ led to but not drawn: ${g.missing.join(', ')}`);
  for (const f of findings.filter((f) => f.level === 'error')) out.push(`   ❌ ${f.message}`);
  return out;
}

export function flowOf(pages, sys) {
  const g = flowGraph(Object.fromEntries(Object.entries(pages).map(([n, p]) => [n, p.ui])));
  const flows = teamFlows(sys?.context?.rules ?? []);
  return { g, flows, findings: flowFindings(pages, flows) };
}

function flowReport(ROOT, sys) {
  const dir = join(ROOT, 'prototypes');
  let files = [];
  try { files = readdirSync(dir).filter(isComposition); } catch { /* none yet */ }
  const pages = {}, notPages = [];
  for (const f of files) {
    try {
      const ui = splitStates(JSON.parse(readFileSync(join(dir, f), 'utf8'))).ui;
      const tree = treeOf(ui);
      // A file in prototypes/ that is not one page (several pages in one file, a draft left behind) is not part of any
      // flow, and its words would read as another page's.
      if (!tree?.component) { notPages.push(f); continue; }
      const head = (function find(n) { if (!n) return null; if (n.component === 'Text' && /^h[12]$/.test(n.props?.as ?? '')) return n.props.text; for (const k of n.children ?? []) { const h = find(k); if (h) return h; } return null; })(tree);
      pages[f.replace(/\.json$/, '')] = { ui, heading: head };
    } catch { /* not a composition */ }
  }
  const { g, flows, findings } = flowOf(pages, sys);
  for (const f of notPages) findings.push({ level: 'error', kind: 'flow', need: f, message: `prototypes/${f} is not one page (no "component" at its root): one page per file, so make it one or remove it` });
  console.log(`\n🔗 FLOWS  ${g.names.length} page(s) in prototypes/, ${g.links.length} link(s)`);
  for (const l of g.links) console.log(`   ${l.from} → ${l.to}${l.state ? ` (its ${l.state} state)` : ''}  by "${l.label}"`);
  if (g.starts.length) console.log(`   starts: ${g.starts.join(', ')}`);
  if (g.deadEnds.length) console.log(`   ends: ${g.deadEnds.join(', ')} (nothing leads on from there: the end of a flow, or a page that needs a way on or back)`);
  for (const f of flows) console.log(`   the team's flow "${f.name}" (${f.from}): ${f.steps.join(' → ')}`);
  if (!flows.length) console.log('   no flow written in the guidelines or the design intent: the links above are the flow');
  // The pages of a flow match each other, the first page made setting what none share yet, and each page after the
  // first has a way back when one of them has.
  const { pages: facts } = productPages(ROOT, sys);
  const inFlow = [...new Set(g.links.flatMap((l) => [l.from, l.to]))].filter((n) => facts[n]);
  // Within a flow its order decides which page came first: the start sets what no two pages share yet.
  const placed = (x) => ({ ...facts[x], made: g.order[x] ?? Number.MAX_SAFE_INTEGER, designed: facts[x].designed });
  for (const n of inFlow) {
    const all = Object.fromEntries(inFlow.map((x) => [x, placed(x)]));
    for (const d of consistencyFindings(placed(n), deriveConventions(all, {}))) findings.push({ level: 'error', kind: 'flow', need: `${n} ${d.what}`, message: `${n}: ${consistencyLine(d).replace("on the product's other pages", 'on the other pages of the flow')}` });
  }
  const before = (n) => g.forward.filter((l) => l.to === n).map((l) => l.from);
  const hasBack = (n) => (facts[n]?.intents ?? []).some((x) => x.intent === 'back') || g.links.some((l) => l.from === n && before(n).includes(l.to));
  const later = inFlow.filter((n) => !g.starts.includes(n) && before(n).length);
  if (later.some(hasBack)) for (const n of later.filter((x) => !hasBack(x))) findings.push({ level: 'warning', kind: 'flow', need: `${n} way back`, message: `${n} has no way back to ${before(n).join(' or ')}, and ${later.filter(hasBack).join(', ')} has one: give it the same back action ("goesTo": "${before(n)[0]}")` });
  // A flow that does not hold (a page not drawn, a step that does not link, pages that decide differently) is not done.
  for (const f of findings) console.log(`   ❌ ${f.message}`);
  if (findings.length) {
    const outDir = join(ROOT, OUT_DIR, 'prototypes'); mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'last.json'), JSON.stringify({ at: new Date().toISOString(), name: 'flow', pending: true, gaps: findings.map((f) => ({ need: f.need, kind: 'flow', line: f.message })) }, null, 2) + '\n');
  }
  if (!findings.length) console.log('   ✅ the flow holds: every step drawn and linked, its pages decide alike');
  // And what this flow keeps building by hand: a designer looking at the whole journey is who that is for.
  for (const l of repeatedSoFar(ROOT)) console.log(l);
  console.log(`\nNEXT: ${findings.length ? 'fix each ❌ line in the page it names (the same words for the same action on every page of the flow, draw the missing page, give the action that leads on "goesTo"), draw the changed pages again, and run this again until the flow holds; tell the person only what cannot be fixed.' : `open the first page${g.starts.length ? ` (.design-system-engine-out/prototypes/${g.starts[0]}.html)` : ''} and click through.`}\n`);
  return findings.length ? 1 : 0;
}

// --consistency: every page of the product against the others: where one decides differently.
function consistencyReport(ROOT, sys) {
  const { pages, authored } = productPages(ROOT, sys);
  const names = Object.keys(pages);
  console.log(`\nConsistency  ·  ${names.length} page(s) in prototypes/`);
  if (names.length < 2 && !Object.keys(authored).length) { console.log('   ⏭  fewer than two pages and no prototypes/conventions.json: nothing to compare yet.\n'); return 0; }
  let n = 0;
  for (const name of names) {
    const others = Object.fromEntries(Object.entries(pages).filter(([k]) => k !== name));
    const d = consistencyFindings(pages[name], deriveConventions(others, authored));
    n += d.length;
    console.log(`   ${d.length ? '⚠️ ' : '✅'} ${name}${d.length ? '' : ': the same as the others'}`);
    for (const x of d) console.log(`      • ${consistencyLine(x)}`);
  }
  for (const l of conventionLines(deriveConventions(pages, authored)).slice(1)) console.log(l.replace(/^/, ' '));
  console.log(`\nNEXT: ${n ? 'bring each page marked ⚠️ in line with the others, or tell the person why it differs; the team can write a decision in prototypes/conventions.json.' : 'nothing to change.'}\n`);
  return 0;
}

// A composition in prototypes/, told from what the engine itself writes beside one: the record each check keeps
// (<name>.check.json) and the conventions read from the product. Without this the check's own record was read as a
// prototype, so a flow of three pages was judged as six, three of them with no picture ever drawn.
export const isComposition = (f) => f.endsWith('.json') && f !== 'conventions.json' && !f.endsWith('.check.json');

// The flags that take a word of their own after them. A request, a model name or a list of components is that
// flag's value, never the composition to read.
export const TAKES_A_VALUE = ['--from-screens', '--from-page', '--for', '--detail', '--model', '--requests', '--width', '--at', '--system', '--against'];
// What --prototype does, in the order it is decided. Each reads the whole project rather than one composition, so
// each runs with no file named. The order is the order the branches are written in below, and both the guard that
// lets a command through and the check that every documented request reaches one are read from here: a flag added
// to a branch and left out of this was a command that could not run, and nothing said so (--judge, engine #517).
export const WHOLE_PROJECT = [
  ['--catalog', 'the catalog'],
  ['--consistency', 'how the prototypes differ from the product'],
  ['--flow', 'how the prototypes link'],
  ['--judge', 'the request, judged against what was drawn'],
  ['--coverage', 'what of the system the prototypes have used'],
  ['--rules', 'the rules a prototype is held to'],
  ['--loop', 'the loop a person runs'],
  ['--scenarios', 'requests tried against the system'],
  ['--sweep', 'requests tried against the system, at length'],
  ['--pin', 'the system and intent layer the prototypes are built on, pinned'],
  ['--copies', 'each copy of the system, held to the release it was copied from'],
  ['--against', 'what another release of the system would break in the prototypes'],
];
export const NEEDS_NO_FILE = WHOLE_PROJECT.map(([f]) => f);

// What a command would do, or null when it would fall to the usage text. args: the arguments after --prototype.
// Pure: it decides nothing, it only says which branch is reached, so a test can ask without running anything.
export function reaches(args = []) {
  const at = args.indexOf('--from-screens');
  const file = at >= 0 ? args[at + 1] : wordsAfter(args, TAKES_A_VALUE).find((a) => !a.startsWith('--'));
  const whole = WHOLE_PROJECT.find(([f]) => args.includes(f));
  if (whole) return whole[1];
  if (at >= 0 && args[at + 1]) return 'a screen capture read as a starting point';
  const pg = args.indexOf('--from-page');
  if (pg >= 0 && args[pg + 1]) return 'a page made outside the system, rebuilt from it';
  return file ? 'one composition' : null;
}
// The arguments with each value-taking flag's value removed, so only a real file is left to find.
export const wordsAfter = (args = [], takes = TAKES_A_VALUE) => args.filter((a, i) => !takes.includes(args[i - 1]));

export async function runPrototype(ROOT, argv) {
  const args = argv.filter((a) => a !== '--prototype');
  const JSON_MODE = args.includes('--json');
  const screensAt = args.indexOf('--from-screens');
  const screensFile = screensAt >= 0 ? args[screensAt + 1] : null;
  // The composition to read: the first word that is not a flag and is not a flag's own value. Without the second
  // half, `--prototype --judge --for "a way to approve an order"` took the request as the file, found no such
  // file, and printed the usage: the command the documentation gives could not run.
  const pageAt = args.indexOf('--from-page');
  const pageSource = pageAt >= 0 ? args[pageAt + 1] ?? null : null;
  const input = screensFile || pageSource ? null : wordsAfter(args, TAKES_A_VALUE).find((a) => !a.startsWith('--'));
  let cfg = {};
  try { cfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); } catch { /* defaults */ }
  const file = screensFile ?? pageSource ?? input;
  const isUrl = /^https?:\/\//i.test(file ?? '');
  const atRef = (() => { const i = args.indexOf('--at'); return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null; })();
  if (!NEEDS_NO_FILE.some((f) => args.includes(f)) && (!file || (!isUrl && !atRef && !existsSync(resolve(ROOT, file))))) {
    // A file named that is not there is said as itself: the usage alone read as "only a composition is taken" to an
    // agent that had written a page in the system's code and named it by another path.
    if (file && !isUrl && !atRef && !existsSync(resolve(ROOT, file))) console.log(`\n❌ No file at ${file}: write the page there, or name the file you wrote (a page in the system's code, ${CLI} --prototype prototypes/<Name>.jsx, .vue or .html, or a composition .json).`);
    console.log(`\nUsage: ${CLI} --prototype <page.jsx | page.vue | page.html>   (a page in the system's own code)`);
    console.log(`       ${CLI} --prototype <composition.json>`);
    console.log(`       ${CLI} --prototype --from-screens <screen-capture.json>`);
    console.log(`       ${CLI} --prototype --from-page <page.html | https://…>`);
    console.log(`       ${CLI} --prototype --catalog | --consistency | --flow`);
    console.log(`       ${CLI} --prototype <page> --at <tag>   (the page as that tag has it: evidence, not a draft)`);
    console.log(`       ${CLI} --prototype --pin [--system <tag>]   ·   ${CLI} --prototype --copies   ·   ${CLI} --prototype --against <tag>`);
    console.log('   --no-browser draws without measuring the page in Chrome against the designed screens.');
    console.log('   The composition names the design system\'s components and their options, in the format --check-ui reads,');
    console.log('   plus the engine\'s layout pieces (Page, Stack, Row, Columns, Text) and Missing for a need nothing fits.');
    console.log('   A screen capture (screen-layout.mjs) turns each designed screen into a starting point.\n');
    return 2;
  }
  // Neither needs the catalog: what the prototypes stand on, and the copies of the system held to their release.
  if (args.includes('--pin')) return pinReport(ROOT, cfg, args);
  if (args.includes('--copies')) return copiesReport(ROOT, cfg);
  if (args.includes('--against')) return againstReport(ROOT, cfg, args);
  // A system whose components are code (Vue, Svelte, React, custom elements): a prototype is a page in that code. It is
  // read first, so a page's check and the catalog of one never build what only a composition is drawn with.
  const ofCode = !!(input && syntaxOf(input) && !/\.json$/i.test(input));
  const wantsCode = !!(input && syntaxOf(input)) || ['--catalog', '--coverage', '--rules', '--loop', '--scenarios', '--sweep'].some((f) => args.includes(f));
  let codeSystem = null, fromScreen = false;
  if (wantsCode && cfg.frameworkComponents !== false) {
    try {
      const read = await pageSystem(ROOT, cfg);
      if (Object.keys(read.components).length) {
        read.context = await pageContext(ROOT, cfg, read);
        // Made from the code alone, unless the request or the page names the Figma screen it is built from.
        const { codeAlone, givenScreen } = await import('./code-alone.mjs');
        fromScreen = givenScreen(`${requestOf(ROOT, args) ?? ''}\n${ofCode && existsSync(resolve(ROOT, input)) ? readFileSync(resolve(ROOT, input), 'utf8') : ''}`);
        codeSystem = fromScreen ? read : codeAlone(read);
      }
    } catch { /* the composition path stands */ }
  }
  const sys = await systemFor(ROOT, cfg, { inCode: codeSystem && (ofCode || args.includes('--catalog')) ? Object.keys(codeSystem.components) : null });
  if (sys) sys.request = requestOf(ROOT, args);
  if (!sys) { console.log(`\n⏭  no catalog yet: run ${CLI} once to write it, then draw the prototype again.\n`); return 2; }
  if (codeSystem) {
    sys.page = codeSystem;
    sys.fromScreen = fromScreen;
    if (!fromScreen) sys.codeWidths = (await import('./system-packages.mjs')).systemBreakpoints(ROOT, cfg).map((b) => ({ name: b.label, px: b.px }));
    try { mkdirSync(join(ROOT, OUT_DIR, 'prototypes'), { recursive: true }); writeFileSync(join(ROOT, OUT_DIR, 'prototypes', 'page-system.json'), JSON.stringify(pageCache(codeSystem, codeSystem.context)) + '\n'); } catch { /* the hook then waits for the next run */ }
  }
  if (ofCode) return pageReport(ROOT, cfg, input, sys, args);
  if (args.includes('--catalog')) {
    let starts = [];
    try { starts = readdirSync(join(ROOT, 'prototypes')).filter((f) => f.endsWith('.json')); } catch { /* none yet */ }
    const { pages, authored } = productPages(ROOT, sys);
    const req = requestOf(ROOT, args);
    const list = Object.entries(pages).map(([name, p]) => ({ name, label: p.label ?? name, text: p.text, designed: !!p.designed, file: p.file }));
    const focus = req ? requestFocus(sys.page ? sys.page.context : sys.context, req, sys.page ? [] : list, { answered: args.includes('--answered'), reworded: args.includes('--reworded') }) : null;
    const at = args.indexOf('--detail');
    const detail = at >= 0 && args[at + 1] ? args[at + 1].split(',') : [];
    // What the team already decided against, so a card never offers back an option somebody looked at and did not want.
    const decided = (await import('./decisions.mjs')).gatherDecisions(ROOT);
    try { const dk = await import('./decision-check.mjs'); dk.markDecisions(dk.checkDecisions(ROOT, cfg, { view: decided })); } catch { /* the system's facts are not readable yet */ }
    // --judge-shell: a model says which of the system's shells the request starts from. Only when asked, because
    // it spends the person's model tokens, and the counted order is a whole answer without it.
    const judgedShells = args.includes('--judge-shell') ? await judgeShellsFor(ROOT, sys, cfg, req) : null;
    const today = (await import('./installed-release.mjs')).todayLine(ROOT, cfg);
    if (today) console.log(`\nℹ️  ${today}`);
    console.log('\n' + catalogText(sys, { starts, conventions: deriveConventions(pages, authored), focus, detail, pages: list, onServed: (names) => noteCardsRead(ROOT, names), decided, judgedShells }) + '\n');
    // The release, said before a page is built: a newer one than the pinned, with how many prototypes it would break,
    // and a product that builds with another release than the pin.
    const sinceLines = await releaseNotice(ROOT, cfg);
    for (const l of sinceLines) console.log(l);
    return 0;
  }
  if (args.includes('--consistency')) return consistencyReport(ROOT, sys);
  if (args.includes('--flow')) return flowReport(ROOT, sys);
  // --judge: a model judges the drawn flow against the request that asked for it. Only when asked, because it
  // spends the person's model tokens, and only with the request, because the pages cannot mark their own work.
  if (args.includes('--judge')) return judgeReport(ROOT, sys, cfg, args);
  if (args.includes('--coverage')) return coverageReport(ROOT, sys, cfg);
  if (args.includes('--rules')) return rulesReport(ROOT, sys);
  if (args.includes('--loop')) return loopReport(ROOT, sys, cfg);
  if (args.includes('--scenarios') || args.includes('--sweep')) {
    const at = args.indexOf('--model'), model = at >= 0 ? args[at + 1] : undefined;
    const n = args.indexOf('--requests'), most = n >= 0 ? Number(args[n + 1]) || 12 : 12;
    return args.includes('--sweep') ? sweepReport(ROOT, cfg, sys, { model, most }) : scenariosReport(ROOT, sys, { model, cfg });
  }
  if (pageSource) return fromPage(ROOT, cfg, pageSource, sys, { force: args.includes('--force'), browser: !args.includes('--no-browser'), text: args.includes('--text') });
  if (screensFile) return fromScreens(ROOT, cfg, screensFile, sys, { force: args.includes('--force'), browser: !args.includes('--no-browser') });

  let raw;
  try { raw = JSON.parse(readFileSync(resolve(ROOT, input), 'utf8')); }
  catch (e) { console.log(`\n❌ ${input} is not valid JSON (${e.message.split('\n')[0]}). Nothing was drawn.\n`); return 1; }
  const name = basename(input).replace(/\.json$/i, '');
  // A file that is not a composition at all is said once, with the shape, rather than reported symptom by symptom.
  // Watched in a measured run: an agent wrote a format of its own invention ({ name, layout, components: [{ type,
  // label }] }) and the engine answered with ten findings - the root is not a component, "undefined" is not in the
  // catalog, id "undefined" is used more than once - every one of them true and not one of them the thing that was
  // wrong. Ten symptoms of one mistake read as ten mistakes, and the agent fixed them one at a time for thirty
  // turns without ever being told the file was the wrong shape.
  const shape = splitStates(raw).ui;
  if (!shape || typeof shape !== 'object' || typeof shape.component !== 'string' || !shape.component) {
    const had = shape && typeof shape === 'object' ? Object.keys(shape).filter((k) => k !== 'states' && k !== '$note').slice(0, 6) : [];
    console.log(`\n❌ ${input} is not a composition: a composition is one part, with the parts inside it, each naming a component of the system.`);
    console.log(`   { "component": "Page", "props": { "padding": "<a spacing token>" }, "children": [ { "component": "<a component>", "props": { … } } ] }`);
    if (had.length) console.log(`   This file has ${had.map((k) => `"${k}"`).join(', ')} at its root and no "component": nothing of it was checked, because nothing of it says what any part is.`);
    console.log(`\nNEXT: write ${input} in that shape - the components and their options are in ${CLI} --prototype --catalog - then run ${CLI} --prototype ${input} again.\n`);
    return 2;
  }
  const r = drawOne(ROOT, name, raw, sys);
  // --text: the same composition drawn as plain text (prototype-text.mjs), to paste into code review, a ticket or a thread.
  const asText = args.includes('--text');
  if (asText) {
    const { textWireframe, wireframeText } = await import('./prototype-text.mjs');
    const at = args.indexOf('--width'), width = Math.max(40, Math.min(160, Number(args[at + 1]) || 72));
    const text = wireframeText(name, textWireframe(treeOf(splitStates(raw).ui), { findings: r.findings, gaps: r.gaps, width }));
    const file = join(ROOT, OUT_DIR, 'prototypes', `${name}.txt`);
    try { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); } catch { /* the chat still has it */ }
    console.log('\n' + text);
    console.log(`→ ${slashed(relative(ROOT, file))}`);
    console.log(r.ok ? `NEXT: paste the drawing where it is needed, or run ${CLI} --prototype ${input} to draw it as a page.` : `NEXT: fix what the drawing marks in ${input}, then run ${CLI} --prototype ${input} --text again.`);
    return r.ok ? 0 : 1;
  }
  const { catalog } = sys;
  const page = r.page;
  const used = r.used;
  const seen = r.ok ? await againstScreens(ROOT, cfg, name, raw, sys, page, { browser: !args.includes('--no-browser'), keepIn: dirname(resolve(ROOT, input)) }) : null;
  // Why the browser-measured sections below did not run, when they did not: said once for all of them, rather than
  // each one quietly leaving the report.
  const browserOff = browserWhy({ asked: !args.includes('--no-browser'), seen });
  if (JSON_MODE) { process.stdout.write(JSON.stringify({ ok: r.ok, page: page && underRoot(ROOT, page), findings: r.findings, counts: r.counts, gaps: r.gaps, used, screen: seen?.screen ? { name: seen.screen.name, mode: seen.mode, differences: seen.cmp, picture: underRoot(ROOT, seen.picture), visual: seen.visual } : null, picture: seen?.picture ? underRoot(ROOT, seen.picture) : null, fonts: seen?.fonts ?? null }, null, 2) + '\n'); return r.ok ? 0 : 1; }

  console.log(`\nPrototype  ·  ${name}  ·  ${r.counts.components} part(s)`);
  // The same line for several parts (three tags, each experimental) is said once, with how many.
  const said = new Map();
  for (const f of r.findings) { const k = `${f.level}|${f.message}`; if (said.has(k)) said.get(k).n++; else said.set(k, { f, n: 1 }); }
  // Where it is, before what is wrong with it. The id and the path were on the finding all along and never printed,
  // so a page of twenty parts said "this is wrong" and left the agent to guess which: seventeen identical answers in
  // one measured run, forty-one turns, and the task given up.
  for (const { f, n } of said.values()) console.log(`   ${f.level === 'error' ? '❌' : '⚠️ '} ${f.at ? `${f.at}: ` : ''}${f.message}${n > 1 ? ` (${n} places)` : ''}${f.rule ? `  (rule ${f.rule}: ${RULES[f.rule - 1]})` : f.source ? `  (${f.source})` : ''}`);
  // What was invented is noted before the run gives up, never after: every invention is in a check that failed, so
  // noting it only on the way to "drawn" kept none of them. The catalog reads these back and rejects them by name,
  // and the loop counts them as what agents get wrong here (invented.mjs).
  (await import('./invented.mjs')).noteInvented(ROOT, r.findings.filter((f) => f.level === 'error'));
  if (!r.ok) {
    console.log(`\n❌ ${r.counts.errors} error(s): nothing drawn.`);
    console.log(`\nNEXT: fix each ❌ line in ${input} (only the system's components and their own options; Missing for a need nothing fits), then run ${CLI} --prototype ${input} again.\n`);
    return 1;
  }
  console.log(`✅ drawn: ${underRoot(ROOT, page)}`);
  const own = used.filter((u) => catalog.components?.[u]);
  if (own.length) console.log(`   the system's components: ${own.join(', ')}`);
  if (r.uses.length) {
    console.log('\n📓 WHAT THE DOCUMENTATION SAYS ABOUT WHAT THIS PROTOTYPE USES');
    for (const u of r.uses) console.log(`   • ${u.component}${u.uses.length ? ` (used for ${u.uses.map((x) => JSON.stringify(x)).join(', ')})` : ''}: ${u.rule}`);
  }
  if (r.differs.length) {
    console.log(`\n📐 DIFFERENT FROM THE PRODUCT'S OTHER PAGES  ${r.differs.length}`);
    for (const d of r.differs) console.log(`   • ${consistencyLine(d)}`);
  }
  if (seen?.screen) { console.log(''); for (const l of screenLines(seen.cmp, { ...seen, root: ROOT })) console.log(l); }
  else if (seen?.picture) console.log(`\n   picture of the page: ${underRoot(ROOT, seen.picture)}`);
  for (const l of fontLines(seen?.fonts, { family: sys.scales?.family, google: sys.fonts !== false })) console.log(`   ${l}`);
  if (seen?.a11y) { console.log(''); for (const l of a11yLines(seen.a11y)) console.log(l); }
  // The habits the browser review does not measure (page-quality.mjs): a card in a card, a destructive action in front,
  // a heading level skipped, a label that is only a placeholder, several alerts, sections all at one weight.
  const { habitFindings, fromComposition } = await import('./page-quality.mjs');
  let tree0 = null; try { tree0 = treeOf(raw); } catch { /* drawn: the tree is there */ }
  const habits = tree0 ? habitFindings(fromComposition(tree0), { templates: (sys.context?.templates ?? []).map((t) => t.name ?? t), ...(await import('./side-by-side.mjs')).heldPlacements(ROOT, cfg, { catalog: sys.catalog }) }).filter((f) => f.kind !== 'primary' && !(f.kind === 'heading' && seen?.review)) : [];
  if (habits.length) { console.log(`\n🎨 HABITS AGENTS FALL INTO  ${habits.length}`); for (const f of habits) console.log(`   ⚠️  ${f.message}`); }
  if (seen?.review && seen.review.score != null) {
    const v = seen.review;
    console.log(`\n🎨 DESIGN REVIEW  ${v.score}/10${v.findings.length ? '' : ': aligned, one spacing rhythm, one main action, a clear hierarchy, lines that read'}`);
    for (const l of visualLines(v)) console.log(`   ${l}`);
  }
  if (seen?.fit) {
    // A system component smaller than a finger at a phone's width is its own size, the same on every page: one line for
    // the audit, apart from what this page's composition can change.
    const f = seen.fit, own = f.findings.filter((x) => !systemTarget(x)), small = f.findings.filter(systemTarget);
    const lines = fitLines(own, { states: f.states });
    console.log(`\n📱 EVERY SIZE AND STATE  ${f.widths.join(', ')} · ${f.states.length} state${f.states.length === 1 ? '' : 's'} (${f.states.join(', ')}) · the words as written and 40% longer${lines.length ? `: ${lines.length} problem(s)` : ', all fit'}`);
    for (const l of lines) console.log(`   ${l}`);
    if (small.length) console.log(`   • the system's ${[...new Map(small.map((x) => [x.component, `${x.component} (${x.w}×${x.h}px)`])).values()].join(', ')} under 24px to tap on a phone: the component's own size, for the audit`);
    for (const l of sameDrawnLines(f.same ?? [])) console.log(`   ${l}`);
    if (f.pictures.length) console.log(`   pictures: ${f.pictures.map((p) => underRoot(ROOT, p)).join(', ')}`);
    // In the other browsers: only what differs from Chrome.
    const xb = f.browsers;
    if (xb?.tried?.length > 1) {
      const also = xb.tried.filter((l) => l !== 'Chrome');
      console.log(`   In ${also.join(' and ')} too: ${xb.lines.length ? `${xb.lines.length} problem(s) Chrome does not have` : 'the same as in Chrome'}`);
      for (const l of xb.lines) console.log(`   ${l}`);
      if (xb.pictures.length) console.log(`   their pictures: ${xb.pictures.map((p) => underRoot(ROOT, p)).join(', ')}`);
    }
    for (const x of xb?.refused ?? []) console.log(`   ⚠️  not tried: ${x}`);
  }
  // A page held against no designed screen is not a page that matches its design, and a width check that never ran
  // is not a page that fits: each one says which it is.
  for (const l of notRunLines([
    { label: '📏 AGAINST THE DESIGNED SCREEN', ran: !!seen?.screen, why: browserOff ?? (seen && !seen.screen ? NO_SCREEN : null) },
    { label: '♿ ACCESSIBILITY OF THE DRAWN PAGE', ran: !!seen?.a11y, why: browserOff },
    { label: '🎨 DESIGN REVIEW', ran: seen?.review?.score != null, why: browserOff },
    { label: '📱 EVERY SIZE AND STATE', ran: !!seen?.fit, why: browserOff },
  ])) console.log(`\n${l}`);
  const works = interactionLines(seen?.interactions ?? []);
  const tried = (seen?.interactions ?? []).length;
  if (tried) { console.log(`\n🖱  HOW IT WORKS  ${tried} tried in the browser${works.length ? '' : ', all as in a product'}`); for (const l of works) console.log(`   ${l}`); }
  else for (const l of notRunLines([{ label: '🖱  HOW IT WORKS', ran: false, why: browserOff ?? (seen ? unclicked(seen.interactions) : null) }])) console.log(`\n${l}`);
  const placed = seen?.cmp ? owedFromScreen(seen.cmp) : [];
  const gaps = groupLayout(mergeGaps({ [name]: r.gaps }));
  // What this page did to the flow it belongs to, without anybody asking for it: the designer is building a
  // journey, and a page that leads nowhere is their business now, not when they remember there is a command.
  for (const l of flowNowLines(ROOT, sys, name)) console.log(l);
  if (gaps.length) {
    console.log(`\n🧩 GAPS  ${gaps.length}  (what the design system would need; nothing was invented)`);
    for (const g of gaps) console.log(`   • ${gapLine(g)}`);
    // And written where the team reads documentation, not only here. A gap that lives in a prototype folder and a
    // chat never reaches the people who decide it: on the run this came from, they were drafted only after the owner
    // asked twice. Prepared by the check itself, marked as this prototype's; sent only with --commit, because the
    // intent layer is the team's repository and the engine never writes one unasked.
    const { gapDrafts, gapDraftLines } = await import('./gap-drafts.mjs');
    const drafted = gapDrafts(gaps, { components: Object.keys(sys.catalog?.components ?? {}), prototype: name });
    for (const l of gapDraftLines(drafted, { sent: false })) console.log(`   ${l}`);
    for (const l of repeatedSoFar(ROOT)) console.log(l);
    console.log(`   every prototype's gaps: ${slashed(join(OUT_DIR, 'prototypes', 'gaps.json'))}`);
  }
  const next = [
    r.uses.length ? 'Check each use above against what its component is for: a use the documentation rules out gets "standInFor" with the need, or a Missing box, and the prototype is drawn again.' : null,
    r.differs.length ? 'Make each 📐 line match the other pages, or tell the person why this page differs.' : null,
    placed.length ? `Make each ⚠️ line under 📏 match "${seen.screen.name}", or tell the person why this page differs from it.` : null,
    (seen?.a11y ?? []).some((i) => i.own) ? 'Fix each ⚠️ line under ♿ in the composition (a part or group with no name gets "name"; one main heading: a Text with as h1; a text colour that reads on its surface), or tell the person.' : null,
    (seen?.review?.findings ?? []).length ? 'Fix each ⚠️ line under 🎨 in the composition (one primary action, one spacing per arrangement, a heading style above its text, a narrower column) and draw it again until it scores 10, or tell the person why a line stays.' : null,
    (seen?.fit?.findings ?? []).filter((x) => !systemTarget(x)).length ? 'Fix each ⚠️ line under 📱 in the composition (a shorter label, Row wrap, Columns minWidth, fewer parts in a row) and draw it again, or tell the person; a line that happens only with longer words is for a translated product: tell the person.' : null,
    habits.length ? 'Fix each ⚠️ line under 🎨 HABITS in the composition (one surface, not a card in a card; the safe action the primary one; headings in order; a label that stays; one alert), or tell the person why it stays.' : null,
    works.length ? 'Fix each ⚠️ line under 🖱 in the composition ("opens" names the "id" of the part it opens), or tell the person.' : null,
    seen?.picture ? `Look at ${underRoot(ROOT, seen.picture)} before you answer.` : null,
    gaps.length ? `Tell the person each gap above as it is written: the design team decides them; never build one. Offer to send them to Figma as the design team's to do list (${CLI} --figma-edits writes it; applied only after a yes).` : null,
  ].filter(Boolean);
  console.log(`\nNEXT: open ${underRoot(ROOT, page)} to see it.${next.length ? ` ${next.join(' ')}` : ''}\n`);
  // Drawn, and not ready - the same rule a page of code is held to. A state the page owes is neither an error nor a
  // note: the page is worth looking at, and it is unfinished, so the run comes back unfinished.
  // Kept beside the composition too, so a prototype of either shape carries what the last check of it found.
  try {
    // The copy held to the content guidance the team wrote in its intent layer (content-guidance.mjs).
    let copy = { findings: [], lines: [] };
    try { const cg = await import('./content-guidance.mjs'); const { readIntentLayer } = await import('./intent-layer.mjs'); copy = cg.copyCheck(readIntentLayer(ROOT, cfg), cg.textsOfTree(treeOf(splitStates(raw).ui))); } catch { /* no intent layer: nothing to hold it to */ }
    if (copy.lines.length) console.log('\n' + copy.lines.join('\n'));
    const { checkRecord, writeCheck, checkLine, storeLines, widthResults, widthLine } = await import('./prototype-record.mjs');
    // A composition's check does not work out whose fault each mistake was (that reading is the page check's), so
    // the record carries them without a why rather than with a false one.
    // A grade proposed for each problem the review found, beside the reviewer's where one was given (review-severity.mjs).
    const owedHere = r.findings.filter((f) => f.level === 'owed').map((f) => ({ kind: f.state }));
    const graded = gradedProblems(ROOT, name, { visual: seen?.review, fit: (seen?.fit?.findings ?? []).filter((f) => !systemTarget(f)), states: seen?.fit?.states, owed: owedHere, interactions: works });
    const gl = gradeLines(graded, { prototype: input, cmd: CLI });
    if (gl.length) console.log(`\n${gl.join('\n')}`);
    const rec = checkRecord({ name, file: input, used: r.used ?? {}, items: [...r.findings.filter((f) => f.level === 'error').map((f) => ({ component: f.component ?? null, kind: f.kind ?? null, message: f.message })), ...copy.findings.map((f) => ({ component: f.component ?? null, kind: 'copy', message: f.message }))], gaps: r.gaps ?? [],
      owed: r.findings.filter((f) => f.level === 'owed').map((f) => ({ kind: f.state })), ok: r.ok && !r.counts.owed && !copy.findings.length, ...askOf(ROOT, args), widths: widthResults(seen?.fit), problems: graded, pretends: r.pretends });
    const at = writeCheck(ROOT, slashed(relative(ROOT, dirname(resolve(ROOT, input)))), rec);
    if (at) { console.log(`${checkLine(rec, slashed(relative(ROOT, at)))}`); if (rec.widths) console.log(widthLine(rec.widths)); for (const l of storeLines(ROOT, CLI)) console.log(l); }
  } catch { /* the report above said it all the same */ }

  if (r.counts.owed) {
    const owing = r.findings.filter((f) => f.level === 'owed');
    console.log(`❌ Not ready: ${owing.length} state${owing.length === 1 ? '' : 's'} the page owes (${owing.map((f) => f.state).join(', ')}).`);
    console.log(`NEXT: add ${owing.length === 1 ? 'it' : 'each one'} under "states" in ${input}, the parts that differ by their "id", or write "${owing[0].state}": "<why this page does not need it>", then run ${CLI} --prototype ${input} again.\n`);
    return 1;
  }
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(await runPrototype(process.cwd(), process.argv.slice(2)));
}
