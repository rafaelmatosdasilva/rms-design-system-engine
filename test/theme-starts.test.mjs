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
import { fixtureProject, budget, tempDir, inPage } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const MARK = '<script type="application/json" id="cc-theme-editor-data">';

test('whatever a theme is started from, its components are drawn and the form says what it says', { timeout: budget(300000) }, async (t) => {
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'tidepool-figma'), 'tp-starts-');
  const ref = join(ENGINE, 'test', 'skill-evals', 'build-reference');
  for (const p of ['src/styles/tokens.css', 'src/components/chip.css', 'src/components/Chip.jsx', 'src/components/button.css', 'src/components/Button.jsx']) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), readFileSync(join(ref, p), 'utf8')); }
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')), themes = tempDir('theme-starts-'), sys = systemSlug(cfg);
  // Three themes kept as a build finds them: their CSS alone, each made from the one before.
  const theme = (id, name, from, fromKey, light, dark, radius) => {
    const say = (c, more = '') => `{ --button-background: ${c};${more} }`, html = `html[data-ts-theme="${id}"][data-ts-theme]`;
    writeFileSync(join(themes, sys, `${name}.theme.json`), JSON.stringify({ id, v: 6, name, from, ...(fromKey ? { fromKey } : {}), base: '', changed: '2026-11-01T00:00:00.000Z', css: `:is(${html}, ${html} [data-theme]) ${say(light, ` --radii-button: ${radius};`)}\n:is(${html}[data-theme="dark"], ${html} [data-theme="dark"]) ${say(dark)}` }));
  };
  mkdirSync(join(themes, sys), { recursive: true });
  theme('tsharbour', 'Harbour', 'Standard', '', '#0f766e', '#5eead4', '3px');
  theme('tsquay', 'Quay', 'Harbour', 'ts:tsharbour', '#9a3412', '#fdba74', '11px');
  theme('tsreef', 'Reef', 'Quay', 'ts:tsquay', '#6d28d9', '#c4b5fd', '5px');   // an extension of an extension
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
  writeFileSync(page, html.replace(MARK, () => `<script>window.CC.allVars = ${inPage(vars)};</script>` + MARK));
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${page}#themes`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value;
    const until = async (expr) => { const end = Date.now() + budget(30000); let x; while (Date.now() < end) { x = await run(expr); if (x) return x; await new Promise((r) => setTimeout(r, 100)); } assert.fail(`never ready: ${expr}`); };
    await until(`!!document.querySelector('#themes .cc-th-new [data-menu-open]')?.offsetParent && document.querySelectorAll('#themes [data-th-card]').length === 4`);
    const starts = await run(`(() => { document.querySelector('#themes .cc-th-new [data-menu-open]').click(); const k = [...document.querySelectorAll('#cc-th-start [data-key]')].map((x) => [x.dataset.key, x.textContent.trim()]); document.querySelector('#themes .cc-th-new [data-menu-open]').click(); return k; })()`);
    assert.deepEqual(starts.map((x) => x[1]).sort(), ['From a Figma file', 'From a tokens file', 'From scratch', 'Harbour', 'Quay', 'Reef', 'Standard'], 'every start there is');
    const says = { Standard: ['#1f5fd6', '#5b8def', '8'], 'From scratch': ['#1f5fd6', '#5b8def', '8'], Harbour: ['#0f766e', '#5eead4', '3'], Quay: ['#9a3412', '#fdba74', '11'], Reef: ['#6d28d9', '#c4b5fd', '5'] };
    const form = `(() => { const p = document.getElementById('cc-theme-panel'); if (!p || !p.classList.contains('is-open') || !document.getElementById('ts-primary-d-hex')?.value) return null;
      const d = p.querySelector('.cc-ts-stage iframe')?.contentDocument; const b = d && [...d.querySelectorAll('.button')].find((x) => x.getClientRects().length); if (!b) return null;   // one in view: every component is also there put away, for the Components tab
      return { fields: ['ts-primary-hex', 'ts-primary-d-hex', 'ts-btn-r-num'].map((id) => document.getElementById(id).value), drawn: '#' + d.defaultView.getComputedStyle(b).backgroundColor.match(/\\d+/g).slice(0, 3).map((n) => (+n).toString(16).padStart(2, '0')).join('') }; })()`;
    const shut = async () => { await run(`document.querySelector('#cc-theme-panel .cc-ts-actions [data-ts="cancel"]').click()`); await until(`!document.getElementById('cc-theme-panel').classList.contains('is-open')`); };
    for (const [key, name] of starts.filter((x) => says[x[1]])) {   // a file's own start is test/theme-from-a-file-page.test.mjs's
      await run(`(() => { document.querySelector('#themes .cc-th-new [data-menu-open]').click(); const x = document.querySelector('#cc-th-start [data-key=${inPage(key)}]'); if (!x.getClientRects().length) document.querySelector('#cc-th-start [data-fold]').click(); x.click(); })()`);   // a theme is a step in, under From another theme
      const got = await until(form);
      assert.deepEqual(got, { fields: says[name], drawn: says[name][0] }, `started from ${name}`);
      await shut();
    }
    // Edited, and a new one made from it: both open on that theme's own values, with nothing changed yet. Saving one change
    // keeps every other value it had, and leaves the theme it extends alone: on the public example it wiped them all.
    const ids = [['tsharbour', 'Harbour'], ['tsquay', 'Quay'], ['tsreef', 'Reef']];
    const asleep = `['reset', 'create'].map((k) => document.querySelector('#cc-theme-panel [data-ts="' + k + '"]').disabled)`;
    const kept = `(() => Object.fromEntries(CC.themes.saved().map((t) => { const o = {}; t.css.replace(/([^{}]+)\\{([^{}]*)\\}/g, (_, sel, body) => { const md = /="dark"/.test(sel.replace(/:not\\([^)]*\\)/g, '')) ? ['dark'] : /:not\\([^)]*="dark"/.test(sel) ? ['light'] : ['light', 'dark']; for (const [, n, v] of body.matchAll(/(--[\\w-]+)\\s*:\\s*([^;]+)/g)) for (const m of md) o[m + ' ' + n] = v.trim().toLowerCase(); }); return [t.name, o]; })))()`;
    const table = `[...document.querySelectorAll('#themes [data-th-row]')].map((r) => r.querySelector('strong').textContent.trim() + ' ' + r.cells[1].textContent.trim()).sort().join(' | ')`;
    const listed = await run(table);
    for (const [id, name] of ids) {
      await run(`CC.themes.edit('${id}', document.body)`);
      assert.deepEqual(await until(form), { fields: says[name], drawn: says[name][0] }, `${name} edited`);
      await new Promise((r) => setTimeout(r, 700)); assert.deepEqual(await run(asleep), [true, true], `${name}: nothing to reset or save on opening`);
      await shut();
      await run(`CC.themes.like(CC.themes.saved().find((x) => x.id === '${id}'), document.body)`);
      assert.deepEqual(await until(form), { fields: says[name], drawn: says[name][0] }, `a new theme from ${name}`);
      await new Promise((r) => setTimeout(r, 700)); assert.equal((await run(asleep))[0], true, `from ${name}: nothing to reset on opening`);
      await shut();
    }
    assert.equal(await run(table), listed, 'opened and closed, no theme changed');
    for (const [id, name] of ids) {
      const was = await run(kept); assert.equal(was[name]['light --radii-button'], says[name][2] + 'px');
      await run(`CC.themes.edit('${id}', document.body)`); await until(form); await new Promise((r) => setTimeout(r, 300));
      await run(`(() => { const x = document.getElementById('ts-btn-r-num'); x.value = '21'; x.dispatchEvent(new Event('input', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); })()`);
      await until(`!document.querySelector('#cc-theme-panel [data-ts="create"]').disabled`);
      await run(`document.querySelector('#cc-theme-panel [data-ts="create"]').click()`); await until(`!document.getElementById('cc-theme-panel').classList.contains('is-open')`);
      const want = structuredClone(was); for (const m of ['light', 'dark']) want[name][`${m} --radii-button`] = '21px';
      assert.deepEqual(await run(kept), want, `${name}: only what was changed is saved, and no other theme moves`);
    }
    assert.deepEqual(errors, [], 'the page threw nothing');
    close();
  } finally { c.kill(); }
});

test('with nothing to draw, the editor says so and never leaves a blank', () => {
  const src = readFileSync(join(ENGINE, 'templates', 'control-center', 'js', '36-theme-editor.js'), 'utf8');
  assert.match(src, /!screens\.length \? '<div class="cc-ts-preview cc-ts-none"><p class="cc-empty">/);
});

test('a theme the system has in its code opens on its own values too, whatever it extends', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'theme-own-'), at = join(dir, 'ds-config.json');
  // Harbor over the system, and Night over Harbor: Night says its colour in dark alone, so its light one is Harbor's. The
  // first colour of the form is this system's own primary one, which is its text's.
  const main = /(--[\w-]+): #1b2433/.exec(readFileSync(join(dir, 'src', 'theme.css'), 'utf8'))[1], say = (sel, c) => `${sel} {\n  ${main}: ${c};\n}\n`;
  writeFileSync(join(dir, 'Harbor.css'), say(':root', '#5b3df5') + say('[data-theme="dark"]', '#7c66ff'));
  writeFileSync(join(dir, 'Night.css'), '@import "./Harbor.css";\n' + say('[data-theme="dark"]', '#0f766e'));
  writeFileSync(at, JSON.stringify({ ...JSON.parse(readFileSync(at, 'utf8')), brands: { css: ['Harbor.css', 'Night.css'] } }));
  for (const a of [['--brands-css'], ['--control-center', '--no-a11y-bake']]) { const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...a], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } }); assert.equal(r.status, 0, r.stdout + r.stderr); }
  const c = await launchChrome(chromePath);
  try {
    const { send, close } = await connectCDP(c.wsUrl);
    const { sessionId } = await openPage(send, `file://${join(dir, '.design-system-engine-out', 'control-center', 'index.html')}#themes?view=table`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); assert.ok(!r.exceptionDetails, r.exceptionDetails?.exception?.description); return r.result.value; };
    const until = async (expr) => { const end = Date.now() + budget(30000); let x; while (Date.now() < end) { x = await run(expr); if (x) return x; await new Promise((r) => setTimeout(r, 100)); } assert.fail(`never ready: ${expr}`); };
    await until(`document.querySelectorAll('#themes [data-th-row]').length === 3`);
    const form = `(() => { const p = document.getElementById('cc-theme-panel'); if (!p || !p.classList.contains('is-open') || !document.getElementById('ts-primary-d-hex')?.value) return null; return [document.getElementById('ts-primary-hex').value, document.getElementById('ts-primary-d-hex').value, document.querySelector('#cc-theme-panel [data-ts="reset"]').disabled]; })()`;
    const says = { 'Harbor · Standard': ['#5b3df5', '#7c66ff', true], 'Harbor · Night': ['#5b3df5', '#0f766e', true] };
    const menu = `[...document.querySelectorAll('[role="menu"]')].find((x) => !x.hidden && x.offsetWidth)`;
    for (const name of Object.keys(says)) for (const way of ['-edit', '-like']) {
      await run(`[...document.querySelectorAll('#themes [data-th-row]')].find((r) => r.querySelector('strong').textContent.trim() === ${inPage(name)}).querySelector('[data-menu-open]').click()`);
      await until(`!!${menu}`); await run(`[...${menu}.querySelectorAll('[role^="menuitem"]')].find((x) => x.outerHTML.includes('"${way}"')).click()`);
      await until(form); await new Promise((r) => setTimeout(r, 1500)); assert.deepEqual(await run(form), says[name], `${name}: ${way}`);
      await run(`document.querySelector('#cc-theme-panel .cc-ts-actions [data-ts="cancel"]').click()`); await until(`!document.getElementById('cc-theme-panel').classList.contains('is-open')`);
    }
    close();
  } finally { c.kill(); }
});
