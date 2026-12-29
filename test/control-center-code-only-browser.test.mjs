// The control center's pages read in the browser: a component only the code has has its page, its menu item and its
// Status row, and a page built from the code alone shows nothing empty.
// Split from test/control-center-code-only.test.mjs on 13 December 2026: its 15 minutes were the floor of a CI machine's time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';
import { chipVue } from './code-only-chip.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const HARBOR = join(ENGINE, 'test', 'fixtures', 'harbor-ds');

test('in the browser: with Figma\'s data a component only the code has has its page and menu item, and its Status row says what to do', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = tempDir('cc-code-only-tasks-');
  cpSync(HARBOR, dir, { recursive: true });
  writeFileSync(join(dir, 'components', 'HbChip.vue'), chipVue);
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${join(dir, '.design-system-engine-out/control-center/index.html')}#status`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression, awaitPromise = false) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise }, sessionId)).result.value;
    await waitForTrue(send, sessionId, `!!document.querySelector('#status .cc-matrix')`);
    // A component only the code has is built, so it is in the menu: the menu lists what the Code card counts as built,
    // one number on both (the owner's, 11 November 2026). Its Status row still says what to do about it.
    assert.equal(await run(`!!document.querySelector('.cc-nav a[href="#c-HbChip"]')`), true, 'in the menu, as the Code card counts it');
    assert.equal(await run(`!!document.querySelector('#status tr.cc-mx-row.is-link[data-name="HbChip"] td.cc-mx-open-cell .cc-cell-acts > button.cc-btn--icon[data-open]')`), true, 'its row opens its page');
    assert.equal(await run(`!!document.querySelector('.cc-nav a[href="#c-button"]')`), true, 'Figma\'s components are');
    // A row of the table: in the code, not in Figma; a tip on its Figma cell says what to do.
    const row = await run(`(() => { const tr = document.querySelector('#status tr.cc-mx-row[data-name="HbChip"]'); if (!tr) return ''; return [...tr.cells].slice(1, 4).map((td) => (td.querySelector('.pg-par-status') || td).textContent).join('|') + '|' + tr.cells[1].textContent; })()`);
    assert.match(row, /^Missing\|Built\|N\/A/);
    assert.match(row, /components\/HbChip\.vue/);
    assert.match(row, /Add HbChip to Figma, remove it from the code, or keep it as a known exception\./);
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});

// Built from the code alone, the page shows what it knows: no card, column, filter or area with nothing in it. Parity
// and Documentation have nothing to count without Figma, Products nothing before a product's pages are read, History
// nothing before a commit names the component (the owner's, 19 November 2026).
test('in the browser: built from the code alone, nothing is shown empty', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = tempDir('cc-code-alone-');
  cpSync(HARBOR, dir, { recursive: true });
  rmSync(join(dir, 'figma'), { recursive: true });
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')); delete cfg.componentFiles;
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify(cfg, null, 2));
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${join(dir, '.design-system-engine-out/control-center/index.html')}#status`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression, awaitPromise = false) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise }, sessionId)).result.value;
    await waitForTrue(send, sessionId, `!!document.querySelector('#status .cc-matrix') && !!document.querySelector('#status .cc-health-tile')`);
    // The cards: Code and Accessibility, never a dash over 0 of everything for Parity or Documentation.
    assert.deepEqual(await run(`[...document.querySelectorAll('#status .cc-health-label')].map((p) => p.textContent)`), ['Code', 'Accessibility'], 'these are only classes in the CSS, which the Code card says');
    // Nothing asked of a file the system does not have, in the accessibility rows either.
    assert.deepEqual(await run(`location.hash = '#accessibility', new Promise((r) => setTimeout(() => { const said = [...document.querySelectorAll('#accessibility tr')].map((x) => x.textContent); location.hash = '#status'; r(said.length > 1 ? said.filter((x) => /In Figma/.test(x)) : ['no rows']); }, 1500))`, true), []);
    // The table: no Figma, Parity or Documentation column, and no filter for them; sorted by a column that shows.
    const shown = await run(`[...document.querySelectorAll('#status .cc-matrix thead th[data-sort]')].filter((th) => getComputedStyle(th).display !== 'none').map((th) => th.textContent.trim()).filter(Boolean)`);
    assert.deepEqual(shown, ['Component', 'Code', 'Accessibility', 'Last checked']);
    assert.deepEqual(await run(`[...document.querySelectorAll('#status .cc-chip-label')].map((s) => s.textContent)`), ['Code', 'Accessibility']);
    assert.equal(await run(`!!document.querySelector('#status .cc-matrix th[aria-sort="descending"][data-sort="Accessibility"]')`), true, 'sorted by Accessibility');
    // A component's page: no Parity, Documentation, Products or History area, and the Playground points to its props.
    const first = await run(`document.querySelector('.cc-nav a[href^="#c-"]').getAttribute('href')`);
    await run(`location.hash = ${JSON.stringify(first)}`);
    await waitForTrue(send, sessionId, `!!document.querySelector('${first} .pg-areas [data-v]')`);
    const tabs = await run(`[...document.querySelectorAll('${first} .pg-areas [data-v]')].flatMap((b) => b.dataset.list ? JSON.parse(b.dataset.list).map((x) => x.v) : [b.dataset.v])`);   // a tab's own area, or every area its list holds
    for (const gone of ['parity', 'docs', 'used', 'log']) {
      assert.equal(tabs.includes(gone), false, `no ${gone} tab: ${tabs}`);
      assert.equal(await run(`!!document.querySelector('${first} .pg-area[data-area="${gone}"]')`), false, `no ${gone} area`);
    }
    assert.ok(tabs.includes('play') && tabs.includes('api'), tabs.join(' '));
    // Nothing here draws its options, so each prop says why it has no control, or the component says it has none.
    const said = JSON.parse(await run(`(() => { const p = document.querySelector('${first} .pg-controls'); return JSON.stringify({ text: p.textContent, rows: [...p.querySelectorAll('.pg-ctl')].map((r) => [!!r.querySelector('select, input, .pg-switch'), r.querySelector('.pg-ctl-none')?.textContent ?? '', r.querySelector('.cc-tip-bubble')?.textContent ?? '']) }); })()`));
    if (!said.rows.length) assert.match(said.text, /Its props are under Code|Its code declares no props/);
    for (const [control, short, why] of said.rows) assert.ok(control || (short && why.length > 20), JSON.stringify(said.rows));
    assert.doesNotMatch(await run(`document.querySelector('${first}').textContent`), /none in Figma/);
    assert.deepEqual(errors, []);
    // Every component built, with nothing but the code to compare it with: Code could only say 100%, so no card, column or
    // filter of it, and a link that filters by it still shows every row.
    const assets = join(dir, '.design-system-engine-out/control-center/assets');
    for (const f of readdirSync(assets).filter((x) => /^index\.data\..*\.js$/.test(x))) appendFileSync(join(assets, f), '\nself.CC_DATA.noFigma = true;\nself.CC_DATA.components.forEach(function (c) { c.codeOnly = true; });');
    const again = await openPage(send, `file://${join(dir, '.design-system-engine-out/control-center/index.html')}#status?code=Missing`);
    const see = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, again.sessionId)).result.value;
    await waitForTrue(send, again.sessionId, `!!document.querySelector('#status .cc-matrix') && !!document.querySelector('#status .cc-health-tile')`, { attempts: 400, intervalMs: 50, tolerateErrors: true });
    assert.equal(await see(`[...document.querySelectorAll('#status .cc-health-label, #status .cc-chip-label')].some((p) => p.textContent === 'Code')`), false, 'no Code card and no filter');
    assert.equal(await see(`[...document.querySelectorAll('#status .cc-matrix thead th')].some((th) => th.textContent.trim() === 'Code' && getComputedStyle(th).display !== 'none')`), false, 'no Code column');
    assert.ok(await waitForTrue(send, again.sessionId, `[...document.querySelectorAll('#status .cc-mx-row')].filter((r) => !r.hidden && r.offsetHeight).length > 0`, { attempts: 400, intervalMs: 50 }), 'its rows are there');
    close();
  } finally { c.kill(); }
});

// The code's own comment says how to use a component (@useWhen, @dontUse, @a11y) and there is no Figma file: that is the
// system's documentation, so the Documentation page and the component's own area show it, every piece from the code.
test('in the browser: with no Figma, what the code says of how to use a component is its documentation', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = tempDir('cc-code-docs-');
  cpSync(HARBOR, dir, { recursive: true });
  rmSync(join(dir, 'figma'), { recursive: true });
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')); delete cfg.componentFiles; cfg.figmaFileKey = '';
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify(cfg, null, 2));
  writeFileSync(join(dir, 'components', 'HbChip.vue'), chipVue.replace('withDefaults(', '/**\n * A chip that narrows a list to one kind of thing.\n * @useWhen a list can be narrowed by a few known kinds\n * @dontUse for an action, a button says it better\n * @a11y say in its label what the list is narrowed to\n */\nwithDefaults('));
  // Tokens named by their role, with a family for each text style and sizes up to a poster's: for the theme editor below.
  appendFileSync(join(dir, 'styles', 'tokens.css'), `
:root { --hb-sand-300: #f4efdc; --hb-rust-800: #96480b;
  --hb-theme-color-background-default: var(--hb-sand-300); --hb-theme-color-fill-accent: var(--hb-rust-800);
  --hb-type-font-family-tall: Oswald; --hb-type-font-family-plain: Lato;
  --hb-theme-type-display-font-family: var(--hb-type-font-family-tall); --hb-theme-type-body-font-family: var(--hb-type-font-family-plain);
  --hb-theme-type-poster-font-size: 20rem; --hb-theme-type-display-font-size: 10rem; --hb-theme-type-headline-font-size: 2.5rem; --hb-theme-type-title-font-size: 1.5rem; --hb-theme-type-body-font-size: 1rem; --hb-theme-type-meta-font-size: 0.75rem; }
.hb-badge { font-family: var(--hb-theme-type-body-font-family); }
`);
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  // The specimen's plan, which a build with no catalog of components leaves empty: one section, for the editor to draw.
  const page = join(dir, '.design-system-engine-out/control-center/index.html'), html = readFileSync(page, 'utf8'), empty = '"specimen":{"sections":[]';
  assert.ok(html.includes(empty));
  writeFileSync(page, html.replace(empty, () => '"specimen":{"sections":[{"key":"actions","title":"Actions","components":["button"]}]'));
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${join(dir, '.design-system-engine-out/control-center/index.html')}#documentation`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value;
    assert.ok(await waitForTrue(send, sessionId, `!!document.querySelector('#documentation tbody tr[data-il-row]')`, { attempts: 400, tolerateErrors: true }), 'the page has a row a component');
    // One with part of it written is to review, not missing, and the code's card counts what is written, not whole components.
    assert.equal(await run(`[...document.querySelectorAll('#documentation tbody tr[data-il-row]')].find((x) => /HbChip/.test(x.textContent)).textContent.includes('Review')`), true);
    assert.ok(await run(`Number([...document.querySelectorAll('#documentation .cc-health-tile')].find((x) => x.querySelector('.cc-health-label').textContent === 'Code').querySelector('.cc-health-done b').textContent)`) >= 4, 'the pieces written in the code are counted');
    const said = await run(`(async () => { const tr = [...document.querySelectorAll('#documentation tbody tr[data-il-row]')].find((x) => /HbChip/.test(x.textContent)); tr.cells[1].click(); await new Promise((r) => setTimeout(r, 400)); return document.querySelector('#cc-il-panel').textContent; })()`);
    for (const words of [/narrows a list to one kind of thing/, /When to use/, /narrowed by a few known kinds/, /a button says it better/, /Accessibility/, /what the list is narrowed to/, /Button: its root is a <button>/]) assert.match(said, words);
    assert.doesNotMatch(said, /Figma/, 'nothing is asked of a Figma file the system does not have');
    assert.equal(await run(`!!document.querySelector('.cc-nav a[href="#documentation"]')`), true, 'and it is in the menu');
    // The theme editor finds the family, the main colour and the background by their role, draws its samples at reading
    // sizes, and builds what a web component keeps in its shadow root.
    await run(`(() => { const x = CC.components[0]; x.renders = []; x.name = 'noteButton'; x.markup = '<hb-note><template shadowrootmode="open"><style>b { color: var(--hb-theme-color-fill-accent); }</style><b>Inside it</b></template></hb-note>'; x.markups = []; location.hash = '#themes'; })()`);
    assert.ok(await waitForTrue(send, sessionId, `!!document.querySelector('#themes .cc-th-new [data-menu-open]')?.offsetParent`, { attempts: 400, tolerateErrors: true }));
    await run(`(() => { document.querySelector('#themes .cc-th-new [data-menu-open]').click(); document.querySelector('#cc-th-start [data-key="scratch"]').click(); })()`);
    const inFrame = `[...document.querySelectorAll('iframe')].map((f) => f.contentDocument).find((d) => d && d.querySelector('.cc-spec'))`;
    assert.ok(await waitForTrue(send, sessionId, `!!(${inFrame}) && !!document.querySelector('#ts-font')`, { attempts: 400, tolerateErrors: true }), 'the editor draws its preview');
    const ed = await run(`(() => { const d = ${inFrame}, w = d.defaultView, s = w.getComputedStyle(d.querySelector('.cc-spec')); const host = [...d.querySelectorAll('hb-note')].find((x) => x.shadowRoot); return { bg: s.backgroundColor, text: s.color, font: s.fontFamily, sizes: [...d.querySelectorAll('.cc-te-s-type p')].map((p) => w.getComputedStyle(p).fontSize), inside: host ? host.shadowRoot.querySelector('b').textContent : null, primary: document.querySelector('#ts-primary-hex').value.toLowerCase(), shown: !document.querySelector('#ts-primary-hex').closest('.pg-ctl').hidden }; })()`);
    // One look at all of it: the text is the system's own text-default, which it had before these were added. A heading,
    // a subtitle, body text and a caption, never the largest sizes there are.
    assert.deepEqual({ ...ed, font: ed.font.replace(/"/g, '').split(',')[0] }, { bg: 'rgb(244, 239, 220)', text: 'rgb(21, 32, 43)', font: 'Lato', sizes: ['40px', '24px', '16px', '12px'], inside: 'Inside it', primary: '#96480b', shown: true });
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});
