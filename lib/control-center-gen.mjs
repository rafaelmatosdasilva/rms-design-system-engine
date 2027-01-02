// control-center-gen.mjs — generate the living controlCenter HTML from the design system.
//
// The control center is a GENERATED VIEW over canonical sources — nothing is hand-kept.
// A template (structure + per-component render patterns, DS-specific, private)
// carries `{{markers}}`; this generator fills each marker with data gathered LIVE
// from Figma + code, then writes the HTML. Because it only ever renders what the
// DS actually contains, the control center can never drift from — or invent — anything
// the system doesn't have (the same guarantee the docs-truth gate checks).
//
// Sources gathered:
//   • THEME_CSS  — paths.themeCSS (the real tokens), with its dark @media guarded
//                  to :root:not([data-color]) so the manual mode toggle wins.
//   • ICON_SHEET — the DS icon <symbol> set, from a built plugin ui.html.
//   • USAGE      — which plugins use each component (scanned from plugin source).
//   • DOCS_CODE  — per-component code notes, from the design-intent layer.
//   • DOCS       — Figma component descriptions/annotations, from design-intent.
//
// Config (ds-config.json → controlCenter):
//   { template: "<path to .template.html>", out: "<path to write index.html>",
//     iconSource: "<plugin ui.html to lift the icon sheet from>" }
//
// Exit 0 on success. Never throws into the audit — callers wrap it.

import { controlCenterOf } from './old-names.mjs';
import { buildStamp, mayWrite, stampMeta } from './stamp.mjs';
import { usedClasses } from './class-use.mjs';
import { appDir } from './code-roots.mjs';
import { codeType, typeByWidth } from './code-type.mjs';
import { depthLayers } from './depth-layers.mjs';
import { depthScene } from './depth-scene.mjs';
import { codeSizeCSS, modeRootCSS, scopeView, attrModeCSS, colourAttrMode, modeScopes, innerPart, angularEnterLeave, hostMotion } from './control-center-data.mjs';
import { readFileSync, writeFileSync, existsSync, mkdirSync, unlinkSync, readdirSync, statSync, rmSync, cpSync } from 'fs';
import { findIconFolder, folderSymbols } from './icon-folder.mjs';
import { codeBreakpoints, ownSources, packageIcons, packagePictograms, packageColours, packageMotion, packageBreakpoints, packageRadii, packageType, systemTitle } from './system-packages.mjs';
import { looseStructure, looseStructureLine } from './structure-file.mjs';
import { join, dirname, resolve, relative, basename, sep } from 'path';
import { pathToFileURL, fileURLToPath } from 'url';
import { spawnSync, spawn } from 'child_process';
import { homedir } from 'os';
import { OUT_DIR, defaultPage } from './names.mjs';
import { storesOf, THEMES_DIR } from './stores.mjs';
import { systemSlug, readThemes, editorData } from './theme-editor.mjs';
import { catalogOf, specimenPlan } from './specimen.mjs';
import { writeControlCenter, writeMachine, STORYBOOK_DIR } from './control-center-files.mjs';
import { mark } from './timing.mjs';
import { ENGINE_TEMPLATE, readTemplate } from './control-center-template.mjs';
import { slashed, underRoot } from './shown-path.mjs';
import { withPictures } from './drawn-pictures.mjs';

// A story's or a test's file: the system's own code, never what it ships.

const ENGINE_DIR = dirname(fileURLToPath(import.meta.url));

// The Storybook a team hosts at its own address (ds-config.json → storybook.url), as the base its stories load from,
// ending in a slash: an http or https address only. → string | null
export function hostedStorybook(cfg = {}) {
  const u = String(cfg.storybook?.url ?? '').trim(); if (!u) return null;
  let url; try { url = new URL(u); } catch { return null; }
  if (!/^https?:$/.test(url.protocol)) return null;
  url.search = ''; url.hash = ''; url.pathname = url.pathname.replace(/\/(index|iframe)\.html$/, '/').replace(/\/?$/, '/');
  return url.href;
}
// Its index, read from its address (index.json, stories.json before Storybook 7). Unreachable: none, said once, and the
// Playground draws as it always did.
async function readHostedIndex(base) {
  for (const file of ['index.json', 'stories.json']) {
    try { const r = await fetch(base + file, { signal: AbortSignal.timeout(15000) }); if (r.ok) return await r.json(); } catch { /* the next, or none */ }
  }
  console.error(`⚠️  Storybook at ${base} could not be read (no index.json there): the Playground draws each component as it always did.`);
  return null;
}
// The engine's own template, used when the project has none (ds-config.json → controlCenter.template wins): its frame, with
// its parts under templates/control-center/ (control-center-template.mjs joins them).
export { ENGINE_TEMPLATE } from './control-center-template.mjs';
// Each component's Storybook tags, read from its contract for its stage: kept beside the component, never written into
// the page.
const STORY_TAGS = new WeakMap();

// ── DS-derived colour-mode CSS ────────────────────────────────────────────────
// The DS expresses colour mode ONLY as @media (prefers-color-scheme: dark). The
// controlCenter needs a MANUAL, per-component toggle, so we derive [data-color] rules
// straight from those @media blocks - nothing is hand-copied and no value is
// invented. Each @media block is ALSO gated to :root:not([data-color]) so the
// manual toggle always wins over the OS preference (and a per-component override
// wins over the global one, because [data-color] custom properties inherit from
// the nearest scope). Colour vars are chosen by transitive closure over the
// dark-overridden primitives, which excludes the size/typography axes so a
// colour scope never fights the [data-size] axis.
function _matchBlock(s, openIdx) {
  let d = 0;
  for (let i = openIdx; i < s.length; i++) {
    const c = s[i];
    if (c === '{') d++;
    else if (c === '}') { d--; if (d === 0) return { body: s.slice(openIdx + 1, i), end: i }; }
  }
  return { body: s.slice(openIdx + 1), end: s.length };
}
function _declMap(body) {
  const m = {};
  body.replace(/\/\*[\s\S]*?\*\//g, '').split(';').forEach((d) => {
    const c = d.indexOf(':'); if (c < 0) return;
    const k = d.slice(0, c).trim(), v = d.slice(c + 1).trim();
    if (k.startsWith('--')) m[k] = v;
  });
  return m;
}
function _balanceCSS(s) {
  // Make CSS brace-balanced by DROPPING stray top-level `}` (a DS token file may
  // carry an orphan brace) and closing any unclosed blocks. String- and comment-
  // aware (a `content: "}"` or a brace in a comment must not count). Unlike a
  // trailing-strip, this removes the stray close AT ITS POSITION, so a mid-file
  // orphan does not cost a real closing brace of the last rule.
  let out = '', depth = 0, inC = false, inS = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i], n = s[i + 1];
    if (inC) { out += c; if (c === '*' && n === '/') { out += n; i++; inC = false; } continue; }
    if (inS) { out += c; if (c === inS) inS = null; continue; }
    if (c === '/' && n === '*') { out += c + n; i++; inC = true; continue; }
    if (c === '"' || c === "'") { out += c; inS = c; continue; }
    if (c === '{') { depth++; out += c; continue; }
    if (c === '}') { if (depth === 0) continue; depth--; out += c; continue; } // drop stray top-level close
    out += c;
  }
  if (depth > 0) out += '\n' + '}'.repeat(depth);   // close any still-open blocks
  return out;
}
function _mediaRules(inner) {
  const clean = inner.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = []; let i = 0;
  while (i < clean.length) {
    const open = clean.indexOf('{', i); if (open < 0) break;
    const sel = clean.slice(i, open).trim();
    const { body, end } = _matchBlock(clean, open);
    if (sel) out.push({ sel, body: body.trim() });
    i = end + 1;
  }
  return out;
}
export function deriveModeCSS(raw) {
  const rootHead = raw.search(/:root\s*\{/);
  // A theme of light-dark() values with no :root block of its own (written on html, or on a class) still follows the
  // colour scheme, which each scope sets.
  if (rootHead < 0) return /\blight-dark\(/.test(raw) ? `${raw}\n  [data-color="light"] { color-scheme: light; }\n  [data-color="dark"] { color-scheme: dark; }\n` : raw;
  const baseMap = _declMap(_matchBlock(raw, raw.indexOf('{', rootHead)).body);
  const baseOrder = Object.keys(baseMap);

  const darkMap = {}; const compRules = [];
  let out = '', last = 0;
  const re = /@media\s*\(prefers-color-scheme:\s*dark\)\s*/g; let m;
  while ((m = re.exec(raw))) {
    const open = raw.indexOf('{', m.index);
    const { body, end } = _matchBlock(raw, open);
    const gated = _mediaRules(body).map((r) => {
      const sel = r.sel === ':root' ? ':root:not([data-color])' : ':root:not([data-color]) ' + r.sel;
      if (r.sel === ':root') Object.assign(darkMap, _declMap(r.body));
      else compRules.push(r);
      return '    ' + sel + ' { ' + r.body + ' }';
    }).join('\n');
    out += raw.slice(last, m.index) + '@media (prefers-color-scheme: dark) {\n' + gated + '\n  }';
    last = end + 1; re.lastIndex = end + 1;
  }
  out += raw.slice(last);

  // The DS token file must inject as BALANCED CSS: the manual [data-color] blocks
  // we append have to sit at the top level. A DS file can carry an orphan brace
  // (harmless standalone - the browser discards a stray top-level `}` - but when
  // content follows, an unmatched brace swallows the next rule). Normalise it.
  out = _balanceCSS(out);

  // transitive closure: dark-overridden primitives + everything referencing them
  const color = new Set(Object.keys(darkMap));
  for (let grew = true; grew; ) {
    grew = false;
    for (const k of baseOrder) {
      if (color.has(k)) continue;
      const refs = [...String(baseMap[k]).matchAll(/var\(\s*(--[a-zA-Z0-9-]+)/g)].map((x) => x[1]);
      if (refs.some((r) => color.has(r))) { color.add(k); grew = true; }
    }
  }
  const order = baseOrder.filter((k) => color.has(k)).concat([...color].filter((k) => !(k in baseMap)));
  const light = order.map((k) => '    ' + k + ': ' + (baseMap[k] ?? darkMap[k]) + ';').join('\n');
  const dark  = order.map((k) => '    ' + k + ': ' + (darkMap[k] ?? baseMap[k]) + ';').join('\n');
  const comp  = compRules.map((r) => '  [data-color="dark"] ' + r.sel + ' { ' + r.body + ' }').join('\n');

  // A theme of light-dark() values follows the colour scheme: each scope sets it, so a Dark preview draws its dark.
  const scheme = /\blight-dark\(/.test(raw) ? '  [data-color="light"] { color-scheme: light; }\n  [data-color="dark"] { color-scheme: dark; }\n' : '';
  return out +
    '\n\n  /* == Manual colour-mode toggle - generated from the DS @media blocks (no hand-copied values) == */\n' + scheme +
    '  [data-color="light"] {\n' + light + '\n  }\n' +
    '  [data-color="dark"] {\n' + dark + '\n  }\n' +
    (comp ? comp + '\n' : '');
}

// Short usage labels for app names: the initials of a name with two or more words ("order-history"
// → "OH"), the name itself for one word. If two apps would share a label, every app keeps its full name.
export function appLabels(names) {
  const words = (n) => String(n).replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[\s_\-./]+/).filter(Boolean);
  const short = names.map((n) => { const w = words(n); return [n, w.length >= 2 ? w.map((x) => x[0].toUpperCase()).join('') : String(n)]; });
  const clash = new Set(short.map(([, k]) => k)).size < short.length;
  return clash ? names.map((n) => [n, String(n)]) : short;
}

// A stylesheet the system's CSS imports by its address (its webfont: @import url('https://fonts.googleapis.com/…')) is
// ignored by a browser anywhere but at the very top of a stylesheet, and the page puts the system's CSS after rules of
// its own: each one is linked from the page's head instead, once, so its components are drawn in their own font.
// Only inside the page's <style> blocks: the same words in the page's data (a component's source shown) stay.
export function hoistImports(html) {
  const urls = [];
  const out = String(html).replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (all, open, body, close) => open + body.replace(/@import\s+(?:url\(\s*)?(['"]?)(https?:\/\/[^'")\s]+)\1\s*\)?[^;{}]*;/g, (m, q, url) => { if (!urls.includes(url)) urls.push(url); return ''; }) + close);
  if (!urls.length) return out;
  const links = urls.map((u) => `<link rel="stylesheet" href="${u.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">`).join('\n');
  return /<head[^>]*>/i.test(out) ? out.replace(/<head[^>]*>/i, (h) => `${h}\n${links}`) : links + out;
}

// The CSS inside an HTML page's <style> blocks.
export function styleBlocks(html) {
  return [...String(html ?? '').matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
}

// The file a page of some components is written to: their names, and past what a disk takes for a name, the first few, how
// many more, and a mark of its own that the same components always give.
export function scopedName(only = []) {
  const names = only.map((n) => String(n).replace(/[^\w-]+/g, '-')), whole = names.join('+');
  if (whole.length <= 120) return whole;
  let sum = 0; for (const ch of whole) sum = (sum * 31 + ch.codePointAt(0)) >>> 0;
  return `${names.slice(0, 2).join('+').slice(0, 80)}+${names.length - 2}-more-${sum.toString(36)}`;
}
export async function generateControlCenter(ROOT, cfg, opts = {}) {
  // The build that drew each component, so the code its Playground writes is drawn by the same one (playground-drawn.mjs).
  const drawnBy = new Map();
  let storybookBuild = null;   // the team's Storybook built to files, published beside the page when its stories are drawn
  // The page bakes the system's token values into itself, so it is built on them more than anything else is: with the
  // stylesheet that declares them gone, themeCSS() below reads an empty string and the page comes out with no font,
  // no spacing and no colour of the system - a page that looks broken and says nothing. The file the engine wrote
  // itself is taken again; one a person named stops the build, as it stops the code capture (token-css.mjs).
  {
    // Caught: a host that cannot be reached is how the engine runs on a laptop off the VPN, and the run has
    // everything it read before. Without this the whole command died with a Node trace (see tokenOwner below).
    const t = await (await import('./token-css.mjs')).themeCssOnRun(ROOT, cfg, { offline: opts.offline === true }).catch(() => ({ lines: [], stop: false }));
    for (const l of t.lines) console.error(l);
    if (t.stop) process.exit(2);
  }
  // And the rest of what the page is built from: the Figma capture it compares against, and the logo and fonts it
  // embeds. A page built without the capture is not a thinner page, it is an untrue one - every component reads as
  // one only the code has - so a setup that names a store for it and has it not stops here (control-center-inputs.mjs).
  {
    const i = await (await import('./control-center-inputs.mjs')).inputsOnRun(ROOT, cfg, { offline: opts.offline === true }).catch(() => ({ lines: [], stop: false }));
    for (const l of i.lines) console.error(l);
    if (i.stop) process.exit(2);
  }
  const sh = controlCenterOf(cfg) || {};
  // A template of the team's own, by its name now, or by the one it had before the page was called the control center.
  const ownDefault = ['apps/control-center/control-center.template.html', 'apps/styleguide/styleguide.template.html'].map((f) => resolve(ROOT, f)).find((f) => existsSync(f)) ?? resolve(ROOT, 'apps/control-center/control-center.template.html');
  const templatePath = sh.template ? resolve(ROOT, sh.template) : existsSync(ownDefault) ? ownDefault : ENGINE_TEMPLATE;
  const engineTemplate = templatePath === ENGINE_TEMPLATE;
  const projectOut = resolve(ROOT, sh.out || defaultPage(ROOT, { own: !engineTemplate }));
  // opts.out writes the page somewhere else (the code capture keeps a private copy in .design-system-engine-out);
  // a <base> then keeps the template's relative links pointing where the project's page would be.
  // A page for some components only (opts.only) goes beside the whole system's, named after them, so neither replaces the other.
  const outPath = opts.out ? resolve(ROOT, opts.out) : opts.only?.length ? join(dirname(projectOut), `${scopedName(opts.only)}.html`) : projectOut;
  if (!existsSync(templatePath)) throw new Error('controlCenter template not found: ' + templatePath);
  let html = readTemplate(templatePath);   // the template whole, its parts joined (control-center-template.mjs)
  if (opts.out && outPath !== projectOut) {
    const base = `<base href="${pathToFileURL(dirname(projectOut)).href}/">`;
    html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + base) : base + html;
  }

  const themeFiles = [cfg.paths?.themeCSS ?? 'src/theme.css'].flat();
  // What the project's own build renders for its Vue components (vue-harness.mjs renderedVue): their CSS, and how many.
  const undrawn = new Map();   // each component its own code kept from drawing in every case, with why
  let vueCss = '', vueRender = null, reactRender = null, litRender = null, angularRender = null, svelteRender = null;
  const VUE_CSS_MARK = '/*design-system-engine:vue-css*/';
  const pluginCSS = (cfg.paths?.pluginCSS ?? []).flat();
  const pluginHTML = (cfg.paths?.plugins ?? []).flat();

  // ── THEME_CSS ────────────────────────────────────────────────────────────────
  function themeCSS() {
    const css = themeFiles.map((p) => { const abs = resolve(ROOT, p); return existsSync(abs) ? readFileSync(abs, 'utf8') : ''; }).join('\n\n');
    // Derive the manual [data-color] mode blocks straight from the DS @media
    // rules (gating each block so the toggle wins). Nothing hand-copied.
    // Then append the [data-size] axis from the DS sizing-collection modes
    // (snapshot modeVariants); empty when sizing was captured single-mode.
    let sizeCSS = '';
    try {
      const snapPath = cfg.paths?.snapshotVars ? resolve(ROOT, cfg.paths.snapshotVars) : null;
      if (snapPath && existsSync(snapPath)) sizeCSS = codeSizeCSS(JSON.parse(readFileSync(snapPath, 'utf8')).modeVariants, css);
    } catch {}
    return deriveModeCSS(css) + sizeCSS + attrModeCSS(css, colourAttrMode(cfg)) + modeRootCSS(css, modeScopes(cfg));
  }

  mark('page: theme CSS');
  // ── ICON_SHEET ───────────────────────────────────────────────────────────────
  // The system's icons as one <symbol> sheet: a built page's own sheet (controlCenter.iconSource, else the first app's
  // page), or a folder of SVG files, one icon each (controlCenter.iconSource naming a folder, else the one named icon or
  // icons the code keeps them in: icon-folder.mjs), each icon named by its path in it (m/alert-m.svg → m-alert-m), or
  // the icons its code imports from an icon package (system-packages.mjs), a story's or a test's left out.
  let iconSheetCache = null;
  function iconSheet() {
    if (iconSheetCache != null) return iconSheetCache;
    const wrap = (syms) => (syms.length ? '<svg id="ds-icon-sheet" width="0" height="0" style="position:absolute" aria-hidden="true">' + syms.join('') + '</svg>' : '');
    const named = sh.iconSource ? resolve(ROOT, sh.iconSource) : null;
    // A named source that is gone, or holds no icon, is said: the page would otherwise say "No icons yet" with nothing
    // in the build to tell why (the owner's, 11 December 2026).
    if (named && !existsSync(named)) console.log(`  ⚠ controlCenter.iconSource ${sh.iconSource}: not found. Iconography shows no icons until it is there.`);
    else if (named && !statSync(named).isDirectory() && !/<symbol\b/.test(readFileSync(named, 'utf8'))) console.log(`  ⚠ controlCenter.iconSource ${sh.iconSource}: no <symbol> in it. Iconography shows no icons until it has them.`);
    if (named && existsSync(named) && statSync(named).isDirectory()) return (iconSheetCache = wrap(folderSymbols(ROOT, slashed(relative(ROOT, named))).map((x) => x.symbol)));
    const src = named ?? (pluginHTML[0] ? resolve(ROOT, pluginHTML[0]) : null);
    const syms = src && existsSync(src) ? readFileSync(src, 'utf8').match(/<symbol\b[\s\S]*?<\/symbol>/g) || [] : [];
    if (syms.length || named) return (iconSheetCache = wrap(syms));
    const folder = findIconFolder(ROOT);
    if (folder) return (iconSheetCache = wrap(folderSymbols(ROOT, folder).map((x) => x.symbol)));
    return (iconSheetCache = wrap(packageIcons(ROOT, ownSources(ROOT, cfg)).map((x) => x.symbol)));
  }

  mark('page: icon sheet');
  // ── design-intent (notes) ──────────────────────────────────────────────────────
  function designIntent() {
    const p = resolve(ROOT, (cfg.docs?.out) || join(dirname(themeFiles[0] || 'src/theme.css'), 'design-intent.json'));
    try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return { components: {} }; }
  }
  function docsMaps(intent) {
    const comps = intent.components || {};
    const docs = {}, code = {};
    for (const [name, def] of Object.entries(comps)) {
      const d = def.design || {};
      const desc = d.description || (d.annotations && d.annotations[0]);
      if (desc) docs[name] = String(desc).replace(/\s+/g, ' ').trim();
      const c = def.code || {};
      let note = (c.note || '').trim();
      if (!note && c.cssComment) note = String(c.cssComment).replace(/[─—]+/g, ' ').replace(/\s+/g, ' ').trim();
      // Strip hardcoded pixel dimensions — docs describe with tokens, not values.
      note = note.replace(/\b\d+\s*[×x]\s*\d+\b/g, '').replace(/\bh=\d+[^,;)]*\)?/g, '').replace(/\b\d+px\b/g, '').replace(/\s{2,}/g, ' ').replace(/\(\s*\)/g, '').trim();
      if (note && note.length > 20) code[name.toLowerCase()] = note;
    }
    return { docs, code };
  }

  mark('page: notes');
  // ── USAGE — which plugins use each component ────────────────────────────────────
  // also: [[name, class]] the page shows that the design intent does not list. The design intent is a file the audit
  // writes (many projects keep it out of the repository), so a page built before an audit, a published page's first
  // build among them, had no component in it and every one of them read as used by no product.
  function usageMap(intent, also = []) {
    // The components each product screen uses in Figma (Gate [10] reads the same file).
    let screenComponents = {};
    try { screenComponents = JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.snapshotScreenComponents ?? 'figma-screen-components.snapshot.json'), 'utf8')); } catch { /* not captured */ }
    // Usage label per app: ds-config.json → controlCenter.plugins [{ key, match }] (a short label and a
    // path fragment), else each configured app (paths.plugins) with a short label made from its name.
    // Each product: { key, match, name?, href? } (controlCenter.plugins); its full name, else the app's name in words.
    const words = (n) => String(n).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    const PLUGS = ((controlCenterOf(cfg)?.plugins) || appLabels(cfg.paths?.plugins ?? []).map(([n, key]) => ({ key, match: n }))).map((g) => ({ ...g, name: g.name ?? words(g.match ?? g.key) }));
    const sources = pluginHTML.concat(pluginCSS).map((p) => ({ p, m: PLUGS.find((g) => p.includes(g.match)), txt: (() => { const abs = resolve(ROOT, p); return existsSync(abs) ? readFileSync(abs, 'utf8') : ''; })() })).filter((s) => s.m);
    // The products whose code this build could read: one it could not (not in the checkout, a path that leads nowhere) is
    // never said to build a component by hand, only that its code was not read (the owner's, 7 December 2026: every
    // product said Figma only, its code never read).
    const readable = new Set(sources.filter((s) => s.txt).map((s) => s.m.key));
    // What the audit found each product's code to use, its tags followed through their imports to the system's
    // components (usage-map.mjs, the catalog's livesIn): a product that writes the system's Button as <Btn>, or chooses
    // an Angular component by an attribute, uses it as much as one that puts its class on an element.
    let lives = {};
    try { lives = Object.fromEntries(Object.entries(JSON.parse(readFileSync(join(ROOT, cfg.contracts?.out ?? 'contracts', 'catalog.json'), 'utf8')).components ?? {}).filter(([, e]) => e?.livesIn?.products?.length).map(([n, e]) => [n, e.livesIn.products])); } catch { /* no audit yet: the classes alone */ }
    const plugOf = (name) => PLUGS.find((g) => g.name === name || words(g.match ?? g.key) === name || g.key === name);
    const usage = {};
    const listed = intent.components || {};
    const each = [...Object.keys(listed).map((n) => [n, listed[n].class || ('.' + n)]), ...also.filter(([n]) => !Object.hasOwn(listed, n))];
    for (const [name, cls] of each) {
      const bare = (String(cls).match(/[.#]?([A-Za-z][\w-]*)/) ?? [])[1] ?? name;   // its first class (or id): what an element carries
      const found = new Set();
      for (const s of sources) if ((s.used ??= usedClasses(s.txt)).has(bare)) found.add(s.m.key);   // put on an element, never a word in a comment
      const imported = new Map();
      for (const p of lives[name] ?? []) { const g = !p.own && plugOf(p.name); if (g) { found.add(g.key); readable.add(g.key); imported.set(g.key, p.uses); } }
      // A product whose screen uses it in Figma while its code never does: listed too, said so (built by hand there).
      const inFigma = new Set();
      for (const scr of Object.values(screenComponents.screens ?? {})) {
        if (!(scr?.components ?? {})[name]) continue;
        const g = PLUGS.find((x) => x.match && String(scr.plugin ?? '').includes(x.match)) ?? PLUGS.find((x) => x.key === scr.plugin);
        if (g && !found.has(g.key)) inFigma.add(g.key);
      }
      usage[name] = [...found, ...inFigma].map((key) => { const g = PLUGS.find((x) => x.key === key); return { key, name: g?.name ?? key, ...(typeof g?.href === 'string' && /^https?:\/\//.test(g.href) ? { href: g.href } : {}), ...(inFigma.has(key) ? (readable.has(key) ? { figmaOnly: true } : { codeUnread: true }) : {}), ...(imported.get(key) ? { places: imported.get(key) } : {}) }; });
    }
    return usage;
  }

  // What the agreed view and the component CSS share: the locator, Figma's props, and every stylesheet that holds a
  // component's rules (the theme, pluginCSS, and a component's own file, as build mode finds them).
  const readJson = (p) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return null; } };
  const readText = (p) => { const abs = resolve(ROOT, p); return !/^https?:/.test(p) && existsSync(abs) ? readFileSync(abs, 'utf8') : ''; };
  let ctx = null;
  async function context() {
    if (ctx) return ctx;
    const { loadLocator } = await import('./component-locator.mjs');
    const { componentStylesheets } = await import('./build-list.mjs');
    const locator = await loadLocator(ROOT, cfg);
    const propsSnap = readJson(cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json') ?? {};
    const names = Object.keys(propsSnap).filter((n) => !n.startsWith('_'));
    const ownSheets = componentStylesheets(ROOT, cfg, names.map((n) => locator.classFor(n)));
    const componentSheets = [...pluginCSS, ...ownSheets];
    ctx = { locator, propsSnap, componentSheets, cssText: [...themeFiles, ...componentSheets].map(readText).join('\n') };
    return ctx;
  }

  mark('page: usage');
  // ── AGREED — what Figma and the code agree on (control-center-data.mjs) ──────────────────
  async function agreed() {
    const { agreedView } = await import('./control-center-data.mjs');
    const { loadAgreed } = await import('./agreed.mjs');
    const { inProgressNames } = await import('./in-progress.mjs');
    const { locator, propsSnap, cssText } = await context();
    mark('data: start');
    // Gate [15]'s per-prop rows: run it, read its result, and leave the project as it was.
    const resultFile = join(ROOT, 'component-prop-result.json');
    const had = existsSync(resultFile);
    spawnSync(process.execPath, [join(ENGINE_DIR, 'component-prop-check.mjs')], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
    const rows = readJson('component-prop-result.json')?.rows ?? [];
    if (!had) { try { unlinkSync(resultFile); } catch { /* not written */ } }
    let contract = {};
    const cp = resolve(ROOT, cfg.paths?.structureContract ?? 'structure-contract.mjs');
    if (existsSync(cp)) { try { contract = await import(pathToFileURL(cp).href); } catch { /* optional */ } }
    const probeBySelector = new Map();
    for (const a of [...(contract.RENDERED_ASSERTIONS ?? []), ...(contract.CROSS_PLUGIN_CONSISTENCY ?? [])]) if (a?.probe && a.selector) probeBySelector.set(a.selector.replace(/\s+/g, ' ').trim(), a.probe);
    const probes = {};
    mark('data: Gate [15]’s per-prop rows');
    // Every component Figma has: those with props, and those without (a divider line), from the structure snapshot.
    const structNames = Object.keys(readJson(cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json')?.components ?? {});
    const drawNames = [...new Set([...Object.keys(propsSnap), ...(opts.names ?? []), ...structNames])];
    for (const name of drawNames) { const sel = locator.selectorFor(name); const p = sel && probeBySelector.get(String(sel).replace(/\s+/g, ' ').trim()); if (p) probes[name] = p; }
    mark('data: Every component Figma has');
    // A component the pages do not show: the markup its own source renders, as the code capture draws it (what a React
    // component returns, a Vue component's template).
    const jsx = {};
    const vueRenders = {};   // a Vue component's every variant as its build renders it: [{ props, markup }]
    const sheets = {};   // the stylesheets its components hold in their shadow roots, by the name each drawing gives them
    const playDrawn = {};   // what its build drew beside its own cases, for its Playground: pairs of options, its slots marked, what it was given
    const vueLists = {};   // the lists its build was given (a bar's tabs), for its code
    const showroom = [];   // the Showroom's screens, each as the project's build draws it
    let showroomLive = null, showroomLiveWhy = null;   // the same screens built to run on the page
    const fileOf = {};   // each component's own file, read for the components it is built from
    mark('data: A component the pages do not show');
    // The components the code has that Figma does not list (every one, before Figma's data is captured): each with its
    // file, the props its code declares and the markup its source renders (codeComponents). Which file is which
    // Figma component is the shared pairing's answer (component-pairing.mjs), so a file paired with one, or proposed for
    // one, is not listed as the code's alone.
    const codeOnly = [];
    const figmaHas = Object.keys(propsSnap).some((n) => !n.startsWith('_'));
    const pairing = locator.pairing?.() ?? null;
    try {
      const { componentSourceFiles, resolveComponentFile, textReader, codeComponents, textComponentApi, ownPartOf, reactFile } = await import('./component-source.mjs');
      const { jsxMarkup } = await import('./jsx-markup.mjs');
      const { vueMarkup } = await import('./vue-markup.mjs');
      const read = textReader();
      // A Lit or an Angular component may be a .ts file: one counts when it is a component's class (class-components.mjs).
      const { classKind, templateOf } = await import('./class-components.mjs');
      const { stripStyles } = await import('./markup-source.mjs');
      // The markup a component's own source holds, for the pages to show when its build draws nothing. A Vue component
      // keeps it in its template block and a React one returns it; a Lit, an Angular or a plain custom element keeps it
      // in its own template, which the code's grammar already reads the same way (templateOf, templateUrl included). A
      // class component was left out of this, so a build that failed left its page with nothing at all to show.
      const sourceMarkup = (file, cls) => {
        try {
          const text = read(file), kind = classKind(file, text);
          // A class component's template carries the styles of its shadow root with it. They are the component's, not
          // the page's, and a page that drew them would take a system's rules into its own, so only the markup is kept.
          const m = kind ? stripStyles(templateOf(resolve(ROOT, file), text, (q) => read(q)) ?? '')
            : /\.vue$/.test(file) ? vueMarkup(text, cls) : jsxMarkup(text, cls);
          return m && /^\s*<[a-z]/.test(m.trim()) ? m.trim() : null;
        } catch { return null; }
      };
      const files = componentSourceFiles(ROOT, cfg).filter((f) => /\.(jsx|tsx|js|vue|svelte)$/.test(f) || (/\.m?ts$/.test(f) && !/\.d\.m?ts$/.test(f) && !!classKind(f, read(f))));
      const covered = new Set();
      const vueFiles = {};   // a Vue component's file, to draw it from what the project's own build renders
      const reactFiles = {};   // a React component's file, to draw it with the project's own React (react-harness.mjs)
      const litFiles = {};   // a Lit component's file, to draw it with the project's own Lit (lit-harness.mjs)
      const angularFiles = {};   // an Angular component's file, to draw it with the project's own Angular (angular-harness.mjs)
      const svelteFiles = {};   // a Svelte component's file, to draw it with the project's own Svelte (svelte-harness.mjs)
      const kindOf = (f) => classKind(f, read(resolve(ROOT, f)));
      // A Web Component written with no library is drawn as Lit's are, by the same harness (lit-harness.mjs).
      const isLit = (f) => kindOf(f) === 'lit' || kindOf(f) === 'web component';
      for (const name of drawNames) {
        if (name.startsWith('_')) continue;
        const { file } = resolveComponentFile(name, { ROOT, cfg, files, read, classFor: locator.classFor, pairing });
        if (file) { covered.add(resolve(file)); fileOf[name] = file; }
        if (file && /\.vue$/.test(file) && !probes[name]) vueFiles[name] = resolve(ROOT, file);
        if (file && /\.(jsx|tsx|js)$/.test(file) && !probes[name] && reactFile(file, read(resolve(ROOT, file)))) reactFiles[name] = resolve(ROOT, file);
        if (file && /\.m?[jt]s$/.test(file) && !probes[name] && isLit(file)) litFiles[name] = resolve(ROOT, file);
        if (file && /\.m?ts$/.test(file) && !probes[name] && kindOf(file) === 'angular') angularFiles[name] = resolve(ROOT, file);
        if (file && /\.svelte$/.test(file) && !probes[name]) svelteFiles[name] = resolve(ROOT, file);
        if (probes[name] || !file || !(/\.(jsx|tsx|js|vue)$/.test(file) || (/\.m?ts$/.test(file) && kindOf(file)))) continue;
        const m = sourceMarkup(file, locator.classFor(name));
        if (m) jsx[name] = m;
      }
      const squash = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
      const figmaClasses = new Set(drawNames.map((n) => String(locator.classFor(n) ?? '').replace(/^\./, '')).filter(Boolean));
      const figmaNames = new Set(drawNames.map(squash));
      for (const k of codeComponents(ROOT, cfg, read)) {
        const abs = resolve(ROOT, k.file);
        if ((pairing?.inLibrary && !pairing.inLibrary(abs)) || covered.has(abs) || pairing?.claimed(abs) || figmaClasses.has(k.cls) || figmaNames.has(squash(k.name))) continue;   // the docs site's and the helpers' components are not the library's
        const api = k.group ? null : textComponentApi(abs, k.besides ? ownPartOf(read(abs), k.name, k.besides) : read(abs));   // a name that only holds its parts takes nothing itself
        const props = Object.entries(api?.props ?? {}).map(([prop, d]) => ({ name: prop, ...(d.default != null ? { default: String(d.default) } : {}), ...(d.options ? { options: [...d.options] } : {}), ...(d.required ? { required: true } : {}) }));
        const cls = kindOf(k.file), lit = cls === 'lit' || cls === 'web component';
        const svelte = /\.svelte$/.test(k.file);
        codeOnly.push({ ...k, props, markup: svelte ? null : sourceMarkup(abs, k.cls), from: /\.vue$/.test(k.file) ? 'vue' : svelte ? 'svelte' : cls ?? 'jsx' });
        fileOf[k.name] = abs;
        // Drawn from its build, as Figma's are, unless controlCenter.showCodeOnly: false leaves it off the pages.
        if (/\.vue$/.test(k.file) && (!figmaHas || controlCenterOf(cfg)?.showCodeOnly !== false)) vueFiles[k.name] = abs;
        if (!k.group && /\.(jsx|tsx)$/.test(k.file) && (!figmaHas || controlCenterOf(cfg)?.showCodeOnly !== false)) reactFiles[k.name] = abs;
        if (lit && (!figmaHas || controlCenterOf(cfg)?.showCodeOnly !== false)) litFiles[k.name] = abs;
        if (cls === 'angular' && (!figmaHas || controlCenterOf(cfg)?.showCodeOnly !== false)) angularFiles[k.name] = abs;
        if (svelte && (!figmaHas || controlCenterOf(cfg)?.showCodeOnly !== false)) svelteFiles[k.name] = abs;
      }
      // A Vue component drawn from what the project's own build renders (Vite, Nuxt, Vue CLI or webpack), its SCSS
      // compiled (vue-harness.mjs), once its packages are installed; the markup read from its template stays when it
      // cannot be rendered.
      // ds-config.json → controlCenter.renderVue: false keeps the template read.
      // A page for one component (opts.only) renders only it and what it nests, followed in turn, read from their
      // sources before anything is rendered.
      let toRender = Object.keys(vueFiles), reactToRender = Object.keys(reactFiles);
      // The scope a page for one component draws: it and what it nests, followed in turn. A class component's build
      // read opts.only alone, so its page drew the component named and nothing it holds, where Vue's and React's drew
      // the whole scope. One set now, read by every framework's build below.
      let scope = null;
      if (opts.only?.length && (toRender.length || reactToRender.length || Object.keys(litFiles).length || Object.keys(angularFiles).length || Object.keys(svelteFiles).length)) {
        const { scopeView } = await import('./control-center-data.mjs');
        const { builtFromAll } = await import('./built-from.mjs');
        const own = (n) => codeOnly.find((k) => k.name === n);
        const all = [...new Set([...drawNames.filter((n) => !n.startsWith('_')), ...codeOnly.map((k) => k.name)])].map((n) => ({ name: n, cls: String(own(n)?.cls ?? locator.classFor(n) ?? '').replace(/^\./, '') || null, markup: jsx[n] ?? own(n)?.markup ?? '' }));
        const built = builtFromAll(ROOT, cfg, { components: all.map((c) => ({ ...c, file: fileOf[c.name] ?? null })), figma: readJson('component-composition.snapshot.json') ?? {} });
        const kept = new Set(scopeView(all, opts.only, (c) => built[c.name]?.uses ?? []).components.map((c) => c.name));
        scope = kept;
        toRender = toRender.filter((n) => kept.has(n));
        reactToRender = reactToRender.filter((n) => kept.has(n));
      }
      // The Showroom's screens (paths.showroom, else showroom/): whole pages written with the system's own components,
      // each drawn by the project's build beside them, with what it lacks listed in its <Screen>.json.
      const showroomDir = resolve(ROOT, cfg.paths?.showroom ?? 'showroom');
      const screenFiles = {};
      if (!opts.only?.length) { try { for (const f of readdirSync(showroomDir)) if (/\.vue$/.test(f)) screenFiles[`showroom:${f.replace(/\.vue$/, '')}`] = slashed(relative(ROOT, join(showroomDir, f))); } catch { /* no showroom */ } }
      // Every case a component's build drew, and what the Playground asked it for beside them (playgroundCases): each
      // pair of options drawn together, its slots marked, and what its build was given.
      const { SLOT_CASE, pairLimit, slotAloneCase, slotWordsCase, slotChanges, wordsChange, givenMore, askedIn, saidIn, SLOT_WORDS } = await import('./component-harness.mjs');
      const drawable = (l) => (l ?? []).filter((c) => /^<[a-z]/i.test(c.markup.trim()));
      const keepDrawn = (name, r, kind, file) => {
        if (kind !== 'svelte') drawnBy.set(name, { kind, file, propsSnap });
        const each = drawable(r.cases[name]);
        if (new Set(each.map((c) => c.markup)).size > 1) vueRenders[name] = each.map((c) => ({ label: c.label, props: c.props, markup: c.markup }));
        // One that is not there at all once closed (a dialog that leaves the page): off, the Playground shows it gone, never still open.
        const gone = vueRenders[name] && (r.failed ?? []).find((f) => f.component === name && f.nothing && /^(?:is)?open=false$/i.test(f.case ?? ''));
        if (gone && r.given?.[name]?.default?.props?.[gone.case.split('=')[0]] === true) vueRenders[name].push({ label: gone.case, props: { ...each[0].props, [gone.case.split('=')[0]]: false }, markup: '<span hidden></span>' });
        const aside = drawable(r.aside?.[name]), pairs = [];
        let size = 0;
        for (const p of aside.filter((c) => c.pair)) { size += p.markup.length; if (size > 200000) break; pairs.push({ label: p.label, props: p.props, markup: p.markup, pair: p.pair }); }
        // The page can put the component's own class on the root it was drawn with: the drawing is told by what is in it.
        const askedOf = (l, own) => askedIn(r.given?.[name]?.[l], own);
        playDrawn[name] = { said: (text) => saidIn(r.markup[name], text), is: (m) => String(m ?? '').slice(0, 2) === r.markup[name].slice(0, 2) && String(m ?? '').replace(/^<[^>]*>/, '') === r.markup[name].replace(/^<[^>]*>/, ''), pairs, pairsOf: r.pairsOf?.[name] ?? 0, slots: aside.find((c) => c.label === SLOT_CASE)?.markup ?? null, alone: (slot, own = []) => { const all = aside.find((c) => c.label === SLOT_CASE)?.markup ?? null, only = all && new Set(all.match(/data-dse-slot="[^"]*"/g)).size === 1 ? all : null, m = aside.find((c) => c.label === slotAloneCase(slot))?.markup ?? only; return m && m.includes(`data-dse-slot="${slot}"`) && slotChanges(r.markup[name], m) && !givenMore(r.markup[name], m, askedOf(m === only ? SLOT_CASE : slotAloneCase(slot), own)) ? m : null; }, wordless: (slot) => { const l = slotWordsCase(slot), w = aside.find((c) => c.label === l)?.markup; return w ? !w.replace(/<select\b[\s\S]*?<\/select>/g, '').includes(SLOT_WORDS) : (r.notAside ?? []).some((f) => f.component === name && f.case === l); }, worded: (slot, own = []) => { const all = aside.find((c) => c.label === SLOT_CASE)?.markup ?? null, m = aside.find((c) => c.label === slotAloneCase(slot))?.markup ?? all, w = aside.find((c) => c.label === slotWordsCase(slot))?.markup ?? null; return w && w.includes(SLOT_WORDS) && wordsChange(m, w) && !givenMore(r.markup[name], w, askedOf(slotWordsCase(slot), own)) ? w : null; }, given: r.given?.[name]?.[r.cases[name]?.[0]?.label] ?? null, givenBy: r.given?.[name] ?? {} };
      };
      const drawing = new Set([...toRender, ...reactToRender, ...Object.keys(litFiles), ...Object.keys(angularFiles)]).size;
      const playground = { max: pairLimit(drawing) };
      const { drawnOr, listsAtRest } = await import('./component-harness.mjs');
      if ((toRender.length || Object.keys(screenFiles).length) && controlCenterOf(cfg)?.renderVue !== false) {
        const { renderedVue, harnessNotDrawn } = await import('./vue-harness.mjs');
        // Every variant it has (Figma's, else its own props'), so the Playground draws each as it renders.
        // Kept between builds while the engine that draws it, the project's sources, what is drawn and its props are the same
        // (build-cache.mjs).
        const { partCache, sourcesKey } = await import('./build-cache.mjs');
        const { codeSignature } = await import('./build-cache.mjs');
        const vueCache = partCache(ROOT), vueInputs = { engine: await codeSignature('vue-harness.mjs'), sources: sourcesKey(ROOT, cfg), draw: [...toRender, ...Object.keys(screenFiles)], files: { ...vueFiles, ...screenFiles }, propsSnap, max: cfg.a11y?.maxVariants ?? 16, playground, cfg: controlCenterOf(cfg) ?? null };
        // A page of some components keeps its own (vue-scoped), so building it never makes the whole guide draw every one again.
        const vuePart = opts.only?.length ? 'vue-scoped' : 'vue';
        let r = vueCache.get(vuePart, vueInputs);
        if (!r) { r = await drawnOr(() => renderedVue(ROOT, cfg, [...toRender, ...Object.keys(screenFiles)], { propsSnap, read, locate: (n) => vueFiles[n] ?? screenFiles[n] ?? null, max: cfg.a11y?.maxVariants ?? 16, playground })); if (r && !r.why) vueCache.set(vuePart, vueInputs, r); }
        withPictures(ROOT, r);
        for (const [key, file] of Object.entries(screenFiles)) {
          const drawn = r.cases?.[key]?.[0]?.markup;
          let meta = {}; try { meta = JSON.parse(readFileSync(join(ROOT, file.replace(/\.vue$/, '.json')), 'utf8')); } catch { /* none */ }
          showroom.push({ key: key.slice(9), file, markup: drawn ?? null, why: drawn ? null : (r.failed ?? []).find((x) => x.name.startsWith(key))?.why ?? r.why ?? 'not drawn', ...meta });
          delete r.markup[key]; delete r.cases[key];
        }
        // The screens built to run on the page (showroom-bundle.mjs): mounted where their drawing is, so they work.
        // Off unless asked (controlCenter.showroomLive): it carries the whole app's code (some 3MB), so the page draws the screens.
        if (Object.keys(screenFiles).length && controlCenterOf(cfg)?.showroomLive === true) {
          try {
            const { showroomBundle } = await import('./showroom-bundle.mjs');
            const b = await showroomBundle(ROOT, Object.fromEntries(Object.entries(screenFiles).map(([k, f]) => [k.slice(9), f])), cfg);
            if (b.js) showroomLive = { js: b.js, css: b.css }; else showroomLiveWhy = b.why;
          } catch (e) { showroomLiveWhy = String(e.message).split('\n')[0]; }
        }
        const holds = (m, cls) => !cls || new RegExp(`class="[^"]*(?<![\\w-])${String(cls).replace(/^\./, '').replace(/[^\w-]/g, '')}(?![\\w-])`).test(m.slice(0, m.indexOf('>') + 1));
        for (const [name, m] of Object.entries(r.markup)) {
          const own = codeOnly.find((k) => k.name === name);
          if (own) { if (holds(m, own.cls)) { own.markup = m; own.from = 'vue-build'; keepDrawn(name, r, 'vue', vueFiles[name]); if (r.lists?.[name]) vueLists[name] = listsAtRest(r.lists[name], r.given?.[name], r.cases?.[name]?.[0]?.label); } }
          // Its own file drawn by its own build is the component, whatever class its root carries (an input's wrapper);
          // a file from the project's pages (src/views, a docs page that shows it) is the component only when its root
          // carries the component's class.
          else if (!/(^|[\\/])(views|pages|stories|docs|examples?|playground)[\\/]/i.test(vueFiles[name] ?? '') || holds(m, locator.classFor(name))) {
            jsx[name] = m;
            if (r.lists?.[name]) vueLists[name] = listsAtRest(r.lists[name], r.given?.[name], r.cases?.[name]?.[0]?.label);
            keepDrawn(name, r, 'vue', vueFiles[name]);
          }
        }
        vueCss = r.css;
        // Each component its own code kept from drawing, once, with why and in how many of its cases (harnessNotDrawn).
        vueRender = { rendered: Object.keys(r.markup).length, of: toRender.length, why: r.why ?? null, broke: !!r.broke, failed: r.failed, notDrawn: harnessNotDrawn((r.failed ?? []).filter((f) => !String(f.name).startsWith('showroom:'))).notDrawn, build: r.build ?? null };
      }
      // A React component drawn with the project's own React (react-harness.mjs), every variant as React drew it, once
      // React and its build (its Vite or its webpack) are installed; the markup read from its JSX stays where it cannot
      // be drawn.
      // ds-config.json → controlCenter.renderReact: false keeps the JSX read.
      if (reactToRender.length && controlCenterOf(cfg)?.renderReact !== false) {
        const { renderedReact } = await import('./react-harness.mjs');
        const { partCache, sourcesKey } = await import('./build-cache.mjs');
        const { codeSignature } = await import('./build-cache.mjs');
        const reactCache = partCache(ROOT), reactInputs = { engine: await codeSignature('react-harness.mjs'), sources: sourcesKey(ROOT, cfg), draw: reactToRender, files: reactFiles, propsSnap, max: cfg.a11y?.maxVariants ?? 16, playground };
        const reactPart = opts.only?.length ? 'react-scoped' : 'react';
        let r = reactCache.get(reactPart, reactInputs);
        if (!r) { r = await drawnOr(() => renderedReact(ROOT, cfg, reactToRender, { propsSnap, locate: (n) => reactFiles[n] ?? null, max: cfg.a11y?.maxVariants ?? 16, playground })); if (r && !r.why) reactCache.set(reactPart, reactInputs, r); }
        withPictures(ROOT, r);
        // A shadcn/ui component carries no class of its name (its look is Tailwind's) but says what it is in data-slot
        // (<button data-slot="button">): either marks the drawing as the component's.
        const slotOf = (name) => String(name).replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
        const holds = (m, cls, name) => !cls || new RegExp(`class="[^"]*(?<![\\w-])${String(cls).replace(/^\./, '').replace(/[^\w-]/g, '')}(?![\\w-])`).test(m)
          || (name && new RegExp(`^<[a-z][\\w-]*[^>]*\\sdata-slot="${slotOf(name)}"`).test(m.trim()));
        for (const [name, m] of Object.entries(r.markup)) {
          const own = codeOnly.find((k) => k.name === name);
          if (own) { own.markup = m; own.from = 'react-build'; }
          // As a Vue one: its own file drawn by its own build is the component, whatever class its root carries.
          else if (!/(^|[\\/])(views|pages|stories|docs|examples?|playground)[\\/]/i.test(slashed(relative(ROOT, String(reactFiles[name] ?? '')))) || holds(m, locator.classFor(name), name)) jsx[name] = m;
          else continue;
          keepDrawn(name, r, 'react', reactFiles[name]);
        }
        if (r.css) vueCss = [vueCss, r.css].filter(Boolean).join('\n');
        // Each one its own code kept from drawing is said once, with why and in how many of its cases, as Vue's are.
        const { harnessNotDrawn: notDrawnOf } = await import('./vue-harness.mjs');
        reactRender = { rendered: Object.keys(r.markup).length, of: reactToRender.length, why: r.why ?? null, broke: !!r.broke, failed: r.failed, notDrawn: notDrawnOf(r.failed ?? []).notDrawn, storiesUnread: r.storiesUnread ?? {} };
      }
      // A Lit component drawn with the project's own Lit (lit-harness.mjs): each case as a declarative shadow root, the
      // styles Lit adopted inside it, so the page shows it as it ships without running Lit. An Angular component
      // compiled by the project's own Angular compiler and drawn by its own Angular (angular-harness.mjs), the styles
      // Angular scoped to it beside it. ds-config.json → controlCenter.renderLit or controlCenter.renderAngular: false leaves
      // them undrawn.
      const { partCache, sourcesKey } = await import('./build-cache.mjs');
      const { harnessNotDrawn: notDrawnOf } = await import('./vue-harness.mjs');
      // The Storybook it built, which draws a component whose stories are not beside its code (built-stories.mjs).
      const builtKey = async () => { const { staticBuild } = await import('./storybook-stories.mjs'), { buildHash } = await import('./storybook-docs.mjs'), dir = staticBuild(ROOT, cfg); return dir ? buildHash(dir) : null; };
      const drawClass = async (kind, filesOf, off, render) => {
        const toDraw = Object.keys(filesOf).filter((n) => !opts.only?.length || (scope ? scope.has(n) : opts.only.includes(n)) || reactToRender.includes(n) || toRender.includes(n));
        if (!toDraw.length || off) return null;
        const cache = partCache(ROOT), inputs = { engine: await (await import('./build-cache.mjs')).codeSignature(`${kind}-harness.mjs`), sources: sourcesKey(ROOT, cfg), draw: toDraw, files: filesOf, propsSnap, ...(kind === 'lit' ? { stories: await builtKey() } : {}), max: cfg.a11y?.maxVariants ?? 16, ...(kind === 'svelte' ? {} : { playground }) };
        const part = opts.only?.length ? `${kind}-scoped` : kind;
        let r = cache.get(part, inputs);
        if (!r) { r = await drawnOr(() => render(ROOT, cfg, toDraw, { propsSnap, locate: (n) => filesOf[n] ?? null, max: cfg.a11y?.maxVariants ?? 16, ...(kind === 'svelte' ? {} : { playground }) })); if (r && !r.why) cache.set(part, inputs, r); }
        withPictures(ROOT, r);
        for (const [name, m] of Object.entries(r.markup)) {
          const own = codeOnly.find((k) => k.name === name);
          if (own) { own.markup = m; own.from = `${kind}-build`; }
          else jsx[name] = m;
          if (r.lists?.[name]) vueLists[name] = listsAtRest(r.lists[name], r.given?.[name], r.cases?.[name]?.[0]?.label);
          keepDrawn(name, r, kind, filesOf[name]);
        }
        if (r.css) vueCss = [vueCss, r.css].filter(Boolean).join('\n');
        Object.assign(sheets, r.sheets ?? {});
        return { rendered: Object.keys(r.markup).length, of: toDraw.length, why: r.why ?? null, broke: !!r.broke, failed: r.failed, notDrawn: notDrawnOf(r.failed ?? []).notDrawn, storiesUnread: r.storiesUnread ?? {} };
      };
      litRender = await drawClass('lit', litFiles, controlCenterOf(cfg)?.renderLit === false, async (...a) => (await import('./lit-harness.mjs')).renderedLit(...a));
      angularRender = await drawClass('angular', angularFiles, controlCenterOf(cfg)?.renderAngular === false, async (...a) => (await import('./angular-harness.mjs')).renderedAngular(...a));
      // A Svelte component built by the project's own Vite and Svelte (svelte-harness.mjs), the styles Svelte scoped to it
      // beside it. ds-config.json → controlCenter.renderSvelte: false leaves them undrawn.
      svelteRender = await drawClass('svelte', svelteFiles, controlCenterOf(cfg)?.renderSvelte === false, async (...a) => (await import('./svelte-harness.mjs')).renderedSvelte(...a));
      for (const f of [vueRender, reactRender, litRender, angularRender, svelteRender].flatMap((r) => r?.failed ?? [])) if (f?.component && !playDrawn[f.component] && !undrawn.has(f.component)) undrawn.set(f.component, String(f.why ?? 'not drawn').split('\n')[0].replace(/[.;]+$/, '').replace(/;/g, ','));
    } catch { /* no component sources */ }
    mark('page: components drawn (Vue)');
    mark('data: The components the code has that Figma does not list');
    // The token check's own result: each token equal to Figma, with its CSS variable. Run it, read it, tidy up.
    const checkFile = join(ROOT, 'design-system-engine-check-result.json');
    const hadCheck = existsSync(checkFile);
    spawnSync(process.execPath, [join(ENGINE_DIR, 'parity-check.mjs'), '--json'], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
    const check = readJson('design-system-engine-check-result.json');
    if (!hadCheck) { try { unlinkSync(checkFile); } catch { /* not written */ } }
    mark('data: The token check’s own result');
    // The project's own pages, where a component's real markup is (static HTML only).
    // An app named in paths.plugins renders at apps/<app>/ui.html (built) or ui.src.html, as the code capture reads it.
    const appPages = pluginHTML.flatMap((p, i) => (/\.html?$/i.test(p) ? [p] : (() => { const src = /\.src\.html$/.test(pluginCSS[i] ?? '') ? pluginCSS[i] : null; return src ? [src.replace(/\.src\.html$/, '.html'), src] : [`${appDir(cfg, p)}/ui.html`, `${appDir(cfg, p)}/ui.src.html`]; })()));
    const pageFiles = [...appPages, ...(cfg.codeReading?.pages ?? [])].filter((p) => /\.html?$/i.test(p) && !/^https?:/.test(p));
    const pages = pageFiles.map(readText).filter(Boolean);
    const usage = (cfg.paths?.plugins ?? []).length ? usageMap(intent) : {};
    const icons = (iconSheet().match(/<symbol\b[^>]*\bid\s*=\s*["']([^"']+)["']/g) ?? []).map((m) => m.match(/id\s*=\s*["']([^"']+)["']/)[1]);
    let title = cfg.name ?? '';
    if (!title) title = systemTitle(ROOT, { figmaFile: cfg.figma?.fileName });
    const probeList = [...new Set([...probeBySelector.values()])];
    mark('data: The project’s own pages');
    // The category of each Figma note (Accessibility, Intent…): only the notes that are requirements state a role or
    // a duty; the rest is design intent for the agents (annotation-categories.mjs).
    const { loadCategories, requirementEntry, noteIsTodo } = await import('./annotation-categories.mjs');
    const cats = loadCategories(ROOT, cfg);
    const pairingNow = locator.pairing?.() ?? null;
    const view = agreedView({ fileState: pairingNow ? (n) => pairingNow.pairOf(n).status : null, cats, propsSnap, rows, agreedRecord: loadAgreed(ROOT), classFor: (n) => locator.classFor(n), cssText, probes, probeList, unbuilt: [...await inProgressNames(ROOT, cfg)], cfg,
      check, figmaVars: readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? {}, pages, usage, notes: code, icons, title, jsx, renders: vueRenders, codeOnly, alsoNames: [...new Set([...(opts.names ?? []), ...structNames])], themeCss: themeFiles.map(readText).join('\n'),
      // A contract entry named apart from its Figma component (figmaName) maps that component's props too.
      propertyMaps: Object.fromEntries(Object.entries(contract.CONTRACT ?? {}).filter(([, c]) => c?.propertyMap).flatMap(([n, c]) => [[n, c.propertyMap], ...(c.figmaName && c.figmaName !== n && !contract.CONTRACT[c.figmaName]?.propertyMap ? [[c.figmaName, c.propertyMap]] : [])])),
      // An option heard on a part (heardOn: the field disabled inside its wrapper), set with the option's look.
      heardOn: Object.fromEntries(Object.entries(contract.CONTRACT ?? {}).filter(([, c]) => c?.heardOn).flatMap(([n, c]) => [[n, c.heardOn], ...(c.figmaName && c.figmaName !== n ? [[c.figmaName, c.heardOn]] : [])])),
      parts: Object.fromEntries(Object.entries(contract.CONTRACT ?? {}).map(([n, c]) => [n, (c?.children ?? []).filter((k) => k?.name && typeof k.cssSelector === 'string').map((k) => ({ name: k.name, selector: k.cssSelector }))])) });
    // Set up as code only (no Figma file): nothing on the page waits on Figma, or asks for work in a file there is not.
    if (cfg.figmaFileKey === '') view.noFigma = true;
    // A component the page shows that the design intent does not list (none is, before the first audit wrote it) is
    // looked for in the products' code all the same, by the class the page draws it with.
    if ((cfg.paths?.plugins ?? []).length) {
      const unlisted = view.components.filter((c) => !Object.hasOwn(intent.components ?? {}, c.name));
      if (unlisted.length) { const more = usageMap(intent, unlisted.map((c) => [c.name, c.cls || ('.' + c.name)])); for (const c of unlisted) if (more[c.name]?.length) c.usage = more[c.name]; }
    }
    mark('data: The category of each Figma note');
    // What each component is built from (built-from.mjs), the ones only the code has among them: the contracts, the
    // catalog and --query ask the same reading, so the page never says otherwise.
    const builtFromNow = async (list, fileNow = (n) => fileOf[n], more = {}) => {
      const { builtFromAll } = await import('./built-from.mjs');
      const { codeComponents, codeOnlyComponents } = await import('./component-source.mjs');
      const files = cfg.frameworkComponents === false ? () => null : fileNow;
      // The code's components with no page here, by the names their contracts have.
      const paged = new Set(list.map((c) => files(c.name)).filter(Boolean).map((f) => resolve(ROOT, f))), rel = (f) => (f ? relative(ROOT, resolve(ROOT, f)).replace(/\\/g, '/') : null);
      const alone = cfg.frameworkComponents === false ? [] : codeOnlyComponents(ROOT, cfg, { found: codeComponents(ROOT, cfg), figmaNames: drawNames, fileOf: (n) => rel(files(n)) }).filter((k) => !list.some((c) => c.name === k.name) && !paged.has(resolve(ROOT, k.file)));
      return builtFromAll(ROOT, cfg, { figma: readJson('component-composition.snapshot.json') ?? {},
        components: [...list.map((c) => ({ name: c.name, cls: c.cls, markup: c.markup ?? null, file: files(c.name) ?? null })), ...alone.map((k) => ({ name: k.name, file: k.file }))], ...more });
    };
    // opts.only: a page for the components asked for and the ones they nest, each nested one followed in turn.
    // Everything after this reads, measures and dates only those; the page's own controls still come from the whole
    // system (view.ui), so it looks as the full page does.
    if (opts.only?.length) {
      Object.defineProperty(view, 'allComponents', { value: view.components, enumerable: false });   // not written to the page
      const built = await builtFromNow(view.components);
      Object.assign(view, scopeView(view.components, opts.only, (c) => built[c.name]?.uses ?? []));
      // One asked for that only the code has, once Figma's components are captured, is not on the page: a task on the
      // whole system's Status page, said so apart from a name the system lacks.
      const squash = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
      const codeAlone = (a) => (view.notInFigma ?? []).find((k) => squash(k.name) === squash(a));
      const alone = view.scope.missing.filter(codeAlone).map((a) => codeAlone(a).name);
      if (alone.length) Object.assign(view.scope, { missing: view.scope.missing.filter((a) => !codeAlone(a)), notInFigma: alone });
      delete view.notInFigma;   // the whole system's tasks, on its own page
    }
    mark('data: opts');
    // Templates: each page frame Figma composes of the system's components (templates[] and its snapshot), what it is made
    // of in Figma's order, whether its code uses each, and the frame it comes from, pictured (refs, else the Figma API).
    if (!opts.only?.length && (cfg.templates ?? []).some((t) => t?.name)) {
      try {
        const { templatesSnapshot, templateComposition } = await import('./template-composition.mjs');
        const found = templatesSnapshot(ROOT, cfg);
        if (found?.templates) {
          const { inProgressNames } = await import('./in-progress.mjs');
          const { figmaLink } = await import('./figma-link.mjs');
          const rows = templateComposition(ROOT, cfg, { inProgress: await inProgressNames(ROOT, cfg), snapshot: found.templates });
          const version = readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')?._figmaVersion ?? null;
          let budget = (Number(controlCenterOf(cfg)?.figmaImagesMB) || 8) * 1024 * 1024;
          const { figmaImage } = await import('./visual-diff.mjs');
          for (const t of rows) {
            t.figma = cfg.figmaFileKey && t.nodeId ? figmaLink(cfg.figmaFileKey, t.nodeId) : null;
            if (controlCenterOf(cfg)?.figmaImages === false || !t.nodeId) continue;
            const im = await figmaImage(ROOT, cfg, t.name, { nodeId: t.nodeId, version, folder: 'templates' });
            if (!im.file) { t.pictureWhy = im.why; continue; }
            const b = readFileSync(im.file);
            if (b.length > 2_000_000 || b.length > budget || b.length < 24) { t.pictureWhy = 'its picture is too large to embed'; continue; }
            budget -= b.length;
            t.picture = { src: `data:image/png;base64,${b.toString('base64')}`, w: b.readUInt32BE(16) / 2, h: b.readUInt32BE(20) / 2 };
          }
          if (rows.length) view.templates = rows;
        }
      } catch { /* the page builds without it */ }
    }
    mark('data: Templates');
    // The one list of differences the last full audit wrote: each component shows its own open ones.
    try {
      const { OUT_DIR } = await import('./names.mjs');
      const d = JSON.parse(readFileSync(join(ROOT, OUT_DIR, 'differences.json'), 'utf8'));
      const by = new Map((d.groups ?? []).map((g) => [g.component, g.items ?? []]));
      // A page named as the code names it (picker/Row) finds what was found under Figma's name (pickerRow).
      const flat = (x) => String(x ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
      for (const [k, v] of [...by]) if (k && !by.has(flat(k))) by.set(flat(k), v);
      const own = (n) => by.get(n) ?? (n && by.get(flat(n))) ?? [];
      // The differences the team decided to keep, with why, who and when: shown on the component as kept, never open.
      const keptBy = new Map();
      for (const k of d.kept ?? []) if (k.component) (keptBy.get(k.component) ?? keptBy.set(k.component, []).get(k.component)).push(k);
      const { plainDifference, plainAction, plainCheck } = await import('./run-diff.mjs');
      // Why each difference is there, where the audit could read it (difference-cause.mjs): its task goes where
      // that cause says it is fixed, and says why. One not sorted stays where its kind of finding says, with
      // the question that would sort it.
      const { CAUSES } = await import('./difference-cause.mjs');
      const sentence = (t) => { const x = String(t ?? '').trim(); return x ? x.charAt(0).toUpperCase() + x.slice(1) + (/[.?!]$/.test(x) ? '' : '.') : ''; };
      const causeFor = (x) => {
        const c = x.cause; if (!c?.cause || !CAUSES[c.cause] || c.cause === 'kept') return {};
        const who = c.cause === 'code' || c.cause === 'older' ? 'code' : null;
        const says = c.cause === 'unsorted' ? `Not sorted yet. ${sentence(c.question)}` : `${sentence(CAUSES[c.cause])} ${sentence(c.why)}`;
        return { cause: c.cause, causeSays: says, ...(who ? { who } : {}) };
      };
      // Each difference said in plain English, with where it is fixed (Figma or the code) and exactly what to do.
      // A finding about accessibility (a text's contrast) is not a difference from Figma: it goes to the component's
      // Accessibility area, the rest to its Parity.
      const { splitFindings } = await import('./control-center-data.mjs');
      // Which source the team said is right (truth.mjs): each difference's task goes to the side that is wrong.
      const TRUTH = (await import('./truth.mjs')).truthOf(cfg);
      for (const c of view.components) {
        const { parity, a11y } = splitFindings(own(c.name).map((x) => ({ check: plainCheck(x.check), what: x.what, plain: plainDifference(x.what), ...plainAction(x.what, c.name, { truth: TRUTH }), new: !!x.new, ...causeFor(x) })));
        if (parity.length) c.differences = parity;
        const kept = (keptBy.get(c.name) ?? []).map((k) => ({ check: plainCheck(k.check), what: k.what, plain: plainDifference(k.what), reason: k.reason, by: k.by ?? null, at: k.at ?? null, ...(k.truth ? { truth: k.truth } : {}), ...(k.review ? { review: k.review } : {}), ...(k.due ? { due: true } : {}) }));
        if (kept.length) c.kept = kept;
        if (a11y.length) c.a11yFindings = a11y;
        // A product that draws its own version of it (Gate [10]) is in its Used in too, said so, so a product never
        // reads as not using it when it shows one of its own.
        for (const x of own(c.name)) {
          const m = /^[\w-]+: (.+?) draws its own instead of using it \((.+) in (.+)\)$/.exec(x.what ?? '');
          if (!m) continue;
          const g = (controlCenterOf(cfg)?.plugins ?? []).find((p) => p.name === m[1] || m[3].includes(p.match ?? '\u0000'));
          const key = g?.key ?? m[1];
          c.usage = (c.usage ?? []).filter((u) => (u.key ?? u) !== key).concat([{ key, name: g?.name ?? m[1], ...(typeof g?.href === 'string' && /^https?:\/\//.test(g.href) ? { href: g.href } : {}), ownInstead: m[2] }]);
        }
      }
      view.differences = { total: d.total ?? 0, kept: (d.kept ?? []).length, at: d.at ?? null, file: `${OUT_DIR}/differences.md` };
      if (d.sinceLast) {
        const { sinceSaid: said } = await import('./run-diff.mjs');
        view.sinceLast = { from: d.sinceLast.from, at: d.at ?? null, n: d.sinceLast.n, added: said(d.sinceLast.added), gone: said(d.sinceLast.gone), changed: said(d.sinceLast.changed) };
      }
    } catch { /* no full audit yet: nothing to list */ }
    mark('data: The one list of differences the last full audit wrote');
    // When each component last changed: the latest commit on its own CSS rules and its contract and config entries (git
    // blame on their lines), and the day Figma was last read for it (the props snapshot). A line not committed yet says so.
    try {
      const { codeReason, prefetchReasons } = await import('./change-reason.mjs');
      const { ruleLines, entryLines } = await import('./control-center-data.mjs');
      const sheets = [...new Set([...themeFiles, ...(ctx?.componentSheets ?? [])])].map((f) => [f, readText(f)]).filter(([, t]) => t);
      // its entries in the contract and config files (structure-contract.mjs, contract.authored.json, ds-config.json)
      const entries = ['structure-contract.mjs', 'contract.authored.json', 'ds-config.json'].map((f) => [f, readText(f)]).filter(([, t]) => t);
      prefetchReasons(ROOT, [...sheets, ...entries].map(([f]) => `${f}:1`));   // read from GitLab: every file in one go
      const figmaRead = String(ctx?.propsSnap?._updated ?? '') || null;   // the date and time of the read
      for (const c of view.components) {
        let latest = null, uncommitted = false;
        const at = [...sheets.flatMap(([f, t]) => ruleLines(t, c.cls).map((l) => `${f}:${l}`)), ...entries.flatMap(([f, t]) => entryLines(t, c.name).map((l) => `${f}:${l}`))];
        for (const a of at) {
          const r = codeReason(ROOT, a);
          if (r?.uncommitted) uncommitted = true;
          else if (r?.time && (!latest || r.time > latest.time)) latest = r;
        }
        if (latest || uncommitted || figmaRead) c.updated = { ...(latest ? { code: latest } : {}), ...(uncommitted ? { uncommitted: true } : {}), ...(figmaRead ? { figmaRead } : {}) };
      }
    } catch { /* outside git: no dates */ }
    mark('data: When each component last changed');
    // Figma's annotations, as documentation: those on the component (props snapshot) and those inside it that the
    // contract records (an annotation on a variant's Actions frame), each once.
    for (const c of view.components) {
      const fromFigma = (ctx?.propsSnap?.[c.name]?.annotations ?? []).map((a) => String(a?.label ?? a?.labelMarkdown ?? a ?? '').trim());
      const inside = Object.keys(contract.CONTRACT?.[c.name]?.annotations ?? {});
      const all = [...new Set([...fromFigma, ...inside].filter(Boolean))];
      if (all.length) c.annotations = all;
    }
    mark('data: Figma’s annotations');
    // A component whose code selector names it inside another (.segmented-control button): its view draws one.
    // The parent itself (the segmented control, whose class is the selector's first part) stays whole; a selector no
    // browser parses (a name with a note in it) gives none.
    for (const c of view.components) {
      const only = innerPart(c.name, locator.selectorFor?.(c.name), locator.sourceOf?.(c.name));
      if (only) c.only = only;
    }
    mark('data: A component whose code selector names it inside anothe');
    // Its slots, as documentation: each one's name and how Figma lets it be filled (empty at first, only its preferred
    // components, at least or at most so many), the preferred components named when the structure snapshot has them.
    const structFile = cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json', structRead = readJson(structFile);
    const structSnap = structRead?.components ?? {}, loose = looseStructure(structRead);
    if (loose.length) console.log('  ' + looseStructureLine(loose, structFile));
    mark('data: Its slots');
    // Each component's height in Figma (its default variant), so the page can read how round a radius is on it (the
    // radius against half the height): the Identity page's shape analysis.
    view.figmaHeights = Object.fromEntries(Object.entries(structSnap).filter(([n, c]) => n && !/^[_.]/.test(n) && Number(c?.h) > 0).map(([n, c]) => [n, Math.round(Number(c.h))]));
    mark('data: Each component’s height in Figma');
    // A radius as the capture keeps it, one number or its four corners: the roundest corner (a sheet is round on top alone).
    const radiusOf = (r) => { const n = [r].flat().filter((x) => x != null && x !== '').map(Number).filter(Number.isFinite); return n.length ? Math.max(...n) : null; };
    // Each component's shape as Figma draws it, for systems that name no radius token per component: the radius variable
    // bound on its frame (or its radius in px) and whether its default variant has a border.
    view.figmaShapes = Object.fromEntries(Object.entries(structSnap).filter(([n, c]) => n && !/^[_.]/.test(n) && c && typeof c === 'object').map(([n, c]) => [n, {
      h: Number(c.h) > 0 ? Math.round(Number(c.h)) : null,
      rVar: typeof c.innerRadiusVar === 'string' ? c.innerRadiusVar : typeof c.radiusVar === 'string' ? c.radiusVar : null,
      rPx: radiusOf(c.radiusPx),
      stroke: typeof c.strokeOnDefault === 'boolean' ? c.strokeOnDefault : null,
    }]));
    const { optionParts } = await import('./option-parts.mjs');
    let skelAll = null; try { skelAll = readJson((await import('./figma-capture.mjs')).componentFiles(cfg).skeleton); } catch { /* no layers read */ }
    for (const c of view.components) {
      const defs = ctx?.propsSnap?.[c.name]?.properties ?? {};
      const slots = Object.entries(defs).filter(([, d]) => d?.type === 'SLOT').map(([k, d]) => {
        const name = k.replace(/#.*$/, ''), st = d.slotSettings ?? {};
        const names = structSnap[c.name]?.slots?.[name] ?? [];
        return { name, description: d.description || '', emptyAtFirst: !!st.displayEmptyByDefault, preferredOnly: !!st.allowPreferredValuesOnly,
          preferred: names, preferredCount: (d.preferredValues ?? []).length, min: st.minChildren ?? null, max: st.maxChildren ?? null };
      });
      if (slots.length) c.slots = slots;
      // Its width in Figma when Figma fixes it (a dialog 480 wide): the Playground draws it that wide, where a centred
      // stage would shrink one the code lets grow to fill its place.
      const box = structSnap[c.name]?.box;
      if (box?.sizing?.h === 'FIXED' && box.width > 0) c.figmaWidth = Math.round(box.width);
      // Its anatomy: the contract's named parts (the layer each one draws), a part named as a Figma slot marked as one.
      const slotNames = new Set(slots.map((sl) => sl.name.toLowerCase().replace(/[\s_-]+/g, '')));
      const own = (contract.CONTRACT?.[c.name]?.children ?? []).filter((k) => k?.name && typeof k.cssSelector === 'string' && k.cssSelector.trim());
      if (own.length) c.anatomy = own.map((k) => ({ name: k.name, selector: k.cssSelector, ...(slotNames.has(k.name.toLowerCase().replace(/[\s_-]+/g, '')) || /slot/i.test(k.name) ? { slot: true } : {}) }));
      // For each part, which option changes which of its values in Figma (option-parts.mjs): the Variants area's grid,
      // each part with the class its anatomy names, so the browser measures the code's drawing of it beside Figma's.
      const grid = optionParts(skelAll?.[c.name], defs);
      if (grid?.cells.length) {
        const sel = new Map((c.anatomy ?? []).map((k) => [k.name.toLowerCase(), k.selector]));
        const notDrawn = grid.options.filter((o) => !o.variant).map(({ axis, option }) => ({ axis, option }));
        c.optionParts = { rest: grid.rest, parts: grid.parts.map((p) => ({ ...p, ...(sel.get(p.name.toLowerCase()) ? { selector: sel.get(p.name.toLowerCase()) } : {}) })), cells: grid.cells, ...(notDrawn.length ? { notDrawn } : {}) };
      }
    }
    const connectParts = new Map();   // what each one's Code Connect file writes on another component it holds, set in the Playground
    const liveApi = new Map();   // each component's API as its file says it now, for its contract's drift below
    mark('data: Each component’s shape as Figma draws it');
    // Its code API, as whoever uses it writes it: the props (each one the code says must be given marked), the events
    // it sends and its slots, read from the component's own file (component-api.mjs). An HTML and CSS system has none.
    if (cfg.frameworkComponents !== false) {
      try {
        const { createApiReader } = await import('./component-api.mjs');
        const { takesAutocomplete, textComponentApi } = await import('./component-source.mjs');
        const { apiView, codeControls, atRest, inCodeWords } = await import('./control-center-data.mjs');
        const nodeIds = Object.fromEntries(Object.entries(ctx?.propsSnap ?? {}).filter(([, e]) => e?.nodeId).map(([n, e]) => [n, e.nodeId]));
        const reader = createApiReader(ROOT, cfg, { classFor: (n) => locator.classFor(n), nodeIds, union: false, known: Object.fromEntries(view.components.filter((c) => c.codeOnly?.file).map((c) => [c.name, c.codeOnly.file])) });
        // The project's own Code Connect: which Figma property each code prop is, and a badge on each it connects.
        const { codeConnectMaps, codeConnectFor, fitConnect } = await import('./code-connect-map.mjs');
        const ccMaps = codeConnectMaps(ROOT, { include: readJson('figma.config.json')?.codeConnect?.include ?? null });
        const { bestExample } = await import('./figma-examples.mjs');
        const examples = readJson(cfg.paths?.snapshotExamples ?? slashed(join(dirname(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-examples.snapshot.json')));
        for (const c of view.components) {
          const cc = codeConnectFor(ccMaps, c.name, nodeIds[c.name]);
          const api = reader.apiFor(c.name);
          if (cc && api.file) { const t = readText(api.file); fitConnect(cc, c.name, textComponentApi(api.file, t), t); }
          if (cc) c.codeConnect = { file: cc.file, props: cc.props };
          if (cc?.parts) connectParts.set(c.name, cc.parts);
          liveApi.set(c.name, api);
          const v = api.file && apiView(api, slashed(relative(ROOT, api.file)));
          // The Vue transition it enters and leaves with (<transition name="slide">), so its Playground can play both.
          if (api.file) { const t = /<transition\b[^>]*?\bname\s*=\s*["']([\w-]+)["']/i.exec(readText(api.file)) ?? (/<transition\b/i.test(readText(api.file)) ? [null, 'v'] : null); if (t) c.vueTransition = t[1]; }
          // Angular's own (animate.enter and animate.leave on an element of its template), and a Lit component's or a
          // plain custom element's (an animation on its :host, an exit on :host(.closing)), read from its source since
          // their styles live in its shadow root.
          if (api.file && !c.vueTransition) {
            const own = readText(api.file);
            if (/@Component\s*\(/.test(own)) {
              const url = /templateUrl\s*:\s*['"`]([^'"`]+\.html)['"`]/.exec(own)?.[1];
              const el = angularEnterLeave(own + (url ? '\n' + readText(join(dirname(api.file), url)) : ''));
              if (el) c.enterLeave = el;
            } else if (/:host\b/.test(own)) { const hm = hostMotion(own); if (hm) c.hostMotion = hm; }
          }
          if (v) c.api = v;
          c.partsBeside = api.file ? reader.partsOf(c.name) : [];
          // What its field asks of the page that uses it (autocomplete): not held against the component (wcag-page.js).
          if (api.file && takesAutocomplete(readText(api.file), (v?.props ?? []).map((p) => p.name))) c.takes = ['autocomplete'];
          if (vueLists[c.name]) c.codeLists = vueLists[c.name];
          // What only its API takes is a Playground control too, when its own build drew each case of it.
          // Drawn once and the same in every case: its words are still a field, and the rest says why it is no choice.
          const once = !c.renders && !!playDrawn[c.name]?.is(c.markup);
          if (v && (c.renders || once)) c.controls = [...(c.controls ?? []), ...codeControls(c.controls ?? [], v, ctx?.propsSnap?.[c.name]?.properties ?? {}, c.codeConnect?.props ?? [], { markup: c.markup, props: playDrawn[c.name]?.given?.props ?? null, renders: c.renders ?? [], cases: c.renders, by: playDrawn[c.name]?.givenBy ?? {} }).filter((k) => c.renders || k.type === 'TEXT')];
          if (c.renders || once) c.controls = atRest(c.controls, c.markup);
          if (cc && c.renders) {
            c.renders = inCodeWords(c.renders, c.controls ?? [], cc.props);
            if (playDrawn[c.name]?.pairs) playDrawn[c.name].pairs = inCodeWords(playDrawn[c.name].pairs, c.controls ?? [], cc.props);
          }
          // A value its Code Connect writes only while another prop is on (alignment with fullWidth): its control says so.
          if (cc) for (const k of c.controls ?? []) {
            const codes = cc.props.filter((p) => p.role === 'value' && !p.derived && p.code && String(p.figma).toLowerCase() === String(k.label).toLowerCase()).map((p) => p.code);
            const by = cc.props.filter((p) => p.role === 'condition' && codes.includes(p.code) && p.figma !== k.label && (!p.of || p.of.includes(k.label)) && p.equals == null && !p.unclear && !p.event);
            if (by.length) k.onlyWith = [...new Map(by.map((p) => [p.figma, { label: p.figma, on: !p.negated }])).values()];
          }
          // Its text controls open on the words of the example its build drew (figma-examples.mjs), as the drawing does.
          const ex = bestExample(examples, c.name, ctx?.propsSnap?.[c.name]);
          if (ex && c.renders) for (const k of c.controls ?? []) if (k.type === 'TEXT' && typeof ex.props?.[k.label] === 'string' && ex.props[k.label].trim()) k.default = ex.props[k.label];
        }
      } catch { /* no component sources */ }
    }
    mark('data: Its code API');
    // The team's own Storybook, built to files: each component's stories, so its Playground draws the component live,
    // as the story does, with its own script running (a disclosure opens, a menu drops down), rather than a copy of its
    // markup that nothing runs. The build is published beside the page (storybook/), so the page and its stories share
    // one origin and the Playground can set a story's args and read what it drew. Not the code capture's own copy, which
    // measures markup and is never published.
    if (!opts.out) {
      try {
        const { staticBuild, storiesByComponent, sameComponent } = await import('./storybook-stories.mjs');
        const built = staticBuild(ROOT, cfg);
        // With no build beside the code, the Storybook the team hosts (storybook.url): its index read from its address,
        // and each story drawn from there, reached through Storybook's own channel, which works across addresses.
        const hosted = !built ? hostedStorybook(cfg) : null;
        const index = built ? readJson(join(built, 'index.json')) ?? readJson(join(built, 'stories.json')) : hosted ? await readHostedIndex(hosted) : null;
        const by = index ? storiesByComponent(index) : {};
        for (const c of view.components) {
          const k = Object.keys(by).find((s) => sameComponent(s, c.name));
          if (k) c.stories = by[k].map((st) => ({ id: st.id, state: st.state }));
        }
        if (view.components.some((c) => c.stories)) {
          if (built) { view.storybook = { base: `${STORYBOOK_DIR}/` }; storybookBuild = built; }
          else view.storybook = { base: hosted, hosted: true };
        }
      } catch { /* no Storybook: the Playground draws as it always did */ }
    }
    // The Playground (playground-controls.mjs): a control for each icon and each slot, and for every prop still without
    // one, why. Each pair of options its build drew together goes with its cases, and what its build was given and no
    // control sets is written in the code beside the preview, so that code draws the same.
    const defsOf = (n) => ctx?.propsSnap?.[n]?.properties ?? {};
    try {
      const { playgroundFills, metWaits, innerControls, openAsDrawn, declaredNames, neverGiven, unsaidWords, drawnValues, caseCode, stillControls, onElement, handedOn, unsetChoices, unsetCases, reachablePairs, pairsAsGiven, asDeclared } = await import('./playground-controls.mjs');
      const { TELEPORT_PROP, innerOptions } = await import('./component-harness.mjs');
      const sq = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
      for (const c of view.components) {
        const p = playDrawn[c.name]?.is(c.markup) ? playDrawn[c.name] : null;
        if (p) c.built = true;
        if (p?.given) p.given = asDeclared(p.given, c.api);
        if (p?.givenBy) p.givenBy = Object.fromEntries(Object.entries(p.givenBy).map(([k, g]) => [k, asDeclared(g, c.api)]));
        // Its own code could not be drawn, while its project's build drew others: what the page shows is read from its
        // source, so it says why and measures nothing on it.
        else if (undrawn.has(c.name)) c.notDrawn = undrawn.get(c.name);
        if (p && c.renders && p.pairs.length) c.pairs = p.pairs;
        if (p && c.renders && p.pairsOf) c.pairsOf = p.pairsOf;
        // Drawn one way alone: its texts still open on the words it was given.
        // The text its file writes between its tags opens on the words it was drawn with there, drawn one way or several.
        const worded = (list) => (!p?.given?.text ? list : list.map((k) => (k.type === 'TEXT' && (c.codeConnect?.props ?? []).some((x) => x.role === 'value' && x.slot && x.code === 'default' && x.kind === 'string' && sq(x.figma) === sq(k.label)) ? { ...k, default: p.given.text.replace(/\s+/g, ' ').trim() } : k)));
        if (p?.given?.props && !c.renders && c.controls) c.controls = worded(openAsDrawn(c.controls, [], p.given.props, declaredNames(c.api)));
        if (p?.given?.props && c.renders && c.controls) {
          c.renders = pairsAsGiven(c.renders.map((r) => ({ ...r, pair: [r.label] })), c.controls, p.givenBy).map(({ pair: _, ...r }) => r);   // a switch its story turned on is said on
          c.renders = drawnValues(c.controls, c.renders, p.given.props, p.givenBy, Object.fromEntries((c.api?.props ?? []).filter((x) => x.default != null).map((x) => [x.name, String(x.default).replace(/^(['"`])(.*)\1$/, '$2')]))).map((r) => { const code = caseCode(c, p.given, p.givenBy[r.label]); return code ? { ...r, code } : r; });
          c.controls = openAsDrawn(c.controls, c.renders, p.given.props, declaredNames(c.api));
          c.controls = worded(c.controls);
          const unset = [...neverGiven(c.controls, c.api, p.given), ...unsaidWords(c, p.given, p.said)];
          if (unset.length) { c.codeUnset = unset; c.controls = unsetChoices(c.controls, unset); if (c.renders) c.renders = unsetCases(c.renders, c.controls, unset, p.givenBy); if (c.pairs) c.pairs = unsetCases(c.pairs, c.controls, unset, p.givenBy); }
        }
        let { fills, noControl } = playgroundFills(c, { defs: defsOf(c.name), connect: c.codeConnect?.props ?? [], icons: view.icons ?? [], drawn: p?.slots ?? null, given: p?.given ?? null });
        // What its Code Connect file writes on another component it holds, set on that one.
        const parts = connectParts.get(c.name);
        const inside = p?.given && parts ? innerOptions({ properties: defsOf(c.name) }, parts, c.codeConnect?.props ?? [], { props: Object.fromEntries((c.api?.props ?? []).map((x) => [x.name, x])) }) : null;
        if (p?.given && parts) {
          const s = innerControls(c, inside, { given: p.given, noControl });
          noControl = s.noControl; c.controls = s.controls; if (s.renders) c.renders = s.renders; if (s.pairs) { if (c.pairsOf) c.pairsOf -= c.pairs.length - s.pairs.length; c.pairs = s.pairs; } if (s.codeInner) c.codeInner = s.codeInner;
        }
        if (p && c.renders && c.controls) { const s = stillControls(c, { connect: c.codeConnect?.props ?? [], fills, inner: inside }); c.controls = s.controls; noControl.push(...s.still); }
        if (c.controls) { const s = metWaits({ ...c, renders: p ? c.renders : null }, { noControl, beside: fills, connect: c.codeConnect?.props ?? [] }); noControl = s.noControl; c.controls = s.controls; }
        if (c.pairs) { c.pairs = reachablePairs(pairsAsGiven(c.pairs, c.controls ?? [], p?.givenBy), [...(c.controls ?? []), ...fills], c.renders[0]?.props); if (p?.given?.props) c.pairs = c.pairs.map((r) => { const code = caseCode(c, p.given, p.givenBy[r.label]); return code ? { ...r, code } : r; }); if (!c.pairs.length) delete c.pairs; }
        if (fills.length) c.fills = fills;
        if (noControl.length) c.noControl = noControl;
        if (p?.slots && fills.some((f) => f.slot)) c.slotsDrawn = p.slots;
        // Words put there make it stop, or show nowhere (a picker that takes only its own fields): never offered.
        if (c.slotsDrawn) for (const f of fills) if (f.slot && f.kind !== 'icon' && p.wordless(f.slot)) f.noWords = true;
        if (c.slotsDrawn) { const ownProps = (c.api?.props ?? []).map((q) => q.name), alone = Object.fromEntries(fills.filter((f) => f.slot).map((f) => [f.slot, p.alone(f.slot, ownProps)]).filter(([, m]) => m)); if (Object.keys(alone).length) c.slotAlone = alone; const worded = Object.fromEntries(fills.filter((f) => f.slot && f.kind !== 'icon').map((f) => [f.slot, p.worded(f.slot, ownProps)]).filter(([, m]) => m)); if (Object.keys(worded).length) c.slotWords = worded; }
        if (p?.given && c.api) {
          // Held by a control: by the code's own name where it has one (a text named Tile words, for tile, is no tileWords). A place
          // drawn with words of its own says them, until something is put there.
          // aria-label is every element's, never held by a control of an ariaLabel the code declares beside it.
          const apart = (k) => /^aria-/.test(k) && (c.controls ?? []).some((x) => x.prop && x.prop !== k && sq(x.prop) === sq(k)) && declaredNames(c.api).includes(k);
          const set = new Set([...(c.controls ?? []).filter((k) => !k.within).map((k) => k.prop ?? k.label), ...fills.filter((f) => !f.slot || !Object.entries(p.given.props ?? {}).some(([k, v]) => typeof v === 'string' && sq(k) === sq(f.slot))).flatMap((f) => [f.label, f.slot, f.prop].filter(Boolean))].map(sq));
          const seenIn = String(c.renders?.[0]?.markup ?? c.markup ?? '').split(/<style\b[\s\S]*?<\/style\s*>/i), says = (v) => typeof v === 'string' && /[A-Za-z]/.test(v) && seenIn.some((x) => x.split(/<[^>]*>/).some((t) => t.trim() === v));
          const rest = Object.fromEntries(Object.entries(p.given.props ?? {}).filter(([k, v]) => { const d = c.api.props.find((x) => sq(x.name) === sq(k)); return (d || /^aria-/.test(k) || (c.codeConnect?.props ?? []).some((x) => x.role === 'value' && x.code === k) || onElement(c.renders?.[0]?.markup ?? c.markup, k, v) || handedOn(k, v, defsOf(c.name)) || (c.api.syntax !== 'jsx' && /^[a-z][a-zA-Z]*$/.test(k) && says(v))) && k !== 'children' && (!set.has(sq(k)) || apart(k)) && !TELEPORT_PROP.test(k) && v != null && !(d?.default != null && String(d.default) === String(v)); }));
          // What each of its controls was given at rest, by the code's own name: the code says that, and nothing of one it was
          // drawn without (a story hands a part only some of them).
          if (c.renders) c.codeGiven = Object.fromEntries(Object.entries(p.given.props ?? {}).filter(([k, v]) => v != null && k !== 'children' && set.has(sq(k)) && !apart(k)));
          if (p.given.props?.style && typeof p.given.props.style === 'object' && c.api.syntax === 'jsx') rest.style = p.given.props.style;
          const lists = { ...rest, ...(c.codeLists ?? {}) };
          if (Object.keys(lists).length) c.codeLists = lists;
          // Its words, given as its children: said between its tags, unless a control of the page holds them.
          const inside = (p.given.text && p.said(p.given.text) ? p.given.text : null) ?? (typeof p.given.props?.children === 'string' && !set.has('children') ? p.given.props.children : null);
          if (inside) c.codeText = inside;
          // What it was drawn with that is no data (an icon's component, an element inside it): the code says a value goes
          // there and leaves it to the product, never a name standing for it.
          const left = (p.given.left ?? []).filter((k) => !/^on[A-Z]/.test(k) && (k === 'children' || !set.has(sq(k))) && !TELEPORT_PROP.test(k) && (k === 'children' || c.api.props.some((x) => x.name === k)));
          if (left.length) c.codeLeft = left;
          if (p.given.slots) c.codeSlots = p.given.slots;
        }
      }
    } catch (e) { console.error(`⚠️  The Playground's icon and slot controls were not worked out: ${String(e.message).split('\n')[0]}.`); }
    if (Object.keys(sheets).length) view.sheets = sheets;
    if (storybookBuild) {
      const { storybookPictures } = await import('./storybook-stories.mjs');
      const at = (m) => storybookPictures(m, storybookBuild, `${STORYBOOK_DIR}/`);
      for (const c of view.components) {
        for (const k of ['markup', 'slotsDrawn']) if (typeof c[k] === 'string') c[k] = at(c[k]);
        for (const r of [...(c.renders ?? []), ...(c.pairs ?? [])]) if (typeof r.markup === 'string') r.markup = at(r.markup);
      }
    }
    // Held to what its controls offer (playground-check.mjs): a prop with no control and no reason, an option its build
    // never drew, a control that opens on none of its options, two options that draw the same markup. Said by the build,
    // never on the page, with how many components each check read.
    try {
      const { playgroundRead, playgroundLines } = await import('./playground-check.mjs');
      for (const l of playgroundLines(playgroundRead(view.components, { defsOf }))) console.error(l);
    } catch (e) { console.error(`⚠️  The Playground's own checks did not run: ${String(e.message).split('\n')[0]}.`); }
    // Its accessibility: what its role and Figma's notes ask of it, each with the WCAG criterion, and what the last
    // browser check (the audit's a11y.json) found on it. The page measures the text contrast itself, as it is drawn.
    try {
      const { a11yView, staticRole, drawnInside } = await import('./control-center-data.mjs');
      const { contractSemantics, A11Y_GUIDE, annotationUses } = await import('./a11y-check.mjs');
      const { partRolesOf } = await import('./behaviour-contract.mjs');
      const { annotationWording, elementRole } = await import('./figma-edits.mjs');
      const authoredRoles = contractSemantics(ROOT, cfg);
      const authored = readJson(cfg.contracts?.authored ?? 'contract.authored.json')?.components ?? {};
      const result = readJson(join(OUT_DIR, 'a11y.json'));
      // What the two scores were read from, and what the last runs left out (read-from.mjs): said in the page's Info panel.
      try {
        const { infoWords } = await import('./read-from.mjs');
        const later = readJson(join(OUT_DIR, 'a11y.run.json')), { projectPath } = await import('./names.mjs');
        const kept = readJson(projectPath(ROOT, 'history')), full = Array.isArray(kept) ? [...kept].reverse().find((e) => e?.read && !e.scope) : null;
        const a11y = result && infoWords({ at: result.checkedAt, deeper: view.components.filter((c) => c.a11y !== null).map((c) => c.name), readFrom: result.readFrom, since: result.since, aside: later?.checkedAt > (result.checkedAt ?? '') ? later : null });
        const parity = full && infoWords({ at: full.timestamp, did: 'compared', readFrom: { components: full.read.components, themes: full.read.themes }, since: full.since });
        view.readFrom = { ...(a11y ? { a11y } : {}), ...(parity ? { parity } : {}) };
      } catch (e) { console.error(`⚠️  What the scores were read from was not said: ${String(e.message).split('\n')[0]}.`); }
      for (const c of view.components) {
        const all = ctx?.propsSnap?.[c.name] ?? {};
        const entry = requirementEntry(all, cats, cfg);   // its duties come only from the notes that are requirements
        c.a11y = a11yView({ name: c.name, cls: c.cls, role: c.role ?? authoredRoles[c.name] ?? null, roleFrom: c.role ? 'figma' : authoredRoles[c.name] ? 'contract' : null,
          annotations: entry.annotations ?? [], parts: partRolesOf(entry), exceptions: authored[c.name]?.behaviourExceptions ?? {}, result, guide: A11Y_GUIDE, notes: annotationUses(all, { cats, cfg }) });
        // No role said anywhere, and a plain element at its root: none is its role, read from the code.
        if (!c.a11y.role) { const s = staticRole(c.markup); if (s) c.a11y.staticRole = s; }
        // With no Figma to note it in, the role its first drawn element has is the one it is documented with.
        if (!ctx?.propsSnap?.[c.name] && !c.a11y.role && !c.a11y.staticRole) { const el = /^\s*<([a-zA-Z][\w-]*)([^>]*)>/.exec(drawnInside(c.markup)), r = el && (/\srole\s*=\s*["']([a-z]+)["']/.exec(' ' + el[2])?.[1] ?? elementRole(el[1].toLowerCase(), el[2])); if (r) c.a11y.codeRole = { role: r, tag: el[1].toLowerCase() }; }
      }
      // WCAG 2.2 at level A and AA: every criterion, how the engine covers it, in plain words, and what the checks
      // found (the page runs the in-page checks itself on every variant, wcag-page.js). What the code does (shortcuts,
      // timers, gestures, device motion) is read here, each finding given to the component its file or its code names.
      const { WCAG22, WCAG21_GUIDE, BEYOND_AA, tasksFor, placeForCriterion } = await import('./wcag21.mjs');
      const { staticA11y } = await import('./a11y-static.mjs');
      const { wcagStatics } = await import('./control-center-data.mjs');
      const st = cfg.a11yStatic === false ? null : staticA11y(ROOT);
      const statics = st ? wcagStatics(st.findings, view.components, { ofProduct: (await import('./code-roots.mjs')).ofAProduct(ROOT) }) : {};
      for (const c of view.components) if (c.a11y) { c.a11y.static = statics[c.name] ?? []; c.a11y.audited = result && !c.a11y.checked?.notRead ? { at: result.checkedAt ?? null, ran: result.ran ?? [] } : null; }
      // What a person checked by hand: each criterion with who and when, current while the component is as it was.
      const ck = await import('./checked.mjs');
      const checks = ck.readChecked(ROOT);
      if (checks.length) for (const c of view.components) if (c.a11y) { const own = ck.checksFor(checks, c.name, ck.componentSignature(ROOT, cfg, c.name, c.cls)); if (Object.keys(own).length) c.a11y.confirmed = own; }
      // Where its accessibility is read from, each source with what it holds and what uses it: each Figma annotation
      // (annotationUses), the team's guidelines (a Notion or GitLab page fetched into a file, or a committed one: the
      // agents read the section named after it as design intent, no check reads it), the authored contract, its code,
      // the browser.
      const intentNow = designIntent();
      const glFiles = intentNow.guidelines?._sources ?? [];
      const A11Y_WORDS = /\b(role|aria|keyboard|screen ?reader|focus|escape|tab key|contrast|label|alt text|announce|accessib|wcag)/i;
      const glWhere = (f) => (/notion/i.test(f) ? `Notion, fetched into ${f}` : /gitlab/i.test(f) ? `GitLab, fetched into ${f}` : f);
      for (const c of view.components) {
        if (!c.a11y) continue;
        const src = [];
        for (const n of c.a11y.notes ?? []) {
          // A note in a design-intent category is never rewritten for a check; one no check reads is work to do only
          // when it states accessibility (its category, else a wording a check reads).
          const intent = n.kind && n.kind !== 'accessibility';
          const wording = n.uses.length || intent ? null : annotationWording(n.text, n.layer ?? null);
          const todo = !n.uses.length && noteIsTodo(n.kind ?? null, wording);
          src.push({ st: n.uses.length ? 'done' : 'agents', from: n.layer ? `Figma annotation on its "${n.layer}" layer` : 'Figma annotation', what: n.text, used: n.uses, ...(n.kind ? { kind: n.kind } : {}), ...(wording ? { wording } : {}), ...(todo ? { todo: true } : {}) });
        }
        if (!(c.a11y.notes ?? []).length) src.push({ st: 'none', from: 'Figma annotations', what: 'None on it.', used: [] });
        const gl = intentNow.components?.[c.name]?.guidelines;
        if (glFiles.length) {
          const lines = gl ? gl.split('\n').map((l) => l.trim()).filter((l) => l && A11Y_WORDS.test(l)) : [];
          src.push({ st: !gl ? 'none' : 'agents', from: `Guidelines (${glFiles.map(glWhere).join('; ')})`, what: !gl ? 'No section named after it.' : lines.length ? lines.slice(0, 4).join(' ') : 'A section named after it, with nothing about accessibility.', used: [] });
        }
        if (authoredRoles[c.name]) src.push({ st: c.a11y.roleFrom === 'contract' ? 'done' : 'agents', from: 'contract.authored.json (semantics)', what: `Role ${authoredRoles[c.name]}.`, used: c.a11y.roleFrom === 'contract' ? ['its role: what that role owes is tried in the browser'] : ['nothing for now: Figma states its role, which comes first'] });
        const ex = Object.keys(authored[c.name]?.behaviourExceptions ?? {});
        if (ex.length) src.push({ st: 'done', from: 'contract.authored.json (behaviourExceptions)', what: ex.join(', '), used: ['what is not asked of it, each with its reason'] });
        if (st) src.push({ st: 'done', from: 'Read from the code', what: `The scripts, the markup and the CSS of the project (${st.files.scripts ?? 0} scripts).`, used: [`single-key shortcuts, short timers, gestures and device motion${(statics[c.name] ?? []).length ? `: ${(statics[c.name] ?? []).length} found on it` : ', none found on it'}`] });
        src.push({ st: 'done', from: 'Tested now', what: 'The component as drawn here, in every variant.', used: ['the checks marked Tried in the browser on every variant'] });
        src.push(result ? { st: c.a11y.checked?.notRead ? 'none' : 'done', from: result.checkedAt ? `Tested on ${new Date(result.checkedAt).getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][new Date(result.checkedAt).getMonth()]} (${(result.target ?? []).join(', ') || 'its page'})` : `Tested at the last audit (${(result.target ?? []).join(', ') || 'its page'})`, what: result.checkedAt ? `Run ${result.checkedAt}.` : 'Its last run.', used: c.a11y.checked?.notRead ? [`nothing: ${c.a11y.checked.why ?? 'it was not drawn on the page the audit opened'}`] : ['real key presses, zoom, text spacing, reflow, a keyboard trap, and what Figma\'s annotations state'] }
          : { st: 'none', from: 'Not tested yet', what: 'The audit has not run yet.', used: [] });
        c.a11y.sources = src;
      }
      const say = (g) => ({ one: g.title(1), many: g.title(7).replace(/^7 /, '{n} '), fix: g.fix });
      // The criteria that belong to a page, as the last audit tried them on the products' own pages (page-criteria.mjs).
      // Where each finding is fixed, worked out here once (wcag21.mjs) and carried to the page, so the control center never
      // works it out a second way: tasks, by finding kind, each step with its own words. whoFor, for a criterion that
      // has no finding of its own (one a person decides, a recording's words, the product's pages).
      const tasks = Object.fromEntries(Object.keys(A11Y_GUIDE).map((k) => [k, tasksFor(k, A11Y_GUIDE[k]?.fix, { figma: cfg.figmaFileKey !== '' })]).filter(([, t]) => t.length));
      const whoFor = Object.fromEntries(WCAG22.map((c) => [c.sc, placeForCriterion(c.sc)]));
      // What a model listed as the wordings for a person to look at first (--judge-a11y, a11y-judgement.mjs): shown
      // under its criterion, advisory, and never changing a status - nobody has decided anything yet.
      let judged = null;
      try { const j = readJson(join(OUT_DIR, 'a11y-judgement.json')); if (j?.components) judged = j.components; } catch { /* none asked for */ }
      // What a real screen reader said on each component (--hear, screen-reader.mjs), held against the browser's own
      // lines: shown on the 4.1.2 row as a measurement, with the reader and the day, and as to hear again once the
      // component has changed since. Advisory: the row's status stays the checks'.
      let heard = null;
      try {
        const sr = await import('./screen-reader.mjs');
        const ck = await import('./checked.mjs');
        const h = sr.readHeard(ROOT);
        if (h?.reader) heard = Object.fromEntries(view.components.map((c) => [c.name, sr.heardOf(h, c.name, ck.componentSignature(ROOT, cfg, c.name, null))]).filter(([, v]) => v));
        if (heard && !Object.keys(heard).length) heard = null;
      } catch { /* none heard */ }
      // Where a criterion was tried, by what it depends on (wcag21.mjs `browser`, browsers.mjs): worked out once here
      // with the browsers the last run found, so every row says the same thing and the page works it out nowhere.
      const { triedIn, browsersHere } = await import('./browsers.mjs');
      const foundBrowsers = result?.browsers ?? Object.fromEntries(Object.entries(browsersHere()).map(([k, v]) => [k, !!v]));
      const tried = Object.fromEntries(['same', 'each', 'chrome'].map((kind) => [kind, triedIn({ browser: kind })]));
      // The criteria a browser decides that Firefox and WebKit try too (a11y-browsers.mjs), and what they found on
      // each component: each browser's result on the row, and what fails in another browser only as a finding of its
      // own, so the row keeps the worst status across browsers.
      const ab = await import('./a11y-browsers.mjs');
      tried.pass = triedIn({ browser: 'each', pass: true });
      let byBrowser = null;
      try {
        const run = readJson(join(OUT_DIR, 'a11y-browsers.json'));
        if (run?.components) {
          byBrowser = {};
          for (const c of view.components) { const rows = ab.browserRows(run, c.name); if (Object.keys(rows).length) byBrowser[c.name] = Object.fromEntries(Object.entries(rows).map(([sc, r]) => [sc, { line: ab.browserLine(r), only: r.only.map((o) => ab.onlyLine(sc, o, r)) }])); }
          if (!Object.keys(byBrowser).length) byBrowser = null;
          else { const chrome = (run.browsers ?? []).find((b) => b.label === 'Chrome'); byBrowser = { at: run.at, altTab: (run.browsers ?? []).some((b) => b.altTab), differ: ab.differByBrowser(run), ...(chrome?.version ? { chrome: ab.browserName(chrome) } : {}), components: byBrowser }; }
        }
      } catch { /* the other browsers did not run */ }
      view.wcag21 = { criteria: WCAG22, beyond: BEYOND_AA, tried, passSc: Object.keys(ab.PASS), ...(byBrowser ? { byBrowser } : {}), browsers: foundBrowsers, ...(judged ? { judged } : {}), ...(heard ? { heard } : {}), guide: Object.fromEntries(Object.entries(WCAG21_GUIDE).map(([k, g]) => [k, say(g)])), staticRan: !!st, tasks, whoFor, ...(result?.pages ? { pages: result.pages } : {}) };
    } catch { /* the page shows what it can measure */ }
    mark('data: Its accessibility');
    // How to use it: the same four sections on every page, from what Figma, the code and the authored contract say.
    try {
      const { guidanceView } = await import('./control-center-data.mjs');
      const authored = readJson(cfg.contracts?.authored ?? 'contract.authored.json')?.components ?? {};
      // What the products get wrong with it, from the last audit: a rule laid over it, a look-alike, a parent overriding it.
      const PRODUCT_MISUSE = /hand-built|look-?alike|Nested components keep|Templates compose/i;
      const seenIn = (c) => (c.differences ?? []).filter((d) => PRODUCT_MISUSE.test(d.check ?? '') || / laid over it /.test(d.what ?? '')).map((d) => d.plain ?? d.what);
      const ilNow = designIntent().components ?? {};
      const hasLayer = !!(cfg.intentLayer || cfg.stores?.intentLayer);
      // What of its notes (Figma's annotations, the code's notes) no agent is given, with why, what to do and whether to
      // remove it: the same choice the prototype context makes (prototype-context.mjs → notesOf).
      const { notesOf, intentText } = await import('./prototype-context.mjs');
      for (const c of view.components) {
        const left = notesOf(ilNow[c.name] ?? {}, intentText(c.description) || intentText(ilNow[c.name]?.design?.description) || null).left;
        if (left.length) c.notesLeft = left;
      }
      // Its intent-layer page, read from the layer's snapshot itself, so a control center built on its own (--control-center)
      // has it without the design intent being written again.
      const ilMod = await import('./intent-layer.mjs');
      // Read again where it lives first (GitLab): nothing is fetched while its commit has not moved, and when it cannot be
      // read the copy kept is used and said, never silently.
      // In a watch round, once: its first step read it (run-lock.mjs roundRead); each read is a round trip to GitLab.
      const roundRead = (await import('./run-lock.mjs')).roundRead(ROOT).done;
      if (hasLayer && !opts.offline && !roundRead) { try { for (const r of await ilMod.syncSources(ROOT, cfg)) if (r.line) console.log('   ' + r.line); } catch (e) { console.log('   ⚠️  Intent layer: ' + String(e.message).split('\n')[0]); } }
      // intentLayer.autoFix "commit": the layer's fixes committed before the guide reads it (once a run, with the audit).
      // Never for a read of the parts alone (the prototype catalog, its checks): a request that reads writes nothing.
      if (hasLayer && !opts.offline && !opts.partsOnly && !roundRead) { try { const fixed = await (await import('./intent-changes.mjs')).autoFix(ROOT, cfg); if (fixed) console.log('   ' + fixed); } catch { /* the guide is built from the layer as read */ } }
      const ilSnap = ilMod.readIntentLayer(ROOT, cfg);
      const ilMatch = ilSnap ? ilMod.matchComponents(view.components.map((c) => c.name), ilSnap.entities, ilMod.codeFilesOf(ROOT, cfg)) : new Map();
      // Each change read from the layer, for History: an Intent layer card each, the pages it changed linked to
      // the components they document.
      if (ilSnap?.changes?.length) {
        const compsOf = new Map();
        for (const [comp, e] of ilMatch) if (e?.name) compsOf.set(e.name, [...(compsOf.get(e.name) ?? []), comp]);
        view.intentChanges = ilSnap.changes.map((ch) => ({ at: ch.at ?? null, to: ch.to ?? null, url: ch.url ?? null, ...(ch.says ? { says: ch.says } : {}), ...(ch.by ? { by: ch.by } : {}), pages: ch.pages ?? [], files: (ch.files ?? []).length, components: [...new Set((ch.pages ?? []).flatMap((p) => compsOf.get(p) ?? []))].sort(),
          // The pages that document no component (a pattern, a foundation): named in What, as Affects cannot show them.
          alone: (ch.pages ?? []).filter((p) => !(compsOf.get(p) ?? []).length),
          // The pages it made, so History says what was added apart from what was changed (unknown for a change read before).
          ...(Array.isArray(ch.added) ? { added: ch.added } : {}) }));
      }
      // What the system contradicts on each page (intent-truth.mjs): left out of its documentation, and said.
      const ilWrong = (await import('./intent-truth.mjs')).checkedLayer(ROOT, cfg, ilSnap);
      const { usageTags, ownComments, commentWords } = await import('./component-source.mjs');
      for (const c of view.components) {
        // How to use it, said in tags of the comment on the component itself (@useWhen, @dontUse), its own file read.
        const codeFile = c.source?.file ?? c.api?.file ?? c.codeOnly?.file ?? cfg.componentFiles?.[c.name];
        const written = codeFile ? usageTags(resolve(ROOT, codeFile), c.source?.text ?? readText(codeFile), [c.name, c.api?.tag, c.api?.exportName, c.cls]) : {};
        if (Object.keys(written).length) c.written = written;
        // What it is, for one only the code has: the first words of that same comment.
        if (c.codeOnly && codeFile && !String(c.description ?? '').trim() && !String(c.note ?? '').trim()) { const is = c.api?.description || ownComments(resolve(ROOT, codeFile), c.source?.text ?? readText(codeFile), [c.name, c.api?.tag, c.api?.exportName, c.cls]).map((x) => commentWords(x)).find(Boolean); if (is) c.note = is; }
        const il = ilMatch.has(c.name) ? ilMod.componentIntent(ilMatch.get(c.name), ilSnap._source, ilWrong(ilMatch.get(c.name)), { for: 'people' }) : ilSnap ? null : (ilNow[c.name]?.intentLayer ?? null);
        // The intent layer merged into its documentation, each line under its source (Figma, the code, the intent layer,
        // the contract); the Documentation page reviews every page of it apart.
        if (!il && hasLayer) c.intentLayer = { none: true };
        if (il) c.intentLayer = { source: il.source ?? 'the intent layer', file: il.file, url: il.url, purpose: il.purpose ?? null, status: il.status ?? null, whenToUse: il.whenToUse ?? null, whenNotToUse: il.whenNotToUse ?? null, mistakes: il.mistakes ?? null, limitations: il.limitations ?? null, rules: il.rules ?? null, sections: il.sections ?? null, facts: il.facts ?? null, repeated: il.repeated ?? 0 };
        c.guidance = guidanceView({ description: c.description, annotations: c.annotations, note: c.note, written, authored: authored[c.name]?.guidance, seen: seenIn(c), intentLayer: il });
      }
      // The pages of no one component (how to write, loading, colours, the templates), for Ask (ask-pages.mjs).
      if (ilSnap) view.askPages = (await import('./ask-pages.mjs')).askPages(ilSnap, { taken: new Set(ilMatch.values()), wrongOf: ilWrong });
    } catch { /* no guidance */ }
    mark('data: How to use it');
    // The intent layer: every page, what the agents get from it and where, what they do not and why (intent-layer.mjs).
    try {
      const il = await import('./intent-layer.mjs');
      const snap = il.readIntentLayer(ROOT, cfg);
      if (snap) {
        // The components the agents get (the design intent's: Figma's, or with no Figma data the code's), not only the
        // ones this page shows, so the page and the audit judge each page alike.
        const from = il.namesFrom(ROOT, cfg);
        const truth = await import('./intent-truth.mjs');
        // The layer checked, each of the team's decisions proposed an answer, and the answers given applied
        // (intent-proposals.mjs): a row the team has settled is no longer asked of them.
        const decided = await (await import('./intent-proposals.mjs')).decidedLayer(ROOT, cfg, { autoOn: true });
        const report = decided.report, wrongOf = decided.wrongOf;
        // Each page's rules, said as what holds them (rule-checks.mjs), by the page's file and name.
        const rulesBy = new Map([...(decided.rules ?? [])].map(([e, r]) => [`${e.file}#${e.name}`, r]));
        const ruleOf = (e) => (e ? rulesBy.get(`${e.file}#${e.name}`) ?? null : null);
        const counts = report.pages.reduce((t, p) => (t[p.action] = (t[p.action] ?? 0) + 1, t), {});
        const src = snap._source ?? {};
        // Is there a component the system does not have? (layer-questions.mjs) Answered when the layer says what to do
        // when none fits; otherwise an agent builds one of its own.
        const { RULE_FILES } = await import('./agent-rules.mjs');
        const agentFiles = RULE_FILES.map((f) => { try { return { name: f, lines: readFileSync(join(ROOT, f), 'utf8').split(/\n+/) }; } catch { return null; } }).filter(Boolean);
        const absent = (await import('./layer-questions.mjs')).absentComponent([...view.components.map((c) => c.name), ...Object.keys(readJson(cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json')?.components ?? {})], { layer: snap, more: agentFiles });
        absent.entry = src.entry ?? null; absent.entryUrl = (await import('./doc-host.mjs')).fileUrl(src, src.entry);
        view.intentLayer = { absent, ...(snap.system?.drafts?.length ? { systemDrafts: snap.system.drafts } : {}), source: { url: src.url ?? null, ref: src.ref ?? null, sha: src.sha ?? null, committedAt: src.committedAt ?? null, fetchedAt: src.fetchedAt ?? null }, counts: report.counts, actions: Object.fromEntries(il.ACTIONS.map(([k]) => [k, counts[k] ?? 0])), actionLabels: il.ACTIONS, wrongKinds: truth.KINDS, namesFrom: from, repeated: snap.boilerplate ?? 0, pages: report.pages.map((p, i) => ({ ...p, reads: il.agentText(snap.entities[i], src, wrongOf(snap.entities[i])), ...(ruleOf(snap.entities[i]) ? { ruleCheck: ruleOf(snap.entities[i]) } : {}) })),
          noPage: decided.noPage, addProposals: decided.addProposals,
          // The checks the engine turned on by itself, each on its page's panel with Turn off (intent-proposals.mjs).
          autoOn: (await import('./intent-proposals.mjs')).autoOnList((await import('./intent-proposals.mjs')).readDecisions(ROOT)), ...(Object.keys(decided.noPageRechecks ?? {}).length ? { noPageRechecks: decided.noPageRechecks } : {}) };
        // Who each page waits on when it waits on a person (ds-config.json → owners): the page counts its rows by it.
        const { ownerOf } = await import('./decided-by.mjs');
        for (const p of view.intentLayer.pages) { const o = ownerOf(cfg.owners, p.component ?? p.about?.partOf ?? p.about?.is ?? p.name, `${p.layer}/${p.name}`); if (o) p.decider = o; }
        const sys = ownerOf(cfg.owners, 'system'); if (sys) view.intentLayer.systemDecider = sys;
        // What else the agents read about each component, beside its intent-layer page, each with where it comes
        // from: Figma's description and annotations, the code's own note. And the spec a page is written from, when
        // the layer has one by its name (the page's own file else), so a line can be changed where it is written.
        const compBy = new Map(view.components.map((c) => [c.name, c]));
        // The contract the engine wrote for the component: where its API, its usage and its accessibility are written
        // down, whatever each of those was read from. The words in it come from Figma, the code, the intent layer or a
        // measurement, and the contract says so of every value (its "from"); the contract is where they are kept, and
        // a page that lists where a component is documented and leaves out the one file the engine writes for it is
        // telling half the truth. Read from the folder, not from c.contract, which is set after this runs.
        const contractsDir = cfg.contracts?.out ?? 'contracts';
        // Every contract in the folder, its sub-folders too (contracts.paths writes some there, Layout/Header.contract.json):
        // a component's name to where its contract is.
        const hasContract = new Map();
        const walkContracts = (dir) => { let names; try { names = readdirSync(join(ROOT, dir), { withFileTypes: true }); } catch { return; }
          for (const e of names) { if (e.isDirectory()) walkContracts(`${dir}/${e.name}`); else { const m = /^(.+)\.contract\.json$/.exec(e.name); if (m && !hasContract.has(m[1])) hasContract.set(m[1], `${dir}/${e.name}`); } } };
        walkContracts(contractsDir);
        const otherSources = (name) => {
          const c = compBy.get(name); if (!c) return [];
          const paras = (t) => String(t ?? '').split(/\n\s*\n|\r?\n(?=\s*[-*•])/).map((x) => x.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean);
          const contract = hasContract.has(name) ? [`Its contract is written at ${hasContract.get(name)}: its props, its states, its tokens, what it is used for and what the checks found. Each value in it says what it was read from.`] : [];
          return [['Figma description', paras(c.description)], ['Figma annotation', (c.annotations ?? []).map(String).filter(Boolean)], ['Code', [...paras(c.note), ...Object.values(c.written ?? {}).flat()]], ['Contract', contract]].filter(([, l]) => l.length).map(([source, lines]) => ({ source, lines }));
        };
        const layerFiles = new Set((await import('./doc-source-dsds.mjs')).readSnapshot(ROOT, cfg)?.layerFiles ?? []);
        const kebab = (x) => String(x ?? '').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const dedupe = (n) => { const w = String(n).split(/\s+/); for (let k = Math.floor(w.length / 2); k > 0; k--) if (w.slice(-k).join(' ') === w.slice(-2 * k, -k).join(' ')) return w.slice(0, -k).join(' '); return n; };
        const specOf = (p) => {
          const code = String(p.code ?? '').split('/').pop().replace(/\.[^.]+$/, '');
          for (const f of [kebab(p.name), kebab(dedupe(p.name)), kebab(code)].filter(Boolean)) for (const d of ['specs/components', 'specs/templates', 'specs/patterns', 'specs/foundations']) if (layerFiles.has(`${d}/${f}.md`)) return `${d}/${f}.md`;
          return null;
        };
        // A template's page names no component but the code file it documents: the component built from that file has
        // its sources (its contract above all), as the page's For column shows that component (07-second-in-the-list.js).
        const patternMod = await import('./pattern-contract.mjs');
        const relOf = (f) => (f ? slashed(relative(ROOT, resolve(ROOT, String(f)))) : '');
        const builtFrom = (code) => view.components.find((c) => c.api?.file && relOf(c.api.file) === relOf(code))?.name ?? null;
        // A template that is no component of the page's list still has the contract the engine wrote for its file, by the
        // file's own name (libraryTemplates/Consult.vue → Consult.contract.json).
        // A pattern's or a flow's own contract (pattern-contract.mjs), written from its page: its Contract source.
        const patternSources = (p) => { const { patternFileOf } = patternMod; const rel = patternFileOf(p); return rel && existsSync(join(ROOT, contractsDir, rel)) ? [{ source: 'Contract', lines: [`Its contract is written at ${contractsDir}/${rel}: the components it uses, its rules at their level, when to use it and when not. Read from this page.`] }] : []; };
        const templateSources = (code) => { const n = basename(String(code)).replace(/\.[^.]+$/, ''); return hasContract.has(n) ? [{ source: 'Contract', lines: [`Its contract is written at ${hasContract.get(n)}: its props, its states, its tokens, what it is used for and what the checks found. Each value in it says what it was read from.`] }] : []; };
        for (const p of view.intentLayer.pages) { const sp = p.spec ? null : specOf(p); if (sp) { p.spec = sp; if (p.url && p.file && p.url.includes(p.file)) p.specUrl = p.url.replace(p.file, sp); } const built = p.component ?? (p.layer === 'templates' && p.code ? builtFrom(p.code) : null); const o = built ? otherSources(built) : p.layer === 'templates' && p.code ? templateSources(p.code) : patternSources(p); if (o.length) p.others = o; }
        view.intentLayer.noPageOthers = Object.fromEntries(decided.noPage.map((n) => [n, otherSources(n)]).filter(([, o]) => o.length));
        // Each draft beside where it comes from (draft-sources.mjs): the props it names, the code's or only Figma's, and the
        // line it says again, on the page or in what Figma and the code say of the component.
        try {
          const { draftSource } = await import('./draft-sources.mjs');
          for (const [i, p] of view.intentLayer.pages.entries()) {
            if (!(p.drafts ?? []).length) continue;
            const e = snap.entities[i];
            const lines = [...truth.linesOf(e ?? {}).map((l) => ({ from: `The intent layer · ${l.where}`, text: l.text })), ...(p.others ?? []).flatMap((o) => o.lines.map((t) => ({ from: o.source, text: t })))];
            p.drafts = p.drafts.map((d) => { const s = draftSource(d, { component: p.component, facts: decided.facts, lines }); return s.props.length || s.figmaOnly || s.line ? { ...d, from: s } : d; });
          }
        } catch { /* the drafts show without their sources */ }
        // The pages to write, most used first (pages-to-write.mjs): each one's rank and reach, and the ones the next run
        // that writes the layer starts.
        try {
          const ptw = await import('./pages-to-write.mjs'), got = await ptw.pagesToWriteOf(ROOT, cfg, { decided });
          if (got?.ranked.length) { const next = new Set(ptw.toStart(got.ranked, got.limit).map((r) => r.name)); view.intentLayer.pagesToWrite = Object.fromEntries(got.ranked.map((r) => [r.name, { rank: r.rank, reach: r.reach, ...(next.has(r.name) ? { next: true } : {}) }])); }
        } catch { /* no ranking: the rows keep their order */ }
      }
    } catch { /* no intent layer */ }
    mark('data: The intent layer');
    // What changed in the contracts since the last build (contract-history.mjs): the History page's Contracts rows. The
    // components' contracts and the patterns' and flows' (pattern-contract.mjs), kept beside the build's other output.
    try {
      const cdir = join(ROOT, cfg.contracts?.out ?? 'contracts');
      const { contractsIn } = await import('./contract-changes.mjs'), { withContractHistory } = await import('./contract-history.mjs'), { PATTERN_SUFFIX } = await import('./pattern-contract.mjs');
      const patterns = [];
      for (const sub of ['patterns', 'flows']) { let names = []; try { names = readdirSync(join(cdir, sub)); } catch { continue; } for (const n of names) if (n.endsWith(PATTERN_SUFFIX)) { const c = readJson(join(cdir, sub, n)); if (c?.name) patterns.push(c); } }
      const contracts = contractsIn(cdir);
      // The person behind each contract change this build finds, named as the intent layer's changes are, by GitLab
      // (the owner's rule: a person behind every change): kept in a GitLab store (stores.contracts), the author of its
      // newest commit there, the run that wrote them; else who started the pipeline; on this computer the account whose
      // token the engine reads with; only when GitLab cannot say (a token that may not read its account), their git name.
      const { decidedBy } = await import('./decided-by.mjs'), { runOf } = await import('./who-did-it.mjs');
      const run = runOf(), offline = opts.offline === true;
      const stored = await (await import('./stores.mjs')).lastWriterOf(ROOT, cfg, 'contracts', { offline }).catch(() => null);
      // Who last wrote it, asked of GitLab. Caught the way lastWriterOf above is: the host being unreachable is
      // how the engine runs on a laptop off the VPN, and a name nobody can look up is not worth a run for. Found
      // on a real project where this was the one read of seven that threw rather than warned, and the whole
      // command died with a Node trace a person had no way to act on.
      const owner = await (await import('./gitlab-history.mjs')).tokenOwner(ROOT, { offline }).catch(() => null);
      const by = stored || (run?.how === 'person' ? run.name : run ? null : owner || decidedBy(ROOT, []));
      if (contracts.length || patterns.length) {
        const at = new Date().toISOString(), file = join(ROOT, OUT_DIR, 'contracts-history.json');
        const log = withContractHistory(file, at, { contracts, patterns, by, run: run && run.how !== 'person' ? run.how : null });
        if (log.length) view.contractChanges = log.slice(-200);
      }
    } catch { /* no contracts */ }
    mark('data: What changed in the contracts');
    // What merging a Figma branch would change in the contracts, as the last --figma-branch said it (figma-branch.mjs):
    // Activity's Contracts rows, before the branch merges.
    try { const fbr = (await import('./figma-branch.mjs')).readReport(ROOT); if (fbr?.changes) view.figmaBranchChanges = fbr; } catch { /* none read */ }
    // For agents: what an agent can take from the team's guidance for each component, its guidelines section and
    // Figma's words, rated ready, partial or thin, with what to add; the last extraction test's share when one ran.
    try {
      const gr = await import('./guidance-rating.mjs');
      const { ingestGuidelines } = await import('./intent-gen.mjs');
      const { facts, props } = gr.readFacts(ROOT, cfg);
      if (Object.keys(facts.components).length) {
        const gl = ingestGuidelines(ROOT, cfg);
        // Figma's words and, when there is one, each component's intent-layer page: wherever the team wrote it.
        const ilm = await import('./intent-layer.mjs');
        const ilSnap = ilm.readIntentLayer(ROOT, cfg);
        const words = gr.figmaWords(props);
        for (const [n, t] of Object.entries(ilm.intentWords(ilSnap, Object.keys(facts.components), ilm.codeFilesOf(ROOT, cfg)))) words[n] = [words[n], t].filter(Boolean).join('\n');
        // Each component's examples written per component (contract.authored.json guidance.examples, where the engine drafts
        // the products' own first use): read as an example section, as a guidelines file's would be.
        const authoredGuide = readJson(cfg.contracts?.authored ?? 'contract.authored.json')?.components ?? {};
        const isDraft = (t) => /^\s*(?:\*\*|__)?draft/i.test(String(t));
        const exOf = (n) => { const v = authoredGuide[n]?.guidance?.examples; return (Array.isArray(v) ? v : v ? [v] : []).map(String).filter((t) => t.trim()); };
        for (const n of Object.keys(facts.components)) { const ex = exOf(n); if (ex.length) words[n] = [words[n], `Example:\n${ex.map((t) => t.replace(/^\s*(?:\*\*|__)?draft(?::(?:\*\*|__)|(?:\*\*|__):|:)\s*/i, '')).join('\n\n')}`].filter(Boolean).join('\n'); }
        const rating = gr.rateGuidance(gr.sectionsFrom(gl, facts, words), facts);
        const last = readJson(join(OUT_DIR, 'guidance-rating.json'));
        const extracted = Object.fromEntries((last?.components ?? []).filter((x) => typeof x.extracted === 'number').map((x) => [x.name, x.extracted]));
        // A name it calls unknown counts only when the content check also finds it nowhere in the system (its code,
        // Figma, its files): the same answer as the Documentation page's.
        let truth = null; try { const it = await import('./intent-truth.mjs'); const f = it.systemFacts(ROOT, cfg, { record: false }); truth = (n) => it.inSystem(f, n); } catch { /* the rating's own answer */ }
        if (truth) for (const r of rating.components) { const known = (r.unknown ?? []).filter(truth); r.unknown = (r.unknown ?? []).filter((n) => !known.includes(n)); r.add = (r.add ?? []).filter((x) => !known.some((n) => x.startsWith('`' + n + '`'))); }
        const byName = new Map(rating.components.map((r) => [r.name, r]));
        for (const c of view.components) {
          const r = byName.get(c.name); if (!r) continue;
          const exs = exOf(c.name);
          c.agentRating = { cls: r.cls, pieces: r.pieces, unknown: r.unknown, add: r.add, from: [...gl.sources, 'Figma', ...(ilSnap ? ['the intent layer'] : [])], ...(exs.length && exs.every(isDraft) ? { exampleDraft: true } : {}), ...(c.name in extracted ? { extracted: extracted[c.name] } : {}) };
        }
        view.agentRating = { cls: rating.cls, ready: rating.ready, partial: rating.partial, thin: rating.thin, total: rating.total };
      }
    } catch { /* no rating */ }
    mark('data: For agents');
    // What agents got wrong in prototypes (page-check.mjs): each component's mistakes and what its documentation lacked,
    // so the gap shows where the team writes, not only in the agent's reply.
    if (!opts.partsOnly) try {   // the page's to say, never a prototype's
      const inv = readJson(join(ROOT, OUT_DIR, 'prototypes', 'inventions.json'))?.byComponent ?? {};
      const key = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
      const byKey = new Map(Object.entries(inv).map(([n, b]) => [key(n), b]));
      for (const c of view.components) { const b = byKey.get(key(c.name)); if (b?.count) c.inventions = b; }
      // The prototypes that used it, from each one's own record kept beside it (prototype-record.mjs). A component's
      // page said what agents got wrong with it and never which prototypes it is actually in - so a designer could
      // not see, from the component, what has been built with it.
      const { readChecks, byComponent } = await import('./prototype-record.mjs');
      const used = byComponent(readChecks(ROOT, cfg.prototype?.dir ?? 'prototypes'));
      const usedKey = new Map(Object.entries(used).map(([n, list]) => [key(n), list]));
      for (const c of view.components) { const list = usedKey.get(key(c.name)); if (list?.length) c.prototypes = list; }
      // What an agent cannot learn about it from its documentation (--prototype --coverage).
      const cov = readJson(join(ROOT, OUT_DIR, 'prototypes', 'doc-coverage.json'))?.components ?? {};
      const covKey = new Map(Object.entries(cov).map(([n, b]) => [key(n), b]));
      // What to write is said in today's words, whenever the coverage was saved.
      const { WRITE } = await import('./doc-coverage.mjs');
      for (const c of view.components) { const b = covKey.get(key(c.name)); if (b?.missing?.length) c.docCoverage = b.missing.filter((m) => !['page', 'purpose', 'example'].includes(m.kind)).map((m) => ({ ...m, write: WRITE[m.kind] ?? m.write })); }
      // Needs its page names for which agents picked another component (--prototype --scenarios).
      const conf = readJson(join(ROOT, OUT_DIR, 'prototypes', 'stress.json'))?.scenarios?.confusions ?? {};
      const confKey = new Map(Object.entries(conf).map(([n, b]) => [key(n), b]));
      for (const c of view.components) { const b = confKey.get(key(c.name)); if (b?.length) c.confusions = b; }
      const ownless = new Set((readJson(join(ROOT, OUT_DIR, 'prototypes', 'stress.json'))?.scenarios?.ownless ?? []).map(key));
      for (const c of view.components) if (ownless.has(key(c.name))) c.noOwnUse = true;
      // Rules about it that cannot both be followed, and rules about it said twice (--prototype --rules). Listed where
      // the team writes them: a contradiction is a decision nobody has made, and only a person can settle it.
      const sweep = readJson(join(ROOT, OUT_DIR, 'prototypes', 'rules-sweep.json')) ?? {};
      const forName = (list, make) => { const by = new Map(); for (const x of list ?? []) { if (!x.about) continue; const k = key(x.about); if (!by.has(k)) by.set(k, []); by.get(k).push(make(x)); } return by; };
      const clash = forName(sweep.contradictions, (c) => ({ why: c.why, said: c.said.text, saidFrom: c.said.from, against: c.against.text, againstFrom: c.against.from }));
      const again = forName(sweep.twice, (t) => ({ kept: t.kept.text, keptFrom: t.kept.from, repeat: t.repeat.text, repeatFrom: t.repeat.from }));
      for (const c of view.components) {
        const a = clash.get(key(c.name)), b = again.get(key(c.name));
        if (a?.length) c.ruleClash = a;
        if (b?.length) c.ruleTwice = b;
      }
      // What the team decided about each component, from wherever each decision was made: beside its Changelog,
      // because a decision outlives every commit under it.
      const { gatherDecisions, KINDS } = await import('./decisions.mjs');
      const decided = gatherDecisions(ROOT);
      // What no longer holds as it was decided (decision-check.mjs), by the decision it is about: the quiet line under its
      // title, what to do about it, and the other decision where two contradict. A contradiction is said on both.
      const { checkDecisions, markDecisions, forDecision } = await import('./decision-check.mjs');
      let looked = { found: [], notCheckable: [] };
      try { looked = checkDecisions(ROOT, cfg, { view: decided }); markDecisions(looked); } catch { /* the system's facts are not readable yet */ }
      const checkedOf = forDecision(looked), unread = new Set(looked.notCheckable);
      const decidedBy = new Map(Object.entries(decided.byComponent).map(([n, list]) => [key(n), list]));
      for (const c of view.components) {
        const list = decidedBy.get(key(c.name));
        if (list?.length) c.decisions = list.map((d) => ({ what: d.what, ruledOut: d.kind === 'lesson' ? [] : d.ruledOut, why: d.why, by: d.by, at: d.at, said: KINDS[d.kind].said, ...(d.became ? { became: d.became } : {}), ...(d.back ? { back: d.back } : {}), ...(d.review ? { review: d.review } : {}), ...(d.lapsed ? { lapsed: d.lapsed } : {}), ...(d.author ? { author: d.author, reviewer: d.reviewer } : {}) }));
      }
      // Every decision, for the History page: what it is about (a component, or a page of the layer), and where it is written.
      // A lesson says what it became (a check, a step in the agent rules, a rule for the guidelines) and, when the same
      // mistake came back, which guard did not hold; a rule proposed from repeated findings says it waits for a yes.
      // A sign-off says who made the change and who reviewed it.
      // One whose component changed since it was answered says so: to review again (intent-truth.mjs → decisionsToReview).
      view.decisions = decided.all.map((d) => ({ what: d.what, ruledOut: d.kind === 'lesson' ? [] : d.ruledOut, why: d.why, by: d.by, at: d.at, said: KINDS[d.kind].said, kind: d.kind, ...(d.became ? { became: d.became } : {}), ...(d.back ? { back: d.back } : {}), ...(d.review ? { review: d.review } : {}), ...(d.author ? { author: d.author, reviewer: d.reviewer } : {}),
        component: d.component ?? null, page: d.page ?? null, about: d.about ?? (d.component ? 'Components' : 'System'), url: d.url ?? null,
        // The Decisions page's: the kind a person reads, where it stands, its key, what replaced it, until when an
        // exception holds and where it is saved (its file in the intent layer, else the engine's record it came from).
        key: d.key, reads: d.reads, status: d.status, ...(d.area ? { area: d.area } : {}), ...(d.title ? { title: d.title } : {}), ...(d.saysRuledOut ? { saysRuledOut: true } : {}), ...(d.ofRule ? { ofRule: true, ...(d.rule ? { rule: d.rule, proposed: d.proposed, ruleKind: d.ruleKind, decided: d.decided, outcome: d.outcome, ...(d.part ? { part: d.part } : {}), ...(d.namesNothing ? { namesNothing: d.namesNothing } : {}), ...(d.also ? { also: d.also } : {}) } : {}) } : {}), ...(d.changed ? { changed: d.changed } : {}), ...(d.replacedBy ? { replacedBy: d.replacedBy } : {}), ...(d.until ? { until: d.until } : {}), ...(d.lapsed ? { lapsed: d.lapsed } : {}), ...(d.holdsSaid ? { holds: d.holdsSaid } : {}), ...(d.lessonId ? { lesson: d.lessonId, ...(d.narrow ? { narrow: true } : {}), ...(d.retired ? { retired: true } : {}), ...(d.secondLook ? { secondLook: d.secondLook } : {}), ...(d.retireOffer ? { retireOffer: d.retireOffer } : {}), ...(d.oneOff ? { oneOff: true } : {}) } : {}), ...(checkedOf.has(d) ? { checks: checkedOf.get(d) } : {}), ...(unread.has(d) ? { notCheckable: true } : {}), from: d.from ?? null, ...(d.file ? { file: d.file } : {}) }));
    } catch { /* no prototype checked yet */ }
    mark('data: What agents got wrong in prototypes');
    // Its properties: in its contract. The one everybody reads is in the team's intent layer (published there with
    // --contracts-out through a merge request): its Contract button opens it on GitLab, and its Documentation says what it
    // lists and whether that still matches the code and Figma (shared-contracts.mjs). With none published yet, the
    // engine's local one is named, as a task to publish. { file, href?, shared?, props: [names], drift? }
    try {
      const shared = (await import('./intent-layer.mjs')).readIntentLayer(ROOT, cfg)?.contracts ?? [];
      const { sharedContractFor, contractDrift } = await import('./shared-contracts.mjs');
      const dir = cfg.contracts?.out ? resolve(ROOT, cfg.contracts.out) : join(ROOT, 'contracts');
      for (const c of view.components) {
        const api = liveApi.get(c.name);
        const read = !!api?.file;
        const k = sharedContractFor(shared, c.name, read ? slashed(relative(ROOT, api.file)) : null);
        // The option pairs it never takes (never-together.mjs), from the engine's own contract whichever one is
        // published: the Playground never offers them.
        const own = readJson(join(dir, c.name + '.contract.json'));
        if (own?.neverTogether?.length) c.neverTogether = own.neverTogether.map((p) => ({ props: p.props, from: p.from, ...(p.why ? { why: p.why } : {}) }));
        if (k) {
          const figma = k.name === c.name && ctx?.propsSnap?.[c.name]?.properties ? Object.keys(ctx.propsSnap[c.name].properties) : null;
          const drift = contractDrift(k, { codeProps: read ? Object.keys(api.props ?? {}) : null, events: read ? api.events ?? [] : null, slots: read ? [...(api.slots?.default ? ['default'] : []), ...(api.slots?.named ?? [])] : null, figmaProps: figma });
          c.contract = { file: k.file, ...(k.url ? { href: k.url } : {}), shared: true, props: k.props, ...(drift.length ? { drift } : {}) };
          continue;
        }
        const file = join(dir, c.name + '.contract.json');
        const local = readJson(file); if (!local || !Array.isArray(local.props)) continue;
        // A component only the code has: its properties are the code's, and the comment above it says what it is.
        c.contract = { file: slashed(relative(ROOT, file)), props: [...local.props, ...(c.codeOnly ? local.codeOnly ?? [] : [])].map((p) => p?.name).filter(Boolean) };
        if (c.codeOnly && local.descriptionFrom === 'code' && !String(c.description ?? '').trim() && !String(c.note ?? '').trim()) c.note = local.description;
        // What each prop is for, as the contract says it, beside the prop it describes: shown nowhere on the page yet, told by Ask.
        const says = new Map([...local.props.map((p) => [p?.bindings?.code?.prop ?? p?.name, p?.description]), ...(local.codeOnly ?? []).map((p) => [p?.name, p?.description])].filter(([n, t]) => n && typeof t === 'string' && t.trim()));
        for (const p of c.api?.props ?? []) if (says.has(p.name) && !p.description) p.description = says.get(p.name).trim();
        // What the team wrote in its Storybook (storybook-docs.mjs, in the contract): its description, its stories as worked
        // examples and where it disagrees with the code or Figma, shown in the component's Code area.
        const sb = local.source?.code?.storybook ?? local.storybook;
        if (sb?.tags?.length) STORY_TAGS.set(c, sb.tags);
        if (sb && (sb.examples?.length || sb.description || sb.differs?.length)) c.storybookDocs = { from: sb.from ?? null, ...(sb.description ? { description: sb.description } : {}),
          examples: (sb.examples ?? []).slice(0, 20).map((e) => ({ name: e.name, args: Object.fromEntries(Object.entries(e.args ?? {}).filter(([, v]) => ['string', 'number', 'boolean'].includes(typeof v))) })), differs: sb.differs ?? [] };
      }
      // The pairs its contract suggests and nobody decided yet (prop-pairs.mjs): a yes or a no for a person, on its page.
      const pp = await import('./prop-pairs.mjs');
      for (const c of view.components) {
        const asks = pp.pairProposals([readJson(join(dir, c.name + '.contract.json'))].filter(Boolean));
        if (asks.length) c.pairAsks = asks.map((x) => ({ figma: x.figma, code: x.code, ask: pp.askOf(x), yes: pp.commandFor(x, 'yes'), no: pp.commandFor(x, 'no'), yesDoes: pp.doesOf(x, 'yes'), noDoes: pp.doesOf(x, 'no') }));
      }
      // The props its contract says nothing of what they are for, where each description goes, and the ones drafted for
      // a person to approve, as the patch beside the other hand-back files (prop-descriptions.mjs). Never applied here.
      const pdm = await import('./prop-descriptions.mjs');
      const pd = pdm.propDescriptionsOf(ROOT, view.components.map((c) => readJson(join(dir, c.name + '.contract.json'))).filter(Boolean), { authored: cfg.contracts?.authored ?? 'contract.authored.json' });
      const pw = pdm.writePropDescriptions(ROOT, OUT_DIR, pd.components);
      for (const c of view.components) {
        const x = pd.components.find((k) => k.name === c.name);
        if (!x) continue;
        c.propDocs = { total: x.total, described: x.described, missing: x.missing.map((m) => ({ prop: m.prop, ...(m.figma && m.figma !== m.prop ? { figma: m.figma } : {}), where: m.where, ...(m.draft ? { draft: m.draft } : {}), inPatch: m.inPatch })) };
        if (pw.path && x.missing.some((m) => m.inPatch)) Object.assign(c.propDocs, { patch: pw.path, apply: pdm.applyRequest(OUT_DIR) });
      }
      // The copies an older build put beside the guide are gone: the Contract button opens the shared file.
      const beside = join(dirname(projectOut), 'contracts');
      try { if (existsSync(beside) && readdirSync(beside).every((f) => f.endsWith('.contract.json'))) rmSync(beside, { recursive: true }); } catch { /* kept */ }
    } catch { /* no contracts */ }
    const { motionUi, primitiveColours } = await import('./control-center-data.mjs');
    const systemCss = themeFiles.map(readText).join('\n');
    mark('data: Its properties');
    // The colours in the order a reader meets them: the primitive ramp (when the theme carries Figma's values for it in
    // every mode), the semantic roles, then each component's own.
    // What belongs to one component is shown in that component, not in the foundations: a colour group or a size
    // named after it (badge/…, button/… for every button) goes to the component's own view. Icon strokes go to the
    // icons, the text sizes stay with the text styles, and the rest of the sizes join the spacing.
    if (view.tokens) {
      const owners = (prefix) => view.components.filter((c) => { const a = c.name.toLowerCase(), b = String(prefix).toLowerCase(); return a === b || a.startsWith(b); });
      // Which tokens point at which (the vars snapshot's alias chains), so a group named after no component (window
      // chrome colours only some components' tokens point at) is shown in those components.
      const aliasSnap = readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')?.aliases ?? {};
      const pointers = new Map();   // a token's name → the component names whose tokens point at it
      for (const modeAliases of Object.values(aliasSnap)) for (const [from, chain] of Object.entries(modeAliases ?? {})) {
        const by = owners(from.split('/')[0]).map((c) => c.name);
        if (!by.length) continue;
        for (const to of [].concat(chain ?? [])) { const k = String(to).replace(/\/color$/, ''); (pointers.get(k) ?? pointers.set(k, new Set()).get(k)); by.forEach((n) => pointers.get(k).add(n)); }
      }
      // A token named after a component anywhere in its name (advanced/buttonPrimary/…) is that component's.
      const sq = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
      const named = (name) => { const parts = String(name).split('/').slice(1).map(sq); return view.components.filter((c) => parts.includes(sq(c.name))); };
      // The foundations are the system's shared layers (primitives, semantic, base); everything else is a component's.
      const FOUNDATION = /^(primitives?|semantics?|base|core|global|foundations?)$/i;
      const layered = (view.tokens.colors ?? []).some((g) => FOUNDATION.test(g.group));
      const keepColours = [];
      for (const g of view.tokens.colors ?? []) {
        if (FOUNDATION.test(g.group) || /^(primitives|semantic)$/i.test(g.group)) { keepColours.push(g); continue; }
        const stay = [];
        for (const t of g.items) {
          const name = String(t.figma ?? '');
          let own = owners(/^color$/i.test(g.group) ? name.split('/')[0] : g.group);
          if (!own.length) own = named(name);
          if (!own.length) { const users = [...(pointers.get(name) ?? [])]; own = view.components.filter((c) => users.includes(c.name)); }
          if (!own.length) { stay.push(t); continue; }
          for (const c of own) (c.ownTokens ??= { colors: [], sizes: [] }).colors.push(t);
        }
        if (stay.length && !layered) keepColours.push({ ...g, items: stay });
      }
      view.tokens.colors = keepColours;
      // The same for the spacing and the radii: a component's own size goes to it, the shared ones stay.
      // With the system in layers, a foundation lists its shared ones only (spacing/…, radius/…, base/…, semantic/…).
      const SHARED = /^(primitives?|semantics?|base|core|global|foundations?|spacing|space|radius|radii|corner|sizes?|sizing)$/i;
      for (const k of ['spacing', 'radii']) view.tokens[k] = (view.tokens[k] ?? []).filter((t) => {
        const own = named(t.figma);
        if (!layered) return true;   // a system not in layers keeps every size in its foundations, as before
        if (own.length) { for (const c of own) (c.ownTokens ??= { colors: [], sizes: [] }).sizes.push(t); return false; }
        return SHARED.test(String(t.figma).split('/')[0]);
      });
      const iconStrokes = [], general = [];
      for (const t of view.tokens.sizing ?? []) {
        const prefix = t.figma.split('/')[0];
        if (/^typography$/i.test(prefix)) continue;
        if (/^icons?$/i.test(prefix)) { iconStrokes.push(t); continue; }
        const own = owners(prefix).length ? owners(prefix) : named(t.figma);
        if (own.length) { for (const c of own) (c.ownTokens ??= { colors: [], sizes: [] }).sizes.push(t); continue; }
        if (layered && !SHARED.test(prefix)) continue;   // a component's own size, named for no component on the page
        general.push(t);
      }
      view.tokens.spacing = [...(view.tokens.spacing ?? []), ...general];
      view.tokens.iconStrokes = iconStrokes;
      view.tokens.sizing = [];
    }
    mark('data: The colours in the order a reader meets them');
    // Every variable Figma has, in each of its modes, for the Tokens page (allVariables, control-center-data.mjs).
    try {
      const { allVariables, linkCodeVars } = await import('./control-center-data.mjs');
      const av = allVariables(readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? {}, systemCss, readJson(cfg.figmaCli?.designJson ?? 'design.json'));
      // Each token linked to its code variable by the system's own naming, else by its colours (linkCodeVars): the page
      // reads a theme's value through it.
      const { tokenToVar, resolveNamingSpec } = await import('./naming-convention.mjs');
      const { modeDeclsOf } = await import('./figma-brands.mjs');
      const spec = resolveNamingSpec(cfg), modesAll = [...(cfg.figma?.modes ?? []), ...(cfg.figma?.collections ?? []).flatMap((c) => c.modes ?? [])];
      linkCodeVars(av, systemCss, { toVar: (n) => tokenToVar(n, spec), decls: (m) => modeDeclsOf(systemCss, m, modesAll) });
      if (av.length) view.allVars = av;
    } catch { /* the page lists the agreed tokens */ }
    // A system with no Figma variables: the tokens its own files declare, in every mode it sets, listed the same way,
    // so the page and its downloads are there for a system read from its code alone.
    if (!view.allVars?.length) try {
      // The modes the project sets (ds-config.json figma.modes or its collections); a project that sets none has one
      // value a token, never a light and dark it never wrote.
      const set = (cfg.figma?.modes ?? []).length || (cfg.figma?.collections ?? []).length;
      const cv = await (await import('./control-center-data.mjs')).codeTokensOf(cfg, themeFiles, readText);
      if (cv.length) view.allVars = cv;
      // Which of its modes are dark is told from those values: a dark theme whose name does not say so was drawn on a light stage.
      if (cv.length && set) (await import('./mode-kinds.mjs')).modeKindsFromCode((view.modes ?? []).find((a) => a.colour), cfg.figma?.modes ?? [], cv);
    } catch { /* the page shows what Figma gives */ }
    // The same tokens in the formats people's own tools read, for the Tokens page's downloads (token-exports.mjs): DTCG,
    // the standard every other is made from, Tokens Studio with each mode a set and a theme, and a WordPress theme.json.
    // Made here, from the one dictionary, so the page carries the files and never a second way of making them.
    if (view.allVars?.length) try {
      const te = await import('./token-exports.mjs');
      // Where they came from: the project's Figma file and the version its last capture recorded (a file read from the
      // code alone says nothing of Figma).
      const varsSnap = readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? {};
      const source = cfg.figmaFileKey ? { fileKey: cfg.figmaFileKey, version: varsSnap._figmaVersion ?? null } : null;
      // Every format --export-tokens writes, so the page offers each one the command does (token-export-run.mjs), and what
      // the files leave out or write another way, said on them in the menu.
      const opts = { name: view.title, from: view.allVars.every((v) => v.fromCode) ? 'code' : 'figma', source };
      view.tokenFiles = te.exportFiles(view.allVars, opts);
      // The same function for the page, which makes a chosen theme's files with it: that theme's values are only known
      // where it is drawn (token-maker.mjs).
      const { makerSource } = await import('./token-maker.mjs');
      view.tokenMaker = { opts, code: makerSource() };
    } catch { /* the page lists the tokens, with no downloads */ }
    mark('data: Every variable Figma has');
    // Each colour scale's steps beside their contrast in every colour, for the colour pages (colour-steps.mjs stepTable).
    try {
      const { stepTable } = await import('./colour-steps.mjs');
      const declared = new Set(String(systemCss ?? '').match(/--[\w-]+(?=\s*:)/g) ?? []);
      const table = stepTable(readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? {}, { varOf: (n) => { const v = '--' + String(n).replace(/[/\s]+/g, '-'); return declared.has(v) ? v : null; } });
      if (table.length) view.colourSteps = table;
    } catch { /* the colour pages show their tokens without it */ }
    // Each token's Figma collection, when the capture kept it (Tokens page); else the page groups by its name's first part.
    {
      const of = (readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? {})._collections?.of ?? null;
      const mark = (t) => { if (t && t.figma && of?.[t.figma]) t.collection = of[t.figma]; };
      if (of && view.tokens) {
        for (const g of view.tokens.colors ?? []) for (const t of g.items ?? []) mark(t);
        for (const k of ['spacing', 'radii', 'iconStrokes']) for (const t of view.tokens[k] ?? []) mark(t);
        for (const st of view.tokens.typography ?? []) for (const k of ['size', 'weight', 'lh', 'ls', 'textTransform']) mark(st[k]);
      }
    }
    if (view.tokens?.colors) {
      const prim = primitiveColours(readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? {}, systemCss, cfg);
      // The ramp read from Figma's values when the snapshot carries them; else the primitives the token check agreed.
      const agreedPrim = view.tokens.colors.find((g) => /^primitives?$/i.test(g.group)) ?? null;
      const rest = view.tokens.colors.filter((g) => !/^primitives?$/i.test(g.group));
      const ramp = prim ?? agreedPrim;
      view.tokens.colors = [...(ramp ? [ramp] : []), ...rest.filter((g) => /^semantic/i.test(g.group)), ...rest.filter((g) => !/^semantic/i.test(g.group))];
    }
    mark('data: Each token’s Figma collection');
    // How each component moves (an entry, an exit, an overlay it opens in), so its preview can play it.
    const allCss = [systemCss, ...(ctx?.componentSheets ?? []).map(readText)].join('\n');
    mark('data: How each component moves');
    // What uses each token, for the page's "What uses it" view.
    // When the page was built: a row read then (its code, the team's notes, a stand-in) says so in its Updated column.
    // Who owns each layer or component (ds-config.json owners), for who decides what waits and the Owner line in each task's panel.
    if (cfg.owners && typeof cfg.owners === 'object') {
      view.owners = cfg.owners;
      // Who decides what waits on a person about each component (decided-by.mjs → ownerOf): its Documentation row says it.
      const { ownerOf } = await import('./decided-by.mjs');
      for (const c of view.components) { const o = ownerOf(cfg.owners, c.name); if (o) c.decider = o; }
    }
    // Who owns each component, said in its panels with where it was read: ds-config.json owners first, else the code
    // owners of its file (CODEOWNERS), so a team that changes is changed where the team already keeps it.
    {
      const { componentOwner } = await import('./decided-by.mjs');
      const { readCodeOwners } = await import('./approvers.mjs');
      const rules = readCodeOwners(ROOT);
      if (rules.length || (cfg.owners && typeof cfg.owners === 'object')) {
        let files = {};
        try { files = (await import('./intent-layer.mjs')).codeFilesOf(ROOT, cfg); } catch { /* no code read: config only */ }
        for (const c of view.components) {
          const file = files[c.name] ? relative(ROOT, resolve(ROOT, files[c.name])) : null;
          const o = componentOwner(c.name, { owners: cfg.owners, rules, file });
          if (o) c.owner = o;
        }
      }
    }
    view.builtAt = new Date().toISOString();
    // What the team calls each component, for Ask: ds-config.json → controlCenter.ask.words { component: [words] }
    const calls = Object.entries(cfg.controlCenter?.ask?.words ?? {}).map(([name, said]) => [view.components.find((c) => c.name.toLowerCase() === name.toLowerCase())?.name, [said].flat().filter((t) => typeof t === 'string' && t.trim().length > 1).map((t) => t.trim())]);
    if (calls.some(([name, said]) => name && said.length)) view.askWords = Object.fromEntries(calls.filter(([name, said]) => name && said.length));
    for (const name of Object.keys(cfg.controlCenter?.ask?.words ?? {})) if (!view.components.some((c) => c.name.toLowerCase() === name.toLowerCase())) console.log(`  ⚠ controlCenter.ask.words names ${name}, which is not one of the system's components. Its words are left out.`);
    mark('data: What uses each token');
    // What it was built from: the code commit, the Figma version and the engine, also in the page's <head>.
    view.built = buildStamp(ROOT, { vars: readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), at: view.builtAt });
    mark('data: What it was built from');
    // Where the engine's commits are, so the Status page links the one it was built with (an old page shows it).
    try { view.engineRepo = (await import('./publish-job.mjs')).ENGINE_REPO.replace(/\.git$/, ''); } catch { /* the page says the commit alone */ }
    mark('data: Where the engine’s commits are');
    // What every decision copied from the guide starts with: the company's command, so it is run for this system only.
    try { view.engineCommand = (await import('./profile.mjs')).engineCommand(cfg); } catch { /* the engine's own name */ }
    // Where a request for the person's agent goes (the owner's, 8 December 2026): the team's choice
    // (controlCenter.agent), the agents set up on the computer that built the page, listed first when the page asks, the
    // GitHub repository (a terminal's Claude Code opens in its clone) and the page's folder from the project's, so a page
    // opened from its file opens the agent in the project. Never the computer's own paths: the page may be published.
    try {
      const { installedAgents } = await import('./terminal-session.mjs'), { repoUrl } = await import('./component-changelog.mjs');
      const gh = /github\.com[/:]([^/]+\/[^/#?]+?)(?:\.git)?\/?$/i.exec(repoUrl(ROOT) || '');
      const pageDir = slashed(relative(ROOT, dirname(outPath)));
      const use = controlCenterOf(cfg)?.agent;
      view.agentSend = { use: typeof use === 'string' ? use : null, agents: installedAgents({ ROOT }), repo: gh ? gh[1] : null, pageDir: pageDir.startsWith('..') ? null : pageDir };
    } catch { /* the page asks, with every agent */ }
    // What the page may save into the project, and where (written.mjs).
    try { view.written = (await import('./written.mjs')).forPage(ROOT, cfg); } catch { /* the page sends it to the agent, as ever */ }
    // The styles only one component is drawn with: a Lit, Angular or plain custom element keeps them in its own file, a
    // published one as text in its script, and no stylesheet has them (codeInputs, as the code's rules read them).
    let shadowCss = {};
    try {
      const { codeInputs } = await import('./code-grammar.mjs'), { classKind } = await import('./class-components.mjs');
      const key = (n) => String(n).toLowerCase().replace(/[^a-z0-9]/g, ''), names = new Map(view.components.map((c) => [key(c.name), c.name]));
      for (const c of await codeInputs(ROOT, cfg)) { const name = names.get(key(c.name)); if (name && classKind(c.file, c.text) && c.styles.length) shadowCss[name] = c.styles.map((s) => s.text).join('\n'); }
    } catch { shadowCss = {}; /* the stylesheets alone */ }
    try { const { tokenUses } = await import('./control-center-data.mjs'); view.tokenUses = tokenUses(allCss, view.components, shadowCss); } catch { /* none listed */ }
    // The same reading kept for the guard, which says from it what a changed token value reaches (sign-off.mjs).
    if (view.tokenUses && !opts.only) try { (await import('./sign-off.mjs')).writeTokenUses(ROOT, view.tokenUses); } catch { /* the guard says the reach is unknown */ }
    mark('data: What every decision copied from the guide starts with');
    // Every token each component is drawn with (its parts and states too, seen in this variant or not), by Figma's name.
    try {
      const { allComponentTokens } = await import('./control-center-data.mjs');
      const named = new Map(), put = (t) => { if (t?.var && t.figma && !named.has(t.var)) named.set(t.var, t.figma); };
      const T = view.tokens ?? {};
      for (const g of T.colors ?? []) (g.items ?? []).forEach(put);
      for (const k of ['spacing', 'radii', 'sizing', 'iconStrokes', 'shadows']) (T[k] ?? []).forEach(put);
      for (const t of T.typography ?? []) for (const k of ['size', 'weight', 'lh', 'family', 'tracking']) put(t[k]);
      for (const c of view.components) for (const t of [...(c.ownTokens?.colors ?? []), ...(c.ownTokens?.sizes ?? [])]) put(t);
      const classes = view.components.map((c) => c.cls).filter((x) => x && !/^#/.test(x));
      for (const c of view.components) {
        if (!c.cls && !shadowCss[c.name]) continue;
        const own = allComponentTokens(allCss, c.cls, classes, shadowCss[c.name]);
        // The tokens named after it that its rules reach only through another token stay listed too.
        for (const t of [...(c.ownTokens?.colors ?? []), ...(c.ownTokens?.sizes ?? [])]) if (!own.some((e) => e.var === t.var)) own.push({ var: t.var, props: [] });
        if (own.length) c.allTokens = own.map((e) => ({ var: e.var, figma: named.get(e.var) ?? null, props: e.props }));
      }
      // What each component's tokens say they are for (Figma's variable descriptions, and a text style's own), for its
      // Documentation: an agent reads them to pick the right token, so a token with none is a line to write.
      const said = (await import('./control-center-data.mjs')).tokenDescriptions(readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? {});
      // Which token is for this? (layer-questions.mjs) A token says what it is for in Figma's description, or in the
      // intent layer: its own entry when it says more than its name and modes, or a line on a page that names it.
      const lq = await import('./layer-questions.mjs');
      const layerNow = (await import('./intent-layer.mjs')).readIntentLayer(ROOT, cfg);
      const answer = lq.tokenAnswerer({ layer: layerNow, describe: said });
      // Every Figma variable named after a component (advanced/buttonPromo/shadow/X) is that component's too, the
      // code using it or not.
      const vsnap = readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? {};
      // Every variable Figma has, of every kind: colours (by mode), sizes, and its switches, words, timings and effects.
      const allNames = [...new Set([...Object.values(vsnap.color ?? {}).flatMap((m) => Object.keys(m ?? {})), ...['sizing', 'booleans', 'strings', 'motion', 'effects'].flatMap((k) => Object.keys(vsnap[k] ?? {}))])];
      const sqz = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
      // A token belongs to every component that uses it: in its code, named after it, bound on its Figma component (the
      // structure snapshot names each variable a component's parts use), and what each of those points at (its alias
      // chain, primitives aside). A description written once in Figma then shows on every one of them.
      const prim = cfg.figma?.primitivePrefix ?? 'primitives/';
      const bare = (n) => String(n).replace(/\/colou?r$/, '');
      const known = new Set(allNames.map(bare));
      const struct = readJson(cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json')?.components ?? {};
      const boundBy = (entry) => { const out = new Set(); const walk = (o) => { if (typeof o === 'string') { if (known.has(bare(o))) out.add(bare(o)); } else if (o && typeof o === 'object') for (const v of Object.values(o)) walk(v); }; walk(entry); return out; };
      const chain = new Map();
      for (const m of Object.values(vsnap.aliases ?? {})) for (const [n, to] of Object.entries(m ?? {})) for (const t of to ?? []) if (!String(t).startsWith(prim)) { if (!chain.has(bare(n))) chain.set(bare(n), new Set()); chain.get(bare(n)).add(bare(t)); }
      const tokensOf = (name, extra = []) => {
        // Named after it: its name (navigation/TabMobile too, part by part) among the first segments of the token's path.
        const want = String(name).split('/').map(sqz).filter(Boolean);
        // Or its family's: a token group its name starts with, at a word (tooltip for tooltipOpen, card for cardTop).
        const head = String(name).split('/')[0];
        const family = (g) => g.length >= 4 && head.length > g.length && head.startsWith(g) && /^[A-Z0-9]/.test(head.slice(g.length));
        const mine = allNames.filter((n) => { const raw = n.split('/'), seg = raw.map(sqz); return [0, 1].some((i) => (want.length && want.every((w, k) => seg[i + k] === w)) || family(raw[i] ?? '')); }).map(bare);
        const set = new Set([...extra, ...mine, ...boundBy(struct[name])].filter(Boolean).map(bare));
        for (const n of [...set]) for (const t of chain.get(n) ?? []) set.add(t);
        return [...set].filter((n) => !n.startsWith(prim)).sort();
      };
      const used = new Set(), namesOf = new Map();
      for (const c of view.components) {
        const names = tokensOf(c.name, [...(c.allTokens ?? []).map((t) => t.figma), ...[...(c.ownTokens?.colors ?? []), ...(c.ownTokens?.sizes ?? [])].map((t) => t.figma)]);
        namesOf.set(c.name, names);
        names.forEach((n) => used.add(n));
        if (!names.length) continue;
        c.tokenDocs = { total: names.length, described: names.filter(said).map((n) => ({ figma: n, description: said(n) })), inLayer: names.filter((n) => !said(n) && answer(n)).map((n) => ({ figma: n, from: answer(n) })), missing: names.filter((n) => !answer(n)) };
      }
      // A Figma component with no page of its own (one the code does not have, or one to confirm): its tokens too, for
      // its row on the Status page.
      const onPage = new Set(view.components.map((c) => c.name));
      for (const name of Object.keys(struct)) {
        if (onPage.has(name) || name.startsWith('_')) continue;
        const names = tokensOf(name);
        namesOf.set(name, names);
        names.forEach((n) => used.add(n));
        const missing = names.filter((n) => !answer(n));
        if (missing.length) (view.pagelessTokens ??= {})[name] = { total: names.length, missing };
      }
      // Which components use each token, by its Figma name (without /color): the same reach as above (its code, its name,
      // its Figma bindings, the aliases), and the primitives those point at too, for the Tokens page's "Used by"; the
      // Figma components with no page of their own too (listed, unlinked).
      const chainAll = new Map();
      for (const m of Object.values(vsnap.aliases ?? {})) for (const [n, to] of Object.entries(m ?? {})) for (const t of to ?? []) { if (!chainAll.has(bare(n))) chainAll.set(bare(n), new Set()); chainAll.get(bare(n)).add(bare(t)); }
      // The code's own aliases too (--a: var(--b)), sizes and radii among them, which the colour aliases above do not hold.
      const cssRefs = new Map(), byVar = new Map();
      for (const m of String(allCss).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+)\s*:([^;{}]*)/g)) for (const v of m[2].matchAll(/var\(\s*(--[\w-]+)/g)) { if (!cssRefs.has(m[1])) cssRefs.set(m[1], new Set()); cssRefs.get(m[1]).add(v[1]); }
      const varOfName = (n) => '--' + String(n).replace(/\//g, '-');
      for (const n of allNames) { byVar.set(varOfName(n), bare(n)); byVar.set(varOfName(bare(n)), bare(n)); }
      const next = (n) => { const out = new Set(chainAll.get(n) ?? []); for (const v of [varOfName(n), varOfName(n + '/color')]) for (const r of cssRefs.get(v) ?? []) if (byVar.has(r)) out.add(byVar.get(r)); return out; };
      const usesBy = {};
      for (const [cname, cnames] of namesOf) {
        const set = new Set(cnames), queue = [...set];
        while (queue.length) for (const t of next(queue.shift())) if (!set.has(t)) { set.add(t); queue.push(t); }
        for (const n of set) (usesBy[n] ??= []).push(cname);
      }
      view.tokenUsesFigma = usesBy;
      // A token the code writes anywhere is used, whichever file writes it and however it spells it (the convention's
      // short name, or the whole path with its /default and /color).
      const { sourceFiles } = await import('./code-roots.mjs');
      const written = new Set();
      for (const text of [allCss, vueCss, ...sourceFiles(ROOT, cfg).map((f) => f.text)]) for (const m of String(text).matchAll(/var\(\s*--([\w-]+)/g)) written.add(sqz(m[1]));
      const spellings = (n) => { const p = String(n).split('/'); const out = [p.join('')]; if (p.at(-1) === 'default') out.push(p.slice(0, -1).join('')); const nd = p.filter((x) => x !== 'default'); out.push(nd.join(''), nd.join('') + 'color', p.join('') + 'color'); return out.map(sqz); };
      for (const n of known) if (!used.has(n) && !n.startsWith(prim) && spellings(n).some((x) => written.has(x))) used.add(n);
      // A token a brand sets its own value for, or one a brand points at, is the brand's to show or hide: used, whether
      // or not this brand's components bind it (a white-label system keeps tokens for brands to come).
      const brandFile = readJson(cfg.paths?.snapshotBrands ?? slashed(join(dirname(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-brands.snapshot.json')));
      for (const b of brandFile?.collections ?? []) for (const [n, modes] of Object.entries(b?.overrides ?? {})) {
        used.add(bare(n));
        for (const v of Object.values(modes ?? {})) if (v && typeof v === 'object' && v.alias) used.add(bare(v.alias));
      }
      view.usedTokens = [...used];
      view.notUsedYet = [...known].filter((n) => !n.startsWith(prim) && !used.has(n)).sort();
    } catch { /* none listed */ }
    for (const c of view.components) { const m = motionUi(c.cls, allCss); if (m) c.motion = m; }
    mark('data: Every token each component is drawn with');
    // Each icon as Figma has it (the icon snapshot, keyed by the code's symbol id): its Figma name and its size.
    // With its stroke when the capture read one (an icon drawn as a line in Figma: its weight, its cap, its join), in an
    // entry's own `stroke` or in the snapshot's `strokes`, keyed by the Figma name.
    const iconSnap = readJson(cfg.paths?.snapshotIcons ?? '') ?? {};
    const pictograms = packagePictograms(ROOT); if (pictograms.length) view.pictograms = pictograms;
    const strokeOf = (s) => (s && Number(s.weight) > 0 ? { weight: Number(s.weight), cap: String(s.cap ?? '').toLowerCase() || null, join: String(s.join ?? '').toLowerCase() || null } : null);
    view.iconFigma = Object.fromEntries(Object.entries(iconSnap)
      .filter(([, i]) => i && typeof i === 'object' && (i.name || i.viewBox))
      .map(([id, i]) => [id, { name: i.name ?? '', size: Number(String(i.viewBox ?? '').split(/[\s,]+/)[2]) || null, ...(strokeOf(i.stroke) ? { stroke: strokeOf(i.stroke) } : {}) }]));
    for (const [name, st] of Object.entries(iconSnap.strokes ?? {})) {
      const id = Object.keys(view.iconFigma).find((k) => view.iconFigma[k].name === name) ?? name;
      if (strokeOf(st)) view.iconFigma[id] = { ...(view.iconFigma[id] ?? { name, size: null }), stroke: strokeOf(st) };
    }
    mark('data: Each icon as Figma has it');
    // The page's own controls (its tabs, segmented control, buttons, fields, cards, tooltips, icon buttons, overlay) are
    // the template's, at the template's sizes, never the system's components: the page is the frame, the system what it
    // shows. Every pick is the template's default (view.ui empty).
    view.ui = { segmented: null, tabs: null, field: null, button: null, card: null, iconButton: null, tip: null, overlay: null, gaps: [] };
    mark('data: The page’s own controls');
    // Each screen's page review (read from its code, showroom-quality.mjs) and, when a model judged it, that judgment
    // (page-judgment.mjs, the last --judge-pages run; nothing is asked here), shown under the screen on its page.
    if (showroom.length) {
      try { const rv = await (await import('./page-judgment.mjs')).showroomReviews(ROOT, cfg); for (const s of showroom) if (rv[s.key]) Object.assign(s, rv[s.key]); } catch { /* no review: the screens alone */ }
    }
    if (showroom.length) view.showroom = showroom;
    mark('data: Each screen’s page review');
    // The system's logo at the top of the menu (controlCenter.logo, an SVG in the project), in place of its name: its white
    // or black drawn in the page's text colour, so it follows the page's light and dark; its other colours kept.
    if (controlCenterOf(cfg)?.version) view.version = String(controlCenterOf(cfg).version);   // the system's version, when the team sets it (else its changelog's newest release)
    // The one the setup names, else the team's own kept from its store (control-center-inputs.mjs logoOf): never another
    // system's mark, and with neither the system's own name stays.
    const { logoOf } = await import('./control-center-inputs.mjs');
    if (existsSync(resolve(ROOT, logoOf(cfg)))) {
      try {
        const raw = readFileSync(resolve(ROOT, logoOf(cfg)), 'utf8');
        const svg = raw.replace(/<\?xml[\s\S]*?\?>|<!DOCTYPE[\s\S]*?>|<script[\s\S]*?(?:<\/script\b[^>]*>|$)|\son\w+="[^"]*"/gi, '')
          .replace(/(fill|stroke)="(white|#fff|#ffffff|black|#000|#000000)"/gi, '$1="currentColor"').trim();
        if (/^<svg[\s>]/i.test(svg)) view.logo = { svg };
      } catch { /* no logo: the system's name stays */ }
    }
    if (showroomLive) view.showroomLive = showroomLive; else if (showroomLiveWhy) view.showroomLiveWhy = showroomLiveWhy;
    mark('data: The system’s logo at the top of the menu');
    // The system's brands (Figma's extended collections, --figma-brands): each a skin the page puts on what it shows of
    // the system (every preview, the Showroom), never on the page around them. The code is the same; only the variables
    // differ, declared again on the previews for the brand chosen, with every variable that points at one of them.
    let themeBrands = null;   // the brands a person can choose, for what is measured in each theme below
    try {
      const brandSnap = readJson(cfg.paths?.snapshotBrands ?? slashed(join(dirname(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-brands.snapshot.json')));
      if (brandSnap?.collections?.length) {
        const { brandList, brandCss, brandDeclarations, valueFaults } = await import('./figma-brands.mjs');
        // Brands kept before their values were checked as they are read (--brands-css, --figma-brands): the page's check
        // stops on what is wrong in them (control-center-check.mjs), before anyone exports it.
        const wrong = valueFaults(brandSnap); if (wrong.length) view.brandFaults = wrong;
        const { tokenToVar, resolveNamingSpec } = await import('./naming-convention.mjs');
        const spec = resolveNamingSpec(cfg), toVar = (n) => (String(n).startsWith('--') ? n : tokenToVar(n, spec));
        const varsSnap = readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? {};
        // The code's own value of each variable in each mode (its :root block, then the mode's own block), so a brand is
        // drawn on the library's values where they differ from the code's (onLibrary).
        const { onLibrary } = await import('./figma-brands.mjs');
        const allModes = [...(cfg.figma?.modes ?? []), ...(cfg.figma?.collections ?? []).flatMap((c) => c.modes ?? [])];
        // Each mode's variables read as the system writes them: a mode written as a media query (dark-media) is that
        // query's block, never folded into the base mode's (read flat, a system's dark values were its light ones too).
        const { modeDeclsOf, tokensThrough } = await import('./figma-brands.mjs');
        const modeDecls = (name) => modeDeclsOf(systemCss, name, allModes);
        const declsOf = {};
        const codeValue = (n, mode) => {
          const d = (declsOf[mode] ??= modeDecls(mode));
          let v = d[toVar(n)], hops = 0;
          while (v && /^var\((--[\w-]+)\)$/.test(v) && hops++ < 12) v = d[/^var\((--[\w-]+)\)$/.exec(v)[1]];
          return v ?? null;
        };
        const list = brandList(onLibrary(brandSnap, codeValue));
        // Each attribute axis of the page (colour, size), its modes by Figma's names: the root one where no attribute is
        // set (or set to it on purpose), each other one where its attribute is.
        const rootLabels = new Set([...(cfg.figma?.modes ?? []), ...(cfg.figma?.collections ?? []).flatMap((c) => c.modes ?? [])].filter((m) => (m.cssSelector ?? 'root') === 'root').map((m) => String(m.name).toLowerCase()));
        const keyOfMode = (label) => [...(cfg.figma?.modes ?? []), ...(cfg.figma?.collections ?? []).flatMap((c) => c.modes ?? [])].find((m) => String(m.name).toLowerCase() === String(label).toLowerCase())?.snapshotKey ?? String(label).toLowerCase();
        const axes = (view.modes ?? []).filter((a) => a.attr && !a.classes).map((a) => {
          const root = a.values.find((v) => v.value === '') ?? a.values.find((v) => rootLabels.has(String(v.label).toLowerCase())) ?? a.values[0];
          return { attr: a.attr, baseValue: root.value || null, modes: a.values.map((v) => ({ name: v.label, key: keyOfMode(v.label), attr: v === root ? null : a.attr, value: v.value })) };
        });
        // A number Figma keeps without a unit is a size in pixels, unless it is a weight, an opacity or a ratio.
        const unit = (v, name) => (typeof v === 'number' ? (/^(\w*weight|opacity|appearance|alpha|ratio|z-?index|scale|flex\w*|order|count|\w*display)$/i.test(String(name).split('/').pop()) ? String(v) : `${v}px`) : typeof v === 'boolean' ? String(v) : v);
        const scope = '.cc-layout, .pg-preview, .pg-frame, .pg-frame-stage, .pg-variants, .pg-offstage, .pg-anat-wrap, .cc-thumb, .cc-showroom, .type-list, .cc-type-family, .cc-overlay-host, .cc-wi-view';   // .cc-wi-view: the token editor's components, drawn in the mode chosen there   // .cc-layout: the guide around them takes the brand's colours, corners and family too (the page re-maps those roles)
        // The system's own variables (each group's parts) and its value of one in a mode, so a layer a brand switches off
        // (a border's or a shadow's display set to false) draws nothing.
        const names = [...new Set([...Object.values(varsSnap.color ?? {}).flatMap((m) => Object.keys(m ?? {})), ...Object.keys(varsSnap.sizing ?? {}), ...list.flatMap((b) => Object.keys(b.overrides))])];
        const baseValue = (v, key) => varsSnap.color?.[key]?.[v] ?? varsSnap.sizing?.[v] ?? null;
        // Brands kept as stylesheets name the code's variables, and the system's tokens in Figma are often others that
        // point at them: each token by Figma's name is given the value it comes to inside the brand (tokensThrough), so
        // Identity and the Tokens page show the brand as its previews do.
        const sheets = new Set((brandSnap.collections ?? []).filter((c) => c.root === 'stylesheet').map((c) => c.name));
        const figmaNames = names.filter((n) => !String(n).startsWith('--'));
        for (const b of list) {
          if (!(b.collections ?? []).some((c) => sheets.has(c))) continue;
          b.through = tokensThrough(b.overrides, { names: figmaNames, toVar, decls: modeDecls });
        }
        // Brands kept as stylesheets name each variable as the code does (--primitives-green): back to Figma's name where
        // the system has one, so what points at it is written again too.
        const fromCss = new Map(names.map((n) => [toVar(n), n]));
        const named = (k) => (String(k).startsWith('--') ? fromCss.get(k) ?? k : k);
        const rename = (o) => Object.fromEntries(Object.entries(o ?? {}).map(([k, by]) => [named(k), Object.fromEntries(Object.entries(by ?? {}).map(([m, v]) => [m, v && typeof v === 'object' && 'alias' in v ? { ...v, alias: named(v.alias) } : v]))]));
        for (const b of list) { b.overrides = rename(b.overrides); b.ownOverrides = rename(b.ownOverrides); }
        // A token's value worked out through the brand comes last: the brand's own line for that variable may point at a
        // variable of the code only (var(--neutral-900)), which nothing that reads Figma's names can follow.
        for (const b of list) if (b.through) { b.overrides = { ...b.overrides, ...b.through }; b.ownOverrides = { ...b.ownOverrides, ...b.through }; delete b.through; }
        themeBrands = { list, modes: allModes };
        // The links between variables as the library has them (base/border/top points at base/border/left), over the
        // system's own, so a brand that changes one changes what points at it, as Figma does.
        const links = JSON.parse(JSON.stringify(varsSnap.aliases ?? {}));
        for (const c of brandSnap.collections ?? []) for (const [n, by] of Object.entries(c.library ?? {})) for (const [m, x] of Object.entries(by ?? {})) {
          const key = keyOfMode(m);
          if (x && typeof x === 'object' && x.alias) (links[key] ??= {})[n] = [x.alias];
        }
        const declared = new Set([...systemCss.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
        const css = brandCss(list, { axes, aliases: links, toVar, scope, unit, names, baseValue, exists: (n) => declared.has(toVar(n)) });
        themeBrands.whole = (b) => axes.flatMap((a) => a.modes).map((m) => [m.name, brandDeclarations(b.overrides, m.name, links[m.key] ?? {}, { names, baseValue: (v) => baseValue(v, m.key), exists: (n) => declared.has(toVar(n)) }, b.overrides)]);
        // What a brand overrides that the code has no variable for: said, so a name that differs is found.
        const known = new Set([...systemCss.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
        const unknown = [...new Set(list.flatMap((b) => Object.keys(b.overrides)))].filter((n) => !known.has(toVar(n)));
        // The families a brand draws in (a fontFamily it overrides, in any mode), so the page can load or name them.
        const fontsOf = (b) => [...new Set(Object.entries(b.overrides).filter(([n]) => /font-?family$/i.test(n)).flatMap(([, by]) => Object.values(by ?? {})).filter((v) => typeof v === 'string').map((v) => v.split(',')[0].trim().replace(/^["']|["']$/g, '')))];
        // Each brand's family the project keeps the files of (paths.fonts, else fonts/), embedded so the page draws it on
        // any computer; one it does not keep is loaded from Google Fonts, or named, by the page.
        const { fontFaces } = await import('./figma-brands.mjs');
        const fontDir = resolve(ROOT, cfg.paths?.fonts ?? 'fonts');
        const fontFiles = []; const walkFonts = (d) => { let ns; try { ns = readdirSync(d); } catch { return; } for (const n of ns) { const p = join(d, n); try { if (statSync(p).isDirectory()) walkFonts(p); else if (/\.(woff2?|otf|ttf)$/i.test(n)) fontFiles.push({ name: n, data: readFileSync(p) }); } catch {} } };
        walkFonts(fontDir);
        const families = [...new Set(list.flatMap((b) => fontsOf(b)))];
        const facesOf = new Map(families.map((f) => [f, fontFaces(f, fontFiles)]));   // each family's files read once
        // Which brand each theme belongs to (brand-tree.mjs): the choice beside the page's title groups them so.
        const { brandTree, treeLines } = await import('./brand-tree.mjs');
        const sourceOf = Object.fromEntries(list.map((b) => [b.key, (brandSnap.collections ?? []).find((c) => (b.collections ?? []).includes(c.name) && c.source)?.source ?? null]));
        const tree = brandTree(list, { declared: cfg.brands?.tree ?? null, sources: sourceOf });
        for (const l of treeLines(tree)) console.log(l);
        view.brands = { tree, file: brandSnap._file ?? null, embedded: families.filter((f) => facesOf.get(f).length), faces: [...facesOf.values()].flat().join('\n'), read: brandSnap._read ?? null, list: list.map((b) => ({ key: b.key, name: b.name, parent: b.parent, own: b.own, overrides: Object.keys(b.overrides).length, fonts: fontsOf(b) })), css, unknown };
      }
    } catch (e) { view.brandsError = String(e.message).split('\n')[0]; }
    mark('data: The system’s brands');
    // Each theme's own token files, for the first choice of every menu of token files: given back as they are, or with what
    // was changed on the page (own-offer.mjs). files: what the menu names, and why where a theme has none to give.
    if (view.tokenMaker) try {
      const { ownData, menuOf } = await import('./own-format-files.mjs'), { themeSheets } = await import('./theme-sheets.mjs'), { makerSource } = await import('./token-maker.mjs');
      const { tokenToVar, resolveNamingSpec } = await import('./naming-convention.mjs'), spec = resolveNamingSpec(cfg);
      const names = Object.fromEntries((view.allVars ?? []).map((v) => [v.var ?? tokenToVar(v.figma, spec), v.figma])), toVar = (n) => (String(n).startsWith('--') ? n : tokenToVar(n, spec));
      // What a theme kept in Figma alone sets, as its first file says it: a size is a number there, and pixels in a file.
      const saidAs = (n, v) => { const to = v && typeof v === 'object' && v.alias; return to ? (v.opacity != null && v.opacity < 100 ? `color-mix(in srgb, var(${toVar(to)}) ${v.opacity}%, transparent)` : `var(${toVar(to)})`) : v && typeof v === 'object' ? null : typeof v === 'number' && !/weight|opacity|ratio|index|scale|display/i.test(n) ? `${v}px` : String(v); };
      const made = Object.fromEntries((themeBrands?.list ?? []).map((b) => { const by = {}; for (const [n, x] of Object.entries(b.ownOverrides ?? {})) for (const [m, v] of Object.entries(x ?? {})) { const s = saidAs(n, v); if (s != null) (by[m] ??= {})[toVar(n)] = s; } return [b.key, by]; }));
      // Everything a theme comes to, its parents' values and what follows them too: for files that point at nothing.
      const whole = (key) => { const b = (themeBrands?.list ?? []).find((x) => x.key === key), by = {}; if (!b) return null; for (const [m, decl] of themeBrands.whole(b)) for (const [n, v] of decl) { const s = saidAs(n, v); if (s != null) (by[m] ??= {})[toVar(n)] = s; } return by; };
      const data = ownData(ROOT, cfg, view.brands?.list ?? [], { sheets: themeSheets(ROOT, cfg, view.brands?.list ?? []), made, whole, names });
      view.tokenMaker.code = makerSource(data);
      view.tokenMaker.files = menuOf(data, view.brands?.list ?? []);
    } catch { /* the menu keeps the standard formats */ }
    mark('data: The system’s own token files');
    // What the tokens owe, rows of the Status page under The system: descriptions to write in Figma and tokens equal
    // in every mode, a decision each. A token one component uses is the system's own choice, not a task.
    if (cfg.systemHealth !== false && !opts.only?.length && !opts.partsOnly) try {
      const { tokenTodos } = await import('./system-advice.mjs');
      // A token in the code that points at one declared nowhere (the system's code and its products'), with the commit
      // that removed it when the history has one.
      const { danglingCodeAliases } = await import('./system-advice.mjs');
      const { sourceFiles } = await import('./code-roots.mjs');
      let asked = 0;
      const removed = (t) => {
        if (asked++ >= 30) return null;
        const r = spawnSync('git', ['log', `-S${t}:`, '-1', '--format=%h %as'], { cwd: ROOT, encoding: 'utf8', timeout: 5000 });
        const [sha, date] = String(r.stdout ?? '').trim().split(' ');
        return r.status === 0 && sha ? { sha, date } : null;
      };
      const dangling = danglingCodeAliases(sourceFiles(ROOT, cfg), { removed });
      const { brandNames } = await import('./code-roots.mjs');
      view.handFonts = (await import('./system-advice.mjs')).handWrittenFamilies(systemCss).filter((h) => !/monospace|mono\b/i.test(h.value));
      const mixedAway = (await import('./system-advice.mjs')).mixedAwayColours(sourceFiles(ROOT, cfg), readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? {});
      view.mixedAway = mixedAway.map((x) => ({ var: x.token, other: x.other, share: x.share, by: x.by }));
      const varsSnap = readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? {};
      // A pair the team keeps apart on purpose (kept-apart.mjs) is no Same value row: decided once.
      const apart = (await import('./kept-apart.mjs')).apartPairs({ vars: varsSnap, decisions: (await import('./kept.mjs')).readKept(ROOT) });
      view.systemTodo = tokenTodos({ apart, vars: varsSnap, dangling, mixedAway, css: systemCss, usedTokens: view.usedTokens ? new Set(view.usedTokens) : null, codeNames: (view.notInFigma ?? []).map((k) => k.name), componentTokens: new Set((view.allComponents ?? view.components).flatMap((c) => [...(c.tokenDocs?.missing ?? []), ...(c.tokenDocs?.described ?? []).map((d) => d.figma)])), brands: brandNames(ROOT, cfg), components: (view.allComponents ?? view.components).map((c) => c.name), primitivePrefix: cfg.figma?.primitivePrefix ?? 'primitives/' });
      // What goes wrong only when two modes are on together, from the last audit's reading in the browser.
      const { comboTodos } = await import('./mode-combos.mjs');
      view.systemTodo.push(...comboTodos(readJson(join(OUT_DIR, 'mode-combinations.json'))));
      // What the browser check found on each product's own page, checked as a whole.
      const { productA11yTodos } = await import('./a11y-check.mjs');
      view.systemTodo.push(...productA11yTodos(readJson(join(OUT_DIR, 'a11y.json'))));
      // The criteria that belong to a page, tried on the products' own pages: one row for each left to fix or to check.
      const { pageCriteriaTodos } = await import('./page-criteria.mjs');
      const { WCAG22: W22 } = await import('./wcag21.mjs');
      view.systemTodo.push(...pageCriteriaTodos(readJson(join(OUT_DIR, 'a11y.json'))?.pages, Object.fromEntries(W22.map((k) => [k.sc, k.name]))));
      // Where a product's page is laid out otherwise than its designed screens.
      const { screenTodos } = await import('./screen-parity.mjs');
      view.systemTodo.push(...screenTodos(readJson(join(OUT_DIR, 'screens.json'))));
    } catch { /* advice: the page builds without it */ }
    mark('data: What the tokens owe');
    let figmaPairs = null;   // the Figma colour pairs that fail, for the review of a colour fix below
    // What the Figma file owes for accessibility, read from Figma alone (design-a11y.mjs): each gap on its component's
    // page and the Tasks page, for whoever keeps the Figma file; a colour pair no component draws, under The system.
    // A role not stated yet is said by the component's own accessibility list already.
    if (cfg.designA11y !== false) try {
      const { designA11yGaps, wcagOf, systemGapTodo } = await import('./design-a11y.mjs');
      const { figmaLink } = await import('./figma-link.mjs');
      // A colour pair's change in the words a person decides on: what to use instead, and where it comes from when
      // another component lends it. Its contrast is in the pictures beside it, so the sentence carries none (the
      // owner's, 22 December 2026).
      const { withOpacity } = await import('./contrast-fix.mjs');
      // A colour per mode: the failing token pointed at each mode's own (contrast-fix.mjs perMode).
      const perMode = (pm) => { const ms = Object.entries(pm), one = new Set(ms.map(([, x]) => `${x.token}@${x.opacity ?? 1}`)).size === 1;
        return one ? withOpacity(ms[0][1].token, ms[0][1].opacity, ms[0][1].opacityToken) : ms.map(([m, x]) => `${withOpacity(x.token, x.opacity, x.opacityToken)} in ${m}`).join(' and '); };
      const plainFix = (g) => g.gap ? 'no colour in the system is readable here'
        : g.usePerMode ? `${g.useKept?.length ? `in ${Object.keys(g.usePerMode).join(' and ')}, ` : ''}point \`${g.textToken}\` at ${perMode(g.usePerMode)}${g.useKept?.length ? `. It stays as it is in ${g.useKept.join(' and ')}, where it already passes` : ''}`
        : `use ${withOpacity(g.useToken, g.useOpacity, g.useOpacityToken)} instead of \`${g.textToken}\`${g.borrowed ? `. It is \`${g.borrowed}\`'s colour, so it changes when \`${g.borrowed}\` does` : ''}`;
      const props = readJson(cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json') ?? {};
      const gapsOf = async (vars) => designA11yGaps({ primitives: (await import('./primitive-rule.mjs')).primitivesAllowedIn(ROOT, cfg), leaving: (await import('./token-leaving.mjs')).leavingNamesIn(ROOT, cfg), props, structure: readJson(cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json')?.components ?? {},
        vars, cfg, skeleton: readJson((await import('./figma-capture.mjs')).componentFiles(cfg).skeleton), measured: (await import('./contract-a11y.mjs')).readA11yFacts(ROOT)?.components ?? null, only: opts.only?.length ? opts.only : null }).filter((g) => g.kind !== 'norole');
      const sysVars = readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json');
      const sysGaps = await gapsOf(sysVars);
      // The same read in each theme a person can choose, in its own colours and every mode (brand-modes.mjs): what only
      // one theme has is shown while that theme is chosen, and what a theme does not have is not shown in it.
      const bm = await import('./brand-modes.mjs'), byBrand = {}, themeVars = {};
      if (sysVars?.color) for (const b of bm.offeredBrands(themeBrands?.list ?? [])) { themeVars[b.key] = bm.brandVars(sysVars, b, { modes: themeBrands.modes }); byBrand[b.key] = await gapsOf(themeVars[b.key]); }
      const { base, themed } = bm.gapsByTheme(sysGaps, byBrand);
      const pairGaps = (list) => list.filter((g) => g.kind === 'contrast' && g.textToken);
      figmaPairs = { findings: pairGaps(sysGaps), themes: Object.keys(byBrand).map((k) => ({ key: k, findings: pairGaps(byBrand[k]), vars: themeVars[k] })), vars: sysVars, components: Object.keys(props).filter((n) => !n.startsWith('_')) };
      const byName = new Map(view.components.map((c) => [c.name, c]));
      for (const g of [...base, ...themed]) {
        const inThemes = { ...(g.notIn ? { notIn: g.notIn } : {}), ...(g.themes ? { themes: g.themes } : {}) };
        const row = { check: g.advice ? 'Advice for the Figma file' : 'Accessibility in the Figma file', what: g.text, plain: `${g.text.replace(/\s*\(WCAG [^)]*\)/, '')}.`, who: 'figma', todo: `In Figma, ${g.kind === 'contrast' && g.textToken ? plainFix(g) : g.fix}.`, wcag: wcagOf(g), from: 'Read from the Figma file', ...(g.kind === 'contrast' && g.textToken && g.bg ? { pair: [g.textToken, g.bg] } : {}), ...inThemes };
        const c = g.component && byName.get(g.component);
        if (c) (g.themes ? (c.a11yThemed ??= []) : (c.a11yFindings ??= [])).push(row);
        // A part of Figma with no page here (a menu's row, a table's cell) is named on its row and opens in Figma. Advice
        // is to check, never an issue.
        else if (!opts.only?.length) (view.systemTodo ??= []).push({ ...systemGapTodo(g, { say: row.plain, todo: row.todo }), ...(g.component ? { part: g.component, figmaUrl: figmaLink(cfg.figmaFileKey, props[g.component]?.nodeId) } : {}), ...inThemes });
      }
    } catch { /* advice: the page builds without it */ }
    mark('data: What the Figma file owes for accessibility');
    // Every contrast failure as a swap a person reads before a fix changes colours in bulk (contrast-swaps.mjs): the
    // token now and what it sits on, the contrast now, a colour the system already has proposed in its place,
    // the contrast after in every mode, and the components it reaches. The browser's come named from its run
    // (a11y.json), the Figma colour pairs from the variables.
    try {
      const cs = await import('./contrast-swaps.mjs');
      const browser = readJson(join(OUT_DIR, 'a11y.json'))?.swaps ?? [];
      const primitivesOk = (await import('./primitive-rule.mjs')).primitivesAllowedIn(ROOT, cfg);
      const leaving = (await import('./token-leaving.mjs')).leavingNamesIn(ROOT, cfg);
      const swapsOf = (findings, vars) => (findings?.length && vars?.color ? cs.swapRows(cs.figmaFindings(findings), { primitives: primitivesOk, leaving, palette: vars.color, components: figmaPairs.components }) : []);
      const figma = figmaPairs ? swapsOf(figmaPairs.findings, figmaPairs.vars) : [];
      // A theme's own pairs, in its own colours: only those that differ from the system's.
      const asSystem = new Set(figma.map((r) => JSON.stringify(r)));
      for (const th of figmaPairs?.themes ?? []) for (const r of swapsOf(th.findings, th.vars)) if (!asSystem.has(JSON.stringify(r))) figma.push({ ...r, theme: th.key });
      if (browser.length || figma.length) view.contrastSwaps = [...figma.map((r) => ({ ...r, from: 'figma' })), ...browser.map((r) => ({ ...r, from: 'browser' }))];
      // A contrast measured on a background the system does not have: said apart, with no swap (contrast-swaps.mjs).
      const apart = readJson(join(OUT_DIR, 'a11y.json'))?.offGround ?? [];
      if (apart.length) view.contrastOffGround = apart;
    } catch { /* advice: the page builds without it */ }
    // The designed screens, once read for accessibility (--figma-a11y, screen-a11y.mjs): each problem a task for whoever
    // keeps the Figma file, opening its layer in Figma. A build of some components leaves the screens to the full one.
    if (!opts.only?.length) try {
      const sa = await import('./screen-a11y.mjs');
      const snap = readJson(cfg.paths?.screenA11y ?? slashed(join(dirname(cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json'), 'figma-screen-a11y.snapshot.json')));
      if (snap?.screens?.length) {
        const { annotatedRole } = await import('./design-a11y.mjs');
        const { figmaLink } = await import('./figma-link.mjs');
        const props = readJson(cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json') ?? {};
        const roles = Object.fromEntries(Object.entries(props).filter(([k, v]) => !k.startsWith('_') && v && typeof v === 'object').map(([k, v]) => [k, annotatedRole(v)]).filter(([, r]) => r));
        const { WCAG22: wcag } = await import('./wcag21.mjs');
        const todos = sa.screenA11yTodos(sa.screenA11yFindings(snap, { roles }), { linkOf: (id) => figmaLink(cfg.figmaFileKey, id), wcag });
        if (todos.length) view.systemTodo = [...(view.systemTodo ?? []), ...todos];
      }
    } catch { /* advice: the page builds without it */ }
    mark('data: The designed screens, read for accessibility');
    // Which code file is each Figma component (component-pairing.mjs): a pair on one sign only is a proposal, never
    // applied, and a component only in Figma with files near its name names them. Each is a decision on the Status page:
    // confirm it, or pin it in ds-config.json → componentFiles.
    if (!opts.only?.length) try {
      const { pairingTasks } = await import('./component-pairing.mjs');
      const { inProgressNames } = await import('./in-progress.mjs');
      const pr = (await context()).locator.pairing?.();
      if (pr) for (const t of pairingTasks(pr, { ROOT, skip: new Set(await inProgressNames(ROOT, cfg)) })) (view.systemTodo ??= []).push({ who: 'both', area: 'Parity', type: 'Component pairing', kind: 'Pairing', pairing: t.name, match: t.kind, say: t.say, todo: t.todo });
    } catch { /* advice: the page builds without it */ }
    mark('data: Which code file is each Figma component');
    // The text styles the token check found differing from the code, the family when it does, and the styles it could not
    // compare in full: a decision each on the Status page.
    if (!opts.only?.length) try {
      const { typographyTodos } = await import('./control-center-data.mjs');
      const tt = typographyTodos(check ?? {}, readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? {});
      if (tt.length) view.systemTodo = [...(view.systemTodo ?? []), ...tt];
    } catch { /* the page builds without it */ }
    mark('data: The text styles the token check found differing from t');
    // A product still on an older version past a release's day (releases.mjs): a task on the Tasks list, for its team.
    if (!opts.only?.length) try {
      const rel = await import('./releases.mjs');
      if (rel.readReleases(ROOT).length) {
        const { impacts, products } = await rel.projectImpacts(ROOT, cfg);
        const late = rel.lateTodos(impacts, products, cfg);
        if (late.length) view.systemTodo = [...(view.systemTodo ?? []), ...late];
      }
    } catch { /* the page builds without it */ }
    mark('data: A product still on an older version past a release’s d');
    let builtNow = null;
    const drawnUses = {};   // what a component of CSS classes, or one that picks what it places when it runs, holds in its drawn markup: kept for the contracts, which draw nothing
    // Its parity with Figma: each fact the agreed record holds (equal on both sides, since when), its props and tokens,
    // what differs, what the code does not build and what the last audit could not compare (its census). Then how a
    // product brings it in (its import line and its file) and the system's components it is built with.
    try {
      const { parityView, parityRows, importOf, stylesheetImport, scriptUses } = await import('./control-center-data.mjs');
      const checkedAt = new Date().toISOString();   // the token check ran just now, for this page
      const { loadAgreed } = await import('./agreed.mjs');
      const agreedRec = loadAgreed(ROOT);
      const census = readJson(join(OUT_DIR, 'census.json'))?.components ?? {};
      const built = await builtFromNow(view.allComponents ?? view.components, (n) => (codeOnly.some((k) => k.name === n) ? fileOf[n] : null) ?? liveApi.get(n)?.file ?? fileOf[n], { stories: true });
      builtNow = built;
      for (const k of view.notInFigma ?? []) if (built[k.name]?.uses.length) k.uses = built[k.name].uses;
      // the package a file belongs to (a package.json between it and the project root, the root's own not counted)
      const pkgOf = (file) => {
        for (let d = dirname(file); d && d !== '.' && d !== '/'; d = dirname(d)) {
          const j = readJson(join(d, 'package.json'));
          if (j?.name) return { name: j.name, dir: d };
        }
        return null;
      };
      // A component of CSS classes as a product brings it in, read from the code: the stylesheet that holds its rule, by
      // the name its package's exports give it (the project's own package counts), and the functions of the system's own
      // script that build or drive it (systemScripts), each by the name the script gives it.
      const pkgFor = (file) => {
        const p = pkgOf(file);
        if (p) return { ...p, exports: readJson(join(p.dir, 'package.json'))?.exports ?? null };
        const j = readJson('package.json');
        return j?.name ? { name: j.name, dir: '.', exports: j.exports ?? null } : null;
      };
      const ownSheets = [...new Set([...themeFiles, ...(ctx?.componentSheets ?? [])])].filter((f) => !String(f).startsWith('..') && existsSync(resolve(ROOT, f))).map((f) => [f, readText(f)]).filter(([, t]) => t);
      const scripts = (Array.isArray(cfg.systemScripts) ? cfg.systemScripts : []).map((f) => [f, readText(f)]).filter(([, t]) => t);
      const { ruleLines: rulesOf } = await import('./control-center-data.mjs');
      const cssImport = (c) => {
        const file = (c.cls && ownSheets.find(([, t]) => rulesOf(t, c.cls).length)?.[0]) || themeFiles.find((f) => existsSync(resolve(ROOT, f)));
        const imp = file ? stylesheetImport({ file, pkg: pkgFor(file) }) : null;
        if (!imp) return null;
        const uses = scripts.flatMap(([f, t]) => { const fns = scriptUses({ text: t, cls: c.cls, name: c.name }); if (!fns.length) return []; const from = stylesheetImport({ file: f, pkg: pkgFor(f) }).from; return [fns.every((x) => x.exported) ? { line: `import { ${fns.map((x) => x.name).join(', ')} } from '${from}';`, from, module: true } : { line: fns.map((x) => `${x.name}(${x.args})`).join('; '), from, module: false }]; });
        return uses.length ? { ...imp, uses } : imp;
      };
      // Each component as Figma draws it (its bound variables), so a value row can say where it is and what sets it.
      const structAll = readJson(cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json')?.components ?? {};
      for (const c of view.components) {
        const ownControls = (c.controls ?? []).filter((k) => !k.within);   // one set on a component inside it is no prop of its own
        c.parity = parityView({ name: c.name, agreed: agreedRec, census: census[c.name] ?? null, differences: c.differences ?? [], controls: ownControls, unbuilt: c.unbuilt ?? [], ownTokens: c.ownTokens ?? null });
        c.parity.rows = parityRows({ name: c.name, propsSnap, controls: ownControls, unbuilt: c.unbuilt ?? [], codeProps: c.api?.props ?? {}, allTokens: c.allTokens ?? [], check, agreed: agreedRec, propsAt: propsSnap._updated ?? null, checkedAt, slotParts: (c.anatomy ?? []).filter((x) => x.slot), structure: structAll[c.name] ?? null, rootClass: c.cls ?? null });
        // A property its own code lacks and a part it is used with has: said on its row, still a difference.
        const { besideFor, suggestionFor } = await import('./prop-binding.mjs'), own = liveApi.get(c.name)?.props ?? {};
        for (const r of c.parity.rows) if (r.type === 'Prop' && r.status === 'figma') { const d = Object.entries(propsSnap[c.name]?.properties ?? {}).find(([k]) => k.split('#')[0] === r.figma.name)?.[1]; if (suggestionFor(r.figma.name, Object.keys(own), { def: d, codeProps: own, component: c.name })) continue; const at = besideFor(r.figma.name, d, c.partsBeside ?? [], { component: c.name }); if (at) r.beside = at; }
        delete c.partsBeside;
        const text = c.api?.file ? readText(c.api.file) : '';
        if (built[c.name]?.uses.length) c.uses = built[c.name].uses;
        if (built[c.name]?.unread) c.usesUnread = built[c.name].unread;   // why the list may be short
        const drawn = built[c.name]?.from === 'drawn' ? built[c.name].uses : built[c.name]?.drawn;
        if (drawn) drawnUses[c.name] = drawn;
        if (c.api?.tag) {
          const imp = importOf({ tag: c.api.tag, syntax: c.api.syntax, exportName: c.api.exportName, file: c.api.file, heldIn: c.api.heldIn ?? null, text, pkg: pkgOf(c.api.file), template: controlCenterOf(cfg)?.importFrom ?? null });
          if (imp) c.import = imp;
          if (text && text.length <= 200000) c.source = { file: c.api.file, text };
        }
        // A component that is CSS classes: a product brings it in with the system's stylesheet.
        if (!c.import && (!c.api?.tag || c.api.syntax === 'html')) { const own = cssImport(c); if (own) c.import = own; }
      }
    } catch { /* the page shows what it has */ }
    mark('data: Its parity with Figma');
    // Its parts: the components only ever placed inside it (component-parts.mjs), each shown and documented in it, never
    // listed as a component of its own; and what the engine could not settle, asked of the team.
    try {
      const { partsOf, partAnswers, OWN_COMPONENT } = await import('./component-parts.mjs');
      const ilMod = await import('./intent-layer.mjs');
      const ilSnap = ilMod.readIntentLayer(ROOT, cfg);
      const names = view.components.map((c) => c.name);
      const pageOf = ilSnap ? ilMod.matchComponents(names, ilSnap.entities, ilMod.codeFilesOf(ROOT, cfg)) : new Map();
      const said = partAnswers({
        descriptions: Object.fromEntries(view.components.map((c) => [c.name, c.description ?? ''])),
        rootParts: Object.fromEntries(names.map((n) => [n, Object.keys(pageOf.get(n)?.parts ?? {}).filter((p) => names.includes(p))])),
        // "tileCardRow is a component of its own, not a part of tileCardBank.": a decision on any page.
        ownComponents: (ilSnap?.entities ?? []).flatMap((e) => e.decisions ?? []).map((d) => OWN_COMPONENT.exec(typeof d === 'string' ? d : d?.text ?? d?.what ?? '')?.[1]).filter((n) => n && names.includes(n)),
      });
      const { partOf, partsByRoot, questions } = partsOf({ names, uses: Object.fromEntries(view.components.map((c) => [c.name, c.uses ?? []])), said, held: Object.fromEntries(view.components.filter((c) => c.api?.partOf).map((c) => [c.name, c.api.partOf])) });
      for (const c of view.components) {
        if (partOf[c.name]) {
          const root = partOf[c.name].root, page = pageOf.get(root);
          c.partOf = { root, by: partOf[c.name].by, docs: page?.parts?.[c.name] ?? [], page: page ? { file: page.spec ?? page.file, url: page.specUrl ?? page.url ?? null } : null };   // the spec a person edits, when it has one
        }
        if (partsByRoot[c.name]) c.parts = partsByRoot[c.name];
      }
      if (questions.length) view.partQuestions = questions;
      // The Documentation page: a part asks for no page of its own (its documentation is its root's Parts section), and
      // a page of its own is moved there: what it says copied under Parts, then the page deleted.
      if (view.intentLayer?.pages) {
        view.intentLayer.noPage = (view.intentLayer.noPage ?? []).filter((n) => !partOf[n]);
        for (const n of Object.keys(view.intentLayer.noPageOthers ?? {})) if (partOf[n]) delete view.intentLayer.noPageOthers[n];
        for (const p of view.intentLayer.pages) {
          const root = p.component && partOf[p.component]?.root;
          if (!root || p.action === 'delete') continue;
          p.partOf = root;
          p.action = 'move'; p.decision = 'Move';
          p.todo = [`Move ${p.component}'s guidance into ${root}'s page, then remove this page. ${p.component} only lives inside ${root}.`];
        }
      }
      // Kept for the contracts and llms.txt, which the next run writes from it.
      const { PARTS_FILE, readParts } = await import('./component-parts.mjs');
      const before = opts.only?.length ? readParts(ROOT, OUT_DIR, { readFileSync, join })?.uses ?? {} : {};   // a page for some components says nothing of the others
      mkdirSync(join(ROOT, OUT_DIR), { recursive: true });
      writeFileSync(join(ROOT, OUT_DIR, PARTS_FILE), JSON.stringify({ partOf: Object.fromEntries(view.components.filter((c) => c.partOf).map((c) => [c.name, c.partOf])), questions, uses: { ...before, ...drawnUses } }, null, 2) + '\n');
    } catch { /* every component stands on its own */ }
    mark('data: Its parts');
    // Its links (Figma, its code, the team's documentation) and its changelog: the commits that changed it, each with
    // the release it shipped in and its pull request. The system's own links go on the overview.
    if (!opts.partsOnly) try {   // the page's to say, and slow to read
      const { repoUrl, changelogs, figmaChangelogs, commitUrl, prUrl, fileUrlFrom, defaultBranch, ticketOf, releaseLog, historyStart } = await import('./component-changelog.mjs');
      const fileUrl = fileUrlFrom(ROOT);
      const { figmaLink, figmaNodeIds } = await import('./figma-link.mjs');
      const { ruleLines } = await import('./control-center-data.mjs');
      const repo = repoUrl(ROOT), branch = controlCenterOf(cfg)?.branch ?? defaultBranch(ROOT), ids = figmaNodeIds(ROOT, cfg);
      // Only the project's own files: a product's stylesheet beside it (../a-product) has its own history and repository.
      const inRepo = (f) => !/^\.\.?[/]|^\//.test(String(f).replace(/^\.\//, '')) && !String(f).startsWith('..');
      const sheets = [...new Set([...themeFiles, ...(ctx?.componentSheets ?? [])])].filter(inRepo).map((f) => [f, readText(f)]).filter(([, t]) => t);
      const authored = readJson(cfg.contracts?.authored ?? 'contract.authored.json')?.components ?? {};
      const docsUrl = controlCenterOf(cfg)?.componentDocs;   // "https://wiki.example.com/components/{name}"
      const where = (c) => {
        const own = c.source?.file ?? c.api?.file;
        if (own && inRepo(own)) return { files: [own], at: [own, null] };
        const hit = c.cls ? sheets.map(([f, t]) => [f, ruleLines(t, c.cls)]).filter(([, l]) => l.length) : [];
        // Its own rules as line ranges, followed back through history: a change inside a rule counts, not only one to
        // the line that names its class.
        const ranges = hit.flatMap(([f, lines]) => lines.reduce((acc, l) => { const last = acc[acc.length - 1]; if (last && l === last[2] + 1) last[2] = l; else acc.push([f, l, l]); return acc; }, []));
        return { files: hit.map(([f]) => f), ranges, pattern: c.cls ? `${/^#/.test(c.cls) ? '' : '\\.'}${c.cls}[^a-zA-Z0-9_-]` : null, at: hit[0] ? [hit[0][0], hit[0][1][0]] : null };
      };
      const found = new Map(view.components.map((c) => [c.name, where(c)]));
      const logs = changelogs(ROOT, view.components.map((c) => ({ name: c.name, ...found.get(c.name) })));
      // Each read of Figma that changed what it says of a component, from the snapshots the project commits; a team
      // that keeps them in a store (stores.snapshots) has that history in the store's commits instead.
      const snaps = { props: cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json', vars: cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json' };
      let figmaLogs = figmaChangelogs(ROOT, snaps, view.components.map((c) => c.name));
      let figmaThreads = {};
      try {
        const fc = await import('./figma-comments.mjs');
        const kept = readJson(join(dirname(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), fc.COMMENTS_FILE));
        if (kept?.comments?.length) figmaThreads = fc.threadsByComponent(kept.comments, fc.componentOf(readJson((await import('./figma-capture.mjs')).componentFiles(cfg).skeleton) ?? {}, readJson(cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json') ?? {}));
      } catch { /* no comments read */ }
      let made = {};
      if (!Object.keys(figmaLogs).length) {
        const sh = await import('./snapshot-history.mjs');
        const filled = await sh.fillSnapshotHistory(ROOT, cfg, snaps, { offline: opts.offline });
        if (filled.line) console.log('   ⚠️  ' + filled.line);
        figmaLogs = sh.storeFigmaChangelogs(ROOT, view.components.map((c) => c.name));
      }
      // When each was made in Figma, and who changed what an older read brought in, from the file's own versions.
      try {
        const cr = await import('./figma-created.mjs');
        const kept = readJson(join(dirname(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), cr.CREATED_FILE));
        made = kept?.components ?? {};
        figmaLogs = cr.nameReads(figmaLogs, kept);
      } catch { /* no version history read */ }
      for (const c of view.components) {
        const w = found.get(c.name);
        // Each commit with the ticket it was made for (the team's own unit of work), so the changelog groups by it.
        c.changelog = (logs[c.name] ?? []).map((r) => ({ ...r, url: commitUrl(repo, r.sha), prUrl: prUrl(repo, r.pr), ...(ticketOf(r.subject, cfg, ROOT) ?? {}) }));
        c.figmaLog = (figmaLogs[c.name] ?? []).map((r) => ({ ...r, url: r.url ?? commitUrl(repo, r.sha) }));
        // The comments left on it in Figma, threads with their replies (figma-comments.mjs); no link to the file, which
        // only a Figma task carries.
        if (made[c.name] && !made[c.name].gone) c.figmaCreated = (({ id, ...m }) => m)(made[c.name]);
        if (figmaThreads[c.name]?.length) c.figmaComments = figmaThreads[c.name].map(({ node, ...t }) => t);
        const extra = Array.isArray(authored[c.name]?.links) ? authored[c.name].links.filter((l) => l?.url) : [];
        c.links = [
          { label: 'Figma', url: figmaLink(cfg.figmaFileKey, ids[c.name]) },
          { label: 'Code', url: w?.at ? fileUrl(repo, branch, w.at[0], w.at[1]) : null },
          // Its page in the intent layer, and its contract there: straight to each.
          { label: 'Intent layer', url: c.intentLayer?.url ?? null },
          { label: 'Contract', url: c.contract?.href ?? null },
          ...(docsUrl ? [{ label: 'Documentation', url: String(docsUrl).replace(/\{name\}/g, encodeURIComponent(c.name)) }] : []),
          ...extra.map((l) => ({ label: String(l.label ?? 'Link'), url: String(l.url) })),
        ].filter((l) => l.url);
      }
      // Everything the developers did, release by release, whatever it changed: the Changelog page lists it all, each
      // commit with the components it changed (from their changelogs) when it changed any.
      // Each commit's issue: the one its message names, else the one its merge or pull request closes (said "via" it),
      // else that request itself; and where it changed the system besides a component's code (change-where.mjs).
      const cw = await import('./change-where.mjs'), past = await import('./activity-past.mjs');
      const onGitlab = /gitlab/i.test(repo ?? '');
      const ownFiles = new Set([...found.values()].flatMap((w) => w.files ?? []).map((f) => String(f).replace(/^\.\//, '')));
      const outDir = controlCenterOf(cfg)?.out ? slashed(relative(ROOT, dirname(resolve(ROOT, controlCenterOf(cfg).out)))) : null;
      const byKey = new Map(); for (const [name, w] of found) for (const f of w.files ?? []) byKey.set(cw.pathKey(f), name);
      const themeSheets = new Set([].concat(cfg.brands?.css ?? []).map((f) => String(f).replace(/^\.\//, '')));
      const whereCtx = { names: view.components.map((c) => c.name), componentFiles: ownFiles, byKey, themeFiles: themeFiles.map((f) => String(f).replace(/^\.\//, '')), controlCenterDir: outDir && !outDir.startsWith('..') ? outDir : null };
      const tagUrl = (t) => (repo && t ? `${repo}${onGitlab ? '/-/tags/' : '/releases/tag/'}${encodeURIComponent(t)}` : null);
      const issueUrl = (t) => (/^#\d+$/.test(t) ? (cfg.changelog?.ticketUrl ? String(cfg.changelog.ticketUrl).replace(/\{id\}/g, t.slice(1)) : (repo ? `${repo}${onGitlab ? '/-/issues/' : '/issues/'}${t.slice(1)}` : null)) : (cfg.changelog?.ticketUrl ? String(cfg.changelog.ticketUrl).replace(/\{id\}/g, encodeURIComponent(t)) : null));
      const begins = historyStart(ROOT); if (begins) view.historyStart = begins;
      view.releaseLog = releaseLog(ROOT, { where: true }).map((g) => ({ ...g, commits: g.commits.map((r) => {
        const own = ticketOf(r.subject, cfg, ROOT);
        const n = r.request?.iid ?? cw.requestOf(r.subject)?.n ?? null;
        const request = n ? { label: cw.requestLabel(n, onGitlab), url: prUrl(repo, n) } : null;
        const closes = own ? [] : cw.closesOf(`${r.request?.title ?? ''}\n${r.request?.description ?? ''}`, cfg);
        // A request that closes several issues: each of them.
        const via = !own && closes.length ? { ticket: closes[0], ticketUrl: issueUrl(closes[0]), via: request, ...(closes.length > 1 ? { tickets: closes.map((t) => ({ ticket: t, ticketUrl: issueUrl(t) })) } : {}) } : null;
        const where = r.files ? cw.whereOf(r.files, whereCtx).map((w) => ({ ...w,
          url: w.kind === 'tokens' ? '#tokens' : w.kind === 'version' ? tagUrl(g.release) ?? commitUrl(repo, r.sha) : ['docs', 'figma', 'examples', 'tests', 'code'].includes(w.kind) && w.names?.length === 1 ? null : w.kind === 'docs' ? '#documentation' : commitUrl(repo, r.sha) })) : null;
        // The token values it changed, and the pages it wrote, for Activity to say each under its own source.
        // A theme's own stylesheet is said under Themes, by the theme it is (themesPast), never as the system's own tokens.
        const tokens = r.files ? past.cssMoves(r.files, (p) => cw.isTokens(p, whereCtx) && !themeSheets.has(p)) : null;
        const wrote = r.files ? past.writtenIn(r.files, { folder: cfg.intentLayer?.folder, components: whereCtx.names }) : {};
        const wroteOnly = !!(wrote.docs || wrote.intent) && r.files.every((f) => /\.mdx?$/i.test(f.path));
        const { files, request: _r, ...rest } = r;
        return { ...rest, ...(tokens ? { tokens } : {}), ...(wrote.docs ? { docs: wrote.docs } : {}), ...(wrote.intent && !view.intentChanges?.length ? { intent: wrote.intent } : {}), ...(wroteOnly ? { wroteOnly } : {}), url: commitUrl(repo, r.sha), ...(own ?? via ?? {}), ...(request ? { request } : {}), ...(where ? { where } : {}) };
      }) }));
      view.links = [
        { label: 'Figma file', url: cfg.figmaFileKey ? `https://www.figma.com/design/${cfg.figmaFileKey}` : null },
        { label: 'Code repository', url: repo },
        // The contracts the engine writes, in the repository with the code: the Documentation page's Contract source.
        { label: 'Contracts', url: existsSync(join(ROOT, cfg.contracts?.out ?? 'contracts')) ? fileUrl(repo, branch, cfg.contracts?.out ?? 'contracts') : null },
        ...(Array.isArray(controlCenterOf(cfg)?.links) ? controlCenterOf(cfg).links.filter((l) => l?.url).map((l) => ({ label: String(l.label ?? 'Link'), url: String(l.url) })) : []),
      ].filter((l) => l.url);
    } catch { /* no links, no changelog */ }
    mark('data: Its links');
    // How ready each one is (a status the team gave it) and how much of its own file the tests cover, when the
    // project's tests write a coverage summary (controlCenter.coverage, else coverage/coverage-summary.json).
    try {
      const { statusView, coverageOf } = await import('./control-center-data.mjs');
      const authored = readJson(cfg.contracts?.authored ?? 'contract.authored.json')?.components ?? {};
      const summary = readJson(controlCenterOf(cfg)?.coverage ?? 'coverage/coverage-summary.json');
      const { ownComments } = await import('./component-source.mjs');
      // Each component by its name, its tag, its export and its class, so a line naming what replaces one is read.
      const known = view.components.flatMap((c) => [[c.name, c.name], ...[c.api?.tag, c.api?.exportName, c.cls].filter(Boolean).map((x) => [x, c.name])]);
      for (const c of view.components) {
        // Its stage as the code says it: the comment on the component itself, in its own file even when it is drawn
        // another way. One on a prop or a method is about that alone.
        const file = c.source?.file ?? c.api?.file ?? cfg.componentFiles?.[c.name];
        const code = c.source?.text ?? (file ? readText(file) : '');
        const own = code && file ? ownComments(resolve(ROOT, file), code, [c.name, c.api?.tag, c.api?.exportName, c.cls]) : [];
        const st = statusView({ description: c.description, annotations: c.annotations, note: c.note, authored: authored[c.name] ?? null, code: own, storybook: STORY_TAGS.get(c) ?? [], names: known });
        if (st) c.status = st;
        const cov = coverageOf(summary, c.source?.file ?? c.api?.file);
        if (cov) c.coverage = cov;
      }

      if (controlCenterOf(cfg)?.groups) view.groups = controlCenterOf(cfg).groups;
    } catch { /* no status, no coverage */ }
    mark('data: How ready each one is');
    // How the system is built, in Figma and in the code, for the Rules page (construction-page.mjs): the rules
    // it builds a component by in Figma (construction-grammar.mjs), each with what is to fix to follow it and what the
    // team has to decide; the Figma file's own hygiene; and, once the products' near copies are read further down, what
    // the code linting finds. In the menu; controlCenter.construction "unlisted" builds it in no menu and no search,
    // opened only by its link (#rules), and "off" leaves it out of the guide and its data.
    const constructionShow = controlCenterOf(cfg)?.construction ?? 'listed';
    const construction = {};
    if (constructionShow !== 'off' && !opts.partsOnly) try {
      const values = readJson('component-values.snapshot.json') ?? {}, scopes = readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')?.variableScopes ?? null;
      // How the code builds a component, read the same way from the system's own component files (code-grammar.mjs).
      // Read first: its layout parts (a stack, a cluster) are what the Figma rules check each auto-layout frame against.
      let cg = null;
      try {
        cg = await (await import('./code-grammar.mjs')).codeGrammarFor(ROOT, cfg, { figmaProps: readJson(cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json') ?? {}, textStyles: readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')?.typography ?? null, answers: readJson(cfg.contracts?.authored ?? 'contract.authored.json')?.construction ?? {} });
        if (cg.code.rules.length) construction.codeGrammar = cg.code.rules;
      } catch { /* no component files to read */ }
      try {
        const { grammarOf, fixOf } = await import('./construction-grammar.mjs');
        const g = grammarOf({ props: readJson(cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json') ?? {}, structure: readJson(cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json')?.components ?? {}, values, varNames: scopes ?? {}, tokens: readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')?.figmaTokens ?? null, brokenAliases: readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')?.brokenAliases ?? null, textStyles: readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? null, examples: readJson(cfg.paths?.snapshotExamples ?? slashed(join(dirname(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-examples.snapshot.json'))) ?? null, usage: (await import('./local-shared.mjs')).usageFrom(ROOT, cfg), tiers: cfg.tiers ?? null, skeleton: readJson((await import('./figma-capture.mjs')).componentFiles(cfg).skeleton) ?? {}, layouts: cg?.code?.vocabulary?.layouts ?? null },
          { answers: readJson(cfg.contracts?.authored ?? 'contract.authored.json')?.construction ?? {} });
        // Each component to fix with its fix (fixOf), so the page says it as the engine's --figma-fix makes it.
        for (const r of g.figma.rules) r.toFix = r.toFix.map((t) => ({ ...t, fix: fixOf(r, t) }));
        Object.assign(construction, { grammar: g.figma.rules, components: g.figma.components, families: g.figma.families ?? [], waiting: g.figma.waiting ?? [] });
      } catch { /* no rules mined: the rest of the page still says what breaks */ }
      const blockSkel = readJson((await import('./figma-capture.mjs')).componentFiles(cfg).skeleton);
      construction.figma = (await import('./construction-page.mjs')).figmaRules((await import('./figma-hygiene.mjs')).withBlocks(values, blockSkel), scopes);
    } catch { /* no Rules page */ }
    mark('data: How the system builds a component in Figma');
    // Each change made to a component in Figma through the engine (component-change.mjs): the History page, and
    // each on its component's History.
    try {
      const { changesView } = await import('./component-change.mjs');
      const fc = changesView(ROOT, { outDir: OUT_DIR, readdirSync, readFileSync, join });
      // What it adds to the system waits on a named person's sign-off (ds-config.json → owners): said beside it, and
      // when someone else signed it off, said too.
      const { ownerOf, notTheOwner } = await import('./decided-by.mjs');
      for (const x of fc) { const o = ownerOf(cfg.owners, x.component); if (o && ((x.held ?? []).length || (x.breaking ?? []).length)) { x.decider = o; if (x.signedOff && notTheOwner(x.signedOff.by, o)) x.signedOff.notOwner = true; } }
      // Local or shared, with its reason (local-shared.mjs), and who made it and who signed it off, in words.
      const { changeScope, usageFrom } = await import('./local-shared.mjs');
      const { whoSaid } = await import('./sign-off.mjs');
      const usage = usageFrom(ROOT, cfg);
      for (const x of fc) {
        x.scope = changeScope(x, { usage, owners: cfg.owners });
        if (x.author) x.authorSaid = whoSaid(x.author);
        if (x.signedOff) x.signedOff.reviewerSaid = whoSaid(x.signedOff.reviewer) ?? x.signedOff.by;
      }
      if (fc.length) view.figmaChanges = fc;
    } catch { /* no changes */ }
    mark('data: Each change made to a component in Figma through the e');
    // Requests: what teams ask the system for, one a need, with the team's decision and the tracker's answer
    // (requests.mjs). Shown only when there is one.
    try {
      const rq = await import('./requests.mjs');
      const { mergeGaps } = await import('./prototype-pieces.mjs');
      const byPrototype = await rq.gapsNow(ROOT, cfg);   // only the prototypes the project still has
      const { answered } = await (await import('./needs.mjs')).requestAnswers(ROOT, cfg, byPrototype);   // decided as part of a need
      const rows = rq.requestsFrom({ merged: mergeGaps(byPrototype), decisions: rq.readDecisions(ROOT), answers: rq.readAnswers(ROOT, cfg), answered });
      if (rows.length) view.requests = rows.map((r) => ({ ...r, decisionSaid: r.decision ? rq.DECISIONS[r.decision].said : null }));
    } catch { /* no requests */ }
    const gitDirs = [ROOT];   // the folders whose git says who is who
    // What moved since the last build, with its value before and after (value-history.mjs): the tokens in Figma and in the
    // code, each theme and the requests built. Never for a page of some components.
    if (!opts.only?.length && !opts.partsOnly) try {
      const vh = await import('./value-history.mjs'), { brandList, modeDeclsOf } = await import('./figma-brands.mjs');
      const vars = readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json');
      const allModes = [...(cfg.figma?.modes ?? []), ...(cfg.figma?.collections ?? []).flatMap((c) => c.modes ?? [])];
      // A component's own variables are in its Figma history already, where the project keeps one (figmaLog).
      const owners = view.components.some((c) => c.figmaLog?.length) ? new Set(view.components.map((c) => c.name)) : new Set();
      const snap = readJson(cfg.paths?.snapshotBrands ?? slashed(join(dirname(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-brands.snapshot.json')));
      const sheets = new Set((snap?.collections ?? []).filter((c) => c.root === 'stylesheet').map((c) => c.name));
      const themes = snap?.collections?.length ? brandList(snap).map((b) => ({ ...b, css: (b.collections ?? []).some((n) => sheets.has(n)) })) : [], tree = view.brands?.tree ?? null;
      const themeSources = Object.fromEntries(themes.filter((b) => b.css).map((b) => [b.key, (snap.collections ?? []).find((c) => (b.collections ?? []).includes(c.name) && c.source)?.source]).filter(([, f]) => f && !/^https?:/.test(f)));
      const { madeKept } = await import('./theme-editor.mjs');
      const log = vh.withValueHistory(join(ROOT, OUT_DIR, 'values-history.json'), view.builtAt ?? new Date().toISOString(), {
        figma: { at: vars?._updated ?? null, tokens: vh.figmaTokens(vars, { skip: (n) => owners.has(String(n).split('/')[0]) }) },
        code: { tokens: vh.codeTokens(allModes.map((m) => m.name), (mode) => modeDeclsOf(systemCss, mode, allModes)) },
        themes: vh.themeTokens(themes, { tree, sources: themeSources }),
        brands: tree && Object.fromEntries(tree.brands.filter((b) => !b.pick).map((b) => [b.key, { name: b.name, themes: b.themes.map((t) => t.key).sort() }])),
        made: madeKept(ROOT, cfg, { storeDir: storesOf(cfg).themes?.read ? join(ROOT, THEMES_DIR) : null }),
        requests: (view.requests ?? []).map((r) => ({ key: r.key, need: r.need, built: r.status === 'built' })),
      });
      // What happened before the first build that kept this, and what the project's own records say better: with the
      // commit, who made it, and the release (activity-past.mjs).
      const ap = await import('./activity-past.mjs'), { repoUrl } = await import('./component-changelog.mjs'), { productDirsBeside } = await import('./system-beside.mjs');
      const repo = repoUrl(ROOT), pkg = readJson('package.json'), slug = /[^/:]+\/[^/]+$/.exec(repo ?? '')?.[0] ?? null;
      const dirs = new Map([...Object.entries(productDirsBeside(ROOT)), ...Object.entries(cfg.pluginDirs ?? {}).map(([k, d]) => [k, resolve(ROOT, d)])]);
      for (const f of cfg.paths?.pluginCSS ?? []) { const d = dirname(resolve(ROOT, f)); if (!d.startsWith(resolve(ROOT) + sep) && ![...dirs.values()].includes(d)) dirs.set(basename(d), d); }
      const nameOf = (key, d) => (view.productList ?? readJson('products.json')?.products ?? []).find((p) => p.repo && String(p.repo).split('/').pop() === basename(d))?.name ?? key;
      gitDirs.push(...dirs.values());
      const cr = await import('./figma-created.mjs'), saved = readJson(join(dirname(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), cr.CREATED_FILE));
      const before = [
        ...ap.figmaPast(ROOT, { vars: cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json', brands: cfg.paths?.snapshotBrands ?? slashed(join(dirname(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-brands.snapshot.json')), skip: (n) => owners.has(String(n).split('/')[0]), repo, who: (from, at) => { const l = cr.savedBetween(saved, from, at); return l.length === 1 ? l[0] : null; } }),
        ...ap.themesPast(ROOT, { files: [...Object.values(themeSources), ...log.map((e) => e.file).filter(Boolean)], system: [].concat(cfg.paths?.themeCSS ?? []), modes: allModes, declared: cfg.brands?.tree ?? null, repo }),
        ...ap.productsPast([...dirs].map(([key, dir]) => ({ name: nameOf(key, dir), dir })), { name: pkg?.name ?? null, slug, components: view.components.map((c) => ({ name: c.name, cls: c.cls })) }),
      ];
      const inCommits = (view.releaseLog ?? []).flatMap((g) => g.commits).filter((c) => c.tokens).map((c) => ({ kind: 'tokens', items: c.tokens.items }));
      const all = [...ap.notSaidTwice(log, [...before, ...inCommits]), ...before].sort((a, b) => String(a.at).localeCompare(String(b.at)));
      // A theme gone by now keeps the brand it had, so what happened to it is found under that brand.
      const lastBrand = Object.fromEntries(log.filter((e) => e.kind === 'theme' && e.key && e.brand).map((e) => [e.key, e.brand]));
      for (const e of all) if (e.kind === 'theme' && e.key && !e.brand && lastBrand[e.key]) e.brand = lastBrand[e.key];
      if (all.length) view.valueChanges = all.slice(-1000);
    } catch { /* nothing to compare */ }
    mark('data: What moved since the last build');
    // Copies of a system component outside the system that nothing records (unrecorded.mjs): said in each product's panel
    // and on the component's page, never counted as something to fix. Shown only when there is one.
    if (!opts.only?.length && !opts.partsOnly) try {
      const { projectUnrecorded, ageSaid } = await import('./unrecorded.mjs');
      const { rows } = await projectUnrecorded(ROOT, cfg);
      if (rows.length) view.unrecorded = rows.map((r) => ({ ...r, age: r.days == null ? null : ageSaid(r.days) }));
    } catch { /* none to show */ }
    // Prototypes: each one a page of its own (prototype-pages.mjs), its screens, its last check, what the system lacks
    // for it, its handoff's versions, its notes and the comments on it, with a list of them all. Shown only when the
    // project has one.
    try {
      const { prototypePages, checkAll } = await import('./prototype-pages.mjs');
      // Each checked first, against the version its product builds on, the ones whose page or system moved only
      // (checkAll). Never for a page of some components (opts.only), and off when the team says (controlCenter.checkPrototypes).
      if (!opts.only?.length && !opts.partsOnly && controlCenterOf(cfg)?.checkPrototypes !== false) {
        let version = ''; try { version = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version ?? ''; } catch { /* none */ }
        const run = (file) => new Promise((res) => {
          const c = spawn(process.execPath, [join(ENGINE_DIR, 'audit.mjs'), '--prototype', file], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, DESIGN_SYSTEM_ENGINE_FROM_BUILD: '1' } });
          const t = setTimeout(() => { try { c.kill(); } catch { /* gone */ } res({ ok: false, why: 'took more than five minutes' }); }, 300000);
          c.on('exit', (code) => { clearTimeout(t); res(code === 0 || code === 1 ? { ok: true } : { ok: false, why: `exit ${code}` }); });
          c.on('error', (e) => { clearTimeout(t); res({ ok: false, why: e.message }); });
        });
        const ck = await checkAll(ROOT, { dir: cfg.prototype?.dir ?? 'prototypes', outDir: OUT_DIR, version, run });
        if (ck.checked.length || ck.failed.length) console.log(`   🧪 Prototypes checked against the system: ${ck.checked.length} again${ck.kept.length ? `, ${ck.kept.length} unchanged` : ''}${ck.failed.length ? `, ${ck.failed.length} not (${ck.failed.slice(0, 3).map((f) => `${f.name}: ${f.why}`).join(' · ')})` : ''}.`);
      }
      const pp = prototypePages(ROOT, { dir: cfg.prototype?.dir ?? 'prototypes', outDir: OUT_DIR });
      if (pp.length) view.prototypes = pp;
    } catch { /* no prototypes */ }
    mark('data: Prototypes: each one a page of its own');
    // What the system retired that is still in use: each deprecated component on its own page and in its To do
    // rows, product by product; each retired token in the system's To do, a swap or a decision.
    if (!opts.only?.length) try {
      const { projectMigrations, migrationView } = await import('./migrations.mjs');
      const { codeSnapshotPath } = await import('./names.mjs');
      const { steps } = await projectMigrations(ROOT, cfg);
      if (steps.length) {
        const mv = migrationView(steps, { dir: join(dirname(codeSnapshotPath(cfg)), 'handback') });
        if (mv.tokens.length) view.systemTodo = [...(view.systemTodo ?? []), ...mv.tokens];
        for (const c of new Set([...(view.allComponents ?? []), ...view.components])) if (mv.components[c.name]) c.migration = mv.components[c.name];
      }
    } catch { /* the page builds without it */ }
    mark('data: What the system retired that is still in use');
    // Being retired, and what replaces it: its stage of deprecated (as its contract reads it), else what the system
    // retired that is still in use. The page suggests each component's stage from it.
    try {
      const { deprecationOf } = await import('./control-center-data.mjs');
      for (const c of view.components) {
        const d = deprecationOf({ status: c.status, migration: c.migration });
        if (d) c.retiring = d;
      }
    } catch { /* no stage suggested from it */ }
    mark('data: Being retired');
    // Where the code draws a shadow, a blur, a fill, clipping or blending otherwise than Figma, from the last audit.
    try {
      const fx = readJson(join(OUT_DIR, 'effects.json'));
      for (const c of new Set([...(view.allComponents ?? []), ...view.components])) { const own = (fx?.findings ?? []).filter((f) => f.component === c.name); if (own.length) c.effectDiffs = own; }
    } catch { /* no effects read */ }
    mark('data: Where the code draws a shadow');
    // Each Showroom screen's components: the system's own ones its file imports, through the project's own aliases, so a
    // component's Used in names the screens built with it, and each screen the components it is built with.
    if (showroom.length) {
      const { aliasReader, resolveImport } = await import('./path-aliases.mjs'), aliases = aliasReader(ROOT);
      const strip = (f) => String(f ?? '').replace(/\\/g, '/').replace(/\.(vue|jsx?|tsx?)$/, '');
      const byFile = new Map();
      for (const c of new Set([...(view.allComponents ?? []), ...view.components])) { const f = strip(c.source?.file ?? c.api?.file); if (f) byFile.set(f, c.name); }
      for (const s of showroom) {
        let text = ''; try { text = readFileSync(join(ROOT, s.file), 'utf8'); } catch { /* not read */ }
        const specs = [...text.matchAll(/import\s+[\w${}\s,*]+\s+from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
        s.uses = [...new Set(specs.map((x) => byFile.get(strip(x)) ?? byFile.get(strip(underRoot(ROOT, resolveImport(x, join(ROOT, s.file), { aliases }).file ?? '')))).filter(Boolean))].sort();
      }
    }
    mark('data: Each Showroom screen’s components');
    // Where the code moves otherwise than Figma's prototype, read again from the code as it is now (the last audit's
    // when it cannot be): rows of its Parity area, and what the motion page and each Motion area say the code does.
    let motionFound;
    try { const { projectMotion } = await import('./motion-parity.mjs'); const r = await projectMotion(ROOT, cfg); motionFound = r ? r.findings : readJson(join(OUT_DIR, 'motion.json'))?.findings ?? []; } catch { motionFound = readJson(join(OUT_DIR, 'motion.json'))?.findings ?? []; }
    for (const c of new Set([...(view.allComponents ?? []), ...view.components])) { const own = motionFound.filter((f) => f.component === c.name); if (own.length) c.motionDiffs = own; }
    mark('data: Where the code moves otherwise than Figma’s prototype');
    // The foundations' motion page: the system's durations and easings, what it does for a person who asks for less
    // motion, each transition Figma's prototype animates, with what the code does for it, and how each component moves
    // on its own.
    if (!opts.only?.length) try {
      const { motionTokens, motionTodos } = await import('./control-center-data.mjs');
      const { prototypeTransitions } = await import('./motion-parity.mjs');
      const snapMotion = readJson(cfg.paths?.snapshotMotion ?? slashed(join(dirname(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'figma-motion.snapshot.json')));
      const findings = motionFound;
      // The theme, the system's own stylesheets and its components' (each component sheet, and the CSS its Vue build
      // compiles from each .vue file's <style>): a hover's transition or a modal's opening is in them.
      const sheets = [...new Set([...themeFiles, ...pluginCSS, ...((await context()).componentSheets ?? [])])].filter((f) => f && !/^https?:/.test(f) && !/\.html?$/i.test(f));
      const files = [...sheets.map((file) => ({ file, text: readText(file) })), ...(vueCss ? [{ file: 'its Vue components, as their build compiles them', text: vueCss }] : [])].filter((f) => f.text);
      // A component drawn in a shadow root carries its own styles in its drawing, in no sheet of the project's: each once.
      const inShadow = new Map();
      for (const c of new Set([...(view.allComponents ?? view.components), ...view.components])) if (/<template[^>]*shadowroot/i.test(c.markup ?? '')) for (const m of String(c.markup).matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) if (!inShadow.has(m[1])) inShadow.set(m[1], c.name);
      for (const [text, name] of inShadow) files.push({ file: `the styles ${name} draws with`, text });
      const { sourceFiles } = await import('./code-roots.mjs');
      const motionRead = [...new Set([allCss, ...files.map((f) => f.text), ...sourceFiles(ROOT, cfg).map((f) => f.text)].flatMap((x) => [...String(x).matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1])))].sort();
      // Kept between builds under all it reads (build-cache.mjs): the sheets, Figma's motion and variables, the motion
      // differences, the settings and each component's class, markup and overlay.
      const { partCache } = await import('./build-cache.mjs');
      const cache = partCache(ROOT), everyMotion = [...new Set([...(view.allComponents ?? view.components), ...view.components])];
      // What a motion token is for is read from the vars (its Figma description), the intent layer's motion page and
      // each component's Figma box: a change to any of them builds the page again.
      let motionIntent = null; try { motionIntent = ((await import('./intent-layer.mjs')).readIntentLayer(ROOT, cfg)?.entities ?? []).filter((e) => /motion|animation/i.test(`${e.name ?? ''} ${e.id ?? ''}`)); } catch { /* none */ }
      const motionInputs = { v: 2, noFigma: !!view.noFigma, motionRead, motionIntent, struct: readText(cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json'), allCss, files, snapMotion, vars: readText(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), findings, cfg, comps: everyMotion.map((c) => [c.name, c.cls, c.markup ?? null, c.motion?.overlay?.container ?? null]), names: view.components.map((c) => c.name) };
      const kept = cache.get('motion', motionInputs);
      if (kept) {
        for (const c of everyMotion) if (kept.moves[c.name]) c.moves = kept.moves[c.name];
        if (kept.motion) view.motion = kept.motion;
        if (kept.todos?.length) view.systemTodo = [...(view.systemTodo ?? []), ...kept.todos];
      } else {
        let m = await motionTokens(allCss, { figmaVars: readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? {}, cfg, files, transitions: snapMotion ? prototypeTransitions(snapMotion, findings) : [] });
        // How each component moves on its own: its loop, its opening and its closing, the code's beside Figma's.
        const { componentMotionRows, motionSpec, motionOverview } = await import('./motion-components.mjs');
        const every = view.allComponents ?? view.components, sheetText = files.map((f) => f.text).join('\n');
        // Its class as the sheets write it: the one it is known by, else (a class with the system's own prefix, known here
        // by its name alone) the first on its drawn markup that a sheet has a rule for.
        const ruled = (k) => !!k && new RegExp(`\\.${String(k).replace(/[^\w-]/g, '\\$&')}(?![\\w-])`).test(sheetText);
        const sheetClass = (c) => (!c.cls || !/^[\w-]+$/.test(c.cls) || ruled(c.cls) ? c.cls : (/^\s*<[\w-]+[^>]*?\sclass="([^"]+)"/.exec(String(c.markup ?? ''))?.[1].split(/\s+/) ?? []).find(ruled) ?? c.cls);
        const clsOf = new Map(every.map((c) => [c.name, sheetClass(c)]));
        // A Vue component's own scope mark, from its drawn markup's first element: its scoped rules are its own.
        const scopeOf = (c) => (String(c?.markup ?? '').match(/data-v-([0-9a-f]{6,})/i) ?? [])[1] ?? null;
        const known = new Set(every.map(scopeOf).filter(Boolean).map((x) => x.toLowerCase())), scopes = new Map(every.map((c) => [c.name, { own: scopeOf(c), known }]));
        // Its Motion area: everything that moves in it, in one table, the code's beside Figma's, with where each comes from;
        // a component shown in an overlay read with the overlay it opens in (.modal for .modal-card, its backdrop too).
        const moves = [];
        for (const c of new Set([...every, ...view.components])) { const t = motionSpec(snapMotion, files, c.motion?.overlay?.container ?? clsOf.get(c.name) ?? c.cls, c.name, scopes.get(c.name) ?? { own: scopeOf(c), known }); if (t.length) { c.moves = t; for (const r of t) moves.push({ component: c.name, ...r }); } }
        const rows = componentMotionRows(snapMotion, files, (n) => clsOf.get(n) ?? null, every.map((c) => c.name), (n) => scopes.get(n) ?? null);
        if (rows.length || moves.length) m = { ...(m ?? { durations: [], easings: [], reduced: null, transitions: [], figmaHas: false }), components: rows, moves: moves.sort((a, b) => a.component.localeCompare(b.component)) };
        // The motion page's one table: every motion grouped by what it is for and its timing, with the components using it.
        const purposeTodos = [];
        if (m) m.overview = motionOverview(m.moves ?? [], { ...m, read: motionRead });
        // A token used by a component of another size than it is for (its @for, in Figma or on the intent layer).
        if (m?.overview?.length) {
          const { tokenPurposes, outsidePurpose } = await import('./motion-components.mjs');
          let intent = null; try { intent = (await import('./intent-layer.mjs')).readIntentLayer(ROOT, cfg); } catch { /* none */ }
          const purposes = tokenPurposes({ figmaVars: readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json') ?? {}, figmaOf: new Map(Object.entries(m.figmaNames ?? {})), intent });
          if (purposes.size) {
            const struct = readJson(cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json')?.components ?? {};
            outsidePurpose(m.overview, purposes, Object.fromEntries(Object.entries(struct).map(([n, x]) => [n, x?.box]).filter(([, b]) => b)));
            // A task for the code on each component that moves with a token meant for another size.
            const byComp = new Map();
            for (const r of m.overview) for (const o of r.outside ?? []) (byComp.get(o.component) ?? byComp.set(o.component, []).get(o.component)).push(o);
            const todos = [...byComp].map(([component, os]) => ({ kind: 'Motion purpose', type: 'Motion, purpose', who: 'code', component,
              say: `${component} is ${os[0].is} (${os[0].box.width} by ${os[0].box.height} in Figma) and moves with ${[...new Set(os.map((o) => `${o.var}, which is for ${o.size} changes`))].join(' and ')}.`,
              todo: `Move ${component} with the motion tokens for ${os[0].is} changes.` }));
            purposeTodos.push(...todos);
          }
        }
        if (m) view.motion = m;
        // Motion the code has and Figma has no variables for: a row of the system's To do.
        const mt = view.noFigma ? [] : motionTodos(m, view.components.map((c) => c.name));   // each tied to the component its tokens are named after
        if (mt.length) view.systemTodo = [...(view.systemTodo ?? []), ...mt];
        if (purposeTodos.length) view.systemTodo = [...(view.systemTodo ?? []), ...purposeTodos];
        cache.set('motion', motionInputs, { moves: Object.fromEntries(everyMotion.filter((c) => c.moves).map((c) => [c.name, c.moves])), motion: view.motion ?? null, todos: [...mt, ...purposeTodos] });
      }
    } catch { /* the page builds without it */ }
    // The breakpoints a component can be drawn at, for a system whose Figma names none, or that has no Figma: its code's.
    if (!opts.only?.length && !view.widths?.length) view.widths = codeBreakpoints(ROOT, { css: `${allCss}\n${vueCss ?? ''}`, files: ownSources(ROOT, cfg) });
    // The radii a package of the system's own names, for the Visuals page to say which one a corner written by hand equals.
    if (!opts.only?.length) { const radii = packageRadii(ROOT); if (radii.length) view.radiiFromPackage = radii; }
    // Its text styles, for a system whose Figma holds none that the code names.
    if (!opts.only?.length && !(view.tokens?.typography ?? []).some((t) => t.size?.var)) { const type = codeType(`${allCss}\n${vueCss ?? ''}`); if (type) { const own = packageBreakpoints(ROOT); view.typeFromCode = typeByWidth(type, own.length ? own : view.widths ?? [], packageType(ROOT)); } }
    // The surfaces it stacks on a page, for a system whose tokens name none by component.
    if (!opts.only?.length) { const depth = depthLayers({ css: `${allCss}\n${vueCss ?? ''}`, files: ownSources(ROOT, cfg), components: view.components.map((c) => c.name) }); if (depth.layers.length > 1) view.depthLayers = depth; }
    // Its base palette too, for the Visuals page where Figma's file holds only the names its colours point at.
    if (!opts.only?.length) { const colours = packageColours(ROOT); if (colours.length) view.coloursFromPackage = colours; }
    // A system that writes no motion token in its CSS or in Figma, and keeps its durations and easings in a motion package
    // of its own: the Visuals page moves by those.
    if (!opts.only?.length && !view.motion?.durations?.length && !view.motion?.easings?.length) {
      const fromPackage = packageMotion(ROOT);
      if (fromPackage) view.motion = { ...(view.motion ?? { durations: [], easings: [], reduced: null, transitions: [], figmaHas: false }), fromPackage };
    }
    mark('data: The foundations’ motion page');
    // A class a product styles almost as the system styles one of its components: a decision in that component's
    // To do rows, to use the component (a new option if it needs one) or to add the new one to the system on purpose.
    if (!opts.only?.length && cfg.systemHealth !== false) try {
      const { productCopies } = await import('./system-advice.mjs');
      const { sourceFiles } = await import('./code-roots.mjs');
      const { rootOf } = await import('./migrations.mjs'), fetchedCopy = (await import('./code-roots.mjs')).inFetchedCopy(ROOT);
      const every = [...new Set([...(view.allComponents ?? []), ...view.components])];
      const files = sourceFiles(ROOT, cfg), products = {};
      for (const f of files) { const r = rootOf(f.file); if (r !== '.' && !fetchedCopy(f.file)) (products[r] ??= []).push(f); }
      const sheets = files.filter((f) => rootOf(f.file) === '.' && /\.(css|scss|less)$/i.test(f.file)).map((f) => f.text).join('\n');
      const classes = Object.fromEntries(every.filter((c) => c.cls && /^[\w-]+$/.test(c.cls)).map((c) => [c.name, `.${c.cls}`]));
      for (const x of productCopies(products, sheets, classes)) {
        const c = every.find((k) => k.name === x.like);
        if (c) (c.copies ??= []).push({ product: basename(x.product), file: x.file.slice(x.product.length + 1), line: x.line, cls: x.cls, same: x.same, of: x.of, differ: x.differ });
      }
    } catch { /* the page builds without it */ }
    mark('data: A class a product styles almost as the system styles o');
    // The Rules page's code side (construction-page.mjs), now that the near copies are read: the values written
    // by hand (the census, unless "census": false), the Status page's own code rows, the comparison's gates that lint
    // the code (their records in the last full audit's findings.json) and each near copy. Then both sides, in one view.
    if (constructionShow !== 'off' && !opts.partsOnly) try {
      const cp = await import('./construction-page.mjs');
      let census = null;
      if (!opts.only?.length && cfg.census !== false) try { census = (await import('./raw-census.mjs')).censusOf(ROOT, cfg); } catch { /* no style files to read */ }
      const copies = opts.only?.length ? [] : [...new Set([...(view.allComponents ?? []), ...view.components])].flatMap((c) => (c.copies ?? []).map((x) => ({ component: c.name, ...x })));
      // The two lists of classes read against each other (class-debt.mjs): a hook nobody styled, a rule nothing reaches.
      let classes = null;
      if (!opts.only?.length) try { classes = (await import('./class-debt.mjs')).classDebt(ROOT, cfg); } catch { /* no markup to read */ }
      // A product fetched to see what it uses is no part of the system's own code: a library it ships filled the list.
      const { inFetchedCopy } = await import('./code-roots.mjs'), copied = inFetchedCopy(ROOT), mine = (l) => (l ?? []).filter((x) => !copied(x.file));
      if (census) census = { ...census, files: mine(census.files) };
      if (classes) classes = { ...classes, unstyled: mine(classes.unstyled), unused: mine(classes.unused) };
      // The team's own token files against the W3C token format (token-file-check.mjs).
      let tokenFiles = null;
      if (!opts.only?.length && cfg.tokenFiles !== false) try { tokenFiles = (await import('./token-file-check.mjs')).tokenFileCheck(ROOT, cfg); } catch { /* no token file to read */ }
      // Behaviour a component writes by hand that a library the project installs gives (own-behaviour.mjs).
      let behaviour = null;
      if (!opts.only?.length && cfg.ownBehaviour !== false) try { behaviour = (await (await import('./own-behaviour.mjs')).ownBehaviourOf(ROOT, cfg)).findings; } catch { /* nothing to read */ }
      // The published package as a product receives it (package-check.mjs), and options typed wider than the code answers to (open-options.mjs).
      let packages = null, openOptions = null;
      if (!opts.only?.length && cfg.packageCheck !== false) try { packages = (await import('./package-check.mjs')).packageCheckOf(ROOT, cfg); } catch { /* no package to read */ }
      if (!opts.only?.length && cfg.openOptions !== false) try { openOptions = await (await import('./open-options.mjs')).openOptionsOf(ROOT, cfg); } catch { /* no component to read */ }
      // What each brand, mode or density may change, and where one reaches past it (variation-lists.mjs), a rule a side.
      let variations = [];
      if (!opts.only?.length && cfg.variations !== false) try { const vl = await import('./variation-lists.mjs'); variations = cp.variationRules(await vl.variationsOf(ROOT, cfg), vl.askOf); } catch { /* no theme to read */ }
      const code = cp.codeRules({ census, records: opts.only?.length ? null : readJson(join(OUT_DIR, 'findings.json'))?.findings ?? null, todos: view.systemTodo ?? [], copies, classes, tokenFiles, behaviour, packages, openOptions });
      // The components of one type compared with each other, and the tokens: how they are named, layered and used.
      const propsSnap = readJson(cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json') ?? {};
      // Each family's rules, and every component's variant options named for their role (families or not).
      const family = [...(cfg.familyConsistency === false ? [] : cp.familyRules(propsSnap)), ...(Object.keys(propsSnap).length ? [cp.optionsRule(propsSnap)] : [])];
      const varsPath = cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json';
      const tokens = opts.only?.length || cfg.systemHealth === false ? [] : cp.tokenRules({ vars: readJson(varsPath), todos: view.systemTodo ?? [], brands: readJson(cfg.paths?.snapshotBrands ?? slashed(join(dirname(varsPath), 'figma-brands.snapshot.json'))),
        jobs: readJson(join(OUT_DIR, 'token-jobs.json')), primitivePrefix: cfg.figma?.primitivePrefix ?? 'primitives/' });
      // Each component's node in the Figma file: a Figma rule's components open there, where a person checks them.
      const ids = (await import('./figma-link.mjs')).figmaNodeIds(ROOT, cfg), { figmaLink: linkOf } = await import('./figma-link.mjs');
      const figmaUrls = Object.fromEntries(Object.keys(ids).map((n) => [n, linkOf(cfg.figmaFileKey, ids[n])]).filter(([, u]) => u));
      const v = cp.constructionView({ ...construction, family, tokens: [...tokens, ...variations.filter((r) => r.side === 'figma')], code: [...code, ...variations.filter((r) => r.side === 'code')], listed: constructionShow === 'listed', figmaUrls, answers: readJson(cfg.contracts?.authored ?? 'contract.authored.json')?.construction ?? {} });
      if (v) {
        // The library's health in one number, from the Figma rules the team keeps, and the last day's beside it.
        const { scoreOf, withHistory, scoreFile } = await import('./library-score.mjs');
        const at = new Date().toISOString();
        const score = withHistory(scoreFile(join(ROOT, OUT_DIR), 'figma'), at, scoreOf(v.rules.filter((r) => r.side === 'figma')));
        if (score) v.score = score;
        // The code is scored the same way, from its own rules, and keeps its own trend: the two checks are one idea on
        // different material, so the code gets the number the Figma library already had.
        const codeScore = withHistory(scoreFile(join(ROOT, OUT_DIR), 'code'), at, scoreOf(v.rules.filter((r) => r.side === 'code')));
        if (codeScore) v.scoreCode = codeScore;
        view.construction = v;
      }
    } catch { /* no Rules page */ }
    mark('data: How the system is built, in Figma and in the code');
    // When each source was last scanned and whether it changed since, for the cards counted from each (scan-status.mjs).
    // Each asked the surest way it can: Figma's own last edit with a token, the intent layer's commit, the contracts'
    // stamp. Never a wait: a source that does not answer in a few seconds is said by its scan's day.
    try {
      const ss = await import('./scan-status.mjs');
      const varsSnap = readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json');
      let modified = null, versionNow = null;
      const ts = await import('./figma-token-source.mjs'), sent = ts.figmaTokenSources(ROOT).sent, token = sent?.token;
      if (token && cfg.figmaFileKey && varsSnap?._updated) {
        try {
          const r = await fetch(`https://api.figma.com/v1/files/${cfg.figmaFileKey}?depth=1`, { headers: { 'X-Figma-Token': token }, signal: AbortSignal.timeout(5000) });
          if (r.ok) { const f = await r.json(); modified = f.lastModified ?? null; versionNow = f.version ?? null; }
          // A token Figma no longer takes is said on Status and in the terminal, until one it takes is there.
          const why = r.ok ? null : await ts.tokenRefused(r);
          if (why) view.figmaToken = { why, says: ts.tokenSaid(why), todo: ts.renewSaid(sent.where), where: sent.where, read: varsSnap._updated };
        } catch { /* offline: said by the scan's day */ }
      }
      const figma = varsSnap?._updated ? { scanned: varsSnap._updated, modified, version: varsSnap._figmaVersion ?? null, versionNow, token: !!token, compared: readJson(join(OUT_DIR, ss.COMPARE_FILE)), waits: view.construction?.waiting ?? [] } : null;
      let intent = null;
      const src = view.intentLayer?.source;
      if (src?.fetchedAt) {
        intent = { scanned: src.fetchedAt, sha: src.sha ?? null, remoteSha: null };
        try {
          const il = await import('./intent-layer.mjs'), c = il.intentLayerConfig(cfg);
          const h = c && c.host !== 'folder' ? await Promise.race([(await import('./doc-host.mjs')).layerHost(ROOT, c, { env: process.env }).head(), new Promise((res) => setTimeout(() => res(null), 5000))]) : null;
          if (h?.sha) intent.remoteSha = h.sha;
        } catch { /* not reached: said by the day it was read */ }
      }
      let contracts = null;
      try {
        contracts = (await import('./contracts-behind.mjs')).contractsBehind(ROOT, cfg, view.built);
      } catch { /* no contracts yet */ }
      if (!token) view.noFigmaToken = true;
      if (figma && cfg.designA11y !== false) view.a11yReadsFigma = true;   // both levels hold criteria read from Figma (design-a11y.mjs), so its age is theirs
      view.scanStatus = ss.scanStatus({ now: view.builtAt, figma, intent, contracts });
    } catch { /* the page still shows, its cards as current */ }
    mark('data: When each source was last scanned');
    // Figma's images in the page, up to controlCenter.figmaImagesMB in all (8 by default, each component's default first);
    // controlCenter.figmaImages: false for none. Figma beside the code (each variant's image, refs else the Figma API with
    // FIGMA_TOKEN, beside or over the live component) only with controlCenter.figmaCompare: true: off unless asked, as the
    // comparison by eye read worse than the measured one (Parity).
    if (controlCenterOf(cfg)?.figmaImages !== false) {
      try {
        const { figmaVariantImages } = await import('./visual-diff.mjs');
        const { variantOf } = await import('./control-center-data.mjs');
        const version = readJson(cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json')?._figmaVersion ?? null;
        let budget = (Number(controlCenterOf(cfg)?.figmaImagesMB) || 8) * 1024 * 1024;
        // Each component's images looked up eight at a time (a cached file, else Figma's API), then kept in the page in
        // the components' order, so the budget goes as it went when they were looked up one after another.
        const inTurn = async (list, fn, n = 8) => { const out = new Array(list.length); let next = 0; await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (next < list.length) { const i = next++; try { out[i] = await fn(list[i]); } catch { out[i] = null; } } })); return out; };
        const variantImages = controlCenterOf(cfg)?.figmaCompare === true ? await inTurn(view.components, (c) => figmaVariantImages(ROOT, cfg, c.name, { nodeId: ctx?.propsSnap?.[c.name]?.nodeId ?? null, version })) : [];
        for (const [k, c] of view.components.entries()) {
          const r = variantImages[k] ?? { images: [] };
          const shots = [];
          for (const im of r.images) {
            const v = variantOf(im.variant);
            if (im.variant && !v) continue;   // a file not named as a variant (Size=L.png) is not one
            const b = readFileSync(im.file);
            if (b.length > budget || b.length < 24) break;
            budget -= b.length;
            // Exported at 2x: drawn at half its pixels, its size in CSS pixels as the code's.
            shots.push({ variant: v, src: `data:image/png;base64,${b.toString('base64')}`, w: b.readUInt32BE(16) / (im.scale ?? 2), h: b.readUInt32BE(20) / (im.scale ?? 2) });
          }
          if (shots.length) c.figmaShots = shots;
        }
        // Do and Don't, for each one's Usage: the pictures its references hold and the Figma frames its contract names.
        const { exampleImages } = await import('./visual-diff.mjs');
        const authoredAll = readJson(cfg.contracts?.authored ?? 'contract.authored.json')?.components ?? {};
        const examples = await inTurn(view.components, (c) => exampleImages(ROOT, cfg, c.name, { authored: authoredAll[c.name]?.examples }));
        for (const [k, c] of view.components.entries()) {
          const ex = [];
          for (const im of examples[k] ?? []) {
            const b = readFileSync(im.file);
            if (b.length > budget || b.length < 24) break;
            budget -= b.length;
            ex.push({ kind: im.kind, caption: im.caption, src: `data:image/png;base64,${b.toString('base64')}`, w: b.readUInt32BE(16) / 2, h: b.readUInt32BE(20) / 2 });
          }
          if (ex.length) c.examples = ex;
        }
      } catch { /* no Figma images */ }
    }
    mark('data: Figma beside the code');
    // Each product's own page, pictured as it opens, with where each component sits on it (product-shots.mjs), for the
    // "Used in" area. A product that gives a picture of its own (controlCenter.plugins[].image) is shown with that one.
    if ((cfg.paths?.plugins ?? []).length && controlCenterOf(cfg)?.productShots !== false) {
      try {
        const { productShots } = await import('./product-shots.mjs');
        const plugs = controlCenterOf(cfg)?.plugins ?? appLabels(cfg.paths?.plugins ?? []).map(([n, key]) => ({ key, match: n }));
        const used = new Set(view.components.flatMap((c) => (c.usage ?? []).map((u) => u.key ?? u)));
        const products = plugs.filter((g) => used.has(g.key)).map((g) => ({ key: g.key, image: g.image ?? null,
          page: appPages.find((p) => p.includes(g.match ?? g.key) && !/\.src\.html$/.test(p) && existsSync(resolve(ROOT, p))) ?? appPages.find((p) => p.includes(g.match ?? g.key) && existsSync(resolve(ROOT, p))) ?? null }));
        const shots = await productShots(ROOT, products, view.components.map((c) => ({ name: c.name, cls: c.cls })));
        if (Object.keys(shots).length) view.products = shots;
        // How many times each component appears in each product's own code (its class, in its source page).
        const srcOf = (g) => readText(appPages.find((p) => p.includes(g.match ?? g.key) && /\.src\.html$/.test(p)) ?? appPages.find((p) => p.includes(g.match ?? g.key)) ?? '');
        const texts = Object.fromEntries(plugs.filter((g) => used.has(g.key)).map((g) => [g.key, srcOf(g)]));
        // Put on an element, never a rule in its styles, a comment or a word (usage-history.mjs), as the Usage page counts.
        const { placesIn } = await import('./usage-history.mjs');
        const counted = Object.fromEntries(Object.entries(texts).map(([k, t]) => [k, placesIn(t, view.components)]));
        for (const c of view.components) for (const u of c.usage ?? []) { const n = counted[u.key ?? u]?.[c.name] ?? 0; if (n && typeof u === 'object') u.places = Math.max(n, u.places ?? 0); }
      } catch { /* no pictures: the cards show the names */ }
    }
    // The Usage page: each product's page now and week by week (from its own git history), counted one way for every
    // week: places using a component, places using a token, values typed by hand where a token exists (the census's
    // rule) and its own versions of a component (Gate [10]'s rule, own-versions.mjs); and the version of the system
    // each product uses, against the latest.
    if ((cfg.paths?.plugins ?? []).length) {
      try {
        const { usageOverTime, placesIn, tokensIn, componentsWhere, tokensWhere } = await import('./usage-history.mjs');
        const { ownSetup, ownIn, stripComments } = await import('./own-versions.mjs');
        const rc = await import('./raw-census.mjs'), { editTruth } = await import('./edit-check.mjs'), { styleOnly } = await import('./a11y-static.mjs');
        const rel = await import('./releases.mjs'), { versionsOf, versionGap } = await import('./product-departures.mjs'), { installShort } = await import('./system-install.mjs');
        const plugs = (controlCenterOf(cfg)?.plugins ?? appLabels(cfg.paths?.plugins ?? []).map(([n, key]) => ({ key, match: n }))).map((g) => ({ ...g, name: g.name ?? g.key }));
        const here = (p) => existsSync(resolve(ROOT, p));
        const pathOf = (g) => appPages.find((p) => p.includes(g.match ?? g.key) && /\.src\.html$/.test(p) && here(p)) ?? appPages.find((p) => p.includes(g.match ?? g.key) && here(p)) ?? null;
        const themeText = themeFiles.map(readText).join('\n'), bare = stripComments(themeText);
        const truth = editTruth(ROOT, cfg), tokens = rc.censusTokens(themeText, truth.tokenByValue);
        tokens.sizes = truth.sizes;
        const tokenNames = [...new Set([...themeText.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))];
        const comps = view.components.map((c) => ({ name: c.name, cls: c.cls }));
        const universe = [...new Set([...(view.allComponents ?? view.components).map((c) => c.name), ...Object.keys(cfg.componentSelectors ?? {})])];
        const known = new Set(cfg.knownReimplementations ?? []);
        // A value typed by hand counts where a token of the SYSTEM holds it. A product's own token (--canvas-bg: #E6E6E6)
        // is matched to itself where it is given its value: that is no value to replace, and no token to use.
        const system = new Set(tokenNames), hardIn = (t) => rc.censusText(styleOnly(t), tokens).filter((x) => system.has(x.token));
        const setup = ownSetup({ themeText: bare, universe, selOf: (n) => locator.classFor(n) });   // once: the system's own theme is the same for every day
        // A page read adds its own animations to the setup, so each one starts again from the theme's alone.
        const themeLoops = [...setup.keyframes];
        const ownRead = (t) => { setup.keyframes.clear(); for (const [k, v] of themeLoops) setup.keyframes.set(k, v); return ownIn(t, setup); };
        const ownOf = (t, g, file) => [...ownRead(t)]
          .filter(([comp]) => !known.has(`${g.name}/${comp}`) && !known.has(`${file.split('/').pop()}#${comp}`)).map(([comp, set]) => ({ comp, classes: [...set].sort() }));
        const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
        const pages = plugs.map((g) => ({ g, file: pathOf(g) })).filter((x) => x.file).map((x) => ({ ...x, text: readText(x.file) })).filter((x) => x.text);
        const latest = rel.systemVersion(ROOT, cfg), releases = rel.readReleases(ROOT), versions = versionsOf(ROOT, releases);
        const named = rel.productsOf(ROOT, cfg), today = new Date().toISOString().slice(0, 10);
        // What each product draws itself, and which options it sets (usage-details.mjs); a component's own classes are the
        // system's, and so is a version of its own, counted apart.
        const { outsideIn, optionUses, screenDetaches, tokenValues, tokensChangedIn } = await import('./usage-details.mjs');
        const systemClasses = new Set([...bare.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map((m) => m[1]));
        for (const c of comps) if (/^\.?[\w-]+$/.test(c.cls ?? '')) systemClasses.add(c.cls.replace(/^\./, ''));
        const systemValues = tokenValues(bare);
        const outsideOf = (t, own) => outsideIn(t, { system: systemClasses, known: new Set(own.flatMap((o) => o.classes)) });
        const { fileOnHost } = await import('./component-changelog.mjs');
        view.usageNow = { latest, tokens: tokenNames, products: pages.map(({ g, file, text }) => {
          const code = fileOnHost(resolve(ROOT, file));
          const p = named.find((n) => n.name === g.match || n.name === g.key) ?? null, uses = p?.uses ?? null;
          const places = placesIn(text, comps), used = tokensIn(text, tokenNames);
          return { key: g.key, name: g.name, ...(typeof g.href === 'string' && /^https?:\/\//.test(g.href) ? { href: g.href } : {}), file, ...(code ? { code } : {}),
            uses, ...(p?.installs ? { installs: { kind: p.installs.kind, short: installShort(p.installs) } } : {}), gap: versionGap(uses, latest, versions), late: releases.filter((r) => uses && rel.compareVersions(r.version, uses) > 0 && r.moveBy && r.moveBy < today).map((r) => ({ version: r.version, moveBy: r.moveBy })),
            places, tokens: used, where: componentsWhere(text, comps), tokenWhere: tokensWhere(text, tokenNames),
            hardcoded: hardIn(text).map((x) => ({ line: x.line, kind: x.kind, value: x.value, token: x.token })), own: ownOf(text, g, file), outside: outsideOf(text, ownOf(text, g, file)), options: optionUses(text, view.components), tokensChanged: tokensChangedIn(text, systemValues) };
        }) };
        // The layers detached from their component in the products' screens, once the screens were read for them.
        const layoutFile = [cfg.paths?.screenLayout, join(dirname(cfg.paths?.snapshotStructure ?? 'figma-structure.snapshot.json'), 'figma-screen-layout.snapshot.json')].filter(Boolean).find((p) => existsSync(resolve(ROOT, p)));
        const layout = layoutFile ? readJson(layoutFile) : null;
        let detachReading = null;   // how the screens are read for them, for the days before today too
        if (layout?.screens?.length) {
          const { productOfScreen } = await import('./screen-parity.mjs'), { figmaLink } = await import('./figma-link.mjs');
          const plain = (n) => String(n ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''), names = pages.map(({ g }) => g.name);
          const productOf = (sc) => { const n = productOfScreen(sc, { declared: [...(cfg.frames ?? []), ...(cfg.screens ?? [])], products: names }); return (n && pages.find(({ g }) => [g.match, g.name, g.key].some((x) => plain(x) === plain(n)))?.g.key) ?? null; };
          const got = screenDetaches(layout.screens, { productOf });
          detachReading = { file: resolve(ROOT, layoutFile), text: readText(layoutFile), keys: pages.map(({ g }) => g.key), productOf, detachesIn: (screens) => screenDetaches(screens, { productOf }) };
          if (got && layout._updated) view.usageNow.detachesRead = layout._updated;   // the day of the reading: the number is as of then
          if (got) view.usageNow.detaches = got.map((d) => ({ ...d, ...(cfg.figmaFileKey ? { href: figmaLink(cfg.figmaFileKey, d.id) } : {}) }));
        }
        const over = usageOverTime({ days: 365, products: pages.map(({ g, file, text }) => ({ key: g.key, name: g.name, file: resolve(ROOT, file), text, g })),
          count: (t) => ({ places: sum(placesIn(t, comps)), tokens: sum(tokensIn(t, tokenNames)), hardcoded: hardIn(t).length }) });
        // Own versions per day: the same rule, each product's own known exceptions kept out.
        if (over) {
          const { pagesOverTime, dayEnds, usedOverTime, timesOverTime, detachesOverTime } = await import('./usage-history.mjs');
          const { systemReading, changesIn } = await import('./proposals.mjs'), reading = await systemReading(ROOT, cfg);
          const ends = dayEnds(new Date(), over.days.length);
          over.products.forEach((op, i) => {
            const { g, file, text } = pages[i], texts = pagesOverTime(resolve(ROOT, file), text, ends);
            // Which ones they were, written only on the day the list changed: [[day, [...]]]. A value is said with its token,
            // never its line: the line it had that day is not where the code of today has it.
            const runs = (read) => { const memo = new Map(), out = []; let last = null; texts.forEach((t, d) => { if (t == null) return; if (!memo.has(t)) memo.set(t, JSON.stringify(read(t))); if (memo.get(t) !== last) { last = memo.get(t); out.push([d, JSON.parse(last)]); } }); return out; };
            op.ownNames = runs((t) => ownOf(t, g, file).map((o) => o.comp));
            op.hardcodedValues = runs((t) => hardIn(t).map((x) => [x.value, x.token]));
            op.outsideNames = runs((t) => outsideOf(t, ownOf(t, g, file)).map((o) => o.name));
            // The components it changed the look of, only ones it used that day, and the tokens it gave another value of its own.
            op.changedComponents = runs((t) => { const uses = placesIn(t, comps); return [...new Set(changesIn([{ file, text: t, productName: g.name }], reading).map((o) => o.component))].filter((n) => uses[n]).sort(); });
            op.changedTokens = runs((t) => Object.keys(tokensChangedIn(t, systemValues)).sort());
            const at = (d) => op.ownNames.reduce((a, r) => (r[0] <= d ? r[1].length : a), 0);
            op.own = texts.map((t, d) => (t == null ? null : at(d)));
          });
          // Which components and tokens each product used, so the page counts the ones any product uses, each once.
          const compNames = comps.map((c) => c.name);
          over.names = { components: compNames };   // the tokens' are usageNow.tokens
          over.products.forEach((op, i) => {
            const { file, text } = pages[i], product = { file: resolve(ROOT, file), text }, days = over.days.length;
            op.usedComponents = usedOverTime({ product, names: compNames, used: (t) => Object.keys(placesIn(t, comps)), days });
            op.usedTokens = usedOverTime({ product, names: tokenNames, used: (t) => Object.keys(tokensIn(t, tokenNames)), days });
            // How many times each, so any day can say which were rarely used, or used the most.
            op.componentTimes = timesOverTime({ product, names: compNames, count: (t) => placesIn(t, comps), days });
            op.tokenTimes = timesOverTime({ product, names: tokenNames, count: (t) => tokensIn(t, tokenNames), days });
          });
          // The layers detached in Figma, from every reading of the screens the repository keeps.
          if (detachReading) { const det = detachesOverTime({ ...detachReading, days: over.days.length }); for (const op of over.products) Object.assign(op, det[op.key]); }
          view.usageOverTime = over;
        }
      } catch (e) { if (process.env.DEBUG_USAGE) console.error(e); /* the page shows what it could read */ }
    }
    mark('data: Each product’s own page');
    // The team's words, for the Voice page and Ask (words-page.mjs). The products are read only when there is a list to
    // hold their words to.
    if (!opts.only?.length && !opts.partsOnly) try {
      const { wordsView, productTexts } = await import('./words-page.mjs');
      const layer = (await import('./intent-layer.mjs')).readIntentLayer(ROOT, cfg);
      if (wordsView(layer)) view.words = wordsView(layer, await productTexts(ROOT, cfg), view.decisions ?? []);
    } catch { /* the page says it is coming soon */ }
    // The Products page: every product the engine knows, listed or checked out beside the system (products-page.mjs).
    // A prototype draws with the system's parts: what the products hold is the page's to say, and slow to read.
    if (!opts.only?.length && !opts.partsOnly) try {
      const { fillProducts } = await import('./products-page.mjs');
      const plugs = (controlCenterOf(cfg)?.plugins ?? appLabels(cfg.paths?.plugins ?? []).map(([n, key]) => ({ key, match: n })))
        .map((g) => ({ ...g, name: g.name ?? String(g.match ?? g.key).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) }));
      await fillProducts(ROOT, cfg, view, { plugs, appPages, pairing: pairingNow, offline: opts.offline === true, draw: async ({ first, pageOf }) => {
        const unpictured = first.filter((e) => pageOf[e.key] && !view.products?.[e.key]);
        if (unpictured.length && controlCenterOf(cfg)?.productShots !== false) {
          try {
            const { productShots } = await import('./product-shots.mjs');
            const shots = await productShots(ROOT, unpictured.map((e) => ({ key: e.key, page: relative(ROOT, pageOf[e.key]) })), view.components.map((c) => ({ name: c.name, cls: c.cls })));
            if (Object.keys(shots).length) view.products = { ...(view.products ?? {}), ...shots };
          } catch { /* no picture: its card shows its name */ }
        }
        // The Products page's thumbnails come from each product's hosted page when it has one (products.json url): a local build
        // of its source differs from what is deployed. A product with no hosted link is pictured from its own web page as it opens
        // (web/index.html, product-list.mjs builtPage), as before #998 (the owner's, 13 December 2026: a product with no link kept
        // no thumbnail at all). Each window 1000 by 620, at twice its size, in both modes, framed and tinted by its own accent.
        const webOf = Object.entries(pageOf).filter(([k, p]) => /[\\/]web[\\/]index\.html$/.test(p) && !first.some((e) => e.key === k && (e.url || e.chosen)));
        if (webOf.length && controlCenterOf(cfg)?.productShots !== false) {
          try {
            const { productShots } = await import('./product-shots.mjs');
            const list = webOf.map(([key, p]) => ({ key, page: relative(ROOT, p), size: { w: 1000, h: 620 } }));
            const sopts = { settleMs: 3000, scale: 2, maxBytes: 2_500_000 };
            const light = await productShots(ROOT, list.map((x) => ({ ...x })), [], { ...sopts, scheme: 'light' });
            const dark = await productShots(ROOT, list.map((x) => ({ ...x })), [], { ...sopts, scheme: 'dark' });
            const previews = Object.fromEntries(list.map(({ key }) => [key, { light: light[key]?.shot ?? null, dark: dark[key]?.shot ?? null }]).filter(([, v]) => v.light || v.dark));
            if (Object.keys(previews).length) view.productPreviews = previews;
          } catch { /* no browser here: its kept picture stands */ }
        }
        const hostedNow = first.filter((e) => e.url || e.chosen).filter((e) => !opts.offline || (e.chosen && !/^https?:/i.test(e.chosen)));
        if (hostedNow.length && controlCenterOf(cfg)?.productShots !== false) {
          try { await (await import('./product-hosted.mjs')).takeHosted(ROOT, hostedNow.map((e) => ({ key: e.key, url: e.chosen ? null : e.url, picture: e.chosen, dir: e.folder && resolve(ROOT, e.folder) }))); } catch { /* what is kept stands */ }
        }
      } });
    } catch { /* the page builds without it */ }
    // The Depth drawing laid out as the products' own pages usually are (depth-scene.mjs), where any was pictured.
    if (view.depthLayers) { const scene = depthScene(view.products, view.depthLayers.layers); if (scene) view.depthLayers.scene = scene; }
    mark('data: The Products page');
    // How they hang together (component-links.mjs, as the contracts keep it): what each is built from, what uses it and
    // how far a change to it reaches, for the components' map and each one's Dependencies. Read now for the links, and
    // from the last audit for what only it reads: the prototypes' code, the uses it could not follow and the ones
    // outside any product. With no audit, a component nothing here uses is "not known", never unused. After the
    // Products page, which counts what each product uses from its own files.
    if (builtNow) try {
      const { componentLinks, linksView, productsIn, slotDefaults, templatesOf } = await import('./component-links.mjs');
      const { templatesSnapshot } = await import('./template-composition.mjs');
      const audited = readJson(join(cfg.contracts?.out ?? 'contracts', 'catalog.json'))?.components ?? {};
      const names = Object.keys(builtNow), pageOf = new Map((view.allComponents ?? view.components).map((c) => [c.name, c]));
      const templates = templatesOf(templatesSnapshot(ROOT, cfg)?.templates ?? {}), nesting = readJson('component-composition.snapshot.json') ?? {};
      const more = {}, places = {};
      for (const n of names) {
        const live = audited[n]?.livesIn, usage = pageOf.get(n)?.usage ?? [], products = productsIn(usage);
        const prototypes = [...new Set([...(live?.prototypes ?? []).map((p) => p.name), ...showroom.filter((s) => (s.uses ?? []).includes(n)).map((s) => s.name ?? s.key)])];
        more[n] = { products, prototypes, templates: templates[n] ?? [], beside: builtNow[n].beside, unread: builtNow[n].unread };
        places[n] = { products: products.map((p) => p.name), prototypes, templates: templates[n] ?? [], elsewhere: usage.filter((u) => u?.name).length > products.length || (!!live?.reach && !live.unused && !live.usedBy?.length && !live.products?.some((p) => !p.own)), notFollowed: !live?.reach || live.unused === 'not known' };
      }
      view.componentLinks = linksView(componentLinks(names, { builtFrom: builtNow, composition: nesting, slots: slotDefaults(readJson(cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json') ?? {}, names), inFigma: drawNames, places, accepted: cfg.knownCompositionExceptions ?? [] }), more);
    } catch { /* the page builds without its map */ }
    mark('data: How the components hang together');
    // Local or shared (local-shared.mjs), with its reason in one line: each component's own tasks change what every
    // product using it gets, and wait on the one who decides for it; each task not tied to one component is sorted by
    // what it is about (a product's page or version is that product's; the system's tokens, text styles and modes are
    // the system's). The Tasks page counts them and says on whom the shared ones wait.
    try {
      const { scopeOf, todoScope, usageFrom, sideScope } = await import('./local-shared.mjs');
      const { productResolver } = await import('./usage-map.mjs');
      const resolveProduct = productResolver(ROOT, cfg);
      const usage = usageFrom(ROOT, cfg), sctx = { usage, owners: cfg.owners, productOf: (f) => resolveProduct(resolve(ROOT, f)) };
      for (const c of new Set([...(view.allComponents ?? []), ...view.components])) {
        const known = Object.keys(usage).some((n) => n.toLowerCase() === String(c.name).toLowerCase());
        c.scope = scopeOf({ home: 'system', kind: 'component', change: 'change', what: c.name, component: c.name, ...(known || !Array.isArray(c.usage) ? {} : { reach: c.usage.map((u) => u?.name ?? u?.key ?? u).filter(Boolean) }) }, sctx);
      }
      for (const t of view.systemTodo ?? []) t.scope = todoScope(t, sctx);
      // A component only one side has: only in Figma, not built yet, is the system's to build; only in one product's
      // code is that product's own. Counted with the rest on the Tasks page.
      for (const k of view.notInFigma ?? []) k.scope = sideScope({ name: k.name, side: 'code', file: k.file }, sctx);
      if (view.notAgreed?.waiting?.length) view.notAgreed.scopes = Object.fromEntries(view.notAgreed.waiting.map((w) => String(w).replace(/ \(not built yet\)$/, '')).map((n) => [n, sideScope({ name: n, side: 'figma' }, sctx)]));
    } catch { /* the page builds without it */ }
    // How many times each check found something, run by run (check-fires.mjs): only the checks counted so far, most
    // found first. Kept in the project's own output folder, never sent anywhere.
    try {
      const { firesView } = await import('./check-fires.mjs');
      const fires = firesView(ROOT).map(({ feature, id, says, n, at }) => ({ feature, id, says, n, at }));
      if (fires.length) view.checkFires = fires;
    } catch { /* the page builds without it */ }
    // One person under several names in git, by the one they sign with most (same-person.mjs)
    try { const { sameNames, namedOnce } = await import('./same-person.mjs'); namedOnce(view, sameNames(gitDirs)); } catch { /* each name as it is */ }
    lastView = view;
    // Whether the products' pages were read (paths.plugins): then a component no product uses says so in its Used in.
    if ((cfg.paths?.plugins ?? []).length) view.productsRead = true;
    // With no Figma data and no component the code has, there is nothing to agree on: said so, never "Figma and the code
    // agree on everything".
    const nothing = !view.figmaComponents && !view.components.length;
    agreedSummary = { components: view.components.length, codeOnly: view.codeOnly ?? 0, notInFigma: view.notInFigma?.length ?? 0, line: nothing ? 'No Figma data yet, and no component found in the code: nothing to compare.' : view.notAgreed.line, ...(view.scope ? { scope: view.scope } : {}) };
    mark('data: Local or shared');
    return JSON.stringify(view).replace(/</g, '\\u003c');
  }
  // The component rules outside the theme files: compiled component CSS and each component's own stylesheet.
  // An app page listed as a stylesheet (pluginCSS: ui.src.html) gives only its <style> blocks: its markup and scripts
  // must never land inside the page's <style>.
  // The CSS the project's build gives its Vue components (their <style> blocks) goes where VUE_CSS_MARK is, once the
  // components are drawn: the page's component CSS is filled before its data.
  async function componentCSS() {
    return (await context()).componentSheets.map((p) => (/\.html?$/i.test(p) ? styleBlocks(readText(p)) : readText(p))).join('\n\n') + `\n${VUE_CSS_MARK}`;
  }

  mark('page: what Figma and the code agree on, tasks, health');
  // ── Fill the template ───────────────────────────────────────────────────────────
  const intent = designIntent();
  const { docs, code } = docsMaps(intent);
  let agreedSummary = null, lastView = null, chrome = null;
  // ── CHROME — what the page's own look takes from the system: its icons' size and its accent (control-center-data.mjs
  // chromeRoles). Everything else of the page's look is the template's own ──────────────────────────────────────────
  async function chromeCSS() {
    if (!lastView) lastView = JSON.parse(await agreed());
    const { chromeRoles, modeScopes } = await import('./control-center-data.mjs');
    const { propsSnap } = await context();
    // The system's icon size: the width most of its icons are drawn at in Figma (their viewBox), else in its icon sheet.
    const boxes = [...Object.values(readJson(cfg.paths?.snapshotIcons ?? '') ?? {}).map((i) => i?.viewBox), ...(iconSheet().match(/viewBox="[^"]+"/g) ?? []).map((v) => v.slice(9, -1))]
      .map((v) => parseFloat(String(v ?? '').trim().split(/[\s,]+/)[2])).filter((n) => n > 0);
    const count = {}; for (const b of boxes) count[b] = (count[b] ?? 0) + 1;
    const size = Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0];
    const sysCss = themeFiles.map(readText).join('\n');
    chrome = chromeRoles({ tokens: lastView.tokens, themeCss: sysCss, componentNames: Object.keys(propsSnap), icons: { size: size ? Number(size) : null }, scopes: modeScopes(cfg) });
    return chrome.css;
  }
  // The system's own scripts (ds-config.json → systemScripts): what builds or wires its components at run time (a
  // segmented control made by script, a toggle's click). Inlined after the page's own drawing, each in its own
  // <script>, so the page behaves as the product does and the accessibility check can try its behaviours.
  const systemScripts = () => (Array.isArray(cfg.systemScripts) ? cfg.systemScripts : []).map((p) => {
    try { return `<script data-system-script="${String(p).replace(/"/g, '')}">\n${readFileSync(resolve(ROOT, p), 'utf8').replace(/<\/script/gi, '<\\/script')}\n</script>`; } catch { return `<!-- systemScripts: ${String(p).replace(/--/g, '')} not found -->`; }
  }).join('\n');
  // Modules (ds-config.json → controlCenter.modules): folders kept outside the system and the engine, each with a module.js,
  // an optional module.css and optional data per system (data/<system>/*.json), inlined last so each builds on the page's
  // own helpers (window.CC): a button, a panel.
  // An entry is a folder, or { path, data }: data names a folder of its own (kept apart from the module and from the
  // system's project) whose <system>/ subfolder holds the module's data; without it, the module's own data/ folder.
  const home = (p) => resolve(ROOT, String(p).replace(/^~(?=$|\/)/, homedir()));
  const modules = () => (Array.isArray(controlCenterOf(cfg)?.modules) ? controlCenterOf(cfg).modules : []).map((entry) => {
    const p = entry && typeof entry === 'object' ? entry.path : entry;
    const dir = home(p);
    const read = (f) => { try { return readFileSync(join(dir, f), 'utf8'); } catch { return null; } };
    const js = read('module.js'), css = read('module.css'), name = basename(dir).replace(/[^\w-]/g, '');
    if (js == null) return '<!-- controlCenter.modules: a folder with no module.js -->';
    // Its data for this system: the JSON files in <data>/<system>/ (the system's name as a slug), never in the system's
    // project; the page reads them as CC.moduleData['<module>'].
    const sys = systemSlug(cfg);
    const dataDir = join(entry && typeof entry === 'object' && entry.data ? home(entry.data) : join(dir, 'data'), sys);
    // The team's themes store (stores.themes), read into the engine's own folder on each run, comes first; the person's
    // own folder adds what it lacks. A theme is one by its id, else by its file name.
    const dirs = [...(storesOf(cfg).themes?.read ? [join(ROOT, THEMES_DIR)] : []), dataDir];
    const data = readThemes(dirs);
    const dataTag = `<script data-cc-module-data="${name}">\n(window.CC.moduleData = window.CC.moduleData || {})[${JSON.stringify(name)}] = { system: ${JSON.stringify(sys)}, files: ${JSON.stringify(data).replace(/<\/script/gi, '<\\/script')} };\n</script>\n`;
    return dataTag + (css ? `<style data-cc-module="${name}">\n${css.replace(/<\/style/gi, '<\\/style')}\n</style>\n` : '') + `<script data-cc-module="${name}">\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>`;
  }).join('\n');
  // The theme editor's themes (theme-editor.mjs): the team's themes store first, then the person's own themes folder.
  // With its specimen planned here (specimen.mjs): the components it may place, each checked against the catalog as a
  // prototype's are, so the page draws only what the guardrail let through.
  // The tokens the system's CSS reads that its list does not hold, its components' shadow roots included (read-tokens.mjs).
  const cssReads = async () => {
    const own = [...themeFiles, ...((await context()).componentSheets ?? [])].filter((f) => !/^https?:/.test(f) && !String(f).startsWith('..')).map((f) => (/\.html?$/i.test(f) ? styleBlocks(readText(f)) : readText(f)));
    const { readTokens, drawnCss } = await import('./read-tokens.mjs'), inside = drawnCss(lastView);
    return readTokens([...new Set([...own, vueCss, ...inside].filter(Boolean))], { known: (lastView.allVars ?? []).map((v) => v.var).filter(Boolean) });
  };
  const themeEditor = async () => {
    if (!lastView) lastView = JSON.parse(await agreed());
    let catalog = null; try { catalog = JSON.parse(readFileSync(join(ROOT, cfg.contracts?.out ?? 'contracts', 'catalog.json'), 'utf8')); } catch { /* no audit yet */ }
    // A page built before any audit (a public example, a fresh clone): the components this very build read, from Figma's
    // snapshots and the code's own files, so the preview is never empty for want of a file.
    catalog ??= catalogOf([...Object.keys(readJson(cfg.paths?.compPropsSnapshot ?? 'src/figma-component-props.snapshot.json') ?? {}), ...Object.keys(readJson(cfg.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json')?.components ?? {}), ...(lastView.components ?? []).filter((c) => c.codeOnly || c.source?.file || c.api?.file).map((c) => c.name)]);
    const specimen = specimenPlan(lastView.components ?? [], catalog);
    return JSON.stringify({ ...editorData(ROOT, cfg, { storeDir: storesOf(cfg).themes?.read ? join(ROOT, THEMES_DIR) : null }), specimen, sheets: (await import('./theme-sheets.mjs')).themeSheets(ROOT, cfg, lastView.brands?.list ?? []), reads: await cssReads(), ...(await import('./sass-settings.mjs')).editorSettings(ROOT, lastView) }).replace(/<\/script/gi, '<\\/script');
  };
  // opts.partsOnly: what the page is made of, without writing it (a prototype draws with the same parts).
  if (opts.partsOnly) {
    const componentCss = await componentCSS();
    // The system's own CSS (its theme and the sheets in its repository), apart from the products' pages it also reads:
    // what a prototype's copy of a component may keep.
    const systemCss = [...new Set([...themeFiles, ...((await context()).componentSheets ?? [])])].filter((f) => !String(f).startsWith('..') && existsSync(resolve(ROOT, f))).map((f) => (/\.html?$/i.test(f) ? styleBlocks(readText(f)) : readText(f))).join('\n');
    const view = JSON.parse(await agreed());
    return { themeCSS: themeCSS(), componentCSS: componentCss.split(VUE_CSS_MARK).join(vueCss), systemCSS: systemCss, view, iconSheet: iconSheet(), scripts: systemScripts() };
  }
  const fills = {
    THEME_CSS: () => themeCSS(),
    COMPONENT_CSS: () => componentCSS(),
    AGREED: () => agreed(),
    CHROME: () => chromeCSS(),
    ICON_SHEET: () => iconSheet(),
    SYSTEM_SCRIPTS: () => systemScripts(),
    MODULES: () => modules(),
    THEME_EDITOR: () => themeEditor(),
    THEME_PATCH: async () => `window.CC_THEME_PATCH = ${(await import('./theme-sheets.mjs')).THEME_PATCH_SOURCE.replace(/<\/script/gi, '<\\/script')};`,
    // The WCAG 2.2 checks the page runs on every variant (wcag-page.js).
    WCAG_PAGE: async () => (await import('./wcag21.mjs')).WCAG_PAGE_SOURCE.replace(/<\/script/gi, '<\\/script'),
    USAGE: () => JSON.stringify(usageMap(intent)),
    DOCS_CODE: () => JSON.stringify(code),
    DOCS: () => JSON.stringify(docs),
    // What Ask knows of the engine, read from the engine's own docs on every build (ask-data.mjs). Last, so no marker a
    // doc quotes is filled inside it.
    ASK_DATA: async () => (await import('./ask-data.mjs')).askScript(),
  };
  const filled = [];
  for (const [key, fn] of Object.entries(fills)) {
    // Wrapped forms FIRST — a bare `{{KEY}}` is a substring of `<!--{{KEY}}-->`
    // and `/*{{KEY}}*/`, so replacing it first would leave the fill inside a
    // comment. Replacing the wrapped form removes the wrapper entirely.
    const markers = [`<!--{{${key}}}-->`, `/*{{${key}}}*/`, `{{${key}}}`];
    let hit = false, value = null;
    for (const m of markers) if (html.includes(m)) { if (value === null) value = await fn(); html = html.split(m).join(value); hit = true; }
    if (hit) filled.push(key);
    mark(`page: ${key.toLowerCase().replace(/_/g, ' ')}`);
  }

  html = html.split(VUE_CSS_MARK).join(vueCss);
  // The page's own title is the system's name (ds-config.json name, else package.json's), in the file itself, so a tab,
  // a bookmark or a link preview names the system before any script runs.
  const sysName = cfg.name || systemTitle(ROOT, { figmaFile: cfg.figma?.fileName });
  const pageName = sysName ? `${sysName} · Living control center` : 'Living control center';
  const attr = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  if (sysName) html = html.replace(/<title>Living control center<\/title>/i, `<title>${attr(pageName)}</title>`);
  // The name the page has once installed as an app, or added to a phone's home screen: the system's control center,
  // never the tab's title of the moment (it changes with the page shown). The manifest becomes a file of its own beside
  // the page when the page is split (control-center-files.mjs).
  // Its icon: the control center's own, kept with the engine, or the system's that controlCenter.installIcon names. Without
  // one Chrome offers no Install, so a named one that would not do is said, and the control center's own is used.
  const app = { name: pageName, short_name: sysName || 'Control center', display: 'standalone' };
  const { installIconOf } = await import('./control-center-inputs.mjs');
  const installIcon = installIconOf(ROOT, cfg);
  if (installIcon.icon) app.icons = [installIcon.icon];
  if (installIcon.named) console.log(`  ⚠ controlCenter.installIcon ${installIcon.named}: ${installIcon.why}. The control center's own icon is used. Chrome takes a square PNG, 512×512 (144×144 at the least).`);
  // The same icon in the browser's tab, so the page asks for no tab icon it does not have.
  html = html.replace('<!--cc-app-->', `${installIcon.icon ? `<link rel="icon" type="${installIcon.icon.type}" href="${installIcon.icon.src}">` : ''}<meta name="application-name" content="${attr(pageName)}"><meta name="apple-mobile-web-app-title" content="${attr(sysName || 'Control center')}">`
    + `<!--cc-manifest:${JSON.stringify(app).replace(/--/g, '\\u002d\\u002d')}-->`);
  html = hoistImports(html);
  // The fonts it links from a font service, written into the page, so it draws in them on any computer (offline, or
  // behind a firewall that blocks the service); one that cannot be read keeps its link.
  let fontsEmbedded = null;
  mark('page: title and imports');
  try {
    const { embedRemoteFonts, missingFamilies, serviceFonts, localFonts, fontsourceFonts } = await import('./font-embed.mjs');
    const { codeRoots } = await import('./code-roots.mjs');
    const cacheDir = join(ROOT, OUT_DIR, 'fonts');
    const intoHead = (x) => { html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (h) => `${h}\n${x}`) : x + html; };
    // Every family the page names that nothing loads (each theme's and brand's font, the code's own body font set but
    // never imported) is looked for wherever it is, so the page draws in it everywhere: the system's own font files
    // first (any folder of its code), then the font services (Google Fonts, then Fontsource).
    const own = await localFonts(missingFamilies(html), codeRoots(ROOT, cfg));
    if (own.faces.length) intoHead(`<style data-font-from="project">\n${own.faces.join('\n')}\n</style>`);
    const named = await serviceFonts(own.missing, { cacheDir });
    if (named.found.length) intoHead(named.found.map((f) => `<link rel="stylesheet" href="${f.url.replace(/&/g, '&amp;')}">`).join('\n'));
    const open = await fontsourceFonts(named.missing.map((m) => m.family), { cacheDir });
    if (open.faces.length) intoHead(`<style data-font-from="fontsource">\n${open.faces.join('\n')}\n</style>`);
    fontsEmbedded = await embedRemoteFonts(html, { cacheDir });
    fontsEmbedded.missing = open.missing.map((family) => ({ family, why: 'not in the system\'s files nor on a font service' }));
    html = fontsEmbedded.html;
    // A family found nowhere is said, so its files can be added to the system (a licensed font kept in its fonts folder).
    if (open.missing.length) console.log(`  ⚠ Fonts found nowhere (not in the system's files nor on a font service): ${open.missing.join(', ')}. Add their files to the system's fonts folder.`);
  } catch { /* the links stay */ }
  // An older run never replaces a page built from newer inputs. The code capture's own copy (opts.out) is always
  // the code as it is now.
  const built = buildStamp(ROOT, { vars: (() => { try { return JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'utf8')); } catch { return null; } })() });
  const may = opts.out ? { ok: true } : mayWrite(outPath, built, { ROOT, label: slashed(relative(ROOT, outPath)) });
  if (!may.ok) return { out: outPath, kept: may.line, filled, bytes: 0, components: 0 };
  html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, (m) => `${stampMeta(built)}\n${m}`) : html.replace(/<head>/i, (m) => `${m}\n${stampMeta(built)}`);
  // The page and the files it links beside it (its styles, code, fonts and data: control-center-files.mjs). The code
  // capture's own copy (opts.out), read through a <base> pointing elsewhere, stays one file.
  mark('page: fonts embedded');
  const written = writeControlCenter(outPath, html, { split: !opts.out });
  // The Storybook its Playground draws from, beside the page, replaced whole so a story taken out is gone too.
  // Only a copy the engine made itself is ever taken out (its mark inside): a folder of that name a team keeps there is theirs.
  if (!opts.out) {
    const to = join(dirname(outPath), STORYBOOK_DIR), ours = join(to, '.design-system-engine-copy');
    if (existsSync(ours) || (storybookBuild && !existsSync(to))) rmSync(to, { recursive: true, force: true });
    if (storybookBuild && !existsSync(to)) { cpSync(storybookBuild, to, { recursive: true }); writeFileSync(ours, 'Copied from the project\'s Storybook build by the control center build. Replaced on every build.\n'); }
    else if (storybookBuild) console.error(`⚠️  ${slashed(relative(ROOT, to))} is not a copy the engine made, so it is left as it is: the Playground draws its stories from what that folder holds.`);
  }
  mark('page: written');
  // The same facts as text beside the page, for an agent handed only its address (control-center-machine.mjs). Not the
  // code capture's own copy, which nobody publishes.
  const machine = opts.out ? { files: [] } : writeMachine(outPath, html, { allow: (await import('./planted-text.mjs')).allowedText(ROOT) });
  if (machine.files.length) mark('page: read by machines too');
  // Where a page now is, so the engine can build it again when it moves on (known-pages.mjs). Not the code capture's
  // own copy, which nobody opens.
  if (!opts.out) { try { (await import('./known-pages.mjs')).rememberPage(ROOT); } catch { /* the page is written all the same */ } }
  // Every figure the page will show, counted again from the files the engine wrote, by code that shares nothing with
  // the view this build assembled (numbers-check.mjs). A wrong count on a status page is believed.
  let numbers = null;
  try {
    const { recount, numbersFindings } = await import('./numbers-check.mjs');
    const read = (f) => { try { return JSON.parse(readFileSync(join(ROOT, f), 'utf8')); } catch { return null; } };
    const counted = recount(read, { outDir: OUT_DIR });
    numbers = { checked: Object.values(counted).filter((v) => v != null).length, found: numbersFindings(lastView ?? {}, counted) };
  } catch { /* the page is written all the same, and says nothing it cannot stand behind */ }
  // The cases asked for ({ name: [case] }), each drawn by the build that drew its component, kept while the code and the
  // cases are the same. → { cases: { name: [{ label, markup }] }, why: { name: words } }
  // fresh: drawn anew, whatever was kept.
  const drawCodes = async (cases, { fresh = false } = {}) => {
    const { partCache, sourcesKey, codeSignature } = await import('./build-cache.mjs');
    const all = {}, why = {}, kinds = {};
    for (const n of Object.keys(cases)) { const d = drawnBy.get(n); if (d) (kinds[d.kind] ??= []).push(n); }
    for (const [kind, names] of Object.entries(kinds)) {
      const locate = (n) => drawnBy.get(n)?.file ?? null, snap = drawnBy.get(names[0]).propsSnap, asked = Object.fromEntries(names.map((n) => [n, cases[n]]));
      const cache = partCache(ROOT), inputs = { engine: await codeSignature(`${kind}-harness.mjs`), sources: sourcesKey(ROOT, cfg), asked, files: names.map(locate) };
      let r = fresh ? null : cache.get(`${kind}-written`, inputs);
      if (!r) {
        const o = { propsSnap: snap, locate, cases: asked, onlyCases: true, among: [...drawnBy].filter(([, d]) => d.kind === kind).map(([n]) => n) };
        r = kind === 'vue' ? await (await import('./vue-harness.mjs')).renderedVue(ROOT, cfg, names, o) : kind === 'react' ? await (await import('./react-harness.mjs')).renderedReact(ROOT, cfg, names, o)
          : kind === 'lit' ? await (await import('./lit-harness.mjs')).renderedLit(ROOT, cfg, names, o) : await (await import('./angular-harness.mjs')).renderedAngular(ROOT, cfg, names, o);
        if (r && !r.why) cache.set(`${kind}-written`, inputs, r);
      }
      for (const n of names) { if (r.cases?.[n]) all[n] = r.cases[n].map((c) => ({ label: c.label, markup: c.markup })); else why[n] = r.why ?? 'its own build drew nothing from it'; }
    }
    return { cases: all, why };
  };
  return { out: outPath, ...(lastView?.figmaToken ? { figmaToken: lastView.figmaToken } : {}), drawCodes: drawnBy.size ? drawCodes : null, numbers, files: written.files, machine: machine.files.length, fontsEmbedded: fontsEmbedded ? { embedded: fontsEmbedded.embedded.length, kept: fontsEmbedded.kept, missing: fontsEmbedded.missing } : null, filled, bytes: written.bytes, components: agreedSummary?.components ?? Object.keys(intent.components || {}).length, codeOnly: agreedSummary?.codeOnly ?? 0, notInFigma: agreedSummary?.notInFigma ?? 0, scope: agreedSummary?.scope ?? null, template: engineTemplate ? 'engine' : 'project', notAgreed: agreedSummary?.line ?? null, vue: vueRender, react: reactRender, lit: litRender, angular: angularRender, svelte: svelteRender, chrome: chrome ? { missing: chrome.missing, from: chrome.from } : null };
}
