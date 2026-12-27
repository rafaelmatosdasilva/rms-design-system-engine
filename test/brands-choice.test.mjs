// The theme menu beside a page's title in a system with several brands (templates/control-center/js/34-b-the-theme-menu.js):
// each theme under the one it extends, by pointer and by keys, and every theme named with its brand wherever it stands.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fixtureProject, budget } from './helpers.mjs';
import { themesOf } from '../lib/control-center-bake.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('a brand opens onto its themes, a theme is named with its brand, and a theme of no brand stands beside them', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'brands-choice-');
  const name = '--button-background';   // the one button's fill: the colour each theme is known by
  const sheet = (file, colour, up = '') => writeFileSync(join(dir, file), `${up}:root { ${name}: ${colour}; }\n`);
  sheet('Harbor.css', '#5b3df5'); sheet('Summer.css', '#c2410c', '/* extends: harbor */\n'); sheet('Winter.css', '#1f3a8a', '@import "./Harbor.css";\n'); sheet('Reef.css', '#0f766e');
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  // Two products, each named in its code as drawn in a theme.
  for (const [app, theme] of [['shop', 'summer'], ['desk', 'reef']]) {
    mkdirSync(join(dir, 'apps', app), { recursive: true }); writeFileSync(join(dir, 'apps', app, 'package.json'), '{"name":"x"}');
    writeFileSync(join(dir, 'apps', app, 'ui.html'), `<!doctype html><html lang="en"><body data-theme="${theme}"><button class="tp-button" type="button">Save</button></body></html>\n`);
  }
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg, paths: { ...cfg.paths, plugins: ['shop', 'desk'] }, pluginDirs: { shop: 'apps/shop', desk: 'apps/desk' }, brands: { css: ['Harbor.css', 'Summer.css', 'Winter.css', 'Reef.css'] } }));
  // What two themes changed before this build, as an earlier one kept it: one row in each brand, at one moment.
  mkdirSync(join(dir, '.design-system-engine-out'), { recursive: true });
  writeFileSync(join(dir, '.design-system-engine-out', 'values-history.json'), JSON.stringify({ last: null, log: [['summer', 'Summer'], ['reef', 'Reef']].map(([key, name]) => ({ at: '2026-02-03T10:00:00.000Z', source: 'themes', kind: 'theme', key, name, total: 1, items: [{ name: 'button/background', change: 'changed', from: '#111111', to: '#222222' }] })) }));
  for (const args of [['--brands-css'], ['--control-center', '--no-a11y-bake']]) {
    const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  }
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${page}?brand=summer#identity`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value;
    const until = async (expr) => { const end = Date.now() + budget(30000); let v; while (Date.now() < end) { v = await run(expr); if (v) return v; await new Promise((r) => setTimeout(r, 100)); } assert.fail(`never ready: ${expr}`); };
    const LIST = `document.getElementById('cc-theme-menu')`, TREE = `document.getElementById('cc-tm-tree')`, ROWS = `[...${TREE}.querySelectorAll('.cc-tm-row')].filter((x) => x.checkVisibility({ visibilityProperty: true })).map((x) => x.textContent.trim() + ({ true: ' -', false: ' +' }[x.getAttribute('aria-expanded')] || ''))`;
    const rowsAre = async (want) => { const end = Date.now() + budget(10000); let got; do { got = await run(ROWS); if (JSON.stringify(got) === JSON.stringify(want)) return; await new Promise((r) => setTimeout(r, 50)); } while (Date.now() < end); assert.deepEqual(got, want); };   // folding is drawn over a moment
    const key = (k) => run(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: '${k}', bubbles: true, cancelable: true }))`);
    const active = () => run(`document.activeElement.textContent.trim()`);
    const value = () => run(`document.querySelector('#cc-theme-trigger .cc-dd-value').textContent`);
    await until(`!!document.querySelector('#cc-theme-trigger .cc-dd-swatch')`);
    assert.equal(await value(), 'Harbor · Summer');
    assert.equal(await run(`document.querySelector('#cc-theme-trigger .cc-dd-label').textContent`), 'Brand');
    assert.equal(await run(`document.querySelector('#cc-theme-trigger .cc-dd-swatch').style.background`), 'rgb(194, 65, 12)', 'the theme\'s own main colour');
    // It opens on the choice, each theme under the one it extends.
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);   // a small screen's button has no room for the word
    await until(`getComputedStyle(document.querySelector('#cc-theme-trigger .cc-dd-label')).display !== 'none'`);
    await run(`document.getElementById('cc-theme-trigger').click()`);
    await rowsAre(['Base system -', 'Harbor -', 'Summer', 'Winter', 'Reef']);
    assert.deepEqual([await active(), await run(`${TREE}.getAttribute('role')`), await run(`${TREE}.querySelector('[aria-selected="true"]').getAttribute('aria-label')`)], ['Summer', 'tree', 'Harbor · Summer']);
    // Open, it still says what is being chosen, in the button and over its list. The colour is nearer to the name it goes
    // with than to the word before it (the owner's, 27 December 2026).
    const named = await run(`(() => { const b = document.getElementById('cc-theme-trigger'), box = (q) => b.querySelector(q).getBoundingClientRect(), dot = box('.cc-dd-swatch'); return { label: getComputedStyle(b.querySelector('.cc-dd-label')).display !== 'none', head: ${LIST}.querySelector('.cc-tm-head').textContent, before: Math.round(dot.left - box('.cc-dd-label').right), after: Math.round(box('.cc-dd-value').left - dot.right) }; })()`);
    assert.deepEqual(named, { label: true, head: 'Brand', before: 12, after: 8 });
    // Its arrow only opens and closes: nothing is chosen, and the menu stays.
    await run(`${TREE}.querySelector('[data-v="harbor"] [data-tog]').click()`);
    await rowsAre(['Base system -', 'Harbor +', 'Reef']); assert.deepEqual([await value(), await run(`${LIST}.hidden`)], ['Harbor · Summer', false]);
    // By keys: right opens it and steps in, left goes back up and closes it, Enter chooses.
    await run(`${TREE}.querySelector('[data-v="harbor"]').focus()`);
    await key('ArrowRight'); await rowsAre(['Base system -', 'Harbor -', 'Summer', 'Winter', 'Reef']);
    await key('ArrowRight'); assert.equal(await active(), 'Summer');
    await key('ArrowLeft'); assert.equal(await active(), 'Harbor');
    await key('Enter'); assert.equal(await value(), 'Harbor · Standard', 'the brand is a theme of its own too');
    await key('ArrowLeft'); await rowsAre(['Base system -', 'Harbor +', 'Reef']);
    await key('ArrowDown'); assert.equal(await active(), 'Reef'); await key('Enter');
    assert.deepEqual([await value(), await run(`document.documentElement.getAttribute('data-brand')`), await run(`${LIST}.hidden`)], ['Reef', 'reef', false], 'chosen, and still open for the mode');
    // The menu only says what can be viewed: every row of it a theme there is, nothing to make one. Its foot opens the page that does.
    const offered = await run(`({ values: [...document.getElementById('cc-brand-select').options].map((o) => o.value), rows: [...${LIST}.querySelectorAll('.cc-dd-option, a, button')].map((x) => x.textContent.trim()), foot: ${LIST}.querySelector('.cc-tm-manage').getAttribute('href') })`);
    assert.deepEqual([offered.values, offered.foot], [['', 'harbor', 'summer', 'winter', 'reef'], '#themes']);
    assert.ok(!offered.rows.some((x) => /new|create/i.test(x)), offered.rows.join());
    await key('Escape'); assert.deepEqual([await run(`${LIST}.hidden`), await run(`document.activeElement.id`)], [true, 'cc-theme-trigger']);
    // The Themes page has them in the same order and by the same names.
    await run(`location.hash = '#themes'`);
    const cards = await until(`(() => { const l = [...document.querySelectorAll('#themes [data-th-card] .cc-cgrid-name a')].map((x) => x.textContent.trim()); return l.length && l; })()`);
    assert.deepEqual(cards, ['Base system', 'Harbor · Standard', 'Harbor · Summer', 'Harbor · Winter', 'Reef']);
    // A theme is made there, from its +, which opens the editor's panel; made, the choice lists it and can choose it.
    await until(`!!document.querySelector('#themes .cc-th-new [data-menu-open]')?.offsetParent`);   // the page shown, not only its button there
    await run(`(() => { document.querySelector('#themes .cc-th-new [data-menu-open]').click(); document.querySelector('#cc-th-start:not([hidden]) [data-key="scratch"]').click(); })()`);
    await until(`(() => { const p = document.getElementById('cc-theme-panel'); return p && !p.hidden && !!p.querySelector('#ts-name'); })()`);
    await run(`document.querySelector('#cc-theme-panel .cc-ts-actions [data-ts="cancel"]').click()`);
    await until(`!document.getElementById('cc-theme-panel').classList.contains('is-open')`);
    // The Brand filter: each brand with how many it has, in the same order, on the themes and on the products alike.
    const filter = (page) => run(`[...document.querySelectorAll('#${page} [data-pb-in]')].map((x) => x.textContent.trim())`);
    const pick = (page, k) => run(`document.querySelector('#${page} [data-pb-in="${k}"]').click()`);
    const shown = (page, card) => run(`[...document.querySelectorAll('#${page} [${card}]')].filter((x) => !x.hidden).map((x) => x.querySelector('.cc-cgrid-name a').textContent.trim())`);
    assert.deepEqual(await filter('themes'), ['All (5)', 'Base system (1)', 'Harbor (3)', 'Reef (1)']);
    await pick('themes', 'harbor');
    await until(`[...document.querySelectorAll('#themes [data-th-card]')].filter((x) => !x.hidden).length === 3`);
    assert.deepEqual(await shown('themes', 'data-th-card'), ['Harbor · Standard', 'Harbor · Summer', 'Harbor · Winter']);
    await run(`document.querySelector('#themes [data-pb-clear]').click()`);
    await until(`[...document.querySelectorAll('#themes [data-th-card]')].filter((x) => !x.hidden).length === 5`);
    assert.deepEqual(await filter('products'), ['All (2)', 'Harbor (1)', 'Reef (1)']);
    // A link opens the page with its brand chosen, the page already open or not.
    await run(`location.hash = '#products?in=reef'`);
    await until(`(document.querySelector('#products [data-pb-in="reef"]') || document.body).getAttribute('aria-selected') === 'true'`);
    assert.deepEqual(await run(`[...document.querySelectorAll('#products tr[data-prod-row]')].filter((x) => !x.hidden).length`), 1);
    // With a state chosen too, a product shows only when both let it.
    await pick('products', 'harbor'); await run(`document.querySelector('#products .cc-chip[data-chip]').click()`);
    assert.equal(await run(`[...document.querySelectorAll('#products tr[data-prod-row]')].filter((x) => !x.hidden).length`), 1);
    await run(`document.querySelector('#products .cc-chip[data-chip]').click()`);
    assert.equal(await run(`[...document.querySelectorAll('#products tr[data-prod-row]')].filter((x) => !x.hidden).length`), 1, 'the brand stays chosen when the state is let go');
    assert.match(await run(`[...document.querySelectorAll('#products tr[data-prod-row]')].find((x) => !x.hidden).textContent`), /Harbor · Summer/);
    // Activity: a change of a theme is its brand's, and the filter keeps it alone.
    await run(`location.hash = '#history'`); await until(`!!document.querySelector('#history table.cc-log')`);   // drawn the first time it opens
    const said = () => run(`[...document.querySelectorAll('#history table.cc-log tbody tr')].filter((x) => !x.hidden).map((x) => x.textContent).join(' | ')`);
    assert.match(await said(), /Harbor · Summer/);
    await pick('history', 'reef');
    assert.match(await said(), /Reef/); assert.doesNotMatch(await said(), /Summer/);
    await run(`document.querySelector('#history [data-pb-clear]').click()`);
    assert.match(await said(), /Summer.*Reef|Reef.*Summer/s);
    // Usage: the products of the brand alone, the product chosen let go when it is another brand's.
    await run(`location.hash = '#usage'`);
    const uses = (k, v) => run(`document.querySelector('#usage [data-uo="${k}"][data-v="${v}"]').click()`), listed = () => run(`[...document.querySelectorAll('#usage [data-uo="product"]')].map((x) => x.textContent.trim())`);
    const all = await listed(); assert.equal(all.length, 3);
    await uses('product', await run(`document.querySelectorAll('#usage [data-uo="product"]')[1].dataset.v`));
    const other = await run(`(() => { const chosen = document.querySelector('#usage [data-uf="product"] .cc-chip-word').textContent; return chosen; })()`);
    await uses('brand', /desk/i.test(other) ? 'harbor' : 'reef');
    assert.equal((await listed()).length, 2, 'the brand\'s own product and All');
    assert.equal(await run(`document.querySelector('#usage [data-uf="product"] .cc-chip-word').textContent`), 'All');
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});

test('every brand is measured in its own values, the one others are built on among them', () => {
  const data = { brands: { list: [{ key: 'harbor', parent: null }, { key: 'summer', parent: 'harbor' }] } };
  assert.deepEqual(themesOf(`<script type="application/json" id="cc-data">${JSON.stringify(data)}</script>`), ['default', 'harbor', 'summer']);
});
