// A theme is started from another one, or from the system itself, in an editor that shows it: its components drawn beside
// the form, and the form holding what that theme already says, in light and in dark. On 28 December 2026 the public example
// opened with neither: its list of components had never been written, so nothing was drawn, and a theme kept with its CSS
// and not the editor's own choices opened on the system's values. Invented names only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { systemSlug } from '../lib/theme-editor.mjs';
import { fixtureProject, budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const MARK = '<script type="application/json" id="cc-theme-editor-data">';

test('whatever a theme is started from, its components are drawn and the form says what it says', { timeout: budget(300000) }, async (t) => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'tidepool-figma'), 'tp-starts-');
  const ref = join(ENGINE, 'test', 'skill-evals', 'build-reference');
  for (const p of ['src/styles/tokens.css', 'src/components/chip.css', 'src/components/Chip.jsx', 'src/components/button.css', 'src/components/Button.jsx']) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), readFileSync(join(ref, p), 'utf8')); }
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')), themes = tempDir('theme-starts-'), sys = systemSlug(cfg);
  // Two themes kept as a build finds them: their CSS alone, one of them made from the other.
  const theme = (id, name, from, fromKey, light, dark, radius) => {
    const say = (c, more = '') => `{ --button-background: ${c};${more} }`, html = `html[data-ts-theme="${id}"][data-ts-theme]`;
    writeFileSync(join(themes, sys, `${name}.theme.json`), JSON.stringify({ id, v: 6, name, from, ...(fromKey ? { fromKey } : {}), base: '', changed: '2026-11-01T00:00:00.000Z', css: `:is(${html}, ${html} [data-theme]) ${say(light, ` --radii-button: ${radius};`)}\n:is(${html}[data-theme="dark"], ${html} [data-theme="dark"]) ${say(dark)}` }));
  };
  mkdirSync(join(themes, sys), { recursive: true });
  theme('tsharbour', 'Harbour', 'Standard', '', '#0f766e', '#5eead4', '3px');
  theme('tsquay', 'Quay', 'Harbour', 'ts:tsharbour', '#9a3412', '#fdba74', '11px');
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg, controlCenter: { ...(cfg.controlCenter ?? {}), themes } }));
  assert.equal(existsSync(join(dir, 'contracts', 'catalog.json')), false, 'no list of the components was ever written here');
  const built = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html'), html = readFileSync(page, 'utf8');
  const { specimen } = JSON.parse(new RegExp(`${MARK}([\\s\\S]*?)</script>`).exec(html)[1]);
  assert.ok(specimen.drawn > 0 && specimen.sections.length > 0, 'the build plans a preview of the components the code draws: ' + JSON.stringify(specimen).slice(0, 300));

  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  // This project reads no Figma variable: its tokens are given to the page as Figma would say them.
  const v = (figma, name, type, values) => ({ figma, var: name, collection: 'Theme', type, modes: ['Light', 'Dark'], values });
  const vars = [v('button-primary/background', '--button-background', 'colour', ['#1f5fd6', '#5b8def']), v('radii/button', '--radii-button', 'radius', ['8px', '8px'])];
  writeFileSync(page, html.replace(MARK, () => `<script>window.CC.allVars = ${JSON.stringify(vars)};</script>` + MARK));
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${page}#themes`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value;
    const until = async (expr) => { const end = Date.now() + budget(30000); let x; while (Date.now() < end) { x = await run(expr); if (x) return x; await new Promise((r) => setTimeout(r, 100)); } assert.fail(`never ready: ${expr}`); };
    await until(`!!document.querySelector('#themes .cc-th-new [data-menu-open]')?.offsetParent && document.querySelectorAll('#themes [data-th-card]').length === 3`);
    const starts = await run(`(() => { document.querySelector('#themes .cc-th-new [data-menu-open]').click(); const k = [...document.querySelectorAll('#cc-th-start [data-key]')].map((x) => [x.dataset.key, x.textContent.trim()]); document.querySelector('#themes .cc-th-new [data-menu-open]').click(); return k; })()`);
    assert.deepEqual(starts.map((x) => x[1]).sort(), ['From scratch', 'Harbour', 'Quay', 'Standard'], 'every start there is');
    const says = { Standard: ['#1f5fd6', '#5b8def', '8'], 'From scratch': ['#1f5fd6', '#5b8def', '8'], Harbour: ['#0f766e', '#5eead4', '3'], Quay: ['#9a3412', '#fdba74', '11'] };
    const form = `(() => { const p = document.getElementById('cc-theme-panel'); if (!p || !p.classList.contains('is-open') || !document.getElementById('ts-primary-d-hex')?.value) return null;
      const d = p.querySelector('.cc-ts-stage iframe')?.contentDocument; const b = d && [...d.querySelectorAll('.button')].find((x) => x.getClientRects().length); if (!b) return null;   // one in view: every component is also there put away, for the Components tab
      return { fields: ['ts-primary-hex', 'ts-primary-d-hex', 'ts-btn-r-num'].map((id) => document.getElementById(id).value), drawn: '#' + d.defaultView.getComputedStyle(b).backgroundColor.match(/\\d+/g).slice(0, 3).map((n) => (+n).toString(16).padStart(2, '0')).join('') }; })()`;
    const shut = async () => { await run(`document.querySelector('#cc-theme-panel .cc-ts-actions [data-ts="cancel"]').click()`); await until(`!document.getElementById('cc-theme-panel').classList.contains('is-open')`); };
    for (const [key, name] of starts) {
      await run(`(() => { document.querySelector('#themes .cc-th-new [data-menu-open]').click(); const x = document.querySelector('#cc-th-start [data-key=${JSON.stringify(key)}]'); if (!x.getClientRects().length) document.querySelector('#cc-th-start [data-fold]').click(); x.click(); })()`);   // a theme is a step in, under From another theme
      const got = await until(form);
      assert.deepEqual(got, { fields: says[name], drawn: says[name][0] }, `started from ${name}`);
      await shut();
    }
    for (const [id, name] of [['tsharbour', 'Harbour'], ['tsquay', 'Quay']]) {
      await run(`CC.themes.edit('${id}', document.body)`);
      assert.deepEqual(await until(form), { fields: says[name], drawn: says[name][0] }, `${name} edited`);
      await shut();
    }
    assert.deepEqual(errors, [], 'the page threw nothing');
    close();
  } finally { c.kill(); }
});

test('with nothing to draw, the editor says so and never leaves a blank', () => {
  const src = readFileSync(join(ENGINE, 'templates', 'control-center', 'js', '36-theme-editor.js'), 'utf8');
  assert.match(src, /!screens\.length \? '<div class="cc-ts-preview cc-ts-none"><p class="cc-empty">/);
});
