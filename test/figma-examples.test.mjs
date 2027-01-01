// The examples the design team placed in Figma: read in parts, the best kept, and each component opened as one of them
// (its words, its icons, a list's items) in the control center's Playground.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { examplesCaptureScript, examplesSnapshot, bestExample, readExamplesWith } from '../lib/figma-examples.mjs';
import { node, frame, label } from './figma-standin.mjs';
import { harnessCases } from '../lib/component-harness.mjs';
import { listSamples } from '../lib/vue-harness.mjs';

const BAR = { page: 'navigation', frame: 'Horizontal Examples', props: { style: '1' }, texts: [], items: ['home-m:Home', 'arrows-m:Transfers', 'bell-m:Alerts'].map((x, i) => ({ component: 'navigation/LinkCompact', props: { mainIcon: x.split(':')[0], LabelContent: x.split(':')[1], showLabel: true, state: i === 0 ? 'selected' : 'default' }, texts: [x.split(':')[1]] })) };

test('the parts of a read become one snapshot; the example with real words is the one a component opens with', () => {
  const snap = examplesSnapshot([JSON.stringify({ _read: 't', next: 2, components: { a: [{ props: { labelContent: 'Label' }, texts: ['Label'] }, { props: { labelContent: 'Pay' }, texts: ['Pay'] }] } }), `wrapped: ${JSON.stringify({ next: null, components: { 'navigation/RailWide': [BAR] } })}`]);
  assert.deepEqual(Object.keys(snap.components), ['a', 'navigation/RailWide']);
  assert.equal(bestExample(snap, 'a', { properties: { 'labelContent#1:2': { type: 'TEXT', defaultValue: 'Label' } } }).props.labelContent, 'Pay', 'Figma\'s placeholder words come last');
  assert.equal(bestExample(snap, 'none'), null);
});

test('read through figma-cli in parts: a part cut at its size is read a component at a time, a dropped one again', async () => {
  const seen = [];
  let dropped = false;
  const run = async (script) => {
    const from = Number(/FROM = (\d+)/.exec(script)[1]), count = Number(/COUNT = (\d+)/.exec(script)[1]);
    seen.push(`${from}+${count}`);
    if (from === 0 && count > 1) return '… output cut at 20000 of 30000 characters';
    if (from === 1 && !dropped) { dropped = true; return '✗ Not connected to Figma'; }
    return JSON.stringify({ next: from + 1 < 3 ? from + 1 : null, components: { [`c${from}`]: [{ props: {}, texts: [] }] } });
  };
  const snap = await readExamplesWith(run, { count: 4, wait: 0 });
  assert.deepEqual(Object.keys(snap.components), ['c0', 'c1', 'c2']);
  assert.deepEqual(seen, ['0+4', '0+1', '1+4', '1+4', '2+4']);
});

test('a component opens as its example: its words and icons in every case, a list\'s items its example\'s', () => {
  const entry = { properties: { 'labelContent#1:2': { type: 'TEXT', defaultValue: 'Label' }, 'iconContent#1:3': { type: 'INSTANCE_SWAP', defaultValue: '9:9' }, size: { type: 'VARIANT', defaultValue: 's', variantOptions: ['s', 'm'] } } };
  const cases = harnessCases(entry, 8, { props: { labelContent: 'Pay', iconContent: 'wallet-m', size: 'm' } });
  assert.equal(cases[0].props.labelContent, 'Pay');
  assert.equal(cases[0].props.iconContent, 'wallet-m');
  assert.equal(cases[0].props.size, 's', 'a variant stays Figma\'s default: the controls start there');
  assert.ok(cases.every((c) => c.props.labelContent === 'Pay'));
  const tpl = '<template><div><tab v-for="(tab, index) in tabs" :key="index" :selected="tab.selected" :icon="tab.icon" :label="tab.label" @clicked="emit(\'clicked\', tab.id)"/></div></template>';
  const tabs = listSamples(tpl, ['tabs'], {}, BAR, { 'home-m': 'm/home-m', 'arrows-m': 'm/arrows-m', 'bell-m': 'm/bell-m' }).tabs;
  assert.deepEqual(tabs, [
    { selected: true, icon: 'm/home-m', label: 'Home', id: 1 },
    { selected: false, icon: 'm/arrows-m', label: 'Transfers', id: 2 },
    { selected: false, icon: 'm/bell-m', label: 'Alerts', id: 3 },
  ]);
  assert.deepEqual(listSamples(tpl, ['tabs'], {}, null, {}).tabs.map((t) => t.label), ['Label 1', 'Label 2', 'Label 3'], 'with no example, as before');
});

// Figma holds back what is inside a page nobody opened, and inside a nested piece until it has been asked for once. A
// read that looks once finds those pieces empty, and their words were missing from the component's example.
test('the words of a piece nobody has opened are read, however deep it sits', async () => {
  const late = (inst, when, kids) => { let asked = false; for (const k of kids) k.parent = inst; Object.defineProperty(inst, 'children', { get() { if (when() && asked) return kids; if (when()) asked = true; return []; } }); return inst; };
  let open = false;
  const instance = (name, props = {}) => node({ type: 'INSTANCE', name, componentProperties: {}, getMainComponentAsync: async () => ({ name }), ...props });
  const words = (s) => label({ name: 'Label', characters: s });
  // A shelf holding its own title and two tiles, each tile's words one piece further in.
  const tile = (s) => late(instance('tile'), () => open, [late(instance('tileWords'), () => open, [words(s)])]);
  const shelf = late(instance('shelf'), () => open, [words('New this week'), tile('Maps'), tile('Atlases')]);
  const main = frame({ type: 'COMPONENT', id: '1:1', name: 'shelf', componentPropertyDefinitions: {}, getInstancesAsync: async () => [shelf] }, []);
  const parts = node({ type: 'PAGE', id: '0:1', name: 'Parts' }, [main]), screens = node({ type: 'PAGE', id: '0:2', name: 'Screens' }, [frame({ name: 'Home' }, [shelf])]);
  const figma = { root: { name: 'Acme', children: [parts, screens] }, loadAllPagesAsync: async () => { open = true; }, getNodeByIdAsync: async () => null };
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
  const snap = examplesSnapshot(await new AsyncFunction('figma', examplesCaptureScript())(figma));
  assert.equal(snap.components.shelf?.length, 1, JSON.stringify(snap.components));
  const [example] = snap.components.shelf;
  assert.deepEqual(example.texts, ['New this week']);
  assert.deepEqual(example.items.map((x) => [x.component, x.texts]), [['tile', ['Maps']], ['tile', ['Atlases']]]);
});

// Figma numbers the words it puts in by itself ("Label 1", "Title 2"): they say nothing more than the word alone, so an
// example that holds only those comes after one somebody wrote.
test('a placeholder with a number after it is still a placeholder: the example with words of its own comes first', async () => {
  const use = (s) => node({ type: 'INSTANCE', name: 'tile', componentProperties: {}, getMainComponentAsync: async () => ({ name: 'tile' }) }, [label({ name: 'Label', characters: s })]);
  const numbered = use('Label 1'), written = use('Pay');
  const main = frame({ type: 'COMPONENT', id: '1:1', name: 'tile', componentPropertyDefinitions: {}, getInstancesAsync: async () => [numbered, written] }, []);
  const figma = { root: { name: 'Acme', children: [node({ type: 'PAGE', id: '0:1', name: 'Parts' }, [main]), node({ type: 'PAGE', id: '0:2', name: 'Screens' }, [frame({ name: 'Home' }, [numbered, written])])] }, loadAllPagesAsync: async () => {}, getNodeByIdAsync: async () => null };
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
  const snap = examplesSnapshot(await new AsyncFunction('figma', examplesCaptureScript())(figma));
  assert.deepEqual(snap.components.tile.map((e) => e.texts), [['Pay'], ['Label 1']]);
});
