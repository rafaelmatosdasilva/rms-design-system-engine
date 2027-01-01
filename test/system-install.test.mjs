// A product that names no version of the system: a folder, a package of the same repository or whatever is newest is
// said as what it is, never as a version (system-install.mjs, releases.mjs and every place that says a product's version).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { installOf, installSays, installShort } from '../lib/system-install.mjs';
import { impactLines, lateTodos, productImpact, productsOf, specVersion } from '../lib/releases.mjs';
import { productHealth } from '../lib/product-health.mjs';
import { productList } from '../lib/product-list.mjs';
import { addedDependencies, dependencyLines } from '../lib/added-dependencies.mjs';
import { handoffDiff } from '../lib/handoff-versions.mjs';
import { tempDir } from './helpers.mjs';

const put = (d, files) => { for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), typeof t === 'string' ? t : JSON.stringify(t)); } return d; };
const app = (spec) => ({ dependencies: { '@acme/kit': spec } });

test('each way of naming no version is told from a version, and from the others', () => {
  const d = put(tempDir('install-'), { 'work/shop/.git/HEAD': '', 'work/shop/package.json': '{}', 'work/shop/web/package.json': '{}' }), dir = join(d, 'work', 'shop');
  const kind = (spec, at = dir) => installOf(spec, { dir: at })?.kind ?? null;
  for (const s of ['file:../ds', 'link:../ds', 'portal:../ds', '../ds', '/opt/ds', '~/ds', 'C:\\ds', 'file:///opt/ds', 'file:../ds-1.4.0.tgz']) assert.equal(kind(s), 'path', s);
  for (const s of ['workspace:*', 'workspace:^1.2.0', 'file:./packages/ds', 'link:packages/ds']) assert.equal(kind(s), 'workspace', s);
  assert.equal(kind('file:../ds', join(dir, 'web')), 'workspace', 'a path that stays inside the repository goes wherever the repository goes');
  for (const s of ['latest', 'next', 'beta', 'canary-2', '*', 'x', '', 'npm:@acme/kit@latest']) assert.equal(kind(s), 'moving', s);
  assert.equal(kind('catalog:'), 'shared');
  for (const s of ['1.4.0', '^1.4.0', '~1.4.0', '>=1.0.0 <2', 'v1.4.0', '1.x', 'x.1', 'github:acme/kit#v1.4.0', 'acme/kit#v1.4.0', 'git+https://example.com/kit.git#main', 'npm:@acme/kit@^1.4.0']) assert.equal(kind(s), null, s);
  assert.equal(specVersion('file:../ds'), null); assert.equal(specVersion('latest'), null); assert.equal(specVersion('npm:@acme/kit@^1.4.0'), '1.4.0'); assert.equal(specVersion('^1.4.0'), '1.4.0');
});

test('a product is read by what it installs, its lockfile believed only where it holds the product to a version', () => {
  const sys = put(tempDir('install-sys-'), {
    'package.json': { name: '@acme/kit', version: '1.4.0' }, '.git/HEAD': '',
    'apps/same/package.json': app('workspace:*'),
    'out/folder/package.json': app('file:../../../ds'), 'out/folder/yarn.lock': '"@acme/kit@file:../../../ds":\n  version "1.2.0"\n',
    'out/tag/package.json': app('latest'),
    'out/held/package.json': app('latest'), 'out/held/package-lock.json': { packages: { 'node_modules/@acme/kit': { version: '1.3.0' } } },
    'out/many/a/package.json': app('^1.2.0'), 'out/many/b/package.json': app('file:../../../../ds'),
    'out/none/package.json': { dependencies: {} },
  });
  const names = { same: 'apps/same', folder: 'out/folder', tag: 'out/tag', held: 'out/held', many: 'out/many', none: 'out/none' };
  const read = Object.fromEntries(productsOf(sys, { pluginDirs: names, products: { typed: { uses: 'next' }, fixed: { uses: '1.0.0' } } }).map((p) => [p.name, [p.uses, p.installs?.kind ?? null]]));
  assert.deepEqual(read, { same: [null, 'workspace'], folder: [null, 'path'], tag: [null, 'moving'], held: ['1.3.0', null], many: [null, 'path'], none: [null, null], typed: [null, 'moving'], fixed: ['1.0.0', null] });

  const releases = [{ version: '1.4.0', moveBy: '2026-01-01', changes: [{ kind: 'component', name: 'tile', says: 'tile: removed' }] }];
  const all = productsOf(sys, { pluginDirs: names }), impacts = all.map((p) => productImpact(p, releases, { today: '2026-10-01' }));
  const said = Object.fromEntries(impactLines(impacts).map((l) => [l.split(':')[0], l]));
  assert.match(said.folder, /a copy on one computer \(`file:\.\.\/\.\.\/\.\.\/ds`\), so it installs nowhere else and is not ready to ship/);
  assert.match(said.same, /a package of the same repository/); assert.match(said.tag, /whatever is newest on the day it installs/);
  for (const n of ['folder', 'same', 'tag']) assert.doesNotMatch(said[n], /behind \(|: on /, `${n} is behind no release`);
  assert.deepEqual(lateTodos(impacts, all).map((t) => t.product), ['held'], 'only one with a version can be late');
});

test('the Products page and a product\'s health say what it installs, and only a folder on one computer is a fault', () => {
  const sys = put(tempDir('install-page-'), { 'package.json': { name: '@acme/kit', version: '1.4.0' }, '.git/HEAD': '', 'a/package.json': app('file:../../ds-1.2.0'), 'b/package.json': app('workspace:^'), 'c/package.json': app('next'), 'd/package.json': app('^1.2.0') });
  const cfg = { pluginDirs: { a: 'a', b: 'b', c: 'c', d: 'd' } };
  assert.deepEqual(productList(sys, cfg, { latest: '1.4.0' }).map((e) => [e.key, e.uses, e.behind, e.installs?.short ?? null, !!e.installs?.live]), [
    ['a', null, null, 'A copy on one computer', false], ['b', null, false, 'Same repository', true], ['c', null, null, 'Whatever is next', false], ['d', '1.2.0', true, null, false]]);
  const rated = Object.fromEntries(productsOf(sys, cfg).map((product) => { const r = productHealth({ product, latest: '1.4.0' }).find((q) => q.id === 'release'); return [product.name, [r.rating, r.evidence[0]]]; }));
  assert.equal(rated.a[0], 'poor'); assert.match(rated.a[1], /not ready to ship/); assert.equal(rated.b[0], 'good'); assert.equal(rated.c[0], 'mixed');
});

test('a handoff says what an added dependency is when it is no version', () => {
  const d = put(tempDir('install-hand-'), { 'package.json': { dependencies: { left: '^1.0.0' } } }), git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: d, encoding: 'utf8' }).trim();
  git('init', '-q'); git('add', '.'); git('commit', '-qm', 'start');
  const from = git('rev-parse', 'HEAD');
  put(d, { 'package.json': { dependencies: { left: '^1.1.0', '@acme/kit': 'file:../kit', own: 'workspace:*', soon: 'latest' } } });
  const list = addedDependencies(d, { from }), lines = dependencyLines(list).join('\n');
  assert.match(lines, /@acme\/kit installed from a copy on one computer .*not ready to ship/); assert.match(lines, /own installed as a package of the same repository/); assert.match(lines, /soon installed as `latest`, whatever is newest/);
  assert.match(lines, /left \^1\.1\.0 \(was \^1\.0\.0\)/);
  assert.match(handoffDiff({ dependencies: [] }, { dependencies: list }).dependencies.added[0], /^@acme\/kit installed from a copy/);
});

test('every kind has its words, and they read after "the system is installed"', () => {
  for (const kind of ['path', 'workspace', 'moving', 'shared']) { assert.ok(installShort({ kind, spec: 's' })); assert.match(installSays({ kind, spec: 's' }), /^(?:from|as|at) /); }
});
