// lit-harness.mjs - the design system's own Lit components, drawn with the project's own Lit in a real browser.
//
// A Lit component is a custom element: a class the browser draws once its tag is defined. The project's own Vite
// builds each component file (its TypeScript, its decorators, its imports) as it does for its own pages, and the page
// draws each component in each of its cases, as react-harness.mjs and vue-harness.mjs do for React and Vue. Nothing of
// the engine's own is used to render, and where there is no Lit or no Vite it says so and draws nothing.
//
// What a Lit component takes is a property, never only an attribute, so each case's values are set as properties
// (el.size = 'm'), which is how a team's own code sets them. The tag is the one the component defines for itself
// (@customElement, customElements.define); a file that leaves the definition to another (a library that registers its
// components in a file of their own) is defined here under the tag it is known by, or a tag of the harness's own.
//
// The page is the one every check already reads: a section per component (`data-dse-component`), a box per case
// (`data-dse-case`), `window.__dseHarnessReady` when it has settled and `window.__dseHarnessFailed` for what could not
// be drawn. A component draws into its shadow root, which the browser checks read through (axe and the engine's own
// read open shadow roots), and the control center keeps it as a declarative shadow root, its styles inside it.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, relative, sep } from 'node:path';
import { HANDED } from './built-stories.mjs';
import { projectModule, globalStyles, runtimeDeps, codeListFill } from './vue-harness.mjs';
import { styleSpecifier } from './react-harness.mjs';
import { registeredTag } from './class-components.mjs';
import { SLOT_NODES, PLACED_HERE, NOTHING_SAID, SLOT_CASE, STUCK, IN_VIEW, QUIET, OPEN_POPOVERS, POPOVERS_TOGETHER, DRAWN_APART, renderedInGroups } from './component-harness.mjs';
import { elementTag, scanned, storiesUsing, storyPlugin, storyWrites } from './react-stories.mjs';
import { buildSaid } from './build-said.mjs';
import { productPlugin } from './product-modules.mjs';
import { typesBeside } from './published-class.mjs';
import { codeHolds, typeTextOf } from './prop-holds.mjs';

// The project's Lit and the Vite that builds it: { vite, plugins, config } or { why }. Lit needs no plugin of Vite's:
// Vite reads TypeScript and its decorators as the project's tsconfig says.
// needLit: false for a set of Web Components written with no library, which need only the project's Vite.
export async function litBuild(ROOT, { needLit = true } = {}) {
  if (needLit && !projectModule(ROOT, 'lit') && !projectModule(ROOT, 'lit-element')) {
    return { why: existsSync(join(ROOT, 'package.json')) && !existsSync(join(ROOT, 'node_modules'))
      ? 'the project\'s packages are not installed (no node_modules), so its own Lit cannot draw its components'
      : 'the project has no Lit installed to draw its components with' };
  }
  const viteUrl = projectModule(ROOT, 'vite');
  if (!viteUrl) return { why: `the project has no Vite to build its ${needLit ? 'Lit components' : 'Web Components'} with (its own build tools are used, never the engine's)` };
  const config = ['.ts', '.mts', '.js', '.mjs', '.cjs'].map((e) => 'vite.config' + e).find((f) => existsSync(join(ROOT, f))) ?? null;
  return { kind: 'vite', label: 'Vite', vite: await import(viteUrl), plugins: [], config };
}

const lit = (v) => JSON.stringify(v).replace(/[<>\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
export const kebab = (s) => String(s).replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/[^A-Za-z0-9-]+/g, '-').toLowerCase().replace(/^-+|-+$/g, '');

// The module the page loads: each component file imported, its element defined, each case drawn into its own box.
// For the code capture, once everything has drawn: a page's queries reach into each open shadow root, as if its parts
// were in the page, so a measurement finds a Lit component's parts by the selectors it finds any other's by. A query
// from inside a shadow root (Lit's own) is left as it was, and so is everything before the drawing ends. Put on once,
// however often it is run (the accessibility check runs it on any page that holds a shadow root).
export const DEEP_QUERIES = `if (!window.__dseDeepQueries) {
  window.__dseDeepQueries = true;
  const qsa = Document.prototype.querySelectorAll, eqsa = Element.prototype.querySelectorAll, closest = Element.prototype.closest;
  // Each node by its own query: an element's, the document's, a shadow root's (never patched).
  const every = (n, sel) => (n.nodeType === 1 ? eqsa.call(n, sel) : n.nodeType === 9 ? qsa.call(n, sel) : n.querySelectorAll(sel));
  const roots = (n, out = []) => { if (n.shadowRoot) { out.push(n.shadowRoot); roots(n.shadowRoot, out); } for (const e of every(n, '*')) if (e.shadowRoot) { out.push(e.shadowRoot); roots(e.shadowRoot, out); } return out; };
  // The page as it is drawn: a component's shadow root in its place, what is put in a slot where the slot is, and what is
  // put in none last. Kept until the script that asks ends, so a sweep reads it once.
  let order = null;
  const flat = () => {
    if (order) return order;
    order = new Map(); queueMicrotask(() => { order = null; });
    const later = [], walk = (n) => {
      const put = n.tagName === 'SLOT' && n.assignedElements ? n.assignedElements() : [];
      for (const c of put.length ? put : n.shadowRoot ? n.shadowRoot.children : n.children) { if (order.has(c)) continue; order.set(c, order.size); walk(c); }
      if (n.shadowRoot) later.push(...n.children);
    };
    walk(document);
    for (const c of later) if (!order.has(c)) { order.set(c, order.size); walk(c); }
    return order;
  };
  // What is put in the slots of a part of a component: inside it, though the page writes it elsewhere.
  const slotted = (self, sel) => { const out = []; if (self.nodeType !== 1 || self.getRootNode() === document) return out; for (const s of [...(self.tagName === 'SLOT' ? [self] : []), ...eqsa.call(self, 'slot')]) for (const e of s.assignedElements({ flatten: true })) { if (e.matches(sel)) out.push(e); out.push(...deep(e, sel)); } return out; };
  const deep = (self, sel) => {
    const own = [...every(self, sel)], n = own.length;
    for (const r of roots(self)) own.push(...r.querySelectorAll(sel));
    own.push(...slotted(self, sel));
    if (own.length === n) return own;
    const at = flat(), last = at.size;
    return [...new Set(own)].sort((a, b) => (at.get(a) ?? last) - (at.get(b) ?? last));
  };
  // The page's own code keeps the browser's queries where the caller says when its own run (window.__dseDeepOn, false
  // between them), and in whatever a focus, a click or an event sent by the caller sets off: a component that looks for
  // its own parts has to find what it finds for a person.
  let page = 0;
  const on = () => !page && window.__dseDeepOn !== false;
  for (const [P, names] of [[HTMLElement.prototype, ['focus', 'blur', 'click']], [EventTarget.prototype, ['dispatchEvent']]]) for (const k of names) {
    const was = P[k]; P[k] = function (...a) { page++; try { return was.apply(this, a); } finally { page--; } };
  }
  const native = { dq: Document.prototype.querySelector, eq: Element.prototype.querySelector, has: Node.prototype.contains };
  Document.prototype.querySelectorAll = function (sel) { return on() ? deep(this, sel) : qsa.call(this, sel); };
  Document.prototype.querySelector = function (sel) { return on() ? deep(this, sel)[0] || null : native.dq.call(this, sel); };
  Element.prototype.querySelectorAll = function (sel) { return on() ? deep(this, sel) : eqsa.call(this, sel); };
  Element.prototype.querySelector = function (sel) { return on() ? deep(this, sel)[0] || null : native.eq.call(this, sel); };
  // Inside a shadow root is inside its host, and an element's nearest match may be its host's.
  // What is put in a slot is inside the part of the component that holds the slot too (a dialog's panel, its buttons).
  Node.prototype.contains = function (n) { if (!on()) return native.has.call(this, n); for (let x = n; x; x = x.assignedSlot || x.parentNode || x.host) if (x === this) return true; return false; };
  Element.prototype.closest = function (sel) { if (!on()) return closest.call(this, sel); for (let x = this; x; ) { if (closest.call(x, sel) === x) return x; const r = x.assignedSlot || x.parentElement; x = r || x.getRootNode().host; } return null; };
}
`;

export function harnessModule(groups = [], styles = [], { deep = false, beside = [] } = {}) {
  return `${styles.map((s) => `import ${lit(styleSpecifier(s))};`).join('\n')}
${groups.some((g) => g.stories && g.kind === 'lit') ? "import * as LIT from 'lit';" : 'const LIT = {};'}
const GROUPS = ${lit(groups)};
const LOAD = {${[...new Set(groups.map((g) => g.file))].map((f) => `${lit(f)}: () => import(${lit(f)})`).join(', ')}};
const main = document.getElementById('dse-harness');
const failed = [];
${IN_VIEW}${QUIET}${STUCK}const why1 = (e) => String(e && e.message || e).split('\\n')[0];
// A page writes an option as an attribute (<acme-chip knockout>), and a component may style itself by it: set beside the
// property where Lit reads one.
const asWritten = (el, k, v) => {
  const p = el.constructor.elementProperties?.get(k);
  if (!p || p.attribute === false || !(v === true ? p.type === Boolean : typeof v === 'string' && v && (!p.type || p.type === String))) return;
  el.setAttribute(typeof p.attribute === 'string' ? p.attribute : k.toLowerCase(), v === true ? '' : v);
};
// An attribute written empty is on (disabled=""), but one of a prop that holds words (value="") says no words.
const saysText = (el, k) => [...(el.constructor.elementProperties || [])].some(([n, p]) => p.attribute !== false && (typeof p.attribute === 'string' ? p.attribute : String(n).toLowerCase()) === k.toLowerCase() && (!p.type || p.type === String));
// A property that reads what the component draws (a select's chosen row) stops before the first drawing: kept, and set
// once it has drawn, as a page can only do then. One that stops after it, or on an element that never says, is its fault.
const dseLate = new WeakMap();
const dsePut = (el, k, v) => { try { el[k] = v; } catch (e) { if (el.hasUpdated !== false) throw e; dseLate.set(el, [...(dseLate.get(el) || []), [k, v]]); } };
const dseDrew = async (el) => {
  const done = () => (el.updateComplete ? Promise.race([el.updateComplete, new Promise((r) => setTimeout(r, 2000))]) : null);
  await done(); const late = dseLate.get(el); if (!late) return;
  dseLate.delete(el); for (const [k, v] of late) { el[k] = v; asWritten(el, k, v); } await done();
};
// The element class a file exports: the one named as the component, else the default, else the only one.
const isElement = (v) => typeof v === 'function' && v.prototype instanceof HTMLElement;
const pick = (m, want) => {
  const named = Object.entries(m).find(([k, v]) => isElement(v) && k.toLowerCase() === String(want).toLowerCase().replace(/-/g, ''));
  if (named) return named[1];
  if (isElement(m.default)) return m.default;
  const only = Object.values(m).filter(isElement);
  return only.length === 1 ? only[0] : null;
};
// The tag it is drawn as: the one it defined for itself, else the one it is known by, defined here, else the harness's.
const tagFor = (C, g, i) => {
  const own = customElements.getName ? customElements.getName(C) : null;
  if (own) return own;
  for (const t of [g.tag, 'dse-' + g.slug + '-' + i]) {
    if (!t || !/^[a-z][a-z0-9]*-[a-z0-9-]*$/.test(t)) continue;
    const there = customElements.get(t);
    if (there === C) return t;
    // Its tag is held by another copy of the very component (a package's own beside its source): that one is what the tag draws.
    if (there && t === g.tag && C.name.length > 2 && there.name === C.name) return t;
    if (!there) { try { customElements.define(t, C); return t; } catch { /* taken, or the class is defined elsewhere */ } }
  }
  return null;
};
const settle = () => new Promise((done) => {
  let t = null;
  const fin = () => { mo.disconnect(); clearTimeout(t); done(); };
  const mo = new MutationObserver(() => { clearTimeout(t); t = setTimeout(fin, 400); });
  mo.observe(main, { subtree: true, childList: true, attributes: true, characterData: true });
  t = setTimeout(fin, 400); setTimeout(fin, 8000);
});
// Drawn: its shadow root holds an element or text, what it was given shows in its own light, or it is seen by its own
// colour or line (a divider, a loading block: styles on the element itself and nothing inside).
const seen = (el) => { const b = el.getBoundingClientRect(), s = getComputedStyle(el); return b.width > 0 && b.height > 0 && (!/^(transparent|rgba\\(.*, 0\\))$/.test(s.backgroundColor) || s.backgroundImage !== 'none' || ['Top', 'Right', 'Bottom', 'Left'].some((x) => parseFloat(s['border' + x + 'Width']) > 0) || ['::before', '::after'].some((p) => !/^(none|normal)$/.test(getComputedStyle(el, p).content))); };
const empty = (el) => !(el.isConnected && el.shadowRoot && seen(el)) && !(el.shadowRoot && (el.shadowRoot.querySelector('*') || el.shadowRoot.textContent.trim())) && !el.children.length && !el.textContent.trim();
${SLOT_NODES}
${HANDED}// One case's element, given its values; shown: what a story of the project's own puts on it and in it (storyShows).
const build = (tag, g, c, shown = null) => {
  dseAt(g.name, c.label);
  // Written as a page writes it, then given its class: one that puts an attribute on itself as it is made is refused by a script.
  const at = document.createElement('div'); at.innerHTML = '<' + tag + '></' + tag + '>'; const el = at.firstElementChild; el.remove(); customElements.upgrade(el);
  // Each value as a property, as Lit reads it. A name with a dash is an attribute only (aria-label), and so is a prop a
  // plain Web Component only watches as an attribute (g.attrs: its observedAttributes), set by that attribute's name.
  // The lists it loops over first (g.fill), each case's own values over them.
  // A case asked for as its code is written (bare) is given that and nothing else, its attributes as attributes.
  // One that starts with a list of its own keeps it: a made-up one would show a page its author never wrote.
  const starts = (k) => { try { return Array.isArray(el[k]) && el[k].length > 0; } catch { return false; } };
  const given = { ...(c.bare ? {} : JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(g.fill || {}).filter(([k]) => !starts(k)))))), ...(c.give ?? c.props ?? {}) };
  // A yes or a no is no content (Figma's switch for an icon the code takes whole): Lit would write it out, the word true.
  for (const k of g.contents || []) if (typeof given[k] === 'boolean') delete given[k];
  for (const [k, v] of Object.entries(c.attrs || {})) el.setAttribute(k, v === true ? '' : String(v));
  for (const [k0, v] of Object.entries(given)) { const k = (g.attrs && g.attrs[k0]) || k0; if (k.includes('-') || (g.attrs && g.attrs[k0])) { if (v === true) el.setAttribute(k, ''); else if (v != null && v !== false) el.setAttribute(k, String(v)); } else { dsePut(el, k, v); asWritten(el, k, v); } }
  // What a person puts in it, where it holds content and the case gives none: its name, so a button says something.
  const words = !shown && !c.bare && !(c.slots && c.slots.default) && g.content && !Object.keys(c.props ?? {}).some((k) => /^(label|text|content|children)$/i.test(k)) ? g.content : '';
  if (words) { el.textContent = words; el.setAttribute('data-dse-content', ''); }
  // What goes in each slot, as a page puts it there: its own child elements, a named one's marked for it.
  for (const [n, html] of Object.entries(c.slots || {})) {
    const t = document.createElement('template'); t.innerHTML = html;
    for (const x of [...t.content.childNodes]) {
      if (n === 'default') { el.append(x); continue; }
      const y = x.nodeType === 1 ? x : Object.assign(document.createElement('span'), { textContent: x.textContent });
      y.setAttribute('slot', n); el.append(y);
    }
  }
  const said = { ...given };
  // An attribute that is one of its props by another spelling (shelf-label, of shelfLabel) says that prop, once.
  const plainName = (k) => k.replace(/-/g, '').toLowerCase();
  if (shown) {
    for (const [k, v] of Object.entries(shown.attrs)) { el.setAttribute(k, v); const own = Object.keys(said).find((x) => x !== k && !x.includes('-') && plainName(x) === plainName(k) && typeof said[x] === 'string'); said[own ?? k] = v === '' && !own && !saysText(el, k) ? true : v; }
    for (const [k, v] of Object.entries(shown.props)) { dsePut(el, k, v); said[k] = v; }
    for (const [n, p] of shown.nested || []) Object.assign(n, JSON.parse(JSON.stringify(p)));
    // Its words given as text, tried where the story writes the link or button itself: the one stands for the other, and
    // both at once is a row no page draws.
    const instead = /^text=/.test(c.label) && typeof given.text === 'string' && !Object.keys({ ...shown.attrs, ...shown.props }).includes('text') && shown.inside.filter((n) => n.nodeType === 1).length === 1 && shown.inside.every((n) => (n.nodeType === 1 ? n.matches('a,button') : !n.textContent.trim()));
    if (!instead) el.append(...shown.inside); if (!instead && shown.inside.length) said.children = el;   // no data: the code beside it says there is more
  }
  dseKeep(g.name, c.label, said, words);
  return { el, words };
};
// What a story writes for a component, never run: its template drawn in a document where no element is defined, so what
// is read is what the team wrote (its attributes, its parts, a property set on one), not what each became.
const STORY = {${[...new Set(groups.flatMap((g) => (g.stories ?? []).map((s) => s.file)))].map((f) => `${lit(f)}: () => import(${lit(f)})`).join(', ')}};
const INERT = document.implementation.createHTMLDocument('');
// A story's args as Storybook hands them over: one with a mapping (a count that stands for a list of buttons) by what it stands for.
const storyArgs = (meta, st) => {
  const types = { ...(meta.argTypes || {}), ...((st && st.argTypes) || {}) }, args = { ...(meta.args || {}), ...((st && st.args) || {}) };
  for (const k of Object.keys(args)) { const map = types[k] && types[k].mapping; if (map && Object.hasOwn(map, args[k])) args[k] = map[args[k]]; }
  return args;
};
const storyShows = async (g, tag, given, off = []) => {
  const plain = (k) => k.replace(/-/g, '').toLowerCase(), own = new Set([...(g.states || []), ...off, ...Object.keys(given).filter((k) => given[k] != null && given[k] !== '')].map(plain));
  // What its built Storybook draws it with, where its stories are not beside its code (built-stories.mjs).
  if (g.shown) {
    const t = INERT.createElement('div'); t.innerHTML = g.shown.html;
    const keep = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !own.has(plain(k)))), at = [...t.querySelectorAll('*')];
    return { attrs: keep(g.shown.attrs), props: keep(g.shown.props), inside: [...t.childNodes].filter((n) => n.nodeType === 1 || n.textContent.trim()), round: g.shown.round, parts: true, nested: g.shown.nested.map(([i, p]) => [at[i], p]).filter(([n]) => n) };
  }
  for (const s of g.stories || []) {
    let m; try { m = await STORY[s.file](); } catch (e) { (window.__dseStoriesUnread ??= {})[s.file] = String((e && e.message) || e).split('\\n')[0]; continue; }
    try {
      const st = m[s.story], meta = m.default || {}, draw = typeof st === 'function' ? st : (st && st.render) || meta.render;
      if (typeof draw !== 'function') continue;
      const args = storyArgs(meta, st), made = draw(args, { args, globals: {}, parameters: {} }), at = INERT.createElement('div');
      if (typeof made === 'string') at.innerHTML = made; else if (made instanceof Node) at.append(INERT.importNode(made, true)); else if (made && LIT.render) LIT.render(made, at, { creationScope: INERT }); else continue;
      const el = at.querySelector(tag); if (!el) continue;
      const attrs = {}, props = {};
      for (const a of el.attributes) if (!/^(class|style|id|slot|hidden)$|^on/.test(a.name) && !own.has(plain(a.name))) attrs[a.name] = a.value;
      for (const k of Object.keys(el)) if (/^[A-Za-z]/.test(k) && !own.has(plain(k))) props[k] = el[k];
      const inside = [...el.childNodes].filter((n) => n.nodeType === 1 || (n.nodeType === 3 && n.textContent.trim()));
      // The custom elements it sits in, outermost first: a part written for its whole's context stops without it.
      const round = []; for (let p = el.parentElement; p; p = p.parentElement) if (p.localName.includes('-')) round.unshift([p.localName, [...p.attributes].filter((a) => !/^(class|style|id|hidden)$|^on/.test(a.name)).map((a) => [a.name, a.value])]);
      return { attrs, props, inside, round, parts: [...el.querySelectorAll('*')].some((x) => x.localName.includes('-')) };
    } catch { /* a story this page cannot run: the next one, else the component as it was */ }
  }
  return null;
};
await Promise.allSettled([${beside.map((f) => `import(${lit(f)})`).join(', ')}]);
const drawn = [];
let thrown = null;
addEventListener('error', (e) => { thrown = e.error || e.message; });
for (const [i, g] of GROUPS.entries()) {
  const sec = document.createElement('section');
  sec.setAttribute('data-dse-component', g.name);
  sec.setAttribute('aria-label', g.name);
  main.append(sec);
  let C = null;
  try { C = pick(await LOAD[g.file](), g.exportName); }
  catch (e) { failed.push({ name: g.name, component: g.name, why: why1(e) }); continue; }
  // A Web Component that defines its tag as it loads, and exports nothing: the class that tag names.
  if (!C && g.tag && customElements.get(g.tag)) C = customElements.get(g.tag);
  if (!C) { failed.push({ name: g.name, component: g.name, why: 'no custom element class exported, and none defined under its tag' }); continue; }
  const tag = tagFor(C, g, i);
  if (!tag) { failed.push({ name: g.name, component: g.name, why: 'its element could not be defined' }); continue; }
  for (const c of window.__dseFirstCase ? g.cases.slice(0, 1) : g.cases) {
    if (await dseStuck(g, c)) continue;
    const box = document.createElement('div');
    box.className = 'dse-case';
    box.setAttribute('data-dse-case', c.label);
    sec.append(box);
    const d = { g, c, box, el: null, err: null };
    drawn.push(d);
    try {
      thrown = null;
      // What is written inside it is ready before it is, as on a product's page: a part only its story's files bring, come
      // later, is not there when the whole first looks for the one chosen.
      if (Object.values(c.slots || {}).some((h) => [...String(h).matchAll(/<([a-z][\\w]*-[\\w-]*)/g)].some((m) => !customElements.get(m[1])))) for (const s of g.stories || []) { try { await STORY[s.file](); } catch { /* read again where its story is asked for */ } }
      const { el, words } = build(tag, g, c);
      d.tag = tag; d.words = words;
      box.append(el);
      d.el = el;
      await dseDrew(el);
      // One place of its own filled keeps the words the others open with: a field given a hint still has its label.
      const filled = Object.keys(c.slots || {}), opens = !c.bare && filled.length === 1 && c.label !== ${lit(SLOT_CASE)} && ((window.__dseGiven[g.name] || {})[g.cases[0].label] || {}).slots;
      if (opens) {
        for (const [n, text] of Object.entries(opens)) if (!filled.includes(n)) el.append(Object.assign(document.createElement('span'), { slot: n, textContent: text }));
        await dseDrew(el);
      }
      // A control whose words come through a named slot of its own (a panel's button, <slot name="header">) says nothing
      // until a page fills it, so it is filled as a page does: with the component's name, never in a slot for a picture.
      if (!c.bare && !(c.slots && Object.keys(c.slots).length) && el.shadowRoot) for (const s of el.shadowRoot.querySelectorAll('button slot[name], a[href] slot[name], label slot[name], summary slot[name]')) {
        const part = s.closest('button,a,label,summary');
        if (s.assignedNodes({ flatten: true }).length || part.textContent.trim() || [...part.querySelectorAll('slot')].some((x) => x.assignedNodes({ flatten: true }).some((n) => n.textContent.trim())) || part.querySelector('[data-dse-said]') || part.hasAttribute('aria-label') || part.hasAttribute('aria-labelledby') || /icon|media|image|avatar|before|after|start|end|prefix|suffix/i.test(s.name)) continue;
        el.append(Object.assign(document.createElement('span'), { slot: s.name, textContent: g.content || g.exportName.replace(/([a-z])([A-Z])/g, '$1 $2') }));
        s.setAttribute('data-dse-said', '');
        (window.__dseGiven[g.name][c.label].slots ||= {})[s.name] = el.lastElementChild.textContent;
        if (el.requestUpdate) { el.requestUpdate(); await Promise.race([el.updateComplete, new Promise((r) => setTimeout(r, 2000))]); }
      }
      if (thrown) d.err = thrown;
    } catch (e) { d.err = e; }
  }
}
await settle();
// One that moves itself to the page's body as it starts (a dialog) is read in its own box.
for (const d of drawn) if (d.el && !d.box.contains(d.el) && d.el.parentNode === document.body) d.box.append(d.el);
// One that holds what a page puts in it (tabs, a table, a menu) says nothing with its own name inside: drawn as its own
// story shows it, with the parts the story gives it. One that drew nothing takes whatever its story gives. What a case
// says itself (its props, its slots) stays, and one its story makes throw or go empty is put back as it was.
// Every case of one that needs it, so choosing an option never takes its parts away. So does one that takes content and
// shows no word at all: Figma names a text its code has no prop for (a dialog's label), and nothing of it is drawn.
const worded = (n) => (n.nodeType === 3 ? !!n.textContent.trim() : !/^(style|script|template)$/i.test(n.localName || '') && [...n.childNodes, ...(n.shadowRoot ? n.shadowRoot.childNodes : [])].some(worded));
// One that only has places of its own names for what a page puts in it (a panel's today and footer), and so takes no words
// between its tags: with none of them filled it shows no word, and its story says what goes in each.
const namesPlaces = (el) => !!el.shadowRoot && !!el.shadowRoot.querySelector('slot[name]');
// A list of choices with none in it: its component reads them from what a page puts inside it, and names no slot for them.
const noChoice = (el) => !!el.shadowRoot && [...el.shadowRoot.querySelectorAll('select')].some((x) => !x.options.length);
// One its Code Connect file writes another component in, drawn without that one: its story puts it there.
const holdsInner = (d) => Object.keys(d.g.inner.reads).some((t) => d.el.querySelector(t));
const lacking = new Set(drawn.filter((d) => (d.g.stories || d.g.shown) && d.el && !d.c.bare && !d.c.slots && (d.words || (d.g.inner && !holdsInner(d)) || d.err || empty(d.el) || ((d.g.content || d.g.shown || namesPlaces(d.el)) && !worded(d.el)) || noChoice(d.el))).map((d) => d.g));
// Each component held in a place of its own meanwhile: one drawn again moves none of the others, and an open popup that
// follows what it points at has nothing to follow. Three hundred moving at every drawing took half an hour.
const places = lacking.size ? [...main.children] : [], tall = places.map((s) => s.offsetHeight);
places.forEach((s, i) => { Object.assign(s.style, { position: 'absolute', left: '16px', right: '16px', top: tall.slice(0, i).reduce((t, h) => t + h + 400, 16) + 'px' }); });
for (const d of drawn) {
  if (!lacking.has(d.g) || !d.el || d.c.bare || d.c.slots) continue;
  await dseTurn();
  window.__dseHarnessStep = (window.__dseHarnessStep || 0) + 1;   // still drawing, for whoever waits (waitForDrawn)
  const shown = await storyShows(d.g, d.tag, { ...(d.g.fill || {}), ...(d.c.give ?? d.c.props ?? {}) }, d.c.off);
  if (!shown || !(shown.parts || d.err || empty(d.el) || (noChoice(d.el) && shown.inside.length))) continue;
  const was = d.el, err = d.err; d.shown = shown;
  try {
    thrown = null; d.err = null;
    const { el } = build(d.tag, d.g, d.c, shown);
    d.box.replaceChildren(el); d.el = el; d.box.setAttribute('data-dse-story', '');
    if (thrown) d.err = thrown;   // as it was put there: what another component throws later is not its own
    await dseDrew(el);
  } catch (e) { d.err = e; }
  if (d.err || empty(d.el)) { d.box.replaceChildren(was); d.box.removeAttribute('data-dse-story'); d.el = was; d.err = err; build(d.tag, d.g, d.c); }
}
// One that still stops, or shows nothing, by itself: drawn inside the elements its story writes it in, then read alone.
for (const d of drawn) {
  if (!(d.g.stories || d.g.shown) || !d.el || d.c.bare || d.c.slots || !(d.err || empty(d.el))) continue;
  await dseTurn();
  const given = { ...(d.g.fill || {}), ...(d.c.give ?? d.c.props ?? {}) }, shown = d.shown || await storyShows(d.g, d.tag, given, d.c.off);
  if (!shown || !shown.round.length) continue;
  const was = d.el, err = d.err;
  try {
    thrown = null; d.err = null;
    const { el } = build(d.tag, d.g, d.c, d.shown ? null : shown); let at = d.box; at.replaceChildren();
    for (const [n, attrs] of shown.round) { const p = document.createElement(n); for (const [k, v] of attrs) p.setAttribute(k, v); at.append(p); at = p; }
    at.append(el); d.el = el; d.within = true;
    if (thrown) d.err = thrown;
    await dseDrew(el);
    if (thrown) d.err = thrown;
  } catch (e) { d.err = e; }
  if (d.err || empty(d.el)) { d.box.replaceChildren(was); d.el = was; d.err = err; d.within = false; }
  else d.box.setAttribute('data-dse-story', '');
}
// The places its content goes, marked on it as it opens: with what its story puts on it, never the parts it puts in it.
// One place of its own filled (a head's title) leaves what the story puts in the others, as a page that fills only that one.
const besides = (slots, inside) => inside.filter((n) => !(((n.nodeType === 1 && n.getAttribute('slot')) || 'default') in slots));
// Nor what puts itself there once it is an element (a tip's words name their own place).
const crowd = async (el, slots, put) => { const own = new Set(put); let out = 0; for (const k of [...el.children]) if (own.has(k) && Object.keys(slots).includes(k.getAttribute('slot') || 'default')) { k.remove(); out++; } if (out && el.updateComplete) await Promise.race([el.updateComplete, new Promise((r) => setTimeout(r, 2000))]); };
for (const d of drawn) if (lacking.has(d.g) && d.c.slots && !d.c.bare) {
  const first = drawn.find((x) => x.g === d.g && !x.c.slots && !x.c.bare); if (!first || !first.shown || !first.box.hasAttribute('data-dse-story')) continue;
  try {
    const names = Object.keys(d.c.slots), alone = names.length === 1 && names[0] !== 'default' && d.c.label !== ${lit(SLOT_CASE)};
    const put = alone ? besides(d.c.slots, first.shown.inside).map((n) => document.importNode(n, true)) : [], { el } = build(d.tag, d.g, d.c, { ...first.shown, inside: put });
    d.box.replaceChildren(el); d.el = el;
    await dseDrew(el);
    if (alone) await crowd(el, d.c.slots, put);
  } catch { /* its places as they were marked */ }
}
// Named as the file writes it, by the property that reads that attribute.
const innerKey = (el, k) => (k in el ? k : [...(el.constructor.elementProperties || [])].find(([, p]) => typeof p.attribute === 'string' && [k, k.replace(/[A-Z]/g, (x) => '-' + x.toLowerCase())].includes(p.attribute))?.[0] ?? k);
const innerPut = (el, k0, v) => {
  const k = innerKey(el, k0), p = el.constructor.elementProperties?.get(k);
  if (!(k in el)) { const at = k.replace(/[A-Z]/g, (x) => '-' + x.toLowerCase()); if (v === null || v === false) el.removeAttribute(at); else el.setAttribute(at, v === true ? '' : String(v)); return; }
  if (v === null || v === false) { if (p && p.attribute !== false) el.removeAttribute(typeof p.attribute === 'string' ? p.attribute : k.toLowerCase()); dsePut(el, k, v === null ? document.createElement(el.localName)[k] : v); return; }
  dsePut(el, k, v); asWritten(el, k, v);
};
// An option set on a component it holds (the size of a date picker, on the field inside it): that one given it, wherever it
// stands in what this one holds. The texts its story leaves out are Figma's words, as the component's Code Connect file
// writes them. → { tag: what the first of them stands at }
const innerIn = (d, set) => {
  const met = {}, { reads = {}, words = {} } = d.g.inner || {};
  for (const t of new Set([...Object.keys(reads), ...Object.keys(set || {})])) {
    if (!customElements.get(t)) continue;
    const all = [...d.el.querySelectorAll(t)]; if (!all.length) continue;
    for (const e of all) {
      for (const [k, v] of Object.entries(words[t] || {})) if (e[innerKey(e, k)] == null || e[innerKey(e, k)] === '') innerPut(e, k, v);
      for (const [k, v] of Object.entries((set || {})[t] || {})) innerPut(e, k, v);
    }
    const keys = [...new Set([...(reads[t] || []), ...Object.keys((set || {})[t] || {})])];
    met[t] = dseInner(keys, Object.fromEntries(keys.map((k) => [k, all[0][innerKey(all[0], k)]])));
  }
  return met;
};
const innerDrew = async (d) => { for (const t of Object.keys(d.g.inner?.reads ?? d.c.inner ?? {})) for (const e of d.el.querySelectorAll(t)) await dseDrew(e); await dseDrew(d.el); };
for (const d of drawn) if (d.g.inner && d.el && !d.c.bare && !d.c.slots && !d.c.holes && !d.err && !empty(d.el)) {
  // The story's own files bring the parts it writes.
  if (Object.keys(d.g.inner.reads).some((t) => !customElements.get(t) && d.el.querySelector(t))) for (const s of d.g.stories || []) { try { await STORY[s.file](); } catch { /* read again where its story is asked for */ } }
  const met = innerIn(d, d.c.inner);
  // Nowhere in this drawing: the option would draw nothing of its own, so it is no drawing of it.
  if (d.c.inner && Object.keys(d.c.inner).some((t) => !met[t])) { d.gone = true; d.box.remove(); continue; }
  if (Object.keys(met).length) { window.__dseGiven[d.g.name][d.c.label].inner = met; await innerDrew(d); }
}
// A code that leaves something for the product to give (what goes inside it) is drawn with what its story puts there.
for (const d of drawn) if (d.c.holes && d.tag) {
  await dseTurn();
  const shown = await storyShows(d.g, d.tag, {}, []), at = { ...(d.g.fill || {}), ...((shown && shown.props) || {}), ...Object.fromEntries(Object.entries((shown && shown.attrs) || {}).map(([k, v]) => [k, v === '' ? true : v])) };
  const none = d.c.holes.filter((n) => (n === 'children' ? !(shown && shown.inside.length) : at[n] == null));
  if (none.length) { d.err = 'its example gives no ' + none.join(', '); d.box.replaceChildren(); continue; }
  try {
    thrown = null; d.err = null;
    const put = d.c.holes.includes('children') ? besides(d.c.slots || {}, shown.inside) : [];
    const { el } = build(d.tag, d.g, d.c, { attrs: {}, props: Object.fromEntries(d.c.holes.filter((n) => n !== 'children').map((n) => [n, at[n]])), inside: put });
    d.box.replaceChildren(el); d.el = el;
    await dseDrew(el);
    if (d.c.slots) await crowd(el, d.c.slots, put);
    // The component it holds, written by the code with a prop of its own: that one, among what the story puts there.
    if (d.c.inner || d.g.inner) { const met = innerIn(d, d.c.inner), no = Object.keys(d.c.inner || {}).filter((t) => !met[t]); if (no.length) { d.err = 'its example holds no ' + no.join(', '); d.box.replaceChildren(); continue; } await innerDrew(d); }
    if (thrown) d.err = thrown;
  } catch (e) { d.err = e; }
}
for (const s of places) s.removeAttribute('style');
// A part its story writes in a whole (a row of a list) is shown alone, with what the whole hands down to it: the room its
// marker needs beside its words is the list's to say, and without it the marker sat on them.
const HANDS = new Map();   // read once for each component, on a copy that is taken away again
for (const d of drawn) {
  if (!d.el || d.err || d.c.bare || !d.el.isConnected || !(d.g.stories || d.g.shown)) continue;
  if (!HANDS.has(d.g)) {
    let vars = d.g.shown ? d.g.shown.vars || {} : {};
    if (!d.g.shown) try {
      const shown = await storyShows(d.g, d.tag, {}, []);
      if (shown && shown.round.length && shown.round.every(([n]) => customElements.get(n))) {
        const top = document.createElement('div'); let at = top; document.body.append(top);
        for (const [n, attrs] of shown.round) { const p = document.createElement(n); for (const [k, v] of attrs) p.setAttribute(k, v); at.append(p); at = p; }
        const copy = d.el.cloneNode(false); at.append(copy);
        for (const e of [...top.querySelectorAll('*')]) if (e.updateComplete) await Promise.race([e.updateComplete, new Promise((r) => setTimeout(r, 2000))]);
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
        vars = dseHanded(copy, d.el); top.remove();
      }
    } catch { vars = {}; }
    HANDS.set(d.g, vars);
  }
  // Marked with their names, so what reads the drawing knows the engine set them and not the component.
  const set = Object.entries(HANDS.get(d.g)).filter(([n]) => !d.el.style.getPropertyValue(n));
  for (const [n, v] of set) d.el.style.setProperty(n, v);
  if (set.length) d.el.setAttribute('data-dse-handed', set.map(([n]) => n).join(' '));
}
// One drawn inside another whose own file never brings it (a tag in a tag): its story's files do, as a product's would.
for (const d of drawn) {
  if (!d.el || !(d.g.stories || []).length) continue;
  const all = (n) => [...n.querySelectorAll('*')].flatMap((e) => [e, ...(e.shadowRoot ? all(e.shadowRoot) : [])]);
  if (all(d.box).some((e) => e.localName.includes('-') && !customElements.get(e.localName))) for (const s of d.g.stories) { try { await STORY[s.file](); } catch { /* read again where its story is asked for */ } }
}
// The elements each one draws inside itself finish a moment after it (a tag in a tag, a badge given its place): all of
// them waited for, however deep, for as long as a pass finds more to wait for.
const within = (n) => [...n.querySelectorAll('*')].flatMap((e) => [e, ...(e.shadowRoot ? within(e.shadowRoot) : [])]);
for (let i = 0, had = -1, still = 0, from = performance.now(); (i < 12 || performance.now() - from < 20000) && still < 3; i++) {
  const every = within(document.body), own = every.filter((e) => e.updateComplete), waiting = own.filter((e) => e.isUpdatePending).length;
  still = every.length === had && !waiting ? still + 1 : 0;   // what is put in a slot asks for more a moment later
  had = every.length;
  await Promise.race([Promise.allSettled(own.map((e) => e.updateComplete)), new Promise((r) => setTimeout(r, 2000))]);
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
}
if (document.querySelector('[data-dse-story]')) await settle();
await dseQuiet();
for (const d of drawn) if (d.within) d.box.replaceChildren(d.el);
for (const d of drawn) {
  if (d.gone) continue;
  const at = { name: d.g.name + ' (' + d.c.label + ')', component: d.g.name, case: d.c.label, of: d.g.cases.length };
  if (d.err) failed.push({ ...at, why: why1(d.err) });
  else if (!d.el || empty(d.el)) failed.push({ ...at, nothing: true, why: 'drew nothing with the properties it was given (a closed overlay, or content it needs and was not given)' });
}
window.__dseHarnessFailed = failed;
${deep ? DEEP_QUERIES : ''}window.__dseHarnessReady = true;
`;
}

export const PAGE = (surface = '#fff', ink = '#111') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Components</title>
<style>body{margin:0;background:${surface};color:${ink};font:14px system-ui,sans-serif}main{padding:16px;display:flex;flex-direction:column;gap:16px}section{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start}</style>
</head><body><main id="dse-harness"></main><script>${DRAWN_APART}</script><script type="module" src="/__dse-lit-entry.js"></script></body></html>`;

// The tag the file beside a class registers it as: class-components.mjs's, shared with the contracts.
export { registeredTag };

// The files of the system's other elements that these write (in their code, a case or what a story puts in them) and may
// never import: loaded with them, so a part is drawn whole whichever components share the page. → [path from the root]
export function filesBeside(ROOT, groups, among = [], locate = null) {
  const web = (f) => '/' + relative(ROOT, f).split(sep).join('/'), read = (f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } };
  const byTag = new Map(), own = new Set(groups.map((g) => g.file)), out = new Set();
  for (const n of among) {
    const file = locate?.(n), text = file ? read(file) : '';
    const tag = /(?:\.define|customElement)\s*\(\s*['"`]([a-z][a-z0-9]*-[a-z0-9-]*)/.exec(text)?.[1] ?? (text ? registeredTag(file, file.split(/[\\/]/).pop().replace(/\.[^.]+$/, '')) : null);
    if (tag && !byTag.has(tag)) byTag.set(tag, file);
  }
  const left = groups.map((g) => read(join(ROOT, g.file.slice(1))) + JSON.stringify([g.cases, g.shown ?? null]));
  for (let text; (text = left.pop()) != null;) for (const [, tag] of text.matchAll(/<([a-z][a-z0-9]*-[a-z0-9-]*)/g)) {
    const file = byTag.get(tag); if (!file || own.has(web(file)) || out.has(web(file))) continue;
    out.add(web(file)); left.push(read(file));
  }
  return [...out];
}

// The harness for a project: its Lit components in their cases, drawn by its own Lit and served.
// → { url, close, groups, missing } or { url: null, why }.
export async function startLitHarness(ROOT, cfg, names = [], { propsSnap = {}, locate, max = cfg.a11y?.maxVariants ?? 16, surface = '#fff', ink = '#111', deep = false, cases: extra = {}, playground = null, onlyCases = false, among = names } = {}) {
  const { harnessCases, variantsFromCode, playgroundCases, optionCases, offCases, numberCases, withPictures, PAGE_CASES, asCode, leftOut, innerOptions, innerCases } = await import('./component-harness.mjs');
  const connect = (await import('./code-connect-map.mjs')).codeConnectOf(ROOT, propsSnap);
  const { textComponentApi } = await import('./component-source.mjs');
  const { classKind } = await import('./class-components.mjs');
  const groups = [], missing = [], statesOf = {};
  const most = playground ? Math.max(max, PAGE_CASES) : max;
  for (const name of names) {
    const file = locate?.(name);
    if (!file) { missing.push(`${name} (no component file found)`); continue; }
    let text; try { text = readFileSync(file, 'utf8'); } catch { continue; }
    const kind = classKind(file, text);
    if (kind !== 'lit' && kind !== 'web component') continue;
    const api = textComponentApi(file, text);
    connect.fit?.(name, api, text);
    // The attributes a plain Web Component watches, for the drawing to set (its observedAttributes).
    const attrs = Object.fromEntries(Object.entries(api.props ?? {}).filter(([, p]) => p?.attribute).map(([k, p]) => [k, p.attribute]));
    const fromFigma = Object.keys(propsSnap[name]?.properties ?? {}).length > 0;
    const cases = fromFigma ? harnessCases(propsSnap[name], most) : variantsFromCode(api, text, most);
    // Its options its Code Connect file writes on a component it holds: drawn on that one.
    const inner = fromFigma && (playground || onlyCases) ? innerOptions(propsSnap[name], connect(name)?.parts, connect(name)?.props, api, cases[0]?.props) : null;
    if (inner && !onlyCases) cases.splice(0, cases.length, ...innerCases(cases, inner, most));
    // Cases asked for beside the component's own (example-draw.mjs: a guideline page's examples), in its code's prop names.
    if (onlyCases) cases.length = 0;   // only what was asked for (playground-drawn.mjs: the code a page shows)
    cases.push(...(extra[name] ?? []));
    const asked = playground ? playgroundCases(cases, api, playground) : null;
    if (asked) cases.push(...asked.cases);
    if (fromFigma) for (const c of cases) if (!c.bare) c.give = { ...connect.given(name, api), ...asCode(c.props, api, connect(name)?.props) };
    if (fromFigma && playground) cases.push(...optionCases(cases, api, connect(name)?.props, undefined, { told: storyWrites(file, name) }));
    if (fromFigma) for (const c of cases) if (!c.bare) c.off = leftOut(c.props, api, connect(name)?.props, c.give);
    if (!fromFigma && playground && !onlyCases && cases[0]) cases.push(...offCases(cases, api, storyWrites(file, name)));
    if (!fromFigma && playground && !onlyCases && cases[0]) cases.push(...numberCases(cases[0], api).slice(0, Math.max(0, PAGE_CASES - cases.length)));
    if (!playground && !onlyCases) cases.splice(0, cases.length, ...withPictures(cases, api, text));   // for a check to look at
    const stem = file.split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
    const label = name.charAt(0).toUpperCase() + name.slice(1).replace(/-./g, (m) => m[1].toUpperCase());
    // The lists its html loops over (a bar's tabs), given to every case, as Vue's are.
    const fill = codeListFill(ROOT, cfg, name, file, text, Object.keys(api.props ?? {}), propsSnap[name]);
    const known = api.tag ?? registeredTag(file, stem), written = elementTag(known), web = (f) => '/' + relative(ROOT, f).split(sep).join('/');
    const stories = written ? storiesUsing(file, [], { written }).using.map((s) => ({ ...s, file: web(s.file) })) : [];
    // What a person chooses (an option, a switch) is the case's to say, never a story's.
    const states = Object.entries(api.props ?? {}).filter(([, p]) => p?.options?.length || typeof p?.default === 'boolean' || /^boolean$/i.test(String(p?.type ?? ''))).map(([k]) => k);
    statesOf[name] = states;
    const contents = Object.entries(api.props ?? {}).filter(([, p]) => { const t = typeTextOf(p) ?? ''; return !/\bboolean\b/.test(t) && /^(anything|component|one of)$/.test(codeHolds(t)?.kind ?? ''); }).map(([k]) => k);
    groups.push({ name, slug: kebab(name), kind, ...(inner ? { inner: { words: inner.words, reads: inner.reads } } : {}), ...(stories.length ? { stories, states } : {}), ...(contents.length ? { contents } : {}), file: '/' + relative(ROOT, file).split(sep).join('/'), exportName: label, tag: known, cases, ...(asked ? { pairsOf: asked.pairsOf } : {}), ...(Object.keys(attrs).length ? { attrs } : {}), ...(Object.keys(fill).length ? { fill } : {}),
      ...(api.slots?.default ? { content: label.replace(/([a-z])([A-Z])/g, '$1 $2') } : {}) });
  }
  if (!groups.length) return { url: null, none: true, why: 'no Lit component or Web Component file for the design system\'s components' };
  // Its stories not beside its code: what its built Storybook puts in each, for the ones that need it.
  if (!onlyCases) { const without = groups.filter((g) => !g.stories); if (without.length) { const { builtStories } = await import('./built-stories.mjs'); const shown = await builtStories(ROOT, cfg, without); for (const g of without) if (shown[g.name]) { g.shown = shown[g.name]; g.states = statesOf[g.name] ?? []; } } }
  const beside = filesBeside(ROOT, groups, among, locate);
  // Lit is needed only where a component is written with it.
  const pb = await litBuild(ROOT, { needLit: groups.some((g) => g.kind === 'lit') });
  if (pb.why) return { url: null, why: pb.why };

  const OUT = cfg.out ?? '.design-system-engine-out';
  const dir = join(ROOT, OUT, 'lit-harness');
  mkdirSync(dir, { recursive: true });
  const entry = join(dir, 'entry.js');
  writeFileSync(entry, harnessModule(groups, globalStyles(ROOT, cfg), { deep, beside }));

  const told = buildSaid(ROOT);
  const built = [...groups.map((g) => g.file), ...beside].some((f) => typesBeside(join(ROOT, f.slice(1))));
  let vite;
  try {
    vite = await pb.vite.createServer({
      root: ROOT, configFile: pb.config ? join(ROOT, pb.config) : false, plugins: [productPlugin(ROOT, cfg.out), ...pb.plugins, storyPlugin(groups.flatMap((g) => (g.stories ?? []).map((x) => join(ROOT, x.file))), pb.vite)],
      logLevel: 'silent', customLogger: told.logger, clearScreen: false, appType: 'custom',
      // A published package was built against the Lit that ships, whose private names the development build does not
      // have: one that carries a piece of Lit inside it draws nothing beside the other.
      ...(built ? { mode: 'production', resolve: { conditions: ['module', 'browser', 'production'] } } : {}),
      cacheDir: join(ROOT, OUT, 'vite-cache-lit'),
      server: { middlewareMode: true, hmr: false, watch: null, fs: { strict: false } },
      // Lit bundled once before the page loads, so every component shares one copy of it, with the packages the
      // project's own code imports.
      // The components and their stories are read for what they import before the page asks for them: a package found only
      // while a story loads has every package built again, and the story that asked is refused.
      optimizeDeps: { include: [...(projectModule(ROOT, 'lit') ? ['lit'] : []), ...runtimeDeps(ROOT)], entries: scanned([...groups.flatMap((g) => [g.file, ...(g.stories ?? []).map((x) => x.file)]), ...beside]) },
    });
  } catch (e) { return { url: null, why: `the project's Vite did not start (${String(e?.message ?? e).split('\n')[0]})` }; }

  const entryUrl = '/' + relative(ROOT, entry).split(sep).join('/');
  const page = PAGE(surface, ink);
  const http = createServer(async (req, res) => {
    const path = req.url.split('?')[0];
    if (path === '/__dse-lit-harness.html') {
      try { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(await vite.transformIndexHtml(req.url, page)); }
      catch (e) {
        console.error(`the harness page could not be built: ${String(e?.message ?? e).split('\n')[0]}`);
        res.writeHead(500, { 'content-type': 'text/plain' });
        return res.end('the harness page could not be built');
      }
    }
    if (path === '/__dse-lit-entry.js') { req.url = entryUrl; }
    vite.middlewares(req, res, () => { res.writeHead(404); res.end(); });
  });
  await new Promise((r) => http.listen(0, '127.0.0.1', r));
  const close = () => { try { http.close(); } catch { /* closed */ } return vite.close().catch(() => {}); };
  return { url: `http://127.0.0.1:${http.address().port}/__dse-lit-harness.html`, close, explain: (failed) => told.explain(vite, failed), unserved: told.all, groups, missing, build: groups.some((g) => g.kind === 'lit') ? 'Lit' : 'Vite' };
}

// Each component drawn with the project's own Lit, read back as markup a page can show without running it: the host
// element with its shadow root kept as a declarative one (<template shadowrootmode="open">), the styles Lit adopted
// into it written inside it, so the control center draws each case as Lit drew it. → { markup, cases, css, failed, why? }
export async function renderedLit(ROOT, cfg, names, { propsSnap = {}, locate, chromePath = null, max = 1, playground = null, cases = {}, onlyCases = false, among = names } = {}) {
  return renderedInGroups(names, (some) => renderedHarness(() => startLitHarness(ROOT, cfg, some, { propsSnap, locate, max, playground, cases, onlyCases, among }), { chromePath, tmpPrefix: 'dse-lit-', build: 'Vite' }));
}

// A harness's page opened in Chrome and read back, each case's markup with every open shadow root kept as a
// declarative one and its adopted styles inside it, with the styles the build put in the page: the ones Vite served
// (the harness's own left out) and, where a framework writes its own (`css`, an expression run in the page), those.
// `start` opens the harness: → { url, close, groups } or { url: null, why }. Shared by every harness that draws into
// a page the same way (lit-harness.mjs, angular-harness.mjs, svelte-harness.mjs). → { markup, cases, lists, css, failed, build, why? }
export async function renderedHarness(start, { chromePath = null, tmpPrefix = 'dse-harness-', css = '""', build = 'Vite' } = {}) {
  const none = (why, more = {}) => ({ markup: {}, cases: {}, css: '', failed: [], why, ...more });
  if (typeof WebSocket === 'undefined') return none('Node 22 or later is needed to drive Chrome');
  const { findChrome, launchChrome, connectCDP, openPage, LAPTOP, waitForDrawn, evaluateLarge } = await import('./cdp.mjs');
  const chrome = chromePath ?? findChrome({ playwright: true });
  if (!chrome) return none('Chrome not found (set CHROME_PATH)');
  const h = await start();
  if (!h.url) return none(h.why, h.none ? { none: true } : {});
  let browser = null, cdp = null;
  try {
    browser = await launchChrome(chrome, { tmpPrefix });
    cdp = await connectCDP(browser.wsUrl);
    const thrown = [];
    cdp.on('Runtime.exceptionThrown', (p) => thrown.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text ?? ''));
    const { sessionId } = await openPage(cdp.send, h.url, { before: POPOVERS_TOGETHER, size: LAPTOP });
    const { asideOut, drawnWithStories } = await import('./component-harness.mjs');
    const drawn = await drawnWithStories(cdp.send, sessionId, waitForDrawn);
    if (!drawn.ok) {
      const first = thrown.map((t) => String(t).split('\n')[0]).filter(Boolean)[0];
      return none(`the page of its components did not finish in time${first ? ` (it threw: ${first.slice(0, 200)})` : ''}`, { late: true });
    }
    const expr = `(() => {
      // Every open shadow root under a box, its adopted styles written into it as a <style>, so the markup carries them.
      const roots = (n, out = []) => { for (const e of n.querySelectorAll('*')) if (e.shadowRoot) { out.push(e.shadowRoot); roots(e.shadowRoot, out); } return out; };
      // Each once, in sheets by its name, and named by every drawing that has it: written whole in each (every option,
      // every cell of a table), three hundred components came to gigabytes.
      const sheets = {}, names = new Map();
      const named = (st, css) => {
        if (css.length < 400) { st.setAttribute('data-dse-adopted', ''); st.textContent = css; return; }
        if (!names.has(css)) { let a = 5381, b = 52711; for (let i = 0; i < css.length; i++) { const k = css.charCodeAt(i); a = (a * 33) ^ k; b = (b * 31) ^ k; } names.set(css, (a >>> 0).toString(36) + (b >>> 0).toString(36) + css.length.toString(36)); }
        st.setAttribute('data-dse-adopted', names.get(css)); sheets[names.get(css)] = css; st.textContent = '';
      };
      for (const r of roots(document.getElementById('dse-harness'))) {
        if (r.querySelector(':scope > style[data-dse-adopted]')) continue;
        const css = [...(r.adoptedStyleSheets || [])].map((s) => [...s.cssRules].map((x) => x.cssText).join('\\n')).join('\\n');
        for (const st of r.querySelectorAll(':scope > style')) if (st.textContent.length >= 400) named(st, st.textContent);
        if (css) { const st = document.createElement('style'); named(st, css); r.prepend(st); }
      }
      ${OPEN_POPOVERS}
      openShown([document, ...roots(document)]);
      ${PLACED_HERE}
      placedHere([document, ...roots(document)]);
      ${NOTHING_SAID}
      nothingSaid([document, ...roots(document)]);
      const html = (b) => openWritten((b.getHTML ? b.getHTML({ shadowRoots: roots(b) }) : b.innerHTML).replace(/<!--[\\s\\S]*?-->/g, '').trim());
      const cases = Object.fromEntries([...document.querySelectorAll('[data-dse-component]')].map((s) => [s.getAttribute('data-dse-component'), [...s.querySelectorAll('[data-dse-case]')].map((b) => ({ label: b.getAttribute('data-dse-case'), markup: html(b) })).filter((c) => c.markup)]));
      const served = [...document.querySelectorAll('style')].filter((s) => { const id = s.getAttribute('data-vite-dev-id'); return !!id && !/\\/(?:lit|angular|svelte)-harness\\//.test(id); }).map((s) => s.textContent);
      const own = ${css};
      return JSON.stringify({ cases, styles: [...served, own].filter(Boolean).map((x) => openStyles(x)), failed: window.__dseHarnessFailed || [], given: window.__dseGiven || {}, sheets });
    })()`;
    const r = JSON.parse((await evaluateLarge(cdp.send, sessionId, expr)) ?? '{}');
    const props = Object.fromEntries(h.groups.map((g) => [g.name, Object.fromEntries(g.cases.map((c) => [c.label, c.props]))]));
    const every = Object.fromEntries(Object.entries(r.cases ?? {}).filter(([, l]) => l.length).map(([n, l]) => [n, l.map((c) => ({ ...c, props: props[n]?.[c.label] ?? {} }))]));
    const { cases, aside, failed, notAside } = asideOut({ cases: every, failed: (await h.explain?.(r.failed ?? [])) ?? r.failed ?? [] }, h.groups);
    const markup = Object.fromEntries(Object.entries(cases).filter(([n, l]) => l[0].label === h.groups.find((g) => g.name === n)?.cases[0]?.label).map(([n, l]) => [n, l[0].markup]));
    const styles = (r.styles ?? []).map((x) => String(x).replace(/\/\*# sourceMappingURL=[^*]*\*\/\s*/g, ''));
    // The lists each one was given (a bar's tabs), so its code says them as its drawing has them, as Vue's harness does.
    const lists = Object.fromEntries((h.groups ?? []).filter((g) => g.fill && Object.keys(g.fill).length).map((g) => [g.name, g.fill]));
    return { markup, cases, lists, aside, notAside, storiesUnread: drawn.unread, sheets: r.sheets ?? {}, given: r.given ?? {}, pairsOf: Object.fromEntries(h.groups.map((g) => [g.name, g.pairsOf ?? 0])), styles, css: styles.join('\n'), failed, build };
  // A harness that started and then broke (the browser connection lost, a page that stopped) is not a project with
  // nothing to draw it with: said as broke, so the build fails instead of drawing every component from its template.
  } catch (e) { return { ...none(String(e?.message ?? e).split('\n')[0]), broke: true }; }
  finally { try { cdp?.close(); } catch { /* closed */ } try { browser?.kill(); } catch { /* gone */ } await h.close(); }
}
