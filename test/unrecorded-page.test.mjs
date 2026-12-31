// A product's own versions of the system's components that nobody wrote a reason for: counted beside the product, listed
// in its panel with the two choices, and named on the component's page. Never a list of their own, and nothing with none.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const card = (n) => `<script setup>\ndefineProps({ tone: String, heading: String, raised: Boolean });\n</script>\n<template><div class="${n}-box"><slot/></div></template>\n`;

test('in Chrome: own versions of a component are said on the product and on the component', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const base = tempDir('unrecorded-page-'), sys = join(base, 'acme'), shop = join(base, 'shop');
  const put = (dir, f, x) => { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), typeof x === 'string' ? x : JSON.stringify(x)); };
  put(sys, 'package.json', { name: '@acme/kit', version: '1.0.0' });
  put(sys, 'ds-config.json', { products: { shop: { dir: '../shop' } } });
  put(sys, 'src/components/Card.vue', card('acme-card'));
  put(shop, 'package.json', { name: 'shop' });
  put(shop, 'src/ShopCard.vue', card('shop-card'));
  put(shop, 'src/promo/Card.vue', card('promo-card').replace('raised', 'sticker'));
  const git = (...a) => spawnSync('git', ['-c', 'user.email=ci@example.com', '-c', 'user.name=CI', '-c', 'commit.gpgsign=false', ...a], { cwd: shop, env: { ...process.env, GIT_AUTHOR_DATE: '2025-01-10T00:00:00Z', GIT_COMMITTER_DATE: '2025-01-10T00:00:00Z' } });
  git('init', '-q'); git('add', '-A'); git('commit', '-q', '-m', 'first');
  const none = join(base, 'none'); cpSync(sys, none, { recursive: true }); writeFileSync(join(none, 'ds-config.json'), '{"unrecorded":false,"products":{"shop":{"dir":"../shop"}}}');
  const { spawn } = await import('node:child_process');
  const build = (cwd) => new Promise((ok) => { let out = ''; const c = spawn(process.execPath, [join(ENGINE, 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd, env: { ...process.env, NO_COLOR: '1' } }); c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; }); c.on('close', (code) => ok({ code, out })); });
  for (const b of await Promise.all([build(sys), build(none)])) assert.equal(b.code, 0, b.out);
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const open = async (dir, hash) => {
      const { sessionId } = await openPage(send, `file://${join(dir, '.design-system-engine-out', 'control-center', 'index.html')}${hash}`);
      await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
      assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#products .cc-prod-table')`, { attempts: 300 }), true, 'the products are drawn');
      return { sessionId, run: async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value };
    };
    const { sessionId, run } = await open(sys, '#products');
    // The list is no audit (the owner's, 26 December 2026): what stands in a product's files is its panel's to say.
    assert.doesNotMatch(await run(`document.querySelector('#products .cc-prod-table').textContent + document.querySelector('#products .cc-prod-card').textContent`), /own version|Finding|not read/i);
    assert.deepEqual(JSON.parse(await run(`JSON.stringify([...document.querySelectorAll('#products .cc-prod-table th')].map((x) => x.textContent.trim()).filter((x) => /Theme|Components|Findings/.test(x)))`)), [], 'no count of components, and no theme for a system with one');
    assert.equal(await run(`document.querySelectorAll('#products table').length`), 1, 'no list of their own');
    await run(`document.querySelector('#products tr[data-prod-row]').click()`);
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#cc-prod-panel.is-open .cc-kv-list')`, { attempts: 100 }), true, 'the product opens its panel');
    const panel = await run(`(() => { const p = document.querySelector('#cc-prod-panel'), h = [...p.querySelectorAll('.pg-inspect-head')].find((x) => /own versions/.test(x.textContent)), box = h.parentNode; return { head: h.textContent, items: box.querySelectorAll('.cc-kv-list > li').length, text: box.textContent, asks: [...box.querySelectorAll('[data-copy]')].map((b) => [b.textContent.trim(), b.dataset.copy]) }; })()`);
    assert.equal(panel.head, 'Its own versions of system components (2)'); assert.equal(panel.items, 2);
    assert.match(panel.text, /ShopCard/); assert.match(panel.text, /promo\/Card\.vue/); assert.match(panel.text, /10 Jan 2025/);
    assert.doesNotMatch(panel.text, /;/);
    assert.deepEqual(panel.asks.map((x) => x[0]), ['Record why', 'Use the system\'s', 'Record why', 'Use the system\'s']);
    assert.match(panel.asks[0][1], /--keep --component Card --match "[^",]+\.vue" --reason "<my words>"/, 'one version at a time');
    // A product the engine fetched from its repository: its files by their place in it, and nothing to choose, since its code
    // here is only the engine's copy. The same panel, from the same page with that product read as a fetched one.
    const files = await import('../lib/control-center-files.mjs'), home = join(sys, '.design-system-engine-out', 'control-center'), away = join(base, 'away');
    cpSync(home, join(away, '.design-system-engine-out', 'control-center'), { recursive: true });
    const awayPage = join(away, '.design-system-engine-out', 'control-center', 'index.html'), read = files.pageData(awayPage), copyAt = '.design-system-engine-out/products/shop', from = read.productList[0].folder;
    Object.assign(read.productList[0], { fetched: true, folder: copyAt, reading: { read: 1, unread: 1, causes: [{ cause: 'package', says: 'It imports a package', files: 1, fixes: [{ fix: `Install the packages of \`${copyAt}/package.json\``, files: 1, where: [`${copyAt}/src/App.vue`] }] }] } });
    for (const x of read.unrecorded) for (const k of x.copies) { k.file = k.file.replace(from, copyAt); k.since = null; }
    files.writeControlCenter(awayPage, files.withData(files.readPage(awayPage), read));
    const far = await open(away, '#products');
    await far.run(`document.querySelector('#products tr[data-prod-row]').click()`);
    assert.equal(await waitForTrue(send, far.sessionId, `!!document.querySelector('#cc-prod-panel.is-open .cc-kv-list')`, { attempts: 100 }), true, 'the fetched product opens its panel');
    const farText = await far.run(`document.querySelector('#cc-prod-panel').textContent`);
    assert.match(farText, /own versions of system components \(2\)/); assert.match(farText, /src\/promo\/Card\.vue/);
    assert.doesNotMatch(farText, /design-system-engine-out|Your choice|Record why|Not known yet/);
    // The component's own page names them, though the product uses none of the system's.
    const own = await open(sys, '#c-Card/used-in');
    assert.equal(await waitForTrue(send, own.sessionId, `/Has its own: (ShopCard, Card|Card, ShopCard)/.test(document.querySelector('#c-Card .pg-area[data-area="used"]')?.textContent ?? '')`, { attempts: 300 }), true, 'the component says which product has its own');
    // Open opens the product in a tab of its own, never over this page (the owner's, 26 December 2026).
    const { readPage, pageData, withData, writeControlCenter } = await import('../lib/control-center-files.mjs');
    const at = join(none, '.design-system-engine-out', 'control-center', 'index.html'), data = pageData(at);
    for (const x of data.productList) x.page = '<!doctype html><title>Shop</title><p>The shop itself</p>';
    data.productPreviews = Object.fromEntries(data.productList.map((x) => [x.key, { light: 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=' }]));
    data.brands = { list: [{ key: 'calm', name: 'Calm', parent: null, own: 1, overrides: 1, fonts: [] }], css: '[data-brand="calm"] .cc-layout { --x: 1px; }', faces: '', embedded: [], unknown: [] };
    data.productList[0].usesTheme = { names: ['Calm', 'Elsewhere'], keys: ['calm', null], from: 'products.json' };
    writeControlCenter(at, withData(readPage(at), data));
    const off = await open(none, '#products');
    assert.doesNotMatch(await off.run(`document.querySelector('#products').textContent`), /own version/, 'nothing is said when there is none');
    const tabs = async () => (await send('Target.getTargets')).targetInfos.filter((x) => x.type === 'page').map((x) => x.targetId), before = await tabs();
    await send('Runtime.evaluate', { expression: `document.querySelector('#products .cc-prod-card [data-prod-open]').click()`, userGesture: true }, off.sessionId);
    const added = (await tabs()).filter((x) => !before.includes(x)); assert.equal(added.length, 1, 'one new tab');
    const { sessionId: tab } = await send('Target.attachToTarget', { targetId: added[0], flatten: true });
    // At an address of its own, so it reloads and is kept like any other.
    await send('Runtime.enable', {}, tab);
    for (const again of [false, true]) {
      if (again) await send('Page.reload', {}, tab);
      assert.equal(await waitForTrue(send, tab, `/\\?product=/.test(location.search) && opener === null && document.title !== '' && /The shop itself/.test(document.querySelector('iframe.cc-product-frame[sandbox]')?.srcdoc ?? '')`, { attempts: 100, tolerateErrors: true }), true, again ? 'and still, reloaded' : 'the product, in its own tab');
    }
    assert.equal(await off.run(`document.querySelectorAll('dialog[open]').length`), 0, 'nothing over this page');
    // Its panel opens on the picture its card shows, right under its name, then Open (the owner's, 26 December 2026).
    await off.run(`document.querySelector('#products .cc-prod-card').click()`);
    assert.equal(await waitForTrue(send, off.sessionId, `!!document.querySelector('#cc-prod-panel .cc-panel-body')`, { attempts: 100 }), true, 'the panel opens');
    assert.deepEqual(JSON.parse(await off.run(`(() => { const [a, b] = document.querySelector('#cc-prod-panel .cc-panel-body').children; return JSON.stringify([a.querySelector('img')?.src === document.querySelector('#products .cc-prod-card img').src, !!b.querySelector('[data-prod-open]')]); })()`)), [true, true]);
    // A status's dot stands at its words' middle in a table too tight for its columns as in any other (the owner's, 26 December 2026).
    for (const tight of [false, true]) {
      const off1 = await off.run(`(() => { const t = document.createElement('table'); t.className = 'pg-par-table cc-issues cc-prod-table cc-fit${tight ? ' cc-fit-tight' : ''}'; t.innerHTML = '<tbody><tr>' + document.querySelector('#products tr[data-prod-row] td:has(.pg-par-status)').outerHTML + '</tr></tbody>'; document.querySelector('#products').appendChild(t); const s = t.querySelector('.pg-par-status').getBoundingClientRect(), d = t.querySelector('.pg-par-sign').getBoundingClientRect(); t.remove(); return s.height ? Math.abs(d.top + d.height / 2 - s.top - s.height / 2) : -1; })()`);
      assert.ok(off1 >= 0 && off1 <= 1.5, `the dot is ${off1}px off its words' middle${tight ? ' in a tight table' : ''}`);
    }
    // Its theme is a link to the system drawn in it, one the system does not have is its name alone, and Release and Version
    // stand together (the owner's, 26 December 2026).
    const heads = JSON.parse(await off.run(`JSON.stringify([...document.querySelectorAll('#products .cc-prod-table th')].map((x) => x.textContent.trim()))`));
    assert.equal(heads.findIndex((x) => /^Version/.test(x)), heads.findIndex((x) => /^Release/.test(x)) + 1, heads.join(' '));
    assert.deepEqual(JSON.parse(await off.run(`JSON.stringify([...document.querySelectorAll('#cc-prod-panel [data-prod-theme]')].map((x) => [x.textContent.trim(), x.getAttribute('href')]))`)), [['Calm', '?brand=calm#identity']]);
    assert.match(await off.run(`document.querySelector('#cc-prod-panel').textContent`), /Elsewhere/);
    await off.run(`document.querySelector('#cc-prod-panel [data-prod-theme]').click()`);
    assert.equal(await waitForTrue(send, off.sessionId, `/^#identity/.test(location.hash) && document.documentElement.getAttribute('data-brand') === 'calm' && document.querySelector('#cc-prod-panel').hidden`, { attempts: 100 }), true, 'the system in that theme, the panel shut');
    assert.deepEqual(errors, []);
    close();
  } finally { await c.kill?.(); }
});
