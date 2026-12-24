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
    const cell = await run(`document.querySelector('#products tr[data-prod-row]').cells[1].textContent`);
    assert.match(cell, /2 own versions/, 'how many, beside its components');
    assert.match(await run(`document.querySelector('#products .cc-prod-card').textContent`), /2 own versions/);
    assert.equal(await run(`document.querySelectorAll('#products table').length`), 1, 'no list of their own');
    await run(`document.querySelector('#products tr[data-prod-row]').click()`);
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#cc-prod-panel.is-open .cc-kv-list')`, { attempts: 100 }), true, 'the product opens its panel');
    const panel = await run(`(() => { const p = document.querySelector('#cc-prod-panel'), h = [...p.querySelectorAll('.pg-inspect-head')].find((x) => /own versions/.test(x.textContent)), box = h.parentNode; return { head: h.textContent, items: box.querySelectorAll('.cc-kv-list > li').length, text: box.textContent, asks: [...box.querySelectorAll('[data-copy]')].map((b) => [b.textContent.trim(), b.dataset.copy]) }; })()`);
    assert.equal(panel.head, 'Its own versions of system components (2)'); assert.equal(panel.items, 2);
    assert.match(panel.text, /ShopCard/); assert.match(panel.text, /promo\/Card\.vue/); assert.match(panel.text, /10 Jan 2025/);
    assert.doesNotMatch(panel.text, /;/);
    assert.deepEqual(panel.asks.map((x) => x[0]), ['Record why', 'Use the system\'s', 'Record why', 'Use the system\'s']);
    assert.match(panel.asks[0][1], /--keep --component Card --match "[^",]+\.vue" --reason "<my words>"/, 'one version at a time');
    // The component's own page names them, though the product uses none of the system's.
    const own = await open(sys, '#c-Card/used-in');
    assert.equal(await waitForTrue(send, own.sessionId, `/Has its own: (ShopCard, Card|Card, ShopCard)/.test(document.querySelector('#c-Card .pg-area[data-area="used"]')?.textContent ?? '')`, { attempts: 300 }), true, 'the component says which product has its own');
    const off = await open(none, '#products');
    assert.doesNotMatch(await off.run(`document.querySelector('#products').textContent`), /own version/, 'nothing is said when there is none');
    assert.deepEqual(errors, []);
    close();
  } finally { await c.kill?.(); }
});
