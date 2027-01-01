// A component only a product has is the product's, wherever its code sits and however the product is known: never a
// contract, a place in the catalog or a name in the intent layer's list. The same in every framework.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ofAProduct } from '../lib/code-roots.mjs';
import { codeComponents, componentSourceFiles } from '../lib/component-source.mjs';
import { generateContracts } from '../lib/contract-gen.mjs';
import { codeFilesOf, systemNames } from '../lib/intent-layer.mjs';
import { pageSystem } from '../lib/page-check.mjs';
import { tempDir } from './helpers.mjs';

const CODE = {
  Vue: (n) => [`${n}.vue`, `<script setup lang="ts">\ndefineProps<{ tone?: 'a' | 'b' }>();\n</script>\n<template><div class="acme-${n.toLowerCase()}"><slot /></div></template>\n`],
  React: (n) => [`${n}.tsx`, `export interface ${n}Props { tone?: 'a' | 'b' }\nexport function ${n}({ tone }: ${n}Props) { return <div className="acme-${n.toLowerCase()}" />; }\n`],
  Angular: (n) => [`${n.toLowerCase()}.component.ts`, `import { Component, Input } from '@angular/core';\n@Component({ selector: 'acme-${n.toLowerCase()}', template: '<div class="acme-${n.toLowerCase()}"></div>' })\nexport class ${n}Component { @Input() tone: 'a' | 'b' = 'a'; }\n`],
  'Web Components': (n) => [`${n.toLowerCase()}.ts`, `import { LitElement, html } from 'lit';\nimport { customElement, property } from 'lit/decorators.js';\n@customElement('acme-${n.toLowerCase()}')\nexport class Acme${n} extends LitElement { @property() tone: 'a' | 'b' = 'a'; render() { return html\`<div class="acme-${n.toLowerCase()}"></div>\`; } }\n`],
};
const installs = '{"name":"gallery","dependencies":{"@acme/kit":"^1.0.0"}}';
// How a product is known: [where its code is, what ds-config.json says, its package.json, any other file].
const KNOWN = {
  'fetched from its repository': ['.design-system-engine-out/products/gallery', {}, installs, { 'products.json': '{"products":[{"name":"Gallery","repo":"acme/gallery"}]}' }],
  'checked out beside the system': ['../gallery', {}, installs],
  'listed in pluginDirs': ['../gallery', { pluginDirs: { gallery: '../gallery' } }, '{"name":"gallery"}'],
  'listed in products': ['../gallery', { products: { gallery: { dir: '../gallery' } } }, '{"name":"gallery"}'],
  'listed in codeRoots': ['../gallery', { codeRoots: ['../gallery'] }, '{"name":"gallery"}'],
  'an app of the same repository': ['apps/gallery', { paths: { plugins: ['gallery'] } }, installs],
  'a package of the same repository': ['packages/gallery', { pluginDirs: { gallery: 'packages/gallery' } }, installs],
  'an app of the same repository nobody named': ['clients/gallery', {}, '{"name":"gallery","private":true,"scripts":{"dev":"vite"},"dependencies":{"@acme/kit":"^1.0.0"}}'],
  'a prototype beside the system': ['../gallery', { prototype: { beside: ['gall*'] } }, installs],
};
const put = (root, files) => { for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); } return root; };
const made = (code, [at, more, pkg, files = {}], { home = 'ui', figma = false } = {}) => {
  const root = join(tempDir('own-'), 'kit'), [tile, tileText] = code('Tile'), [basket, basketText] = code('Basket');
  const cfg = { name: 'Acme', ...more, ...(figma ? { paths: { ...more.paths, snapshotVars: 'src/figma-vars.snapshot.json', snapshotStructure: 'src/figma-structure.snapshot.json', compPropsSnapshot: 'src/figma-component-props.snapshot.json' } } : { figmaFileKey: '' }) };
  put(root, { 'package.json': '{"name":"@acme/kit","version":"1.0.0"}', 'ds-config.json': JSON.stringify(cfg), [`${home}/${tile}`]: tileText, [`${at}/src/components/${basket}`]: basketText, [`${at}/package.json`]: pkg, ...files,
    ...(figma ? { 'src/figma-vars.snapshot.json': '{}', 'src/figma-structure.snapshot.json': '{"components":{"tile":{"nodeId":"1:1"}}}', 'src/figma-component-props.snapshot.json': '{"tile":{"nodeId":"1:1","properties":{}}}' } : {}) });
  return { root, cfg, basket: join(root, at, 'src/components', basket) };
};
const low = (names) => names.map((n) => n.toLowerCase());

for (const [framework, code] of Object.entries(CODE)) test(`${framework}: a component only a product has is never listed as the system's`, async () => {
  for (const [how, known] of Object.entries(KNOWN)) {
    const { root, cfg, basket } = made(code, known);
    await generateContracts(root, cfg, { force: true });
    assert.deepEqual(low(codeComponents(root, cfg).map((k) => k.name)), ['tile'], how);
    assert.deepEqual(low(Object.keys(JSON.parse(readFileSync(join(root, 'contracts/catalog.json'), 'utf8')).components)), ['tile'], how);
    assert.ok(!['Basket', 'basket'].some((n) => existsSync(join(root, `contracts/${n}.contract.json`))), how);
    assert.deepEqual(low(systemNames(root, cfg)), ['tile'], how); assert.deepEqual(low(Object.keys(codeFilesOf(root, cfg))), ['tile'], how);
    assert.deepEqual(low(Object.keys((await pageSystem(root, cfg)).components)), ['tile'], how);
    assert.ok(ofAProduct(root, cfg)(basket), `${how}: it is the product's`);
  }
  // Beside a Figma library the same.
  const { root, cfg } = made(code, KNOWN['listed in pluginDirs'], { figma: true, home: 'src/components' });
  await generateContracts(root, cfg, { force: true });
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(root, 'contracts/catalog.json'), 'utf8')).components), ['tile']);
});

test('what the team names as the system\'s stays the system\'s, and a product\'s code is still read as use of it', () => {
  const at = (more) => made(CODE.React, ['packages/gallery', { pluginDirs: { gallery: 'packages/gallery' }, ...more }, installs]);
  let k = at({ componentFiles: { basket: 'packages/gallery/src/components/Basket.tsx' } }); assert.ok(!ofAProduct(k.root)(k.basket));
  k = at({ componentSrcDirs: ['ui', 'packages/gallery/src/components'] }); assert.deepEqual(codeComponents(k.root, k.cfg).map((x) => x.name).sort(), ['Basket', 'Tile']);
  k = at({ paths: { themeCSS: ['packages/gallery/theme.css'] } }); assert.ok(!ofAProduct(k.root)(k.basket), 'a folder that holds the theme is the system\'s');
  k = at({ pluginDirs: { kit: '.' } }); assert.ok(!ofAProduct(k.root)(k.basket), 'the system\'s own folder is no product\'s');
  k = made(CODE.React, KNOWN['listed in pluginDirs']); assert.ok(componentSourceFiles(k.root, k.cfg).some((f) => /Basket/.test(f))); assert.ok(!componentSourceFiles(k.root, k.cfg, { own: true }).some((f) => /Basket/.test(f)));
});
