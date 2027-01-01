// New theme, From a tokens file and From a Figma file (templates/control-center/js/36-a-read-a-tokens-file.js and
// 36-theme-editor.js): a file chosen is read in the page, the editor opens with every match filled in, and what matches
// nothing is listed for a person to place. What a file says and how it is matched is test/theme-from-file.test.mjs's.
// Every name is invented.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { systemSlug } from '../lib/theme-editor.mjs';
import { openTheme, pageAsked } from '../lib/theme-open.mjs';
import { fixtureProject, budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const CSS = ':root { --button-background-color: #e11d48; --padding-s: 11px; --page-sheen: var(--sea); --sea: #0f766e; --surface-page-color: color-mix(in srgb, red, blue); } [data-mode="dark"] { --button-background-color: #fb7185; }';
// A .zip of one file, deflated as the tools that make them do.
const zip = (name, text) => {
  const data = deflateRawSync(Buffer.from(text)), n = Buffer.from(name), rest = Buffer.alloc(26); rest.writeUInt16LE(20, 0); rest.writeUInt16LE(8, 4); rest.writeUInt32LE(data.length, 14); rest.writeUInt32LE(Buffer.byteLength(text), 18); rest.writeUInt16LE(n.length, 22);
  const head = Buffer.concat([Buffer.from('504b0304', 'hex'), rest, n, data]), dir = Buffer.concat([Buffer.from('504b01021400', 'hex'), rest, Buffer.alloc(14), n]), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(head.length, 16); return Buffer.concat([head, dir, end]);
};

test('a tokens file opens the editor filled in, says what Standard gives, and a Figma link is read by the agent', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'from-file-'), cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8')), themes = tempDir('from-file-themes-'), sys = systemSlug(cfg);
  mkdirSync(join(themes, sys), { recursive: true });
  writeFileSync(join(themes, sys, 'harbour.theme.json'), JSON.stringify({ id: 'tsharbour', v: 6, name: 'Harbour', from: 'Standard', fromKey: '', base: '', changed: '2026-11-01T00:00:00.000Z', css: ':is(html[data-ts-theme="tsharbour"][data-ts-theme], html[data-ts-theme="tsharbour"][data-ts-theme] [data-theme]) { --padding-m: 21px; --padding-s: 5px; }' }));
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg, controlCenter: { ...(cfg.controlCenter ?? {}), themes } }));
  const built = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const files = tempDir('from-file-files-'), put = (name, text) => { writeFileSync(join(files, name), text); return join(files, name); };
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, `file://${join(dir, '.design-system-engine-out', 'control-center', 'index.html')}#themes`);
    await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
    const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
    const until = async (expr, ok = Boolean) => { const end = Date.now() + budget(30000); let v; while (Date.now() < end) { v = await run(expr); if (ok(v)) return v; await new Promise((r) => setTimeout(r, 100)); } assert.fail(`never ready: ${expr} is ${String(v).slice(0, 300)}`); };
    const choose = async (id, ...paths) => { const { result } = await send('Runtime.evaluate', { expression: `document.getElementById('${id}')` }, sessionId); await send('DOM.setFileInputFiles', { files: paths, objectId: result.objectId }, sessionId); };
    const P = `document.getElementById('cc-theme-panel')`, go = `${P}.querySelector('.cc-ts-actions [data-ts="create"]')`;
    await until(`!!document.querySelector('#themes .cc-th-new [data-menu-open]')?.offsetParent`);
    const start = (key) => run(`(() => { document.querySelector('#themes .cc-th-new [data-menu-open]').click(); document.querySelector('#cc-th-start [data-key="${key}"]').click(); })()`);

    // A file that is no tokens file says so, and opens nothing.
    await start('file'); await until(`!!document.getElementById('ts-file')`);
    assert.equal(await run(`${go}.hidden`), true, 'nothing to open yet');
    await choose('ts-file', put('notes.json', '{ nope')); assert.match(await until(`document.getElementById('ts-file-error').textContent`), /^No tokens could be read from notes\.json/);

    // From a .zip: the editor opens at once, over the system's own theme.
    writeFileSync(join(files, 'reef.zip'), zip('css/reef-tokens.css', CSS)); await choose('ts-file', join(files, 'reef.zip'));
    const at = (id) => run(`document.getElementById('${id}').value`);
    assert.equal(await until(`document.getElementById('ts-name')?.value`), 'Reef', 'named as the file is');
    const says = await run(`${P}.querySelector('.cc-te-file').textContent`); console.log(says);
    assert.match(says, /^2 tokens come from reef\.zip, and \d+ use Standard’s values\. 2 tokens of the file are left out, since this system has none of that name\. 1 value could not be read, so Standard gives it\./);
    assert.equal(await run(`${P}.querySelectorAll('.cc-te-file button').length`), 0, 'nothing there is for a person to do');

    // The rest of the editor works as in any theme: a component opens on its own tokens, and back.
    await run(`${P}.querySelector('[data-te-view="comp"]').click()`); await until(`!!${P}.querySelector('[data-te-comp="button"]')`); await run(`${P}.querySelector('[data-te-comp="button"]').click()`);
    await until(`!!${P}.querySelector('[data-tok-done]')`); await run(`${P}.querySelector('[data-tok-done]').click()`); await run(`${P}.querySelector('[data-te-view="base"]').click()`);

    // Made: its own values, the theme's under it, and no token the system does not have.
    await run(`(() => { ${go}.click(); })()`); await until(`document.querySelector('dialog.cc-dialog[open]') && true`);
    await run(`document.querySelector('dialog.cc-dialog[open]').dispatchEvent(new Event('cancel', { cancelable: true }))`);
    const made = JSON.parse(await until(`localStorage.getItem('cc-ts-themes:${sys}')`, (v) => v?.includes('"Reef"'))).find((x) => x.name === 'Reef'), css = made.css;
    assert.equal(made.from, 'Standard');
    const [light, dark] = css.split('\n').map((b) => Object.fromEntries([...b.matchAll(/(--[\w-]+): ([^;}]+)/g)].map((m) => [m[1], m[2]])));
    assert.deepEqual([light['--button-background'], dark['--button-background']], ['#e11d48', '#fb7185']);
    assert.deepEqual([light['--padding-s'], light['--padding-m']], ['11px', undefined], 'only what the file says is the theme\'s own');
    assert.doesNotMatch(css, /--sea|--page-sheen|color-mix\(in srgb, red/);

    // From a Figma file: its link alone, sent to the agent as the one command that reads it, and a sign that it is awaited.
    await until(`!document.querySelector('dialog.cc-dialog[open]')`); await run(`location.hash = '#themes'`);
    await start('figma'); await until(`!!document.getElementById('ts-url')?.offsetParent`);
    assert.equal(await run(`!!${P}.querySelector('.cc-ts-preview') && !${P}.querySelector('.cc-te-ask .cc-te-read, .pg-controls .cc-ts-preview')`), true, 'the preview stands beside the form, never in it');
    assert.deepEqual(await run(`[${P}.querySelectorAll('.cc-te-wait .cc-te-box').length > 5, ${P}.querySelectorAll('.cc-te-wait :is(button, a, input, iframe), .cc-ts-screen, .cc-te-zoom').length]`), [true, 0], 'before a file is read: empty boxes, and nothing of the system drawn or to press');
    assert.match(await run(`${P}.querySelector('.cc-te-wait-say').textContent`), /Nothing to preview\s*The preview is available when the Figma file is read\./);
    assert.deepEqual(await run(`(() => { const at = (e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, a = at(${P}.querySelector('.cc-te-wait')), b = at(${P}.querySelector('.cc-te-wait-say')); return [Math.abs(a[0] - b[0]) < 2, Math.abs(a[1] - b[1]) < 2]; })()`), [true, true], 'the note stands in the middle of the preview');
    assert.ok(await run(`(() => { const b = ${P}.querySelector('[data-te-ask]'); return b.offsetWidth < b.parentNode.offsetWidth * 0.7; })()`), 'the button is as wide as its words');
    const type = async (v) => {   // typed as a person types it, never written into the page's code
      await run(`(() => { const u = document.getElementById('ts-url'); u.focus(); u.select(); })()`); await send('Input.insertText', { text: v }, sessionId);
      return run(`(() => { const b = ${P}.querySelector('[data-te-ask]'); return (b.dataset.copy || '') + '|' + b.disabled; })()`);
    };
    assert.match(await type('https://example.com/x'), /^\|true$/);
    const asked = await type('https://www.figma.com/design/AcmeKey0123456/Acme-Reef?node-id=0-1"; rm -rf ~');
    assert.ok(asked.endsWith(`: rms-design-system-engine --export-tokens "https://www.figma.com/design/AcmeKey0123456/Acme-Reef" --as theme --open "${await run(`location.href.replace(/#.*/, '')`)}"|false`), asked);
    await run(`(() => { localStorage.setItem('cc-agent', 'copy'); ${P}.querySelector('[data-te-ask]').click(); })()`);
    assert.match(await until(`${P}.querySelector('.cc-te-loading')?.textContent`), /^Waiting for Figma/);

    // What the engine read opens the page's editor: one theme at once, several with the one to open asked for first.
    const page = pageAsked(await run('location.href')), padding = { s: { $type: 'dimension', $value: { value: 8, unit: 'px' } } }, ns = 'com.rms.design-system-engine';
    const arrive = async (tokens) => { const o = openTheme({ page, name: 'Acme Reef', text: JSON.stringify(tokens), dir: files, run: () => ({ status: 0 }) }); await send('Page.navigate', { url: `file://${o.file}` }, sessionId); await waitForTrue(send, sessionId, FILE_PAGE_LOADED, { tolerateErrors: true }); };
    await arrive({ padding }); assert.equal(await until(`document.getElementById('ts-name')?.value`), 'Acme Reef');
    assert.match(await run(`${P}.querySelector('.cc-te-file').textContent`), /^1 token comes from Acme Reef, and \d+ use Standard’s values\./);
    assert.equal(await run('location.hash'), '#themes', 'the values leave the address');
    await arrive({ padding, $extensions: { [ns]: { themes: [{ key: 'atoll', name: 'Atoll', parent: null, tokens: { 'padding.s': { '': 3 } } }, { key: 'lagoon', name: 'Lagoon', parent: 'atoll', tokens: { 'padding.m': { '': 9 } } }] } } });
    assert.deepEqual(await until(`document.getElementById('ts-read-theme') && [...document.getElementById('ts-read-theme').options].map((o) => o.textContent)`), ['Atoll', 'Lagoon', 'Values of no theme']);
    await run(`(() => { const s = document.getElementById('ts-read-theme'); s.value = 'lagoon'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await run(`${go}.click()`); assert.equal(await until(`document.getElementById('ts-name')?.value`), 'Lagoon');
    assert.match(await run(`${P}.querySelector('.cc-te-file').textContent`), /^2 tokens come from Acme Reef, and /, 'a theme the system has not under it is the theme\'s too');
    assert.deepEqual(errors, [], 'the page threw nothing');
    close();
  } finally { c.kill(); }
});
