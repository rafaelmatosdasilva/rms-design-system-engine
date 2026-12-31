// Every menu, list and table button of the control center behaves and looks as one (the owner's, 28 December 2026): what
// removes stands under a line and in one red, a menu's header stays while its list scrolls, the highlight follows the
// pointer or the keys and is never two, and every icon button in a table is the page's own. The menus and the buttons are
// found by the page itself, so one made later is held to it too. Invented names only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, cpSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { systemSlug } from '../lib/theme-editor.mjs';
import { fixtureProject, budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('the control center\'s menus, lists and table buttons are one', { timeout: budget(600000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const top = tempDir('tp-menus-'), dir = join(top, 'system'), ref = join(ENGINE, 'test', 'skill-evals', 'build-reference');
  cpSync(fixtureProject(join(ENGINE, 'test', 'fixtures', 'tidepool-figma'), 'tp-menus-src-'), dir, { recursive: true });
  for (const p of ['src/styles/tokens.css', 'src/components/chip.css', 'src/components/Chip.jsx', 'src/components/button.css', 'src/components/Button.jsx']) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), readFileSync(join(ref, p), 'utf8')); }
  for (const [name, version] of [['acme-shop', '1.2.0'], ['acme-desk', '1.0.0']]) { mkdirSync(join(top, name, 'src'), { recursive: true }); writeFileSync(join(top, name, 'package.json'), JSON.stringify({ name, designSystem: version })); writeFileSync(join(top, name, 'src', 'a.css'), '.a { color: var(--button-background); }\n'); }
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')), themes = tempDir('themes-menus-'), sys = systemSlug(cfg);
  mkdirSync(join(themes, sys), { recursive: true });
  for (const [id, name, from, fromKey] of [['tsharbour', 'Harbour', 'Standard'], ['tsquay', 'Quay', 'Harbour', 'ts:tsharbour']]) writeFileSync(join(themes, sys, `${id}.theme.json`), JSON.stringify({ id, v: 6, name, from, fromKey, base: '', changed: '2026-11-01T00:00:00.000Z', css: `:is(html[data-ts-theme="${id}"][data-ts-theme], html[data-ts-theme="${id}"][data-ts-theme] [data-theme]) { --button-background: #0f766e; }` }));
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg, controlCenter: { ...(cfg.controlCenter ?? {}), themes }, pluginDirs: { 'acme-shop': '../acme-shop', 'acme-desk': '../acme-desk' } }));
  const built = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  // Read as on a computer with a mouse, wherever this runs: GitHub's Linux says it has none, and the page then lights
  // nothing under a pointer, as on a phone (a finger would leave its light behind).
  for (const f of readdirSync(dirname(page), { recursive: true }).filter((x) => /\.(css|js|html)$/.test(x)).map((x) => join(dirname(page), x))) {
    const was = readFileSync(f, 'utf8'), now = was.replace(/\(hover: ?none\)/g, '(max-width: 0px)').replace(/\(hover: ?hover\)/g, '(min-width: 0px)');
    if (now !== was) writeFileSync(f, now);
  }
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const visit = async (hash, width, height, scheme = 'light', before = '') => {
      const { sessionId } = await openPage(send, 'about:blank', { before });
      await send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId);   // each page in a window of its own: only one has the focus, and which is the computer's choice (none on GitHub's Linux at times)
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, sessionId);
      await send('Page.navigate', { url: `file://${page}${hash}` }, sessionId);
      await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
      const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description); return r.result.value; };
      const until = async (expr) => { const end = Date.now() + budget(30000); let v; while (Date.now() < end) { v = await run(expr); if (v) return v; await new Promise((r) => setTimeout(r, 50)); } assert.fail(`never ready: ${expr}`); };
      const mouse = (type, [x, y], more = {}) => send('Input.dispatchMouseEvent', { type, x, y, ...more }, sessionId);
      const press = { button: 'left', buttons: 1, clickCount: 1 };
      const click = async (at) => { await mouse('mouseMoved', at); await mouse('mousePressed', at, press); await mouse('mouseReleased', at, { ...press, buttons: 0 }); };
      const key = async (k, code = k) => { const windowsVirtualKeyCode = { Enter: 13, Escape: 27, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Tab: 9 }[k]; await send('Input.dispatchKeyEvent', { type: k === 'Enter' ? 'keyDown' : 'rawKeyDown', key: k, code, windowsVirtualKeyCode, ...(k === 'Enter' ? { text: '\r' } : {}) }, sessionId); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode }, sessionId); };
      const go = (id) => run(`new Promise((done) => { if (location.hash === '#${id}') return done(); addEventListener('hashchange', () => setTimeout(done), { once: true }); location.hash = '#${id}'; })`);
      await until(`!!(window.CC && document.querySelector('nav a[href^="#"]'))`);
      // Nothing eases, so what is read is what is drawn. The helpers every check reads the page with.
      await run(`(() => { document.documentElement.setAttribute('data-cc-scheme', '${scheme}'); const s = document.createElement('style'); s.textContent = '*, *::before, *::after { transition: none !important; animation: none !important; }'; document.head.append(s);
        window.T = {   // a way back wears its header's ground, so it is never counted as lit
          seen: (x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.right > 0 && r.left < innerWidth && getComputedStyle(x).visibility !== 'hidden' && !x.closest('[inert]') && !x.closest('.pg-preview, .pg-frame, .pg-story, .cc-bk, .cc-thumb'); },
          slides: (x) => { for (let p = x.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth && T.seen(p)) return true; return false; },
          there: (x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(x).visibility !== 'hidden' && !x.closest('[inert]') && !x.closest('.pg-preview, .pg-frame, .pg-story, .cc-bk, .cc-thumb') && (r.right > 0 && r.left < innerWidth || T.slides(x)); },   // one its row has scrolled past is there still
          clear: (v) => { const m = /[\\/,]\\s*([\\d.]+)\\)$/.exec(v); return v === 'transparent' || (/^rgba|\\//.test(v) && +m[1] === 0); },
          mid: (x) => { const r = x.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; },
          list: () => [...document.querySelectorAll('.cc-select-list')].filter((x) => !x.hidden && T.seen(x)).pop(),
          items: () => [...T.list().querySelectorAll('.cc-dd-option, .cc-menu-back, .cc-tm-manage')].filter((x) => T.seen(x) && x.getAttribute('aria-disabled') !== 'true'),
          lit: () => T.items().map((x, i) => x.matches('.cc-menu-back') || T.clear(getComputedStyle(x).backgroundColor) ? -1 : i).filter((i) => i >= 0),
          over: (...grounds) => { const k = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); grounds.forEach((g) => { k.fillStyle = g; k.fillRect(0, 0, 1, 1); }); return [...k.getImageData(0, 0, 1, 1).data].slice(0, 3); },
          contrast: (a, b) => { const l = (c) => { const [r, g, u] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * u; }; const [x, y] = [l(a), l(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); },
        }; })()`);
      const pages = await run(`[...new Set([...document.querySelectorAll('nav a[href^="#"]')].map((a) => a.getAttribute('href').slice(1).split('?')[0]))].filter((x) => x && !/^c-/.test(x))`);
      return { run, until, mouse, click, key, go, pages, press };
    };
    const more = (name) => `[...document.querySelectorAll('#themes [data-th-row]')].find((x) => x.querySelector('strong').textContent.trim() === '${name}').querySelector('[data-menu-open]')`;
    const settled = `!document.querySelector('.cc-menu:is(.is-in, .is-back)')`;

    for (const [width, scheme] of [[1440, 'light'], [1440, 'dark'], [390, 'light'], [390, 'dark']]) {
      await t.test(`what removes, at ${width}px in ${scheme}`, async () => {
        const { run, until, click, key, mouse, press } = await visit('#themes?view=table', width, 900, scheme);
        await until(`document.querySelectorAll('#themes [data-th-row]').length === 3 && T.seen(${more('Quay')})`);
        await run(`${more('Quay')}.scrollIntoView({ block: 'center' })`);
        await click(await run(`T.mid(${more('Quay')})`)); await until(`!!T.list()`);
        const line = await run(`(() => { const m = T.list(), l = [...m.querySelectorAll('[role="separator"]')].filter(T.seen), box = (x) => x.getBoundingClientRect(); if (l.length !== 1) return l.length; const a = box(l[0]), s = getComputedStyle(l[0]), h = getComputedStyle(m.querySelector('.cc-menu-head'));
          return { next: l[0].nextElementSibling.textContent.trim(), wide: [a.left - box(m).left - m.clientLeft, box(m).right - m.clientLeft - a.right], room: [a.top - box([...m.children].slice(0, [...m.children].indexOf(l[0])).filter(T.seen).pop()).bottom, box(l[0].nextElementSibling).top - a.bottom], as: s.borderTopColor === h.borderBottomColor && s.borderTopWidth === h.borderBottomWidth }; })()`);
        assert.deepEqual({ ...line, wide: line.wide?.map(Math.round), room: line.room && Math.round(line.room[0] - line.room[1]) }, { next: 'Delete', wide: [0, 0], room: 0, as: true }, 'one line before Delete, edge to edge, the header\'s own, the same room over and under it: ' + JSON.stringify(line));
        // One red for its words and its mark, in every state, read on the ground it is drawn on.
        const red = () => run(`(() => { const x = T.items().find((y) => y.textContent.trim() === 'Delete'), m = getComputedStyle(T.list()).backgroundColor, w = getComputedStyle(x.querySelector('span')).color, g = getComputedStyle(x).backgroundColor; return { same: w === getComputedStyle(x.querySelector('svg')).color, ratio: T.contrast(T.over(w), T.over(m, g)), lit: !T.clear(g), else: T.items().some((y) => y !== x && getComputedStyle(y.querySelector('span') || y).color === w) }; })()`);
        const states = {}; states.rest = await red();
        const at = await run(`T.mid(T.items().find((y) => y.textContent.trim() === 'Delete'))`);
        await mouse('mouseMoved', at); states.hover = await red();
        await mouse('mousePressed', at, press); states.pressed = await red(); await mouse('mouseMoved', [2, 2], { button: 'left', buttons: 1 }); await mouse('mouseReleased', [2, 2], { ...press, buttons: 0 });
        if (!await run(`!!T.list()`)) { await click(await run(`T.mid(${more('Quay')})`)); await until(`!!T.list()`); }
        await key('End'); states.keys = await red();
        for (const [k, s] of Object.entries(states)) { assert.ok(s.same && !s.else, `${k}: its words and its mark are one red, its own: ${JSON.stringify(s)}`); assert.ok(s.ratio >= 4.5, `${k}: ${s.ratio.toFixed(2)}:1`); }
        assert.ok(states.hover.lit && states.keys.lit && !states.rest.lit);
        await key('ArrowUp'); assert.equal(await run(`T.items()[T.lit()[0]].textContent.trim()`), 'Download tokens', 'the keys pass over the line');
        await key('Escape'); await until(`!T.list()`);
        await click(await run(`T.mid(${more('Standard')})`)); await until(`!!T.list()`);
        assert.equal(await run(`T.list().querySelectorAll('[role="separator"]').length`), 0, 'no line where nothing removes');
      });
    }

    for (const [width, scheme] of [[1440, 'light'], [390, 'dark']]) {
      await t.test(`the highlight and the header, in every list at ${width}px in ${scheme}`, async () => {
        const { run, until, click, key, mouse, go, pages } = await visit('#components', width, 900, scheme), wrong = [], looked = [];
        // Every component tried first: a page is drawn again as each is, which a press between two looks would meet.
        await go('status'); await until(`window.__ccSweepDone === true && !document.documentElement.hasAttribute('data-cc-trying')`);
        const opener = `[...document.querySelectorAll('[data-menu-open], .cc-chip--menu, .cc-select-trigger, .cc-flyout-btn, [role="tab"][aria-haspopup]')].filter((x) => T.there(x) && !x.disabled)`;
        const said = (n) => run(`(() => { const x = ${opener}[${n}]; return (x.getAttribute('aria-label') || x.textContent).trim().slice(0, 40); })()`);
        for (const id of [...pages, 'themes?view=table', 'c-chip']) {
          await go(id); await run(`document.activeElement.blur()`);
          const names = [], n = await run(`${opener}.length`);
          for (let i = 0; i < n; i++) {
            if (i >= await run(`${opener}.length`)) break;
            const name = `${id}, ${await said(i)}`; if (names.includes(name)) continue; names.push(name);
            await run(`(async () => { ${opener}[${i}].scrollIntoView({ block: 'center', behavior: 'instant' }); let y; do { y = scrollY; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); } while (y !== scrollY); })()`);   // where it stays
            const at = await run(`T.mid(${opener}[${i}])`); await run(`(() => { const mine = window.PLACES = []; const f = () => { const l = T.list(); if (l) { const r = l.getBoundingClientRect(); PLACES.push([Math.round(r.left), Math.round(r.top)].join()); } if (window.PLACES === mine && mine.length < 5) requestAnimationFrame(f); }; f(); })()`);
            if (!await run(`${opener}[${i}].contains(document.elementFromPoint(${at}))`)) continue;   // under something else at this size
            await click(at);
            if (!await run(`!!T.list() && T.items().length > 1`)) { await key('Escape'); continue; }   // a calendar, or one choice
            looked.push(name); let step = 'open';
            try {
            const lit = async () => (await run(`T.lit()`)).join(), bad = (what) => wrong.push(`${name}: ${what}`);
            const drawn = () => run(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))`);   // what the pointer is over is known once the page is drawn
            await until(`PLACES.length >= 5 || !T.list()`); if (!await run(`!!T.list()`)) { bad('it closes by itself once open'); continue; } const places = await run(`[...new Set(PLACES)]`); if (places.length > 1) bad(`it opens in one place and moves to another: ${places.join(' then ')}`);
            const under = `T.items().findIndex((x) => x.contains(document.elementFromPoint(${at})))`;
            if (await lit() !== '' && await lit() !== String(await run(under))) bad(`opened with the pointer, lit ${await lit()}`);
            const count = await run(`T.items().filter((x) => { const l = (x.closest('.cc-tm-list') || T.list()).getBoundingClientRect(), r = x.getBoundingClientRect(); return r.top >= l.top && r.bottom <= Math.min(l.bottom, innerHeight); }).length`);
            for (const k of [1, 0, count - 1]) {
              if (await run(`T.items()[${k}].matches('.cc-tm-manage')`)) continue;   // its foot is lit whole
              await mouse('mouseMoved', await run(`T.mid(T.items()[${k}])`)); await drawn(); if (await lit() !== String(k)) bad(`pointing at ${k}, lit ${await lit()}, over ${await run(`(() => { const x = T.items()[${k}], p = document.elementFromPoint(...T.mid(x)); return [T.mid(x), x.matches(':hover'), x.contains(p), p && p.className, document.documentElement.hasAttribute('data-cc-keys')].join(' | '); })()`)}`);
            }
            await mouse('mouseMoved', [2, 890]); await drawn(); if (await lit() !== '') bad(`the pointer gone, lit ${await lit()}`);
            await key('Escape'); if (await run(`!!T.list()`)) await key('Escape');
            // With the keys: one is where they are, and the pointer takes it from there.
            await run(`${opener}[${i}].focus()`); await key('Enter');
            if (!await run(`!!T.list()`)) { bad('Enter does not open it'); continue; }
            const where = `T.items().map((x, i) => (!T.clear(getComputedStyle(x).backgroundColor) || (x.matches('.is-active, :focus')) && (getComputedStyle(x).boxShadow !== 'none' || getComputedStyle(x).outlineStyle !== 'none')) ? i : -1).filter((i) => i >= 0)`;
            const first = await run(where), chosen = await run(`T.items().findIndex((x) => x.matches('[aria-selected="true"], [aria-checked="true"], [aria-current="true"]'))`), find = await run(`document.activeElement.matches('input')`);
            if (!(first.length === 1 && first[0] === Math.max(0, chosen)) && !(find && !first.length)) bad(`opened with the keys, on ${first}, not ${Math.max(0, chosen)}`);
            await key('ArrowDown'); if ((await run(where)).length !== 1) bad(`the keys moved, on ${await run(where)}`);
            await mouse('mouseMoved', await run(`T.mid(T.items()[0])`)); await drawn(); if (await lit() !== '0') bad(`the pointer after the keys, lit ${await lit()}`);
            await mouse('mouseMoved', [2, 890]);
            // Its header stays where it is while the list scrolls, on every panel, and nothing the keys reach is under it.
            if (!await run(`!!T.list()`)) { bad('the pointer leaving closed it'); continue; }
            for (const level of [0, 1]) {
              if (level) { const f = await run(`T.items().findIndex((x) => x.matches('[data-fold]'))`); if (f < 0) break; await click(await run(`T.mid(T.items()[${f}])`)); await until(settled); await run(`new Promise((r) => setTimeout(r, 450))`); if (!await run(`!!T.list()`)) { bad('its panel closed it'); break; } if (await lit() !== '' && await lit() !== String(await run(`T.items().findIndex((x) => x.matches(':hover'))`))) bad(`a panel opened with the pointer, lit ${await lit()}`); }
              const head = await run(`(() => { const m = T.list(), h = [...m.children].find((x) => x.matches('.cc-menu-head, .cc-agent-menu-head') && T.seen(x)); if (!h) return null; const y = () => h.getBoundingClientRect().top - m.getBoundingClientRect().top - m.clientTop, a = y(), top = m.scrollTop, tall = h.offsetHeight; m.style.maxHeight = tall + 60 + 'px'; m.scrollTop = 1e4; const out = { a, b: y(), top, went: m.scrollTop, tall, over: h.contains(document.elementFromPoint(...T.mid(h))) }; m.scrollTop = 0; return out; })()`);
              step = `panel ${level}`; if (!head) continue;
              if (Math.abs(head.a) > 0.5 || Math.abs(head.b) > 0.5 || !head.went || head.top || !head.over) bad(`panel ${level}: its header moves as its list scrolls: ${JSON.stringify(head)}`);
              await key('End'); await key('Home'); await key('ArrowDown'); if (!await run(`!!T.list()?.querySelector('.is-active')`)) { bad(`panel ${level}: the keys do not reach it`); break; }
              const hid = await run(`(() => { const m = T.list(), h = [...m.children].find((x) => x.matches('.cc-menu-head, .cc-agent-menu-head') && T.seen(x)).getBoundingClientRect(), x = m.querySelector('.is-active'); return x && !x.matches('.cc-menu-head') && x.getBoundingClientRect().top < h.bottom - 0.5; })()`); if (hid) bad(`panel ${level}: the keys are on an item under the header`);
              await run(`T.list().style.maxHeight = ''`);
            }
            await key('Escape'); if (await run(`!!T.list()`)) await key('Escape'); if (await run(`!!T.list()`)) await run(`document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`);
            } catch (e) { wrong.push(`${name}, ${step}: ${e.message}`); }
          }
        }
        assert.deepEqual(wrong, []); assert.ok(looked.some((x) => /More for/.test(x)) && looked.length > 6, 'the lists were found: ' + looked.join(' · '));
      });
    }

    await t.test('a list a person opened stays open while the page tries its components, and what they found is drawn once it closes', async () => {
      // Every component tried once and kept, so on the next visit nothing waits for the person to leave the list: held as
      // the page's own Pause holds it until the list is open, the try then ends at once. What the page drew is said to be
      // out of date (`_drawn`), so its end always draws it again, whatever was found.
      const first = await visit('#status', 1440, 900); await first.until(`window.__ccSweepDone === true`);
      const { run, until, click, key } = await visit('#status', 1440, 900, 'light', 'window.__sgSweepPaused = true;');
      const chip = `[...document.querySelectorAll('#status .cc-chip--menu')].find(T.seen)`;
      await until(`!!${chip}`); await click(await run(`T.mid(${chip})`)); await until(`!!T.list()`);
      assert.notEqual(await run(`window.__ccSweepDone`), true, 'opened before its components were tried');
      await run(`(() => { T.held = T.list(); T.head = T.held.closest('.cc-todo-head'); T.head.parentElement._drawn = ''; window.__sgSweepPaused = false; })()`);
      await until(`window.__ccSweepDone === true`); await run(`new Promise((r) => setTimeout(r, 600))`);
      assert.ok(await run(`T.held.isConnected && T.list() === T.held`), 'the list opened is still open');
      await key('Escape'); await until(`!T.list() && !T.head.isConnected`);   // drawn again, with what was found
      assert.ok(await run(`document.activeElement === ${chip}`), 'the keys are still on the filter they closed');
    });

    await t.test('a menu closes when its button leaves its place, and by no other scroll', async () => {
      const { run, until, click } = await visit('#themes?view=table', 1440, 420);
      await until(`document.querySelectorAll('#themes [data-th-row]').length === 3`);
      await run(`(() => { const x = T.other = document.createElement('div'); x.style.cssText = 'position:fixed;left:0;bottom:0;width:20px;height:20px;overflow:auto'; x.innerHTML = '<p style="height:400px"></p>'; document.body.append(x); const room = document.createElement('div'); room.style.height = '1500px'; document.querySelector('#themes').append(room); })()`);
      const scrolled = (what) => run(`new Promise((r) => { addEventListener('scroll', () => requestAnimationFrame(() => r()), { capture: true, once: true }); ${what}; })`);
      await click(await run(`T.mid(${more('Quay')})`)); await until(`!!T.list()`);
      await scrolled(`T.other.scrollTop = 100`); assert.ok(await run(`!!T.list()`), 'another part of the page scrolls: it stays open');
      await scrolled(`document.scrollingElement.scrollBy({ top: 60, behavior: 'instant' })`); assert.ok(!await run(`!!T.list()`), 'the page scrolls under it: it closes');
    });

    await t.test('a menu keeps its header\'s height from one panel to the next', async () => {
      const { run, until, click } = await visit('#themes?view=table', 1440, 900);
      await until(`document.querySelectorAll('#themes [data-th-row]').length === 3`);
      await click(await run(`T.mid(${more('Quay')})`)); await until(`!!T.list()`);
      const head = `(() => { const h = [...T.list().children].find((x) => x.matches('.cc-menu-head') && T.seen(x)), s = getComputedStyle(h); return [h.offsetHeight, s.padding].join(' '); })()`, was = await run(head);
      await click(await run(`T.mid(T.items().find((x) => x.matches('[data-fold]')))`));
      assert.equal(await run(head), was);
    });

    for (const [width, scheme] of [[1440, 'light'], [1440, 'dark'], [390, 'light']]) {
      await t.test(`every icon button in every table at ${width}px in ${scheme}`, async () => {
        const { run, mouse, key, go, pages, click, press } = await visit('#components', width, 900, scheme), wrong = [], looked = [], grounds = {};
        await run(`(() => { const r = document.createElement('button'); r.className = 'cc-btn cc-btn--icon'; r.id = 'one'; r.style.cssText = 'position:fixed;z-index:99;left:0;bottom:0'; (document.querySelector('.cc-layout') || document.body).append(r);
          // What it draws: itself, or the mark in it that takes its ground.
          T.look = (b) => { const d = [b, ...b.children].find((x) => !T.clear(getComputedStyle(x).backgroundColor)) || (b.matches('.cc-btn--icon') ? b : b.querySelector('.cc-btn--icon') || b), s = getComputedStyle(d); return [s.borderRadius, d.offsetWidth + 'x' + d.offsetHeight, s.backgroundColor, s.borderTopWidth, s.color].join(' | '); };
          T.ring = (w) => { const b = [w, ...w.children].find((x) => getComputedStyle(x).outlineStyle !== 'none') || w, s = getComputedStyle(b); return s.outlineWidth + ' ' + s.outlineStyle + ' ' + s.outlineColor + ' ' + s.outlineOffset; };
          T.buttons = () => { const kinds = new Set(); return [...document.querySelectorAll('table :is(button, [role="button"]), .cc-cgrid :is(button, [role="button"])')].filter((b) => { const r = b.getBoundingClientRect(), k = b.className + (b.getAttribute('aria-haspopup') || ''); if (!T.seen(b) || b.disabled || (b.textContent || '').trim() || !b.querySelector('svg') || r.width > 48 || b.closest('.cc-search') || kinds.has(k)) return false; kinds.add(k); return true; }); }; })()`);
        const one = async (state) => { const at = await run(`T.mid(document.getElementById('one'))`); await mouse('mouseMoved', at); if (state === 'pressed') await mouse('mousePressed', at, press); const l = await run(`T.look(document.getElementById('one'))`); if (state === 'pressed') await mouse('mouseReleased', at, { ...press, buttons: 0 }); return l; };
        const hover = await one('hover'), pressed = await one('pressed'); await mouse('mouseMoved', [300, 2]);
        // Reached by the keyboard: what a press left in focus lets go of it first, since focusing it again would change nothing, and a Tab from the page's last button may leave the page and that focus as it was.
        const focused = async (el) => { await key('Shift'); await key('Tab'); const g = await run(`(() => { document.activeElement?.blur(); const b = ${el}; b.focus(); return b.matches(':focus-visible') ? T.ring(b) : 'no focus'; })()`); await run(`document.activeElement?.blur()`); return g; };
        const ring = await focused(`document.getElementById('one')`); assert.match(ring, /solid/, 'the page\'s own icon button shows its focus');
        // A table drawn again under the pointer holds the same button anew: that one is read, once it is on the page.
        const read = () => run(`(async () => { if (!T.b.isConnected) { T.b = T.buttons()[T.i]; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); } return T.look(T.b); })()`);
        for (const id of pages) {
          await go(id);
          // A row under the pointer has one ground, in every table.
          const row = await run(`(() => { const r = T.r = [...document.querySelectorAll('tbody :is(tr.cc-row-open, tr[data-token], tr.cc-mx-row.is-link)')].find(T.seen); if (!r) return null; r.scrollIntoView({ block: 'center', behavior: 'instant' }); const b = [...r.cells].filter(T.seen).pop().getBoundingClientRect(); return [Math.round(b.left + 3), Math.round(b.top + 3)]; })()`);
          if (row) { await mouse('mouseMoved', row); const g = await run(`T.r.matches(':hover') ? [...new Set([...T.r.cells].flatMap((x) => [getComputedStyle(x).backgroundColor, getComputedStyle(x, '::before').content === 'none' ? 'transparent' : getComputedStyle(x, '::before').backgroundColor]).filter((x) => !T.clear(x)))].join() : ''`); if (g) (grounds[g] = grounds[g] || []).push(id); }
          for (let v = 0; v < 2; v++) {   // as it opens, and in its other view
            const n = await run(`T.buttons().length`);
            for (let i = 0; i < n; i++) {
              const name = await run(`(() => { const b = T.b = T.buttons()[${i}]; if (!b) return null; b.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); T.i = ${i}; return '${id}: ' + (b.getAttribute('aria-label') || b.className); })()`); if (!name) break;
              await run(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => { if (!T.b.isConnected) T.b = T.buttons()[T.i]; r(); })))`);   // a table may be drawn again as it is fitted
              const at = await run(`T.mid(T.b)`), is = (state, got, want) => { if (got !== want) wrong.push(`${name}, ${state}: ${got}, not ${want}`); };
              if (!await run(`T.b.contains(document.elementFromPoint(${at}))`)) continue;
              looked.push(name); await mouse('mouseMoved', at); is('hover', await read(), hover);
              await mouse('mousePressed', at, press); is('pressed', await read(), pressed); await mouse('mouseMoved', [300, 2], { button: 'left', buttons: 1 }); await mouse('mouseReleased', [300, 2], { ...press, buttons: 0 });
              is('focused', await focused(`(T.b.isConnected ? T.b : (T.b = T.buttons()[T.i]))`), ring);
              if (await run(`T.b.getAttribute('aria-haspopup') === 'menu'`)) { await click(at); await mouse('mouseMoved', [300, 2]); is('open', await run(`T.b.getAttribute('aria-expanded') + ' ' + T.look(T.b)`), 'true ' + hover); await key('Escape'); }
            }
            await run(`[...document.querySelectorAll('.cc-view-switch [aria-pressed="false"], .cc-view-icons [aria-pressed="false"]')].find((b) => T.seen(b) && !b.closest('.pg-panel-seg'))?.click()`);
          }
        }
        assert.deepEqual([...new Set(wrong)], [], 'one radius, size and ground, the page\'s icon button\'s'); assert.equal(Object.keys(grounds).length, 1, 'a row\'s own ground: ' + JSON.stringify(grounds)); assert.ok(looked.some((x) => /More for/.test(x)), 'the themes\' menus were looked at: ' + looked.join(' · '));
      });
    }
    assert.deepEqual(errors, [], 'the page threw nothing');
    close();
  } finally { c.kill(); }
});
