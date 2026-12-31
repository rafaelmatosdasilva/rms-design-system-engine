// What a component does with an option it takes: never read, only read out, or drawn. And the names an icon table holds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { propUse, unreadByAll, iconNamesIn } from '../lib/prop-use.mjs';
import { checkPage, pageSystem, usageCards } from '../lib/page-check.mjs';
import { tempDir } from './helpers.mjs';

const cls = (body, props = '') => `class S extends Base {\n constructor() { super(...arguments), this.label = "Label", this.count = 0; }\n ${body}\n}\n${props}`;
const PROPS = 'o([p({ type: Number })], S.prototype, "value"); o([p()], S.prototype, "label"); o([p()], S.prototype, "count");';
const none = { list: [], stops: null };

test('an option the class never reads is unread, one it draws is not', () => {
  const t = cls('typed(e) { const d = e.target; d.value = d.value.trim(); this.count = d.value; }\n render() { return html`<span aria-label=${this.label}></span><b>${this.count}</b>`; }', PROPS);
  assert.equal(propUse(t, 'value', none), 'unread', 'the value of an input inside it is another one');
  assert.equal(propUse(t, 'count', none), null);
  assert.equal(propUse(t, 'label', none), 'spoken');
});

test('an option read some other way is left alone', () => {
  const draw = 'render() { return html`<b>${this.count}</b>`; }';
  assert.equal(propUse(cls(draw, PROPS), 'value', { list: [], stops: 'it extends Mixed(Base)' }), null, 'a class that was not found may read it');
  assert.equal(propUse(cls(draw, PROPS), 'value', { list: [{ text: 'class Base { sync() { send(this.value); } }' }], stops: null }), null, 'read by the class it extends');
  for (const body of ['a(k) { return this[k]; }', 'a() { const { value } = this; }', 'updated(c) { if (c.has("value")) go(); }', 'a() { send(this); }\n b(x) { return x.value; }'])
    assert.equal(propUse(cls(`${body}\n ${draw}`, PROPS), 'value', none), null, body);
  assert.equal(propUse(cls(`${draw}\n static styles = css\`:host([value]) { color: red }\``, PROPS), 'value', none), null, 'its styles look at the attribute');
});

test('a label only a screen reader is given is said in every framework, one that is also drawn is not', () => {
  assert.equal(propUse('<script setup>defineProps({ label: String })</script>\n<template><div :aria-label="label"><i/></div></template>', 'label'), 'spoken');
  assert.equal(propUse('<script setup>defineProps({ label: String })</script>\n<template><div :aria-label="label">{{ label }}</div></template>', 'label'), null);
  assert.equal(propUse('export function Bar({ label }) { return <div aria-label={label}><i/></div>; }', 'label'), 'spoken');
  assert.equal(propUse('export function Bar({ label }) { return <div aria-label={label}>{label}</div>; }', 'label'), null);
  assert.equal(propUse('@Component({})\nexport class Bar {}\n<template><div [attr.aria-label]="label"></div></template>', 'label'), 'spoken');
});

test('an option another component reads for it is not unread', () => {
  const tab = { tag: 'acme-tab', text: 'class T extends B {}', unread: ['label', 'tone'] };
  assert.deepEqual(unreadByAll({ tab, tabs: { tag: 'acme-tabs', text: 'this.querySelectorAll("acme-tab").map((t) => t.label)' } }), { tab: ['tone'] });
  assert.deepEqual(unreadByAll({ tab, card: { tag: 'acme-card', text: 'x.label' } }), { tab: ['label', 'tone'] }, 'one that never names it says nothing of it');
});

test('the names of an icon table are read, a short list is not one', () => {
  const eight = ['add', 'bell', 'close', 'delta-up', 'edit', 'flag', 'globe', 'home'];
  assert.deepEqual(iconNamesIn(`new Map([${eight.map((n, i) => `["${n}", v${i}]`).join(', ')}])`), eight);
  assert.deepEqual(iconNamesIn(`const icons = { ${eight.map((n) => `'${n}': Icon`).join(', ')} };`), eight);
  assert.deepEqual(iconNamesIn('const icons = { add: AddIcon, close: CloseIcon, somethingElse: Something };'), []);
});

test('the card says it, and a page that gives an unread option is warned with the options that work', async () => {
  const root = tempDir(), put = (f, t) => { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), t); };
  put('package.json', '{"name":"acme"}');
  put('src/components/stepper/stepper.ts', `import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
@customElement('acme-stepper')
export class AcmeStepper extends LitElement {
  @property({ type: Number }) value = 0;
  @property({ type: Number }) count = 0;
  @property() label = 'Amount';
  render() { return html\`<div aria-label=\${this.label}><b>\${this.count}</b></div>\`; }
}
`);
  const page = await pageSystem(root, { components: { dir: 'src/components' } });
  const [name] = Object.keys(page.components);
  assert.ok(name, 'the component is read');
  const card = usageCards(page, [name]).join('\n');
  assert.match(card, /value number[^·]*never reads it/);
  assert.match(card, /label \w+[^·]*read out by screen readers, never drawn/);
  assert.doesNotMatch(card, /count number[^·]*never/);
  const r = checkPage('p.html', '<!doctype html><html lang="en"><head><title>x</title></head><body><acme-stepper value="2"></acme-stepper></body></html>', page);
  const said = r.findings.filter((f) => /never reads it/.test(f.message));
  assert.equal(said.length, 1);
  assert.match(said[0].message, /count/);
});

test('a picture that is still to come has its place on the page and is no gap', async () => {
  const root = tempDir();
  writeFileSync(join(root, 'package.json'), '{"name":"acme"}');
  const page = await pageSystem(root, {}, { components: {} });
  const of = (inside) => checkPage('p.html', `<!doctype html><html lang="en"><head><title>x</title></head><body>${inside}</body></html>`, page);
  const good = of('<div data-to-come="a picture of the harbour"></div>');
  assert.deepEqual([good.findings.filter((f) => f.level === 'error').length, good.gaps.length], [0, 0]);
  assert.match(of('<div data-to-come></div>').findings.map((f) => f.message).join('\n'), /names nothing/);
});
