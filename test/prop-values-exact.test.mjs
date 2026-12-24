//, the owner's rule: a prop value is in parity only when its name is exactly the same on both sides.
// "L" and "large", or "Large" and "large", still fail; the finding only adds which code value it most likely is.
// The same holds for a prop's own name: Figma "Size" and code "size" are two names, and the finding shows the
// letters that differ.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runGate, tempDir } from './helpers.mjs';
import { counterpart, rejectedNames, rightFor } from '../lib/prop-vocabulary.mjs';

const GATE = 'component-prop-check.mjs';
const project = (figmaOptions, codeUnion, { figmaProp = 'size', codeProp = 'size' } = {}) => ({
  'ds-config.json': { paths: { snapshotVars: 'figma-vars.snapshot.json' }, componentSrcDirs: ['src'] },
  'figma-component-props.snapshot.json': { Tag: { properties: { [figmaProp]: { type: 'VARIANT', defaultValue: figmaOptions[0], variantOptions: figmaOptions } } } },
  'src/Tag.vue': `<script setup lang="ts">\ndefineProps<{ ${codeProp}?: ${codeUnion.map((v) => `'${v}'`).join(' | ')} }>()\n</script>\n<template><span class="tag"></span></template>\n`,
});

test('the same name on both sides passes', () => {
  const { code, out } = runGate(GATE, project(['small', 'large'], ['small', 'large']));
  assert.equal(code, 0, out);
});

test('a value named differently fails, with the code value it corresponds to as a hint', () => {
  const { code, out } = runGate(GATE, project(['S', 'L'], ['small', 'large']));
  assert.equal(code, 1, out);
  assert.match(out, /Tag\/size: code prop "size" is missing Figma variant option\(s\) "S" \(the code likely names it "small"\), "L" \(the code likely names it "large"\)/);
});

test('the code\'s values are read as written, so Primary matches Primary', () => {
  const { code, out } = runGate(GATE, project(['Primary', 'Secondary'], ['Primary', 'Secondary']));
  assert.equal(code, 0, out);
});

test('letter case is part of the name', () => {
  const { code, out } = runGate(GATE, project(['Small', 'Large'], ['small', 'large']));
  assert.equal(code, 1, out);
  assert.match(out, /"Large" \(the code writes it "large"\)/);
});

test('a prop name that differs only in letter case fails, and the finding shows the letters', () => {
  const { code, out } = runGate(GATE, project(['small', 'large'], ['small', 'large'], { figmaProp: 'Size' }));
  assert.equal(code, 1, out);
  assert.match(out, /❌ NAME      1/);
  assert.match(out, /Tag\/Size: the code names it "size" \(letter case S → s\)/);
  const two = runGate(GATE, project(['small'], ['small'], { figmaProp: 'Is Open', codeProp: 'isOpen' }));
  assert.match(two.out, /Tag\/Is Open: the code names it "isOpen" \(letter case I → i; spaces or separators\)/);
});

test('a Figma instance swap realized as a code slot follows the same rule: the slot name as written', () => {
  const slotProject = (figmaProp, slotName) => ({
    'ds-config.json': { paths: { snapshotVars: 'figma-vars.snapshot.json' }, componentSrcDirs: ['src'] },
    'figma-component-props.snapshot.json': { Tag: { properties: { [`${figmaProp}#1:2`]: { type: 'INSTANCE_SWAP', defaultValue: '9:9' } } } },
    'src/Tag.vue': `<template><span class="tag"><slot name="${slotName}" /></span></template>\n`,
  });
  const exact = runGate(GATE, slotProject('leadingIcon', 'leadingIcon'));
  assert.equal(exact.code, 0, exact.out);
  const differs = runGate(GATE, slotProject('Leading Icon', 'leadingIcon'));
  assert.equal(differs.code, 1, differs.out);
  assert.match(differs.out, /Tag\/Leading Icon: the code names its slot "leadingIcon" \(letter case L → l; spaces or separators\)/);
});

test('the vocabulary: counterparts by meaning, never for the same name; rejected names never include a right one', () => {
  assert.equal(counterpart('L', ['small', 'large']), 'large');
  assert.equal(counterpart('Error', ['danger', 'info']), 'danger');
  assert.equal(counterpart('large', ['small', 'large']), null);   // the same name is not a counterpart
  assert.equal(counterpart('purple', ['danger']), null);
  const r = rejectedNames({ figma: ['M', 'L'], code: ['medium', 'large'] });
  assert.equal(r.M, 'medium'); assert.equal(r.lg, 'large');
  assert.ok(!('large' in r) && !('medium' in r));
  assert.equal(rightFor(r, 'LG'), 'large');
});

// A React component's destructured props, every one of them: `{ children, label, … }` used to lose every prop that
// followed a plain one, because each match took the comma the next one starts with.
const reactProject = (authored) => ({
  'ds-config.json': { paths: { snapshotVars: 'figma-vars.snapshot.json' }, componentSrcDirs: ['src'] },
  'figma-component-props.snapshot.json': { Button: { properties: {
    'Label#3:4': { type: 'TEXT', defaultValue: 'Save' }, Disabled: { type: 'BOOLEAN', defaultValue: false } } } },
  'src/Button.jsx': `export function Button({\n  children,\n  label,\n  disabled = false,\n  type = 'button',\n}) {\n  return <button className="button" type={type} disabled={disabled}>{children ?? label}</button>;\n}\n`,
  ...(authored ? { 'contract.authored.json': { components: { Button: { bindings: authored } } } } : {}),
});

test('every destructured React prop is read, so label is found', async () => {
  const { extractReact } = await import('../lib/component-source.mjs');
  assert.deepEqual([...extractReact('function A({ a, b, c = 1, d: e, f })')], ['a', 'b', 'c', 'd', 'f']);
  const { out } = runGate(GATE, reactProject(null));
  assert.doesNotMatch(out, /Figma property "Label" has no code prop/);
  assert.match(out, /Button\/Label: the code names it "label"/);
});

test('a name recorded in contract.authored.json bindings is the agreed one, letter case included', () => {
  const { code, out } = runGate(GATE, reactProject({ Label: { attribute: 'label' }, Disabled: { attribute: 'disabled' } }));
  assert.equal(code, 0, out);
});

test('a props type written as a union of object types: each prop takes every value any member gives it, and is required only where every member requires it', async () => {
  const { textComponentApi } = await import('../lib/component-source.mjs');
  const vue = `<script setup lang="ts">\nwithDefaults(defineProps<{ tone?: 'quiet'; size?: 'small' | 'large' } | { tone: 'loud'; size?: 'small' }>(), { tone: 'quiet', size: 'small' });\n</script>\n<template><div class="aw"></div></template>`;
  const v = textComponentApi('/x/AwTile.vue', vue).props;
  assert.deepEqual(v.tone.options, ['quiet', 'loud']);
  assert.equal(v.tone.required, false, 'one member leaves it optional');
  assert.deepEqual(v.size.options, ['small', 'large']);
  const tsx = `type TileProps = { tone?: 'quiet'; size?: 'small' | 'large' } | { tone: 'loud'; size?: 'small' };\nexport function Tile({ tone = 'quiet', size = 'small' }: TileProps) { return <div className="tile" />; }\n`;
  const r = textComponentApi('/x/Tile.tsx', tsx).props;
  assert.deepEqual(r.tone.options, ['quiet', 'loud']);
  assert.equal(r.tone.required, false);
});

test('a Vue validator that takes one of a list gives the prop its options, and one that checks something else gives none', async () => {
  const { textComponentApi } = await import('../lib/component-source.mjs');
  const vue = `<script>\nexport default {\n  props: {\n    size: { type: String, validator: function (value) { return ['s', 'm', 'l'].indexOf(value) !== -1; } },\n    tone: { type: String, default: 'calm', validator: v => ['calm', 'loud'].includes(v) },\n    kind: { type: String, validator(value) { return ['x', 'y'].includes(value) } },\n    ranges: { type: Object, validator: (r) => Object.keys(r).every((k) => ['a', 'b'].includes(k)) },\n  }\n}\n</script>\n<template><span class="tag"></span></template>`;
  const p = textComponentApi('/x/Tag.vue', vue).props;
  assert.deepEqual(p.size.options, ['s', 'm', 'l']);
  assert.deepEqual(p.tone.options, ['calm', 'loud']);
  assert.deepEqual(p.kind.options, ['x', 'y']);
  assert.equal(p.ranges.options, undefined, 'a list of keys is not a list of values');
});

test('a union that opens with its own |, as a formatter writes a long one, keeps its options', async () => {
  const { textComponentApi } = await import('../lib/component-source.mjs');
  const vue = `<script setup lang="ts">\ndefineProps<{\n  size?:\n    | 'small'\n    | 'medium'\n    | 'large'\n  label: string\n}>()\n</script>\n<template><span class="tag"></span></template>`;
  const p = textComponentApi('/x/Tag.vue', vue).props;
  assert.deepEqual(p.size.options, ['small', 'medium', 'large']);
  assert.deepEqual(Object.keys(p).sort(), ['label', 'size']);
});

test('a type nested in a prop\'s type gives no prop of its own, and the props after it are still read', async () => {
  const { textComponentApi } = await import('../lib/component-source.mjs');
  const vue = `<script setup lang="ts">\ndefineProps<{\n  format: (v: number) => string\n  onPick?: (item: { id: string; label: string }) => void\n  size: 's' | 'l'\n}>()\n</script>\n<template><span class="tag"></span></template>`;
  assert.deepEqual(Object.keys(textComponentApi('/x/Tag.vue', vue).props).sort(), ['format', 'onPick', 'size']);
  const tsx = `export interface PickProps {\n  onPick?: (item: { id: string; label: string }) => void\n  size: 's' | 'l'\n}\nexport function Pick({ onPick, size }: PickProps) { return <div className="pick" />; }\n`;
  const r = textComponentApi('/x/Pick.tsx', tsx).props;
  assert.deepEqual(Object.keys(r).sort(), ['onPick', 'size']);
  assert.deepEqual(r.size.options, ['s', 'l']);
});

test('code written inside a string is never read as the component\'s own props', async () => {
  const { textComponentApi } = await import('../lib/component-source.mjs');
  const vue = `<script setup>\nconst help = "use it like defineProps({ fake: String })"\ndefineProps({ label: String, size: { type: String, default: 'm' } })\n</script>\n<template><span class="tag"></span></template>`;
  assert.deepEqual(Object.keys(textComponentApi('/x/Tag.vue', vue).props).sort(), ['label', 'size']);
});

test('the values a prop takes are read through the names its type and its propTypes give them', async () => {
  const { textComponentApi } = await import('../lib/component-source.mjs');
  const { writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const dir = tempDir('named-values-');
    writeFileSync(join(dir, 'moods.ts'), "export const Moods = ['calm', 'loud'] as const;\nexport type Mood = (typeof Moods)[number];\n");
    const text = `import { Mood } from './moods';
export const TileKinds = ['plain', 'raised'] as const;
export type TileKind = (typeof TileKinds)[number];
const RIMS = { thin: 'a', 'extra-thick': 'b' };
interface TileProps {
  kind?: TileKind;
  mood?: Mood;
  rim?: keyof typeof RIMS;
  pick?: TileProps['wide'] extends true
    ? 'one'
    : TileKind;
  other?: SomethingElse;
  wide?: boolean;
}
const Tile = ({ kind = 'plain', mood, rim, pick, other, place, wide }: TileProps) => {
  if (wide) return null;
  return <div />;
};
Tile.propTypes = { place: PropTypes.oneOf(['top', 'end']), heading: PropTypes.string };
export default Tile as TileComponent;
`;
    const { props } = textComponentApi(join(dir, 'Tile.tsx'), text);
    assert.deepEqual(props.kind.options, ['plain', 'raised']);
    assert.deepEqual(props.mood.options, ['calm', 'loud']);
    assert.deepEqual(props.rim.options, ['thin', 'extra-thick']);
    assert.deepEqual(props.pick.options, ['one', 'plain', 'raised']);
    assert.equal(props.other.options, undefined, 'a type not known whole gives no values');
    assert.ok(!('if' in props));
    const { extractOptions } = await import('../lib/component-source.mjs');
    assert.deepEqual([...extractOptions(text).get('place')], ['top', 'end']);
  // A long type no part of which ends it: read in one pass, never by every way to split its lines.
  const long = `interface TileProps {\n  kind: ${'Word |\n  '.repeat(60)}{ a: string }\n}\n`;
  assert.equal(extractOptions(long).size, 0);
});
