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
