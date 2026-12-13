// Option pairs a component can never take: read from a hole in its Figma variant grid a whole pair explains, and from
// what the team wrote; written into its contract, the catalog (--query), llms.txt; refused by the edit check and by
// --check-ui; never offered by the Playground; and no longer reported by the variant grid as a variant missing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { figmaPairs, authoredPairs, mergePairs, codePairs, attrsOf, pairFindings, typePairs, guardPairs, storyPairs, guidelinePairs, pairWhy } from '../lib/never-together.mjs';
import { familyRules } from '../lib/family-rules.mjs';
import { checkUi } from '../lib/ui-catalog.mjs';
import { makeFixture } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const AXES = [['Size', ['M', 'L']], ['Icon', ['False', 'True']]];
// The chip of the demo system: every option drawn, and no variant with Size=M and Icon=True.
const CHIP = ['Size=M, Icon=False', 'Size=L, Icon=False', 'Size=L, Icon=True'];

test('a hole a whole pair explains is a pair never together; a full grid, one axis, or an option never drawn is not', () => {
  assert.deepEqual(figmaPairs(AXES, CHIP), [{ props: { Size: 'M', Icon: 'True' }, from: 'figma' }]);
  assert.deepEqual(figmaPairs(AXES, [...CHIP, 'Size=M, Icon=True']), [], 'every combination drawn');
  assert.deepEqual(figmaPairs([['Size', ['M', 'L']]], ['Size=M']), [], 'one axis has no pairs');
  assert.deepEqual(figmaPairs(AXES, ['Size=M, Icon=False', 'Size=L, Icon=False']), [], 'Icon=True drawn nowhere: an option missing, not a pair');
  // Three axes: a hole only a third option explains is no pair.
  const three = [['A', ['1', '2']], ['B', ['x', 'y']], ['C', ['p', 'q']]];
  const all = []; for (const a of ['1', '2']) for (const b of ['x', 'y']) for (const c of ['p', 'q']) all.push(`A=${a}, B=${b}, C=${c}`);
  assert.deepEqual(figmaPairs(three, all.filter((v) => v !== 'A=1, B=x, C=p')), []);
  assert.deepEqual(figmaPairs(three, all.filter((v) => !/A=1, B=x/.test(v))), [{ props: { A: '1', B: 'x' }, from: 'figma' }]);
  // Names and options matched in any letter case and spacing.
  assert.deepEqual(figmaPairs([['size', ['m', 'l']], ['icon', ['false', 'true']]], CHIP).length, 1);
});

test('the team\'s pairs come first and each pair is said once', () => {
  const team = authoredPairs({ neverTogether: [{ Size: 'M', Icon: 'True' }, { props: { Size: 'L', Tone: 'Quiet' }, why: 'Too faint at that size.' }, { Size: 'M' }] });
  assert.deepEqual(team, [{ props: { Size: 'M', Icon: 'True' }, from: 'authored' }, { props: { Size: 'L', Tone: 'Quiet' }, from: 'authored', why: 'Too faint at that size.' }], 'a single prop is no pair');
  const all = mergePairs(team, figmaPairs(AXES, CHIP));
  assert.equal(all.length, 2);
  assert.equal(all[0].from, 'authored');
});

// The pairs only the code says: a props type with no combination of both, in Vue and React alike, and a guard that
// refuses them as the component runs, in Angular, Lit, a plain custom element and React alike.
const LINK = [{ props: { variant: 'link', size: 'm' }, from: 'code', why: 'its props type has no combination with both' }, { props: { variant: 'link', size: 'l' }, from: 'code', why: 'its props type has no combination with both' }, { props: { variant: 'link', icon: 'true' }, from: 'code', why: 'its props type has no combination with both' }];
test('a props type that keeps two options apart: each member its own combination, in Vue and React alike', () => {
  const react = `import type { ReactNode } from 'react';
interface Base { label: string; tone?: 'calm' | 'loud' }
type LinkProps = { variant: 'link'; size?: never; icon?: never };
/** A solid or ghost button takes a size and an icon. */
type FilledProps = {
  variant: 'solid' | 'ghost';
  size?: 'm' | 'l';
  icon?: boolean;
};
export type ButtonProps = Base & (LinkProps | FilledProps);
export function Button(props: ButtonProps): ReactNode { return null; }`;
  const names = ['label', 'tone', 'variant', 'size', 'icon'];
  assert.deepEqual(typePairs(react, names), LINK, 'React');
  const vue = `<script setup lang="ts">
type Props = { variant: 'link'; size?: never; icon?: never } | { variant: 'solid' | 'ghost'; size?: 'm' | 'l'; icon?: boolean }
const props = defineProps<Props>()
</script>
<template><button :class="variant"><slot /></button></template>`;
  assert.deepEqual(typePairs(vue, names), LINK, 'Vue');
  assert.deepEqual(typePairs(`type P = { size?: 'm' | 'l'; icon?: boolean } | { size?: 'm' | 'l'; tone: 'calm' }`, ['size', 'icon', 'tone']), [], 'a field one member leaves out is open there');
  assert.deepEqual(typePairs(`type P = { icon?: boolean; tone?: never } | { icon?: never; tone: 'calm' }`, ['icon', 'tone']).map((p) => p.props), [{ icon: 'true', tone: 'calm' }], 'each member closes the other\'s field');
  assert.deepEqual(typePairs(`type Size = 'm' | 'l'\ntype P = { size: Size; icon?: boolean }`, ['size', 'icon']), [], 'no union of combinations, no pair');
  assert.deepEqual(typePairs(`type P = { a: 'x' } | Omit<Q, 'b'>`, ['a', 'b']), [], 'a member the file does not say in full is not guessed');
  assert.deepEqual(typePairs(`type Ev = { kind: 'a'; at: 'x' } | { kind: 'b'; at: 'y' }`, ['size', 'icon']), [], 'a type whose fields are not the component\'s props');
});

test('a guard that refuses two props as the component runs, in Angular, Lit, a custom element and React alike', () => {
  const want = [{ props: { size: 'xs', icon: 'true' }, from: 'code', why: 'it refuses them as it runs' }];
  const names = ['size', 'icon'];
  assert.deepEqual(guardPairs(`@Component({ selector: 'ds-chip' }) export class ChipComponent { @Input() size: 'xs' | 'm' = 'm'; @Input() icon = false;
  ngOnChanges() { if (this.size === 'xs' && this.icon) { throw new Error('An xs chip has no icon'); } } }`, names), want, 'Angular');
  assert.deepEqual(guardPairs(`class DsChip extends LitElement { willUpdate() { if (this.size == "xs" && this.icon === true) console.warn('An xs chip has no icon') } }`, names), want, 'Lit');
  assert.deepEqual(guardPairs(`class DsChip extends HTMLElement { connectedCallback() { if (this.icon && this.size === 'xs') throw new TypeError('no') } }`, names).map((p) => p.props), [{ icon: 'true', size: 'xs' }], 'a plain custom element');
  assert.deepEqual(guardPairs(`export function Chip({ size, icon }) { if (size === 'xs' && icon) { console.error('no'); } return null }`, names), want, 'React');
  assert.deepEqual(guardPairs(`if (this.size === 'xs' && this.icon) { this.iconSize = 12 }`, names), [], 'a condition that only adjusts is no refusal');
  assert.deepEqual(guardPairs(`if (this.size === 'xs' && this.icon && this.tone) throw new Error()`, [...names, 'tone']), [], 'three props are no pair');
  assert.deepEqual(guardPairs(`if (this.open && this.busy) throw new Error()`, names), [], 'state that is not one of its props');
});

test('a control the stories show only without another: the pair they never offer', () => {
  const docs = { argTypes: { size: { options: ['xs', 'm', 'l'] }, icon: { if: { arg: 'size', neq: 'xs' } }, tone: { options: ['calm', 'loud'], if: { arg: 'size', eq: 'l' } }, label: { if: { arg: 'busy', truthy: false } } } };
  assert.deepEqual(storyPairs(docs, { icon: { type: 'boolean' }, busy: { type: 'boolean' } }).map((p) => p.props), [
    { size: 'xs', icon: 'true' },
    { size: 'xs', tone: 'calm' }, { size: 'xs', tone: 'loud' }, { size: 'm', tone: 'calm' }, { size: 'm', tone: 'loud' },
  ], 'a text control has no option to pair');
  assert.equal(storyPairs(docs, { icon: { type: 'boolean' } })[0].from, 'storybook');
  assert.deepEqual(storyPairs(null), []);
});

test('a line of the written page that rules a pair out, in the code\'s form', () => {
  const props = { size: { options: ['xs', 'm'] }, icon: { type: 'boolean' }, Tone: { variantOptions: ['Calm', 'Loud'] } };
  assert.deepEqual(guidelinePairs(['Never use `size="xs"` with `icon`.', '- Avoid Tone=Loud on size: m buttons', 'Use `size="xs"` with `icon` in toolbars.', 'Never put two in a row.'], props), [
    { props: { size: 'xs', icon: 'true' }, from: 'guideline', why: 'Never use `size="xs"` with `icon`.' },
    { props: { Tone: 'Loud', size: 'm' }, from: 'guideline', why: 'Avoid Tone=Loud on size: m buttons' },
  ], 'a line that does not rule out, or names no two options, is no pair');
});

test('why a pair is never together, said once for every place', () => {
  assert.equal(pairWhy({ from: 'figma' }), 'Figma draws no variant with both');
  assert.equal(pairWhy({ from: 'code', why: 'it refuses them as it runs' }), 'the code keeps them apart: it refuses them as it runs');
  assert.equal(pairWhy({ from: 'storybook' }), 'its stories never offer both');
  assert.equal(pairWhy({ from: 'guideline', why: 'Never with an icon.' }), 'the team rules it out: Never with an icon');
  assert.equal(pairWhy({ from: 'authored' }), 'the team rules it out');
  const components = { Chip: { neverTogether: [{ props: { size: 'xs', icon: 'true' }, from: 'code', why: 'it refuses them as it runs' }] } };
  const f = pairFindings('<ds-chip size="xs" icon></ds-chip>', new Set([1]), components);
  assert.match(f[0].text, /never takes this pair \(the code keeps them apart: it refuses them as it runs\)/, 'the edit check says where it is from');
});

test('a pair in the code\'s words: its code names and the code\'s own values', () => {
  const entry = { props: { Size: { type: 'enum', values: ['M', 'L'], codeValues: ['md', 'lg'], codeName: 'size' }, Icon: { type: 'enum', values: ['False', 'True'], codeName: 'withIcon' } } };
  assert.deepEqual(codePairs(entry, figmaPairs(AXES, CHIP))[0].code, { size: 'md', withIcon: 'true' });
});

test('the attributes of a tag, as Vue, React, Angular and Web Components write them', () => {
  assert.deepEqual(attrsOf(' size="md" with-icon'), { size: 'md', withicon: 'true' }, 'Web Component: a bare attribute is on');
  assert.deepEqual(attrsOf(' size={"md"} withIcon={true} onClick={go}'), { size: 'md', withicon: 'true' }, 'React');
  assert.deepEqual(attrsOf(' :size="\'md\'" :with-icon="true" v-bind:tone="\'calm\'" :label="text"'), { size: 'md', withicon: 'true', tone: 'calm' }, 'Vue: a bound expression has no value');
  assert.deepEqual(attrsOf(' [size]="\'md\'" [withIcon]="true" (click)="go()"'), { size: 'md', withicon: 'true' }, 'Angular');
});

test('the edit check refuses a pair on a tag the edit wrote, in every framework, and leaves the rest', () => {
  const components = { Chip: { neverTogether: [{ props: { Size: 'M', Icon: 'True' }, code: { size: 'md', withIcon: 'true' }, from: 'figma' }] } };
  const lines = (t) => new Set(t.split('\n').map((_, i) => i + 1));
  for (const t of ['<Chip size="md" withIcon />', '<Chip size={"md"} withIcon={true} />', '<Chip :size="\'md\'" :with-icon="true" />', '<ds-chip [size]="\'md\'" [withIcon]="true"></ds-chip>', '<ds-chip size="md" with-icon></ds-chip>', '<Chip\n  size="md"\n  withIcon\n/>']) {
    const f = pairFindings(t, lines(t), components);
    assert.equal(f.length, 1, t);
    assert.match(f[0].text, /^Chip with size="md" and withIcon="true": the component never takes this pair \(Figma draws no variant with both\)/);
  }
  assert.deepEqual(pairFindings('<Chip size="lg" withIcon />', lines('x'), components), [], 'another size');
  assert.deepEqual(pairFindings('<Chip size="md" />', lines('x'), components), [], 'one of the two');
  assert.deepEqual(pairFindings('<Chip size="md" withIcon />\n<p/>', new Set([2]), components), [], 'a tag the edit did not touch');
  assert.deepEqual(pairFindings('<Chip size="md" :with-icon="on" />', lines('x'), components), [], 'a bound expression is not judged');
});

test('--check-ui refuses a pair on one part, by its code or its Figma names', () => {
  const catalog = { components: { Chip: { props: { Size: { type: 'enum', values: ['M', 'L'], codeName: 'size', codeValues: ['md', 'lg'] }, Icon: { type: 'enum', values: ['False', 'True'], codeName: 'withIcon' } }, neverTogether: [{ props: { Size: 'M', Icon: 'True' }, code: { size: 'md', withIcon: 'true' }, from: 'figma' }] } } };
  const ui = (props) => ({ root: 'a', components: [{ id: 'a', component: 'Chip', props }] });
  const said = (props) => checkUi(ui(props), catalog).findings.filter((f) => /never takes/.test(f.message)).map((f) => f.message);
  assert.deepEqual(said({ size: 'md', withIcon: true }), ['Chip never takes size="md" with withIcon="true" (Figma draws no variant with both): choose one of the two']);
  assert.equal(said({ Size: 'M', Icon: 'True' }).length, 1, 'Figma\'s names');
  assert.deepEqual(said({ size: 'lg', withIcon: true }), []);
});

test('the variant grid no longer calls a hole a pair explains a missing variant; another hole, or one empty cell of two axes, it still does', () => {
  const props = { chip: { properties: { Size: { type: 'VARIANT', variantOptions: ['M', 'L'] }, Icon: { type: 'VARIANT', variantOptions: ['False', 'True'] } } } };
  const grid = (variants) => familyRules({ props, skeleton: { chip: { variants: variants.map((v) => [v, 0]) } } }, { familyOf: (n) => n }).find((r) => r.id === 'variant-grid')?.items?.[0];
  assert.equal(grid(CHIP).fits, false, 'one empty cell of a two-axis grid may be a variant forgotten: still asked about');
  const tone = { chip: { properties: { ...props.chip.properties, Tone: { type: 'VARIANT', variantOptions: ['Soft', 'Bold'] } } } };
  const withTone = CHIP.flatMap((v) => [v + ', Tone=Soft', v + ', Tone=Bold']);
  const t = familyRules({ props: tone, skeleton: { chip: { variants: withTone.map((v) => [v, 0]) } } }, { familyOf: (n) => n }).find((r) => r.id === 'variant-grid').items[0];
  assert.equal(t.fits, true, 'the pair empties a whole row of the grid: the contract\'s, not a gap');
  const three = { chip: { properties: { A: { type: 'VARIANT', variantOptions: ['1', '2'] }, B: { type: 'VARIANT', variantOptions: ['x', 'y'] }, C: { type: 'VARIANT', variantOptions: ['p', 'q'] } } } };
  const all = []; for (const a of ['1', '2']) for (const b of ['x', 'y']) for (const c of ['p', 'q']) all.push(`A=${a}, B=${b}, C=${c}`);
  const item = familyRules({ props: three, skeleton: { chip: { variants: all.filter((v) => v !== 'A=1, B=x, C=p').map((v) => [v, 0]) } } }, { familyOf: (n) => n }).find((r) => r.id === 'variant-grid').items[0];
  assert.equal(item.fits, false);
  assert.match(item.value, /a=1, b=x, c=p/);
});

test('a contract, its catalog and llms.txt carry the pair', async () => {
  const { generateContracts } = await import('../lib/contract-gen.mjs');
  const dir = makeFixture({
    'theme.css': ':root{}\n',
    'vars.json': { color: { light: {} }, sizing: {}, typography: {} },
    'struct.json': { components: { chip: { nodeId: '1:1', h: 24, variants: Object.fromEntries(CHIP.map((v) => [v, {}])) } } },
    'props.json': { chip: { nodeId: '1:1', properties: { Size: { type: 'VARIANT', defaultValue: 'M', variantOptions: ['M', 'L'] }, Icon: { type: 'VARIANT', defaultValue: 'False', variantOptions: ['False', 'True'] } }, annotations: [] } },
  });
  const cfg = { paths: { themeCSS: 'theme.css', snapshotVars: 'vars.json', snapshotStructure: 'struct.json', compPropsSnapshot: 'props.json' }, figma: { modes: [{ name: 'Light', snapshotKey: 'light' }] } };
  const r = await generateContracts(dir, cfg, {});
  const file = readdirSync(r.outDir, { recursive: true }).find((f) => /chip\.contract\.json$/i.test(String(f)));
  assert.ok(file, 'the chip has a contract');
  const contract = JSON.parse(readFileSync(join(r.outDir, String(file)), 'utf8'));
  assert.deepEqual(contract.neverTogether, [{ props: { Size: 'M', Icon: 'True' }, from: 'figma' }]);
  const catalog = JSON.parse(readFileSync(join(r.outDir, 'catalog.json'), 'utf8'));
  assert.deepEqual(catalog.components.chip.neverTogether[0].code, { Size: 'M', Icon: 'true' });
  assert.match(readFileSync(join(r.outDir, 'llms.txt'), 'utf8'), /\n {4}- never together: Size="M" with Icon="true"\n/);
});

test('the Playground never offers a pair, and the control center hands it the contract\'s pairs', () => {
  const play = readFileSync(join(ENGINE, 'templates', 'control-center', 'js', '33-a-component-the-build-went-through-with.js'), 'utf8');
  assert.match(play, /\|\| pairWith\(state, p\.label, v\)\) return; state\[p\.label\] = v;/, 'a link that names a pair keeps the other option');
  assert.match(play, /if \(pairWith\(set, axes\[i\]\.label, o\.val\)\) return;/, 'never tried for accessibility');
  assert.match(play, /o\.title = pairNote\(pr, p\.label\)/, 'its option disabled, saying why');
  assert.match(readFileSync(join(ENGINE, 'lib', 'control-center-gen.mjs'), 'utf8'), /if \(own\?\.neverTogether\?\.length\) c\.neverTogether = /);
});

test('the Playground\'s pair rule: an option is off only when it would complete a pair with what is set', async () => {
  const src = readFileSync(join(ENGINE, 'templates', 'control-center', 'js', '33-a-component-the-build-went-through-with.js'), 'utf8');
  const body = /\n {4}var low = function[\s\S]*?\n {4}function pairSaid[^\n]*\n/.exec(src)?.[0];
  assert.ok(body, 'the rule is in the Playground');
  const vm = await import('node:vm');
  const box = { c: { neverTogether: [{ props: { Size: 'M', Icon: 'True' }, from: 'figma' }] } };
  vm.runInNewContext(body + 'this.pairWith = pairWith; this.pairSaid = pairSaid; this.pairNote = pairNote;', box);
  assert.ok(box.pairWith({ Size: 'M', Icon: 'False' }, 'Icon', 'True'), 'Icon=True with Size=M set');
  assert.ok(box.pairWith({ size: 'm', Icon: 'False' }, 'icon', 'true'), 'in any letter case');
  assert.equal(box.pairWith({ Size: 'L', Icon: 'False' }, 'Icon', 'True'), null, 'with Size=L it is offered');
  assert.equal(box.pairWith({ Size: 'M', Icon: 'True' }, 'Icon', 'False'), null, 'the other option is always offered');
  assert.equal(box.pairSaid(box.c.neverTogether[0]), 'Size=M with Icon=True: Figma draws no variant with both');
  assert.equal(box.pairNote(box.c.neverTogether[0], 'Size'), 'Not with Icon · Figma draws no variant with both', 'under the option, in a few words: an on/off prop by its name');
});

test('a props type written inline in Vue\'s defineProps is read as a named one is', () => {
  const vue = `<script setup lang="ts">\nwithDefaults(defineProps<{ variant?: 'Primary'; size?: 'Small' | 'Large' } | { variant: 'Secondary'; size?: 'Small' }>(), { variant: 'Primary' });\n</script>`;
  assert.deepEqual(typePairs(vue, ['variant', 'size']).map((p) => p.props), [{ variant: 'Secondary', size: 'Large' }]);
});
