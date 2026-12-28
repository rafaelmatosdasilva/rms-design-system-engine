// page-grounds.mjs - four faults of a control center's page that only show once it is scrolled, or in one theme: words
// passing through what stays in place, a colour (or size) read from a variable that has no value there, words in the
// colour of their own ground, and a preview that is mostly empty.
//
// On 24 December 2026 a rule of the search panel's was read as the page's own, so in every theme but the default the
// page's background came from a variable that exists only inside that panel. The menu, the titles, the filters and the
// tables' heads turned see-through, and every check passed: each opened the default theme, from its top, from the disk.
//
//   seenthrough  what is fixed or stuck in place while the page scrolls, whose words the page's words pass through
//   novalue      a var() with no fallback, on an element drawn on the page, whose variable has no value there
//   unread       the page's own words, too near the colour behind them to be seen; or a preview most of whose words are,
//                so it stands on the ground of another theme. One word a system draws so is its own, for its accessibility
//   emptystage   a component's preview with a band where nothing is drawn, taller than 400px (a closed layer that keeps its room)
//
// Each is proved on a planted page before it is trusted, as every drawn check is (render-faults.mjs).
//
//   groundsReader(send, sessionId, { root }) → { at(width, scheme), found() → [{ kind, where, ..., widths, schemes, says }] }
//     at() reads the page as it stands, so the drawn checks that size it (render-faults.mjs) are the only ones that do
//   proveGrounds(send)                                             → { proved: Set, missed: [kind] }
import { slowDown } from './cdp.mjs';
import { PAINTED } from './grid-pictures.mjs';

export const GROUND_KINDS = ['seenthrough', 'novalue', 'unread', 'emptystage'];
const UNREAD = 1.5, EMPTY_BAND = 400;   // a contrast nobody reads (WCAG asks 4.5 of words, 3 of large ones), and px

const NAME = `const name = (e) => { for (let a = e; a && a !== document.documentElement; a = a.parentElement) { if (a.id) return '#' + a.id; const c = [...a.classList].find((x) => !/^(dse-|is-)/.test(x)); if (c) return '.' + c; } return e.tagName.toLowerCase(); };
  const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 0;`;

// Scrolled to a few places a few pixels apart, so whatever the rows' height some words pass under each part in place.
// At each, every word of the page's own flow that meets a part's words is looked through from the top: the part's own
// box, then the page's words with nothing solid between them, is a fault.
const SEEN_THROUGH = `(async () => {
  ${NAME}
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), alphas = new Map();
  const alpha = (c) => { if (!alphas.has(c)) { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); alphas.set(c, ctx.getImageData(0, 0, 1, 1).data[3] / 255); } return alphas.get(c); };
  // Solid enough that nothing is read through it: a plain fill, a picture, or a blur of what is behind.
  const solid = (e) => { const cs = getComputedStyle(e); return alpha(cs.backgroundColor) > 0.9 || /url\\(/.test(cs.backgroundImage) || /blur/.test(cs.backdropFilter || ''); };
  // The words drawn on the page, each with the part in place it belongs to, if any: read once, since a scroll moves
  // them and changes neither. What is not displayed (every other page of the control center) is never walked into.
  const texts = [];
  const read = (e, pin) => {
    const cs = getComputedStyle(e);
    if (cs.display === 'none') return;
    if (/fixed|sticky/.test(cs.position)) pin = e;
    for (const n of e.childNodes) {
      if (n.nodeType === 1) { if (!/^(script|style|template|noscript)$/i.test(n.tagName)) read(n, pin); }
      else if (n.nodeType === 3 && n.data.trim()) { const rg = document.createRange(); rg.selectNodeContents(n); texts.push({ el: e, pin, rg }); }
    }
  };
  const page = document.scrollingElement, room = page.scrollHeight - innerHeight, at = scrollY, found = new Map();
  if (room < 40) return [];
  const all = document.createElement('style'); all.textContent = '*{pointer-events:auto!important;transition:none!important;scroll-behavior:auto!important}';
  document.head.appendChild(all);
  try {
    read(document.body, null);
    for (const base of [0.35, 0.8]) for (let k = 0; k < 5; k++) {
      window.scrollTo(0, Math.min(room, Math.max(0, Math.round(room * base) + k * 13)));
      // Where things stand is asked of the browser, which lays the page out to answer: a frame is waited for once at each
      // place, for what the page itself does on a scroll. Waited for at every step, a page of 200 components took seconds.
      if (!k) await new Promise((r) => { requestAnimationFrame(() => r()); setTimeout(r, 500); });
      const own = [], pinned = new Map();
      for (const { el, pin, rg } of texts) {
        const r = rg.getBoundingClientRect();
        if (r.width < 2 || r.height < 2 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth || !shown(el)) continue;
        if (!pin) { own.push({ el, r }); continue; }
        const b = pinned.get(pin);
        if (b) { b.left = Math.min(b.left, r.left); b.right = Math.max(b.right, r.right); b.top = Math.min(b.top, r.top); b.bottom = Math.max(b.bottom, r.bottom); }
        else pinned.set(pin, { left: r.left, right: r.right, top: r.top, bottom: r.bottom });
      }
      for (const [pin, b] of pinned) {
        if (found.has(pin)) continue;
        for (const o of own) {
          const x0 = Math.max(b.left, o.r.left, 0), x1 = Math.min(b.right, o.r.right, innerWidth), y0 = Math.max(b.top, o.r.top, 0), y1 = Math.min(b.bottom, o.r.bottom, innerHeight);
          if (x1 - x0 < 3 || y1 - y0 < 3) continue;
          let over = false, through = false;
          for (const e of document.elementsFromPoint((x0 + x1) / 2, (y0 + y1) / 2)) {
            if (e === o.el) { through = over; break; }
            if (pin.contains(e)) over = true;
            if (solid(e)) break;
          }
          if (through) { found.set(pin, { kind: 'seenthrough', where: name(pin), text: pin.textContent.trim().replace(/\\s+/g, ' ').slice(0, 40), under: o.el.textContent.trim().replace(/\\s+/g, ' ').slice(0, 40) }); break; }
        }
      }
    }
  } finally { window.scrollTo(0, at); all.remove(); }
  return [...found.values()];
})()`;

// Every rule the page's sheets hold, each var() of the page's own (--cc-, --pg-) with no fallback, on the elements it
// is for. A variable set to nothing on purpose ("--x: ;") has a value, so the browser is asked: a fallback it takes is
// a variable with none. A sheet that cannot be read is said, never passed over: from the disk none can.
const NO_VALUE = (root) => `(() => {
  ${NAME}
  const top = document.querySelector(${JSON.stringify(root)}) || document.body, out = new Map();
  // The rules, read once for as long as the page's sheets stay as they are: writing thousands of them out as text is most of the work.
  let size = 0, shut = 0;
  for (const sh of document.styleSheets) { try { size += 1 + sh.cssRules.length; } catch (e) { if (!sh.href || new URL(sh.href).host === location.host) shut++; } }   // another site's (a web font's) holds none of the page's own
  if (!window.__dseRules || window.__dseRules.size !== size) {
    const list = [];
    const declared = (text) => { const m = []; for (const part of text.split(/;\\s*(?=[-\\w]+\\s*:)/)) { const k = part.indexOf(':'); if (k > 0 && part.includes('var(')) m.push([part.slice(0, k).trim(), part.slice(k + 1)]); } return m; };
    // What a selector needs drawn (the classes it ends on) and what it needs on the page at all (every other class it
    // names). What a :not() leaves out only narrows a rule, so it is dropped; any other parentheses, or an attribute,
    // and nothing is said of it: null, always searched for.
    const needs = (sel) => {
      const s = sel.replace(/:not\\([^()]*\\)/g, '').replace(/:where\\(\\s*\\)/g, '');
      if (/[()\\[\\\\]/.test(s)) return null;
      const classes = (x) => (x.match(/\\.[\\w-]+/g) || []).map((c) => c.slice(1));
      return s.split(',').map((part) => { const steps = part.trim().split(/[\\s>+~]+/); return { last: classes(steps.pop()), rest: classes(steps.join(' ')) }; });
    };
    const walk = (rs, media) => { for (const r of rs) {
      const at = r.media ? [...media, r.media.mediaText] : media;
      if (r.selectorText) { const text = r.style.cssText; if (/var\\(\\s*--(cc|pg)-/.test(text)) { const sel = r.selectorText.replace(/::[\\w-]+(\\([^)]*\\))?/g, ''); list.push({ name: r.selectorText.slice(0, 80), sel, needs: needs(sel), declared: declared(text), media: at }); } }
      if (r.cssRules && r.cssRules.length) walk(r.cssRules, at);
    } };
    for (const sh of document.styleSheets) { try { walk(sh.cssRules, []); } catch (e) { /* counted above */ } }
    window.__dseRules = { size, list };
  }
  const applies = new Map(), media = (m) => { if (!applies.has(m)) applies.set(m, matchMedia(m).matches); return applies.get(m); };
  const probe = document.createElement('i'); probe.style.display = 'none';
  const known = new Map();
  const has = (e, v) => {
    let m = known.get(e); if (!m) known.set(e, m = new Map());
    if (!m.has(v)) {
      let ok = getComputedStyle(e).getPropertyValue(v) !== '';
      if (!ok) { e.appendChild(probe); probe.style.order = 'var(' + v + ', 4242)'; ok = getComputedStyle(probe).order !== '4242'; probe.remove(); }
      m.set(v, ok);
    }
    return m.get(v);
  };
  // The variables a value needs on an element and does not find: one with a fallback needs only what its fallback does.
  const missing = (value, e) => {
    const lost = [];
    for (let i = 0; (i = value.indexOf('var(', i)) >= 0;) {
      let d = 1, j = i + 4, comma = -1;
      for (; j < value.length && d; j++) { const c = value[j]; if (c === '(') d++; else if (c === ')') d--; else if (c === ',' && d === 1 && comma < 0) comma = j; }
      const v = value.slice(i + 4, comma < 0 ? j - 1 : comma).trim();
      if (/^--(cc|pg)-/.test(v) && !has(e, v)) lost.push(...(comma < 0 ? [v] : missing(value.slice(comma + 1, j - 1), e)));
      i = j;
    }
    return lost;
  };
  // The classes drawn now, on this page and around it, and those on the page at all. Most rules are for what another
  // page draws, and the document is not searched for one that can be for nothing here.
  const drawn = new Set(), there = new Set();
  for (const e of document.querySelectorAll('[class]')) {
    const here = (e.contains(top) || top.contains(e) || !e.closest('.cc-section')) && shown(e);
    for (const c of e.classList) { there.add(c); if (here) drawn.add(c); }
  }
  for (const { name: said, sel, needs, declared, media: when } of window.__dseRules.list) {
    if (!when.every(media) || (needs && needs.every((n) => n.last.some((c) => !drawn.has(c)) || n.rest.some((c) => !there.has(c))))) continue;
    let els; try { els = document.querySelectorAll(sel); } catch (e) { continue; }
    let n = 0;
    for (const e of els) {
      if (n >= 4) break;
      if (!(e.contains(top) || top.contains(e) || !e.closest('.cc-section')) || !shown(e)) continue;
      n++;
      for (const [prop, value] of declared) for (const v of missing(value, e)) {
        const key = v + '|' + prop;
        if (!out.has(key)) out.set(key, { kind: 'novalue', where: name(e), variable: v, property: prop, selector: said });
      }
    }
  }
  // The cause and not what follows from it: a variable that is empty because another it is made from is, is that one's.
  const all = [...out.values()], made = new Set(all.map((f) => f.property)), cause = all.filter((f) => !made.has(f.variable));
  return { found: cause.length ? cause : all, shut };
})()`;

// The page's own words against what is behind them, and each preview's together. Behind: the nearest colour that is solid,
// through shadow roots; with a picture first, nothing is said.
const PREVIEWS = '.pg-preview, .pg-frame, .pg-variants, .cc-thumb, .cc-cgrid-stage, .cc-wi-view, .cc-bk, [data-bk-block], .cc-ty-sample';
const ON_GROUND = (root) => `(() => {
  ${NAME}
  ${PAINTED}
  const top = document.querySelector(${JSON.stringify(root)}) || document.body, ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), known = new Map();
  const rgb = (c) => { if (!known.has(c)) { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); known.set(c, [...ctx.getImageData(0, 0, 1, 1).data]); } return known.get(c); };
  const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const up = (e) => e.assignedSlot || e.parentElement || (e.getRootNode().host ?? null);
  const behind = (e) => { for (; e; e = up(e)) { const s = getComputedStyle(e); if (s.backgroundImage !== 'none') return null; const c = rgb(s.backgroundColor); if (c[3] > 229) return c; if (c[3] > 12) return null; } return [255, 255, 255, 255]; };
  const ratio = (e) => {
    const s = getComputedStyle(e), f = rgb(s.webkitTextFillColor || s.color), g = f[3] < 25 || s.backgroundClip === 'text' ? null : behind(e); if (!g) return null;
    const k = f[3] / 255, on = f.map((v, i) => v * k + g[i] * (1 - k)), a = lum(on), b = lum(g); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  };
  const dim = (e) => { for (let a = e; a; a = up(a)) if (+getComputedStyle(a).opacity < 0.99) return true; return false; };
  // Its colour, or that of what it stands on, on its way to another: half of a change is no colour anybody chose.
  const turning = (e) => { for (let a = e; a; a = up(a)) for (const x of a.getAnimations?.() ?? []) if (x.playState === 'running' && x.effect?.getKeyframes().some((k) => Object.keys(k).some((p) => /color|background|opacity|fill/i.test(p)))) return true; return false; };
  const worded = (e) => !/^(script|style|template|noscript|option|title|svg)$/i.test(e.tagName) && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
  const inView = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return shown(e) && r.width > 2 && r.height > 2 && !/inset\\(50%|rect\\([01]/.test(s.clipPath + s.clip); };
  const out = [], said = new Set();
  // An element of the page's own, in the page read or round it.
  for (const e of document.body.querySelectorAll('*')) {
    if (!worded(e) || e.closest(${JSON.stringify(PREVIEWS)}) || e.closest('svg, [aria-hidden="true"], :disabled, [aria-disabled="true"]') || !(e.contains(top) || top.contains(e) || !e.closest('.cc-section')) || !inView(e) || dim(e)) continue;
    const k = ratio(e); if (k == null || k >= ${UNREAD} || turning(e)) continue;
    const where = name(e); if (said.has(where)) continue; said.add(where);
    out.push({ kind: 'unread', where, text: e.textContent.trim().replace(/\\s+/g, ' ').slice(0, 40), ratio: +k.toFixed(2) });
  }
  const deep = (r, f) => { for (const e of r.children || []) { f(e); if (e.shadowRoot) deep(e.shadowRoot, f); deep(e, f); } };
  for (const at of top.querySelectorAll('.pg-preview, .cc-cgrid-stage, .cc-wi-view')) {
    if (!shown(at)) continue;
    let all = 0, lost = 0, one = ''; deep(at, (e) => { if (!worded(e) || !inView(e) || dim(e)) return; const k = ratio(e); if (k == null) return; all++; if (k < ${UNREAD} && !turning(e)) { lost++; one ||= e.textContent.trim().replace(/\\s+/g, ' ').slice(0, 40); } });
    if (lost >= 3 && lost * 2 > all) out.push({ kind: 'unread', where: name(at), text: one, preview: true, lost, all });
    if (!at.matches('.pg-preview')) continue;
    const r = at.getBoundingClientRect(); if (r.height <= ${EMPTY_BAND}) continue;
    const drawn = []; for (const k of at.children) box(k, (b) => drawn.push([Math.max(b.t, r.top), Math.min(b.b, r.bottom)]));
    if (!drawn.length) continue;   // drawn as nothing: said by what draws it
    let y = r.top, gap = 0; for (const [t, b] of drawn.sort((a, b) => a[0] - b[0])) { gap = Math.max(gap, t - y); y = Math.max(y, b); }
    gap = Math.round(Math.max(gap, r.bottom - y));
    if (gap > ${EMPTY_BAND}) out.push({ kind: 'emptystage', where: name(at), gap, height: Math.round(r.height) });
  }
  return out;
})()`;

const line = (f) => {
  const at = [f.widths.join(', '), f.schemes.length < 2 ? `${f.schemes[0]} only` : null].filter(Boolean).join(', ');
  if (f.kind === 'unread') return f.preview ? `the preview ${f.where} stands on the ground of another theme: ${f.lost} of its ${f.all} words cannot be told from it, "${f.text}" first (${at})` : `"${f.text}" in ${f.where} is the colour of what is behind it (${f.ratio}:1), so it cannot be read (${at})`;
  if (f.kind === 'emptystage') return `the preview ${f.where} is ${f.height}px tall with a band of ${f.gap}px where nothing is drawn (${at})`;
  return f.kind === 'seenthrough'
    ? `${f.where} ("${f.text}") stays in place and is see-through: "${f.under}" is read through it (${at})`
    : `${f.where} takes its ${f.property} from ${f.variable}, which has no value there (${at})`;
};

const value = async (send, sessionId, expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId);
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};

export function groundsReader(send, sessionId, { root = 'body' } = {}) {
  const seen = new Map();
  return {
    async at(w, scheme) {
      const vars = await value(send, sessionId, NO_VALUE(root));
      if (vars.shut) throw new Error(`${vars.shut} of the page's stylesheets could not be read, so its variables were not checked`);
      for (const f of [...vars.found, ...await value(send, sessionId, SEEN_THROUGH), ...await value(send, sessionId, ON_GROUND(root))]   /* the cause before what it does */) {
        const k = `${f.kind}|${f.where}|${f.variable ?? ''}|${f.property ?? ''}`, had = seen.get(k) ?? { ...f, widths: [], schemes: [] };
        if (!had.widths.includes(w.name)) had.widths.push(w.name);
        if (!had.schemes.includes(scheme)) had.schemes.push(scheme);
        seen.set(k, had);
      }
    },
    found: () => [...seen.values()].map((f) => ({ ...f, says: line(f) })),
  };
}

export const PLANTED_GROUNDS = `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;font:16px/20px sans-serif}.stuck{position:sticky;top:0;height:24px}.row{height:20px}
.lost{color:var(--cc-planted-nowhere)}.pale{color:#fdfdfd}.pg-preview{height:900px}
</style></head><body><div class="stuck">Stuck words</div>${'<div class="row">Row words</div>'.repeat(200)}<p class="lost">Lost</p><p class="pale">Pale words</p><div class="pg-preview"><b>Shelf</b></div></body></html>`;

export async function proveGrounds(send) {
  const proved = new Set();
  let targetId = null;
  try {
    ({ targetId } = await send('Target.createTarget', { url: 'about:blank', newWindow: true }));
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    await slowDown(send, sessionId);
    await send('Page.enable', {}, sessionId);
    const { frameTree } = await send('Page.getFrameTree', {}, sessionId);
    await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: PLANTED_GROUNDS }, sessionId);
    await send('Emulation.setDeviceMetricsOverride', { width: 800, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
    const planted = groundsReader(send, sessionId);
    await planted.at({ name: 'Planted' }, 'light');
    for (const f of planted.found()) proved.add(f.kind);
  } catch { /* what did not run is what is missed */ }
  finally { if (targetId) await send('Target.closeTarget', { targetId }).catch(() => {}); }
  return { proved, missed: GROUND_KINDS.filter((k) => !proved.has(k)) };
}
