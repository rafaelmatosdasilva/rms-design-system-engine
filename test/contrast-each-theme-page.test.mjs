// A contrast failure only one theme has is shown while that theme is chosen, and never in another: the Accessibility
// page's rows, the pictures of the pair in that theme's own colours, and the text an agent reads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const HARBOR = join(ENGINE, 'test', 'fixtures', 'harbor-ds');

test('in Chrome: a contrast failure shows in the theme it is in, light and dark, and in no other', { timeout: budget(300000) }, async (t) => {
  const dir = tempDir('cc-contrast-themes-');
  cpSync(HARBOR, dir, { recursive: true });
  // The system's own text passes in both modes. Coast greys it in Dark alone; North is as readable as the system.
  const varsPath = join(dir, 'figma', 'vars.snapshot.json'), vars = JSON.parse(readFileSync(varsPath, 'utf8'));
  Object.assign(vars.color.light, { 'text/default/color': '#202830', 'surface/base/color': '#ffffff' });
  Object.assign(vars.color.dark, { 'text/default/color': '#f4f7fa', 'surface/base/color': '#0e141a' });
  writeFileSync(varsPath, JSON.stringify(vars, null, 2));
  const structPath = join(dir, 'figma', 'structure.snapshot.json'), struct = JSON.parse(readFileSync(structPath, 'utf8'));
  struct.components.badge.drawnOn = [{ fg: 'text/default/color', on: 'surface/base/color' }];
  writeFileSync(structPath, JSON.stringify(struct, null, 2));
  writeFileSync(join(dir, 'figma', 'figma-brands.snapshot.json'), JSON.stringify({ collections: [
    { name: 'Coast Theme', parent: 'Theme', root: 'Theme', modes: ['Light', 'Dark'], overrides: { 'text/default/color': { Dark: '#4a4a4a' } } },
    { name: 'North Theme', parent: 'Theme', root: 'Theme', modes: ['Light', 'Dark'], overrides: { 'text/default/color': { Dark: '#ffffff' } } },
  ] }));
  const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${page}#accessibility`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value;
    const themes = await run(`[...document.querySelector('#cc-brand-select').options].map((o) => o.value).filter((v) => v && v !== '__ts-new')`);
    assert.equal(themes.length, 2, 'both themes are offered');
    assert.ok(themes.some((k) => /coast/i.test(k)) && themes.some((k) => /north/i.test(k)));
    // The badge's contrast task found in Figma: its row, once the page has tried the badge in the theme chosen.
    const rowOf = `[...document.querySelectorAll('#accessibility tr[data-row-detail]')].find((tr) => /1\\.4\\.3/.test(tr.textContent) && /badge/.test(tr.textContent))`;
    const settled = `(() => { const tr = ${rowOf}; return !!tr && tr.getAttribute('data-status') !== 'pending' && !document.querySelector('#accessibility tr[data-status="pending"]'); })()`;
    // which: a pattern written here, never a value read from the page, so no page text is run as code.
    const choose = (which) => run(`(() => { const s = document.querySelector('#cc-brand-select'); s.value = [...s.options].map((o) => o.value).find((v) => ${which}.test(v)); s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    const designer = `(() => { const tr = ${rowOf}; return tr.getAttribute('data-status') === 'todo' && /designer/.test(tr.textContent); })()`;
    assert.equal(await waitForTrue(send, sessionId, settled, { attempts: 900 }), true, 'the page tried every component');
    assert.equal(await run(designer), false, 'the system\'s own theme passes');
    await choose('/coast/i');
    assert.equal(await waitForTrue(send, sessionId, `${settled} && ${designer}`, { attempts: 900 }), true, 'Coast fails, and shows it');
    const seen = await run(`(async () => { const tr = ${rowOf}; tr.scrollIntoView(); tr.cells[2].click(); await new Promise((r) => setTimeout(r, 400));
      const m = document.querySelector('#cc-row-panel:not([hidden])'); const said = m.textContent;
      const tiles = [...m.querySelectorAll('.cc-pair-tile')].map((x) => getComputedStyle(x.firstElementChild).color);
      const modes = [...m.querySelectorAll('.cc-pair-mode-name')].map((x) => x.textContent); m._shut?.(); return { said, tiles, modes }; })()`);
    assert.ok(seen.tiles.includes('rgb(74, 74, 74)'), `the pair is drawn in Coast's own colour (${seen.tiles.join(' ')})`);
    assert.deepEqual(seen.modes, ['Light', 'Dark']);
    await choose('/north/i');
    assert.equal(await waitForTrue(send, sessionId, `${settled} && !${designer}`, { attempts: 900 }), true, 'North never shows Coast\'s failure');
    await choose('/^$/');
    assert.equal(await waitForTrue(send, sessionId, `${settled} && !${designer}`, { attempts: 900 }), true, 'nor does the system\'s own theme');
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
  // The text an agent reads names the theme.
  const { readdirSync, statSync } = await import('node:fs');
  const files = []; const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (/badge\.md$/i.test(n)) files.push(p); } };
  walk(dirname(page));
  assert.ok(files.some((f) => /text\/default\/color.*Only in Coast\./.test(readFileSync(f, 'utf8'))), 'the badge\'s page for an agent says it is only in Coast');
});
