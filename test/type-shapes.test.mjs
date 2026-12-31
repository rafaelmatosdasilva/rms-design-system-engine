// What a prop's own type says it takes, read the same in every framework, and nothing where it is not known.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shapeOf } from '../lib/type-shapes.mjs';

const TYPES = `
export interface Series {
  /** Its name. */
  name: string;
  points: (number | null)[];
  /** @deprecated use name */
  title?: string;
}
export interface PlotData { days: string[]; series: Series[]; }
type Pick = string | { label: string; value: string; on?: boolean } | { group: string; picks: Pick[] };
`;

test('the fields of an object and of a list in it, a deprecated one left out', () => {
  assert.equal(shapeOf('data', `${TYPES}\nexport declare class Plot { data: PlotData; }`), '{ days: list of text, series: list of { name: text, points: list of (number or null) } }');
});

test('each shape a list takes is said, one that holds itself is not followed for ever', () => {
  assert.equal(shapeOf('items', `${TYPES}\ndeclare class Chooser { items: Pick[]; }`), 'list of (text or { label: text, value: text, on?: true or false } or { group: text, picks: list of Pick })');
});

for (const [name, code] of [
  ['React', `${TYPES}\nexport function Plot({ data }: { data: PlotData; quiet?: boolean }) { return null }`],
  ['React, a props type', `${TYPES}\ninterface PlotProps {\n  quiet?: boolean\n  data: PlotData\n}`],
  ['Vue, by type', `<script setup lang="ts">\n${TYPES}\nconst props = defineProps<{ quiet?: boolean; data: PlotData }>()\n</script>`],
  ['Vue, by value', `${TYPES}\nconst props = defineProps({ data: { type: Object as PropType<PlotData>, required: true } })`],
  ['Angular, a decorator', `${TYPES}\nexport class Plot {\n  @Input() data!: PlotData;\n}`],
  ['Angular, a signal', `${TYPES}\nexport class Plot {\n  data = input.required<PlotData>();\n}`],
  ['a web component', `${TYPES}\nexport class Plot extends LitElement {\n  @property({ type: Object }) data: PlotData = { days: [], series: [] };\n}`],
]) test(`read in ${name}`, () => assert.match(shapeOf('data', code) ?? '', /^\{ days: list of text, series: list of \{ name: text/));

test('a type from another file is read there', () => {
  const read = (from) => (from === './types' ? TYPES : null);
  assert.match(shapeOf('data', "import type { PlotData as D } from './types';\ndeclare class Plot { data: D; }", { read }), /^\{ days/);
});

test('nothing is said where the type names no fields, or is not found', () => {
  for (const c of ['class A { data: string; }', 'class A { data: string[]; }', 'class A { data: Elsewhere; }', 'class A { data: () => void; }', 'class A { other: { a: string }; }', '{ data: { type: Object } }']) assert.equal(shapeOf('data', c), null, c);
});
