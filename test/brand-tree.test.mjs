import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brandTree, treeLines, parentsApart } from '../lib/brand-tree.mjs';
import { brandsFromCss, brandList } from '../lib/figma-brands.mjs';

const b = (name, parent = null) => ({ key: name.toLowerCase().replace(/\W+/g, '-'), name, parent });
const said = (t) => ({ brands: t.brands.map((x) => `${x.name}${x.pick ? '' : '*'} [${x.from}]: ${x.themes.map((y) => y.name).join(', ')}`), alone: t.alone });

test('what extends a brand is a theme of it, however deep, and what nothing says stands alone', () => {
  assert.deepEqual(said(brandTree([b('Acme'), b('Summer', 'acme'), b('Night', 'summer'), b('Harbor')])), { brands: ['Acme [linked]: Summer, Night'], alone: ['harbor'] });
  assert.deepEqual(said(brandTree([b('Mint'), b('Coral')])), { brands: [], alone: ['mint', 'coral'] });
  assert.deepEqual(brandTree([]), { brands: [], alone: [] });
});

test('the team\'s own list wins over what is linked, and may name a brand that has no values of its own', () => {
  const list = [b('Acme'), b('Summer', 'acme'), b('Mint'), b('Coral')];
  assert.deepEqual(said(brandTree(list, { declared: { Harbor: ['Mint', 'Coral'] } })), { brands: ['Acme [linked]: Summer', 'Harbor* [declared]: Mint, Coral'], alone: [] });
  assert.deepEqual(said(brandTree(list, { declared: { Summer: [], Mint: ['Coral'] } })), { brands: ['Summer [declared]: ', 'Mint [declared]: Coral'], alone: ['acme'] });
});

test('folders and names only suggest, and never one theme by itself or a folder that says what it holds', () => {
  const list = [b('Day'), b('Night'), b('Coral')];
  const inFolder = brandTree(list, { sources: { day: 'brands/acme/day.css', night: 'brands/acme/night.css', coral: 'brands/coral.css' } });
  assert.deepEqual(said(inFolder), { brands: ['Acme* [suggested]: Day, Night'], alone: ['coral'] });
  assert.match(treeLines(inFolder)[0], /1 brand is a guess.*Acme \(Day, Night\).*brands\.tree/);
  assert.deepEqual(said(brandTree(list, { sources: { day: 'src/themes/day.css', night: 'src/themes/night.css' } })).brands, []);
  assert.deepEqual(said(brandTree([b('Acme Day'), b('Acme Night'), b('Harbor Day')])), { brands: ['Acme* [suggested]: Day, Night'], alone: ['harbor-day'] });
  assert.deepEqual(treeLines(brandTree([b('Acme'), b('Summer', 'acme')])), []);
});

test('a stylesheet that imports another brand\'s is a theme of it, and the system\'s own import is not a brand', () => {
  const css = (x) => `:root { --hue: ${x}; }`;
  const list = brandList(brandsFromCss([{ name: 'acme.css', css: `@import "../tokens.css";\n${css('#0a6')}` }, { name: 'summer.css', css: `@import url("./acme.css");\n${css('#fa0')}` }], { modes: [{ name: 'Light' }] }));
  assert.deepEqual(list.map((x) => [x.key, x.parent]), [['acme', null], ['summer', 'acme']]);
});

test('a theme Figma and the code put under different brands is said with both', () => {
  assert.deepEqual(parentsApart([b('Acme'), b('Summer', 'acme'), b('Mint')], [b('Acme'), b('Summer'), b('Mint')]), [{ key: 'summer', name: 'Summer', figma: 'Acme', code: null }]);
});

test('a product\'s theme is said by its key too, so a page can name it with its brand, and one the system lacks has none', async () => {
  const { productThemes } = await import('../lib/product-brand.mjs');
  const brands = [{ key: 'acme', name: 'Acme', parent: null }, { key: 'summer', name: 'Summer', parent: 'acme' }];
  const of = (said) => { const t = productThemes('.', {}, '.', { brands, css: '', said }); return [t.names, t.keys]; };
  assert.deepEqual(of(['Summer', 'standard', 'Midnight']), [['Acme · Summer', 'Standard', 'Midnight'], ['summer', '', null]]);
});
