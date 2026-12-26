// What a product's component asks for by @/ is its own product's, never the design system's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { productFile } from '../lib/product-modules.mjs';

test("a product's @/ is looked for in that product, whether or not the design system's alias has run", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'dse-product-'))), shop = join(root, '.design-system-engine-out', 'products', 'shop');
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
