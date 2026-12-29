// The Themes page (templates/control-center/js/36-b-themes-page.js): every theme of the system on one page, each drawn from
// its own tokens, with what it changes, and what can be done with it: started from, renamed, deleted and put back, and its
// tokens downloaded. With one theme and the editor off, the page stays Coming soon.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { systemSlug } from '../lib/theme-editor.mjs';
import { fixtureProject, budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('the Themes page lists every theme, says what each changes, and renames, deletes and puts back one made there', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'tidepool-figma'), 'tp-themes-');
  const ref = join(ENGINE, 'test', 'skill-evals', 'build-reference');
  for (const p of ['src/styles/tokens.css', 'src/components/chip.css', 'src/components/Chip.jsx']) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), readFileSync(join(ref, p), 'utf8')); }
  const token = /(--[a-z0-9-]+)\s*:\s*#[0-9a-f]{6}/i.exec(readFileSync(join(ref, 'src/styles/tokens.css'), 'utf8'))[1];
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')), themes = tempDir('themes-page-'), sys = systemSlug(cfg);
  mkdirSync(join(themes, sys), { recursive: true });
  writeFileSync(join(themes, sys, 'harbour.theme.json'), JSON.stringify({ id: 'tsharbour', v: 6, name: 'Harbour', from: 'Standard', base: '', brief: { primary: '#0f766e' }, css: `:is(html[data-ts-theme="tsharbour"][data-ts-theme], html[data-ts-theme="tsharbour"][data-ts-theme] [data-theme]) { ${token}: #123456; }`, changed: '2026-11-02' }));
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg, controlCenter: { ...(cfg.controlCenter ?? {}), themes } }));
  const built = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  const off = 'id="cc-theme-editor-data">', html = readFileSync(page, 'utf8'), on = join(dirname(page), 'on.html');
  assert.ok(html.includes(off));
  // This project reads no Figma variable: the one Harbour changes is given to the page, before its themes are read.
  const mark = '<script type="application/json" ' + off, vars = [{ figma: 'brand/primary', var: token, collection: 'Colours', type: 'colour', modes: ['Light', 'Dark'], values: ['#000000', '#ffffff'] }];
  assert.ok(html.includes(mark));
  writeFileSync(on, html.replace(mark, () => `<script>window.CC.allVars = ${JSON.stringify(vars)};</script>` + mark));
  const c = await launchChrome(chromePath);
  try {
    const { send, on: when, close } = await connectCDP(c.wsUrl);
    const errors = []; when('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const visit = async (file) => {
      const { sessionId } = await openPage(send, `file://${file}#themes`);
      await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
      const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)).result.value;
      const until = async (expr) => { const end = Date.now() + budget(30000); let v; while (Date.now() < end) { v = await run(expr); if (v) return v; await new Promise((r) => setTimeout(r, 100)); } assert.fail(`never ready: ${expr}`); };
      return { run, until };
    };
    const { run, until } = await visit(on);
    const names = `[...document.querySelectorAll('#themes [data-th-card] .cc-cgrid-name a')].map((x) => x.textContent.trim()).join('|')`;
    await until(`${names}.includes('Harbour')`);
    const first = await run(names);
    assert.match(first, /\|Harbour$/, 'the system\'s own theme first, then the one made: ' + first);
    assert.equal(await run(`document.querySelectorAll('#themes [data-th-card] .cc-th-pic').length`), 2, 'each with its picture');
    assert.equal(await run(`document.documentElement.getAttribute('data-ts-theme')`), null, 'reading a theme leaves the page as it was');
    // What Harbour changes: the one token, and whatever follows it.
    assert.equal(await run(`document.querySelectorAll('#themes [data-th-changes]').length`), 1, 'only Harbour changes something');
    await run(`document.querySelector('#themes [data-th-changes]').click()`);
    assert.match(await until(`(() => { const p = document.getElementById('cc-th-panel'); return p && !p.hidden && p.textContent; })()`), /#123456/i, 'the panel says the value it gives');
    await run(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    // A value put into the page's code, with nothing in it that could end a string or a script.
    const asCode = (x) => JSON.stringify(x).replace(/[<>/\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
    const pick = (name, key) => run(`(() => { const card = [...document.querySelectorAll('#themes [data-th-card]')].find((x) => x.querySelector('.cc-cgrid-name a').textContent.trim() === ${asCode(name)}); card.querySelector('[data-menu-open]').click(); const m = [...document.querySelectorAll('[role="menu"]')].find((x) => !x.hidden && x.querySelector('[data-key="-like"]')); const all = [...m.querySelectorAll('[data-key]')].map((x) => x.dataset.key); const k = ${asCode(key)}; if (k) m.querySelector('[data-key="' + k + '"]').click(); else document.querySelector('[data-menu-open][aria-expanded="true"]').click(); return { all, head: m.querySelector('.cc-menu-head').textContent }; })()`);
    const own = await pick(first.split('|')[0], null);
    assert.ok(own.all.includes('-edit') && !own.all.includes('-rename') && !own.all.includes('-remove') && !own.all.includes('-changes'), 'the system\'s own theme is edited, never renamed nor deleted here: ' + own.all);
    // Download tokens is a panel of the menu's own: it takes the list's place, says where it is and how to go back, and
    // the menu is as wide as it was. Back, by its arrow or by the keys, is on the row it came from.
    const menuNow = () => run(`(() => { const m = [...document.querySelectorAll('[role="menu"]')].find((x) => !x.hidden); if (!m) return null; const r = [...m.querySelectorAll('[role="menuitem"]')].filter((x) => x.getClientRects().length); return { wide: Math.round(m.getBoundingClientRect().width), rows: r.map((x) => x.dataset.key || (x.dataset.back != null ? 'back' : 'group')), on: (m.querySelector('.is-active') || { textContent: '' }).textContent, says: m.getAttribute('aria-label') }; })()`);
    const press = (key) => run(`[...document.querySelectorAll('[role="menu"]')].find((x) => !x.hidden).dispatchEvent(new KeyboardEvent('keydown', { key: ${asCode(key)}, bubbles: true, cancelable: true }))`);
    await run(`[...document.querySelectorAll('#themes [data-th-card]')].at(-1).querySelector('[data-menu-open]').click()`);
    const list = await menuNow();
    assert.ok(list.rows.includes('-edit') && list.rows.includes('group') && !list.rows.includes('back'), JSON.stringify(list));
    await run(`[...document.querySelectorAll('[role="menu"]')].find((x) => !x.hidden).querySelector('[data-fold]').click()`);
    const tokens = await menuNow();
    assert.equal(tokens.rows[0], 'back');
    assert.ok(tokens.rows.length > 1 && !tokens.rows.includes('-edit') && !tokens.rows.includes('group'), 'the files alone: ' + tokens.rows);
    assert.deepEqual([tokens.says, tokens.wide], ['Download tokens', list.wide]);
    await press('ArrowLeft');
    assert.deepEqual(await menuNow(), { ...list, on: 'Download tokens' }, 'back where it was, on the row it came from');
    await press('ArrowRight'); assert.deepEqual(await menuNow(), tokens);
    await press('Escape'); assert.deepEqual((await menuNow()).rows, list.rows, 'Escape goes back first');
    await press('Escape'); assert.equal(await menuNow(), null, 'and then closes');
    // Renamed: an empty name is refused, a good one kept.
    const menu = await pick('Harbour', '-rename');
    assert.equal(menu.head, 'ThemeHarbour', 'the menu says what it acts on');
    assert.ok(['-edit', '-rename', '-like', '-remove'].every((k) => menu.all.includes(k)) && menu.all.length > 4, 'and its tokens to download: ' + menu.all);
    const type = (v) => run(`(() => { const i = document.querySelector('dialog.cc-dialog[open] input'); i.value = ${asCode(v)}; document.querySelector('dialog.cc-dialog[open] [data-yes]').click(); })()`);
    await until(`!!document.querySelector('dialog.cc-dialog[open] input')`);
    const drawn = () => run(`(() => { const s = document.querySelector('dialog.cc-dialog[open] [data-yes] svg'); return s ? s.getBoundingClientRect().width : 0; })()`);
    assert.ok(await drawn() >= 16, 'what the dialog does, drawn before its words');
    await type(' ');
    assert.equal(await run(`document.querySelector('dialog.cc-dialog[open] .cc-add-say').textContent`), 'Give the theme a name.');
    await type('Quay');
    await until(`${names}.includes('Quay')`);
    // Where its file goes is asked, as for every theme saved: closed here, so no file is written.
    await until(`(document.querySelector('dialog.cc-dialog[open] h2') || {}).textContent === 'Where are themes kept?'`);   // it opens as the other closes, so nothing waits for a moment with none
    assert.ok(await drawn() >= 16);
    await run(`document.querySelector('dialog.cc-dialog[open]').dispatchEvent(new Event('cancel', { cancelable: true }))`);
    await until(`!document.querySelector('dialog.cc-dialog')`);
    // Deleted at once, and put back where it was.
    await pick('Quay', '-remove');
    assert.equal(await until(`(document.querySelector('dialog.cc-dialog[open] h2') || {}).textContent`), 'Delete Quay?');
    assert.ok(await drawn() >= 16);
    await run(`document.querySelector('dialog.cc-dialog[open] [data-yes]').click()`);
    await until(`!${names}.includes('Quay') && !!document.querySelector('.cc-undo [data-undo]')`);
    await run(`document.querySelector('.cc-undo [data-undo]').click()`);
    await until(`${names}.includes('Quay')`);
    assert.equal(await run(`document.querySelector('.cc-undo')`), null);
    // A new theme from this one: the form with what it sets, its name left to give.
    await pick('Quay', '-like');
    assert.deepEqual(await until(`(() => { const n = document.getElementById('ts-name'); return n && [n.value, document.getElementById('ts-primary-hex').value]; })()`), ['', '#0f766e']);
    assert.deepEqual(errors, [], 'the page threw nothing');
    close();
  } finally { c.kill(); }
});

test('a system with no tokens has no theme to list and none to make: the page says so', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = tempDir('themes-none-');
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ name: 'Bare' }));
  const built = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const c = await launchChrome(chromePath);
  try {
    const { send, on: when, close } = await connectCDP(c.wsUrl);
    const errors = []; when('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${join(dir, '.design-system-engine-out', 'control-center', 'index.html')}#themes`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const said = (await send('Runtime.evaluate', { expression: `[document.getElementById('themes').textContent, document.querySelectorAll('[data-th-card], .cc-th-new').length]`, returnByValue: true }, sessionId)).result.value;
    assert.match(said[0], /No themes yet/); assert.equal(said[1], 0, 'no card, and no way to make one');
    assert.deepEqual(errors, [], 'the page threw nothing');
    close();
  } finally { c.kill(); }
});
