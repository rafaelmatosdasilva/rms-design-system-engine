// phone-page.mjs - the control center's own pages as a phone shows them, held on every system it is built for. A page
// built for a wide screen went wrong on a phone in ways no other check read: a row drawn past the screen's edge, the menu
// button over the title, a filter's list with its search over its first item, or rows whose telling column had gone.
//
//   PHONE                         the screen they are read on
//   PHONE_KINDS                   the kinds of fault
//   phoneExpression(page)         → an expression for that page's own window, already that size, giving [{ kind, where, ... }]
//   readPhone(send, w, page)      → the same, the window put to that size first
//   phoneLine(finding)            → the finding in words
//   notePhone(findings)           what the pages read were found with, counted (check-fires.mjs)
import { noteFired } from './check-fires.mjs';

export const PHONE = { width: 390, height: 780 };
export const PHONE_KINDS = ['pastedge', 'menuoff', 'listcovered', 'rowsalike', 'noarrow', 'allcut', 'cutrow', 'cardcut', 'offmargin', 'dotsgap', 'keyboardup'];
// The dots under cards that swipe: this far under the cards, and this far over what comes next, the same on every page.
export const DOTS = { under: 16, over: 24 };

export function phoneExpression(page) {
  return `(async () => {
    const page = ${JSON.stringify(page)}, root = document.getElementById(page), out = []; if (!root) return out;
    window.scrollTo(0, 0);
    // Read once it stands still: a table is fitted a frame after its width changes, and fitted again if that moved it. What
    // is past the edge for good is there still; a page that never rests is read after a second or so.
    const stands = () => { let n = 0; for (const e of root.querySelectorAll('*')) { const b = e.getBoundingClientRect(); n += b.left * 3 + b.right * 7 + b.bottom; } return n; };
    for (let i = 0, still = 0, was = NaN; i < 60 && still < 3; i++) { await new Promise((r) => requestAnimationFrame(r)); const now = stands(); still = now === was ? still + 1 : 0; was = now; }
    const W = document.documentElement.clientWidth, H = window.innerHeight, frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const shown = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility === 'visible';
    const words = (e) => (e.innerText ?? e.textContent).replace(/\\s+/g, ' ').trim();
    const name = (e) => words(e).slice(0, 40) || (e.getAttribute('aria-label') || '').slice(0, 40) || e.tagName.toLowerCase();
    const title = [...root.querySelectorAll('h2')].filter(shown)[0], where = title ? name(title) : page;
    // What the system draws itself (a preview, a stage) is its own, and is read by the checks of its components.
    const OWN = '.pg-preview, .pg-frame, .pg-stage, .cc-thumb, .cc-thumb-live, .cc-wi-view, iframe, .cc-hidden-text, [role="tooltip"], .tl-chart, .cc-ty-sample';
    // Past the screen's edge with no way to scroll to it: a box around it that scrolls or cuts keeps it in reach or whole.
    const held = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return true; return false; };
    const past = [];
    for (const e of root.querySelectorAll('*')) {
      if (past.some((p) => p.contains(e)) || e.closest(OWN) || !shown(e)) continue;
      const b = e.getBoundingClientRect();
      if (b.width < 1 || b.height < 1 || (b.right <= W + 1 && b.left >= -1) || held(e)) continue;
      past.push(e); out.push({ kind: 'pastedge', where, what: name(e), by: Math.round(Math.max(b.right - W, -b.left)) });
    }
    // A table cut by a box that does not scroll is past the edge too: its last columns, and the arrow, are out of reach.
    for (const t of root.querySelectorAll('table')) {
      if (!shown(t) || t.closest(OWN) || past.some((p) => p.contains(t))) continue;
      const b = t.getBoundingClientRect(); if (b.right <= W + 1) continue;
      let scrolls = false; for (let p = t.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) scrolls = true;
      if (!scrolls) { past.push(t); out.push({ kind: 'pastedge', where, what: name(t), by: Math.round(b.right - W) }); }
    }
    // The menu button level with the page's title and clear of it, at the top and once scrolled.
    const menu = document.getElementById('cc-menu');
    const level = (scrolled) => {
      if (!menu || !shown(menu) || !title || !shown(title)) return;
      const r = document.createRange(); r.selectNodeContents(title.querySelector('.cc-title-words') || title);
      const badge = [...root.querySelectorAll('.cc-section-badge')].filter(shown)[0], t = r.getBoundingClientRect(), m = menu.getBoundingClientRect();
      const top = badge ? Math.min(t.top, badge.getBoundingClientRect().top) : t.top;
      if (t.width < 1 || t.bottom < 0) return;
      const over = t.left < m.right - 1 && t.right > m.left + 1 && top < m.bottom - 1 && t.bottom > m.top + 1;
      const off = Math.round((m.top + m.bottom) / 2 - (top + t.bottom) / 2);
      if (over || (Math.abs(off) > (badge ? 12 : 4) && t.height < m.height)) out.push({ kind: 'menuoff', where, over, off, scrolled });
    };
    level(false);
    // Tables: what tells one row from the next, the arrow of a row that opens, and a column with most of its values cut short.
    for (const t of root.querySelectorAll('table')) {
      if (!shown(t) || t.closest(OWN)) continue;
      const rows = [...t.tBodies].flatMap((b) => [...b.rows]).filter((r) => shown(r) && r.cells.length > 1).slice(0, 60); if (!rows.length) continue;
      const seen = new Map(); let same = 0;
      for (const r of rows) {
        const now = words(r), all = [...r.cells].map((c) => c.textContent.replace(/\\s+/g, ' ').trim()).join('|'), hid = [...r.cells].some((c) => !shown(c) && c.textContent.trim());
        if (hid && seen.has(now) && seen.get(now) !== all) same++; else if (!seen.has(now)) seen.set(now, all);
      }
      if (same >= 3 && same >= rows.length / 4) out.push({ kind: 'rowsalike', where, count: same, of: rows.length });
      const bare = rows.filter((r) => r.matches('.cc-row-open, .cc-tk-table [data-token]') && ![...r.querySelectorAll('.cc-cell-acts svg')].some((s) => shown(s) && s.getBoundingClientRect().right <= W + 1)
        && ![...r.cells].some((c) => shown(c) && /url/.test(getComputedStyle(c, '::after').maskImage || getComputedStyle(c, '::after').webkitMaskImage || '')));
      if (bare.length) out.push({ kind: 'noarrow', where, what: name(bare[0]), count: bare.length });
      const cut = (c) => [c, ...c.querySelectorAll('*')].some((e) => { const s = getComputedStyle(e); return s.textOverflow === 'ellipsis' && s.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1; });
      if (rows.length >= 3) for (let k = 0; k < rows[0].cells.length; k++) {
        const cells = rows.map((r) => r.cells[k]).filter((c) => c && shown(c) && c.textContent.trim() && !c.matches('.cc-ty-sample'));   // a type sample says how a style looks, on one line: no value is lost where it ends
        if (cells.length >= 3 && cells.filter(cut).length >= cells.length / 2) out.push({ kind: 'allcut', where, column: t.tHead ? words(t.tHead.rows[0].cells[k] || t) || String(k + 1) : String(k + 1) });
      }
    }
    // A row wider than its box and cut there, no fade to say there is more: read as all there is.
    const faded = (e) => { for (let p = e; p && p !== root; p = p.parentElement) if ((getComputedStyle(p).maskImage || getComputedStyle(p).webkitMaskImage || 'none') !== 'none') return p; return null; };
    for (const e of root.querySelectorAll('*')) {
      if (e.closest(OWN) || e.closest('table, pre, textarea, input, .cc-dep-map') || e.children.length < 3 || !shown(e)) continue;
      const s = getComputedStyle(e); if (s.overflowX === 'visible' || e.scrollWidth <= e.clientWidth + 1) continue;
      const b = e.getBoundingClientRect(); if (b.height < 1 || b.height > 90 || b.left >= W || b.right <= 0) continue;
      const cut = [...e.children].filter(shown).some((c) => { const r = c.getBoundingClientRect(); return (r.left < b.right - 1 && r.right > b.right + 1) || (r.left < b.left - 1 && r.right > b.left + 1); });
      if (cut && !faded(e)) out.push({ kind: 'cutrow', where, what: name(e), says: 'bare' });
    }
    // The first filter starts on the page's margin, where the menu button does: its words or its sign, or the view switch's edge.
    const starts = (e) => { const w = document.createTreeWalker(e, NodeFilter.SHOW_ELEMENT); for (let n = e; n; n = w.nextNode()) { if (!shown(n) || n.closest('.cc-sep')) continue; const t = [...n.childNodes].find((x) => x.nodeType === 3 && x.data.trim()); if (t) { const r = document.createRange(); r.selectNodeContents(t); return r.getBoundingClientRect().left; } if (!n.children.length && n.getBoundingClientRect().width) return n.getBoundingClientRect().left; } return null; };
    if (menu && shown(menu)) for (const c of root.querySelectorAll('.cc-chips')) {
      if (!shown(c) || c.closest(OWN) || c.closest('.cc-search-flyout, [role="dialog"]') || c.scrollLeft || c.parentElement.scrollLeft) continue;
      const before = [...c.parentElement.children].filter((x) => shown(x) && x.getBoundingClientRect().width && c.compareDocumentPosition(x) & 2)[0];
      const x = before ? before.getBoundingClientRect().left : starts(c), by = x == null ? 0 : Math.round(x - menu.getBoundingClientRect().left);
      if (Math.abs(by) > 2) out.push({ kind: 'offmargin', where, what: name(before || c), by });
    }
    // The dots under the cards: near them, and one gap to the first thing drawn after them.
    for (const d of root.querySelectorAll('.cc-swipe-dots')) {
      if (!shown(d) || !d.previousElementSibling) continue;
      const b = d.getBoundingClientRect(), under = Math.round(b.top - Math.max(...[...d.previousElementSibling.children].filter(shown).map((c) => c.getBoundingClientRect().bottom)));
      let next = Infinity;
      for (const e of root.querySelectorAll('*')) {
        if (!(d.compareDocumentPosition(e) & 4) || d.contains(e) || !shown(e) || e.closest('.cc-hidden-text')) continue;
        let seen = true; for (let p = e; p && p !== root; p = p.parentElement) if (getComputedStyle(p).opacity === '0') { seen = false; break; } if (!seen) continue;
        const s = getComputedStyle(e), t = [...e.childNodes].find((x) => x.nodeType === 3 && x.data.trim()), at = e.getBoundingClientRect(); if (!at.width) continue;
        let top = Infinity; if (parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none') top = at.top; else if (t) { const r = document.createRange(); r.selectNodeContents(t); top = r.getBoundingClientRect().top; }
        if (top >= b.bottom - 1 && top < next) next = top;
      }
      const over = next === Infinity ? null : Math.round(next - b.bottom);
      if (Math.abs(under - ${DOTS.under}) > 2 || (over != null && Math.abs(over - ${DOTS.over}) > 3)) out.push({ kind: 'dotsgap', where, under, over });
    }
    // A component's picture cut by its own box, when a wider box would show all of it: its tile is to draw it smaller.
    // What an endless animation carries past the box (a placeholder's shimmer) is read where it rests.
    for (const k of root.querySelectorAll('.cc-cgrid-stage > .cc-thumb-live')) {
      if (!shown(k) || getComputedStyle(k).overflowX === 'visible' || k.scrollWidth <= k.clientWidth + 1) continue;
      const moved = k.getAnimations({ subtree: true }).filter((a) => a.effect && a.effect.getTiming().iterations === Infinity).map((a) => [a, a.effect]);
      for (const [a] of moved) a.effect = null;
      const was = k.style.width, by = k.scrollWidth - k.clientWidth; k.style.width = k.offsetWidth + by + 'px';
      const whole = k.scrollWidth <= k.clientWidth + 1; k.style.width = was;
      for (const [a, e] of moved) a.effect = e;
      const tile = k.closest('.cc-cgrid-item');
      if (by > 1 && whole) out.push({ kind: 'cardcut', where, what: name((tile && tile.querySelector('.cc-cgrid-name')) || tile || k), by });
    }
    // Each filter's list opened: the row it opens from as it was, its fade and arrows kept, its search over none of its items, and all of it over the screen's foot and what is fixed there.
    const note = document.querySelector('.cc-running'), hadNote = note && note.hidden;
    for (const b of [...root.querySelectorAll('.cc-chip--menu[aria-controls]')].filter(shown)) {
      const list = document.getElementById(b.getAttribute('aria-controls')); if (!list) continue;
      if (note) note.hidden = false;
      const row = faded(b.parentElement), arrows = () => [...root.querySelectorAll('[data-edge-more]')].filter(shown).length, had = arrows();
      b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));   // pressed, not opened by the keys
      b.click(); await frame(); await new Promise((r) => setTimeout(r, 60));
      if (note) for (const x of note.getAnimations()) x.finish();   // where the notice ends up, never on its way in
      if (shown(list) && !list.hidden) {
        if (row && (faded(b.parentElement) !== row || arrows() < had)) out.push({ kind: 'cutrow', where, what: name(b), says: 'open' });
        // Under a finger, a field that takes the focus by itself brings the keyboard up over the list just opened.
        if (matchMedia('(hover: none) and (pointer: coarse)').matches && document.activeElement.matches('input, textarea')) out.push({ kind: 'keyboardup', where, list: name(b) });
        // The page's width as it is now: where a scroll bar takes room (Linux, Windows), a page that grew shorter since has lost its bar.
        const l = list.getBoundingClientRect(), find = [...list.querySelectorAll('.cc-dd-find')].filter(shown)[0], first = [...list.querySelectorAll('[role="option"]')].filter(shown)[0];
        const foot = note && shown(note) ? note.getBoundingClientRect().top : H, label = name(b);
        if (find && first && find.getBoundingClientRect().bottom > first.getBoundingClientRect().top + 1) out.push({ kind: 'listcovered', where, list: label, says: 'search' });
        if (l.bottom > foot + 1) out.push({ kind: 'listcovered', where, list: label, says: 'foot' });
        if (l.right > document.documentElement.clientWidth + 1 || l.left < -1) out.push({ kind: 'listcovered', where, list: label, says: 'edge' });
        // What is seen at its middle, near its top and near its foot is the list: neither cut by its row nor under the page.
        const over = [l.top + 10, l.bottom - 10].filter((y) => y > 0 && y < Math.min(H, foot)).map((y) => document.elementFromPoint(Math.min(W - 2, Math.max(1, l.left + l.width / 2)), y));
        if (l.height > 20 && over.some((x) => !x || !list.contains(x))) out.push({ kind: 'listcovered', where, list: label, says: 'under' });
      }
      if (b.getAttribute('aria-expanded') === 'true') b.click();
      await frame();
    }
    if (note) note.hidden = hadNote;
    const y = window.scrollY; window.scrollTo(0, 500); await frame(); if (window.scrollY > 60) level(true); window.scrollTo(0, y); await frame();
    return out;
  })()`;
}

export async function readPhone(send, w, page) {
  await send('Emulation.setDeviceMetricsOverride', { ...PHONE, deviceScaleFactor: 1, mobile: false }, w.sessionId);
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, w.sessionId);   // a finger, no pointer to hover with
  await w.evalv('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60))))');   // its tables fitted to the width
  const found = (await w.evalv(phoneExpression(page))) ?? [];
  await send('Emulation.setTouchEmulationEnabled', { enabled: false }, w.sessionId);
  return found.map((f) => ({ ...f, says: phoneLine(f) }));
}

export function phoneLine(f) {
  const on = `on a phone, ${f.where}`;
  if (f.kind === 'pastedge') return `${on} draws "${f.what}" ${f.by}px past the screen's edge`;
  if (f.kind === 'menuoff') return f.over ? `${on} has its menu button over its title${f.scrolled ? ' once scrolled' : ''}` : `${on} has its menu button ${Math.abs(f.off)}px ${f.off > 0 ? 'lower' : 'higher'} than its title${f.scrolled ? ' once scrolled' : ''}`;
  if (f.kind === 'listcovered') return f.says === 'search' ? `${on} opens "${f.list}" with its search over its first item` : f.says === 'foot' ? `${on} opens "${f.list}" running under the foot of the screen` : f.says === 'under' ? `${on} opens "${f.list}" cut by its row or under the page` : `${on} opens "${f.list}" past the screen's edge`;
  if (f.kind === 'rowsalike') return `${on} has ${f.count} of ${f.of} rows that read as another row does, what tells them apart left out`;
  if (f.kind === 'noarrow') return `${on} has ${f.count} rows that open with no arrow to say so ("${f.what}")`;
  if (f.kind === 'cutrow') return f.says === 'open' ? `${on} loses the fade of its filters while "${f.what}" is open` : `${on} cuts the row "${f.what}" with nothing to say there is more`;
  if (f.kind === 'cardcut') return `${on} cuts the picture of "${f.what}" ${f.by}px short`;
  if (f.kind === 'keyboardup') return `${on} brings the keyboard up over "${f.list}" as it opens`;
  if (f.kind === 'offmargin') return `${on} starts its filters ("${f.what}") ${Math.abs(f.by)}px ${f.by > 0 ? 'inside' : 'outside'} the page's margin`;
  if (f.kind === 'dotsgap') return `${on} has the dots of its cards ${f.under}px under them and ${f.over ?? 'nothing'}px over what comes next, not ${DOTS.under} and ${DOTS.over}`;
  return `${on} cuts most values of its ${f.column} column short`;
}

export const notePhone = (found) => noteFired('phone-page.mjs', found, { kinds: PHONE_KINDS });
