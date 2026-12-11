// The Products page alone, again (products-page.mjs, --control-center --only products): the last built page's data given
// a new product list, nothing else changed and nothing else run. Fixtures built here, invented names only (Acme).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { refreshProductsPage, lastPage } from '../lib/products-page.mjs';
import { writeControlCenter, readPage, pageData, pageLinks, dataIn } from '../lib/control-center-files.mjs';
import { tempDir } from './helpers.mjs';

const AUDIT = fileURLToPath(new URL('../lib/audit.mjs', import.meta.url));
const put = (dir, rel, text = '') => { mkdirSync(join(dir, rel, '..'), { recursive: true }); writeFileSync(join(dir, rel), text); };
const NAMES = ['button', 'card', 'badge', 'toggle'];
const vue = (n, v = 1) => `<template><button class="acme-${n}">${n} ${v}</button></template>\n<script>export default { name: '${n}' };</script>\n`;
const PAGE = '.design-system-engine-out/control-center/index.html';

// A system with its components, a product beside it that copied them (one changed), and a control center built once.
function project() {
  const top = tempDir('pp-');
  const sys = join(top, 'system'), app = join(top, 'acme-app');
  put(sys, 'package.json', JSON.stringify({ name: '@acme/system', version: '2.0.0' }));
  put(sys, 'ds-config.json', JSON.stringify({ name: 'Acme', pluginDirs: { 'acme-app': '../acme-app' } }));
  for (const n of NAMES) { put(sys, `src/components/lib/${n}/${n}.vue`, vue(n)); put(app, `app/ds/${n}/${n}.vue`, vue(n, n === 'card' ? 2 : 1)); }
  put(app, 'package.json', JSON.stringify({ name: 'acme-app', designSystem: '1.9.0' }));
  const data = { title: 'Acme', builtAt: '2026-01-01T00:00:00Z', tokens: [{ name: '--a' }], components: NAMES.map((name) => ({ name, usage: [{ key: 'old', name: 'Old' }] })) };
  const html = `<!doctype html><html><head><title>x</title></head><body><script type="application/json" id="cc-data">${JSON.stringify(data)}</script></body></html>`;
  writeControlCenter(join(sys, PAGE), html);
  return { sys, app, cfg: JSON.parse(readFileSync(join(sys, 'ds-config.json'), 'utf8')) };
}

test('the Products page alone: the list, the copies and the release written into the last built page, the rest of its data as it was', async () => {
  const { sys, cfg } = project();
  assert.equal(lastPage(sys, cfg), join(sys, PAGE));
  const before = pageData(join(sys, PAGE));
  assert.equal(before.productList, undefined);
  const r = await refreshProductsPage(sys, cfg, { fetch: false });
  assert.equal(r.ok, true);
  assert.equal(r.products, 1);
  assert.equal(r.withCopy, 1);
  const d = pageData(join(sys, PAGE));
  const e = d.productList[0];
  assert.equal(e.key, 'acme-app');
  assert.equal(e.uses, '1.9.0', 'the release the product records itself');
  assert.equal(e.components.length, NAMES.length);
  assert.deepEqual(e.components.filter((c) => c.ownInstead).map((c) => c.name), ['card'], 'the one changed file is its own copy');
  assert.equal(e.copy.same, 3);
  assert.equal(e.copy.changed, 1);
  // what the last full build had is kept: its title, its tokens, its date
  for (const k of ['title', 'builtAt', 'tokens']) assert.deepEqual(d[k], before[k], k);
  // each component's Used in: what the last build said stays, and the copy is there too
  const card = d.components.find((c) => c.name === 'card');
  assert.ok(card.usage.some((u) => u.key === 'old'), 'the usage the full build found');
  assert.ok(card.usage.some((u) => u.key === 'acme-app' && u.copied && u.ownInstead));
  assert.ok(d.components.find((c) => c.name === 'button').usage.some((u) => u.key === 'acme-app' && u.copied && !u.ownInstead));
  // the page and its files agree: everything it links is there, and its text reads back whole
  const dir = dirname(join(sys, PAGE));
  for (const f of pageLinks(readFileSync(join(sys, PAGE), 'utf8'), (rel) => { try { return readFileSync(join(dir, rel), 'utf8'); } catch { return null; } })) assert.ok(existsSync(join(dir, f)), f);
  assert.deepEqual(dataIn(readPage(join(sys, PAGE))).productList, d.productList);
  // run again: a copy given up leaves its Used in, and nothing is said twice
  put(sys, '../acme-app/app/ds/card/card.vue', vue('card', 1));
  await refreshProductsPage(sys, cfg, { fetch: false });
  const again = pageData(join(sys, PAGE));
  assert.equal(again.components.find((c) => c.name === 'card').usage.filter((u) => u.key === 'acme-app').length, 1);
  assert.ok(!again.productList[0].components.some((c) => c.ownInstead), 'no changed file left');
});

test('with no control center built there is nothing to refresh, and it says to run the whole one', async () => {
  const top = tempDir('pp-none-');
  put(top, 'ds-config.json', '{}');
  const r = await refreshProductsPage(top, {}, { fetch: false });
  assert.equal(r.ok, false);
  assert.match(r.why, /no control center built yet/i);
  const cli = spawnSync(process.execPath, [AUDIT, '--control-center', '--only', 'products'], { cwd: top, encoding: 'utf8', env: { ...process.env, CI: '1' } });
  assert.equal(cli.status, 1);
  assert.match(cli.stdout, /run the whole control center once \(rms-design-system-engine --control-center\)/);
  assert.doesNotMatch(cli.stdout, /unknown|--only takes/i, 'products is not read as a gate to run');
});

test('--control-center --only products from the command line: says what ran and what did not', () => {
  const { sys } = project();
  const cli = spawnSync(process.execPath, [AUDIT, '--control-center', '--only', 'products', '--offline'], { cwd: sys, encoding: 'utf8', env: { ...process.env, CI: '1' } });
  assert.equal(cli.status, 0, cli.stdout + cli.stderr);
  assert.match(cli.stdout, /Products page → \.design-system-engine-out\/control-center\/index\.html\s+\(1 product, 1 carrying a copy of the system's components\)/);
  assert.match(cli.stdout, /Ran: .*Not run: the audit, the accessibility step, the other pages/);
  assert.equal(pageData(join(sys, PAGE)).productList.length, 1);
});

test('--add-product gives a page already built the product at once, by the same refresh', () => {
  const { sys } = project();
  const cli = spawnSync(process.execPath, [AUDIT, '--add-product', 'acme/acme-app', '--offline'], { cwd: sys, encoding: 'utf8', env: { ...process.env, CI: '1' } });
  assert.equal(cli.status, 0, cli.stdout + cli.stderr);
  assert.match(cli.stdout, /Products page refreshed alone/);
  assert.match(cli.stdout, /NEXT: the Products page lists it now/);
  assert.equal(pageData(join(sys, PAGE)).productList.length, 1);
  const bare = tempDir('pp-add-');
  put(bare, 'ds-config.json', '{}'); put(join(bare, '..'), 'acme-app2/package.json', '{}');
  const none = spawnSync(process.execPath, [AUDIT, '--add-product', 'acme/acme-app2', '--offline'], { cwd: bare, encoding: 'utf8', env: { ...process.env, CI: '1' } });
  assert.match(none.stdout, /NEXT: build the control center \(rms-design-system-engine --control-center, or --control-center --only products once one is built\)/, 'no page built: the whole build is what it says');
});
