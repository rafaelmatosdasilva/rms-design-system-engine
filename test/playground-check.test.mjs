// The Playground held to what its controls offer (playground-check.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playgroundFindings, playgroundLines, playgroundRead } from '../lib/playground-check.mjs';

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


test("a choice only the code offers that draws the same at rest is counted, never a fault, and Figma's own still is", () => {
  const flag = (label, more = {}) => ({ label, prop: label, type: 'BOOLEAN', default: false, fromCode: true, ...more });
  const renders = (label) => [{ label: 'default', props: { [label]: false }, markup: '<div class="tile"></div>' }, { label: `${label}=true`, props: { [label]: true }, markup: '<div class="tile"></div>' }];
  const shut = playgroundRead([{ name: 'tile', controls: [flag('closeOnPick')], renders: renders('closeOnPick') }]);
  assert.deepEqual(shut.findings.filter((f) => f.kind === 'same-drawing'), []);
  assert.match(playgroundLines(shut).join('\n'), /1 choice of the code's own draws the same at rest, no fault .*: closeOnPick\./);
  for (const more of [{ inFigma: true }, { showsPart: true }]) assert.equal(playgroundFindings([{ name: 'tile', controls: [flag('Shown', more)], renders: renders('Shown') }]).filter((f) => f.kind === 'same-drawing').length, 1);
});

test("two names the code keeps for one place are one choice of Figma's, and two of Figma's places drawn alike are not", () => {
  const place = { label: 'Place', prop: 'place', type: 'VARIANT', default: 'top-left', fromCode: true, inFigma: true, options: ['top-left', 'top-start', 'top-right'].map((label) => ({ label })) };
  const at = (v, m) => ({ label: `Place=${v}`, props: { Place: v }, markup: `<div class="${m}"></div>` });
  const c = { name: 'tile', controls: [place], renders: [at('top-left', 'a'), at('top-start', 'a'), at('top-right', 'b')], codeConnect: { props: [{ figma: 'Place', role: 'value', code: 'place', values: { Left: 'top-left', Right: 'top-right' } }] } };
  const defsOf = () => ({ 'Place#1:2': { type: 'VARIANT', variantOptions: ['Left', 'Right'] } });
  assert.deepEqual(playgroundFindings([c], { defsOf }).filter((f) => f.kind === 'same-drawing'), []);
  c.renders[2].markup = c.renders[0].markup;
  assert.match(playgroundFindings([c], { defsOf }).find((f) => f.kind === 'same-drawing').why, /^top-left and top-right draw/);
});
