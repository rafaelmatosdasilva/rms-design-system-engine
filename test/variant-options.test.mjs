// A variant property with one option, and an option that draws exactly as another of its property does
// (library-rules.mjs): each said with what to do, and the second judged only where the capture can tell.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryRules, variantsTold } from '../lib/library-rules.mjs';
import { grammarOf, familyOf, shapeOf, fixOf } from '../lib/construction-grammar.mjs';
import { KEEPS, captureWaits } from '../lib/capture-waits.mjs';

const fns = { familyOf, shapeOf };
const rule = (x, id) => libraryRules(x, fns).find((r) => r.id === id);
const off = (r) => r.items.filter((i) => !i.fits).map((i) => [i.component, i.value]);
const V = (options, def) => ({ type: 'VARIANT', variantOptions: options, ...(def ? { defaultValue: def } : {}) });
const T = { type: 'TEXT', defaultValue: 'Go' };

test('a variant property with one option is said, with its option, and the fix removes the property', () => {
  const props = {
    chipFilter: { properties: { Size: V(['s', 'm']), Type: V(['Default']) } },
    tagStatus: { properties: { Tone: V(['info', 'warning']) } },
    photoPanel: { properties: { 'captionText#1:0': T } },
  };
  const r = rule({ props }, 'variant-more-than-one');
  assert.deepEqual(off(r), [['chipFilter', 'Type has one option, Default']]);
  // A component with no variant property is no case: it asks nothing.
  assert.deepEqual(r.items.map((i) => i.component), ['chipFilter', 'tagStatus']);
  assert.match(fixOf(r, r.items[0]).say, /^Remove the property and keep what its one option draws: Type has one option, Default$/);
});

// A component the capture can tell: auto layout, a text property's label, and an icon, every value bound.
const label = { t: 'TEXT', n: 'label', styles: { text: 'Body/M' }, wired: { characters: 'captionText' } };
const tree = (kids = [label], extra = {}) => ({ t: 'COMPONENT', layout: { dir: 'HORIZONTAL', w: 'HUG', h: 'HUG', pad: [8, 12, 8, 12], gap: 4 }, c: kids, ...extra });
const fill = (token) => ({ '': { fills: token } });
const told = { hygiene: { rawCount: 0, values: 6 } };
const KEEP = { _keeps: KEEPS };
// Four variants of State × Size: each [name, tree index, binds].
const comp = (variants, trees = [tree()]) => ({ trees, variants: variants.map(([vn, i]) => [vn, i]), binds: Object.fromEntries(variants.map(([vn, , b]) => [vn, b])) });
const lib = (components) => ({
  skeleton: { ...KEEP, ...Object.fromEntries(components.map(([n, sk]) => [n, sk])) },
  props: Object.fromEntries(components.map(([n, , p]) => [n, { properties: p }])),
  values: Object.fromEntries(components.map(([n]) => [n, told])),
});
const stateSize = { 'captionText#1:0': T, State: V(['Default', 'Hover', 'Focus'], 'Default'), Size: V(['s', 'm'], 's') };

test('an option that draws as another on every variant it makes is said, naming the one it is like', () => {
  const buttonish = comp([
    ['State=Default, Size=s', 0, fill('action/rest')], ['State=Hover, Size=s', 0, fill('action/hover')], ['State=Focus, Size=s', 0, fill('action/rest')],
    ['State=Default, Size=m', 1, fill('action/rest')], ['State=Hover, Size=m', 1, fill('action/hover')], ['State=Focus, Size=m', 1, fill('action/rest')],
  ], [tree(), tree([label], { layout: { dir: 'HORIZONTAL', w: 'HUG', h: 'HUG', pad: [12, 16, 12, 16], gap: 8 } })]);
  // Focus alike at s but drawn with a ring at m: it changes something, so it is no case.
  const ringed = comp([
    ['State=Default, Size=s', 0, fill('action/rest')], ['State=Hover, Size=s', 0, fill('action/hover')], ['State=Focus, Size=s', 0, fill('action/rest')],
    ['State=Default, Size=m', 1, fill('action/rest')], ['State=Hover, Size=m', 1, fill('action/hover')], ['State=Focus, Size=m', 1, { '': { fills: 'action/rest', strokes: 'focus/ring' } }],
  ], [tree(), tree([label], { layout: { dir: 'HORIZONTAL', w: 'HUG', h: 'HUG', pad: [12, 16, 12, 16], gap: 8 } })]);
  // A tab whose Selected option only shows an underline: another tree, so it changes something.
  const tab = comp([['Selected=false', 0, fill('surface/base')], ['Selected=true', 1, fill('surface/base')]], [tree(), tree([label, { t: 'FRAME', n: 'underline', layout: { dir: 'HORIZONTAL', w: 'FILL', h: 'HUG' } }])]);
  const x = lib([['buttonish', buttonish, stateSize], ['ringed', ringed, stateSize], ['tabItem', tab, { 'captionText#1:0': T, Selected: V(['false', 'true'], 'false') }]]);
  const r = rule(x, 'variant-option-draws-alike');
  assert.deepEqual(off(r), [['buttonish', 'State Focus draws like Default']]);
  assert.equal(r.items.find((i) => !i.fits).prop, 'State');
  assert.match(fixOf(r, r.items.find((i) => !i.fits)).say, /^Remove the option, or make it draw differently from the one it is like: State Focus draws like Default$/);
  // A turn is a drawing: an arrow turned in one option and not the other is no case.
  const arrow = (turn) => tree([label, { t: 'INSTANCE', n: 'arrow', of: { name: 'iconArrow' }, ...(turn ? { turn } : {}) }]);
  const turned = comp([['Direction=Right', 0, fill('surface/base')], ['Direction=Left', 1, fill('surface/base')]], [arrow(0), arrow(180)]);
  const y = lib([['pager', turned, { 'captionText#1:0': T, Direction: V(['Right', 'Left'], 'Right') }]]);
  assert.deepEqual(rule(y, 'variant-option-draws-alike').items.map((i) => i.fits), [true]);
});

test('a component the capture cannot tell is left out, never said to draw alike', () => {
  const sk = (t = tree()) => comp([['State=Default', 0, fill('a')], ['State=Hover', 0, fill('a')]], [t]);
  assert.equal(variantsTold(sk(), told), true);
  // A raw value, a fixed text, artwork, a picture, an unbound fixed size, no auto layout, no hygiene record.
  assert.equal(variantsTold(sk(), { hygiene: { rawCount: 2 } }), false);
  assert.equal(variantsTold(sk(), undefined), false);
  assert.equal(variantsTold(sk(tree([{ t: 'TEXT', n: 'New' }])), told), false);
  assert.equal(variantsTold(sk(tree([label, { t: 'VECTOR', n: 'chevron' }])), told), false);
  assert.equal(variantsTold(sk(tree([label, { t: 'FRAME', n: 'thumb', img: true, layout: { dir: 'HORIZONTAL' } }])), told), false);
  assert.equal(variantsTold(sk(tree([label], { layout: { dir: 'HORIZONTAL', w: 'FIXED', h: 'HUG' } })), told), false);
  assert.equal(variantsTold(sk({ t: 'COMPONENT', c: [label] }), told), false);
  // A fixed width a variable holds is told; a hidden fixed text is never drawn.
  const bound = comp([['State=Default', 0, { '': { width: 'size/m' } }], ['State=Hover', 0, { '': { width: 'size/m' } }]], [tree([label, { t: 'TEXT', n: 'New', hidden: true }], { layout: { dir: 'HORIZONTAL', w: 'FIXED', h: 'HUG' } })]);
  assert.equal(variantsTold(bound, told), true);
  // Left out of the rule: none of these components is an item.
  const x = lib([['tagStatus', sk(tree([{ t: 'TEXT', n: 'New' }])), { State: V(['Default', 'Hover']) }]]);
  assert.equal(rule(x, 'variant-option-draws-alike'), undefined);
});

test('a capture that does not record how far each layer is turned waits for a fresh read, and says so', () => {
  const sk = comp([['State=Default', 0, fill('a')], ['State=Hover', 0, fill('a')]]);
  const x = { skeleton: { _keeps: KEEPS.filter((k) => k !== 'turns'), chipFilter: sk }, props: { chipFilter: { properties: { 'captionText#1:0': T, State: V(['Default', 'Hover']) } } }, values: { chipFilter: told } };
  assert.equal(rule(x, 'variant-option-draws-alike'), undefined);
  assert.deepEqual(captureWaits(x.skeleton).find((w) => w.field === 'turns')?.rules, ['variant-option-draws-alike']);
  assert.deepEqual(off(rule({ ...x, skeleton: { ...x.skeleton, _keeps: KEEPS } }, 'variant-option-draws-alike')), [['chipFilter', 'State Hover draws like Default']]);
});

test('the construction grammar judges both, with three components or more', () => {
  const props = Object.fromEntries(['chipFilter', 'tagStatus', 'listRow'].map((n, i) => [n, { properties: { Size: V(i === 2 ? ['m'] : ['s', 'm']) } }]));
  const g = grammarOf({ props });
  const r = g.figma.rules.find((x) => x.id === 'variant-more-than-one');
  assert.deepEqual(r.toFix, [{ component: 'listRow', value: 'Size has one option, m', prop: 'Size' }]);
});
