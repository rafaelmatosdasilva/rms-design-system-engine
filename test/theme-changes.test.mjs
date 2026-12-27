// A theme the system already has, changed on the Themes page: it stays in its own place and says how many changes it has,
// and gives them as a patch of its own stylesheet, never writing that file. The changes are the browser's own until the
// code says the same, and then they are gone by themselves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fixtureProject, budget } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('a theme of the system, changed on the page, is counted, handed back as a patch, discarded and settled by the code', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'theme-changes-'), at = join(dir, 'ds-config.json');
  writeFileSync(join(dir, 'Harbor.css'), ':root {\n  --button-background: #5b3df5;\n}\n[data-theme="dark"] {\n  --button-background: #7c66ff;\n}\n');
  writeFileSync(at, JSON.stringify({ ...JSON.parse(readFileSync(at, 'utf8')), brands: { css: ['Harbor.css'] } }));
  const engine = (...a) => { const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...a], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } }); assert.equal(r.status, 0, r.stdout + r.stderr); };
  engine('--brands-css'); engine('--control-center', '--no-a11y-bake');
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html'), on = join(dirname(page), 'on.html');
  const off = 'id="cc-theme-editor-data">{"enabled":false,', html = readFileSync(page, 'utf8');
  assert.ok(html.includes(off));
  writeFileSync(on, html.replace(off, () => off.replace('false', 'true')));
  const c = await launchChrome(chromePath);
  try {
    const { send, on: when, close } = await connectCDP(c.wsUrl);
    const errors = []; when('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${on}#themes`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value;
    const until = async (expr) => { const end = Date.now() + budget(30000); let v; while (Date.now() < end) { v = await run(expr); if (v) return v; await new Promise((r) => setTimeout(r, 100)); } assert.fail(`never ready: ${expr}`); };
    const names = `[...document.querySelectorAll('#themes [data-th-card] .cc-cgrid-name a')].map((x) => x.textContent.trim()).join('|')`;
    // A value put into the page's code, with nothing in it that could end a string or a script.
    const asCode = (x) => JSON.stringify(x).replace(/[<>/\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
    const pick = async (name, key) => {
      const menu = `[...document.querySelectorAll('[role="menu"]')].find((x) => !x.hidden && x.offsetWidth)`;
      await run(`[...document.querySelectorAll('#themes [data-th-card]')].find((x) => x.querySelector('.cc-cgrid-name a').textContent.trim() === ${asCode(name)}).querySelector('[data-menu-open]').click()`);
      await until(`!!${menu}`);
      await run(`[...${menu}.querySelectorAll('[role^="menuitem"]')].find((x) => x.outerHTML.includes('"${key}"')).click()`);
    };
    // A theme the system has, changed here: it stays in its place, says how many changes it has, and gives them as a patch
    // Git takes. No file is written, so nothing asks where themes are kept.
    const first = await until(names), sysName = 'Harbor', count = `(document.querySelector('#themes [data-th-card] .cc-th-n') || {}).textContent`;
    assert.match(first, /\|Harbor$/);
    await pick(sysName, '-edit');
    assert.equal(await until(`(() => { const n = document.getElementById('ts-name'); return n && n.offsetWidth && n.readOnly && n.value; })()`), sysName, 'its name is the system\'s');
    await until(`document.querySelector('[data-ts="create"]').disabled`);
    await run(`(() => { const h = document.getElementById('ts-primary-hex'); h.value = '#c81e5a'; ['input', 'change'].forEach((k) => h.dispatchEvent(new Event(k, { bubbles: true }))); })()`);
    await until(`!document.querySelector('[data-ts="create"]').disabled`);
    await run(`document.querySelector('[data-ts="create"]').click()`);
    assert.equal(await until(count), '2 changes');
    assert.equal(await run(names), first, 'in its own place, and no theme more');
    assert.equal(await run(`document.querySelector('dialog.cc-dialog[open]')`), null);
    await run(`window.GOT = []; ((make) => { URL.createObjectURL = (b) => { b.text().then((x) => window.GOT.push(x)); return make.call(URL, b); }; })(URL.createObjectURL)`);
    await pick(sysName, '-changes');
    const said = await until(`(document.querySelector('dialog.cc-dialog[open]') || {}).textContent`);
    assert.ok(said.includes('2 changes to ' + sysName) && said.includes('#c81e5a'), said);
    await run(`document.querySelector('dialog.cc-dialog[open] [data-yes]').click()`);
    const patch = await until(`window.GOT[0]`);
    const git = spawnSync('git', ['apply', '-'], { cwd: dir, input: patch, encoding: 'utf8' });
    assert.equal(git.status, 0, git.stderr + patch);
    const now = readFileSync(join(dir, 'Harbor.css'), 'utf8');
    const sets = await run(`window.CC.themes.saved()[0].sets.light`);
    assert.ok(Object.values(sets).includes('#c81e5a'));
    for (const [k, v] of Object.entries(sets)) assert.ok(now.includes(`${k}: ${v};`), `${k} in the theme's own stylesheet`);
    assert.match(now, /--button-background: #5b3df5;/, 'what it already said is as it was');
    // Discarded, put back, and gone by itself once the page is built from code that says the same.
    await pick(sysName, '-discard');
    await until(`!!document.querySelector('dialog.cc-dialog[open]')`);
    await run(`document.querySelector('dialog.cc-dialog[open] [data-yes]').click()`);
    await until(`${count} === undefined && !!document.querySelector('.cc-undo [data-undo]')`);
    await run(`document.querySelector('.cc-undo [data-undo]').click()`);
    assert.equal(await until(count), '2 changes');
    const kept = `JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('cc-ts-themes')))).filter((x) => x.of != null).length`;
    assert.equal(await run(kept), 1);
    await run(`(() => { const s = document.createElement('style'), set = window.CC.themes.saved()[0].sets, all = (o) => Object.keys(o).map((k) => k + ': ' + o[k] + ' !important;').join(' '), at = ':not(#x)'.repeat(12);
      s.textContent = ':root' + at + ', :root' + at + ' [data-theme="light"] { ' + all(set.light) + ' } :root' + at + ' [data-theme="dark"] { ' + all(set.dark) + ' }'; document.head.append(s); document.dispatchEvent(new CustomEvent('cc-themes')); })()`);
    await until(`${count} === undefined && ${kept} === 0`);
    assert.deepEqual(errors, [], 'the page threw nothing');
    close();
  } finally { c.kill(); }
});
