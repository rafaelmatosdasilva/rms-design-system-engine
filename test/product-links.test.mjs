// Where else a product lives (product-links.mjs) and which of the system's themes it uses (product-brand.mjs): read from
// its own files, only what they prove, and what the team wrote in products.json over it. Invented products only (Acme).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { foundLinks, productLinks, writtenLinks } from '../lib/product-links.mjs';
import { productThemes } from '../lib/product-brand.mjs';
import { productList } from '../lib/product-list.mjs';
import { tempDir } from './helpers.mjs';

const put = (dir, rel, x) => { mkdirSync(join(dir, rel, '..'), { recursive: true }); writeFileSync(join(dir, rel), typeof x === 'string' ? x : JSON.stringify(x)); };
const COMMUNITY = 'https://www.figma.com/community/plugin/123/acme-lab';

test('a link is taken only when the product\'s own files prove it is its page', () => {
  const d = tempDir('links-');
  assert.deepEqual(foundLinks(d), []);
  put(d, 'manifest.json', { id: '123', ui: 'ui.html' });
  assert.deepEqual(foundLinks(d), [], 'an id alone is no proof: a plugin nobody published has one');
  put(d, 'README.md', `Like [another](https://www.figma.com/community/plugin/999/other). Get [it](${COMMUNITY}).\nhttps://www.npmjs.com/package/left-thing and https://www.npmjs.com/package/@acme/lab.`);
  put(d, 'package.json', { name: '@acme/lab', homepage: 'https://github.com/acme/acme-lab#readme', repository: { url: 'git+https://github.com/acme/acme-lab.git' } });
  assert.deepEqual(foundLinks(d).map((x) => [x.name, x.url]), [['Figma Community', COMMUNITY], ['npm', 'https://www.npmjs.com/package/@acme/lab']], 'never somebody else\'s, nor its repository again');
  put(d, 'package.json', { name: 'other', homepage: 'https://lab.example.com' });
  assert.deepEqual(foundLinks(d).map((x) => x.name), ['Figma Community', 'Website']);
  const ext = tempDir('links-ext-'), store = 'https://chromewebstore.google.com/detail/acme/abc';
  put(ext, 'README.md', `${store} ${store}?hl=en`); put(ext, 'manifest.json', { manifest_version: 3 });
  assert.deepEqual(foundLinks(ext).map((x) => [x.name, x.url]), [['Chrome Web Store', store]]);
});

test('what the team writes wins, adds and takes out, and the repository comes first', () => {
  const d = tempDir('links-said-');
  put(d, 'manifest.json', { id: '123' }); put(d, 'README.md', COMMUNITY);
  const repo = 'https://github.com/acme/acme-lab';
  assert.deepEqual(productLinks(d, {}, repo).map((x) => x.name), ['GitHub', 'Figma Community']);
  const said = writtenLinks({ links: { Documentation: 'https://docs.example.com/lab', 'figma community': false, Bad: 'javascript:alert(1)' } });
  assert.deepEqual(productLinks(d, said, repo).map((x) => x.name), ['GitHub', 'Documentation'], 'one taken out, one added, one that is no link left out');
  assert.deepEqual(writtenLinks({ community: COMMUNITY }), { 'Figma Community': COMMUNITY });
  assert.deepEqual(productLinks(d, writtenLinks({ community: COMMUNITY }), repo).length, 2, 'never twice');
});

test('a product checked out beside the system is matched to its entry by its repository\'s name', () => {
  const top = tempDir('links-list-'), sys = join(top, 'system');
  put(sys, 'package.json', { name: '@acme/ds', version: '1.0.0' }); put(top, 'acme-lab/package.json', { name: 'x' });
  put(sys, 'products.json', { products: [{ repo: 'acme/acme-lab', name: 'The Lab', url: 'https://lab.example.com/', links: { Docs: 'https://docs.example.com/' } }] });
  const [x] = productList(sys, { pluginDirs: { lab: '../acme-lab' } });
  assert.deepEqual([x.name, x.url, x.links.map((l) => l.name)], ['The Lab', 'https://lab.example.com/', ['GitHub', 'Docs']]);
});

test('the theme a product uses: written, named in its code, or told by the values it carries, and never guessed', () => {
  const root = tempDir('brand-'), cfg = { paths: { themeCSS: 'theme.css' } };
  put(root, 'theme.css', ':root { --a: #111; --b: #222; --c: #333; --d: var(--a); --same: 1px; }\n[data-theme="dark"] { --a: #eee; }');
  const brands = [{ key: 'retro', name: 'Retro' }, { key: 'calm', name: 'Calm' }];
  const css = '[data-brand="retro"][data-color="dark"] .x { --a: #abc; }\n[data-brand="retro"] .x { --a: #f00; --b: #f11; --c: #f22; }\n[data-brand="calm"] .x { --a: #00f; --b: #01f; --c: #02f; }';
  const is = (files, said) => { const d = tempDir('brand-p-'); for (const [f, t] of Object.entries(files)) put(d, f, t); return productThemes(root, cfg, d, { brands, css, said }); };
  assert.deepEqual(is({ 'ui.html': '<style>:root { --a: #F00; --b: #f11; --c: #f22; --d: var(--a); }</style>' }), { names: ['Retro'], keys: ['retro'], from: 'values' });
  assert.deepEqual(is({ 'src/theme.css': ':root { --a: #111; --b: #222; --c: #333; }' }), { names: ['Standard'], keys: [''], from: 'values' });
  assert.deepEqual(is({ 'src/App.vue': '<template><main data-theme="calm"/></template>' }), { names: ['Calm'], keys: ['calm'], from: 'code' });
  assert.deepEqual(is({ 'src/main.js': "import '@acme/ds/themes/retro.css';\ndocument.body.dataset.brand = 'calm';" }), { names: ['Retro', 'Calm'], keys: ['retro', 'calm'], from: 'code' });
  assert.equal(is({ 'src/all.css': '[data-theme="retro"] { --a: #f00; }' }), null, 'a stylesheet that carries a theme does not use it');
  assert.equal(is({ 'src/App.vue': '<template><p/></template>' }), null, 'nothing found is not known, never the standard one');
  assert.deepEqual(is({ 'src/App.vue': '<main data-theme="calm"/>' }, 'retro'), { names: ['Retro'], keys: ['retro'], from: 'products.json' });
  assert.equal(productThemes(root, cfg, root, { brands: [] }), null, 'a system with one theme has none to name');
});
