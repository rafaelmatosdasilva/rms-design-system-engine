// The products read from their own files on the Usage page (usage-products.mjs, usage-days.mjs): each with the very
// numbers the Products page has, its past read from its own history by the same count, and what nobody counted left out,
// never written as none. Invented names only (Acme, Shelf).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { daysFor, MOST_READ, nowOf, overWith, placesOf, withProducts } from '../lib/usage-products.mjs';
import { keepReadings, readingOn } from '../lib/usage-readings.mjs';
import { cutShort, usesByDay, workOf } from '../lib/usage-days.mjs';
import { refreshProductsPage } from '../lib/products-page.mjs';
import { pageData, writeControlCenter } from '../lib/control-center-files.mjs';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const write = (dir, files) => { for (const [f, t] of Object.entries(files)) { const p = join(dir, f); if (t == null) rmSync(p); else { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, t); } } };
const git = (cwd, args, at = '') => { const r = spawnSync('git', ['-c', 'user.name=QA', '-c', 'user.email=qa@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { cwd, encoding: 'utf8', env: { ...process.env, ...(at ? { GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at } : {}) } }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
// A repository whose commits are the days given: [[day, { file: text, or null when it goes }], ...].
const repo = (dir, commits) => { mkdirSync(dir, { recursive: true }); git(dir, ['init', '-q', '-b', 'main']); for (const [day, files] of commits) { write(dir, files); git(dir, ['add', '-A']); git(dir, ['commit', '-qm', 'x'], `${day}T10:00:00Z`); } return dir; };
const daysBefore = (n, from = new Date()) => new Date(from.getTime() - n * 864e5).toISOString().slice(0, 10);
const endOf = (d) => new Date(`${d}T23:59:59Z`);

test('a product read from its files says only what was counted, and takes the place of the last one read', () => {
  const list = { key: 'shelf', name: 'Shelf', href: 'https://example.com/shelf', uses: '1.0.0', components: [{ name: 'button', places: 3 }, { name: 'card', copied: true }] };
  const p = nowOf(list, { places: placesOf(list, true), gap: { minors: 2 } });
  assert.deepEqual([p.places, p.uncounted, p.gap, p.late], [{ button: 3 }, ['card'], { minors: 2 }, []], 'its places are the Products page\'s, a copy is used with no count');
  for (const f of ['tokens', 'hardcoded', 'own', 'outside', 'options', 'tokensChanged', 'where', 'code']) assert.ok(!(f in p), `${f}: not counted, so not said`);
  assert.equal(placesOf({ components: [] }, false), null, 'a product nobody counted has no numbers');
  assert.deepEqual(placesOf({ components: [] }, true), {}, 'one counted and using nothing has none');
  const site = { key: 'site', name: 'Site', places: { button: 1 }, tokens: { '--ink': 2 } };
  const both = withProducts({ latest: '2.0.0', tokens: ['--ink'], products: [site] }, [p, { ...p, key: 'site' }]);
  assert.deepEqual([both.latest, both.tokens, both.products.map((x) => x.key)], ['2.0.0', ['--ink'], ['site', 'shelf']], 'one the build reads from its page is never counted twice');
  assert.deepEqual(withProducts(both, [{ ...p, places: { button: 4 } }]).products.map((x) => x.places), [{ button: 1 }, { button: 4 }]);
  assert.equal(withProducts({ products: [p] }, []), null, 'none left: no numbers at all');
});

test('day by day the last day is the table\'s own number, and a day not known has none', () => {
  const now = { tokens: ['--ink'], products: [
    { key: 'site', name: 'Site', places: { button: 5 }, tokens: { '--ink': 1 }, hardcoded: [{ value: '1px', token: '--ink' }], own: [], outside: [] },
    { key: 'shelf', name: 'Shelf', byFiles: true, places: { button: 2, card: 1 } }, { key: 'desk', name: 'Desk', byFiles: true, places: { card: 7 } }, { key: 'lamp', name: 'Lamp', byFiles: true }] };
  const over = { days: ['2026-11-01', '2026-11-02', '2026-11-03'], names: { components: ['button', 'card'] }, products: [{ key: 'site', name: 'Site', places: [null, 4, 5], hardcoded: [null, 0, 1], usedComponents: [[1, [0]]], componentTimes: [[1, { 0: 4 }], [2, { 0: 5 }]] }] };
  const got = overWith(over, now, { days: over.days, names: [], uses: { shelf: [null, { button: 2 }, { button: 9 }] }, cut: ['shelf'] });
  const [site, shelf, desk] = got.products;
  assert.deepEqual(site, over.products[0], 'the product the build reads is as it was');
  assert.deepEqual([shelf.places, shelf.usedComponents, shelf.componentTimes, shelf.cut], [[null, 2, 3], [[1, [0]], [2, [0, 1]]], [[1, { 0: 2 }], [2, { 1: 1 }]], true]);
  assert.ok(!('tokens' in shelf) && !('hardcoded' in shelf) && !('changedComponents' in shelf));
  assert.deepEqual([desk.places, desk.cut, got.products.length], [[null, null, 7], true, 3], 'no history: today alone, and a product nobody counted is not there');
  // A day a week: each product as it was on the days kept, today last.
  const week = overWith(over, now, { days: ['2026-11-02', '2026-11-05'], names: [], uses: {} }).products[0];
  assert.deepEqual([week.places, week.hardcoded, week.usedComponents, week.componentTimes], [[4, 5], [0, 1], [[0, [0]]], [[0, { 0: 4 }], [1, { 0: 5 }]]]);
  // The product the build reads has a page in no history: it is there too, today.
  assert.deepEqual(overWith(null, now, { days: over.days, names: ['button', 'card'], uses: { shelf: [{ button: 1 }, null, null] } }).products[0].places, [null, null, 5]);
  assert.equal(overWith(null, { products: [now.products[2]] }, { days: over.days, names: ['card'] }), null, 'today alone is no chart');
});

test('a large product is counted a day a week, always the same day, so a day counted is not counted again', () => {
  const days = Array.from({ length: 30 }, (_, i) => daysBefore(29 - i, new Date('2026-12-02T12:00:00Z')));
  assert.equal(daysFor(days, { work: MOST_READ }).length, 30);
  assert.deepEqual(daysFor(days, { work: MOST_READ + 1 }), ['2026-11-08', '2026-11-15', '2026-11-22', '2026-11-29', '2026-12-02']);
  assert.equal(daysFor(days, { weekly: true }).length, 5);
});

// One invented system with a component in each framework, and what a product writes to use it n times.
const SYSTEM = {
  'package.json': JSON.stringify({ name: '@acme/ds', version: '2.0.0', source: 'src/index.ts' }),
  'src/Button.tsx': 'export function Button(props) { return <button className="acme-btn" {...props} />; }',
  'src/AcmeTag.vue': '<template><span class="acme-tag"><slot/></span></template>',
  'src/menu.component.ts': "import { Component } from '@angular/core';\n@Component({ selector: 'acme-menu', standalone: true, template: '<ng-content></ng-content>' })\nexport class AcmeMenuComponent {}",
  'src/acme-switch.ts': "class AcmeSwitch extends HTMLElement {}\ncustomElements.define('acme-switch', AcmeSwitch);",
  'src/index.ts': "export { Button } from './Button';\nexport { default as Tag } from './AcmeTag.vue';\nexport { AcmeMenuComponent } from './menu.component';\n",
};
const DEFINED = { button: 'src/Button.tsx', tag: 'src/AcmeTag.vue', menu: 'src/menu.component.ts', switch: 'src/acme-switch.ts' };
const many = (t, n) => Array(n).fill(t).join('\n');
const WRITES = {
  React: ['button', 'tsx', (n) => `import { Button as Btn } from '@acme/ds';\nexport const Page = () => <main>${many('<Btn>Buy</Btn>', n)}</main>;`],
  Vue: ['tag', 'vue', (n) => `<script setup>\nimport { Tag } from '@acme/ds';\n</script>\n<template><main>${many('<Tag>New</Tag>', n)}</main></template>`],
  Angular: ['menu', 'component.ts', (n) => `import { Component } from '@angular/core';\nimport { AcmeMenuComponent } from '@acme/ds';\n@Component({ selector: 'app-page', standalone: true, imports: [AcmeMenuComponent], template: \`${many('<acme-menu></acme-menu>', n)}\` })\nexport class PageComponent {}`],
  'Web Components': ['switch', 'ts', (n) => `import { LitElement, html } from 'lit';\nimport '@acme/ds';\nexport class ShelfPage extends LitElement { render() { return html\`${many('<acme-switch></acme-switch>', n)}\`; } }`],
};

test('a product\'s past is counted as today is, in every framework, each day in the files it had', () => {
  const sys = tempDir('usage-days-'); write(sys, SYSTEM);
  const products = Object.entries(WRITES).map(([k, [, ext, page]], i) => ({ key: `shelf${i}`, framework: k, dir: repo(join(sys, 'products', `shelf${i}`), [
    ['2026-11-02', { 'package.json': JSON.stringify({ name: 'shelf', dependencies: { '@acme/ds': '^2.0.0' } }), [`src/one.${ext}`]: page(1) }],
    ['2026-11-04', { [`src/one.${ext}`]: page(3), [`src/two.${ext}`]: page(2), [`src/one.test.${ext}`]: page(9) }],
    ['2026-11-05', { 'README.md': 'Shelf' }],
    ['2026-11-07', { [`src/one.${ext}`]: null }],
  ]) }));
  const cfg = { products: Object.fromEntries(products.map((p) => [p.key, { dir: `products/${p.key}` }])) };
  const ends = Array.from({ length: 8 }, (_, i) => endOf(`2026-11-0${i + 1}`)), keep = join(sys, 'kept');
  const got = usesByDay(sys, cfg, products, { names: Object.keys(DEFINED), cls: {}, definedIn: DEFINED, ends, keep });
  for (const p of products) {
    const name = WRITES[p.framework][0], n = (v) => ({ [name]: v });
    assert.deepEqual(got[p.key], [null, n(1), n(1), n(5), n(5), n(5), n(2), n(2)], `${p.framework}: none before its first day, a file gone from the day it went`);
  }
  assert.ok(workOf(products, ends) > 0);
  assert.equal(cutShort(products[0].dir), false);
  // Counted once: the next build takes what was kept, by commit, and only for the same system.
  const file = join(keep, 'shelf0.json'), had = JSON.parse(readFileSync(file, 'utf8'));
  for (const c of Object.keys(had.commits)) had.commits[c] = { button: 40 };
  writeFileSync(file, JSON.stringify(had));
  const again = (definedIn = DEFINED) => usesByDay(sys, cfg, [products[0]], { names: Object.keys(DEFINED), cls: {}, definedIn, ends, keep }).shelf0.at(-1);
  assert.deepEqual(again(), { button: 40 });
  assert.deepEqual(again({ ...DEFINED, tag: 'src/other.vue' }), { button: 2 }, 'another system: counted again');
  assert.deepEqual(usesByDay(sys, cfg, [{ key: 'desk', dir: join(sys, 'src') }, { key: 'none', dir: join(sys, 'nowhere') }], { names: ['button'], ends }), {}, 'no history: left out');
});

test('an import is followed in the files of that day, never in today\'s', () => {
  const sys = tempDir('usage-then-'); write(sys, SYSTEM);
  const page = "import { Button } from './ui';\nexport const Page = () => <Button>Buy</Button>;";
  const dir = repo(join(sys, 'products', 'shelf'), [
    ['2026-11-02', { 'package.json': JSON.stringify({ name: 'shelf', dependencies: { '@acme/ds': '^2.0.0', '@other/kit': '1.0.0' } }), 'src/ui.ts': "export { Button } from '@other/kit';", 'src/Page.tsx': page }],
    ['2026-11-04', { 'src/ui.ts': "export { Button } from '@acme/ds';" }],
    ['2026-11-06', { 'src/ui.ts': "export { Button } from './Own';", 'src/Own.tsx': 'export function Button() { return <a className="shelf-link" />; }' }],
    ['2026-11-08', { 'src/ui.ts': null, 'src/Own.tsx': null, 'src/Page.tsx': "import { Button } from '@acme/ds';\nexport const Page = () => <Button>Buy</Button>;", 'package.json': JSON.stringify({ name: 'shelf', dependencies: { '@acme/ds': '^2.0.0' } }) }],
  ]);
  const got = usesByDay(sys, { products: { shelf: { dir: 'products/shelf' } } }, [{ key: 'shelf', dir }], { names: Object.keys(DEFINED), definedIn: DEFINED, ends: ['2026-11-02', '2026-11-04', '2026-11-06', '2026-11-08'].map(endOf) });
  assert.deepEqual(got.shelf, [{}, { button: 1 }, {}, { button: 1 }], 'another library\'s, the system\'s, its own, the system\'s: the page said the same on the first three');
});

const PAGE = '.design-system-engine-out/control-center/index.html';
test('the quick refresh puts a product listed by its repository on the Usage page, its numbers the Products page\'s', async () => {
  const sys = tempDir('usage-refresh-'); write(sys, { ...SYSTEM, 'products.json': JSON.stringify({ products: [{ repo: 'acme/shelf', name: 'Shelf' }, { repo: 'acme/desk', name: 'Desk' }] }) });
  const cfg = { componentFiles: DEFINED }; write(sys, { 'ds-config.json': JSON.stringify(cfg) });
  const pkg = JSON.stringify({ name: 'shelf', dependencies: { '@acme/ds': '1.4.0' } }), out = join(sys, '.design-system-engine-out/products');
  const shelf = repo(join(out, 'shelf'), [[daysBefore(20), { 'package.json': pkg, 'src/a.tsx': WRITES.React[2](1) }], [daysBefore(3), { 'src/b.vue': WRITES.Vue[2](2) }]]);
  git(shelf, ['remote', 'add', 'origin', 'https://github.com/acme/shelf.git']);
  repo(join(out, 'desk'), [[daysBefore(0), { 'package.json': pkg, 'src/a.tsx': WRITES.React[2](4) }]]);
  const site = { key: 'site', name: 'Site', places: { button: 1 }, tokens: {}, hardcoded: [], own: [], outside: [] };
  const data = { title: 'Acme', components: Object.keys(DEFINED).map((name) => ({ name })), usageNow: { latest: '2.0.0', tokens: ['--ink'], products: [site] } };
  writeControlCenter(join(sys, PAGE), `<!doctype html><html><head><title>x</title></head><body><script type="application/json" id="cc-data">${JSON.stringify(data)}</script></body></html>`);
  const run = async () => { assert.equal((await refreshProductsPage(sys, cfg, { fetch: false, offline: true })).ok, true); return pageData(join(sys, PAGE)); };
  const d = await run(), of = (k) => d.usageNow.products.find((p) => p.key === k), past = (k) => d.usageOverTime.products.find((p) => p.key === k).places;
  assert.deepEqual([of('shelf').places, of('desk').places, of('site')], [{ tag: 2, button: 1 }, { button: 4 }, site]);
  for (const e of d.productList) assert.deepEqual(of(e.key).places, Object.fromEntries(e.components.map((c) => [c.name, c.places])), 'one count, never two');
  assert.deepEqual([of('shelf').uses, of('shelf').gap.minors, of('shelf').where.button], ['1.4.0', 0, [{ file: 'src/a.tsx', line: 2, n: 1 }]]);
  assert.equal(of('shelf').code.base, 'https://github.com/acme/shelf/blob/main/');
  assert.equal(d.usageOverTime.days.length, 365);
  assert.deepEqual([past('shelf').at(-22), past('shelf').at(-21), past('shelf').at(-5), past('shelf').at(-4), past('shelf').at(-1), past('desk').at(-1), past('site').at(-1)], [null, 1, 1, 3, 3, 4, 1]);
  assert.ok(existsSync(join(sys, '.design-system-engine-out/usage-days/shelf.json')));
  const again = await run();
  assert.deepEqual([again.usageNow, again.usageOverTime], [d.usageNow, d.usageOverTime], 'refreshed again, nothing is said twice');
  write(sys, { 'products.json': '{ "products": [] }' });
  const none = await run();
  assert.deepEqual(none.usageNow.products.map((p) => p.key), ['site'], 'products no longer listed leave');
});

test('a product whose files have no history has the days it was counted, and never a day before', async () => {
  const file = join(tempDir('usage-readings-'), 'usage-readings.json'), said = (n) => ({ shelf: { places: { button: n }, types: null, makes: null } });
  keepReadings(file, '2026-12-01', said(1), { sign: 'a' }); keepReadings(file, '2026-12-05', said(2), { sign: 'a' });
  const kept = keepReadings(file, '2026-12-05', said(3), { sign: 'a' });
  assert.deepEqual(Object.keys(kept), ['2026-12-01', '2026-12-05'], 'a day counted twice is one day, its last count');
  assert.deepEqual(['2026-11-30', '2026-12-03', '2026-12-09'].map((d) => readingOn(kept, 'shelf', d)?.places.button ?? null), [null, 1, 3]);
  assert.deepEqual(Object.keys(keepReadings(file, '2026-12-09', said(3), { sign: 'a', most: 2 })), ['2026-12-05', '2026-12-09']);
  assert.deepEqual(Object.keys(keepReadings(file, '2026-12-10', said(3), { sign: 'b' })), ['2026-12-10'], 'counted by other rules: left out, or it would show a change nobody made');

  // On the page: a folder in no repository, counted on two days.
  const beside = tempDir('usage-folder-'), sys = join(beside, 'ds'); write(sys, { ...SYSTEM, '../shelf/package.json': JSON.stringify({ name: 'shelf', dependencies: { '@acme/ds': '1.4.0' } }), '../shelf/src/a.tsx': WRITES.React[2](2) });
  const cfg = { componentFiles: DEFINED, products: { shelf: { dir: '../shelf' } } }; write(sys, { 'ds-config.json': JSON.stringify(cfg) });
  writeControlCenter(join(sys, PAGE), `<!doctype html><html><head><title>x</title></head><body><script type="application/json" id="cc-data">${JSON.stringify({ title: 'Acme', components: Object.keys(DEFINED).map((name) => ({ name })) })}</script></body></html>`);
  const run = async () => { assert.equal((await refreshProductsPage(sys, cfg, { fetch: false, offline: true })).ok, true); return pageData(join(sys, PAGE)); };
  const one = await run(); const today = daysBefore(0);
  assert.deepEqual([one.usageNow.counted, one.usageOverTime], [today, undefined], 'counted once: the day is said, and there is no chart');
  const at = join(sys, '.design-system-engine-out/usage-readings.json'), was = JSON.parse(readFileSync(at, 'utf8')), day = daysBefore(6);
  was.days[day] = structuredClone(was.days[today]); was.days[day].shelf.places = { button: 1 }; writeFileSync(at, JSON.stringify(was));
  for (const d of [await run(), await run()]) assert.deepEqual([d.usageOverTime.days, d.usageOverTime.products.map((p) => p.places)], [[day, today], [[1, 2]]], 'only the days it was counted');
});

test('in the page: cards, filters and counts for a product read from its files, and Not counted where nothing was', { timeout: budget(300000) }, async (t) => {
  const { findChrome, launchChrome, connectCDP, openPage, waitForTrue, FILE_PAGE_LOADED } = await import('../lib/cdp.mjs');
  const chromePath = findChrome({ playwright: true });
  if (!chromePath || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  // One product whose page is a file of the project, and two by their repositories, only one of them with a past, that types a value a token holds and draws a panel of its own.
  const sys = tempDir('usage-page-'); cpSync(join(ENGINE, 'test/fixtures/demo-ds'), sys, { recursive: true });
  write(sys, { 'package.json': JSON.stringify({ name: '@acme/ds', version: '2.0.0', source: 'src/index.js' }), 'src/index.js': "export { Button } from './components/Button';\nexport { Chip } from './components/Chip';\n",
    'products.json': JSON.stringify({ products: [{ repo: 'acme/shelf', name: 'Shelf' }, { repo: 'acme/desk', name: 'Desk' }] }) });
  const HAND = `.panel {\n  border: 1px solid;\n  background: ${/--text-primary:\s*(#\w+)/.exec(readFileSync(join(sys, 'src/theme.css'), 'utf8'))[1]};\n}`;
  const page = (n) => `import { Button } from '@acme/ds';\nexport const Page = () => <main>${many('<Button>Buy</Button>', n)}</main>;`, pkg = JSON.stringify({ name: 'shelf', dependencies: { '@acme/ds': '1.4.0' } });
  repo(join(sys, '.design-system-engine-out/products/shelf'), [[daysBefore(20), { 'package.json': pkg, 'src/a.jsx': page(12), 'src/a.css': '.shelf { color: var(--text-primary); }' }], [daysBefore(4), { 'src/a.jsx': page(15), 'src/a.css': '.shelf { color: var(--text-primary); background: var(--surface-page); }', 'src/panel.jsx': 'export const Panel = () => <p className="panel">Hi</p>;', 'src/panel.css': HAND }]]);
  const desk = repo(join(sys, '.design-system-engine-out/products/desk'), [[daysBefore(0), { 'package.json': pkg, 'src/a.jsx': page(7) }]]);
  writeFileSync(join(desk, '.git', 'shallow'), git(desk, ['rev-parse', 'HEAD']));   // as a clone cut at its newest commit
  const r = spawnSync(process.execPath, [join(ENGINE, 'audit.mjs'), '--control-center', '--no-a11y-bake', '--offline'], { cwd: sys, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const built = join(sys, PAGE), d = pageData(built);
  assert.deepEqual(d.usageNow.products.map((p) => [p.key, !!p.byFiles, !!p.tokens]), [['gallery', false, true], ['desk', true, true], ['shelf', true, true]]);
  assert.deepEqual(d.usageNow.products.map((p) => p.tokens).slice(1), [{}, { '--text-primary': 1, '--surface-page': 1 }]);
  const shelfDays = d.usageOverTime.products.find((p) => p.key === 'shelf').tokens; assert.deepEqual([shelfDays.at(-22), shelfDays.at(-6), shelfDays.at(-1)], [null, 1, 2]);
  // What each makes without the system: a value typed where a token holds it, and a panel of its own, with their places.
  const [mine] = d.usageNow.products.filter((p) => p.key === 'shelf'), over = d.usageOverTime.products.find((p) => p.key === 'shelf');
  assert.deepEqual([mine.hardcoded.map((h) => [h.file, h.line, h.token]), mine.outside], [[['src/panel.css', 3, '--text-primary']], [{ name: 'panel', places: [{ file: 'src/panel.jsx', line: 1 }] }]]);
  assert.deepEqual([over.hardcoded, over.outside].map((l) => [l.at(-22), l.at(-6), l.at(-1)]), [[null, 0, 1], [null, 0, 1]]);
  assert.deepEqual(d.usageNow.products.find((p) => p.key === 'desk').hardcoded, [], 'looked for, and none');
  // The same page for a system with no product of the first kind, and no token in its code to look for.
  const { withData, readPage } = await import('../lib/control-center-files.mjs');
  const MADE = ['hardcoded', 'outside', 'own', 'options', 'hardcodedList', 'hardcodedTimes', 'outsideList', 'outsideTimes', 'ownNames'], alone = structuredClone(d); alone.usageNow.products = alone.usageNow.products.filter((p) => p.byFiles); alone.usageNow.tokens = []; alone.usageOverTime.products = alone.usageOverTime.products.filter((p) => p.byFiles);
  for (const p of alone.usageNow.products) for (const f of ['tokens', 'tokenWhere', 'tokensChanged', ...MADE]) delete p[f];
  for (const p of alone.usageOverTime.products) for (const f of ['tokens', 'usedTokens', 'tokenTimes', 'changedTokens', ...MADE]) delete p[f];
  for (const c of alone.components) c.usage = (c.usage ?? []).filter((u) => u.key !== 'gallery');
  const only = join(dirname(built), 'only', 'index.html'); mkdirSync(dirname(only)); writeControlCenter(only, withData(readPage(built), alone));
  const c = await launchChrome(chromePath);
  try {
    const { send, on, close } = await connectCDP(c.wsUrl);
    const errors = []; on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text));
    const look = async (file, query = '') => {
      const { sessionId } = await openPage(send, `${pathToFileURL(file).href}#usage${query}`);
      await waitForTrue(send, sessionId, FILE_PAGE_LOADED);
      assert.equal(await waitForTrue(send, sessionId, "!!document.querySelector('#usage .cc-usage-body table')", { attempts: 200 }), true);
      const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value;
      return { run, ...await run(`(() => { const s = document.querySelector('#usage'), said = (e) => e ? e.textContent.replace(/\\s+/g, ' ').trim() : '';
        return { cards: Object.fromEntries([...s.querySelectorAll('.cc-usage-card')].map((x) => [said(x.querySelector('.cc-health-label')), said(x.querySelector('.cc-health-count')) + ' | ' + said(x.querySelector('.cc-usage-change'))])),
          filters: [...s.querySelectorAll('.cc-chip--menu .cc-chip-label')].map(said), kinds: s.querySelectorAll('.cc-usage-kinds').length, strips: [...s.querySelectorAll('.cc-usage-strip .cc-health-label')].map(said), words: [...s.querySelectorAll('.cc-usage-face')].map(said),
          rows: Object.fromEntries([...s.querySelectorAll('.cc-usage-most tbody tr')].map((tr) => [tr.cells[0].textContent.trim(), [...tr.cells].slice(1).map(said)])) }; })()`) };
    };
    const it = await look(only);
    assert.deepEqual(Object.keys(it.cards), ['Components', 'Tokens', 'Products'], 'no card of things nobody looked for');
    assert.match(it.cards.Components, /^1used/);
    assert.match(it.cards.Tokens, /Not counted/);
    assert.match(it.cards.Products, /^2using it \| 22 uses, \+3 since /, 'the product with today alone began nothing: only what changed is a change');
    assert.deepEqual([it.filters, it.kinds, it.strips], [['Date', 'Product', 'Components'], 0, ['Components', 'Products']], 'the same filters and chart, without the tokens nobody read');
    assert.match(it.rows.button.join(' '), /Shelf.*Desk.*22/);
    assert.match(it.rows.chip.join(' '), /Never/, 'counted in every product, and used in none');
    // A row says each product's own number and the file it is in.
    await it.run(`document.querySelector('#usage tr[data-use="button"]').click()`);
    const panel = await it.run(`document.querySelector('#cc-usage-panel').innerText.replace(/\\s+/g, ' ')`);
    assert.match(panel, /Where in Shelf File Times Code a\.jsx 15/i);
    assert.doesNotMatch(panel, /undefined|NaN/);
    // A copy of a component is used, how often nobody counted: never Never.
    const copied = structuredClone(alone); copied.usageNow.products[0].uncounted = ['chip'];
    writeControlCenter(only, withData(readPage(built), copied));
    const copy = await look(only);
    assert.match(copy.rows.chip.join(' '), /Desk.*Not counted/);
    await copy.run(`document.querySelector('#usage tr[data-use="chip"]').click()`);
    const said = await copy.run(`document.querySelector('#cc-usage-panel').innerText.replace(/\\s+/g, ' ')`);
    assert.match(said, /Desk A copy of it, not counted/);
    assert.doesNotMatch(said, /Used by nobody/);
    // Both kinds together, and one of each chosen.
    const all = await look(built);
    assert.deepEqual([Object.keys(all.cards), all.kinds], [['Components', 'Tokens', 'Products', 'Outside'], 1]);
    assert.doesNotMatch(all.cards.Tokens, /ot counted/, 'a product read from its files has its tokens counted too');
    assert.doesNotMatch(all.cards.Outside, /product/, 'what they make without the system is counted in all of them');
    assert.match(all.rows.button.join(' '), /Shelf/);
    const shelf = await look(built, '?product=shelf');
    assert.match(shelf.cards.Tokens, /^\d+used/);
    assert.match(shelf.cards['Component uses'], /^15times \| \+3 since /);
    const tokens = await look(built, '?product=shelf&show=tokens');
    const typed = Object.keys(tokens.rows).find((n) => /text-primary/.test(n)); assert.ok(typed, 'the tokens it types are listed');
    await tokens.run(`[...document.querySelectorAll('#usage .cc-usage-most tbody tr')].find((x) => /text-primary/.test(x.textContent)).click()`);
    assert.match(await tokens.run(`document.querySelector('#cc-usage-panel').innerText.replace(/\\s+/g, ' ')`), /Where in Shelf File Times Code a\.css 1/i, 'each place is in its own file');
    // Its hardcoded value beside the token it stands for, its own panel, and the day both began.
    const hand = await look(built, '?product=shelf&show=tokens&status=hard');
    assert.match(hand.cards.Outside, /^1hardcoded \| \+1 since /);
    const panelOf = async (page, row) => { await page.run(`[...document.querySelectorAll('#usage .cc-usage-most tbody tr')].find((x) => ${row}.test(x.textContent)).click()`); return page.run(`document.querySelector('#cc-usage-panel').innerText.replace(/\\s+/g, ' ')`); };
    assert.match(await panelOf(hand, '/text-primary/'), /Typed by hand instead Product Value Code Shelf #1b2433 panel\.css, line 3/i);
    const drawn = await look(built, '?product=shelf&show=components&status=outside');
    assert.match(drawn.cards.Outside, /^1custom \| \+1 since /);
    assert.match(await panelOf(drawn, '/panel/'), /Where in Shelf File Code panel\.jsx panel\.jsx, line 1/i);
    // A measure nobody could count is said so, and never 0.
    const some = structuredClone(d); for (const l of [some.usageNow.products, some.usageOverTime.products]) for (const p of l) if (p.byFiles) for (const f of ['hardcoded', 'hardcodedList', 'hardcodedTimes', 'own', 'ownNames']) delete p[f];
    writeControlCenter(only, withData(readPage(built), some));
    assert.match((await look(only)).cards.Outside, /2 products not counted/);
    const unread = await look(only, '?product=shelf');
    assert.match(unread.cards.Outside, /^1found .*Hardcoded and rebuilt not counted/);
    assert.match((await look(only, '?product=shelf&show=components&status=own')).cards.Outside, /Not counted/);
    writeControlCenter(only, withData(readPage(built), copied));
    const site = await look(built, '?product=gallery');
    assert.doesNotMatch(JSON.stringify(site.cards), /ot counted/, 'the product read from its page has every number');
    const cut = await look(only, '?product=desk');
    assert.match(cut.cards['Component uses'], /^7times \| $/, 'today alone: no change is said');
    assert.deepEqual(errors, []);
    close();
  } finally { c.kill(); }
});
