// The control center's Products page: each product's entry (product-list.mjs), and the page it opens with.
// Invented products only (Acme).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { aboutOf, builtPage, productList, versionOf } from '../lib/product-list.mjs';
import { windowSize } from '../lib/product-shots.mjs';
import { tempDir } from './helpers.mjs';

const put = (dir, rel, text = '') => { mkdirSync(join(dir, rel, '..'), { recursive: true }); writeFileSync(join(dir, rel), text); };

test('a version as people say it: the last x.y.z a package names', () => {
  assert.equal(versionOf('github:acme/ds#v2.0.3'), '2.0.3');
  assert.equal(versionOf('^1.4.0'), '1.4.0');
  assert.equal(versionOf('latest'), null);
  assert.equal(versionOf(null), null);
});

test('a product\'s page: its web build first, then its plugin interface, then a framework\'s build, never its source', () => {
  const d = tempDir('prod-page-');
  assert.equal(builtPage(d), null, 'nothing built: no page');
  assert.equal(builtPage(null), null);
  put(d, 'panel.html', '<p>panel</p>');
  put(d, 'manifest.json', JSON.stringify({ ui: 'panel.html' }));
  assert.equal(builtPage(d), join(d, 'panel.html'), 'the interface its manifest names');
  put(d, 'manifest.json', JSON.stringify({ ui: { main: 'ui.html' } }));
  put(d, 'ui.html', '<p>built</p>');
  assert.equal(builtPage(d), join(d, 'ui.html'), 'a manifest that names its interfaces by key');
  put(d, 'web/index.html', '<p>web</p>');
  assert.equal(builtPage(d), join(d, 'web', 'index.html'), 'a web build of its own comes before its plugin interface');

  const a = tempDir('prod-page-ng-');
  put(a, 'dist/shop/browser/index.html', '<p>ng</p>');
  assert.equal(builtPage(a), join(a, 'dist', 'shop', 'browser', 'index.html'), 'an Angular build');
  const v = tempDir('prod-page-vite-');
  put(v, 'dist/index.html', '<p>vite</p>');
  assert.equal(builtPage(v), join(v, 'dist', 'index.html'));
});

test('the window a plugin asks for, read from its code', () => {
  assert.deepEqual(windowSize('figma.showUI(__html__,{width:1e3,height:540,title:"Acme"})'), { w: 1000, h: 540 });
  assert.deepEqual(windowSize('figma.showUI(__html__, { width: 720, height: 860 })'), { w: 720, h: 860 });
  assert.equal(windowSize('figma.showUI(__html__)'), null);
});

test('a product listed by the system: its name, folder, release against the newest, components it uses and its page', () => {
  const root = tempDir('prod-list-');
  put(root, 'package.json', JSON.stringify({ name: '@acme/ds', version: '2.1.0' }));
  const lab = join(root, 'products', 'acme-lab');
  put(lab, 'package.json', JSON.stringify({ name: 'acme-lab', dependencies: { '@acme/ds': 'github:acme/ds#v2.0.3' } }));
  const cfg = { pluginDirs: { 'acme-lab': 'products/acme-lab' } };
  const components = [
    { name: 'Button', usage: [{ key: 'acme-lab', places: 4 }] },
    { name: 'Card', usage: [{ key: 'acme-lab', places: 9 }] },
    { name: 'Chip', usage: [{ key: 'acme-lab', figmaOnly: true }] },
    { name: 'Tag', usage: [{ key: 'other' }] },
  ];
  const [x, ...rest] = productList(root, cfg, { components, latest: '2.1.0', pictured: ['acme-lab'], pages: { 'acme-lab': '<!doctype html>' } });
  assert.equal(rest.length, 0);
  assert.equal(x.key, 'acme-lab');
  assert.equal(x.name, 'Acme Lab', 'a name made from its package, as people say it');
  assert.equal(x.folder, 'products/acme-lab');
  assert.deepEqual([x.uses, x.latest, x.behind], ['2.0.3', '2.1.0', true]);
  assert.deepEqual(x.components.map((c) => c.name), ['Card', 'Button', 'Chip'], 'most used first, the ones only in Figma last');
  assert.equal(x.picture, true);
  assert.equal(x.page, '<!doctype html>');

  const [y] = productList(root, cfg, { plugs: [{ key: 'lab', match: 'acme-lab', name: 'The Lab', href: 'https://example.com/lab' }], latest: '2.0.3' });
  assert.deepEqual([y.key, y.name, y.href, y.behind], ['lab', 'The Lab', 'https://example.com/lab', false], 'the control center\'s own label, and up to date');
  assert.equal('page' in y, false, 'no page given: none said');
});

test('a product says what it is in its README\'s words, its comments left out, else in its package.json\'s', () => {
  const dir = tempDir('about-');
  put(dir, 'README.md', '<!-- a note --><!-- another -->\n# Acme Lab\n\n**Checks every card at once.**\n\nAcme Lab reads [the cards](https://example.com) and\nsays which *break*.\n\n## Use\nmore\n<!-- left open');
  assert.deepEqual(aboutOf(dir), { line: 'Checks every card at once.', text: 'Acme Lab reads the cards and says which break.' });
  const open = tempDir('about-open-');
  put(open, 'README.md', 'Acme reads cards.\n<!-- never closed\nhidden words');
  assert.deepEqual(aboutOf(open), { text: 'Acme reads cards.' }, 'a comment left open hides what follows it');
  const bare = tempDir('about-bare-');
  put(bare, 'package.json', JSON.stringify({ description: 'Acme\'s `card` checker' }));
  assert.deepEqual(aboutOf(bare), { text: 'Acme\'s card checker' });
  assert.equal(aboutOf(tempDir('about-none-')), null);
});
