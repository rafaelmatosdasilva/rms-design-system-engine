// Every page keeps its title at the top as it scrolls, and its filters right under it (the owner's rule, 27 December
// 2026: the token map's were the one line of filters that went up with the page). Held twice: in the styles, where no
// page may set another position for either, and on the drawn pages, each of the menu's own at three widths, the
// Tokens page as its table and as its map.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fixtureProject, budget } from './helpers.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });

// The rules that take a page's title or its filters off the top: the last part of the selector is one of the two, and
// it is given a position that is not sticky. What stands inside them, and what is drawn on them, is not the bar itself.
const unstuck = (css) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .filter(([, , body]) => /(?:^|;)\s*position\s*:(?!\s*sticky)/.test(body))
  .flatMap(([, sel]) => sel.split(/,(?![^(]*\))/).map((x) => x.trim()))
  .filter((x) => {
    let bare = x, was; do { was = bare; bare = bare.replace(/:(?:not|has|where|is)\((?:[^()]*)\)/g, (m) => (m.startsWith(':is(') ? m.slice(4, -1).split(',').join('|') : '')); } while (bare !== was);
    const last = bare.trim().split(/\s*[>+~]\s*|\s+/).at(-1), parent = bare.trim().split(/\s*[>+~]\s*|\s+/).at(-2) ?? '';
    return !/::/.test(last) && (/\.cc-todo-head(?![\w-])/.test(last) || (/(?:^|\|)h2(?![\w-])/.test(last) && /\.cc-section|#[a-z]/.test(parent)));
  });

test('no style takes a page\'s title or its filters off the top', () => {
  const DIR = join(ENGINE, 'templates', 'control-center', 'css');
  const found = readdirSync(DIR).filter((f) => f.endsWith('.css')).flatMap((f) => unstuck(readFileSync(join(DIR, f), 'utf8')).map((s) => `${f}: ${s}`));
  assert.deepEqual(found, [], 'a page\'s title and filters stay sticky (09-component-playground.css)');
  // Proved on rules that do, the one the token map had among them, and quiet on those that do not.
  for (const bad of ['#tokens .cc-tk-main:has(> .cc-tk-map:not([hidden])) > .cc-todo-head:not(#x) { position: relative; top: auto; }', '.cc-section > h2 { position: static; }', '@media (max-width: 9px) { .cc-todo-head { color: red; position: absolute } }', '#tokens:has(.a:not([hidden])) > h2:not(#x) { position: relative; }']) assert.equal(unstuck(bad).length, 1, bad);
  for (const ok of ['.cc-section > h2, .cc-todo-head { position: sticky; }', '.cc-section > h2 > .cc-section-actions { position: static; }', '.cc-todo-head .cc-todo-sum { position: static; }', '.cc-todo-head::before { position: absolute; }', '.cc-todo-head { background-position: 0 0; }']) assert.deepEqual(unstuck(ok), [], ok);
});

// A value written into the code the page runs, with what could end the string or the script escaped.
const asCode = (v) => JSON.stringify(v).replace(/[<>/\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const faultsOf = ({ title, bar, scrolled }) => {
  if (!title) return [];   // a page that draws its own head
  const kept = [...(title.sticky ? [] : ['its title is not kept']), ...(!bar || bar.sticky ? [] : ['its filters are not kept'])];
  if (scrolled < 60) return kept;   // too short to scroll its title to the top
  if (Math.abs(title.at) > 1 || !title.seen) kept.push('its title is not at the top');
  if (bar && bar.moved > 0 && (bar.at < title.foot - 2 || !bar.seen)) kept.push('its filters go under the title');
  return kept;
};

test('on every page the title stays at the top and the filters right under it as it scrolls', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(300000) }, async () => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'cc-sticky-head-');
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(250000), env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const url = pathToFileURL(join(dir, '.design-system-engine-out', 'control-center', 'index.html')).href;
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cc-sticky-head-' });
  const { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    const run = async (expression) => { const x = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!x.exceptionDetails, x.exceptionDetails?.exception?.description); return x.result.value; };
    const until = async (expression, said) => assert.equal(await waitForTrue(send, sessionId, expression, { attempts: 200, intervalMs: 50 }), true, said);
    // A page is scrolled to its foot, then read: where its title and its filters stand, and what is drawn at each.
    const read = () => run(`(async () => {
      const s = document.querySelector('#cc-main > section:not([hidden])'), frames = async (n) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); };
      const shown = (e) => !!e && !!e.offsetParent && e.offsetHeight > 0, h = s.querySelector(':scope > h2'), bar = [...s.querySelectorAll('.cc-todo-head')].find(shown);
      window.scrollTo(0, 0); await frames(3);
      const box = (e) => e.getBoundingClientRect(), from = bar ? box(bar).top : 0;
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }); await frames(4);
      const seen = (e) => { const w = [...e.querySelectorAll('.cc-title-words, .cc-chip, button')].find(shown) || e, b = box(w), on = document.elementFromPoint(b.left + Math.min(8, b.width / 2), b.top + b.height / 2); return !!on && e.contains(on); };
      return { id: s.id, scrolled: Math.round(scrollY), title: shown(h) && { at: Math.round(box(h).top), foot: Math.round(box(h).bottom), sticky: getComputedStyle(h).position === 'sticky', seen: seen(h) }, bar: !!bar && { at: Math.round(box(bar).top), moved: Math.round(from - box(bar).top), sticky: getComputedStyle(bar).position === 'sticky', seen: seen(bar) } };
    })()`);
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 640, deviceScaleFactor: 1, mobile: false }, sessionId);
    await send('Page.navigate', { url }, sessionId);
    await until(`document.readyState === 'complete' && !!document.querySelector('#cc-main > section:not([hidden]) > h2')`, 'the page opens');
    // An old address opens the page that took its place (index the Status page, decisions the Activity): read there.
    const pages = await run(`[...new Set([...document.querySelectorAll('nav a[href^="#"]')].map((a) => a.getAttribute('href')))].filter((h) => !/^#(c-|(index|decisions)$)/.test(h) && !!document.getElementById(h.slice(1))?.matches('#cc-main > section'))`);
    assert.ok(pages.length > 8, `the menu's pages: ${pages}`);
    // 640px tall: in a shorter window the menu's rail is taller than the page, which then scrolls past its own end.
    const wrong = [], withBar = new Set();
    for (const width of [1440, 800, 360]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 640, deviceScaleFactor: 1, mobile: false }, sessionId);
      for (const page of [...pages, '#tokens?view=map']) {
        await run(`location.hash = ${asCode(page)}`);
        const map = page.endsWith('map');
        await until(`(() => { const s = document.querySelector('#cc-main > section:not([hidden])'); return !!s && s.id === ${asCode(page.slice(1).split('?')[0])}${map ? ` && !!s.querySelector('.cc-tk-map:not([hidden]) .cc-dep-col')` : ''}; })()`, `${page} opens at ${width}px`);
        // The title eases to its small size, and what sticks under it follows: read until it stands right, or never does.
        let at, faults; for (let i = 0; i < 40; i++) { at = await read(); faults = faultsOf(at); if (!faults.length) break; await new Promise((r) => setTimeout(r, 50)); }
        if (at.bar) withBar.add(page);
        wrong.push(...faults.map((x) => `${page} at ${width}px: ${x} ${JSON.stringify(at)}`));
      }
    }
    assert.deepEqual(wrong, []);
    // Proved on the fault it is for: the map's filters let go again are seen to leave.
    await run(`document.querySelector('#tokens .cc-todo-head').style.setProperty('position', 'relative', 'important')`);
    assert.ok(faultsOf(await read()).includes('its filters are not kept'));
  } finally { close(); browser.kill(); }
});
