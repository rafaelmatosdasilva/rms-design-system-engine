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
import { noteFired } from './check-fires.mjs';
import { WIDTH_FACTS_JS, sameDrawn, sameDrawnLines } from './width-facts.mjs';
import { resolve } from 'node:path';
import { screenWidths, fitFindings, fitLines, INTERACT_EXPRESSION, UNSEEN } from './prototype-render.mjs';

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

// What was thrown, and the component whose file it was thrown in: { said, component }
export function thrownBy(details, components = {}) {
  const said = String(details?.exception?.description ?? details?.text ?? '').split('\n')[0].slice(0, 200);
  const at = `${(details?.stackTrace?.callFrames ?? []).map((f) => f.url).join('\n')}\n${details?.exception?.description ?? ''}`;
  const spots = Object.entries(components).map(([name, file]) => ({ name, i: file ? at.indexOf(`/${String(file).replace(/^\.?\//, '')}`) : -1 })).filter((x) => x.i >= 0).sort((a, b) => a.i - b.i);
  return { said, component: spots[0]?.name ?? null };
}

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
    const longerText = (t) => { const core = t.trim(); if (!/\\p{L}/u.test(core)) return t; return t.replace(core, core + ' ' + 'ẋ'.repeat(Math.max(2, Math.ceil(core.length * 0.4)))); };
    for (const n of texts()) { orig.set(n, n.textContent); n.textContent = longerText(n.textContent); }
  }
  await frame();
  const out = [];
  const nameOf = (e) => { for (let a = e; a && a !== box; a = a.parentElement) { const c = [...a.classList].find((x) => !/^(dse-|v-|router-)/.test(x)); if (c) return '.' + c; } return e.tagName.toLowerCase(); };
  const unseen = ${UNSEEN};
  const say = (n) => (orig.get(n) ?? n.textContent).trim().replace(/\\s+/g, ' ').slice(0, 60);
  const vw = document.documentElement.clientWidth;
  // The box a part is drawn in: its slot, its parent, or the web component whose shadow root it sits in.
  const up = (e) => e.assignedSlot || e.parentElement || (e.getRootNode() || {}).host || null;
  const scrolls = (e) => { for (let a = up(e); a && a !== document.body; a = up(a)) { const cs = getComputedStyle(a); if (/auto|scroll|hidden|clip/.test(cs.overflowX) && a.getBoundingClientRect().right <= vw + 1) return true; } return false; };
  const all = [...box.querySelectorAll('*')].filter((e) => !e.closest('svg'));
  const past = all.filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > vw + 1 || b.left < -1) && !scrolls(e); });
  for (const e of past.filter((e) => !past.some((o) => o !== e && e.contains(o))).slice(0, 6)) { const b = e.getBoundingClientRect(); out.push({ kind: 'wide', path: nameOf(e), component: nameOf(e), text: (e.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 40), over: Math.round(Math.max(b.right - vw, -b.left)) }); }
  const CONTROL = 'button, a, label, [role=button], [role=tab], [role=switch], [role=option], [role=menuitem], [role=checkbox], [role=radio]';
  for (const n of texts()) {
    const el = n.parentElement; if (!el || !el.getClientRects().length || unseen(el)) continue;
    const r = document.createRange(); r.selectNodeContents(n);
    const tr = r.getBoundingClientRect(); if (!tr.width) continue;
    const lines = new Set([...r.getClientRects()].filter((x) => x.width > 1).map((x) => Math.round(x.top))).size;
    let cut = null;
    for (let a = el; a && a !== box; a = a.parentElement) {
      const cs = getComputedStyle(a), ar = a.getBoundingClientRect();
      if ((/hidden|clip/.test(cs.overflowX + cs.overflow) || cs.textOverflow === 'ellipsis') && (tr.right > ar.right + 1 || tr.left < ar.left - 1 || (a === el && a.scrollWidth > a.clientWidth + 1))) { cut = a; break; }
    }
    if (cut) out.push({ kind: 'cut', path: nameOf(el), component: nameOf(el), text: say(n) });
    else if (lines > 1 && !el.closest('h1, h2, h3, h4, h5, h6, [role=heading]') && el.closest(CONTROL) && box.contains(el.closest(CONTROL))) out.push({ kind: 'wraps', path: nameOf(el), component: nameOf(el), text: say(n), lines });
  }
  if (${phone ? 'true' : 'false'}) for (const t of box.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=option], [role=link]')) {
    const b = t.getBoundingClientRect(); if (!b.width || !b.height) continue;
    if (t.matches('a, button') && unseen(t)) continue;   // a link to skip to the content, shown when the keyboard reaches it
    // What a click lands on: the control and its labels, the one around it or one that names it from beside it.
    const labels = [t.closest('label'), ...(t.labels || [])].filter(Boolean).map((l) => l.getBoundingClientRect());
    const w = Math.max(b.width, ...labels.map((l) => l.width)), h = Math.max(b.height, ...labels.map((l) => l.height));
    if (w < 24 || h < 24) out.push({ kind: 'target', path: nameOf(t) + ':' + Math.round(b.left) + ',' + Math.round(b.top), component: nameOf(t), text: (t.getAttribute('aria-label') || t.textContent || t.getAttribute('placeholder') || '').trim().replace(/\\s+/g, ' ').slice(0, 40), w: Math.round(w), h: Math.round(h) });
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
  s.textContent = '[data-missing]{display:block;min-height:64px;border:2px dashed #ff9f0a;border-radius:8px;padding:12px;margin:8px 0;background:rgba(255,159,10,.08);color:#ff9f0a;font:600 13px/1.4 system-ui,sans-serif;white-space:pre-wrap}[data-missing]::before{content:"the system has nothing for: " attr(data-missing)}';
  document.head.appendChild(s);
  return document.querySelectorAll('[data-missing]').length;
})()`;

// What the page looks like, kept where a person can open it. Until now a page written as the product writes its
// pages was drawn only to be measured and then thrown away, so the one thing a designer hands to a client or a
// developer - the thing itself - existed nowhere. One picture a width, beside the page.
// A page fills the window it is opened in, edge to edge: the harness lays its components side by side, each as wide as
// what it holds, which would show a centred page pushed to the left.
export const AS_A_PAGE = `(() => { const s = document.querySelector('[data-dse-component]'); if (!s) return; for (let e = s; e && e !== document.body; e = e.parentElement) { e.style.padding = '0'; e.style.width = '100%'; e.style.maxWidth = 'none'; e.style.display = 'block'; } for (const e of s.children) { e.style.width = '100%'; e.style.maxWidth = '100%'; } })()`;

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

export async function keepPictures(send, sessionId, { out, name, widths }) {
  const { mkdirSync, writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const kept = [];
  try { mkdirSync(out, { recursive: true }); } catch { /* said below by what is missing */ }
  for (const w of widths) {
    try {
      await send('Emulation.setDeviceMetricsOverride', { width: w.px, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
      await send('Runtime.evaluate', { expression: `${AS_A_PAGE};${SHOW_GAPS}`, returnByValue: true }, sessionId);
      await send('Runtime.evaluate', { expression: FONTS_READY, awaitPromise: true }, sessionId);
      await send('Runtime.evaluate', { expression: READ_THROUGH, awaitPromise: true }, sessionId);
      await layFrames(send, sessionId);
      const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }, sessionId);
      await send('Runtime.evaluate', { expression: FRAMES_BACK }, sessionId);
      if (!shot?.data) continue;
      const file = join(out, `${name}@${w.name.toLowerCase().replace(/[^a-z0-9]+/g, '')}.png`);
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
  const src = String(text ?? '').replace(/<!--[\s\S]*?-->/g, '');
  const inside = /<body\b[^>]*>([\s\S]*?)(?:<\/body\s*>|$)/i.exec(src)?.[1] ?? src.replace(/<!doctype[^>]*>|<\/?html\b[^>]*>|<head\b[\s\S]*?<\/head\s*>/gi, '');
  const scripts = [];
  const markup = inside.replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, (_, a, code) => {
    const type = /\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(a), kind = (type?.[1] ?? type?.[2] ?? type?.[3] ?? '').trim().toLowerCase();
    if (!/\bsrc\s*=/i.test(a) && code.trim() && ['', 'module', 'text/javascript'].includes(kind)) scripts.push({ module: kind === 'module', code });
    return '';
  });
  const said = (tag) => [...(new RegExp(`<${tag}\\b([^>]*)>`, 'i').exec(src)?.[1] ?? '').matchAll(/([\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g)].map((m) => [m[1], m[2] ?? m[3] ?? '']).filter(([k]) => /^(?:class|dir|data-[\w-]+)$/i.test(k));
  const js = (v) => JSON.stringify(v).replace(/<\/(script)/gi, '<\\/$1');
  return `// Written by rms-design-system-engine to draw a prototype written in HTML. The next run writes it again.
const MARKUP = ${js(markup)};
const SCRIPTS = ${js(scripts)};
class DsePrototypePage extends HTMLElement {
  connectedCallback() {
    if (this.drawn) return;
    this.drawn = true;
    for (let e = this; e && e !== document.body; e = e.parentElement) Object.assign(e.style, { display: 'block', width: '100%', maxWidth: 'none', padding: '0' });   // a page fills its window
    for (const [el, list] of [[document.documentElement, ${js(said('html'))}], [document.body, ${js(said('body'))}]]) for (const [k, v] of list) el.setAttribute(k, k === 'class' ? (el.className + ' ' + v).trim() : v);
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
  const { join } = await import('node:path'), { OUT_DIR } = await import('./names.mjs'), { codeRoots } = await import('./code-roots.mjs');
  const { css } = await (await import('./font-embed.mjs')).facesAtHand(names, [...new Set([ROOT, ...codeRoots(ROOT, cfg)])], { cacheDir: join(ROOT, OUT_DIR, 'fonts') });
  if (!css) return;
  const put = `(() => { const go = () => { const s = document.createElement('style'); s.dataset.fontFrom = 'project'; s.textContent = ${JSON.stringify(css)}; document.head.append(s); }; if (document.head) go(); else document.addEventListener('DOMContentLoaded', go); })()`;
  await send('Page.enable', {}, sessionId);   // without it the browser keeps no script for the next load
  await send('Page.addScriptToEvaluateOnNewDocument', { source: put }, sessionId);
  await send('Runtime.evaluate', { expression: put }, sessionId);
  await send('Runtime.evaluate', { expression: FONTS_READY, awaitPromise: true }, sessionId);
}
const FONTS_READY = `(async () => { void document.body.offsetHeight; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 5000))]); })()`;

// components: the system's own ({ name: file from the root }), for a page in HTML to load the ones it writes.
export async function stressPage(ROOT, cfg, file, { breakpoints = [], chromePath = null, components = {} } = {}) {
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
  const group = syntax === 'vue' ? 'showroom:prototype' : 'prototype';
  let h;
  try {
    if (syntax === 'vue') h = await (await import('./vue-harness.mjs')).startVueHarness(ROOT, cfg, [group], { locate: () => abs });
    // Angular's page compiled and drawn by the project's own Angular, a Lit page or a custom element by its own Lit,
    // its shadow roots reached by every measurement below (lit-harness.mjs deep).
    else if (syntax === 'angular') h = await (await import('./angular-harness.mjs')).startAngularHarness(ROOT, cfg, [group], { locate: () => abs, max: 1 });
    else if (syntax === 'lit') h = await (await import('./lit-harness.mjs')).startLitHarness(ROOT, cfg, [group], { locate: () => abs, max: 1, deep: true });
    else if (syntax === 'html') {
      const { mkdirSync, readFileSync, writeFileSync } = await import('node:fs'), { join } = await import('node:path'), { OUT_DIR } = await import('./names.mjs');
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
    // The build's own line to its server, which the harness never opens, is no error of the page's.
    const errors = [], buildsOwn = (said) => /^\[vite\]|WebSocket closed without opened/.test(said), note = (said) => { if (!buildsOwn(said)) errors.push(said); };
    // What the page's own script, or a component on it, threw and nothing caught: the part it was drawing is not there.
    const threw = new Map();
    cdp.on?.('Runtime.exceptionThrown', (e) => { const t = thrownBy(e.exceptionDetails, components); if (t.said && !buildsOwn(t.said) && !threw.has(t.said)) threw.set(t.said, t); });
    cdp.on?.('Runtime.exceptionThrown', (e) => note(String(e.exceptionDetails?.exception?.description ?? e.exceptionDetails?.text ?? '').split('\n')[0]));
    cdp.on?.('Runtime.consoleAPICalled', (e) => { if (e.type === 'error') note((e.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ').split('\n')[0]); });
    const { sessionId } = await openPage(cdp.send, h.url);
    if (!(await waitForTrue(cdp.send, sessionId, 'window.__dseHarnessReady === true', { attempts: 1200, intervalMs: 50, tolerateErrors: true }))) return { why: 'the page did not finish drawing within a minute' };
    const failed = (await cdp.send('Runtime.evaluate', { expression: 'JSON.stringify(window.__dseHarnessFailed || [])', returnByValue: true }, sessionId)).result?.value;
    const why = JSON.parse(failed ?? '[]').find((f) => String(f.name).includes('prototype'))?.why;
    if (why) return { why: `the page, or a component on it, threw as it drew (${String(why).slice(0, 200)}): its data is probably not what a component reads` };
    await giveFonts(ROOT, cfg, cdp.send, sessionId).catch(() => {});   // unread fonts are said by the check of what was drawn
    const widths = screenWidths(breakpoints);
    const phone = Math.min(...widths.map((w) => w.px));
    const raw = [], widthFacts = [];
    for (const w of widths) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: w.px, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);   // the width alone: a phone's layout viewport would lay it out 980px wide
      const wf = (await cdp.send('Runtime.evaluate', { expression: WIDTH_FACTS_JS(`[data-dse-component="${group}"]`), returnByValue: true }, sessionId).catch(() => null))?.result?.value;
      if (wf) widthFacts.push({ ...wf, name: `${w.name} (${w.px}px)`, px: w.px });
      for (const longer of [false, true]) {
        const r = (await cdp.send('Runtime.evaluate', { expression: STRESS_EXPRESSION(group, longer, w.px === phone), returnByValue: true, awaitPromise: true }, sessionId)).result?.value;
        if (r?.why) return { why: r.why };
        raw.push({ state: 'default', width: `${w.name} (${w.px}px)`, longer, issues: r?.issues ?? [] });
      }
    }
    const thrown = [...threw.values()].map((t) => ({ kind: 'threw', ...t }));   // before anything is clicked: a control that throws is said where it was tried
    noteFired('page-render.mjs', thrown, { kinds: ['threw'] });
    const findings = fitFindings(raw);
    const same = sameDrawn(widthFacts);
    // What only the drawn page shows (render-faults.mjs): at each width, light and dark, each check proved on its own
    // planted fault first.
    let faults = null;
    try {
      const { renderFaults, faultLines } = await import('./render-faults.mjs');
      faults = await renderFaults(cdp.send, sessionId, { root: `[data-dse-component="${group}"]`, widths, schemes: ['light', 'dark'], errors });
      faults.lines = faultLines(faults);
    } catch { /* the page was measured; this part is what is missing, and the lines say so by its absence */ }
    // Then use it, which until now only a composition got: the same checks the engine's own prototype canvas runs
    // (prototype-render.mjs), pointed at the box this page was drawn in. On a fresh draw, because the measurement
    // above lengthens text and releases the box's width, and a control is judged on the page as a person meets it.
    // The page as a person sees it, kept before anything clicks it: a control that leads somewhere takes the page
    // with it, and a picture taken afterwards is of wherever it went - on the run this came from, a 404.
    let interactions = null, pictures = [];
    // A reload answers before the old page is gone, so its ready flag is put down first: otherwise the wait below can
    // read the page being left, and the clicks land on one still drawing (on a slower machine, "nothing can be clicked").
    const reload = async () => {
      await cdp.send('Runtime.evaluate', { expression: 'window.__dseHarnessReady = false' }, sessionId).catch(() => null);
      await cdp.send('Page.reload', { ignoreCache: false }, sessionId);
    };
    try {
      await cdp.send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
      await reload();
      if (await waitForTrue(cdp.send, sessionId, 'window.__dseHarnessReady === true', { attempts: 600, intervalMs: 50, tolerateErrors: true })) {
        const { basename, join } = await import('node:path');
        const { OUT_DIR } = await import('./names.mjs');
        pictures = await keepPictures(cdp.send, sessionId, { out: join(ROOT, OUT_DIR, 'prototypes'), name: basename(file).replace(/\.[^.]+$/, ''), widths });
        await cdp.send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
        await reload();
        await waitForTrue(cdp.send, sessionId, 'window.__dseHarnessReady === true', { attempts: 600, intervalMs: 50, tolerateErrors: true });
        const box = `[data-dse-component="${group}"] [data-dse-case], [data-dse-component="${group}"]`;
        interactions = (await cdp.send('Runtime.evaluate', { expression: INTERACT_EXPRESSION(box), awaitPromise: true, returnByValue: true }, sessionId).catch(() => null))?.result?.value ?? null;
      }
    } catch { /* the page drew and was measured; how it works is what is missing, and the lines say so by its absence */ }
    return { widths: widths.map((w) => `${w.name} (${w.px}px)`), findings, lines: fitLines(findings), same, sameLines: sameDrawnLines(same), interactions, pictures, faults, thrown };
  } catch (e) { return { why: String(e.message).split('\n')[0] }; }
  finally { try { cdp?.close(); } catch { /* closed */ } try { browser?.kill(); } catch { /* gone */ } try { await h.close?.(); } catch { /* closed */ } }
}
