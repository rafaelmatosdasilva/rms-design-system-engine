// Decisions that stay true (decision-reasons.mjs), followed (choices-followed.mjs) and without contradiction
// (decision-conflicts.mjs), each measured on what the project has and never guessed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reasonFacts, lapsedReasons } from '../lib/decision-reasons.mjs';
import { notFollowed, editChoices, chosenEdits } from '../lib/choices-followed.mjs';
import { conflicts } from '../lib/decision-conflicts.mjs';
import { measuresFrom, declarations } from '../lib/decision-measures.mjs';

const facts = {
  components: {
    Chip: { file: 'src/Chip.vue', props: { size: { options: ['small', 'large'], from: 'the code' }, tone: { options: ['neutral', 'brand'], from: 'the code' } }, slots: [] },
    Card: { file: 'src/Card.vue', props: {}, slots: [] }, Toolbar: { file: 'src/Toolbar.vue', props: {}, slots: [] },
  },
  tokens: new Set(['text/primary/color', 'text/subtle/color', 'surface/page/color', 'chip/height', 'gap/s']),
  text: '.a { color: var(--text-subtle-color) }',
};
const SIDE = {
  vars: { color: { light: { 'text/primary/color': '#111111', 'text/subtle/color': '#767676', 'surface/page/color': '#ffffff' }, dark: { 'text/primary/color': '#ffffff', 'text/subtle/color': '#555555', 'surface/page/color': '#000000' } }, sizing: { 'chip/height': '24px', 'gap/s': '4px' } },
  structure: { Chip: { h: 24, colors: { text: { token: 'text/subtle/color' }, fill: { token: 'surface/page/color' } } } },
  figmaProps: { Chip: { properties: { 'size#1:2': { type: 'VARIANT', defaultValue: 'Small', variantOptions: ['Small', 'Large'] } } } },
  api: { Chip: { file: 'src/Chip.vue', props: { size: { options: ['small', 'large'], default: 'small' } } }, Card: { file: 'src/Card.vue', props: {} }, Toolbar: { file: 'src/Toolbar.vue', props: {} } },
  nesting: { Card: { contains: { Chip: 1 } } },
  styles: (n) => (n === 'Chip' ? [{ file: 'src/Chip.vue', text: '.chip { color: var(--text-subtle-color); height: 24px; }\n.chip--large { height: 32px; }\n.chip:hover { color: var(--text-primary-color); }' }] : []),
  classesOf: (n) => [n.toLowerCase()],
  text: facts.text,
};
const m = (over = {}) => measuresFrom({ ...SIDE, ...over });
const view = (...d) => ({ all: d.map((x, i) => ({ key: `d${i}`, kind: 'record', reads: 'choice', status: 'holds', component: null, what: x.title, ruledOut: [], why: 'x', by: 'Design lead', at: '2026-09-01', ...x })) });
const facs = (d) => reasonFacts(view(d).all[0], facts).map((f) => [f.kind, f.is, f.value]);

test('the fact in a reason is read with what the sentence says of the number', () => {
  const why = (w, component = 'Chip') => facs({ title: 'Keep it', component, why: w });
  assert.deepEqual(why('the contrast is only 3.2:1'), [['contrast', 'most', 3.2]]);
  assert.deepEqual(why('it clears 4.5:1 on every surface'), [['contrast', 'least', 4.5]]);
  assert.deepEqual(why('it fails 4.5:1'), [['contrast', 'below', 4.5]]);
  assert.deepEqual(why('the touch target is 24px'), [['size', 'is', 24]]);
  assert.deepEqual(why('no product uses it'), [['uses', 'is', 0]]);
  assert.deepEqual(why('only two products use it'), [['uses', 'most', 2]]);
  assert.deepEqual(why('three products use it'), [['uses', 'least', 3]]);
  assert.deepEqual(why('people asked for it in 2025'), []);
});

test('a reason is measured again, and one that stopped being true says the number then and now', () => {
  const run = (d, over) => lapsedReasons(view(d), facts, m(over));
  const c = run({ title: 'Never use text/subtle/color', component: 'Chip', why: 'text/subtle/color is only 3.2:1 on surface/page/color' });
  // The worst mode is what a reader meets: #555555 on black is 2.82:1, so at most 3.2:1 is still so.
  assert.deepEqual([c.found.length, c.measured], [0, 1]);
  const raised = run({ title: 'Never use text/subtle/color', component: 'Chip', why: 'text/subtle/color is only 3.2:1 on surface/page/color' }, { vars: { ...SIDE.vars, color: { light: SIDE.vars.color.light } } });
  assert.equal(raised.found.length, 1);
  assert.match(raised.found[0].what, /rests on at most 3\.2:1, and it is 4\.54:1 now \(text\/subtle\/color on surface\/page\/color, light\)/);
  assert.equal(run({ title: 'Keep the Chip small', component: 'Chip', why: 'its height is 24px' }).found.length, 0);
  assert.match(run({ title: 'Keep the Chip small', component: 'Chip', why: 'its height is 20px' }).found[0].what, /rests on 20px, and it is 24px now \(the height of Chip in Figma\)/);
});

test('uses are counted in the products, in Vue, React, Angular and Web Components, and a prototype is not a product', () => {
  const files = [
    { file: 'shop/A.vue', text: '<Chip :size="\'large\'" />', productName: 'Shop' },
    { file: 'desk/B.tsx', text: 'export const B = () => <Chip size="large" />', productName: 'Desk' },
    { file: 'try/C.vue', text: '<Chip size="large" />', prototype: 'try' },
  ];
  const d = { title: 'Remove the Large size', component: 'Chip', why: 'no product uses it' };
  const x = lapsedReasons(view(d), facts, m({ files }));
  assert.equal(x.found.length, 1);
  assert.match(x.found[0].what, /rests on 0 products, and it is 2 products now \(Chip with size large, in Shop · Desk\)/);
  assert.equal(lapsedReasons(view(d), facts, m({ files: files.slice(2) })).found.length, 0);
  for (const [file, text] of [['a.component.html', '<acme-chip [size]="\'large\'"></acme-chip>'], ['b.ts', 'html`<acme-chip size="large"></acme-chip>`']]) assert.equal(lapsedReasons(view(d), facts, m({ files: [{ file, text, productName: 'Shop' }] })).found.length, 1, file);
});

test('a number nobody can measure here is not checkable, and never guessed', () => {
  const x = lapsedReasons(view({ title: 'Keep the Card plain', component: 'Card', why: 'its height is 40px' }), facts, m());
  assert.deepEqual([x.found.length, x.measured, x.unread.length], [0, 0, 1]);
  assert.equal(x.unread[0].text, '40px');
});

test('a choice Figma or the code does not follow says who made it and where', () => {
  const run = (d, over) => notFollowed(view(d), facts, m(over)).map((f) => f.short);
  assert.deepEqual(run({ title: 'Use text/primary/color for the text', component: 'Chip' }), ['Figma uses `text/subtle/color` · the code uses `--text-subtle-color`']);
  assert.deepEqual(run({ title: 'Use text/subtle/color for the text', component: 'Chip' }), []);
  assert.deepEqual(run({ title: 'The default size is Large', component: 'Chip' }), ['Figma starts at `Small` · the code starts at `small`']);
  assert.deepEqual(run({ title: 'The height is 32px', component: 'Chip' }), ['Figma is 24px · the code is 24px'], 'a size at rest, never one of its options');
  assert.match(notFollowed(view({ title: 'The default size is Large', component: 'Chip' }), facts, m())[0].what, /Design lead/);
  assert.deepEqual(run({ title: 'Never put a Chip inside a Card', component: 'Card' }), ['the code puts Chip inside Card']);
  // Replaced, or about nothing the system has: silent.
  assert.deepEqual(run({ title: 'Keep it calm', component: 'Chip' }), []);
});

test('a component\'s styles are read at rest only, in nested rules and @layer too', () => {
  const css = '@layer base {\n  .chip {\n    color: var(--a);\n    &:hover { color: var(--b); }\n    @media (min-width: 600px) { color: var(--c); }\n  }\n}\n:host { height: 24px }';
  assert.deepEqual(declarations(css).map((d) => [d.value, d.line]), [['var(--a)', 3], ['var(--b)', 4], ['var(--c)', 5], ['24px', 8]]);
  const x = measuresFrom({ styles: () => [{ file: 'a.css', text: css }], classesOf: () => ['chip'] }).code('Chip');
  assert.deepEqual([x.slots.text, x.sizes.height], [['--a'], [24]]);
});

test('an edit that gives a chosen slot another token is told, and one elsewhere is not', () => {
  const v = view({ title: 'Use text/primary/color for the text', component: 'Chip' });
  const choices = editChoices(v, facts, m());
  const sfc = (css) => `<template><i class="chip" /></template>\n<style>\n${css}\n</style>`;
  const run = (css) => chosenEdits(css.split('\n'), sfc(css), 'src/Chip.vue', choices, m().sameToken);
  assert.match(run('.chip {\n  color: var(--text-subtle-color);\n}')[0].text, /Chip's text gets --text-subtle-color, and .*Design lead.* chose `text\/primary\/color`/);
  assert.deepEqual(run('.chip {\n  color: var(--text-primary-color);\n}'), []);
  assert.deepEqual(run('.chip:hover {\n  color: var(--text-subtle-color);\n}'), []);
});

test('two decisions in force that contradict are shown together, and an exception that says its place is not one', () => {
  const run = (...d) => conflicts(view(...d), facts);
  const a = { title: 'Use the Large size', component: 'Chip', at: '2026-08-01' }, b = { title: 'Never use the Large size', component: 'Chip', by: 'QA' };
  const x = run(a, b);
  assert.equal(x.length, 1);
  assert.match(x[0].what, /Design lead/); assert.match(x[0].what, /QA/);
  assert.equal(run(a, { ...b, title: 'Never use the Large size below 600px' }).length, 0);
  assert.equal(run({ title: 'Use text/primary/color for the text', component: 'Chip' }, { title: 'Use text/subtle/color for the text', component: 'Chip' }).length, 1);
  assert.equal(run({ title: 'Use text/primary/color for the text', component: 'Chip' }, { title: 'Use text/subtle/color for the text', component: 'Card' }).length, 0);
});

test('a decision with another against it, or an exception to it, is not held against the system', () => {
  const never = { title: 'Never use the Large size', component: 'Chip' };
  assert.equal(notFollowed(view(never), facts, m()).length, 1);
  assert.equal(notFollowed(view(never, { title: 'Use the Large size below 600px', component: 'Chip' }), facts, m()).length, 0);
});

test('a size the decision chose is not also its reason, and a record\'s context is read for its reasons', () => {
  assert.deepEqual(facs({ title: 'The height is 32px', component: 'Chip', why: 'Its height is 32px.' }), []);
  assert.deepEqual(facs({ title: 'Keep it', component: 'Chip', why: 'Keep it.', context: 'People missed it.\nIts height is 20px.' }), [['size', 'is', 20]]);
});
