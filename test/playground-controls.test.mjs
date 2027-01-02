// Every prop of a component has a control in its Playground, or the page says why it has none (playground-controls.mjs):
// an icon chosen from the system's, a slot filled where the component itself puts it, and a reason for each prop left.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playgroundFills, metWaits, openAsDrawn, declaredNames, drawnValues, caseCode, neverGiven, unsaidWords, unsetCases, propsAnswered, slotFor, iconNamed, stillControls, onElement, handedOn, unsetChoices, reachablePairs, pairsAsGiven, asDeclared } from '../lib/playground-controls.mjs';
import { apiView, codeControls } from '../lib/control-center-data.mjs';
import { asCode, codeCases, optionCases, offCases, asideOut, pairCases, pairLimit, playgroundCases, slotMark, slotChanges, wordsChange, givenMore, askedIn, saidIn, SLOT_CASE } from '../lib/component-harness.mjs';
import { playgroundRead, playgroundLines } from '../lib/playground-check.mjs';

const ICONS = ['icon-spark', 'icon-shut'];

test('markup and CSS: an icon in the part its switch shows, a slot where the page marks it', () => {
  const c = { name: 'acmeTile', markup: '<div class="acmeTile"><span class="acmeTile-icon"><svg><use href="#icon-spark"/></svg></span><p>Text</p></div>',
    controls: [{ label: 'Show Icon', type: 'BOOLEAN', default: true, part: '.acmeTile-icon' }], slots: [{ name: 'Main Content', preferred: ['chip'], preferredOnly: true }] };
  const defs = { 'Show Icon#1:0': { type: 'BOOLEAN' }, 'Icon Content#1:1': { type: 'INSTANCE_SWAP' }, 'Main Content#1:2': { type: 'SLOT' } };
  const { fills, noControl } = playgroundFills(c, { defs, icons: ICONS });
  assert.deepEqual(fills.map((f) => [f.label, f.kind, f.part, f.show]), [['Icon Content', 'icon', '.acmeTile-icon', 'Show Icon'], ['Main Content', 'slot', undefined, undefined]]);
  assert.deepEqual([fills[1].preferred, fills[1].only], [['chip'], true], 'what Figma says may go there');
  assert.deepEqual(noControl, []);
  // With no icon sheet to choose from, it says so instead of leaving the prop out.
  const none = playgroundFills(c, { defs, icons: [] });
  assert.deepEqual(none.noControl.map((n) => [n.label, n.short]), [['Icon Content', 'No icons read']]);
  assert.ok(propsAnswered({ ...c, ...none }, { defs }).every((p) => p.control || p.why));
});

test("a framework's slot is found where its build drew the mark, and one its build left out says so", () => {
  const c = { name: 'AcmeCard', renders: [{}], markup: '<div><svg></svg><p></p></div>', controls: [], api: { slots: ['default', 'footer', 'icon'], props: [{ name: 'items', type: 'array' }, { name: 'onPick', type: 'function' }, { name: 'columns', type: 'number' }] } };
  const { fills, noControl } = playgroundFills(c, { icons: ICONS, drawn: `<div>${slotMark('icon')}<p>${slotMark('default')}</p></div>` });
  assert.deepEqual(fills.map((f) => [f.label, f.kind, f.slot]), [['Content', 'slot', 'default'], ['icon', 'icon', 'icon']]);
  assert.deepEqual(noControl.map((n) => [n.label, n.short]), [['footer', 'Not shown'], ['items', 'A list'], ['onPick', 'Behaviour'], ['columns', 'A number']]);
  assert.ok(noControl.every((n) => n.why.length > 20 && !n.why.includes(';')), 'each in words a person reads');
});

test('an icon the code names by a word is a control, written as the code writes it', () => {
  assert.deepEqual(iconNamed('<b><svg><use href="#icon-spark"></use></svg></b>', 'spark', ICONS), { was: 'icon-spark', prefix: 'icon-' });
  assert.equal(iconNamed('<b><svg><path/></svg></b>', 'spark', ICONS), null, 'an icon drawn from the code\'s own files is none of the page\'s');
  const c = { name: 'AcmeButton', renders: [{}], markup: '<button><svg><use href="#icon-spark"></use></svg></button>', controls: [], api: { slots: [], props: [{ name: 'icon', type: 'string' }] } };
  const { fills } = playgroundFills(c, { icons: ICONS, given: { props: { icon: 'spark' } } });
  assert.deepEqual([fills[0].prop, fills[0].prefix], ['icon', 'icon-']);
});

test('slotFor pairs a Figma slot with the code\'s by name, and never guesses between two', () => {
  assert.equal(slotFor('Icon Content', ['default', 'icon']), 'icon');
  assert.equal(slotFor('Content', ['default', 'icon']), 'default');
  assert.equal(slotFor('Avatar', ['header', 'footer']), null);
});

test('a prop with no type written is read from its default: false is an on/off one, words the drawing shows are a text', () => {
  const api = { props: [{ name: 'disabled', default: 'false' }, { name: 'heading', default: 'A tile' }, { name: 'note', default: 'Never shown' }] };
  const out = codeControls([], api, {}, [], { markup: '<h3>A tile</h3>' });
  assert.deepEqual(out.map((k) => [k.label, k.type, k.default]), [['disabled', 'BOOLEAN', false], ['heading', 'TEXT', 'A tile']]);
});

test('an option that only dresses what a page wrote itself has no control, and says why', () => {
  const api = apiView({ file: 'acme-tile.js', props: { dress: { type: 'boolean', default: 'false', description: 'Light DOM: style the page\'s own markup inside it.' }, wide: { type: 'boolean', default: 'false' } }, slots: {}, events: [] });
  const controls = codeControls([], api, {}, [], null);
  assert.deepEqual(controls.map((k) => k.label), ['wide']);
  const { noControl } = playgroundFills({ name: 'acmeTile', renders: [{}], markup: '<div></div>', controls, api }, {});
  assert.deepEqual(noControl.map((n) => [n.label, n.short]), [['dress', 'Page markup']]);
});

test('an option with no value of its own opens as Not set, and one the component must be given or sets itself does not', () => {
  const api = { props: [{ name: 'tone', values: ['loud', 'quiet'] }, { name: 'look', values: ['tight'] }, { name: 'size', values: ['s', 'm'], default: 'm' }, { name: 'kind', values: ['a', 'b'], required: true }] };
  assert.deepEqual(codeControls([], api, {}, [], null).map((k) => [k.label, k.default, k.options.map((o) => o.label)]), [['tone', '', ['', 'loud', 'quiet']], ['look', '', ['', 'tight']], ['size', 'm', ['s', 'm']], ['kind', 'a', ['a', 'b']]]);
  assert.deepEqual(codeCases({}, { props: { tone: { options: ['loud', 'quiet'] } } }).map((c) => c.label), ['tone=loud', 'tone=quiet'], 'each of its values is drawn');
});

test('each option is in a pair before any pair is added only to have more, and a large library gets fewer each', () => {
  const base = { size: 's', tone: 'a', on: false }, one = (label, p) => ({ label, props: { ...base, ...p } });
  const cases = [one('default', {}), one('size=m', { size: 'm' }), one('size=l', { size: 'l' }), one('tone=b', { tone: 'b' }), one('on=true', { on: true })];
  const all = pairCases(cases);
  assert.equal(all.of, 5, 'two sizes are never set together');
  assert.deepEqual(all.cases.find((c) => c.label === 'size=l + on=true').props, { size: 'l', tone: 'a', on: true });
  const few = pairCases(cases, 3);
  assert.deepEqual([...new Set(few.cases.flatMap((c) => c.pair))].sort(), ['on=true', 'size=l', 'size=m', 'tone=b']);
  assert.deepEqual([pairLimit(10), pairLimit(100), pairLimit(5000)], [24, 6, 2]);
});

test('what the Playground asks for beside the component\'s own cases never counts as one of them', () => {
  const cases = [{ label: 'default', props: { on: false } }];
  const asked = playgroundCases(cases, { slots: { default: true, named: ['icon'] } });
  assert.deepEqual([asked.cases[0].label, Object.keys(asked.cases[0].slots)], [SLOT_CASE, ['default', 'icon']]);
  assert.deepEqual(asked.cases.slice(1).map((c) => [c.label, Object.keys(c.slots), c.aside]), [['slot default marked', ['default'], true], ['slot icon marked', ['icon'], true], ['slot default worded', ['default'], true], ['slot icon worded', ['icon'], true]], 'each alone too');
  assert.equal(playgroundCases(cases, { slots: { default: true } }).cases.length, 2, 'one slot is already alone');
  assert.ok(wordsChange('<li><b data-dse-slot="default" class="link"></b></li>', '<li><span class="link">Sample text</span></li>'), 'words in an element of its own');
  assert.ok(wordsChange('<button aria-label="Shelf"><b data-dse-slot="default"></b></button>', '<button aria-label="Shelf">Sample text</button>'), 'a button that keeps its name');
  assert.ok(!wordsChange('<li><b data-dse-slot="default"></b></li>', '<li>Sample text</li>'));
  assert.ok(!slotChanges('<b id="a">Chip</b>', '<b id="b"><span data-dse-slot="default"></span></b>'), 'only where the content goes');
  assert.ok(slotChanges('<b>Chip</b>', '<b class="with-icon"><span data-dse-slot="icon"></span>Chip</b>'), 'the component made room for it');
  const r = asideOut({ cases: { chip: [{ label: 'default', markup: '<i></i>' }] }, failed: [{ component: 'chip', case: SLOT_CASE, of: 2, why: 'x' }] }, [{ name: 'chip', cases: [...cases, ...asked.cases] }]);
  assert.deepEqual([r.cases.chip.length, r.failed.length, r.notAside.length], [1, 0, 1]);
});

test('Figma\'s names and spellings are given to the component as its code declares them', () => {
  assert.deepEqual(asCode({ 'Size': 'Large', 'Show Icon': true }, { props: { size: { options: ['small', 'large'] } } }).size, 'large');
});

test('a pair is told in the words of its controls, and one no control can set is not kept', () => {
  const controls = [{ label: 'Size', prop: 'size', type: 'VARIANT', options: [{ label: 'xs' }, { label: 'lg' }] }, { label: 'Title text', prop: 'title', type: 'TEXT' }, { label: 'on', prop: 'on', type: 'BOOLEAN' }];
  const base = { Size: 'lg', Title: true, on: false }, pair = (props) => ({ label: 'x', props: { ...base, ...props } });
  assert.deepEqual(reachablePairs([pair({ Size: 'Extra small', on: true })], controls, base).map((r) => r.props), [{ Size: 'xs', Title: true, on: true }]);
  assert.deepEqual(reachablePairs([pair({ Size: 'Round', on: true })], controls, base), [], 'a choice the control does not offer');
  assert.deepEqual(reachablePairs([pair({ Title: false, on: true })], controls, base), [], 'a switch is not the text of the same name');
});

test('a choice a switch of Figma sets is drawn under its own name too', () => {
  const cases = [{ label: 'default', props: { Flat: false }, give: { lay: 'column' } }, { label: 'Flat=true', props: { Flat: true }, give: {} }];
  const api = { props: { lay: { options: ['row', 'column'], default: 'row' } } }, connect = [{ figma: 'Flat', kind: 'boolean', code: 'lay', role: 'condition', negated: true, fixed: 'column' }];
  assert.ok(optionCases(cases, api, connect).some((c) => c.label === 'lay=row' && c.give.lay === 'row'));
  assert.ok(!optionCases(cases, api, []).some((c) => c.label === 'lay=row'), 'drawn already, with nothing said of it');
});

test('a number opens on the one it was given, and offers only those its build drew', () => {
  const [k] = openAsDrawn([{ label: 'step', prop: 'step', type: 'VARIANT', number: true, fromCode: true, default: '', options: ['', '0', '1', '10'].map((label) => ({ label })) }], [{ label: 'default', props: {} }, { label: 'step=1', props: { step: 1 } }, { label: 'step=10', props: { step: 10 } }], { step: 0 });
  assert.equal(k.default, '0'); assert.deepEqual(k.options.map((o) => o.label), ['0', '1', '10']);
});

test('words a case takes away are taken out of its code', () => {
  assert.deepEqual(caseCode({ api: { props: [{ name: 'tone' }] } }, { props: { children: 'Tile' } }, { props: {}, left: ['tone'] }), { props: { children: null }, left: ['tone'] });
});

test('the build says how many components each check read, and what it could not', () => {
  const k = { label: 'size', type: 'VARIANT', default: 's', options: [{ label: 's' }, { label: 'l' }] };
  const r = playgroundRead([{ name: 'chip', controls: [k] }, { name: 'tile', controls: [k], renders: [{ label: 'default', props: { size: 's' }, markup: '<i></i>' }, { label: 'l', props: { size: 'l' }, markup: '<b></b>' }], pairs: [{}], pairsOf: 3 }], { defsOf: () => ({ Avatar: { type: 'INSTANCE_SWAP' } }) });
  const text = playgroundLines(r).join('\n');
  assert.match(text, /the options of 1 of 2 components held to what their own build drew\. The other 1 is read on the page itself/);
  assert.match(text, /1 of 3 pairs of options drawn together by the component itself, in 1 component\. The other 2 are put together/);
  assert.equal(r.findings.filter((f) => f.kind === 'prop-no-control').length, 2);
});

test('a control in the code\'s values finds the drawing Figma\'s name asked for, by its Code Connect file', async () => {
  const { codeControls, inCodeWords } = await import('../lib/control-center-data.mjs');
  const connect = [
    { figma: 'Size', code: 'size', kind: 'enum', role: 'value', values: { Large: 'lg', Small: 'sm' } },
    { figma: 'State', code: 'disabled', kind: 'enum', role: 'value', values: { Disabled: 'true' } },
    { figma: 'State', code: 'invalid', kind: 'enum', role: 'value', values: { Error: 'true' } },
  ];
  const api = { props: [{ name: 'size', values: ['sm', 'lg'] }, { name: 'disabled', type: 'boolean' }, { name: 'invalid', type: 'boolean' }] };
  const controls = codeControls([], api, { Size: { type: 'VARIANT', defaultValue: 'Large' }, State: { type: 'VARIANT', defaultValue: 'Rest' } }, connect);
  assert.deepEqual(controls.map((k) => [k.label, k.default]), [['Size', 'lg'], ['disabled', false], ['invalid', false]]);
  const cases = inCodeWords([{ label: 'default', props: { Size: 'Large', State: 'Rest', state: 'Rest' } }, { label: 'State=Error', props: { Size: 'Small', State: 'Error', state: 'Error' } }], controls, connect);
  assert.deepEqual(cases.map((c) => c.props), [{ Size: 'lg', disabled: false, invalid: false }, { Size: 'sm', disabled: false, invalid: true }]);
});

test('a control opens on what the first drawing was given, never on the code\'s default beside it', () => {
  const controls = [{ label: 'open', type: 'BOOLEAN', default: false }, { label: 'kind', type: 'VARIANT', default: 'one', options: [{ label: 'one' }, { label: 'Multi' }] },
    { label: 'Size', prop: 'size', type: 'VARIANT', default: 'md', options: ['md', 'lg'] }, { label: 'flush', type: 'BOOLEAN', default: false }, { label: 'title', type: 'TEXT', default: 'Words' }];
  const renders = [{ label: 'default', props: { Size: 'md' }, markup: '<dialog open></dialog>' }, { label: 'open=false', props: { Size: 'md', open: false }, markup: '<dialog></dialog>' }];
  const got = openAsDrawn(controls, renders, { open: true, kind: 'multi', size: 'lg', title: 'Other', flush: 'yes' });
  assert.deepEqual(got.map((k) => k.default), [true, 'Multi', 'md', false, 'Words'], 'a prop the case names keeps its own, and so does a value that is none of its options');
  assert.equal(controls[0].default, false, 'the controls given are left as they were');
  assert.deepEqual(openAsDrawn(controls, [], { open: true }), controls, 'nothing drawn, nothing changed');
});

test('a text opens on the words the component was given, and a switch of the code on what its example set', () => {
  const controls = [{ label: 'Site name', prop: 'aria-label', type: 'TEXT', default: '[Name]' }, { label: 'hint', prop: 'hint', type: 'TEXT', default: 'Hint', fromCode: true }, { label: 'open', prop: 'open', type: 'BOOLEAN', default: false, fromCode: true }];
  const got = openAsDrawn(controls, [{ label: 'default', props: { open: false }, markup: '<div></div>' }], { 'aria-label': 'Acme shelves', hint: '', open: true });
  assert.deepEqual(got.map((k) => k.default), ['Acme shelves', '', true]);
});

test('a value handed on to what the component is built on is said in the code, and one that says nothing is not', () => {
  assert.equal(handedOn('align', 'bottom'), true);
  assert.equal(handedOn('autoAlign', true), true);
  assert.equal(handedOn('condensed', false), false);
  assert.equal(handedOn('data-testid', 'x'), false);
  assert.equal(handedOn('size', 'lg', { 'Size#1:2': {} }), false, "Figma's own");
});

test('a prop the drawing was not given, with no default of its own, is left out of the code until it is set', () => {
  const k = (prop, type, more = {}) => ({ label: prop, prop, type, fromCode: true, ...more });
  const controls = [k('size', 'VARIANT'), k('hint', 'TEXT'), k('title', 'TEXT'), k('tone', 'VARIANT'), k('label', 'TEXT'), k('icon', 'TEXT'), k('flush', 'BOOLEAN'), { label: 'Kind', prop: 'kind', type: 'VARIANT' }];
  const api = { props: [{ name: 'size' }, { name: 'hint' }, { name: 'title' }, { name: 'tone', default: 'calm' }, { name: 'label', required: true }, { name: 'icon' }, { name: 'flush' }, { name: 'kind' }] };
  assert.deepEqual(neverGiven(controls, api, { props: { title: 'Words' }, left: ['icon'] }), ['size', 'hint', 'label', 'flush'], 'one the code requires is left to the product, and off is not the same as unsaid');
  assert.deepEqual(neverGiven([k('checked', 'BOOLEAN'), k('flush', 'BOOLEAN')], { props: [{ name: 'checked' }, { name: 'defaultChecked' }, { name: 'flush' }] }, { props: { flush: false } }), ['checked'], 'one with a starting value beside it');
  assert.deepEqual(neverGiven(controls, api, null), [], 'what it was given is not known, so nothing is left out');
});

test('a switch of the code never takes the name of a text in Figma', () => {
  const api = { props: [{ name: 'hideCaptionText', type: 'boolean', default: 'false' }] };
  const said = (type) => codeControls([], api, { 'Caption text#1:2': { type, defaultValue: 'Words' } }, [{ code: 'hideCaptionText', figma: 'Caption text', kind: 'string' }]).map((k) => [k.label, k.type]);
  assert.deepEqual(said('TEXT').filter(([, t]) => t === 'BOOLEAN').map(([l]) => l), ['hideCaptionText']);
});

test('a part of a table offers no words to put in it, since only rows or cells can stand there', () => {
  const c = { api: { props: [], slots: ['default'] }, controls: [] }, at = (html) => playgroundFills(c, { drawn: html });
  const mark = '<span data-dse-slot="default"></span>';
  assert.equal(at(`<tbody class="rows">${mark}</tbody>`).fills.length, 0);
  assert.equal(at(`<tr>${mark}</tr>`).noControl[0].short, 'Rows or cells');
  assert.equal(at(`<tr><td>One</td>${mark}</tr>`).noControl[0].short, 'Rows or cells', 'after a cell of its own');
  assert.equal(at(`<td>${mark}</td>`).fills.length, 1);
  assert.equal(at(mark).noControl[0].short, 'Only its content', 'a provider round a page');
});

test('a slot in a part the component draws only once it is given something has no place at rest, and says so', () => {
  const mark = '<span data-dse-slot="branches"></span>', c = { api: { props: [], slots: ['branches'] }, controls: [], markup: '<li><img src="a.png"><b>Shelf</b></li>' };
  const at = (html, more = {}) => playgroundFills({ ...c, ...more }, { drawn: html });
  assert.equal(at(`<li><img src="a.png"><b>Shelf</b><ul>${mark}</ul></li>`).noControl[0].short, 'Set in code');
  assert.equal(at(`<li><img src="a.png"><b>${mark}</b></li>`).fills.length, 1);
  assert.equal(at(`<li>${mark}</li>`).fills.length, 1);
});

test('words the code leaves out by default are a text, as Figma has them', () => {
  const [k] = codeControls([], { props: [{ name: 'shelfWords', default: 'false' }] }, { 'Shelf words#1:2': { type: 'TEXT', defaultValue: 'Shelf' } }, []);
  assert.deepEqual([k.type, k.default], ['TEXT', 'Shelf']);
});

test('a state starts as the code starts it, and words the code has open the field', () => {
  const of = (p) => codeControls([], { props: [p] }, {}, [])[0].default;
  assert.equal(of({ name: 'active', type: 'boolean', default: 'true' }), true);
  assert.equal(of({ name: 'active', type: 'boolean' }), false);
  assert.equal(of({ name: 'closeLabel', type: 'string', default: 'Empty the shelf' }), 'Empty the shelf');
  assert.equal(of({ name: 'closeLabel', type: 'string', default: "t('close')" }), 'Close label');
});

test('a Figma value the code has no word for reads as the value the component drew', () => {
  const size = { label: 'Size', prop: 'size', type: 'VARIANT', fromCode: true, inFigma: true, default: 'xs', options: [{ label: 'xs' }, { label: 'm' }] };
  const cases = [{ label: 'default', props: { Size: '64px', on: false } }, { label: 'on=true', props: { Size: '64px', on: true } }, { label: 'Size=16px', props: { Size: '16px' } }, { label: 'Size=m', props: { Size: 'm' } }];
  assert.deepEqual(drawnValues([size], cases, {}).map((c) => c.props.Size), ['xs', 'xs', '16px', 'm'], "nothing given: the code's default");
  assert.equal(drawnValues([size], cases, { size: 'm' })[0].props.Size, 'm', 'what a story gave it');
  assert.equal(drawnValues([{ ...size, default: '', options: [{ label: '' }, { label: 'm' }] }], cases, {})[0].props.Size, '', 'an option that sets nothing');
  assert.equal(drawnValues([size], [{ label: 'default', props: { Size: 'M' } }], {})[0].props.Size, 'M', 'one of its options is left alone');
});

test("a case that sets the code's own switch keeps it, whatever Figma's state stands at", async () => {
  const { inCodeWords } = await import('../lib/control-center-data.mjs');
  const controls = [{ label: 'disabled', prop: 'disabled', type: 'BOOLEAN', fromCode: true }], connect = [{ figma: 'State', code: 'disabled', role: 'value', values: { Disabled: 'true' } }];
  assert.deepEqual(inCodeWords([{ label: 'disabled=true', props: { State: 'Rest', disabled: true } }, { label: 'default', props: { State: 'Rest' } }], controls, connect).map((c) => c.props.disabled), [true, false]);
});

test('a value the file never hands over reads as what the case drew: the code\'s own default, or what it was given', () => {
  const controls = [{ label: 'Position', prop: 'side', type: 'VARIANT', fromCode: true, options: [{ label: 'left' }, { label: 'right' }] }];
  const renders = [{ label: 'default', props: { Position: 'Left' } }, { label: 'Position=left', props: { Position: 'left' } }, { label: 'Position=Right', props: { Position: 'Right' } }];
  const by = { default: { props: {} }, 'Position=left': { props: { side: 'left' } }, 'Position=Right': { props: { side: 'right' } } };
  assert.deepEqual(drawnValues(controls, renders, {}, by, { side: 'right' }).map((r) => r.props.Position), ['right', 'left', 'Right']);
  assert.deepEqual(drawnValues(controls, renders, {}, by).map((r) => r.props.Position), ['Left', 'left', 'Right'], 'no default said: nothing is guessed');
  // The code's own option, which its story hands to a part of it and never to the component: the case asked for it, and drew it.
  assert.deepEqual(drawnValues([{ label: 'moves', prop: 'moves', type: 'VARIANT', fromCode: true, options: [{ label: 'alone' }, { label: 'asked' }] }], [{ label: 'default', props: {} }, { label: 'moves=asked', props: { moves: 'asked' } }], {}, { default: { props: {} }, 'moves=asked': { props: {} } }, { moves: 'alone' })[1].props.moves, 'asked');
});

test('two drawings that differ only in the ids React makes up are one, and a wait is no choice', async () => {
  const { numberCases, withoutMadeIds } = await import('../lib/component-harness.mjs'), { numberControl } = await import('../lib/control-center-data.mjs');
  assert.equal(withoutMadeIds('<i id="tab-_r_2k_" aria-controls=":r1:"></i>'), withoutMadeIds('<i id="tab-_r_7_" aria-controls=":rb:"></i>'));
  const p = { name: 'count', type: 'number' }, at = (m) => ({ renders: [{ label: 'default', props: {}, markup: '<b id="_r_1_">1</b>' }, { label: 'count=10', props: { count: 10 }, markup: m }] });
  assert.equal(numberControl(p, at('<b id="_r_2_">1</b>')), null);
  assert.equal(numberControl(p, at('<b id="_r_2_">10</b>')).number, true);
  assert.deepEqual(numberCases({ props: {} }, { props: { hideDelayMs: { type: 'number' }, scrollDebounceWait: { type: 'number' }, count: { type: 'number', default: '1' } } }).map((c) => c.label), ['count=0', 'count=10', 'count=100']);
});

test('what a case was given beside the first drawing goes with it: a value, one taken away, one that is no data, never a handler', () => {
  const c = { api: { props: ['value', 'title', 'icon', 'onClose', 'children'].map((name) => ({ name })) } };
  const first = { props: { title: 'Words', value: 1 }, left: ['onClose'] };
  assert.deepEqual(caseCode(c, first, { props: { title: 'Words', value: 25, extra: true }, left: ['icon', 'onClose'] }), { props: { value: 25 }, left: ['icon'] });
  assert.deepEqual(caseCode(c, first, { props: { value: 1 }, left: ['onClose'] }), { props: { title: null } });
  assert.equal(caseCode(c, first, first), null);
  assert.equal(caseCode(c, null, first), null, 'what the first was given is not known');
});

test('words only one case shows open a field, by the Figma text that gives them and never the property that shows them', () => {
  const api = { props: [{ name: 'wrong', type: 'boolean' }, { name: 'wrongText' }] };
  const connect = [{ figma: 'Look', code: 'wrongText', kind: 'enum', role: 'condition', values: { Wrong: 'true' } }, { figma: 'Error words', code: 'wrongText', kind: 'string', role: 'value' }];
  const figma = { Look: { type: 'VARIANT', variantOptions: ['Rest', 'Wrong'], defaultValue: 'Rest' }, 'Error words': { type: 'TEXT', defaultValue: 'It went wrong' } };
  const k = codeControls([], api, figma, connect).find((x) => x.prop === 'wrongText');
  assert.deepEqual([k.label, k.type, k.default], ['Error words', 'TEXT', 'It went wrong']);
  const by = { 'wrong=true': { props: { wrong: true, wrongText: 'Wrong text' } } }, renders = [{ label: 'default', markup: '<p></p>' }, { label: 'wrong=true', markup: '<p>Wrong text</p>' }];
  assert.equal(codeControls([], api, {}, [], { markup: '<p></p>', renders, by }).find((x) => x.prop === 'wrongText')?.default, 'Wrong text');
});

test('a Figma prop with no control says which one sets it, that using it shows it, or that only Figma has it', () => {
  const c = { controls: [{ label: 'disabled', prop: 'disabled', type: 'BOOLEAN' }, { label: 'wrong', prop: 'wrong', type: 'BOOLEAN' }, { label: 'open', prop: 'open', type: 'BOOLEAN' }], api: { props: [{ name: 'disabled', type: 'boolean' }, { name: 'wrong', type: 'boolean' }, { name: 'open', type: 'boolean' }], slots: [] } };
  const defs = { State: { type: 'VARIANT', variantOptions: ['Enabled', 'Hover', 'Disabled', 'Wrong'] }, Touch: { type: 'VARIANT', variantOptions: ['Rest', 'Hover', 'Focus'] }, Unfolded: { type: 'BOOLEAN' }, Shelf: { type: 'BOOLEAN' } };
  const { noControl } = playgroundFills(c, { defs, connect: [{ figma: 'Unfolded', code: 'open', role: 'value' }] }), by = Object.fromEntries(noControl.filter((n) => n.side === 'Figma').map((n) => [n.label, n]));
  assert.equal(by.State.short, 'Set elsewhere');
  assert.match(by.State.why, /with disabled and wrong, so/);
  assert.equal(by.Touch.short, 'By using it');
  assert.match(by.Unfolded.why, /with open, so/);
  assert.equal(by.Shelf.short, 'Only in Figma');
});

test('a prop the code has under a like name nobody paired is said, never paired, and a likeness that is none is not', () => {
  const yes = (name) => [{ label: name, prop: name, type: 'BOOLEAN', fromCode: true }, { name, type: 'boolean' }], pick = (name, options) => [{ label: name, prop: name, type: 'VARIANT', options: options.map((label) => ({ label })), fromCode: true }, { name, values: options }];
  const says = (label, d, own, connect = []) => { const r = playgroundFills({ controls: own.map((x) => x[0]), api: { props: own.map((x) => x[1]), slots: [] } }, { defs: { [label]: d }, connect }); assert.ok(!r.fills.some((f) => f.label === label)); return r.noControl.find((n) => n.label === label); };
  const ON = { type: 'BOOLEAN' }, ONE_OF = { type: 'VARIANT', variantOptions: ['Left', 'Middle'] };
  const near = says('Alignment', ONE_OF, [pick('align', ['start', 'end'])]);
  assert.equal(near.short, 'Not paired'); for (const w of [/The code has align\b/, /nothing says/, /under its own name here/, /Code Connect/]) assert.match(near.why, w); assert.doesNotMatch(near.why, /;/);
  assert.equal(says('Warning message', ON, [yes('warn')]).short, 'Not paired');
  assert.equal(says('Show warning', ON, [yes('warn')]).short, 'Not paired');
  assert.equal(says('Warning message', { type: 'VARIANT', variantOptions: ['False', 'True'] }, [yes('warn')]).short, 'Not paired', 'a switch written as two options');
  const number = [{ label: 'maxFileSize', prop: 'maxFileSize', type: 'VARIANT', number: true, options: [{ label: '0' }], fromCode: true }, { name: 'maxFileSize', type: 'number' }];
  for (const [label, d, own, connect] of [
    ['Total pages', ONE_OF, [pick('page', ['1', '2'])]], ['Resizer', ONE_OF, [pick('size', ['s', 'l'])]], ['Resizer', ON, [yes('size')]],
    ['Warning text', { type: 'TEXT' }, [yes('warn')]], ['Files', ONE_OF, [number]], ['Alignment', ON, [pick('align', ['start', 'end'])]],
    ['Tabular', ON, [yes('tab')]], ['Warning message', ON, [yes('warn'), yes('warning')]], ['Warning message', ON, [yes('warn')], [{ figma: 'Alert', code: 'warn', role: 'value' }]],
  ]) assert.equal(says(label, d, own, connect).short, 'Only in Figma', label);
});

test('a Figma choice drawn the same every time is no control, and names the one that sets it', () => {
  const c = { controls: [{ label: 'Icon', type: 'BOOLEAN', default: false }, { label: 'Glow', type: 'BOOLEAN', default: false }, { label: 'Wide', type: 'BOOLEAN', default: false }],
    renders: [{ props: { Icon: false, Glow: false, Wide: false }, markup: '<b></b>' }, { props: { Icon: true, Glow: false, Wide: false }, markup: '<b></b>' }, { props: { Icon: false, Glow: true, Wide: false }, markup: '<b></b>' }, { props: { Icon: false, Glow: false, Wide: true }, markup: '<b class="wide"></b>' }] };
  const { controls, still } = stillControls(c, { connect: [{ figma: 'Icon', code: 'mark', role: 'condition' }], fills: [{ label: 'Swap icon', slot: 'mark' }] });
  assert.deepEqual(controls.map((k) => k.label), ['Wide']);
  assert.deepEqual(still.map((n) => [n.label, n.short]), [['Icon', 'Set elsewhere'], ['Glow', 'No change']]);
  assert.match(still[0].why, /with Swap icon, so/);
  const said = { controls: [], api: { props: [{ name: 'openSide' }] }, noControl: [{ label: 'Position', prop: 'openSide', side: 'Code', why: 'Always the same' }] };
  assert.equal(propsAnswered(said).find((x) => x.label === 'openSide').why, 'said by its Figma name');
});

test('a value handed through to the element is said in the code, though the component never lists it as a prop', () => {
  const drawn = '<a class="tile" href="/a?b=1&amp;c=2" title="Shelf">Tile</a>';
  assert.equal(onElement(drawn, 'href', '/a?b=1&c=2'), true);
  assert.equal(onElement(drawn, 'title', 'Shelf'), true);
  assert.equal(onElement(drawn, 'loud', 'yes'), false, 'given, and nowhere on the drawing');
  assert.equal(onElement(drawn, 'className', 'tile'), false, "the component's own class is not a value to give");
});

test('a control opens at the choice the first case was drawn with, and a case says the names it gives a screen reader', () => {
  const status = { label: 'Status', type: 'VARIANT', prop: 'status', default: 'Active', options: [{ label: 'Active' }, { label: 'Success' }] };
  assert.equal(openAsDrawn([status], [{ label: 'default', props: { Status: 'Success' } }], { status: 'finished' })[0].default, 'Success');
  assert.equal(openAsDrawn([status], [{ label: 'default', props: { Status: 'Other' } }], {})[0].default, 'Active', 'a value it does not offer changes nothing');
  const c = { api: { props: [{ name: 'open' }] } };
  assert.deepEqual(caseCode(c, { props: { open: false, 'aria-expanded': false } }, { props: { open: true, 'aria-expanded': true } }), { props: { open: true, 'aria-expanded': true } });
});

test('a choice nobody gave opens on Not set, and a pair no control reaches is left out', () => {
  const size = { label: 'size', type: 'VARIANT', fromCode: true, prop: 'size', default: 's', options: [{ label: 's' }, { label: 'm' }] }, on = { label: 'open', type: 'BOOLEAN', default: false };
  const [a, b] = unsetChoices([size, on], ['size', 'open']);
  assert.deepEqual([a.default, a.options.map((o) => o.label)], ['', ['', 's', 'm']]);
  assert.equal(b, on, 'a switch says no as well as nothing does');
  assert.equal(unsetChoices([size], [])[0], size);
  const pairs = [{ label: 'size=m + open=true', props: { size: 'm', open: true, Style: 'Plain' } }, { label: 'size=m + Style=Inline', props: { size: 'm', Style: 'Inline' } }];
  assert.deepEqual(reachablePairs(pairs, [size, on], { Style: 'Plain' }).map((r) => r.label), ['size=m + open=true']);
});

test('what Figma says the other way round from the code is set by the code\'s own control, and named as such', () => {
  const yes = (label, extra) => ({ label, type: 'BOOLEAN', fromCode: true, prop: label, default: false, ...extra });
  const c = { api: { props: [{ name: 'hideTitle' }] }, controls: [yes('hideTitle'), yes('Show title', { default: true })], renders: [{ label: 'default', props: { 'Show title': true }, markup: '<b>x</b>' }, { label: 'Show title=false', props: { 'Show title': false }, markup: '<b>x</b>' }] };
  const r = stillControls(c);
  assert.deepEqual(r.controls.map((k) => k.label), ['hideTitle']);
  assert.match(r.still[0].why, /with hideTitle, so/);
});

test('a number is a choice between those its build drew differently, and says so when none changed anything', () => {
  const r = (n, markup) => ({ label: `count=${n}`, props: { count: n }, markup }), at = { label: 'default', props: {}, markup: '<b>4</b>' };
  const api = { props: [{ name: 'count', type: 'number' }] };
  const [k] = codeControls([], api, {}, [], { props: { count: 4 }, renders: [at, r(0, '<b></b>'), r(10, '<b>10</b>'), r(100, '<b>99+</b>')] });
  assert.deepEqual([k.type, k.number, k.default, k.options.map((o) => o.label)], ['VARIANT', true, '4', ['0', '4', '10', '100']]);
  const same = [at, r(0, at.markup), r(10, at.markup)];
  assert.deepEqual(codeControls([], api, {}, [], { renders: same }), []);
  assert.equal(playgroundFills({ api: { ...api, slots: [] }, renders: same, controls: [] }).noControl[0].short, 'No change');
});

test('where a menu opens changes nothing while it is shut: said so, though each drawing makes up ids of its own', () => {
  const draw = (n) => `<button aria-haspopup="true" aria-expanded="false" id="_r_${n}_">Shelf</button>`;
  const c = { controls: [{ label: 'Position', type: 'VARIANT', default: 'Bottom', options: ['Bottom', 'Top'] }], renders: [{ label: 'default', props: { Position: 'Bottom' }, markup: draw(1) }, { label: 'Position=Top', props: { Position: 'Top' }, markup: draw(2) }] };
  const s = stillControls(c);
  assert.deepEqual(s.controls, []);
  assert.equal(s.still[0].short, 'Once open');
});

test('a number opens on the one it was drawn with, and offers only those its build drew', () => {
  const at = (v) => ({ label: v === 4 ? 'default' : `step=${v}`, props: { step: v }, markup: `<i>${v}</i>` });
  const [k] = openAsDrawn([{ label: 'step', prop: 'step', type: 'VARIANT', number: true, fromCode: true, default: '', options: ['', '1', '10'].map((label) => ({ label })) }], [at(4), at(1), at(10)], {});
  assert.deepEqual([k.default, k.options.map((o) => o.label)], ['4', ['1', '4', '10']]);
});

test('an option that only repeats another is not offered: a size by its second name, a value another property has', () => {
  const draw = (label, props, markup) => ({ label, props, markup });
  const c = { controls: [
    { label: 'size', prop: 'size', type: 'VARIANT', fromCode: true, default: 'lg', options: ['sm', 'small', 'lg'].map((label) => ({ label })) },
    { label: 'Fill', type: 'VARIANT', default: 'None', options: ['None', 'Half', 'Done', 'Failed', 'Waiting'].map((label) => ({ label })) },
    { label: 'State', type: 'VARIANT', default: 'Active', options: ['Active', 'Done', 'Failed'].map((label) => ({ label })) },
  ], renders: [draw('default', { Fill: 'None' }, '<b class="lg"></b>'), draw('size=sm', { Fill: 'None', size: 'sm' }, '<b class="sm"></b>'), draw('size=small', { Fill: 'None', size: 'small' }, '<b class="sm"></b>'),
    draw('Fill=Half', { Fill: 'Half' }, '<b class="half"></b>'), ...['Done', 'Failed', 'Waiting'].map((v) => draw(`Fill=${v}`, { Fill: v }, '<b class="on"></b>')),
    ...['Done', 'Failed'].map((v) => draw(`State=${v}`, { Fill: 'None', State: v }, `<b class="${v}"></b>`))] };
  const s = stillControls(c, { connect: [{ figma: 'Fill', code: 'value', role: 'value', kind: 'enum', values: { None: '0', Half: '50' } }] });
  assert.deepEqual(s.controls.map((k) => k.options.map((o) => o.label)), [['sm', 'lg'], ['None', 'Half', 'Waiting'], ['Active', 'Done', 'Failed']]);
});

test('a choice between two that a switch of Figma\'s sets has no control of its own', () => {
  const api = { props: [{ name: 'layout', values: ['row', 'column'] }] }, wide = [{ label: 'Wide', type: 'BOOLEAN', default: false }];
  assert.deepEqual(codeControls(wide, api, { Wide: { type: 'BOOLEAN', defaultValue: false } }, [{ figma: 'Wide', kind: 'boolean', code: 'layout', role: 'condition', fixed: 'row' }]), []);
  assert.equal(codeControls(wide, api, { Wide: { type: 'BOOLEAN', defaultValue: false } }, []).length, 1);
});

test('two props of one name are two controls, and a switch the file turns round is the code\'s own', () => {
  const api = { props: [{ name: 'defaultOpened', type: 'boolean' }, { name: 'opened', type: 'boolean' }, { name: 'hideField', type: 'boolean' }] };
  const connect = [{ figma: 'Opened', code: 'defaultOpened', role: 'value', kind: 'boolean' }, { figma: 'Opened', code: 'opened', role: 'value', kind: 'boolean' }, { figma: 'Field', code: 'hideField', role: 'value', kind: 'boolean', negated: true }];
  const out = codeControls([], api, { Opened: { type: 'BOOLEAN', defaultValue: 'true' }, Field: { type: 'BOOLEAN', defaultValue: 'true' } }, connect);
  assert.deepEqual(out.filter((k) => k.prop !== 'hideField').map((k) => k.label), ['Opened', 'opened']);
  assert.deepEqual(out.filter((k) => k.prop === 'hideField').map((k) => [k.label, k.default]), [['hideField', false]], 'Figma shows the field, so the code does not hide it');
});

test('what a choice gives beyond the props the code lists is said, and words a text of Figma\'s holds are one control', () => {
  const c = { api: { props: [{ name: 'label' }], slots: ['default'] }, controls: [{ label: 'Tile text', type: 'TEXT', default: 'Tile' }] };
  assert.deepEqual(caseCode(c, { props: { label: 'A' } }, { props: { label: 'A', checked: true } }), { props: { checked: true } });
  const drawn = '<b data-dse-whole=""><span data-dse-slot="default"></span></b>';
  assert.deepEqual(playgroundFills(c, { drawn, given: { props: { children: 'Tile' } } }).fills, []);
  assert.equal(playgroundFills(c, { drawn, given: { props: { children: 'Other' } } }).fills.length, 1);
});

test('a choice Figma rests at a word the code has none for opens on nothing set, in the control and in each case', () => {
  const k = { label: 'Mood', prop: 'tone', type: 'VARIANT', fromCode: true, inFigma: true, default: 'loud', options: [{ label: 'loud' }] }, api = { props: [{ name: 'tone', values: ['loud'] }] };
  assert.deepEqual(neverGiven([k], api, { props: { tone: '' } }), ['Mood']);
  assert.deepEqual(neverGiven([k], api, { props: {} }), ['Mood']);
  assert.deepEqual(neverGiven([k], api, { props: { tone: 'loud' } }), []);
  assert.deepEqual(neverGiven([k], { props: [{ name: 'tone', default: 'loud' }] }, { props: {} }), [], 'the code has a default of its own');
  const renders = [{ label: 'default', props: { Mood: 'Plain' } }, { label: 'Mood=loud', props: { Mood: 'loud' } }];
  assert.deepEqual(unsetCases(renders, [k], ['Mood'], { default: { props: { tone: '' } }, 'Mood=loud': { props: { tone: 'loud' } } }).map((r) => r.props.Mood), ['', 'loud']);
});

test('a switch only the story turns on is drawn off too', () => {
  const api = { props: { opens: { type: 'boolean' }, wide: { type: 'boolean' }, tall: { type: 'boolean', default: 'true' } } };
  assert.deepEqual(offCases([{ label: 'default', props: { a: 1 } }], api, (p) => p !== 'wide'), [{ label: 'opens=false', props: { a: 1, opens: false } }]);
});

test('a control named as the code names it holds what each case gave that prop, not Figma\'s of a like name', () => {
  const controls = [{ label: 'Opened', prop: 'defaultOpened', type: 'BOOLEAN', fromCode: true, default: true }, { label: 'opened', prop: 'opened', type: 'BOOLEAN', fromCode: true, ownName: true, default: false }];
  const renders = [{ label: 'default', props: { Opened: true, opened: true } }, { label: 'opened=true', props: { Opened: true, opened: true } }];
  const by = { default: { props: { defaultOpened: true } }, 'opened=true': { props: { defaultOpened: true, opened: true } } };
  assert.deepEqual(drawnValues(controls, renders, by.default.props, by).map((r) => r.props.opened), [false, true]);
  assert.deepEqual(reachablePairs([{ props: { Title: false } }], [{ label: 'title', kind: 'slot', slot: 'title' }], { Title: true }), [], 'a place for words turns nothing off');
});

test('words the component takes into its own shadow root are drawn by its build', () => {
  const at = (x) => `<my-bar><template shadowrootmode="open"><my-list>${x}</my-list></template></my-bar>`, out = (x) => `<my-bar><template shadowrootmode="open"><slot></slot></template>${x}</my-bar>`;
  const mark = '<span data-dse-slot="default"></span>';
  assert.equal(wordsChange(at(mark), at('Sample text')), true);
  assert.equal(wordsChange(out(mark), out('Sample text')), false);
});

test('two options drawn together say the switch their story turned on, and never undo what was chosen', () => {
  const controls = [{ label: 'open', prop: 'open', type: 'BOOLEAN', fromCode: true }, { label: 'kept', prop: 'kept', type: 'BOOLEAN', fromCode: true }];
  const pair = (label, props) => ({ label, props, pair: label.split(' + ') }), by = { 'size=l + kept=true': { props: { open: true, kept: true } }, 'open=false + size=l': { props: { open: true } } };
  assert.deepEqual(pairsAsGiven([pair('size=l + kept=true', { open: false, kept: true, size: 'l' }), pair('open=false + size=l', { open: false, size: 'l' })], controls, by).map((p) => p.props.open), [true, false]);
  assert.deepEqual(pairsAsGiven([pair('a=b + c=d', { open: false })], controls, by)[0].props, { open: false }, 'nothing known: as it was');
});

test('a word its file writes that the code lists nowhere is an option, and opens the control', () => {
  const size = { label: 'Size', prop: 'size', type: 'VARIANT', fromCode: true, default: '', options: [{ label: '' }, { label: 'sm' }] };
  const [k] = openAsDrawn([size], [{ label: 'default', props: { Size: 'md' } }], { size: 'md' });
  assert.deepEqual([k.default, k.options.map((o) => o.label)], ['md', ['md', 'sm']]);
});

test("a word of Figma's the code's own choice has not is never handed to it, however Figma spells the property", () => {
  const api = { props: { kind: { type: 'ShelfKind', options: ['', 'boxed'] } } };
  assert.deepEqual(asCode({ Kind: 'Words and icon', kind: 'Words and icon' }, api), {});
  assert.deepEqual(asCode({ Kind: 'Boxed', kind: 'Boxed' }, api), { kind: 'boxed' });
  const by = [{ figma: 'Look', code: 'kind', role: 'value', kind: 'enum', values: { Boxed: 'boxed' } }], open = { props: { kind: { type: 'string', options: ['', 'boxed'] } } };
  assert.deepEqual(asCode({ Look: 'Plain', look: 'Plain', Kind: 'Words and icon', kind: 'Words and icon' }, open, by), {}, 'the file gives that prop another property of Figma\'s');
  assert.deepEqual(asCode({ Look: 'Boxed', look: 'Boxed', Kind: 'Words and icon', kind: 'Words and icon' }, open, by), { kind: 'boxed' });
});

test('a place its code names twice is offered once, and a bare attribute on the element is said', () => {
  const c = { api: { slots: ['default', 'end', 'default'], props: [] }, controls: [], markup: '<acme-shelf></acme-shelf>' };
  assert.deepEqual(playgroundFills(c, { drawn: `<acme-shelf><p>Own</p>${slotMark('default')}${slotMark('end')}</acme-shelf>` }).fills.map((f) => f.slot), ['default', 'end']);
  assert.deepEqual([onElement('<acme-shelf rail-mode="">', 'rail-mode', true), onElement('<acme-shelf><i rail-mode=""></i></acme-shelf>', 'rail-mode', true)], [true, false]);
});

test("words drawn with a property only the example gives are placed by the page instead, and a slot called children is the default one", () => {
  const rest = '<acme-rows style="margin: 0px;"><template shadowrootmode="open"><ul aria-label=""></ul></template>Rows</acme-rows>';
  assert.equal(givenMore(rest, rest.replace('<acme-rows', '<acme-rows label="Share with"').replace('Rows<', 'Sample text<'), ['label']), true);
  assert.equal(givenMore(rest, rest.replace('<acme-rows', '<acme-rows data-filled=""'), ['label']), false, 'what the component says of itself is no property');
  assert.equal(givenMore(rest, rest.replace('<acme-rows', '<acme-rows help-text="A"'), ['helpText']), true);
  assert.equal(givenMore('<acme-row label="">', '<acme-row label="Bold">', ['label']), true, 'empty at rest');
  // A property the component gives itself for what is in it is none of its example's.
  const headed = rest.replace('<acme-rows', '<acme-rows with-header=""'), own = ['withHeader', 'label'];
  assert.equal(givenMore(rest, headed, askedIn({ props: { label: '' } }, own)), false);
  assert.equal(givenMore(rest, headed, askedIn({ props: { 'with-header': true } }, own)), true, 'one its example writes still is');
  assert.deepEqual([askedIn(null, own), askedIn({ props: {}, left: ['label'] }, own)], [own, ['label']]);
  assert.equal(saidIn('<acme-tick><template><style>a{}</style><b>Name</b></template>Tick <i>me</i> &amp; go</acme-tick>', 'Tick me & go'), true);
  assert.equal(saidIn('<acme-tick><template><b>Name</b></template></acme-tick>', 'Tick me'), false);
  const c = { api: { props: [], slots: ['default', 'children'] } }, drawn = '<acme-pile><b data-dse-slot="default"></b><b data-dse-slot="children"></b></acme-pile>';
  assert.deepEqual(playgroundFills(c, { drawn }).fills.map((f) => f.slot), ['default']);
  assert.deepEqual(playgroundFills({ api: { props: [], slots: ['children'] } }, { drawn }).fills.map((f) => f.slot), ['children'], 'alone, it is a place of its own');
});

test('words written between the tags that the component drew without are left out of its code', () => {
  const c = { api: { syntax: 'html' }, codeConnect: { props: [{ figma: 'Value text', code: 'default', slot: true, kind: 'string', role: 'value' }] }, controls: [{ label: 'Value text', type: 'TEXT', default: 'Tick me' }, { label: 'Hint', type: 'TEXT', default: 'Hint' }] };
  assert.deepEqual(unsaidWords(c, { props: {} }, () => false), ['Value text']);
  assert.deepEqual(unsaidWords(c, { props: {} }, () => true), [], 'drawn with them');
  assert.deepEqual(unsaidWords(c, { props: {}, text: 'Tick me' }, () => false), []);
  assert.deepEqual(unsaidWords({ ...c, api: { syntax: 'jsx' } }, { props: {} }, () => false), []);
});

test('a choice the drawing opened loses its Not set, and a prop given under a name of its own is not taken for its twin', () => {
  const size = { label: 'size', prop: 'size', fromCode: true, type: 'VARIANT', default: '', options: ['', 'sm', 'md'].map((label) => ({ label })) };
  const old = { label: 'ariaLabel', prop: 'ariaLabel', fromCode: true, type: 'TEXT', default: '' };
  const renders = [{ label: 'default', props: {}, markup: '<button aria-label="Open the shelf"></button>' }], given = { size: 'md', 'aria-label': 'Open the shelf' };
  const [a, b] = openAsDrawn([size, old], renders, given, ['size', 'ariaLabel', 'aria-label']);
  assert.equal(a.default, 'md');
  assert.deepEqual(a.options.map((o) => o.label), ['sm', 'md']);
  assert.equal(b.default, '', 'the words are aria-label\'s');
  assert.deepEqual(declaredNames({ props: [{ name: 'ariaLabel' }, { name: 'ariaTitle', attr: 'aria-title' }, { name: 'size' }] }), ['ariaLabel', 'aria-label', 'ariaTitle', 'size'], 'every element takes aria-label, whether or not the code lists it');
  assert.equal(openAsDrawn([old], renders, given, ['ariaLabel'])[0].default, 'Open the shelf', 'with no such twin, they are its own');
  assert.deepEqual(openAsDrawn([size], renders, {}, ['size'])[0], size, 'nothing said: Not set stays');
  const api = { props: [{ name: 'size' }, { name: 'ariaLabel' }, { name: 'aria-label' }] };
  assert.deepEqual(neverGiven([size, old], api, { props: given }), ['ariaLabel']);
  assert.deepEqual(neverGiven([old], { props: [{ name: 'ariaLabel', attr: 'aria-label' }] }, { props: given }), [], 'its own attribute');
  assert.deepEqual(neverGiven([old], { props: [{ name: 'ariaLabel' }] }, { props: given }), ['ariaLabel'], 'the one every element takes, never this prop');
});

test('a field that waits for a switch the page has not got is never disabled for ever: the switch comes back, or it waits for what shows its words', () => {
  const r = (label, props, markup) => ({ label, props, markup }), text = (label, words, by) => ({ label, prop: label, type: 'TEXT', default: words, onlyWith: [{ label: by, on: true }] });
  const at = { Label: true, State: 'Rest', bad: false };
  const c = { controls: [text('Label text', 'Shelf', 'Label'), text('Error text', 'Torn', 'State'), text('Hint', 'Always', 'Show hint'), text('Lost', 'Nowhere', 'State'), { label: 'bad', prop: 'bad', type: 'BOOLEAN', default: false }],
    renders: [r('default', at, '<b>Shelf</b><i>Always</i>'), r('Label=false', { ...at, Label: false }, '<i>Always</i>'), r('bad=true', { ...at, bad: true }, '<b>Shelf</b><i>Always</i><u>Torn</u>')] };
  const m = metWaits(c, { noControl: [{ label: 'Label', short: 'Set elsewhere', at: 4 }, { label: 'State', short: 'Set elsewhere' }] }), by = Object.fromEntries(m.controls.map((k) => [k.label, k]));
  assert.deepEqual(by.Label, { label: 'Label', type: 'BOOLEAN', default: true, at: 4 }, 'its build drew it off, so it is a switch');
  assert.deepEqual(by['Label text'].onlyWith, [{ label: 'Label', on: true }]);
  assert.deepEqual(by['Error text'].onlyWith, [{ label: 'bad', on: true }], 'what brings its words');
  assert.equal(by.Hint.onlyWith, undefined, 'shown as the component opens'); assert.equal(by.Lost.onlyWith, undefined, 'shown by nothing drawn: a field all the same');
  assert.deepEqual(m.noControl.map((n) => n.label), ['State']);
  const connect = [{ figma: 'State', code: 'bad', role: 'value', values: { Error: 'true' } }, { figma: 'State', code: 'Lost', role: 'condition', values: { Error: 'true' } }, { figma: 'State', code: 'off', role: 'value', values: { Off: 'true' } }];
  assert.deepEqual(metWaits(c, { connect }).controls.find((k) => k.label === 'Lost').onlyWith, [{ label: 'bad', on: true }], 'its file writes both at the same choice');
  // One that is a choice, freed and seen to change nothing, is no control.
  const flat = metWaits({ controls: [{ label: 'Open', prop: 'open', type: 'BOOLEAN', default: false, at: 3, onlyWith: [{ label: 'Folds', on: true }] }], renders: [r('default', { Open: false }, '<b>A</b>'), r('Open=true', { Open: true }, '<b>A</b>')] });
  assert.deepEqual([flat.controls, flat.noControl.map((n) => [n.label, n.short])], [[], [['Open', 'No change']]]);
  // Nothing drawn by its own build, or the one waited for a slot of the page's: as before, or free.
  assert.equal(metWaits({ controls: [text('A', 'x', 'B')] }).controls[0].onlyWith, undefined);
  assert.deepEqual(metWaits({ controls: [text('A', 'x', 'B')] }, { beside: [{ label: 'B' }] }).controls[0].onlyWith, [{ label: 'B', on: true }]);
});

test('what a web component was given is said by the names its code declares, never as a page lower-cases them', () => {
  const api = { tag: 'acme-shelf', props: [{ name: 'imgSrc' }, { name: 'open' }, { name: 'ariaLabel' }] };
  assert.deepEqual(asDeclared({ props: { imgsrc: 'a.png', open: true, 'aria-label': 'Tools', rail: 'on' }, text: 'x' }, api), { props: { imgSrc: 'a.png', open: true, 'aria-label': 'Tools', rail: 'on' }, text: 'x' });
  assert.deepEqual(asDeclared({ props: { imgsrc: 'a.png', imgSrc: 'b.png' } }, api).props, { imgSrc: 'b.png' }, 'its own name wins');
  const react = { props: { imgsrc: 'a.png' } };
  assert.equal(asDeclared(react, { props: [{ name: 'imgSrc' }] }), react);
  assert.equal(asDeclared(undefined, api), undefined);
});

test('an option that takes one value has a control: not set, or that value', () => {
  const api = apiView({ file: 'acme-row.ts', props: { look: { options: ['compact'] }, fixed: { options: ['only'], default: 'only' } }, slots: {}, events: [] });
  const controls = codeControls([], api, {}, [], null);
  assert.deepEqual(controls.map((k) => [k.label, k.type, k.default, k.options.map((o) => o.label)]), [['look', 'VARIANT', '', ['', 'compact']]]);
  const { noControl } = playgroundFills({ name: 'acmeRow', renders: [{}], markup: '<div></div>', controls, api }, {});
  assert.deepEqual(noControl.map((n) => n.label), ['fixed'], 'one that always stands at its only value has nothing to choose, and says why');
});
