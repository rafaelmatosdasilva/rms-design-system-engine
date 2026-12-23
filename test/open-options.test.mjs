// An option typed as any text in a component whose code only answers to a few values (open-options.mjs): the closed list
// is read from the code, in Vue, React, Angular and Web Components alike, and an option open on purpose is left alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openOptions, openOptionLines } from '../lib/open-options.mjs';
import { textComponentApi } from '../lib/component-source.mjs';

const comp = (file, text, more = {}) => ({ name: 'acmeChip', file, text, api: textComponentApi(file, text), ...more });
const found = (file, text, more, opts) => openOptions([comp(file, text, more)], opts).map((f) => [f.prop, f.type, f.values, f.fix]);
const NG = "import { Component, Input, input } from '@angular/core';\n";

test('Vue: the classes its styles have, a map it is looked up in, and how each way of writing props says the list', () => {
  assert.deepEqual(found('Chip.vue', `<template><b :class="['chip', \`chip--\${size}\`, { 'chip--off': off }]"><slot /></b></template>
<script setup>
defineProps({ size: { type: String, default: 'm' }, off: Boolean });
</script>
<style>.chip--s {} .chip--m {} .chip--l {} .chip--off {}</style>`),
  [['size', 'string', ['s', 'm', 'l'], "validator: (v) => ['s', 'm', 'l'].includes(v)"]], 'the class another prop writes whole is not one of its values');
  assert.deepEqual(found('Chip.vue', `<template><b :class="SIZES[size]" /></template>
<script setup lang="ts">
const SIZES = { sm: 'a', 'extra-large': 'b' };
defineProps<{ size?: string; label?: string }>();
</script>`), [['size', 'string', ['sm', 'extra-large'], "size: 'sm' | 'extra-large'"]]);
});

test('React: compared values and the default, and a plain JavaScript component with no type at all', () => {
  const [f] = openOptions([comp('Chip.tsx', `interface ChipProps { tone?: string; href?: string }
export function Chip({ tone = 'plain', href }: ChipProps) {
  const c = tone === 'loud' ? 'x' : tone === 'quiet' ? 'y' : 'z';
  return <a href={href} className={c} />;
}`, { stories: [{ text: "export const Shout = { args: { tone: 'shout' } };" }], figmaProps: { 'Tone': { variantOptions: ['plain', 'Loud', 'soft'] } } })]);
  assert.deepEqual([f.prop, f.values, f.line], ['tone', ['plain', 'loud', 'quiet'], 1]);
  assert.deepEqual(f.unanswered, [{ value: 'shout', from: 'a story' }, { value: 'soft', from: 'Figma' }]);
  assert.match(f.says, /shout \(a story\), soft \(Figma\) draw nothing of their own/);
  assert.deepEqual(found('Chip.jsx', "const S = { s: 'a', m: 'b' };\nexport function Chip({ size = 'm' }) { return <b className={S[size]} />; }"),
    [['size', 'untyped', ['s', 'm'], "size: PropTypes.oneOf(['s', 'm'])"]]);
});

test('Angular: an input and a signal input, by the class it builds and the attribute it writes', () => {
  assert.deepEqual(found('chip.component.ts', `${NG}@Component({ selector: 'acme-chip', template: \`<b [class]="'chip--' + size"></b>\`, styles: [\`.chip--s {} .chip--l {}\`] })
export class Chip { @Input() size = 's'; }`), [['size', 'string', ['s', 'l'], "size: 's' | 'l'"]]);
  assert.deepEqual(found('chip.component.ts', `${NG}@Component({ selector: 'acme-chip', template: \`<b [attr.data-size]="size()"></b>\`, styles: [\`[data-size='s'] {} [data-size='l'] {}\`] })
export class Chip { size = input<string>('s'); }`).map((f) => f.slice(0, 3)), [['size', 'string', ['s', 'l']]]);
});

test('Web Components: Lit by its host selectors, a plain element by its switch', () => {
  assert.deepEqual(found('chip.ts', `import { LitElement, html, css } from 'lit';
export class Chip extends LitElement {
  static styles = css\`:host([size='s']) {} :host([size='l']) {}\`;
  @property({ type: String, reflect: true }) size = 's';
  render() { return html\`<slot></slot>\`; }
}`), [['size', 'string', ['s', 'l'], "size: 's' | 'l'"]]);
  assert.deepEqual(found('chip.js', `class Chip extends HTMLElement {
  static observedAttributes = ['size'];
  get size() { return this.getAttribute('size') ?? 's'; }
  connectedCallback() { switch (this.size) { case 's': break; case 'l': break; } }
}
customElements.define('acme-chip', Chip);`), [['size', 'string', ['s', 'l'], "/** @type {'s' | 'l'} */"]]);
});

test('left alone: open on purpose, typed by a name, closed already, one value only, or kept with its reason', () => {
  const react = (type, body, opts) => found('Chip.tsx', `interface ChipProps { size?: ${type} }\nconst S = { s: 'a', m: 'b' };\nexport function Chip({ size = 'm' }: ChipProps) { return ${body}; }`, {}, opts);
  const looked = '<b className={S[size]} />';
  assert.equal(react('string', looked).length, 1);
  assert.deepEqual(react('ChipSize', looked), [], 'a named type may be the list');
  assert.deepEqual(react("'s' | 'm'", looked), []);
  assert.deepEqual(react('string', '<b className={S[size] ?? size} />'), [], 'what the map lacks is passed on');
  assert.deepEqual(react('string', '<b className={S[size]}>{size}</b>'), [], 'shown as text');
  assert.deepEqual(react('string', '<b className={S[size]} style={{ width: size }} />'), [], 'a measure');
  assert.deepEqual(react('string', '<input className={S[size]} size={size} />'), [], 'handed to a plain element');
  assert.deepEqual(react('string', "<b className={size === 's' ? 'x' : ''} />"), [], 'one value compared with is no list');
  assert.deepEqual(react('string', looked, { kept: { acmeChip: { freeInputs: { size: 'a theme adds its own' } } } }), []);
});

test('the run says each with where it is and what to write, and nothing when there is nothing', () => {
  assert.deepEqual(openOptionLines([]), []);
  const lines = openOptionLines(openOptions([comp('src/Chip.jsx', "const S = { s: 'a', m: 'b' };\nexport function Chip({ size = 'm' }) { return <b className={S[size]} />; }")]));
  assert.match(lines[0], /^1 option takes any text/);
  assert.match(lines[1], /acmeChip \(src\/Chip\.jsx:2\): size has no type, and the code answers only to s, m\. Write size: PropTypes/);
});
