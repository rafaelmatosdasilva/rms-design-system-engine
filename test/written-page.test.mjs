// What a person writes on the control center, saved into a folder they picked (27-what-a-person-writes.js), in Chrome.
// The folder picker is the browser's own window and no test can press it, so a stand-in answers it with a real folder
// of the browser's private storage: the same kind of handle, kept and written the same way.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname, normalize, extname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readWritten } from '../lib/written.mjs';
import { systemSlug } from '../lib/theme-editor.mjs';
import { fixtureProject, budget } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const FOLDER = 'design-system-engine-written';
// Before the page's own script: the picker answers with the folder named in PICK, counts how often it was opened, and the
// permission asked again answers what ALLOW says. Downloads are kept to read, never saved on this computer.
const STAND_IN = `(() => {
  const at = (k, v) => { try { return sessionStorage.getItem(k) ?? v; } catch { return v; } };
  window.PICKED = 0; window.DOWNLOADS = [];
  if (at('PICK') === 'none') { delete window.showDirectoryPicker; delete Window.prototype.showDirectoryPicker; }
  else window.showDirectoryPicker = async () => { window.PICKED++; const p = at('PICK', '${FOLDER}'); if (p === 'cancel') throw new DOMException('x', 'AbortError'); return (await navigator.storage.getDirectory()).getDirectoryHandle(p, { create: true }); };
  FileSystemHandle.prototype.queryPermission = async () => at('ALLOW', 'granted') === 'granted' ? 'granted' : 'prompt';
  FileSystemHandle.prototype.requestPermission = async () => at('ALLOW', 'granted');
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (!this.download) return click.call(this); const d = { name: this.download }; window.DOWNLOADS.push(d); fetch(this.href).then((r) => r.text()).then((t) => { d.text = t; }); };
})()`;

// A value written into code run on the page: nothing in it can end the script or the line it stands in.
const lit = (v) => JSON.stringify(v).replace(/[<>\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

test('what a person writes is saved in the folder they picked, downloaded where it cannot be, and never lost', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = fixtureProject(join(ENGINE, 'test', 'fixtures', 'demo-ds'), 'written-page-'), cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  const git = (...a) => spawnSync('git', a, { cwd: dir }); git('init', '-q'); git('config', 'user.name', 'Quokka'); git('config', 'user.email', 'quokka@example.com');
  const env = { ...process.env, NO_COLOR: '1' }; for (const k of ['CI', 'GITHUB_ACTIONS', 'GITLAB_CI']) delete env[k];
  const built = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--quick', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env });
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const root = join(dir, '.design-system-engine-out', 'control-center'), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
  const server = createServer((q, s) => { const f = join(root, normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^[\\/]+$/, 'index.html')); try { const b = readFileSync(f); s.writeHead(200, { 'content-type': TYPE[extname(f)] ?? 'application/octet-stream' }); s.end(b); } catch { s.writeHead(404); s.end(); } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port, c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const { sessionId } = await openPage(send, 'about:blank');
    await send('Page.enable', {}, sessionId); await send('Page.addScriptToEvaluateOnNewDocument', { source: STAND_IN }, sessionId);
    const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }, sessionId); assert.ok(!r.exceptionDetails, `${expression}: ${r.exceptionDetails?.exception?.description}`); return r.result.value; };
    const until = async (expr) => { const end = Date.now() + budget(30000); let v; while (Date.now() < end) { v = await run(expr); if (v) return v; await new Promise((r) => setTimeout(r, 50)); } assert.fail(`never so: ${expr}`); };
    const READY = `document.readyState === 'complete' && document.documentElement.classList.contains('cc-ready') && !!window.CC?.themes && !window.__before`;
    const go = async (url) => { await send('Page.navigate', { url }, sessionId); assert.ok(await waitForTrue(send, sessionId, READY, { attempts: 600, tolerateErrors: true }), 'the page loaded'); };
    const again = async () => { await run('window.__before = true; location.reload()'); assert.ok(await waitForTrue(send, sessionId, READY, { attempts: 600, tolerateErrors: true }), 'the page loaded again'); };
    const set = (o) => run(`Object.entries(${lit(o)}).forEach(([k, v]) => sessionStorage.setItem(k, v))`);
    const open = async () => { await run(`document.querySelector('[data-prod-add]').click()`); await until(`document.querySelector('#cc-prod-add-panel.is-open #cc-add-repo')?.offsetWidth > 0`); };
    const type = (v) => run(`(() => { const f = document.getElementById('cc-add-repo'); f.value = ${lit(v)}; f.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    const save = () => run(`(() => { const b = document.querySelector('[data-add-save]'); b.focus(); b.click(); })()`);
    const dialog = `((document.querySelector('dialog[open]:not(.is-closing) .cc-dialog-body') || {}).innerText || '').replace(/\\s+/g, ' ')`, said = `document.querySelector('.cc-add-kept').textContent`;
    const answer = async (which) => { await run(`document.querySelector('dialog[open]:not(.is-closing) [data-${which}]').click()`); };
    const files = (folder) => run(`(async () => { const o = {}; let d; try { d = await (await navigator.storage.getDirectory()).getDirectoryHandle(${lit(folder)}); } catch { return o; } for await (const [n, h] of d.entries()) try { o[n] = await (await h.getFile()).text(); } catch { /* gone as it was read */ } return o; })()`);

    await go(`http://127.0.0.1:${port}/index.html#products`);
    await open();
    assert.deepEqual(await run(`[...document.querySelectorAll('.cc-add-acts button')].map((b) => b.textContent.trim())`), ['Cancel', 'Save to project', 'Send to agent'], 'the button to the agent stays');
    // Nothing is asked for a link that is not one, and nothing is written before a folder is picked.
    await type('not a link'); await save();
    assert.equal(await run(`document.getElementById('cc-add-repo').getAttribute('aria-invalid')`), 'true');
    assert.equal(await run(dialog), '');
    await type('https://github.com/acme/gallery-app?tab=readme'); await save();
    assert.match(await until(dialog), /^Where does it go\? Choose the design-system-engine-written folder in your project .*the page writes nowhere else/);
    assert.deepEqual(await files(FOLDER), {});
    // Another folder is not taken, and no file goes into it.
    await set({ PICK: 'Downloads' }); await answer('yes');
    assert.match(await until(`/You chose/.test(${dialog}) && ${dialog}`), /^You chose Downloads Choose the design-system-engine-written folder/);
    assert.deepEqual(await files('Downloads'), {});
    // Left with no answer: said, and what was written stays.
    await run(`document.querySelector('dialog[open]').dispatchEvent(new Event('cancel', { cancelable: true }))`);
    assert.equal(await until(said), 'Not saved. What you wrote is still here.');
    assert.equal(await run(`document.getElementById('cc-add-repo').value`), 'https://github.com/acme/gallery-app?tab=readme');
    await again(); await open();
    assert.equal(await run(`document.getElementById('cc-add-repo').value`), 'https://github.com/acme/gallery-app', 'still there after the page is opened again');
    // The first save.
    await set({ PICK: FOLDER }); await save(); await until(dialog); await answer('yes');
    assert.match(await until(said), /^Saved in design-system-engine-written\. The engine reads it on its next run/);
    assert.equal(await run(`document.activeElement.hasAttribute('data-add-save')`), true, 'back at the button it was asked from');
    const one = await files(FOLDER), [name] = Object.keys(one);
    assert.match(name, /^product-github-com-acme-gallery-app-[0-9a-f]{8}\.json$/);
    const it = JSON.parse(one[name]);
    assert.deepEqual({ ...it, at: null }, { kind: 'product', version: 1, system: systemSlug(cfg), at: null, by: 'Quokka', says: { repo: 'https://github.com/acme/gallery-app', name: 'Gallery App' } });
    assert.equal(await run('window.PICKED'), 1);
    // The engine reads the very file the page wrote.
    mkdirSync(join(dir, FOLDER)); writeFileSync(join(dir, FOLDER, name), one[name]);
    const read = readWritten(dir, cfg);
    assert.deepEqual(read.refused, []); assert.deepEqual(read.proposals[0].says, it.says);
    // The folder is remembered: saved again with no question, the same thing in the same file, another beside it.
    await again(); await open();
    assert.equal(await run(`document.getElementById('cc-add-repo').value`), '', 'what was saved is not offered again');
    await type('https://github.com/acme/gallery-app'); await save(); await until(said);
    await type('acme/shop'); await run(`document.querySelector('.cc-add-kept').textContent = ''`); await save(); assert.match(await until(said), /^Saved/);
    assert.equal(Object.keys(await files(FOLDER)).length, 2);
    assert.equal(await run('window.PICKED'), 0);
    assert.equal(await run(`!!document.querySelector('dialog[open]')`), false);
    // The permission refused when asked again: said, and the same file can be downloaded instead.
    await set({ ALLOW: 'denied' }); await type('acme/desk'); await run(`document.querySelector('.cc-add-kept').textContent = ''`); await save();
    assert.match(await until(dialog), /^The page was not allowed to write in the folder Choose/);
    await answer('no');
    assert.match(await until(said), /^Downloaded\. Put the file in the design-system-engine-written folder/);
    const down = JSON.parse(await until(`(window.DOWNLOADS[0] || {}).text`));
    assert.match(await run('window.DOWNLOADS[0].name'), /^product-acme-desk-[0-9a-f]{8}\.json$/);
    assert.deepEqual(down.says, { repo: 'acme/desk', name: 'Desk' });
    assert.equal(Object.keys(await files(FOLDER)).length, 2, 'nothing written in the folder');
    // A file that cannot be written (the folder gone, the disk full): said, never passed over.
    await set({ ALLOW: 'granted' });
    await run(`window.REAL = FileSystemDirectoryHandle.prototype.getFileHandle; FileSystemDirectoryHandle.prototype.getFileHandle = async () => { throw new DOMException('x', 'NotFoundError'); }`);
    await type('acme/till'); await save();
    assert.match(await until(dialog), /^The file could not be saved in design-system-engine-written Choose/);
    await run(`FileSystemDirectoryHandle.prototype.getFileHandle = window.REAL`); await run(`document.querySelector('.cc-add-kept').textContent = ''`); await answer('yes');
    assert.match(await until(said), /^Saved/);
    // A text longer than the engine reads is refused here, where it can still be changed.
    await type('acme/long'); await run(`document.querySelector('.cc-add-rename').click()`); await run(`document.getElementById('cc-add-name').value = 'x'.repeat(121)`); await run(`document.querySelector('.cc-add-kept').textContent = ''`); await save();
    assert.equal(await until(said), 'Not saved. The name is longer than 120 characters.');

    // A browser that writes to no folder: the button says what it does, and the file is the same one.
    await set({ PICK: 'none' }); await again(); await open();
    assert.equal(await run(`document.querySelector('[data-add-save]').textContent.trim()`), 'Download file');
    await type('acme/shop'); await save();
    assert.match(await until(said), /^Downloaded\./);
    assert.ok((await files(FOLDER))[await run('window.DOWNLOADS[0].name')], 'named as the page would have saved it');
    assert.equal(await run(`!!document.querySelector('dialog[open]')`), false);

    // The theme editor keeps its themes the same way, in the folder a person chose before this was shared.
    const sys = systemSlug(cfg), theme = async (n) => {
      await run(`window.CC.themes.make('scratch', document.body)`); await until(`document.getElementById('ts-name')?.offsetWidth > 0`);
      await run(`(() => { const s = (id, v) => { const f = document.getElementById(id); f.value = v; ['input', 'change'].forEach((k) => f.dispatchEvent(new Event(k, { bubbles: true }))); }; s('ts-name', '${n}'); s('ts-primary-hex', '#0a7d55'); })()`);
      await until(`!document.querySelector('[data-ts="create"]').disabled`); await run(`document.querySelector('[data-ts="create"]').click()`); await until(`window.CC.themes.saved().some((x) => x.name === '${n}')`);
    };
    await run('window.DOWNLOADS = []'); await theme('Dune');
    assert.equal(JSON.parse(await until(`(window.DOWNLOADS[0] || {}).text`)).name, 'Dune', 'downloaded where the browser writes to no folder, as the docs say');
    await set({ PICK: 'cancel' }); await again();
    await run(`(async () => { const h = await (await navigator.storage.getDirectory()).getDirectoryHandle('my-themes', { create: true }); await new Promise((ok, no) => { const r = indexedDB.open('cc-ts-folder', 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onerror = no; r.onsuccess = () => { const q = r.result.transaction('h', 'readwrite').objectStore('h').put(h, '${sys}'); q.onsuccess = () => { r.result.close(); ok(); }; q.onerror = no; }; }); })()`);
    await theme('Mesa');
    const kept = async () => Object.keys(await files('my-themes')).sort();
    const settled = async (want) => { const end = Date.now() + budget(30000); let v; while (Date.now() < end) { v = await kept(); if (v.join() === want.join()) return; await new Promise((r) => setTimeout(r, 50)); } assert.deepEqual(v, want); };
    await settled(['dune.theme.json', 'mesa.theme.json']);   // with the one this browser held and the folder lacked
    assert.equal(await run('window.PICKED'), 0, 'never asked again');
    await run(`window.CC.themes.rename(window.CC.themes.saved().find((x) => x.name === 'Mesa').id, 'Ridge')`); await settled(['dune.theme.json', 'ridge.theme.json']);
    await run(`window.CC.themes.remove(window.CC.themes.saved().find((x) => x.name === 'Ridge').id)`); await settled(['dune.theme.json']);

    // Anywhere but the person's own computer, no author is written. (.localhost is this computer, by a name the page does not count as one.)
    await go(`http://acme.localhost:${port}/index.html#products`); await open(); await type('acme/shop'); await save(); await until(dialog); await answer('yes'); await until(said);
    assert.equal(JSON.parse(Object.values(await files(FOLDER))[0]).by, undefined);
    assert.deepEqual(errors, [], 'the page threw nothing');
    close();
  } finally { c.kill(); server.closeAllConnections?.(); server.close(); }
});
