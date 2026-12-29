// Activity shows each value that moved since the last build, before and after, under the side it moved on: a token in
// Figma, the same in the code, a theme. What an audit finds, or no longer finds, is no row.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('in Chrome: a token and a theme are rows of Activity, with the value before and after, and what an audit found is none', { timeout: budget(300000) }, async (t) => {
  const dir = tempDir('cc-activity-values-');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), dir, { recursive: true });
  const out = join(dir, '.design-system-engine-out'), varsPath = join(dir, 'figma', 'vars.snapshot.json'), brandsPath = join(dir, 'figma', 'figma-brands.snapshot.json'), cssPath = join(dir, 'styles', 'tokens.css');
  const theme = (v) => writeFileSync(brandsPath, JSON.stringify({ collections: [{ name: 'Coast Theme', parent: 'Theme', root: 'Theme', modes: ['Light', 'Dark'], overrides: { 'text/default/color': { Dark: v } } }] }));
  // A quick build writes the same page and history. A full one also reads the page's 22 pages in Chrome, which nothing here
  // looks at: three times over, that was nearly all of this test's time, and passed its fifteen minutes on a busy runner.
  const build = () => { const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--control-center', '--quick', '--no-publish'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } }); assert.equal(r.status, 0, r.stdout + r.stderr); };
  const audited = (at, items) => writeFileSync(join(out, 'differences.json'), JSON.stringify({ at, engine: 'one', total: items.length, groups: [{ component: 'badge', items }] }));
  theme('#cccccc'); build();
  audited('2026-02-01T10:00:00.000Z', [{ check: 'Token values', what: 'badge radius 4px, Figma 6px' }]); build();
  const read = () => JSON.parse(readFileSync(join(out, 'values-history.json'), 'utf8'));
  assert.deepEqual(read().log, [], 'nothing moved yet');
  const vars = JSON.parse(readFileSync(varsPath, 'utf8')); vars._updated = '2026-02-02T09:00:00.000Z'; vars.color.dark['text/default/color'] = '#fafafa'; writeFileSync(varsPath, JSON.stringify(vars));
  const css = readFileSync(cssPath, 'utf8'), at = /--hb-radius-control:\s*4px/; assert.match(css, at); writeFileSync(cssPath, css.replace(at, '--hb-radius-control: 9px'));
  theme('#dddddd'); audited('2026-02-03T10:00:00.000Z', []); build();
  assert.deepEqual(read().log.map((e) => `${e.source} ${e.kind}`).sort(), ['code tokens', 'figma tokens', 'themes theme']);

  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${join(out, 'control-center', 'index.html')}#history`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    await waitForTrue(send, sessionId, `!!document.querySelector('#history .cc-log tbody tr')`);
    const rows = (await send('Runtime.evaluate', { returnByValue: true, expression: `[...document.querySelectorAll('#history .cc-log tbody tr')].map((tr) => { tr.querySelector('.tl-go').click(); const p = document.querySelector('#cc-tl-panel'), said = p.innerText; p._shut(); return (tr.innerText + ' ' + said).replace(/\\s+/g, ' '); })` }, sessionId)).result.value;
    const has = (...words) => assert.ok(rows.some((r) => words.every((w) => r.includes(w))), `${words.join(' · ')} in ${JSON.stringify(rows)}`);
    has('Figma', 'text/default/color', 'in Dark', '#e7edf3', '#fafafa');
    has('Code', '--hb-radius-control', '4px → 9px');
    has('Themes', 'The Coast theme', '#cccccc', '#dddddd');
    assert.ok(!rows.some((r) => /Audit|Found|Fixed|Passed|Failed/.test(r)), JSON.stringify(rows));
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});
