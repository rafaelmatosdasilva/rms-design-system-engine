// @ts-check
// component-capture.mjs - measure every DS component where it really renders, and trace each
// value back to the rule, the token and the file:line that produced it.
//
// Used by code-capture.mjs inside its one browser session. For each component:
//   1. find an instance (component-locator.mjs gives the selector), best source first:
//      the generated controlCenter, then the built pages; a hidden one is measured as an isolated
//      copy; else a probe declared in structure-contract.mjs; else a bare element built from the
//      selector (lowest confidence: without its content a hug-sized component has no real size).
//   2. measure it: box, padding, gap, radius, borders, font, colours, and the ::before layer.
//   3. trace every measured value with CSS.getMatchedStylesForNode: the declaration that won
//      (importance, then cascade order), its var() token, its rule and its file:line. A value no
//      author rule sets is labelled "inherited" or "browser default".
//   4. produce each state the contract maps (propertyMap): :hover/:focus/:active are forced, a
//      class, attribute or :disabled is applied to the instance, then measured and traced again.
//      A state that cannot be produced is listed with the reason.
//   5. compare with the static reading (the component's base rule in css-source.mjs): agreement
//      is `verified`; the browser showing another rule winning is still `verified`, with the
//      winning rule recorded as the override it is; a disagreement nothing explains is `uncertain`.

import { walkCss, resolveVars } from './css-source.mjs';
import { parseColor, lengthPx } from './css-values.mjs';
import { SHAPE_JS, shapesOf } from './brand-shape.mjs';
import { STORY_ARGS, sameComponent } from './storybook-stories.mjs';

// The measured properties, and the declarations (longhand, logical, shorthand) that can set each.
export const TRACE = {
  height: ['height'],
  minHeight: ['min-height'],
  paddingTop: ['padding-top', 'padding-block-start', 'padding-block', 'padding'],
  paddingRight: ['padding-right', 'padding-inline-end', 'padding-inline', 'padding'],
  paddingBottom: ['padding-bottom', 'padding-block-end', 'padding-block', 'padding'],
  paddingLeft: ['padding-left', 'padding-inline-start', 'padding-inline', 'padding'],
  rowGap: ['row-gap', 'gap'],
  columnGap: ['column-gap', 'gap'],
  borderTopLeftRadius: ['border-top-left-radius', 'border-start-start-radius', 'border-radius'],
  borderTopRightRadius: ['border-top-right-radius', 'border-start-end-radius', 'border-radius'],
  borderBottomRightRadius: ['border-bottom-right-radius', 'border-end-end-radius', 'border-radius'],
  borderBottomLeftRadius: ['border-bottom-left-radius', 'border-end-start-radius', 'border-radius'],
  borderTopWidth: ['border-top-width', 'border-top', 'border-width', 'border-block-start', 'border'],
  borderRightWidth: ['border-right-width', 'border-right', 'border-width', 'border-inline-end', 'border'],
  borderBottomWidth: ['border-bottom-width', 'border-bottom', 'border-width', 'border-block-end', 'border'],
  borderLeftWidth: ['border-left-width', 'border-left', 'border-width', 'border-inline-start', 'border'],
  borderTopColor: ['border-top-color', 'border-top', 'border-color', 'border'],
  // Every side's colour: a stroke Figma draws on one side only (a bottom rule) is read on that side.
  borderRightColor: ['border-right-color', 'border-right', 'border-color', 'border'],
  borderBottomColor: ['border-bottom-color', 'border-bottom', 'border-color', 'border'],
  borderLeftColor: ['border-left-color', 'border-left', 'border-color', 'border'],
  fontSize: ['font-size', 'font'],
  fontWeight: ['font-weight', 'font'],
  lineHeight: ['line-height', 'font'],
  color: ['color'],
  backgroundColor: ['background-color', 'background'],
  opacity: ['opacity'],
  width: ['width'],
  fontFamily: ['font-family', 'font'],
  letterSpacing: ['letter-spacing'],
  textTransform: ['text-transform'],
  boxShadow: ['box-shadow'],   // an inside stroke can be drawn as an inset ring
  // The rest of the box Figma's auto layout sets: min and max width, how children line up, whether they wrap.
  minWidth: ['min-width'],
  maxWidth: ['max-width'],
  justifyContent: ['justify-content', 'place-content'],
  alignItems: ['align-items', 'place-items'],
  flexWrap: ['flex-wrap', 'flex-flow'],
  // The first text's decoration, italic and alignment.
  textDecorationLine: ['text-decoration-line', 'text-decoration'],
  fontStyle: ['font-style', 'font'],
  textAlign: ['text-align'],
};
// Read for the disabled guard only: an outline a hover or press draws on a disabled component.
const GUARD_TRACE = { outlineColor: ['outline-color', 'outline'], outlineWidth: ['outline-width', 'outline'], outlineStyle: ['outline-style', 'outline'] };
const MEASURED = [...Object.keys(TRACE), ...Object.keys(GUARD_TRACE), 'maxHeight', 'display', 'boxSizing', 'borderTopStyle', 'borderRightStyle', 'borderBottomStyle', 'borderLeftStyle'];
const COLOR_PROPS = new Set(['color', 'backgroundColor', 'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor']);
const SIDES = ['Top', 'Right', 'Bottom', 'Left'];
export const GUARD_PROPS = ['color', 'backgroundColor', ...SIDES.map((s) => `border${s}Color`), ...SIDES.map((s) => `border${s}Width`), 'boxShadow', 'outlineColor', 'outlineWidth', 'outlineStyle', 'opacity'];
// A change the eye can see: a side's colour only where that side is drawn, an outline's colour and width only where one
// is drawn, in either reading (a colour that follows the text colour is not a border of its own).
const drawnSide = (cs, side) => cs[`border${side}Style`] !== 'none' && cs[`border${side}Style`] !== 'hidden' && parseFloat(cs[`border${side}Width`]) > 0;
const drawnOutline = (cs) => cs.outlineStyle != null && cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0;
export function guardChanges(was, now) {
  return GUARD_PROPS.filter((p) => {
    if (now[p] == null || was[p] == null || now[p] === was[p]) return false;
    const side = p.match(/^border(Top|Right|Bottom|Left)Color$/)?.[1];
    if (side) return drawnSide(was, side) || drawnSide(now, side);
    if (p === 'outlineColor' || p === 'outlineWidth') return drawnOutline(was) || drawnOutline(now);
    return true;
  });
}
const BREAKPOINT_PROPS = ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'columnGap', 'rowGap', 'borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius', 'fontSize', 'lineHeight'];
const INHERITED = new Set(['color', 'fontSize', 'fontWeight', 'lineHeight', 'fontFamily', 'letterSpacing', 'textTransform', 'fontStyle', 'textAlign']);

// Which slot of a box shorthand a property reads (1 to 4 values: top right bottom left).
const BOX_SIDE = { paddingTop: 0, paddingRight: 1, paddingBottom: 2, paddingLeft: 3, borderTopWidth: 0, borderRightWidth: 1, borderBottomWidth: 2, borderLeftWidth: 3, borderTopColor: 0, borderRightColor: 1, borderBottomColor: 2, borderLeftColor: 3 };
export function splitTop(value) {
  const out = []; let depth = 0, cur = '';
  for (const ch of String(value).trim()) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (/\s/.test(ch) && depth === 0) { if (cur) out.push(cur); cur = ''; } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}
// The part of a declaration that sets `prop` (the whole value for a longhand).
export function partFor(declName, value, prop) {
  const parts = splitTop(value);
  if (/^(padding|border-width|border-color|border-style)$/.test(declName)) {
    const side = BOX_SIDE[prop] ?? 0;
    const pick = [[0, 0, 0, 0], [0, 1, 0, 1], [0, 1, 2, 1], [0, 1, 2, 3]][Math.min(parts.length, 4) - 1] ?? [0, 0, 0, 0];
    return parts[pick[side]] ?? value;
  }
  if (/^(padding-block|padding-inline)$/.test(declName)) {
    const end = /Bottom|Right/.test(prop) ? 1 : 0;
    return parts[Math.min(end, parts.length - 1)] ?? value;
  }
  if (declName === 'gap') return prop === 'columnGap' ? (parts[1] ?? parts[0]) : parts[0];
  if (declName === 'border-radius') {
    // Corners in order top-left, top-right, bottom-right, bottom-left (1 to 4 values, like a box).
    const corners = splitTop(value.split('/')[0].trim());
    const corner = { borderTopLeftRadius: 0, borderTopRightRadius: 1, borderBottomRightRadius: 2, borderBottomLeftRadius: 3 }[prop] ?? 0;
    const pick = [[0, 0, 0, 0], [0, 1, 0, 1], [0, 1, 2, 1], [0, 1, 2, 3]][Math.min(corners.length, 4) - 1] ?? [0, 0, 0, 0];
    return corners[pick[corner]] ?? corners[0] ?? value;
  }
  if (/^border(-top|-right|-bottom|-left|-block-start|-block-end|-inline-start|-inline-end)?$/.test(declName) && /^(none|0)$/i.test(String(value).trim())) {
    return /Width$/.test(prop) ? '0px' : 'currentcolor';
  }
  if (declName === 'background' && prop === 'backgroundColor' && /^none$/i.test(String(value).trim())) return 'transparent';
  if (/^border(-top|-right|-bottom|-left|-block-start|-block-end|-inline-start|-inline-end)?$/.test(declName)) {
    if (/Width$/.test(prop)) return parts.find((p) => /^(\d|\.|thin|medium|thick|var\()/.test(p)) ?? value;
    if (/Color$/.test(prop)) return [...parts].reverse().find((p) => !/^(\d|\.|none|solid|dashed|dotted|double|groove|ridge|inset|outset|hidden|thin|medium|thick)/.test(p)) ?? value;
  }
  if (declName === 'background' && prop === 'backgroundColor') return [...parts].reverse().find((p) => /^(#|rgb|hsl|var\(|transparent|[a-z]+$)/i.test(p) && !/url\(/.test(p)) ?? value;
  if (declName === 'outline') {
    const STYLE = /^(none|auto|solid|dashed|dotted|double|groove|ridge|inset|outset|hidden)$/i;
    if (prop === 'outlineStyle') return parts.find((p) => STYLE.test(p)) ?? 'none';
    if (prop === 'outlineWidth') return parts.find((p) => /^(\d|\.|thin|medium|thick)/.test(p)) ?? 'medium';
    if (prop === 'outlineColor') return parts.find((p) => !STYLE.test(p) && !/^(\d|\.|thin|medium|thick)/.test(p)) ?? 'currentcolor';
  }
  return value;
}
export const firstVar = (text) => String(text ?? '').match(/var\(\s*(--[\w-]+)/)?.[1] ?? null;

// The declaration that won for `prop` among matched rules (ascending cascade order) and inline style.
export function winningDecl(matched, inlineStyle, prop) {
  const names = TRACE[prop] ?? GUARD_TRACE[prop] ?? [];
  let normal = null, important = null;
  const consider = (style, rule) => {
    for (const p of style?.cssProperties ?? []) {
      if (p.disabled || p.parsedOk === false || !names.includes(p.name) || p.implicit) continue;
      if (!String(p.value ?? '').trim()) continue;
      const hit = { name: p.name, value: p.value, important: !!p.important, rule };
      if (hit.important) important = hit; else normal = hit;
    }
  };
  for (const m of matched ?? []) consider(m.rule.style, m.rule);
  consider(inlineStyle, { origin: 'inline', selectorList: { text: '(style attribute)' } });
  return important ?? normal;
}

// ── In-page helpers ─────────────────────────────────────────────────────────────
const HOST = "position:absolute;left:0;top:0;width:600px;display:block;pointer-events:none;";
// Find (or build) one instance of each component and tag it with data-design-system-engine-cap="<i>".
function locateExpression(specs) {
  return `(() => {
    const specs = ${JSON.stringify(specs)};
    let host = document.getElementById('__designSystemEngine_cap_host__');
    if (!host) { host = document.createElement('div'); host.id = '__designSystemEngine_cap_host__'; host.style.cssText = ${JSON.stringify(HOST)}; document.body.appendChild(host); }
    const shown = (e) => { const r = e.getBoundingClientRect(); return (r.width > 0 || r.height > 0) && getComputedStyle(e).visibility !== 'hidden'; };
    const build = (sel) => {
      let parent = null, first = null;
      for (const part of sel.replace(/[>+~]/g, ' ').trim().split(/\\s+/)) {
        const tag = (part.match(/^[a-z][\\w-]*/i) || ['div'])[0];
        const el = document.createElement(tag);
        for (const c of part.match(/\\.[\\w-]+/g) || []) el.classList.add(c.slice(1));
        const id = part.match(/#([\\w-]+)/); if (id) el.id = id[1];
        for (const a of part.match(/\\[[^\\]]+\\]/g) || []) { const m = a.slice(1, -1).split('='); el.setAttribute(m[0], (m[1] || '').replace(/^["']|["']$/g, '')); }
        if (parent) parent.appendChild(el); else first = el;
        parent = el;
      }
      if (parent && !parent.children.length && !/^(input|img|hr|br)$/i.test(parent.tagName)) parent.textContent = 'Label';
      return { root: first, target: parent };
    };
    const addChildren = (target, base, children) => {
      for (const c of children || []) {
        const rel = c.startsWith(base + ' ') ? c.slice(base.length + 1) : c;
        try { const k = build(rel); target.appendChild(k.root); if (!k.target.children.length) k.target.textContent = 'Label'; } catch { /* odd selector */ }
      }
    };
    return specs.map((s, i) => {
      let el = null, how = null, count = 0, stripped = null;
      try {
        // On the engine's control center the system's own controls also draw the page (its switches, its copy and
        // download buttons): only what its previews draw is the component, so only those are measured there.
        const previews = document.querySelector('.pg-preview') ? '.pg-preview' : null;
        const all = [...document.querySelectorAll(s.selector)].filter((e) => !host.contains(e) && (!previews || e.closest(previews)));
        count = all.length;
        // A plain instance carries only the component's own classes. One with extra classes or an id is
        // a particular usage (an app styles it for that spot), so it is copied into a neutral host with
        // those extras removed, and the removed extras are recorded.
        const own = new Set([...(s.selector.split(/\\s+/).pop().match(/\\.[\\w-]+/g) || []).map((c) => c.slice(1)), ...(s.defaultClasses || [])]);
        const extras = (e) => [...e.classList].filter((c) => !own.has(c) && !c.startsWith('data-design-system-engine'));
        const visible = all.filter(shown);
        // Rank: a plain instance first, then one that carries text (a design's default variant has
        // its label; an icon-only usage is a variant of its own), then the rest.
        const score = (e) => extras(e).length * 10 + (e.id ? 5 : 0) + (e.textContent.trim() ? 0 : 3);
        const ranked = (list) => [...list].sort((a, b) => score(a) - score(b));
        // Words come first: the design's default variant has its label, so an icon-only instance is used only when no
        // instance on the page has words (a text field's words are its input).
        const words = (e) => !!(e.textContent.trim() || e.querySelector('input:not([type=checkbox]):not([type=radio]):not([type=hidden]),textarea'));
        const withWords = visible.filter(words);
        el = ranked(visible).find((e) => !extras(e).length && !e.id && (words(e) || !withWords.length)) || null; if (el) how = 'found';
        if (!el && all.length) {
          const src = ranked(withWords)[0] || ranked(visible)[0] || ranked(all)[0];
          const copy = src.cloneNode(true);
          stripped = [...extras(src).map((c) => '.' + c), ...(src.id ? ['#' + src.id] : [])];
          for (const c of extras(src)) copy.classList.remove(c);
          copy.removeAttribute('id');
          // One drawn inside a shadow root (a Lit component's part) is copied beside itself, in that root, where its
          // styles are: in the page's own host it would be measured with none of them.
          const inRoot = typeof ShadowRoot !== 'undefined' && src.getRootNode() instanceof ShadowRoot;
          (inRoot ? src.parentNode : host).appendChild(copy);
          if (copy.matches(s.selector)) { el = copy; how = visible.length ? 'isolated-copy' : 'hidden-copy'; }
          else { copy.remove(); el = visible[0] || null; if (el) how = 'found'; stripped = null; }
        }
      } catch (e) { return { i, error: String(e.message || e) }; }
      if (!el && s.probe) { host.insertAdjacentHTML('beforeend', s.probe); el = host.querySelector(s.selector); if (el) how = 'probe'; }
      if (!el && s.allowBare) {
        const b = build(s.selector);
        // Its contract children, plus any part the selector map names (a radius on an inner box, …).
        const inner = [...(s.children || []), ...Object.values(s.parts || {}).filter((p) => { try { return !b.target.querySelector(p); } catch { return false; } })];
        if (inner.length) { b.target.textContent = ''; addChildren(b.target, s.selector, [...new Set(inner)]); }
        host.appendChild(b.root); el = b.target.matches(s.selector) ? b.target : null; if (el) how = 'bare';
      }
      if (!el) return { i, how: null, count };
      // Figma's default variant (the contract's classes for it): put on, so that variant is what is measured.
      for (const c of s.defaultClasses || []) el.classList.add(c);
      // An empty element a script fills later (a tooltip's popover) is given a word, so its padding and height are those
      // of the component with its label, as Figma's default variant has it.
      if (!el.children.length && !el.textContent.trim() && !/^(input|img|hr|br|svg)$/i.test(el.tagName)) el.textContent = 'Label';
      el.setAttribute('data-design-system-engine-cap', ((el.getAttribute('data-design-system-engine-cap') || '') + ' ' + i).trim());   // two names can share one element
      // The parts the contract names (fontSel / radiusSel / gapSel / beforeSel), found inside the instance.
      const parts = {};
      for (const [kind, sel] of Object.entries(s.parts || {})) {
        let p = null;
        try { p = el.matches(sel) ? el : el.querySelector(sel) || el.querySelector(sel.split(/s+/).pop()); } catch { p = null; }
        if (p) { p.setAttribute('data-design-system-engine-part', ((p.getAttribute('data-design-system-engine-part') || '') + ' ' + i + '-' + kind).trim()); parts[kind] = true; }
      }
      // The first element that holds visible text: what Figma's font fields describe (the first TEXT node).
      // A text field's text is its <input> or <textarea> value, not a text node, so the field counts as text where it
      // sits: a label drawn before it is the first text (Figma's Label layer before its Value), else the field is.
      const field = el.matches('input,textarea') ? el : el.querySelector('input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=range]),textarea');
      // Only text that is drawn: a visually hidden label (clipped to a pixel) or a hidden span is not the text Figma shows.
      const drawn = (e) => { const r = e.getBoundingClientRect(), st = getComputedStyle(e); return r.width > 1 && r.height > 1 && st.visibility !== 'hidden' && st.opacity !== '0'; };
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let first = null;
      for (let t = field === el ? null : walker.nextNode(); t; t = walker.nextNode()) {
        if (t.textContent.trim() && t.parentElement && drawn(t.parentElement)) { first = t.parentElement; break; }
      }
      const textEl = field && (!first || (first.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_PRECEDING)) ? field : first;
      if (textEl) { textEl.setAttribute('data-design-system-engine-part', ((textEl.getAttribute('data-design-system-engine-part') || '') + ' ' + i + '-text').trim()); parts.text = true; }
      return { i, how, count, stripped, parts, hasText: !!(el.textContent.trim() || field) };
    });
  })()`;
}
const capSel = (i) => `[data-design-system-engine-cap~="${i}"]`;
function measureExpression(selector) {
  return `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const cs = getComputedStyle(el), r = el.getBoundingClientRect(), b = getComputedStyle(el, '::before');
    const pick = (s, keys) => Object.fromEntries(keys.map((k) => [k, s[k]]));
    const before = b.content && b.content !== 'none' ? pick(b, ['backgroundColor', 'borderTopLeftRadius', 'top', 'right', 'bottom', 'left', 'borderTopWidth', 'borderTopColor']) : null;
    // What shows through a see-through background: the backgrounds behind it, nearest first, up to
    // the first solid one (the page canvas when none is).
    const behind = [];
    for (let p = el.parentElement; p && behind.length < 20; p = p.parentElement) {
      const c = getComputedStyle(p).backgroundColor;
      const flat = c.replace(/ /g, '');
      if (!c || c === 'transparent' || flat.endsWith(',0)') || flat.endsWith('/0)')) continue;
      behind.push(c);
      if (!c.startsWith('rgba') && !c.includes('/')) break;
    }
    // The capture host turns pointer events off for everything inside it; read the component's own.
    const host = document.getElementById('__designSystemEngine_cap_host__'), hostPe = host ? host.style.pointerEvents : null;
    if (host) host.style.pointerEvents = 'auto';
    const pointerEvents = getComputedStyle(el).pointerEvents;
    if (host) host.style.pointerEvents = hostPe;
    // Its shape (brand-shape.mjs): the elements it draws and how each is laid out, compared between brands.
    const shape = ${SHAPE_JS};
    return { rect: { height: r.height, width: r.width }, cs: pick(cs, ${JSON.stringify(MEASURED)}), before, behind, pointerEvents, nativeDisabled: el.matches(':disabled'), shape };
  })()`;
}

// The colour behind an element: its ancestors' backgrounds blended from the first solid one (or a
// white canvas) forward. Returned only as an rgb() string the contrast checks can read.
export function backdropOf(layers = []) {
  let acc = [255, 255, 255];
  for (const c of [...(layers ?? [])].reverse()) {
    const p = parseColor(c);
    if (!p) continue;
    acc = acc.map((v, i) => p[i] * p[3] + v * (1 - p[3]));
  }
  return layers?.length ? `rgb(${acc.map((v) => Math.round(v)).join(', ')})` : null;
}

// Which named parts are visible inside one instance: { partName: true | false }. A part is visible
// when an element matching its selector sits in the instance (or is it) and renders a box.
function layersExpression(selector, childParts) {
  return `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const out = {};
    for (const p of ${JSON.stringify(childParts)}) {
      let found = [];
      try { found = [...document.querySelectorAll(p.selector)].filter((x) => x === el || el.contains(x)); } catch (e) { continue; }
      out[p.name] = found.some((x) => { const s = getComputedStyle(x); const r = x.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0; });
    }
    return out;
  })()`;
}
// How the instance's parts are turned, and its icon's two sizes, as the browser draws them:
// { turns: { partName: degrees, clockwise }, icon: { box: [w, h], glyph: [w, h] } }. A turn is read back from the matrix
// the browser reports (a rotate() and the rotate property both), and a part that is not turned is 0. The icon is the
// instance's first svg: its box, and the box its drawn shapes fill inside it (a 16 glyph in a 24 box).
export function shapeExpression(selector, childParts = []) {
  return `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const r2 = (n) => Math.round(n * 100) / 100;
    const turnOf = (x) => { const s = getComputedStyle(x); let d = 0;
      const m = /^matrix\\(([^)]+)\\)/.exec(s.transform || ''); if (m) { const [a, b] = m[1].split(',').map(Number); d += Math.atan2(b, a) * 180 / Math.PI; }
      const r = /^(-?[\\d.]+)deg$/.exec(s.rotate || ''); if (r) d += +r[1];
      return r2(d); };
    const turns = {};
    for (const p of ${JSON.stringify(childParts.filter((p) => p?.name && p?.selector))}) {
      let found = null;
      try { found = [...document.querySelectorAll(p.selector)].find((x) => x === el || el.contains(x)); } catch (e) { continue; }
      if (found) turns[p.name] = turnOf(found);
    }
    const svg = el.matches('svg') ? el : el.querySelector('svg');
    let icon = null;
    if (svg) { const b = svg.getBoundingClientRect(), art = [...svg.querySelectorAll('path, circle, ellipse, rect, polygon, polyline, line, use')].map((x) => x.getBoundingClientRect()).filter((r) => r.width > 0 || r.height > 0);
      if (b.width > 0) icon = { box: [r2(b.width), r2(b.height)], ...(art.length ? { glyph: [r2(Math.max(...art.map((r) => r.right)) - Math.min(...art.map((r) => r.left))), r2(Math.max(...art.map((r) => r.bottom)) - Math.min(...art.map((r) => r.top)))] } : {}) }; }
    return { turns, icon };
  })()`;
}
// A state the bare component draws, while the default variant's class is on: the recipe also takes that class off.
export function withRemoved(how, remove) {
  if (how.error || !remove?.length) return how;
  const said = how.describe === 'same as the base selector' ? [] : [how.describe];
  return { ...how, remove, describe: [...said, ...remove.map((c) => `class .${c} taken off`)].join(' + ') };
}
// An input of the component ticked or not (a switch's own checkbox), set on the instance.
export function checkRecipe(check) {
  return { classes: [], attrs: [], force: [], disabled: false, checked: false, checks: [check], describe: `${check.part} ${check.value ? 'ticked' : 'not ticked'}` };
}
// Several recipes at once, for a variant combination: every class, attribute and forced state.
function mergeRecipes(list) {
  const err = list.find((h) => h.error);
  if (err) return { error: err.error };
  return {
    classes: list.flatMap((h) => h.classes), remove: list.flatMap((h) => h.remove ?? []), checks: list.flatMap((h) => h.checks ?? []), attrs: list.flatMap((h) => h.attrs), force: [...new Set(list.flatMap((h) => h.force))],
    disabled: list.some((h) => h.disabled), checked: list.some((h) => h.checked), describe: list.map((h) => h.describe).join(' + '),
  };
}

// ── Static reading of a component's own base rule ───────────────────────────────
export function staticComponentReading(sources, selector, rootVars) {
  const out = {};
  for (const { file, text } of sources) {
    for (const rule of walkCss(text, file)) {
      if (rule.atRules.some((a) => !/^@(layer|supports)\b/i.test(a))) continue;
      if (!rule.selectors.some((s) => s.replace(/\s+/g, ' ') === selector)) continue;
      for (const d of rule.decls) {
        for (const [prop, names] of Object.entries(TRACE)) {
          if (!names.includes(d.prop)) continue;
          const part = partFor(d.prop, d.value, prop);
          out[prop] = { declared: part, value: resolveVars(part, rootVars).value, var: firstVar(part), at: `${file}:${d.line}` };
        }
      }
    }
  }
  return out;
}

// Every static rule by its selector text, so the rule the browser says won can be checked against
// the CSS source (the second reading), whatever rule it is: the component's own, a shared "*",
// a parent context, an app override.
// A rule's selector as its source writes it: the attributes Angular scopes a component's styles with
// ([_ngcontent-…], [_nghost-…]) are its build's, never in the file.
export const sourceSelector = (text) => String(text).replace(/\[_ng(?:content|host)-[\w-]+\]/g, '');
const selKey = (text) => sourceSelector(text).split(',').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean).join(', ');
export function staticRuleIndex(sources) {
  const index = new Map();
  for (const { file, text } of sources) {
    for (const rule of walkCss(text, file)) {
      if (rule.atRules.some((a) => !/^@(layer|supports)\b/i.test(a))) continue;
      const k = selKey(rule.selectors.join(', '));
      if (!index.has(k)) index.set(k, []);
      index.get(k).push({ rule, file });
    }
  }
  return index;
}
export function staticDeclFor(index, selectorText, prop, rootVars) {
  let hit = null;
  for (const { rule, file } of index.get(selKey(selectorText)) ?? []) {
    for (const d of rule.decls) {
      if (!(TRACE[prop] ?? []).includes(d.prop)) continue;
      const part = partFor(d.prop, d.value, prop);
      hit = { declared: part, value: resolveVars(part, rootVars).value, var: firstVar(part), at: `${file}:${d.line}` };
    }
  }
  return hit;
}

// Compare a static value with a computed one: px lengths, colours as rgba, numbers. The reading of
// units and colours is css-values.mjs (rem, calc(), hsl(), oklch(), color(srgb …) included).
function toRgba(v) {
  const c = parseColor(v);
  return c ? [Math.round(c[0]), Math.round(c[1]), Math.round(c[2]), Math.round(c[3] * 100) / 100] : null;
}
function toPx(v) {
  return lengthPx(v, { unitless: true });
}
// Does a declared border width render as `drawn` under whole-pixel snapping?
export function borderSnaps(declared, drawn) {
  if (declared == null || drawn == null) return false;
  if (declared > 0 && declared < 1) return drawn === 1;
  return Math.floor(declared) === drawn;
}
export function sameValue(prop, a, b) {
  if (a == null || b == null) return null;
  // One step either way on a channel is rounding between colour spaces (an oklch colour and Figma's hex), as sameColor reads it.
  if (COLOR_PROPS.has(prop)) { const x = toRgba(a), y = toRgba(b); return x && y ? x.every((n, i) => Math.abs(n - y[i]) <= (i === 3 ? 0.01 : 1)) : null; }
  const x = toPx(a), y = toPx(b);
  if (x != null && y != null) return Math.abs(x - y) < 0.01;
  return String(a).trim() === String(b).trim() ? true : null;
}

// ── The capture ─────────────────────────────────────────────────────────────────
// ctx: { send, on, openPage(url), pages: [{label, url}], modes, modeSwitch, components: [{ name, selector,
//        locatedBy, probe?, children?, states: [{ label, selector }] }], staticSources, staticRootVars }
export async function captureComponents(ctx) {
  const { send, on, pages, modes, modeSwitch, components, staticSources, staticRootVars } = ctx;
  const result = {};
  const ruleIndex = staticRuleIndex(staticSources);
  const pending = new Map(components.map((c) => [c.name, c]));
  const notes = [];
  const firstMode = modes[0]?.snapshotKey;
  // What draws the pictures (ctx.pictures): the browser and its version, the fonts each page loaded, the pixel ratio,
  // kept with them so a browser update is told apart from a change in a component (code-pictures.mjs).
  const drewFonts = new Set();
  let drewRatio = null, drewBrowser = null;
  if (ctx.pictures) try { const v = await send('Browser.getVersion', {}); drewBrowser = { product: v?.product ?? null, revision: v?.revision ?? null, userAgent: v?.userAgent ?? null }; } catch { /* said as unknown */ }

  // Open a page and return the helpers bound to it: where / trace / nodeOf / measureAll / close.
  async function preparePage(page) {
    const { targetId, sessionId } = await ctx.openPage(page.url, page.ready);
    if (!sessionId) return null;
    const sheets = {};
    const off = on('CSS.styleSheetAdded', (p, sid) => { if (sid === sessionId) sheets[p.header.styleSheetId] = p.header; });
    await send('DOM.enable', {}, sessionId);
    await send('CSS.enable', {}, sessionId);
    // Repeatable numbers: a fixed viewport and pixel ratio, fonts loaded, transitions and animations off.
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: ctx.deviceScaleFactor ?? 2, mobile: false }, sessionId);
    await send('Runtime.evaluate', { expression: "(async () => { const s = document.createElement('style'); s.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}'; document.head.appendChild(s); await document.fonts.ready; })()", awaitPromise: true }, sessionId);
    if (ctx.pictures) try {
      const d = (await send('Runtime.evaluate', { expression: "(async () => { await document.fonts.ready; return { ratio: window.devicePixelRatio, fonts: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => [f.family.replace(/[\"']/g, ''), f.weight, f.style].join(' ')) }; })()", awaitPromise: true, returnByValue: true }, sessionId)).result?.value;
      for (const f of d?.fonts ?? []) drewFonts.add(f);
      if (d?.ratio) drewRatio = d.ratio;
    } catch { /* said as unknown */ }
    const where = (rule) => {
      if (!rule || rule.origin === 'inline') return rule?.origin === 'inline' ? `${page.label} (style attribute)` : null;
      if (rule.origin === 'user-agent') return 'browser default';
      const h = sheets[rule.styleSheetId];
      const line = (h?.startLine ?? 0) + (rule.style?.range?.startLine ?? 0) + 1;
      // The generated control center carries a <base> pointing at the project's page, so its own <style>
      // blocks are named after the page rather than the base folder.
      const src = h?.isInline && page.generated ? page.label : h?.sourceURL ? decodeURIComponent(h.sourceURL.replace(/^file:\/\//, '')).split('/').slice(-2).join('/') : page.label;
      return `${src}:${line}`;
    };
    const trace = async (nodeId) => {
      const m = await send('CSS.getMatchedStylesForNode', { nodeId }, sessionId);
      const out = {};
      for (const prop of [...Object.keys(TRACE), ...Object.keys(GUARD_TRACE)]) {
        let w = winningDecl(m.matchedCSSRules, m.inlineStyle, prop), inherited = false;
        // An inherited property no rule sets on the element comes from the nearest ancestor that sets it.
        if (!w && INHERITED.has(prop)) {
          for (const anc of m.inherited ?? []) { w = winningDecl(anc.matchedCSSRules, anc.inlineStyle, prop); if (w) { inherited = true; break; } }
        }
        if (!w) { out[prop] = { from: 'initial' }; continue; }
        if (w.rule?.origin === 'user-agent') { out[prop] = { from: 'browser default', rule: w.rule?.selectorList?.text ?? null }; continue; }
        const part = partFor(w.name, w.value, prop);
        out[prop] = { declared: part, var: firstVar(part), rule: w.rule?.selectorList?.text ?? null, at: where(w.rule), important: w.important || undefined, inherited: inherited || undefined };
      }
      return out;
    };
    // One document node per page: asking for the document again would invalidate every node id
    // handed out so far (a forced :hover would then target nothing).
    let rootId = null;
    const nodeOf = async (sel) => {
      if (rootId == null) rootId = (await send('DOM.getDocument', { depth: 0 }, sessionId)).root.nodeId;
      const id = (await send('DOM.querySelector', { nodeId: rootId, selector: sel }, sessionId).catch(() => ({}))).nodeId;
      if (id) return id;
      // A part inside a shadow root (a Lit component's): Chrome's own query stops at the root, so the page's query
      // (which reaches into it on a page that draws one) finds it, and Chrome is handed that element.
      const obj = (await send('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(sel)})` }, sessionId).catch(() => ({}))).result;
      if (!obj?.objectId) return id;
      return (await send('DOM.requestNode', { objectId: obj.objectId }, sessionId).catch(() => ({}))).nodeId ?? id;
    };
    const measureAll = async (sel) => {
      const perMode = {};
      for (const mode of modes) {
        const sw = modeSwitch(mode, { controlCenter: !!page.generated });
        if (sw.unsupported) continue;
        await send('Emulation.setEmulatedMedia', { features: sw.media }, sessionId);
        if (sw.viewport) await setWidth(sw.viewport);   // a breakpoint mode is measured at its width
        if (sw.apply) await send('Runtime.evaluate', { expression: sw.apply }, sessionId);
        perMode[mode.snapshotKey] = (await send('Runtime.evaluate', { expression: measureExpression(sel), returnByValue: true }, sessionId)).result?.value;
        if (sw.undo) await send('Runtime.evaluate', { expression: sw.undo }, sessionId);
        if (sw.viewport) await setWidth(1280);
      }
      await backToFirstMode();
      return perMode;
    };
    // The page is left in the first mode, so a rule traced next is the one the first mode's values
    // come from (not a dark-mode rule beside light-mode values).
    const backToFirstMode = async () => { const sw = modeSwitch(modes[0], { controlCenter: !!page.generated }); if (!sw.unsupported) await send('Emulation.setEmulatedMedia', { features: sw.media }, sessionId); };
    // Many elements at once: each mode is switched once for the whole list. Switching a mode restyles
    // the whole page, so on a large control center this is most of the measuring time.
    const measureMany = async (sels) => {
      const perSel = sels.map(() => ({}));
      if (!sels.length) return perSel;
      for (const mode of modes) {
        const sw = modeSwitch(mode, { controlCenter: !!page.generated });
        if (sw.unsupported) continue;
        await send('Emulation.setEmulatedMedia', { features: sw.media }, sessionId);
        if (sw.viewport) await setWidth(sw.viewport);
        if (sw.apply) await send('Runtime.evaluate', { expression: sw.apply }, sessionId);
        const vals = (await send('Runtime.evaluate', { expression: `[${sels.map(measureExpression).join(',\n')}]`, returnByValue: true }, sessionId)).result?.value ?? [];
        vals.forEach((v, i) => { perSel[i][mode.snapshotKey] = v; });
        if (sw.undo) await send('Runtime.evaluate', { expression: sw.undo }, sessionId);
        if (sw.viewport) await setWidth(1280);
      }
      await backToFirstMode();
      return perSel;
    };
    // States, batched: each mode is switched once, and every state is put on and taken off inside it.
    // The winning rules are traced in the first mode, where the state's reported values come from, and again in every
    // other mode: a state a dark-mode rule draws is pointed at that rule, not at the light one.
    const measureStates = async (jobs) => {
      const sMode = jobs.map(() => ({})), sTrace = jobs.map(() => ({})), sTraceModes = jobs.map(() => ({})), sLayers = jobs.map(() => null), sPics = jobs.map(() => ({}));
      for (const [mi, mode] of modes.entries()) {
        const sw = modeSwitch(mode, { controlCenter: !!page.generated });
        if (sw.unsupported) continue;
        await send('Emulation.setEmulatedMedia', { features: sw.media }, sessionId);
        if (sw.viewport) await setWidth(sw.viewport);
        if (sw.apply) await send('Runtime.evaluate', { expression: sw.apply }, sessionId);
        for (const [ji, j] of jobs.entries()) {
          try {
            await applyRecipe(send, sessionId, j.i, j.nodeId, j.how, true);
            sMode[ji][mode.snapshotKey] = (await send('Runtime.evaluate', { expression: measureExpression(capSel(j.i)), returnByValue: true }, sessionId)).result?.value;
            // The text's own colour in this state: a text with a rule of its own (a switch's description ticked or not)
            // need not follow the component's colour.
            const textColor = (await send('Runtime.evaluate', { expression: `(() => { const t = document.querySelector('[data-design-system-engine-part~="${j.i}-text"]'); return t ? getComputedStyle(t).color : null; })()`, returnByValue: true }, sessionId)).result?.value;
            if (textColor && sMode[ji][mode.snapshotKey]?.cs) sMode[ji][mode.snapshotKey].textColor = textColor;
            if (mi === 0) sTrace[ji] = await trace(j.nodeId);
            else sTraceModes[ji][mode.snapshotKey] = await trace(j.nodeId);
            if (mi === 0 && j.childParts?.length) sLayers[ji] = (await send('Runtime.evaluate', { expression: layersExpression(capSel(j.i), j.childParts), returnByValue: true }, sessionId)).result?.value ?? null;
            // The state's own picture in this mode (ctx.pictures), for the code held to its own last build (code-pictures.mjs).
            if (ctx.pictures && !j.guard) { const shot = await screenshot(capSel(j.i)).catch(() => null); if (shot) sPics[ji][mode.snapshotKey] = shot; }
          } finally { await applyRecipe(send, sessionId, j.i, j.nodeId, j.how, false).catch(() => {}); }
        }
        if (sw.undo) await send('Runtime.evaluate', { expression: sw.undo }, sessionId);
        if (sw.viewport) await setWidth(1280);
      }
      await backToFirstMode();
      return { sMode, sTrace, sTraceModes, sLayers, sPics };
    };
    const setWidth = (width) => send('Emulation.setDeviceMetricsOverride', { width: Math.round(width), height: 900, deviceScaleFactor: ctx.deviceScaleFactor ?? 2, mobile: false }, sessionId);
    // The component at each Figma breakpoint width: the values a responsive token changes (padding, gap, radius, font,
    // height), in the first mode, and in every other mode that does not set the width itself (a dark mode that pads
    // a phone otherwise is said). → { [breakpoint]: { width, height, …props, byMode?: { [mode]: { …props that differ } } } }
    const measureAt = async (sel, bps) => {
      const out = {};
      for (const [mi, mode] of modes.entries()) {
        const sw = modeSwitch(mode, { controlCenter: !!page.generated });
        if (sw.unsupported || (mi > 0 && sw.viewport)) continue;
        await send('Emulation.setEmulatedMedia', { features: sw.media }, sessionId);
        if (sw.apply) await send('Runtime.evaluate', { expression: sw.apply }, sessionId);
        try {
          for (const bp of bps) {
            await setWidth(bp.width);
            const m = (await send('Runtime.evaluate', { expression: measureExpression(sel), returnByValue: true }, sessionId)).result?.value;
            if (!m?.cs) continue;
            const vals = { height: m.rect?.height, ...Object.fromEntries(BREAKPOINT_PROPS.map((k) => [k, m.cs[k]])) };
            if (mi === 0) { out[bp.name] = { width: bp.width, ...vals }; continue; }
            const base = out[bp.name], diff = base ? Object.fromEntries(Object.entries(vals).filter(([k, v]) => v !== base[k])) : null;
            if (diff && Object.keys(diff).length) (base.byMode ??= {})[mode.snapshotKey] = diff;
          }
        } finally {
          await setWidth(1280);
          if (sw.undo) await send('Runtime.evaluate', { expression: sw.undo }, sessionId);
        }
      }
      await backToFirstMode();
      return out;
    };
    const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result?.value;
    // The element's picture in every mode, its default state (ctx.pictures): { [mode]: { data, width, height } }.
    const picturesAll = async (sel) => {
      const out = {};
      for (const mode of modes) {
        const sw = modeSwitch(mode, { controlCenter: !!page.generated });
        if (sw.unsupported) continue;
        await send('Emulation.setEmulatedMedia', { features: sw.media }, sessionId);
        if (sw.viewport) await setWidth(sw.viewport);
        if (sw.apply) await send('Runtime.evaluate', { expression: sw.apply }, sessionId);
        try { const shot = await screenshot(sel); if (shot) out[mode.snapshotKey] = shot; } catch { /* no picture in this mode */ }
        if (sw.undo) await send('Runtime.evaluate', { expression: sw.undo }, sessionId);
        if (sw.viewport) await setWidth(1280);
      }
      await backToFirstMode();
      return out;
    };
    const close = async () => { off(); await send('Target.closeTarget', { targetId }).catch(() => {}); };
    // The instance as the page draws it, in the first mode and the default state: a PNG of its
    // box, at the page's device scale.
    const screenshot = async (sel) => {
      // With the boxes of its text, relative to the component, so the diff can also be read without text.
      const box = (await send('Runtime.evaluate', { expression: `(() => {
        const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null;
        const b = el.getBoundingClientRect(), text = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let t = walker.nextNode(); t; t = walker.nextNode()) {
          if (!t.textContent.trim()) continue;
          const r = document.createRange(); r.selectNodeContents(t);
          for (const q of r.getClientRects()) if (q.width && q.height) text.push([q.left - b.left, q.top - b.top, q.width, q.height]);
        }
        return { x: b.left + scrollX, y: b.top + scrollY, width: b.width, height: b.height, text };
      })()`, returnByValue: true }, sessionId)).result?.value;
      if (!box?.width || !box?.height) return null;
      const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: box.x, y: box.y, width: box.width, height: box.height, scale: 1 }, captureBeyondViewport: true }, sessionId);
      return shot?.data ? { data: shot.data, width: box.width, height: box.height, text: box.text } : null;
    };
    return { sessionId, where, trace, nodeOf, measureAll, measureMany, measureStates, measureAt, evaluate, screenshot, picturesAll, close };
  }

  // One measured + traced element → facts, checked against the static reading of the winning rule.
  function facts(comp, how, base, traced, stat) {
    const props = {};
    const hidden = base?.cs?.display === 'none';
    for (const prop of Object.keys(TRACE)) {
      // height is the CSS height (what a declaration sets); the drawn box is in entry.size.
      const value = base?.cs?.[prop];
      if (value == null) continue;
      const t = traced[prop] ?? {};
      if (hidden && GEOMETRY.has(prop)) {
        // Its own CSS hides it (display: none) until some context shows it: no size to measure here.
        const own = stat[prop];
        props[prop] = { confidence: 'not-read', why: 'the component is display: none in this context', ...(own ? { declared: own.value, at: own.at } : {}) };
        continue;
      }
      const fact = { value };
      if (t.var) fact.var = t.var;
      if (t.rule) fact.rule = sourceSelector(t.rule);
      if (t.at) fact.at = t.at;
      if (t.inherited) fact.inherited = true;
      // Not set by any author rule: the browser's own default or the initial value. Not a code fact.
      if (t.from) {
        if (prop === 'height' && how === 'bare' && !traced.minHeight?.rule) { props[prop] = { confidence: 'not-read', why: 'its size depends on content, and a bare element has none' }; continue; }
        fact.from = t.from; fact.confidence = 'default'; props[prop] = fact; continue;
      }
      // Second reading: the same rule the browser says won, read from the CSS source.
      const s = t.rule ? staticDeclFor(ruleIndex, t.rule, prop, staticRootVars) : null;
      if (!s) { fact.confidence = 'single-source'; fact.why = 'the winning rule is only in the built page'; }
      else {
        // A unitless line-height is a multiple of the font size; currentColor is the element's colour.
        let sv = prop === 'lineHeight' && /^\d*\.?\d+$/.test(String(s.value).trim()) && /px$/.test(base?.cs?.fontSize ?? '')
          ? `${parseFloat(s.value) * parseFloat(base.cs.fontSize)}px` : s.value;
        if (/^currentcolor$/i.test(String(sv).trim())) sv = base?.cs?.color;
        let agree = sameValue(prop, sv, value);
        // Browsers draw border widths in whole CSS pixels (1.5px renders 1px, 0.5px renders 1px).
        // The code's fact is what it declares; what the browser drew is kept beside it.
        if (/Width$/.test(prop) && agree === false && borderSnaps(toPx(sv), toPx(value))) { agree = true; fact.value = s.value; fact.drawn = value; fact.note = 'browsers draw border widths in whole pixels'; }
        // A min-height (or max-height) larger than the declared height wins over it.
        if (prop === 'height' && agree === false && (toPx(base?.cs?.minHeight) === toPx(value) || toPx(base?.cs?.maxHeight) === toPx(value))) { agree = true; fact.declared = s.value; fact.note = `${toPx(base?.cs?.minHeight) === toPx(value) ? 'min-height' : 'max-height'} wins over the declared height`; }
        // Agree → verified; disagree → uncertain (a reading problem, never a design difference);
        // not comparable → single-source. Where the value is located is a separate question.
        // A size the CSS gives relative to the page (width: 100%) is kept as written: the page draws it, not the component.
        if (agree === null) { fact.confidence = 'single-source'; fact.why = 'the two readings are not comparable'; if (/^(width|height)$/.test(prop)) fact.declared ??= s.value; }
        else if (agree) fact.confidence = 'verified';
        else { fact.confidence = 'uncertain'; fact.readings = { browser: value, static: s.value, staticAt: s.at }; }
        // Point at the source, not the built page (which may inline and minify it); keep both.
        if (s.at && fact.at && s.at !== fact.at) { fact.renderedAt = fact.at; fact.at = s.at; }
      }
      // The component's own base rule says something else, but another rule wins here.
      const own = stat[prop];
      if (own && t.rule && selKey(t.rule) !== selKey(comp.selector) && sameValue(prop, own.value, fact.value) === false) fact.overrides = { baseRule: comp.selector, baseValue: own.value, baseAt: own.at };
      props[prop] = fact;
    }
    return props;
  }
  const colorsOf = (perMode) => {
    const out = {};
    for (const [mk, mv] of Object.entries(perMode)) {
      if (!mv) continue;
      out[mk] = Object.fromEntries([...COLOR_PROPS].map((k) => [k, mv.cs[k]]));
      if (mv.textColor) out[mk].textColor = mv.textColor;
      // An inside stroke drawn as an inset ring has its colour there, not in border-color (which then follows the text).
      if (mv.cs.boxShadow && mv.cs.boxShadow !== 'none') out[mk].boxShadow = mv.cs.boxShadow;
      if (mv.before) out[mk].beforeBackground = mv.before.backgroundColor;
      const bd = backdropOf(mv.behind);
      if (bd) out[mk].backdrop = bd;
    }
    return out;
  };
  const stateEntry = (st, produced, sMode, sTrace, props, layers = null, traceModes = {}) => {
    const changed = {};
    const sb = sMode[firstMode] ?? {};
    // Each other mode where the state draws a value of its own (not the first mode's): that value and the rule that
    // wins there, so a difference in that mode points at its own rule.
    const byMode = {};
    for (const [mk, tr] of Object.entries(traceModes ?? {})) {
      const cs = sMode[mk]?.cs ?? {};
      for (const prop of Object.keys(TRACE)) {
        if (cs[prop] == null || cs[prop] === sb?.cs?.[prop] || !tr?.[prop]?.rule) continue;
        const own = { value: cs[prop], var: tr[prop].var ?? undefined, rule: tr[prop].rule, at: tr[prop].at ?? undefined };
        const sd = staticDeclFor(ruleIndex, own.rule, prop, staticRootVars);
        if (sd?.at && own.at && sd.at !== own.at) { own.renderedAt = own.at; own.at = sd.at; }
        (byMode[mk] ??= {})[prop] = own;
      }
    }
    for (const prop of Object.keys(TRACE)) {
      const v = sb?.cs?.[prop];
      if (v != null && v !== props[prop]?.value && v !== props[prop]?.drawn) changed[prop] = { value: v, var: sTrace[prop]?.var ?? undefined, rule: sTrace[prop]?.rule ?? undefined, at: sTrace[prop]?.at ?? undefined };
      // Point at the source rule, not the built page, as the base facts do.
      const c = changed[prop];
      const s = c?.rule ? staticDeclFor(ruleIndex, c.rule, prop, staticRootVars) : null;
      if (s?.at && c.at && s.at !== c.at) { c.renderedAt = c.at; c.at = s.at; }
    }
    const matched = Object.values(changed).some((c) => c.rule && c.rule.replace(/\s+/g, ' ').includes(st.selector.replace(/\s+/g, ' ')));
    return { selector: st.selector, produced, changed, ...(Object.keys(byMode).length ? { byMode } : {}), colors: colorsOf(sMode), ruleMatched: matched, ...(sb?.rect ? { size: { height: sb.rect.height, width: sb.rect.width } } : {}), ...(layers ? { layers } : {}) };
  };

  // Pass 1: every component, and the states that can be produced on its instance.
  const deferred = [];   // states that need an element already in that state, from any page
  // A Storybook story draws its component in the one variant its args name (storybook-stories.mjs). The component's
  // base values are held to Figma's default variant, so they are measured on a story that shows it, and every other
  // story is measured as drawn and held to the variant it shows. A story passed over for the base waits until one is.
  const storyOf = (page) => (page.story ? components.find((c) => sameComponent(c.name, page.story.component)) ?? null : null);
  const laterStory = (pi, name) => pages.slice(pi + 1).some((p) => p.story && sameComponent(name, p.story.component));
  const storyWait = [];   // [{ pi, comp, v }]: a story passed over for the base, measured as its variant once there is one
  for (let pi = 0; pi < pages.length && (pending.size || pages.slice(pi).some((p) => storyOf(p))); pi++) {
    const page = pages[pi];
    const own = storyOf(page);
    const P = await preparePage(page);
    if (!P) { notes.push(`${page.label}: page did not load`); continue; }
    // The variant the story shows, read from the args Storybook drew it with, before anything is measured.
    const v = own && ctx.storyVariant ? ctx.storyVariant(page.story.component, await P.evaluate(STORY_ARGS).catch(() => null)) : null;
    const waiting = !!(v && !v.isDefault && pending.has(own.name) && laterStory(pi, own.name));
    if (waiting) { storyWait.push({ pi, comp: own, v }); if (pending.size === 1) { await P.close(); continue; } }
    // The component this story is about, once its base is measured: measured again here, as the variant the story shows.
    const again = own && !pending.has(own.name) && result[own.name] && v?.label ? own : null;
    const list = [...pending.values()].filter((c) => !(waiting && c === own)).concat(again ? [again] : []);
    // Only the last page builds bare elements, so a real instance anywhere always wins.
    const specs = list.map((c) => ({ selector: c.selector, probe: c.probe ?? null, allowBare: pi === pages.length - 1, children: c.children ?? [], parts: c.parts ?? {}, defaultClasses: c.defaultClasses ?? [] }));
    const located = (await P.evaluate(locateExpression(specs))) ?? [];
    // Every located instance and part, measured in each mode at once, before any state is applied.
    const partSel = (i, kind) => `[data-design-system-engine-part~="${i}-${kind}"]`;
    const sels = located.filter((l) => !l.error && l.how).flatMap((l) => [capSel(l.i), ...Object.keys(l.parts ?? {}).map((k) => partSel(l.i, k))]);
    let pre = new Map();
    const stateJobs = [];
    try { const m = await P.measureMany(sels); pre = new Map(sels.map((sel, i) => [sel, m[i]])); } catch { /* measured one by one below */ }
    for (const loc of located) {
      const comp = list[loc.i];
      if (comp === again) { if (!loc.error) await storyOne(P, page, comp, loc, pre, v).catch((e) => notes.push(`${comp.name}: ${page.label} could not be measured (${String(e.message || e).split('\n')[0]})`)); continue; }
      if (loc.error) { notes.push(`${comp.name}: selector ${comp.selector} is not valid CSS (${loc.error})`); pending.delete(comp.name); continue; }
      if (!loc.how) continue;
      pending.delete(comp.name);
      try {
        await captureOne(P, page, comp, loc, pre, stateJobs);
        // Measured on a story: which one, and the variant it shows, so its base values are read against that variant.
        if (own === comp && result[comp.name]) result[comp.name].instance.story = { state: page.story.state ?? null, variant: v?.label || null, default: v ? !!v.isDefault : null };
      } catch (e) { notes.push(`${comp.name}: could not be measured (${String(e.message || e).split('\n')[0]})`); }
    }
    if (stateJobs.length) {
      try {
        const { sMode, sTrace, sTraceModes, sLayers, sPics } = await P.measureStates(stateJobs);
        stateJobs.forEach((j, ji) => {
          if (j.guard) {
            // A state the user cannot reach is not a leak: no hover when pointer-events is none, and no
            // press on a natively disabled control.
            const base = sMode[j.guard.baseJob]?.[firstMode] ?? {};
            const unreachable = base.pointerEvents === 'none' ? 'pointer-events: none' : (j.guard.force === 'active' && base.nativeDisabled ? 'a disabled control cannot be pressed' : null);
            if (unreachable) { (j.entry.disabledGuard ??= []).push({ state: j.guard.state, force: j.guard.force, changed: {}, unreachable }); return; }
            const now = sMode[ji]?.[firstMode]?.cs ?? {}, was = base.cs ?? {};
            const changed = Object.fromEntries(guardChanges(was, now)
              .map((p) => [p, { from: was[p], to: now[p], rule: sTrace[ji]?.[p]?.rule, at: sTrace[ji]?.[p]?.at }]));
            (j.entry.disabledGuard ??= []).push({ state: j.guard.state, force: j.guard.force, changed });
            return;
          }
          const e = stateEntry(j.st, j.how.describe, sMode[ji], sTrace[ji], j.props, sLayers[ji], sTraceModes[ji]);
          if (j.combo) (j.entry.combos ??= {})[j.combo] = e; else (j.entry.states ??= {})[j.st.label] = e;
          if (sPics?.[ji] && Object.keys(sPics[ji]).length) (j.entry.pictures ??= {})[j.combo ?? j.st.label] = sPics[ji];
        });
      } catch (e) { notes.push(`states on ${page.label}: could not be measured (${String(e.message || e).split('\n')[0]})`); }
    }
    await P.close();
  }
  // The stories passed over for the base, each measured now as the variant it shows.
  for (const w of storyWait) {
    if (!result[w.comp.name] || !w.v?.label) continue;
    const page = pages[w.pi];
    const P = await preparePage(page);
    if (!P) continue;
    try {
      const [loc] = (await P.evaluate(locateExpression([{ selector: w.comp.selector, probe: null, allowBare: false, children: w.comp.children ?? [], parts: w.comp.parts ?? {}, defaultClasses: w.comp.defaultClasses ?? [] }]))) ?? [];
      if (loc && !loc.error) await storyOne(P, page, w.comp, loc, new Map(), w.v);
    } catch (e) { notes.push(`${w.comp.name}: ${page.label} could not be measured (${String(e.message || e).split('\n')[0]})`); }
    finally { await P.close(); }
  }
  for (const c of pending.values()) notes.push(`${c.name}: no instance found (selector ${c.selector})`);
  return pass2(notes);

  // One story of a component already measured: the component as that story draws it, in every mode, beside its base
  // values, the way a state is (stateEntry), with the variant the story shows. Only a real instance counts: a bare
  // element built for want of one draws nothing the story does.
  async function storyOne(P, page, comp, loc, pre, v) {
    if (!loc?.how || ['bare', 'probe'].includes(loc.how)) return;
    const sel = capSel(loc.i);
    const perMode = pre.get(sel) ?? await P.measureAll(sel);
    const nodeId = await P.nodeOf(sel);
    const traced = nodeId ? await P.trace(nodeId).catch(() => ({})) : {};
    const layers = comp.childParts?.length ? await P.evaluate(layersExpression(sel, comp.childParts)).catch(() => null) : null;
    const state = page.story?.state ?? page.label;
    const e = stateEntry({ label: `story ${state}`, selector: comp.selector }, `drawn by its story (${page.label})`, perMode, traced, result[comp.name].props, layers);
    (result[comp.name].stories ??= {})[state] = { ...e, variant: v.label, ...(v.missing?.length ? { missing: v.missing } : {}) };
  }

  // A ::before paints the component's background only when it covers it: a 1.5px line along an edge (a divider
  // drawn as a pseudo-element) is a line, not a fill.
  function coversBox(base) {
    const b = base?.before, H = base?.rect?.height, W = base?.rect?.width;
    if (!b || !H || !W) return true;
    const px = (v) => (/px$/.test(String(v)) ? parseFloat(v) : 0);
    return px(b.top) + px(b.bottom) < H / 2 && px(b.left) + px(b.right) < W / 2;
  }
  async function captureOne(P, page, comp, loc, pre = new Map(), stateJobs = []) {
    {
      const perMode = pre.get(capSel(loc.i)) ?? await P.measureAll(capSel(loc.i));
      const atBreakpoints = ctx.breakpoints?.length ? await P.measureAt(capSel(loc.i), ctx.breakpoints) : null;
      // Its node asked for after measuring (switching a mode can redraw a page and replace it), and asked again once
      // if it is gone by the time its rules are read; still gone, only this component's rules go untraced.
      const traceOf = async (sel) => {
        for (let tries = 0; tries < 2; tries++) {
          const id = await P.nodeOf(sel);
          if (!id) return {};
          try { return await P.trace(id); } catch (e) { if (!/Could not find node/i.test(String(e?.message ?? e))) throw e; }
        }
        notes.push(`${comp.name}: its rules could not be traced (the page replaced it while it was read)`);
        return {};
      };
      const nodeId = await P.nodeOf(capSel(loc.i));
      const traced = nodeId ? await traceOf(capSel(loc.i)) : {};
      const base = perMode[firstMode];
      const stat = staticComponentReading(staticSources, comp.selector, staticRootVars);
      const props = facts(comp, loc.how, base, traced, stat);
      const bg = toRgba(base?.cs?.backgroundColor);
      const beforeBg = toRgba(base?.before?.backgroundColor);
      const entry = {
        selector: comp.selector, locatedBy: comp.locatedBy,
        instance: { page: page.label, how: loc.how, count: loc.count, hasText: loc.hasText, ...(loc.stripped?.length ? { usageExtrasRemoved: loc.stripped } : {}) },
        confidence: loc.how === 'bare' ? 'low' : loc.how === 'hidden-copy' ? 'medium' : 'high',
        size: { height: base?.rect?.height, width: base?.rect?.width },
        // How the box is laid out: an inline element ignores a height; content-box adds padding and border to it.
        layout: { display: base?.cs?.display ?? null, boxSizing: base?.cs?.boxSizing ?? null,
          borderStyles: Object.fromEntries(['Top', 'Right', 'Bottom', 'Left'].map((sd) => [sd, base?.cs?.[`border${sd}Style`] ?? null])) },
        props, fill: bg && bg[3] > 0 ? 'direct' : beforeBg && beforeBg[3] > 0 && coversBox(base) ? 'before' : 'none', colors: colorsOf(perMode),
      };
      if (base?.before) entry.before = base.before;
      const shapes = shapesOf(perMode);
      if (shapes) entry.shapes = shapes;
      if (ctx.visual) {
        try {
          const shot = await P.screenshot(capSel(loc.i));
          if (shot) entry.visual = { ...shot, background: base?.behind?.[0] ?? 'rgb(255, 255, 255)' };
        } catch { /* the visual diff says it has no image */ }
      }
      // Its picture in every mode, default state (ctx.pictures): the code held to its own last build (code-pictures.mjs).
      if (ctx.pictures) {
        try { const pics = await P.picturesAll(capSel(loc.i)); if (Object.keys(pics).length) entry.pictures = { '(default)': pics }; } catch { /* no picture: said by its absence */ }
      }
      if (comp.childParts?.length) { const l = await P.evaluate(layersExpression(capSel(loc.i), comp.childParts)); if (l) entry.layers = l; }
      // Its parts' turns and its icon's two sizes (shapeExpression), held against Figma's turns, iconSize and iconGlyph.
      try { const sh = await P.evaluate(shapeExpression(capSel(loc.i), comp.childParts ?? [])); if (sh && Object.keys(sh.turns ?? {}).length) entry.turns = sh.turns; if (sh?.icon) entry.icon = sh.icon; } catch { /* not measured: not compared */ }
      if (atBreakpoints && Object.keys(atBreakpoints).length) entry.breakpoints = atBreakpoints;
      // Parts: each measured and traced like the instance, keeping only the properties the part is for.
      const TEXT_PROPS = ['fontSize', 'fontWeight', 'lineHeight', 'color', 'fontFamily', 'letterSpacing', 'textTransform', 'textDecorationLine', 'fontStyle', 'textAlign'];
      const PART_PROPS = { font: TEXT_PROPS, text: TEXT_PROPS, radius: ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'], gap: ['rowGap', 'columnGap'], before: ['borderTopLeftRadius', 'backgroundColor'] };
      for (const kind of Object.keys(loc.parts ?? {})) {
        const sel = `[data-design-system-engine-part~="${loc.i}-${kind}"]`;
        const pNode = await P.nodeOf(sel);
        if (!pNode) continue;
        const pMode = pre.get(sel) ?? await P.measureAll(sel);
        const pTraced = await P.trace(pNode).catch(() => ({}));   // a part the page replaced: untraced, the rest still read
        const pSel = kind === 'text' ? null : comp.parts?.[kind];
        const pStat = pSel ? staticComponentReading(staticSources, pSel, staticRootVars) : {};
        const pFacts = facts({ ...comp, selector: pSel ?? comp.selector }, loc.how, pMode[firstMode], pTraced, pStat);
        // A part paired by name (part-0, part-1): its spacing and its text, and the Figma part it is beside.
        const keep = PART_PROPS[kind] ?? (/^part-/.test(kind) ? [...TEXT_PROPS, 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'rowGap', 'columnGap', 'backgroundColor'] : null);
        (entry.parts ??= {})[kind] = { selector: pSel ?? '(first text)', ...(comp.partNames?.[kind] ? { name: comp.partNames[kind] } : {}), ...(comp.partStyles?.[kind] ? { textStyle: comp.partStyles[kind] } : {}), props: Object.fromEntries(Object.entries(pFacts).filter(([k]) => keep?.includes(k))),
          // A text part's colours in every mode: one with its own colour rule is compared in dark mode too.
          ...(kind === 'text' || kind === 'font' ? { colors: colorsOf(pMode) } : {}) };
      }
      for (const st of comp.states ?? []) {
        const how = st.check ? checkRecipe(st.check) : withRemoved(stateRecipe(comp.selector, st.selector), st.remove);
        if (how.error || !nodeId) { deferred.push({ comp: comp.name, st, why: how.error ?? 'instance not addressable' }); continue; }
        const baseJob = stateJobs.length;
        stateJobs.push({ i: loc.i, nodeId, how, st, props, entry, childParts: comp.childParts });   // measured for the whole page at once
        // Disabled wins: the disabled state with :hover and :active forced on as well. Anything
        // that changes against disabled alone means a hover or press style lacks a :not(:disabled) guard.
        if (ctx.stateConcept?.(st.label) === 'disabled') {
          for (const f of ['hover', 'active']) {
            if (how.force.includes(f)) continue;
            const guardHow = mergeRecipes([how, { classes: [], attrs: [], force: [f], disabled: false, checked: false, describe: `forced :${f}` }]);
            stateJobs.push({ i: loc.i, nodeId, how: guardHow, st: { label: `${st.label} + :${f}`, selector: st.selector }, props, entry, guard: { state: st.label, force: f, baseJob } });
          }
        }
      }
      // Variant combinations (two or more axes at once), each recipe put on together.
      for (const combo of comp.combos ?? []) {
        const how = mergeRecipes(combo.parts.map((p) => (p.check ? checkRecipe(p.check) : withRemoved(stateRecipe(comp.selector, p.selector), p.remove))));
        if (how.error || !nodeId) { (entry.combosNotProduced ??= []).push({ variant: combo.name, why: how.error ?? 'instance not addressable' }); continue; }
        stateJobs.push({ i: loc.i, nodeId, how, st: { label: combo.name, selector: combo.parts.map((p) => p.selector).join(' + ') }, props, entry, childParts: comp.childParts, combo: combo.name });
      }
      result[comp.name] = entry;
    }
  }

  async function pass2(notes) {
  // Pass 2: states that cannot be put on the instance: find an element already in that state, on any page.
  let left = deferred.filter((d) => result[d.comp] && !/[@{]/.test(d.st.selector));
  for (const d of deferred) if (!left.includes(d) && result[d.comp]) (result[d.comp].statesNotProduced ??= []).push({ state: d.st.label, selector: d.st.selector, why: `${d.why}, and it is not a selector that can be looked up` });
  for (let pi = 0; pi < pages.length && left.length; pi++) {
    const P = await preparePage(pages[pi]);
    if (!P) continue;
    const still = [];
    for (const [k, d] of left.entries()) {
      const tag = `st${k}`;
      const found = await P.evaluate(`(() => { try {
        const host = document.getElementById('__designSystemEngine_cap_host__');
        const all = [...document.querySelectorAll(${JSON.stringify(d.st.selector)})].filter((e) => !(host && host.contains(e)));
        let el = all.find((e) => e.getBoundingClientRect().height > 0) || null;
        if (!el && all.length) {
          let h = host; if (!h) { h = document.createElement('div'); h.id = '__designSystemEngine_cap_host__'; h.style.cssText = ${JSON.stringify(HOST)}; document.body.appendChild(h); }
          const copy = all[0].cloneNode(true); h.appendChild(copy); if (copy.matches(${JSON.stringify(d.st.selector)})) el = copy;
        }
        if (!el) return false; el.setAttribute('data-design-system-engine-state', ${JSON.stringify(tag)}); return true; } catch { return false; } })()`);
      const sNode = found ? await P.nodeOf(`[data-design-system-engine-state="${tag}"]`) : null;
      if (!sNode) { still.push(d); continue; }
      const sMode = await P.measureAll(`[data-design-system-engine-state="${tag}"]`);
      const sTrace = await P.trace(sNode).catch(() => ({}));
      (result[d.comp].states ??= {})[d.st.label] = stateEntry(d.st, `found an element already in this state (${pages[pi].label})`, sMode, sTrace, result[d.comp].props);
    }
    left = still;
    await P.close();
  }
  for (const d of left) (result[d.comp].statesNotProduced ??= []).push({ state: d.st.label, selector: d.st.selector, why: `${d.why}, and no page has an element already in this state` });
  return { components: result, notes, missing: [...pending.keys()], ...(ctx.pictures ? { drew: { browser: drewBrowser, fonts: [...drewFonts].sort(), pixelRatio: drewRatio, platform: process.platform } } : {}) };
  }
}

const GEOMETRY = new Set(['height', 'minHeight', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'rowGap', 'columnGap']);

// ── States: how to put an instance into the state a selector describes ─────────
const FORCEABLE = new Set(['hover', 'focus', 'focus-visible', 'focus-within', 'active', 'visited']);
const tokens = (compound) => (compound.match(/\.[\w-]+|#[\w-]+|\[[^\]]+\]|::?[\w-]+(?:\([^)]*\))?|^[a-z][\w-]*/gi) || []);
const lastCompound = (sel) => String(sel).trim().split(/\s*[\s>+~]\s*/).pop();
const ancestors = (sel) => String(sel).trim().split(/\s*[\s>+~]\s*/).slice(0, -1).join(' ');
export function stateRecipe(baseSel, stateSel) {
  const b = String(baseSel).replace(/\s+/g, ' ').trim(), s = String(stateSel).replace(/\s+/g, ' ').trim();
  if (ancestors(b) !== ancestors(s)) return { error: 'the state selector targets a different element than the component (context state)' };
  const bt = tokens(lastCompound(b)), stt = tokens(lastCompound(s)).filter((t) => !t.startsWith('::'));
  const add = { classes: [], attrs: [], force: [], disabled: false, checked: false };
  const baseClasses = bt.filter((t) => t.startsWith('.'));
  for (const t of stt) {
    if (bt.includes(t)) continue;
    if (t.startsWith('.')) add.classes.push(t.slice(1));
    else if (t.startsWith('[')) { const [k, v = ''] = t.slice(1, -1).split('='); add.attrs.push([k.trim(), v.replace(/^["']|["']$/g, '')]); }
    else if (/^:not\(/.test(t)) continue;
    else if (t === ':disabled') add.disabled = true;
    else if (t === ':checked') add.checked = true;
    else if (t.startsWith(':') && FORCEABLE.has(t.slice(1))) add.force.push(t.slice(1));
    else return { error: `cannot produce ${t}` };
  }
  // A base class the state selector drops is fine only when a state class extends it (BEM modifier).
  for (const c of baseClasses) if (!stt.includes(c) && !add.classes.some((x) => x.startsWith(c.slice(1)))) return { error: `the state selector drops the base class ${c}` };
  const describe = [...add.force.map((f) => `forced :${f}`), ...add.classes.map((c) => `class .${c}`), ...add.attrs.map(([k, v]) => `attribute ${k}="${v}"`), ...(add.disabled ? ['disabled'] : []), ...(add.checked ? ['checked'] : [])].join(' + ') || 'same as the base selector';
  return { ...add, describe };
}
async function applyRecipe(send, sessionId, capId, nodeId, how, on) {
  const js = `(() => { const el = document.querySelector('[data-design-system-engine-cap~="${capId}"]'); if (!el) return;
    ${JSON.stringify(how.remove ?? [])}.forEach((c) => el.classList.${on ? 'remove' : 'add'}(c));
    ${JSON.stringify(how.checks ?? [])}.forEach(({ part, value }) => { const p = el.matches(part) ? el : el.querySelector(part); if (!p || !('checked' in p)) return;
      ${on ? "p.setAttribute('data-design-system-engine-was', p.checked ? '1' : '0'); p.checked = value;" : "if (p.hasAttribute('data-design-system-engine-was')) { p.checked = p.getAttribute('data-design-system-engine-was') === '1'; p.removeAttribute('data-design-system-engine-was'); }"} });
    ${JSON.stringify(how.classes)}.forEach((c) => el.classList.${on ? 'add' : 'remove'}(c));
    ${JSON.stringify(how.attrs)}.forEach(([k, v]) => ${on ? 'el.setAttribute(k, v)' : 'el.removeAttribute(k)'});
    ${how.disabled ? `el.${on ? 'setAttribute("disabled", "")' : 'removeAttribute("disabled")'};` : ''}
    ${how.checked ? `if ('checked' in el) el.checked = ${on};` : ''} })()`;
  await send('Runtime.evaluate', { expression: js }, sessionId);
  if (how.force.length) await send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: on ? how.force : [] }, sessionId);
}
