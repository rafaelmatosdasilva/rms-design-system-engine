// Every picture the Components page draws, held to what a person looking at it expects, by measuring what it paints: something
// to see, nothing cut, room all round it, in the middle of its tile, the words or the picture its other cases have, every
// image there, and no words under another part of it.
// Read with a ruler of its own, never the one the page places it with (cgridFitNow), so a fault in that one shows here.
//
//   GRID_KINDS                 the kinds of fault
//   ROOM, MIDDLE               the least room round a picture, and how far from the middle it may sit, in px
//   readGrid(send, sessionId)  → { findings: [{ kind, where, ... }], read, alone } with the grid view of #components open,
//                                or null when the page has none. alone: those that show nothing on their own, and say so
//   gridLine(finding)          → the finding in words
//   noteGrid(findings)         what the grid read was found with, counted (check-fires.mjs)
import { noteFired } from './check-fires.mjs';

export const GRID_KINDS = ['pictureempty', 'picturecut', 'picturetight', 'pictureoff', 'picturebare', 'picturelost', 'picturecovered'];
export const ROOM = 16, MIDDLE = 8;

const SETTLED = `(() => { const s = [...document.querySelectorAll('#components .cc-cgrid-stage')]; return s.length > 0 && s.every((x) => x.querySelector('.cc-thumb-none') || (!x.__cgridLook && x.__cgridSize && x.__cgridK && x.__cgridK.parentNode === x)) && !s.some((x) => x.getAnimations({ subtree: true }).some((a) => a.playState === 'running' && isFinite(a.effect.getComputedTiming().endTime))); })()`;

// Page code: what an element paints of its own, and the box of all a drawing paints (each: called with every box of it).
export const PAINTED = `const none = (c) => !c || c === 'transparent' || /^rgba\\(.*,\\s*0(\\.0+)?\\)$|\\/\\s*0(\\.0+)?%?\\)$/.test(c);
  const paints = (e, s) => {
    if (/^(svg|img|input|textarea|select|canvas|video|progress|meter|iframe)$/i.test(e.tagName)) return true;
    if (!e.shadowRoot && s.display !== 'contents' && [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) return true;
    if (!none(s.backgroundColor) || s.backgroundImage !== 'none' || s.boxShadow !== 'none') return true;
    if (['Top', 'Right', 'Bottom', 'Left'].some((x) => parseFloat(s['border' + x + 'Width']) > 0 && !none(s['border' + x + 'Color']))) return true;
    return ['::before', '::after'].some((x) => { const p = getComputedStyle(e, x); return p.content !== 'none' && p.content !== 'normal' && p.display !== 'none' && (!none(p.backgroundColor) || /[^"'\\s]/.test(p.content)); });
  };
  const box = (k, each) => {
    let o = null;
    const go = (e, c) => {
      const s = getComputedStyle(e); if (s.display === 'none' || +s.opacity === 0) return;
      const b = e.getBoundingClientRect(), x = { l: Math.max(b.left, c.l), t: Math.max(b.top, c.t), r: Math.min(b.right, c.r), b: Math.min(b.bottom, c.b) };
      if (/inset\\(50%|rect\\(0/.test(s.clipPath) || /rect\\([01]px/.test(s.clip) || /rect\\(0/.test(s.clip)) return;
      if (s.visibility !== 'hidden' && x.r - x.l >= 1 && x.b - x.t >= 1 && paints(e, s)) { if (each) each(x); o = o ? { l: Math.min(o.l, x.l), t: Math.min(o.t, x.t), r: Math.max(o.r, x.r), b: Math.max(o.b, x.b) } : x; }
      if (/^svg$/i.test(e.tagName)) return;
      const n = e !== k && (s.overflowX !== 'visible' || s.overflowY !== 'visible') && s.display !== 'contents' ? x : c;
      // What is put in a component is read where its slot stands, cut by the parts round the slot; words with no box of their
      // own (straight in a slot, or in an element written display: contents) by where the letters are.
      const put = e.localName === 'slot' ? e.assignedNodes() : [], held = put.length ? put : [...(e.shadowRoot || e).childNodes];
      for (const q of held) {
        if (q.nodeType === 1) go(q, n);
        else if (q.nodeType === 3 && q.nodeValue.trim() && s.display === 'contents' && !e.shadowRoot && s.visibility !== 'hidden') {
          const g = document.createRange(); g.selectNodeContents(q); const w = g.getBoundingClientRect(), y = { l: Math.max(w.left, n.l), t: Math.max(w.top, n.t), r: Math.min(w.right, n.r), b: Math.min(w.bottom, n.b) };
          if (y.r - y.l >= 1 && y.b - y.t >= 1) { if (each) each(y); o = o ? { l: Math.min(o.l, y.l), t: Math.min(o.t, y.t), r: Math.max(o.r, y.r), b: Math.max(o.b, y.b) } : y; }
        }
      }
    };
    go(k, { l: -1e9, t: -1e9, r: 1e9, b: 1e9 });
    return o;
  };`;

const READ = `(() => {
  ${PAINTED}
  // What a drawing shows as its own: words but a tooltip's or a screen reader's, and a picture or a field.
  const shows = (m) => {
    const t = document.createElement('template'); t.innerHTML = m || '';
    const roots = [t.content]; for (let i = 0; i < roots.length; i++) roots[i].querySelectorAll('template').forEach((x) => roots.push(x.content));
    const seen = (e) => !e.closest('[aria-hidden="true"]:not(svg), [role="tooltip"], [class*="visually-hidden"], [class*="sr-only"], [hidden]');
    return { words: roots.some((r) => [...r.querySelectorAll('*')].some((e) => !/^(STYLE|SCRIPT|TEMPLATE)$/.test(e.tagName) && [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim()) && seen(e))), picture: roots.some((r) => [...r.querySelectorAll('svg, img, input, textarea, select, canvas, video')].some((e) => !e.parentElement || seen(e.parentElement))) };
  };
  const data = self.CC_DATA || (self.CC_DATA_JSON ? JSON.parse(self.CC_DATA_JSON) : document.getElementById('cc-data') ? JSON.parse(document.getElementById('cc-data').textContent) : {});
  const by = new Map((data.components || []).map((c) => [c.name, c]));
  const out = [], alone = []; let read = 0;
  for (const t of document.querySelectorAll('#components .cc-cgrid-item')) {
    const name = t.querySelector('.cc-cgrid-name'), at = t.querySelector('.cc-cgrid-stage'); if (!name || !at || !at.clientWidth) continue;
    const where = name.textContent.trim(), k = at.querySelector('.cc-thumb-live'), a = at.getBoundingClientRect(); if (!k && !at.firstChild && document.querySelector('#components[data-thumbs-due]')) continue; read++;
    if (at.querySelector('.cc-thumb-none')) { alone.push(where); continue; }
    const b = k && box(k);
    if (!b) { out.push({ kind: 'pictureempty', where }); continue; }
    const m = { left: b.l - a.left, top: b.t - a.top, right: a.right - b.r, bottom: a.bottom - b.b }, side = Object.keys(m).sort((x, y) => m[x] - m[y])[0], px = Math.round(m[side]);
    if (px < 0) out.push({ kind: 'picturecut', where, side, by: -px });
    else if (px < ${ROOM}) out.push({ kind: 'picturetight', where, side, room: px });
    else if (Math.abs(m.left - m.right) > 2 * ${MIDDLE} || Math.abs(m.top - m.bottom) > 2 * ${MIDDLE}) out.push({ kind: 'pictureoff', where, across: Math.round((m.left - m.right) / 2), down: Math.round((m.top - m.bottom) / 2) });
    // A picture in it, in an element of its own too (an icon's own shadow root).
    const pictured = (e) => !!e.querySelector('svg, img, slot, canvas') || [...e.querySelectorAll('*')].some((x) => x.shadowRoot && pictured(x.shadowRoot));
    // A button with nothing in it: no words, no picture, and no colour of its own, or one that nothing says the use of (a
    // colour to pick has its name, and a switch its knob).
    const unsaid = (e) => !e.childElementCount && !e.title && !['aria-label', 'aria-labelledby'].some((x) => e.getAttribute(x)) && /^(|button)$/.test(e.getAttribute('role') || '');
    const all = []; (function go(r) { for (const e of r.querySelectorAll('*')) { if (e.matches('button, [role=button]')) all.push(e); if (e.shadowRoot) go(e.shadowRoot); } })(at);
    const blank = all.filter((e) => { const s = getComputedStyle(e); return e.offsetWidth && s.visibility !== 'hidden' && !e.shadowRoot && !e.textContent.trim() && !pictured(e) && (none(s.backgroundColor) && s.backgroundImage === 'none' || unsaid(e)) && !['::before', '::after'].some((x) => !/^(none|normal)$/.test(getComputedStyle(e, x).content)); });
    if (blank.length) out.push({ kind: 'picturebare', where, lacks: 'button', cases: blank.length });
    // An image that never came (no address, or one that answers with nothing): the browser draws its broken mark there.
    const each = []; (function go(r) { for (const e of r.querySelectorAll('*')) { each.push(e); if (e.shadowRoot) go(e.shadowRoot); } })(k);
    const lost = each.filter((e) => e.localName === 'img' && e.complete && !e.naturalWidth && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
    if (lost.length) out.push({ kind: 'picturelost', where, cases: lost.length });
    // Words with another part of the same component standing on them: a letter whose place is held by a part painted over
    // it, that neither holds the words nor is held by them. What opens over the rest on purpose (a menu, a tip) is no fault.
    const up = (e) => e.assignedSlot || e.parentNode || null, host = (n) => (n instanceof ShadowRoot ? n.host : n), holds = (a, b) => { for (let x = b; x; x = host(up(x))) if (x === a) return true; return false; };
    const over = (e) => { for (let x = e; x && x !== k; x = host(up(x))) { if (x.nodeType !== 1) continue; if (x.matches('dialog, [popover], [role=menu], [role=listbox], [role=tooltip], [role=dialog]') || /^(fixed|sticky)$/.test(getComputedStyle(x).position)) return true; } return false; };
    const solid = each.filter((e) => { const s = getComputedStyle(e); return s.position !== 'static' && s.visibility !== 'hidden' && +s.opacity > 0.9 && !none(s.backgroundColor) && !/rgba\\(.*,\\s*0?\\.\\d+\\)$/.test(s.backgroundColor) && e.getClientRects().length && !over(e); });
    // Whether a part shows at a place: nothing round it is see-through, cut to nothing, or scrolled or cut away from there.
    const shut = (c) => { const m = /^polygon\\((.*)\\)$/.exec(c), ps = m && m[1].replace(/^\\w+,\\s*/, '').split(',').map((x) => x.trim().split(/\\s+/)); return /inset\\(50%|inset\\(100%/.test(c) || !!ps && [0, 1].some((i) => ps.every((x) => parseFloat(x[i]) === parseFloat(ps[0][i]))); };
    const showsAt = (e, x, y) => { for (let n = e; n && n !== k; n = host(up(n))) { if (n.nodeType !== 1) continue; const s = getComputedStyle(n); if (+s.opacity === 0 || shut(s.clipPath)) return false; if (n !== e && s.display !== 'contents' && (s.overflowX !== 'visible' || s.overflowY !== 'visible')) { const q = n.getBoundingClientRect(); if (x < q.left || x > q.right || y < q.top || y > q.bottom) return false; } } return true; };
    let under = '';
    if (solid.length) for (const e of each) {
      if (under || /^(style|script|template)$/i.test(e.localName) || e.offsetWidth <= 1 || over(e)) continue;
      const s = getComputedStyle(e); if (s.visibility === 'hidden' || +s.opacity === 0) continue;
      for (const n of e.childNodes) {
        const w = n.nodeType === 3 && n.nodeValue.trim(); if (!w || under) continue;
        const from = n.nodeValue.indexOf(w), g = document.createRange();
        for (const i of [from, from + (w.length >> 1), from + w.length - 1]) {
          g.setStart(n, i); g.setEnd(n, i + 1); const b = g.getBoundingClientRect(); if (b.width < 1) continue;
          const x = b.left + b.width / 2, y = b.top + b.height / 2;
          if (!showsAt(e, x, y)) continue;
          const on = solid.find((p) => { const q = p.getBoundingClientRect(); return x > q.left && x < q.right && y > q.top && y < q.bottom && showsAt(p, x, y) && !holds(p, e) && !holds(e, p) && (parseInt(getComputedStyle(p).zIndex) || 0) >= (parseInt(getComputedStyle(e).zIndex) || 0); });
          if (on) { under = w.slice(0, 40); break; }
        }
      }
    }
    if (under) out.push({ kind: 'picturecovered', where, words: under });
    // Drawn as it opens without the words or the picture most of its own cases have.
    const c = by.get(where), rest = c && c.renders ? c.renders.slice(1).map((r) => shows(r.markup)) : [];
    if (rest.length > 1) { const own = shows(c.renders[0].markup); for (const x of ['words', 'picture']) { const n = rest.filter((r) => r[x]).length; if (!own[x] && n >= rest.length * 3 / 4) out.push({ kind: 'picturebare', where, lacks: x, cases: n, of: rest.length }); } }
  }
  return { findings: out, read, alone };
})()`;

export async function readGrid(send, sessionId, { waitForTrue }) {
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId))?.result?.value;
  if (!(await ev(`(() => { const b = document.querySelector('#components [data-v=grid]'); if (!b) return false; b.click(); return true; })()`))) return null;
  await waitForTrue(send, sessionId, SETTLED, { attempts: 2400, intervalMs: 50, tolerateErrors: true });
  await ev('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
  const first = (await ev(READ)) ?? null;
  if (!first?.findings.length) return first;
  // Hundreds drawn at once can still be arriving: what is wrong with a picture is said when a second look finds it too.
  await ev('new Promise((r) => setTimeout(r, 1500))');
  await waitForTrue(send, sessionId, SETTLED, { attempts: 2400, intervalMs: 50, tolerateErrors: true });
  const now = await ev(READ); if (!now) return first;
  const key = (f) => `${f.kind} ${f.where} ${f.lacks ?? ''}`, had = new Set(first.findings.map(key));
  return { ...now, findings: now.findings.filter((f) => had.has(key(f))) };
}

export function gridLine(f) {
  if (f.kind === 'pictureempty') return `${f.where}'s picture shows nothing`;
  if (f.kind === 'picturecut') return `${f.where}'s picture is cut by ${f.by}px at its ${f.side}`;
  if (f.kind === 'picturetight') return `${f.where}'s picture has ${f.room}px of room at its ${f.side}, and ${ROOM}px is the least`;
  if (f.kind === 'pictureoff') return `${f.where}'s picture sits off the middle of its tile, by ${[f.across && `${Math.abs(f.across)}px to the ${f.across > 0 ? 'right' : 'left'}`, f.down && `${Math.abs(f.down)}px ${f.down > 0 ? 'down' : 'up'}`].filter(Boolean).join(' and ')}`;
  if (f.kind === 'picturelost') return `${f.where} is drawn with ${f.cases === 1 ? 'an image' : `${f.cases} images`} that never came`;
  if (f.kind === 'picturecovered') return `${f.where} is drawn with a part standing on its words "${f.words}"`;
  if (f.lacks === 'button') return `${f.where} is drawn with ${f.cases === 1 ? 'a button' : `${f.cases} buttons`} holding nothing: no words and no icon`;
  return `${f.where} opens with no ${f.lacks === 'words' ? 'words' : 'picture'} of its own, and ${f.cases} of its ${f.of} other cases have ${f.lacks === 'words' ? 'some' : 'one'}`;
}

export const noteGrid = (found) => noteFired('grid-pictures.mjs', found, { kinds: GRID_KINDS });
