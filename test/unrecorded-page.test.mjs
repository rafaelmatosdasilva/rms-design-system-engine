// Copies nothing records, on the Products page: a table of their own under its list, each product's own in its panel, and a panel
// a row says what to do first. With none, nothing is drawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const card = (n) => `<script setup>\ndefineProps({ tone: String, heading: String, raised: Boolean });\n</script>\n<template><div class="${n}-box"><slot/></div></template>\n`;

test('in Chrome: the Products page lists the copies nothing records apart from its products', { timeout: budget(300000) }, async (t) => {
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
    const seen = await run(`(() => { const u = document.querySelector('#products .cc-unrec'), t = u.querySelector('table'); return { last: u === u.parentNode.lastElementChild, onStatus: !!document.querySelector('#status .cc-unrec'), head: u.querySelector('h3').textContent, cols: [...t.tHead.rows[0].cells].map((x) => x.textContent.trim()), cells: [...t.tBodies[0].rows[0].cells].map((x) => x.textContent.trim()), rows: t.tBodies[0].rows.length, inList: !!u.closest('.cc-prod-tablecard, .cc-prod-grid') }; })()`);
    assert.equal(seen.last, true, 'under the list'); assert.equal(seen.inList, false); assert.equal(seen.onStatus, false);
    assert.equal(seen.head, 'Copies not recorded');
    assert.deepEqual(seen.cols.slice(0, 4), ['Component', 'Copies', 'Products', 'Oldest']);
    assert.equal(seen.rows, 1); assert.deepEqual(seen.cells.slice(0, 3), ['Card', '2', 'Shop']);
    assert.match(seen.cells[3], /(month|year)/, 'its age, from the git history');
    await run(`document.querySelector('[data-unrec-row]').click()`);
    assert.equal(await waitForTrue(send, sessionId, `!!document.querySelector('#cc-unrec-panel.is-open .pg-inspect-head')`, { attempts: 100 }), true, 'a row opens its panel');
    const panel = await run(`(() => { const p = document.querySelector('#cc-unrec-panel'); return { heads: [...p.querySelectorAll('.pg-inspect-head')].map((x) => x.textContent), text: p.textContent, tables: p.querySelectorAll('table').length, asks: [...p.querySelectorAll('[data-copy]')].map((b) => b.dataset.copy) }; })()`);
    assert.deepEqual(panel.heads, ['What to do', 'Copies', 'Products', 'Oldest'], 'what to do first, then a card a column');
    assert.equal(panel.tables, 0);
    assert.doesNotMatch(panel.text, /;/);
    assert.match(panel.text, /ShopCard/); assert.match(panel.text, /promo\/Card\.vue/);
    assert.match(panel.asks[0], /--keep --component Card --match "[^"]*ShopCard\.vue[^"]*" --reason "<my words>"/);
    // The panel's own address opens it again.
    const again = await open(sys, '#products?panel=unrec%3ACard');
    assert.equal(await waitForTrue(send, again.sessionId, `!!document.querySelector('#cc-unrec-panel.is-open')`, { attempts: 200 }), true, 'its address opens it');
    // The product's own panel lists its copies, and the component's name there opens the copies' panel.
    const prod = await open(sys, '#products?panel=prod%3Ashop');
    assert.equal(await waitForTrue(send, prod.sessionId, `!!document.querySelector('#cc-prod-panel.is-open [data-prod-unrec]')`, { attempts: 200 }), true, 'its own copies are in its panel');
    assert.match(await prod.run(`document.querySelector('#cc-prod-panel').textContent`), /Copies not recorded \(2\)/);
    await prod.run(`document.querySelector('#cc-prod-panel [data-prod-unrec]').click()`);
    assert.equal(await waitForTrue(send, prod.sessionId, `!!document.querySelector('#cc-unrec-panel.is-open.is-top')`, { attempts: 100 }), true, 'and open the panel of the copies over it');
    const off = await open(none, '#products');
    assert.equal(await off.run(`!!document.querySelector('.cc-unrec')`), false, 'nothing is drawn when there is none');
    assert.deepEqual(errors, []);
    close();
  } finally { await c.kill?.(); }
});
