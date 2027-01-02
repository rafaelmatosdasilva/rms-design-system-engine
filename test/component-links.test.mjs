// component-links.test.mjs - what each component is built from, what uses it and how far a change reaches: every link
// with where it was read, what goes round in a loop, what nothing uses, and what only Figma or only the code has.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { componentLinks, linksView, productsIn, productsAgain, slotDefaults, templatesOf, reachWords } from '../lib/component-links.mjs';
import { builtFromAll } from '../lib/built-from.mjs';
import { usageMap, usageLines, productFiles } from '../lib/usage-map.mjs';
import { recordOf, compare, verdict } from '../lib/contract-changes.mjs';
import { withUsage } from '../lib/figma-branch.mjs';
import { scopeOf } from '../lib/local-shared.mjs';
import { SYSTEMS } from './fixtures/built-from.mjs';
import { tempDir } from './helpers.mjs';

const code = (o) => Object.fromEntries(Object.entries(o).map(([n, uses]) => [n, { uses, from: 'code' }]));
const project = (files) => { const dir = tempDir('links-'); for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(dir, f)), { recursive: true }); writeFileSync(join(dir, f), t); } return dir; };

test('the reach goes through the links in between, by steps, with the products told apart', () => {
  const l = componentLinks(['label', 'field', 'form', 'page'], {
    builtFrom: code({ label: [], field: ['label'], form: ['field', 'label'], page: ['form'] }),
    places: { label: { products: ['Shop'] }, form: { products: ['Desk', 'Shop'], prototypes: ['trial'] }, page: { templates: ['Checkout'] } },
  });
  assert.deepEqual(l.label.reach, { components: 3, steps: [['field', 'form'], ['page']], products: ['Shop'], productsThrough: ['Desk'], prototypes: ['trial'], templates: ['Checkout'] });
  assert.equal(reachWords(l.label.reach), '3 components (2 directly), 2 products, 1 prototype, 1 template');
  assert.deepEqual(l.form.builtFrom.map((x) => x.name), ['field', 'label']);
  assert.deepEqual(l.label.usedBy, [{ name: 'field', in: ['code'] }, { name: 'form', in: ['code'] }]);
  assert.equal(l.page.unused, undefined, 'a template uses it');
});

test('a loop is the shortest way round, and never counts a component as reached from itself', () => {
  const l = componentLinks(['menu', 'item', 'panel', 'leaf'], { builtFrom: code({ menu: ['item'], item: ['panel', 'leaf'], panel: ['menu'], leaf: [] }) });
  assert.deepEqual(l.menu.loop, { in: 'code', path: ['menu', 'item', 'panel', 'menu'] });
  assert.equal(l.leaf.loop, undefined);
  assert.deepEqual(l.menu.reach.steps, [['panel'], ['item']]);
  // One way in the code and the other in Figma is a difference, not a loop in either.
  const mixed = componentLinks(['a', 'b'], { builtFrom: code({ a: ['b'], b: [] }), composition: { b: ['a'] }, inFigma: ['a', 'b'] });
  assert.equal(mixed.a.loop, undefined);
});

test('nothing uses it is said only when everything that could was read', () => {
  const alone = (o, more = {}) => componentLinks(['tag', 'card'], { builtFrom: o, ...more }).tag.unused;
  assert.equal(alone(code({ tag: [], card: [] })), true);
  assert.equal(alone({ ...code({ tag: [] }), card: { uses: [], from: 'code', unread: 'its file cannot be read' } }), 'not known');
  assert.equal(alone(code({ tag: [] })), 'not known', 'a component nothing read');
  assert.equal(alone(code({ tag: [], card: [] }), { filesNotRead: true }), 'not known');
  assert.equal(alone(code({ tag: [], card: [] }), { places: { tag: { notFollowed: true } } }), 'not known');
  assert.equal(alone(code({ tag: [], card: [] }), { places: { tag: { elsewhere: true } } }), undefined);
  const figma = { tag: { uses: [], from: 'figma' }, card: { uses: [], from: 'figma' } };
  assert.equal(alone(figma), 'not known', 'no nesting was read in Figma');
  assert.equal(alone(figma, { composition: { card: [] } }), true);
  assert.equal(componentLinks(['tag', 'card'], { builtFrom: { ...code({ tag: [] }), card: { uses: [], from: 'code', unread: 'x' } } }).tag.reach.notRead, 1);
});

test('a link only one side has is told from one that goes through another component', () => {
  const names = ['bar', 'button', 'glyph', 'tip', 'mark'], inFigma = names;
  const l = componentLinks(names, {
    builtFrom: code({ bar: ['button', 'mark'], button: ['glyph'], glyph: [], tip: [], mark: [] }),
    composition: { bar: ['button', 'glyph', 'tip'], button: ['glyph'] }, inFigma,
  });
  const of = (n) => Object.fromEntries(l[n].builtFrom.map((x) => [x.name, x]));
  assert.equal(of('bar').glyph, undefined, 'Figma lists what the button holds too: it is the button’s');
  assert.deepEqual(of('bar').button, { name: 'button', in: ['code', 'figma'] });
  assert.deepEqual(of('bar').tip, { name: 'tip', in: ['figma'], only: 'figma' });
  assert.deepEqual(of('bar').mark, { name: 'mark', in: ['code'], only: 'code' });
  assert.equal(componentLinks(names, { builtFrom: code({ bar: [], button: [], glyph: [], tip: [], mark: [] }), composition: { bar: ['tip'] }, inFigma, accepted: ['bar/tip'] }).bar.builtFrom[0].only, undefined, 'a difference the team accepted');
  // Code that could not be read whole may have the link; a component Figma was not read for may too.
  const half = componentLinks(names, { builtFrom: { ...code({ button: [], glyph: [], tip: [], mark: [] }), bar: { uses: [], from: 'code', unread: 'x' } }, composition: { bar: ['tip'] }, inFigma });
  assert.deepEqual(half.bar.builtFrom, [{ name: 'tip', in: ['figma'] }]);
  const apart = componentLinks(names, { builtFrom: code({ bar: ['mark'], button: [], glyph: [], tip: [], mark: [] }), composition: { button: ['glyph'] }, inFigma });
  assert.deepEqual(apart.bar.builtFrom, [{ name: 'mark', in: ['code'] }]);
});

test('a slot’s default in Figma and the templates are read from their captures', () => {
  const props = { card: { properties: { 'icon#1': { type: 'INSTANCE_SWAP', defaultName: 'badge' }, other: { type: 'INSTANCE_SWAP', defaultName: 'not one of ours' }, label: { type: 'TEXT', defaultValue: 'badge' } } }, badge: { properties: {} } };
  const slots = slotDefaults(props, ['card', 'badge']);
  assert.deepEqual(slots, { card: ['badge'] });
  const l = componentLinks(['card', 'badge'], { builtFrom: code({ card: [], badge: [] }), slots });
  assert.deepEqual(l.badge.usedBy, [{ name: 'card', in: ['slot'] }]);
  assert.deepEqual(templatesOf({ t: { name: 'Checkout', components: ['card', 'card'] } }), { card: ['Checkout'] });
});

test('a product counts when its code uses it, and the page keeps the products as last counted', () => {
  const shop = { name: 'Shop', key: 'shop', places: 2 };
  assert.deepEqual(productsIn([shop, { name: 'Desk', figmaOnly: true }, { name: 'Till', copied: true }, { name: 'Hall', ownInstead: 'x' }, { name: 'Yard', codeUnread: true }, 'old']), [shop]);
  const view = { card: { unused: true }, tag: { products: [shop] }, menu: { unused: true } };
  productsAgain(view, [{ name: 'card', usage: [shop] }, { name: 'tag', usage: [] }, { name: 'menu' }, { name: 'not on the map', usage: [shop] }]);
  assert.deepEqual(view, { card: { products: [shop] }, tag: { unused: 'not known' }, menu: { unused: true } });
});

// A type is written where a tag could be, and a component is often handed on by a list, as a default or under a second
// name: each is followed to what it is, so the file is read whole.
test('a type is no component, and one handed on by a list, a default or another name is found', () => {
  const dir = project({
    'src/types.ts': 'export type Props<E, P> = P & { as?: E };\nexport interface Ref<E> { it: E }\n',
    'src/Badge.tsx': "import type { Props } from './types';\nexport interface BadgeProps { n: number }\nconst Badge = (p: Props<'b', BadgeProps>) => <b>{p.n}</b>;\nexport { Badge };\n",
    'src/bits/Base.tsx': "import { Badge } from '../Badge';\nexport const Base = () => <i><Badge n={1} /></i>;\n",
    'src/bits/index.ts': "import { Base } from './Base';\ninterface Whole { Part: unknown }\nconst Tile = Base as Whole;\nexport default Tile;\nconst Kept = Base;\nexport { Kept as Other };\nexport type { Whole };\n",
    'src/Card.tsx': "import { Props, Ref } from './types';\nimport Tile from './bits';\nexport const Card = make<Props<'i', {}>, Ref<'i'>>(() => <div><Tile /></div>);\n",
    'src/Row.tsx': "import { Other } from './bits';\nimport { BadgeProps } from './Badge';\nexport const Row = make<BadgeProps>(() => <p><Other /></p>);\n",
    'src/Plain.tsx': "import { BadgeProps } from './Badge';\nexport const Plain = make<BadgeProps>(() => <p />);\n",
  });
  const b = builtFromAll(dir, {}, { components: ['Badge', 'Card', 'Row', 'Plain'].map((n) => ({ name: n, file: `src/${n}.tsx` })) });
  for (const n of ['Badge', 'Card', 'Row', 'Plain']) assert.equal(b[n].unread, undefined, `${n}: ${b[n].unread}`);
  assert.deepEqual([b.Card.uses, b.Row.uses, b.Plain.uses], [['Badge'], ['Badge'], []]);
});

// A story beside the menu that shows a badge with it, as each framework writes its own.
const STORY = {
  Vue: ['src/XMenu.stories.ts', "import type { Meta } from '@storybook/vue3';\nimport XMenu from './XMenu.vue';\nimport XBadge from './XBadge.vue';\nimport XCard from './XCard.vue';\nconst meta: Meta<XCard> = { component: XMenu };\nexport default meta;\nexport const Default = { render: () => ({ components: { XMenu, XBadge }, template: '<div><XMenu /><XBadge>2</XBadge></div>' }) };\n"],
  React: ['src/Menu.stories.tsx', "import { Menu } from './Menu';\nimport { Badge } from './Badge';\nexport default { component: Menu };\nexport const Default = { render: () => <div><Menu /><Badge>2</Badge></div> };\n"],
  Angular: ['src/x-menu.stories.ts', "import { XMenuComponent } from './x-menu.component';\nimport { XBadgeComponent } from './x-badge.component';\nexport default { component: XMenuComponent };\nexport const Default = { render: () => ({ template: `<x-menu></x-menu><x-badge>2</x-badge>` }) };\n"],
  Lit: ['src/x-menu.stories.ts', "import { html } from 'lit';\nimport './x-menu.js';\nimport './x-badge.js';\nexport default { component: 'x-menu' };\nexport const Default = { render: () => html`<x-menu></x-menu><x-badge>2</x-badge>` };\n"],
  'a plain custom element': ['src/x-menu.stories.js', "import './x-menu.js';\nimport './x-badge.js';\nexport default { component: 'x-menu' };\nexport const Default = { render: () => '<x-menu></x-menu><x-badge>2</x-badge>' };\n"],
};
for (const [fw, { files, names }] of Object.entries(SYSTEMS)) {
  test(`${fw}: links, counts, reach and what its stories show beside it`, () => {
    const [story, text] = STORY[fw], dir = project({ ...files, [story]: text, 'package.json': '{"name":"acme"}' });
    const all = Object.values(names), definedIn = Object.fromEntries(Object.entries(names).map(([f, n]) => [n, f]));
    const builtFrom = builtFromAll(dir, {}, { components: all.map((n) => ({ name: n, file: definedIn[n] })), stories: true });
    const u = usageMap(all, { files: productFiles(dir, {}, { definedIn }), definedIn, builtFrom, composition: { menu: ['badge'] }, inFigma: all });
    assert.deepEqual(u.button.usedBy.map((x) => x.name), ['card', 'toolbar']);
    assert.deepEqual(u.list.builtFrom, [{ name: 'listRow', in: ['code'], times: 1 }]);
    assert.deepEqual(u.badge.usedBy.find((x) => x.name === 'menu'), { name: 'menu', in: ['figma'], only: 'figma' }, 'its comment and its string place nothing');
    assert.ok(u.badge.usedBy.some((x) => x.name === 'card'));
    assert.deepEqual(u.menu.beside, ['badge']);
    assert.ok(!u.badge.reach.products.length && !u.menu.reach.components, 'a story is never a use');
    assert.equal(u.listRow.reach.components, 1);
    assert.equal(u.toolbar.unused, 'not known', 'gone could not be read whole');
    assert.match(usageLines(u.button).join('\n'), /a change reaches: 2 components/);
    // What the control center's map keeps of the same reading: each link once, from the one that holds.
    const v = linksView(componentLinks(all, { builtFrom, composition: { menu: ['badge'] }, inFigma: all }), { menu: { beside: ['badge', 'card', 'not one of ours'] }, button: { products: [{ name: 'Shop', key: 'shop', places: 2 }], prototypes: ['trial'] }, gone: { unread: builtFrom.gone.unread } });
    assert.deepEqual(v.list, { from: [{ name: 'listRow', in: ['code'], times: 1 }], unused: 'not known', notRead: 1 });
    assert.deepEqual([v.menu.from, v.menu.beside], [[{ name: 'badge', in: ['figma'], only: 'figma' }], ['card']], 'what it is built from is not said again as beside it');
    assert.deepEqual([v.button.products, v.button.prototypes], [[{ name: 'Shop', key: 'shop', places: 2 }], [{ name: 'trial' }]]);
    assert.ok(v.gone.unread, 'and why it could not be read whole');
  });
}

test('a count is the tags its own file writes, and none is given where a value or a piece places it too', () => {
  const dir = project({
    'src/Badge.jsx': 'export const Badge = () => <b />;\n', 'src/Row.jsx': "import { Badge } from './Badge';\nexport const Row = () => <p><Badge /><Badge /></p>;\n",
    'src/As.jsx': "import { Badge } from './Badge';\nexport const As = () => <p><Badge /><Box as={Badge} /></p>;\nconst Box = () => null;\n",
    'src/bits/Inner.jsx': "import { Badge } from '../Badge';\nexport const Inner = () => <Badge />;\n", 'src/By.jsx': "import { Badge } from './Badge';\nimport { Inner } from './bits/Inner';\nexport const By = () => <p><Badge /><Inner /></p>;\n",
  });
  const b = builtFromAll(dir, {}, { components: ['Badge', 'Row', 'As', 'By'].map((n) => ({ name: n, file: `src/${n}.jsx` })) });
  assert.deepEqual(b.Row.times, { Badge: 2 });
  assert.deepEqual([b.As.uses, b.As.times, b.By.uses, b.By.times], [['Badge'], undefined, ['Badge'], undefined]);
});

// A component no product names, held by one a product uses: what a change to it reaches, wherever a change is weighed.
const REACH = { components: 2, steps: [['field'], ['form']], products: [], productsThrough: ['Shop'], prototypes: [], templates: [], notRead: 1 };
test('a record of the contracts keeps the reach, and the comparison says it', () => {
  const contract = (options) => ({ name: 'label', version: '1.0.0', props: [{ name: 'size', type: 'enum', options, bindings: { figma: { kind: 'variant', property: 'size' }, code: { prop: 'size' } } }], livesIn: { products: [], reach: REACH } });
  const base = recordOf([contract(['s', 'm'])]), now = recordOf([contract(['m'])]);
  assert.deepEqual(base.contracts.label.reach, { components: 2, productsThrough: ['Shop'], notRead: 1, direct: 1 });
  assert.deepEqual(compare(base, now)[0].reach, base.contracts.label.reach);
  const v = verdict(base, now);
  assert.match(v.lines.join('\n'), / reaches: 2 components \(1 directly\), 1 product \(Shop only through another component\), may be more: 1 component could not be read whole/);
  assert.match(v.markdown, /- reaches: 2 components/);
  // A Figma branch's contracts are weighed by the code's own reach: main's, for both.
  assert.deepEqual(withUsage({ contracts: { label: { name: 'label' } } }, base).contracts.label.reach, base.contracts.label.reach);
  assert.equal(recordOf([{ name: 'alone', livesIn: { reach: { components: 0, steps: [], products: [] } } }]).contracts.alone.reach, undefined);
});
test('a shared change says the products it reaches only through another component', () => {
  const through = scopeOf({ home: 'system', change: 'change', what: 'label', component: 'label' }, { usage: { label: { products: [], reach: REACH } } });
  assert.equal(through.reach, 1);
  assert.match(through.reason, /1 product gets it through another component \(Shop\)/);
  const both = scopeOf({ home: 'system', change: 'change', what: 'label', component: 'label' }, { usage: { label: { products: [{ name: 'Desk' }], reach: REACH } } });
  assert.match(both.reason, /1 product uses it \(Desk\) and 1 more gets it through another component \(Shop\)/);
});
