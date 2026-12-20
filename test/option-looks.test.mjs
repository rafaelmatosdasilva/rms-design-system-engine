// What each option of a component's prop changes in the code (option-looks.mjs): an option that draws as another of
// its prop, or changes nothing where the option it starts on changes nothing, in Vue, React, Angular, Lit and a plain
// Web Component alike, and a prop the code may use for something its styles do not show left out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { optionLooks, optionWords } from '../lib/option-looks.mjs';
import { codeGrammarOf } from '../lib/code-grammar.mjs';

const SIZE = { size: { options: ['s', 'm', 'l', 'xl'], default: 'm' } };
const css = (extra = '') => [{ file: 'chip.css', text: `.chip { padding: var(--space-2); }
.chip--s { padding: var(--space-1); }
.chip--l { padding: var(--space-3); }
.chip--xl { padding: var(--space-3); }
${extra}` }];
const said = (text, styles = css(), props = SIZE, root = 'chip') => optionWords(optionLooks({ text, styles, props, root }));

test('Vue: a built class, an option alike another and one alike the option it starts on', () => {
  const vue = '<template><span :class="[\'chip\', `chip--${size}`]"><slot /></span></template>';
  assert.equal(said(vue), 'size xl draws like l');
  // m (the default) and s both set nothing: s changes nothing, as m.
  assert.equal(said(vue, [{ file: 'c.css', text: '.chip { padding: 8px; } .chip--l { padding: 12px; } .chip--xl { padding: 16px; }' }]), 'size s changes nothing, as m');
  // Every option its own: nothing to say.
  assert.equal(said(vue, css('.chip--xl { font-size: var(--text-l); }')), '');
});

test('React, Angular, Lit and a plain Web Component read their options the same way', () => {
  const react = 'export function Chip({ size = "m", children }) { return <span className={`chip chip--${size}`}>{children}</span>; }';
  assert.equal(said(react), 'size xl draws like l');
  const reactWhen = 'export function Chip({ size }) { return <span className={cx("chip", { "chip--s": size === "s", "chip--l": size === "l", "chip--xl": size === "xl" })} />; }';
  assert.equal(said(reactWhen), 'size xl draws like l');
  const angular = '@Component({ selector: "acme-chip", template: `<span class="chip" [class.chip--s]="size === \'s\'" [class.chip--l]="size === \'l\'" [class.chip--xl]="size === \'xl\'"><ng-content></ng-content></span>` }) export class ChipComponent { @Input() size = "m"; }';
  assert.equal(said(angular), 'size xl draws like l');
  // Angular's attribute on its own element is what its styles select, never a value passed on.
  const angularAttr = '@Component({ selector: "acme-chip", template: `<span class="chip" [attr.data-size]="size"><ng-content></ng-content></span>` }) export class ChipComponent { @Input() size = "m"; }';
  const data = [{ file: 'chip.css', text: '.chip { padding: 8px; } .chip[data-size="s"] { padding: 4px; } .chip[data-size="l"] { padding: 12px; } .chip[data-size="xl"] { padding: 12px; }' }];
  assert.equal(said(angularAttr, data), 'size xl draws like l');
  // Lit and a plain custom element: the attribute the styles select, through :host.
  const host = [{ file: 'chip.ts', text: ':host { padding: var(--space-2); } :host([size="l"]) { padding: var(--space-3); } :host([size="xl"]) { padding: var(--space-3); } :host([size="s"]) { padding: var(--space-1); }' }];
  const lit = 'class AcmeChip extends LitElement { @property({ reflect: true }) size = "m"; render() { return html`<slot></slot>`; } }';
  assert.equal(said(lit, host, SIZE, 'acme-chip'), 'size xl draws like l');
  const plain = 'class AcmeChip extends HTMLElement { static observedAttributes = ["size"]; }';
  assert.equal(said(plain, host, SIZE, 'acme-chip'), 'size xl draws like l');
});

test('a prop the code may use beyond its styles, or no option of which sets anything, is left out', () => {
  // Passed on to an icon, a part shown for one option, compared for something else, realised where this cannot read.
  assert.deepEqual(optionLooks({ text: '<template><span :class="`chip--${size}`"><Icon :size="size" /></span></template>', styles: css(), props: SIZE, root: 'chip' }), []);
  assert.deepEqual(optionLooks({ text: '<template><span :class="`chip--${size}`"><b v-if="size === \'xl\'">!</b></span></template>', styles: css(), props: SIZE, root: 'chip' }), []);
  assert.deepEqual(optionLooks({ text: 'const gap = size === "xl" ? 8 : 4; <span className={`chip--${size}`} />', styles: css(), props: SIZE, root: 'chip' }), []);
  assert.deepEqual(optionLooks({ text: '<span className={`chip--${size}`} />', styles: [{ file: 'c.css', text: '.chip { padding: 8px; }' }], props: SIZE, root: 'chip' }), []);
  // In another media query, the two are not alike.
  assert.equal(said('<span className={`chip chip--${size}`} />', css('@media (min-width: 600px) { .chip--xl { padding: var(--space-4); } }')), '');
});

test('the code grammar judges it with three components or more, a component it cannot read left out', () => {
  const comp = (name, xl) => ({ name, file: `src/${name}.vue`, root: name, text: `<template><span :class="['${name}', \`${name}--\${size}\`]"><slot /></span></template>`,
    styles: [{ file: `src/${name}.css`, text: `.${name} { padding: 8px; } .${name}--s { padding: 4px; } .${name}--l { padding: 12px; } .${name}--xl { padding: ${xl}; }` }],
    api: { props: { size: { type: "'s' | 'm' | 'l' | 'xl'", options: ['s', 'm', 'l', 'xl'], default: 'm' } } } });
  const g = codeGrammarOf({ components: [comp('chip', '16px'), comp('tag', '16px'), comp('badge', '12px')] });
  const r = g.code.rules.find((x) => x.id === 'code-option-changes-something');
  assert.deepEqual(r.toFix, [{ component: 'badge', value: 'size xl draws like l', prop: 'size' }]);
  assert.equal(r.of, 3);
});
