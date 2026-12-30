// @ts-check
// code-capture.mjs - capture the code once, the way Figma is captured once.
//
// The Figma side of every run is a set of snapshots that all gates read. The code side used to be
// re-read inside each gate, each with its own text patterns. This module writes the code side as a
// snapshot too, `code.snapshot.json`, in the same spirit: every fact says where it came from and
// how sure the reading is.
//
// Readings (best source first):
//   • browser  - Chrome (via cdp.mjs) opens the theme and the built pages, switches into every mode
//                the way ds-config says the mode is switched, and reads what the browser resolved.
//                Runtime-injected tokens (CSS-in-JS, a stylesheet loaded by script) are seen too.
//   • static   - css-source.mjs parses the CSS with file and line, follows @import, and resolves
//                each mode by the real cascade (importance, specificity, source order).
// Confidence per fact: `verified` (both readings agree), `single-source` (only one reading was
// possible), `uncertain` (the readings disagree - a READING problem, never reported as a design
// difference), `not-read` (with the reason).
//
// Cached by content: the snapshot records a hash of every input; an unchanged project reuses it.
//
// CLI:  node code-capture.mjs [--force] [--no-browser] [--json]
//       (also: rms-design-system-engine --capture-code)
// Config (all optional): ds-config.json → codeReading: { browser: "auto" | "off", pages: [paths or URLs],
//                                                       out: ".design-system-engine-out/code.snapshot.json" }

import { controlCenterOf } from './old-names.mjs';
import { buildStamp, mayWrite } from './stamp.mjs';
import { appDir } from './code-roots.mjs';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve, dirname, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { allModes, breakpointModes, modeSwitchFor } from './mode-resolver.mjs';
import { loadCssSources, rootTokens, resolveVars, canonValue } from './css-source.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue, waitForDrawn } from './cdp.mjs';
import { captureComponents, staticComponentReading } from './component-capture.mjs';
import { createLocator, loadLocator, codeClassesIn } from './component-locator.mjs';
import { generatedLines } from './component-api.mjs';
import { apiReaderFor, captureApis, captureIcons, captureMarkup, renderedNesting, sourceNesting, mergeNesting, structureInputFiles, markupInputKey } from './structure-capture.mjs';
import { conceptOf } from './state-concepts.mjs';
import { inProgressNames } from './in-progress.mjs';   // work in progress is not drift
import { codeSnapshotPath } from './names.mjs';
import { staticBuild, serveStatic, storiesByComponent, pagesFor, spread, storyUrl, STORY_READY, variantOf, figmaPropertiesOf, isDefaultVariant } from './storybook-stories.mjs';
import { slashed } from './shown-path.mjs';

export const CAPTURE_VERSION = 5;   // 5: what a component is built from read by tag and import (built-from.mjs) · 4: each Storybook story measured as the Figma variant it shows · 3: each component's box-shadow, so an inside stroke drawn as an inset ring is seen
const ENGINE_DIR = dirname(fileURLToPath(import.meta.url));

// ── Inputs ────────────────────────────────────────────────────────────────────
// Theme CSS = the DS tokens. Pages = where the code actually renders: the built apps
// (paths.plugins, as Gate 16 resolves them), the generated controlCenter, and any extra
// codeReading.pages. A page that does not exist is simply not read.
// The shapes the capture passes around, said once so the type check (test/types-checked.test.mjs) reads a field
// under the wrong name as the mistake it is.
/** @typedef {{ label: string, path?: string, url?: string, generated?: boolean, ready?: string, story?: object }} CapturePage  a page the browser reading opens */
/** @typedef {{ page?: CapturePage, close?: Function, drawn?: number, why?: string, kind?: string }} HarnessPage  a page a framework harness serves, or why there is none */
/** @typedef {(...lines: any[]) => void} Log */

export function captureInputs(ROOT, cfg) {
  const themeEntries = [cfg.paths?.themeCSS ?? 'src/theme.css'].flat();
  const apps = cfg.paths?.plugins ?? [];
  const appSrc = cfg.paths?.pluginCSS ?? [];
  /** @type {CapturePage[]} */
  const pages = [];
  apps.forEach((app, i) => {
    const src = appSrc[i];
    const built = src ? src.replace(/\.src\.html$/, '.html') : `${appDir(cfg, app)}/ui.html`;
    pages.push({ label: app, path: built });
  });
  // The control center shows every component and state on one page, so it is the capture's first place
  // to measure. With a template configured, the capture builds its own private copy (never the
  // project's page); a configured template that is missing is reported with the one found nearby.
  const controlCenter = controlCenterPlan(ROOT, cfg);
  if (!controlCenter.generate) pages.push({ label: 'controlCenter', path: controlCenterOf(cfg)?.out ?? 'apps/control-center/index.html' });
  for (const p of cfg.codeReading?.pages ?? []) pages.push({ label: String(p), path: p });
  const present = pages.filter((p) => /^https?:\/\//.test(p.path) || existsSync(resolve(ROOT, p.path)));
  if (controlCenter.generate) present.push({ label: 'controlCenter', path: controlCenter.out, generated: true });
  return { themeEntries, pages: present, controlCenter };
}

// { generate, template, out, note } for the controlCenter. `out` is the private copy in .design-system-engine-out.
export function controlCenterPlan(ROOT, cfg) {
  const center = controlCenterOf(cfg);
  const outDir = dirname(codeSnapshotPath(cfg));
  if (!center?.template) return { generate: false, note: center ? null : 'no control center configured (ds-config.json → controlCenter.template)' };
  if (existsSync(resolve(ROOT, center.template))) return { generate: true, template: center.template, out: slashed(join(outDir, 'control-center.html')) };
  const found = findTemplates(ROOT);
  return { generate: false, template: center.template, note: `controlCenter template not found at ${center.template}${found.length ? ` (found ${found.join(', ')}: set ds-config.json → controlCenter.template)` : ''}` };
}
function findTemplates(ROOT) {
  const out = [];
  const walk = (dir, depth) => {
    if (depth > 4 || out.length >= 5) return;
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.name.startsWith('.') || ['node_modules', 'dist', 'build', 'coverage'].includes(e.name)) continue;
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p, depth + 1);
      else if (/\.template\.html?$/i.test(e.name)) out.push(slashed(relative(ROOT, p)));
    }
  };
  walk(ROOT, 0);
  return out;
}

function hashInputs(ROOT, cfg, files, pages, opts) {
  const h = createHash('sha256');
  h.update(`v${CAPTURE_VERSION}|${JSON.stringify(cfg.figma?.modes ?? null)}|${JSON.stringify(cfg.figma?.collections ?? null)}|${JSON.stringify(cfg.codeReading ?? null)}`);
  for (const f of ['code-capture.mjs', 'storybook-stories.mjs', 'react-harness.mjs', 'lit-harness.mjs', 'angular-harness.mjs', 'code-grammar.mjs', 'css-source.mjs', 'component-capture.mjs', 'component-locator.mjs', 'structure-capture.mjs', 'component-api.mjs', 'component-source.mjs', 'test-files.mjs', 'icon-source.mjs', 'markup-source.mjs', 'codeconnect-check.mjs', 'state-concepts.mjs', 'css-values.mjs']) { try { h.update(readFileSync(join(ENGINE_DIR, f))); } catch { /* engine file */ } }
  // Paths relative to the project: the same project read under another name (a Mac's /var and /private/var, a
  // symlinked folder, a moved checkout) has the same inputs.
  for (const extra of opts.extraFiles ?? []) { try { h.update(slashed(relative(ROOT, extra))); h.update(readFileSync(extra)); } catch { /* optional */ } }
  for (const key of opts.extraKeys ?? []) h.update(`|${key}`);
  for (const abs of [...files.map((f) => f.abs), ...pages.filter((p) => !/^https?:/.test(p.path) && !p.generated).map((p) => resolve(ROOT, p.path))].sort()) {
    try { h.update(slashed(relative(ROOT, abs))); h.update(readFileSync(abs)); } catch { /* vanished */ }
  }
  return h.digest('hex').slice(0, 16);
}

// ── Static reading ────────────────────────────────────────────────────────────
export function staticTokenReading(sources, modes) {
  const byMode = {};
  for (const mode of modes) {
    const vars = rootTokens(sources, mode);
    const out = {};
    for (const [name, decl] of vars) {
      const r = resolveVars(decl.value, vars);
      out[name] = { value: r.value, declared: decl.value, at: `${decl.file}:${decl.line}`, chain: r.chain, unresolved: r.unresolved };
    }
    byMode[mode.snapshotKey] = out;
  }
  return byMode;
}

// ── Browser reading ───────────────────────────────────────────────────────────
// Every custom property the page's stylesheets declare (CSSOM, including @import, <style> added by
// script and adopted sheets), plus any set directly on the root element, read from the root's
// computed style. Returns { vars: { name: value }, blocked: [sheet hrefs the page could not read] }.
export const READ_ROOT_VARS = `(() => {
  const names = new Set(); const blocked = [];
  const walk = (rules) => { for (const r of rules) {
    if (r.style) for (let i = 0; i < r.style.length; i++) { const p = r.style[i]; if (p.startsWith('--')) names.add(p); }
    if (r.styleSheet) { try { walk(r.styleSheet.cssRules); } catch { blocked.push(r.href || '(import)'); } }
    if (r.cssRules) { try { walk(r.cssRules); } catch { /* unreadable group */ } }
  } };
  for (const sh of [...document.styleSheets, ...(document.adoptedStyleSheets || [])]) {
    try { walk(sh.cssRules); } catch { blocked.push(sh.href || '(inline)'); }
  }
  const root = document.documentElement;
  for (let i = 0; i < root.style.length; i++) { const p = root.style[i]; if (p.startsWith('--')) names.add(p); }
  const cs = getComputedStyle(root);
  for (let i = 0; i < cs.length; i++) { const p = cs[i]; if (p.startsWith('--')) names.add(p); }
  const vars = {};
  for (const n of names) { const v = cs.getPropertyValue(n).trim(); if (v !== '') vars[n] = v; }
  return { vars, blocked };
})()`;

// The Figma breakpoint collection as widths to measure at: each mode's viewport/min-width (the
// smallest mode, usually 0, is measured at 375px, a phone). A sizing collection whose modes each set the viewport's
// width (Desktop and Phone) counts too. Empty when the file has no breakpoints.
export function breakpointWidths(ROOT, cfg) {
  let bp;
  try { bp = breakpointModes(JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'utf8'))); } catch { return []; }
  return Object.entries(bp).map(([name, t]) => {
    const w = parseFloat(t?.['viewport/min-width'] ?? t?.['viewport/width'] ?? '0') || 0;
    return { name, width: w > 0 ? w : 375 };
  }).sort((a, b) => a.width - b.width);
}

// How to put a page into a mode. Returns { media, viewport, apply, undo } or { unsupported }.
// The generated control center pins its own mode on <html data-color="…"> (its manual toggle), which
// turns the media-query theme off: there the switch also sets that attribute to the light or dark
// the mode stands for, or the page would be measured in light for every mode.
export function modeSwitch(mode, { controlCenter = false } = {}) {
  const sw = modeSwitchFor(mode);
  return controlCenter ? controlCenterSwitch(sw) : sw;
}
// The control center pins its own colour attribute: a switch that sets the colour scheme sets it too.
export function controlCenterSwitch(sw) {
  if (sw.unsupported) return sw;
  const scheme = sw.media?.find((f) => f.name === 'prefers-color-scheme')?.value;
  if (!scheme) return sw;
  const set = `(() => { const r = document.documentElement; if (!r.hasAttribute('data-color')) return; if (!r.hasAttribute('data-design-system-engine-color-was')) r.setAttribute('data-design-system-engine-color-was', r.getAttribute('data-color')); r.setAttribute('data-color', ${JSON.stringify(scheme)}); })()`;
  const reset = `(() => { const r = document.documentElement; if (!r.hasAttribute('data-design-system-engine-color-was')) return; r.setAttribute('data-color', r.getAttribute('data-design-system-engine-color-was')); r.removeAttribute('data-design-system-engine-color-was'); })()`;
  return { ...sw, apply: sw.apply ? `${sw.apply}; ${set}` : set, undo: sw.undo ? `${sw.undo}; ${reset}` : reset };
}


// A throwaway page holding only the theme CSS, so the browser resolves the theme alone. The files
// are inlined in cascade order (imports already come first), because Chrome treats a file://
// stylesheet as another origin and hides its rules from the page.
export function themePage(files) {
  const css = files.map((f) => f.text.replace(/@import\s[^;]*;/g, '')).join('\n').replace(/<\/style/gi, '<\\/style');
  return `<!doctype html><html><head><style>${css}</style></head><body></body></html>`;
}

// Open a page and wait for it to load, and for `ready` when the page says when it is drawn (a Storybook story, once
// Storybook has rendered it). Returns { targetId, sessionId } (sessionId null if it never loaded).
// A page that says when it is drawn is given a minute: a project's own build bundles its packages on the first visit.
// One of the engine's own drawings is waited for as long as it goes on loading: past a minute on a busy computer, its
// components were left unmeasured with nothing said.
export async function openLoaded(send, url, ready = null, { intervalMs = 50 } = {}) {
  const { targetId, sessionId } = await openPage(send, url);
  const ok = /__dseHarnessReady/.test(ready ?? '') ? await waitForDrawn(send, sessionId, { intervalMs }) : await waitForTrue(send, sessionId, 'document.readyState === "complete" && location.href !== "about:blank"' + (ready ? ` && (${ready})` : ''), { attempts: ready ? 1200 : 200, intervalMs: 50, tolerateErrors: true });
  if (!ok) { await send('Target.closeTarget', { targetId }).catch(() => {}); return { targetId, sessionId: null }; }
  return { targetId, sessionId };
}

// The stories of a Storybook built to files, served for the capture, as pages: one story of each component before a
// second of any, up to the cap, each named by its component and the state the team gave it.
// → { server, pages: [{ label, url, ready, story }], reached } | null
export async function storyPages(dir, { cap = 40 } = {}) {
  let index = null;
  for (const f of ['index.json', 'stories.json']) { try { index = JSON.parse(readFileSync(join(dir, f), 'utf8')); break; } catch { /* the other */ } }
  const by = storiesByComponent(index ?? {});
  const server = await serveStatic(dir).catch(() => null);
  if (!server) return null;
  const { pages } = pagesFor(Object.keys(by), by, server.url);
  const chosen = spread(pages, cap);
  return { server, reached: new Set(chosen.map((p) => p.component)).size,
    pages: chosen.map((p) => ({ label: `Storybook · ${p.component}${p.state ? ` · ${p.state}` : ''}`, url: storyUrl(server.url, p.id), ready: STORY_READY, story: { component: p.component, state: p.state, id: p.id } })) };
}

// The Figma variant a story shows, from the args it was drawn with and the component's Figma properties (the props
// snapshot): { label, isDefault, missing }, or null when Figma has no properties for it (nothing to hold it to).
export function storyVariantReader(ROOT, cfg) {
  let propsSnap = null;
  return (component, args) => {
    propsSnap ??= (() => { try { return JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json'), 'utf8')); } catch { return {}; } })();
    const properties = figmaPropertiesOf(component, propsSnap);
    if (!properties) return null;
    const v = variantOf(args ?? {}, properties, cfg);
    return { label: v.label, isDefault: isDefaultVariant(v.variant, properties), missing: v.missing };
  };
}

// A React system's components drawn with the project's own React (react-harness.mjs), as one page: each component in
// each of its Figma variants, with its hooks, context and portals run. Read after the control center, the apps and the
// stories and before the theme page, so a component drawn nowhere else is measured as React draws it, not from its
// JSX read as markup. None when the project has no React of its own, or no component is a .jsx or .tsx file.
// → { page: { label, url, ready }, close, drawn } | { why } | null
/** @returns {Promise<HarnessPage | null>} */
export async function reactPage(ROOT, cfg, names = [], classFor = /** @type {(name: string) => any} */ (() => null)) {
  if (cfg.codeReading?.harness === false || !names.length) return null;
  const { componentSourceFiles, resolveComponentFile, textReader, reactFile } = await import('./component-source.mjs');
  const read = textReader();
  const files = componentSourceFiles(ROOT, cfg).filter((f) => reactFile(f, /\.js$/.test(f) ? read(f) : ''));
  if (!files.length) return null;
  let propsSnap = {};
  try { propsSnap = JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json'), 'utf8')); } catch { /* the code's own variants */ }
  const locate = (n) => resolveComponentFile(n, { ROOT, cfg, files, read, classFor }).file;
  const { startReactHarness } = await import('./react-harness.mjs');
  const h = await startReactHarness(ROOT, cfg, names, { propsSnap, locate });
  if (!h.url) return { why: h.why };
  return { page: { label: 'React · components', url: h.url, ready: 'window.__dseHarnessReady === true' }, close: h.close, drawn: h.groups.length };
}

// A Lit, plain Web Components or Angular system's components drawn by its own build (lit-harness.mjs,
// angular-harness.mjs), one page each, as React's are: each component in each of its Figma variants, measured as its
// own framework draws it, so a run that builds no control center still measures them. A Lit component draws inside its
// shadow root, so once it has drawn the page's queries reach into open shadow roots, and every measurement finds its
// parts by the same selectors as on any other page. → [{ page, close, drawn, kind }] and { kind, why } for each that could not draw.
const CLASS_PAGES = [
  { kind: 'Lit', is: (k) => k === 'lit' || k === 'web component', start: async (...a) => (await import('./lit-harness.mjs')).startLitHarness(...a), deep: true },
  { kind: 'Angular', is: (k) => k === 'angular', start: async (...a) => (await import('./angular-harness.mjs')).startAngularHarness(...a) },
];
/** @returns {Promise<HarnessPage[]>} */
export async function classPages(ROOT, cfg, names = [], classFor = /** @type {(name: string) => any} */ (() => null)) {
  if (cfg.codeReading?.harness === false || !names.length) return [];
  const { componentSourceFiles, resolveComponentFile, textReader } = await import('./component-source.mjs');
  const { classKind } = await import('./class-components.mjs');
  const read = textReader();
  let propsSnap = {};
  try { propsSnap = JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json'), 'utf8')); } catch { /* the code's own variants */ }
  const out = [];
  for (const c of CLASS_PAGES) {
    const files = componentSourceFiles(ROOT, cfg).filter((f) => /\.(m?js|ts)$/.test(f) && c.is(classKind(f, read(f))));
    if (!files.length) continue;
    const locate = (n) => { const f = resolveComponentFile(n, { ROOT, cfg, files, read, classFor }).file; return f && files.includes(f) ? f : null; };
    const mine = names.filter((n) => locate(n));
    if (!mine.length) continue;
    const h = await c.start(ROOT, cfg, mine, { propsSnap, locate, ...(c.deep ? { deep: true } : {}) });
    if (!h.url) { out.push({ kind: c.kind, why: h.why }); continue; }
    out.push({ kind: c.kind, page: { label: `${c.kind} · components`, url: h.url, ready: 'window.__dseHarnessReady === true' }, close: h.close, drawn: h.groups.length });
  }
  return out;
}

export async function browserTokenReading(ROOT, { files, pages, modes, send, tmpDir }) {
  const result = { theme: {}, pages: {}, notRead: [] };
  {
    const targets = [];
    if (files.length) {
      const p = join(tmpDir, 'theme-page.html');
      writeFileSync(p, themePage(files));
      targets.push({ label: '(theme)', url: pathToFileURL(p).href, isTheme: true });
    }
    // The engine's control center (the private copy, or the project's page built from it) draws one view at a time for a
    // person, with shrunken card thumbnails; ?all draws every view and no thumbnail, as a capture needs. A page that
    // is not the engine's ignores the query.
    for (const pg of pages) targets.push({ label: pg.label, url: /^https?:/.test(pg.path) ? pg.path : pathToFileURL(resolve(ROOT, pg.path)).href + (pg.generated || pg.label === 'controlCenter' ? '?all' : '') });
    for (const t of targets) {
      const { targetId, sessionId } = await openLoaded(send, t.url);
      if (!sessionId) { result.notRead.push(`${t.label}: page did not load`); continue; }
      const perMode = {};
      for (const mode of modes) {
        const sw = modeSwitch(mode);
        if (sw.unsupported) { result.notRead.push(`${t.label} ${mode.snapshotKey}: ${sw.unsupported}`); continue; }
        await send('Emulation.setEmulatedMedia', { features: sw.media }, sessionId);
        if (sw.viewport) await send('Emulation.setDeviceMetricsOverride', { width: sw.viewport, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
        if (sw.apply) await send('Runtime.evaluate', { expression: sw.apply }, sessionId);
        const r = await send('Runtime.evaluate', { expression: READ_ROOT_VARS, returnByValue: true }, sessionId);
        perMode[mode.snapshotKey] = r.result?.value?.vars ?? {};
        // A sheet the page cannot open through the CSSOM (file:// is another origin) is still read:
        // its custom properties come through the root's computed style. Only counted, not an error.
        result.blockedSheets = (result.blockedSheets ?? 0) + (r.result?.value?.blocked?.length ?? 0);
        if (sw.undo) await send('Runtime.evaluate', { expression: sw.undo }, sessionId);
        if (sw.viewport) await send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
      }
      if (t.isTheme) result.theme = perMode; else result.pages[t.label] = perMode;
      await send('Target.closeTarget', { targetId });
    }
  }
  return result;
}

// Every DS component the project knows about, with its selector, a probe when the contract
// declares one, and the states its propertyMap maps (Figma option → selector).
export async function componentSpecs(ROOT, cfg) {
  let contract = {};
  const cp = resolve(ROOT, cfg.paths?.structureContract ?? 'structure-contract.mjs');
  if (existsSync(cp)) { try { contract = await import(pathToFileURL(cp).href); } catch { /* optional */ } }
  const CONTRACT = contract.CONTRACT ?? {}, SELECTORS = contract.COMPONENT_CSS_SELECTORS ?? {};
  const locator = createLocator(cfg, { contractSelectors: SELECTORS, codeClasses: codeClassesIn(ROOT, cfg) });
  let snapNames = [], snap = {};
  try { snap = JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json'), 'utf8')).components ?? {}; snapNames = Object.keys(snap); } catch { /* optional */ }
  const maxCombos = Number.isFinite(cfg.codeReading?.maxCombinations) ? cfg.codeReading.maxCombinations : 12;
  let propsSnap = {};
  try { propsSnap = JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json'), 'utf8')); } catch { /* optional */ }
  const names = [...new Set([...snapNames, ...Object.keys(CONTRACT), ...Object.keys(SELECTORS), ...Object.keys(cfg.componentSelectors ?? {})])];
  const probes = new Map();
  for (const a of [...(contract.RENDERED_ASSERTIONS ?? []), ...(contract.CROSS_PLUGIN_CONSISTENCY ?? [])]) {
    if (a?.probe && a.selector && !probes.has(a.selector)) probes.set(a.selector.replace(/\s+/g, ' ').trim(), a.probe);
  }
  const unbuilt = await inProgressNames(ROOT, cfg);
  // A React component with no probe in the contract: its own JSX, read as markup (jsx-markup.mjs), so a component the
  // pages do not show is drawn as the element it renders, with its children, not as a bare <div> of its class.
  const { componentSourceFiles, resolveComponentFile, textReader } = await import('./component-source.mjs');
  const { jsxMarkup } = await import('./jsx-markup.mjs');
  let sourceFiles = null;
  const read = textReader();
  // Each part a person named in Figma paired with the class its own file puts on it (part-pairing.mjs), as the
  // contract's anatomy pairs it: measured and traced in the browser like the parts the selector map names.
  const { pairParts, layerNames, partFacts } = await import('./part-pairing.mjs');
  let skel = {};
  try { skel = JSON.parse(readFileSync(resolve(ROOT, (await import('./figma-capture.mjs')).componentFiles(cfg).skeleton), 'utf8')); } catch { /* no capture of the layers */ }
  let allFiles = null;
  const pairedOf = (name) => {
    if (!skel[name]) return {};
    allFiles ??= componentSourceFiles(ROOT, cfg);
    const { file } = resolveComponentFile(name, { ROOT, cfg, files: allFiles, read, classFor: locator.classFor });
    if (!file) return {};
    try { return pairParts(layerNames(skel[name]), read(file), { ...partFacts(skel[name]), classFor: locator.classFor }); } catch { return {}; }
  };
  // The text style Figma sets each part in (part-pairing.mjs partFacts), compared with the part's own text in the browser.
  const stylesOf = (name) => (skel[name] ? partFacts(skel[name]).styles : {});
  const jsxProbe = (name) => {
    sourceFiles ??= componentSourceFiles(ROOT, cfg).filter((f) => /\.(jsx|tsx|js)$/.test(f));
    const { file } = resolveComponentFile(name, { ROOT, cfg, files: sourceFiles, read, classFor: locator.classFor });
    if (!file || !/\.(jsx|tsx|js)$/.test(file)) return null;
    try { return jsxMarkup(read(file), locator.classFor(name)); } catch { return null; }
  };
  return names.map((name) => {
    const selector = locator.selectorFor(name).replace(/\s+/g, ' ').trim();
    if (!probes.has(selector) && !unbuilt.has(name)) { const p = jsxProbe(name); if (p && /^<[a-z]/.test(p)) probes.set(selector, p); }
    const states = [];
    const defaults = defaultClassesByProp(propsSnap[name], CONTRACT[name]?.propertyMap, selector);
    for (const [figProp, mapping] of Object.entries(CONTRACT[name]?.propertyMap ?? {})) {
      if (!mapping || typeof mapping !== 'object') continue;
      // A property one of the component's own inputs draws (.toggle-input:checked + .toggle-track): each option is
      // that input ticked or not, set on the instance, so the option without :checked is measured unticked.
      const checks = checkedOptions(mapping);
      for (const [option, sel] of Object.entries(mapping)) {
        if (typeof sel !== 'string') continue;
        if (checks[option]) { states.push({ label: `${figProp}=${option}`, selector: sel, check: checks[option] }); continue; }
        // An option drawn by the bare component is a state of its own when Figma's default for that property adds a
        // class (Disabled=True is .field--off, Disabled=False the bare .field): it is measured with that
        // class taken off. Otherwise it is the instance as measured.
        if (sel.replace(/\s+/g, ' ').trim() === selector) {
          const d = defaults[figProp];
          if (d?.classes.length && String(option).toLowerCase() !== d.defaultValue) states.push({ label: `${figProp}=${option}`, selector: sel, remove: d.classes });
          continue;
        }
        states.push({ label: `${figProp}=${option}`, selector: sel });
      }
    }
    const children = (CONTRACT[name]?.children ?? []).map((c) => c?.cssSelector).filter((x) => typeof x === 'string' && x.trim());
    // The parts the contract's selector map names: where the font, radius, gap or ::before really live.
    const sm = SELECTORS[name] ?? {};
    const parts = Object.fromEntries([['font', sm.fontSel], ['radius', sm.radiusSel], ['gap', sm.gapSel], ['before', sm.beforeSel]]
      .filter(([, v]) => typeof v === 'string' && v.trim() && !/::/.test(v)).map(([k, v]) => [k, v.replace(/\s+/g, ' ').trim()]));
    // Named parts (the contract's children with a name and a selector), so the capture can say which
    // are visible in each state and variant.
    const childParts = (CONTRACT[name]?.children ?? []).filter((c) => c?.name && typeof c.cssSelector === 'string' && c.cssSelector.trim()).map((c) => ({ name: c.name, selector: c.cssSelector.replace(/\s+/g, ' ').trim() }));
    // The paired parts beside the selector map's: each its own kind (part-0, part-1), its Figma name kept beside it. A
    // part the structure contract already names is its, never measured twice.
    const named = new Set((CONTRACT[name]?.children ?? []).map((c) => c?.name).filter(Boolean));
    const partNames = {}, partStyles = {}, styles = stylesOf(name);
    Object.entries(pairedOf(name)).filter(([n]) => !named.has(n)).forEach(([n, sel], k) => { parts[`part-${k}`] = sel; partNames[`part-${k}`] = n; if (styles[n]) partStyles[`part-${k}`] = styles[n]; });
    return { name, selector, locatedBy: locator.sourceOf(name), probe: probes.get(selector) ?? null, states, children, parts, ...(Object.keys(partNames).length ? { partNames } : {}), ...(Object.keys(partStyles).length ? { partStyles } : {}), childParts, combos: variantCombos(snap[name], states, maxCombos), unbuilt: unbuilt.has(name),
      defaultClasses: defaultVariantClasses(propsSnap[name], CONTRACT[name]?.propertyMap, selector) };
  });
}

// A property whose options differ only by an input of the component being ticked: { [option]: { part, value } } for
// each option, the input's selector with true for the ticked one and false for the one that names the same element
// without it (True: '.toggle-input:checked + .toggle-track', False: '.toggle-track'). Else {}.
export function checkedOptions(mapping) {
  const out = {};
  const ticked = Object.entries(mapping ?? {}).map(([o, sel]) => [o, typeof sel === 'string' ? /^([^\s+~>]+):checked\s*(?:[+~>]\s*|\s+)(.+)$/.exec(sel.trim()) : null]).filter(([, m]) => m);
  if (ticked.length !== 1) return out;
  const [[on, m]] = ticked;
  const part = m[1], rest = m[2].trim();
  const off = Object.entries(mapping).filter(([o, sel]) => o !== on && typeof sel === 'string' && sel.replace(/\s+/g, ' ').trim() === rest.replace(/\s+/g, ' '));
  if (!off.length) return out;
  out[on] = { part, value: true };
  for (const [o] of off) out[o] = { part, value: false };
  return out;
}

// The classes that draw Figma's default variant, from the contract's propertyMap: each variant property's default
// option whose selector is the component's own with classes added (Type=negative → .badge.high gives ['high']). A
// state (:hover), a part (a descendant) or an option the map does not name adds nothing. The capture measures an
// instance with these classes on, so it compares Figma's default variant with the code's.
export function defaultVariantClasses(figmaProps, propertyMap, selector) {
  return [...new Set(Object.values(defaultClassesByProp(figmaProps, propertyMap, selector)).flatMap((d) => d.classes))];
}

// The same, per property of the contract's map: { [map key]: { defaultValue (lower case), classes } }.
export function defaultClassesByProp(figmaProps, propertyMap, selector) {
  const out = {};
  const own = String(selector ?? '').trim().split(/\s+/).pop();
  const base = new Set((own.match(/\.[\w-]+/g) ?? []).map((c) => c.slice(1)));
  const clean = (k) => String(k).split('#')[0].trim().toLowerCase();
  for (const [prop, def] of Object.entries(figmaProps?.properties ?? {})) {
    if (def?.type !== 'VARIANT' || def.defaultValue == null) continue;
    const [key, map] = Object.entries(propertyMap ?? {}).find(([k, v]) => clean(k) === clean(prop) && v && typeof v === 'object') ?? [];
    const sel = map && Object.entries(map).find(([o]) => o.toLowerCase() === String(def.defaultValue).toLowerCase())?.[1];
    if (typeof sel !== 'string' || /[:\s>+~[]/.test(sel.trim())) continue;
    const classes = (sel.match(/\.[\w-]+/g) ?? []).map((c) => c.slice(1));
    if (![...base].every((b) => classes.includes(b))) continue;
    out[key] = { defaultValue: String(def.defaultValue).toLowerCase(), classes: classes.filter((c) => !base.has(c)) };
  }
  return out;
}

// Figma variants that change two or more axes from the default variant, when every changed axis value
// has a selector in the contract's propertyMap: the capture puts them on together. At most
// maxCombos per component (codeReading.maxCombinations, default 12).
export function variantCombos(figma, states, maxCombos = 12) {
  if (!figma?.variants || !figma.defaultVariant) return [];
  const axes = (n) => Object.fromEntries(String(n).split(',').map((p) => p.split('=').map((x) => x.trim().toLowerCase())).filter((p) => p.length === 2));
  const bySel = new Map(states.map((st) => [st.label.replace(/\s+/g, '').toLowerCase(), st]));
  const def = axes(figma.defaultVariant);
  const out = [];
  for (const v of Object.keys(figma.variants)) {
    const diff = Object.entries(axes(v)).filter(([k, x]) => def[k] !== x);
    if (diff.length < 2) continue;
    const parts = diff.map(([k, x]) => { const st = bySel.get(`${k}=${x}`); return { label: `${k}=${x}`, selector: st?.selector, ...(st?.remove ? { remove: st.remove } : {}), ...(st?.check ? { check: st.check } : {}) }; });
    if (parts.some((p) => !p.selector)) continue;
    out.push({ name: v, parts });
    if (out.length >= maxCombos) break;
  }
  return out;
}

// ── Merge the readings into facts ─────────────────────────────────────────────
export function mergeTokenReadings({ staticByMode, browser, modes, browserNote }) {
  const tokens = {};
  const counts = { verified: 0, 'single-source': 0, uncertain: 0 };
  const names = new Set();
  for (const m of modes) {
    for (const n of Object.keys(staticByMode[m.snapshotKey] ?? {})) names.add(n);
    for (const n of Object.keys(browser?.theme?.[m.snapshotKey] ?? {})) names.add(n);
  }
  for (const name of [...names].sort()) {
    const entry = { modes: {} };
    for (const m of modes) {
      const st = staticByMode[m.snapshotKey]?.[name];
      const br = browser?.theme?.[m.snapshotKey]?.[name];
      if (st == null && br == null) continue;
      const fact = {};
      if (st && br != null) {
        const same = canonValue(st.value) === canonValue(br);
        fact.value = br;
        fact.confidence = same ? 'verified' : 'uncertain';
        if (!same) fact.readings = { browser: br, static: st.value };
      } else if (br != null) {
        fact.value = br; fact.confidence = 'single-source'; fact.readBy = 'browser';
      } else {
        fact.value = st.value; fact.confidence = 'single-source'; fact.readBy = 'static';
        if (browserNote) fact.why = browserNote;
      }
      if (st?.chain?.length) fact.alias = st.chain;   // the tokens this one points through, in order
      if (st?.unresolved?.length) fact.unresolved = st.unresolved;
      counts[fact.confidence]++;
      entry.modes[m.snapshotKey] = fact;
      if (st && !entry.declaredAt) entry.declaredAt = st.at;
    }
    // Apps that change a DS token: a real code fact (a local override), recorded per page.
    for (const [label, perMode] of Object.entries(browser?.pages ?? {})) {
      for (const m of modes) {
        const v = perMode[m.snapshotKey]?.[name];
        const base = entry.modes[m.snapshotKey]?.value;
        if (v != null && base != null && canonValue(v) !== canonValue(base)) ((entry.overriddenBy ??= {})[label] ??= {})[m.snapshotKey] = v;
      }
    }
    tokens[name] = entry;
  }
  // Tokens that only exist on a page (declared by an app, not the theme): recorded separately.
  const appTokens = {};
  for (const [label, perMode] of Object.entries(browser?.pages ?? {})) {
    for (const m of modes) for (const [n, v] of Object.entries(perMode[m.snapshotKey] ?? {})) {
      if (tokens[n]) continue;
      ((appTokens[n] ??= {})[label] ??= {})[m.snapshotKey] = v;
    }
  }
  return { tokens, appTokens, counts };
}

// Without a browser: each component's own base rule, read statically (single-source).
function staticComponents(specs, sources, modes, why) {
  const vars = rootTokens(sources, modes[0]);
  const out = {};
  for (const c of specs) {
    if (c.unbuilt) continue;
    const st = staticComponentReading(sources, c.selector, vars);
    if (!Object.keys(st).length) continue;
    out[c.name] = {
      selector: c.selector, locatedBy: c.locatedBy, instance: null, confidence: 'static-only',
      props: Object.fromEntries(Object.entries(st).map(([k, v]) => [k, { value: v.value, var: v.var ?? undefined, at: v.at, confidence: 'single-source', readBy: 'static', why }])),
    };
  }
  return out;
}

export function componentCoverage(specs, components, comp) {
  const built = specs.filter((c) => !c.unbuilt);
  const byInstance = {};
  let statesProduced = 0, statesListed = 0;
  const byConfidence = { verified: 0, 'single-source': 0, uncertain: 0 };
  for (const c of Object.values(components)) {
    const how = c.instance?.how ?? 'static';
    byInstance[how] = (byInstance[how] ?? 0) + 1;
    statesProduced += Object.keys(c.states ?? {}).length;
    statesListed += Object.keys(c.states ?? {}).length + (c.statesNotProduced ?? []).length;
    for (const p of Object.values(c.props ?? {})) if (byConfidence[p.confidence] != null) byConfidence[p.confidence]++;
  }
  return {
    known: built.length,
    captured: Object.keys(components).length,
    byInstance,
    missing: built.map((c) => c.name).filter((n) => !components[n]),
    notBuiltYet: specs.filter((c) => c.unbuilt).map((c) => c.name),
    states: { produced: statesProduced, listed: statesListed },
    props: byConfidence,
    notes: comp?.notes ?? [],
  };
}

export const nestingLabel = (n) => n.rendered && n.source ? 'rendered page + source' : n.rendered ? 'rendered page only' : n.source ? 'source only' : 'not read';

export function apiCoverage(api, note, sources) {
  const all = Object.values(api);
  const props = all.flatMap((a) => Object.values(a.props ?? {}));
  const by = (c) => props.filter((p) => p.confidence === c).length;
  return {
    components: all.filter((a) => a.file || Object.keys(a.props ?? {}).length).length,
    noFile: Object.entries(api).filter(([, a]) => !a.file && !Object.keys(a.props ?? {}).length).map(([n, a]) => `${n} (${a.how})`),
    props: { total: props.length, verified: by('verified'), 'single-source': by('single-source'), uncertain: by('uncertain') },
    sources: sources ?? [],
    ...(all.some((a) => a.generatedDiffers) ? { generated: generatedLines(Object.entries(api).map(([component, a]) => ({ component, differs: a.generatedDiffers }))) } : {}),
    ...(note ? { note } : {}),
  };
}

// ── Capture ───────────────────────────────────────────────────────────────────
// Everything the capture reads, and the content hash of it (the cache key). Shared by captureCode
// and readFreshSnapshot so both agree on what "unchanged" means.
async function prepareCapture(ROOT, cfg) {
  const outPath = resolve(ROOT, codeSnapshotPath(cfg));
  const modes = allModes(cfg);
  const { themeEntries, pages, controlCenter } = captureInputs(ROOT, cfg);
  const { files, missing, remote } = loadCssSources(ROOT, themeEntries);
  const locator = await loadLocator(ROOT, cfg);
  let figmaStructure = {};
  try { figmaStructure = JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json'), 'utf8')).components ?? {}; } catch { /* optional */ }
  const nodeIds = Object.fromEntries(Object.entries(figmaStructure).filter(([, v]) => v?.nodeId).map(([k, v]) => [k, v.nodeId]));
  const apiReader = apiReaderFor(ROOT, cfg, { classFor: locator.classFor, nodeIds });
  // A Storybook built to files: its index and its page, which names every script the build wrote, so a rebuilt
  // Storybook is read again (storybook-stories.mjs).
  const built = staticBuild(ROOT, cfg);
  const storyFiles = built ? ['index.json', 'stories.json', 'iframe.html'].map((f) => join(built, f)) : [];
  const extraFiles = [...storyFiles, ...new Set([cfg.paths?.structureContract ?? 'structure-contract.mjs', cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json', cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json', ...(cfg.paths?.pluginCSS ?? [])].map((p) => resolve(ROOT, p)).concat(structureInputFiles(ROOT, cfg, apiReader), controlCenter.template ? [resolve(ROOT, controlCenter.template)] : []))];
  const inputHash = hashInputs(ROOT, cfg, files, pages, { extraFiles, extraKeys: [markupInputKey(ROOT, cfg), [...(await inProgressNames(ROOT, cfg))].sort().join(',')] });
  return { outPath, modes, themeEntries, pages, controlCenter, files, missing, remote, locator, apiReader, inputHash, built };
}

// The saved code snapshot, only when it still describes the code as it is now (same inputs, same
// engine). Gates use it for facts only the capture has (the browser reading, rendered nesting);
// a missing or stale snapshot returns null and the gate keeps its own reading.
export async function readFreshSnapshot(ROOT, cfg) {
  const outPath = resolve(ROOT, codeSnapshotPath(cfg));
  if (!existsSync(outPath)) return null;
  let prev;
  try { prev = JSON.parse(readFileSync(outPath, 'utf8')); } catch { return null; }
  try { return prev._inputHash === (await prepareCapture(ROOT, cfg)).inputHash ? prev : null; } catch { return null; }
}

/** @param {string} ROOT @param {any} cfg @param {{ force?: boolean, browser?: boolean, log?: Log }} [opts] */
export async function captureCode(ROOT, cfg, { force = false, browser: wantBrowser = true, log = /** @type {Log} */ (() => {}) } = {}) {
  // The stylesheets that declare the tokens are what every value is measured against, so one of them gone is no note:
  // each token would read as undeclared and each component as different from Figma, for nothing the system did. The
  // engine's own file (the hosted stylesheets it merged) is taken again from where it took it; one a person named is
  // theirs, and the capture stops rather than measuring against nothing - the rule the empty capture below follows.
  {
    const t = await (await import('./token-css.mjs')).themeCssOnRun(ROOT, cfg);
    for (const l of t.lines) console.error(l);
    if (t.stop) process.exit(2);
  }
  const { outPath, modes, pages: plannedPages, controlCenter, files, missing, remote, locator, apiReader, inputHash, built } = await prepareCapture(ROOT, cfg);
  /** @type {CapturePage[]} */
  let pages = plannedPages;

  const browserOff = !wantBrowser || cfg.codeReading?.browser === 'off';
  const chromePath = browserOff ? null : findChrome({ playwright: true });
  const canBrowse = !!chromePath && typeof WebSocket !== 'undefined';
  const browserNote = browserOff ? 'browser reading switched off' : !chromePath ? 'Chrome not found (set CHROME_PATH)' : typeof WebSocket === 'undefined' ? 'Node >= 22 required for the browser reading' : null;

  if (!force && existsSync(outPath)) {
    try {
      const prev = JSON.parse(readFileSync(outPath, 'utf8'));
      // Reuse only a capture made the same way: a static-only capture is redone once a browser is available.
      if (prev._inputHash === inputHash && !!prev._sources?.browser === canBrowse) { log('code capture unchanged since last run (cache hit)'); return { snapshot: prev, outPath, cached: true }; }
    } catch { /* recapture */ }
  }

  // Build the private control center copy the capture measures (the browser reading only).
  const ccNotes = [];
  if (controlCenter.generate) {
    if (!canBrowse) pages = pages.filter((p) => !p.generated);
    else {
      try {
        const { generateControlCenter } = await import('./control-center-gen.mjs');
        await generateControlCenter(ROOT, cfg, { out: controlCenter.out });
      } catch (e) {
        pages = pages.filter((p) => !p.generated);
        ccNotes.push(`controlCenter not built: ${e.message.split('\n')[0]}`);
      }
    }
  } else if (controlCenter.note && controlCenterOf(cfg)) ccNotes.push(controlCenter.note);
  const staticByMode = staticTokenReading(files, modes);
  let browser = null, comp = null, nestingRendered = null;
  const notRead = [...ccNotes, ...missing.map((m) => `${m}: file not found`), ...remote.map((r) => `${r}: remote stylesheet (static reading skips it; the browser reads it)`)];
  const specs = await componentSpecs(ROOT, cfg);
  // Static sources for component rules: the theme plus every app's own CSS (<style> blocks).
  const appSources = loadCssSources(ROOT, cfg.paths?.pluginCSS ?? []).files;
  // And the styles a Lit, Web Components or Angular component writes in its own file (code-grammar.mjs classStyles),
  // where the rule its own build draws with is written.
  const classSources = await (async () => {
    const { componentSourceFiles, textReader } = await import('./component-source.mjs');
    const { classStyles } = await import('./code-grammar.mjs');
    const read = textReader(), out = [];
    for (const abs of componentSourceFiles(ROOT, cfg).filter((f) => /\.(m?js|ts)$/.test(f))) {
      const text = read(abs), st = classStyles(abs, text);
      if (st) out.push({ file: slashed(relative(ROOT, abs)), abs, text: st.text });
      // An Angular component's styleUrl files, read as written beside it.
      const urls = /@Component\s*\(\s*\{[\s\S]*?\bstyleUrls?\s*:\s*(\[[^\]]*\]|['"][^'"]+['"])/.exec(text)?.[1] ?? '';
      for (const m of urls.matchAll(/['"]([^'"]+\.(?:css|scss|sass|less))['"]/g)) { const f = resolve(dirname(abs), m[1]), css = read(f); if (css) out.push({ file: slashed(relative(ROOT, f)), abs: f, text: css }); }
    }
    return out;
  })().catch(() => []);
  const componentSources = [...files, ...appSources, ...classSources];
  if (canBrowse) {
    const tmpDir = join(dirname(outPath), '.tmp');
    mkdirSync(tmpDir, { recursive: true });
    let chrome = null, storyServer = null, reactServer = null;
    /** @type {HarnessPage[]} */
  const classServers = [];
    try {
      chrome = await launchChrome(chromePath, { tmpPrefix: 'code-capture-' });
      const cdp = await connectCDP(chrome.wsUrl);
      try {
        // A generated control center is a view of the DS (with its own mode toggle), not an app: its tokens are not app facts.
        browser = await browserTokenReading(ROOT, { files, pages: pages.filter((p) => !p.generated), modes, send: cdp.send, tmpDir });
        notRead.push(...browser.notRead);
        // Components: the control center first (every component and state on one page), then the apps;
        // the theme-only page last, as a clean place for probes and bare elements.
        const ordered = [...pages].sort((a, b) => Number(b.label === 'controlCenter') - Number(a.label === 'controlCenter'));
        /** @type {CapturePage[]} */
        let compPages = ordered.map((p) => ({ label: p.label, generated: !!p.generated, url: /^https?:/.test(p.path) ? p.path : pathToFileURL(resolve(ROOT, p.path)).href + (p.generated || p.label === 'controlCenter' ? '?all' : '') }));
        // A Storybook built to files: each story is a page that draws its component in one state, with the team's own
        // content and script, after the control center and the apps and before the theme page. A component found nowhere
        // else is measured on its story, and a state a story draws is measured as drawn rather than forced on.
        const stories = built ? await storyPages(built, { cap: cfg.codeReading?.storyPages ?? 40 }) : null;
        if (stories?.pages.length) {
          storyServer = stories.server;
          compPages = [...compPages.filter((p) => p.label !== '(theme)'), ...stories.pages, ...compPages.filter((p) => p.label === '(theme)')];
          log(`${stories.pages.length} Storybook ${stories.pages.length === 1 ? 'story' : 'stories'} of ${stories.reached} component${stories.reached === 1 ? '' : 's'} read as pages (${slashed(relative(ROOT, built)) || '.'})`);
        } else stories?.server?.close();
        // A React system: its components as its own React draws them, before the theme page.
        const react = /** @type {HarnessPage | null} */ (await reactPage(ROOT, cfg, specs.filter((c) => !c.unbuilt).map((c) => c.name), locator.classFor).catch((e) => ({ why: String(e?.message ?? e).split('\n')[0] })));
        if (react?.page) {
          reactServer = react;
          compPages = [...compPages.filter((p) => p.label !== '(theme)'), react.page, ...compPages.filter((p) => p.label === '(theme)')];
          log(`${react.drawn} component${react.drawn === 1 ? '' : 's'} drawn with the project's own React`);
        } else if (react?.why) notRead.push(`React components not drawn with the project's React: ${react.why}`);
        // A Lit, Web Components or Angular system: its components as its own build draws them, before the theme page too.
        for (const x of /** @type {HarnessPage[]} */ (await classPages(ROOT, cfg, specs.filter((c) => !c.unbuilt).map((c) => c.name), locator.classFor).catch((e) => [{ kind: 'Lit or Angular', why: String(e?.message ?? e).split('\n')[0] }]))) {
          if (!x.page) { notRead.push(`${x.kind} components not drawn with the project's ${x.kind}: ${x.why}`); continue; }
          classServers.push(x);
          compPages = [...compPages.filter((p) => p.label !== '(theme)'), x.page, ...compPages.filter((p) => p.label === '(theme)')];
          log(`${x.drawn} component${x.drawn === 1 ? '' : 's'} drawn with the project's own ${x.kind}`);
        }
        if (!compPages.length && files.length) {
          const tp = join(tmpDir, 'theme-page.html');
          if (existsSync(tp)) compPages.push({ label: '(theme)', url: pathToFileURL(tp).href });
        }
        comp = await captureComponents({
          send: cdp.send, on: cdp.on, pages: compPages, modes, modeSwitch,
          components: specs.filter((c) => !c.unbuilt),
          staticSources: componentSources,
          staticRootVars: rootTokens(componentSources, modes[0]),
          openPage: (url, ready) => openLoaded(cdp.send, url, ready),
          breakpoints: breakpointWidths(ROOT, cfg),
          stateConcept: (label) => conceptOf(label, cfg),
          visual: cfg.codeReading?.visual === true,
          // Each component in every mode and state as a picture (code-pictures.mjs), held to its own last build.
          pictures: cfg.codeReading?.pictures === true,
          // A story's args as the Figma variant they show (storybook-stories.mjs), so each story is measured as that variant.
          storyVariant: storyVariantReader(ROOT, cfg),
        });
        const nest = await renderedNesting({ send: cdp.send, pages: compPages, specs, openLoaded });
        nestingRendered = nest.rendered;
        notRead.push(...nest.notRead);
      } finally { cdp.close(); }
    } catch (e) { notRead.push(`browser reading failed: ${e.message.split('\n')[0]}`); }
    finally { chrome?.kill(); await storyServer?.close(); await reactServer?.close?.(); for (const x of classServers) await x.close?.(); try { rmSync(tmpDir, { recursive: true, force: true }); } catch { /* best effort */ } }
  } else if (browserNote) notRead.push(`browser reading skipped: ${browserNote}`);

  const { tokens, appTokens, counts } = mergeTokenReadings({ staticByMode, browser, modes, browserNote: browser ? null : browserNote });
  const components = comp?.components ?? staticComponents(specs, componentSources, modes, browserNote);
  // The instance images (codeReading.visual), written beside the snapshot for the visual diff.
  const visualDir = join(dirname(outPath), 'visual', 'code');
  rmSync(visualDir, { recursive: true, force: true });
  for (const [name, c] of Object.entries(components)) {
    if (!c.visual?.data) continue;
    mkdirSync(visualDir, { recursive: true });
    const file = join(visualDir, `${name.replace(/[^\w.-]+/g, '_')}.png`);
    writeFileSync(file, Buffer.from(c.visual.data, 'base64'));
    c.visual = { file: slashed(relative(ROOT, file)), width: c.visual.width, height: c.visual.height, scale: 2, background: c.visual.background, text: c.visual.text ?? [] };
  }
  // The pictures of every mode and state (codeReading.pictures), written beside the snapshot with what drew them, never
  // into it: a picture per component, state and mode is the heaviest thing a capture makes (code-pictures.mjs).
  {
    const { writePictures } = await import('./code-pictures.mjs');
    writePictures(ROOT, dirname(outPath), components, comp?.drew ?? null);
  }
  const compCoverage = componentCoverage(specs, components, comp);
  const { api, note: apiNote, sources: apiSources } = captureApis(ROOT, specs, apiReader);
  const icons = captureIcons(ROOT, cfg);
  const markup = captureMarkup(ROOT, cfg);
  const nesting = mergeNesting(nestingRendered ?? {}, sourceNesting(specs.filter((s) => !s.unbuilt), apiReader, locator.classFor, { ROOT, cfg }));
  if (!nestingRendered) notRead.push(`nesting from the rendered page not read${browserNote ? ` (${browserNote})` : ''}: source reading only`);
  const snapshot = {
    _captured: new Date().toISOString(),
    _captureVersion: CAPTURE_VERSION,
    _inputHash: inputHash,
    _sources: {
      theme: files.map((f) => f.file),
      pages: browser ? ['(theme)', ...Object.keys(browser.pages)] : [],
      browser: browser ? slashed(relative(ROOT, chromePath)).startsWith('..') ? chromePath : slashed(relative(ROOT, chromePath)) : null,
      modes: modes.map((m) => ({ key: m.snapshotKey, switch: m.cssSelector })),
    },
    _coverage: {
      tokens: Object.keys(tokens).length,
      byConfidence: counts,
      appTokens: Object.keys(appTokens).length,
      components: compCoverage,
      api: apiCoverage(api, apiNote, apiSources),
      icons: { symbols: Object.keys(icons).length, unused: Object.values(icons).filter((i) => i.usedAt && !i.usedAt.length).length },
      markup: { apps: Object.keys(markup).filter((k) => !k.startsWith('_')).length, classesFrom: markup._classes.from },
      nesting: { components: Object.keys(nesting).length, rendered: !!nestingRendered, source: !!apiReader },
      controlCenter: controlCenter.generate && pages.some((p) => p.generated) ? { built: true, template: controlCenter.template } : { built: false, ...(controlCenter.note ? { note: controlCenter.note } : {}) },
      notRead,
    },
    tokens,
    appTokens,
    components,
    api,
    icons,
    markup,
    nesting,
  };
  // What it was read from. A snapshot of newer code on disk stays: this run uses its own reading, unsaved.
  snapshot._built = buildStamp(ROOT);
  const may = mayWrite(outPath, snapshot._built, { ROOT, label: slashed(relative(ROOT, outPath)) });
  if (!may.ok) { log(may.line); return { snapshot, outPath, cached: false, kept: may.line }; }
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(snapshot, null, 2) + '\n');
  return { snapshot, outPath, cached: false };
}

// ── Report ────────────────────────────────────────────────────────────────────
export function captureSummary(snapshot, outPath, ROOT) {
  const c = snapshot._coverage ?? {};
  const b = c.byConfidence ?? {};
  const lines = [];
  lines.push(`Code capture → ${slashed(relative(ROOT, outPath))}`);
  lines.push(`  tokens      ${c.tokens ?? 0} read in ${(snapshot._sources?.modes ?? []).length} mode(s)` +
    `  ·  ${b.verified ?? 0} verified · ${b['single-source'] ?? 0} single-source · ${b.uncertain ?? 0} uncertain`);
  if (c.appTokens) lines.push(`  app tokens  ${c.appTokens} declared by an app, not the theme`);
  const over = Object.entries(snapshot.tokens ?? {}).filter(([, t]) => t.overriddenBy).length;
  if (over) lines.push(`  overrides   ${over} DS token(s) changed by an app`);
  const cc = c.components;
  if (cc) {
    const LABEL = { found: 'found on a page', 'isolated-copy': 'a page usage, copied without its extra classes', 'hidden-copy': 'hidden on the page (measured as a copy)', probe: 'from a contract probe', bare: 'bare element (low confidence)', static: 'static only' };
    const inst = Object.entries(cc.byInstance ?? {}).map(([k, v]) => `${v} ${LABEL[k] ?? k}`).join(' · ');
    lines.push(`  components  ${cc.captured}/${cc.known} captured  ·  ${inst}`);
    lines.push(`  values      ${cc.props.verified} verified · ${cc.props['single-source']} single-source · ${cc.props.uncertain} uncertain`);
    if (cc.states.listed) lines.push(`  states      ${cc.states.produced}/${cc.states.listed} produced and measured`);
    if (cc.missing.length) lines.push(`  not found   ${cc.missing.join(', ')}`);
  }
  const ap = c.api;
  if (ap?.note) lines.push(`  props       not read: ${ap.note}`);
  else if (ap) {
    lines.push(`  props       ${ap.props.total} prop(s) on ${ap.components} component(s)  ·  ${ap.props.verified} verified · ${ap.props['single-source']} single-source · ${ap.props.uncertain} uncertain`);
    if (ap.sources.length) lines.push(`  read from   ${ap.sources.join(' · ')} · text patterns`);
    // Where a generated description of the components and their code do not say the same (component-api.mjs).
    if (ap.generated?.sure.length) { lines.push(`  out of date ${ap.generated.sure.length} place(s) where a generated file and the code disagree (the code is used):`); for (const l of ap.generated.sure) lines.push(`    · ${l}`); }
    if (ap.generated?.unsure.length) { lines.push(`  not sure    ${ap.generated.unsure.length} place(s) the code could not settle (the generated file is used):`); for (const l of ap.generated.unsure) lines.push(`    · ${l}`); }
    if (ap.noFile.length) lines.push(`  no file     ${ap.noFile.slice(0, 8).join(', ')}${ap.noFile.length > 8 ? ` … +${ap.noFile.length - 8}` : ''}`);
  }
  if (c.icons) lines.push(`  icons       ${c.icons.symbols} symbol(s)${c.icons.unused ? `  ·  ${c.icons.unused} with no literal use` : ''}`);
  if (c.markup) lines.push(`  markup      ${c.markup.apps} app(s) fingerprinted  ·  DS classes from ${c.markup.classesFrom === 'config' ? 'ds-config' : c.markup.classesFrom === 'snapshot' ? 'the saved markup snapshot' : 'nowhere (not set)'}`);
  if (c.nesting) lines.push(`  nesting     ${c.nesting.components} component(s)  ·  ${nestingLabel(c.nesting)}`);
  lines.push(`  read by     ${snapshot._sources?.browser ? 'browser + static CSS' : 'static CSS only'}`);
  const unc = Object.entries(snapshot.tokens ?? {}).flatMap(([n, t]) => Object.entries(t.modes).filter(([, f]) => f.confidence === 'uncertain').map(([m, f]) => `${n} (${m}): browser ${f.readings.browser} · CSS ${f.readings.static}`));
  if (unc.length) {
    lines.push(`  couldn't read reliably (the two readings disagree, so nothing is claimed about the design):`);
    for (const u of unc.slice(0, 15)) lines.push(`    · ${u}`);
    if (unc.length > 15) lines.push(`    · … ${unc.length - 15} more in the snapshot`);
  }
  for (const n of (c.notRead ?? []).slice(0, 10)) lines.push(`  not read    ${n}`);
  return lines.join('\n');
}

// ── CLI ───────────────────────────────────────────────────────────────────────
// Never awaited as the file loads: a module read as it works (its rules, its page) can lead back here by its own imports,
// and one that waits for this file while this file waits for it ends the run with nothing read.
async function main() {
  const ROOT = process.cwd();
  let cfg;
  try { cfg = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); }
  catch { console.error('❌ ds-config.json not found at project root.'); process.exit(1); }
  const argv = process.argv.slice(2);
  const { snapshot, outPath, cached } = await captureCode(ROOT, cfg, { force: argv.includes('--force'), browser: !argv.includes('--no-browser') });
  if (argv.includes('--json')) { process.stdout.write(JSON.stringify(snapshot, null, 2) + '\n'); process.exit(0); }
  console.log('\n' + captureSummary(snapshot, outPath, ROOT) + (cached ? '\n  (unchanged since the last capture)' : '') + '\n');
  // --compare: the same facts side by side with the Figma snapshots (calibration, and the neutral
  // comparison the authoring model builds on). Written in full to .design-system-engine-out/code-vs-figma.json.
  if (argv.includes('--compare')) {
    const { compareCapture, compareReport } = await import('./capture-compare.mjs');
    const readJSON = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
    const r = await compareCapture(ROOT, cfg, snapshot, { readJSON });
    writeFileSync(join(dirname(outPath), 'code-vs-figma.json'), JSON.stringify(r, null, 2) + '\n');
    console.log(compareReport(r) + `\n  full list → ${slashed(relative(ROOT, join(dirname(outPath), 'code-vs-figma.json')))}\n`);
  }
  // An empty capture is a failure, never a quiet pass (the same rule Gate 1 applies to Figma data).
  if (!snapshot._coverage?.tokens) { console.error('❌ The code capture read no tokens at all. Check paths.themeCSS in ds-config.json.'); process.exit(1); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
