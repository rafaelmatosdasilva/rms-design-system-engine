// A file that only hands on others (an index) is never a component's own file: two components that carry the same class
// beside one index each have the contract of their own file, in every framework.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { codeComponents, onlyHandsOn } from '../lib/component-source.mjs';
import { loadPairing } from '../lib/component-pairing.mjs';
import { createApiReader } from '../lib/component-api.mjs';
import { generateContracts } from '../lib/contract-gen.mjs';
import { tempDir } from './helpers.mjs';

const put = (files) => { const d = tempDir('hands-on-'); for (const [f, t] of Object.entries({ 'package.json': '{"name":"@acme/kit","version":"1.0.0"}', ...files })) { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); } return d; };
const vue = (prop) => `<script setup lang="ts">\ndefineProps<{ ${prop}?: 'a' | 'b' }>();\n</script>\n<template><div class="acme-panel"><slot name="end" /></div></template>\n`;
const react = (n, prop) => `export interface ${n}Props { ${prop}?: 'a' | 'b' }\nexport function ${n}({ ${prop} = 'a' }: ${n}Props) { return <div className="acme-panel" />; }\n`;
const angular = (n, prop) => `import { Component, Input } from '@angular/core';\n@Component({ selector: 'acme-${n.toLowerCase()}', template: '<div class="acme-panel"></div>' })\nexport class ${n}Component { @Input() ${prop}: 'a' | 'b' = 'a'; }\n`;
const lit = (n, prop) => `import { LitElement, html } from 'lit';\nimport { customElement, property } from 'lit/decorators.js';\n@customElement('acme-${n.toLowerCase()}')\nexport class Acme${n} extends LitElement { @property() ${prop}: 'a' | 'b' = 'a'; render() { return html\`<div class="acme-panel"></div>\`; } }\n`;
const SETS = {
  Vue: { files: { 'Panel.vue': vue('tone'), 'Drawer.vue': vue('side') }, index: "export { default as Panel } from './Panel.vue';\nexport { default as Drawer } from './Drawer.vue';\n" },
  React: { files: { 'Panel.tsx': react('Panel', 'tone'), 'Drawer.tsx': react('Drawer', 'side') }, index: "export { Panel } from './Panel';\nexport { Drawer } from './Drawer';\nexport type { DrawerProps } from './Drawer';\n" },
  Angular: { files: { 'panel.component.ts': angular('Panel', 'tone'), 'drawer.component.ts': angular('Drawer', 'side') }, index: "export { PanelComponent as Panel } from './panel.component';\nexport { DrawerComponent as Drawer } from './drawer.component';\n" },
  'Web Components': { files: { 'panel.ts': lit('Panel', 'tone'), 'drawer.ts': lit('Drawer', 'side') }, index: "import { AcmePanel } from './panel.js';\nimport { AcmeDrawer } from './drawer.js';\nexport { AcmePanel as Panel, AcmeDrawer as Drawer };\n" },
};
const figma = { 'src/figma-component-props.snapshot.json': JSON.stringify({ panel: { properties: {} }, drawer: { properties: {} } }), 'src/figma-structure.snapshot.json': JSON.stringify({ components: { panel: {}, drawer: {} } }) };

for (const [framework, { files, index }] of Object.entries(SETS)) test(`${framework}: two components of one class beside an index each have their own contract`, async () => {
  const own = Object.fromEntries(Object.entries(files).map(([f, t]) => [`src/components/${f}`, t]));
  const d = put({ ...own, 'src/components/index.ts': index });
  await generateContracts(d, { name: 'Acme', figmaFileKey: '' }, { force: true });
  for (const k of codeComponents(d)) {
    const c = JSON.parse(readFileSync(join(d, 'contracts', `${k.name}.contract.json`), 'utf8')), prop = /drawer/i.test(k.name) ? 'side' : 'tone';
    assert.ok(own[c.source.code.file], `${k.name} is read from ${c.source.code.file}`); assert.equal(c.source.code.file, k.file);
    assert.match(JSON.stringify(c.codeOnly), new RegExp(`"${prop}"`), `${k.name} keeps its own ${prop}`);
  }
  // Paired with Figma's two by name, the same: the index is nobody's file.
  const p = put({ ...own, ...figma, 'src/components/index.ts': index }), pairing = loadPairing(p, {});
  for (const n of ['panel', 'drawer']) assert.match(String(pairing.pairOf(n).file).split(/[\\/]/).pop().toLowerCase(), new RegExp(`^${n}\\.`), `${n}: ${pairing.pairOf(n).how}`);
});

test('a file that registers the components it imports is none of them, and a component kept in its index still is one', () => {
  const plugin = put({ 'src/components/Panel.vue': vue('tone'), 'src/components/Drawer.vue': vue('side'), ...figma, 'src/index.ts': "import Panel from './components/Panel.vue';\nimport Drawer from './components/Drawer.vue';\nexport default { install(app) { app.component('Panel', Panel); app.component('Drawer', Drawer); } };\n" });
  assert.match(loadPairing(plugin, {}).pairOf('drawer').file, /Drawer\.vue$/);
  const kept = put({ 'src/components/Drawer/index.tsx': react('Drawer', 'side'), ...figma });
  assert.match(loadPairing(kept, {}).pairOf('drawer').file, /Drawer[\\/]index\.tsx$/);
});

test('a generated file that points at the index is followed to the component it hands on', () => {
  const d = put({ 'src/parts/Drawer.tsx': react('Drawer', 'side'), 'src/index.ts': "export { Drawer } from './parts/Drawer';\n", 'docgen.json': JSON.stringify([{ displayName: 'Drawer', filePath: 'src/index.ts', props: {} }]) });
  const { file, props } = createApiReader(d, { codeReading: { docgen: 'docgen.json' } }).apiFor('Drawer');
  assert.match(file, /Drawer\.tsx$/); assert.ok(props.side);
});

test('what only hands on is told from what makes something', () => {
  for (const t of ["export { default as A } from './A.vue';\nexport * from './b'; // the rest\n", "'use client';\nimport A from './A'\nexport { A };\nexport default A;\n", "/* from https://example.com */\nimport './x.css';\nexport type { P } from './p';", "import A, { type P } from './A';\nexport { A, type P };"]) assert.equal(onlyHandsOn(t), true, t);
  for (const t of ["import A from './A.vue';\nexport const B = withInstall(A);", "import React from 'react';\nexport default function A() { return null; }", "import { x } from './x';\nexport default class A {}", 'export { A };', '', "const from = 'x';"]) assert.equal(onlyHandsOn(t), false, t);
});
