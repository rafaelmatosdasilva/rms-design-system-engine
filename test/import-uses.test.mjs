// A product's use of a component is followed through what its file imports to the system's own component, in Vue,
// React, Angular and Web Components alike: an alias import counts, a product's own component of the same name does
// not, an Angular attribute selector counts where the component's own imports bring it in, a registered tag counts
// wherever it is written, and a use whose import cannot be followed is listed with why.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { productFiles, usageMap, usageLines, usesIn } from '../lib/usage-map.mjs';
import { importLinker, angularSelectors, registeredTags } from '../lib/import-uses.mjs';
import { parallelComponents } from '../lib/product-departures.mjs';
import { lookWrappers } from '../lib/gone-around.mjs';
import { usesOf } from '../lib/migrations.mjs';
import { tempDir } from './helpers.mjs';

const project = (files) => {
  const dir = tempDir('imports-');
  for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); }
  return dir;
};

// One invented system, Acme, with a component in each framework, and one product in each.
const SYSTEM = {
  'package.json': JSON.stringify({ name: '@acme/ds', source: 'src/index.ts' }),
  'src/Button.tsx': 'export function Button(props) { return <button className="acme-btn" {...props} />; }',
  'src/Card.tsx': 'export const Card = (props) => <div className="acme-card">{props.children}</div>;',
  'src/components/AcmeTag.vue': '<template><span class="acme-tag"><slot/></span></template>',
  'src/menu.component.ts': "import { Component } from '@angular/core';\n@Component({ selector: 'nav[acme-menu], [acmeMenu]', standalone: true, template: '<ng-content></ng-content>' })\nexport class AcmeMenuComponent {}",
  'src/acme-switch.ts': "class AcmeSwitch extends HTMLElement {}\ncustomElements.define('acme-switch', AcmeSwitch);",
  'src/index.ts': "export { Button } from './Button';\nexport { Card } from './Card';\nexport { default as Tag } from './components/AcmeTag.vue';\nexport { AcmeMenuComponent } from './menu.component';\n",
};
const DEFINED = { button: 'src/Button.tsx', card: 'src/Card.tsx', tag: 'src/components/AcmeTag.vue', menu: 'src/menu.component.ts', switch: 'src/acme-switch.ts' };
const PRODUCTS = {
  // React: the system's Button under another name, its Card through the product's own index and path alias, a Button
  // of the product's own, a package not installed here, and a component handed in from outside.
  'apps/shop/package.json': JSON.stringify({ name: 'shop', dependencies: { '@acme/ds': '^2.0.0' } }),
  'apps/shop/node_modules/@acme/ds/package.json': JSON.stringify({ name: '@acme/ds', version: '2.1.0' }),
  'apps/shop/tsconfig.json': JSON.stringify({ compilerOptions: { baseUrl: '.', paths: { '@/*': ['src/*'] } } }),
  'apps/shop/src/ui/index.ts': "export { Card } from '@acme/ds';\n",
  'apps/shop/src/Button.tsx': 'export default function Button() { return <a className="shop-link" />; }',
  'apps/shop/src/App.tsx': "import { Button as Btn } from '@acme/ds';\nimport { Card } from '@/ui';\nimport Button from './Button';\nimport { Chip } from '@other/kit';\nexport const App = (props) => (\n  <Card>\n    <Btn label=\"Buy\" onClick={() => go()} />\n    <Button />\n    <Button />\n    <Chip />\n    <props.Icon />\n  </Card>\n);\n",
  // Vue: an import written in kebab case, an auto-imported component, and a tag no import names (registered once).
  'apps/blog/package.json': JSON.stringify({ name: 'blog' }),
  'apps/blog/components.d.ts': "declare module 'vue' {\n  export interface GlobalComponents {\n    DsTag: typeof import('@acme/ds')['Tag']\n  }\n}\n",
  'apps/blog/src/Post.vue': "<script setup>\nimport AcmeLabel from '@acme/ds/components/AcmeTag.vue';\n</script>\n<template>\n  <acme-label>New</acme-label>\n  <ds-tag>Hot</ds-tag>\n  <Tag>Old</Tag>\n</template>\n",
  // Angular: the system's menu chosen by an attribute, counted where the component imports it and not where it does not.
  'apps/admin/package.json': JSON.stringify({ name: 'admin' }),
  'apps/admin/src/app/top.component.ts': "import { Component } from '@angular/core';\nimport { AcmeMenuComponent } from '@acme/ds';\n@Component({ selector: 'app-top', standalone: true, imports: [AcmeMenuComponent], templateUrl: './top.component.html' })\nexport class TopComponent {}",
  'apps/admin/src/app/top.component.html': '<nav acme-menu>Main</nav>\n<div acmeMenu>Side</div>\n',
  'apps/admin/src/app/plain.component.ts': "import { Component } from '@angular/core';\nimport { CommonModule } from '@angular/common';\n@Component({ selector: 'app-plain', standalone: true, imports: [CommonModule], template: '<nav acme-menu>Not the system</nav>' })\nexport class PlainComponent {}",
  // Web Components: the registered tag in a page and in a Lit template.
  'apps/site/package.json': JSON.stringify({ name: 'site' }),
  'apps/site/index.html': '<acme-switch></acme-switch>',
  'apps/site/src/panel.ts': "import { LitElement, html } from 'lit';\nimport '@acme/ds';\nexport class SitePanel extends LitElement { render() { return html`<acme-switch checked></acme-switch>`; } }",
};
const CFG = { paths: { plugins: ['shop', 'blog', 'admin', 'site'] } };

test('the selectors an Angular component declares and the tags a Web Component registers', () => {
  assert.deepEqual(angularSelectors(SYSTEM['src/menu.component.ts']), [{ tag: 'nav', attrs: ['acme-menu'] }, { tag: null, attrs: ['acmemenu'] }]);
  assert.deepEqual(registeredTags(SYSTEM['src/acme-switch.ts']), ['acme-switch']);
  assert.deepEqual(registeredTags("@customElement('acme-chip') class AcmeChip extends LitElement {}"), ['acme-chip']);
});

test('each use is followed through its imports to the system\'s component, in Vue, React, Angular and Web Components', () => {
  const dir = project({ ...SYSTEM, ...PRODUCTS });
  const files = productFiles(dir, CFG, { systemFiles: Object.values(DEFINED), definedIn: DEFINED });
  const u = usageMap(Object.keys(DEFINED), { files, definedIn: DEFINED });
  const by = (n) => Object.fromEntries(u[n].products.map((p) => [p.name, p.uses]));
  // React: <Btn> is the system's Button, the product's own <Button> twice is not, <Card> through the alias and index is.
  assert.deepEqual(by('button'), { Shop: 1 });
  assert.deepEqual(by('card'), { Shop: 1 });
  // Vue: the kebab-case import, the auto-imported one, and the tag no import names, counted by its name as before.
  assert.deepEqual(by('tag'), { Blog: 3 });
  // Angular: the element and the attribute-only selector where the component imports the menu, never where it does not.
  assert.deepEqual(by('menu'), { Admin: 2 });
  // Web Components: the tag the system's own file registers, in a page and in a Lit template.
  assert.deepEqual(by('switch'), { Site: 2 });
  // The package and the version the product has installed.
  const shop = u.button.products.find((p) => p.name === 'Shop');
  assert.equal(shop.package, '@acme/ds');
  assert.equal(shop.version, '2.1.0');
  assert.match(usageLines(u.button).join('\n'), /Shop \(1 file, 1 use, @acme\/ds 2\.1\.0\)/);
});

test('a use that cannot be followed is listed with why, so a gap never reads as no use', () => {
  const dir = project({ ...SYSTEM, ...PRODUCTS, 'apps/shop/src/Tags.tsx': "import { Tag } from '@/missing/tag';\nexport const Tags = () => <Tag />;\n" });
  const files = productFiles(dir, CFG, { systemFiles: Object.values(DEFINED), definedIn: DEFINED });
  const app = files.find((f) => f.file === 'apps/shop/src/App.tsx');
  const why = Object.fromEntries(app.links.unfollowed.map((x) => [x.local, x.why]));
  assert.match(why.Chip, /@other\/kit is not installed/);
  assert.match(why['props.Icon'], /passed in from outside/);
  const u = usageMap(Object.keys(DEFINED), { files, definedIn: DEFINED });
  assert.equal(u.tag.unfollowed[0].file, 'apps/shop/src/Tags.tsx');
  assert.match(u.tag.unfollowed[0].why, /leads to no file/);
  assert.match(usageLines(u.tag).join('\n'), /not followed: apps\/shop\/src\/Tags\.tsx:2/);
  // Followed nowhere, it is still counted by its tag's name, as it was before.
  assert.equal(u.tag.products.find((p) => p.name === 'Shop')?.uses, 1);
});

test('a tag whose import leads to a package installed from somewhere else is not the system\'s', () => {
  const dir = project({ ...SYSTEM, ...PRODUCTS, 'apps/shop/node_modules/@other/kit/package.json': JSON.stringify({ name: '@other/kit', version: '1.0.0' }), 'apps/shop/src/Kit.tsx': "import { Button } from '@other/kit';\nexport const Kit = () => <Button />;\n" });
  const files = productFiles(dir, CFG, { systemFiles: Object.values(DEFINED), definedIn: DEFINED });
  const kit = files.find((f) => f.file === 'apps/shop/src/Kit.tsx');
  assert.equal(usesIn('button', null, kit.file, kit.text, null, kit.links, DEFINED.button), 0);
  assert.equal(usesIn('button', null, kit.file, kit.text), 1, 'without its imports read, the tag\'s name alone counted it');
});

test('in a product read from its repository a React component is used by its import, never by a tag or a class spelled like it', () => {
  const uses = (text, links, defined = 'src/Tile.tsx') => usesIn('Tile', 'tile', 'docs/help.mdx', text, null, links, defined, null, true);
  const none = { uses: [], covered: new Set(), unfollowed: [] };
  assert.equal(uses('<Tile>\n<p className="tile">A</p>\n</Tile>', none), 0, 'a tag its site gives, and its own class');
  assert.equal(uses('const Tile = lazy(() => import("@acme/ui/tile"));\n<Tile />', none), 1, 'one it loads by itself');
  assert.equal(uses('<Tile />', { ...none, unfollowed: [{ local: 'Tile', name: 'Tile' }] }), 1, 'one whose import could not be followed');
  assert.equal(uses('<Tile /><p className="tile">A</p>', none, 'src/tile.vue'), 2, 'another framework registers a component for every file, so it is read as before');
  assert.equal(usesIn('Tile', 'tile', 'docs/help.mdx', '<Tile />', null, none, 'src/Tile.tsx'), 1, 'and so is a product beside the system');
});

test('a product\'s own component that wraps the system\'s is no parallel, and one that imports something else of the system\'s still is', () => {
  const dir = project({ ...SYSTEM, ...PRODUCTS,
    'apps/shop/src/Card.tsx': "import { Button } from '@acme/ds';\nexport function Card() { return <div className=\"shop-card\"><Button /></div>; }\n",
    'apps/shop/src/Fancy.tsx': "import { Button as Base } from '@acme/ds';\nexport function FancyLink() { return <Base className=\"fancy\" style={{ color: 'red' }} />; }\n" });
  const files = productFiles(dir, CFG, { systemFiles: Object.values(DEFINED), definedIn: DEFINED }).filter((f) => f.productName === 'Shop');
  const names = Object.keys(DEFINED);
  const parallels = parallelComponents(files, names, { product: 'Shop', pkg: '@acme/ds' });
  assert.deepEqual(parallels.map((p) => `${p.file}:${p.like}`).sort(), ['apps/shop/src/Button.tsx:button', 'apps/shop/src/Card.tsx:card'], 'its own Button, and its own Card draws the system\'s Button, not its Card');
  const wrappers = lookWrappers(files, names, { product: 'Shop', pkg: '@acme/ds' });
  assert.deepEqual(wrappers.map((w) => [w.component, w.name]), [['button', 'FancyLink']], 'the system\'s Button under another name is followed');
});

test('a retired component\'s uses are the ones its imports lead to', () => {
  const dir = project({ ...SYSTEM, ...PRODUCTS });
  const files = productFiles(dir, CFG, { systemFiles: Object.values(DEFINED), definedIn: DEFINED }).filter((f) => f.productName === 'Shop');
  const lines = usesOf({ kind: 'component', name: 'button', from: '.acme-btn', own: [] }, files).map((u) => `${u.file}:${u.line}`);
  assert.deepEqual(lines, ['apps/shop/src/App.tsx:7'], 'the <Btn> line, never the product\'s own <Button> lines');
});

test('without a system to follow to, a linker leaves every tag to its name', () => {
  const dir = project({ 'package.json': '{}', 'apps/shop/src/App.tsx': 'export const App = () => <Chip />;' });
  const l = importLinker(dir, CFG);
  const r = l.linksOf('apps/shop/src/App.tsx', 'export const App = () => <Chip />;');
  assert.equal(r.uses.length, 0);
  assert.equal(r.covered.size, 0);
});

test('the system\'s own page that imports a retired component from the system\'s own file still uses it', async () => {
  const { productResolver } = await import('../lib/usage-map.mjs');
  const { linksFor } = await import('../lib/import-uses.mjs');
  const dir = project({ ...SYSTEM, 'src/pages/Home.tsx': "import { Button } from '../Button';\nexport const Home = () => <Button />;\n" });
  const files = [{ file: 'src/pages/Home.tsx', text: "import { Button } from '../Button';\nexport const Home = () => <Button />;\n" }];
  const productOf = productResolver(dir, {}, { systemFiles: [] });
  const lines = usesOf({ kind: 'component', name: 'button', from: '.acme-btn', own: [] }, files, { linksOf: linksFor(dir, {}, { productOf }) }).map((u) => `${u.file}:${u.line}`);
  assert.deepEqual(lines, ['src/pages/Home.tsx:2']);
});

// A package whose entry hands on each folder whole, as a large system's does: an index file a folder, one file that
// holds two components, and a name nothing exports.
const WHOLE = {
  'package.json': JSON.stringify({ name: '@acme/ds', version: '3.2.0', source: 'src/index.ts' }),
  'src/index.ts': "export * from './Fold';\nexport * from './Notice';\nexport * from './Tile';\nexport * from './menu.component';\nexport { default as Tag } from './AcmeTag.vue';\n",
  'src/Fold/index.tsx': "import Fold from './Fold';\nexport default Fold;\nexport { Fold };\nexport { default as FoldItem } from './FoldItem';\n",
  'src/Fold/Fold.tsx': 'export default function Fold(p) { return <ul>{p.children}</ul>; }',
  'src/Fold/FoldItem.tsx': 'export default function FoldItem(p) { return <li>{p.children}</li>; }',
  'src/Notice/index.tsx': "export * from './Notice';\n",
  'src/Notice/Notice.tsx': 'export function InlineNotice() { return <p />; }\nexport function ToastNotice() { return <p />; }',
  'src/Tile/index.tsx': 'export const Tile = () => <div />;',
  'src/AcmeTag.vue': SYSTEM['src/components/AcmeTag.vue'], 'src/menu.component.ts': SYSTEM['src/menu.component.ts'], 'src/acme-switch.ts': SYSTEM['src/acme-switch.ts'],
};
const HELD = { Fold: 'src/Fold/Fold.tsx', 'Fold item': 'src/Fold/FoldItem.tsx', 'Notice - Inline': 'src/Notice/Notice.tsx', 'Notice - Toast': 'src/Notice/Notice.tsx', Tile: 'src/Tile/index.tsx', Tag: 'src/AcmeTag.vue', Menu: 'src/menu.component.ts', Switch: 'src/acme-switch.ts' };
const AT = '.design-system-engine-out/products/shop/';
const FETCHED = {
  'products.json': JSON.stringify({ products: [{ repo: 'acme/shop', name: 'The Shop' }] }),
  // The system's own folder has its package installed: that is never the version a product inside it uses.
  'node_modules/@acme/ds/package.json': JSON.stringify({ name: '@acme/ds', version: '3.2.0' }),
  [`${AT}package.json`]: JSON.stringify({ name: 'shop', private: true }),
  [`${AT}packages/web/package.json`]: JSON.stringify({ name: 'web', dependencies: { '@acme/ds': '^2.4.0', '@other/kit': '1.0.0' } }),
  [`${AT}packages/old/package.json`]: JSON.stringify({ name: 'old', dependencies: { '@acme/ds': '1.9.0' } }),
  [`${AT}packages/any/package.json`]: JSON.stringify({ name: 'any', peerDependencies: { '@acme/ds': '1.x' } }),
  [`${AT}packages/web/src/App.jsx`]: "import { Fold, FoldItem, InlineNotice, Tile } from '@acme/ds';\nexport const App = () => <Fold><FoldItem /><FoldItem /><InlineNotice /><Tile /></Fold>;\n",
  [`${AT}packages/web/src/Kit.jsx`]: "import { Tile } from '@other/kit';\nexport const Kit = () => <Tile />;\n",
  [`${AT}packages/web/src/Post.vue`]: "<script setup>\nimport { Tag } from '@acme/ds';\n</script>\n<template><Tag>New</Tag></template>\n",
  [`${AT}packages/web/src/top.component.ts`]: "import { Component } from '@angular/core';\nimport { AcmeMenuComponent } from '@acme/ds';\n@Component({ selector: 'app-top', standalone: true, imports: [AcmeMenuComponent], template: '<nav acme-menu></nav>' })\nexport class TopComponent {}",
  [`${AT}packages/web/src/panel.ts`]: "import { LitElement, html } from 'lit';\nexport class ShopPanel extends LitElement { render() { return html`<acme-switch></acme-switch>`; } }",
};

test('a name handed on whole (export * from) is followed to the file that exports it, in Vue, React, Angular and Web Components', () => {
  const dir = project({ ...WHOLE, ...FETCHED }), WHO = 'Switch';
  const files = productFiles(dir, {}, { systemFiles: Object.values(HELD), definedIn: HELD }).filter((f) => f.productName);
  const u = usageMap(Object.keys(HELD), { files, definedIn: HELD });
  assert.deepEqual(Object.fromEntries(Object.entries(u).map(([n, x]) => [n, x.products.reduce((t, p) => t + p.uses, 0)])),
    { Fold: 1, 'Fold item': 2, 'Notice - Inline': 1, 'Notice - Toast': 0, Tile: 1, Tag: 1, Menu: 1, Switch: 1 }, "each its own, and another library's Tile is none of the system's");
  assert.equal(u.Fold.products[0].wants, '^2.4.0', "what the product asks for, never the system's own copy");
  const linker = importLinker(dir, {}, { systemFiles: Object.values(HELD), definedIn: HELD });
  assert.deepEqual(linker.linksOf(`${AT}packages/web/src/Gone.jsx`, "import { Gone } from '@acme/ds';\nexport default () => <Gone />;").uses.map((x) => [x.name, x.file]), [['Gone', null]], 'a name nothing exports is no other component');
});

test('a product known by its repository is counted on the Products page and in each component, with the oldest version its packages ask for', async () => {
  const { countProducts } = await import('../lib/products-page.mjs'), { productsOf } = await import('../lib/releases.mjs');
  const dir = project({ ...WHOLE, ...FETCHED }), view = { components: Object.keys(HELD).map((name) => ({ name })) };
  const pairing = { pairOf: (n) => ({ file: HELD[n] }) };
  await countProducts(dir, {}, view, { pairing });
  await countProducts(dir, {}, view, { pairing });
  assert.deepEqual(Object.fromEntries(view.components.map((c) => [c.name, (c.usage ?? []).map((x) => `${x.key} ${x.name} ${x.places}`)])),
    { Fold: ['shop The Shop 1'], 'Fold item': ['shop The Shop 2'], 'Notice - Inline': ['shop The Shop 1'], 'Notice - Toast': [], Tile: ['shop The Shop 1'], Tag: ['shop The Shop 1'], Menu: ['shop The Shop 1'], Switch: ['shop The Shop 1'] }, 'once, however often it is counted');
  assert.equal(productsOf(dir, {})[0].uses, '1.9.0');
});

test('a component whose file shares its name with another\'s is still counted, by the file its props were read from', async () => {
  const { countProducts } = await import('../lib/products-page.mjs'), dir = project({ ...WHOLE, ...FETCHED }), WHO = 'Switch';
  const count = async (api) => { const view = { components: Object.keys(HELD).map((name) => ({ name, ...(name === WHO && api ? { api: { file: api } } : {}) })) }; await countProducts(dir, {}, view, { pairing: { pairOf: (n) => ({ file: n === WHO ? null : HELD[n] }) } }); return view.components.find((c) => c.name === WHO).usage?.map((x) => x.places) ?? []; };
  assert.deepEqual(await count(HELD[WHO]), [1]);
  assert.deepEqual(await count(null), [], 'and one with no file at all is not guessed at');
});

test('each product has the whole limit of files, so a large one never leaves the next unread', () => {
  const many = Object.fromEntries([0, 1, 2, 3].map((i) => [`.design-system-engine-out/products/big/src/p${i}/P.jsx`, 'export const P = () => <i />;']));
  const dir = project({ ...WHOLE, ...FETCHED, ...many, '.design-system-engine-out/products/big/package.json': '{"name":"big"}', 'products.json': JSON.stringify({ products: [{ repo: 'acme/big' }, { repo: 'acme/shop' }] }) });
  const files = productFiles(dir, { usage: { files: 2 } }, { systemFiles: Object.values(HELD), definedIn: HELD });
  assert.ok(files.some((f) => f.productName === 'Shop'), 'the second product is read');
  assert.ok(files.missed.some((m) => /big/.test(m.file) && m.at.setting === 'files'), 'and what the first leaves out is said');
});
