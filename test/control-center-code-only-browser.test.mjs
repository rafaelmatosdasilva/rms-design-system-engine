// The control center's pages read in the browser: a component only the code has has its page, its menu item and its
// Status row, and a page built from the code alone shows nothing empty.
// Split from test/control-center-code-only.test.mjs on 13 December 2026: its 15 minutes were the floor of a CI machine's time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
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
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value;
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
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value;
    await waitForTrue(send, sessionId, `!!document.querySelector('#status .cc-matrix') && !!document.querySelector('#status .cc-health-tile')`);
    // The cards: Code and Accessibility, never a dash over 0 of everything for Parity or Documentation.
    assert.deepEqual(await run(`[...document.querySelectorAll('#status .cc-health-label')].map((p) => p.textContent)`), ['Code', 'Accessibility']);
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
    close();
  } finally { c.kill(); }
});
