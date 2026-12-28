// The top of a page on a smaller screen (the owner's, 26 December 2026): its label and title start beside the menu
// button and stay there, never gliding or shrinking as the page scrolls. On a phone the label is only what the page
// belongs to, in plain words, and every page has one More button: the theme, About and what the page downloads or
// creates, a long list under a row that opens it. The view switch and the filters scroll as one line, Components' list
// says a name and a day, and the stage of a Playground leaves the tabs under it in sight.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fixtureProject, budget } from './helpers.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });

test('on a smaller screen the title stands beside the menu button and stays, and a phone holds the rest in More', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(300000) }, async () => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'cc-phone-top-');
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(250000), env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const url = pathToFileURL(join(dir, '.design-system-engine-out', 'control-center', 'index.html')).href;
  const browser = await launchChrome(CHROME, { tmpPrefix: 'cc-phone-top-' });
  const { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    const run = async (expression) => { const x = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!x.exceptionDetails, x.exceptionDetails?.exception?.description); return x.result.value; };
    const until = async (expression, said) => assert.equal(await waitForTrue(send, sessionId, expression, { attempts: 200, intervalMs: 50 }), true, said);
    const go = async (width, hash, ready) => {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false }, sessionId);
      await send('Page.navigate', { url: 'about:blank' }, sessionId);
      await send('Page.navigate', { url: url + hash }, sessionId);
      await until(`document.readyState === 'complete' && !!document.querySelector('#cc-main > section:not([hidden]) h2 .cc-top-i') && (${ready})`, `${hash} at ${width}px`);
    };
    const MORE = `document.querySelector('.cc-more-ctl [data-menu-open]')`, SEC = `document.querySelector('#cc-main > section:not([hidden])')`;
    const at = () => run(`(() => { const s = ${SEC}, m = document.getElementById('cc-menu').getBoundingClientRect(), h = s.querySelector('h2 .cc-title-words') || s.querySelector('h2'), rg = document.createRange(); rg.selectNodeContents(h); const t = [...rg.getClientRects()].filter((x) => x.width)[0], b = s.querySelector('.cc-section-badge').getBoundingClientRect(); return { menu: [m.right, m.top, m.bottom].map(Math.round), title: [t.left, t.top, t.height].map(Math.round), label: [b.left, b.top, b.bottom].map(Math.round) }; })()`);
    const component = await (async () => { await go(375, '#components', `${SEC}.id === 'components'`); return run(`document.querySelector('#components [data-href^="#c-"], #components a[href^="#c-"]').getAttribute('data-href') || document.querySelector('#components a[href^="#c-"]').getAttribute('href')`); })();

    for (const width of [375, 900]) for (const hash of ['#tokens', component]) {
      await go(width, hash, `${SEC}.id === ${JSON.stringify(hash.slice(1))}`);
      const rest = await at();
      assert.ok(rest.title[0] > rest.menu[0] && rest.label[0] > rest.menu[0], `${hash} at ${width}px: beside the menu button`);
      assert.ok(rest.label[1] >= rest.menu[1] && rest.label[2] <= rest.title[1] + 4, `${hash} at ${width}px: the label over the title, never on it (${JSON.stringify(rest)})`);
      await run(`new Promise((ok) => { document.body.style.minHeight = '3000px'; scrollTo(0, 600); requestAnimationFrame(() => requestAnimationFrame(ok)); })`);
      assert.deepEqual(await at(), rest, `${hash} at ${width}px: nothing moves or shrinks as it scrolls`);
      assert.equal(await run('document.scrollingElement.scrollWidth - document.scrollingElement.clientWidth'), 0, `${hash} at ${width}px: never wider than the screen`);
      const label = await run(`(() => { const b = ${SEC}.querySelector('.cc-section-badge'); return { links: b.querySelectorAll('a').length, seps: b.querySelectorAll('.cc-crumb-sep').length, text: b.textContent }; })()`);
      if (hash === component) assert.deepEqual(label, width === 375 ? { links: 0, seps: 0, text: 'Components' } : { links: 1, seps: 1, text: label.text }, 'a phone says only what it belongs to');
    }

    // Tokens on a phone: More instead of the i and the downloads, each choice the page's own.
    await go(375, '#tokens', `document.documentElement.classList.contains('cc-top-more')`);
    const drawn = (sel) => run(`[...${SEC}.querySelectorAll('${sel}')].filter((x) => x.getClientRects().length).length`);
    assert.equal(await drawn('h2 .cc-about-btn, h2 .cc-menu-dd > button'), 0, 'what More holds is said once');
    await run(`${MORE}.click()`);
    const items = await run(`[...document.querySelectorAll('.cc-more-ctl [role="menuitem"]')].map((x) => x.textContent.trim())`);
    assert.ok(items.includes('About') && items.some((x) => /DTCG/.test(x)), `About and the downloads: ${items}`);
    const seen = () => run(`[...document.querySelectorAll('.cc-more-ctl [role="menuitem"]')].filter((x) => x.getClientRects().length).map((x) => x.textContent.trim())`);
    const shut = await seen();
    assert.ok(shut.includes('About') && !shut.some((x) => /DTCG/.test(x)), `its lists are shut as it opens: ${shut}`);
    await run(`document.querySelector('.cc-more-ctl [data-fold^="Export"]').click()`);
    const inside = await seen();
    assert.ok(inside.some((x) => /DTCG/.test(x)) && !inside.includes('About'), `pressed, a row gives its list in place of the menu's: ${inside}`);
    assert.equal(await run(`document.querySelectorAll('.cc-more-ctl [data-back]:not([hidden])').length`), 1, 'with one way back');
    await run(`document.querySelector('.cc-more-ctl [data-back]:not([hidden])').click()`);
    assert.deepEqual(await seen(), shut, 'and back it is as it opened');
    assert.ok(!items.some((x) => /release|copy class/i.test(x)), 'and nothing else');
    await run(`[...document.querySelectorAll('.cc-more-ctl [role="menuitem"]')].find((x) => x.textContent.trim() === 'About').click()`);
    await until(`[...document.querySelectorAll('.cc-comp-panel.is-open, .cc-about-dock.is-open')].length === 1`, 'About opens the page\'s own panel');
    await run(`(document.querySelector('.cc-comp-panel.is-open [aria-label="Close"], .cc-about-dock.is-open .cc-about-close') || document.querySelector('.cc-comp-panel.is-open button')).click()`);
    await until(`document.activeElement === ${MORE}`, 'and gives the keyboard back to More');

    // Every page has it, one with About alone too.
    await go(375, '#history', `document.documentElement.classList.contains('cc-top-more')`);
    // The view switch and the filters: one line, scrolled together.
    const line = await run(`(() => { const v = ${SEC}.querySelector('.cc-view-switch'), c = v.parentElement.querySelector('.cc-chips'), at = () => [v, c].map((x) => x.getBoundingClientRect()), a = at(); v.parentElement.style.width = '150px'; v.parentElement.scrollLeft = 60; const b = at(); return { same: Math.abs((a[0].top + a[0].bottom) - (a[1].top + a[1].bottom)) < 4, after: a[1].left >= a[0].right, moved: [a[0].left - b[0].left, a[1].left - b[1].left].map(Math.round) }; })()`);
    assert.ok(line.same && line.after, 'the filters beside the switch');
    assert.ok(line.moved[0] > 0 && line.moved[0] === line.moved[1], `scrolled as one: ${line.moved}`);

    // A filter opened there is drawn whole over the page, never cut to the line's height, and the line keeps its fade.
    const list = await run(`(async () => { const b = ${SEC}.querySelector('.cc-chip--menu'); b.click(); await new Promise((ok) => setTimeout(ok, 0)); await new Promise(requestAnimationFrame); const l = document.getElementById(b.getAttribute('aria-controls')), r = l.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height, 60) - 8); return { tall: r.height > 40, mask: getComputedStyle(b.closest('.cc-todo-head').firstElementChild).maskImage, over: !!hit && l.contains(hit) }; })()`);
    assert.notEqual(list.mask, 'none', 'the line keeps its fade');
    assert.deepEqual([list.tall, list.over], [true, true], 'the list is drawn over it');

    // Components as a list: the name and the day, nothing over anything.
    await go(375, '#components?view=list', `!!document.querySelector('#components table.cc-fit')`);
    assert.deepEqual(await run(`[...document.querySelectorAll('#components thead th')].filter((x) => x.getClientRects().length && !x.matches('.cc-row-go')).map((x) => x.textContent.trim())`), ['Component', 'Updated']);

    // A Playground's stage, however tall it was asked to be, leaves the tabs under it in sight.
    await go(375, component, `!!${SEC}.querySelector('.pg-stage-grip[aria-valuenow]')`);
    await run(`(() => { const g = ${SEC}.querySelector('.pg-stage-grip'); for (let i = 0; i < 60; i++) g.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); })()`);
    const foot = await run(`(() => { const x = ${SEC}.querySelector('.pg-panel-seg'); return x ? Math.round(x.getBoundingClientRect().bottom + scrollY) : 0; })()`);
    assert.ok(foot > 0 && foot <= 801, `the tabs end inside the window: ${foot}`);

    // More areas than the row has room for are said by an arrow where they are, never by a row that looks whole.
    const arrows = () => run(`(() => { const a = ${SEC}.querySelector('.pg-areas'), s = a.querySelector('.pg-areas-scroll'), up = (x) => a.querySelector(x).getClientRects().length > 0; return { back: up('.cc-edge-more--back') === s.scrollLeft > 1, on: up('.cc-edge-more--on') === s.scrollLeft + s.clientWidth < s.scrollWidth - 1, more: s.scrollWidth > s.clientWidth + 1 }; })()`);
    await go(320, component, `!!${SEC}.querySelector('.pg-areas-scroll.cc-more-end')`);
    assert.deepEqual(await arrows(), { back: true, on: true, more: true });
    await run(`${SEC}.querySelector('.cc-edge-more--on').click()`);
    await until(`${SEC}.querySelector('.pg-areas-scroll').matches('.cc-more-start')`, 'pressed, it slides the row on');
    assert.deepEqual(await arrows(), { back: true, on: true, more: true });

    // Pressed just after a tab is chosen, the row stays where the arrow took it: what waits to centre that tab is dropped.
    const waiting = await run(`(() => { const s = ${SEC}.querySelector('.pg-areas-scroll'), later = window.setTimeout, drop = window.clearTimeout, kept = new Map(); let n = -1;
      window.setTimeout = (f, ms, ...a) => { if (ms !== 450) return later(f, ms, ...a); kept.set(n, f); return n--; }; window.clearTimeout = (id) => { if (!kept.delete(id)) drop(id); };
      const tab = s.querySelector('[role="tab"]'); tab.click(); const chosen = kept.size; s.scrollLeft = 0; ${SEC}.querySelector('.cc-edge-more--on').click();
      window.setTimeout = later; window.clearTimeout = drop; return { chosen, after: kept.size }; })()`);
    assert.deepEqual(waiting, { chosen: 1, after: 0 });

    // Wider, each is on the line again.
    await go(900, '#tokens', `!document.documentElement.classList.contains('cc-top-more')`);
    assert.equal(await run(`document.querySelector('.cc-more-ctl').getClientRects().length`), 0, 'no More where there is room');
    assert.ok(await drawn('h2 .cc-about-btn') && await drawn('h2 .cc-menu-dd > button'), 'the i and the downloads on the line');

    // On a laptop the page's own buttons and the theme's line share one middle, from the first page opened and after
    // going to another and back (the owner's, 26 December 2026: the theme stood 8px under the downloads).
    await go(1440, '#tokens', `!!document.documentElement.style.getPropertyValue('--cc-top-t')`);
    const middles = () => run(`(() => { const b = ${SEC}.querySelector('h2 .cc-menu-dd > button').getBoundingClientRect(), l = document.getElementById('cc-controlbar').getBoundingClientRect(); return Math.abs((b.top + b.bottom) / 2 - (l.top + l.bottom) / 2); })()`);
    assert.ok(await middles() <= 1, `one line: ${await middles()}px apart`);
    // And a little way down, while the title is still stepping to its small size (the owner's, 27 December 2026: the
    // downloads stood 8px under the theme).
    for (const y of [20, 40, 80, 120]) { await run(`(async () => { window.scrollTo(0, ${y}); for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); })()`); assert.ok(await middles() <= 1, `scrolled ${y}px: ${await middles()}px apart`); }
    await run('window.scrollTo(0, 0)');
    for (const h of ['#components', '#tokens']) { await run(`location.hash = '${h}'`); await until(`${SEC}.id === '${h.slice(1)}'`, h); await run('new Promise((ok) => setTimeout(ok, 500))'); }
    assert.ok(await middles() <= 1, `and still, coming back: ${await middles()}px apart`);
  } finally { close(); browser.kill(); }
});
