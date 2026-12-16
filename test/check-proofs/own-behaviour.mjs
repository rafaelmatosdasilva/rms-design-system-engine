// Lint your codebase rules: behaviour a component writes by hand that a library the project installs gives
// (own-behaviour.mjs). Each is planted in a component beside a clean one that uses the library, with the library listed.
import { behaviourFindings } from '../../lib/own-behaviour.mjs';

const LIBS = [
  { pkg: 'focus-trap', entry: '', name: 'createFocusTrap', kind: 'own-focus-trap', frameworks: null },
  { pkg: '@vueuse/core', entry: '', name: 'onClickOutside', kind: 'own-outside-click', frameworks: ['vue'] },
  { pkg: '@floating-ui/dom', entry: '', name: 'computePosition', kind: 'own-anchor-position', frameworks: null },
  { pkg: '@angular/cdk', entry: 'a11y', name: 'FocusKeyManager', kind: 'own-arrow-keys', frameworks: ['angular'] },
];
const vue = (script) => [{ name: 'acmeMenu', file: 'src/AcmeMenu.vue', text: `<template><div ref="root"/></template>\n<script setup>\n${script}\n</script>` }];
const ng = (body) => [{ name: 'acmeList', file: 'src/acme-list.component.ts', text: `@Component({ selector: 'acme-list' })\nexport class AcmeList {\n${body}\n}` }];

export const proofs = {
  'own-behaviour.mjs:own-focus-trap': {
    planted: () => behaviourFindings(vue("function onKey(e) {\n  if (e.key === 'Tab') {\n    const all = panel.querySelectorAll('button, [tabindex]');\n    if (e.shiftKey) all[all.length - 1].focus();\n  }\n}"), LIBS),
    clean: () => behaviourFindings(vue("import { createFocusTrap } from 'focus-trap';\nconst trap = createFocusTrap(panel);"), LIBS),
  },
  'own-behaviour.mjs:own-outside-click': {
    planted: () => behaviourFindings(vue("document.addEventListener('click', (e) => { if (!root.value.contains(e.target)) close(); });"), LIBS),
    clean: () => behaviourFindings(vue("import { onClickOutside } from '@vueuse/core';\nonClickOutside(root, close);"), LIBS),
  },
  'own-behaviour.mjs:own-anchor-position': {
    planted: () => behaviourFindings(vue("const rect = anchor.getBoundingClientRect();\npanel.style.left = rect.left + 'px';"), LIBS),
    clean: () => behaviourFindings(vue("import { computePosition } from '@floating-ui/dom';\ncomputePosition(anchor, panel);"), LIBS),
  },
  'own-behaviour.mjs:own-arrow-keys': {
    planted: () => behaviourFindings(ng("onKey(e) {\n  if (e.key === 'ArrowDown') this.index++;\n  if (e.key === 'ArrowUp') this.index--;\n  this.items[this.index].focus();\n}"), LIBS),
    clean: () => behaviourFindings(ng("keys = new FocusKeyManager(this.items).withWrap();\nonKey(e) { this.keys.onKeydown(e); }"), LIBS),
  },
};
