// render-faults.mjs - what only a drawn page shows: decoration an ancestor cuts, content past a rounded corner, one text
// drawn over another, a font the browser stood in for, a block a few pixels off the layout grid, cards whose same part
// sits at different heights, a panel's content off its title's edge, a scroll that traps the page, and a page's end
// under a fixed bar.
//
// Every token, rule and code check can pass while the page a person opens has a focus ring sliced off by a card that
// clips, a photo whose square corner pokes out of a rounded panel, a label running under the next one, a heading drawn
// in Times because the system's font never loaded, a list that eats the wheel so the page below it cannot be reached, or
// a last button sitting under a bar fixed to the bottom. None of those is in a file: each is read from the page Chrome
// drew, at each width and in each colour scheme, and scrolled with Chrome's own wheel, never a script's scrollTo.
//
// A check is only trusted on a run where it found its own fault: before a page is read, each one is tried on a page
// planted with exactly that fault (PLANTED). A check that misses its planted fault is said as not proved, and what it
// found on the real page is left out rather than shown as a pass.
//
//   FAULTS_EXPRESSION(root, { align })         → in the page: { faults, fonts } for what is under `root` (align: false
//                                                leaves out the alignment checks, as details: false does)
//   readFaults(send, sessionId, { root, widths, schemes }) → [{ kind, where, text?, ..., widths, schemes }]
//   readScroll(send, sessionId)                → [{ kind: 'scrolltrap' | 'scrollsqueezed' | 'endhidden', where, ... }]
//   prove(send)                                → { proved: Set<kind>, missed: [kind] }
//   renderFaults(send, sessionId, opts)        → { findings, proved, missed }   (the planted page first, then the page)
//
// Alignment is a near miss only. A sub-pixel is rounding (1.5px allowed). A block counts as off the layout grid only
// when its edge is within half a gutter of a column edge yet not on it: one far from every edge was placed there on
// purpose. Only a block as wide as a whole number of columns is laid on the grid. A page whose tokens name no grid
// (columns and a gutter) is never read against one. Cards are compared only
// in a row of one class and one width, part by part, and a panel only where it has a title (and a close button for
// the right edge), its content within 12px of the edge it misses.
//   faultLine(f) / faultLines(result)          → words
//
// Beside the faults, the details that make a screen feel unfinished and that only the drawn page gives away (DETAIL_KINDS,
// advisory): a corner inside a rounded box whose radius does not follow from the outer one less the gap between them; a
// hover style set outside a hover-capable media query, which a touch screen keeps after a tap; figures in a table column,
// a price or a counter set in digits that shift width as they change; a transition on every property; light and dark
// switched by two mechanisms at once (a prefers-color-scheme rule and a data-theme attribute); and a class that sets a
// margin on its own root, so its parent cannot own the gaps; and alignment (a block a few pixels off the layout grid,
// cards whose same part sits at different heights, a panel's content off its title's edge). Read on the drawn page, each from the page's own rules and
// computed styles, never from a list of tips. They are read on a team's pages (a prototype, a product's built pages), and
// left out where asked (`details: false`: the control center's own pages, whose look is the template's). A detail is
// advisory (`detail: true` on the finding; faultsOf / detailsOf): it is said, and never fails a page or a health.

import { slowDown } from './cdp.mjs';

export const DETAIL_KINDS = ['nestedcorner', 'stickyhover', 'shiftingfigures', 'transitionall', 'twothemes', 'rootmargin', 'offgrid', 'cardsuneven', 'panelinset'];
export const KINDS = ['clippedshadow', 'clippedring', 'cornerspill', 'textovertext', 'controlcover', 'fallbackfont', 'scrolltrap', 'scrollsqueezed', 'endhidden', 'pageerror', ...DETAIL_KINDS];

// The page's own facts, read in place. `root` is a selector; the whole document when it matches nothing.
export const FAULTS_EXPRESSION = (root = 'body', { align = true } = {}) => `(() => {
  const top = document.querySelector(${JSON.stringify(root)}) || document.body;
  const name = (e) => { for (let a = e; a && a !== document.documentElement; a = a.parentElement) { const c = [...a.classList].find((x) => !/^(dse-|v-|router-)/.test(x)); if (c) return '.' + c; if (a.id) return '#' + a.id; } return e.tagName.toLowerCase(); };
  const words = (e) => (e.getAttribute && (e.getAttribute('aria-label') || '') || e.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 40);
  const shown = (e) => { const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const px = (v) => parseFloat(v) || 0;
  // Text hidden for a screen reader only: clipped to nothing (clip-path: inset(50%), clip: rect(0 0 0 0)) or held in a
  // box of a pixel or less that hides what overflows it. A person never sees it, so it is drawn over nothing.
  const srOnly = (e) => { for (let a = e; a && a !== document.body; a = a.parentElement) { const cs = getComputedStyle(a); if (/inset\\(50%/.test(cs.clipPath) || /rect\\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\\)/.test(cs.clip)) return true; const r = a.getBoundingClientRect(); if ((r.width <= 1 || r.height <= 1) && /hidden|clip/.test(cs.overflow)) return true; } return false; };
  const all = [top, ...top.querySelectorAll('*')].filter((e) => !e.closest('svg') || e.tagName === 'svg');
  const faults = [];
  const clips = (a) => { const cs = getComputedStyle(a); return /hidden|clip|auto|scroll/.test(cs.overflowX + ' ' + cs.overflowY); };
  // How far a box-shadow or an outline paints past the element's own box, each side.
  const reach = (cs) => {
    const out = { top: 0, right: 0, bottom: 0, left: 0 };
    if (cs.boxShadow && cs.boxShadow !== 'none') for (const layer of cs.boxShadow.split(/,(?![^(]*\\))/)) {
      if (/\\binset\\b/.test(layer)) continue;
      const n = (layer.replace(/rgba?\\([^)]*\\)|#[0-9a-f]+|[a-z]+\\([^)]*\\)/gi, '').match(/-?[\\d.]+px/g) || []).map(px);
      const [x = 0, y = 0, blur = 0, spread = 0] = n;
      if (!blur && !spread && !x && !y) continue;
      // Nothing to see cut: a clear one, or a hard edge in the element's own colour (a stuck head covering a hairline).
      const ink = (/^\\s*([a-z-]+\\((?:[^()]|\\([^()]*\\))*\\))/i.exec(layer) || [])[1];
      if (ink && (/^rgba\\([^)]*,\\s*0\\)$/.test(ink) || (!blur && ink === cs.backgroundColor))) continue;
      out.left = Math.max(out.left, blur + spread - x); out.right = Math.max(out.right, blur + spread + x);
      out.top = Math.max(out.top, blur + spread - y); out.bottom = Math.max(out.bottom, blur + spread + y);
    }
    // A ring drawn mostly over the control itself is seen whole enough whatever clips the hairline past its edge.
    if (cs.outlineStyle !== 'none' && px(cs.outlineWidth) > 0 && -px(cs.outlineOffset) < px(cs.outlineWidth) / 2) { const o = px(cs.outlineWidth) + px(cs.outlineOffset); for (const k of Object.keys(out)) out[k] = Math.max(out[k], o); }
    return out;
  };
  // An element an endless animation carries (a marquee's row) is under it until it reaches the box it moves in.
  const endless = (a) => { const cs = getComputedStyle(a); return cs.animationName !== 'none' && /infinite/.test(cs.animationIterationCount); };
  // The first ancestor that cuts what paints past it, and the side it cuts on. Content an endless animation carries
  // across that box (a marquee) is cut at its edges by design, wherever the moment of reading finds it: never a fault.
  const cutBy = (e, r, rr, scrolls = false) => {
    let carried = endless(e);
    for (let a = e.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      if (!clips(a)) { carried = carried || endless(a); continue; }
      if (carried) return null;
      const ar = a.getBoundingClientRect(), cs = getComputedStyle(a);
      const box = { left: ar.left + px(cs.borderLeftWidth), right: ar.right - px(cs.borderRightWidth), top: ar.top + px(cs.borderTopWidth), bottom: ar.bottom - px(cs.borderBottomWidth) };
      // A box that clips and says how far past its edge it still paints (overflow-clip-margin) lets a ring that near be seen.
      const room = cs.overflowX === 'clip' && cs.overflowY === 'clip' ? parseFloat((/[\\d.]+px/.exec(cs.overflowClipMargin || '') || ['0'])[0]) : 0;
      if (room) { box.left -= room; box.right += room; box.top -= room; box.bottom += room; }
      const side = r.left - rr.left < box.left - 1 && r.left >= box.left - 1 ? 'left' : r.right + rr.right > box.right + 1 && r.right <= box.right + 1 ? 'right'
        : r.top - rr.top < box.top - 1 && r.top >= box.top - 1 ? 'top' : r.bottom + rr.bottom > box.bottom + 1 && r.bottom <= box.bottom + 1 ? 'bottom' : null;
      // A shadow in a box that scrolls with more to come that way is a scroll away: not cut. A ring is read where the keyboard leaves it.
      const more = { left: a.scrollLeft, right: a.scrollWidth - a.clientWidth - a.scrollLeft, top: a.scrollTop, bottom: a.scrollHeight - a.clientHeight - a.scrollTop }[side];
      // Nor at the stage's side that is the window's own, as on a phone, where a page would cut it there too.
      if (scrolls && side && a.classList.contains('pg-preview') && (side === 'right' ? box.right >= innerWidth - 1 : side === 'left' && box.left <= 1)) return null;
      // One that fills the Playground's stage from edge to edge (a viewer over the whole window) has the window's edge there.
      if (scrolls && side && a.classList.contains('pg-preview') && (side === 'left' || side === 'right' ? r.left <= box.left + 1 && r.right >= box.right - 1 : r.top <= box.top + 1 && r.bottom >= box.bottom - 1)) return null;
      if (side && scrolls && /auto|scroll/.test(side === 'left' || side === 'right' ? cs.overflowX : cs.overflowY) && more >= rr[side] - 1) return null;
      if (side) return { by: name(a), side };
      return null;
    }
    return null;
  };
  // Shadows as they are, then each control's focus ring as the keyboard shows it.
  for (const e of all) {
    if (!shown(e)) continue;
    const cs = getComputedStyle(e);
    if (!cs.boxShadow || cs.boxShadow === 'none') continue;
    const rr = reach({ boxShadow: cs.boxShadow, backgroundColor: cs.backgroundColor, outlineStyle: 'none' });
    if (!rr.top && !rr.right && !rr.bottom && !rr.left) continue;
    const c = cutBy(e, e.getBoundingClientRect(), rr, true);
    if (c) faults.push({ kind: 'clippedshadow', where: name(e), text: words(e), by: c.by, side: c.side });
  }
  const FOCUSABLE = 'a[href], button, input:not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"]), [role=button], [role=tab], [role=link]';
  const before = document.activeElement;
  // Read where the keyboard leaves it: a control in a row that scrolls is brought into view as focus brings it, by
  // its nearest edge and the row's scroll-padding (a tab flush with the row's edge stays there, its ring cut; one the
  // row keeps room beside is moved clear). Every box is put back as it was before the next is read.
  const scrolled = (e) => { const out = []; for (let a = e.parentElement; a; a = a.parentElement) if (a.scrollWidth > a.clientWidth || a.scrollHeight > a.clientHeight) out.push([a, a.scrollLeft, a.scrollTop]); return out; };
  for (const e of [...top.querySelectorAll(FOCUSABLE)].slice(0, 60)) {
    if (!shown(e) || e.disabled) continue;
    try { e.focus({ focusVisible: true, preventScroll: true }); } catch { continue; }
    if (document.activeElement !== e) continue;
    const was = scrolled(e), page = [window.scrollX, window.scrollY];
    try { e.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' }); } catch { /* read where it is */ }
    const rr = reach(getComputedStyle(e)), size = e.getBoundingClientRect();
    // One kept to a pixel, for a screen reader alone, has no ring to see.
    if (size.width > 2 && size.height > 2 && (rr.top || rr.right || rr.bottom || rr.left)) { const c = cutBy(e, e.getBoundingClientRect(), rr); if (c) faults.push({ kind: 'clippedring', where: name(e), text: words(e), by: c.by, side: c.side }); }
    for (const [a, l, t] of was) { a.scrollLeft = l; a.scrollTop = t; }
    window.scrollTo(page[0], page[1]);
    e.blur();
  }
  try { before && before.focus && before.focus({ preventScroll: true }); } catch {}
  // A rounded box that does not clip: anything painted inside it that fills one of its corners squarely spills past it.
  const paints = (e) => { const cs = getComputedStyle(e); return /^(IMG|VIDEO|CANVAS|PICTURE)$/.test(e.tagName) || (cs.backgroundColor && !/rgba\\([^)]*,\\s*0\\)|transparent/.test(cs.backgroundColor)) || (cs.backgroundImage && cs.backgroundImage !== 'none'); };
  for (const a of all) {
    if (!shown(a)) continue;
    const cs = getComputedStyle(a);
    if (/hidden|clip/.test(cs.overflowX + cs.overflowY)) continue;
    const corners = [['TopLeft', 'left', 'top'], ['TopRight', 'right', 'top'], ['BottomLeft', 'left', 'bottom'], ['BottomRight', 'right', 'bottom']];
    const ar = a.getBoundingClientRect();
    for (const [k, h, v] of corners) {
      const rad = px(cs['border' + k + 'Radius']);
      if (rad < 4) continue;
      for (const c of a.children) {
        if (!shown(c) || !paints(c)) continue;
        const cr = c.getBoundingClientRect(), ccs = getComputedStyle(c);
        if (Math.abs(cr[h] - ar[h]) > 1 + px(cs['border' + (h === 'left' ? 'Left' : 'Right') + 'Width']) || Math.abs(cr[v] - ar[v]) > 1 + px(cs['border' + (v === 'top' ? 'Top' : 'Bottom') + 'Width'])) continue;
        if (px(ccs['border' + k + 'Radius']) >= rad - 1) continue;
        if (cr.width < rad || cr.height < rad) continue;
        faults.push({ kind: 'cornerspill', where: name(c), in: name(a), corner: (v + ' ' + h), radius: Math.round(rad) });
        break;
      }
    }
  }
  // One text drawn over another: two runs of words from different elements whose drawn lines cross.
  // A run is drawn only inside the boxes that cut what overflows them (words cut short with an ellipsis, a cell that
  // hides the rest, a strip that scrolls): Chrome still lays the whole run out past them, so it is read only where it
  // is drawn. A box positioned out of the flow is cut only by the box it is placed in, and a fixed one by the window.
  const shownIn = new Map();
  const drawnBox = (el) => {
    if (shownIn.has(el)) return shownIn.get(el);
    const box = { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity };
    for (let a = el, skip = false, fixed = false; a && a !== document.documentElement; a = a.parentElement) {
      // What a fixed box is held by: the window, but for a box above it that is moved, filtered or contained (a dialog
      // drawn inside a preview), which cuts it as it cuts anything else.
      const cs = getComputedStyle(a), holds = cs.transform !== 'none' || cs.filter !== 'none' || cs.perspective !== 'none' || /layout|paint|strict|content/.test(cs.contain), placed = cs.position !== 'static' || holds;
      if (fixed && !holds) continue;
      if (!skip || placed) {
        const cx = /hidden|clip|auto|scroll/.test(cs.overflowX), cy = /hidden|clip|auto|scroll/.test(cs.overflowY);
        if (cx || cy) {
          const ar = a.getBoundingClientRect();
          if (cx) { box.left = Math.max(box.left, ar.left + px(cs.borderLeftWidth)); box.right = Math.min(box.right, ar.right - px(cs.borderRightWidth)); }
          if (cy) { box.top = Math.max(box.top, ar.top + px(cs.borderTopWidth)); box.bottom = Math.min(box.bottom, ar.bottom - px(cs.borderBottomWidth)); }
        }
      }
      if (placed) skip = false;
      fixed = cs.position === 'fixed';
      if (cs.position === 'absolute') skip = true;
    }
    shownIn.set(el, box);
    return box;
  };
  const runs = [];
  const tw = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = tw.nextNode()) && runs.length < 400) {
    if (!n.textContent.trim() || !n.parentElement || n.parentElement.closest('svg, script, style, [aria-hidden=true]') || !shown(n.parentElement) || srOnly(n.parentElement)) continue;
    const rg = document.createRange(); rg.selectNodeContents(n);
    // Each line by its em box, centred in the font's own box: a display font's ascent and descent reach far past its
    // letters, and an eyebrow set tight above a title sat in the title's box with no letter touching it.
    const fs = parseFloat(getComputedStyle(n.parentElement).fontSize) || 16;
    for (const b0 of rg.getClientRects()) {
      const cut = Math.max(0, (b0.height - fs) / 2), d = drawnBox(n.parentElement);
      const b = { left: Math.max(b0.left, d.left), right: Math.min(b0.right, d.right), top: Math.max(b0.top + cut, d.top), bottom: Math.min(b0.bottom - cut, d.bottom) };
      b.width = b.right - b.left; b.height = b.bottom - b.top;
      if (b.width > 2 && b.height > 2) runs.push({ el: n.parentElement, b, t: n.textContent.trim().replace(/\\s+/g, ' ').slice(0, 40) });
    }
  }
  // A tooltip that is open lies over the page for as long as it is, on a ground of its own that hides what is under it. One
  // with no ground, its words among the page's, is said.
  // An open dialog on its own ground is the same: it covers the page while it is open.
  const tipOf = (e) => e.closest('[role=tooltip], [role=dialog], [role=alertdialog], dialog[open]');
  const solid = (e) => { if (!e) return false; const c = getComputedStyle(e).backgroundColor, a = /(?:,|\\/)\\s*([\\d.]+%?)\\s*\\)$/.exec(c.startsWith('rgb(') ? '' : c); return c !== 'transparent' && (!a || parseFloat(a[1]) / (a[1].endsWith('%') ? 100 : 1) > 0.95); };
  const said = new Set();
  for (let i = 0; i < runs.length; i++) for (let j = i + 1; j < runs.length; j++) {
    const p = runs[i], q = runs[j];
    if (p.el === q.el || p.el.contains(q.el) || q.el.contains(p.el)) continue;
    // Two states of one page, drawn one under the other for its picture (loaded, loading): the bar each fixes to the top of
    // the screen lies over the other's only here.
    if (p.el.closest('[data-dse-case]') !== q.el.closest('[data-dse-case]')) continue;
    if (tipOf(p.el) !== tipOf(q.el) && (solid(tipOf(p.el)) || solid(tipOf(q.el)))) continue;
    const w = Math.min(p.b.right, q.b.right) - Math.max(p.b.left, q.b.left), h = Math.min(p.b.bottom, q.b.bottom) - Math.max(p.b.top, q.b.top);
    if (w <= 2 || h <= 2) continue;
    if (w * h < 0.25 * Math.min(p.b.width * p.b.height, q.b.width * q.b.height)) continue;
    // Two lines share a line's height when one is drawn over the other: a raised unit above its label (83 % over Match)
    // touches only the top of the label's box, a third of it, and no letter of one crosses the other.
    if (h < 0.5 * Math.min(p.b.height, q.b.height)) continue;
    const key = name(p.el) + '|' + name(q.el);
    if (said.has(key)) continue; said.add(key);
    faults.push({ kind: 'textovertext', where: name(p.el), text: p.t, with: name(q.el), withText: q.t });
  }
  // A control drawn over another, so one of them cannot be read or pressed. Two are left apart: a control that belongs
  // in the other (a clear button in a field), whose shared box is hardly larger than that field, and a layer meant to
  // lie over the page (a menu, a tooltip, a bar fixed in the window).
  const CONTROLS = 'button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=switch], [role=checkbox], [role=radio], [role=tab]';
  const controls = [...top.querySelectorAll(CONTROLS)].filter((e) => shown(e) && !srOnly(e) && +getComputedStyle(e).opacity > 0.05).slice(0, 200).map((el) => {
    const r = el.getBoundingClientRect(), d = drawnBox(el), b = { left: Math.max(r.left, d.left), right: Math.min(r.right, d.right), top: Math.max(r.top, d.top), bottom: Math.min(r.bottom, d.bottom) };
    return { el, b, w: b.right - b.left, h: b.bottom - b.top };
  }).filter((x) => x.w > 4 && x.h > 4);
  const layer = (e, upTo) => { for (let a = e; a && a !== upTo; a = a.parentElement) if (/^(fixed|sticky)$/.test(getComputedStyle(a).position) || a.matches('[role=tooltip],[role=menu],[role=listbox],[role=dialog],dialog,[popover]')) return true; return false; };
  // One in a row that scrolls under the other (chips under the button that moves them) is reached by scrolling: covered
  // only when no scroll that is left brings the whole of it clear. An arrow for the pointer alone, which the page keeps
  // from the keyboard and readers, is there while the row has more that way and leaves at its end: any scroll left will do.
  const slidesClear = (e, over, upTo) => {
    const r = e.getBoundingClientRect(), b = over.b, arrow = over.el.matches('[aria-hidden=true][tabindex="-1"]');
    for (let s = e.parentElement; s && s !== upTo; s = s.parentElement) {
      const cs = getComputedStyle(s), left = Math.abs(s.scrollLeft), x = s.scrollWidth - s.clientWidth, y = s.scrollHeight - s.clientHeight;
      if (/auto|scroll/.test(cs.overflowX) && x > 1 && (arrow || r.right - b.left <= x - left + 1 || b.right - r.left <= left + 1)) return true;
      if (/auto|scroll/.test(cs.overflowY) && y > 1 && (r.bottom - b.top <= y - s.scrollTop + 1 || b.bottom - r.top <= s.scrollTop + 1)) return true;
    }
    return false;
  };
  for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
    const p = controls[i], q = controls[j];
    if (p.el.contains(q.el) || q.el.contains(p.el)) continue;
    const w = Math.min(p.b.right, q.b.right) - Math.max(p.b.left, q.b.left), h = Math.min(p.b.bottom, q.b.bottom) - Math.max(p.b.top, q.b.top);
    if (w <= 4 || h <= 4 || w * h < 0.25 * Math.min(p.w * p.h, q.w * q.h)) continue;
    let both = p.el.parentElement; while (both && !both.contains(q.el)) both = both.parentElement;
    if (!both || layer(p.el, both) || layer(q.el, both)) continue;
    const big = p.w * p.h >= q.w * q.h ? p : q, r = both.getBoundingClientRect();
    if (r.width <= big.w + 48 && r.height <= big.h + 48) continue;
    if (slidesClear(p.el, q, both) || slidesClear(q.el, p, both)) continue;
    const key = 'control|' + name(p.el) + '|' + name(q.el);
    if (said.has(key)) continue; said.add(key);
    const label = (e) => (e.getAttribute('aria-label') || words(e) || (e.labels && e.labels[0] && e.labels[0].textContent.trim()) || '').slice(0, 40);
    faults.push({ kind: 'controlcover', where: name(p.el), text: label(p.el), with: name(q.el), withText: label(q.el) });
  }
  // Alignment, read where a slip shows: a block a few pixels off the layout grid the system's tokens name, the same
  // part of the cards in one row at different heights, and a panel whose content misses its title's edge or its close
  // button's. A sub-pixel is rounding (TOL). Only a near miss is a slip: a block off a grid edge by less than half a
  // gutter (12px for a panel), since one far from every edge was put there on purpose, and a page with no grid in its
  // tokens is never read against one, and only a block as wide as whole columns is held to it.
  const TOL = 1.5, ALIGN = ${align ? 'true' : 'false'};
  const near = (d, most) => d > TOL && d < most;
  const gridProps = new Set();
  const customProps = (rules) => { for (const r of rules) { if (r.style) for (const p of r.style) if (p.startsWith('--')) gridProps.add(p); if (r.cssRules) customProps(r.cssRules); } };
  for (const sheet of document.styleSheets) { try { customProps(sheet.cssRules); } catch { /* another origin's sheet */ } }
  const tokenOf = (re) => [...gridProps].find((p) => re.test(p));
  const lengthOf = (prop) => { const probe = document.createElement('div'); probe.style.cssText = 'position:absolute;visibility:hidden;height:0;width:var(' + prop + ')'; document.body.appendChild(probe); const w = probe.getBoundingClientRect().width; probe.remove(); return w; };
  const colsAt = tokenOf(/(grid|layout)[-_]?(columns?|cols)$/i), gutterAt = tokenOf(/(grid|layout)[-_]?(gutter|gap)$/i), marginAt = tokenOf(/(grid|layout)[-_]?(margin|offset)$/i);
  const cols = colsAt ? parseInt(getComputedStyle(document.documentElement).getPropertyValue(colsAt), 10) : 0;
  const gutter = gutterAt ? lengthOf(gutterAt) : 0;
  const sideBySide = (kids) => kids.length >= 2 && kids.every((k, i) => i === 0 || (Math.abs(k.r.top - kids[0].r.top) <= 2 && k.r.left >= kids[i - 1].r.right - 1));
  const rowsOf = (minSpan) => {
    const out = [];
    for (const p of all) {
      const kids = [...p.children].filter((k) => shown(k) && !srOnly(k)).map((k) => ({ el: k, r: k.getBoundingClientRect() })).sort((a, b) => a.r.left - b.r.left);
      if (sideBySide(kids) && kids.at(-1).r.right - kids[0].r.left >= minSpan) out.push(kids);
    }
    return out;
  };
  if (ALIGN && cols >= 2 && cols <= 24 && gutter > 0) {
    // The grid's frame: the widest box held to a max-width (a page container), else the page less its margins.
    const margin = marginAt ? lengthOf(marginAt) : 0;
    let L = margin, R = document.documentElement.clientWidth - margin;
    const boxed = all.filter((e) => shown(e) && getComputedStyle(e).maxWidth !== 'none').map((e) => ({ e, r: e.getBoundingClientRect(), cs: getComputedStyle(e) }))
      .filter((x) => Math.abs(x.r.width - parseFloat(x.cs.maxWidth)) <= 1).sort((a, b) => b.r.width - a.r.width)[0];
    if (boxed) { L = boxed.r.left + px(boxed.cs.paddingLeft); R = boxed.r.right - px(boxed.cs.paddingRight); }
    const col = (R - L - (cols - 1) * gutter) / cols;
    if (col > 0) {
      const lefts = [...Array(cols).keys()].map((i) => L + i * (col + gutter)), rights = lefts.map((x) => x + col);
      const off = (x, edges) => Math.min(...edges.map((g) => Math.abs(x - g)));
      let n = 0;
      for (const row of rowsOf((R - L) / 3)) for (const k of row) {
        // Only a block as wide as whole columns is laid on the grid: a card in a row with its own gap is not.
        const span = Math.round((k.r.width + gutter) / (col + gutter));
        if (n >= 8 || span < 1 || Math.abs(span * (col + gutter) - gutter - k.r.width) > TOL) continue;
        const dl = off(k.r.left, lefts), dr = off(k.r.right, rights);
        const side = near(dl, gutter / 2) ? 'left' : near(dr, gutter / 2) ? 'right' : null;
        if (side) { n++; faults.push({ kind: 'offgrid', where: name(k.el), text: words(k.el), side, off: Math.round((side === 'left' ? dl : dr) * 10) / 10, columns: cols, gutter: Math.round(gutter) }); }
      }
    }
  }
  // Cards in a row: siblings of one class, side by side and alike in width. Each part every card holds once (by its
  // class) sits at the same height in each, or the row looks unfinished.
  for (const row of ALIGN ? rowsOf(0) : []) {
    const cls = (e) => [...e.classList].find((x) => !/^(dse-|v-|router-)/.test(x));
    const k0 = cls(row[0].el);
    if (!k0 || !row.every((k) => cls(k.el) === k0 && k.r.height > 40 && Math.abs(k.r.width - row[0].r.width) <= row[0].r.width * 0.1)) continue;
    const partsOf = (card) => { const m = new Map(); for (const d of card.querySelectorAll('[class]')) { const c = cls(d); if (c && shown(d)) m.set(c, m.has(c) ? null : d); } return m; };
    const maps = row.map((k) => partsOf(k.el));
    const uneven = [];
    for (const [c, d0] of maps[0]) {
      if (!d0 || !maps.every((m) => m.get(c))) continue;
      const tops = maps.map((m) => m.get(c).getBoundingClientRect().top - 0);
      const rel = tops.map((t, i) => t - row[i].r.top);
      const spread = Math.max(...rel) - Math.min(...rel);
      if (spread > TOL) uneven.push({ part: '.' + c, off: Math.round(spread) });
    }
    if (uneven.length) faults.push({ kind: 'cardsuneven', where: '.' + k0, cards: row.length, parts: uneven.slice(0, 4) });
  }
  // A panel (a dialog, a drawer, a sheet) with a title and a close button: its content starts at its title's edge and
  // ends at its close button's.
  const PANEL = /(^|[-_])(panel|drawer|sheet|modal|dialog)($|[-_])/i;
  for (const p of all.filter((e) => ALIGN && shown(e) && (e.getAttribute('role') === 'dialog' || e.tagName === 'DIALOG' || [...e.classList].some((c) => PANEL.test(c) && !/(title|close|body|header|footer|content)/i.test(c))))) {
    const title = p.querySelector('h1,h2,h3,h4,h5,h6,[class*="title"]');
    const close = [...p.querySelectorAll('button,[role="button"]')].find((b) => /close|dismiss|fechar|cerrar/i.test((b.getAttribute('aria-label') || '') + ' ' + b.className) || /^[×✕✖]$/.test((b.textContent || '').trim()));
    if (!title || !shown(title)) continue;
    const tr = title.getBoundingClientRect(), cr = close && shown(close) ? close.getBoundingClientRect() : null, pr = p.getBoundingClientRect();
    const blocks = [...p.querySelectorAll('*')].filter((e) => shown(e) && e !== title && e !== close && !e.contains(title) && !title.contains(e) && !(close && (e.contains(close) || close.contains(e)))
      && e.parentElement && (e.parentElement === p || e.parentElement.contains(title) || e.parentElement.parentElement === p) && [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()));
    let worst = null;
    for (const b of blocks.slice(0, 40)) {
      const r = b.getBoundingClientRect();
      const dl = Math.abs(r.left - tr.left), dr = cr && r.width >= pr.width / 2 ? Math.abs(r.right - cr.right) : 0;
      const side = near(dl, 12) ? 'left' : near(dr, 12) ? 'right' : null;
      if (side) { const d = side === 'left' ? dl : dr; if (!worst || d > worst.off) worst = { block: b, side, off: Math.round(d * 10) / 10 }; }
    }
    if (worst) faults.push({ kind: 'panelinset', where: name(worst.block), text: words(worst.block), in: name(p), side: worst.side, off: worst.off, against: worst.side === 'left' ? name(title) : name(close) });
  }
  // The fonts the page names: one element for each first family that is not a generic one, marked for the browser to
  // say which font it really drew it with.
  const GENERIC = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-[a-z-]+|emoji|math|fangsong|-apple-system|blinkmacsystemfont|inherit|initial)$/i;
  const fonts = [];
  const first = (ff) => ff.split(',')[0].trim().replace(/^["']|["']$/g, '');
  // A family the browser itself gives an element (Linux Chrome gives a button Arial, and draws it as a look-alike) is
  // not one the page chose, so it is not the page's font failing to load. The browser's own family for each kind of
  // element comes from a blank frame with no styles of the page's.
  const blank = document.createElement('iframe');
  blank.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(blank);
  const own = new Map();
  const browsers = (e) => {
    const key = e.tagName + (e.tagName === 'INPUT' ? ':' + e.type : '');
    if (!own.has(key)) {
      let fam = '';
      try {
        const d = blank.contentDocument;
        const twin = d.createElement(e.tagName);
        if (e.tagName === 'INPUT') twin.type = e.type;
        d.body.appendChild(twin);
        fam = first(blank.contentWindow.getComputedStyle(twin).fontFamily).toLowerCase();
        twin.remove();
      } catch { /* a page that will not take a frame: every family is checked */ }
      own.set(key, fam);
    }
    return own.get(key);
  };
  document.querySelectorAll('[data-dse-font]').forEach((e) => e.removeAttribute('data-dse-font'));
  // A family the page's own @font-face maps onto fonts installed on the machine (local() sources only) is drawn in
  // one of those by design: the browser's name for it is the installed font's, and nothing failed to load.
  const localOnly = new Set(), fetched = new Set();
  const faces = (list) => { for (const r of list) { try {
    if (r instanceof CSSFontFaceRule && r.style.fontFamily) (/url\\(/i.test(r.style.src) ? fetched : localOnly).add(first(r.style.fontFamily).toLowerCase());
    else if (r.cssRules) faces(r.cssRules);
  } catch (e) { /* a rule that cannot be read */ } } };
  for (const sh of document.styleSheets) { try { faces(sh.cssRules); } catch (e) { /* another origin's sheet */ } }
  for (const e of all) {
    if (e.shadowRoot) continue;   // its words are drawn where its slot stands, in the font they have there
    if (fonts.length >= 12 || !shown(e) || ![...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) continue;
    const fam = first(getComputedStyle(e).fontFamily);
    if (!fam || GENERIC.test(fam) || fonts.some((f) => f.family.toLowerCase() === fam.toLowerCase())) continue;
    if (localOnly.has(fam.toLowerCase()) && !fetched.has(fam.toLowerCase())) continue;
    if (fam.toLowerCase() === browsers(e)) continue;
    e.setAttribute('data-dse-font', String(fonts.length));
    fonts.push({ family: fam, where: name(e), text: words(e) });
  }
  blank.remove();
  // ── The details a browser can measure ──────────────────────────────────────────────────────────────────────────────
  // Every style rule the page's own sheets hold, with the media conditions around it. A sheet another origin serves
  // cannot be read and is skipped.
  const rules = [];
  const walkRules = (list, media) => { for (const r of list) { try {
    if (r.selectorText && r.style) rules.push({ r, media });
    else if (r.cssRules) walkRules(r.cssRules, r.media ? [...media, r.media.mediaText] : media);
  } catch (e) { /* a rule that cannot be read */ } } };
  for (const sh of document.styleSheets) { try { walkRules(sh.cssRules, []); } catch (e) { /* another origin's sheet */ } }
  const one = (sel) => { try { return top.matches(sel) ? top : top.querySelector(sel); } catch (e) { return null; } };
  const CORNERS = [['TopLeft', 'left', 'top'], ['TopRight', 'right', 'top'], ['BottomLeft', 'left', 'bottom'], ['BottomRight', 'right', 'bottom']];
  // A corner inside a rounded box: its radius follows from the outer one less the gap between them (16px outside, 12px
  // in, 4px inside), or the two curves are not one curve. Read where the inner box sits in the corner, the same distance
  // from both edges, and close enough for the outer corner to reach it.
  const saidCorner = new Set();
  for (const a of all) {
    if (saidCorner.size >= 6 || !shown(a)) continue;
    const cs = getComputedStyle(a), ar = a.getBoundingClientRect();
    for (const [k, h, v] of CORNERS) {
      const outer = px(cs['border' + k + 'Radius']);
      if (outer < 4) continue;
      for (const c of a.children) {
        if (!shown(c)) continue;
        const ccs = getComputedStyle(c), inner = px(ccs['border' + k + 'Radius']);
        if (inner <= 0 && !paints(c)) continue;
        const cr = c.getBoundingClientRect();
        const gapH = h === 'left' ? cr.left - ar.left : ar.right - cr.right, gapV = v === 'top' ? cr.top - ar.top : ar.bottom - cr.bottom;
        if (gapH < 1 || gapV < 1 || Math.abs(gapH - gapV) > 1) continue;
        const gap = Math.round((gapH + gapV) / 2);
        if (gap >= outer - 1) continue;
        const want = Math.round(outer - gap);
        if (Math.abs(inner - want) <= 1 || cr.width < want * 2 || cr.height < want * 2) continue;
        const key = name(c) + '|' + name(a);
        if (saidCorner.has(key)) continue;
        saidCorner.add(key);
        faults.push({ kind: 'nestedcorner', where: name(c), in: name(a), corner: v + ' ' + h, outer: Math.round(outer), inner: Math.round(inner), gap, want });
      }
    }
  }
  // A hover look set outside a hover-capable media query: a touch screen has no hover, so a tap puts it on and leaves it
  // there until the next tap elsewhere. Only a rule that changes how the element looks, and only where it names something
  // drawn on the page.
  const hoverCapable = (media) => media.some((m) => /\\(\\s*(any-)?hover\\s*:\\s*hover\\s*\\)|\\(\\s*(any-)?pointer\\s*:\\s*fine\\s*\\)/i.test(m));
  const LOOK = ['background-color', 'background', 'color', 'border-color', 'box-shadow', 'opacity', 'transform', 'outline-color', 'text-decoration-color', 'filter', 'border'];
  const saidHover = new Set();
  for (const { r, media } of rules) {
    if (saidHover.size >= 6 || !/:hover/.test(r.selectorText) || hoverCapable(media)) continue;
    const property = LOOK.find((p) => r.style.getPropertyValue(p));
    if (!property) continue;
    const sel = r.selectorText.split(',').map((x) => x.trim()).find((x) => /:hover/.test(x));
    const el = one(sel.replace(/:hover/g, ''));
    if (!el || !shown(el) || saidHover.has(sel)) continue;
    saidHover.add(sel);
    faults.push({ kind: 'stickyhover', where: name(el), selector: sel, property });
  }
  // Figures that shift width as they change: a table column, a price or a counter set in digits of unequal width, so
  // 1,111 is narrower than 8,888 and the column dances as the numbers tick. Measured in the element's own font: the width
  // of 0000 against 1111 and 8888, tabular figures giving the same width for each.
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre';
  document.body.appendChild(probe);
  const shifts = new Map();
  const shiftOf = (cs) => {
    const key = [cs.font, cs.fontVariantNumeric, cs.fontFeatureSettings, cs.letterSpacing].join('|');
    if (shifts.has(key)) return shifts.get(key);
    probe.style.font = cs.font; probe.style.fontVariantNumeric = cs.fontVariantNumeric; probe.style.fontFeatureSettings = cs.fontFeatureSettings; probe.style.letterSpacing = cs.letterSpacing;
    const w = (t) => { probe.textContent = t; return probe.getBoundingClientRect().width; };
    const zero = w('0000'), d = Math.max(Math.abs(zero - w('1111')), Math.abs(zero - w('8888')));
    shifts.set(key, d);
    return d;
  };
  const FIGURE = /^[\\s\\d.,:;%€$£¥+\\-–−/]*\\d[\\s\\d.,:;%€$£¥+\\-–−/]*$/;
  const FIGURE_NAME = /price|amount|total|count|counter|badge|timer|clock|stat|figure|number|\\bnum\\b|qty|quantity|metric|kpi|value|score|percent|duration/i;
  const saidFigures = new Set();
  for (const e of all) {
    if (saidFigures.size >= 6 || !shown(e)) continue;
    const t = (e.textContent || '').trim();
    if (t.length < 2 || t.length > 24 || !FIGURE.test(t) || (t.match(/\\d/g) || []).length < 2) continue;
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const named = [e, e.parentElement, e.parentElement && e.parentElement.parentElement].some((x) => x && FIGURE_NAME.test(String(x.className)));
    if (!e.closest('td, th') && !named) continue;
    const cs = getComputedStyle(e);
    if (/tabular-nums/.test(cs.fontVariantNumeric) || /["']tnum["']/.test(cs.fontFeatureSettings)) continue;
    const by = shiftOf(cs);
    if (by < 0.5) continue;
    const key = name(e);
    if (saidFigures.has(key)) continue;
    saidFigures.add(key);
    faults.push({ kind: 'shiftingfigures', where: key, text: t, by: Math.round(by * 10) / 10 });
  }
  probe.remove();
  // A transition on every property: whatever changes moves, a colour scheme switch and a layout change included.
  const saidAll = new Set();
  for (const e of all) {
    if (saidAll.size >= 6 || !shown(e)) continue;
    const cs = getComputedStyle(e);
    if (!/(^|,\\s*)all(\\s*,|$)/.test(cs.transitionProperty) || !cs.transitionDuration.split(',').some((d) => px(d) > 0)) continue;
    const key = name(e);
    if (saidAll.has(key)) continue;
    saidAll.add(key);
    faults.push({ kind: 'transitionall', where: key, duration: cs.transitionDuration.split(',')[0].trim() });
  }
  // Light and dark switched two ways at once: a prefers-color-scheme rule that applies whatever the page's own switch
  // says, beside a switch on the root (data-theme, a dark class). When the two disagree, parts of the page draw in the
  // other mode. A scheme rule written only for a page with no switch set (:root:not([data-theme])) is the two working as
  // one, and is not this.
  const SWITCH = /\\[data-(theme|mode|color-scheme|colour-scheme|scheme|appearance)[^\\]]*\\]|(^|[\\s>+~,])(html|body|:root)?\\.(dark|light|dark-mode|light-mode|theme-[\\w-]+)(?![\\w-])/i;
  const schemeRules = rules.filter(({ r, media }) => media.some((m) => /prefers-color-scheme\\s*:\\s*(dark|light)/i.test(m)) && !/:not\\(\\s*(\\[data-|\\.(dark|light))/i.test(r.selectorText) && r.style.length);
  const switchRules = rules.filter(({ r }) => SWITCH.test(r.selectorText) && r.style.length);
  if (schemeRules.length && switchRules.length) {
    faults.push({ kind: 'twothemes', where: 'the page', media: schemeRules.length, by: switchRules[0].r.selectorText.match(SWITCH)[0].trim().replace(/^[\\s>+~,]+/, ''), switches: switchRules.length });
  }
  // A class that sets a margin on its own root: the gap around it is its own, so the parent that lays it out cannot own
  // the gaps between its children (a gap on the parent is the system's way). A rule of one bare class, setting a margin
  // that is neither 0 nor auto, with the class drawn on the page.
  const saidMargin = new Set();
  for (const { r } of rules) {
    if (saidMargin.size >= 6) continue;
    for (const sel of r.selectorText.split(',').map((x) => x.trim())) {
      if (!/^\\.[A-Za-z_][\\w-]*$/.test(sel) || /^\\.dse-/.test(sel) || saidMargin.has(sel)) continue;   // the box a page is drawn in is the engine's own
      const set = ['margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'margin-block-start', 'margin-block-end', 'margin-inline-start', 'margin-inline-end'].map((p) => r.style.getPropertyValue(p)).filter((v) => v && v !== 'auto' && px(v) !== 0);
      if (!set.length) continue;
      const el = one(sel);
      if (!el || !shown(el)) continue;
      saidMargin.add(sel);
      faults.push({ kind: 'rootmargin', where: sel, margin: r.style.getPropertyValue('margin') || set.join(' ') });
    }
  }
  return { faults, fonts };
})()`;

// Which font the browser really drew each marked element with, from Chrome's own answer. The family named and the font
// drawn are read a moment apart: a page still settling can give the element another font in between, so a mismatch
// counts only while the element still names the family it was read with.
//
// A font a page links from a font service is no fault of the page while this computer cannot reach that service (no
// connection, a machine gone to sleep): it is left unjudged and named in unreachedFonts, for the run to say once. The
// service is asked from here: any answer, a refusal with it, means it is reached and the fault stands.
export const unreachedFonts = new Map();   // font service host → Set of the families not judged
const ASKED = new Map();
const reached = (href) => { const at = ASKED.get(href); if (at && Date.now() - at.t < 60000) return at.said; const said = fetch(href, { signal: AbortSignal.timeout(8000) }).then(() => true, () => false); ASKED.set(href, { t: Date.now(), said }); return said; };
async function fontOutOfReach(send, sessionId, family) {
  const links = await value(send, sessionId, `[...document.querySelectorAll('link[rel~="stylesheet"][href]')].filter((l) => !l.sheet && /^https?:/.test(l.href)).map((l) => l.href)`).catch(() => null);
  for (const href of Array.isArray(links) ? links : []) {
    let said = href; try { said = decodeURIComponent(href); } catch { /* read as written */ }
    if (!squash(said.replace(/\+/g, ' ')).includes(squash(family)) || await reached(href)) continue;
    const host = new URL(href).host;
    unreachedFonts.set(host, (unreachedFonts.get(host) ?? new Set()).add(family));
    return true;
  }
  return false;
}
export async function drawnFonts(send, sessionId, fonts) {
  const out = [];
  if (!fonts.length) return out;
  await send('DOM.enable', {}, sessionId).catch(() => {});
  await send('CSS.enable', {}, sessionId).catch(() => {});
  const doc = await send('DOM.getDocument', { depth: 0 }, sessionId);
  for (let i = 0; i < fonts.length; i++) {
    // Asked in the page, which finds one inside a web component's shadow root too: the browser's own search stops at its edge.
    const at = (await send('Runtime.evaluate', { expression: `document.querySelector('[data-dse-font="${i}"]')` }, sessionId).catch(() => null))?.result?.objectId;
    const node = at ? await send('DOM.requestNode', { objectId: at }, sessionId).catch(() => null)
      : await send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: `[data-dse-font="${i}"]` }, sessionId).catch(() => null);
    if (!node?.nodeId) continue;
    const used = (await send('CSS.getPlatformFontsForNode', { nodeId: node.nodeId }, sessionId).catch(() => null))?.fonts ?? [];
    if (!used.length) continue;
    const want = squash(fonts[i].family);
    const drew = used.sort((a, b) => b.glyphCount - a.glyphCount)[0];
    if (!used.some((u) => squash(u.familyName).startsWith(want) || want.startsWith(squash(u.familyName)) || squash(u.postScriptName ?? '').startsWith(want))) {
      const now = await value(send, sessionId, `(() => { const e = document.querySelector('[data-dse-font="${i}"]'); return e && getComputedStyle(e).fontFamily.split(',')[0]; })()`);
      if (!now || squash(now) !== want || await fontOutOfReach(send, sessionId, fonts[i].family)) continue;
      out.push({ kind: 'fallbackfont', where: fonts[i].where, text: fonts[i].text, family: fonts[i].family, drewWith: drew.familyName });
    }
  }
  return out;
}
const squash = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

const frame = (send, sessionId) => send('Runtime.evaluate', { expression: 'new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))', awaitPromise: true }, sessionId).catch(() => null);
const value = async (send, sessionId, expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId).catch(() => null))?.result?.value;

// Each fault, read at each width in each colour scheme, and said once with where it was seen.
// `sized`: what to run in the page once it has heard of a new width, for a page that waits before it fits itself to
// one (a title fitted 150ms after the last resize): read at once, it is read as it stood at the width before.
// `also(width, scheme)`: what else to read of the page while it stands so, so that no other reading sizes it again.
export async function readFaults(send, sessionId, { root = 'body', widths = [{ name: 'Page', px: null }], schemes = ['light', 'dark'], align = true, sized = null, late = null, also = null } = {}) {
  const seen = new Map();
  // `late()`: whether the caller's step is out of time. Once it is, no further width or scheme is read, and the list
  // says it was cut.
  let cut = false;
  late ??= () => false;
  for (const scheme of schemes) {
    if (cut || late()) { cut = true; break; }
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] }, sessionId).catch(() => {});
    for (const w of widths) {
      if (late()) { cut = true; break; }
      if (w.px) {
        await send('Emulation.setDeviceMetricsOverride', { width: w.px, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
        // A menu that slides away as the screen narrows is read once it is away, never on its way.
        await frame(send, sessionId); await value(send, sessionId, `document.getAnimations().forEach((a) => { if (a.transitionProperty) a.finish(); })`);
      }
      // A frame first, so the page has had its resize event: what it put off then is done now, not after the read.
      if (w.px && sized) { await frame(send, sessionId); await value(send, sessionId, sized); }
      // Read from the page's top, as it opens: scrolled, a header that sticks sits over the rows that pass under it, as
      // it is meant to, and where an earlier step or another width left the scroll would decide what was found.
      await value(send, sessionId, 'window.scrollTo(0, 0)');
      await frame(send, sessionId);
      const r = await value(send, sessionId, FAULTS_EXPRESSION(root, { align }));
      if (!r) { await also?.(w, scheme); continue; }
      const found = [...(r.faults ?? []), ...(await drawnFonts(send, sessionId, r.fonts ?? []).catch(() => []))];
      for (const f of found) {
        const k = `${f.kind}|${f.where}|${f.with ?? f.in ?? f.family ?? ''}`;
        const had = seen.get(k) ?? { ...f, widths: [], schemes: [] };
        if (!had.widths.includes(w.name)) had.widths.push(w.name);
        if (!had.schemes.includes(scheme)) had.schemes.push(scheme);
        seen.set(k, had);
      }
      await also?.(w, scheme);
    }
  }
  if (widths.some((w) => w.px)) await send('Emulation.clearDeviceMetricsOverride', {}, sessionId).catch(() => {});
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: schemes[0] }] }, sessionId).catch(() => {});
  return Object.assign([...seen.values()], { cut });
}

// The scrollers on the page, marked, with what the page itself can scroll.
const SCROLLERS = `(() => {
  const name = (e) => { for (let a = e; a && a !== document.documentElement; a = a.parentElement) { const c = [...a.classList].find((x) => !/^(dse-|v-|router-)/.test(x)); if (c) return '.' + c; if (a.id) return '#' + a.id; } return e.tagName.toLowerCase(); };
  const page = document.scrollingElement || document.documentElement;
  // A menu standing beside the page, told to keep its own scroll: the page scrolls from everywhere else, so it traps nothing.
  const beside = (e, cs) => { if (cs.overscrollBehaviorY !== 'contain' || e.getBoundingClientRect().width > innerWidth / 2) return false; for (let a = e; a && a !== document.body; a = a.parentElement) if (/fixed|sticky/.test(getComputedStyle(a).position)) return true; return false; };
  const list = [];
  document.querySelectorAll('[data-dse-scroller]').forEach((e) => e.removeAttribute('data-dse-scroller'));
  for (const e of document.body.querySelectorAll('*')) {
    const cs = getComputedStyle(e);
    if (!/auto|scroll/.test(cs.overflowY) || e.scrollHeight <= e.clientHeight + 1) continue;
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || cs.visibility === 'hidden') continue;
    e.setAttribute('data-dse-scroller', String(list.length));
    list.push({ where: name(e), height: Math.round(e.clientHeight), content: Math.round(e.scrollHeight), line: parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2 || 20, beside: beside(e, cs) });
  }
  return { list, pageMore: page.scrollHeight - innerHeight };
})()`;

// Scroll for real: Chrome's own wheel over each scroller once it reached its end, and the page taken to its end.
export async function readScroll(send, sessionId) {
  const out = [];
  const s = await value(send, sessionId, SCROLLERS);
  if (!s) return out;
  const wheel = async (x, y, deltaY) => {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }, sessionId);
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY }, sessionId);
    await new Promise((r) => setTimeout(r, 120));
    await frame(send, sessionId);
  };
  for (let i = 0; i < s.list.length && i < 8; i++) {
    const sc = s.list[i];
    // Too small to use: less than two of its own lines shown, with more inside it.
    if (sc.height < Math.max(32, sc.line * 2)) out.push({ kind: 'scrollsqueezed', where: sc.where, height: sc.height, content: sc.content });
    if (s.pageMore <= 1 || sc.beside) continue;
    const at = await value(send, sessionId, `(() => { const e = document.querySelector('[data-dse-scroller="${i}"]'); window.scrollTo({ top: 0, behavior: 'instant' }); e.scrollIntoView({ block: 'nearest', behavior: 'instant' }); const r = e.getBoundingClientRect(); const x = Math.round(Math.min(innerWidth - 2, Math.max(1, r.left + r.width / 2))), y = Math.round(Math.min(innerHeight - 2, Math.max(1, r.top + r.height / 2))); const hit = document.elementFromPoint(x, y); return hit && (hit === e || e.contains(hit)) ? { x, y, page: scrollY } : null; })()`);
    if (!at) continue;
    // The wheel takes the scroller to its own end first, as a person's would. A wheel that moves the page has answered:
    // nothing keeps it. A menu still sliding off the screen when it was picked is gone from under the pointer by the
    // first turn, and all forty then went to the page behind it: six seconds of every page read (23 December 2026).
    let reached = false;
    for (let k = 0; k < 40; k++) {
      const s = await value(send, sessionId, `(() => { const e = document.querySelector('[data-dse-scroller="${i}"]'); return { end: !e || e.scrollTop + e.clientHeight >= e.scrollHeight - 1, page: scrollY }; })()`);
      reached = !!s && s.page !== at.page;
      if (!s || s.end || reached) break;
      await wheel(at.x, at.y, 400);
    }
    if (reached) continue;
    const before = await value(send, sessionId, 'scrollY');
    for (let k = 0; k < 3; k++) await wheel(at.x, at.y, 300);
    const after = await value(send, sessionId, 'scrollY');
    const room = await value(send, sessionId, '(document.scrollingElement || document.documentElement).scrollHeight - innerHeight - scrollY');
    if (after === before && room > 1) out.push({ kind: 'scrolltrap', where: sc.where, height: sc.height });
  }
  // The page's end: its last words or control, under a bar fixed to the bottom of the window.
  if (s.pageMore > 1) {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'End', code: 'End', windowsVirtualKeyCode: 35 }, sessionId).catch(() => {});
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'End', code: 'End', windowsVirtualKeyCode: 35 }, sessionId).catch(() => {});
    await new Promise((r) => setTimeout(r, 150));
    await value(send, sessionId, '(() => { const p = document.scrollingElement || document.documentElement; if (scrollY < p.scrollHeight - innerHeight - 1) window.scrollTo(0, p.scrollHeight); return true; })()');
    await frame(send, sessionId);
  }
  const end = await value(send, sessionId, `(() => {
    const name = (e) => { for (let a = e; a && a !== document.documentElement; a = a.parentElement) { const c = [...a.classList].find((x) => !/^(dse-|v-|router-)/.test(x)); if (c) return '.' + c; if (a.id) return '#' + a.id; } return e.tagName.toLowerCase(); };
    const bars = [...document.body.querySelectorAll('*')].filter((e) => { const cs = getComputedStyle(e); if (!/fixed|sticky/.test(cs.position)) return false; if (cs.position === 'sticky' && cs.bottom === 'auto') return false; const r = e.getBoundingClientRect(); return r.height > 0 && r.height < innerHeight * 0.4 && r.top < innerHeight && r.bottom >= innerHeight - 1 && r.width > innerWidth * 0.5; });
    // A bar is fixed to the bottom, or sticks to it (its bottom is set), and is on the screen. One that sticks to the
    // top only passes the window's bottom edge on its way up: a filter row not yet reached was named as a bar there,
    // on a page still growing under it (twice on main, 24 December 2026).
    if (!bars.length) return null;
    // Only the page's own flow ends it: not words in a panel fixed or stuck in place (a menu, a header), inside a scroller
    // of their own, or off the screen's sides (a menu drawn off-canvas until it opens).
    const own = (el) => { const r = el.getBoundingClientRect(); if (r.right <= 0 || r.left >= innerWidth) return true; for (let a = el; a && a !== document.body; a = a.parentElement) { const cs = getComputedStyle(a); if (/fixed|sticky/.test(cs.position) || (a !== el && /auto|scroll/.test(cs.overflowY) && a.scrollHeight > a.clientHeight + 1)) return true; } return false; };
    const bar = bars.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0], top = bar.getBoundingClientRect().top;
    let last = null, lastBottom = -1;
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = tw.nextNode())) { const el = n.parentElement; if (!n.textContent.trim() || !el || bars.some((b) => b.contains(el)) || el.closest('script, style') || own(el)) continue; const rg = document.createRange(); rg.selectNodeContents(n); const b = rg.getBoundingClientRect(); if (b.height && b.bottom > lastBottom) { lastBottom = b.bottom; last = { where: name(el), text: n.textContent.trim().replace(/\\s+/g, ' ').slice(0, 40) }; } }
    window.scrollTo(0, 0);
    return last && lastBottom > top + 1 ? { ...last, bar: name(bar), under: Math.round(lastBottom - top) } : null;
  })()`);
  if (end) out.push({ kind: 'endhidden', ...end });
  return out;
}

// A page planted with one of each fault. A check proves itself by finding its own.
export const PLANTED = `<!doctype html><html><head><meta charset="utf-8"><style>
:root{--planted-grid-columns:12;--planted-grid-gutter:24px}
body{margin:0;font:16px sans-serif}
@font-face{font-family:"Dse Planted Wide One";src:local("Arial"),local("Helvetica"),local("Helvetica Neue"),local("Liberation Sans"),local("DejaVu Sans"),local("Roboto"),local("Noto Sans"),local("Ubuntu"),local("Segoe UI");unicode-range:U+0031;size-adjust:160%}
body>.clip{overflow:hidden;width:200px;height:60px;margin:20px}
.lifted{box-shadow:0 0 0 0 transparent,0 6px 12px rgba(0,0,0,.4);width:200px;height:40px;margin:0}
body>.ringed{display:block;width:200px;height:56px;margin:2px 0}.ringed:focus-visible{outline:4px solid #06c;outline-offset:2px}
body>.rounded{border-radius:16px;width:200px;height:80px;background:#eee;margin:20px}
.square{background:#036;width:200px;height:40px}
body>.over{position:relative;height:40px;margin:20px}.over span{position:absolute;left:0;top:0;font-size:20px}
.missing{font-family:"Dse Planted Absent Face",serif}
.list{height:100vh;overflow:auto;overscroll-behavior:contain}.list div{height:2400px}
.thin{height:14px;overflow:auto;line-height:20px}.thin div{height:200px}
.tall{height:1600px}
.bar{position:fixed;left:0;right:0;bottom:0;height:80px;background:#fff}
.nest{border-radius:16px;padding:12px;background:#ddd;width:200px}.nest .inner{border-radius:12px;background:#999;height:40px}
.hov:hover{background:#036;color:#fff}
.moving{transition:all .3s}
@media (prefers-color-scheme:dark){.themed{background:#111}}
[data-theme="dark"] .themed{background:#000}
.tile{margin:0 0 16px;background:#ccc;height:20px}
.figures{font-family:"Dse Planted Wide One",sans-serif}
</style></head><body>
<div class="clip"><div class="lifted">Lifted</div></div>
<div class="clip" style="height:56px"><button class="ringed">Ringed</button></div>
<div class="rounded"><div class="square">Square</div></div>
<div class="over"><span class="first">First words</span><span class="second">Second words</span></div>
<p class="missing">Planted words</p>
<div class="row" style="position:relative;height:40px;width:500px"><button class="under" style="position:absolute;left:0;top:0;width:120px;height:32px">Under</button><button class="cover" style="position:absolute;left:60px;top:0;width:120px;height:32px">Cover</button></div>
<div class="frame" style="max-width:600px"><div class="grid-row" style="display:flex"><div class="grid-a" style="flex:none;width:80px">Two columns</div><div class="grid-b" style="flex:none;margin-left:27px;width:184px">Three pixels off</div></div></div>
<div class="cards" style="display:flex;gap:16px"><div class="card" style="width:150px"><p class="card-title">Short</p><button class="card-action">Go</button></div><div class="card" style="width:150px"><p class="card-title">A much longer title that runs over three lines</p><button class="card-action">Go</button></div></div>
<div role="dialog" class="sheet" style="position:relative;width:300px"><h2 class="sheet-title" style="margin:0 0 0 24px;font-size:18px">Title</h2><button class="sheet-close" aria-label="Close" style="position:absolute;right:24px;top:0">×</button><p class="sheet-body" style="margin:0 24px 0 28px">Body words</p></div>
<div class="thin"><div>Squeezed</div></div>
<div class="list"><div>Long list</div></div>
<div class="tall">Tall</div>
<p class="last">The last words</p>
<div class="nest"><div class="inner">Nested</div></div>
<button class="hov">Hover</button>
<div class="moving">Moving</div>
<div class="themed">Themed</div>
<div class="tile">Tile</div>
<table><tr><td class="figures">1,234.50</td></tr></table>
<div class="bar">Bar</div>
</body></html>`;

// Try each check on the planted page, in a window of its own. → { proved: Set, missed: [kind] }
export async function prove(send) {
  const proved = new Set();
  let targetId = null;
  try {
    ({ targetId } = await send('Target.createTarget', { url: 'about:blank', newWindow: true }));
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    await slowDown(send, sessionId);
    await send('Runtime.enable', {}, sessionId);
    await send('Page.enable', {}, sessionId);
    await send('Emulation.setDeviceMetricsOverride', { width: 800, height: 600, deviceScaleFactor: 1, mobile: false }, sessionId);
    const { frameTree } = await send('Page.getFrameTree', {}, sessionId);
    await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: PLANTED }, sessionId);
    await frame(send, sessionId);
    for (const f of await readFaults(send, sessionId, { widths: [{ name: 'Planted', px: null }], schemes: ['light'] })) proved.add(f.kind);
    for (const f of await readScroll(send, sessionId)) proved.add(f.kind);
  } catch { /* what did not run is what is missed */ }
  finally { if (targetId) await send('Target.closeTarget', { targetId }).catch(() => {}); }
  proved.add('pageerror');   // read from Chrome's own reports, not measured
  return { proved, missed: KINDS.filter((k) => !proved.has(k)) };
}

// The planted page first, then the page: what a check that missed its own fault found is left out.
// details: false leaves the details out (DETAIL_KINDS), findings and proof alike.
export async function renderFaults(send, sessionId, { root = 'body', widths, schemes, scroll = true, errors = [], proof = null, details = true, sized = null, late = null, also = null } = {}) {
  const { proved, missed } = proof ?? await prove(send);
  const read = await readFaults(send, sessionId, { root, widths, schemes, align: details, sized, late, also });
  // Cut by the caller's time: a page read at some widths only is not a page read, so nothing is said of it.
  if (read.cut) return { cut: true, findings: [], proved: [...proved], missed };
  const found = [...read];
  if (scroll) {
    // At the widest width asked for, never at whatever window the browser was left with: a short one squeezes what a screen shows whole.
    const px = Math.max(0, ...(widths ?? []).map((w) => w.px ?? 0));
    if (px) { await send('Emulation.setDeviceMetricsOverride', { width: px, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId); await frame(send, sessionId); if (sized) await value(send, sessionId, sized); await frame(send, sessionId); }
    found.push(...await readScroll(send, sessionId));
    if (px) await send('Emulation.clearDeviceMetricsOverride', {}, sessionId).catch(() => {});
  }
  for (const e of [...new Set(errors)].slice(0, 10)) found.push({ kind: 'pageerror', where: 'the page', text: String(e).slice(0, 160) });
  const keep = (k) => details || !DETAIL_KINDS.includes(k);
  const findings = found.filter((f) => proved.has(f.kind) && keep(f.kind)).map((f) => (DETAIL_KINDS.includes(f.kind) ? { ...f, detail: true } : f));
  return { findings, proved: [...proved].filter(keep), missed: missed.filter(keep) };
}

// The faults (what is broken) apart from the details (what is unfinished, advisory: they never fail a page).
export const faultsOf = (result) => (result?.findings ?? []).filter((f) => !f.detail);
export const detailsOf = (result) => (result?.findings ?? []).filter((f) => f.detail);

const seenAt = (f) => [f.widths?.length ? f.widths.join(', ') : null, f.schemes?.length && f.schemes.length < 2 ? `${f.schemes[0]} only` : null].filter(Boolean).join(', ');
export function faultLine(f) {
  if (f.says) return f.says;   // a finding that says itself (playground-tokens.mjs)
  const at = seenAt(f), tail = at ? ` (${at})` : '';
  switch (f.kind) {
    case 'clippedshadow': return `${f.where}${f.text ? ` "${f.text}"` : ''}: its shadow is cut on the ${f.side} by ${f.by}, which clips${tail}`;
    case 'clippedring': return `${f.where}${f.text ? ` "${f.text}"` : ''}: its focus ring is cut on the ${f.side} by ${f.by}, which clips, so the keyboard's place is hard to see${tail}`;
    case 'cornerspill': return `${f.where} fills the ${f.corner} corner of ${f.in} squarely, past its ${f.radius}px rounding: round it too, or clip ${f.in}${tail}`;
    case 'textovertext': return `"${f.text}" (${f.where}) is drawn over "${f.withText}" (${f.with})${tail}`;
    case 'controlcover': return `${f.where}${f.text ? ` "${f.text}"` : ''} and ${f.with}${f.withText ? ` "${f.withText}"` : ''} are drawn one over the other, so one of them cannot be read or pressed${tail}`;
    case 'offgrid': return `${f.where}${f.text ? ` "${f.text}"` : ''}: its ${f.side} edge is ${f.off}px off the layout grid (${f.columns} columns, ${f.gutter}px gutters), a near miss rather than a choice${tail}`;
    case 'cardsuneven': return `the ${f.cards} ${f.where} cards in a row hold ${f.parts.map((x) => `${x.part} ${x.off}px apart`).join(' · ')}: the same part sits at a different height in each${tail}`;
    case 'panelinset': return `${f.where}${f.text ? ` "${f.text}"` : ''} in ${f.in} misses the ${f.side === 'left' ? 'left edge of its title' : 'right edge of its close button'} (${f.against}) by ${f.off}px${tail}`;
    case 'fallbackfont': return `${f.where}${f.text ? ` "${f.text}"` : ''} names ${f.family}, but the browser drew it in ${f.drewWith}: the font did not load${tail}`;
    case 'scrolltrap': return `${f.where} keeps the wheel once it reaches its end, so the page below it cannot be scrolled to from there`;
    case 'scrollsqueezed': return `${f.where} is ${f.height}px tall with ${f.content}px inside it: too small to scroll through`;
    case 'endhidden': return `the page's end, "${f.text}" (${f.where}), stays ${f.under}px under ${f.bar}, fixed to the bottom, however far it is scrolled`;
    case 'pageerror': return `the page reported an error: ${f.text}`;
    case 'nestedcorner': return `${f.where} rounds its ${f.corner} corner ${f.inner}px inside ${f.in}, whose ${f.outer}px corner is ${f.gap}px away: a corner inside a corner follows the outer one less the gap, ${f.want}px here${tail}`;
    case 'stickyhover': return `${f.selector} sets ${f.property} outside a hover-capable media query, so a touch screen keeps the hover look after a tap: wrap it in @media (hover: hover)${tail}`;
    case 'shiftingfigures': return `${f.where} "${f.text}" is set in figures that shift width as they change (1111 and 0000 differ by ${f.by}px): set tabular figures (font-variant-numeric: tabular-nums)${tail}`;
    case 'transitionall': return `${f.where} transitions every property (all, ${f.duration}), so a colour scheme switch or a layout change moves too: name the properties that are meant to move${tail}`;
    case 'twothemes': return `the page switches light and dark two ways at once, ${f.media} prefers-color-scheme rule${f.media === 1 ? '' : 's'} beside ${f.switches} rule${f.switches === 1 ? '' : 's'} on ${f.by}: where they disagree, part of the page draws in the other mode (let the switch read the preference, and write the rules once)${tail}`;
    case 'rootmargin': return `${f.where} sets a margin on its own root (${f.margin}), so the parent that lays it out cannot own the gaps between its children: give the gap to the parent${tail}`;
    default: return `${f.kind}: ${f.where}`;
  }
}

export function faultLines(result) {
  if (!result) return [];
  const lines = faultsOf(result).map(faultLine);
  const details = detailsOf(result);
  if (details.length) lines.push(`${details.length === 1 ? 'one detail' : `${details.length} details`} that make${details.length === 1 ? 's' : ''} a screen feel unfinished (advisory):`, ...details.map((f) => `   ${faultLine(f)}`));
  if (result.missed?.length) lines.push(`not proved on this run, so left out: ${result.missed.join(', ')} (each missed its own planted fault)`);
  return lines;
}
