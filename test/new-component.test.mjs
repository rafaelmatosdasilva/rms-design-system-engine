// A new component checked against the ones the system has, before it is signed off (new-component.mjs, sign-off.mjs,
// the guard, the second review, a Figma spec): the system's components that overlap it (the same parts, purpose or
// options) and the states its kind owes that it lacks, read alike in Vue, React, Angular and Web Components.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { makeFixture } from './helpers.mjs';
import { componentOfCode, componentOfModel, systemOfContracts, systemOfFigma, newComponentCheck, newComponentLines, newComponentSentence, rootTagOf, overlapsOf } from '../lib/new-component.mjs';
import { additionsOf, newComponentOf, readHeld, recordSignOff, readSignOffs } from '../lib/sign-off.mjs';
import { judge } from '../lib/guard.mjs';
import { reviewHeld } from '../lib/second-review.mjs';
import { KINDS } from '../lib/approvers.mjs';

// The system: an Alert that holds an Icon and a Button, a TextField with its states, two more fields, a Switch.
const CONTRACTS = [
  { name: 'Alert', description: 'Tells the person about a problem or a change, in a message box with an icon.', descriptionFrom: 'code', props: [{ name: 'tone', options: ['info', 'warning', 'danger'] }], relationships: { composesWith: ['Icon', 'Button'] }, source: { code: { file: 'src/components/Alert/Alert.vue' } } },
  { name: 'TextField', props: [{ name: 'size', options: ['s', 'm'] }], codeOnly: [{ name: 'disabled' }, { name: 'invalid' }, { name: 'readOnly' }], source: { code: { file: 'src/components/TextField/TextField.vue' } } },
  { name: 'DateField', props: [{ name: 'size', options: ['s', 'm'] }], codeOnly: [{ name: 'disabled' }, { name: 'invalid' }, { name: 'readOnly' }], source: { code: { file: 'src/components/DateField/DateField.vue' } } },
  { name: 'Icon', source: { code: { file: 'src/components/Icon/Icon.vue' } } },
  { name: 'Button', props: [{ name: 'variant', options: ['primary', 'secondary'] }], codeOnly: [{ name: 'disabled' }], source: { code: { file: 'src/components/Button/Button.vue' } } },
];
const SYSTEM = systemOfContracts(CONTRACTS);
const NAMES = CONTRACTS.map((c) => c.name);
const overlapping = (c) => newComponentCheck(c, SYSTEM).overlaps.filter((o) => !o.partOf).map((o) => `${o.component}:${o.by.join('+')}`);

// The same banner (an Icon, a Button, a tone of info or warning) in each framework.
const BANNER = {
  vue: ['src/components/Banner/Banner.vue', `<!-- Tells the person about a problem in a message box. -->
<template><div class="banner"><Icon /><p><slot /></p><Button>Close</Button></div></template>
<script setup>
defineProps({ tone: { type: String, default: 'info', validator: (v) => ['info', 'warning'].includes(v) } })
</script>
<style>.banner { display: flex; }</style>
`],
  react: ['src/components/Banner/Banner.tsx', `import { Icon } from '../Icon/Icon';
import { Button } from '../Button/Button';
/** Tells the person about a problem in a message box. */
export function Banner({ tone = 'info', children }: { tone?: 'info' | 'warning'; children?: React.ReactNode }) {
  return (<div className="banner"><Icon /><p>{children}</p><Button>Close</Button></div>);
}
`],
  angular: ['src/components/banner/banner.component.ts', `import { Component, Input } from '@angular/core';
/** Tells the person about a problem in a message box. */
@Component({ selector: 'acme-banner', template: \`<div class="banner"><acme-icon></acme-icon><p><ng-content></ng-content></p><acme-button>Close</acme-button></div>\` })
export class BannerComponent {
  @Input() tone: 'info' | 'warning' = 'info';
}
`],
  lit: ['src/components/banner/banner.ts', `import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
/** Tells the person about a problem in a message box. */
@customElement('acme-banner')
export class Banner extends LitElement {
  @property() tone: 'info' | 'warning' = 'info';
  render() { return html\`<div class="banner"><acme-icon></acme-icon><p><slot></slot></p><acme-button>Close</acme-button></div>\`; }
}
`],
  element: ['src/components/banner/banner.js', `/** Tells the person about a problem in a message box. */
export class Banner extends HTMLElement {
  static get observedAttributes() { return ['tone']; }
  connectedCallback() { this.innerHTML = \`<div class="banner"><acme-icon></acme-icon><p><slot></slot></p><acme-button>Close</acme-button></div>\`; }
}
customElements.define('acme-banner', Banner);
`],
};

for (const [fw, [file, text]] of Object.entries(BANNER)) {
  test(`a new ${fw} component that does what Alert does is shown beside Alert, by its parts and its purpose`, () => {
    const c = componentOfCode(file, text, { names: NAMES });
    assert.ok(c, 'the file defines a component');
    assert.equal(c.name, 'Banner');
    assert.deepEqual(c.holds.sort(), ['Button', 'Icon']);
    // A banner that holds a button is not a button: only its own root says what it is for.
    assert.ok(!c.says.includes('button'), c.says.join(','));
    const over = overlapping(c);
    assert.ok(over.some((o) => /^Alert:parts\+purpose/.test(o)), over.join(' '));
    assert.ok(!over.some((o) => o.startsWith('Button:')), over.join(' '));
  });
}

test('in the frameworks that say their options in the code, most of the same options are said too', () => {
  for (const fw of ['vue', 'react', 'angular', 'lit']) {
    const c = componentOfCode(...BANNER[fw], { names: NAMES });
    const alert = newComponentCheck(c, SYSTEM).overlaps.find((o) => o.component === 'Alert');
    assert.deepEqual(alert.options?.shared, ['tone=info', 'tone=warning'], fw);
  }
});

// A new field in each framework: TextField and DateField overlap it, and it owes an error state it lacks.
const FIELD = {
  vue: ['src/components/NumberField/NumberField.vue', `<template><input type="number" class="nf" :disabled="disabled" /></template>
<script setup>
defineProps({ size: { type: String, validator: (v) => ['s', 'm'].includes(v) }, disabled: Boolean })
</script>
`],
  react: ['src/components/NumberField/NumberField.tsx', `export function NumberField({ size = 's', disabled }: { size?: 's' | 'm'; disabled?: boolean }) {
  return <input type="number" className="nf" disabled={disabled} />;
}
`],
  angular: ['src/components/number-field/number-field.component.ts', `import { Component, Input } from '@angular/core';
@Component({ selector: 'acme-number-field', template: \`<input type="number" class="nf" [disabled]="disabled" />\` })
export class NumberFieldComponent {
  @Input() size: 's' | 'm' = 's';
  @Input() disabled = false;
}
`],
  lit: ['src/components/number-field/number-field.ts', `import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
@customElement('acme-number-field')
export class NumberField extends LitElement {
  @property() size: 's' | 'm' = 's';
  @property({ type: Boolean }) disabled = false;
  render() { return html\`<input type="number" class="nf" ?disabled=\${this.disabled} />\`; }
}
`],
};
for (const [fw, [file, text]] of Object.entries(FIELD)) {
  test(`a new ${fw} field is shown beside the system's fields, and the error state its kind owes is said missing`, () => {
    const c = componentOfCode(file, text, { names: NAMES });
    const check = newComponentCheck(c, SYSTEM);
    assert.equal(check.kind, 'field');
    const over = check.overlaps.map((o) => o.component);
    assert.ok(over.includes('TextField') && over.includes('DateField'), over.join(' '));
    // It has disabled: only what it lacks is said. The fields of the system have read-only too, most of them.
    assert.deepEqual(check.owed.map((o) => o.state).sort(), ['error', 'readonly']);
    assert.match(check.owed.find((o) => o.state === 'readonly').why, /2 of the system's 2 field components have one/);
    const lines = newComponentLines(check).join('\n');
    assert.match(lines, /States NumberField does not have that a field owes \(2\):[\s\S]*an error state: every field needs one/);
  });
}

test('a file that only places the system\'s components is a page, not a new component; nor is a test or a story', () => {
  assert.equal(componentOfCode('src/components/Demo/Demo.vue', '<template><Button>Go</Button></template>\n', { names: NAMES }), null);
  assert.equal(componentOfCode('src/components/Banner/Banner.stories.tsx', BANNER.react[1], { names: NAMES }), null);
  assert.equal(componentOfCode('src/components/Banner/Banner.test.tsx', BANNER.react[1], { names: NAMES }), null);
  assert.equal(rootTagOf(BANNER.vue[1]), '<div class="banner">');
});

test('a new component that reads as a part of another is said to be one, not a copy of it', () => {
  const system = systemOfContracts([{ name: 'tileList', relationships: { composesWith: ['tileListRow'] } }, { name: 'Icon' }]);
  const row = { name: 'tileListRow', from: 'code', purpose: '', says: [], holds: ['Icon'], props: {}, options: {}, states: [] };
  const check = newComponentCheck(row, system);
  assert.deepEqual(check.overlaps, [{ component: 'tileList', by: [], partOf: true }]);
  assert.match(newComponentLines(check)[0], /tileListRow reads as a part of tileList/);
  // Nothing in common: nothing said.
  assert.deepEqual(newComponentLines(newComponentCheck({ name: 'Spacer', from: 'code', purpose: '', says: [], holds: [], props: {}, options: {}, states: [] }, SYSTEM)), []);
});

test('a spec of a new component in Figma is checked the same way, the one it is built like named as such', () => {
  const model = { name: 'Notice', description: '', axes: [{ name: 'Tone', options: [{ name: 'info' }, { name: 'warning' }] }], properties: [], layers: { a: { path: 'Icon', of: 'Icon' }, b: { path: 'Close', of: 'Button' } } };
  const c = componentOfModel(model, { asked: 'tells the person about a problem in a message box', names: NAMES });
  assert.deepEqual(c.holds.sort(), ['Button', 'Icon']);
  const check = newComponentCheck(c, SYSTEM, { like: 'Alert' });
  const alert = check.overlaps.find((o) => o.component === 'Alert');
  assert.deepEqual(alert.by, ['parts', 'purpose', 'options']);
  assert.match(newComponentLines(check).join('\n'), /Alert, the one it is built like: the same parts \(Button · Icon\)/);
  // With no contracts, the system is read from the Figma capture: a Switch there, and a new toggle lacking its on state.
  const figma = systemOfFigma([{ name: 'Switch', axes: [{ name: 'State', options: [{ name: 'Default' }, { name: 'Disabled' }, { name: 'Checked' }] }], properties: [], layers: {} }]);
  const toggle = componentOfModel({ name: 'PowerSwitch', axes: [{ name: 'State', options: [{ name: 'Default' }, { name: 'Disabled' }] }], properties: [], layers: {} });
  const t = newComponentCheck(toggle, figma);
  assert.deepEqual(t.overlaps.map((o) => o.component), ['Switch']);
  assert.deepEqual(t.owed.map((o) => o.state), ['selected']);
});

// ── At the sign-off ──
const contractFiles = Object.fromEntries(CONTRACTS.map((c) => [`contracts/${c.name}.contract.json`, c]));
const project = () => makeFixture({ 'ds-config.json': {}, ...contractFiles, ...Object.fromEntries(CONTRACTS.map((c) => [c.source.code.file, '<template><div /></template>\n'])) });

test('a new component written where the system keeps its components is held for a sign-off, in each framework', () => {
  const root = project();
  for (const [fw, [file, text]] of Object.entries(BANNER)) {
    assert.deepEqual(additionsOf({ file, before: '', after: text, cfg: {}, root }), [{ kind: 'component', component: 'Banner', what: 'a new component, Banner' }], fw);
  }
  // Outside the components' folders (a product's page, a test), or an existing component edited: nothing new.
  assert.deepEqual(additionsOf({ file: 'app/pages/Banner.vue', before: '', after: BANNER.vue[1], cfg: {}, root }), []);
  assert.deepEqual(additionsOf({ file: 'src/components/Alert/Alert.vue', before: '<template><div /></template>\n', after: BANNER.vue[1], cfg: {}, root }), []);
  assert.ok(KINDS.includes('component'));
});

test('the guard holds it and tells the agent what overlaps it; the record keeps it, and the yes keeps what it knew', () => {
  const root = project();
  const [file, text] = BANNER.vue;
  const v = judge({ tool_name: 'Write', cwd: root, session_id: 'session-a', tool_input: { file_path: join(root, file), content: text } }, { cfg: {}, userText: 'add a banner component' });
  assert.equal(v.decision, 'deny');
  assert.match(v.reason, /adds to the design system itself \(a new component, Banner\)/);
  assert.match(v.reason, /Show the person, beside it, before they say yes: the system already has Alert \(the same parts, the same purpose, most of the same options\)/);
  const held = readHeld(root)['a new component, Banner'];
  assert.equal(held.kind, 'component');
  assert.deepEqual(held.check.overlaps.map((o) => o.component), ['Alert']);
  assert.equal(newComponentSentence(null), '');
  recordSignOff(root, { what: held.what, by: 'Sam Acme', author: held.author, check: held.check });
  assert.deepEqual(readSignOffs(root)[0].knew, { overlaps: ['Alert'], owed: [] });
  assert.deepEqual(newComponentOf({ root, cfg: {}, file, text }).overlaps.map((o) => o.component), ['Alert']);
});

test('a second agent review finds the overlap, so it never signs a duplicate off by itself', () => {
  const root = project();
  const [file, text] = FIELD.react;
  judge({ tool_name: 'Write', cwd: root, session_id: 'session-a', tool_input: { file_path: join(root, file), content: text } }, { cfg: {}, userText: 'add a number field' });
  const r = reviewHeld(root, { review: { second: 'agent-or-person' } }, 'a new component, NumberField', { env: { CLAUDE_CODE_SESSION_ID: 'session-b' } });
  assert.equal(r.of, 'edit');
  assert.ok(r.findings.some((f) => /NumberField overlaps the system's TextField \(the same purpose, most of the same options\)/.test(f)), r.findings.join('\n'));
  assert.ok(r.findings.some((f) => /NumberField has no error state/.test(f)), r.findings.join('\n'));
});
