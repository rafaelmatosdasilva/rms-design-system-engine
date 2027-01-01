// A product's panel with a hosted link (Open goes to it, the thumbnail from that page), without one but with a web page of its own
// (pictured from that page as it opens, built from its source), and with neither, opened in Chrome from the
// Products page alone refreshed onto a built page (--control-center --only products). It fails on any script or console
// error. The hosted pages are a local server, the pictures kept by takeHosted. Invented names only (Acme).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, existsSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fixtureProject, budget, tempDir } from './helpers.mjs';
import { takeHosted } from '../lib/product-hosted.mjs';

// A day of another year is said with its year (dayShort, whenShort), so what is expected follows the day the test runs.
const YEAR = new Date().getFullYear() === 2026 ? '' : ' 2026';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const PX = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
const stub = async (items) => Object.fromEntries(items.map((i) => [i.key, { shot: `data:image/jpeg;base64,${PX}`, from: 'page' }]));

test('in the browser: a product panel opens with no console error, with a hosted link and its thumbnail, with a page that did not answer, without a link but with its own web page, and with neither', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const top = tempDir('tp-host-');
  const dir = join(top, 'system');
  mkdirSync(top, { recursive: true });
  cpSync(fixtureProject(join(ENGINE, 'test', 'fixtures', 'tidepool-figma'), 'tp-host-src-'), dir, { recursive: true });
  const names = ['acme-live', 'acme-down', 'acme-nolink', 'acme-web'];
  for (const n of names) { mkdirSync(join(top, n), { recursive: true }); writeFileSync(join(top, n, 'package.json'), JSON.stringify({ name: n })); }
  // The system's own release, and a product one behind it.
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'acme-system', version: '2.4.0' }));
  writeFileSync(join(top, 'acme-live', 'package.json'), JSON.stringify({ name: 'acme-live', dependencies: { 'acme-system': '2.1.0' } }));
  // A product with no hosted link and a web page of its own (web/index.html, as a product's web build leaves it).
  mkdirSync(join(top, 'acme-web', 'web'), { recursive: true });
  // A product with neither, which keeps a cover of itself in its docs and has a plugin page: the cover is never its thumbnail.
  writeFileSync(join(top, 'acme-nolink', 'manifest.json'), JSON.stringify({ name: 'Acme Nolink', ui: 'ui.html' }));
  writeFileSync(join(top, 'acme-nolink', 'ui.html'), '<!doctype html><html><body><p>Acme Nolink</p></body></html>');
  mkdirSync(join(top, 'acme-nolink', 'docs'), { recursive: true });
  writeFileSync(join(top, 'acme-nolink', 'docs', 'preview.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64'));
  writeFileSync(join(top, 'acme-web', 'web', 'index.html'), '<!doctype html><html><body style="margin:0;background:#2a6"><h1>Acme Web</h1></body></html>');
  const live = 'https://proto.example.com/acme/live/', down = 'https://proto.example.com/acme/down/';
  const cfg = JSON.parse(readFileSync(join(dir, 'ds-config.json'), 'utf8'));
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ ...cfg, pluginDirs: Object.fromEntries(names.map((n) => [n, `../${n}`])) }));
  writeFileSync(join(dir, 'products.json'), JSON.stringify({ products: [{ repo: 'acme/acme-live', url: live }, { repo: 'acme/acme-down', url: down }, { repo: 'acme/acme-nolink' }, { repo: 'acme/acme-web' }] }));
  const audit = join(ENGINE, 'lib', 'audit.mjs');
  const built = spawnSync(process.execPath, [audit, '--control-center', '--force', '--offline'], { cwd: dir, encoding: 'utf8', timeout: 240000 });
  const page = join(dir, '.design-system-engine-out', 'control-center', 'index.html');
  assert.ok(existsSync(page), `the control center was built\n${built.stdout}\n${built.stderr}`);
  // The first page is pictured, and then stops answering: its last picture stays. The other is up.
  await takeHosted(dir, [{ key: 'acme-down', url: down }], { shots: stub, check: async () => ({ ok: true }), now: () => '2026-12-01T10:00:00Z' });
  await takeHosted(dir, [{ key: 'acme-down', url: down }], { shots: stub, check: async () => ({ ok: false, why: 'it answered 503' }), now: () => '2026-12-05T10:00:00Z' });
  await takeHosted(dir, [{ key: 'acme-live', url: live }], { shots: stub, check: async () => ({ ok: true }), now: () => '2026-12-05T10:00:00Z' });
  const refreshed = spawnSync(process.execPath, [audit, '--control-center', '--only', 'products', '--offline'], { cwd: dir, encoding: 'utf8', timeout: 120000 });
  assert.match(refreshed.stdout, /Products page/, refreshed.stdout + refreshed.stderr);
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
    await until(`document.querySelectorAll('[data-prod-row]').length`, (n) => n === 4, 'the four products listed');
    // The newer release under the product's state, dimmed, and the version it uses alone in its own column.
    const release = JSON.parse(await run(`(function () { var r = [...document.querySelectorAll('[data-prod-row]')].find(function (x) { return x.textContent.indexOf('Acme Live') >= 0; }), note = r.querySelector('.cc-under'), cell = note && note.parentElement; return JSON.stringify(note ? { note: note.textContent, cell: cell.textContent, block: getComputedStyle(note).display, dimmer: getComputedStyle(note).color !== getComputedStyle(r).color, version: cell.nextElementSibling.textContent } : null); })()`));
    assert.deepEqual([release?.note, release?.cell, release?.block, release?.dimmer], ['v2.4.0 is out', 'Behindv2.4.0 is out', 'block', true], JSON.stringify(release));
    assert.match(release.version, /2\.1\.0/); assert.doesNotMatch(release.version, /is out/);
    // The grid: a thumbnail for the two pictured hosted pages and for the product's own web page, none for the product with neither, whose own cover is never one.
    const thumbs = await run(`JSON.stringify([...document.querySelectorAll('[data-prod-card]')].map(function (x) { return [x.getAttribute('data-name'), x.querySelectorAll('img.cc-prod-shot, .cc-prod-thumb img').length > 0]; }))`);
    const byName = Object.fromEntries(JSON.parse(thumbs));
    assert.deepEqual([byName['acme live'], byName['acme down'], byName['acme web'], byName['acme nolink']].map(Boolean), [true, true, true, false], thumbs);
    // The ground behind a picture is the control center's own light or dark, whatever the mode chosen for the system.
    const grounds = JSON.parse(await run(`(function () {
      var html = document.documentElement, was = [html.style.colorScheme, html.style.getPropertyValue('--cc-content-scheme')], out = [], t = document.querySelector('[data-prod-card] .cc-prod-stage');
      var bare = document.querySelector('[data-prod-card] .cc-prod-thumb:not(.cc-prod-stage)');
      [['dark', 'light'], ['dark', 'dark'], ['light', 'dark'], ['light', 'light']].forEach(function (m) { html.style.colorScheme = m[0]; html.style.setProperty('--cc-content-scheme', m[1]); out.push([getComputedStyle(t).backgroundColor, getComputedStyle(bare).backgroundColor]); });
      html.style.colorScheme = was[0]; html.style.setProperty('--cc-content-scheme', was[1]);
      return JSON.stringify(out);
    })()`));
    assert.deepEqual([grounds[0], grounds[2]], [grounds[1], grounds[3]], 'the mode chosen for the system does not change it');
    assert.notEqual(grounds[0][0], grounds[2][0], 'dark on a dark page, light on a light one');
    assert.notEqual(grounds[0][1], grounds[2][1], 'the same with no picture');
    // Each row opened by a script written out in full here, never one put together from a value.
    const OPEN = {
      'Acme Live': `(function () { var r = [...document.querySelectorAll('[data-prod-row]')].find(function (x) { return x.textContent.indexOf('Acme Live') >= 0; }); r.click(); })()`,
      'Acme Down': `(function () { var r = [...document.querySelectorAll('[data-prod-row]')].find(function (x) { return x.textContent.indexOf('Acme Down') >= 0; }); r.click(); })()`,
      'Acme Web': `(function () { var r = [...document.querySelectorAll('[data-prod-row]')].find(function (x) { return x.textContent.indexOf('Acme Web') >= 0; }); r.click(); })()`,
      'Acme Nolink': `(function () { var r = [...document.querySelectorAll('[data-prod-row]')].find(function (x) { return x.textContent.indexOf('Acme Nolink') >= 0; }); r.click(); })()`,
    };
    const panelOf = async (name) => {
      await run(OPEN[name]);
      await until(`(function () { var p = document.querySelector('#cc-prod-panel .cc-row-detail'); return p && !document.getElementById('cc-prod-panel').hidden ? p.textContent : ''; })()`, (v) => v.includes(name) || errors.length > 0, `the panel of ${name}`);
      assert.deepEqual(errors, [], `no console error opening the panel of ${name}`);
      const text = await run(`document.querySelector('#cc-prod-panel .cc-row-detail').textContent`);
      const link = await run(`(function () { var a = document.querySelector('#cc-prod-panel [data-prod-open]'); return a ? [a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('rel'), a.textContent.trim()] : null; })()`);
      await run(`(function () { var x = document.querySelector('#cc-prod-panel [data-panel-close]'); if (x) x.click(); })()`);
      await until(`document.getElementById('cc-prod-panel').hidden`, (v) => v === true, 'the panel closed');
      return { text, link };
    };
    const a = await panelOf('Acme Live');
    assert.deepEqual(a.link, [live, '_blank', 'noopener', 'Open'], 'Open goes to the address it is hosted at');
    assert.match(a.text, /Taken from its hosted page on 5 Dec/, 'the thumbnail says where it is from');
    const d = await panelOf('Acme Down');
    assert.match(d.text, /The page did not answer: it answered 503\./, 'a page that did not answer says so');
    assert.match(d.text, new RegExp(`The picture kept is from 1 Dec${YEAR}\\.`), 'and the last picture stays, with its date');
    const n = await panelOf('Acme Nolink');
    assert.match(n.link[0], /^\?product=/, 'hosted nowhere, Open goes to its own address on the control center');
    assert.match(n.text, /no hosted link and no web page of its own to picture, so it has no thumbnail/, 'and the panel says why it has no thumbnail');
    const w = await panelOf('Acme Web');
    assert.match(w.link[0], /^\?product=/, 'hosted nowhere, Open goes to its own address on the control center');
    assert.match(w.text, /Taken from its own web page, built from its source\./, 'a product with no link is pictured from its own web page, and says so');
    for (const x of [a, d, n, w]) assert.doesNotMatch(x.text, /;/, 'no ";" in the page\'s own words');
    assert.deepEqual(errors, [], 'no console error opening any panel');
    await close();
  } finally { c.kill?.(); }
});
