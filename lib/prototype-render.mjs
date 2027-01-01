// prototype-render.mjs - a drawn prototype in the browser, against the screens designers made for the product.
//
// The prototype check reads the composition: the right components, their options, the product's conventions. What it
// cannot see is how the page comes out once drawn: a section 12px lower than in Figma, a padding that is not the one
// the product's screens use, a component drawn taller than its Figma size. This opens the drawn page in headless
// Chrome, measures every part, and compares it with the designed screen it redraws (each component in its place and at
// its size), or, for a new page, with the closest designed screen of the product (the page's width, padding and
// spacing, and the size of each component the two share with the same options). It also saves a picture of the page,
// for Claude and the person to look at, and when a Figma image of the screen is at hand, the share of pixels that
// differ from it.
//
// Pure except renderPrototype (Chrome) and the image lookups.
import { WIDTH_FACTS_JS, sameDrawn } from './width-facts.mjs';
import { VISUAL_EXPRESSION, visualFindings, OUT_OF_SIGHT_JS } from './prototype-visual.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } from './cdp.mjs';
import { compareExpression, figmaImage } from './visual-diff.mjs';
import { OUT_DIR } from './names.mjs';
import { underRoot } from './shown-path.mjs';
import { noteFired } from './check-fires.mjs';

const PIECES = new Set(['Page', 'Stack', 'Row', 'Columns', 'Text', 'Missing']);
const key = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const slugOf = (s) => String(s).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x';
const round = (n) => Math.round(n * 10) / 10;

// Every node of a designed screen with its box on the screen. A capture made since x and y were recorded gives them;
// an older one is placed by Figma's auto layout rules (padding, spacing, alignment), and a frame without auto layout
// leaves its children unplaced (their sizes still count).
export function screenBoxes(tree) {
  const out = [];
  const place = (n, x, y, depth) => {
    if (!n) return;
    const X = Number.isFinite(n.x) ? n.x : x, Y = Number.isFinite(n.y) ? n.y : y;
    out.push({ node: n, x: X, y: Y, w: n.w, h: n.h, depth });
    const all = n.children ?? [];
    if (!all.length) return;
    const layout = n.layout ?? 'NONE';
    // A layer placed absolutely inside an auto layout frame is out of its flow: only a recorded x and y place it.
    for (const k of all.filter((c) => c.absolute)) place(k, NaN, NaN, depth + 1);
    const kids = all.filter((c) => !c.absolute);
    if (layout !== 'VERTICAL' && layout !== 'HORIZONTAL') { for (const k of kids) place(k, NaN, NaN, depth + 1); return; }
    const v = layout === 'VERTICAL';
    const [pt, pr, pb, pl] = n.pad ?? [0, 0, 0, 0];
    const main = v ? n.h - pt - pb : n.w - pl - pr, cross = v ? n.w - pl - pr : n.h - pt - pb;
    const sizes = kids.map((k) => (v ? k.h : k.w));
    const sum = sizes.reduce((a, b) => a + b, 0);
    let gap = n.gap ?? 0, cur = 0;
    if (n.justify === 'SPACE_BETWEEN' && kids.length > 1) gap = (main - sum) / (kids.length - 1);
    else if (n.justify === 'CENTER') cur = (main - sum - gap * (kids.length - 1)) / 2;
    else if (n.justify === 'MAX') cur = main - sum - gap * (kids.length - 1);
    kids.forEach((k, i) => {
      const size = v ? k.w : k.h;
      const across = n.align === 'CENTER' ? (cross - size) / 2 : n.align === 'MAX' ? cross - size : 0;
      place(k, X + pl + (v ? across : cur), Y + pt + (v ? cur : across), depth + 1);
      cur += sizes[i] + gap;
    });
  };
  place(tree, 0, 0, 0);
  return out;
}

// The system's components a screen holds, in reading order, by their catalog name.
export function screenInstances(tree, catalog = { components: {} }) {
  const byKey = new Map(Object.keys(catalog.components ?? {}).map((n) => [key(n), n]));
  return screenBoxes(tree).filter((b) => b.node.kind === 'instance').map((b) => {
    const name = byKey.get(key(b.node.component)) ?? byKey.get(key(String(b.node.component).split('/').pop()));
    return name ? { ...b, component: name, props: b.node.props ?? {} } : null;
  }).filter(Boolean);
}

// The composition's nodes with the path the page gives them (data-pt-path: "0", "0.1", "0.1.2").
export function compositionPaths(tree) {
  const out = [];
  const walk = (n, path) => { if (!n) return; out.push({ path, node: n }); (n.children ?? []).forEach((k, i) => walk(k, `${path}.${i}`)); };
  walk(tree, '0');
  return out;
}

// The designed screen a prototype is compared with: the one it redraws (same name), else the one it started from
// (its $note), else the one sharing the most components. Returns { screen, mode: 'redraw' | 'sibling' } or null.
export function screenFor(name, raw, tree, screens = [], catalog = { components: {} }, slug = (s) => key(s)) {
  if (!screens.length) return null;
  const same = screens.find((s) => slug(s.name) === name);
  if (same) return { screen: same, mode: 'redraw' };
  const started = /^Starting point read from the screen "([^"]+)"/.exec(raw?.$note ?? '')?.[1];
  const from = started && screens.find((s) => s.name === started);
  if (from) return { screen: from, mode: 'sibling' };
  const mine = new Set(compositionPaths(tree).map((p) => p.node.component).filter((c) => !PIECES.has(c)));
  let best = null, bestScore = 0;
  for (const s of screens) {
    const theirs = new Set(screenInstances(s.tree, catalog).map((i) => i.component));
    const both = [...mine].filter((c) => theirs.has(c)).length;
    const score = both / (new Set([...mine, ...theirs]).size || 1);
    if (score > bestScore) { best = s; bestScore = score; }
  }
  return best ? { screen: best, mode: 'sibling' } : null;
}

const sameProps = (a = {}, b = {}) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)].filter((k) => k !== 'standInFor'));
  return [...keys].every((k) => key(a[k] ?? '') === key(b[k] ?? '') || a[k] == null || b[k] == null);
};

// The drawn page against the designed screen → [{ kind: 'page' | 'place' | 'size' | 'text', what, message, off }].
// rendered: [{ path, x, y, w, h, fontSize, pad: [t, r, b, l], gaps: [between consecutive children] }] (renderExpression).
// 'page' and 'place' are the prototype's own arrangement; 'size' is a component drawn at another size than Figma's, a
// difference in the component's code (the audit's to fix), never the prototype's.
// drawn: the components the page draws from their code (one the code lacks is a labelled box, its size not its own).
export function compareWithScreen(tree, rendered, screen, { mode = 'redraw', catalog = { components: {} }, tolerance = 2, drawn = null } = {}) {
  const out = [];
  const at = new Map(rendered.map((r) => [r.path, r]));
  const nodes = compositionPaths(tree);
  const root = at.get('0');
  const s = screen.tree ?? {};
  const label = (n) => (n.component === 'Text' ? `the text "${String(n.props?.text ?? '').slice(0, 30)}"` : `the ${n.component}${n.props?.Label ?? n.props?.label ? ` "${n.props.Label ?? n.props.label}"` : ''}`);
  if (root) {
    if (s.w && Math.abs(root.w - s.w) > tolerance) out.push({ kind: 'page', what: 'width', off: Math.abs(root.w - s.w), message: `the page is ${round(root.w)}px wide, the designed screen "${screen.name}" ${s.w}px` });
    const pad = s.pad ?? [0, 0, 0, 0];
    const sides = ['top', 'right', 'bottom', 'left'].filter((_, i) => Math.abs((root.pad?.[i] ?? 0) - (pad[i] ?? 0)) > 1);
    if (sides.length && s.layout && s.layout !== 'NONE') out.push({ kind: 'page', what: 'padding', off: Math.max(...sides.map((x) => Math.abs((root.pad?.[['top', 'right', 'bottom', 'left'].indexOf(x)] ?? 0) - (pad[['top', 'right', 'bottom', 'left'].indexOf(x)] ?? 0)))), message: `the page's padding is ${(root.pad ?? []).map(round).join(' ')}px, "${screen.name}" uses ${pad.join(' ')}px` });
    // The space between the page's sections as drawn (component margins included), against the screen's spacing.
    if (s.layout && s.layout !== 'NONE' && (root.gaps ?? []).length) {
      const want = s.justify === 'SPACE_BETWEEN' ? null : (s.gap ?? 0);
      const off = want == null ? [] : root.gaps.filter((g) => Math.abs(g - want) > 1);
      if (off.length) out.push({ kind: 'page', what: 'spacing', off: Math.max(...off.map((g) => Math.abs(g - want))), message: `the space between the page's sections is ${[...new Set(root.gaps.map(round))].join(', ')}px, "${screen.name}" spaces them ${want}px` });
    }
  }
  // The parts both show, in reading order: the system's components (redrawing the screen: the next instance of the same
  // component; a new page: the same component with the same options, anywhere on the screen), and the same text.
  const figma = screenInstances(s, catalog);
  const texts = screenBoxes(s).filter((b) => b.node.kind === 'text');
  const used = new Set(), usedText = new Set(), pairs = [];
  for (const { path, node } of nodes) {
    const r = at.get(path);
    if (!r) continue;
    if (node.component === 'Text') {
      const i = texts.findIndex((t, j) => !usedText.has(j) && key(t.node.text) && key(t.node.text) === key(node.props?.text));
      if (i < 0) continue;
      usedText.add(i);
      const f = texts[i];
      if (r.fontSize && f.node.size && Math.abs(r.fontSize - f.node.size) > 0.5) out.push({ kind: 'text', what: 'text', off: Math.abs(r.fontSize - f.node.size), message: `${label(node)} is ${round(r.fontSize)}px, ${f.node.size}px in Figma` });
      pairs.push({ path, node, r, f });
      continue;
    }
    if (PIECES.has(node.component) || !catalog.components?.[node.component]) continue;
    const i = figma.findIndex((f, j) => !used.has(j) && f.component === node.component && (mode === 'redraw' || sameProps(f.props, node.props)));
    if (i < 0) continue;
    used.add(i);
    const f = figma[i];
    // Its height is the component's own (a difference in its code, for the audit). Its width may be the screen's: an
    // instance stretched or resized there, which no option of the prototype sets.
    const own = !drawn || drawn.has(node.component);
    if (own && Math.abs(r.h - f.h) > 1) out.push({ kind: 'size', what: node.component, off: Math.abs(r.h - f.h), message: `${label(node)} is drawn ${round(r.h)}px tall, ${f.h}px in Figma (the component's own size: a difference in its code, for the audit)` });
    if (own && !f.node.fillW && Math.abs(r.w - f.w) > Math.max(2, f.w * 0.04)) out.push({ kind: 'size', what: node.component, off: Math.abs(r.w - f.w), message: `${label(node)} is drawn ${round(r.w)}px wide, ${f.w}px on the screen in Figma (the component's width, or the instance resized on the screen)` });
    pairs.push({ path, node, r, f });
  }
  // Redrawing the screen: each part's place against what comes before it in the same container of the composition
  // (the space between them, across a Row or down anything else, and their alignment), and the page's first part from
  // its corner. What comes before may be a whole group (a Row of chips): its extent is the box around the parts in it
  // both sides show. So a part drawn wider moves nothing after it into a finding, and parts in different columns are
  // never compared. Parts that overlap in Figma (one placed over another) are not a flow and are left out.
  if (mode === 'redraw') {
    const add = (p, off, message) => out.push({ kind: 'place', what: p.node.component, off: Math.abs(off), message });
    const ok = (b) => b && Number.isFinite(b.x) && Number.isFinite(b.y);
    const kindAt = new Map(nodes.map((x) => [x.path, x.node.component]));
    const extent = (path, side) => {
      const boxes = pairs.filter((p) => (p.path === path || p.path.startsWith(`${path}.`)) && ok(p.f)).map((p) => p[side]);
      if (!boxes.length) return null;
      const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
      return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
    };
    for (const p of pairs) {
      if (!ok(p.f)) continue;
      const parts = p.path.split('.'), parent = parts.slice(0, -1).join('.'), at = Number(parts[parts.length - 1]);
      let prev = null;
      for (let i = at - 1; i >= 0 && !prev; i--) { const f = extent(`${parent}.${i}`, 'f'); if (f) prev = { f, r: extent(`${parent}.${i}`, 'r'), node: nodes.find((x) => x.path === `${parent}.${i}`).node }; }
      if (!prev) {
        if (parent !== '0') continue;
        const dx = p.r.x - p.f.x, dy = p.r.y - p.f.y;
        const msgs = [Math.abs(dy) > tolerance ? `${round(Math.abs(dy))}px ${dy > 0 ? 'lower' : 'higher'}` : null, Math.abs(dx) > tolerance ? `${round(Math.abs(dx))}px ${dx > 0 ? 'further right' : 'further left'}` : null].filter(Boolean);
        if (msgs.length) add(p, Math.max(Math.abs(dx), Math.abs(dy)), `${label(p.node)} sits ${msgs.join(' and ')} than in "${screen.name}" (from the page's top left corner)`);
        continue;
      }
      const beside = kindAt.get(parent) === 'Row';
      const space = (b, a) => (beside ? b.x - (a.x + a.w) : b.y - (a.y + a.h));
      const align = (b, a) => (beside ? b.y - a.y : b.x - a.x);
      if (space(p.f, prev.f) < 0) continue;
      const before = PIECES.has(prev.node.component) && prev.node.component !== 'Text' ? `the ${prev.node.component === 'Row' ? 'row' : 'group'} above it` : label(prev.node);
      const ds = space(p.r, prev.r) - space(p.f, prev.f), da = align(p.r, prev.r) - align(p.f, prev.f);
      if (Math.abs(ds) > tolerance) add(p, ds, `the space between ${before} and ${label(p.node)} is ${round(space(p.r, prev.r))}px, ${round(space(p.f, prev.f))}px in "${screen.name}"`);
      else if (Math.abs(da) > tolerance) add(p, da, `${label(p.node)} sits ${round(Math.abs(da))}px ${beside ? (da > 0 ? 'lower' : 'higher') : (da > 0 ? 'further right' : 'further left')} against ${before} than in "${screen.name}"`);
    }
  }
  const order = { page: 0, place: 1, text: 2, size: 3 };
  const seen = new Set();
  return noteFired('prototype-render.mjs', out.filter((d) => !seen.has(d.message) && seen.add(d.message)).sort((a, b) => order[a.kind] - order[b.kind] || b.off - a.off), { kinds: ['page', 'place', 'text', 'size'] });
}

// What the page measures, from the browser: every drawn node's box relative to the page, its font size, the padding of
// the engine's pieces and the space between their children.
export const RENDER_EXPRESSION = `(() => {
  const root = document.querySelector('[data-pt-path="0"]');
  if (!root) return null;
  const o = root.getBoundingClientRect();
  return [...document.querySelectorAll('[data-pt-path]')].map((e) => {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    const kids = [...e.children].filter((k) => k.hasAttribute('data-pt-path')).map((k) => k.getBoundingClientRect());
    const row = s.flexDirection === 'row';
    const gaps = kids.slice(1).map((k, i) => row ? k.left - kids[i].right : k.top - kids[i].bottom);
    return { path: e.getAttribute('data-pt-path'), x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height, fontSize: parseFloat(s.fontSize),
      pad: [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map(parseFloat), gaps };
  });
})()`;

// Part of what a page keeps out of sight: a menu that is closed (a box of no width that hides the rest), a bar clipped away
// until something is chosen, a part faded out. Nobody sees it, so none of its words are cut and none of it runs past.
export { OUT_OF_SIGHT_JS };
// What is still moving into place at a new width (a side menu opening), waited for; an animation without end is not.
export const STILL_JS = `() => Promise.race([new Promise((r) => setTimeout(r, 1500)), Promise.all((document.getAnimations ? document.getAnimations() : []).filter((a) => a.effect && a.effect.getComputedTiming().endTime !== Infinity).map((a) => a.finished.catch(() => null)))])`;

// How the page works, tried in the browser: each part that opens another (a dialog, a menu) is clicked, the part must
// show with the focus inside it, Escape must close it and the focus go back; each field must take what is typed; each
// toggle (a switch, a toggle button) must flip when clicked and flip back; each part that shows another (aria-expanded
// with aria-controls) must show it and hide it again. Then every control none of those covered is clicked once and the
// page watched: a control that changes nothing at all is the one a reviewer finds by hand, and it says nothing about
// itself in its markup - a sortable header, a row, a checkbox that marks every one, load more.
//
// `root` is where the page is: the engine's own prototype canvas by default, and a page written in the product's own
// code passes the box it was drawn in (page-render.mjs). The overlay checks read the canvas's own attributes, so on a
// code page they simply match nothing and the rest still runs.
// → [{ kind: 'opens', id, by, opened, focusInside, closed, focusBack } | { kind: 'field', path, where, takes }
//    | { kind: 'toggle', by, flips } | { kind: 'shows', by, shows } | { kind: 'acts', by, changed }]
// Words or a control a system keeps for a screen reader alone (one pixel, clipped): nobody sees them, so nothing of them
// is cut, and what a person taps is the label. Written once, for the two measurements that ask it in the page.
export const UNSEEN = `(e) => { for (let a = e, i = 0; a && a.nodeType === 1 && i < 4; a = a.parentElement, i++) { const cs = getComputedStyle(a), b = a.getBoundingClientRect(); if (b.width <= 2 && b.height <= 2 && /absolute|fixed/.test(cs.position) && /hidden|clip/.test(cs.overflow + cs.overflowX)) return true; } return false; }`;

export const INTERACT_EXPRESSION = (root = '#pt-canvas') => `(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = [];
  // The part with the focus, inside a web component too: the page alone names only the component.
  const focused = () => { let a = document.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return a; };
  const shown = (e) => !!e && e.isConnected && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  // What a control is called, for a line a person reads. The engine's own canvas marks every part with a path, and
  // a page running in the product has none: a control with no words - an icon-only close, a back chevron - came out
  // as "undefined changes nothing when it is clicked", which names nothing and reads as a fault in the engine.
  // Its title, then the icon it carries, then what it is: a control nobody can name is worth saying plainly, since
  // nobody using a screen reader can name it either.
  // A control inside a custom element's shadow root says the words slotted into it (a Lit button's label is the
  // host's own text, put in its <slot>), not only the text it holds.
  const shownWords = (e) => { let out = ''; const walk = (n) => { if (n.nodeType === 3) { out += n.textContent; return; } if (n.nodeType !== 1 && n.nodeType !== 11) return; if (n.localName === 'slot' && n.assignedNodes) { const got = n.assignedNodes({ flatten: true }); for (const k of got.length ? got : n.childNodes) walk(k); return; } for (const k of n.childNodes) walk(k); }; walk(e); return out; };
  const name = (t) => {
    const said = (t.getAttribute('aria-label') || shownWords(t) || '').trim().replace(/\\s+/g, ' ').slice(0, 60);
    if (said) return said;
    const label = [...(t.labels || [])].map((l) => shownWords(l)).join(' ').trim().replace(/\\s+/g, ' ').slice(0, 60);
    if (label) return label;
    const path = t.getAttribute('data-pt-path') || (t.closest('[data-pt-path]') && t.closest('[data-pt-path]').getAttribute('data-pt-path'));
    if (path) return path;
    const title = (t.getAttribute('title') || t.getAttribute('data-tooltip') || '').trim();
    if (title) return title.slice(0, 60);
    const icon = t.querySelector('[class*="icon"], svg, use');
    const cls = icon ? String(icon.getAttribute('class') || icon.getAttribute('href') || icon.getAttribute('xlink:href') || '') : '';
    const named = /([a-z][a-z0-9]+(?:-[a-z0-9]+)+)/i.exec(cls);
    if (named) return 'the ' + named[1] + ' control';
    const own = [...t.classList].find((c) => !/^(?:v|dse|css|sc)-/.test(c));   // where to look for it, when nothing names it
    return 'an unnamed ' + t.tagName.toLowerCase() + (own ? ' (.' + own + ')' : '');
  };
  const FIELDS = 'input:not([type]), input[type=text], input[type=search], input[type=email], input[type=url], input[type=tel], input[type=password], textarea';
  const howMany = () => [...document.querySelectorAll('body *')].filter(shown).length;
  const fields = async (root, where) => {
    for (const f of [...root.querySelectorAll(FIELDS)]) {
      if (f.disabled || !shown(f)) continue;
      const before = f.value; f.focus();
      // A field that is read only because a panel of its own fills it (a date, a time) is used by opening that panel.
      if (f.readOnly) {
        const was = howMany(); let threw = null;
        const onError = (e) => { threw = threw || String((e && (e.reason || e.error || e.message)) || 'it threw').split('\\n')[0].slice(0, 120); };
        const box = f.closest('[data-dse-case]'), app = box && box.__vue_app__, mine = app && app.config ? app.config.errorHandler : null;
        window.addEventListener('error', onError); window.addEventListener('unhandledrejection', onError);
        if (app && app.config) app.config.errorHandler = (e) => { onError(e); };
        f.click(); await wait(250);
        if (app && app.config) app.config.errorHandler = mine;
        window.removeEventListener('error', onError); window.removeEventListener('unhandledrejection', onError);
        if (threw) { out.push({ kind: 'panel', by: name(f), threw }); continue; }
        const opened = howMany() > was + 1;
        if (opened) { f.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); f.blur(); document.body.click(); await wait(100); continue; }
      }
      out.push({ kind: 'field', path: (f.closest('[data-pt-path]') || f).getAttribute('data-pt-path'), where, by: name(f), takes: focused() === f && !f.readOnly });
      f.value = before;
    }
  };
  const canvas = document.querySelector(${JSON.stringify(root)});
  if (!canvas) return out;
  // A form nothing on the page handles is sent the browser's own way: the page loads again, and what was tried so far
  // went with it, so nothing was said of the page at all. Held here, once every handler has had its turn, and said.
  let sent = false, answered = false, chooses = false;
  // A button that opens the computer's own box to choose a file or a date shows it outside the page: that is its answer.
  window.addEventListener('click', (e) => { const t = e.composedPath()[0]; if (t?.matches?.('input[type=file]')) { chooses = true; e.preventDefault(); } }, true);
  window.addEventListener('submit', (e) => { answered = e.defaultPrevented; if (!e.defaultPrevented) { sent = true; e.preventDefault(); } });
  await fields(canvas, null);
  for (const t of [...canvas.querySelectorAll('[data-pt-opens]')]) {
    const id = t.getAttribute('data-pt-opens');
    const by = (t.getAttribute('aria-label') || t.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 60) || t.getAttribute('data-pt-path');
    t.click(); await wait(80);
    const el = document.querySelector('[data-pt-overlay="' + id + '"]');
    const opened = shown(el);
    const focusInside = opened && el.contains(document.activeElement);
    if (opened) await fields(el, id);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    let closed = false;
    for (let i = 0; i < 40 && !closed; i++) { await wait(50); closed = !document.querySelector('[data-pt-layer="' + id + '"]'); }
    out.push({ kind: 'opens', id, by, opened, focusInside, closed, focusBack: closed && document.activeElement === t });
  }
  for (const t of [...canvas.querySelectorAll('[aria-pressed], [role="switch"], [role="checkbox"]')].filter((t) => !t.matches('input') && !t.hasAttribute('data-pt-opens') && !t.disabled && t.getAttribute('aria-disabled') !== 'true' && shown(t)).slice(0, 8)) {
    const a = t.hasAttribute('aria-pressed') ? 'aria-pressed' : 'aria-checked', was = t.getAttribute(a);
    t.click(); await wait(60);
    const flipped = t.getAttribute(a) !== was;
    t.click(); await wait(60);
    let flips = flipped && t.getAttribute(a) === was;
    // One choice of several (the days of a month, a set of sizes) stays on when clicked again and gives way to another:
    // it is held to that. One drawn anew by its own click is asked where it now is.
    if (!flips) {
      const root = t.getRootNode(), on = (x) => x.getAttribute(a) === 'true', group = t.closest('[role="group"], [role="grid"], [role="radiogroup"], table, fieldset') || t.parentNode || root;
      const others = [...(group.querySelectorAll ? group : root).querySelectorAll('[' + a + ']')].filter((x) => x !== t && !x.disabled && x.getAttribute('aria-disabled') !== 'true' && shown(x));
      const other = others.find((x) => !on(x));
      if (t.isConnected && on(t) && other) { other.click(); await wait(60); flips = !on(t) || (!other.isConnected && !t.isConnected); }
      else if (!t.isConnected) flips = true;
    }
    out.push({ kind: 'toggle', by: name(t), flips });
  }
  for (const d of [...canvas.querySelectorAll('[aria-expanded][aria-controls]')].filter((d) => !d.hasAttribute('data-pt-opens') && shown(d)).slice(0, 8)) {
    const ids = String(d.getAttribute('aria-controls')).split(/\\s+/).filter(Boolean), was = d.getAttribute('aria-expanded') === 'true';
    // Looked up where the control sits, a web component's own shadow root first, and closed when it is folded to no height
    // too. One that opens or closes with an animation is given the time of it, and a busy computer three seconds: a menu that worked was called broken when many pages were drawn at once.
    const own = d.getRootNode(), at = (id) => (own.getElementById && own.getElementById(id)) || document.getElementById(id);
    const vis = () => ids.some((id) => { const e = at(id); return shown(e) && e.getBoundingClientRect().height > 1; });
    const turns = async (open) => { for (let i = 0; i < 60; i++) { await wait(50); if (vis() === open) return true; } return false; };
    d.click();
    const one = await turns(!was);
    d.click();
    out.push({ kind: 'shows', by: name(d), shows: await turns(was) && one });
  }
  // Everything else a person would click. The checks above read what a control says about itself; a sortable header,
  // a row, a checkbox over a list, load more say nothing, and a reviewer finds them by clicking. So click and watch:
  // a control that changes no element, no attribute and no text anywhere is the one that does nothing. Done last,
  // because unlike the checks above this leaves the page as the click left it.
  const seen = new Set(out.map((i) => i.by));
  const TO_CLICK = 'button, [role=button], [role=tab], [role=menuitem], [role=columnheader][aria-sort], [role=columnheader][tabindex], th[aria-sort], th[tabindex], [role=row][tabindex], tr[tabindex], summary, input[type=checkbox], input[type=radio]'
    // What a message asks for (send your reading) is the one link of a prototype that has to lead somewhere.
    + ['[role=alert]', '[role=status]', '[role=alertdialog]', '[class*=notification]', '[class*=callout]', '[class*=banner]'].map((m) => ', ' + m + ' a[href^="#"]').join('');
  const outOfSight = ${OUT_OF_SIGHT_JS};
  const offered = (t) => (shown(t) && !outOfSight(t.parentElement, canvas) && !t.disabled && t.getAttribute('aria-disabled') !== 'true'
    && !t.hasAttribute('data-pt-opens') && !t.hasAttribute('aria-pressed') && !t.matches('[role=switch], [role=checkbox]') && !t.hasAttribute('aria-expanded')
    // A column's cell that holds its own button is sorted by the button: clicking the cell beside it owes nothing.
    && !(t.matches('th, [role=columnheader]') && t.querySelector('button, [role=button]'))
    && !seen.has(name(t)));
  const rest = [...canvas.querySelectorAll(TO_CLICK)].filter(offered);
  // A control that takes the page to another view takes the others with it: the ones still there are tried, then what the
  // new view brought, never a control that is no longer on the page.
  const clicked = new Set(), names = new Set();
  const next = () => rest.find((t) => !clicked.has(t) && t.isConnected && shown(t) && !t.disabled)
    || [...canvas.querySelectorAll(TO_CLICK)].find((t) => !clicked.has(t) && !names.has(name(t)) && !rest.includes(t) && offered(t));
  for (let n = 0, t; n < 12 && (t = next()); n++) {
    clicked.add(t); names.add(name(t));
    // Under an open dialog nobody reaches it: what it does is known only if it answers.
    const over = [...document.querySelectorAll('[aria-modal="true"]')].some((d) => shown(d) && !d.contains(t));
    let changed = false;
    const ob = new MutationObserver(() => { changed = true; });
    // A web component answers inside its own shadow root, which the page's watch never reaches: each one is watched too.
    const all = { subtree: true, childList: true, attributes: true, characterData: true }, ticked = t.checked;
    // What a field holds is no attribute: a button that empties one changes only that.
    const kept = () => [...canvas.querySelectorAll('input, textarea, select')].map((f) => f.value).join('\\u0000'), values = kept();
    // The one already chosen in its row (a filter's "All", the view shown) is marked in a way none beside it is, and
    // choosing it again has nothing to do.
    const beside = t.parentElement ? [...t.parentElement.children].filter((k) => k !== t && k.tagName === t.tagName) : [];
    const chosen = beside.length > 0 && ([...t.classList].some((c) => /select|activ|current|chosen|checked|(^|-)on$/i.test(c) && beside.every((k) => !k.classList.contains(c))) || ['aria-selected', 'aria-current', 'aria-checked'].some((a) => t.hasAttribute(a) && t.getAttribute(a) !== 'false' && beside.every((k) => k.getAttribute(a) !== t.getAttribute(a))));
    ob.observe(canvas, all);
    for (const e of canvas.querySelectorAll('*')) if (e.shadowRoot) ob.observe(e.shadowRoot, all);
    // A control that leaves the page is not one that does nothing: the click is let through and the page watched.
    // Three ways a page moves, because a prototype does not have to move the way a plain link does: the address,
    // the router the page was drawn with (a memory history never touches the address, so a routed page looked
    // inert), and the control throwing - a handler that failed is wired and did not run, which is a different
    // thing from a control that does nothing, and saying the first as the second sends a person to the wrong fix.
    const already = chosen || t.getAttribute('aria-selected') === 'true' || t.getAttribute('aria-checked') === 'true' || (t.hasAttribute('aria-current') && t.getAttribute('aria-current') !== 'false');
    const before = location.href;
    // Sending a person to the field to fix is an answer too: nothing holds the focus as it is clicked, so what does after was given it.
    const held = focused(); if (held && held.blur) held.blur();
    const router = window.__dseRouter;
    const route = router && router.currentRoute && router.currentRoute.value ? router.currentRoute.value.fullPath : null;
    let threw = null;
    const onError = (e) => { threw = threw || String((e && (e.reason || e.error || e.message)) || 'it threw').split('\\n')[0].slice(0, 120); };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onError);
    // An app handles its own errors (the showroom gives each one a handler, as a product's own entry does), and one
    // thrown inside a handler never reaches the window: without this, a control whose handler failed read as a
    // control that does nothing. Listened to for the click only, and the app's own handler put back after.
    const box = t.closest('[data-dse-case]');
    const app = box && box.__vue_app__;
    const mine = app && app.config ? app.config.errorHandler : null;
    if (app && app.config) app.config.errorHandler = (e) => { onError(e); };
    sent = answered = chooses = false;
    // A page drawn with its error already on it answers a second try with the same error: that is its answer.
    const wrong = [...canvas.querySelectorAll('[aria-invalid="true"], [data-invalid="true"], [role="alert"]')].some(shown);
    try { t.click(); } catch (e) { onError(e); }
    await wait(120);
    if (app && app.config) app.config.errorHandler = mine;
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onError);
    ob.disconnect();
    // What the click left on the page is measured before the next one takes it away.
    if (window.__dseAfterClick) await window.__dseAfterClick().catch(() => {});
    const went = router && router.currentRoute && router.currentRoute.value ? router.currentRoute.value.fullPath : null;
    // Taking the person to a field (the one to put right) is an answer too.
    const moved = !!focused() && focused() !== t && focused() !== document.body;
    // The browser's own box or radio fills by itself, and says so in no attribute: ticked is what it does. One already
    // chosen stays so when it is clicked, which is right too.
    if (t.matches('input[type=checkbox], input[type=radio]') && (t.checked !== ticked || (t.type === 'radio' && t.checked))) changed = true;
    if (chooses || kept() !== values) changed = true;
    // The tab, the filter or the page already chosen stays so when it is clicked.
    if ((over || already || (wrong && (answered || t.closest('form')?.querySelector('[aria-invalid="true"], [data-invalid="true"]')))) && !changed && !moved && !threw) continue;
    // In a dialog another click has just closed and that is still fading away: nobody would reach it either.
    if (!changed && !moved && !threw && t.closest('[role=dialog], [role=alertdialog], dialog, [aria-modal]')) { await wait(400); if (!shown(t)) continue; }
    // Kept off the keyboard's way and with nothing to do (a step only shown): the component draws a button there whether
    // or not it leads anywhere, and the page cannot change that.
    if (!changed && !moved && !threw && (/(?:^|[ _-])(?:un|non-?|not-?)(?:click|press|interact)/i.test(t.getAttribute('class') || '') || (t.getAttribute('tabindex') === '-1' && !t.matches('[role=tab], [role=radio], [role=option], [role^=menuitem], [role=treeitem], [role=gridcell], [role=switch], [role=checkbox]')))) continue;
    out.push({ kind: 'acts', by: name(t), changed: changed || moved || (t.matches('a[href^="#"]') ? Boolean(t.hash.length > 1 && document.getElementById(t.hash.slice(1))) || location.href.split('#')[0] !== before.split('#')[0] : location.href !== before) || (route !== null && went !== route), ...(sent && !changed && !moved ? { reloads: true } : {}), ...(threw ? { threw } : {}) });
  }
  return out;
})()`;

// What each line says, as the check it is registered under (feature-checks.mjs): the lines are counted under their
// check by what they say (check-fires.mjs). A control that threw where it was tried is unproven, never a fault.
export const INTERACTION_SAID = [['opens-nothing', /does not open /], ['focus-outside', /opens without the focus inside/], ['no-escape', /does not close with Escape/], ['focus-not-back', /does not give the focus back/],
  ['field-no-typing', /takes no typing/], ['panel-broken', /breaks when its panel opens/], ['toggle-stuck', /does not turn on and off/], ['shows-nothing', /does not show and hide/], ['acts-nothing', /changes nothing on the page/]];
export const interactionKind = (line) => INTERACTION_SAID.find(([, re]) => re.test(line))?.[0] ?? null;

// The lines for what did not work: a part that does not open what it names, an overlay that keeps the focus out or
// does not close with Escape, a field that takes no typing.
export function interactionLines(list = []) {
  const out = [];
  for (const i of list) {
    if (i.kind === 'opens') {
      if (!i.opened) out.push(`⚠️  "${i.by}" does not open ${i.id}`);
      else {
        if (!i.focusInside) out.push(`⚠️  ${i.id} opens without the focus inside it`);
        if (!i.closed) out.push(`⚠️  ${i.id} does not close with Escape`);
        else if (!i.focusBack) out.push(`⚠️  closing ${i.id} does not give the focus back to "${i.by}"`);
      }
    } else if (i.kind === 'field' && !i.takes) out.push(`⚠️  the field ${i.path ? `at ${i.path}` : i.by ? `"${i.by}"` : 'on the page'}${i.where ? ` in ${i.where}` : ''} takes no typing`);
    else if (i.kind === 'panel' && i.threw) out.push(`⚠️  the field "${i.by}" breaks when its panel opens (${i.threw}): what the page gives it is probably not what it reads`);
    else if (i.kind === 'toggle' && !i.flips) out.push(`⚠️  "${i.by}" does not turn on and off when clicked`);
    else if (i.kind === 'shows' && !i.shows) out.push(`⚠️  "${i.by}" does not show and hide what it controls`);
    else if (i.kind === 'acts' && !i.changed && i.threw) out.push(`⚠️  "${i.by}" is wired and threw where it was tried (${i.threw}): it needs something this page was drawn without, so whether it works is unproven here`);
    else if (i.kind === 'acts' && !i.changed && i.reloads) out.push(`⚠️  "${i.by}" changes nothing on the page when it is clicked: it sends its form, which nothing handles, so the page only loads again (answer it where the form is sent: its submit event, with what the person meets next, such as the page's error state or a message)`);
    else if (i.kind === 'acts' && !i.changed) out.push(`⚠️  "${i.by}" changes nothing on the page when it is clicked: show what the person meets next (a message, an error state, the details)`);
  }
  return noteFired('prototype-render.mjs', out, { kinds: INTERACTION_SAID.map(([k]) => k), kindOf: interactionKind });
}

// Every state at every screen width, with the words as written and 40% longer (as a translation makes them): what
// runs past the screen's edge, a text cut or spilling out of its box, a control's label on two lines, and on a phone a
// target smaller than 24px with another beside it (WCAG 2.5.8). → [{ kind, path, component, text, w, h, over }]
export const FIT_EXPRESSION = (state, pseudo, phone) => `(async () => {
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  window.__ptShow(${JSON.stringify(state)});
  const canvas = document.getElementById('pt-canvas'), root = document.querySelector('[data-pt-path="0"]');
  if (!root) return [];
  root.style.width = '100%'; root.style.maxWidth = '100%';
  const orig = new Map();
  const texts = () => { const out = [], w = document.createTreeWalker(canvas, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.textContent.trim() && !n.parentNode.closest('svg, script, style')) out.push(n); return out; };
  if (${pseudo ? 'true' : 'false'}) {
    const acc = { a: 'å', e: 'é', i: 'î', o: 'ö', u: 'ü', c: 'ç', n: 'ñ', s: 'š', y: 'ý', A: 'Å', E: 'É', I: 'Î', O: 'Ö', U: 'Ü', C: 'Ç', N: 'Ñ', S: 'Š' };
    const longer = (t) => { const core = t.trim(); if (!core || /^(?:\\S+\\.[a-z][a-z0-9]{1,4}|\\S+@\\S+|\\p{L}{0,3}[^\\p{L}]*\\d[^\\p{L}]*\\p{L}{0,3})$/iu.test(core)) return t; const pad = Math.max(2, Math.ceil(core.length * 0.4)); return t.replace(core, core.replace(/[a-zA-Z]/g, (c) => acc[c] || c) + ' ' + ('ẋ'.repeat(pad).match(/.{1,12}/gu) || []).join(' ')); };
    for (const n of texts()) { orig.set(n, n.textContent); n.textContent = longer(n.textContent); }
    for (const f of canvas.querySelectorAll('input[placeholder], textarea[placeholder]')) f.placeholder = longer(f.placeholder);
  }
  await frame(); await (${STILL_JS})();
  const out = [], outOfSight = ${OUT_OF_SIGHT_JS}, tiny = ${UNSEEN}, unseen = (e) => outOfSight(e, canvas) || tiny(e);
  const where = (el) => { const p = el.closest('[data-pt-path]'); const c = el.closest('[data-pt-component]'); return { path: p ? p.getAttribute('data-pt-path') : null, component: c ? c.getAttribute('data-pt-component') : null }; };
  const say = (n) => (orig.get(n) ?? n.textContent).trim().replace(/\\s+/g, ' ').slice(0, 60);
  const vw = document.documentElement.clientWidth;
  const wordsIn = (e) => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); const out = []; let n; while ((n = w.nextNode())) if (n.textContent.trim() && !n.parentNode.closest('svg')) out.push((orig.get(n) ?? n.textContent).trim()); return out.join(' ').replace(/\\s+/g, ' '); };
  // Past the screen's edge: the innermost parts that reach beyond it (measured, since a system's CSS often hides the
  // page's own overflow), unless a part between them and the page scrolls or cuts on purpose.
  const scrolls = (e) => { for (let a = e.parentElement; a && a !== canvas; a = a.parentElement) { const cs = getComputedStyle(a); if (/auto|scroll|hidden|clip/.test(cs.overflowX) && a.getBoundingClientRect().right <= vw + 1) return true; } return false; };
  const past = [...canvas.querySelectorAll('[data-pt-path]')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > vw + 1 || b.left < -1) && !scrolls(e) && !unseen(e); });
  for (const e of past.filter((e) => !past.some((o) => o !== e && e.contains(o))).slice(0, 6)) { const b = e.getBoundingClientRect(); out.push({ kind: 'wide', ...where(e), text: wordsIn(e).slice(0, 40), over: Math.round(Math.max(b.right - vw, -b.left)), screen: vw }); }
  const CONTROL = 'button, a, label, [role=button], [role=tab], [role=switch], [role=option], [role=menuitem], [role=checkbox], [role=radio]';
  for (const n of texts()) {
    const el = n.parentElement; if (!el || !el.getClientRects().length || unseen(el) || getComputedStyle(el).visibility !== 'visible') continue;   // a placeholder kept for its room is read by nobody
    const r = document.createRange(); r.selectNodeContents(n);
    const tr = r.getBoundingClientRect(); if (!tr.width) continue;
    const lines = new Set([...r.getClientRects()].filter((x) => x.width > 1).map((x) => Math.round(x.top))).size;
    // Cut: a box between the words and the page that hides what does not fit, or an ellipsis.
    let cut = null;
    for (let a = el; a && a !== canvas; a = a.parentElement) {
      const cs = getComputedStyle(a), ar = a.getBoundingClientRect();
      const hides = /hidden|clip/.test(cs.overflowX);
      if ((hides || cs.textOverflow === 'ellipsis') && (tr.right > ar.right + 1 || tr.left < ar.left - 1 || (a === el && a.scrollWidth > a.clientWidth + 1))) { cut = a; break; }
      if (a.hasAttribute('data-pt-component')) break;
    }
    const box = el.closest('[data-pt-component]') || el;
    if (cut) out.push({ kind: 'cut', ...where(el), text: say(n) });
    else if (box !== el && tr.right > box.getBoundingClientRect().right + 1) out.push({ kind: 'spill', ...where(el), text: say(n) });
    else if (lines > 1 && !el.closest('h1, h2, h3, h4, h5, h6, th, [role=heading], [role=columnheader], [aria-live], [role=status]') && el.closest(CONTROL) && !(el.closest('label') && el.closest('label').control && /^(?:radio|checkbox)$/.test(el.closest('label').control.type)) && [...el.closest(CONTROL).querySelectorAll('*')].filter((x) => [...x.childNodes].some((t) => t.nodeType === 3 && t.textContent.trim())).length < 4 && canvas.contains(el.closest(CONTROL))) out.push({ kind: 'wraps', ...where(el), text: say(n), lines });
  }
  if (${phone ? 'true' : 'false'}) {
    for (const t of canvas.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=option], [role=link]')) {
      const b = t.getBoundingClientRect(); if (!b.width || !b.height || (b.width <= 2 && b.height <= 2) || (t.parentElement && unseen(t.parentElement))) continue;   // a control faded out over its own drawn box is still tapped
      const lab = t.closest('label'); const lb = lab && canvas.contains(lab) ? lab.getBoundingClientRect() : null;
      // What a click lands on: the control, its label, and a ::before or ::after it lays over a bigger box (a list row's
      // button that covers the row).
      const hit = [lb, ...[...(t.labels || [])].filter((l) => canvas.contains(l)).map((l) => l.getBoundingClientRect()), ...['::before', '::after'].map((ps) => {
        const cs = getComputedStyle(t, ps); if (cs.content === 'none' || cs.position !== 'absolute' || cs.pointerEvents === 'none') return null;
        let cb = t; while (cb && cb !== document.body && getComputedStyle(cb).position === 'static') cb = cb.parentElement;
        if (!cb) return null; const r = cb.getBoundingClientRect(), px = (v) => (/px$/.test(v) ? parseFloat(v) : null);
        const top = px(cs.top), right = px(cs.right), bottom = px(cs.bottom), left = px(cs.left);
        if ([top, right, bottom, left].some((v) => v == null)) return null;
        return { width: r.width - left - right, height: r.height - top - bottom };
      })].filter(Boolean);
      const w = Math.max(b.width, ...hit.map((x) => x.width)), h = Math.max(b.height, ...hit.map((x) => x.height));
      if ((w < 24 || h < 24) && !(${CLEAR_AROUND})(t, canvas)) out.push({ kind: 'target', ...where(t), text: (t.getAttribute('aria-label') || t.textContent || t.getAttribute('placeholder') || '').trim().replace(/\\s+/g, ' ').slice(0, 40), w: Math.round(w), h: Math.round(h) });
    }
  }
  if (orig.size) window.__ptShow(${JSON.stringify(state)});
  return out;
})()`;

// A width as a line says it: its name and its pixels, once when the pixels are its name.
export const widthSaid = (w) => (w.name === `${w.px}px` ? w.name : `${w.name} (${w.px}px)`);

// The screen widths a prototype is tried at: Figma's breakpoints, else a phone's, a tablet's and a desktop's.
// own: the width the page gives itself (a window a product opens at that size), tried too, and the one its states are
// pictured at.
// A small target with room around it is as easy to hit as a big one: WCAG 2.5.8 passes it when a circle of 24px on its
// centre touches no other target, nor another small one's circle.
export const TARGETS = 'button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=option], [role=link]';
export const CLEAR_AROUND = `(t, root) => {
  const b = t.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
  return ![...root.querySelectorAll(${JSON.stringify(TARGETS)})].some((o) => {
    if (o === t || o.contains(t) || t.contains(o) || !o.checkVisibility()) return false;
    const r = o.getBoundingClientRect(); if (!r.width || !r.height) return false;
    if (Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)) < 12) return true;
    return (r.width < 24 || r.height < 24) && Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y) < 24;
  });
}`;
export function screenWidths(breakpoints = [], { own = null } = {}) {
  const usual = [{ name: 'Phone', px: 375 }, { name: 'Tablet', px: 768 }, { name: 'Desktop', px: 1280 }];
  const list = (breakpoints ?? []).filter((b) => Number.isFinite(b.px) && b.px >= 240).map((b) => ({ name: b.name ?? b.label, px: Math.round(b.px) })).sort((a, b) => a.px - b.px);
  // A name that says how a width is written (min-width), or one several share, names none of them: its pixels do.
  const often = (n) => list.filter((b) => String(b.name).toLowerCase() === String(n).toLowerCase()).length > 1;
  for (const b of list.map((b) => ({ b, by: !b.name || /^(?:min|max)-?(?:width)?$/i.test(b.name) || often(b.name) })).filter((x) => x.by)) b.b.name = `${b.b.px}px`;
  // Two a few pixels apart are one line written from both sides (max 767, min 768): the one the next layout starts at.
  const out = list.filter((b, i) => !(list[i + 1] && list[i + 1].px - b.px <= 8));
  // A system says where its layout changes. What is narrower than its first or wider than its last is a screen too.
  if (!out.length) out.push(...usual);
  if (out[0].px > 480) out.unshift(usual[0]);
  if (out.at(-1).px < 1024) out.push(usual[2]);
  const w = Math.round(Number(own));
  if (Number.isFinite(w) && w >= 240) { const same = out.find((x) => x.px === w); if (same) same.own = true; else out.push({ name: 'Its own', px: w, own: true }); }
  // Several widths of one name (each breakpoint's own "minWidth") are told apart by what they measure: the picture of one
  // was saved over the other's.
  const same = new Set(out.map((x) => x.name).filter((n, i, all) => !n || all.indexOf(n) !== i));
  return out.map((x) => (same.has(x.name) ? { ...x, name: `${x.px}px` } : x)).sort((a, b) => a.px - b.px);
}

// How a line says a width: its name and its size, or the size alone where that is its name.

// Everything found across states, widths and text lengths, one line per problem with where it happens.
// raw: [{ state, width, longer, issues }] → [{ kind, path, component, text, states, widths, longerOnly, … }]
export function fitFindings(raw = []) {
  const by = new Map();
  for (const run of raw) for (const i of run.issues ?? []) {
    const key = /^(wide|target)$/.test(i.kind) ? `${i.kind}|${i.path}` : `${i.kind}|${i.path}|${i.text}`;
    if (!by.has(key)) by.set(key, { ...i, states: [], widths: [], asWritten: false });
    const f = by.get(key);
    if (!f.states.includes(run.state)) f.states.push(run.state);
    // Where it happens with the words as written, never the widths where only longer words do it: a button said to wrap at
    // every width wrapped at one.
    if (run.longer) { if (!f.longerAt?.includes(run.width)) (f.longerAt ??= []).push(run.width); if (i.over > (f.over ?? 0)) f.over = i.over; continue; }
    f.asWritten = true;
    if (!f.widths.includes(run.width)) f.widths.push(run.width);
    if (i.over > (f.over ?? 0)) f.over = i.over;
  }
  for (const f of by.values()) { if (!f.asWritten) f.widths = f.longerAt ?? []; delete f.longerAt; }
  return noteFired('prototype-render.mjs', [...by.values()].sort((a, b) => b.asWritten - a.asWritten), { kinds: ['wide', 'cut', 'spill', 'wraps', 'split', 'empty', 'target'] });
}
const KIND_WORDS = { cut: 'is cut', spill: 'runs out of its box', wraps: 'wraps onto two lines', split: 'is broken in the middle of the word (give it more room, or shorter words beside it)' };
export function fitLines(list = [], { states = ['default'] } = {}) {
  const said = list.map((f) => {
    const who = `${f.component ?? (f.kind === 'wide' ? `the part at ${f.path}` : 'a control')}${f.text ? ` "${f.text}"` : ''}`;
    const what = f.kind === 'wide' ? `${who} runs ${f.over ? `${f.over}px ` : ''}past the screen's edge${f.keeps ? ` (its own CSS keeps it at least ${f.keeps}px wide: let it go narrower with style={{ minInlineSize: 0 }} on it, or give it more room)` : ''}`
      : f.kind === 'empty' ? `"${f.text}" is under "${f.component}" and both would fit on one row (put them side by side with the system's own layout component)`
      : f.kind === 'target' ? `${who} is ${f.w}×${f.h}px, smaller than 24px to tap`
      : `"${f.text}"${f.component ? ` in ${f.component}` : ''} ${KIND_WORDS[f.kind]}`;
    const st = states.length > 1 && f.states.length < states.length ? (f.states[0] === 'after it is used' ? ', once the page is used' : f.states.includes('after it is used') ? '' : f.states.length === 1 && f.states[0] === 'default' && states.includes('after it is used') ? '' : `, in the ${f.states.join(', ')} state${f.states.length === 1 ? '' : 's'}`) : '';
    return `⚠️  ${what} at ${f.widths.join(', ')}${st}${f.asWritten ? '' : ', with the words 40% longer (as a translation makes them)'}`;
  });
  // Six checkboxes of one size are one thing to put right, said once with how many.
  return [...new Set(said)].map((l) => { const n = said.filter((x) => x === l).length; return n > 1 ? `${l} (${n} of them)` : l; });
}

// Open the drawn page, measure it, save its picture, and compare the picture with the Figma image of the screen when
// one is at hand, and try how it works. Returns { rendered, picture, visual, interactions } or { why } when Chrome is missing or the page did not draw.
// The design's fonts, as the page ended with them: each family's state once nothing is loading any more and the faces
// in use have loaded, or after 3s (a family still loading then: Google did not answer). A face that failed to load
// leaves its family missing (broken, for one the system's @font-face ships).
export const FONTS_IN = `Promise.race([new Promise((r) => setTimeout(r, 3000)), (async () => {
  while (Object.values(window.PT_FONTS || {}).includes('loading')) await new Promise((r) => setTimeout(r, 50));
  void document.body.offsetHeight;
  await document.fonts.ready;
})()]).then(() => {
  const st = Object.assign({}, window.PT_FONTS || {});
  for (const f of document.fonts) {
    const n = Object.keys(st).find((k) => k.toLowerCase() === f.family.replace(/^["']|["']$/g, '').toLowerCase());
    if (n && f.status === 'error' && st[n] !== 'installed') st[n] = st[n] === 'system' ? 'broken' : 'missing';
  }
  return st;
})`;

export async function renderPrototype(ROOT, cfg, page, { name, screen = null, mode = 'sibling', chromePath = findChrome({ playwright: true }), outDir = OUT_DIR, token, fetchImpl, widths = screenWidths(), textStyles = [] } = {}) {
  if (!chromePath || typeof WebSocket === 'undefined') return { why: 'Chrome not found' };
  const chrome = await launchChrome(chromePath, { tmpPrefix: 'prototype-render-' });
  try {
    const cdp = await connectCDP(chrome.wsUrl);
    try {
      const { sessionId } = await openPage(cdp.send, 'about:blank');
      const width = Math.max(1024, (screen?.tree?.w ?? 0) + 64);
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 2, mobile: false }, sessionId);
      const errors = [];
      cdp.on('Runtime.exceptionThrown', (e) => errors.push(String(e.exceptionDetails?.exception?.description ?? e.exceptionDetails?.text ?? '').split('\n')[0]));
      await cdp.send('Page.enable', {}, sessionId);
      await cdp.send('Page.navigate', { url: pathToFileURL(page).href }, sessionId);
      if (!(await waitForTrue(cdp.send, sessionId, `${FILE_PAGE_LOADED} && !!document.querySelector('[data-pt-path="0"]')`, { tolerateErrors: true }))) return { why: `the page did not draw${errors.length ? `: ${errors[0]}` : ''}` };
      // The design's fonts, wherever the page finds them: measured once they are in (or after 3s without them, drawn in
      // the system's own stack).
      const fonts = (await cdp.send('Runtime.evaluate', { expression: FONTS_IN, awaitPromise: true, returnByValue: true }, sessionId).catch(() => null))?.result?.value ?? {};
      // Measured and pictured as it will be: without the page's marks on its stand-ins.
      await cdp.send('Runtime.evaluate', { expression: 'window.PT_MARKS && window.PT_MARKS(false)' }, sessionId).catch(() => null);
      const rendered = (await cdp.send('Runtime.evaluate', { expression: RENDER_EXPRESSION, returnByValue: true }, sessionId)).result?.value ?? [];
      // A design review of the page as drawn: alignment, spacing, one main action, hierarchy, line length.
      const review = visualFindings((await cdp.send('Runtime.evaluate', { expression: VISUAL_EXPRESSION, returnByValue: true }, sessionId).catch(() => null))?.result?.value ?? null, { textStyles });
      // The picture: the page itself, without the engine's bar, at scale 2 as Figma exports.
      const box = (await cdp.send('Runtime.evaluate', { expression: `(() => { const e = document.querySelector('[data-pt-path="0"]'); const kids = [...e.children]; const r = e.getBoundingClientRect(); const pb = parseFloat(getComputedStyle(e).paddingBottom) || 0; const bottom = kids.length ? Math.max(...kids.map((k) => k.getBoundingClientRect().bottom)) + pb : r.bottom; return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: Math.max(1, bottom - r.top) }; })()`, returnByValue: true }, sessionId)).result?.value;
      const dir = resolve(ROOT, outDir, 'prototypes');
      mkdirSync(dir, { recursive: true });
      const picture = join(dir, `${name}.png`);
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: box.x, y: box.y, width: box.w, height: box.h, scale: 1 }, captureBeyondViewport: true }, sessionId);
      writeFileSync(picture, Buffer.from(shot.data, 'base64'));
      const interactions = (await cdp.send('Runtime.evaluate', { expression: INTERACT_EXPRESSION(), awaitPromise: true, returnByValue: true }, sessionId).catch(() => null))?.result?.value ?? null;
      let visual = null;
      if (screen && mode === 'redraw') {
        const img = await figmaImage(ROOT, cfg, screen.name, { nodeId: screen.id, folder: 'screens', token, fetchImpl, outDir });
        if (img.file) {
          // The page drawn again at the Figma image's own scale (an MCP screenshot is at 1, an export often at 2).
          const figmaPng = readFileSync(img.file);
          const scale = figmaPng.readUInt32BE(16) / box.w / 2;
          const same = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: box.x, y: box.y, width: box.w, height: box.h, scale }, captureBeyondViewport: true }, sessionId);
          const dataUrl = (b) => `data:image/png;base64,${b.toString('base64')}`;
          const r = (await cdp.send('Runtime.evaluate', { expression: compareExpression(dataUrl(figmaPng), dataUrl(Buffer.from(same.data, 'base64')), '#ffffff', 10, [], 1), awaitPromise: true, returnByValue: true }, sessionId)).result?.value;
          if (r) {
            const diff = join(dir, `${name}.diff.png`);
            writeFileSync(diff, Buffer.from(r.png, 'base64'));
            visual = { pct: Math.round((1000 * r.diff) / r.total) / 10, figmaSize: r.figma, pageSize: r.code, diff, from: img.from };
          }
        } else visual = { why: img.why };
      }
      // Every state at every screen width, as written and with longer words; a picture of each width and each state.
      const states = (await cdp.send('Runtime.evaluate', { expression: 'window.__ptStates || ["default"]', returnByValue: true }, sessionId)).result?.value ?? ['default'];
      const runs = [], pictures = [], widthFacts = [];
      const shoot = async (file) => {
        const b = (await cdp.send('Runtime.evaluate', { expression: `(() => { document.documentElement.style.overflow = 'visible'; document.body.style.overflow = 'visible'; const e = document.querySelector('[data-pt-path="0"]'); e.style.width = '100%'; e.style.maxWidth = '100%'; const r = e.getBoundingClientRect(); const bottom = Math.max(r.bottom, ...[...e.querySelectorAll('[data-pt-path]')].map((k) => k.getBoundingClientRect().bottom + (parseFloat(getComputedStyle(e).paddingBottom) || 0))); return { x: r.left + scrollX, y: r.top + scrollY, w: Math.max(1, r.width), h: Math.max(1, bottom - r.top) }; })()`, returnByValue: true }, sessionId)).result?.value;
        if (!b) return;
        const shot = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: b.x, y: b.y, width: b.w, height: b.h, scale: 1 }, captureBeyondViewport: true }, sessionId);
        writeFileSync(file, Buffer.from(shot.data, 'base64')); pictures.push(file);
      };
      for (const w of widths) {
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: w.px, height: 900, deviceScaleFactor: 1, mobile: w.px < 600 }, sessionId);
        await cdp.send('Runtime.evaluate', { expression: `window.__ptSize && window.__ptSize(${JSON.stringify(w.name)})`, returnByValue: true }, sessionId);
        const phone = w.px < 600;
        // What holds at this width before anything is lengthened: which media rules, and how the page is laid out.
        const wf = (await cdp.send('Runtime.evaluate', { expression: WIDTH_FACTS_JS('[data-pt-path="0"]'), returnByValue: true }, sessionId).catch(() => null))?.result?.value;
        if (wf) widthFacts.push({ ...wf, name: w.name, px: w.px });
        for (const st of states) {
          for (const longer of [false, true]) {
            const issues = (await cdp.send('Runtime.evaluate', { expression: FIT_EXPRESSION(st, longer, phone), awaitPromise: true, returnByValue: true }, sessionId).catch(() => null))?.result?.value ?? [];
            runs.push({ state: st, width: w.name, longer, issues });
          }
          if (st === 'default') await shoot(join(dir, `${name}@${slugOf(w.name)}.png`));
          else if (w === (widths.find((x) => x.own) ?? widths[widths.length - 1])) await shoot(join(dir, `${name}.${slugOf(st)}.png`));
        }
      }
      await cdp.send('Runtime.evaluate', { expression: 'window.__ptShow && window.__ptShow("default")', returnByValue: true }, sessionId).catch(() => null);
      const fit = { widths: widths.map((w) => `${w.name} ${w.px}`), states, findings: fitFindings(runs), pictures, same: sameDrawn(widthFacts) };
      return { rendered, picture, visual, interactions, fit, review, fonts };
    } finally { cdp.close(); }
  } finally { chrome.kill(); }
}

// The lines the prototype command prints, and what the reply owes the person (the page's arrangement only).
export function screenLines(cmp, { screen, mode, picture, visual, root = '' } = {}) {
  const lines = [];
  const rel = (p) => underRoot(root, p ?? '');
  lines.push(`📏 AGAINST THE DESIGNED SCREEN "${screen.name}"${mode === 'redraw' ? ' (this prototype redraws it)' : ' (the closest of the product\'s designed screens)'}: ${cmp.length ? `${cmp.length} difference(s)` : 'drawn as designed'}`);
  for (const d of cmp.slice(0, 12)) lines.push(`   ${d.kind === 'size' ? '•' : '⚠️ '} ${d.message}`);
  if (cmp.length > 12) lines.push(`   … ${cmp.length - 12} more`);
  if (visual?.pct != null) lines.push(`   🖼  ${visual.pct}% of pixels differ from the Figma image of "${screen.name}" (text included)  → ${rel(visual.diff)}`);
  else if (visual?.why) lines.push(`   🖼  ⏭ not compared with a Figma image (${visual.why}; save it at scale 2 as .design-system-engine-refs/screens/<screen>.png, or set FIGMA_TOKEN)`);
  if (picture) lines.push(`   picture of the page: ${rel(picture)}`);
  return lines;
}
export const owedFromScreen = (cmp) => cmp.filter((d) => d.kind === 'page' || d.kind === 'place');

