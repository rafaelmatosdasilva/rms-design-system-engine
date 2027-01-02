// react-harness.mjs - the design system's own React components, drawn with the project's own React.
//
// The engine has always been able to draw a React component, through a small stand-in that turns JSX into DOM
// (component-harness.mjs). It is enough for a presentational component and honest about being no more: the hooks,
// the context, the portals and the effects that real React runs are not run, so a component that needs any of them
// is listed as not drawn. A design system's components need them all the time - a disclosure keeps state, a field
// reads a form's context, a menu renders through a portal - so the checks saw a partial system and said so.
//
// This draws them with the React the project itself has installed, built by the project's own Vite, exactly as
// vue-harness.mjs draws Vue with the project's Vue. Nothing of the engine's own is used to render, and where there
// is no React or no Vite the stand-in is still there, unchanged, as the smaller thing that works.
//
// The page it serves is the one every check already reads: a section per component (`data-dse-component`), a box per
// case (`data-dse-case`), `window.__dseHarnessReady` when it has settled and `window.__dseHarnessFailed` for what
// could not be drawn. So parity, accessibility, the playground and the interaction checks need no change at all -
// what changes is that what they are reading is really React.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, relative, sep, dirname, basename } from 'node:path';
import { objectAfter } from './tailwind-classes.mjs';
import { isTailwindEntry, tailwindForPage } from './tailwind-page.mjs';
import { createRequire } from 'node:module';
import { projectModule, globalStyles, runtimeDeps, readWebpackConfig, readsJsx, serveWebpackBuild } from './vue-harness.mjs';
import { appBuild } from './react-apps.mjs';
import { reactFile } from './component-source.mjs';
import { SLOT_NODES, DRAWN_WHOLE, LOADED, PLACED_HERE, NOTHING_SAID, STUCK, IN_VIEW, QUIET, OPEN_POPOVERS, POPOVERS_TOGETHER, renderedInGroups } from './component-harness.mjs';
import { missingShapes, partFile, storiesUsing, storyGivesId, storyOf, storyPlugin, storyWrites, scanned } from './react-stories.mjs';
import { buildSaid } from './build-said.mjs';
import { productPlugin } from './product-modules.mjs';

// The project's own build for its React components, from its config files, in this order: Vite (vite.config), webpack
// (webpack.config with a rule that compiles JSX: Babel's, TypeScript's, SWC's or esbuild's loader), the webpack config
// Next.js or Create React App makes for it (react-apps.mjs), else Vite with
// React's plugin installed. React's Vite plugin comes in two builds (the Babel one and the SWC one) and either will do -
// the project's choice, never the engine's. → { kind: 'vite', vite, plugins, config } | { kind: 'webpack', webpack,
// config } (each with its label), or { why }.
export async function reactBuild(ROOT) {
  if (!projectModule(ROOT, 'react')) {
    return { why: existsSync(join(ROOT, 'package.json')) && !existsSync(join(ROOT, 'node_modules'))
      ? 'the project\'s packages are not installed (no node_modules), so its own React cannot draw its components'
      : 'the project has no React installed, so its components are drawn by the stand-in instead' };
  }
  if (!projectModule(ROOT, 'react-dom')) return { why: 'the project has React but no react-dom to draw it into a page with' };
  const configOf = (base) => ['.ts', '.mts', '.js', '.mjs', '.cjs'].map((e) => base + e).find((f) => existsSync(join(ROOT, f))) ?? null;
  const viteUrl = projectModule(ROOT, 'vite');
  const config = configOf('vite.config');
  if (config) return viteUrl ? { kind: 'vite', label: 'Vite', vite: await import(viteUrl), plugins: [], config } : { why: `the project has a ${config} but no Vite installed to build it with` };
  const webpackConfig = configOf('webpack.config');
  if (webpackConfig) {
    let webpack = null;
    try { webpack = createRequire(join(ROOT, 'package.json'))('webpack'); } catch { /* not installed */ }
    if (!webpack) return { why: `the project has a ${webpackConfig} but no webpack installed to build it with` };
    const read = await readWebpackConfig(ROOT, webpackConfig, { fits: readsJsx });
    if (read.why) return read;
    if (!readsJsx(read.config)) return { why: `the project's ${webpackConfig} has no rule that compiles its .jsx or .tsx files (Babel's, TypeScript's, SWC's or esbuild's loader)` };
    return { kind: 'webpack', label: 'webpack', webpack, config: read.config };
  }
  // An app framework that makes its webpack config when it runs (Next.js, Create React App): the config it makes.
  const app = await appBuild(ROOT);
  if (app) return app;
  if (!viteUrl) return { why: 'the project has no build tool to draw its React components with (Vite, webpack, Next.js or Create React App: its own are used, never the engine\'s)' };
  const url = projectModule(ROOT, '@vitejs/plugin-react') ?? projectModule(ROOT, '@vitejs/plugin-react-swc');
  if (!url) return { why: 'the project has no Vite config and no React plugin for Vite to read its JSX with' };
  return { kind: 'vite', label: 'Vite', vite: await import(viteUrl), plugins: [(await import(url)).default()], config: null };
}

// The module the page loads: the project's React, its components, each case drawn into its own box. Every marker is
// the one the checks already read, so nothing downstream knows the difference.
// A stylesheet inside a package is asked for by the package's own name, which is how the build resolves it: a
// published design system keeps its tokens in one (found on a real system, where /node_modules/... answered 404 and
// the page then drew nothing at all). A stylesheet of the project's own keeps the path it has.
export const styleSpecifier = (s) => String(s).replace(/^\/?node_modules\//, '');

// A value written into the page's module as a literal: JSON, with the characters that could end a script or a line in it
// escaped, so a path or a name never becomes code.
const lit = (v) => JSON.stringify(v).replace(/[<>\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

// wrap: the module of the providers the project's own app wraps its components in (react-app-context.mjs), when it has any.
export function harnessModule(groups = [], styles = [], { wrap = null } = {}) {
  return `${styles.map((s) => `import ${lit(styleSpecifier(s))};`).join('\n')}
import { createElement, cloneElement, StrictMode, Component, useState } from 'react';
${wrap ? `import DseAppWrap from ${lit(wrap)};` : 'const DseAppWrap = null;'}
import { createRoot } from 'react-dom/client';
const GROUPS = ${lit(groups)};
// Each file imported by a literal path, so the build resolves it as the components' own imports are resolved: a
// path it cannot see (an ignored dynamic import) loads a second copy of the module, and a part then reads a context
// its parent never provided (found by the test, where a list's item threw inside its own list).
const LOAD = {${[...new Set(groups.flatMap((g) => [g.file, g.parent?.file].filter(Boolean)))].map((f) => `${lit(f)}: () => import(${lit(f)})`).join(', ')}};
const STORY = {${[...new Set(groups.flatMap((g) => [g.story, ...(g.using ?? []), ...(g.near ?? [])].map((s) => s?.file)).filter(Boolean))].map((f) => `${lit(f)}: () => import(${lit(f)})`).join(', ')}};
const main = document.getElementById('dse-harness');
const failed = [];
${IN_VIEW}${QUIET}${LOADED}${STUCK}// A component is taken by the name it is exported under, else the default, else the only function the file exports -
// the same reading the stand-in does, so a project that drew before draws now.
// React draws more than functions: forwardRef and memo give an object, and a design system's components are full of
// both (found on a real system, where every component with a ref came back as "no component exported").
const drawable = (v) => typeof v === 'function' || (v && typeof v === 'object' && typeof v.$$typeof === 'symbol');
const pick = (m, want) => {
  const named = Object.entries(m).find(([k, v]) => drawable(v) && k.toLowerCase() === String(want).toLowerCase());
  if (named) return named[1];
  if (drawable(m.default)) return m.default;
  const only = Object.entries(m).filter(([, v]) => drawable(v));
  return only.length === 1 ? only[0][1] : null;
};
const why1 = (e) => String(e && e.message || e).split('\\n')[0];
// A file that did not load is said by what stopped it (a package that is not installed, a file its build cannot read),
// which the server knows and the browser's own error never says.
const unloaded = async (file, e) => { try { const w = (await (await fetch('/__dse-unloaded.json?file=' + encodeURIComponent(file))).json()).why; if (w) return w; } catch { /* not served by the harness */ } return why1(e); };
// React throws while it draws, after render() has returned, so a try around render() never sees it: a boundary
// around each case catches what the component threw and says it, rather than leaving an empty box and no reason.
// The boxes React was asked to draw in and has not drawn yet: each boundary says when its own is on the page.
const DUE = new Set();
class Boundary extends Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { this.props.onError(err); }
  componentDidMount() { DUE.delete(this.props.at); }
  render() { if (this.props.of) dseAt(...this.props.of); return this.state.err ? null : this.props.children; }
}
// The page is ready once nothing has changed in it for a moment: React draws after this turn and an effect after
// that, which is how the Vue harness waits too (an effect that fetches, an icon that arrives late).
// React draws in turns, so a full page or a busy computer can go a while with nothing changing and boxes still to draw:
// it waits for every box asked for, and gives up only when none is drawn and nothing changes for long. Counted in turns
// of the page's own clock, which a page too busy to answer does not advance.
const settle = async (at = main) => {
  let changed = false, still = 0, after = 0, left = DUE.size;
  const mo = new MutationObserver(() => { changed = true; });
  mo.observe(at, { subtree: true, childList: true, attributes: true, characterData: true });
  while (DUE.size ? still < 160 : still < 8 && after < 160) {
    await new Promise((r) => setTimeout(r, 50));
    if (changed || DUE.size !== left) still = 0; else still++;
    changed = false; left = DUE.size; after = DUE.size ? 0 : after + 1;
  }
  DUE.clear(); mo.disconnect();
};
const empty = (box) => !box.querySelector('*') && !box.textContent.trim();
// A layer a component sends to the page's body (a dialog drawn through a portal) is kept in the box that draws it, or its box
// stays empty and the layer lies over the others. React says on each element which root drew it.
const boxOf = (n) => { const k = n && Object.keys(n).find((x) => x.startsWith('__reactFiber$')); let f = k && n[k]; while (f && f.return) f = f.return; const at = f && f.stateNode && f.stateNode.containerInfo; return at && at.nodeType === 1 && at !== document.body ? at : null; };
const bodyAppend = document.body.appendChild, bodyInsert = document.body.insertBefore, bodyRemove = document.body.removeChild;
document.body.appendChild = function (n) { const at = boxOf(n); return at ? at.appendChild(n) : bodyAppend.call(this, n); };
document.body.insertBefore = function (n, next) { const at = boxOf(n); return at ? at.insertBefore(n, next && next.parentNode === at ? next : null) : bodyInsert.call(this, n, next); };
document.body.removeChild = function (n) { return n.parentNode && n.parentNode !== document.body ? n.parentNode.removeChild(n) : bodyRemove.call(this, n); };
${SLOT_NODES}
// What goes in a slot, as React takes it: elements for its children, or for the prop named as the slot.
const styleOf = (s) => Object.fromEntries(String(s).split(';').map((d) => d.split(/:(.*)/s)).filter((d) => d[1]).map(([k, v]) => [k.trim().startsWith('--') ? k.trim() : k.trim().replace(/-([a-z])/g, (m, x) => x.toUpperCase()), v.trim()]));
const elementOf = (tag, attrs, kids, i) => createElement(tag, { key: i, ...Object.fromEntries(Object.entries(attrs).map(([k, v]) => (k === 'class' ? ['className', v] : k === 'for' ? ['htmlFor', v] : k === 'style' ? ['style', styleOf(v)] : k === 'checked' ? ['defaultChecked', true] : k === 'value' ? ['defaultValue', v] : [k, v === '' && !/^(alt|data-|aria-)/.test(k) ? true : v]))) }, ...kids);
const propsFor = (c) => { const p = { ...(c.give || c.props) }; for (const [n, html] of Object.entries(c.slots || {})) { const k = dseNodes(html, elementOf); p[n === 'default' ? 'children' : n] = k.length === 1 ? k[0] : k; } return p; };
// What a control is named by, as far as a drawing can say: its words, a label, an aria name, a picture's alt.
const nameless = (box) => [...box.querySelectorAll('button,a[href],[role=button],[role=link]')].some((e) => !(e.textContent.trim() || e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.title || e.querySelector('img[alt]:not([alt=""]),svg title,svg[aria-label]')));
// A dialog told it is open by its page (g.closes: the handlers its code calls to be closed) is closed by it when it asks.
const Told = ({ C, props, on, closes }) => {
  const [shut, setShut] = useState(false);
  return createElement(C, { ...props, [on]: props[on] && !shut, ...Object.fromEntries(closes.map((h) => [h, (v) => { if (v !== true) setShut(true); }])) });
};
const elementFor = (g, C, props) => {
  const on = (g.closes || []).length ? ['open', 'isOpen', 'opened', 'visible'].find((k) => props[k] === true) : null;
  return on ? createElement(Told, { C, props, on, closes: g.closes }) : createElement(C, props);
};
const drawn = [];
for (const g of GROUPS) {
  const sec = document.createElement('section');
  sec.setAttribute('data-dse-component', g.name);
  sec.setAttribute('aria-label', g.name);
  main.append(sec);
  let C = null, P = null;
  try { C = pick(await dseLoad(LOAD[g.file]), g.exportName || g.name); }
  catch (e) { failed.push({ name: g.name, component: g.name, why: await unloaded(g.file, e) }); continue; }
  if (!C) { failed.push({ name: g.name, component: g.name, why: 'no component exported' }); continue; }
  sec.__dseOf = C;   // what its examples are of, for telling its own parts from what is put in it (putIn)
  // The component it is a part of (an autocomplete's option, a list's item), to draw it inside when it cannot draw
  // on its own: the part is written for its parent's context, and outside it throws or draws nothing.
  if (g.parent) { try { P = pick(await dseLoad(LOAD[g.parent.file]), g.parent.exportName); } catch { P = null; } }
  for (const c of window.__dseFirstCase ? g.cases.slice(0, 1) : g.cases) {
    if (await dseStuck(g, c)) continue;
    const box = document.createElement('div');
    box.className = 'dse-case';
    box.setAttribute('data-dse-case', c.label);
    sec.append(box);
    // Each case gets its own root: one that throws takes its own box and not the page, and what it threw is said
    // rather than left as a blank space (the stand-in's own rule).
    const d = { g, c, box, C, P, err: null, root: null };
    drawn.push(d);
    // Inside what the project's app wraps its components in, when it wraps them in anything.
    const draw = (el) => { d.err = null; DUE.add(box); d.root = createRoot(box); d.root.render(createElement(StrictMode, null, createElement(Boundary, { at: box, of: [g.name, c.label], onError: (e) => { d.err = e; } }, DseAppWrap ? createElement(DseAppWrap, null, el) : el))); };
    try { draw(elementFor(g, C, propsFor(c))); } catch (e) { d.err = e; }
  }
}
await settle();
// One that threw or drew nothing is drawn again: first with its stories' example props (what a component needs to
// draw, its keys, its tabs, written where its team shows it), then inside its parent, each said on its box.
const redraw = (d, el, mark, value) => {
  try { d.root?.unmount(); } catch { /* gone */ }
  d.err = null;
  try {
    d.root = createRoot(d.box); DUE.add(d.box);
    d.root.render(createElement(StrictMode, null, createElement(Boundary, { at: d.box, of: [d.g.name, d.c.label], onError: (e) => { d.err = e; } }, el)));
    d.box.setAttribute(mark, value);
  } catch (e) { d.err = e; }
};
// One whose first drawing says something inside it, and this case leaves those words out on purpose (a cell with its text
// off): drawn empty is how it is, never a drawing that failed.
const silent = (d) => { const o = !d.c.bare && !d.c.slots && drawn.find((x) => x.g === d.g && !x.c.bare && !x.c.slots); return !!o && o !== d && typeof propsFor(o.c).children === 'string' && !('children' in propsFor(d.c)); };
const failing = (d) => d.err || (empty(d.box) && !(silent(d) && d.box.firstElementChild));
const withExample = drawn.filter((d) => d.g.example && !d.c.bare && failing(d));
for (const d of withExample) { d.props = { ...d.g.example, ...propsFor(d.c) }; redraw(d, createElement(d.C, d.props), 'data-dse-example', d.g.exampleStory || 'stories'); }
if (withExample.length) await settle();
// One that drew nothing to see (a list with no items, a panel with nothing in it) is drawn as its own story shows it, with
// the case's props. What is kept is the component itself, not what the story puts around it; a story that cannot be read
// or draws no more leaves what was drawn.
const hollow = (box) => !box.textContent.trim() && !box.querySelector('input,textarea,select,svg,img,canvas,progress,[class*="skeleton"]');
// Nothing but a mark (a code block with its copy button and no code), or a button in it with no words (a dialog's): its story is kept only when it brings words.
// Words a reader sees: not the ones kept for a screen reader alone, clipped to a pixel, nor a tooltip's, hidden until asked.
const seen = (box) => { const w = document.createTreeWalker(box, 4 /* text nodes */); for (let n; (n = w.nextNode());) { if (!n.data.trim()) continue; const at = n.parentElement, r = at.getBoundingClientRect(); if (r.width > 2 && r.height > 2 && (!at.checkVisibility || at.checkVisibility({ visibilityProperty: true, opacityProperty: true }))) return true; } return false; };
const unworded = (box) => (!seen(box) || nameless(box)) && !box.querySelector('input,textarea,select,img,canvas,progress,[class*="skeleton"]');
const rootOf = (box) => { const e = [...box.children].find((x) => x.classList.length); return e ? e.classList[0] : null; };
// One that holds what is put in it, and was given nothing to hold (a group with its title and no choices): its story puts something there.
const unfilled = (d) => { const p = d.props ?? propsFor(d.c); return !!d.g.holds && !('children' in p) && !failing(d) && !unworded(d.box); };
// One whose list nobody gave (a menu of options with none): its story has one.
const unlisted = (d) => { const p = d.props ?? propsFor(d.c); return (d.g.lists || []).some((k) => p[k] == null); };
const shown = drawn.filter((d) => d.g.story && !d.c.bare && !d.c.slots && (failing(d) || (unworded(d.box) && !silent(d)) || unfilled(d) || unlisted(d)));
const MODS = {};
for (const f of new Set(shown.map((d) => d.g.story.file))) { try { MODS[f] = await STORY[f](); } catch (e) { (window.__dseStoriesUnread ??= {})[f] = String((e && e.message) || e).split('\\n')[0]; } }
// A story's args as Storybook hands them over: one with a mapping (a count that stands for a list of buttons) by what it stands for.
const storyArgs = (meta, st) => {
  const types = { ...(meta.argTypes || {}), ...((st && st.argTypes) || {}) }, args = { ...(meta.args || {}), ...((st && st.args) || {}) };
  for (const k of Object.keys(args)) { const map = types[k] && types[k].mapping; if (map && Object.hasOwn(map, args[k])) args[k] = map[args[k]]; }
  return args;
};
const told = [];
for (const d of shown) {
  const m = MODS[d.g.story.file], s = m && m[d.g.story.name], meta = (m && m.default) || {};
  const draw = typeof s === 'function' ? s : s && s.render ? s.render : s && meta.render ? meta.render : null;
  if (!draw) continue;
  const err = d.err, unheld = unfilled(d), size = d.box.querySelectorAll('*').length, marked = !unheld && !failing(d) && !hollow(d.box), root = failing(d) ? null : rootOf(d.box), props = d.props ?? propsFor(d.c);
  const args = { ...storyArgs(meta, s), ...props };
  for (const k of d.c.off || []) if (!(k in props)) delete args[k];
  // Words this case leaves out on purpose (a button that is its icon alone) are not put back by the story.
  const opens = drawn.find((x) => x.g === d.g && !x.c.bare && !x.c.slots), worded = opens && opens !== d && propsFor(opens.c).children;
  if (typeof worded === 'string' && !('children' in props)) delete args.children;
  redraw(d, createElement(draw, args), 'data-dse-story', d.g.story.name);
  told.push({ d, err, marked, unheld, size, root, props, args, draw });
}
if (told.length) await settle();
// What React keeps of what it drew, from the elements in a box up to its root: each component, its props and its place.
const fibersOf = (at) => { const out = new Set(); for (const e of at.querySelectorAll('*')) { const k = Object.keys(e).find((x) => x.startsWith('__reactFiber$')); for (let f = k && e[k]; f && !out.has(f); f = f.return) out.add(f); } return [...out]; };
const nameOf = (t) => t && (t.displayName || t.name || (t.render && t.render.name) || (t.type && t.type.name));
// What the component itself was given in its story, as React keeps it: the story's own knobs (an icon's name it looks up,
// a switch it reads and never passes on) are not the component's props.
const gotBy = (d, own) => {
  // A story can use the published package's own copy of the component: another function, of the same name.
  const all = fibersOf(d.box), mine = all.filter((f) => f.type === d.C || f.elementType === d.C);
  const under = own || d.box, hit = mine.length ? mine : all.filter((f) => typeof f.type !== 'string' && nameOf(f.type) && nameOf(f.type) === nameOf(d.C));
  const f = hit.find((x) => { for (let e = x.child; e; e = e.child) if (e.stateNode && e.stateNode.nodeType === 1) return under.contains(e.stateNode) || e.stateNode.contains(under); return false; }) || hit[0];
  if (!f || !f.memoizedProps) return null;
  const { ref, ...got } = f.memoizedProps; return got;
};
// A story's own knob it spreads on a component that never declared it (the words of a code block) lands on the element as an
// attribute no element has: the story's slip, never the component's.
const unknobbed = (d, args, props) => {
  if (!d.box.firstElementChild || !d.g.takes) return;
  // On whichever of its elements it lands (a button inside its tip), and no longer said to be given.
  const els = [...d.box.querySelectorAll('*')].filter((e) => e instanceof HTMLElement);
  for (const [k, v] of Object.entries(args)) {
    if (k in props || d.g.takes.includes(k) || /-/.test(k) || !/^(string|number|boolean)$/.test(typeof v)) continue;
    const at = els.filter((e) => !(k in e) && e.getAttribute(k) === String(v)); if (!at.length) continue;
    for (const e of at) e.removeAttribute(k);
    if (d.given && k in d.given) { d.given = { ...d.given }; delete d.given[k]; }
  }
};
// The one element a component drew in its box, or null: none, several side by side, or one with nothing to see.
const ownElement = (d) => {
  const all = fibersOf(d.box), of = (f) => { const out = []; const go = (n) => { for (let x = n; x; x = x.sibling) { if (x.stateNode && x.stateNode.nodeType === 1) out.push(x.stateNode); else go(x.child); } }; go(f.child); return out; };
  const mine = all.filter((f) => f.type === d.C || f.elementType === d.C), hits = (mine.length ? mine : all.filter((f) => typeof f.type !== 'string' && nameOf(f.type) && nameOf(f.type) === nameOf(d.C))).filter((f) => !all.some((p) => p !== f && p.type === f.type && holds(p, f)));
  const first = hits.map(of).filter((x) => x.length && d.box.contains(x[0])).sort((a, b) => (a[0].compareDocumentPosition(b[0]) & 4 ? -1 : 1))[0];
  if (!first || first.length !== 1) return null;
  const r = first[0].getBoundingClientRect(); return r.width > 1 && r.height > 1 && !hollow(first[0]) ? first[0] : null;
};
const holds = (p, f) => { for (let x = f.return; x; x = x.return) if (x === p) return true; return false; };
let back = 0;
for (const x of told) {
  const { d, root } = x, own = root && d.box.querySelector('.' + CSS.escape(root));
  if (failing(d) || hollow(d.box) || (root && !own) || (x.marked && unworded(own || d.box)) || (x.unheld && ((gotBy(d, own) || {}).children == null || (own || d.box).querySelectorAll('*').length <= x.size))) {
    d.box.removeAttribute('data-dse-story'); back++;
    if (x.root || x.marked || x.unheld) redraw(d, elementFor(d.g, d.C, x.props), 'data-dse-alone', ''); else d.err = d.err || x.err;
  } else if ((d.g.using || []).length && !fibersOf(d.box).some((f) => typeof f.type !== 'string' && f.type && (f.type === d.C || f.elementType === d.C || nameOf(f.type) === nameOf(d.C)))) {
    // A story named for it that never draws it (a table shown by its parts alone): one that does is looked for below, and
    // this one is kept for when there is none.
    d.absent = x; d.err = new Error('its story does not draw it'); d.box.removeAttribute('data-dse-story');
  } else {
    // React says which element is its own: a class it had before can be one its story gives another part (a label beside it).
    const mine = ownElement(d), its = mine || own;
    d.props = x.args; d.told = x.args; d.given = gotBy(d, its);
    // What this case is for, the story gives by its own hand whatever it is asked (one theme written on its tag): drawn by
    // itself below with the case's own, else each of its choices would show the one its story wrote.
    const first = drawn.find((o) => o.g === d.g && o.c.opens) || drawn.find((o) => o.g === d.g && !o.c.bare && !o.c.slots), rest = first && first !== d ? propsFor(first.c) : null, its0 = propsFor(d.c);
    if (rest && d.given) for (const k of Object.keys(its0)) if (/^(string|number|boolean)$/.test(typeof its0[k]) && its0[k] !== rest[k] && /^(string|number|boolean)$/.test(typeof d.given[k]) && d.given[k] !== its0[k]) { d.wrote ??= d.given; (d.asked ??= []).push(String(its0[k])); d.given = { ...d.given, [k]: its0[k] }; }
    if (its && (its !== d.box.firstElementChild || (mine && d.box.children.length > 1))) d.box.replaceChildren(its.cloneNode(true));
    unknobbed(d, x.args, x.props);
  }
}
if (back) await settle();
// What the story gave it, drawn by itself: what the code beside the drawing says, and nothing the story puts round it (a
// switch that changes how the whole library draws, a level its section counts). Kept when it says the same words. One
// that needs what is round it stays as its story drew it.
const same = [];
for (const { d, args, props } of told) if (d.given && d.box.hasAttribute('data-dse-story') && !failing(d)) {
  const at = document.createElement('div'), one = { d, at, args, props, err: null }; at.className = 'dse-case'; d.box.after(at);
  const el = elementFor(d.g, d.C, d.given), root = createRoot(at); one.root = root; DUE.add(at);
  root.render(createElement(StrictMode, null, createElement(Boundary, { at, onError: (e) => { one.err = e; } }, DseAppWrap ? createElement(DseAppWrap, null, el) : el)));
  same.push(one);
}
if (same.length) await settle();
for (const { d, at, err, root, args, props } of same) {
  const say = (e) => e.textContent.replace(/\\s+/g, ' ').trim();
  if (err || empty(at) || hollow(at) || (say(at) !== say(d.box) && !(d.asked || []).some((v) => say(at).includes(v) && !say(d.box).includes(v)))) { if (d.wrote) d.given = d.wrote; try { root.unmount(); } catch { /* gone */ } at.remove(); continue; }
  for (const { name, value } of d.box.attributes) at.setAttribute(name, value);
  d.box.remove(); d.box = at; d.root = root; unknobbed(d, args, props);
}
const again = drawn.filter((d) => d.P && failing(d));
for (const d of again) redraw(d, createElement(d.P, null, createElement(d.C, { ...(d.props ?? propsFor(d.c)) })), 'data-dse-inside', d.g.parent.name);
if (again.length) await settle();
// Inside it and still nothing of its own to see (a set of buttons its name made a button's part): that was no parent of
// its, and what shows is the parent alone. Drawn by itself once more, for its stories to show.
const alone = again.filter((d) => {
  if (d.err || !hollow(d.box)) return false;
  const f = fibersOf(d.box).find((x) => x.type === d.C || x.elementType === d.C); let e = f && f.child;
  while (e && !(e.stateNode && e.stateNode.nodeType === 1)) e = e.child;
  const r = e && e.stateNode.getBoundingClientRect(); return !r || r.width < 1 || r.height < 1;
});
for (const d of alone) { d.box.removeAttribute('data-dse-inside'); redraw(d, elementFor(d.g, d.C, d.props ?? propsFor(d.c)), 'data-dse-alone', ''); }
if (alone.length) await settle();
// Still nothing to see: a part shown only inside its whole (a table's cell, a header's panel, one a story draws by
// another component's hand). The story that uses it is drawn once, out of the way, and React says where the part is in
// it: with what props, inside which contexts. The part alone is then drawn with those, under the case's own props.
const lacking = drawn.filter((d) => !d.c.bare && !d.c.slots && !d.box.hasAttribute('data-dse-story') && (d.g.using || d.g.near) && (failing(d) || (d.g.using && unfilled(d)) || (unworded(d.box) && !silent(d) && (hollow(d.box) || nameless(d.box)))));
// One with no words but a tooltip's (a button that opens on no icon, a header on no title), beside a case of its own the
// story fills: filled as that one is, so how it opens and its options are the same component.
const seenWords = (box) => [box, ...box.querySelectorAll('*')].some((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim()) && !e.closest('[aria-hidden="true"], [role="tooltip"], style, script'));
// And one whose button holds nothing at all, named by its tooltip alone, whatever its other cases have.
const blank = (box) => [...box.querySelectorAll('button')].some((e) => !seenWords(e) && !e.querySelector('svg, img, canvas, input, i, [class*="icon" i], [class*="skeleton"]') && ['::before', '::after'].every((x) => /^(none|normal)$/.test(getComputedStyle(e, x).content)));
for (const d of drawn) if (!lacking.includes(d) && !d.c.bare && !d.c.slots && !silent(d) && !failing(d) && !d.box.hasAttribute('data-dse-story') && d.g.using && !seenWords(d.box) && (blank(d.box) || lacking.some((x) => x.g === d.g))) lacking.push(d);
const SHOWN = {};
const aside = document.createElement('div');
if (lacking.length) { aside.setAttribute('aria-hidden', 'true'); aside.style.cssText = 'position:absolute;left:-20000px;top:0;width:1200px'; document.body.append(aside); }
for (const s of lacking.flatMap((d) => [...(d.g.using || []), ...(d.g.near || [])])) {
  const key = s.file + '#' + s.story; if (key in SHOWN) continue;
  SHOWN[key] = null;
  let m = MODS[s.file]; if (!m) { try { m = MODS[s.file] = await STORY[s.file](); } catch { continue; } }
  const st = m[s.story], meta = m.default || {};
  const how = typeof st === 'function' ? st : st && st.render ? st.render : st && meta.render ? meta.render : st && typeof st === 'object' && drawable(meta.component) ? meta.component : null;
  if (!how) continue;
  const at = document.createElement('div'); aside.append(at);
  const el = createElement(how, storyArgs(meta, st));
  try { const root = createRoot(at); DUE.add(at); root.render(createElement(Boundary, { at, onError: () => { SHOWN[key] = null; } }, DseAppWrap ? createElement(DseAppWrap, null, el) : el)); SHOWN[key] = { at, root, name: s.story }; } catch { /* not this one */ }
}
if (Object.values(SHOWN).some(Boolean)) await settle(aside);
const wordsUnder = (f) => { const go = (n) => { for (let x = n; x; x = x.sibling) if ((x.stateNode && x.stateNode.nodeType && x.stateNode.textContent.trim()) || go(x.child)) return true; return false; }; return go(f.child); };
// Of several, one where most of them sit (a table's rows in its body, not the one in its head), with words in it.
const under = (f) => { for (let p = f.return; p; p = p.return) if (typeof p.type === 'string') return p.type; return ''; };
const placeOf = (C, list) => {
  let plain = null;
  for (const s of list || []) {
    const at = SHOWN[s.file + '#' + s.story]; if (!at) continue;
    const every = fibersOf(at.at), mine = every.filter((f) => f.type === C || f.elementType === C), n = {}, hits = mine.length ? mine : every.filter((f) => typeof f.type !== 'string' && nameOf(f.type) && nameOf(f.type) === nameOf(C));
    for (const f of hits) n[under(f)] = (n[under(f)] || 0) + 1;
    const f = hits.filter(wordsUnder).sort((a, b) => n[under(b)] - n[under(a)])[0];
    if (f) return { f, story: at.name };
    if (!plain && hits[0]) plain = { f: hits[0], story: at.name };
  }
  return plain;
};
// The contexts round it, as they stood: React's own providers, each with the value it was giving.
const within = (f, el) => { let out = el; for (let p = f.return; p; p = p.return) if (p.memoizedProps && 'value' in p.memoizedProps && p.type && typeof p.type === 'object' && /provider|context/.test(String(p.type.$$typeof))) out = createElement(p.type, { value: p.memoizedProps.value }, out); return out; };
// A prop given by this harness only so the component would draw (made up) gives way to what the story really gives.
const said = (d) => { const p = { ...(d.props ?? propsFor(d.c)) }; for (const k of d.c.made || []) delete p[k]; for (const k of Object.keys(p)) if (p[k] === undefined || p[k] === '') delete p[k]; return p; };
// The props its code reads into and nobody gave (a list, a record): what a story beside it gives a prop of that name, else an empty one.
const shapesFor = (d) => {
  const have = d.props ?? propsFor(d.c), out = {}, seen = [...(d.g.using || []), ...(d.g.near || [])].map((s) => SHOWN[s.file + '#' + s.story]).filter(Boolean).flatMap((s) => fibersOf(s.at));
  const fits = (v, kind) => (kind === 'list' ? Array.isArray(v) : kind === 'object' ? v && typeof v === 'object' && !Array.isArray(v) && !v.$$typeof : v != null);
  for (const [k, kind] of d.g.shapes || []) {
    if (kind ? fits(have[k], kind) : have[k] != null) continue;
    const f = seen.find((x) => typeof x.type !== 'string' && x.memoizedProps && fits(x.memoizedProps[k], kind));
    if (f) out[k] = f.memoizedProps[k]; else if (kind) out[k] = kind === 'list' ? [] : {};
  }
  return out;
};
const placed = [];
for (const d of lacking) {
  const at = placeOf(d.C, d.g.using) || placeOf(d.C, d.g.near), was = { err: d.err, marked: !failing(d) && !hollow(d.box), blank: blank(d.box), props: d.props ?? propsFor(d.c) };
  if (!at) continue;
  const { ref, children, ...given } = at.f.memoizedProps;
  for (const k of d.c.off || []) delete given[k];   // what this case leaves out is not put back by the story either
  // Words this harness put where the story gives a list or a record (headers) are no value of it.
  const own = said(d); for (const k of Object.keys(own)) if (typeof own[k] === 'string' && given[k] && typeof given[k] === 'object') delete own[k];
  d.props = { ...given, ...(children !== undefined ? { children } : {}), ...own };
  d.round = at.f;
  redraw(d, within(at.f, elementFor(d.g, d.C, d.props)), 'data-dse-story', at.story);
  placed.push({ d, was });
}
if (placed.length) await settle();
let undone = 0;
// (A button that held nothing and now holds its icon is what was asked, though its only name is still its tooltip's.)
for (const { d, was } of placed) if (failing(d) || hollow(d.box) || (was.marked && (was.blank ? blank(d.box) : unworded(d.box)))) {
  d.box.removeAttribute('data-dse-story'); d.props = was.props; d.round = null; undone++;
  redraw(d, elementFor(d.g, d.C, was.props), 'data-dse-alone', '');
}
for (const d of drawn) if (d.absent && (failing(d) || !d.box.hasAttribute('data-dse-story'))) { d.props = d.absent.args; d.given = null; d.round = null; redraw(d, createElement(d.absent.draw, d.absent.args), 'data-dse-story', d.g.story.name); undone++; }
if (undone) await settle();
const shapeless = drawn.filter((d) => !d.c.bare && d.err && (d.g.shapes || []).length);
for (const d of shapeless) { const give = shapesFor(d); if (!Object.keys(give).length) continue; d.props = { ...(d.props ?? propsFor(d.c)), ...give }; d.given = null; redraw(d, elementFor(d.g, d.C, d.props), 'data-dse-shapes', Object.keys(give).join(' ')); }
if (shapeless.length) await settle();
// Still nothing: a layer nobody opened is opened, and a prop that takes an icon's component is given a plain mark. The page
// that uses it gives both.
const Mark = () => createElement('svg', { width: 16, height: 16, viewBox: '0 0 16 16', 'aria-hidden': 'true' }, createElement('rect', { width: 16, height: 16, rx: 2, fill: 'currentColor' }));
const iconAlone = (d) => { const p = d.props ?? propsFor(d.c); return !failing(d) && Object.keys(p).some((k) => /icon-?only/i.test(k) && p[k] === true) && !d.box.querySelector('svg, img, [class*=icon] i'); };
const lastly = drawn.filter((d) => !d.c.bare && (failing(d) || iconAlone(d)));
for (const d of lastly) {
  const have = d.props ?? propsFor(d.c), give = {};
  if (d.err || iconAlone(d)) { for (const k of d.g.takes || []) if (have[k] == null && /icon$/i.test(k)) give[k] = Mark; }
  else { const k = (d.g.takes || []).find((x) => /^(is)?open$/i.test(x)) || 'open'; if (have[k] !== true) give[k] = true; }
  if (!Object.keys(give).length) continue;
  d.props = { ...have, ...give }; d.given = null; redraw(d, elementFor(d.g, d.C, d.props), 'data-dse-given', Object.keys(give).join(' '));
}
if (lastly.length) await settle();
// A button drawn with no words, by a component that takes them inside it, is given some, as the page using it would:
// what is checked is that it can carry a name. One that is still silent keeps its finding.
const wordless = drawn.filter((d) => d.g.words && !d.c.bare && !failing(d) && propsFor(d.c).children == null && nameless(d.box));
for (const d of wordless) { d.props = { ...(d.props ?? propsFor(d.c)), children: d.g.words }; d.given = null; redraw(d, elementFor(d.g, d.C, d.props), 'data-dse-words', d.g.words); }
if (wordless.length) await settle();
// One its story opens by its own hand, whatever it is asked: closed, it is the component itself given that.
let closed = 0;
for (const d of drawn) if (d.c.closes) {
  const first = drawn.find((x) => x.g === d.g && !x.c.bare && !x.c.slots), got = first && !failing(first) && first.given; if (!got || got[d.c.closes] !== true) continue;
  d.props = { ...got, [d.c.closes]: false }; d.given = null; d.box.removeAttribute('data-dse-story');
  const el = elementFor(d.g, d.C, d.props); redraw(d, first.round ? within(first.round, el) : el, 'data-dse-closed', ''); closed++;
}
if (closed) await settle();
// An option set on a component it holds (the size of a date picker, on the field inside it): the same drawing, with that one
// given it wherever it stands in what this one holds. Figma's words its story leaves out go there too, as the component's
// Code Connect file writes them. → { props, met: { tag: what the first of them stands at } }
const PART = {${[...new Set(groups.flatMap((g) => Object.values(g.inner?.files ?? {}).map((x) => x.file)))].map((f) => `${lit(f)}: () => import(${lit(f)})`).join(', ')}}, PARTS = {};
for (const g of GROUPS) for (const [t, x] of Object.entries((g.inner || {}).files || {})) if (!(t in PARTS)) { try { PARTS[t] = (await PART[x.file]())[x.name]; } catch { PARTS[t] = null; } }
const innerIn = (given, tags, words, set) => {
  const met = {};
  const go = (v) => {
    if (Array.isArray(v)) { const out = v.map(go); return out.some((x, i) => x !== v[i]) ? out : v; }
    if (!v || typeof v !== 'object' || !v.$$typeof || !v.props) return v;
    const name = typeof v.type === 'string' ? null : tags.find((t) => PARTS[t] && PARTS[t] === v.type) || nameOf(v.type), kids = go(v.props.children), more = {};
    if (tags.includes(name)) {
      for (const [k, x] of Object.entries((words || {})[name] || {})) if (v.props[k] == null) more[k] = x;
      for (const [k, x] of Object.entries((set || {})[name] || {})) if ((v.props[k] ?? null) !== x) more[k] = x === null ? undefined : x;
      met[name] ??= { ...v.props, ...more };
    }
    if (kids === v.props.children) return Object.keys(more).length ? cloneElement(v, more) : v;
    return Array.isArray(kids) ? cloneElement(v, more, ...kids) : cloneElement(v, more, kids);
  };
  let out = given; for (const [k, v] of Object.entries(given)) { const to = go(v); if (to !== v) out = { ...out, [k]: to }; }
  return { props: out, met };
};
const innerSet = [];
for (const d of drawn) if (d.g.inner && !d.c.bare && !d.c.slots && !d.c.holes && !failing(d)) {
  const got = d.given || d.props || propsFor(d.c), { props, met } = innerIn(got, Object.keys(d.g.inner.reads), d.g.inner.words, d.c.inner);
  // Nowhere in this drawing: the option would draw nothing of its own, so it is no drawing of it.
  if (d.c.inner && Object.keys(d.c.inner).some((t) => !met[t])) { d.gone = true; try { d.root?.unmount(); } catch { /* gone */ } d.box.remove(); continue; }
  d.inner = Object.fromEntries(Object.entries(met).map(([t, p]) => [t, dseInner(d.g.inner.reads[t], p)]));
  if (props === got) continue;
  const was = { props: d.props, given: d.given, inner: d.inner };
  const put = (p) => { const el = elementFor(d.g, d.C, p), at = d.round ? within(d.round, el) : d.P && d.box.hasAttribute('data-dse-inside') ? createElement(d.P, null, el) : el; redraw(d, DseAppWrap ? createElement(DseAppWrap, null, at) : at, 'data-dse-inner', Object.keys(met).join(' ')); };
  d.props = props; d.given = null; put(props); innerSet.push({ d, was, got, put });
}
if (innerSet.length) await settle();
// One that draws no more so is drawn as it was, and is no drawing of that option.
let undoneInner = 0;
for (const { d, was, got, put } of innerSet) if (failing(d)) {
  if (d.c.inner) { d.gone = true; d.box.remove(); continue; }
  Object.assign(d, was); d.inner = Object.fromEntries(Object.entries(innerIn(got, Object.keys(d.g.inner.reads)).met).map(([t, p]) => [t, dseInner(d.g.inner.reads[t], p)])); put(got); undoneInner++;
}
if (undoneInner) await settle();
// A code that leaves something for the product to give (what goes inside it, an icon) is drawn with what the example gave
// there, and nothing else of it. One the example gives nothing for is not drawn.
// While the stories still stand: what a part reads round it (a menu's own place) goes with them.
const undrawn = (d, why) => { try { d.root?.unmount(); } catch { /* gone */ } d.box.replaceChildren(); d.err = new Error(why); };
let holes = 0;
for (const d of drawn) if (d.c.holes) {
  const opens = drawn.find((x) => x.g === d.g && x.c.opens), same = drawn.find((x) => x.g === d.g && d.c.like && x.c.label === d.c.like && !failing(x)), told = (x) => !!(x && (x.given || x.round));
  // Under the same choices, when a story gave it what it holds there too: one that drew by itself was given nothing.
  const first = same && (told(same) || !told(opens)) ? same : opens, got = first && !failing(first) ? first.given || first.props || propsFor(first.c) : {}, none = d.c.holes.filter((n) => got[n] == null);
  if (none.length) { undrawn(d, 'its example gives no ' + none.join(', ')); continue; }
  d.props = { ...propsFor(d.c), ...Object.fromEntries(d.c.holes.map((n) => [n, got[n]])) }; d.given = null;
  // The component it holds, written by the code with a prop of its own: that one, among what the example holds.
  if (d.c.inner) { const { props, met } = innerIn(d.props, Object.keys(d.c.inner), null, d.c.inner), no = Object.keys(d.c.inner).filter((t) => !met[t]); if (no.length) { undrawn(d, 'its example holds no ' + no.join(', ')); continue; } d.props = props; }
  d.first = first;
  // Where the example stood: inside the contexts its story had, or inside its parent.
  const el = elementFor(d.g, d.C, d.props); redraw(d, first.round ? within(first.round, el) : first.P && first.box.hasAttribute('data-dse-inside') ? createElement(first.P, null, el) : el, 'data-dse-filled', d.c.holes.join(' ')); holes++;
}
if (holes) await settle();
// A story's own knob its parts carry to the page is the story's slip here as well.
for (const d of drawn) if (d.first && d.first.told && !d.err) unknobbed(d, d.first.told, d.props);
for (const s of Object.values(SHOWN)) { try { s?.root.unmount(); } catch { /* gone */ } }
aside.remove();
// The places its content goes, marked on the component as it opens: with what its story or its parent gave it too, so what
// a person puts there lands where the component itself puts it, and one that then ignores it offers no place.
let marks = 0;
for (const d of drawn) if (d.c.slots && !d.c.bare) {
  const first = drawn.find((x) => x.g === d.g && !x.c.slots && !x.c.bare), got = first && !failing(first) && (first.given || first.props);
  if (!got) continue;
  const own = propsFor(d.c); d.props = { ...got, ...Object.fromEntries(Object.keys(d.c.slots).map((n) => (n === 'default' ? 'children' : n)).map((n) => [n, own[n]])) };
  const el = elementFor(d.g, d.C, d.props); redraw(d, first.round ? within(first.round, el) : el, 'data-dse-marked', ''); marks++;
}
if (marks) await settle();
// A place marked in a prop the component writes on its element as words (a name given twice) is no place: it says there what
// it says as it opens.
for (const d of drawn) if (d.c.slots && !d.c.bare) {
  const first = drawn.find((x) => x.g === d.g && !x.c.slots && !x.c.bare), top = first && first.box.firstElementChild;
  for (const e of d.box.querySelectorAll('*')) for (const { name, value } of [...e.attributes]) if (/\\[object Object\\]/.test(value)) { const was = top && e === d.box.firstElementChild ? top.getAttribute(name) : null; if (was == null) e.removeAttribute(name); else e.setAttribute(name, was); }
}
for (const d of drawn) {
  if (d.gone) continue;
  dseKeep(d.g.name, d.c.label, d.given ?? d.props ?? d.c.give ?? d.c.props, null, d.inner);
  const at = { name: d.g.name + ' (' + d.c.label + ')', component: d.g.name, case: d.c.label, of: d.g.cases.length };
  const tried = [d.g.example ? "with its stories' props" : null, d.g.parent ? 'inside ' + d.g.parent.name : null].filter(Boolean).join(' or ');
  const unmark = () => { d.box.removeAttribute('data-dse-inside'); d.box.removeAttribute('data-dse-example'); };
  if (d.err) { unmark(); failed.push({ ...at, why: why1(d.err) }); }
  else if (d.c.closes && empty(d.box)) failed.push({ ...at, nothing: true, closed: true, why: 'closed, it is not on the page' });
  else if (empty(d.box)) { unmark(); failed.push({ ...at, nothing: true, why: tried ? 'drew nothing, on its own or ' + tried : 'drew nothing with the props it was given (a closed overlay, or content it needs and was not given)' }); }
}
await dseQuiet();
window.__dseHarnessFailed = failed;
// A dialog drawn last holds the page's focus, and what opens on focus (its close button's tip) with it: drawn at rest, as the rest are.
if (document.activeElement && document.activeElement !== document.body) { document.activeElement.blur(); await settle(); }
// From here on the page is a product's: a layer a check opens goes to the body, as it would there.
document.body.appendChild = bodyAppend; document.body.insertBefore = bodyInsert;
window.__dseHarnessReady = true;
`;
}

export const PAGE = (surface = '#fff', ink = '#111', { head = '', script = '<script type="module" src="/__dse-react-entry.js"></script>' } = {}) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Components</title>
<style data-dse-page>body{margin:0;background:${surface};color:${ink};font:14px system-ui,sans-serif}main{padding:16px;display:flex;flex-direction:column;gap:16px}section{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start}</style>${head}
</head><body><main id="dse-harness"></main>${script}</body></html>`;

// The example props a component's own stories give it, read from the story file's text and never run: the meta's
// args (export default { args }, or the factory form Storybook now recommends, const meta = preview.meta({ args }))
// under the first story's own (export const Default = { args }, Default.args = …, or export const Default =
// meta.story({ args })).
// Only what is written as a literal is taken: a value that is code (an icon element, a handler) is left out. The story
// file sits beside the component, named for it (Button.stories.tsx), as Storybook lays a system out. → { args, story } | null
export function storyArgs(file, name) {
  const dir = dirname(file), stem = basename(file).replace(/\.[jt]sx?$/, '');
  const f = [stem, name].flatMap((n) => ['tsx', 'jsx', 'ts', 'js', 'mdx'].map((e) => join(dir, `${n}.stories.${e}`))).find((x) => existsSync(x));
  if (!f) return null;
  let text; try { text = readFileSync(f, 'utf8'); } catch { return null; }
  const meta = /(?:export\s+default|[\w$]+\s*\.\s*meta\s*\()\s*(\{[\s\S]*?)(?=\n(?:export|const|function)\b|$)/.exec(text)?.[1] ?? '';
  const metaArgs = meta ? objectAfter(meta, /^args$/) ?? {} : {};
  // The first story, written as an object (CSF 3: export const Default = { args }), through the factory the meta hands
  // back (export const Default = meta.story({ args }), or Default.extend({ args })), or given its args after (CSF 2:
  // Default.args = { … }), whichever comes first in the file.
  const obj = /export\s+const\s+([A-Z][\w$]*)\s*(?::\s*[\w.<>[\]\s]+)?=\s*(?:[\w$]+\s*\.\s*(?:story|extend)\s*\(\s*)?(\{[\s\S]*?)(?=\nexport\b|$)/.exec(text);
  const assigned = /\b([A-Z][\w$]*)\.args\s*=\s*(\{[\s\S]*)/.exec(text);
  const useObj = obj && (!assigned || obj.index < assigned.index) && objectAfter(obj[2], /^args$/);
  const first = useObj ? obj : assigned;
  const own = useObj ? objectAfter(obj[2], /^args$/) : assigned ? objectAfter(`args = ${assigned[2]}`, /^args$/) ?? {} : {};
  const args = { ...metaArgs, ...own };
  delete args.args;
  return Object.keys(args).length ? { args, story: first?.[1] ?? 'stories' } : null;
}

// The component a part belongs to, by the way React systems name their compound parts: an option of an autocomplete
// is AutocompleteOption, an item of an action list ActionListItem. The longest other name the part's own begins
// with, at a word's start. → name | null
export function partOf(name, names = []) {
  const n = String(name);
  return names.filter((p) => p !== n && p.length < n.length && n.toLowerCase().startsWith(p.toLowerCase()) && /[A-Z0-9_.]/.test(n.charAt(p.length)))
    .sort((a, b) => b.length - a.length)[0] ?? null;
}

// The harness for a project: its React components with their variants, drawn by its own React and served.
// → { url, close, groups (each with from: 'figma' | 'props'), missing, build: the build's label } or { url: null, why }.
/** @returns {Promise<any>} @param {string} ROOT @param {any} cfg @param {string[]} [names] @param {{ propsSnap?: object, locate?: (name: string) => string | null, max?: number, surface?: string, ink?: string, cases?: object, playground?: object | null, onlyCases?: boolean, among?: string[] }} [opts] */
export async function startReactHarness(ROOT, cfg, names = [], { propsSnap = {}, locate, max = cfg.a11y?.maxVariants ?? 16, surface = '#fff', ink = '#111', cases: extra = {}, playground = null, onlyCases = false, among = names } = {}) {
  const pb = await reactBuild(ROOT);
  if (pb.why) return { url: null, why: pb.why };
  const { harnessCases, variantsFromCode, playgroundCases, optionCases, offCases, numberCases, withPictures, PAGE_CASES, asCode, leftOut, namingProp, innerOptions, innerCases } = await import('./component-harness.mjs');
  const connect = (await import('./code-connect-map.mjs')).codeConnectOf(ROOT, propsSnap);
  const { textComponentApi, ownPartOf } = await import('./component-source.mjs');
  const groups = [], missing = [];
  if (playground) max = Math.max(max, PAGE_CASES);
  for (const name of names) {
    const file = locate?.(name);
    if (!file) { missing.push(`${name} (no component file found)`); continue; }
    if (!reactFile(file, (() => { try { return readFileSync(file, 'utf8'); } catch { return ''; } })())) continue;
    const label = name.charAt(0).toUpperCase() + name.slice(1);
    let text = ''; try { text = readFileSync(file, 'utf8'); } catch { /* unreadable: the default case only */ }
    const fromFigma = Object.keys(propsSnap[name]?.properties ?? {}).length > 0;
    text = ownPartOf(text, connect(name)?.tag ?? name);
    const api = textComponentApi(file, text);
    connect.fit?.(name, api, text);
    const cases = fromFigma ? harnessCases(propsSnap[name], max) : variantsFromCode(api, text, max);
    // Its options its Code Connect file writes on a component it holds: drawn on that one.
    const inner = fromFigma && (playground || onlyCases) ? innerOptions(propsSnap[name], connect(name)?.parts, connect(name)?.props, api, cases[0]?.props) : null;
    if (inner && !onlyCases) cases.splice(0, cases.length, ...innerCases(cases, inner, max));
    // Cases asked for beside the component's own (example-draw.mjs: a guideline page's examples), in its code's prop names.
    // Only what was asked for (playground-drawn.mjs: the code a page shows), after the component as it opens when a code
    // leaves something for the product to give (holes): what its example gave there is put in its place.
    const holed = onlyCases && (extra[name] ?? []).some((c) => c.holes?.length);
    if (onlyCases) cases.length = holed ? 1 : 0;
    if (holed) cases[0] = { ...cases[0], label: 'the example', aside: true, opens: true };
    // Its example under each choice a code makes too: what a range holds is not what a single date does.
    if (holed) for (const c of extra[name].filter((x) => x.holes?.length && Object.keys(x.props ?? {}).length)) {
      const over = JSON.stringify(c.props), was = cases.find((x) => x.over && JSON.stringify(x.over) === over);
      if (!was) cases.push({ ...cases[0], opens: false, label: `the example ${cases.length}`, props: { ...cases[0].props }, over: c.props });
      c.like = (was ?? cases.at(-1)).label;
    }
    cases.push(...(extra[name] ?? []));
    const asked = playground ? playgroundCases(cases, api, playground) : null;
    if (asked) cases.push(...asked.cases);
    if (fromFigma) for (const c of cases) if (!c.bare) c.give = { ...connect.given(name, api), ...asCode(c.props, api, connect(name)?.props, { children: true }) };
    for (const c of cases) if (c.over) { if (c.give) c.give = { ...c.give, ...c.over }; else c.props = { ...c.props, ...c.over }; }
    if (fromFigma && playground) cases.push(...optionCases(cases, api, connect(name)?.props, undefined, { told: pb.kind === 'vite' ? storyWrites(file, label) : undefined }));
    if (!fromFigma && playground && !onlyCases && cases[0]) cases.push(...offCases(cases, api, pb.kind === 'vite' ? storyWrites(file, label) : undefined));
    // What a story opens by its own hand (a dialog, from a state it keeps) is drawn closed too, by the component itself.
    if (!fromFigma && playground && !onlyCases && cases[0] && pb.kind === 'vite') for (const k of ['open', 'isOpen']) if (api.props?.[k]?.type === 'boolean' && cases[0].props[k] !== true && !cases.some((c) => c.label === `${k}=false`)) cases.push({ label: `${k}=false`, props: { ...cases[0].props, [k]: false }, closes: k });
    if (!fromFigma && playground && !onlyCases && cases[0]) cases.push(...numberCases(cases[0], api).slice(0, Math.max(0, PAGE_CASES - cases.length)));
    if (fromFigma) for (const c of cases) if (!c.bare) c.off = leftOut(c.props, api, connect(name)?.props, c.give);
    if (!playground && !onlyCases) cases.splice(0, cases.length, ...withPictures(cases, api, text));   // for a check to look at
    // An id wherever the code takes one (its label and its input are joined by it), which Figma never says.
    const stem = basename(file).replace(/\.[jt]sx?$/, ''), own = stem === 'index' ? basename(dirname(file)) : stem;
    if (api.props?.id || (/\{\s*\.\.\.\w+\s*\}/.test(text) && storyGivesId(file, own))) for (const c of cases) if (!c.bare) { const p = c.give ?? c.props; p.id ??= label.replace(/[^\w-]+/g, '-'); }
    // What the code cannot do without and Figma never says (a slider's lowest and highest value): as its own stories give
    // it, else a field's label by its name. Without it the page draws "undefined", or a field no one can name.
    const example = storyArgs(file, label);
    // Made up here, only so it draws: a story that shows the part with its own says better (the page's said()).
    const make = (c, k, v) => { (c.give ?? c.props)[k] = v; (c.made ??= []).push(k); };
    for (const [k, d] of Object.entries(api.props ?? {})) if (d.required) for (const c of cases) if (!c.bare) {
      const p = c.give ?? c.props;
      if (p[k] == null && example?.args?.[k] != null) p[k] = example.args[k];
      else if (p[k] == null && namingProp(k, d)) make(c, k, 'Label');
      else if (p[k] == null && d.type === 'number') make(c, k, /^max/i.test(k) ? 100 : 0);
    }
    // Its own words, where the code takes them and neither Figma nor any case says a thing of them.
    const said = cases.filter((c) => !c.bare).map((c) => c.give ?? c.props);
    for (const k of Object.keys(api.props ?? {}).filter((n) => /^(?:label|label(?:text)|text)$/i.test(n))) if (!api.props[k].options?.length && api.props[k].type !== 'boolean' && api.props[k].default == null && said.every((p) => !(k in p) || p[k] === undefined) && !said.some((p) => 'children' in p)) for (const c of cases) if (!c.bare) make(c, k, 'Label');
    // Drawn to be checked, never to be shown: each name the code takes is given, and each case its own id, as pages do.
    // One id in every case pointed every label at the first of them (the Playground compares cases, so it keeps one id).
    const checked = !playground && !onlyCases;
    if (checked) cases.forEach((c, i) => {
      if (c.bare) return;
      const p = c.give ?? c.props;
      for (const [k, d] of Object.entries(api.props ?? {})) if (namingProp(k, d) && (p[k] == null || (p[k] === '' && !c.label.startsWith(`${k}=`)))) make(c, k, label);
      if (typeof p.id === 'string') p.id = `${name}-${i + 1}`.replace(/[^\w-]+/g, '-');
    });
    const closes = (api.events ?? []).filter((e) => /^on(?:Request)?(?:Close|Dismiss|Hide|Cancel|OpenChange|VisibleChange)$/.test(e));
    const parent = partOf(name, among);
    const parentFile = parent ? locate?.(parent) : null;
    const story = pb.kind === 'vite' && (!onlyCases || holed) ? storyOf(file, label) : null;
    // The stories that show it inside something else, and the props its code cannot do without (the page draws it with them
    // only when it draws nothing by itself).
    const spec = (s) => ({ file: '/' + relative(ROOT, s.file).split(sep).join('/'), story: s.story });
    const { using, near } = pb.kind === 'vite' && (!onlyCases || holed) ? storiesUsing(file, new RegExp(`\\b${own.replace(/\W/g, '')}\\b`).test(text) ? [own] : [connect(name)?.tag, label].filter(Boolean)) : { using: [], near: [] };
    const shapes = missingShapes(text, api);
    const lists = Object.entries(api.props ?? {}).filter(([k, d]) => d.required && (d.type === 'array' || new RegExp(`\\b${k}\\s*:\\s*(?:readonly\\s+)?(?:[\\w$.<>]+\\[\\]|(?:Readonly)?Array<)`).test(text))).map(([k]) => k);
    groups.push({ name, ...(inner ? { inner: { words: inner.words, reads: inner.reads, files: Object.fromEntries(Object.keys(inner.reads).map((t) => [t, partFile(ROOT, [story, ...using, ...near].filter(Boolean).map((s) => s.file), t)]).filter(([, x]) => x)) } } : {}), file: '/' + relative(ROOT, file).split(sep).join('/'), exportName: connect(name)?.tag ?? label, cases, ...(!onlyCases && api.slots?.default ? { words: checked ? name : label.replace(/([a-z])([A-Z])/g, '$1 $2') } : {}), ...(api.props ? { takes: Object.keys(api.props) } : {}), ...(lists.length ? { lists } : {}), ...(api.slots?.default || api.props?.children ? { holds: true } : {}), ...(checked && closes.length ? { closes } : {}), ...(asked ? { pairsOf: asked.pairsOf } : {}), from: fromFigma ? 'figma' : 'props', ...(story ? { story: { file: '/' + relative(ROOT, story.file).split(sep).join('/'), name: story.story } } : {}), ...(using.length ? { using: using.map(spec) } : {}), ...(near.length ? { near: near.map(spec) } : {}), ...(shapes.length ? { shapes } : {}), ...(example ? { example: example.args, exampleStory: example.story } : {}),
      ...(parentFile && /\.(jsx|tsx|js)$/.test(parentFile) ? { parent: { name: parent, file: '/' + relative(ROOT, parentFile).split(sep).join('/'), exportName: parent.charAt(0).toUpperCase() + parent.slice(1) } } : {}) });
  }
  if (!groups.length) return { url: null, none: true, why: 'no React component file (.jsx or .tsx) for the design system\'s components' };
  // The lists and objects the project's own pages pass each component, given to every case that sets none of them, so a
  // component that needs data to draw draws with the data its own pages show (react-app-context.mjs).
  const ctx = await import('./react-app-context.mjs');
  const samples = ctx.reactPageSamples(ROOT);
  for (const g of groups) {
    const s = samples[join(ROOT, g.file)];
    if (!s) continue;
    g.samples = Object.keys(s);
    for (const c of g.cases) if (!c.bare) { c.props = { ...s, ...c.props }; if (c.give) c.give = { ...Object.fromEntries(Object.entries(s).filter(([k]) => !c.off?.includes(k))), ...c.give }; }
  }

  const OUT = cfg.out ?? '.design-system-engine-out';
  const dir = join(ROOT, OUT, 'react-harness');
  mkdirSync(dir, { recursive: true });
  const entry = join(dir, 'entry.js');
  // Built by the project's webpack, the token CSS is the page's own stylesheet (as Vue's webpack build has it), so
  // what the build adds can be told from it.
  if (pb.kind === 'webpack') {
    const plainTheme = new Set([cfg.paths?.themeCSS].flat().filter((f) => f && /\.css$/i.test(f) && !/^https?:/.test(f)).map((f) => '/' + String(f).replace(/^\.?\//, '')));
    const styles = globalStyles(ROOT, cfg).filter((s) => !plainTheme.has(s)).map((s) => (s.startsWith('/') ? join(ROOT, s) : s));
    // Each file by its full path, which webpack resolves as any import (the Vite page serves them from the root).
    const app = ctx.appProviders(ROOT);
    writeFileSync(entry, harnessModule(groups.map((g) => ({ ...g, file: join(ROOT, g.file), ...(g.parent ? { parent: { ...g.parent, file: join(ROOT, g.parent.file) } } : {}) })), styles, { wrap: app.wrap(dir) }));
    const w = await serveWebpackBuild(ROOT, { webpack: pb.webpack, config: pb.config, dir, entry, label: pb.label, plainTheme, ...(pb.keep ? { keep: pb.keep } : {}), ...(pb.env ? { env: pb.env } : {}),
      page: ({ head, script }) => PAGE(surface, ink, { head: (pb.head ?? '') + head, script }), pageName: '/__dse-react-harness.html' });
    return w.why ? { url: null, why: w.why } : { ...w, groups, missing, build: pb.label, providers: app.providers, providersLeft: app.left };
  }
  // Vite serves the project from its root, so the providers' files are written from there too.
  const app = ctx.appProviders(ROOT, { spec: (abs) => '/' + relative(ROOT, abs).split(sep).join('/') });
  const wrapFile = app.wrap(dir);
  writeFileSync(entry, harnessModule(groups, globalStyles(ROOT, cfg), { wrap: wrapFile && '/' + relative(ROOT, wrapFile).split(sep).join('/') }));

  const told = buildSaid(ROOT);
  let vite;
  try {
    vite = await pb.vite.createServer({
      root: ROOT, configFile: pb.config ? join(ROOT, pb.config) : false, plugins: [productPlugin(ROOT, cfg.out), storyPlugin([...new Set(groups.flatMap((g) => [g.story, ...(g.using ?? []), ...(g.near ?? [])]).filter(Boolean).map((s) => join(ROOT, s.file)))], pb.vite, { js: !pb.config }), ...pb.plugins],
      logLevel: 'silent', customLogger: told.logger, clearScreen: false, appType: 'custom',
      cacheDir: join(ROOT, OUT, 'vite-cache-react'),
      server: { middlewareMode: true, hmr: false, watch: null, fs: { strict: false } },
      // React and react-dom are bundled before the page loads, so every component shares one React: two copies is
      // the oldest way to make hooks throw, and it would read as the components being broken. Every package the
      // project's own code imports is bundled with them: a CommonJS one (react-is, found on a real system) has no
      // named exports until it is converted, and a component that imports one cannot be drawn at all.
      // Vite finds the rest itself: a CommonJS package a *dependency* imports (react-is, on a real system) is in no
      // project's own source, so a list built by reading src/ can never hold it, and without converting it the
      // component that needs it does not draw at all.
      // A package found only while a story loads has every package built again, and refuses the story: read beforehand.
      optimizeDeps: { include: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', ...runtimeDeps(ROOT)], entries: scanned(groups.flatMap((g) => [g.file, ...[g.story, ...(g.using ?? []), ...(g.near ?? [])].filter(Boolean).map((x) => x.file)])) },
      // A build-time flag React libraries are written against and every bundler replaces. The project's own config
      // defines it where it has one; without that, a component that mentions it throws before it draws - found on a
      // real system whose components all say __DEV__. It is given the value a built library ships with, never a
      // guess at what the project wants: what is checked is the component as it is published.
      define: { __DEV__: 'false', 'process.env.NODE_ENV': '"production"' },
    });
  } catch (e) { return { url: null, why: `the project's Vite did not start (${String(e?.message ?? e).split('\n')[0]})` }; }

  const entryUrl = '/' + relative(ROOT, entry).split(sep).join('/');
  const page = PAGE(surface, ink);
  const http = createServer(async (req, res) => {
    const path = req.url.split('?')[0];
    if (path === '/__dse-react-harness.html') {
      // What went wrong is said to whoever started the run, never written into the page: an exception's text in a
      // response is read as HTML by the browser, and its stack says more about this computer than a page should.
      try { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(await vite.transformIndexHtml(req.url, page)); }
      catch (e) {
        console.error(`the harness page could not be built: ${String(e?.message ?? e).split('\n')[0]}`);
        res.writeHead(500, { 'content-type': 'text/plain' });
        return res.end('the harness page could not be built');
      }
    }
    // Why a component's file did not load, in the engine's own words, for the page to say beside its name.
    if (path === '/__dse-unloaded.json') {
      const file = new URL(req.url, 'http://localhost').searchParams.get('file');
      const why = groups.some((g) => g.file === file) ? await unloadedWhy(vite, file) : null;
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ why }));
    }
    if (path === '/__dse-react-entry.js') { req.url = entryUrl; }
    vite.middlewares(req, res, () => { res.writeHead(404); res.end(); });
  });
  await new Promise((r) => http.listen(0, '127.0.0.1', r));
  const close = () => { try { http.close(); } catch { /* closed */ } return vite.close().catch(() => {}); };
  return { url: `http://127.0.0.1:${http.address().port}/__dse-react-harness.html`, close, explain: (failed) => told.explain(vite, failed), unserved: told.all, groups, missing, build: pb.label, providers: app.providers, providersLeft: app.left };
}

// What stops a file from loading: the first of the files it imports, itself first, that the project's Vite cannot serve.
// → 'the package "x" that src/Tile.jsx imports is not installed', and so on, or null when each of them is served.
export async function unloadedWhy(vite, file, { max = 400 } = {}) {
  const seen = new Set(), queue = [file];
  while (queue.length && seen.size < max) {
    const url = queue.shift(); if (seen.has(url)) continue; seen.add(url);
    const at = url.split('?')[0].replace(/^\//, '');
    let r;
    try { r = await vite.transformRequest(url); } catch (e) {
      const spec = /Failed to resolve import "([^"]+)"/.exec(String(e?.message ?? e))?.[1];
      if (spec) return /^[./]/.test(spec) ? `the file "${spec}" that ${at} imports is not there` : `the package "${/^(@[^/]+\/)?[^/]+/.exec(spec)[0]}" that ${at} imports is not installed`;
      return `the project's build could not read ${at}`;
    }
    if (!r) return `${at} is not there`;
    for (const m of r.code.matchAll(/(?:\bfrom|\bimport)\s*["'](\/[^"']+)["']/g)) if (!/node_modules|vite-cache|\/@/.test(m[1])) queue.push(m[1]);
  }
  return null;
}

// Each component drawn with the project's own React, read back as markup and CSS for a page that shows it without
// running it: the control center and its Playground, which draw every variant as React drew it, as renderedVue
// (vue-harness.mjs) does for Vue. The stand-in's markup, read from the JSX, is what stays where this cannot run.
// → { markup: { name: html }, cases: { name: [{ label, markup, props }] }, css, failed, why? }
export const renderedReact = (ROOT, cfg, names, opts = {}) => renderedInGroups(names, (some) => onePage(ROOT, cfg, some, { among: names, ...opts }));   // a part finds its whole among all of them
async function onePage(ROOT, cfg, names, { propsSnap = {}, locate, chromePath = null, max = 1, playground = null, cases: extra = {}, onlyCases = false, among = names } = {}) {
  const none = (why, more = {}) => ({ markup: {}, cases: {}, css: '', failed: [], why, ...more });
  if (typeof WebSocket === 'undefined') return none('Node 22 or later is needed to drive Chrome');
  const { findChrome, launchChrome, connectCDP, openPage, LAPTOP, waitForDrawn, evaluateLarge } = await import('./cdp.mjs');
  const { drawnWithStories } = await import('./component-harness.mjs');
  const chrome = chromePath ?? findChrome({ playwright: true });
  if (!chrome) return none('Chrome not found (set CHROME_PATH)');
  const h = await startReactHarness(ROOT, cfg, names, { propsSnap, locate, max, playground, cases: extra, onlyCases, among });
  if (!h.url) return none(h.why, h.none ? { none: true } : {});
  const theme = [cfg.paths?.themeCSS].flat().filter(Boolean).map((f) => String(f).replace(/^\.?\//, ''));
  // A theme that is Tailwind's entry is compiled by the build: that compiled sheet comes back too (tw), since the page
  // carries the file as written, which draws none of its utilities (tailwind-page.mjs).
  const twTheme = theme.filter((f) => { try { return isTailwindEntry(readFileSync(join(ROOT, f), 'utf8')); } catch { return false; } });
  let browser = null, cdp = null;
  try {
    browser = await launchChrome(chrome, { tmpPrefix: 'dse-react-' });
    cdp = await connectCDP(browser.wsUrl);
    const thrown = [];
    cdp.on('Runtime.exceptionThrown', (p) => thrown.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text ?? ''));
    const { sessionId } = await openPage(cdp.send, h.url, { before: POPOVERS_TOGETHER, size: LAPTOP });
    const drawn = await drawnWithStories(cdp.send, sessionId, waitForDrawn);
    if (!drawn.ok) {
      const first = thrown.map((t) => String(t).split('\n')[0]).filter(Boolean)[0];
      return none(`the page of its components did not finish within a minute${first ? ` (it threw: ${first.slice(0, 200)})` : ''}`, { late: true });
    }
    // Each case's box as React left it, and the stylesheets the components brought (Vite names the file each came from):
    // never the harness's own, nor the theme the page already carries.
    const expr = `(() => {
      const THEME = ${JSON.stringify(theme)}, VITE = ${JSON.stringify(h.build === 'Vite')};
      ${OPEN_POPOVERS}
      openShown([document]);
      ${PLACED_HERE}
      placedHere([document]);
      ${NOTHING_SAID}
      nothingSaid([document]);
      const whole = ${DRAWN_WHOLE};
      const html = (b) => openWritten(whole(b));
      for (const i of document.querySelectorAll('input')) { if (i.indeterminate) i.setAttribute('data-dse-indeterminate', ''); }
      const cases = Object.fromEntries([...document.querySelectorAll('[data-dse-component]')].map((s) => [s.getAttribute('data-dse-component'), [...s.querySelectorAll('[data-dse-case]')].map((b) => ({ label: b.getAttribute('data-dse-case'), markup: html(b) })).filter((c) => c.markup)]));
      // Vite's stylesheets carry the file they come from; webpack's are every one the page did not bring itself (its
      // own style and the token CSS it links), as Vue's webpack build is read.
      const own = (s) => {
        if (s.hasAttribute('data-dse-page') || s.hasAttribute('data-dse-theme')) return false;
        if (!VITE) return true;
        const id = s.getAttribute('data-vite-dev-id'); return !!id && !/\\/react-harness\\//.test(id) && !THEME.some((t) => id.endsWith('/' + t));
      };
      const css = [...document.querySelectorAll('style, link[rel="stylesheet"]')].filter(own).map((s) => (s.tagName === 'STYLE' ? s.textContent : [...((s.sheet && s.sheet.cssRules) || [])].map((r) => r.cssText).join('\\n')));
      const TW = ${JSON.stringify(twTheme)};
      const tw = [...document.querySelectorAll('style')].filter((s) => { const id = s.getAttribute('data-vite-dev-id'); return !!id && TW.some((t) => id.endsWith('/' + t)); }).map((s) => s.textContent).join('\\n');
      return JSON.stringify({ cases, styles: css.map((x) => openStyles(x)), tw, failed: window.__dseHarnessFailed || [], given: window.__dseGiven || {} });
    })()`;
    const r = JSON.parse((await evaluateLarge(cdp.send, sessionId, expr)) ?? '{}');
    const props = Object.fromEntries(h.groups.map((g) => [g.name, Object.fromEntries(g.cases.map((c) => [c.label, c.props]))]));
    const every = Object.fromEntries(Object.entries(r.cases ?? {}).filter(([, l]) => l.length).map(([n, l]) => [n, l.map((c) => ({ ...c, props: props[n]?.[c.label] ?? {} }))]));
    const styles = [...(r.styles ?? []), r.tw ? tailwindForPage(r.tw) : ''].filter(Boolean).map((x) => x.replace(/\/\*# sourceMappingURL=[^*]*\*\/\s*/g, ''));
    const { asideOut } = await import('./component-harness.mjs');
    const { cases, aside, failed, notAside } = asideOut({ cases: every, failed: (await h.explain?.(r.failed ?? [])) ?? r.failed ?? [] }, h.groups);
    // The first case is the default: what the component draws with nothing set.
    const markup = Object.fromEntries(Object.entries(cases).filter(([n, l]) => l[0].label === h.groups.find((g) => g.name === n)?.cases[0]?.label).map(([n, l]) => [n, l[0].markup]));
    return { markup, cases, aside, notAside, storiesUnread: drawn.unread, given: r.given ?? {}, pairsOf: Object.fromEntries(h.groups.map((g) => [g.name, g.pairsOf ?? 0])), styles, css: styles.join('\n'), failed, build: h.build };
  // A harness that started and then broke (the browser connection lost, a page that stopped) is not a project with
  // nothing to draw it with: said as broke, so the build fails instead of drawing every component from its template.
  } catch (e) { return { ...none(String(e?.message ?? e).split('\n')[0]), broke: true }; }
  finally { try { cdp?.close(); } catch { /* closed */ } try { browser?.kill(); } catch { /* gone */ } await h.close(); }
}
