// control-center-render.mjs - the control center's own pages held to what only a drawn page shows, as a product's are.
//
// Prototypes and a product's built pages go through render-faults.mjs: a shadow or focus ring an ancestor cuts, content
// past a rounded corner, text over text, a font the browser stood in for, a scroll that traps the page, a page's end
// under a fixed bar, an error the page reports. The pages a team reads its system from went through none of it. Here
// each page its menu links to is opened by its own address, as a person opens it, and read at each width, light and
// dark (widths: the system's own breakpoints, a phone and a desktop added where it names none that narrow or wide;
// phone, tablet and desktop when it names none at all), with each check proved on its own planted fault first (render-faults.mjs prove): a check that missed its fault
// is said as not proved, and what it found is left out. On a component's page, the tokens its Playground lists behind
// its drawing are held to the tokens the drawing reads (playground-tokens.mjs).
//
//   checkPages(file, { chromePath, widths, schemes, pages, timeoutMs, tabs }) → { pages: [{ page, findings }], proved, missed, unread } or { why }
//   The pages are read a few at a time (tabs, PAGE_TABS), each in a window of its own that opened the page for itself:
//   the same pages, widths, schemes and checks as one after another, said in the menu's order.
//   Ten minutes by the clock in all (timeoutMs): a library of hundreds of components has as many pages, each read at
//   every width in light and dark, so the page's own pages are read first, then each component's until the time is up,
//   and those left are named as unread. A video player in a page is never loaded (BLOCKED_PLAYERS).
//   With memory (a file), each build starts with the component pages read longest ago and writes when it read each, so
//   a library too large for one build has every page read over a few, and none is never read.
//   The page is served over http, as the team opens it: from the disk Chrome does not let it read its own stylesheets,
//   and it then writes other colours for a theme than the published page does.
//   Each other theme the page offers (themes, all of them when not given) is read after the default one: every page of
//   the page's own and the first component's, since a component's page is one template, at the narrowest and the widest
//   width, light and dark. A fault the default theme has too is said once. Out of time, the pages left are counted.
//   The windows are shared out among the themes, and with memory each build starts with the theme and the pages read
//   longest ago: read a theme at a time from the first, a page with two themes never had its second one read (25
//   December 2026).
//   pageFaultLines(result)                                   → words for the build's output
import { foundationExpression, foundationLine, noteFoundations } from './foundation-pictures.mjs';
import { gridLine, noteGrid, readGrid } from './grid-pictures.mjs';
import { listLine, listsExpression, noteLists } from './page-lists.mjs';
import { MAP_READS, noteStructure, structureExpression, structureLine } from './page-structure.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { notePhone, readPhone } from './phone-page.mjs';
import { groundsReader, proveGrounds } from './page-grounds.mjs';
import { tokensExpression, tokenLine, noteTokens } from './playground-tokens.mjs';
import { drewNothing, drawnExpression, compareExpression, codeCases, drawnLine, drawnLines, noteDrawn } from './playground-drawn.mjs';
import { noteFired } from './check-fires.mjs';
import { BUSY } from './bidi.mjs';

// The addresses of the pages the menu offers, each a section the router draws (#status, #tokens, #c-button...), never a
// link of a component's own that a preview draws (a header's #main).
export const MENU_PAGES = `(() => [...new Set([...document.querySelectorAll('a[href^="#"]')]
  .filter((a) => a.closest('nav,aside,header,[role=navigation]') && !a.closest('.cc-main .pg-preview, .cc-main .pg-frame, .cc-main .pg-variants, .cc-main .pg-offstage, .cc-main .cc-thumb, .cc-main .cc-cgrid-stage, .cc-main .cc-showroom'))
  .map((a) => a.getAttribute('href')).filter((h) => /^#[A-Za-z][\\w-]*$/.test(h)))])()`;

// A value written into an expression the page runs, as a literal nothing in it can close or break out of.
const lit = (v) => JSON.stringify(v).replace(/[<>\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

// A page is drawn once its section is there and has a size.
const DRAWN = (id) => `(() => { const s = document.getElementById(${lit(id)}); if (!s) return false; const r = s.getBoundingClientRect(); return r.width > 0 && r.height > 0; })()`;

// DESIGN_SYSTEM_ENGINE_PAGES_MS: a test that builds a large library sets it lower, so the build fits a test's time.
export const PAGES_MS = Number(process.env.DESIGN_SYSTEM_ENGINE_PAGES_MS) || 10 * 60 * 1000;
// What the first page begun may take past the step's time: as long again, and never under a minute. It had no limit, and on
// a slow computer a large library's (29 MB for 203 components) took a step given 1 minute past 10, and its test past its 25
// (awkward-vue on Windows, 29 December 2026).
const FIRST_PAGE_MS = 60 * 1000;
// The page fits its title to the window 150ms after the last resize (38-about-a-page.js). Read sooner, as every width
// here is, the title stood as the width before left it: "Documentation" at a desktop's 48px on a phone, on two lines,
// which twice failed CI as words drawn over the card under it (13 and 15 December 2026) and passed when run again.
export const SIZED = 'window.__ccSized && window.__ccSized()';
// DESIGN_SYSTEM_ENGINE_PAGE_TABS: how many pages are read at a time, each in a window of its own. 1 reads one after another.
export const PAGE_TABS = Math.max(1, Math.floor(Number(process.env.DESIGN_SYSTEM_ENGINE_PAGE_TABS)) || 3);
// A page that took longer than this to open is read in one window, as before: it is a large library's (36 MB for 203
// components) or the computer is busy, and two more copies of it opening beside the first left a Windows runner with
// no answer from the page in 30 seconds (awkward-vue, 24 December 2026).
// One slow opening alone says little: the browser had just started and nothing of the page was kept yet. So one more window
// is opened, and timed: opened in time, the others follow; slow again, it is closed and the first reads on by itself.
export const QUICK_TO_OPEN_MS = 5000;
// A busy machine's browser may give no answer in the time a call has (BUSY). It is still there, so the step goes on: with
// nothing read yet the first page is begun again, this many goes in all, and after that a page with no answer is left for
// the next build. One lost answer once threw away every page the step had read (awkward-vue on Windows, 25 December 2026).
const GOES = 3;
export async function checkPages(file, { chromePath = null, widths = null, schemes = ['light', 'dark'], pages = null, timeoutMs = PAGES_MS, memory = null, drawCodes = null, tabs = PAGE_TABS, ended = null, spent = null, sends = null, themes = null, quickly = (ms) => ms < QUICK_TO_OPEN_MS } = {}) {
  const deadline = Date.now() + timeoutMs;
  // Whether the step is out of time. A test passes its own, to end the step at a place it chooses.
  ended ??= () => Date.now() > deadline;
  // Whether the first page is out of the time it has beyond that.
  spent ??= () => Date.now() > deadline + Math.max(timeoutMs, FIRST_PAGE_MS);
  if (typeof WebSocket === 'undefined') return { why: 'Node 22 or later is needed to drive Chrome' };
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue } = await import('./cdp.mjs');
  const { renderFaults, prove } = await import('./render-faults.mjs');
  const { screenWidths } = await import('./prototype-render.mjs');
  const chrome = chromePath ?? findChrome({ playwright: true });
  if (!chrome) return { why: 'Chrome not found (set CHROME_PATH)' };
  let browser = null, cdp = null, served = null;
  try {
    browser = await launchChrome(chrome, { tmpPrefix: 'dse-cc-pages-' });
    cdp = await connectCDP(browser.wsUrl);
    if (sends) cdp.send = sends(cdp.send);   // a test passes its own, to lose an answer at a place it chooses
    // What each window's page reported, kept by the window it came from.
    const said = new Map();
    const line = (t) => String(t ?? '').split('\n')[0];
    cdp.on?.('Runtime.exceptionThrown', (e, sid) => said.get(sid)?.push(line(e.exceptionDetails?.exception?.description ?? e.exceptionDetails?.text)));
    cdp.on?.('Runtime.consoleAPICalled', (e, sid) => { if (e.type === 'error') said.get(sid)?.push(line((e.args ?? []).map((a) => a.value ?? a.description ?? '').join(' '))); });
    const { BLOCKED_PLAYERS, themesOf, widthsOf } = await import('./control-center-bake.mjs');
    const { serveStatic } = await import('./storybook-stories.mjs');
    served = await serveStatic(dirname(file));
    const address = `${served.url}/${encodeURIComponent(basename(file))}`;
    const html = themes && widths ? '' : (await import('./control-center-files.mjs')).readPage(file);
    // The system's own breakpoints, as the page offers them: where its layout changes is where a fault shows.
    widths ??= screenWidths(widthsOf(html));
    themes ??= themesOf(html);
    themes = themes.filter((t) => t !== 'default');
    // A window with the page open in it. → { sessionId, errors, evalv } or null when the page never finished loading.
    const open = async (theme = null) => {
      const { sessionId, targetId } = await openPage(cdp.send, 'about:blank');
      const errors = [];
      said.set(sessionId, errors);
      await cdp.send('Network.enable', {}, sessionId).catch(() => {});
      await cdp.send('Network.setBlockedURLs', { urls: BLOCKED_PLAYERS }, sessionId).catch(() => {});
      await cdp.send('Page.navigate', { url: address + (theme ? `?brand=${encodeURIComponent(theme)}` : '') }, sessionId);
      if (!(await waitForTrue(cdp.send, sessionId, "document.readyState === 'complete'", { attempts: 600, intervalMs: 50, tolerateErrors: true }))) return null;
      const evalv = async (expression) => (await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId))?.result?.value;
      return { sessionId, targetId, errors, evalv };
    };
    const began = Date.now();
    const first = await open();
    if (!first) return { why: 'the page never finished loading' };
    const quick = quickly(Date.now() - began, 1);
    const proof = await prove(cdp.send), grounds = await proveGrounds(cdp.send);
    const menu = (await first.evalv(MENU_PAGES)) ?? [];
    const unread = [];
    // The page's own pages first, then each component's: a component's page is one template, drawn for each.
    const asked = (pages ? menu.filter((h) => pages.includes(h.slice(1))) : menu);
    const { read, inTheme } = readRead(memory);   // each page, and each page in each other theme
    // Never read first, then the one read longest ago; the menu's order among equals.
    const when = (h) => read[h.slice(1)] ?? '';
    const comps = asked.filter((h) => h.startsWith('#c-')).map((h, i) => [h, i]).sort((a, b) => (when(a[0]) < when(b[0]) ? -1 : when(a[0]) > when(b[0]) ? 1 : a[1] - b[1])).map(([h]) => h);
    const order = [...asked.filter((h) => !h.startsWith('#c-')), ...comps];
    const beside = Math.max(0, Math.min(Math.floor(tabs) || 1, order.length) - 1);
    let more = quick ? beside : 0;   // how many windows read beside the first
    const todo = order.map((_, i) => i);
    // Each page the address led to, by the place in the order of the first link to it: two menu links to one page are
    // read once, and the pages are said in the order one window alone would have read them.
    const slots = new Map(), where = new Map();
    // The step's time holds inside a page too. A large library's page (36 MB for 203 components) took minutes to read
    // on a Windows runner, and with the time looked at only between pages a step given 1 minute took 3 to 7 (24
    // December 2026). Past the time no further width, scheme or part of a page is read, and the page counts as not
    // read: the next build starts with it. The first page begun is read past the time too, for as
    // long again (FIRST_PAGE_MS), so a build reads one page at least wherever that is enough.
    let whole = true, again = false;
    // The narrowest and the widest width: what these faults turn on is the theme and the scheme, and the menu's two shapes.
    const ends = widths.length > 2 ? [widths[0], widths.at(-1)] : widths;
    // A page too slow to answer loses this one reading, said below, and never the step with every other page's.
    const slow = new Set();
    const groundsOf = (w, at) => {
      const reader = groundsReader(cdp.send, w.sessionId, { root: `#${CSS_ESCAPE(at)}` });
      return {
        also: async (width, scheme) => {
          if (slow.has(at) || !ends.includes(width)) return;
          try { await reader.at(width, scheme); } catch (e) { if (!BUSY.test(String(e?.message))) throw e; slow.add(at); }
        },
        found: () => reader.found().filter((f) => grounds.proved.has(f.kind)),
      };
    };
    const readIn = async (w) => {
      let prevComp = null;
      while (todo.length) {
        const i = w.on = todo.shift(), hash = order[i], id = hash.slice(1);
        if (!again && ended()) { unread.push([i, id]); continue; }
        again = false;
        w.errors.length = 0;
        await w.evalv(`location.hash = ${lit(hash)}`);
        // The router may write the address over (an old name to its new one): the page drawn is the one the address says.
        await waitForTrue(cdp.send, w.sessionId, `(() => { const id = (location.hash || '#').slice(1).split(/[/?]/)[0]; return ${DRAWN('__ID__').replace('"__ID__"', 'id')}; })()`, { attempts: 200, intervalMs: 50, tolerateErrors: true });
        await new Promise((r) => setTimeout(r, 300));   // its transitions settle, so a box is read where it ends up
        const at = (await w.evalv("(location.hash || '#').slice(1).split(/[/?]/)[0]")) || id;
        // The component page read before this one is let go: kept, each page read would be slower than the last.
        if (prevComp && prevComp !== at) await w.evalv(`window.__ccLetGo && window.__ccLetGo(${lit(prevComp)})`);
        prevComp = at.startsWith('c-') ? at : null;
        const had = slots.get(at);
        if (had) { had.i = Math.min(had.i, i); continue; }   // two menu links to one page: read once
        const slot = { i, page: at, findings: [], play: null };
        slots.set(at, slot);
        where.set(at, w);
        const must = whole, late = must ? spent : ended;
        whole = false;
        const left = () => { slots.delete(at); where.delete(at); unread.push([i, id]); };
        const ground = groundsOf(w, at);
        const r = await renderFaults(cdp.send, w.sessionId, { root: `#${CSS_ESCAPE(at)}`, widths, schemes, errors: [...w.errors], proof, details: false, sized: SIZED, late, also: ground.also });
        if (r.cut || ((must || at.startsWith('c-')) && late())) { left(); continue; }
        // A component's page: the tokens its Playground lists behind its drawing, held to the tokens the drawing reads.
        const tokens = at.startsWith('c-') ? ((await w.evalv(tokensExpression(at)))?.findings ?? []).map((f) => ({ ...f, says: tokenLine(f) })) : [];
        // Its Playground: each option set, two set together, and the code it writes for what it shows (playground-drawn.mjs).
        if (at.startsWith('c-') && late()) { left(); continue; }
        const play = at.startsWith('c-') ? await w.evalv(drawnExpression(at)) : null;
        if (play) slot.play = { ...play, page: at };
        // The page's own structure, and on the Components page every picture of its grid (page-structure.mjs, grid-pictures.mjs).
        const held = await heldPage(cdp.send, w, at, widths, waitForTrue);
        slot.alone = held.alone;
        slot.findings = [...r.findings, ...ground.found(), ...held.findings, ...tokens, ...(play?.findings ?? []).map((f) => ({ ...f, says: drawnLine(f) }))];
        slot.done = true;
        read[id] = read[at] = new Date().toISOString();
      }
    };
    // The other themes, the windows shared out among them, each theme's pages read longest ago first.
    const readThemes = async () => {
      const own = [...slots.values()].filter((x) => x.done).sort((a, b) => a.i - b.i);
      const ids = [...own.filter((x) => !x.page.startsWith('c-')), ...own.filter((x) => x.page.startsWith('c-')).slice(0, 1)];
      const res = { read: [], left: [] };
      if (!ids.length) return res;
      const seen = (theme, slot) => inTheme[theme]?.[themeKey(slot.page)] ?? '';
      const oldest = (of) => (a, b) => (of(a) < of(b) ? -1 : of(a) > of(b) ? 1 : 0);
      const turns = themes.map((theme) => ({ theme, jobs: [...ids].sort(oldest((x) => seen(theme, x))), last: ids.map((x) => seen(theme, x)).sort().at(-1), unfinished: 0, windows: 0, lost: false, again: new Set() }));
      // The theme the fewest windows are on, then the one read longest ago.
      const next = () => turns.filter((t) => t.jobs.length && !t.lost).sort((a, b) => a.windows - b.windows || oldest((t) => t.last)(a, b))[0];
      const readTurn = async (turn) => {
        const { theme, jobs } = turn, w = await open(theme);
        if (!w) { turn.lost = true; return; }
        try { await readPages(turn, w); } catch (e) {
          if (!BUSY.test(String(e?.message)) || !w.on || turn.again.has(w.on)) throw e;
          turn.again.add(w.on);
          turn.unfinished--;
          jobs.unshift(w.on);
        }
      };
      const readPages = async (turn, w) => {
        const { theme, jobs } = turn;
        while (jobs.length && !ended()) {
          const slot = w.on = jobs.shift(), at = slot.page;
          turn.unfinished++;   // until it is read whole
          w.errors.length = 0;
          await w.evalv(`location.hash = ${lit('#' + at)}`);
          await waitForTrue(cdp.send, w.sessionId, DRAWN(at), { attempts: 200, intervalMs: 50, tolerateErrors: true });
          await new Promise((r) => setTimeout(r, 300));
          const ground = groundsOf(w, at);
          const r = await renderFaults(cdp.send, w.sessionId, { root: `#${CSS_ESCAPE(at)}`, widths: ends, schemes, errors: [...w.errors], proof, details: false, sized: SIZED, late: ended, also: ground.also });
          if (r.cut) return;
          const same = (f) => `${f.kind}|${f.where}|${f.variable ?? f.with ?? f.in ?? f.family ?? f.text ?? ''}`;
          const had = new Set(slot.findings.map(same));
          for (const f of [...r.findings, ...ground.found()]) if (!had.has(same(f))) slot.findings.push({ ...f, theme });
          turn.unfinished--;
          w.on = null;
          (inTheme[theme] ??= {})[themeKey(at)] = new Date().toISOString();
        }
      };
      // A page with no answer is read again once, in a new window. With none again it is left unread in this theme, said
      // below, and what the others found is kept.
      const one = async () => {
        for (let turn = next(); turn && !ended(); turn = next()) {
          turn.windows++;
          try { await readTurn(turn); } catch (e) { if (!BUSY.test(String(e?.message))) throw e; turn.lost = true; }
          turn.windows--;
        }
      };
      await Promise.all(Array.from({ length: Math.min(more + 1, themes.length * ids.length) }, one));
      for (const { theme, jobs, unfinished } of turns) {
        const left = jobs.length + unfinished;
        if (left) res.left.push({ theme, pages: left }); else res.read.push(theme);
      }
      // When every page had last been read in every theme, once each has been.
      const times = turns.flatMap((t) => ids.map((x) => seen(t.theme, x))).sort();
      if (res.left.length && times[0]) res.since = times[0];
      return res;
    };
    // The first window starts on the pages at once. Each other window joins once the page has loaded in it: a large
    // library's page takes a good part of the step's time to open, and waiting for three before the first page was
    // read left none read at all (awkward-vue on Windows, 24 December 2026). One that never loads, or loads after the
    // last page was taken, is left out.
    // A window that joined and then failed gives the page it was on back, and the first window reads it: what the
    // others add is time, never a page left out or a step that fails where one window would have read them all.
    const joined = [];
    const giveBack = (w) => { for (const [at, x] of slots) if (x.i === w.on && !x.done) slots.delete(at); todo.unshift(w.on); };
    const joins = (w) => { if (w && todo.length) joined.push(readIn(w).catch(() => giveBack(w))); };
    const openMore = (n) => { for (let k = 0; k < n; k++) open().then(joins, () => {}); };
    if (more) openMore(more);
    else if (beside) {
      const at = Date.now();
      open().then((w) => {
        if (!w) return;
        if (!quickly(Date.now() - at, 2)) return cdp.send('Target.closeTarget', { targetId: w.targetId }).catch(() => {});
        more = beside; joins(w); openMore(more - 1);
      }, () => {});
    }
    let goes = 1;
    do {
      try { await readIn(first); } catch (e) {
        if (!BUSY.test(String(e?.message))) throw e;
        giveBack(first);
        if (goes < GOES && ![...slots.values()].some((x) => x.done)) { goes++; whole = again = true; }
        else { const i = todo.shift(); unread.push([i, order[i].slice(1)]); }
      }
      await Promise.all(joined);
    } while (todo.length);
    const inThemes = await readThemes();
    const done = [...slots.values()].filter((x) => x.done).sort((a, b) => a.i - b.i);
    const out = done.map((x) => ({ page: x.page, findings: x.findings, ...(x.alone?.length ? { alone: x.alone } : {}) })), played = done.filter((x) => x.play).map((x) => x.play);
    unread.sort((a, b) => a[0] - b[0]);
    for (let k = 0; k < unread.length; k++) unread[k] = unread[k][1];
    // The code each Playground wrote, drawn by the project's own framework in one go, and held to the preview it stood by.
    const drawn = await drawnAgain(played, drawCodes, (page) => where.get(page).evalv, out);
    writeRead(memory, read, inTheme, asked.map((h) => h.slice(1)), themes);
    // When every component page had last been read: the oldest of them, once each has been read at least once.
    const compIds = comps.map((h) => h.slice(1));
    const roundSince = unread.length && compIds.length && compIds.every((id) => read[id]) ? compIds.map((id) => read[id]).sort()[0] : null;
    // What the pages read this round found, counted (check-fires.mjs): the Playground's tokens only where a component's page was read.
    const found = out.flatMap((p) => p.findings);
    if (out.length) noteFired('control-center-render.mjs', found);
    if (out.length) { noteStructure(found); noteLists(found); }
    if (out.length && widths.some((x) => x.px < 720)) notePhone(found);
    if (out.some((p) => p.page === 'components')) noteGrid(found);
    if (out.some((p) => foundationExpression(p.page))) noteFoundations(found);
    noteTokens(found, out.some((p) => p.page.startsWith('c-')));
    noteDrawn(found, played.length > 0);
    if (played.length) noteFired('playground-check.mjs', found, { kinds: ['option-not-drawn', 'same-drawing'] });
    return { pages: out, played, drawn, proved: [...proof.proved, ...grounds.proved], missed: [...proof.missed, ...grounds.missed], themes: inThemes, slow: [...slow], unread, roundSince, minutes: Math.round(timeoutMs / 60000), widths: widths.map((w) => (String(w.name).includes(String(w.px)) ? String(w.name) : `${w.name} (${w.px}px)`)) };
  } catch (e) {
    return { why: String(e.message).split('\n')[0] };
  } finally {
    try { cdp?.close(); } catch { /* closed */ }
    try { browser?.kill(); } catch { /* gone */ }
    served?.close();
  }
}

// A page held to the structure it has on every system, at the widest screen, where every part of it shows. → { findings, alone }
async function heldPage(send, w, at, widths, waitForTrue) {
  const wide = Math.max(...widths.map((x) => x.px)), out = [];
  await send('Emulation.setDeviceMetricsOverride', { width: wide, height: 900, deviceScaleFactor: 1, mobile: false }, w.sessionId);
  await w.evalv('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
  out.push(...((await w.evalv(structureExpression(at))) ?? []).map((f) => ({ ...f, says: structureLine(f) })));
  if (at === 'tokens') out.push(...((await w.evalv(MAP_READS)) ?? []).map((f) => ({ ...f, says: structureLine(f) })));
  if (listsExpression(at)) out.push(...((await w.evalv(listsExpression(at))) ?? []).map((f) => ({ ...f, says: listLine(f) })));
  if (foundationExpression(at)) out.push(...((await w.evalv(foundationExpression(at))) ?? []).map((f) => ({ ...f, says: foundationLine(f) })));
  const grid = at === 'components' ? await readGrid(send, w.sessionId, { waitForTrue }) : null;
  if (grid) out.push(...grid.findings.map((f) => ({ ...f, says: gridLine(f) })));
  if (widths.some((x) => x.px < 720)) out.push(...(await readPhone(send, w, at)));   // as a phone shows it (phone-page.mjs)
  return { findings: out, alone: grid?.alone ?? [] };
}

// Each tag the Playgrounds wrote, as a case of its own component for the project's build to draw, what came back held to
// the preview it was written beside, in the window that read its page and so kept that preview. → { components, codes, unread, why }
const NOTHING_DRAWN = 'its own build drew nothing from it';
export async function drawnAgain(played, drawCodes, evalFor, out) {
  const by = {}, unread = [], res = { components: 0, codes: 0, unread, why: null };
  for (const p of played) {
    if (!p.codes?.length) continue;
    const r = codeCases(p.codes, p.syntax, p.needs ?? null);
    unread.push(...r.unread.map((u) => ({ ...u, component: p.name })));
    // A prop written twice is the code's own fault, said once for the component, whether a build draws it or not.
    const twice = r.unread.find((u) => u.twice), fault = twice && { kind: 'code-not-as-drawn', control: twice.label, twice: twice.twice };
    if (fault) out.find((x) => x.page === p.page)?.findings.push({ ...fault, says: drawnLine(fault) });
    if (r.cases.length) by[p.name] = r.cases;
  }
  res.asked = Object.keys(by);
  if (!Object.keys(by).length) return res;
  if (!drawCodes) return { ...res, why: 'this run has no build of the project to draw it with' };
  let r; try { r = await drawCodes(by); } catch (e) { return { ...res, why: String(e.message).split('\n')[0] }; }
  // A few at a time, so a component with large drawings fits the browser's messages.
  const held = async (p, got) => { const found = []; for (let i = 0; i < got.length; i += 10) found.push(...((await evalFor(p.page)(compareExpression(p.name, got.slice(i, i + 10).map((c) => [c.label, c.markup])))) ?? [])); return found; };
  const off = [];
  for (const p of played) {
    if (!by[p.name]) continue;
    const got = r.cases?.[p.name] ?? [];
    // Its tag says a prop its type asks for and the preview was drawn without: nothing drawn from it is not the code's fault.
    const needs = by[p.name].filter((c) => (c.passed || c.holes) && !got.some((g) => g.label === c.label));
    unread.push(...needs.map((c) => ({ label: c.label, why: `it needs what only the product has, and its example gives none (${[...(c.holes ?? []), ...(c.passed ?? [])].slice(0, 3).join(', ')})`, component: p.name })));
    if (!got.length && needs.length === by[p.name].length) { res.asked = res.asked.filter((n) => n !== p.name); continue; }
    const why = r.why?.[p.name];
    if (!got.length && why && why !== NOTHING_DRAWN) { res.why ??= why; continue; }
    res.components++; res.codes += got.length;
    const found = await held(p, got);
    // One the component drew nothing from is said as what it is: the code draws nothing.
    for (const c of by[p.name]) if (!c.passed && !c.holes && !got.some((g) => g.label === c.label)) found.push(drewNothing(c.label));
    if (found.length) off.push({ p, found });
  }
  // Drawn once more, only those that differed: a computer busy for a moment measures its words before their font is there,
  // or its row before its room is. What differs both times is the code's.
  let again = null; if (off.length) try { again = await drawCodes(Object.fromEntries(off.map(({ p, found }) => [p.name, by[p.name].filter((c) => found.some((f) => f.control === c.label))])), { fresh: true }); } catch { /* the first look stands */ }
  for (const { p, found } of off) {
    const got = again?.cases?.[p.name] ?? [], now = got.length ? await held(p, got) : [];
    const still = found.filter((f) => !got.some((c) => c.label === f.control) || now.some((x) => x.control === f.control));
    out.find((x) => x.page === p.page)?.findings.push(...still.map((f) => ({ ...f, says: drawnLine(f) })));
  }
  return res;
}

// The pages read, and when, kept between builds, and the same for each other theme; a page or a theme no longer there is
// let go. The one component's page a theme is read on differs between builds, so it is kept as the template it is.
const themeKey = (id) => (id.startsWith('c-') ? 'c-' : id);
function readRead(memory) {
  let kept = {};
  if (memory) try { kept = JSON.parse(readFileSync(memory, 'utf8')) ?? {}; } catch { /* none kept */ }
  return { read: { ...kept.read }, inTheme: { ...kept.themes } };
}
function writeRead(memory, read, inTheme, ids, themes) {
  if (!memory) return;
  const keep = (from, keys) => Object.fromEntries(keys.filter((k) => from?.[k]).map((k) => [k, from[k]]));
  const inThemes = Object.fromEntries(themes.filter((t) => inTheme[t]).map((t) => [t, keep(inTheme[t], [...new Set(ids.map(themeKey))])]));
  try { mkdirSync(dirname(memory), { recursive: true }); writeFileSync(memory, JSON.stringify({ read: keep(read, ids), themes: inThemes }, null, 1) + '\n'); } catch { /* the next build starts from the top */ }
}

// An id as a selector: the router's ids are words and dashes, anything else is escaped.
const CSS_ESCAPE = (id) => String(id).replace(/[^\w-]/g, (c) => `\\${c}`);

export async function pageFaultLines(result) {
  if (!result) return [];
  if (result.why) return [`   The control center's own pages were not drawn and read: ${result.why}.`];
  const { faultLine, unreachedFonts } = await import('./render-faults.mjs');
  const bad = result.pages.filter((p) => p.findings.length), n = bad.reduce((s, p) => s + p.findings.length, 0);
  const total = result.pages.length + (result.unread?.length ?? 0);
  if (!result.pages.length) return [`⚠️  None of the control center's ${total} page${total === 1 ? '' : 's'} read: the ${result.minutes} minute${result.minutes === 1 ? '' : 's'} this step has ran out first. The next build starts with them.`];
  const lines = [`${n ? '⚠️ ' : '✅'} The control center's own ${result.pages.length}${result.pages.length < total ? ` of ${total}` : ''} page${total === 1 ? '' : 's'}, drawn at ${result.widths.join(', ')} in light and dark${result.themes?.read.length ? `, and in ${result.themes.read.length} other theme${result.themes.read.length === 1 ? '' : 's'}` : ''}: ${n ? `${n} fault${n === 1 ? '' : 's'} only a drawn page shows, on ${bad.map((p) => `#${p.page}`).join(', ')}` : 'nothing cut, spilled, overlapping, stood in for or trapped, and each page whole'}.`];
  for (const p of bad) { for (const f of p.findings.slice(0, 5)) lines.push(`   #${p.page}${f.theme ? `, theme ${f.theme}` : ''}: ${faultLine(f)}`); if (p.findings.length > 5) lines.push(`   #${p.page}: and ${p.findings.length - 5} more.`); }
  for (const p of result.pages) if (p.alone?.length) lines.push(`   ${p.alone.length} component${p.alone.length === 1 ? ' shows' : 's show'} nothing on ${p.alone.length === 1 ? 'its' : 'their'} own, no fault, and ${p.alone.length === 1 ? 'its picture says' : 'their pictures say'} so: ${p.alone.slice(0, 8).join(', ')}${p.alone.length > 8 ? ', …' : ''}.`);
  if (result.played?.length) lines.push(...drawnLines(result.played, { unread: result.unread.filter((p) => p.startsWith('c-')).length, drawn: result.drawn }));
  if (result.unread?.length) {
    // The page's own pages are read first, so any of them left is said apart from the components' pages.
    const own = result.unread.filter((p) => !p.startsWith('c-')), comps = result.unread.length - own.length;
    const parts = [...(own.length ? [`${own.length} of the page's own (${own.slice(0, 3).join(', ')}${own.length > 3 ? ', …' : ''})`] : []), ...(comps ? [`${comps} component page${comps === 1 ? '' : 's'}`] : [])];
    lines.push(`   Not read in the ${result.minutes} minute${result.minutes === 1 ? '' : 's'} this step has: ${parts.join(' and ')}.${comps ? ' The next build starts with them.' : ''}${result.roundSince ? ` Every component page has been read since ${result.roundSince.slice(0, 10)}.` : ''}`);
  }
  if (result.themes?.left.length) lines.push(`   Not read in every theme: ${result.themes.left.map((t) => `${t.pages} page${t.pages === 1 ? '' : 's'} in ${t.theme}`).join(', ')}. The time this step has ran out first, and the next build starts with them.${result.themes.since ? ` Every page has been read in every theme since ${result.themes.since.slice(0, 10)}.` : ''}`);
  if (result.slow?.length) lines.push(`   Too slow to answer, so not read for what is see-through or has no value: ${result.slow.map((p) => `#${p}`).join(', ')}.`);
  for (const [host, families] of unreachedFonts) lines.push(`   ${host} could not be reached, so whether ${[...families].join(' and ')} ${families.size === 1 ? 'is' : 'are'} drawn was not judged.`);
  if (result.missed?.length) lines.push(`   Not proved on this run, so not read: ${result.missed.join(', ')} (each missed its own planted fault).`);
  return lines;
}
