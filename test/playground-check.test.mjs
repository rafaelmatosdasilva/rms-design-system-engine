// The Playground held to what its controls offer (playground-check.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playgroundFindings, playgroundLines } from '../lib/playground-check.mjs';

const CASES = [
  { label: 'default', props: { size: 's' }, markup: '<span class="chip s">Chip</span>' },
  { label: 'size l', props: { size: 'l' }, markup: '<span class="chip l">Chip</span>' },
];
const SIZE = { label: 'size', type: 'VARIANT', default: 's', options: [{ label: 's' }, { label: 'l' }] };

test('a control its build never drew cases for is left alone: the page sets it another way', () => {
  const tone = { label: 'tone', type: 'VARIANT', default: 'neutral', options: [{ label: 'neutral' }, { label: 'brand' }] };
  assert.deepEqual(playgroundFindings([{ name: 'chip', controls: [SIZE, tone], renders: CASES }]), []);
});

test('a text field and a control drawn only beside another prop are no option list to hold', () => {
  const label = { label: 'label', type: 'TEXT', default: 'Chip' };
  const align = { label: 'alignment', type: 'VARIANT', default: 'left', options: [{ label: 'left' }, { label: 'centre' }], onlyWith: [{ label: 'fullWidth', on: true }] };
  const renders = [...CASES, { label: 'centre', props: { size: 's', alignment: 'left', fullWidth: true }, markup: '<span class="chip s full">Chip</span>' }];
  assert.deepEqual(playgroundFindings([{ name: 'chip', controls: [SIZE, label, align], renders }]), []);
});

test("Figma's option and the code's value are one when only their case differs: Quiet drawn is quiet drawn", () => {
  const tone = { label: 'Tone', prop: 'tone', type: 'VARIANT', default: 'quiet', options: [{ label: 'quiet' }, { label: 'loud' }] };
  const drawn = (loud) => [{ label: 'default', props: { Tone: 'Quiet' }, markup: '<div class="tile tile--quiet"></div>' },
    { label: 'Tone=Loud', props: { Tone: 'Loud' }, markup: `<div class="tile tile--${loud}"></div>` }];
  assert.deepEqual(playgroundFindings([{ name: 'tile', controls: [tone], renders: drawn('loud') }]), []);
  const same = playgroundFindings([{ name: 'tile', controls: [tone], renders: drawn('quiet') }]);
  assert.deepEqual(same.map((f) => f.kind), ['same-drawing'], 'two options drawn alike are still said');
});

test('a component with no drawn cases is held only to its defaults', () => {
  assert.deepEqual(playgroundFindings([{ name: 'chip', controls: [{ ...SIZE, default: 'm' }] }]).map((f) => f.kind), ['default-not-option']);
});

test('what the build prints names the component, the control and why', () => {
  const f = playgroundFindings([{ name: 'chip', controls: [{ ...SIZE, options: [...SIZE.options, { label: 'xl' }] }], renders: CASES }]);
  assert.deepEqual(f.map((x) => [x.kind, x.component, x.control]), [['option-not-drawn', 'chip', 'size']]);
  assert.match(playgroundLines(f).join('\n'), /chip · size: its build drew s, l and never xl/);
  assert.deepEqual(playgroundLines([]), []);
});
