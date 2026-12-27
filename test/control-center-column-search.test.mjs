// A column's search, used as a person uses it: typed one key at a time, then a result pressed with the mouse (the
// owner's, 10 December 2026). Three faults no test had seen, since none typed and pressed: on the Tokens table and the
// token map a press on a result emptied the search, so the result went before the click and nothing opened; the Tokens
// table built its search again on every key, replaying its opening each time; and its field took the Name column's
// width, which moved as rows came and went, and spread across the whole page when nothing was found.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fixtureProject, budget } from './helpers.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });
const wait = (ms) => new Promise((res) => setTimeout(res, ms));

test('a column search keeps what it found to be pressed, stays put as it narrows, and never spreads across the page; the filters follow the title', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(300000) }, async () => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'cc-col-find-');
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(250000), env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const file = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cc-col-find-' });
  const { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value;
    const go = async (hash) => {   // a fresh load each time, never only a new address on the same page
      await send('Page.navigate', { url: 'about:blank' }, sessionId);
      await send('Page.navigate', { url: pathToFileURL(file).href + hash }, sessionId);
      await waitForTrue(send, sessionId, 'document.readyState === "complete"', { attempts: 200, intervalMs: 50 });
      await wait(1200);
    };
    // Keys one at a time, as typed, each given its moment.
    const type = async (text) => { for (const ch of text) { await send('Input.insertText', { text: ch }, sessionId); await wait(80); } await wait(200); };
    // A real press: the pointer goes down and up where the element is, so the page's pointerdown runs as it does for a person.
    const press = async (selector) => {
      const at = await run(`(() => { const e = ${selector}; if (!e) return null; e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.left + Math.min(40, b.width / 2), y: b.top + b.height / 2 }; })()`);
      assert.ok(at, `nothing to press: ${selector}`);
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 }, sessionId);
      await wait(500);
    };
    // The first column's search opened, the open counted from here on, and a part of a name to type.
    const open = (scope) => run(`(() => {
      const b = [...document.querySelectorAll('${scope} .cc-col-find-btn')].find((x) => x.offsetParent); if (!b) return null;
      b.click(); const q = b.parentNode.querySelector('.cc-col-find input'); q.focus();
      window.__opened = 0; const a = Element.prototype.animate; Element.prototype.animate = function () { window.__opened++; return a.apply(this, arguments); };
      window.__q = q; return true;
    })()`);

    // The Tokens table: typed key by key, the field is the same one throughout, never opened again; a row pressed opens its token.
    await go('#tokens');
    assert.ok(await open('#tokens'), 'the Tokens table has its Name search');
    const word = await run(`(() => { const t = [...document.querySelectorAll('#tokens tr[data-token]')].map((x) => x.getAttribute('data-token')); const n = t[Math.floor(t.length / 2)]; return n.split(/[\\/\\-.]/).filter((p) => p.length > 2).pop().slice(0, 4); })()`);
    const all = await run(`document.querySelectorAll('#tokens tr[data-token]').length`);
    // What a person sees blink: the view switch put in again, the field's colours easing as it is moved.
    await run(`(() => { window.__switch = document.querySelector('#tokens .cc-view-switch'); window.__eased = 0; document.addEventListener('transitionrun', (e) => { if (e.target === window.__q) window.__eased++; }, true); return true; })()`);
    await type(word);
    const still = await run(`({ kept: !!window.__switch && window.__switch.isConnected, eased: window.__eased })`);
    assert.ok(still.kept, 'the view switch stays as it is while typing');
    assert.equal(still.eased, 0, 'the field never eases its colours as the tables narrow');
    const narrowed = await run(`({ same: document.querySelector('#tokens th .cc-col-find input') === window.__q, focused: document.activeElement === window.__q, value: window.__q.value, opened: window.__opened, rows: document.querySelectorAll('#tokens tr[data-token]').length })`);
    assert.equal(narrowed.value, word, 'every key typed lands in the field');
    assert.ok(narrowed.same && narrowed.focused, 'one field throughout, the caret kept in it');
    assert.equal(narrowed.opened, 0, 'never opened again as it narrows');
    assert.ok(narrowed.rows > 0 && narrowed.rows < all, `it narrows (${narrowed.rows} of ${all})`);
    const tokenName = await run(`document.querySelector('#tokens tr[data-token]').getAttribute('data-token')`);
    await press(`document.querySelector('#tokens tr[data-token] td:last-child')`);
    const afterRow = await run(`({ panel: !!document.getElementById('cc-tk-panel') && !document.getElementById('cc-tk-panel').hidden && document.getElementById('cc-tk-panel').textContent.includes(${JSON.stringify(tokenName.split('/').pop())}), value: (document.querySelector('#tokens th .cc-col-find input') || {}).value })`);
    assert.ok(afterRow.panel, `the pressed row opens its token (${tokenName})`);
    assert.equal(afterRow.value, word, 'and the search is kept');

    // Nothing found: the field stays as wide as the Name column was, never the page's width.
    await go('#tokens');
    await open('#tokens');
    const before = await run(`Math.round(document.querySelector('#tokens .cc-col-find').getBoundingClientRect().width)`);
    await type('zqxjzqxjzqxjzqxj');
    const none = await run(`({ field: Math.round(document.querySelector('#tokens .cc-col-find').getBoundingClientRect().width), page: document.querySelector('#tokens').getBoundingClientRect().width, empty: !!document.querySelector('#tokens .cc-empty') })`);
    assert.ok(none.empty, 'says nothing was found');
    assert.equal(none.field, before, `the field keeps the width it opened at (${none.field}px, opened at ${before}px, the page ${none.page}px)`);

    // The token map: a node found and pressed is chosen.
    await go('#tokens?view=map');
    assert.ok(await open('#tokens'), 'the map\'s first column has its search');
    const node = await run(`document.querySelector('#tokens .cc-dep-col .cc-dep-node [data-dep]').getAttribute('data-dep')`);
    await type(node.replace(/^[tc]:/, '').split(/[\/\-.]/).filter(Boolean).pop().slice(0, 4));
    await press(`[...document.querySelectorAll('#tokens .cc-dep-col')][0].querySelector('.cc-dep-node:not([hidden]) [data-dep]')`);
    assert.match(await run('location.hash'), /[?&](token|component)=/, 'the node pressed is chosen');

    // The map's page scrolls first, until its columns fill the window, then the column under the pointer; up, the column to
    // its top and then the page (the owner's, 27 December 2026).
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 640, deviceScaleFactor: 1, mobile: false }, sessionId);
    await go('#tokens?view=map');
    const at = () => run(`(() => { const e = document.scrollingElement, c = document.querySelector('#tokens .cc-dep-col'); return { page: Math.round(e.scrollTop), left: Math.round(e.scrollHeight - e.clientHeight - e.scrollTop), col: Math.round(c.scrollTop), heads: Math.round(document.querySelector('#tokens .cc-dep-heads').getBoundingClientRect().top), foot: Math.round(c.getBoundingClientRect().bottom - innerHeight), title: Math.round(document.querySelector('#tokens > h2').getBoundingClientRect().top), under: Math.round(document.querySelector('#tokens .cc-todo-head').getBoundingClientRect().bottom), small: document.documentElement.classList.contains('cc-scrolled'), seen: (() => { const w = document.querySelector('#tokens > h2 .cc-title-words').getBoundingClientRect(), on = document.elementFromPoint(w.left + 10, w.top + w.height / 2); return !!on && !!on.closest('h2'); })() }; })()`);
    const over = await run(`(() => { const b = document.querySelector('#tokens .cc-dep-col').getBoundingClientRect(); return { x: b.left + 60, y: b.top + 60 }; })()`);
    // The pointer is over the column at each turn: the page moved under it, so its place is read again.
    const wheel = async (deltaY, done) => { const y = await run(`Math.max(100, document.querySelector('#tokens .cc-dep-col').getBoundingClientRect().top + 60)`); await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: over.x, y, deltaX: 0, deltaY }, sessionId); assert.equal(await waitForTrue(send, sessionId, done, { attempts: 100, intervalMs: 50 }), true, done); return at(); };
    const start = await at();
    assert.ok(start.page === 0 && start.left > 45, JSON.stringify(start));
    const some = await wheel(40, 'document.scrollingElement.scrollTop >= 40');
    assert.deepEqual([some.page, some.col], [40, 0], 'the page moves, the column holds');
    const full = await wheel(start.left - 40 + 30, `document.querySelector('#tokens .cc-dep-col').scrollTop >= 30`);
    assert.deepEqual([full.left, full.col, full.title, full.small, full.seen], [0, 30, 0, true, true], 'then the column, by what was left of the same turn, the title still at the top, small');
    assert.ok(Math.abs(full.heads - full.under) <= 1, `the columns' heads right under the filters (${full.heads - full.under}px)`);
    assert.ok(full.foot <= 0, `the columns end inside the window (${full.foot}px past it)`);
    const top = await wheel(-30, `document.querySelector('#tokens .cc-dep-col').scrollTop === 0`);
    assert.equal(top.left, 0, 'up, the column first');
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);

    // Components, which already kept its search: a row found and pressed opens the component.
    await go('#components');
    assert.ok(await open('#components'), 'the Components list has its Name search');
    const comp = await run(`document.querySelector('#components tr[data-href]').getAttribute('data-href')`);
    await type(comp.replace(/^#c-/, '').slice(0, 4));
    assert.equal(await run('window.__opened'), 0, 'never opened again as it narrows');
    await press(`document.querySelector('#components tr[data-href]:not([hidden])')`);
    assert.match(await run('location.hash'), /^#c-/, 'the row pressed opens its component');

    // Scrolled, the title steps down and the filters stuck under it follow it to where it settles, no page showing
    // between them (the owner's, 10 December 2026: they stayed where the larger title had ended).
    await go('#tokens');
    // The title's own buttons are still there, the info button among them (the owner's, 10 December 2026: a name taken
    // twice in its script broke the code that adds it).
    assert.ok(await run(`!!document.querySelector('#tokens > h2 .cc-about-btn')`), 'the title keeps its info button');
    const weight = await run(`(() => { const h = document.querySelector('#tokens > h2'), w = h.querySelector('.cc-title-words'); return [getComputedStyle(h).fontWeight, w ? getComputedStyle(w).fontWeight : getComputedStyle(h).fontWeight]; })()`);
    assert.equal(weight[1], weight[0], 'its words keep the title\'s weight');
    const gap = await run(`(async () => {
      const sec = document.getElementById('tokens'), h = sec.querySelector(':scope > h2'), bar = sec.querySelector('.cc-todo-head');
      window.scrollTo(0, 900); await new Promise((r) => setTimeout(r, 1500));
      return Math.round(bar.getBoundingClientRect().top - h.getBoundingClientRect().bottom);
    })()`);
    assert.ok(gap <= 0, `the filters sit right under the stuck title (${gap}px between them)`);
  } finally { close(); browser.kill(); }
});
