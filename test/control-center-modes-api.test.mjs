// The control center for a system that sets its modes with attributes on its root ([data-theme="dark"] and
// [data-size="phone"] on <html>), and whose components' API says more than Figma does: each preview and section in a
// mode of its own, the page on Auto, and a Playground control for each prop only the code takes.
import { test } from 'node:test';
import { templateText } from '../lib/control-center-template.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { attrModeCSS, colourAttrMode, modeAxes, modeScopes, codeControls, apiView } from '../lib/control-center-data.mjs';
import { textComponentApi, extractTypes, extractDocumented } from '../lib/component-source.mjs';
import { codeCases, optionCases, figmaPropFor, drawnOr, listsAtRest } from '../lib/component-harness.mjs';

const cfg = { figma: { modes: [{ name: 'Light', cssSelector: 'root' }, { name: 'Dark', cssSelector: 'data:theme=dark' }] } };
const THEME = ':root { --bg: #fff; --gap: 16px; }\n:root[data-theme="dark"] { --bg: #000; }\n:root[data-size="phone"] { --gap: 8px; }\n:root[data-theme="dark"][data-size="phone"] { --bg: #111; }';

test('a colour mode set by an attribute on the root nests: each preview in its own, its root mode named', () => {
  assert.deepEqual(colourAttrMode(cfg), { attr: 'data-theme', base: 'light' });
  assert.deepEqual(modeScopes(cfg), ['data-color', 'data-size', 'data-theme']);
  const css = attrModeCSS(THEME, colourAttrMode(cfg));
  assert.match(css, /\[data-theme="light"\] \{\n {4}--bg: #fff;\n {2}\}/, 'the root\'s value of what dark changes, to go back to light inside a dark page');
  assert.match(css, /\n {2}\[data-theme="dark"\] \{\n {4}--bg: #000;/);
  assert.match(css, /\n {2}\[data-size="phone"\] \{\n {4}--gap: 8px;/, 'a size block nests too, so one section can show Phone');
  assert.match(css, /\[data-theme="dark"\]\[data-size="phone"\], \[data-theme="dark"\] \[data-size="phone"\], \[data-size="phone"\] \[data-theme="dark"\] \{/);
  assert.equal(attrModeCSS(':root { --a: 1px; }', null), '');
  const colour = modeAxes(cfg, {}, THEME)[0];
  assert.equal(colour.scoped, true);
  assert.deepEqual(colour.values.map((v) => v.value), ['light', 'dark']);
  assert.equal(modeAxes(cfg, {}, ':root { --bg: #fff; }')[0].scoped, undefined, 'no block on the root: a switch for the page only');
});

test('the page\'s colour switch has Light and Dark only, starts in the device\'s mode and follows it, even with no media query of the code\'s', () => {
  const tpl = templateText();
  assert.doesNotMatch(tpl, /label: 'Auto', title: 'Follows this device/);
  assert.match(tpl, /var c = effective\(axis, scope\), on = c;/);
  assert.match(tpl, /AXES\.forEach\(function \(a\) \{ if \(darkOf\(a\) && !\(a\.attr && html\.hasAttribute\(a\.attr\)\) && !fixed\[idOf\(a\)\]\) AUTO\[idOf\(a\)\] = true; \}\);/);
  assert.match(tpl, /SGModes\.prefers\.addEventListener\('change'/);
});

test('a Vue prop\'s type, the values its comment lists, and never a binding in its template read as a default', () => {
  const vue = `<template><button :icon="icon" :disabled="disabled" :class="buttonSize"></button></template>
<script setup>
/** @buttonSize {String} the size, can be [s, m(default), l]
@alignment {String} can be [left, center, right] */
defineProps({ label: String, icon: String, buttonSize: { type: String, default: 'm' }, disabled: Boolean, value: [String, Number], alignment: String, params: Object })
</script>`;
  const api = textComponentApi('Button.vue', vue);
  assert.deepEqual(api.props.icon, { type: 'string', holds: { kind: 'words' } }, ':icon="icon" is a binding, not a default (a String holds words)');
  assert.deepEqual(api.props.disabled, { type: 'boolean' });
  assert.deepEqual(api.props.buttonSize, { default: 'm', description: 'the size', options: ['s', 'm', 'l'], type: 'string' }, 'the words before "can be" describe it');
  assert.deepEqual(api.props.alignment, { options: ['left', 'center', 'right'], type: 'string' });
  assert.equal(api.props.value.type, 'string | number');
  assert.equal(api.props.params.type, 'object');
  assert.deepEqual([...extractTypes('x: Stringy, y: Boolean')], [['y', 'boolean']]);
  // A function keeps being one where what a render prop is handed has its name and is a word.
  assert.deepEqual([...extractTypes('interface P { label?: (total: number) => string; note?: string; draw?: (p: { label: string; }) => void }')], [['note', 'string']]);
  assert.deepEqual(extractDocumented('@size {String} can be [s, m(default), l]').get('size'), { type: 'string', options: ['s', 'm', 'l'], default: 'm' });
  assert.deepEqual(extractDocumented('@status {String} Toast type (info, success, negative, alert)').get('status'), { type: 'string', description: 'Toast type', options: ['info', 'success', 'negative', 'alert'] }, 'words listed in parentheses are its values');
  assert.deepEqual(extractDocumented('@gap {String} the space (optional)').get('gap'), { type: 'string', description: 'the space (optional)' }, 'one word in parentheses is an aside');
  assert.deepEqual(extractDocumented('@range {Number} the bounds (min, max)').get('range'), { type: 'number', description: 'the bounds (min, max)' }, 'only a prop that takes words reads them as values');
});

test('each prop only the code\'s API takes is a Playground control and a case drawn, named as Figma names it when Figma has it', () => {
  assert.equal(figmaPropFor(['labelContent', 'size'], 'label'), 'labelContent');
  assert.equal(figmaPropFor(['labelContent', 'size'], 'buttonSize'), 'size');
  assert.equal(figmaPropFor(['size'], 'buttonSize', ['buttonSize', 'size']), null, 'the code has a size of its own');
  const api = apiView({ file: 'Button.vue', props: { buttonSize: { options: ['s', 'm', 'l'], default: 'm', type: 'string' }, selected: { type: 'boolean' }, disabled: { type: 'boolean' }, allowEventPropagation: { type: 'boolean' }, label: { type: 'string' } } });
  const figmaControls = [{ label: 'disabled', prop: 'disabled', type: 'BOOLEAN' }];
  const ctl = codeControls(figmaControls, api, { 'size#1:2': { defaultValue: 's' }, disabled: { defaultValue: 'true' } });
  assert.deepEqual(ctl.map((k) => [k.label, k.prop, k.type, k.default]), [['size', 'buttonSize', 'VARIANT', 's'], ['selected', 'selected', 'BOOLEAN', false], ['label', 'label', 'TEXT', 'Label']], 'size starts on Figma\'s default; disabled is Figma\'s; a behaviour is no control; a text only the code has is a field');
  assert.equal(codeControls(figmaControls, api, ['size'])[0].default, 'm', 'with no Figma default, the code\'s');
  const text = codeControls(figmaControls, api, { 'labelContent#1:3': { type: 'TEXT', defaultValue: 'Label' } }).find((k) => k.prop === 'label');
  assert.deepEqual([text.label, text.type, text.default], ['labelContent', 'TEXT', 'Label'], 'Figma\'s text prop: a field');
  const base = { disabled: 'false', size: 's' };
  const cases = codeCases(base, { props: { selected: { type: 'boolean' }, buttonSize: { options: ['s', 'm'], type: 'string' }, allowEventPropagation: { type: 'boolean' }, focusInput: { type: 'boolean' } } });
  assert.deepEqual(cases, [{ label: 'selected=true', props: { disabled: 'false', size: 's', selected: true } }], 'buttonSize is Figma\'s size; behaviour props are not drawn');
});

test('each prop is independent: props set together show together, and an option its build drew is never greyed out', () => {
  const tpl = templateText();
  assert.match(tpl, /function rootChange\(a, b\)/);
  assert.match(tpl, /var onOff = function \(p\) \{ return !p\.on && !p\.off && !p\.part && !renderedWith\(c, p, true\); \};/);
  assert.match(tpl, /\{ v: 'true', off: onOff\(p\)/, 'the switch is off by that rule and no other');
});

test('every option a page offers is drawn: the sizes and switches only the code has, each once, named as its control is', () => {
  const api = { props: { size: { options: ['xs', 'sm', 'lg'], default: 'lg' }, edge: { options: ['top', 'top-start', 'left'], default: 'top' }, muted: { type: 'boolean' }, onPick: { options: ['a', 'b'] } } };
  const base = { props: { Size: 'Large', Position: 'Top' }, give: { size: 'lg', edge: 'top' }, label: 'default' };
  const cases = [base, { label: 'Size=Small', props: { ...base.props, Size: 'Small' }, give: { ...base.give, size: 'sm' } }, { label: 'a pair', aside: true, props: {}, give: { size: 'xs' } }];
  const more = optionCases(cases, api, [{ role: 'value', figma: 'Position#1:2', code: 'edge' }]);
  assert.deepEqual(more.map((c) => c.label), ['Size=xs', 'Position=top-start', 'Position=left', 'muted=true']);
  assert.deepEqual(more[1], { label: 'Position=top-start', props: { Size: 'Large', Position: 'top-start' }, give: { size: 'lg', edge: 'top-start' } });
  assert.equal(optionCases(cases, api, [], 4).length, 2, 'never past the most a page draws');
  // Vue's cases, whose props are read by name as they are drawn.
  assert.deepEqual(codeCases({ Size: 'Lg' }, { props: { size: api.props.size } }, 9, { properties: { Size: { type: 'VARIANT', variantOptions: ['Lg', 'Sm'] } } }).map((c) => c.label), ['Size=xs']);
  assert.deepEqual(codeCases({ Size: 'Large' }, { props: { size: api.props.size } }, 9, { properties: { Size: { type: 'VARIANT', variantOptions: ['Large', 'Small'] } } }), [], 'never a second drawing of an option Figma only spells another way');
});

test('an option only the code has is drawn under the name its control has, whatever Figma calls it', () => {
  const tone = { type: 'string', options: ['calm', 'loud'] };
  const figma = { properties: { State: { type: 'VARIANT', variantOptions: ['Fine', 'Waiting'] } } };
  const cases = codeCases({ State: 'Fine' }, { props: { tone } }, 9, figma, [{ role: 'value', figma: 'State', code: 'tone', values: { Fine: 'calm' } }]);
  assert.deepEqual(cases, [{ label: 'State=loud', props: { State: 'loud' } }], 'Fine is calm, and is drawn already');
  assert.deepEqual(codeCases({ Look: '1' }, { props: { shelfLook: { options: ['look1', 'look2', 'look3'] } } }, 9, { properties: { Look: { type: 'VARIANT', variantOptions: ['1', '2'] } } }).map((c) => c.label), ['Look=look3'], '1 is look1');
  assert.deepEqual(codeCases({ State: 'Fine' }, { props: { tone: { type: 'string' } } }, 9, figma, [{ role: 'value', figma: 'State', code: 'tone' }]), [], 'the code lists none');
  const wrote = [{ role: 'condition', figma: 'State', code: 'state', equals: 'Fine', fixed: 'good' }];
  assert.deepEqual(codeCases({ State: 'Fine' }, { props: { state: { options: ['good', 'bad'] } } }, 9, figma, wrote).map((c) => c.label), ['State=bad'], 'a word its file writes for one of them');
  assert.deepEqual(codeCases({}, { props: { edge: { options: ['left', 'right'] } } }).map((c) => c.label), ['edge=left', 'edge=right'], 'no default written: each is drawn');
  assert.deepEqual(codeCases({}, { props: { edge: { options: ['left', 'right'], default: 'left' } } }).map((c) => c.label), ['edge=right']);
});

test('a size Figma has for one prop is never the size of another whose name ends the same', () => {
  const sizes = { options: ['s', 'm'], default: 'm' }, figma = { properties: { size: { type: 'VARIANT', variantOptions: ['s', 'm'] } } };
  const cases = codeCases({ size: 'm' }, { props: { shelfSize: sizes, buttonSize: sizes } }, 9, figma, [{ role: 'value', figma: 'size', code: 'shelfSize', values: { s: 's', m: 'm' } }]);
  assert.deepEqual(cases.map((c) => c.label), ['buttonSize=s']);
});

test('a place a slot goes is no switch, however the prop is named', () => {
  const slot = { guid: { sessionID: -1, localID: -1 } }, api = { props: { hugContent: { type: 'boolean' } } };
  assert.deepEqual(codeCases({ Content: slot }, api).map((c) => c.label), ['hugContent=true']);
  const [k] = codeControls([], apiView({ file: 'Shelf.vue', props: api.props }), { 'Content#1:2': { type: 'SLOT', defaultValue: slot } });
  assert.deepEqual([k.label, k.prop, k.default], ['hugContent', 'hugContent', false]);
  const [z] = codeControls([], apiView({ file: 'Shelf.vue', props: { stripedBackground: { type: 'boolean' } } }), { 'Background#1:3': { type: 'INSTANCE_SWAP', defaultValue: '1:9' } });
  assert.equal(z.label, 'stripedBackground', 'nor the component swapped in there');
});

test('a drawing that stops with an error is said as broken, never left silent', async () => {
  const r = await drawnOr(async () => { throw new TypeError('options is not iterable\nat draw'); });
  assert.deepEqual([r.broke, r.why, r.markup], [true, 'options is not iterable', {}]);
  assert.equal(await drawnOr(async () => 7), 7);
});

test('an object only another case is given is never in the code of the drawing without it', () => {
  const given = { default: { props: { tabs: [1] } }, 'withRibbon=true': { props: { tabs: [1], ribbon: { label: 'New' } } } };
  assert.deepEqual(listsAtRest({ tabs: [1], ribbon: { label: 'New' }, rows: [2] }, given), { tabs: [1] }, 'rows was never given: the code never says it');
  assert.deepEqual(listsAtRest({ ribbon: 1 }, null), { ribbon: 1 });
});
