// The surfaces a system stacks on a page, read from its CSS by what each one is, whatever the system calls it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { depthLayers } from '../lib/depth-layers.mjs';

const said = (d) => d.layers.map((l) => `${l.role}:${l.name}`);

test('the same surfaces under other names are the same layers, in the usual order when the system gives none', () => {
  const one = depthLayers({ css: '.card{background:#fff}.header{background:#eee}.popover{background:#fff}.toast{background:#333}.modal{background:#fff}' });
  const two = depthLayers({ css: '.ac-Tile{background:#fff}.acme--masthead{background:#eee}.acme-flyout{background:#fff}.acme-snackbar{background:#333}.acme-dialog{background:#fff}' });
  assert.deepEqual(said(one), ['card:card', 'header:header', 'drop:popover', 'toast:toast', 'modal:modal']);
  assert.deepEqual(two.layers.map((l) => l.role), one.layers.map((l) => l.role));
});

test('the order is the system’s own where it has a z-index, a surface without one keeping its usual place', () => {
  const d = depthLayers({ css: '.card{background:#fff;z-index:1}.header{background:#eee;z-index:800}.popover{background:#fff;z-index:600}.toast{background:#333}.modal{background:#fff;z-index:900}' });
  assert.deepEqual(d.layers.map((l) => l.role), ['card', 'drop', 'header', 'toast', 'modal']);
  assert.equal(d.layers[0].z, null, 'one that orders a component’s own parts is no height on the page');
});

test('a system with no shadow has its layers all the same, and nothing its CSS does not say', () => {
  const d = depthLayers({ css: 'body{background:var(--page)}.modal{background:rgba(0,0,0,.5);z-index:900}.modal-container{background:var(--layer);border:1px solid var(--line)}.tile{background:var(--layer);box-shadow:none}' });
  assert.equal(d.page, 'var(--page)');
  assert.deepEqual(d.layers, [
    { role: 'card', name: 'tile', background: 'var(--layer)', radius: null, border: null, shadow: null, z: null },
    { role: 'modal', name: 'modal', background: 'var(--layer)', radius: null, border: '1px solid var(--line)', shadow: null, z: 900 },
  ], 'a dialog is its own surface, never the scrim behind it');
});

test('a surface is a component alone: never a state, a part, a screen size or one with no background', () => {
  assert.deepEqual(said(depthLayers({ css: '.modal:hover{background:red}.page .modal{background:red}.modal-title{background:red}@media (min-width:600px){.modal{background:red}}.toast{color:red}.menu{background:transparent}' })), []);
});

test('of two names for one layer, the one that is a component of the system', () => {
  const css = '.card{background:#fff}.tile{background:#eee}';
  assert.deepEqual(said(depthLayers({ css })), ['card:card']);
  assert.deepEqual(said(depthLayers({ css, components: ['Tile', 'Button'] })), ['card:tile']);
});

test('a component’s own styles said of itself count as its class does: Angular, Web Components and React or Vue modules', () => {
  const files = [
    { file: 'src/modal.component.css', text: ':host { background: #fff; z-index: 900 }' },
    { file: 'src/Toast.ts', text: 'static styles = css`:host { background: #333; }`;' },
    { file: 'src/Card.module.css', text: '.root { background: #fafafa }' },
  ];
  assert.deepEqual(said(depthLayers({ files })), ['card:card', 'toast:toast', 'modal:modal']);
});

test('a published web component keeps its sheet in its script, and its class has a letter for its kind', () => {
  const file = (name, css) => ({ file: `parts/components/${name}/${name}.js`, text: `import { unsafeCSS as p, LitElement as L } from "lit";\nconst k = '${css}';\nclass t extends L { static get styles() { return p(k.toString()); } }\ncustomElements.define("acme-${name}", t);\nexport { t as AcmeElement };\n` });
  const d = depthLayers({ files: [
    file('card', ':host{display:block}.acme-c-card{background:var(--surface);border-radius:8px;box-shadow:var(--acme-shadow-md)}'),
    file('dialog', '.acme-c-dialog{z-index:900}.acme-c-dialog__window{background:var(--surface);box-shadow:var(--acme-shadow-lg)}'),
    file('menu', '.acme-c-menu__panel{background:var(--surface);box-shadow:var(--acme-shadow-sm)}'),
  ], components: ['card', 'dialog', 'menu'] });
  assert.deepEqual(d.layers.map((l) => [l.role, l.name, l.background, l.shadow]), [['card', 'card', 'var(--surface)', 'var(--acme-shadow-md)'], ['drop', 'menu', 'var(--surface)', 'var(--acme-shadow-sm)'], ['modal', 'dialog', 'var(--surface)', 'var(--acme-shadow-lg)']]);
});
