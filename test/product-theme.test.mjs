// Whether a product's own theme is behind the system's (product-theme.mjs), and what the Products data carries of it.
// Fixtures built here, invented names only (Acme).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { themeOf, systemThemeNames } from '../lib/product-theme.mjs';
import { detectCopies } from '../lib/product-copy.mjs';
import { productList } from '../lib/product-list.mjs';
import { tempDir } from './helpers.mjs';

const put = (dir, rel, text = '') => { mkdirSync(join(dir, rel, '..'), { recursive: true }); writeFileSync(join(dir, rel), text); };
const root = (names) => `:root {\n${names.map((n, i) => `  ${n}: ${i};`).join('\n')}\n}\n`;
const NAMES = ['button', 'card', 'badge', 'toggle', 'tabs'];
const FOLDER = 'src/components/library';
const comp = (n) => `export function ${n[0].toUpperCase() + n.slice(1)}() { return <button className="acme-${n}" style={{ color: 'var(--acme-color-text)' }}>${n}</button>; }\n`;

// A system with a theme of its own and components, and a product that carries a copy of them.
function fixture({ systemTheme, productCss = {}, copy = true, code = {} }) {
  const sys = tempDir('theme-sys-');
  put(sys, 'package.json', JSON.stringify({ name: '@acme/system', version: '1.0.0' }));
  put(sys, 'ds-config.json', JSON.stringify({ paths: { themeCSS: 'src/theme.css' } }));
  put(sys, 'src/theme.css', root(systemTheme));
  for (const n of NAMES) put(sys, `${FOLDER}/${n}/${n[0].toUpperCase() + n.slice(1)}.jsx`, comp(n));
  const dir = tempDir('theme-prod-');
  put(dir, 'package.json', JSON.stringify({ name: 'acme-app' }));
  if (copy) for (const n of NAMES) put(dir, `app/ds/${n}/${n[0].toUpperCase() + n.slice(1)}.jsx`, comp(n));
  for (const [rel, text] of Object.entries(productCss)) put(dir, rel, text);
  for (const [rel, text] of Object.entries(code)) put(dir, rel, text);
  const cfg = { paths: { themeCSS: 'src/theme.css' }, pluginDirs: { 'acme-app': dir } };
  const product = { name: 'acme-app', dir, uses: null };
  const copies = detectCopies(sys, cfg, [product]);
  return { sys, dir, cfg, copies, product };
}

const SYSTEM = ['--acme-color-text', '--acme-color-bg', '--acme-space-s', '--acme-space-m', '--acme-radius-BottomLeft', '--acme-shadow-1'];

test('a theme behind the system\'s: what the system has and the product lacks, what only the product has, what differs by case', () => {
  const f = fixture({
    systemTheme: SYSTEM,
    productCss: { 'src/styles/theme-flat.css': root(['--acme-color-text', '--acme-space-s', '--acme-radius-bottomLeft', '--acme-legacy-1']) },
    code: { 'app/Home.vue': '<style>.x { margin: var(--acme-space-xl); color: var(--acme-color-text); padding: var(--acme-legacy-1) }</style>' },
  });
  assert.ok(f.copies['acme-app'], 'a copy is found');
  const t = themeOf(f.sys, f.cfg, f.dir, f.copies['acme-app']);
  assert.deepEqual(t.files, ['src/styles/theme-flat.css']);
  assert.deepEqual([t.declared, t.system], [4, 6]);
  assert.deepEqual(t.behind.names, ['--acme-color-bg', '--acme-shadow-1', '--acme-space-m'], 'in the system, not in the product');
  assert.deepEqual(t.ahead.names, ['--acme-legacy-1'], 'in the product, not in the system');
  assert.deepEqual(t.renamed, { count: 1, pairs: [{ system: '--acme-radius-BottomLeft', product: '--acme-radius-bottomLeft' }] }, 'only the letter case differs: one pair, taken out of both lists');
  assert.deepEqual(t.undeclared.names, ['--acme-space-xl'], 'used with var() and declared by neither side');
});

test('every stylesheet of the product that declares custom properties is read, a SCSS one too, and comments declare nothing', () => {
  const f = fixture({
    systemTheme: SYSTEM,
    productCss: {
      'src/styles/a.css': root(['--acme-color-text']),
      'src/styles/b.scss': `$x: 1;\n:root { --acme-color-bg: red; }\n/* --acme-ghost: 1; */\n// --acme-ghost-2: 2;\n`,
      'src/plain.css': '.x { color: red; }',
    },
  });
  const t = themeOf(f.sys, f.cfg, f.dir, f.copies['acme-app']);
  assert.deepEqual(t.files, ['src/styles/a.css', 'src/styles/b.scss'], 'the file that declares nothing is not a theme file');
  assert.deepEqual(t.ahead.names, [], 'a commented declaration is not one');
  assert.equal(t.behind.count, 4);
});

test('a separator alone is a rename, and a theme the same as the system\'s is said as such', () => {
  const f = fixture({ systemTheme: ['--acme-space-s'], productCss: { 'src/t.css': root(['--acme_space_s']) } });
  const t = themeOf(f.sys, f.cfg, f.dir, f.copies['acme-app']);
  assert.deepEqual([t.renamed.count, t.behind.count, t.ahead.count], [1, 0, 0]);
  const same = fixture({ systemTheme: SYSTEM, productCss: { 'src/t.css': root(SYSTEM) } });
  const s = themeOf(same.sys, same.cfg, same.dir, same.copies['acme-app']);
  assert.deepEqual([s.behind.count, s.ahead.count, s.renamed.count, s.undeclared.count], [0, 0, 0, 0]);
});

test('the first names only are kept, with the count of all', () => {
  const many = Array.from({ length: 40 }, (_, i) => `--acme-n-${String(i).padStart(2, '0')}`);
  const f = fixture({ systemTheme: many, productCss: { 'src/t.css': root(['--acme-other']) } });
  const t = themeOf(f.sys, f.cfg, f.dir, f.copies['acme-app']);
  assert.equal(t.behind.count, 40);
  assert.equal(t.behind.names.length, 6);
});

test('nothing is said without a copy, without a theme file of the product\'s own, or when the system declares none', () => {
  const noCopy = fixture({ systemTheme: SYSTEM, copy: false, productCss: { 'src/t.css': root(['--acme-x']) } });
  assert.equal(noCopy.copies['acme-app'], undefined);
  assert.equal(themeOf(noCopy.sys, noCopy.cfg, noCopy.dir, noCopy.copies['acme-app']), null, 'no copy');
  const noTheme = fixture({ systemTheme: SYSTEM, productCss: { 'src/plain.css': '.x { color: red; }' } });
  assert.equal(themeOf(noTheme.sys, noTheme.cfg, noTheme.dir, noTheme.copies['acme-app']), null, 'no theme file');
  const noSystem = fixture({ systemTheme: [], productCss: { 'src/t.css': root(['--acme-x']) } });
  assert.equal(systemThemeNames(noSystem.sys, noSystem.cfg).size, 0);
  assert.equal(themeOf(noSystem.sys, noSystem.cfg, noSystem.dir, noSystem.copies['acme-app']), null, 'the system declares none');
});

test('the files the copy of the system\'s components came with are not the product\'s theme', () => {
  const f = fixture({ systemTheme: SYSTEM, productCss: { 'src/t.css': root(['--acme-color-text']), 'app/ds/button/button.css': '.b { --acme-button-pad: 4px; }' } });
  const copy = { ...f.copies['acme-app'], _paths: [...f.copies['acme-app']._paths, 'app/ds/button/button.css'] };
  const t = themeOf(f.sys, f.cfg, f.dir, copy);
  assert.deepEqual(t.files, ['src/t.css']);
  assert.deepEqual(t.ahead.names, [], 'a custom property only the copied component file declares is not the product\'s own');
  assert.deepEqual(themeOf(f.sys, f.cfg, f.dir, f.copies['acme-app']).ahead.names, ['--acme-button-pad'], 'and is, when the file is not one of the copy');
});

test('a release read from an earlier copy of the system\'s tags never says the product is current', () => {
  const f = fixture({ systemTheme: SYSTEM, productCss: { 'src/t.css': root(['--acme-color-text']) } });
  const copy = { ...f.copies['acme-app'], release: { from: 'tags', tag: 'v2.12.00', differ: 3, behind: false, newest: 'v2.12.00', remote: true, stale: true } };
  const [e] = productList(f.sys, f.cfg, { copies: { 'acme-app': copy } });
  assert.equal(e.latestStale, true);
  assert.equal(e.behind, null, 'not known whether it is behind: a newer release may be out');
  const [g] = productList(f.sys, f.cfg, { copies: { 'acme-app': { ...copy, release: { ...copy.release, stale: undefined } } } });
  assert.equal(g.behind, false);
  assert.equal('latestStale' in g, false);
});

test('the Products data carries it, so a Products-only refresh fills it, and a product with none carries none', () => {
  const f = fixture({ systemTheme: SYSTEM, productCss: { 'src/t.css': root(['--acme-color-text']) } });
  const [e] = productList(f.sys, f.cfg, { copies: f.copies });
  assert.equal(e.theme.behind.count, 5);
  assert.equal(JSON.stringify(e).includes('_paths'), false, 'nothing private rides along');
  const none = fixture({ systemTheme: SYSTEM, copy: false, productCss: { 'src/t.css': root(['--acme-color-text']) } });
  const [g] = productList(none.sys, none.cfg, { copies: none.copies });
  assert.equal('theme' in g, false);
});
