// A product's panel with and without the theme warning, and with files the usage counts could not read, opened in Chrome from the Products page alone refreshed onto a built
// page (--control-center --only products). It fails on any script or console error: a product panel once crashed on a helper
// defined in the wrong scope. Invented names only (Acme).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, existsSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fixtureProject, budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('in the browser: a product panel opens with no console error, with the theme warning, with a theme in step and without a copy', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const top = tempDir('tp-theme-');
  const dir = join(top, 'system');
  mkdirSync(top, { recursive: true });
  cpSync(fixtureProject(join(ENGINE, 'test', 'fixtures', 'tidepool-figma'), 'tp-theme-src-'), dir, { recursive: true });
  const ref = join(ENGINE, 'test', 'skill-evals', 'build-reference');
  const files = ['src/styles/tokens.css', 'src/components/chip.css', 'src/components/Chip.jsx', 'src/components/button.css', 'src/components/Button.jsx'];
  for (const p of files) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), readFileSync(join(ref, p), 'utf8')); }
  const tokens = readFileSync(join(dir, 'src/styles/tokens.css'), 'utf8');
  const names = [...new Set([...tokens.matchAll(/(--[A-Za-z0-9][\w-]*)\s*:/g)].map((m) => m[1]))];
  assert.ok(names.length > 6, 'the system declares tokens');
  const css = (list) => `:root {\n${list.map((n) => `  ${n}: 1px;`).join('\n')}\n}\n`;
  // Three products. Two carry a copy of the component files, one with a theme behind the system's, one in step. One carries none.
  const prods = { 'acme-behind': 'src/styles/theme-flat.css', 'acme-current': 'src/styles/theme-flat.css', 'acme-plain': 'src/styles/theme-flat.css' };
  for (const name of Object.keys(prods)) {
    const p = join(top, name);
    mkdirSync(join(p, 'src/styles'), { recursive: true });
    writeFileSync(join(p, 'package.json'), JSON.stringify({ name, designSystem: '1.2.0' }));
    if (name !== 'acme-plain') for (const f of files.slice(1)) { const to = join(p, 'app', 'ds', f.slice('src/components/'.length)); mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, readFileSync(join(dir, f), 'utf8')); }
  }
  // Behind: the first token left out, the second written in capitals, and one of its own. In step: every token.
  writeFileSync(join(top, 'acme-behind', prods['acme-behind']), css(['--' + names[1].slice(2).toUpperCase(), ...names.slice(2), '--acme-only-here']) + '.x { color: var(--acme-nowhere); }\n');
  writeFileSync(join(top, 'acme-current', prods['acme-current']), css(names));
  writeFileSync(join(top, 'acme-plain', prods['acme-plain']), css(names.slice(1)));
  // The one with no copy has two files, one of which the usage counts cannot read: its alias is set nowhere.
  for (const [f, spec] of [['Page', './row'], ['Cart', '@ui/button']]) { mkdirSync(join(top, 'acme-plain', 'src'), { recursive: true }); writeFileSync(join(top, 'acme-plain', 'src', `${f}.tsx`), `import { Row } from '${spec}';\nexport const ${f} = () => <Row />;\n`); }
  writeFileSync(join(top, 'acme-plain', 'src', 'row.tsx'), 'export const Row = () => <div />;\n');
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg, pluginDirs: Object.fromEntries(Object.keys(prods).map((n) => [n, `../${n}`])) }));
  const audit = join(ENGINE, 'lib', 'audit.mjs');
  const built = spawnSync(process.execPath, [audit, '--control-center', '--quick', '--force'], { cwd: dir, encoding: 'utf8', timeout: 240000 });
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  assert.ok(existsSync(page), `the control center was built\n${built.stdout}\n${built.stderr}`);
  const refreshed = spawnSync(process.execPath, [audit, '--control-center', '--only', 'products', '--offline'], { cwd: dir, encoding: 'utf8', timeout: 120000 });
  assert.match(refreshed.stdout, /Products page/, refreshed.stdout + refreshed.stderr);
  assert.match(refreshed.stdout, /Acme Plain: 1 of its 3 files not read/, 'the refresh says which product has files the counts miss');
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = [];
    on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    on('Runtime.consoleAPICalled', (p) => { if (['error', 'assert'].includes(p.type)) errors.push((p.args ?? []).map((a) => a.value ?? a.description).join(' ')); });
    const { sessionId } = await openPage(send, `file://${page}#products`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value;
    const until = async (expr, ok, what) => {
      const began = Date.now(); let v;
      while (Date.now() - began < budget(60000)) { v = await run(expr); if (ok(v) || errors.length) return v; await new Promise((r) => setTimeout(r, 100)); }
      assert.fail(`${what} did not become ready, last read: ${String(v).slice(0, 200)}`);
    };
    await until(`document.querySelectorAll('[data-prod-row]').length`, (n) => n === 3, 'the three products listed');
    // Each row opened by a script written out in full here, never one put together from a value.
    const OPEN = {
      'Acme Behind': `(function () { var r = [...document.querySelectorAll('[data-prod-row]')].find(function (x) { return x.textContent.indexOf('Acme Behind') >= 0; }); r.click(); })()`,
      'Acme Current': `(function () { var r = [...document.querySelectorAll('[data-prod-row]')].find(function (x) { return x.textContent.indexOf('Acme Current') >= 0; }); r.click(); })()`,
      'Acme Plain': `(function () { var r = [...document.querySelectorAll('[data-prod-row]')].find(function (x) { return x.textContent.indexOf('Acme Plain') >= 0; }); r.click(); })()`,
    };
    const panelOf = async (name) => {
      await run(OPEN[name]);
      const text = await until(`(function () { var p = document.querySelector('#cc-prod-panel .cc-row-detail'); return p && !document.getElementById('cc-prod-panel').hidden ? p.textContent : ''; })()`, (v) => v.includes(name) || errors.length > 0, `the panel of ${name}`);
      assert.deepEqual(errors, [], `no console error opening the panel of ${name}`);
      await run(`(function () { var x = document.querySelector('#cc-prod-panel [data-panel-close]'); if (x) x.click(); })()`);
      await until(`document.getElementById('cc-prod-panel').hidden`, (v) => v === true, 'the panel closed');
      return text;
    };
    const behind = await panelOf('Acme Behind');
    assert.match(behind, /Theme/, 'a product with a theme of its own has the section');
    assert.match(behind, /behind the system/, 'and says it is behind');
    assert.match(behind, /does not reach this product until its theme is generated again/, 'and what that means for a person');
    assert.match(behind, new RegExp(names[0].replace(/[-\\^$*+?.()|[\]{}]/g, '\\$&')), 'with the first names the system has and it lacks');
    assert.match(behind, /differing only by letter case or a separator/, 'and what is only written another way');
    assert.match(behind, /--acme-only-here/, 'and what only it has');
    assert.match(behind, /--acme-nowhere/, 'and what its code uses that no theme file declares');
    assert.match(behind, /not declared by the theme files read/, 'said as that, never as an error');
    assert.doesNotMatch(behind, /;/, 'the page writes no ";" in its own words');
    const current = await panelOf('Acme Current');
    assert.match(current, /Theme/);
    assert.doesNotMatch(current, /behind the system|does not reach/, 'a theme in step carries no warning');
    const plain = await panelOf('Acme Plain');
    assert.doesNotMatch(plain, /Theme|behind the system/, 'a product with no copy says nothing of a theme');
    // The files the counts could not read: the fix under What to do, the count beside the components, each file and why.
    assert.match(plain, /What to do.*Add @ui\/button to paths in \.\.\/acme-plain\/tsconfig\.json/s, 'what fixes it');
    assert.match(plain, /2 of its 3 files that can use a component were read, so it may use more than this/);
    assert.match(plain, /Files not read \(1\).*A path alias the settings lack.*acme-plain\/src\/Cart\.tsx/s);
    assert.doesNotMatch(plain, /;/, 'the page writes no ";" in its own words');
    assert.doesNotMatch(current, /not read/, 'a product with every file read says nothing of it');
    const row = await run(`[...document.querySelectorAll('[data-prod-row]')].find(function (x) { return x.textContent.indexOf('Acme Plain') >= 0; }).textContent`);
    assert.doesNotMatch(row, /not read/, 'and the list, no audit, leaves it to the panel');
    assert.deepEqual(errors, [], 'no console error opening any panel');
    await close();
  } finally { c.kill?.(); }
});
