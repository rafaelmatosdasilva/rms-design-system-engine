// page-render.mjs - a prototype page in the project's own code, drawn and tried as a person would meet it: at a phone's,
// a tablet's and a desktop's width (Figma's breakpoints when it has them), with its words as written and 40% longer (as
// a translation makes them). What runs past the screen's edge, is cut, spills out of its box, wraps inside a control,
// or is smaller than 24px to tap on a phone is said, with the words it is about. Then what only the drawn page shows,
// light and dark (render-faults.mjs): cut shadows and focus rings, a corner something spills past, text over text, a
// font the browser stood in for, a scroll that traps the page, the page's end under a fixed bar, and its errors.
//
// The page is drawn by the harness the system's own components are drawn with: a Vue page by the project's own build
// (vue-harness.mjs, as a Showroom screen), a React page by its own React (react-harness.mjs), else the stand-in, an
// Angular page by its own Angular (angular-harness.mjs), and a Lit page, a plain custom element or a page in HTML that
// writes the system's web components by its own Lit (lit-harness.mjs).
// A page it cannot draw (another framework, a build that is missing, a page that throws) says why: nothing is guessed.
import { PAGE_VISUAL_EXPRESSION, pageVisualFindings } from './prototype-visual.mjs';
import { noteFired } from './check-fires.mjs';
import { blocksOf, inCode, withoutComments } from './markup-blocks.mjs';
import { WIDTH_FACTS_JS, sameDrawn, sameDrawnLines } from './width-facts.mjs';
import { basename, join, resolve } from 'node:path';
import { OUT_DIR } from './names.mjs';
import { LOST_VALUES_EXPRESSION, lostFired, lostLines, alsoInFigma, WIDTH_SWITCH } from './lost-values.mjs';
import { screenWidths, widthSaid, fitFindings, fitLines, INTERACT_EXPRESSION, OUT_OF_SIGHT_JS, STILL_JS, UNSEEN, CLEAR_AROUND } from './prototype-render.mjs';

// The measurement, in the page: the drawn page's box released to the window's width; then each problem with its words
// and the element it is in (its first class, else its tag).

// A React page: drawn with the project's own React where it has one (react-harness.mjs), and by the stand-in where
// it does not - which runs no hooks, no context and no portals, and says so rather than drawing a page that is
// quietly missing half of what the component does.
async function reactPage(ROOT, cfg, group, abs) {
  const real = await (await import('./react-harness.mjs')).startReactHarness(ROOT, cfg, [group], { locate: () => abs });
  if (real.url) return real;
  const standIn = await (await import('./component-harness.mjs')).startHarness(ROOT, cfg, [group], { locate: () => abs });
  return standIn.url ? { ...standIn, drewWith: `the stand-in (${real.why})` } : standIn;
}

async function dropPictures(dir, name) {
  const { readdirSync, rmSync } = await import('node:fs');
  let names; try { names = readdirSync(dir); } catch { return; }
  for (const f of names) if (f.startsWith(`${name}@`) && f.endsWith('.png')) try { rmSync(join(dir, f)); } catch { /* left as it is */ }
}

// The page once it stops changing: on a busy machine it says it is ready while parts of it are still being drawn, and a
// control not there yet is one nobody tries. Quiet for a third of a second, or five seconds in all.
export const SETTLED_EXPRESSION = `new Promise((done) => {
  let quiet; const end = () => { ob.disconnect(); clearTimeout(quiet); clearTimeout(most); done(true); };
  const ob = new MutationObserver(() => { clearTimeout(quiet); quiet = setTimeout(end, 350); }), most = setTimeout(end, 5000);
  ob.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true }); quiet = setTimeout(end, 350);
})`;

// The engine's own frame gives what it draws a margin and lays it in a row: right for a component on its own, and on a
// page it hid that the page had none. A form against the window's edge was measured, pictured and called ready.
export const BARE_FRAME = `(() => {
  for (const s of document.querySelectorAll('head style')) if (/main\\{padding:16px|body\\{margin:0;padding:16px/.test(s.textContent)) s.textContent = s.textContent.replace(/main\\{padding:16px[^}]*\\}/, '').replace(/section\\{display:flex;flex-wrap:wrap[^}]*\\}/, '').replace('body{margin:0;padding:16px', 'body{margin:0;padding:0').replace('.dse-case{display:block;margin:0 0 12px}', '.dse-case{display:block;margin:0}');
})()`;

// Everything thrown while a page drew, counted as the check it is.
export const threwFired = (thrown) => noteFired('prototype-render.mjs', thrown, { kinds: ['threw'] });

// What was thrown, and the component whose file it was thrown in: { said, component }
export function thrownBy(details, components = {}) {
  const said = String(details?.exception?.description ?? details?.text ?? '').split('\n')[0].slice(0, 200);
  const at = `${(details?.stackTrace?.callFrames ?? []).map((f) => f.url).join('\n')}\n${details?.exception?.description ?? ''}`;
  const spots = Object.entries(components).map(([name, file]) => ({ name, i: file ? at.indexOf(`/${String(file).replace(/^\.?\//, '')}`) : -1 })).filter((x) => x.i >= 0).sort((a, b) => a.i - b.i);
  return { said, component: spots[0]?.name ?? null };
}

// The page after its controls were tried, beside the page as it opens.
const USED = 'after it is used';
export const STRESS_EXPRESSION = (group, longer, phone) => `(async () => {
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const sec = document.querySelector('[data-dse-component="${group}"]');
  if (!sec) return { why: 'the page did not draw' };
  const box = sec.querySelector('[data-dse-case]') || sec;
  box.style.width = '100%'; box.style.height = 'auto'; box.style.maxWidth = '100%';
  const orig = new Map();
  // Every text, inside the open shadow roots a Lit page or a custom element draws into too.
  const texts = () => {
    const out = [], roots = [box, ...[...box.querySelectorAll('*')].filter((e) => e.shadowRoot).map((e) => e.shadowRoot)];
    for (const root of roots) { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.textContent.trim() && !(n.parentElement && n.parentElement.closest('svg, script, style'))) out.push(n); }
    return out;
  };
  if (${longer ? 'true' : 'false'}) {
    const longerText = (t) => { const core = t.trim(); if (!/\\p{L}/u.test(core) || /^\\p{Lu}{1,3}$/u.test(core) || /^(?:\\S+\\.[a-z][a-z0-9]{1,4}|\\S+@\\S+|\\p{L}{0,3}[^\\p{L}]*\\d[^\\p{L}]*\\p{L}{0,3})$/iu.test(core)) return t; return t.replace(core, core + ' ' + ('ẋ'.repeat(Math.max(2, Math.ceil(core.length * 0.4))).match(/.{1,12}/gu) || []).join(' ')); };
    for (const n of texts()) { orig.set(n, n.textContent); n.textContent = longerText(n.textContent); }
  }
  await frame(); await (${STILL_JS})();
  const out = [], outOfSight = ${OUT_OF_SIGHT_JS}, tiny = ${UNSEEN}, unseen = (e) => outOfSight(e, box) || tiny(e);
  const nameOf = (e) => { for (let a = e; a && a !== box; a = a.parentElement) { const c = [...a.classList].find((x) => !/^(dse-|v-|router-)/.test(x)); if (c) return '.' + c; } return e.tagName.toLowerCase(); };
  const say = (n) => (orig.get(n) ?? n.textContent).trim().replace(/\\s+/g, ' ').slice(0, 60);
  const vw = document.documentElement.clientWidth;
  // The box a part is drawn in: its slot, its parent, or the web component whose shadow root it sits in.
  const up = (e) => e.assignedSlot || e.parentElement || (e.getRootNode() || {}).host || null;
  const scrolls = (e) => { for (let a = up(e); a && a !== document.body; a = up(a)) { const cs = getComputedStyle(a); if (/auto|scroll|hidden|clip/.test(cs.overflowX) && a.getBoundingClientRect().right <= vw + 1) return true; } return false; };
  const all = [...box.querySelectorAll('*')].filter((e) => !e.closest('svg'));
  const past = all.filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > vw + 1 || b.left < -1) && !scrolls(e) && !unseen(e); });
  // A part that keeps a width of its own (a min-width) wider than the room it has pushes what holds it past the edge too:
  // that part is the one to say, with the width it keeps.
  const overOf = (e) => { const b = e.getBoundingClientRect(); return Math.round(Math.max(b.right - vw, -b.left)); };
  const keeps = (e) => { const m = parseFloat(getComputedStyle(e).minWidth); return m > 0 && e.getBoundingClientRect().width <= m + 1 ? Math.round(m) : 0; };
  const kept = past.filter(keeps).filter((e, i, all) => !all.some((o) => o !== e && e.contains(o)));
  const said = [...kept, ...past.filter((e) => !past.some((o) => o !== e && e.contains(o)) && !kept.some((k) => k === e || k.contains(e) || overOf(k) >= overOf(e)))];
  for (const e of said.slice(0, 6)) { const b = e.getBoundingClientRect(); out.push({ kind: 'wide', ...(keeps(e) ? { keeps: keeps(e) } : {}), path: nameOf(e), component: nameOf(e), text: (e.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 40), over: Math.round(Math.max(b.right - vw, -b.left)) }); }
  const CONTROL = 'button, a, label, [role=button], [role=tab], [role=switch], [role=option], [role=menuitem], [role=checkbox], [role=radio]';
  // A card that is pressed (an offer, a choice) stacks its words, a name over what explains it: they wrap as any text
  // does. Only the words of a control that keeps them on one row are held to it.
  const stacks = (c) => { const at = [...c.querySelectorAll('*')].filter((x) => [...x.childNodes].some((t) => t.nodeType === 3 && t.textContent.trim())).map((x) => x.getBoundingClientRect()).filter((r) => r.width > 1 && r.height > 1); return at.length > 3 || at.some((a) => at.some((b) => b.top >= a.bottom - 1)); };
  for (const n of texts()) {
    // Words a component writes as a slot's own, and those in a part drawn as its contents alone, stand in no box of
    // their own: the box they are in is the next one out.
    let el = n.parentElement; while (el && el !== box && getComputedStyle(el).display === 'contents') el = up(el);
    if (!el || !el.getClientRects().length || unseen(el) || getComputedStyle(el).visibility !== 'visible') continue;   // a placeholder kept for its room is read by nobody
    const r = document.createRange(); r.selectNodeContents(n);
    const tr = r.getBoundingClientRect(); if (!tr.width || tr.right < -500) continue;   // a copy kept far off the screen to be measured is nobody's to read
    const lines = new Set([...r.getClientRects()].filter((x) => x.width > 1).map((x) => Math.round(x.top))).size;
    // A word broken in its middle, where the box is narrower than the word: read letter by letter, one with a hyphen of
    // its own or drawn by the language's rules left out. The words made longer here are nobody's.
    const how = getComputedStyle(el);
    if (lines > 1 && !/auto/.test(how.hyphens)) for (const m of n.textContent.matchAll(/(?<![\\p{L}\\p{N}@./-])\\p{L}{4,}(?![\\p{L}\\p{N}@./-])/gu)) {
      if (m[0].includes('ẋ')) continue;
      const w = document.createRange(); w.setStart(n, m.index); w.setEnd(n, m.index + m[0].length);
      const at = [...w.getClientRects()].filter((x) => x.width > 1).map((x) => x.top);
      if (at.length > 1 && Math.max(...at) - Math.min(...at) > 4) { out.push({ kind: 'split', path: nameOf(el), component: nameOf(el), text: m[0] }); break; }
    }
    let cut = null;
    for (let a = el; a && a !== box; a = a.parentElement) {
      const cs = getComputedStyle(a), ar = a.getBoundingClientRect();
      if (/auto|scroll/.test(cs.overflowX)) break;   // a row that scrolls is read by scrolling it
      if (/hidden|clip/.test(cs.overflowX) && (tr.right > ar.right + 1 || tr.left < ar.left - 1 || (a === el && a.scrollWidth > a.clientWidth + 1))) { cut = a; break; }
    }
    if (cut) out.push({ kind: 'cut', path: nameOf(el), component: nameOf(el), text: say(n) });
    else if (lines > 1 && !el.closest('h1, h2, h3, h4, h5, h6, th, [role=heading], [role=columnheader], [aria-live], [role=status]') && el.closest(CONTROL) && !(el.closest('label') && el.closest('label').control && /^(?:radio|checkbox)$/.test(el.closest('label').control.type)) && !stacks(el.closest(CONTROL)) && box.contains(el.closest(CONTROL))) out.push({ kind: 'wraps', path: nameOf(el), component: nameOf(el), text: say(n), lines });
  }
  if (${phone ? 'true' : 'false'}) for (const t of box.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=option], [role=link]')) {
    const b = t.getBoundingClientRect(); if (!b.width || !b.height || (b.width <= 2 && b.height <= 2) || (t.parentElement && unseen(t.parentElement))) continue;   // a control faded out over its own drawn box is still tapped
    if (t.matches('a, button') && unseen(t)) continue;   // a link to skip to the content, shown when the keyboard reaches it
    // What a click lands on: the control and its labels, the one around it or one that names it from beside it.
    const labels = [t.closest('label'), ...(t.labels || [])].filter(Boolean).map((l) => l.getBoundingClientRect());
    const w = Math.max(b.width, ...labels.map((l) => l.width)), h = Math.max(b.height, ...labels.map((l) => l.height));
    if ((w < 24 || h < 24) && !(${CLEAR_AROUND})(t, box)) out.push({ kind: 'target', path: nameOf(t) + ':' + Math.round(b.left) + ',' + Math.round(b.top), component: nameOf(t), text: (t.getAttribute('aria-label') || t.textContent || t.getAttribute('placeholder') || '').trim().replace(/\\s+/g, ' ').slice(0, 40), w: Math.round(w), h: Math.round(h) });
  }
  // Groups of choices one under the other, each on its own part of the width, when together they fit on one row: a person
  // scrolls past the empty half to reach the next. Only groups of three controls or more, so text and lists are left be.
  if (${longer ? 'false' : 'true'} && vw >= 1000) {
    const held = new Map();
    const take = (r, from, control) => { if (r.width < 1 || r.height < 1) return; for (let a = from; a && a !== box; a = up(a)) { const h = held.get(a) || { left: r.left, right: r.right, controls: 0 }; h.left = Math.min(h.left, r.left); h.right = Math.max(h.right, r.right); h.controls += control; held.set(a, h); } };
    for (const n of texts()) { if (!n.parentElement || unseen(n.parentElement)) continue; const r = document.createRange(); r.selectNodeContents(n); take(r.getBoundingClientRect(), n.parentElement, 0); }
    const roots = [box, ...[...box.querySelectorAll('*')].filter((e) => e.shadowRoot).map((e) => e.shadowRoot)];
    for (const root of roots) for (const c of root.querySelectorAll('input:not([type=hidden]), select, textarea, button')) take(c.getBoundingClientRect(), c, 1);
    for (const e of new Set([...held.keys()].map((x) => x.parentElement).filter((x) => x && x !== box))) {
      const kids = [...e.children].filter((k) => held.has(k) && k.getBoundingClientRect().height >= 100);
      for (let i = 0; i + 1 < kids.length; i++) {
        const [a, b] = [kids[i], kids[i + 1]], [ha, hb] = [held.get(a), held.get(b)], [ra, rb] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
        const wide = Math.min(ra.width, rb.width);
        if (wide < 480 || rb.top < ra.bottom - 1 || ha.controls < 3 || hb.controls < 3) continue;
        if (ha.right - ra.left > wide * 0.45 || hb.right - rb.left > wide * 0.45) continue;
        const named = (k) => { const h = [...k.querySelectorAll('h1, h2, h3, h4, legend, label, [slot=header]')].map((x) => x.textContent.trim()).find(Boolean); return h || nameOf(k); };
        out.push({ kind: 'empty', path: nameOf(b), component: named(a).slice(0, 40), text: named(b).slice(0, 40) });
      }
    }
  }
  for (const [n, t] of orig) n.textContent = t;
  return { issues: out };
})()`;

// Draw the page and try it. → { widths, findings, lines, interactions } | { why }
// A gap drawn where a person can see it. A need the system has nothing for is written as an empty div carrying
// data-missing, which is exactly nothing on screen: the engine's own canvas draws it as a labelled box, and a page
// running in the product drew air. A prototype shown to a client then hides the one thing the design team has to
// decide. The box is drawn for the picture only, in the page the engine is holding, and nothing of the person's
// code is touched: the words come from the need they already wrote.
export const SHOW_GAPS = `(() => {
  const s = document.createElement('style');
  s.textContent = '[data-missing]{display:block;min-height:64px;border:2px dashed #ff9f0a;border-radius:8px;padding:12px;margin:8px 0;background:rgba(255,159,10,.08);color:#ff9f0a;font:600 13px/1.4 system-ui,sans-serif;white-space:pre-wrap}[data-missing]::before{content:"the system has nothing for: " attr(data-missing)}[data-to-come]{display:grid;place-items:center;min-height:160px;border:2px dashed currentColor;border-radius:8px;padding:12px;opacity:.6;font:600 13px/1.4 system-ui,sans-serif;text-align:center}[data-to-come]::before{content:"to come: " attr(data-to-come)}';
  document.head.appendChild(s);
  return document.querySelectorAll('[data-missing]').length;
})()`;

// What the page looks like, kept where a person can open it. Until now a page written as the product writes its
// pages was drawn only to be measured and then thrown away, so the one thing a designer hands to a client or a
// developer - the thing itself - existed nowhere. One picture a width, beside the page.
// A page fills the window it is opened in, edge to edge: the harness lays its components side by side, each as wide as
// what it holds, which would show a centred page pushed to the left.
export const AS_A_PAGE = `(() => { const s = document.querySelector('[data-dse-component]'); if (!s) return; for (const t of document.querySelectorAll('#dse-harness > h1')) t.style.display = 'none'; for (let e = s; e && e !== document.body; e = e.parentElement) { e.style.padding = '0'; e.style.width = '100%'; e.style.maxWidth = 'none'; e.style.display = 'block'; } for (const e of s.children) { e.style.width = '100%'; e.style.maxWidth = '100%'; } })()`;

// What a page loads only when it is reached (a picture, an animation) is loaded before the picture is taken: the page is
// scrolled to its end and back, as a person reading it would.
const READ_THROUGH = `(async () => { const wait = (ms) => new Promise((r) => setTimeout(r, ms)), step = Math.max(300, innerHeight * 0.8);
  for (let y = 0, i = 0; y < document.documentElement.scrollHeight && i < 40; y += step, i++) { scrollTo({ top: y, behavior: 'instant' }); await wait(90); }
  await Promise.race([Promise.all([...document.images].filter((i) => !i.complete).map((i) => new Promise((r) => { i.onload = i.onerror = r; }))), wait(3000)]);
  await wait(400); scrollTo({ top: 0, behavior: 'instant' }); await wait(400); })()`;

// A frame from elsewhere (an animation, a video) is drawn only while it is on the screen, and comes out black in a
// picture of the whole page. Each is reached, photographed there, and its picture laid over it. The next width draws
// them again.
const FRAMES = `(window.__dseFrames = (() => { const out = [], walk = (r) => { for (const e of r.querySelectorAll('*')) { if (e.tagName === 'IFRAME') out.push(e); if (e.shadowRoot) walk(e.shadowRoot); } };
  walk(document); document.querySelectorAll('[data-dse-frame]').forEach((e) => e.remove()); return out.filter((f) => { const b = f.getBoundingClientRect(); return b.width > 1 && b.height > 1; }).slice(0, 8); })()).length`;
async function layFrames(send, sessionId) {
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result?.value;
  const n = await ev(FRAMES) ?? 0;
  for (let i = 0; i < n; i++) {
    const box = await ev(`(async () => { const f = __dseFrames[${i}]; f.scrollIntoView({ block: 'center', behavior: 'instant' }); await new Promise((r) => setTimeout(r, 2000));
      const b = f.getBoundingClientRect(), y = Math.max(0, b.top), x = Math.max(0, b.left); return { x: x + scrollX, y: y + scrollY, width: Math.min(innerWidth, b.right) - x, height: Math.min(innerHeight, b.bottom) - y }; })()`);
    if (!box || box.width < 2 || box.height < 2) continue;
    // Without what the page draws over it, so its words are not photographed twice.
    await ev(`(() => { const f = __dseFrames[${i}]; window.__dseOver = [];
      const b = f.getBoundingClientRect(); for (const [x, y] of [[.5, .5], [.5, .25], [.5, .75], [.25, .5], [.75, .5], [.1, .1], [.9, .1]]) for (const e of document.elementsFromPoint(b.left + b.width * x, b.top + b.height * y)) { if (e === f || e.contains(f) || (f.getRootNode().host && (e === f.getRootNode().host || e.contains(f.getRootNode().host)))) break; if (!__dseOver.some(([o]) => o === e)) { __dseOver.push([e, e.style.visibility]); e.style.setProperty('visibility', 'hidden', 'important'); } } })()`);
    const shot = await send('Page.captureScreenshot', { format: 'png', clip: { ...box, scale: 1 } }, sessionId).catch(() => null);
    await ev(`(() => { for (const [e, v] of __dseOver) { e.style.removeProperty('visibility'); if (v) e.style.visibility = v; } })()`);
    if (shot?.data) await ev(`(async () => { const f = __dseFrames[${i}], b = f.getBoundingClientRect(), i = new Image(); i.dataset.dseFrame = ''; i.alt = ''; i.src = 'data:image/png;base64,${shot.data}'; await i.decode().catch(() => {});
      const at = getComputedStyle(f); i.style.cssText = 'position:absolute;pointer-events:none;margin:0;max-width:none;z-index:' + at.zIndex + ';left:' + f.offsetLeft + 'px;top:' + (f.offsetTop + Math.max(0, -b.top)) + 'px;width:${box.width}px;height:${box.height}px'; f.after(i); f.style.visibility = 'hidden'; })()`);
  }
  await ev(`(async () => { scrollTo({ top: 0, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 200)); })()`);
}
const FRAMES_BACK = `(() => { for (const f of window.__dseFrames ?? []) f.style.visibility = ''; document.querySelectorAll('[data-dse-frame]').forEach((e) => e.remove()); for (const f of window.__dseFrames ?? []) f.getRootNode().querySelectorAll('[data-dse-frame]').forEach((e) => e.remove()); })()`;

// A product often scrolls inside a box of its own (the body held at the window's height, a template that scrolls), and a
// picture of the whole page then stops at the first screen. → how much taller the window has to be to show it all
const HELD_BACK = `(() => { const s = document.querySelector('[data-dse-component]') || document.body, doc = document.documentElement; let more = Math.max(0, s.getBoundingClientRect().bottom + scrollY - Math.max(innerHeight, doc.scrollHeight));
  for (const e of [document.body, s, ...s.querySelectorAll('*')]) { if (e.clientHeight < innerHeight * 0.4 || e.clientWidth < innerWidth * 0.6) continue; if (/auto|scroll|hidden/.test(getComputedStyle(e).overflowY)) more = Math.max(more, e.scrollHeight - e.clientHeight); }
  return Math.round(Math.min(more, 9000)); })()`;

export async function keepPictures(send, sessionId, { out, name, widths, gaps = false }) {
  const { mkdirSync, writeFileSync } = await import('node:fs');
  const kept = [];
  try { mkdirSync(out, { recursive: true }); } catch { /* said below by what is missing */ }
  for (const w of widths) {
    try {
      await send('Emulation.setDeviceMetricsOverride', { width: w.px, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
      await send('Runtime.evaluate', { expression: gaps ? `${AS_A_PAGE};${SHOW_GAPS}` : AS_A_PAGE, returnByValue: true }, sessionId);
      await send('Runtime.evaluate', { expression: FONTS_READY, awaitPromise: true }, sessionId);
      await send('Runtime.evaluate', { expression: READ_THROUGH, awaitPromise: true }, sessionId);
      // Opened to its whole length, twice at most: a taller window can lay the page out again.
      for (let tall = 900, i = 0; i < 2; i++) {
        const more = (await send('Runtime.evaluate', { expression: HELD_BACK, returnByValue: true }, sessionId)).result?.value ?? 0;
        if (more < 2) break;
        tall = Math.min(10000, tall + more);
        await send('Emulation.setDeviceMetricsOverride', { width: w.px, height: tall, deviceScaleFactor: 1, mobile: false }, sessionId);
        await send('Runtime.evaluate', { expression: READ_THROUGH, awaitPromise: true }, sessionId);
      }
      await layFrames(send, sessionId);
      // A menu that opens as the screen widens is pictured open, never half way.
      await send('Runtime.evaluate', { expression: `new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))).then(${STILL_JS})`, awaitPromise: true, returnByValue: true }, sessionId).catch(() => null);
      const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }, sessionId);
      await send('Runtime.evaluate', { expression: FRAMES_BACK }, sessionId);
      if (!shot?.data) continue;
      const file = join(out, `${name}${gaps ? '-gaps' : ''}@${w.name.toLowerCase().replace(/[^a-z0-9]+/g, '')}.png`);
      writeFileSync(file, Buffer.from(shot.data, 'base64'));
      kept.push(file);
    } catch { /* one width missing is not the run */ }
  }
  return kept;
}

// A page written in plain HTML, drawn as the web components it is made of: its body put in the page by a small element of
// the engine's own, in no shadow root, so what the system styles a page with reaches it; then its scripts run, as they do
// at the end of a page. The classes and data attributes of <html> and <body> (a theme) go on the page itself.
export function htmlPageElement(text) {
  const src = withoutComments(text);
  const inside = /<body\b[^>]*>([\s\S]*?)(?:<\/body\s*>|$)/i.exec(src)?.[1] ?? src.replace(/<!doctype[^>]*>|<\/?html\b[^>]*>|<head\b[\s\S]*?<\/head\s*>/gi, '');
  const scripts = [], { rest: markup, blocks } = blocksOf(inside, 'script');
  for (const { attrs: a, text: code } of blocks) {
    const type = /\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(a), kind = (type?.[1] ?? type?.[2] ?? type?.[3] ?? '').trim().toLowerCase();
    if (!/\bsrc\s*=/i.test(a) && code.trim() && ['', 'module', 'text/javascript'].includes(kind)) scripts.push({ module: kind === 'module', code });
  }
  const said = (tag) => [...(new RegExp(`<${tag}\\b([^>]*)>`, 'i').exec(src)?.[1] ?? '').matchAll(/([\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g)].map((m) => [m[1], m[2] ?? m[3] ?? '']).filter(([k]) => /^(?:class|dir|data-[\w-]+)$/i.test(k));
  // The components on the page, named where the build looks for them: the markup below is escaped.
  // One only a script makes is named there in quotes, or in the markup it writes: left out, it stays an unknown element
  // and its content runs together as plain text. A name that is no component of the system (an event) loads nothing.
  const code = scripts.map((s) => s.code).join('\n');
  const uses = [...new Set([...`${markup}\n${code}`.matchAll(/<([a-z][\w.]*-[\w.-]*)/g), ...code.matchAll(/['"`]([a-z][a-z0-9]*-[a-z0-9-]*)['"`]/g)].map((m) => `<${m[1]}>`))].join(' ');
  return `// Written by rms-design-system-engine to draw a prototype written in HTML. The next run writes it again.
// ${uses}
const MARKUP = ${inCode(markup)};
const SCRIPTS = ${inCode(scripts)};
class DsePrototypePage extends HTMLElement {
  connectedCallback() {
    if (this.drawn) return;
    this.drawn = true;
    for (let e = this; e && e !== document.body; e = e.parentElement) Object.assign(e.style, { display: 'block', width: '100%', maxWidth: 'none', padding: '0' });   // a page fills its window
    for (const [el, list] of [[document.documentElement, ${inCode(said('html'))}], [document.body, ${inCode(said('body'))}]]) for (const [k, v] of list) el.setAttribute(k, k === 'class' ? (el.className + ' ' + v).trim() : v);
    this.innerHTML = MARKUP;
    for (const s of SCRIPTS) { const el = document.createElement('script'); if (s.module) el.type = 'module'; el.textContent = s.code; this.append(el); }
  }
}
customElements.define('dse-prototype-page', DsePrototypePage);
`;
}

// Every family the page's words are drawn in, first choice only, that no @font-face on the page carries.
const FAMILIES_JS = `(() => { const first = (f) => f.split(',')[0].trim().replace(/^["']|["']$/g, ''), carried = new Set([...document.fonts].map((f) => first(f.family).toLowerCase())), out = new Set();
  const walk = (root) => { for (const e of root.querySelectorAll('*')) { if ([...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) out.add(first(getComputedStyle(e).fontFamily)); if (e.shadowRoot) walk(e.shadowRoot); } };
  walk(document.body); return JSON.stringify([...out].filter((f) => f && !carried.has(f.toLowerCase()) && !/^(?:serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-.*|-apple-system|blinkmacsystemfont|inherit|initial)$/i.test(f))); })()`;
// The system's own fonts put on the page, as its product has them: a component names a font and leaves loading it to
// the product, so a page drawn alone would stand in the browser's. Kept for the page's reloads too.
async function giveFonts(ROOT, cfg, send, sessionId) {
  const names = JSON.parse((await send('Runtime.evaluate', { expression: FAMILIES_JS, returnByValue: true }, sessionId)).result?.value ?? '[]');
  if (!names.length) return;
  const { codeRoots } = await import('./code-roots.mjs');
  const { css } = await (await import('./font-embed.mjs')).facesAtHand(names, [...new Set([ROOT, ...codeRoots(ROOT, cfg)])], { cacheDir: join(ROOT, OUT_DIR, 'fonts') });
  if (!css) return;
  const put = `(() => { const go = () => { const s = document.createElement('style'); s.dataset.fontFrom = 'project'; s.textContent = ${inCode(css)}; document.head.append(s); }; if (document.head) go(); else document.addEventListener('DOMContentLoaded', go); })()`;
  await send('Page.enable', {}, sessionId);   // without it the browser keeps no script for the next load
  await send('Page.addScriptToEvaluateOnNewDocument', { source: put }, sessionId);
  await send('Runtime.evaluate', { expression: put }, sessionId);
  await send('Runtime.evaluate', { expression: FONTS_READY, awaitPromise: true }, sessionId);
}
// The design's variables, as the last read of Figma kept them. Null when there is none.
async function figmaVarsOf(ROOT, cfg) {
  try { return JSON.parse((await import('node:fs')).readFileSync(resolve(ROOT, cfg.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json'), 'utf8')); } catch { return null; }
}
const FONTS_READY = `(async () => { void document.body.offsetHeight; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 5000))]); })()`;

// components: the system's own ({ name: its record, or its file from the root }), for a page in HTML to load the ones it
// writes. used: the names of those on the page.
// One page of a project is drawn at a time. Two checks run side by side share the folder a page is served from, and each
// was answered about the other's page: three pages checked at once all came back with the first one's picture and faults.
export async function stressPage(ROOT, cfg, file, options = {}) {
  const { takeLock } = await import('./auto-build.mjs');
  const lock = join(ROOT, OUT_DIR, 'page-draw.lock');
  let held;
  // Waited for as long as the other is at it; one that never ends is said, never drawn over.
  for (const until = Date.now() + 10 * 60e3; !(held = takeLock(lock)).ok && Date.now() < until;) await new Promise((r) => setTimeout(r, 250));
  if (!held.ok) return { why: 'another page of this project was still being drawn after ten minutes' };
  try { return await drawAndStress(ROOT, cfg, file, options); } finally { held.release(); }
}

async function drawAndStress(ROOT, cfg, file, { fromScreen = false, breakpoints = [], chromePath = null, components: known = {}, used = Object.keys(known) } = {}) {
  const components = Object.fromEntries(Object.entries(known).map(([n, c]) => [n, typeof c === 'string' ? c : c?.file]).filter(([, f]) => f));
  const abs = resolve(ROOT, file);
  // An Angular page, a Lit page or a plain custom element is told by its class, as the rest of the engine tells them.
  let kind = null;
  if (/\.(m?js|ts)$/i.test(file)) { try { kind = (await import('./class-components.mjs')).classKind(abs, (await import('node:fs')).readFileSync(abs, 'utf8')); } catch { /* unread: said below */ } }
  const syntax = /\.vue$/i.test(file) ? 'vue' : /\.(jsx|tsx)$/i.test(file) ? 'react' : kind === 'angular' ? 'angular' : kind === 'lit' || kind === 'web component' ? 'lit' : /\.html?$/i.test(file) && Object.keys(components).length ? 'html' : null;
  if (!syntax) return { why: `drawing a ${String(file).split('.').pop()} page is not built yet: only its code was checked` };
  if (typeof WebSocket === 'undefined') return { why: 'Node 22 or later is needed to drive Chrome' };
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue } = await import('./cdp.mjs');
  const chrome = chromePath ?? findChrome({ playwright: true });
  if (!chrome) return { why: 'Chrome not found (set CHROME_PATH)' };
  // The pictures of the last run are not of this page: one that does not draw leaves none.
  await dropPictures(join(ROOT, OUT_DIR, 'prototypes'), basename(file).replace(/\.[^.]+$/, ''));
  const group = syntax === 'vue' ? 'showroom:prototype' : 'prototype';
  let h;
  try {
    if (syntax === 'vue') h = await (await import('./vue-harness.mjs')).startVueHarness(ROOT, cfg, [group], { locate: () => abs, page: true });
    // Angular's page compiled and drawn by the project's own Angular, a Lit page or a custom element by its own Lit,
    // its shadow roots reached by every measurement below (lit-harness.mjs deep).
    else if (syntax === 'angular') h = await (await import('./angular-harness.mjs')).startAngularHarness(ROOT, cfg, [group], { locate: () => abs, max: 1 });
    else if (syntax === 'lit') h = await (await import('./lit-harness.mjs')).startLitHarness(ROOT, cfg, [group], { locate: () => abs, max: 1, deep: true });
    else if (syntax === 'html') {
      const { mkdirSync, readFileSync, writeFileSync } = await import('node:fs');
      const dir = join(ROOT, OUT_DIR, 'prototypes'), drawn = join(dir, 'html-page.js');
      mkdirSync(dir, { recursive: true });
      writeFileSync(drawn, htmlPageElement(readFileSync(abs, 'utf8')));
      h = await (await import('./lit-harness.mjs')).startLitHarness(ROOT, cfg, [group], { locate: (n) => (n === group ? drawn : components[n] ? resolve(ROOT, components[n]) : null), among: Object.keys(components), max: 1, deep: true });
    } else h = await reactPage(ROOT, cfg, group, abs);
  } catch (e) { return { why: `the page could not be served (${String(e.message).split('\n')[0]})` }; }
  if (!h?.url) return { why: h?.why ?? 'the page could not be served' };
  let browser = null, cdp = null;
  try {
    browser = await launchChrome(chrome, { tmpPrefix: 'dse-page-' });
    cdp = await connectCDP(browser.wsUrl);
    // The engine's own server says when its live reload does not connect: that is no error of the page.
    const errors = { push: (e) => { if (!/^\[vite\]|Vite server: |WebSocket closed without opened|WebSocket connection to 'wss?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])/.test(e)) kept.push(e); } }, kept = [];
    // What the page's own script, or a component on it, threw and nothing caught: the part it was drawing is not there.
    const threw = new Map(), servers = /^\[vite\]|Vite server: |WebSocket closed without opened/;
    cdp.on?.('Runtime.exceptionThrown', (e) => { const t = thrownBy(e.exceptionDetails, components); if (t.said && !servers.test(t.said) && !threw.has(t.said)) threw.set(t.said, t); });
    cdp.on?.('Runtime.exceptionThrown', (e) => errors.push(String(e.exceptionDetails?.exception?.description ?? e.exceptionDetails?.text ?? '').split('\n')[0]));
    cdp.on?.('Runtime.consoleAPICalled', (e) => { if (e.type === 'error') errors.push((e.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ').split('\n')[0]); });
    const { sessionId } = await openPage(cdp.send, h.url);
    if (!(await waitForTrue(cdp.send, sessionId, 'window.__dseHarnessReady === true', { attempts: 1200, intervalMs: 50, tolerateErrors: true }))) return { why: 'the page did not finish drawing within a minute' };
    const failed = (await cdp.send('Runtime.evaluate', { expression: 'JSON.stringify(window.__dseHarnessFailed || [])', returnByValue: true }, sessionId)).result?.value;
    // The dev server covers the page with its own error box when a file it needs is not there, even one the page draws
    // well without: the picture was of the box, and every click landed on it. Put away, with the
    // project's own developer bar and the engine's own title: none of them is the page's.
    await cdp.send('Runtime.evaluate', { expression: `document.head.append(Object.assign(document.createElement('style'), { textContent: 'vite-error-overlay, #__vue-devtools-container__, nuxt-devtools-frame, #dse-harness > h1 { display: none !important }' }))` }, sessionId).catch(() => {});
    // The browser says only that a file did not load: the project's own build says which one, and why.
    let stopped = JSON.parse(failed ?? '[]').filter((f) => String(f.name).includes('prototype'));
    try { stopped = (await h.explain?.(stopped)) ?? stopped; } catch { /* as the browser said it */ }
    const why = stopped[0]?.why;
    // threw: the page itself does not draw, which is the page's to fix, and no reading of it can stand. What was thrown is
    // said with it, as any other is, whichever framework drew it.
    const stands = (said) => {
      const thrown = [...threw.values()].map((t) => ({ kind: 'threw', ...t }));
      if (!thrown.length) thrown.push({ kind: 'threw', component: null, said: String(why).slice(0, 200) });
      threwFired(thrown);
      return { threw: true, why: said, thrown };
    };
    // A function a component calls as it draws, never marked as needed in its own code: said by the component's name.
    const called = /it calls ([\w$]+)\(\) as it draws/.exec(why ?? '')?.[1], whose = called ? used.filter((n) => /function/i.test(String(known[n]?.props?.[called]?.type ?? ''))) : [];
    if (whose.length) return stands(`${whose.join(' or ')} needs its ${called} and was not given it: it calls it as it draws, though its own code does not mark it as required. Give it a function (${called}), or use a component that asks for less`);
    if (why) return stands(`the page, or a component on it, threw as it drew (${String(why).slice(0, 200)}): ${/does not provide an export|Failed to resolve|Cannot find (?:module|package)|did not load|could not be resolved|is not (?:installed|there)/i.test(why) ? 'a file it imports is not there, or is not what the page asks of it' : 'its data is probably not what a component reads'}`);
    await giveFonts(ROOT, cfg, cdp.send, sessionId).catch(() => {});   // unread fonts are said by the check of what was drawn
    const bare = () => cdp.send('Runtime.evaluate', { expression: BARE_FRAME }, sessionId).catch(() => null);
    await bare();
    const byWidth = () => cdp.send('Runtime.evaluate', { expression: WIDTH_SWITCH, returnByValue: true }, sessionId).catch(() => null);
    await byWidth();
    const widths = screenWidths(breakpoints);
    const phone = Math.min(...widths.map((w) => w.px));
    const raw = [], widthFacts = [];
    for (const w of widths) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: w.px, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);   // the width alone: a phone's layout viewport would lay it out 980px wide
      // Parts that measure themselves and lay out again (a set of buttons that stacks) are read once they have.
      await cdp.send('Runtime.evaluate', { expression: SETTLED_EXPRESSION, awaitPromise: true, returnByValue: true }, sessionId).catch(() => null);
      const wf = (await cdp.send('Runtime.evaluate', { expression: WIDTH_FACTS_JS(`[data-dse-component="${group}"]`), returnByValue: true }, sessionId).catch(() => null))?.result?.value;
      if (wf) widthFacts.push({ ...wf, name: widthSaid(w), px: w.px });
      for (const longer of [false, true]) {
        const r = (await cdp.send('Runtime.evaluate', { expression: STRESS_EXPRESSION(group, longer, w.px === phone), returnByValue: true, awaitPromise: true }, sessionId)).result?.value;
        if (r?.why) return { why: r.why };
        raw.push({ state: 'default', width: widthSaid(w), longer, issues: r?.issues ?? [] });
      }
    }
    const thrown = [...threw.values()].map((t) => ({ kind: 'threw', ...t }));   // before anything is clicked: a control that throws is said where it was tried
    threwFired(thrown);
    const findings = fitFindings(raw);
    const same = sameDrawn(widthFacts);
    // What the stylesheets lack: said, and never put on the page.
    const lost = (await cdp.send('Runtime.evaluate', { expression: LOST_VALUES_EXPRESSION(`[data-dse-component="${group}"]`), returnByValue: true }, sessionId).catch(() => null))?.result?.value ?? [];
    lostFired(lost);
    let figma = new Map();
    if (fromScreen && lost.length) try {   // the design is read only for a page built from one of its screens
      const { resolveNamingSpec, tokenToVar } = await import('./naming-convention.mjs'), spec = resolveNamingSpec(cfg);
      figma = alsoInFigma(lost, await figmaVarsOf(ROOT, cfg), { toVars: (n) => [tokenToVar(n, spec), tokenToVar(n, spec, { raw: true })] });
    } catch { /* the lines say what is missing, without where else it is */ }
    // What only the drawn page shows (render-faults.mjs): at each width, light and dark, each check proved on its own
    // planted fault first.
    let faults = null;
    try {
      const { renderFaults, faultLines } = await import('./render-faults.mjs');
      faults = await renderFaults(cdp.send, sessionId, { root: `[data-dse-component="${group}"]`, widths, schemes: ['light', 'dark'], errors: kept });
      faults.lines = faultLines(faults);
    } catch { /* the page was measured; this part is what is missing, and the lines say so by its absence */ }
    // Then use it, which until now only a composition got: the same checks the engine's own prototype canvas runs
    // (prototype-render.mjs), pointed at the box this page was drawn in. On a fresh draw, because the measurement
    // above lengthens text and releases the box's width, and a control is judged on the page as a person meets it.
    // The page as a person sees it, kept before anything clicks it: a control that leads somewhere takes the page
    // with it, and a picture taken afterwards is of wherever it went - on the run this came from, a 404.
    let interactions = null, pictures = [], visual = null;
    // A reload answers before the old page is gone, so its ready flag is put down first: otherwise the wait below can
    // read the page being left, and the clicks land on one still drawing (on a slower machine, "nothing can be clicked").
    const reload = async () => {
      await cdp.send('Runtime.evaluate', { expression: 'window.__dseHarnessReady = false' }, sessionId).catch(() => null);
      await cdp.send('Page.reload', { ignoreCache: false }, sessionId);
    };
    try {
      await cdp.send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
      // A page that takes a prop (loading) is drawn once for each value, one under the other: measured all, and from here
      // drawn once, as a person opens it. Hidden copies still shared the document, and radio buttons of one name are one
      // group in it, so the choice made on the page was pictured with nothing chosen.
      await cdp.send('Page.enable', {}, sessionId);   // without it the browser keeps no script for the next load
      await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__dseFirstCase = true' }, sessionId).catch(() => null);
      await reload();
      if (await waitForTrue(cdp.send, sessionId, 'window.__dseHarnessReady === true', { attempts: 600, intervalMs: 50, tolerateErrors: true })) {
        await byWidth();
        await bare();
        const kept = { out: join(ROOT, OUT_DIR, 'prototypes'), name: basename(file).replace(/\.[^.]+$/, ''), widths };
        pictures = await keepPictures(cdp.send, sessionId, kept);
        // What is missing is said beside the page, not on it: a client reads a dashed box as work unfinished. A picture
        // that shows where each gap is stays beside the clean one.
        const missing = (await cdp.send('Runtime.evaluate', { expression: 'document.querySelectorAll("[data-missing]").length', returnByValue: true }, sessionId).catch(() => null))?.result?.value;
        if (missing) pictures.push(...await keepPictures(cdp.send, sessionId, { ...kept, widths: widths.slice(-1), gaps: true }));
        await cdp.send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
        await reload();
        await waitForTrue(cdp.send, sessionId, 'window.__dseHarnessReady === true', { attempts: 600, intervalMs: 50, tolerateErrors: true });
        await cdp.send('Runtime.evaluate', { expression: SETTLED_EXPRESSION, awaitPromise: true, returnByValue: true }, sessionId).catch(() => null);
        await bare();
        await byWidth();
        // Its title, its margins, the room between its fields and its long lines, as a person meets it on the widest
        // screen and on the narrowest: a fault is said once, where it is first seen.
        visual = [];
        for (const w of [...new Set([Math.max(...widths.map((x) => x.px)), phone])]) {
          await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
          await cdp.send('Runtime.evaluate', { expression: SETTLED_EXPRESSION, awaitPromise: true, returnByValue: true }, sessionId).catch(() => null);
          // What could not be read is said as not read: an empty answer here would print as a page with nothing wrong.
          const facts = (await cdp.send('Runtime.evaluate', { expression: PAGE_VISUAL_EXPRESSION(`[data-dse-component="${group}"]`), returnByValue: true }, sessionId).catch(() => null))?.result?.value;
          if (!facts) { visual = null; break; }
          const seen = pageVisualFindings(facts);
          visual.push(...seen.filter((f) => !visual.some((v) => v.kind === f.kind)));
        }
        await cdp.send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
        const box = `[data-dse-component="${group}"] [data-dse-case], [data-dse-component="${group}"]`;
        // Each click is followed by a measure: a summary filled in, a list narrowed, an error shown hold other words than
        // the page began with, and the next click can take them away.
        const widest = widths.at(-1);
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: widest.px, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
        await cdp.send('Runtime.evaluate', { expression: `window.__dseLeft = []; window.__dseAfterClick = async () => { const r = await ${STRESS_EXPRESSION(group, false, false)}; for (const i of r.issues || []) if (/^(split|cut|wraps|wide)$/.test(i.kind)) window.__dseLeft.push(i); }; 0` }, sessionId).catch(() => null);
        interactions = (await cdp.send('Runtime.evaluate', { expression: INTERACT_EXPRESSION(box), awaitPromise: true, returnByValue: true }, sessionId).catch(() => null))?.result?.value ?? null;
        // Only what was not already said is new.
        const known = new Set(findings.map((f) => `${f.kind}|${f.text ?? f.path}`));
        const used = (await cdp.send('Runtime.evaluate', { expression: 'window.__dseLeft', returnByValue: true }, sessionId).catch(() => null))?.result?.value ?? [];
        const after = [{ state: USED, width: `${widest.name} (${widest.px}px)`, longer: false, issues: used.filter((i) => !known.has(`${i.kind}|${i.text ?? i.path}`)) }];
        findings.push(...fitFindings(after));
      }
    } catch { /* the page drew and was measured; how it works is what is missing, and the lines say so by its absence */ }
    return { widths: widths.map((w) => widthSaid(w)), findings, lines: fitLines(findings, { states: ['default', USED] }), same, sameLines: sameDrawnLines(same), lost, lostLines: lostLines(lost, figma), interactions, pictures, faults, visual, thrown };
  } catch (e) { return { why: String(e.message).split('\n')[0] }; }
  finally { try { cdp?.close(); } catch { /* closed */ } try { browser?.kill(); } catch { /* gone */ } try { await h.close?.(); } catch { /* closed */ } }
}
