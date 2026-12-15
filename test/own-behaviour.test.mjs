// Behaviour a component writes by hand that a library the project installs already gives (own-behaviour.mjs): read in
// Vue, React, Angular, Lit and plain custom elements alike, only for a library the project lists and whose installed
// copy exports the name, never one it does not have.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { handWritten, frameworkOfFile, installedLibraries, behaviourFindings, behaviourLines, BEHAVIOUR_KINDS } from '../lib/own-behaviour.mjs';
import { tempDir } from './helpers.mjs';

const OUTSIDE = `
function onDocClick(e) {
  if (!root.contains(e.target)) close();
}
document.addEventListener('click', onDocClick);
`;
const TRAP = `
function onKey(e) {
  if (e.key === 'Tab') {
    const items = panel.querySelectorAll('button, [tabindex]');
    if (e.shiftKey && document.activeElement === items[0]) { items[items.length - 1].focus(); e.preventDefault(); }
  }
}
`;
const PLACE = `
function place() {
  const rect = anchor.getBoundingClientRect();
  panel.style.top = rect.bottom + 'px';
  panel.style.left = rect.left + 'px';
}
`;
const ARROWS = `
function onKey(e) {
  if (e.key === 'ArrowDown') activeIndex++;
  if (e.key === 'ArrowUp') activeIndex--;
  items[activeIndex].focus();
}
`;

test('each behaviour written by hand is read, with the line that shows it and the lines it spans', () => {
  assert.deepEqual(handWritten(OUTSIDE).map((h) => [h.kind, h.line, h.lines]), [['own-outside-click', 5, [3, 5]]]);
  assert.deepEqual(handWritten(TRAP).map((h) => [h.kind, h.line]), [['own-focus-trap', 3]]);
  assert.deepEqual(handWritten(PLACE).map((h) => [h.kind, h.line, h.lines]), [['own-anchor-position', 3, [3, 5]]]);
  assert.deepEqual(handWritten(ARROWS).map((h) => h.kind), ['own-arrow-keys']);
  assert.deepEqual(handWritten('el.addEventListener("click", go); // document.addEventListener("click", x) if !a.contains(b)'), [], 'a click on the component itself, and a comment, are nothing');
  assert.deepEqual(handWritten("if (e.key === 'ArrowDown') next();"), [], 'one arrow alone is no list');
  assert.deepEqual(handWritten("@HostListener('document:click', ['$event'])\nonClick(e) { if (!this.el.nativeElement.contains(e.target)) this.close(); }").map((h) => h.kind), ['own-outside-click'], 'Angular\'s host listener on the document');
});

test('the framework of a component file, from its extension and what it declares', () => {
  assert.equal(frameworkOfFile('src/Menu.vue'), 'vue');
  assert.equal(frameworkOfFile('src/Menu.tsx'), 'react');
  assert.equal(frameworkOfFile('src/menu.component.ts', '@Component({ selector: "acme-menu" })'), 'angular');
  assert.equal(frameworkOfFile('src/acme-menu.ts', 'class AcmeMenu extends LitElement {}'), 'lit');
  assert.equal(frameworkOfFile('src/acme-menu.js', 'class AcmeMenu extends HTMLElement {}\ncustomElements.define("acme-menu", AcmeMenu)'), 'web-components');
  assert.equal(frameworkOfFile('src/util.ts', 'export const x = 1'), null);
});

// A project with what package.json lists and what node_modules holds.
function project(listed, installed) {
  const root = tempDir('own-behaviour-');
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'acme-ds', dependencies: listed }));
  for (const [pkg, files] of Object.entries(installed)) {
    const dir = join(root, 'node_modules', ...pkg.split('/'));
    for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), text); }
  }
  return root;
}

test('a library counts only when package.json lists it and its installed copy exports the name, re-exports followed', () => {
  const root = project({ '@vueuse/core': '^11.0.0', '@floating-ui/dom': '^1.6.0', 'focus-trap': '^7.0.0', '@angular/cdk': '^19.0.0' }, {
    '@vueuse/core': { 'package.json': JSON.stringify({ version: '11.1.0', types: 'index.d.ts' }), 'index.d.ts': "export * from './core';", 'core.d.ts': 'export declare function onClickOutside(): void;' },
    '@floating-ui/dom': { 'package.json': JSON.stringify({ version: '1.6.0', exports: { '.': { types: './dist/floating.d.ts', import: './dist/floating.mjs' } } }), 'dist/floating.d.ts': 'export { computePosition } from "./core";', 'dist/core.d.ts': 'export declare const computePosition: () => void;' },
    'focus-trap': { 'package.json': JSON.stringify({ version: '7.0.0', main: 'index.js' }), 'index.js': 'module.exports = {};' },
    '@angular/cdk': { 'package.json': JSON.stringify({ version: '19.0.0' }), 'a11y/index.d.ts': 'export declare class FocusTrapFactory {}\nexport declare class FocusKeyManager {}' },
    '@radix-ui/react-focus-scope': { 'package.json': JSON.stringify({ version: '1.0.0', types: 'index.d.ts' }), 'index.d.ts': 'export declare const FocusScope: any;' },
  });
  const libs = installedLibraries(root);
  assert.deepEqual(libs.map((l) => `${l.pkg}${l.entry ? `/${l.entry}` : ''}:${l.name}`).sort(), ['@angular/cdk/a11y:FocusKeyManager', '@angular/cdk/a11y:FocusTrapFactory', '@floating-ui/dom:computePosition', '@vueuse/core:onClickOutside'],
    'focus-trap exports no createFocusTrap here, and radix is installed but not listed');
  assert.equal(libs.find((l) => l.pkg === '@vueuse/core').version, '11.1.0');
});

test('each framework is read alike, a library only for the framework it serves, and a component that imports it says nothing', () => {
  const libs = [
    { pkg: '@vueuse/core', entry: '', name: 'onClickOutside', kind: 'own-outside-click', frameworks: ['vue'] },
    { pkg: '@floating-ui/dom', entry: '', name: 'computePosition', kind: 'own-anchor-position', frameworks: null },
    { pkg: '@angular/cdk', entry: 'a11y', name: 'FocusTrapFactory', kind: 'own-focus-trap', frameworks: ['angular'] },
    { pkg: '@angular/cdk', entry: 'a11y', name: 'FocusKeyManager', kind: 'own-arrow-keys', frameworks: ['angular'] },
  ];
  const components = [
    { name: 'menuButton', file: 'src/MenuButton.vue', text: `<template><div ref="root"/></template>\n<script setup>\n${OUTSIDE}${PLACE}</script>` },
    { name: 'popover', file: 'src/Popover.tsx', text: `export function Popover() {\n${OUTSIDE}${PLACE}\n}` },
    { name: 'dialog', file: 'src/dialog.component.ts', text: `@Component({ selector: 'acme-dialog' })\nexport class Dialog {\n${TRAP}${ARROWS}}` },
    { name: 'tooltip', file: 'src/acme-tooltip.ts', text: `class AcmeTooltip extends LitElement {\n${PLACE}}` },
    { name: 'select', file: 'src/acme-select.js', text: `class AcmeSelect extends HTMLElement {\n${PLACE}}\ncustomElements.define('acme-select', AcmeSelect);` },
    { name: 'listbox', file: 'src/Listbox.vue', text: `<script setup>\nimport { computePosition } from '@floating-ui/dom';\n${PLACE}</script>` },
  ];
  const found = behaviourFindings(components, libs);
  assert.deepEqual(found.map((f) => [f.component, f.kind, f.library, f.name]), [
    ['menuButton', 'own-outside-click', '@vueuse/core', 'onClickOutside'],
    ['menuButton', 'own-anchor-position', '@floating-ui/dom', 'computePosition'],
    ['popover', 'own-anchor-position', '@floating-ui/dom', 'computePosition'],
    ['dialog', 'own-focus-trap', '@angular/cdk/a11y', 'FocusTrapFactory'],
    ['dialog', 'own-arrow-keys', '@angular/cdk/a11y', 'FocusKeyManager'],
    ['tooltip', 'own-anchor-position', '@floating-ui/dom', 'computePosition'],
    ['select', 'own-anchor-position', '@floating-ui/dom', 'computePosition'],
  ], 'React\'s outside click has no React library here, and listbox already imports @floating-ui/dom');
  const one = found[0];
  assert.equal(one.says, 'menuButton closes itself on a click outside (lines 5 to 7), and the project installs @vueuse/core, whose onClickOutside does it: use it and drop those lines, or say why this one is its own');
  assert.ok(found.every((f) => BEHAVIOUR_KINDS.includes(f.kind) && !f.says.includes(';')));
  assert.deepEqual(behaviourFindings(components, []), [], 'no library installed: nothing is ever proposed');
  const lines = behaviourLines(found, { top: 2 });
  assert.match(lines[0], /7 in 5 components \(advice\)/);
  assert.match(lines[1], /^ {2}src\/MenuButton\.vue:7 {2}menuButton closes itself/);
  assert.match(lines.at(-1), /and 5 more/);
});

test('the edit check says the same to an agent about to write it, in a component\'s script too', async () => {
  const { editCheckRun, editCheck } = await import('../lib/edit-check.mjs');
  const root = project({ '@floating-ui/dom': '^1.6.0' }, {
    '@floating-ui/dom': { 'package.json': JSON.stringify({ version: '1.6.0', types: 'index.d.ts' }), 'index.d.ts': 'export declare function computePosition(): void;' },
  });
  writeFileSync(join(root, 'ds-config.json'), '{}');
  const lit = `import { LitElement } from 'lit';\nclass AcmeTooltip extends LitElement {\n${PLACE}}\n`;
  const run = editCheckRun({ tool_name: 'Write', tool_input: { file_path: join(root, 'src', 'acme-tooltip.ts'), content: lit } }, { root, headOf: () => null });
  assert.deepEqual(run.found.map((f) => [f.kind, f.line]), [['own-behaviour', 5]]);
  assert.match(run.found[0].text, /^this places a panel beside its control by hand, and the project installs @floating-ui\/dom, whose computePosition does it: use it, or ask the person why this one is its own$/);
  const reason = editCheck({ tool_name: 'Write', tool_input: { file_path: join(root, 'src', 'acme-tooltip.ts'), content: lit } }, { root, headOf: () => null });
  assert.match(reason, /Use the library the project already installs, or ask the person why this one is its own/);
  assert.equal(editCheckRun({ tool_name: 'Write', tool_input: { file_path: join(root, 'src', 'util.ts'), content: PLACE } }, { root, headOf: () => null }), null, 'a script that is no component is not read');
  assert.deepEqual(editCheckRun({ tool_name: 'Write', tool_input: { file_path: join(root, 'src', 'acme-tooltip.ts'), content: lit } }, { root, headOf: () => lit }).found, [], 'only what the edit added');
  const vue = `<template><div/></template>\n<script setup>\n${PLACE}</script>\n`;
  assert.equal(editCheckRun({ tool_name: 'Write', tool_input: { file_path: join(root, 'src', 'Tip.vue'), content: vue } }, { root, headOf: () => null }).found.filter((f) => f.kind === 'own-behaviour').length, 1);
});
