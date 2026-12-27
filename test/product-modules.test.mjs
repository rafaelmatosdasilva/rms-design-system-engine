// What a product's component asks for by @/ is its own product's, never the design system's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { codeComponents, componentSourceFiles } from '../lib/component-source.mjs';
import { createPairing } from '../lib/component-pairing.mjs';
import { productFile } from '../lib/product-modules.mjs';
import { tempDir } from './helpers.mjs';

test("a product's @/ is looked for in that product, whether or not the design system's alias has run", () => {
  const root = realpathSync(tempDir('dse-product-')), shop = join(root, '.design-system-engine-out', 'products', 'shop');
  const put = (f) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, ''); return f; };
  const store = put(join(shop, 'src', 'store', 'menu.js')), tile = put(join(shop, 'src', 'parts', 'Tile.vue')), index = put(join(shop, 'src', 'rows', 'index.ts'));
  const own = put(join(root, 'src', 'parts', 'Tile.vue'));
  const ask = (source, from = join(shop, 'src', 'pages', 'Home.vue')) => productFile(root, undefined, source, from);
  assert.equal(ask('@/store/menu'), store);
  assert.equal(ask('~/parts/Tile'), tile);
  assert.equal(ask('@/rows'), index, 'a folder by its index');
  assert.equal(ask(join(root, 'src', 'parts', 'Tile.vue')), tile, 'as the alias made it');
  assert.equal(ask('../../../../../src/store/menu.js'), store, 'or a path worked out from it');
  assert.equal(ask('@/store/menu?raw'), store);
  assert.equal(ask('@/gone'), null); assert.equal(ask('vue'), null); assert.equal(ask('./Row.vue'), null);
  assert.equal(ask('@/parts/Tile', own), null, "the design system's own file keeps its own @/");
});

test("what a product makes for itself is none of the system's components, and a script no person writes is not read as one", () => {
  const root = realpathSync(tempDir('dse-product-')), shop = join(root, '.design-system-engine-out', 'products', 'shop');
  const put = (f, text) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text); return f; };
  const part = (n) => `export function ${n}() { return <div className="${n.toLowerCase()}">x</div>; }\n`;
  put(join(root, 'products.json'), JSON.stringify({ products: [{ repo: 'acme/shop' }] }));
  put(join(root, 'src', 'components', 'Tile.jsx'), part('Tile'));
  put(join(shop, 'package.json'), '{ "name": "shop" }');
  const basket = put(join(shop, 'src', 'components', 'Basket.jsx'), part('Basket'));
  put(join(shop, 'src', 'components', 'Tile.jsx'), part('Tile'));
  const bundle = put(join(shop, 'src', 'components', 'Rules.js'), part('Rules') + '/* made */\n'.repeat(120000));
  assert.deepEqual(codeComponents(root, {}).map((c) => [c.name, c.file.replace(/\\/g, '/')]), [['Tile', 'src/components/Tile.jsx']]);
  const files = componentSourceFiles(root, {});
  assert.ok(files.includes(basket), 'its code is still read, for who uses what');
  assert.ok(!files.includes(bundle));
});

test("a product larger than the system is never taken for the library's folder", () => {
  const root = realpathSync(tempDir('dse-product-')), shop = join(root, '.design-system-engine-out', 'products', 'shop');
  const put = (f, text) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text); return f; };
  const part = (n) => `export function ${n}() { return <div className="${n.toLowerCase()}">x</div>; }\n`, names = ['Tile', 'Shelf', 'Label', 'Panel', 'Banner', 'Chip'];
  put(join(root, 'products.json'), JSON.stringify({ products: [{ repo: 'acme/shop' }] }));
  put(join(shop, 'package.json'), '{ "name": "shop" }');
  const own = put(join(root, 'src', 'components', 'Tile.jsx'), part('Tile')), alone = put(join(root, 'src', 'components', 'Drawer.jsx'), part('Drawer'));
  for (const n of names) for (const at of ['parts', 'pages', 'old']) put(join(shop, 'src', at, `${n}.jsx`), part(n));
  const p = createPairing({ ROOT: root, cfg: {}, figma: { names, props: {}, structures: {}, tokens: {}, contracts: {} } });
  assert.ok(!String(p.home ?? '').includes('products'), String(p.home));
  assert.ok(p.inLibrary(own) && p.inLibrary(alone), "what only the system's code has stays the system's");
});
