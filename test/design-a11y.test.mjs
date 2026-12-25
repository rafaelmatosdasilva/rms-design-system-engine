// design-a11y.mjs: accessibility the Figma file owes, read from the snapshots every project has.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { designA11yFindings, designA11ySheetLines, designA11yBlock, annotatedRole, titleOf } from '../lib/design-a11y.mjs';

const props = {
  button: { annotations: [{ label: 'Role: button' }], properties: { State: { type: 'VARIANT', defaultValue: 'Default', variantOptions: ['Default', 'Hover', 'Focus'] } } },
  chip: { annotations: [{ label: 'Role: togglebutton' }], properties: { Size: { type: 'VARIANT', defaultValue: 'M', variantOptions: ['M', 'L'] } } },
  field: { annotations: [{ label: 'Role: textbox' }], properties: { State: { type: 'VARIANT', defaultValue: 'Default', variantOptions: ['Default', 'Error'] } } },
  field2: { annotations: [{ label: 'Role: textbox' }], properties: { State: { type: 'VARIANT', defaultValue: 'Default', variantOptions: ['Default', 'Focused', 'Error'] }, 'Error message#2:1': { type: 'TEXT', defaultValue: 'Required' } } },
  tag: { properties: {} },
  pill: { annotations: [{ label: 'Role: button' }], properties: { State: { type: 'VARIANT', defaultValue: 'Default', variantOptions: ['Default', 'Focus'] } } },
};
const structure = { pill: { h: 20 }, field: { variants: { 'State=Default': { layers: ['Input'] }, 'State=Error': { layers: ['Input'] } }, defaultVariant: 'State=Default' } };

test('an interactive component with no focus state, an error with no message, a control under 24px; a component with no role is left alone', () => {
  assert.equal(annotatedRole(props.chip), 'togglebutton');
  const f = designA11yFindings(props, structure);
  assert.deepEqual(f.map((x) => `${x.component} ${x.kind}`), ['chip nofocus', 'field nofocus', 'field colouronly', 'pill small']);
  assert.match(designA11yBlock(f).join('\n'), /chip, field have no focus state in Figma/);
  assert.deepEqual(designA11yFindings(props, structure, { only: ['pill'] }).map((x) => x.kind), ['small']);
});

test('the build sheet writes a focus ring meanwhile and leaves the message\'s words to the person', () => {
  const lines = designA11ySheetLines(designA11yFindings(props, structure), 'field');
  assert.match(lines[0], /a visible focus ring on :focus-visible/);
  assert.match(lines[1], /never invent its words/);
  assert.deepEqual(designA11ySheetLines(designA11yFindings(props, structure), 'button'), []);
});

import { targetUnder, smallTextFindings, groupItemFocus, designA11yGaps } from '../lib/design-a11y.mjs';

test('a target is measured on both sides, in every variant a person can use; a width that stretches is the parent\'s', () => {
  assert.deepEqual(targetUnder({ h: 32, box: { width: 40 }, variants: { 'Size=S': { h: 20, w: 18 }, 'Size=M': { h: 32, w: 40 } } }), { at: 'Size=S', h: 20, w: 18 });
  assert.deepEqual(targetUnder({ h: 32, box: { width: 16, sizing: { h: 'FIXED' } } }), { at: null, h: 32, w: 16 });
  assert.equal(targetUnder({ h: 32, box: { width: 16, sizing: { h: 'FILL' } } }), null);
  assert.equal(targetUnder({ h: 32, variants: { 'Disabled=True': { h: 12, w: 12 } } }), null);
  const props = { iconButton: { annotations: [{ label: 'Role: button' }], properties: { State: { type: 'VARIANT', defaultValue: 'Default', variantOptions: ['Default', 'Focus'] } } } };
  const [f] = designA11yFindings(props, { iconButton: { h: 16, box: { width: 16 } } }).filter((x) => x.kind === 'small');
  assert.equal(f.text, 'iconButton is 16×16px: under 24px a control is easy to miss (WCAG 2.5.8)');
  assert.deepEqual([f.w, f.h], [16, 16]);
  const [g] = designA11yFindings(props, { iconButton: { h: 32, box: { width: 20 } } }).filter((x) => x.kind === 'small');
  assert.match(g.text, /is 20px wide:/);
});

test('text under the smallest size the system allows is advice, its smallest layer said; hidden and disabled text is left', () => {
  const skeleton = { card: { trees: [{ t: 'FRAME', n: 'card', c: [{ t: 'TEXT', n: 'title' }, { t: 'TEXT', n: 'caption' }, { t: 'TEXT', n: 'legal', hidden: true }] }],
    variants: [['Size=M', 0], ['Disabled=True', 0]], looks: { 'Size=M': { 0: { size: 16 }, 1: { size: 10 }, 2: { size: 8 } }, 'Disabled=True': { 1: { size: 6 } } } } };
  const [f] = smallTextFindings(skeleton);
  assert.equal(f.advice, true);
  assert.deepEqual([f.component, f.layer, f.size, f.variant], ['card', 'caption', 10, 'Size=M']);
  assert.equal(smallTextFindings(skeleton, { min: 10 }).length, 0);
  assert.equal(designA11yGaps({ skeleton, cfg: { a11y: { minTextPx: 9 } } }).filter((x) => x.kind === 'smalltext').length, 0);
});

test('a group is focused on its items: an item with no focus state is found, a group whose items draw focus owes none', () => {
  const v = (...o) => ({ properties: { State: { type: 'VARIANT', defaultValue: 'Default', variantOptions: ['Default', ...o] } } });
  const tree = (of) => ({ t: 'FRAME', n: 'root', c: [{ t: 'INSTANCE', n: 'a', of: { name: of, variant: 'State=Default' } }, { t: 'INSTANCE', n: 'b', of }, { t: 'INSTANCE', n: 'icon', of: { name: 'icon' } }] });
  const props = { tabBar: { annotations: [{ label: 'Role: tablist' }], ...v('Hover') }, tabItem: v('Hover', 'Selected'), segmentedControl: { annotations: [{ label: 'Role: radiogroup' }], ...v('Hover') }, segment: v('Hover', 'Focus'), icon: {} };
  const skeleton = { tabBar: { trees: [tree('tabItem')], variants: [['State=Default', 0]] }, segmentedControl: { trees: [tree('segment')], variants: [['State=Default', 0]] } };
  const { add, drop } = groupItemFocus(props, skeleton);
  assert.deepEqual(add.map((f) => [f.component, f.in]), [['tabItem', 'tabBar']]);
  assert.deepEqual([...drop], ['segmentedControl']);
  const gaps = designA11yGaps({ props, skeleton }).filter((f) => f.kind === 'nofocus').map((f) => f.component);
  assert.ok(gaps.includes('tabItem') && !gaps.includes('segmentedControl'), gaps.join());
});

import { closestPasses } from '../lib/design-a11y.mjs';

test('what passed is said with its value: the smallest control at 24 or more, the smallest text at the least size, the nearest colour pair', () => {
  const props = { iconButton: { annotations: [{ label: 'Role: button' }], properties: { State: { type: 'VARIANT', defaultValue: 'Default', variantOptions: ['Default', 'Focus'] } } },
    button: { annotations: [{ label: 'Role: button' }], properties: { State: { type: 'VARIANT', defaultValue: 'Default', variantOptions: ['Default', 'Focus'] } } } };
  const structure = { iconButton: { h: 24, box: { width: 24 } }, button: { h: 40, box: { width: 96 } } };
  const skeleton = { card: { trees: [{ t: 'FRAME', n: 'card', c: [] }], variants: [['Size=M', 0]], looks: { 'Size=M': { 0: { size: 13 }, 1: { size: 16 } } } } };
  const vars = { color: { light: { 'text/muted': '#767676', 'surface/page': '#ffffff' } } };
  const near = closestPasses({ props, structure, skeleton, vars, cfg: { a11y: { tokenPairs: [{ text: 'text/muted', bg: 'surface/page' }] } } });
  assert.deepEqual(near.map((x) => [x.kind, x.component, x.value]), [['small', 'iconButton', '24×24px'], ['smalltext', 'card', '13px'], ['contrast', null, 'text/muted on surface/page 4.54:1']]);
  const [line] = designA11yBlock([], { closest: near }).slice(1);
  assert.match(line, /^   Passed, nearest to failing: smallest control iconButton, 24×24px \(needs 24×24\) · smallest text card, 13px \(needs 12px\) · nearest colour pair text\/muted on surface\/page 4\.54:1 \(needs 4\.5:1\)$/);
  // A check that failed says it with its failures, never as a pass.
  assert.ok(!designA11yBlock([{ component: 'x', kind: 'small', text: 't', fix: 'f' }], { closest: near }).some((l) => /smallest control/.test(l)));
});

import { wcagOf } from '../lib/design-a11y.mjs';

test('a component put together from parts owes no focus state its part draws, and layers nobody read are never called a missing state', () => {
  const states = (...o) => ({ properties: { State: { type: 'VARIANT', defaultValue: 'Enabled', variantOptions: ['Enabled', ...o] } } });
  const sizes = { properties: { Size: { type: 'VARIANT', defaultValue: 'M', variantOptions: ['S', 'M'] } } };
  const holds = (of) => ({ trees: [{ t: 'FRAME', n: 'root', c: [{ t: 'INSTANCE', n: 'part', of: { name: of, variant: 'State=Enabled' } }] }], variants: [['Size=M', 0]] });
  const props = { 'Shelf button': sizes, 'Tile button': sizes, 'Crate button': sizes, 'Lone button': states('Hover'), Knob: states('Hover', 'Focus'), Peg: states('Hover') };
  const skeleton = { 'Shelf button': holds('Knob'), 'Tile button': holds('Peg'), 'Crate button': holds('_Unseen part'), 'Lone button': holds('Knob') };
  const of = (sk) => designA11yGaps({ props, skeleton: sk }).filter((f) => f.kind === 'nofocus');
  const read = of(skeleton);
  assert.deepEqual(read.filter((f) => !f.advice).map((f) => f.component).sort(), ['Lone button', 'Peg', 'Tile button'], 'operated itself, or its part draws no focus either');
  assert.deepEqual(read.filter((f) => f.advice).map((f) => f.component), ['Crate button'], 'a part the file was not read for');
  // With no layers read, only what is drawn hovered or pressed itself is said to owe one.
  const blind = of(null);
  assert.deepEqual(blind.filter((f) => !f.advice).map((f) => f.component).sort(), ['Lone button', 'Peg']);
  const said = blind.find((f) => f.component === 'Shelf button');
  assert.match(said.text, /parts inside it were not read/);
  assert.equal(wcagOf(said), null, 'advice fails no criterion');
});

test('a property that turns the focus on is a focus state, and a read-only tag or a table row item is no control', () => {
  const has = (properties) => designA11yGaps({ props: { X: { properties } } });
  const state = { State: { type: 'VARIANT', defaultValue: 'Enabled', variantOptions: ['Enabled', 'Hover', 'Disabled'] } };
  const nofocus = (name, properties) => designA11yGaps({ props: { [name]: { properties } } }).filter((f) => f.kind === 'nofocus').length;
  assert.ok(has(state).some((f) => f.kind === 'nofocus'));
  assert.equal(nofocus('Shelf picker field', { ...state, 'Focus#12:0': { type: 'BOOLEAN', defaultValue: true } }), 0);
  assert.equal(nofocus('Label - Read-only', state), 0);
  assert.equal(nofocus('Text input - Read-only', state), 1, 'a field that is read-only still takes the focus');
  assert.equal(nofocus('Shelf table body row item', state), 0);
  assert.equal(nofocus('Shelf menu item', state), 1);
});

test('a layer painted behind a control is no control, and a state only Figma lacks is never said to be drawn by the code', () => {
  const st = (...o) => ({ properties: { State: { type: 'VARIANT', variantOptions: ['Default', ...o] } } });
  const f = designA11yGaps({ props: { 'Glow layer - Field': st('Hover'), addLayerButton: st('Hover', 'Focus', 'Disabled') } });
  assert.deepEqual([...new Set(f.map((x) => x.component))], ['addLayerButton'], 'a button that adds a layer is still one');
  assert.match(f.find((x) => x.kind === 'states').text, /has no pressed state in Figma, so nobody designed it if the code draws it$/);
});

test('a row for a part with no page says what it is about, never colour contrast for all', () => {
  assert.equal(titleOf({ kind: 'states' }), 'Figma, missing states');
  assert.equal(titleOf({ kind: 'a11ynote' }), 'Figma, accessibility notes');
  assert.equal(titleOf({ kind: 'nofocus' }), 'Figma, focus state');
  assert.equal(titleOf({ kind: 'contrast' }), 'Figma, colour contrast');
});
