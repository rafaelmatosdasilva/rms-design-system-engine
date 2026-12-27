// The control center as a phone shows it (phone-page.mjs): every page read at two phone widths, in light and in dark,
// with nothing past the screen's edge, the menu button level with the title, every filter's list whole, and rows that
// say what they are and that they open. Then what the page check cannot see on a page at rest: a row drawn again keeps
// the table's columns, what sticks is opaque, a finger leaves no hover behind, the note of a check that runs is one
// line, and the token editor's margins, stuck heads and buttons line up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fixtureProject, budget, inPage } from './helpers.mjs';
import { findChrome, launchChrome, connectCDP, openPage, waitForTrue } from '../lib/cdp.mjs';
import { serveStatic } from '../lib/storybook-stories.mjs';
import { MENU_PAGES } from '../lib/control-center-render.mjs';
import { PHONE_KINDS, phoneExpression, phoneLine } from '../lib/phone-page.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CHROME = findChrome({ playwright: true });

test('each kind of fault is said in words', () => {
  const each = { pastedge: { what: 'Row', by: 9 }, menuoff: { over: false, off: 20 }, listcovered: { list: 'Area', says: 'search' }, rowsalike: { count: 4, of: 6 }, noarrow: { what: 'Row', count: 2 }, allcut: { column: 'Preview' } };
  assert.deepEqual(Object.keys(each).sort(), [...PHONE_KINDS].sort());
  for (const k of PHONE_KINDS) assert.doesNotMatch(phoneLine({ kind: k, where: 'Rules', ...each[k] }), /undefined|;/, k);
});

test('every page of the control center holds together on a phone', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(300000) }, async () => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'phone-page-');
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', timeout: budget(250000), env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  // Served, not opened as a file: a page's script may read its linked styles only from its own site.
  const served = await serveStatic(join(dir, '.design-system-engine-out', 'control-center')), url = served.url + '/index.html';
  const browser = await launchChrome(CHROME, { tmpPrefix: 'phone-page-' });
  const { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    const run = async (expression) => { const x = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!x.exceptionDetails, x.exceptionDetails?.exception?.description); return x.result.value; };
    const until = async (expression, said) => assert.equal(await waitForTrue(send, sessionId, expression, { attempts: 300, intervalMs: 50, tolerateErrors: true }), true, said);
    const media = (scheme) => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] }, sessionId);
    const size = (width) => send('Emulation.setDeviceMetricsOverride', { width, height: 780, deviceScaleFactor: 1, mobile: false }, sessionId);
    // The page the address leads to (a name of its own may lead to another), its id given back.
    const HERE = "(location.hash || '#').slice(1).split(/[/?]/)[0]";
    const on = async (hash) => { await run(`location.hash = ${inPage(hash)}`); await until(`(() => { const s = document.querySelector('#cc-main > section:not([hidden])'); return !!s && s.id === ${HERE} && !!s.querySelector('h2'); })()`, hash); await run('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))'); return run(HERE); };
    await size(390); await media('dark');
    await send('Page.navigate', { url }, sessionId);
    await until("document.readyState === 'complete' && !!document.querySelector('#cc-main > section:not([hidden]) h2')", 'the page opens');
    const menu = await run(MENU_PAGES), pages = [...menu.filter((h) => !h.startsWith('#c-')), ...menu.filter((h) => h.startsWith('#c-')).slice(0, 1)];
    assert.ok(pages.length > 8, 'the menu lists the pages');

    for (const [width, scheme] of [[360, 'light'], [412, 'dark']]) {
      await size(width); await media(scheme);
      for (const hash of pages) {
        const id = await on(hash);
        assert.deepEqual((await run(phoneExpression(id))).map(phoneLine), [], `${hash} at ${width}px, ${scheme}`);
        // What sticks over the page as it scrolls has a ground of its own.
        const clear = await run(`(async () => { const s = document.getElementById(${inPage(id)}); window.scrollTo(0, 600); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const out = window.scrollY < 100 ? [] : [...s.querySelectorAll(':scope > h2, .pg-head, .cc-todo-head, .pg-areas, table > thead th')].filter((e) => { const c = getComputedStyle(e), b = e.getBoundingClientRect(); return e.getClientRects().length && c.position === 'sticky' && Math.abs(b.top - parseFloat(c.top)) < 2 && b.height > 1; })
            .filter((e) => { const c = getComputedStyle(e).backgroundColor; return c === 'transparent' || /[,/] *0(\\.\\d+)?\\)$/.test(c) && /rgba|\\//.test(c); }).map((e) => e.tagName + '.' + e.className); window.scrollTo(0, 0); return out; })()`);
        assert.deepEqual(clear, [], `${hash} at ${width}px: what sticks is opaque`);
      }
    }

    // The open menu shows the mode and full screen whole at its foot. A phone's browser measures vh on a window taller
    // than what shows while its address bar is there, and dvh on what shows: so does this one, its vh made 56px taller.
    await size(390); await on('#rules');
    const held = await run(`(() => { let n = 0; const each = (rules) => { for (const r of rules) { if (r.style) for (const p of [...r.style]) { const v = r.style.getPropertyValue(p); if (/\\dvh/.test(v)) { n++; r.style.setProperty(p, v.replace(/(\\d*\\.?\\d+)vh/g, 'calc($1 * (1vh + 0.56px))'), r.style.getPropertyPriority(p)); } } if (r.cssRules) each(r.cssRules); } };
      for (const sheet of document.styleSheets) { try { each(sheet.cssRules); } catch { /* another site's */ } } return n; })()`);
    assert.ok(held > 0, 'the page has heights held to the window');
    await run("document.getElementById('cc-menu').click()");
    const SEEN = (q) => `(() => { const e = document.querySelector('.cc-rail > ${q}'); if (!e || !e.getClientRects().length) return false; const b = e.getBoundingClientRect(); return b.left >= 0 && b.top >= 0 && b.bottom <= document.documentElement.clientHeight && e.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); })()`;
    await until(SEEN('.cc-rail-mode'), 'the mode is in sight in the open menu');
    assert.equal(await run(`document.fullscreenEnabled ? ${SEEN('.cc-rail-full')} : document.querySelector('.cc-rail-full').hidden`), true, 'full screen over it, where the browser can');
    // On its side a phone is lower than the rail is tall: it scrolls to them.
    await send('Emulation.setDeviceMetricsOverride', { width: 740, height: 360, deviceScaleFactor: 1, mobile: false }, sessionId);
    await run("document.querySelector('.cc-rail').scrollTop = 9999");
    await until(SEEN('.cc-rail-mode'), 'and on its side, scrolled to');
    await send('Page.reload', {}, sessionId);
    await until("document.readyState === 'complete' && !!document.querySelector('#cc-main > section:not([hidden]) h2') && !document.body.classList.contains('cc-nav-open')", 'the page opens again');

    // A row drawn again has the table's columns before it is painted, and the table never grows past the screen.
    await size(390); await on('#rules');
    const again = await run(`(async () => { const t = [...document.querySelectorAll('#rules table.cc-fit-cut')].find((x) => x.getClientRects().length); if (!t) return null;
      const tr = t.tBodies[0].rows[0], n = tr.querySelectorAll(':scope > .cc-col-off').length; tr.innerHTML = tr.innerHTML.replace(/ ?cc-(col-off|fit-title|fit-last)/g, '');
      const bare = tr.querySelectorAll(':scope > .cc-col-off').length; await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
      return { n, bare, after: tr.querySelectorAll(':scope > .cc-col-off').length, wide: t.offsetWidth > document.documentElement.clientWidth }; })()`);
    assert.ok(again && again.n > 0, 'the Rules table leaves columns out on a phone');
    assert.deepEqual([again.bare, again.after, again.wide], [0, again.n, false], 'the row drawn again leaves out the same ones');

    // The hover a finger leaves behind fills nothing.
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 1, mobile: true }, sessionId);
    await send('Emulation.setTouchEmulationEnabled', { enabled: true }, sessionId);
    assert.deepEqual(await run("[matchMedia('(hover: none)').matches, getComputedStyle(document.documentElement).getPropertyValue('--cc-hover-fill').trim()]"), [true, 'transparent']);
    await send('Emulation.setTouchEmulationEnabled', { enabled: false }, sessionId);
    await size(390);

    // The note of a check that runs: one line along the foot, the whole width.
    const note = await run(`(() => { const n = document.querySelector('.cc-running'), was = n.hidden; n.hidden = false; n.getAnimations().forEach((a) => a.finish()); const b = n.getBoundingClientRect(), o = { left: b.left, right: b.right, bottom: b.bottom, tall: b.height, words: n.innerText.replace(/\\s+/g, ' ').trim() }; n.hidden = was; return o; })()`);
    assert.deepEqual([note.left, note.right, note.bottom], [0, 390, 780]);
    assert.ok(note.tall <= 56, `one line, not ${note.tall}px`);
    assert.match(note.words, /^Accessibility tests/);

    // The token editor: its cards between equal margins, its buttons' bar edge to edge, nothing showing between its stuck heads.
    await on('#tokens');
    await run("document.querySelector('#tokens tbody tr[data-token]').click()");
    const EDIT = "[...document.querySelectorAll('.cc-comp-panel.is-open button')].find((b) => /Edit value/.test(b.textContent))";
    await until(`!!${EDIT}`, 'a token opens with its value to edit');
    await run(`${EDIT}.click()`);
    await until("!!document.querySelector('#cc-whatif-panel.is-open .cc-te-foot')", 'the editor opens');
    const PANEL = `(() => { const p = document.querySelector('#cc-whatif-panel'), box = (q) => { const e = p.querySelector(q); return e && e.getClientRects().length ? e.getBoundingClientRect() : null; }, i = box('.cc-cgrid-item'), f = box('.cc-te-foot'), h = box('.cc-panel-head'), w = box('.cc-wi-head'); return { card: i && [Math.round(i.left), Math.round(390 - i.right)], foot: [f.left, f.right], gap: w && Math.round(w.top - h.bottom) }; })()`;
    await until(`(() => { const x = ${PANEL}; return x.foot[0] === 0 && x.foot[1] === 390; })()`, 'the buttons reach both sides');
    const at = await run(PANEL);
    if (at.card) assert.equal(at.card[0], at.card[1], `margins alike: ${at.card}`);
    if (await run("(() => { const d = document.querySelector('#cc-whatif-panel .cc-tk-detail'), w = d.querySelector('.cc-wi-head'); if (!w || d.scrollHeight < d.clientHeight + 400) return false; d.scrollTop = 500; return true; })()"))
      await until(`(() => { const x = ${PANEL}; return x.gap !== null && x.gap <= 0; })()`, 'no strip between the stuck heads');
  } finally { close(); browser.kill(); await served.close(); }
});
