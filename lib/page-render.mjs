// page-render.mjs - a prototype page in the project's own code, drawn and tried as a person would meet it: at a phone's,
// a tablet's and a desktop's width (Figma's breakpoints when it has them), with its words as written and 40% longer (as
// a translation makes them). What runs past the screen's edge, is cut, spills out of its box, wraps inside a control,
// or is smaller than 24px to tap on a phone is said, with the words it is about. Then what only the drawn page shows,
// light and dark (render-faults.mjs): cut shadows and focus rings, a corner something spills past, text over text, a
// font the browser stood in for, a scroll that traps the page, the page's end under a fixed bar, and its errors.
//
// The page is drawn by the harness the system's own components are drawn with: a Vue page by the project's own build
// (vue-harness.mjs, as a Showroom screen), a React page by its own React (react-harness.mjs), else the stand-in, an
// Angular page by its own Angular (angular-harness.mjs), and a Lit page or a plain custom element by its own Lit
// (lit-harness.mjs).
// A page it cannot draw (another framework, a build that is missing, a page that throws) says why: nothing is guessed.
import { PAGE_VISUAL_EXPRESSION, pageVisualFindings } from './prototype-visual.mjs';
import { WIDTH_FACTS_JS, sameDrawn, sameDrawnLines } from './width-facts.mjs';
import { join, resolve } from 'node:path';
import { OUT_DIR } from './names.mjs';
import { screenWidths, widthSaid, fitFindings, fitLines, INTERACT_EXPRESSION, OUT_OF_SIGHT_JS, STILL_JS } from './prototype-render.mjs';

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

const ONE_CASE = (group) => `[...document.querySelectorAll('[data-dse-component="${group}"] [data-dse-case]')].slice(1).forEach((c) => { c.style.setProperty('display', 'none', 'important'); })`;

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
    const longerText = (t) => { const core = t.trim(); if (!core || /^\\p{Lu}{1,3}$/u.test(core) || /^(?:\\S+\\.[a-z][a-z0-9]{1,4}|\\S+@\\S+|\\p{L}{0,3}[^\\p{L}]*\\d[^\\p{L}]*\\p{L}{0,3})$/iu.test(core)) return t; return t.replace(core, core + ' ' + 'ẋ'.repeat(Math.max(2, Math.ceil(core.length * 0.4)))); };
    for (const n of texts()) { orig.set(n, n.textContent); n.textContent = longerText(n.textContent); }
  }
  await frame(); await (${STILL_JS})();
  const out = [], outOfSight = ${OUT_OF_SIGHT_JS}, unseen = (e) => outOfSight(e, box);
  const nameOf = (e) => { for (let a = e; a && a !== box; a = a.parentElement) { const c = [...a.classList].find((x) => !/^(dse-|v-|router-)/.test(x)); if (c) return '.' + c; } return e.tagName.toLowerCase(); };
  const say = (n) => (orig.get(n) ?? n.textContent).trim().replace(/\\s+/g, ' ').slice(0, 60);
  const vw = document.documentElement.clientWidth;
  const scrolls = (e) => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const cs = getComputedStyle(a); if (/auto|scroll|hidden|clip/.test(cs.overflowX) && a.getBoundingClientRect().right <= vw + 1) return true; } return false; };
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
    else if (lines > 1 && el.closest(CONTROL) && box.contains(el.closest(CONTROL))) out.push({ kind: 'wraps', path: nameOf(el), component: nameOf(el), text: say(n), lines });
  }
  if (${phone ? 'true' : 'false'}) for (const t of box.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=option], [role=link]')) {
    const b = t.getBoundingClientRect(); if (!b.width || !b.height || (b.width <= 2 && b.height <= 2) || (t.parentElement && unseen(t.parentElement))) continue;   // a control faded out over its own drawn box is still tapped
    const lab = t.closest('label'), lb = lab ? lab.getBoundingClientRect() : null;
    const w = Math.max(b.width, lb ? lb.width : 0), h = Math.max(b.height, lb ? lb.height : 0);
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
export async function keepPictures(send, sessionId, { out, name, widths, gaps = false }) {
  const { mkdirSync, writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const kept = [];
  try { mkdirSync(out, { recursive: true }); } catch { /* said below by what is missing */ }
  for (const w of widths) {
    try {
      await send('Emulation.setDeviceMetricsOverride', { width: w.px, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
      if (gaps) await send('Runtime.evaluate', { expression: SHOW_GAPS, returnByValue: true }, sessionId);
      // A menu that opens as the screen widens is pictured open, never half way.
      await send('Runtime.evaluate', { expression: `new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))).then(${STILL_JS})`, awaitPromise: true, returnByValue: true }, sessionId).catch(() => null);
      const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }, sessionId);
      if (!shot?.data) continue;
      const file = join(out, `${name}${gaps ? '-gaps' : ''}@${w.name.toLowerCase().replace(/[^a-z0-9]+/g, '')}.png`);
      writeFileSync(file, Buffer.from(shot.data, 'base64'));
      kept.push(file);
    } catch { /* one width missing is not the run */ }
  }
  return kept;
}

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

async function drawAndStress(ROOT, cfg, file, { breakpoints = [], chromePath = null, components = {} } = {}) {
  const abs = resolve(ROOT, file);
  // An Angular page, a Lit page or a plain custom element is told by its class, as the rest of the engine tells them.
  let kind = null;
  if (/\.(m?js|ts)$/i.test(file)) { try { kind = (await import('./class-components.mjs')).classKind(abs, (await import('node:fs')).readFileSync(abs, 'utf8')); } catch { /* unread: said below */ } }
  const syntax = /\.vue$/i.test(file) ? 'vue' : /\.(jsx|tsx)$/i.test(file) ? 'react' : kind === 'angular' ? 'angular' : kind === 'lit' || kind === 'web component' ? 'lit' : null;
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
    else h = await reactPage(ROOT, cfg, group, abs);
  } catch (e) { return { why: `the page could not be served (${String(e.message).split('\n')[0]})` }; }
  if (!h?.url) return { why: h?.why ?? 'the page could not be served' };
  let browser = null, cdp = null;
  try {
    browser = await launchChrome(chrome, { tmpPrefix: 'dse-page-' });
    cdp = await connectCDP(browser.wsUrl);
    // The engine's own server says when its live reload does not connect: that is no error of the page.
    const errors = { push: (e) => { if (!/^\[vite\]|Vite server: |WebSocket closed without opened|WebSocket connection to 'wss?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])/.test(e)) kept.push(e); } }, kept = [];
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
    // threw: the page itself does not draw, which is the page's to fix, and no reading of it can stand.
    // A function a component calls as it draws, never marked as needed in its own code: said by the component's name.
    const called = /it calls ([\w$]+)\(\) as it draws/.exec(why ?? '')?.[1], whose = called ? Object.values(components).filter((c) => /function/i.test(String(c?.props?.[called]?.type ?? ''))).map((c) => c.name) : [];
    if (whose.length) return { threw: true, why: `${whose.join(' or ')} needs its ${called} and was not given it: it calls it as it draws, though its own code does not mark it as required. Give it a function (${called}), or use a component that asks for less` };
    if (why) return { threw: true, why: `the page, or a component on it, threw as it drew (${String(why).slice(0, 200)}): ${/does not provide an export|Failed to resolve|Cannot find (?:module|package)|did not load|could not be resolved|is not (?:installed|there)/i.test(why) ? 'a file it imports is not there, or is not what the page asks of it' : 'its data is probably not what a component reads'}` };
    const bare = () => cdp.send('Runtime.evaluate', { expression: BARE_FRAME }, sessionId).catch(() => null);
    await bare();
    const widths = screenWidths(breakpoints);
    const phone = Math.min(...widths.map((w) => w.px));
    const raw = [], widthFacts = [];
    for (const w of widths) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: w.px, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);   // the width alone: a phone's layout viewport would lay it out 980px wide
      const wf = (await cdp.send('Runtime.evaluate', { expression: WIDTH_FACTS_JS(`[data-dse-component="${group}"]`), returnByValue: true }, sessionId).catch(() => null))?.result?.value;
      if (wf) widthFacts.push({ ...wf, name: widthSaid(w), px: w.px });
      for (const longer of [false, true]) {
        const r = (await cdp.send('Runtime.evaluate', { expression: STRESS_EXPRESSION(group, longer, w.px === phone), returnByValue: true, awaitPromise: true }, sessionId)).result?.value;
        if (r?.why) return { why: r.why };
        raw.push({ state: 'default', width: widthSaid(w), longer, issues: r?.issues ?? [] });
      }
    }
    const findings = fitFindings(raw);
    const same = sameDrawn(widthFacts);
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
      await reload();
      if (await waitForTrue(cdp.send, sessionId, 'window.__dseHarnessReady === true', { attempts: 600, intervalMs: 50, tolerateErrors: true })) {
        const { basename, join } = await import('node:path');
        const { OUT_DIR } = await import('./names.mjs');
        await bare();
        // A page that takes a prop (loading) is drawn once for each value, one under the other: measured all, and pictured
        // as one page. A picture of both read as a page that says everything twice.
        await cdp.send('Runtime.evaluate', { expression: ONE_CASE(group) }, sessionId).catch(() => null);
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
        await bare(); await cdp.send('Runtime.evaluate', { expression: ONE_CASE(group) }, sessionId).catch(() => null);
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
        interactions = (await cdp.send('Runtime.evaluate', { expression: INTERACT_EXPRESSION(box), awaitPromise: true, returnByValue: true }, sessionId).catch(() => null))?.result?.value ?? null;
      }
    } catch { /* the page drew and was measured; how it works is what is missing, and the lines say so by its absence */ }
    return { widths: widths.map((w) => widthSaid(w)), findings, lines: fitLines(findings), same, sameLines: sameDrawnLines(same), interactions, pictures, faults, visual };
  } catch (e) { return { why: String(e.message).split('\n')[0] }; }
  finally { try { cdp?.close(); } catch { /* closed */ } try { browser?.kill(); } catch { /* gone */ } try { await h.close?.(); } catch { /* closed */ } }
}
