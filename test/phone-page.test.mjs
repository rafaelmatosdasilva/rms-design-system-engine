// The control center as a phone shows it (phone-page.mjs): every page read at two phone widths, in light and in dark,
// with nothing past the screen's edge, the menu button level with the title, every filter's list whole, and rows that
// say what they are and that they open, at its top and scrolled: the menu button with one room over and under it, an
// arrow on the line of every row that scrolls sideways, one right edge for fields and switches. Then what the page check cannot see on a page at rest: a row drawn again keeps
// the table's columns, what sticks is opaque, a finger leaves no hover behind, the note of a check that runs is one
// line, and the token editor's margins, stuck heads and buttons line up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
  const each = { pastedge: { what: 'Row', by: 9 }, menuoff: { over: false, off: 20 }, listcovered: { list: 'Area', says: 'search' }, rowsalike: { count: 4, of: 6 }, noarrow: { what: 'Row', count: 2 }, allcut: { column: 'Preview' }, cutrow: { what: 'Area', says: 'open' }, cardcut: { what: 'Bar', by: 16 }, offmargin: { what: 'Source', by: 12 }, dotsgap: { under: 12, over: 32 }, keyboardup: { list: 'Area' } };
  assert.deepEqual(Object.keys(each).sort(), [...PHONE_KINDS].sort());
  for (const k of PHONE_KINDS) assert.doesNotMatch(phoneLine({ kind: k, where: 'Rules', ...each[k] }), /undefined|;/, k);
});

// A table is fitted a frame or two after its width changes: what is too wide only on the way is no fault, what stays is.
test('a page is read once it stands still', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(60000) }, async () => {
  const browser = await launchChrome(CHROME, { tmpPrefix: 'phone-still-' }), { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    const read = async (frames) => (await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression: `(() => { document.body.innerHTML = '<section id="p"><h2>Page</h2><div style="width:200vw">Row</div></section>';
      let n = ${frames}; const step = () => { if (n-- > 0) requestAnimationFrame(step); else document.querySelector('#p div').style.width = 'auto'; }; if (n) requestAnimationFrame(step);
      return ${phoneExpression('p')}; })()` }, sessionId)).result.value.map((f) => f.kind);
    assert.deepEqual(await read(3), [], 'too wide for three frames, then fitted');
    assert.deepEqual(await read(0), ['pastedge'], 'too wide for good');
  } finally { close(); browser.kill(); }
});

// A shimmer that slides across a placeholder for ever is no picture cut, and a picture its own edge cuts is named by its tile.
test('a cut picture is read with its endless animation at rest', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(60000) }, async () => {
  const browser = await launchChrome(CHROME, { tmpPrefix: 'phone-cut-' }), { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    const read = async (css) => {
      const { frameTree } = await send('Page.getFrameTree', {}, sessionId);
      await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: `<!doctype html><style>@keyframes slide { from, to { transform: translateX(40px) } } .cc-thumb-live { width: 100px; height: 20px; overflow: clip } i { display: block; width: 100px; height: 20px } ${css}</style><section id="p"><h2>P</h2><div class="cc-cgrid-item"><div class="cc-cgrid-stage"><div class="cc-thumb-live"><i></i></div></div><span class="cc-cgrid-name">Tile</span></div></section>` }, sessionId);
      return (await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression: phoneExpression('p') }, sessionId)).result.value.map((f) => [f.kind, f.what, f.by]);
    };
    assert.deepEqual(await read('i { animation: slide 1s infinite }'), [], 'a shimmer');
    assert.deepEqual(await read('.cc-thumb-live i { width: 140px }'), [['cardcut', 'Tile', 40]], 'one too wide for its box');
  } finally { close(); browser.kill(); }
});

// Linux and Windows draw a scroll bar that takes 15px of the page. A page that grows shorter while it is read loses it.
test('a list is held to the page\'s width as it is when the list opens', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(60000) }, async () => {
  const browser = await launchChrome(CHROME, { tmpPrefix: 'phone-width-' }), { send, close } = await connectCDP(browser.wsUrl);
  try {
    const { sessionId } = await openPage(send, 'about:blank');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 1, mobile: false }, sessionId);
    const read = async (right) => (await send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(async () => {
      document.body.innerHTML = '<section id="p" style="width:340px"><h2>P</h2><button class="cc-chip--menu" aria-controls="l" aria-expanded="false">Area</button><div id="l" hidden style="position:absolute;top:80px;left:200px;height:60px;background:#fff;width:${right - 200}px"><div role="option">One</div></div></section>';
      let wide = 375; Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, get: () => wide });
      document.querySelector('.cc-chip--menu').onclick = (e) => { wide = 390; const l = document.getElementById('l'); l.hidden = !l.hidden; e.target.setAttribute('aria-expanded', String(!l.hidden)); };
      return ${phoneExpression('p')}; })()` }, sessionId)).result.value.map((f) => f.says ?? f.kind);
    assert.deepEqual(await read(382), [], 'whole on the page once its bar is gone');
    assert.deepEqual(await read(396), ['edge'], 'past the edge all the same');
  } finally { close(); browser.kill(); }
});

// What a page at rest or scrolled must keep, whatever is on it. Each fault in words, none when all is right.
const KEEPS = (id) => `(() => {
  const s = document.getElementById(${JSON.stringify(id)}), wide = document.documentElement.clientWidth, out = [], near = (a, b, by) => Math.abs(a - b) <= by;
  const up = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden', box = (e) => e.getBoundingClientRect(), mid = (b) => (b.top + b.bottom) / 2;
  const name = (e) => e.tagName.toLowerCase() + '.' + (e.getAttribute('class') || '').trim().split(/\\s+/).slice(0, 2).join('.');
  // The bar on top: the button, the label with the title and More on one middle, as much room over the button as under it.
  const h = s.querySelector('h2'), words = h.querySelector('.cc-title-words') || h, label = s.querySelector('.cc-section-badge'), menu = box(document.getElementById('cc-menu')), more = document.querySelector('.cc-more-ctl');
  if (box(h).top >= -1 && menu.top >= 0) {
    if (h.matches('.cc-section > h2') && !near(menu.top, box(h).bottom - menu.bottom, 1)) out.push('the menu button has ' + menu.top + 'px over it and ' + (box(h).bottom - menu.bottom) + 'px under it');
    if (up(more) && !near(mid(box(more)), mid(menu), 1)) out.push('More is off the line of the menu button');
    const first = document.createRange(); first.selectNodeContents(words); const line = first.getClientRects()[0];
    if (up(label)) { const pair = (box(label).top + line.bottom) / 2; if (!near(pair, mid(menu), 3)) out.push('the title is ' + (pair - mid(menu)) + 'px off the menu button'); if (box(label).left < menu.right) out.push('the label is under the menu button'); }
    if (words.scrollHeight > words.clientHeight + 1 && getComputedStyle(words).overflowY !== 'visible') out.push('the letters of the title are cut');
  }
  // A row that scrolls sideways says so on its own line, at each side where there is more, and only there. Not what is a
  // table, a map or code, and not the cards, which have their dots.
  for (const e of s.querySelectorAll('*')) {
    const c = getComputedStyle(e); if (!/auto|scroll/.test(c.overflowX) || !up(e) || e.closest('.pg-preview, pre, table, .cc-swipe, .cc-dep-map, textarea, input') || e.querySelector('table, pre')) continue;
    const b = box(e); if (b.right < 0 || b.left > wide || b.height > 90) continue;
    const back = e.nextElementSibling, on = back && back.nextElementSibling, much = e.scrollWidth > e.clientWidth + 1;
    const want = [much && e.scrollLeft > 1, much && e.scrollLeft + e.clientWidth < e.scrollWidth - 1], has = [back, on].map((x) => !!x && x.matches('[data-edge-more]') && up(x));
    if (want[0] !== has[0] || want[1] !== has[1]) { out.push(name(e) + ' has more to its ' + (want[0] ? 'left ' : '') + (want[1] ? 'right' : '') + ' and its arrows say ' + has); continue; }
    [back, on].filter((x, i) => has[i]).forEach((x) => { const a = box(x); if (!near(mid(a), mid(b), 1)) out.push(name(e) + ': its arrow is ' + (mid(a) - mid(b)) + 'px off its line'); if (a.left < 0 || a.right > wide) out.push(name(e) + ': its arrow is past the screen'); });
  }
  // Fields, lists and switches that reach the right margin all end on it.
  const c = getComputedStyle(document.getElementById('cc-main')), end = wide - parseFloat(c.paddingRight);
  for (const e of s.querySelectorAll('.cc-input, .cc-select-trigger, .pg-switch, .pg-zoom')) { if (!up(e) || e.closest('.pg-preview, .cc-swipe, table, .cc-chips')) continue; const r = box(e).right; if (r > end - 12 && r < wide + 40 && !near(r, end, 1)) out.push(name(e) + ' ends ' + (r - end) + 'px from the right margin'); }
  // A column of numbers that ends on the right: its heading and every number end on one line.
  const ends2 = (e) => { let m = -1; for (const w = document.createTreeWalker(e, 4); w.nextNode();) { const n = w.currentNode; if (!n.data.trim() || !n.parentElement.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue; const r = document.createRange(); r.selectNodeContents(n); m = Math.max(m, ...[...r.getClientRects()].map((x) => x.right)); } return m; };   // the words seen, never a sort mark kept out of sight
  for (const t of s.querySelectorAll('table')) { if (!up(t) || !t.tHead || !t.tBodies[0] || t.closest('.pg-preview')) continue; const heads = [...t.tHead.rows[t.tHead.rows.length - 1].cells], rows = [...t.tBodies[0].rows].filter((r) => up(r) && r.cells.length === heads.length).slice(0, 30);
    heads.forEach((th, i) => { const cells = rows.map((r) => r.cells[i]); if (!up(th) || !cells.length || !cells.some((x) => /\\d/.test(x.textContent)) || !cells.every((x) => /^(-|[\\d.,]+%?)$/.test(x.textContent.trim())) || getComputedStyle(cells[0]).textAlign !== 'right') return;
      const ends = [th, ...cells].map(ends2); if (Math.max(...ends) - Math.min(...ends) > 1.5) out.push(th.textContent.trim() + ': its heading ends at ' + Math.round(ends[0]) + 'px, its numbers at ' + Math.round(ends[1]) + 'px'); }); }
  // No divider before a row's first filter.
  for (const e of s.querySelectorAll('.cc-chips > .cc-sep:first-child')) if (up(e) && !(e.parentElement.previousElementSibling && e.parentElement.parentElement.querySelector(':scope > .cc-view-switch'))) out.push('a divider stands before the first filter');
  // A status's square on the middle of its words.
  for (const e of [...s.querySelectorAll('.pg-par-status > .pg-par-sign')].filter(up).slice(0, 40)) { const t = document.createRange(); t.setStartAfter(e); t.setEndAfter(e.parentElement.lastChild); const w = t.getClientRects()[0]; if (w && w.height && !near(mid(box(e)), mid(w), 2)) out.push('a status square is ' + (mid(box(e)) - mid(w)) + 'px off its words'); }
  return [...new Set(out)];
})()`;

test('every page of the control center holds together on a phone', { skip: CHROME && typeof WebSocket !== 'undefined' ? false : 'no Chrome available', timeout: budget(300000) }, async () => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'phone-page-');
  // A product that used the system differently 60 days ago, so Usage has its chart and its table of counts.
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')), shop = join(dir, 'apps', 'shop'), git = (at, ...args) => { const g = spawnSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at } }); assert.equal(g.status, 0, g.stderr); };
  const button = '<button class="tp-button" type="button">Save</button>', page = (n) => writeFileSync(join(shop, 'ui.html'), `<!doctype html><html lang="en"><body>${button.repeat(n)}</body></html>\n`), ago = (days) => new Date(Date.now() - days * 864e5).toISOString();
  mkdirSync(shop, { recursive: true }); writeFileSync(join(shop, 'package.json'), '{"name":"x"}');
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg, intentLayer: 'guides', paths: { ...cfg.paths, plugins: ['shop'] }, pluginDirs: { shop: 'apps/shop' } }));
  // Pages about no component, two of them of one name: on a phone each row says which page it is.
  for (const f of ['start/overview', 'theming/overview', 'start/first-tide', 'start/low-water', 'theming/currents', 'theming/moorings']) { mkdirSync(join(dir, 'guides', dirname(f)), { recursive: true }); const n = f.split('/')[1].replace('-', ' '); writeFileSync(join(dir, 'guides', f + '.md'), `# ${n[0].toUpperCase()}${n.slice(1)}\n\nHow a team works through ${n} before it opens a harbour to visitors.\n`); }
  git(ago(60), 'init', '-q'); for (const [n, at] of [[1, 60], [12, 20]]) { page(n); git(ago(at), 'add', '-A'); git(ago(at), 'commit', '-q', '-m', 'shop'); }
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
        assert.deepEqual(await run(KEEPS(id)), [], `${hash} at ${width}px, ${scheme}, at its top`);
        await run('(async () => { window.scrollTo(0, 420); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); })()');
        assert.deepEqual(await run(KEEPS(id)), [], `${hash} at ${width}px, ${scheme}, scrolled`);
        // What sticks over the page as it scrolls has a ground of its own.
        const clear = await run(`(async () => { const s = document.getElementById(${inPage(id)}); window.scrollTo(0, 600); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          const out = window.scrollY < 100 ? [] : [...s.querySelectorAll(':scope > h2, .pg-head, .cc-todo-head, .pg-areas, table > thead th')].filter((e) => { const c = getComputedStyle(e), b = e.getBoundingClientRect(); return e.getClientRects().length && c.position === 'sticky' && Math.abs(b.top - parseFloat(c.top)) < 2 && b.height > 1; })
            .filter((e) => { const c = getComputedStyle(e).backgroundColor; return c === 'transparent' || /[,/] *0(\\.\\d+)?\\)$/.test(c) && /rgba|\\//.test(c); }).map((e) => e.tagName + '.' + e.className); window.scrollTo(0, 0); return out; })()`);
        assert.deepEqual(clear, [], `${hash} at ${width}px: what sticks is opaque`);
      }
    }

    // A system whose products have no dates yet has no chart on Usage: its list follows the cards, at the same distance.
    await size(390); const usage = await on('#usage');
    assert.equal(await run("(() => { const cards = document.querySelector('#usage .cc-swipe-dots').closest('.cc-usage-part'), dated = cards.nextElementSibling; if (dated.matches('.cc-usage-list')) return 0; dated.remove(); const list = cards.nextElementSibling.matches('.cc-usage-list'); window.__dated = () => cards.after(dated); return list; })()"), true, 'the list comes right after the cards');
    assert.deepEqual((await run(phoneExpression(usage))).map(phoneLine), [], 'Usage with no dates');
    await run('window.__dated()');

    // An arrow pressed takes its row on, the arrow back comes, and the row drawn again stays where it was taken.
    await size(360); await on('#status');
    const ROW = "[...document.querySelectorAll('#status .cc-chips')].find((e) => e.getClientRects().length)";
    // Pressed again only when the page's own checks drew the row again before it had got there: drawn again part way, it
    // rests where it was, and nothing takes it on.
    await until(`(() => { const e = ${ROW}, go = e.nextElementSibling.nextElementSibling; if (e.scrollLeft <= 20 && e !== window.__pressed) { window.__pressed = e; go.click(); } return e.scrollLeft > 20 && e.matches('.cc-more-start'); })()`, 'the row goes on');
    assert.deepEqual(await run(KEEPS('status')), [], 'gone on, its arrows are right');
    // In one step, since the page's own checks may draw the row again at any moment.
    await until(`(() => { const e = ${ROW}, at = e.scrollLeft; if (!(at > 1) || Math.abs(e._at - at) > 1) { e.scrollLeft = 40; return false; } window.__at = Math.round(at); e.parentElement.innerHTML = e.parentElement.innerHTML; return true; })()`, 'the row rests where it was taken');
    await until(`Math.abs(${ROW}.scrollLeft - window.__at) <= 1`, 'drawn again, it is where it was');
    // Drawn again twice, the second time before the page has heard of the first one's scroll.
    assert.equal(await run(`(async () => { for (let n = 0; n < 300; n++) { const e = ${ROW}, at = e.scrollLeft; if (at > 1 && Math.abs(e._at - at) <= 1) { window.__at = Math.round(at); const p = e.parentElement; p.innerHTML = p.innerHTML; await null; await null; p.innerHTML = p.innerHTML; return true; } e.scrollLeft = 40; await new Promise((r) => setTimeout(r, 50)); } return false; })()`), true, 'the row rests before it is drawn twice');
    await until(`Math.abs(${ROW}.scrollLeft - window.__at) <= 1`, 'drawn again twice, it is where it was');

    // A Playground draws its component, in sight in its stage.
    const component = pages.find((h) => h.startsWith('#c-'));
    if (component) {
      const id = await on(component);
      await until(`(() => { const st = document.querySelector('#' + CSS.escape(${inPage(id)}) + ' .pg-preview'), b = st && st.getBoundingClientRect(); return !!b && [...st.querySelectorAll('*')].some((e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top; }); })()`, 'the Playground draws the component');
    }

    // The open menu shows the mode and full screen whole at its foot. A phone's browser measures vh on a window taller
    // than what shows while its address bar is there, and dvh on what shows: so does this one, its vh made 56px taller.
    await size(390); await on('#rules');
    const held = await run(`(() => { let n = 0; const each = (rules) => { for (const r of rules) { if (r.style) for (const p of [...r.style]) { const v = r.style.getPropertyValue(p); if (/\\dvh/.test(v)) { n++; r.style.setProperty(p, v.replace(/(\\d*\\.?\\d+)vh/g, 'calc($1 * (1vh + 0.56px))'), r.style.getPropertyPriority(p)); } } if (r.cssRules) each(r.cssRules); } };
      for (const sheet of document.styleSheets) { try { each(sheet.cssRules); } catch { /* another site's */ } } return n; })()`);
    assert.ok(held > 0, 'the page has heights held to the window');
    await run("document.getElementById('cc-menu').click()");
    const sides = await run(`(() => { const b = (q) => document.querySelector(q).getBoundingClientRect(), r = b('.cc-rail'), i = b('.cc-rail-btn.is-on .cc-rail-ic'), l = b('.cc-areas-col'), a = b('.cc-area-list a.active'), n = document.querySelector('.cc-areas-col'); return [i.left - r.left, r.right - i.right, a.left - l.left, l.left + n.clientWidth - a.right].map(Math.round); })()`);
    assert.ok(Math.max(...sides) - Math.min(...sides) <= 1, `one room beside the chosen icon and beside the chosen row: ${sides}`);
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

    // A row's icon drawn after the fit makes the table wider and its box taller in one frame: the table is fitted again.
    // The page keeps its scroll bar and the table is settled first, so nothing else has it fitted again.
    // At the first width that shows a column the table can still drop: a day of another year says its year and takes more room.
    const SPARE = `(async () => { const f = async (n) => { while (n--) await new Promise((r) => requestAnimationFrame(r)); }; document.documentElement.style.overflowY = 'scroll'; await f(6);
      const t = [...document.querySelectorAll('#cc-main > section:not([hidden]) table')].find((x) => x.getClientRects().length); return !!t && (t._fitRanks || []).some((c) => !c.keep && !c.go && !c.th.classList.contains('cc-col-off')); })()`;
    let spare = false;
    for (let w = 400; w <= 700 && !spare; w += 20) { await size(w); await on('#history'); spare = await run(SPARE); }
    assert.ok(spare, 'a phone\'s width shows a column the table can drop');
    const grown = await run(`(async () => { const t = [...document.querySelectorAll('#cc-main > section:not([hidden]) table')].find((x) => x.getClientRects().length), box = t.parentElement, frames = async (n) => { while (n--) await new Promise((r) => requestAnimationFrame(r)); };
      document.documentElement.style.overflowY = 'scroll'; await frames(6); const c = [...t.tBodies].flatMap((b) => [...b.rows]).filter((r) => r.cells.length > 1).map((r) => r.querySelector('.cc-fit-title')).find(Boolean);
      for (let k = 0; k < 2; k++) { const none = document.createElement('i'); c.append(none); await frames(3); none.remove(); await frames(3); }
      const before = [t.offsetWidth, box.clientWidth], icon = document.createElement('i'); icon.style.cssText = 'display: block; height: 60px'; c.append(icon);
      for (let w = 100; w < 700 && t.offsetWidth <= box.clientWidth + 8; w += 4) icon.style.width = w + 'px';
      const wide = t.offsetWidth; await frames(6); const after = [t.offsetWidth, box.clientWidth]; icon.remove(); document.documentElement.style.overflowY = ''; return { before, wide, after }; })()`);
    assert.ok(grown.before[0] <= grown.before[1] + 1 && grown.wide > grown.before[1] + 1, `the icon makes the table too wide: ${JSON.stringify(grown)}`);
    assert.ok(grown.after[0] <= grown.after[1] + 1, `fitted again: ${JSON.stringify(grown)}`);
    await size(390);

    // Documentation: with no room for the File column, each row says its page under what it is for. Wide, its column does.
    if (pages.includes('#documentation')) {
      const under = `[...document.querySelectorAll('#documentation .cc-il tbody tr')].filter((r) => r.getClientRects().length && r.querySelector('.cc-il-under')).map((r) => [r.querySelector('.cc-il-file').getClientRects().length > 0, r.querySelector('.cc-il-under').getClientRects().length > 0, !!r.querySelector('.cc-il-under').textContent.trim()].join())`;
      await on('#documentation');
      const small = await run(under); assert.ok(small.length, 'the fixture has pages in its table');
      assert.deepEqual([...new Set(small)], ['false,true,true'], 'on a phone');
      const said = await run("[...document.querySelectorAll('#documentation .cc-il-under')].map((e) => e.textContent.trim())");
      for (const n of ['guides/start/overview.md', 'guides/theming/overview.md']) assert.ok(said.includes(n), `${n} in ${said}`);
      await size(1440); await until(`(${under}).every((x) => x === 'true,false,true')`, 'wide, the column says it alone');
      await size(390);
    }

    // Activity drawn again (a theme made or renamed) keeps the label over its title.
    await on('#history');
    const LABEL = "(document.querySelector('#history > .cc-section-badge') || {}).textContent || ''", label = await run(LABEL); assert.ok(label, 'Activity has its label');
    await run("(() => { const T = window.CC.themes, log = T.log; T.log = () => [...log(), { at: new Date().toISOString(), change: 'renamed', source: 'themes', kind: 'theme', made: 'x', name: 'Night', base: '' }]; try { document.dispatchEvent(new CustomEvent('cc-themes')); } finally { T.log = log; } })()");
    await until("!!document.querySelector('#history .cc-todo-head')", 'Activity is drawn again'); assert.equal(await run(LABEL), label, 'with its label');

    // A component whose parts cannot wrap is drawn smaller in its card, never cut by its own edge.
    await size(360); await on('#components');
    await until("!!document.querySelector('#components .cc-view-switch')", 'the components have their views');
    await run("[...document.querySelectorAll('#components .cc-view-switch [data-v], #components .cc-view-switch button, #components .cc-view-switch label')].find((b) => /grid/i.test(b.textContent + b.title + (b.getAttribute('aria-label') || ''))).click()");
    await until("[...document.querySelectorAll('#components .cc-cgrid-stage > .cc-thumb-live')].some((k) => k.clientWidth && /scale/.test(k.style.transform))", 'the cards are drawn');
    const CARD = "[...document.querySelectorAll('#components .cc-cgrid-stage > .cc-thumb-live')].find((k) => k.clientWidth)";
    await run(`(() => { const k = ${CARD}; k.className = 'cc-thumb-live'; k.setAttribute('style', 'display: flex; box-sizing: border-box; padding: 8px 16px; overflow: clip; border: 1px solid; background: #333'); k.innerHTML = '<div style="flex: none; width: 320px; height: 24px; border: 1px solid">Search</div>'; })()`);
    await until(`(() => { const k = ${CARD}, a = k.parentElement.getBoundingClientRect(), b = k.getBoundingClientRect(), c = k.firstChild.getBoundingClientRect(); return k.scrollWidth <= k.clientWidth + 1 && b.left >= a.left && b.right <= a.right && c.right <= b.right; })()`, 'the bar is whole in its card');
    // A label that shares its room with the field beside it stands clear of it: the bar is as wide as that takes, then drawn smaller.
    await run(`(() => { const k = ${CARD}; k.innerHTML = '<div style="flex: 1 1 0; min-width: 0; display: flex"><span style="flex: none; white-space: nowrap">Local scan</span></div><div style="flex: none; width: 320px; height: 24px; border: 1px solid">Search</div><div style="flex: 1 1 0; min-width: 0"></div>'; })()`);
    const CLEAR = `(() => { const k = ${CARD}, a = k.parentElement.getBoundingClientRect(), b = k.getBoundingClientRect(), l = k.querySelector('span').getBoundingClientRect(), f = k.children[1].getBoundingClientRect(); return l.width > 0 && l.right < f.left && b.left >= a.left && b.right <= a.right && f.right <= b.right; })()`;
    await until(CLEAR, 'the label stands clear of the field beside it');
    await size(1280); await until(CLEAR, 'and on a wide screen'); await size(360);

    // A phone's keyboard open: what is left to see is told, and a dialog, a side panel and the search end over it.
    const keyboard = (px) => run(`(() => { const v = window.visualViewport; if (${px}) Object.defineProperty(v, 'height', { configurable: true, get: () => window.innerHeight - ${px} }); else delete v.height; v.dispatchEvent(new Event('resize')); })()`);
    const ASK = `window.answered = null; window.CC.ask({ title: 'Rename Night', text: ${inPage('A long word about it. '.repeat(40))}, yes: 'Rename', body: '<div class="cc-add-field"><label class="cc-add-label" for="t-name">Name</label><input type="text" class="cc-input" id="t-name" value="Night"></div>', then: (d) => { window.answered = d.querySelector('input').value; } }, null)`;
    for (const [width, scheme] of [[360, 'light'], [390, 'dark'], [412, 'light']]) {
      await size(width); await media(scheme); await run(`${ASK}, 0`); await keyboard(340);
      const SIGHT = "(() => { const d = document.querySelector('.cc-dialog[open]'), v = visualViewport.height, w = d.getBoundingClientRect(); return !d.getAnimations().some((a) => a.playState === 'running') && w.top >= 0 && w.bottom <= v + 1 && [...d.querySelectorAll('[data-yes], [data-no]')].every((b) => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= v && r.right <= innerWidth && b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }); })()";
      await until(SIGHT, `both buttons are over the keyboard at ${width}px`);
      const field = await run("(() => { const f = document.querySelector('.cc-dialog[open] input'), s = getComputedStyle(f, '::selection'), n = (c) => c.match(/[\\d.]+/g).slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }), l = (c) => { const [r, g, b] = n(c); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, [a, b] = [l(s.color), l(s.backgroundColor)].sort((x, y) => y - x); return { off: f.autocomplete, key: f.enterKeyHint, other: f.dataset.formType, ratio: (a + 0.05) / (b + 0.05), clear: s.backgroundColor === 'rgba(0, 0, 0, 0)' }; })()");
      assert.deepEqual([field.off, field.key, field.other, field.clear], ['off', 'done', 'other', false]); assert.ok(field.ratio >= 4.5, `what is selected reads: ${field.ratio}`);
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }, sessionId);
      await until("window.answered === 'Night' && !document.querySelector('.cc-dialog[open]')", 'Enter answers it'); await keyboard(0);
    }
    await size(390); await on('#tokens'); await run("document.querySelector('#tokens tbody tr[data-token]').click()");
    await until("!!document.querySelector('.cc-comp-panel.is-open')", 'a panel opens'); await keyboard(340);
    assert.equal(await run("Math.round(document.querySelector('.cc-comp-panel.is-open .cc-comp-panel-box').getBoundingClientRect().bottom)"), 440, 'a side panel ends over the keyboard'); await keyboard(0);
    assert.equal(await run("Math.round(document.querySelector('.cc-comp-panel.is-open .cc-comp-panel-box').getBoundingClientRect().bottom)"), 780, 'and is whole again without it');
    for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }, sessionId);
    await until("!document.querySelector('.cc-comp-panel.is-open')", 'and it closes'); await size(390);

    // The theme editor under a finger: it opens on its panel, no field in use, so the keyboard waits for a tap; its zoom
    // stands off the preview; and with the keyboard open every field and its label stand between the tabs and the buttons.
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 1, mobile: true }, sessionId);
    await send('Emulation.setTouchEmulationEnabled', { enabled: true }, sessionId);
    const TYPED = "document.activeElement.matches('input, textarea')";
    for (const hash of pages.filter((h) => !h.startsWith('#c-'))) {
      const id = await on(hash);
      assert.deepEqual((await run(phoneExpression(id))).filter((f) => f.kind === 'keyboardup').map(phoneLine), [], `${hash}: no list brings the keyboard up`);
    }
    await on('#themes'); await until("!!window.CC?.themes && !!document.querySelector('#themes .cc-th-new [data-menu-open]')", 'the Themes page');
    await run("(window.CC.themes.make('scratch', document.querySelector('#themes .cc-th-new [data-menu-open]')), 0)");
    const FIELDS = "[...document.querySelectorAll('#cc-theme-panel :is(input:not([type=\"range\"], [type=\"checkbox\"], [type=\"radio\"], [type=\"file\"], [type=\"color\"]), textarea)')].filter((x) => x.getClientRects().length && !x.disabled && !x.closest('[aria-hidden=\"true\"], .cc-ts-stage'))";
    await until(`!!document.querySelector('#cc-theme-panel.is-open #ts-name') && ${FIELDS}.length > 3`, 'the editor opens');
    assert.equal(await run(`!${TYPED} && !!document.activeElement.closest('#cc-theme-panel')`), true, 'it opens on its panel, no field in use');
    const over = await run("(() => { const z = document.querySelector('#cc-theme-panel .cc-te-zoom'), s = document.querySelector('#cc-theme-panel .cc-ts-stage'); if (!z || !s || !z.getClientRects().length) return null; return Math.round(s.getBoundingClientRect().bottom - z.getBoundingClientRect().top); })()");
    assert.ok(over === null || over <= 0, `the zoom stands off the preview: ${over}px on it`);
    for (const view of ['base', 'all', 'comp']) {
      await run(`document.querySelector('#cc-theme-panel [data-te-view="${view}"]').click()`); await until(`${FIELDS}.length > 0`, view);
      for (let i = 0, n = await run(`${FIELDS}.length`); i < n; i++) {
        await run(`(() => { const f = ${FIELDS}[${i}]; f.scrollIntoView({ block: 'center' }); f.focus({ preventScroll: true }); })()`); await keyboard(340);
        await until(`(() => { const f = document.activeElement, r = f.getBoundingClientRect(), own = f.closest('.pg-ctl'), l = own && [...own.querySelectorAll('.cc-mode-label')].find((x) => x.getClientRects().length), at = (e, y) => { const b = e.getBoundingClientRect(), p = document.elementFromPoint(b.left + 4, y(b)); return !!p && (e.contains(p) || p.contains(e)); };
          return ${TYPED} && r.bottom <= 440 && at(f, (b) => b.top + 3) && at(f, (b) => b.top + b.height / 2) && (!l || at(l, (b) => b.top + b.height / 2)) && [...document.querySelectorAll('#cc-theme-panel .cc-ts-actions button')].filter((x) => x.getClientRects().length).every((x) => x.getBoundingClientRect().bottom <= 440); })()`, `${view}, field ${i + 1}: it, its label and the buttons are over the keyboard`);
        await keyboard(0);
      }
    }
    // The first field, one in the middle and the last: the whole box, not a point of it, between the tabs and the buttons, and ringed.
    await run("document.querySelector('#cc-theme-panel [data-te-view=\"base\"]').click()"); await until(`${FIELDS}.length > 3`, 'Basics');
    const many = await run(`${FIELDS}.length`);
    for (const i of [0, Math.floor(many / 2), many - 1]) {
      await run(`(() => { document.activeElement.blur(); const f = ${FIELDS}[${i}]; f.scrollIntoView({ block: 'center' }); f.focus({ preventScroll: true }); })()`); await keyboard(340);
      await until(`(() => { const f = document.activeElement, b = f.closest('.cc-input').getBoundingClientRect(), tabs = document.querySelector('#cc-theme-panel .cc-ts-pick-head').getBoundingClientRect(), foot = document.querySelector('#cc-theme-panel .cc-ts-actions').getBoundingClientRect(); return b.top >= tabs.bottom && b.bottom <= foot.top; })()`, `field ${i + 1} of ${many} is whole between the tabs and the buttons`);
      assert.equal(await run("getComputedStyle(document.activeElement.closest('.cc-input')).outlineStyle"), 'solid', `field ${i + 1} of ${many} shows it is in use`);
      await keyboard(0);
    }
    assert.equal(await run("Math.round(document.querySelector('#cc-theme-panel .cc-comp-panel-box').getBoundingClientRect().bottom)"), 780, 'whole again without the keyboard');
    await run("document.querySelector('#cc-theme-panel [data-te-view=\"base\"]').click(); document.querySelector('#cc-theme-panel .cc-ts-actions [data-ts=\"cancel\"]').click()");
    await until("!document.querySelector('#cc-theme-panel.is-open')", 'and it closes');
    await send('Emulation.setTouchEmulationEnabled', { enabled: false }, sessionId); await size(390);

    // The hover a finger leaves behind fills nothing.
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 1, mobile: true }, sessionId);
    await send('Emulation.setTouchEmulationEnabled', { enabled: true }, sessionId);
    assert.deepEqual(await run("[matchMedia('(hover: none)').matches, getComputedStyle(document.documentElement).getPropertyValue('--cc-hover-fill').trim()]"), [true, 'transparent']);
    await send('Emulation.setTouchEmulationEnabled', { enabled: false }, sessionId);
    await size(390);

    // The note of a check that runs: one line along the foot, the whole width.
    // Where scrollbars take room, one left from the wide size goes a moment after the page is narrow again: one that stays is a fault.
    await until('((d) => d.scrollWidth <= d.clientWidth && d.clientHeight === innerHeight)(document.documentElement)', 'nothing sticks out sideways, and no scrollbar lies under the page');
    const note = await run(`(() => { const n = document.querySelector('.cc-running'), was = n.hidden; n.hidden = false; n.getAnimations().forEach((a) => a.finish()); const b = n.getBoundingClientRect(), o = { left: b.left, right: b.right, bottom: b.bottom, wide: document.documentElement.clientWidth, tall: b.height, words: n.innerText.replace(/\\s+/g, ' ').trim() }; n.hidden = was; return o; })()`);
    assert.deepEqual([note.left, note.right, note.bottom], [0, note.wide, 780]);
    assert.ok(note.tall <= 56, `one line, not ${note.tall}px`);
    assert.match(note.words, /^Accessibility tests/);

    // Usage's chart under a finger, with real touches. Sideways the day goes with it and stays when it lifts, held at the
    // first and the last. Up and down is the page's scroll. The bubble's button opens the day the bubble says.
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 1, mobile: true }, sessionId);
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 }, sessionId);
    await on('#usage');
    await until("!!document.querySelector('#usage .cc-usage-strips .cc-usage-plot > svg')", 'the chart is drawn');
    const CHART = "document.querySelector('#usage .cc-usage-strips')";
    const seen = () => run(`(() => { const b = ${CHART}, box = (q) => { const r = b.querySelector(q).getBoundingClientRect(); return { l: r.left, r: r.right, x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, m = document.getElementById('cc-usage-panel'); return { on: b.matches('.is-on'), day: b.querySelector('.cc-usage-dayname').textContent, line: box('.cc-usage-at').l, bubble: box('.cc-usage-peek'), go: box('[data-day-go]'), plot: box('.cc-usage-plot'), open: !!m && m.matches('.is-open') && m.querySelector('.cc-row-detail').textContent }; })()`);
    const frames = () => run('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
    const touch = (type, x, y) => send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y }] }, sessionId);
    // A tap is down and up at once, as a finger's is.
    const finger = async (from, to) => { if (!to) { await Promise.all([touch('touchStart', ...from), touch('touchEnd')]); await frames(); return seen(); } await touch('touchStart', ...from); for (let i = 1; i <= 8; i++) await touch('touchMove', from[0] + (to[0] - from[0]) * i / 8, from[1] + (to[1] - from[1]) * i / 8); await frames(); const mid = await seen(); await touch('touchEnd'); await frames(); return mid; };
    const top = async () => { await run(`${CHART}.scrollIntoView({ block: 'start', behavior: 'instant' }); window.scrollBy({ top: -200, behavior: 'instant' })`); await frames(); return run(`${CHART}.querySelector('.cc-usage-plot').getBoundingClientRect().top + 20`); };
    let y = await top();
    await finger([200, y]); await until(`${CHART}.matches('.is-on')`, 'a tap picks a day'); const first = await seen();
    const mid = await finger([200, y], [300, y + 4]), after = await seen();
    assert.notEqual(after.day, first.day, 'a drag changes the day'); assert.equal(after.day, mid.day, 'and it stays when the finger lifts');
    assert.ok(Math.abs(mid.line - 300) < 12, `the line is under the finger: ${mid.line}`);
    assert.ok(mid.bubble.r < mid.line || mid.bubble.l > mid.line, 'the bubble beside the line, never over it, while the finger drags');
    for (const [to, end] of [[2, 'l'], [388, 'r']]) {
      const there = await finger([200, y], [to, y]), rest = await seen();
      assert.ok(Math.abs(there.line - there.plot[end]) < 12, `held at the ${end === 'l' ? 'first' : 'last'} day: ${there.line}`);
      for (const x of [there, rest]) assert.ok(x.bubble.l >= 0 && x.bubble.r <= 390, `the bubble is on the screen: ${x.bubble.l} to ${x.bubble.r}`);
    }
    // Up and down: the page goes, the day does not.
    await finger([200, y], [260, y]); const held2 = await seen(), was = await run('window.scrollY');
    await finger([200, y + 160], [203, y]); await until(`Math.abs(window.scrollY - ${was}) > 40`, 'the page scrolls');
    assert.equal((await seen()).day, held2.day, 'the day is left alone');
    // The button opens as the finger lifts, with no click from the browser: a phone gives none after a press of half a second.
    y = await top(); await finger([200, y], [250, y]); const slow = await seen();
    const lifted = await run(`(() => { const b = ${CHART}, at = { bubbles: true, cancelable: true, clientX: ${slow.go.x}, clientY: ${slow.go.y} }, p = (type) => b.dispatchEvent(new PointerEvent(type, { ...at, pointerId: 77, pointerType: 'touch', isPrimary: true })); p('pointerdown'); p('pointerup'); const e = new TouchEvent('touchend', { bubbles: true, cancelable: true }); b.dispatchEvent(e); return e.defaultPrevented; })()`);
    assert.equal(lifted, true, 'the lift is the button\'s own, so no click follows it into the panel'); await until("(document.getElementById('cc-usage-panel') || document.body).matches('.is-open')", 'a press with no click opens the detail');
    assert.ok((await seen()).open.includes(slow.day), `the detail of ${slow.day}`);
    for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }, sessionId);
    await until("!document.querySelector('#cc-usage-panel:not([hidden])')", 'and it closes');
    // One tap on the button, off its middle, opens that day. Closed, the day is there again. A drag from it opens nothing.
    y = await top(); await finger([200, y], [250, y]); const pick = await seen(); await run("window.sent = []; for (const t of ['pointerdown', 'pointerup', 'pointercancel', 'touchend', 'click', 'contextmenu']) addEventListener(t, (e) => window.sent.push(`${t} ${Math.round(e.timeStamp)}${e.defaultPrevented ? ' taken' : ''}`), true)");
    const tapped = await finger([pick.go.x + 14, pick.go.y - 12]); await until("(document.getElementById('cc-usage-panel') || document.body).matches('.is-open')", `the button opens the detail: ${JSON.stringify({ pick, tapped, sent: await run('window.sent') })}`);
    assert.ok((await seen()).open.includes(pick.day), `the detail of ${pick.day}`);
    for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }, sessionId);
    await until(`${CHART}.matches('.is-on') && !document.querySelector('#cc-usage-panel:not([hidden])')`, 'closed, the day is chosen still'); const again2 = await seen(); assert.equal(again2.day, pick.day);
    await finger([again2.go.x, again2.go.y], [again2.go.x - 80, again2.go.y]); const moved = await seen();
    assert.notEqual(moved.day, pick.day, 'a drag from the button changes the day'); assert.equal(moved.open, false, 'and opens nothing');
    await run(`${CHART}.focus()`); await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }, sessionId);
    await until(`(document.getElementById('cc-usage-panel') || document.body).matches('.is-open') && document.querySelector('#cc-usage-panel .cc-row-detail').textContent.includes(${inPage(moved.day)})`, 'Enter opens it too');
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }, sessionId);
    await until("!document.querySelector('#cc-usage-panel:not([hidden])')", 'and it closes');
    await send('Emulation.setTouchEmulationEnabled', { enabled: false }, sessionId);
    await size(390);

    // (A scroll bar that takes room, as Linux and Windows draw it, is the panel's own: the room is what it leaves.)
    // The token editor: its cards between equal margins, its buttons' bar edge to edge, nothing showing between its stuck heads.
    await on('#tokens');
    await run("document.querySelector('#tokens tbody tr[data-token]').click()");
    const EDIT = "[...document.querySelectorAll('.cc-comp-panel.is-open button')].find((b) => /Edit value/.test(b.textContent))";
    await until(`!!${EDIT}`, 'a token opens with its value to edit');
    await run(`${EDIT}.click()`);
    await until("!!document.querySelector('#cc-whatif-panel.is-open .cc-te-foot')", 'the editor opens');
    const PANEL = `(() => { const p = document.querySelector('#cc-whatif-panel'), box = (q) => { const e = p.querySelector(q); return e && e.getClientRects().length ? e.getBoundingClientRect() : null; }, i = box('.cc-cgrid-item'), f = box('.cc-te-foot'), h = box('.cc-panel-head'), w = box('.cc-wi-head'), d = p.querySelector('.cc-tk-detail'), all = d.getBoundingClientRect(), W = all.left + d.clientWidth; return { all: [all.left, innerWidth - all.right], card: i && [Math.round(i.left), Math.round(W - i.right)], foot: [f.left, W - f.right], gap: w && Math.round(w.top - h.bottom) }; })()`;
    await until(`(() => { const x = ${PANEL}; return [...x.all, ...x.foot].every((n) => n === 0); })()`, 'the buttons reach both sides');
    const at = await run(PANEL);
    if (at.card) assert.equal(at.card[0], at.card[1], `margins alike: ${at.card}`);
    if (await run("(() => { const d = document.querySelector('#cc-whatif-panel .cc-tk-detail'), w = d.querySelector('.cc-wi-head'); if (!w || d.scrollHeight < d.clientHeight + 400) return false; d.scrollTop = 500; return true; })()"))
      await until(`(() => { const x = ${PANEL}; return x.gap !== null && x.gap <= 0; })()`, 'no strip between the stuck heads');
  } finally { close(); browser.kill(); await served.close(); }
});
