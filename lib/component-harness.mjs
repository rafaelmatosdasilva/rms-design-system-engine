// component-harness.mjs - the design system's own React components, rendered from their code in a real browser,
// without the project's dev server: each component in each of its Figma variants on one page, so the accessibility
// check can try what a person would (a click, a key, a name read out) on the code that ships.
//
// The project's files are served as they are: its CSS linked, its component files turned into browser modules
// (TypeScript turns the JSX into calls to a small stand-in for React that keeps each component's state between
// renders). A component that needs more than that (a context it reads, a library it imports) is listed as not
// rendered, never guessed. TypeScript comes from the project, else the global npm folder; without it nothing is served.
import { stripStyles } from './markup-source.mjs';
import { sizeGroup } from './prop-vocabulary.mjs';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative, resolve, extname } from 'node:path';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { projectTypeScriptOnly, withinProject, usableTypeScript, machineTypeScript, TYPESCRIPT_HINT } from './project-typescript.mjs';
import { textComponentApi } from './component-source.mjs';
import { slashed } from './shown-path.mjs';
import { pageSurface, paintedSurface } from './theme-page.mjs';

// ── The React stand-in: enough for a presentational component, nothing more ──────────────────────────────────
export const REACT_SHIM = `
const BOOL = new Set(['disabled','checked','readonly','required','hidden','selected','multiple','autofocus']);
// An icon drawn in SVG needs its own namespace, or it has no size.
const SVG = new Set(['svg','path','rect','circle','ellipse','line','polyline','polygon','g','use','defs','symbol','mask','clipPath','linearGradient','radialGradient','stop','pattern','foreignObject','tspan']);
const SVGNS = 'http://www.w3.org/2000/svg';
export function createElement(type, props, ...children) {
  props = props || {};
  const kids = children.flat(Infinity).filter((c) => c != null && c !== false && c !== true);
  if (typeof type === 'function') return mount(type, { ...props, children: kids.length <= 1 ? kids[0] : kids });
  if (type === Fragment) { const f = document.createDocumentFragment(); kids.forEach((c) => f.append(c instanceof Node ? c : String(c))); return f; }
  const el = SVG.has(type) ? document.createElementNS(SVGNS, type) : document.createElement(type);
  el.__on = {};
  for (const [k, v] of Object.entries(props)) {
    if (k === 'children' || k === 'key' || k === 'ref' || v == null || v === false && !k.startsWith('aria-')) continue;
    if (k === 'className' || k === 'class') el.setAttribute('class', String(v));
    else if (el.namespaceURI === SVGNS && !/^on[A-Z]/.test(k)) el.setAttribute(k === 'xlinkHref' ? 'href' : /^(viewBox|preserveAspectRatio|gradientUnits|patternUnits)$/.test(k) ? k : k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()), String(v));
    else if (k === 'htmlFor') el.setAttribute('for', String(v));
    else if (k === 'style' && typeof v === 'object') for (const [s, x] of Object.entries(v)) el.style.setProperty(s.startsWith('--') ? s : s.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()), typeof x === 'number' && !/opacity|weight|index|flex|line/i.test(s) ? x + 'px' : String(x));
    else if (/^on[A-Z]/.test(k)) { const t = k.slice(2).toLowerCase() === 'doubleclick' ? 'dblclick' : k.slice(2).toLowerCase(); el.__on[t] = v; }
    else if (k === 'value' || k === 'defaultValue') el.setAttribute('value', String(v));
    else if (k === 'tabIndex') el.setAttribute('tabindex', String(v));
    else if (BOOL.has(k.toLowerCase())) { if (v) el.setAttribute(k.toLowerCase(), ''); }
    else el.setAttribute(k, v === true ? (k.startsWith('aria-') ? 'true' : '') : String(v));
  }
  // One listener per event type that calls the element's current handler: an update in place swaps the handler.
  for (const t of Object.keys(el.__on)) listen(el, t);
  kids.forEach((c) => el.append(c instanceof Node ? c : String(c)));
  return el;
}
function listen(el, t) { el.__heard = el.__heard || new Set(); if (el.__heard.has(t)) return; el.__heard.add(t); el.addEventListener(t, (e) => { const f = el.__on && el.__on[t]; if (f) f(e); }); }
export const Fragment = Symbol('Fragment');

// Each component keeps its hooks between renders, as React does: a child keeps its place (and its state) when its
// parent renders again. A state change renders the whole tree again and updates the page in place, so an element
// keeps its identity, its focus and anything the page set on it.
let CURRENT = null, IDS = 0;
function mount(type, props) {
  const parent = CURRENT;
  let inst;
  if (parent) { const slot = parent.k++; inst = parent.kids[slot]; if (!inst || inst.type !== type) inst = parent.kids[slot] = { type, hooks: [], kids: [], root: parent.root }; }
  else { inst = { type, hooks: [], kids: [], nodes: [] }; inst.root = inst; }
  inst.props = props;
  const node = build(inst);
  if (!parent) inst.nodes = node.nodeType === 11 ? [...node.childNodes] : [node];
  return node;
}
function build(inst) {
  const prev = CURRENT; CURRENT = inst; inst.i = 0; inst.k = 0;
  let out; try { out = inst.type(inst.props); } finally { CURRENT = prev; }
  return out instanceof Node ? out : document.createTextNode(String(out ?? ''));
}
function update(root) {
  const fresh = build(root);
  const next = fresh.nodeType === 11 ? [...fresh.childNodes] : [fresh];
  const live = root.nodes.filter((n) => n.isConnected);
  if (!live.length) return;
  const parent = live[0].parentNode, after = live[live.length - 1].nextSibling;
  const out = [];
  next.forEach((n, i) => { if (live[i]) out.push(morph(live[i], n)); else { parent.insertBefore(n, after); out.push(n); } });
  live.slice(next.length).forEach((n) => n.remove());
  root.nodes = out;
}
// The live node made to match the fresh one, kept when it is the same kind of element. Returns the node that stays.
function morph(live, fresh) {
  if (live.nodeType !== fresh.nodeType || (live.nodeType === 1 && (live.tagName !== fresh.tagName || live.namespaceURI !== fresh.namespaceURI))) { live.replaceWith(fresh); return fresh; }
  if (live.nodeType !== 1) { if (live.nodeValue !== fresh.nodeValue) live.nodeValue = fresh.nodeValue; return live; }
  for (const a of [...live.attributes]) if (!fresh.hasAttribute(a.name) && !a.name.startsWith('data-dse')) live.removeAttribute(a.name);
  for (const a of [...fresh.attributes]) if (live.getAttribute(a.name) !== a.value) { live.setAttribute(a.name, a.value); if (a.name === 'value' && 'value' in live) live.value = a.value; }
  if ('checked' in live) live.checked = fresh.hasAttribute('checked');
  live.__on = fresh.__on || {};
  for (const t of Object.keys(live.__on)) listen(live, t);
  const lk = [...live.childNodes], fk = [...fresh.childNodes];
  fk.forEach((n, i) => { if (lk[i]) morph(lk[i], n); else live.appendChild(n); });
  lk.slice(fk.length).forEach((n) => n.remove());
  return live;
}
export const useState = (v) => {
  const inst = CURRENT;
  if (!inst) return [typeof v === 'function' ? v() : v, () => {}];
  const i = inst.i++;
  if (!(i in inst.hooks)) inst.hooks[i] = typeof v === 'function' ? v() : v;
  return [inst.hooks[i], (x) => { const nx = typeof x === 'function' ? x(inst.hooks[i]) : x; if (Object.is(nx, inst.hooks[i])) return; inst.hooks[i] = nx; update(inst.root); }];
};
const keep = (make) => { const inst = CURRENT; if (!inst) return make(); const i = inst.i++; if (!(i in inst.hooks)) inst.hooks[i] = make(); return inst.hooks[i]; };
export const useReducer = (r, init) => { const [s, set] = useState(init); return [s, (a) => set((x) => r(x, a))]; };
export const useEffect = () => {}; export const useLayoutEffect = () => {}; export const useRef = (v) => keep(() => ({ current: v ?? null }));
export const useMemo = (f) => f(); export const useCallback = (f) => f; export const useId = () => keep(() => ':r' + (IDS++).toString(36) + ':');
export const forwardRef = (f) => (p) => f(p, null); export const memo = (f) => f;
export const createContext = (v) => ({ Provider: ({ children }) => children, _v: v }); export const useContext = (c) => c?._v;
export default { createElement, Fragment, useState, useReducer, useEffect, useLayoutEffect, useRef, useMemo, useCallback, useId, forwardRef, memo, createContext, useContext };
`;

// TypeScript: the project's own, else a global npm folder's (found without npm on the PATH too). null when neither is there, and one that cannot read
// JSX (version 7) counts as not there, so a project that has it keeps its components read through the global one.
// Only the project's own when DESIGN_SYSTEM_ENGINE_TYPESCRIPT=project (project-typescript.mjs).
const tsCache = new Map();
export function loadTypeScript(ROOT) {
  const key = `${ROOT}|${projectTypeScriptOnly()}`;
  if (tsCache.has(key)) return tsCache.get(key);
  let ts = null;
  const own = () => { const req = createRequire(join(ROOT, 'package.json')); const at = req.resolve('typescript'); if (projectTypeScriptOnly() && !withinProject(ROOT, at)) throw new Error('not the project\'s'); return req(at); };
  const global = () => machineTypeScript();
  for (const load of projectTypeScriptOnly() ? [own] : [own, global]) {
    try { const got = load(); if (usableTypeScript(got)) { ts = got; break; } } catch { /* not there */ }
  }
  tsCache.set(key, ts);
  return ts;
}

export const CODE_EXT = ['.jsx', '.tsx', '.js', '.ts', '.mjs'];
const walk = (dir, out = []) => {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return out; }   // a folder that cannot be opened holds nothing here
  for (const e of entries) {
    if (/^(node_modules|\.git|\.design-system-engine-out|\.claude|contracts|figma-mcp|dist|build)$/.test(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
};

// One project file as a browser module; its local imports become other modules of the same page.
export function transpile(src, file, ts) {
  const code = src
    .replace(/^\s*import\s+(\w+)\s+from\s+['"]([^'"]+\.module\.(css|scss))['"];?/gm, (_, n) => `const ${n} = new Proxy({}, { get: (_t, k) => String(k) });`)
    .replace(/^\s*import\s+['"][^'"]+\.(css|scss)['"];?/gm, '')
    .replace(/^\s*import\s+[^;]*?from\s+['"][^'"]+\.(css|scss|svg|png)['"];?/gm, '');
  const out = ts.transpileModule(code, { fileName: file, compilerOptions: { jsx: ts.JsxEmit.React, jsxFactory: '__h', jsxFragmentFactory: '__F', target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText;
  return `import { createElement as __h, Fragment as __F } from '/__react.js';\n${out.replace(/from\s+['"](react|react\/jsx-runtime)['"]/g, "from '/__react.js'")}`;
}

// The file an import leads to, as a bundler finds it: the file itself, the same name with its extension, or the index
// file of the folder it names (../Text, .). null when none is there.
export function moduleFile(p) {
  const isFile = (f) => { try { return statSync(f).isFile(); } catch { return false; } };
  return [p, ...CODE_EXT.map((e) => p + e), ...CODE_EXT.map((e) => join(p, 'index' + e))].find(isFile) ?? null;
}

// Serve a project: its CSS as is, its code turned into modules, the stand-in for React, and the pages given
// ({ '/__page.html': html | () => html }). A file that is not there or cannot be read is answered as such and named in
// unread, so it costs the components that import it and never the run. Resolves { server, port, close, unread }.
export function serveProject(dir, pages = {}, ts = loadTypeScript(dir)) {
  const unread = new Map();   // the file's path from the project's root → why it was not read
  const why = (e) => String(e?.message ?? e).split('\n')[0].split(/, \w+ '/)[0];
  const answer = (req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (url === '/__react.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(REACT_SHIM); }
    if (pages[url] != null) { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(typeof pages[url] === 'function' ? pages[url]() : pages[url]); }
    const at = join(dir, url), p = moduleFile(at), named = slashed(relative(dir, p ?? at));
    if (!at.startsWith(dir)) { res.writeHead(404); return res.end(); }
    // A picture that is not there (the icon a browser asks every page for) keeps no component from being drawn.
    if (!p) { if (req.headers['sec-fetch-dest'] !== 'image') unread.set(named, 'no file there'); res.writeHead(404); return res.end(); }
    let body;
    try { body = readFileSync(p); } catch (e) { unread.set(named, why(e)); res.writeHead(404); return res.end(); }
    if (CODE_EXT.includes(extname(p))) {
      let js;
      try { js = transpile(body.toString('utf8'), p, ts); } catch (e) { unread.set(named, why(e)); res.writeHead(500); return res.end(); }   // why is in unread, never in the answer
      // Each import by the file it leads to, so a file two others import by two names is one module on the page.
      js = js.replace(/(from\s+|import\s*\(\s*|import\s+)['"](\.{1,2}(?:\/[^'"]*)?)['"]/g, (m, a, spec) => { const to = resolve(dirname(p), spec); return `${a}'/${slashed(relative(dir, moduleFile(to) ?? to))}'`; });
      res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(js);
    }
    res.writeHead(200, { 'content-type': /\.css$/.test(p) ? 'text/css' : 'application/octet-stream' });
    res.end(body);
  };
  const server = createServer((req, res) => {
    try { answer(req, res); } catch (e) { unread.set(String(req.url), why(e)); if (!res.headersSent) res.writeHead(500); res.end(); }
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({ server, port: server.address().port, close: () => server.close(), unread })));
}

// The project's stylesheets, as <link>s for a served page.
export const cssLinks = (dir) => walk(dir).filter((p) => /\.css$/.test(p)).map((p) => `<link rel="stylesheet" href="/${slashed(relative(dir, p))}">`).join('\n');

// ── What to render: each component in its Figma variants ──────────────────────────────────────────────────────
// A prop as Figma names it and as code writes it (State and state; True as true). Interaction states (Hover, Pressed,
// Focus) are what the browser does, not props, so they are not rendered as variants.
const INTERACTION = /^(hover(ed)?|press(ed)?|active|focus(ed)?|focus-visible|idle|rest|default)$/i;
const clean = (k) => String(k).replace(/#[\d:]+$/, '').trim();
export function propsOf(figma) {
  const out = {};
  for (const [k0, v] of Object.entries(figma)) {
    const k = clean(k0);
    const val = v === 'True' ? true : v === 'False' ? false : v;
    out[k] = val; out[k.charAt(0).toLowerCase() + k.slice(1).replace(/\s+(\w)/g, (_, c) => c.toUpperCase())] = val;
  }
  return out;
}
// entry: the component-props snapshot's entry. → [{ label, props }], the default first, then each other value of each
// variant prop and each on/off prop flipped, at most `max` (ds-config.json → a11y.maxVariants, 16 by default).
// A state a variant can be in (Disabled, Selected, Loading) starts off in the default case, wherever Figma's default
// variant sits, a yes/no property and an axis of states alike: the component is shown as it is first met, its states
// as cases of their own.
export const STATE_PROP = /^(is)?(disabled|selected|checked|pressed|error|invalid|loading|readonly|read-?only|active|open|expanded|skeleton)$/i;
// example: the one the design team placed in Figma (figma-examples.mjs): its words and icons (its text properties and
// its instance swaps, by the name of what they show) open every case in place of Figma's placeholders.
export function harnessCases(entry = {}, max = 16, example = null) {
  const defs = Object.entries(entry.properties ?? {});
  const base = {};
  for (const [k, d] of defs) if (d.type !== 'INSTANCE_SWAP') base[k] = d.defaultValue;
  const said = example?.props ?? {};
  for (const [k, d] of defs) {
    const v = said[clean(k)];
    if ((d.type === 'TEXT' || d.type === 'INSTANCE_SWAP') && typeof v === 'string' && v.trim()) base[k] = v;
  }
  for (const [k, d] of defs) {
    const off = (d.variantOptions ?? []).find((o) => /^(false|off|no)$/i.test(String(o)));
    if (d.type === 'VARIANT' && off !== undefined && STATE_PROP.test(clean(k).replace(/\s+/g, ''))) base[k] = off;
    // A state axis whose Figma default is a state it is brought into (state=disabled first in the set): it starts at
    // rest too, on its resting option (default, rest, idle), else the first option that is no such state.
    else if (d.type === 'VARIANT' && STATE_PROP.test(String(base[k]))) {
      const opts = (d.variantOptions ?? []).map(String);
      const rest = opts.find((o) => /^(default|rest|idle|enabled|normal)$/i.test(o)) ?? opts.find((o) => !STATE_PROP.test(o) && !INTERACTION.test(o));
      // At work is where a progress or a task starts, beside how it can end (Success, Error): no state it is brought into.
      const starts = /^active$/i.test(String(base[k])) && !opts.some((o) => /^(default|rest|idle|enabled|normal|inactive)$/i.test(o));
      if (rest !== undefined && !starts) base[k] = rest;
    }
  }
  const cases = [{ label: 'default', props: propsOf(base) }];
  for (const [k, d] of defs) {
    if (d.type === 'VARIANT') for (const o of d.variantOptions ?? []) { if (String(o) !== String(base[k]) && !INTERACTION.test(o)) cases.push({ label: `${clean(k)}=${o}`, props: propsOf({ ...base, [k]: o }) }); }
    else if (d.type === 'BOOLEAN') cases.push({ label: `${clean(k)}=${!d.defaultValue}`, props: propsOf({ ...base, [k]: !d.defaultValue }) });
  }
  return cases.slice(0, max);
}

// A property whose value is written only while another one is on (its Code Connect file writes alignment only with
// fullWidth): each of its values drawn with that one on too, so the Playground shows the two together as the component
// draws them, never a value drawn where the code ignores it. base: the default case's props. connect: the Code Connect
// readings (code-connect-map.mjs). → [{ label, props }]
export function decidedCases(entry = {}, base = {}, connect = []) {
  const defs = Object.fromEntries(Object.entries(entry.properties ?? {}).map(([k, d]) => [clean(k), d]));
  const onOff = (d) => d?.type === 'BOOLEAN' || (d?.type === 'VARIANT' && (d.variantOptions ?? []).length === 2 && d.variantOptions.every((o) => /^(true|false)$/i.test(String(o))));
  const out = [], seen = new Set();
  for (const v of (connect ?? []).filter((p) => p.role === 'value' && p.code && !p.event)) {
    const q = defs[clean(v.figma)];
    if (q?.type !== 'VARIANT' || onOff(q)) continue;
    for (const c of connect.filter((p) => p.role === 'condition' && p.code === v.code && p.figma !== v.figma && p.equals == null && !p.unclear && (!p.of || p.of.includes(v.figma)))) {
      const d = defs[clean(c.figma)];
      if (!onOff(d)) continue;
      const on = d.type === 'BOOLEAN' ? !c.negated : String(!c.negated);
      if (String(base[clean(c.figma)]) === String(on)) continue;   // on already in every case
      for (const o of q.variantOptions ?? []) {
        const label = `${clean(v.figma)}=${o}, ${clean(c.figma)}=${on}`;
        if (!seen.has(label)) { seen.add(label); out.push({ label, props: propsOf({ ...base, [clean(c.figma)]: on, [clean(v.figma)]: o }) }); }
      }
    }
  }
  return out;
}

// ── A code prop Figma has no prop for ─────────────────────────────────────────────────────────────────────────────
// Which of Figma's props stands for a code prop: the same name, Figma's with what it holds after it (labelContent for
// label, iconContent for icon), or the one Figma name a code name ends with (size for buttonSize). → its key, or null.
const squashName = (k) => String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
export function figmaPropFor(figmaKeys = [], codeName, codeNames = [codeName]) {
  const c = squashName(codeName);
  const same = figmaKeys.find((k) => squashName(k) === c) ?? figmaKeys.find((k) => squashName(k).replace(/(content|text|value|swap)$/, '') === c);
  if (same) return same;
  const tail = figmaKeys.filter((k) => squashName(k).length > 2 && c.endsWith(squashName(k)) && !codeNames.some((o) => squashName(o) === squashName(k)));
  return new Set(tail.map(squashName)).size === 1 ? tail[0] : null;
}
// What a prop does to how it behaves, never to how it looks (allowEventPropagation, onClick): not a case of its own.
export const TELEPORT_PROP = /disabl\w*teleport|teleport\w*(disabled|off)/i;
export const BEHAVIOUR_PROP = /teleport|propagation|^focus|^auto-?focus$|^on[A-Z]|handler|callback|^emit|event|^v-?model$|^model(value)?$/i;
// The cases the code's own props add to Figma's, for each prop Figma has none for: an on/off one turned the other
// way, each other value its code lists, each from Figma's default case. api: textComponentApi(). → [{ label, props }]
// entry: the component's Figma properties, so an option only the code lists of a prop both have (a size Figma has no
// variant of) is a case too.
// connect: what its Code Connect file pairs, so an option only the code has (error, of status) is named as its control is,
// by Figma's property (state).
export function codeCases(base = {}, api = {}, max = 8, entry = null, connect = []) {
  const names = Object.keys(api.props ?? {}), out = [];
  // A component that teleports itself away (a modal over the window), drawn in place by default: once as it opens,
  // teleported, so the page can open it over the window as a product does.
  for (const p of names) if (TELEPORT_PROP.test(p) && /^boolean$/.test(api.props[p].type ?? '')) out.push({ label: 'opened', props: { ...base, [p]: false } });
  for (const [p, d] of Object.entries(api.props ?? {})) {
    if (BEHAVIOUR_PROP.test(p)) continue;
    // Where a slot goes (Figma's Content) is no value of a prop's, however its name ends (widthFitContent).
    const keys = Object.keys(base).filter((k) => !(base[k] && typeof base[k] === 'object'));
    const said = (connect ?? []).find((x) => x.role === 'value' && x.code === p && !x.event && !x.derived), key = said && keys.find((k) => squashName(k) === squashName(clean(said.figma)));
    // One its file gives to another prop (Size, for shelfSize) is that prop's, never buttonSize's too.
    const free = keys.filter((k) => !(connect ?? []).some((x) => x.role === 'value' && x.code && x.code !== p && names.includes(x.code) && squashName(clean(x.figma)) === squashName(k)));
    const at = key ?? figmaPropFor(free, p, names);
    if (at) {
      const variants = Object.entries(entry?.properties ?? {}).find(([k]) => squashName(clean(k)) === squashName(at))?.[1]?.variantOptions;
      // Figma's 2, under Style, is the code's style2; one its file gives a word of the code's (success as positive) is that word's.
      // Or a word of the code's its file writes for one of them alone (state="positive", for Success).
      const wrote = (connect ?? []).filter((x) => x.role === 'condition' && x.code === p && x.equals != null && x.fixed != null && !x.negated && squashName(clean(x.figma)) === squashName(at));
      const theirs = variants?.flatMap((o) => [o, `${at}${o}`, key ? said.values?.[o] : null, ...wrote.filter((x) => squashName(x.equals) === squashName(o)).map((x) => x.fixed)]).filter((o) => o != null).map(squashName);
      // What a case gives of the code's own name, which Figma has no property for, is the code's: each of its other options is drawn.
      if (at === p && entry?.properties && !variants && (d.options ?? []).length > 1 && !Object.keys(entry.properties).some((k) => squashName(clean(k)) === squashName(p))) { for (const o of d.options) if (squashName(o) !== squashName(base[p])) out.push({ label: `${p}=${o}`, props: { ...base, [p]: o } }); continue; }
      // A switch that shares Figma's property with another (seconds, shown with the clock) has a control of its own: drawn each way.
      if (/^boolean$/.test(d.type ?? '') && squashName(at) !== squashName(p) && names.some((o) => o !== p && (squashName(o) === squashName(at) || (key && (connect ?? []).some((x) => x.role === 'value' && x.code === o && squashName(clean(x.figma)) === squashName(at)))))) for (const v of [true, false]) out.push({ label: `${p}=${v}`, props: { ...base, [p]: v } });
      // A switch of Figma's (Show left button) is no value of a choice the code spells out (leftButtonType): each other option is drawn.
      if (squashName(at) !== squashName(p) && typeof base[at] === 'boolean' && (d.options ?? []).filter((o) => !/^(true|false)$/i.test(String(o))).length > 1) { for (const o of d.options) if (base[p] == null || squashName(o) !== squashName(base[p])) out.push({ label: `${p}=${o}`, props: { ...base, [p]: o } }); continue; }
      if (theirs && d.options?.length && (key || d.options.some((o) => theirs.includes(squashName(o))))) for (const o of d.options) if (!theirs.includes(squashName(o))) out.push({ label: `${at}=${o}`, props: { ...base, [at]: o } });
      continue;
    }
    if (/^boolean$/.test(d.type ?? '')) { const v = String(d.default) !== 'true'; out.push({ label: `${p}=${v}`, props: { ...base, [p]: v } }); }
    // With no default written, no option is the one it opens on: each is drawn.
    else if ((d.options ?? []).length > 1) for (const o of d.options) if (d.default == null || String(o) !== String(d.default)) out.push({ label: `${p}=${o}`, props: { ...base, [p]: o } });
  }
  return out.slice(0, max);
}

// The most cases a component is drawn in for its page: every option its controls offer, one at a time, never only the
// first few the accessibility check tries (a11y.maxVariants), so no choice shows the drawing before it.
export const PAGE_CASES = 256;
// Where a component has more cases than are drawn, a prop whose own options would fill them all (a name out of two hundred)
// waits for the others: each of theirs is drawn first, and it takes what room is left.
export function roomForEach(cases = [], max = PAGE_CASES) {
  if (cases.length <= max) return cases;
  const of = (c) => String(c.label).split('=')[0], count = new Map();
  for (const c of cases) count.set(of(c), (count.get(of(c)) ?? 0) + 1);
  const long = (c) => count.get(of(c)) >= max - 1;
  return [...cases.filter((c) => !long(c)), ...cases.filter(long)].slice(0, max);
}
// A drawing with the ids its framework makes up as it draws (React's useId, Vue's) said alike: two drawings that differ only
// in those are the same drawing.
export const withoutMadeIds = (markup) => String(markup ?? '').replace(/(?:«r[0-9a-z]+»|:r[0-9a-z]+:|_r_[0-9a-z]+_|\bv-\d+(?:-\d+)+\b)/g, '_id_');
// A number that says only how long something waits (a tooltip's delay) changes nothing a drawing can show.
export const WAIT_PROP = /(?:delay|wait|duration|timeout|interval|debounce|throttle)(?:Ms|Time)?$|Ms$/i;
// The numbers a number prop is drawn with beside its own: none, one, and two and three figures long.
export const NUMBERS = [0, 1, 10, 100];
// A number names no values: a few of different lengths, asked for after every other option, and what they draw says whether
// they are a choice (numberControl). One the team documents values for is an option like any other. In every framework.
export function numberCases(base = {}, api = {}) {
  return Object.entries(api.props ?? {}).filter(([p, d]) => d.type === 'number' && !(d.options ?? []).length && !d.composes && !BEHAVIOUR_PROP.test(p) && !WAIT_PROP.test(p))
    .flatMap(([p, d]) => NUMBERS.filter((n) => n !== Number(base.give?.[p] ?? base.props?.[p] ?? d.default ?? NaN)).map((n) => ({ label: `${p}=${n}`, props: { ...base.props, [p]: n }, ...(base.give ? { give: { ...base.give, [p]: n } } : {}) })));
}
// The options the code lists that no case has drawn yet (a size Figma has no variant of, a switch only the code has), each
// from the default case. Read once each case has what it gives the code (give), so Large drawn as lg is lg drawn. Each is
// named as its control is: by Figma's property where Code Connect or its name says it is the same one.
export function optionCases(cases = [], api = {}, connect = [], max = PAGE_CASES, { told = () => false } = {}) {
  const base = cases[0], names = Object.keys(api.props ?? {}), out = [], unnamed = [];
  if (!base?.give) return out;
  const own = cases.filter((c) => !c.aside && !c.bare && c.give);
  for (const [p, d] of Object.entries(api.props ?? {})) {
    if (d.composes || TELEPORT_PROP.test(p) || BEHAVIOUR_PROP.test(p)) continue;
    if (d.type === 'number' && !(d.options ?? []).length) continue;   // numberCases
    // One with no type written and a yes or a no to start with (an Angular @Input() tall = false) is a switch too.
    const onOff = d.type === 'boolean' || (d.type == null && typeof d.default === 'boolean'), options = onOff ? [true, false] : (d.options ?? []).length > 1 ? d.options : [];
    const have = new Set(own.map((c) => c.give[p] ?? d.default ?? (onOff ? false : null)).filter((v) => v !== null).map(String));   // one never given is no option's, not even of one named undefined
    // One a switch of Figma's sets to a word of its own (orientation, by Horizontal) may be offered as the code's own
    // choice: its other options are drawn under its own name too.
    if (!onOff && (connect ?? []).some((x) => x.role === 'condition' && x.code === p && x.fixed != null)) { have.clear(); have.add(String(base.give[p] ?? d.default ?? '')); }
    const said = onOff ? null : (connect ?? []).find((x) => x.role === 'value' && x.code === p && !x.event && !x.derived)?.figma;
    const key = onOff ? p : said ? clean(said) : figmaPropFor(Object.keys(base.props), p, names) ?? p;
    for (const o of options) if (!have.has(String(o))) out.push({ label: `${key}=${o}`, props: { ...base.props, [key]: o }, give: { ...base.give, [p]: o } });
    // Given to the first case and named by none (a story can draw it with another): it has its own too, after the rest.
    // So does the code's own default, where a story writes the prop (told): the story can start it elsewhere.
    const given = base.give[p] ?? (told(p) ? d.default ?? (onOff ? false : null) : null);
    if (given != null && options.some((o) => String(o) === String(given)) && !own.some((c) => key in c.props && String(c.give[p]) === String(given))) { const v = options.find((o) => String(o) === String(given)); unnamed.push({ label: `${key}=${given}`, props: { ...base.props, [key]: v }, give: { ...base.give, [p]: v } }); }
  }
  const more = roomForEach([...out, ...unnamed, ...numberCases(base, api)], Math.max(0, max - own.length));
  wordsBeside([...cases.filter((c) => !c.bare && c.give), ...more], api);   // two chosen together as well: the same words, the same number
  return more;
}
// A switch the code leaves off and a story turns on (told: the story writes it) is drawn on: its other side is drawn too,
// where Figma has none of the component. → cases
export function offCases(cases = [], api = {}, told = () => false, max = PAGE_CASES) {
  const base = cases[0]; if (!base) return [];
  return Object.entries(api.props ?? {}).filter(([p, d]) => d.type === 'boolean' && String(d.default ?? 'false') !== 'true' && !d.composes && !TELEPORT_PROP.test(p) && !BEHAVIOUR_PROP.test(p) && told(p) && !cases.some((c) => c.props?.[p] === false))
    .map(([p]) => ({ label: `${p}=false`, props: { ...base.props, [p]: false } })).slice(0, Math.max(0, max - cases.length));
}
// A switch that has words of its own beside it (invalid and invalidText, warn and warnText) shows nothing to read when it
// is turned on without them: each case that turns one on is given its words, named after the prop, so the look is whole
// and the words are there to edit. What the case already gives stays.
export function wordsBeside(cases = [], api = {}) {
  const names = Object.keys(api.props ?? {});
  for (const n of names) {
    if (api.props[n].type !== 'boolean') continue;
    // A number whose own comment says this switch needs it (maxCount, for enableCounter): one is given with it.
    const count = names.find((k) => api.props[k].type === 'number' && new RegExp(`(?<![\\w$])${n}(?![\\w$])`).test(api.props[k].description ?? ''));
    if (count) for (const c of cases) if (c.give?.[n] === true && c.give[count] == null) c.give = { ...c.give, [count]: 100 };
    const words = names.find((k) => /^(text|message)$/.test(squashName(k).slice(squashName(n).length)) && squashName(k).startsWith(squashName(n)));
    if (!words || (api.props[words].type && api.props[words].type !== 'string') || api.props[words].options?.length) continue;
    for (const c of cases) if (c.give?.[n] === true && (c.give[words] == null || c.give[words] === '')) c.give = { ...c.give, [words]: words.replace(/([a-z\d])([A-Z])/g, '$1 $2').toLowerCase().replace(/^./, (x) => x.toUpperCase()) };
  }
}

// Whether a declared prop is read from this name (buttonSize from size).
const figmaTaken = (k, given, declared) => declared.some((d) => { const at = figmaPropFor(given, d, declared); return at != null && squashName(at) === squashName(k); });
// A case's props as the component's code takes them: each by the name its code declares (Words, acmeWords as words),
// its value as the code's own option spells it (Large as large), and Figma's spelling of a name left out, so nothing the
// code never declared lands on the element it draws. A component that declares nothing is given the case as it is.
// connect: what its Code Connect file says of each Figma property (code-connect-map.mjs). It comes first: Style=Primary is
// kind="primary" where the file says so, though the code also takes a style. children: whether words written between the
// component's tags are handed over as its children (React).
// A prop that takes a number is given none of Figma's words (1–10 of 40 items): it would count with them and write NaN.
export function asCode(props = {}, api = {}, connect = [], { children = false } = {}) {
  const out = inCode(props, api, connect, children);
  for (const [k, v] of Object.entries(out)) if (typeof v === 'string' && v.trim() && isNaN(Number(v)) && api.props?.[k]?.type === 'number' && !api.props[k].options?.length) delete out[k];
  return out;
}
function inCode(props, api, connect, children) {
  if (!connect.length) return { ...byName(props, api) };
  const read = (figma) => { const k = Object.keys(props).find((x) => x === figma) ?? Object.keys(props).find((x) => squashName(x) === squashName(figma)); return k === undefined ? undefined : props[k]; };
  const isOn = (c) => {
    const v = read(c.figma);
    const on = c.equals != null ? String(v) === String(c.equals) : c.values ? c.values[v] != null : !(v === undefined || v === false || v === '' || v === null);
    return on !== !!c.negated;
  };
  const mapped = {};
  for (const p of connect) {
    const v = read(p.figma);
    if (p.role !== 'value' || !p.code || p.event || p.unclear || p.derived || p.kind === 'instance' || p.kind === 'instanceswap' || v === undefined || /\./.test(p.code)) continue;
    if (p.code === 'default' && !p.slot && !api.props?.default) continue;
    if (p.slot && !(children && p.code === 'default' && p.kind === 'string')) continue;
    if (!connect.filter((c) => c.role === 'condition' && !c.unclear && c.code === p.code && c.figma !== p.figma && (!c.of || c.of.includes(p.figma))).every(isOn)) continue;
    const own = api.props?.[p.code];
    // One chosen beside another (Position, whose Top is top-start by Alignment).
    let to = p.by?.values[v]?.[read(p.by.figma)] ?? (p.values ? p.values[v] : v);
    // An option its file leaves out, which the code has by its own word for that size (Extra small as xs).
    if (to === undefined && p.values && own?.options?.length) to = own.options.find((o) => sizeGroup(v) && sizeGroup(o) === sizeGroup(v));
    if (to === undefined || (p.kind === 'enum' && !p.values && !(own?.options ?? []).includes(v))) continue;
    if (p.values && /^(true|false)$/.test(String(to)) && !(own?.options ?? []).includes(to)) to = String(to) === 'true';
    if (typeof to === 'boolean') { if (p.negated) to = !to; if (own?.options?.length || (own?.type && own.type !== 'boolean')) continue; }
    // A word its file writes that is none of the code's own (start, where the code has top-start and bottom-start) sets nothing.
    if (p.values && typeof to === 'string' && own?.options?.length > 1 && own.type !== 'string' && own.options.every((o) => typeof o === 'string') && !own.options.includes(to)) continue;
    // Two properties that each turn one switch on (hideLabel, by either of them): on when either says so.
    if (to === false && mapped[p.code] === true) continue;
    mapped[p.slot ? 'children' : p.code] = to;
  }
  // Words the file writes itself while a property is on, or off (orientation="horizontal" for Horizontal).
  for (const c of connect) if (c.role === 'condition' && c.fixed != null && c.code && !c.slot && !c.unclear && !(c.code in mapped) && c.code in (api.props ?? {}) && read(c.figma) !== undefined && isOn(c) && connect.filter((x) => x.code === c.code && x.role === 'condition').length === 1) mapped[c.code] = c.fixed;
  // The rest by name: what the file does not speak of, and a prop the case sets in the code's own words.
  const spoken = new Set(connect.flatMap((c) => [c.figma, c.by?.figma]).filter(Boolean).map(squashName));
  const rest = Object.fromEntries(Object.entries(props).filter(([k, v]) => !spoken.has(squashName(k)) || (k in (api.props ?? {}) && Object.entries(props).some(([o, x]) => o !== k && squashName(o) === squashName(k) && x !== v))));
  // A name that only looks like one the file speaks of (Label, for a hideLabel it reads from Value) never takes its place.
  const named = byName(rest, api);
  // Nor does Figma's own property written in the code's casing (Tile words as tileWords, which the file reads from Shelf words).
  const recased = (k) => Object.entries(props).some(([o, x]) => o !== k && squashName(o) === squashName(k) && x === props[k]);
  for (const k of Object.keys(mapped)) if (!(k in rest) || recased(k)) delete named[k];
  // Nor one Figma has by the same name (Kind) where the file hands that prop another of its properties (Look, as kind).
  for (const k of Object.keys(named)) if (recased(k) && connect.some((c) => c.role === 'value' && c.code === k && squashName(c.figma) !== squashName(k)) && !connect.some((c) => c.code === k && squashName(c.figma) === squashName(k))) delete named[k];
  return { ...mapped, ...named };
}
// The props a case leaves out on purpose: its Code Connect file writes each only while a property is on, or for an option
// this case is not at (a helper's words, with its switch off). A story's own value never puts one back.
export function leftOut(props = {}, api = {}, connect = [], give = {}) {
  const read = (figma) => { const k = Object.keys(props).find((x) => x === figma) ?? Object.keys(props).find((x) => squashName(x) === squashName(figma)); return k === undefined ? undefined : props[k]; };
  const decided = (connect ?? []).filter((c) => c.code && !c.slot && !c.event && !c.unclear && !c.derived && read(c.figma) !== undefined && (c.role === 'condition' || (c.role === 'value' && c.values)));
  return [...new Set(decided.map((c) => c.code))].filter((k) => k in (api.props ?? {}) && !(k in give) && !api.props[k].required);
}
// What an element takes though no component declares it: handed on with the rest of its props.
const NATIVE = /^(placeholder|value|href|title|name|alt|id|disabled|checked|required|readOnly|open|hidden|selected|multiple)$/;
function byName(props, api) {
  const declared = Object.keys(api.props ?? {});
  if (!declared.length) return props;
  const out = { ...props }, given = Object.keys(props);
  // Figma's name in the code's casing (Alignment as alignment) that the code does not declare: a word for no prop.
  for (const k of given) if (!declared.includes(k) && /^(string|boolean)$/.test(typeof props[k]) && !NATIVE.test(k) && given.some((o) => o !== k && /^[A-Z]|\s/.test(o) && squashName(o) === squashName(k)) && !declared.some((d) => squashName(d) === squashName(k)) && !figmaTaken(k, given, declared)) delete out[k];
  for (const d of declared) {
    const like = given.filter((k) => squashName(k) === squashName(d));
    const at = like.includes(d) ? d : like[0] ?? figmaPropFor(given, d, declared);
    if (at == null || out[at] === undefined) continue;
    // A yes or a no is no component (Icon=true for renderIcon): given one, React draws nothing at all.
    if ((d !== at ? typeof out[at] === 'boolean' : out[at] === true) && api.props[d]?.holds?.kind === 'component') { for (const k of given) if (squashName(k) === squashName(at)) delete out[k]; continue; }
    // By the same word, else by the code's own word for that size (Extra small as xs).
    const v = out[at], all = api.props[d]?.options ?? [], own = all.find((o) => squashName(o) === squashName(v)) ?? (typeof v === 'string' && sizeGroup(v) ? all.find((o) => sizeGroup(o) === sizeGroup(v)) : undefined);
    for (const k of like) delete out[k];
    // A word of Figma's that is none of the code's own (Start, where the code has top-start and bottom-start) sets nothing.
    if (own === undefined && (d !== at || given.some((o) => o !== d && /^[A-Z]|\s/.test(o) && squashName(o) === squashName(d) && props[o] === v)) && typeof v === 'string' && all.length > 1 && all.every((o) => typeof o === 'string') && api.props[d].type !== 'string') continue;
    out[d] = own ?? v;
  }
  for (const k of Object.keys(out)) if (/^[A-Z]|\s/.test(k) && !declared.includes(k)) delete out[k];
  return out;
}

// The options of a component its own Code Connect file writes on another one it holds (the size of a date picker, on the
// field inside it): what each choice sets there. Only one that no prop of the component itself says. An option the file
// says nothing of is left out, save the one that takes a switch away (Style=Line, where Contained writes contained).
// parts: the readings kept apart by the inner component's tag (code-connect-template.mjs).
// → { choices: [{ label, type, tag, rest, sets: { option: { prop: value, or null for one taken away } },
//     own: the options its own props say } ], texts: [{ label, tag, prop, words, onlyWith? }], words: { tag: { prop: Figma's
//     words } }, reads: { tag: [prop] }, attrs: { tag: { prop: the attribute it is written as } } } | null
/** @param {any} entry @param {any[]} parts @param {any[]} connect @param {any} api @param {any} base */
export function innerOptions(entry = {}, parts = [], connect = [], api = {}, base = null) {
  const usable = (parts ?? []).filter((p) => p.part && p.code && !p.slot && !p.event && !p.unclear && !p.derived && /^[A-Za-z_][\w-]*$/.test(p.code));
  if (!usable.length) return null;
  // Said by the component itself: a prop of its own by that name, or one its file writes the property to. One written to its
  // own only for some of its options (State, whose Read-only is readonly) keeps those, and the rest go to the one inside.
  const names = new Set(Object.keys(api?.props ?? {}).map(squashName)), ownOf = (label) => (connect ?? []).filter((p) => p.code && squashName(p.figma) === squashName(label));
  const optionOwn = (label, o) => ownOf(label).some((p) => (p.equals != null ? String(p.equals) === String(o) : p.values ? p.values[o] != null : true));
  const at = base ?? harnessCases(entry, 1)[0]?.props ?? {}, choices = [], texts = [], words = {}, reads = {}, attrs = {};
  for (const p of usable) { if (!(reads[p.part] ??= []).includes(p.code)) reads[p.part].push(p.code); if (p.attr) (attrs[p.part] ??= {})[p.code] = p.attr; }
  for (const [k, d] of Object.entries(entry.properties ?? {})) {
    const label = clean(k), mine = usable.filter((p) => squashName(p.figma) === squashName(label)); if (!mine.length || names.has(squashName(label)) || ownOf(label).some((p) => p.equals == null && !p.values)) continue;
    const tag = mine[0].part, here = usable.filter((p) => p.part === tag), codes = [...new Set(mine.filter((p) => p.part === tag).map((p) => p.code))];
    const given = (v) => { const out = asCode({ ...at, [label]: v }, {}, here); for (const p of mine) if (p.part === tag && p.bare && (String(v) === String(p.equals)) !== !!p.negated) out[p.code] = true; return Object.fromEntries(codes.map((c) => [c, out[c] ?? null])); };
    if (d.type === 'TEXT') {
      const p = mine.find((x) => x.part === tag && x.role === 'value'); if (!p) continue;
      const by = here.filter((x) => x.role === 'condition' && x.code === p.code && x.figma !== p.figma && x.equals == null && (!x.of || x.of.includes(p.figma)));
      const said = at[label] ?? d.defaultValue, now = given(said)[p.code];
      texts.push({ label, tag, prop: p.code, words: String(said ?? ''), ...(by.length ? { onlyWith: by.map((x) => ({ label: clean(x.figma), on: !x.negated })) } : {}) });
      if (typeof now === 'string' && now.trim()) (words[tag] ??= {})[p.code] ??= now;
    } else if (d.type === 'BOOLEAN' || d.type === 'VARIANT') {
      const options = d.type === 'BOOLEAN' ? [false, true] : (d.variantOptions ?? []).filter((o) => !INTERACTION.test(o) || String(o) === String(at[label])), sets = {};
      const all = options.map((o) => [String(o), given(o)]), says = (s) => Object.values(s).some((v) => v !== null), some = all.filter(([, s]) => says(s));
      // Its choices that write a switch: the one the file leaves out is that switch taken away. Of several, the one Figma rests at.
      const switches = some.length > 0 && some.every(([, s]) => Object.values(s).every((v) => v === null || typeof v === 'boolean')), bare = all.filter(([, s]) => !says(s)).map(([o]) => o);
      const rest = bare.includes(String(at[label])) ? String(at[label]) : bare.length === 1 ? bare[0] : null;
      const its = all.filter(([o]) => optionOwn(label, o)).map(([o]) => o);
      for (const [o, s] of all) if (its.includes(o)) continue; else if (says(s) || (some.length && o === rest && (d.type === 'BOOLEAN' || switches))) sets[o] = s;
      if (Object.keys(sets).length > 1 && Object.values(sets).some(says)) choices.push({ label, type: d.type, tag, rest: String(at[label]), sets, ...(its.length ? { own: its } : {}) });
    }
  }
  return choices.length || texts.length ? { choices, texts, words, reads, attrs } : null;
}

// Those choices as cases, each the component as it opens with the one it holds given something else (inner: { tag:
// { prop: value } }): the case of that name when Figma's own list has it, one more when it has none (what it rests at, which
// a story can draw at another). An option nothing is written for is no case. → the cases
export function innerCases(cases = [], inner = null, max = PAGE_CASES) {
  if (!inner?.choices.length || !cases[0]) return cases;
  const said = (c) => inner.choices.find((x) => String(c.label).startsWith(`${x.label}=`) && c.props?.[x.label] !== undefined && c.label === `${x.label}=${c.props[x.label]}`);
  const out = cases.filter((c, i) => { const x = i ? said(c) : null; return !x || c.bare || String(c.props[x.label]) in x.sets || !!x.own?.includes(String(c.props[x.label])); });
  for (const x of inner.choices) for (const [o, set] of Object.entries(x.sets)) {
    const label = `${x.label}=${o}`, has = out.find((c) => c.label === label && !c.bare);
    if (has) has.inner = { [x.tag]: set };
    else if (out.length < max) out.push({ label, props: { ...cases[0].props, [x.label]: x.type === 'BOOLEAN' ? o === 'true' : o }, inner: { [x.tag]: set } });
  }
  return out;
}
// Two of them together: each inner component with what both give it. → { tag: { prop: value } } | null
const innerOf = (a, b) => { const out = {}; for (const x of [a?.inner, b?.inner]) for (const [t, s] of Object.entries(x ?? {})) out[t] = { ...out[t], ...s }; return Object.keys(out).length ? out : null; };

// ── What the Playground asks for beside the component's own cases ───────────────────────────────────────────────────
// The control center's Playground sets options together and fills slots, so its build is asked for a few more drawings,
// each marked `aside`: never a case of the component's own, never counted as one that did not draw.
//
// Two options set together, drawn by the component itself: each pair of the cases that change one prop, the two changes
// made at once. Every option is in a pair before any pair is added only to have more, so a bound leaves out second
// looks at an option and never an option. A text is not an option, and `opened` is a way to show it, not a choice.
// → { cases: [{ label, props, aside: true, pair: [label, label] }], of: how many pairs there are }
const INSIDE_PAIRS = 6;
export function pairCases(cases = [], max = 24) {
  const base = cases[0]?.props ?? {};
  const moved = (c) => [...new Set([...Object.keys(base), ...Object.keys(c.props ?? {})].filter((k) => String(base[k]) !== String(c.props?.[k])).map(squashName))];
  const ones = cases.slice(1).filter((c) => !c.aside && c.label !== 'opened' && !/"$/.test(c.label)).map((c) => ({ c, moved: moved(c) })).filter((x) => x.moved.length);
  const all = [];
  for (let d = 1; d < ones.length; d++) for (let i = 0; i + d < ones.length; i++) {
    const a = ones[i], b = ones[i + d];
    if (!a.moved.some((k) => b.moved.includes(k))) all.push([a, b]);
  }
  const met = new Set(), first = [], rest = [];
  for (const p of all) { if (p.some((x) => !met.has(x))) { p.forEach((x) => met.add(x)); first.push(p); } else rest.push(p); }
  const changed = (x) => Object.fromEntries([...new Set([...Object.keys(base), ...Object.keys(x.c.props)])].filter((k) => String(base[k]) !== String(x.c.props[k])).map((k) => [k, x.c.props[k]]));
  // Two set on the same one inside are few, and often one shows only beside the other: each is drawn, whatever the bound.
  const inside = (x) => Object.keys(x.c.inner ?? {}), both = all.filter(([a, b]) => inside(a).some((t) => inside(b).includes(t))).slice(0, INSIDE_PAIRS), some = [...first, ...rest].filter((p) => !both.includes(p)).slice(0, max);
  return { of: all.length, cases: [...both, ...some].map(([a, b]) => ({ label: `${a.c.label} + ${b.c.label}`, props: { ...base, ...changed(a), ...changed(b) }, aside: true, pair: [a.c.label, b.c.label], ...(innerOf(a.c, b.c) ? { inner: innerOf(a.c, b.c) } : {}) })) };
}
// How many pairs each component gets, so a large library's build stays bounded: 24 at most, about 600 over the whole
// system, and never under 2.
export const pairLimit = (components = 1, { each = 24, whole = 600 } = {}) => Math.max(2, Math.min(each, Math.floor(whole / Math.max(1, components))));

// The place of each slot the code has, found by drawing the component once with a mark in every one of them: what a
// person puts in a slot on the page then lands where the component itself puts it, in each framework alike.
export const SLOT_CASE = 'slots marked';
export const slotMark = (name) => `<span data-dse-slot="${String(name).replace(/[^\w-]/g, '')}"></span>`;
// One of its slots marked and nothing else put in it: what the component makes of having that one filled (a footer's
// line, room for an icon), which a page cannot work out from a drawing without it. A component with one slot has it above.
export const slotAloneCase = (name) => `slot ${name} marked`;
// The same with the page's own sample words there: a component can take words and an element each its own way (words
// wrapped in a link, an element used as it is).
export const slotWordsCase = (name) => `slot ${name} worded`;
export const SLOT_WORDS = 'Sample text';
const SLOTS_ALONE = 8;
// Whether a drawing with one slot marked says anything its own opening drawing does not: the mark taken out, are its
// elements and what they carry the same? An id is each drawing's own.
export function slotChanges(opens, marked) {
  const tags = (m) => (String(m ?? '').replace(/<(\w+) data-dse-slot="[^"]*"[^>]*><\/\1>/g, '').match(/<[^>]+>/g) ?? []).map((t) => t.replace(/\s(?:id|for|name|aria-(?:labelledby|describedby|controls|owns)|data-dse-[\w-]+)="[^"]*"/g, '')).join('');
  return tags(opens) !== tags(marked);
}
// Whether the component takes words another way than the page would put them (in the mark's place, alone): in an element
// of its own, or in a button or a link it names, which keeps that name.
export function wordsChange(marked, worded) {
  const plain = (m) => String(m ?? '').replace(/<(\w+) data-dse-slot="[^"]*"[^>]*><\/\1>/g, SLOT_WORDS).replace(/\s(?:id|for|name|aria-(?:labelledby|describedby|controls|owns)|data-dse-[\w-]+)="[^"]*"/g, '');
  // Taken inside, into an element it draws in its own shadow root: drawn there by its build, never by the page.
  const at = String(marked ?? '').indexOf(' data-dse-slot="'), before = at < 0 ? '' : String(marked).slice(0, at), count = (r) => (before.match(r) ?? []).length;
  if (count(/<template\b/g) > count(/<\/template>/g)) return true;
  return plain(marked) !== plain(worded) || new RegExp(`<(?:button|a)\\b[^>]*\\saria-label="[^"]*"[^>]*>(?:(?!</(?:button|a)>)[\\s\\S])*${SLOT_WORDS}`).test(String(worded ?? ''));
}
// Whether a drawing says these words: read by their letters alone, whatever it put between them. Words a component was
// given and drew without (its label took their place) are none of its code's.
export function saidIn(markup, text) {
  const letters = (x) => stripStyles(String(x ?? '')).split(/<[^>]*>/).join('').replace(/&\w+;|[^\p{L}\p{N}]/gu, '');
  return letters(markup).includes(letters(text));
}
// Whether a drawing given words has a property of its own on its root that the one at rest has not: its example's (a label
// its story writes), which the page's controls do not say and the code beside it would not either.
export function givenMore(rest, worded, names = []) {
  const attrs = (m) => new Map([...(/^\s*<[\w-]+((?:\s+[^\s=>]+(?:="[^"]*")?)*)/.exec(String(m ?? ''))?.[1] ?? '').matchAll(/([^\s=]+)(?:="([^"]*)")?/g)].map((x) => [x[1].toLowerCase(), x[2]]));
  const had = attrs(rest), own = new Set(names.flatMap((n) => [n.toLowerCase(), n.replace(/[A-Z]/g, (x) => '-' + x).toLowerCase()]));
  return [...attrs(worded)].some(([a, v]) => own.has(a) && (!had.has(a) || (had.get(a) === '' && !!v)));
}
// Which of its own properties a drawing was given (what its harness kept of that case). One the component puts on itself
// for what is in it, a table with a title that says it has a header, is its own doing and never its example's.
export function askedIn(given, names = []) {
  if (!given) return names;
  const plain = (k) => String(k).replace(/-/g, '').toLowerCase(), had = new Set([...Object.keys(given.props ?? {}), ...(given.left ?? [])].map(plain));
  return names.filter((n) => had.has(plain(n)));
}
// The drawings the Playground asks for (opts.playground): the slots marked once, each alone, then the pairs. api: textComponentApi().
export function playgroundCases(cases = [], api = {}, { max = 24 } = {}) {
  const names = [...(api.slots?.default ? ['default'] : []), ...(api.slots?.named ?? [])].filter((n) => /^[\w-]+$/.test(n));
  const pairs = pairCases(cases, max);
  return { pairsOf: pairs.of, cases: [...(names.length ? [{ label: SLOT_CASE, props: { ...(cases[0]?.props ?? {}) }, aside: true, slots: Object.fromEntries(names.map((n) => [n, slotMark(n)])) }] : []), ...(names.length > 1 ? names.slice(0, SLOTS_ALONE).map((n) => ({ label: slotAloneCase(n), props: { ...(cases[0]?.props ?? {}) }, aside: true, slots: { [n]: slotMark(n) } })) : []), ...names.slice(0, SLOTS_ALONE).map((n) => ({ label: slotWordsCase(n), props: { ...(cases[0]?.props ?? {}) }, aside: true, slots: { [n]: SLOT_WORDS } })), ...pairs.cases] };
}
// What a harness read back, the drawings asked for beside the component's own taken out of its cases and of what did
// not draw. groups: the harness's own (each case with its aside mark). → { cases, aside, failed, notAside }
export function asideOut({ cases = {}, failed = [] }, groups = []) {
  const marked = new Map(groups.map((g) => [g.name, new Map(g.cases.filter((c) => c.aside).map((c) => [c.label, c]))]));
  const own = {}, aside = {};
  for (const [n, l] of Object.entries(cases)) for (const c of l) {
    const m = marked.get(n)?.get(c.label);
    if (m) (aside[n] ??= []).push({ ...c, ...(m.pair ? { pair: m.pair } : {}), ...(m.code != null ? { code: m.code } : {}) }); else (own[n] ??= []).push(c);
  }
  const is = (f) => f.case != null && marked.get(f.component)?.has(f.case);
  const of = Object.fromEntries(groups.map((g) => [g.name, g.cases.filter((c) => !c.aside).length]));
  return { cases: own, aside, failed: failed.filter((f) => !is(f)).map((f) => (f.of != null && of[f.component] ? { ...f, of: of[f.component] } : f)), notAside: failed.filter(is) };
}
// The part of a harness's page that turns what goes in a slot (HTML the engine wrote) into elements, for a framework
// that takes elements: make(tag, attributes, children) is that framework's own.
export const SLOT_NODES = `
// A place down this long page a component measured of itself and wrote in its style (--acme-bar-top: 3766px, for a bar that
// stays in sight) is said from the top of its own example, as soon as it is written: the page grows after, and a copy of the
// drawing keeps no note of where it stood. Known by one of the tops it wrote at once being where it stands, or by being what
// no design's own can be: past 1000px, and about where its example is.
const DSE_TOPS = (e) => Object.fromEntries([...e.style].filter((p) => /(^|-)top$/.test(p) && !/^(border|margin|padding|scroll)-/.test(p)).map((p) => [p, /^\\s*(-?\\d+(?:\\.\\d+)?)px\\s*$/.exec(e.style.getPropertyValue(p))]).filter(([, v]) => v).map(([p, v]) => [p, +v[1]]));
const DSE_FROM_TOP = (e, at, tall, tops, sure) => {
  for (const [p, v] of Object.entries(tops)) if (sure || (v >= 1000 && at >= 1000 && Math.abs(v - at) <= tall)) e.style.setProperty(p, Math.round((v - at) * 100) / 100 + 'px', e.style.getPropertyPriority(p));
};
new MutationObserver((l) => {
  const first = new Map(); for (const m of l) if (!first.has(m.target)) first.set(m.target, m.oldValue);
  for (const [e, was] of first) {
    if (!e.style || !e.isConnected || !/top\\s*:/.test(e.getAttribute('style') || '')) continue;
    const old = document.createElement('i'); old.setAttribute('style', was || ''); const had = DSE_TOPS(old), now = DSE_TOPS(e);
    const wrote = Object.entries(now).filter(([p, v]) => p.startsWith('--') && had[p] !== v); if (!wrote.length) continue;
    // Drawn aside (as its story shows it) and copied into its example after: from its own top.
    const b = e.closest('[data-dse-case]'), stands = e.getBoundingClientRect().top + scrollY, at = b ? b.getBoundingClientRect().top + scrollY : stands;
    // Those of the same family were measured with it (--acme-bar-lid-top beside --acme-bar-foot-top).
    const kin = (p) => p.replace(/-[^-]+-top$/, ''), same = stands > 1 ? wrote.filter(([, v]) => Math.abs(v - stands) < 1).map(([p]) => kin(p)) : [];
    for (const sure of [true, false]) DSE_FROM_TOP(e, at, Math.max(b ? b.offsetHeight : e.offsetHeight, 1000), Object.fromEntries(wrote.filter(([p]) => same.includes(kin(p)) === sure)), sure);
  }
}).observe(document, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['style'] });
window.__dseFromTop = (e, b) => DSE_FROM_TOP(e, b.getBoundingClientRect().top + scrollY, Math.max(b.offsetHeight, 1000), DSE_TOPS(e), false);
const dseNodes = (html, make) => {
  const t = document.createElement('template'); t.innerHTML = html;
  const walk = (n, i) => n.nodeType === 3 ? n.textContent : n.nodeType !== 1 ? null
    : make(n.namespaceURI === 'http://www.w3.org/2000/svg' ? n.localName : n.tagName.toLowerCase(), Object.fromEntries([...n.attributes].map((a) => [a.name, a.value])), [...n.childNodes].map(walk).filter((k) => k != null), i);
  return [...t.content.childNodes].map(walk).filter((k) => k != null);
};
// What each case was really given (a sample list, an icon the pages use, words put inside), as data: the code the
// Playground writes gives the same, so it draws the same. A function, an element or a date is no data.
const dseGiven = window.__dseGiven = {};
// inner: what each component it holds was given there ({ tag: { prop: value } }), for the options set on that one.
const dseKeep = (name, label, props, text, inner) => {
  const plain = (v) => v == null || ['string', 'number', 'boolean'].includes(typeof v) || (typeof v === 'object' && !v.$$typeof && !v.__v_isVNode && (Array.isArray(v) ? v.every(plain) : Object.getPrototypeOf(v) === Object.prototype && Object.values(v).every(plain)));
  const o = {}, left = [];
  for (const [k, v] of Object.entries(props || {})) { if (v === undefined) continue; let ok = false; try { ok = plain(v); } catch (_) { /* a value with no end */ } if (ok) o[k] = v; else left.push(k); }
  (dseGiven[name] ||= {})[label] = { props: o, ...(left.length ? { left } : {}), ...(text ? { text } : {}), ...(inner && Object.keys(inner).length ? { inner } : {}) };
};
// Of what an inner component stands at, the props its options are about, as data.
const dseInner = (reads, props) => Object.fromEntries((reads || []).filter((k) => ['string', 'number', 'boolean'].includes(typeof props[k])).map((k) => [k, props[k]]));
`;

// The same for a top of the element's own (a list placed under its field) and for what stands in a shadow root, changed only
// as the drawing is handed over: the page itself keeps them where they are. placedHere(roots)
export const PLACED_HERE = `const placedHere = (roots) => window.__dseFromTop && roots.forEach((r) => r.querySelectorAll('[style*="top"]').forEach((e) => {
        let n = e, b = null; while (n && !(b = n.closest && n.closest('[data-dse-case]'))) { const h = n.getRootNode && n.getRootNode().host; if (!h) break; n = h; }
        if (b) window.__dseFromTop(e, b);
      }));`;

// What a framework writes on an element when it is given a value no attribute can hold: an object as "[object Object]", and a
// word spread as if it were a list of attributes, one letter each (0="w" 1="o"). Neither says anything, so no drawing keeps
// them. Taken off as the drawing is handed over. nothingSaid(roots)
export const NOTHING_SAID = String.raw`const nothingSaid = (roots) => roots.forEach((r) => r.querySelectorAll(r.host ? '*' : '[data-dse-case] *').forEach((e) => {
        for (const { name, value } of [...e.attributes]) {
          if (/^\d+$/.test(name)) { e.removeAttribute(name); continue; }
          if (!value.includes('[object Object]')) continue;
          const rest = value.split('[object Object]').join(' ').replace(/\s+/g, ' ').trim();
          if (/^class$/.test(name) && rest) e.setAttribute(name, rest); else e.removeAttribute(name);
        }
      }));`;

// A case's drawing as the page shows it, read in the harness's own page: one element. A component that draws several side by
// side (a label and its tree, a tab list and its panels) is kept in a plain box that holds them all, never its first alone.
export const DRAWN_WHOLE = String.raw`(b) => {
        const drawn = b.innerHTML.replace(/<!--[\s\S]*?-->/g, '').trim();
        const els = [...b.children].filter((e) => !/^(STYLE|SCRIPT|LINK|TEMPLATE)$/.test(e.tagName));
        const words = els.length && [...b.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        return els.length > 1 || words ? '<div data-dse-whole="">' + drawn + '</div>' : drawn;
      }`;

// ── What to render when Figma has no variants: the code's own props ─────────────────────────────────────────────────
// api: textComponentApi(file, text) → { props: { name: { default, options } } }; text: the component's source.
// → [{ label, props }]: the default first, then each other value of each option, each on/off prop flipped, each text
// emptied (or set, when it starts empty), each icon set and emptied, at most `max`. kinds (propKinds): what the
// project's other components declare a prop of the same name as, so a bare one (buttonSize: String) draws in their
// options rather than in its own name.
const TEXTY = /^(label|title|text|content|caption|heading|description|placeholder|message|helper(text)?|hint|subtitle|name)$/i;
// A prop that names the control on the page (nameLabel, modalHeading), and never a switch about it (hideLabel)
// or a function that writes one (formatLabel).
export const namingProp = (p, d = {}) => /(?:label|title|heading|legend)(?:text)?$/i.test(p) && !/^(?:hide|no|show|is|has|with|format|get|render|translate)[A-Z]/.test(p) && !d.options?.length && ![true, false, 'true', 'false'].includes(d.default);
export function variantsFromCode(api = {}, text = '', max = 16, kinds = {}) {
  const props = Object.entries(api.props ?? {});
  const typed = (p, t) => new RegExp(`\\b${p}\\??\\s*:\\s*(?:${t})\\b|\\b${p}\\s*:\\s*\\{[^}]*type\\s*:\\s*(?:${t})\\b|\\b${p}\\s*:\\s*(?:${t[0].toUpperCase() + t.slice(1)})\\b`, 'i').test(text);
  // What its own declaration or the reading says it is goes first (words to choose from, a type kept beside a published
  // build, a decorator), whatever else in the file is called the same (a type: of another part): a yes/no prop with no
  // default is still drawn on, and a prop named type is none for being named so.
  const isBool = (p, d) => !d.options?.some((o) => !/^(true|false)$/.test(String(o))) && !/^(string|number|object|array)$/i.test(d.type ?? '') && (d.default === 'true' || d.default === 'false' || d.default === true || d.default === false || (d.type ? /^boolean$/i.test(String(d.type)) : typed(p, 'boolean')));
  // A number its code starts on (step = 0) is one also where nothing says its type: given as the text "0", a page that
  // asks step === 0 drew no step at all.
  const value = (p, d) => (isBool(p, d) ? d.default === true || d.default === 'true' : d.default != null && !isNaN(d.default) && (d.type === 'number' || typeof d.default === 'number') ? Number(d.default) : d.default != null ? String(d.default).replace(/^['"`]|['"`]$/g, '') : undefined);
  const base = {};
  // A state Radix keeps itself (checked, open) is left to it in the default case: given as false, it would be held
  // there, and the switch would no longer switch. Its own case sets it.
  for (const [p, d] of props) { if (d.radix) continue; const v = value(p, d); if (v !== undefined) base[p] = v; }
  // A prop the component requires is given in every case, never only in its own: without it the component refuses
  // to draw (Angular's input.required throws). Its first option, else words of its own name for a text.
  for (const [p, d] of props) {
    if (!d.required || base[p] !== undefined || d.composes) continue;
    if (d.options?.length) base[p] = d.options[0];
    else if (TEXTY.test(p) || namingProp(p, d) || d.type === 'string' || typed(p, 'string')) base[p] = p.charAt(0).toUpperCase() + p.slice(1);
  }
  // A name its own documentation says is required, empty until a page gives it, is given one: every example that uses it does.
  for (const [p, d] of props) if (base[p] === '' && /label$/i.test(p) && /\brequired\b/i.test(d.description ?? '') && !/\bnot required\b/i.test(d.description ?? '')) base[p] = p.charAt(0).toUpperCase() + p.slice(1);
  const cases = [{ label: 'default', props: { ...base } }];
  const rest = base;
  for (const [p, d] of props) {
    const base = { ...rest, ...onlyWith(p, d, api.props) };
    // A prop that hands the element to a child (asChild) needs one to draw: composition, not a variant.
    if (d.composes) continue;
    if (dressesPageMarkup(d)) { PAGE_MARKUP_OPTIONS.add(p); continue; }
    if (d.options?.length) { for (const o of d.options) if (base[p] === undefined || String(o) !== String(base[p])) cases.push({ label: `${p}=${o}`, props: { ...base, [p]: o } }); continue; }
    if (isBool(p, d)) { cases.push({ label: `${p}=${!base[p]}`, props: { ...base, [p]: !base[p] } }); continue; }
    if (/icon/i.test(p)) { if (base[p]) cases.push({ label: `${p}=""`, props: { ...base, [p]: '' } }); continue; }
    const words = !TEXTY.test(p) ? comparedWords(text, p) : [];
    const like = words.length ? words : !TEXTY.test(p) && kinds[p]?.options?.length > 1 ? kinds[p].options : null;
    if (like) { for (const o of like) if (String(o) !== String(base[p] ?? kinds[p]?.default ?? like[0])) cases.push({ label: `${p}=${o}`, props: { ...base, [p]: o } }); continue; }
    if (TEXTY.test(p) || (d.type ? d.type === 'string' && typed(p, 'string') : typed(p, 'string'))) cases.push(base[p] ? { label: `${p}=""`, props: { ...base, [p]: '' } } : { label: `${p}="${p}"`, props: { ...base, [p]: p.charAt(0).toUpperCase() + p.slice(1) } });
  }
  return roomForEach(cases, max);
}

// ── A picture where the component takes one ──
// An option that takes a picture's address was given its own name for one ("ImgSrc"), so no picture ever loaded and the
// words over it stood on the page's own ground, read as fine. It is given two that do load, a light one and a dark one,
// because words that read well over the one can be lost over the other. Neither is one flat colour, as no photo is.
const scene = (ground, a, b, c) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 12 8" preserveAspectRatio="none"><path fill="${ground}" d="M0 0h12v8H0z"/><path fill="${a}" d="M0 5l4-3 4 4 4-3v5H0z"/><path fill="${b}" d="M0 7l5-3 7 3v1H0z"/><circle cx="9" cy="2" r="1" fill="${c}"/></svg>`)}`;
export const SAMPLE_PICTURES = { light: scene('#ededed', '#dcdcdc', '#cfcfcf', '#ffffff'), dark: scene('#1f1f1f', '#2b2b2b', '#121212', '#3a3a3a') };
const PICTURE_WORD = '(?:img|image|picture|photo|poster|avatar|thumb(?:nail)?|cover|backdrop|logo)';
const PICTURE_ADDRESS = new RegExp(`(?:^|[a-z_-])${PICTURE_WORD}[-_]?(?:src|url|uri)$|^(?:src|url)[-_]?${PICTURE_WORD}$`, 'i'), PICTURE_NAMED = new RegExp(`^(?:background[-_]?)?${PICTURE_WORD}$`, 'i');
// Whether an option takes a picture's address: by its name, and a plain src only where its component draws a picture and
// nothing else that has one. An icon's name, a list to choose from, a yes/no and an object are none.
export function takesPicture(p, d = {}, text = '') {
  if (d.options?.length || d.composes || /icon/i.test(p) || /^(?:boolean|number|object|array|function)$/i.test(d.type ?? '') || [true, false, 'true', 'false'].includes(d.default)) return false;
  if (PICTURE_ADDRESS.test(p)) return true;
  if (/^src$/i.test(p)) return /<img\b/i.test(text) && !/<(?:video|audio|iframe|script|embed|source|track)\b/i.test(text);
  return PICTURE_NAMED.test(p) && (/^string$/i.test(d.type ?? '') || new RegExp(`\\bsrc\\s*=\\s*["']?[\\s{$.\\w]*\\b${p}\\b`).test(text));
}
// The cases with a picture that loads wherever the component takes one, for a check to look at (never the Playground,
// whose field says what a person writes): its own case with a light picture and with a dark one, named for what is
// behind the words, and a picture it cannot do without given in every case. In every framework.
export function withPictures(cases = [], api = {}, text = '') {
  const takes = Object.entries(api.props ?? {}).filter(([p, d]) => takesPicture(p, d, text)).map(([p]) => p);
  if (!takes.length || !cases[0]) return cases;
  const madeUp = (p, v) => v === p.charAt(0).toUpperCase() + p.slice(1);
  const given = (o) => (o ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, takes.includes(k) && madeUp(k, v) ? SAMPLE_PICTURES.light : v])) : o);
  const out = cases.filter((c) => !takes.some((p) => c.label === `${p}="${p}"`)).map((c) => ({ ...c, props: given(c.props), ...(c.give ? { give: given(c.give) } : {}) }));
  const first = out[0];
  for (const p of takes) {
    // The words that say what the picture shows, where the component takes them: it is no picture without them.
    const stem = p.replace(/[-_]?(?:src|url|uri)$/i, ''), alt = Object.keys(api.props ?? {}).find((k) => new RegExp(`^(?:${stem})?[-_]?alt(?:text)?$`, 'i').test(k));
    for (const [tone, src] of Object.entries(SAMPLE_PICTURES)) {
      const add = { [p]: src, ...(alt && !first.props?.[alt] ? { [alt]: 'Hills under a pale sky' } : {}) };
      out.push({ ...first, label: `${p}=a ${tone} picture`, props: { ...first.props, ...add }, ...(first.give ? { give: { ...first.give, ...add } } : {}) });
    }
  }
  return out;
}

// What another option has to be for this one to mean anything, as its own description opens by saying (`variant="step"`: …):
// its examples are drawn with it, never where it does nothing. → { variant: 'step' }
export function onlyWith(p, d = {}, props = {}) {
  const m = /^\s*(?:only\s+)?(?:with|when|for)?\s*`?([A-Za-z][\w-]*)\s*=\s*["']([^"'`]+)["']`?\s*(?:only)?\s*[:,.]/i.exec(String(d.description ?? ''));
  return m && m[1] !== p && (props?.[m[1]]?.options ?? []).map(String).includes(m[2]) ? { [m[1]]: m[2] } : {};
}

// A native popover that is open says so nowhere in its markup, and a copy of that markup is a closed one: in the drawing,
// an open one is written without its popover attribute, so it shows, and with a mark its own :popover-open styles are
// written to follow. Page code: `openShown` marks them in the document and the shadow roots given, `openWritten` writes
// the markup read after it, and `openStyles` the stylesheets.
export const OPEN_POPOVERS = `const openShown = (roots) => { for (const r of roots) for (const e of r.querySelectorAll('[popover]')) { try { if (e.matches(':popover-open')) e.setAttribute('data-dse-popover-open', ''); } catch { /* a browser with no popovers */ } } };
      const openStyles = (css) => css.replace(/:popover-open/g, '[data-dse-popover-open]');
      const openWritten = (html) => openStyles(html).replace(/<[a-z][^<>]*\\sdata-dse-popover-open(?:="")?[^<>]*>/gi, (t) => t.replace(/\\spopover(?:="[^"]*")?(?=[\\s>])/i, ''));`;

// A popover that closes the others as it opens leaves one open on a page of examples, the last, and each of the rest
// tells its component it was closed. On the page the drawings are taken from, none closes another.
export const POPOVERS_TOGETHER = `(() => { const p = HTMLElement.prototype; for (const k of ['showPopover', 'togglePopover']) { const own = p[k]; if (own) p[k] = function (...a) { if (/^(auto|hint)?$/.test(this.getAttribute('popover') ?? 'none') && !this.matches(':popover-open')) this.setAttribute('popover', 'manual'); return own.apply(this, a); }; } })()`;

// Many drawings share one page, and a component that looks through the document as it draws (an open side navigation that
// takes every header's links out of the tab order) changed those of another drawing: its preview then said a link no key
// reaches, which it is not by itself. While a custom element draws, the document it looks through holds its own drawing
// and what is in no drawing, as on a page of its own. Before any component is defined.
export const DRAWN_APART = `(() => {
  const D = Document.prototype, all = D.querySelectorAll, one = D.querySelector, byId = D.getElementById, define = customElements.define;
  const boxOf = (n) => { for (let k = n; k; k = k.getRootNode().host) { const b = k.closest('[data-dse-case]'); if (b) return b; if (!k.getRootNode().host) return null; } return null; };
  let now = null;   // { box } of the element drawing, null when none is
  const away = (n) => { const b = boxOf(n); return !!b && b !== now.box; };
  D.querySelectorAll = function (s) { const got = all.call(this, s); if (!now || this !== document || ![...got].some(away)) return got; const own = [...got].filter((n) => !away(n)); own.item = (i) => own[i] ?? null; return own; };
  D.querySelector = function (s) { const got = one.call(this, s); return !now || this !== document || !got || !away(got) ? got : [...all.call(this, s)].find((n) => !away(n)) ?? null; };
  D.getElementById = function (id) { const got = byId.call(this, id); return !now || this !== document || !got || !away(got) ? got : [...all.call(this, '[id="' + CSS.escape(id) + '"]')].find((n) => !away(n)) ?? null; };
  const DRAWS = ['connectedCallback', 'attributeChangedCallback', 'performUpdate'], done = new WeakSet();
  customElements.define = function (tag, C, o) {
    for (let p = C.prototype; p && p !== HTMLElement.prototype; p = Object.getPrototypeOf(p)) {
      if (done.has(p)) continue; done.add(p);
      for (const k of DRAWS) {
        const d = Object.getOwnPropertyDescriptor(p, k); if (!d || typeof d.value !== 'function' || !(d.writable || d.configurable)) continue;
        const own = d.value;
        Object.defineProperty(p, k, { ...d, value: function (...a) { const was = now; now = { box: boxOf(this) }; try { return own.apply(this, a); } finally { now = was; } } });
      }
    }
    return define.call(this, tag, C, o);
  };
})()`;

// A yes/no option that, by its own description, turns off what the component draws and dresses the elements a page wrote
// inside it instead (light DOM): with no such elements there is nothing to draw or judge, so it has no example.
// The ones left out are kept, for the check to say it did not try them.
export const PAGE_MARKUP_OPTIONS = new Set();
export function dressesPageMarkup(d = {}) {
  const says = String(d.description ?? '');
  return d.default !== true && d.default !== 'true' && /light[- ]dom/i.test(says) && /\b(author|page|existing|consumer)\b[^.]*\b(children|markup|elements?|content)\b/i.test(says);
}

// The words a component's code compares a text prop with (props.view === 'month'), then the cases of a switch on it
// (switch (props.view) { case 'day': }): the values it draws, where it lists none, so a case never gives it words of its
// own name it would refuse (a view that is not one). → ['day', 'month', 'year']
export function comparedWords(text = '', p) {
  const src = String(text).replace(/\btypeof\s+(?:props\s*\.\s*)?[\w$.]+\s*[!=]==?\s*(['"])\w+\1/g, 'true'), out = [];   // typeof gap === 'string' names a type, never a value
  const add = (w) => { if (w && !out.includes(w)) out.push(w); };
  const at = `(?:\\bprops\\.|[^.\\w$])${p}\\b`;
  for (const m of src.matchAll(new RegExp(`${at}\\s*[!=]==?\\s*(['"])([\\w-]{1,40})\\1|(['"])([\\w-]{1,40})\\3\\s*[!=]==?\\s*(?:props\\.)?${p}\\b(?!\\s*\\.)`, 'g'))) add(m[2] ?? m[4]);
  for (const m of src.matchAll(new RegExp(`\\bswitch\\s*\\(\\s*(?:props\\.)?${p}\\s*\\)\\s*\\{`, 'g'))) {
    let depth = 1, i = m.index + m[0].length;
    const start = i;
    for (; i < src.length && depth; i++) { if (src[i] === '{') depth++; else if (src[i] === '}') depth--; }
    for (const c of src.slice(start, i).matchAll(/\bcase\s+(['"])([\w-]{1,40})\1\s*:/g)) add(c[2]);
  }
  return out;
}

// The page: every component's cases, each in a box that names it (data-dse-component, data-dse-case). A component
// that fails to load or render is written as such, so the check can say it was not rendered.
// The page's own surface and text colour: the system's, when its CSS names them (--surface-page, --background,
// --text-primary…), so a component without a background of its own is read on the surface it sits on in every mode.
export function pageColours(cssText) {
  const declared = [...new Set([...String(cssText).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))];
  // What the system paints its page with, else its page background by name: the one rule (theme-page.mjs).
  const surface = paintedSurface(cssText) ?? pageSurface(declared);
  const ink = declared.find((v) => /^--(text|ink|content|foreground|fg)(-(primary|default|base|body))?(-colou?r)?$/i.test(v)) ?? null;
  return { surface, ink };
}
export function harnessPage(dir, groups, { lang = 'en' } = {}) {
  const css = walk(dir).filter((p) => /\.css$/.test(p)).map((p) => { try { return readFileSync(p, 'utf8'); } catch { return ''; } }).join('\n');
  const { surface, ink } = pageColours(css);
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>Components</title>${cssLinks(dir)}
<style>body{margin:0;padding:16px;font-family:Inter,system-ui,sans-serif;${surface ? `background:var(${surface});` : ''}${ink ? `color:var(${ink});` : ''}}.dse-case{display:block;margin:0 0 12px}*,*::before,*::after{transition:none!important;animation:none!important}</style></head>
<body><main id="dse-harness"><h1>Components</h1></main>
<script type="module">
import { createElement as h, useState } from '/__react.js';
// The page around each instance, as an app is: a component that is told its state (pressed, selected, open, a value)
// and reports a change through a handler gets the new state back, so a controlled toggle flips as it would in use.
const STATE = ['pressed', 'Pressed', 'selected', 'Selected', 'checked', 'Checked', 'expanded', 'Expanded', 'open', 'Open', 'on', 'On'];
// The state a component of each role is told by its page, even when Figma names no prop for it.
const BY_ROLE = { togglebutton: ['pressed'], toggle: ['pressed'], checkbox: ['checked'], switch: ['checked'], disclosure: ['expanded'], accordion: ['expanded'], tab: ['selected'] };
const VALUE = ['value', 'Value'];
const HANDLERS = ['onClick', 'onChange', 'onToggle', 'onPressedChange', 'onSelectedChange', 'onCheckedChange', 'onExpandedChange', 'onOpenChange', 'onValueChange'];
function Host({ C, props, role }) {
  const [over, setOver] = useState({});
  const extra = Object.fromEntries((BY_ROLE[role] ?? []).filter((k) => !Object.keys(props).some((x) => x.toLowerCase() === k)).map((k) => [k, false]));
  const p = { ...extra, ...props, ...over };
  const has = (k) => Object.prototype.hasOwnProperty.call(props, k) || Object.prototype.hasOwnProperty.call(extra, k);
  const told = STATE.filter(has), valued = VALUE.filter(has);
  if (told.length || valued.length) for (const name of HANDLERS) {
    const own = props[name];
    p[name] = (a, ...rest) => {
      if (typeof own === 'function') own(a, ...rest);
      const v = a && typeof a === 'object' && 'target' in a ? (a.type === 'click' ? undefined : a.target.value) : a;
      const next = {};
      if (typeof v === 'boolean') told.forEach((k) => { next[k] = v; });
      else if (v == null) told.forEach((k) => { const was = p[k]; next[k] = was === 'True' ? 'False' : was === 'False' ? 'True' : !was; });
      if (v != null && typeof v !== 'boolean') valued.forEach((k) => { next[k] = typeof props[k] === 'number' ? Number(v) : String(v); });
      if (Object.keys(next).length) setOver({ ...over, ...next });
    };
  }
  return h(C, p);
}
const GROUPS = ${JSON.stringify(groups).replace(/</g, '\\u003c')};
const main = document.getElementById('dse-harness');
const failed = [];
${IN_VIEW}${STUCK}for (const g of GROUPS) {
  const sec = document.createElement('section'); sec.setAttribute('data-dse-component', g.name); sec.setAttribute('aria-label', g.name); main.append(sec);
  let C = null;
  try {
    const m = await import(g.file);
    const want = String(g.exportName || g.name).toLowerCase();
    const pick = Object.entries(m).find(([k, v]) => typeof v === 'function' && k.toLowerCase() === want) ?? (typeof m.default === 'function' ? ['default', m.default] : Object.entries(m).find(([, v]) => typeof v === 'function'));
    C = pick && pick[1];
  } catch (e) { failed.push({ name: g.name, component: g.name, why: String(e && e.message || e).split('\\n')[0] }); continue; }
  if (!C) { failed.push({ name: g.name, component: g.name, why: 'no component exported' }); continue; }
  for (const c of window.__dseFirstCase ? g.cases.slice(0, 1) : g.cases) {
    if (await dseStuck(g, c)) continue;
    const box = document.createElement('div'); box.className = 'dse-case'; box.setAttribute('data-dse-case', c.label); sec.append(box);
    try { const n = h(Host, { C, props: c.props, role: g.role }); box.append(n instanceof Node ? n : String(n ?? '')); } catch (e) { failed.push({ name: g.name + ' (' + c.label + ')', why: String(e && e.message || e).split('\\n')[0] }); }
  }
}
window.__dseHarnessFailed = failed;
window.__dseHarnessReady = true;
</script></body></html>`;
}

// The harness for a project: its React components (a .jsx or .tsx file each) with their Figma variants, served.
// names: the components to render. → { url, close, groups, missing: [why] } or null when nothing can be rendered.
export async function startHarness(ROOT, cfg, names, { propsSnap = {}, locate, max = cfg.a11y?.maxVariants ?? 16, cases: extra = {} } = {}) {
  const ts = loadTypeScript(ROOT);
  if (!ts) return { url: null, why: `no TypeScript to read the components' JSX (${TYPESCRIPT_HINT})` };
  const groups = [], missing = [];
  for (const name of names) {
    const file = locate(name);
    if (!file) { missing.push(`${name} (no component file found)`); continue; }
    if (!/\.(jsx|tsx)$/.test(file)) continue;
    // A control whose name comes from the page that uses it (a field, a spinbutton) is given one, as a page would:
    // what is checked is that it can carry it.
    const role = String((propsSnap[name]?.annotations ?? []).map((a) => a?.label ?? '').join(' ').match(/\brole\s*[:=]\s*["']?([a-z][\w-]*)/i)?.[1] ?? '').toLowerCase();
    const named = /^(textbox|textfield|textinput|input|field|searchbox|spinbutton|stepper|numberinput|slider|combobox|listbox|select)$/.test(role);
    const label = name.charAt(0).toUpperCase() + name.slice(1);
    // Figma's variants when it has the component, else the code's own props: every variant, every run.
    let text = ''; try { text = readFileSync(file, 'utf8'); } catch { /* unreadable: the default only */ }
    const fromFigma = Object.keys(propsSnap[name]?.properties ?? {}).length > 0;
    const api = textComponentApi(file, text), cases = withPictures(fromFigma ? harnessCases(propsSnap[name], max) : variantsFromCode(api, text, max), api, text).map((c) => (named ? { ...c, props: { 'aria-label': label, ...c.props } } : c));
    // Cases asked for beside the component's own (example-draw.mjs: a guideline page's examples), in its code's prop names.
    cases.push(...(extra[name] ?? []));
    groups.push({ name, file: '/' + slashed(relative(ROOT, file)), exportName: label, role, cases });
  }
  if (!groups.length) return { url: null, why: 'no React component file (.jsx or .tsx) for the design system\'s components' };
  const srv = await serveProject(ROOT, { '/__dse-harness.html': () => harnessPage(ROOT, groups) }, ts);
  return { url: `http://127.0.0.1:${srv.port}/__dse-harness.html`, close: srv.close, groups, missing, unread: srv.unread };
}

// Page code: a component's file, asked for a second time when webpack says its chunk did not arrive (a request a busy
// computer dropped), which it can be. An error of the component's own is never asked again: it is what there is to say.
export const LOADED = `const dseLoad = (load) => load().catch((e) => (/^Loading (?:CSS )?chunk .+ failed/.test(String((e && e.message) || e)) ? new Promise((r) => setTimeout(r, 300)).then(load) : Promise.reject(e)));
`;

// A harness that stops with an error of its own is one that broke, said and never published over the page drawn from the
// code: its components were once left to their templates with nothing said. → what it drew, or { broke, why }
// One that broke, or whose page stopped moving (late), is drawn once more: on a busy computer a browser is lost and the next one
// is not, and the page was once built from the templates for it.
export async function drawnOr(draw) {
  const go = async () => { try { return await draw(); } catch (e) { return { markup: {}, cases: {}, css: '', failed: [], why: String(e?.message ?? e).split('\n')[0], broke: true }; } };
  const first = await go();
  if (!first?.broke && !first?.late) return first;
  const again = await go();
  return again?.why ? first : again;
}

// The lists and objects a component was drawn with as it opens: one it was not given there (the samples hold a value for each
// name its code reads, a preset it imports among them) is never in the code beside that drawing. One it was given that no
// code can say (left) stays. given: { case: { props, left } }.
export function listsAtRest(lists = {}, given = null, first = 'default') {
  const at = given?.[first];
  if (!at?.props) return lists;
  return Object.fromEntries(Object.entries(lists).filter(([k]) => k in at.props || (at.left ?? []).includes(k)));
}

// Every harness's page says which case it is drawing, and since when (window.__dseSteps), and leaves out the ones that stopped it before
// (unstick in cdp.mjs), each said among what could not be drawn: one component that never ends takes only itself.
// What a component asks of where it is on the screen (a title scrolled out of sight), answered the same for each: a page
// that draws hundreds under one another says of each that it is in view, as it is where a product opens it.
// What a page of components does a moment after they are drawn (a calendar that styles its days, a body that measures its
// room) is part of how they look: nothing is read until the page, its shadow roots too, has stayed the same for a
// moment. On a page of three hundred it came late, and what was kept was half done. One that never rests is not waited for.
export const QUIET = `const dseQuiet = async ({ still = 250, most = 8000 } = {}) => {
  let last = performance.now(); const from = last, seen = new Set(), watch = new MutationObserver(() => { last = performance.now(); });
  const all = (r) => { if (!seen.has(r)) { seen.add(r); watch.observe(r, { subtree: true, childList: true, attributes: true, characterData: true }); } for (const e of r.querySelectorAll('*')) if (e.shadowRoot) all(e.shadowRoot); };
  do { all(document.body); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 50))); } while (performance.now() - last < still && performance.now() - from < most);
  watch.disconnect();
};
`;
export const IN_VIEW = `window.IntersectionObserver = class {
  constructor(tell, o = {}) { this.tell = tell; this.root = o.root || null; this.rootMargin = o.rootMargin || '0px'; this.thresholds = [].concat(o.threshold ?? 0); this.of = new Set(); }
  observe(target) {
    if (this.of.has(target)) return; this.of.add(target);
    requestAnimationFrame(() => { if (!this.of.has(target)) return; const r = target.getBoundingClientRect(); this.tell([{ target, isIntersecting: true, intersectionRatio: 1, boundingClientRect: r, intersectionRect: r, rootBounds: null, time: performance.now() }], this); });
  }
  unobserve(target) { this.of.delete(target); }
  disconnect() { this.of.clear(); }
  takeRecords() { return []; }
};
`;
export const STUCK = `const DSE_STUCK = (() => { try { return JSON.parse(sessionStorage.getItem('dse-stuck')) || []; } catch { return []; } })();
// A turn of the page between one case and the next: one that goes round in promises alone lets the next begin, and only
// what comes after a whole turn waits for it, so the case named is the one that never ended.
const dseTurn = () => new Promise((r) => { const ch = new MessageChannel(); ch.port1.onmessage = () => { ch.port1.close(); r(); }; ch.port2.postMessage(0); });
// No drawing takes the focus from another while the page draws: a list that opens focuses itself, and the one opened
// before it would close as it lost it.
const DSE_FOCUS = HTMLElement.prototype.focus;
HTMLElement.prototype.focus = function (...how) { if (window.__dseHarnessReady) DSE_FOCUS.apply(this, how); };
// One that takes itself away after a while (a toast that closes in five seconds) is read as it opens: while the page draws,
// nothing it asks for two seconds or more from now comes. The harness's own waits keep the browser's clock.
const DSE_LATER = window.setTimeout.bind(window), setTimeout = DSE_LATER;
window.setTimeout = (f, ms, ...rest) => (!window.__dseHarnessReady && Number(ms) >= 2000 ? 0 : DSE_LATER(f, ms, ...rest));
const dseAt = (g, c) => { (window.__dseSteps ??= []).push([g, c, performance.now()]); };
const dseStuck = async (g, c) => {
  await dseTurn();
  dseAt(g.name, c.label);
  if (!DSE_STUCK.some((x) => x[0] === g.name && x[1] === c.label)) return false;
  failed.push({ name: g.name + ' (' + c.label + ')', component: g.name, case: c.label, of: g.cases.length, why: 'it never finished drawing with these values, and stopped the page: its own code goes round for ever' });
  return true;
};
`;

// A component that places a part by where it stands in the window (a line under its header) read the harness's own page,
// thousands of pixels down: each such case is put at the top of the window, as a product shows it, and measures again.
export const AT_THE_TOP = String.raw`(async () => {
  const far = (b) => [...b.querySelectorAll('[style]')].some((e) => ['top', 'bottom'].some((k) => /px$/.test(e.style[k]) && Math.abs(parseFloat(e.style[k])) > 2000 + b.offsetHeight));
  const two = () => new Promise((r) => { let done = false; const end = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => requestAnimationFrame(end)); setTimeout(end, 200); });
  let n = 0;
  for (const b of [...document.querySelectorAll('[data-dse-case]')].filter(far).slice(0, 400)) {
    const was = b.style.cssText, w = b.getBoundingClientRect().width;
    b.style.cssText = was + ';position:fixed;top:0;left:0;margin:0;width:' + (w - 1) + 'px'; await two();
    b.style.width = w + 'px'; await two(); n++;
  }
  return n;
})()`;

// A harness's page once it has drawn, its stories read. A busy computer, or a package the build found late and bundled
// every package again for, refuses the stories' files for a moment: every component would then be drawn without what its
// story gives it, and nothing would say so. The page is opened again (twice at most) while a story's file is refused.
// → { ok, unread: { file: why } }: the stories that could not be read in the end.
export async function drawnWithStories(send, sessionId, waitForDrawn, { again = 2 } = {}) {
  const value = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result?.value;
  for (let i = 0; ; i++) {
    if (!(await waitForDrawn(send, sessionId))) return { ok: false, unread: {} };
    const unread = JSON.parse((await value('JSON.stringify(window.__dseStoriesUnread || {})')) ?? '{}');
    if (i >= again || !Object.values(unread).some((why) => /dynamically imported module|importing a module script|failed to fetch/i.test(why))) { await send('Runtime.evaluate', { expression: AT_THE_TOP, awaitPromise: true }, sessionId); return { ok: true, unread }; }
    await value('window.__dseHarnessReady = false; window.__dseStoriesUnread = {}; location.reload(); 1');
  }
}

// A large library drawn a group of components a page. All on one, they reach each other: what one does to the page closed
// another's open calendar and gave a third one's body another height, and three hundred took fifteen minutes to draw
// where thirty take twenty seconds. One group's page that cannot be drawn is said as the whole's, as one page was.
// draw(names) → what renderedHarness gives. → the same, for all of them.
export const A_PAGE = 40;
export async function renderedInGroups(names, draw, { most = A_PAGE } = {}) {
  if (names.length <= most) return draw(names);
  const parts = [];
  for (let i = 0; i < names.length; i += most) {
    const r = await draw(names.slice(i, i + most));
    if (r.none) continue;   // no component of this kind in this group
    if (r.why) return r;
    parts.push(r);
  }
  if (!parts.length) return draw(names.slice(0, most));
  const all = (k) => Object.assign({}, ...parts.map((r) => r[k] ?? {})), list = (k) => parts.flatMap((r) => r[k] ?? []), styles = [...new Set(list('styles'))];
  return { ...parts[0], ...Object.fromEntries(['markup', 'cases', 'lists', 'aside', 'storiesUnread', 'sheets', 'given', 'pairsOf'].map((k) => [k, all(k)])), notAside: list('notAside'), failed: list('failed'), styles, css: styles.join('\n') };
}
