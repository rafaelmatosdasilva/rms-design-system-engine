// What each design that uses the library loses when it accepts the next version (library-losses.mjs, --library-losses):
// each kind of loss, a change that loses nothing, what could not be read said and never counted as safe, a rename
// nobody confirmed asked, and the same answer from Figma's REST API and from the scripts run inside Figma.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { changesOf, losses, lossLines, lossMarkdown, answerOf, lossesCommand, productFiles } from '../lib/library-losses.mjs';
import { libraryScript, productScript, takeAnswer, restLibrary, restProduct } from '../lib/library-read.mjs';
import { tempDir, budget } from './helpers.mjs';

const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const LIB = 'LibraryFile0000000000a', APP = 'ProductFile0000000000b', OTHER = 'OtherFile000000000000c';

// ── A made-up library and a made-up product file, as Figma's REST API gives their nodes ──
const text = (id, name, characters, refs) => ({ id, name, type: 'TEXT', characters, ...(refs ? { componentPropertyReferences: refs } : {}) });
const inst = (id, name, componentId, more = {}) => ({ id, name, type: 'INSTANCE', componentId, componentProperties: {}, overrides: [], children: [], ...more });
const prop = (type, defaultValue, more = {}) => ({ type, ...(defaultValue === undefined ? {} : { defaultValue }), ...more });
const icon = (id, name) => ({ id, name, type: 'COMPONENT', children: [] });

function library() {
  const variant = (id, size, tone) => ({ id, name: `Size=${size}, Tone=${tone}`, type: 'COMPONENT', children: [text(`${id}1`, 'Label', 'Button', { characters: 'Label#1:1' }), inst(`${id}2`, 'Icon', '9:1', { componentPropertyReferences: { mainComponent: 'Icon#1:2' } })] });
  return [
    { id: '1:0', name: 'Button', type: 'COMPONENT_SET', componentPropertyDefinitions: { 'Label#1:1': prop('TEXT', 'Button'), 'Icon#1:2': prop('INSTANCE_SWAP', '9:1'), 'Show icon#1:3': prop('BOOLEAN', true), Size: prop('VARIANT', 'M', { variantOptions: ['M', 'L'] }), Tone: prop('VARIANT', 'Calm', { variantOptions: ['Calm', 'Loud'] }) },
      children: [variant('1:10', 'M', 'Calm'), variant('1:20', 'L', 'Calm'), variant('1:30', 'M', 'Loud'), variant('1:40', 'L', 'Loud')] },
    { id: '2:0', name: 'Card', type: 'COMPONENT', componentPropertyDefinitions: { 'Extra#2:9': prop('SLOT') }, children: [
      text('2:1', 'Heading', 'Heading'), text('2:2', 'Body', 'Body text'),
      inst('2:3', 'Action', '1:10', { componentProperties: { 'Label#1:1': { type: 'TEXT', value: 'Open' }, 'Icon#1:2': { type: 'INSTANCE_SWAP', value: '9:1' }, 'Show icon#1:3': { type: 'BOOLEAN', value: true }, Size: { type: 'VARIANT', value: 'M' }, Tone: { type: 'VARIANT', value: 'Calm' } }, children: [text('I2:3;1:101', 'Label', 'Open', { characters: 'Label#1:1' })] }),
      inst('2:4', 'Badge', '9:1'), { id: '2:5', name: 'Extra', type: 'SLOT', componentPropertyReferences: { slotContentId: 'Extra#2:9' }, children: [] }] },
    icon('9:1', 'Star'), icon('9:2', 'Bolt'),
  ];
}
const keyOf = (id) => `key-${id}`;
const values = (over = {}) => ({ 'Label#1:1': { type: 'TEXT', value: 'Button' }, 'Icon#1:2': { type: 'INSTANCE_SWAP', value: '9:1' }, 'Show icon#1:3': { type: 'BOOLEAN', value: true }, Size: { type: 'VARIANT', value: 'M' }, Tone: { type: 'VARIANT', value: 'Calm' }, ...over });
// A card as a design holds it: its own words, a component swapped in by hand, the slot filled, all as asked.
const card = (id, { heading = 'Heading', body = 'Body text', badge = '9:1', extra = [], action = null } = {}) => inst(id, 'Card', '2:0', {
  overrides: [...(heading !== 'Heading' ? [{ id: `I${id};2:1`, overriddenFields: ['characters'] }] : []), ...(body !== 'Body text' ? [{ id: `I${id};2:2`, overriddenFields: ['characters'] }] : []), ...(badge !== '9:1' ? [{ id: `I${id};2:4`, overriddenFields: ['name', 'fills'] }] : []), ...(action ? [{ id: `I${id};2:3`, overriddenFields: ['componentProperties'] }] : [])],
  children: [text(`I${id};2:1`, 'Heading', heading), text(`I${id};2:2`, 'Body', body), inst(`I${id};2:3`, 'Action', '1:10', { componentProperties: values({ 'Label#1:1': { type: 'TEXT', value: action ?? 'Open' } }) }), inst(`I${id};2:4`, 'Badge', badge), { id: `I${id};2:5`, name: 'Extra', type: 'SLOT', children: extra }] });
const frame = (id, name, children) => ({ id, name, type: 'FRAME', children });
const product = () => [
  frame('10:1', 'Checkout', [inst('11:1', 'Pay', '1:10', { componentProperties: values({ 'Label#1:1': { type: 'TEXT', value: 'Pay now' }, 'Icon#1:2': { type: 'INSTANCE_SWAP', value: '9:2' }, 'Show icon#1:3': { type: 'BOOLEAN', value: false } }) }), card('12:1', { heading: 'Your order', badge: '9:2', extra: [text('13:1', 'Note', 'Free returns')], action: 'See all' })]),
  frame('10:2', 'Settings', [inst('11:2', 'Save', '1:20', { componentProperties: values({ Size: { type: 'VARIANT', value: 'L' } }) }), card('12:2')]),
  frame('10:3', 'Untouched', [inst('11:3', 'Go', '1:10', { componentProperties: values() }), card('12:3')]),
];

// ── Figma's REST API over them ──
const find = (list, id) => { for (const n of list) { if (n.id === id) return n; const x = n.children && find(n.children, id); if (x) return x; } return null; };
function maps(lib, remote) {
  const components = {}, componentSets = {};
  for (const n of lib) {
    if (n.type === 'COMPONENT_SET') { componentSets[n.id] = { key: keyOf(n.id), name: n.name }; for (const c of n.children) components[c.id] = { key: keyOf(c.id), name: c.name, componentSetId: n.id, remote }; } else if (n.type === 'COMPONENT') components[n.id] = { key: keyOf(n.id), name: n.name, remote };
  }
  return { components, componentSets };
}
function figmaApi({ was = library(), now, app = product(), refuse = [] }) {
  const asked = [];
  const ok = (j) => ({ ok: true, status: 200, json: async () => structuredClone(j) });
  const fetchImpl = async (url) => {
    const u = new URL(url), [, , , file, what] = u.pathname.split('/');
    asked.push(`${file} ${what ?? ''} ${u.searchParams.get('version') ?? 'now'}`);
    if (refuse.includes(file)) return { ok: false, status: 404, json: async () => ({}) };
    const lib = file === LIB, doc = lib ? (u.searchParams.get('version') === '100' ? was : now) : app;
    if (what === 'versions') return ok({ versions: [{ id: '200', created_at: '2026-12-20T10:00:00Z', label: 'Wider buttons' }, { id: '100', created_at: '2026-11-02T10:00:00Z', label: 'November release' }] });
    // The library's list stays as it was published until it is published again.
    if (what === 'component_sets') return ok({ meta: { component_sets: was.filter((n) => n.type === 'COMPONENT_SET').map((n) => ({ key: keyOf(n.id), node_id: n.id, name: n.name })) } });
    if (what === 'components') return ok({ meta: { components: was.filter((n) => n.type === 'COMPONENT').map((n) => ({ key: keyOf(n.id), node_id: n.id, name: n.name })) } });
    if (what === 'nodes') return ok({ nodes: Object.fromEntries(u.searchParams.get('ids').split(',').map((id) => { const d = find(doc, id); return [id, d ? { document: d, ...maps(lib ? doc : was, !lib) } : null]; })) });
    return ok({ document: { children: [{ id: '0:1', name: 'Page', type: 'CANVAS', children: app.map(({ children, ...n }) => n) }] } });
  };
  return { fetchImpl, asked };
}
async function read(change, { app = product(), answers = {} } = {}) {
  const now = library(); change(now);
  const { fetchImpl } = figmaApi({ now, app });
  const published = await restLibrary(LIB, 't', { version: '100', fetchImpl }), is = await restLibrary(LIB, 't', { fetchImpl });
  const p = { ...await restProduct(APP, 't', { name: 'Shop', fetchImpl }), fileKey: APP };
  return losses({ published, now: is, products: [p], answers });
}
const button = (l) => l.find((n) => n.name === 'Button'), cardOf = (l) => l.find((n) => n.name === 'Card');
const dropProp = (set, raw) => { delete set.componentPropertyDefinitions[raw]; };
const said = (r) => r.findings.map((f) => `${f.screen} | ${f.component} | ${f.change.how} ${f.change.what} ${f.change.name} | ${f.outcome} | ${f.lost}`);

test('a library that did not change, or changed what no design set, loses nothing', async () => {
  assert.deepEqual(said(await read(() => {})), []);
  const r = await read((l) => {
    // A new property, a new option, a layer moved into a frame, another default, a default text: all harmless.
    button(l).componentPropertyDefinitions['Note#7:7'] = prop('TEXT', 'Note');
    button(l).componentPropertyDefinitions.Size.variantOptions.push('XL');
    button(l).componentPropertyDefinitions['Label#1:1'].defaultValue = 'Do it';
    const c = cardOf(l); c.children = [{ id: '7:1', name: 'Text', type: 'FRAME', children: c.children.slice(0, 2) }, ...c.children.slice(2)];
  });
  assert.deepEqual(said(r), []); assert.deepEqual(r.questions, []); assert.deepEqual(r.notRead, []);
  assert.match(lossLines(r)[0], /^✅ Nothing a design set is lost by this update, in the 3 screens of 1 file read\.$/);
});

test('a property gone loses what was set on it, only where it was set, and what the library itself set is not a loss', async () => {
  const r = await read((l) => { dropProp(button(l), 'Label#1:1'); dropProp(button(l), 'Show icon#1:3'); });
  assert.deepEqual(said(r), [
    'Checkout | Button | removed property Label | lost | the words "See all" in Label',   // the card's own button, set in the design
    'Checkout | Button | removed property Label | lost | the words "Pay now" in Label',
    'Checkout | Button | removed property Show icon | lost | Show icon turned off',
  ]);
  const f = r.findings[1];
  assert.deepEqual([f.file, f.at, f.link], ['Shop', 'Checkout / Pay', `https://www.figma.com/design/${APP}?node-id=11-1`]);
  // The card says "Open" on its button in the library: no design on Settings or Untouched typed that.
  assert.ok(!said(r).some((s) => s.includes('Open')));
});

test('a component swapped in is lost when its property is gone or became a slot, and when the layer went', async () => {
  const slot = await read((l) => { button(l).componentPropertyDefinitions['Icon#1:2'] = prop('SLOT'); });
  assert.deepEqual(said(slot), ['Checkout | Button | retyped property Icon | lost | Bolt swapped in at Icon']);
  assert.match(lossLines(slot).join('\n'), /the property Icon was a component to swap and is now a slot\. Lost: Bolt swapped in at Icon/);
  const again = await read((l) => { dropProp(button(l), 'Icon#1:2'); button(l).componentPropertyDefinitions['Icon#8:8'] = prop('SLOT'); });
  assert.deepEqual(again.findings.map((f) => [f.change.how, f.change.toType]), [['retyped', 'SLOT']]);
  const byHand = await read((l) => { const c = cardOf(l); c.children = c.children.filter((x) => x.name !== 'Badge'); });
  assert.deepEqual(said(byHand), ['Checkout | Card | removed layer Badge | lost | Bolt swapped in for Star']);
});

test('words typed into a layer: lost when it is removed, split or made again, at risk when Figma says it was renamed', async () => {
  const gone = await read((l) => { const c = cardOf(l); c.children = c.children.filter((x) => x.name !== 'Heading'); });
  assert.deepEqual(said(gone), ['Checkout | Card | removed layer Heading | lost | the words "Your order"']);
  assert.deepEqual(gone.questions, [], 'nothing new to take it for');
  const renamed = await read((l) => { cardOf(l).children[0].name = 'Title'; });
  assert.deepEqual(said(renamed), ['Checkout | Card | renamed layer Heading | at risk | the words "Your order"']);
  assert.deepEqual(renamed.renames, [{ component: 'Card', key: 'key-2:0', what: 'layer', from: 'Heading', to: 'Title', by: 'figma' }]);
  const again = await read((l) => { cardOf(l).children[0].id = '7:7'; });
  assert.deepEqual(said(again), ['Checkout | Card | rebuilt layer Heading | lost | the words "Your order"']);
  const split = (l) => { const c = cardOf(l); c.children.splice(0, 1, text('7:1', 'Title', 'Title'), text('7:2', 'Kicker', 'Kicker')); };
  const r = await read(split);
  assert.deepEqual(said(r), ['Checkout | Card | removed layer Heading | lost | the words "Your order"']);
  assert.deepEqual(r.renames, [], 'never guessed');
  assert.deepEqual(r.questions.map((q) => [q.id, q.candidates]), [['Card/layer/Heading', ['Kicker', 'Title']]]);
  assert.match(r.questions[0].ask, /more than one, if it was split/);
  const answered = await read(split, { answers: { 'Card/layer/Heading': ['Title', 'Kicker'] } });
  assert.deepEqual([answered.questions, answered.renames.map((x) => [x.from, x.to, x.by])], [[], [['Heading', ['Title', 'Kicker'], 'the team']]]);
  assert.deepEqual(answered.findings.map((f) => f.outcome), ['lost'], 'knowing where the words go does not keep them');
});

test('an option gone or renamed, and an axis renamed, read from the variants', async () => {
  const drop = await read((l) => { const b = button(l); b.children = b.children.filter((v) => !v.name.includes('Size=L')); b.componentPropertyDefinitions.Size.variantOptions = ['M']; });
  assert.deepEqual(said(drop), ['Settings | Button | removed option L | lost | Size set to L']);
  const rename = await read((l) => { const b = button(l); for (const v of b.children) v.name = v.name.replace('Size=L', 'Size=Large'); b.componentPropertyDefinitions.Size.variantOptions = ['M', 'Large']; });
  assert.deepEqual(said(rename), ['Settings | Button | renamed option L | at risk | Size set to L']);
  assert.deepEqual(rename.renames, [{ component: 'Button', key: 'key-1:0', what: 'option', property: 'Size', from: 'L', to: 'Large', by: 'figma' }]);
  const axis = await read((l) => { const b = button(l); for (const v of b.children) v.name = v.name.replace('Size=', 'Scale='); b.componentPropertyDefinitions = { ...b.componentPropertyDefinitions, Scale: b.componentPropertyDefinitions.Size }; dropProp(b, 'Size'); });
  assert.deepEqual(said(axis), ['Settings | Button | renamed property Size | at risk | Size set to L']);
  // Every variant made again: nothing says Small is M, so it is asked.
  const asked = await read((l) => { const b = button(l); for (const v of b.children) { v.id = `8${v.id}`; v.name = v.name.replace('Size=L', 'Size=Large'); } b.componentPropertyDefinitions.Size.variantOptions = ['M', 'Large']; });
  assert.deepEqual(asked.questions.map((q) => [q.id, q.candidates]), [['Button/option/Size/L', ['Large']]]);
  assert.deepEqual(asked.renames, []);
});

test('what fills a slot is lost with the slot, and an empty one is not', async () => {
  const r = await read((l) => { const c = cardOf(l); c.children = c.children.filter((x) => x.name !== 'Extra'); dropProp(c, 'Extra#2:9'); });
  assert.deepEqual(said(r), ['Checkout | Card | removed layer Extra | lost | what fills it: Note']);
});

test('a property renamed is a fact when its id says so, a question when it does not, and an answer must be one of its names', async () => {
  const kept = await read((l) => { const d = button(l).componentPropertyDefinitions; d['Text#1:1'] = d['Label#1:1']; delete d['Label#1:1']; });
  assert.deepEqual([kept.renames.map((x) => [x.from, x.to, x.by]), kept.findings.map((f) => f.outcome)], [[['Label', 'Text', 'figma']], ['at risk', 'at risk']]);
  const other = (l) => { const d = button(l).componentPropertyDefinitions; delete d['Label#1:1']; d['Text#5:5'] = prop('TEXT', 'Button'); };
  const asked = await read(other);
  assert.deepEqual([asked.renames, asked.questions.map((q) => q.ask)], [[], ['Button: the property Label is gone, and Text is new. Is it Text under another name, or gone for good?']]);
  const yes = await read(other, { answers: { 'Button/property/Label': 'Text' } });
  assert.deepEqual([yes.questions, yes.renames.map((x) => [x.to, x.by])], [[], [['Text', 'the team']]]);
  const no = await read(other, { answers: { 'Button/property/Label': 'gone' } });
  assert.deepEqual([no.questions, no.renames, no.findings.length], [[], [], 2]);
  const wrong = await read(other, { answers: { 'Button/property/Label': 'Caption' } });
  assert.deepEqual([wrong.questions.length, wrong.refused], [1, [{ id: 'Button/property/Label', answer: 'Caption', candidates: ['Text'] }]]);
  assert.match(lossLines(wrong).join('\n'), /❌ The answer to Button\/property\/Label is not one of its names: Caption\. It can be Text or gone\./);
  assert.deepEqual([answerOf('Card/layer/A=B'), answerOf('Card/layer/A=B + C'), answerOf('Card/layer/A'), answerOf('Card/layer/A=')], [['Card/layer/A', 'B'], ['Card/layer/A', ['B', 'C']], null, null]);
});

test('a component removed keeps its instances as they are; one from another library is left alone', async () => {
  const r = await read((l) => { l.splice(l.indexOf(cardOf(l)), 1); });
  assert.deepEqual(said(r), []);
  assert.deepEqual(r.removed.map((x) => [x.component, x.screens.map((s) => s.screen)]), [['Card', ['Checkout', 'Settings', 'Untouched']]]);
  const none = losses({ published: { components: [] }, now: { components: [] }, products: [{ name: 'Shop', screens: [{ id: '1', name: 'A', uses: [{ id: '1:1', component: 'elsewhere', name: 'X', variant: '', at: 'A', props: { a: ['TEXT', 'x'] } }], unread: [] }] }] });
  assert.deepEqual([none.findings, none.notRead], [[], []]);
});

test('what was not read is said, never counted as safe', async () => {
  const one = await read(() => {});
  const readings = { published: { components: [], tooLarge: ['Table'] }, now: { components: [] } };
  const r = losses({ ...readings, products: [{ name: 'Admin', unread: 'Figma answered 500' }, { name: 'Shop', gone: ['4:4'], screens: [{ id: '1', name: 'A', uses: [], unread: ['A / Thing'] }] }] });
  assert.deepEqual(r.notRead.map((x) => x.what), ['Admin', 'Shop, "A", A / Thing', 'Shop, screen 4:4', 'Table, as published']);
  assert.doesNotMatch(lossLines(r)[0], /✅/); assert.match(lossLines(r).join('\n'), /Not read, so not counted as safe:/);
  assert.match(lossLines(losses({ ...readings, products: [{ name: 'Admin', unread: 'no access' }] }))[0], /nothing is known of what the update would lose/);
  assert.equal(one.notRead.length, 0);
  // A design on another version than the one published: its layer has no match, which is said.
  const app = product(); const c = find(app, '12:1'); c.children[0].name = 'Old heading'; c.children[0].id = 'I12:1;6:6'; c.overrides[0].id = 'I12:1;6:6';
  const behind = await read((l) => { cardOf(l).children.shift(); }, { app });
  assert.deepEqual(said(behind), []);
  assert.match(behind.notRead.map((x) => `${x.what}: ${x.why}`).join('\n'), /Shop, "Checkout", Card: the design holds Old heading, which the published version does not have/);
});

test('a design drawn as the product\'s own component is read once, with what was set on each of its instances', async () => {
  const app = [{ ...product()[0], id: '20:0', type: 'COMPONENT', name: 'Panel' }];
  const own = { ...maps(library(), true), };
  const placed = inst('21:1', 'Panel', '20:0', { overrides: [{ id: 'I21:1;11:1', overriddenFields: ['componentProperties'] }], children: [inst('I21:1;11:1', 'Pay', '1:10', { componentProperties: values({ 'Label#1:1': { type: 'TEXT', value: 'Pay later' } }) })] });
  const doc = [...app, frame('22:0', 'Home', [placed])];
  const fetchImpl = async (url) => { const ids = new URL(url).searchParams.get('ids'); return { ok: true, status: 200, json: async () => structuredClone({ nodes: Object.fromEntries(ids.split(',').map((id) => [id, { document: find(doc, id), components: { ...own.components, '20:0': { key: 'own', name: 'Panel', remote: false } }, componentSets: own.componentSets }])) }) }; };
  const r = await restProduct(APP, 't', { name: 'Shop', screens: ['22:0'], fetchImpl });
  assert.deepEqual(r.screens[0].uses.filter((u) => u.name === 'Button').map((u) => [u.at, u.props['Label#1:1'][1]]), [['Home / Panel / Pay', 'Pay later'], ['Panel / Pay', 'Pay now'], ['Panel / Card / Action', 'See all']]);
});

// ── The same readings by script, inside a stand-in for Figma ──
function pluginFigma(doc, lib, remote) {
  const nodes = new Map(), info = maps(lib, remote);
  const wrap = (n, parent) => {
    const x = { ...n, parent, remote, key: (info.components[n.id] ?? info.componentSets[n.id])?.key };
    delete x.componentId;
    x.children = (n.children ?? []).map((c) => wrap(c, x));
    if (n.type === 'INSTANCE') x.getMainComponentAsync = async () => nodes.get(n.componentId) ?? null;
    nodes.set(n.id, x);
    return x;
  };
  if (doc !== lib) lib.forEach((n) => wrap(n, null));
  const top = doc.map((n) => wrap(n, null)), all = (l) => l.flatMap((n) => [n, ...all(n.children)]);
  const page = { children: top, loadAsync: async () => {}, findAllWithCriteria: ({ types }) => all(top).filter((n) => types.includes(n.type)) };
  return { root: { name: 'File', children: [page] }, getNodeByIdAsync: async (id) => nodes.get(id) ?? null, set skipInvisibleInstanceChildren(v) { assert.equal(v, false); } };
}
const inFigma = (code, figma) => new (Object.getPrototypeOf(async () => {}).constructor)('figma', code)(figma).then((r) => JSON.stringify(r));
async function byScript(make, figma) {
  let state = null, from, answers = 0;
  for (;;) { const r = takeAnswer(state, await inFigma(make(from), figma)); assert.equal(r.error, undefined); state = r.state; answers++; if (r.next === null) return { state, answers }; from = r.next; }
}

test('the scripts run in Figma give the same losses as the REST reading, in as many answers as it takes', async () => {
  const now = library(); dropProp(button(now), 'Label#1:1'); cardOf(now).children.splice(0, 1, text('7:1', 'Title', 'Title')); button(now).componentPropertyDefinitions['Icon#1:2'] = prop('SLOT');
  const lib = (l) => byScript((from) => libraryScript({ from, limit: 1600 }), pluginFigma(l, l, false));
  const a = await lib(library()), b = await lib(now), p = await byScript((from) => productScript({ name: 'Shop', from, limit: 1500 }), pluginFigma(product(), library(), true));
  assert.ok(a.answers > 1 && p.answers > 1, `cut into answers that fit: ${a.answers}, ${p.answers}`);
  assert.deepEqual([a.state.tooLarge, p.state.gone], [[], []]);
  const script = losses({ published: a.state, now: b.state, products: [{ ...p.state, fileKey: APP }] });
  const { fetchImpl } = figmaApi({ now });
  const rest = losses({ published: await restLibrary(LIB, 't', { version: '100', fetchImpl }), now: await restLibrary(LIB, 't', { fetchImpl }), products: [{ ...await restProduct(APP, 't', { name: 'Shop', fetchImpl }), fileKey: APP }] });
  assert.deepEqual(script, rest); assert.ok(rest.findings.length >= 4);
  // Neither writes: nothing in them creates, changes or removes.
  for (const code of [libraryScript(), productScript({ name: 'x' })]) assert.doesNotMatch(code, /\.(create\w*|remove|appendChild|insertChild|setProperties|swapComponent|resetOverrides|detachInstance|setPluginData|characters\s*=[^=])\b/);
  assert.match(takeAnswer(null, '{"capture":"library","components":[').error, /not an answer|does not read/);
  assert.match(takeAnswer(null, JSON.stringify({ capture: 'library', from: 3, components: [] })).error, /does not follow the last one/);
  const small = await byScript((from) => libraryScript({ from, limit: 1150 }), pluginFigma(library(), library(), false));
  assert.deepEqual(small.state.tooLarge, ['Button']);
});

test('the same readings give the same report, whatever order the files come in', async () => {
  const now = library(); dropProp(button(now), 'Label#1:1'); cardOf(now).children[0].name = 'Title';
  const { fetchImpl } = figmaApi({ now });
  const published = await restLibrary(LIB, 't', { version: '100', fetchImpl }), is = await restLibrary(LIB, 't', { fetchImpl });
  const p = async (name) => ({ ...await restProduct(APP, 't', { name, fetchImpl }), fileKey: APP });
  const [a, b] = [await p('A'), await p('B')];
  const one = losses({ published, now: is, products: [a, b] }), two = losses({ published, now: is, products: [b, a] });
  assert.equal(JSON.stringify(one), JSON.stringify(two)); assert.equal(lossMarkdown(one), lossMarkdown(two));
  // A bar or a backslash in what a designer typed stays inside its cell.
  const odd = structuredClone(one); odd.findings[0].lost = 'the words "a\\|b"';
  assert.ok(lossMarkdown(odd).includes('the words "a\\\\\\|b"'));
  assert.deepEqual(changesOf(published.components[0], published.components[0]), { props: new Map(), options: new Map(), layers: new Map() });
});

test('the command, with a token: keeps the published version, compares, keeps an answer, and says what it could not read', async () => {
  const dir = tempDir('losses-'), now = library(); { const d = button(now).componentPropertyDefinitions; delete d['Label#1:1']; d['Text#5:5'] = prop('TEXT', 'Button'); }
  const cfg = { figmaFileKey: `https://www.figma.com/design/${LIB}/Library`, productFiles: [{ name: 'Shop', figma: `https://www.figma.com/design/${APP}/Shop` }, { name: 'Admin', figma: `https://www.figma.com/design/${OTHER}/Admin` }, { name: 'Examples', figma: `https://www.figma.com/design/${LIB}/Library` }] };
  const api = figmaApi({ now, refuse: [OTHER] });
  const run = (...args) => lossesCommand(dir, cfg, ['--library-losses', ...args], { token: 't', fetchImpl: api.fetchImpl, at: () => '2026-12-31T10:00:00Z' });
  const none = await run();
  assert.equal(none.code, 2); assert.match(none.lines.join('\n'), /No published version of the library is kept, so what an update would lose is not known[\s\S]*100 {2}2026-11-02 {2}November release/);
  const kept = await run('--published', '2026-11-30');
  assert.equal(kept.code, 0, kept.lines.join('\n')); assert.match(kept.lines[0], /4 components, as of 2026-11-02 → src\/figma-library-published\.snapshot\.json/);
  assert.ok(api.asked.includes(`${LIB} nodes 100`));
  const r = await run(), out = r.lines.join('\n');
  assert.equal(r.code, 0); assert.match(out, /This update loses 2 settings, on 1 screen of 1 file/);
  assert.match(out, /Admin: Figma has no such file, or the token cannot open it/);
  assert.match(out, /Examples: its screens are drawn in the library's own file, where a change reaches them at once/);
  assert.match(out, /--answer "Button\/property\/Label=Text"/);
  const read = (f) => JSON.parse(readFileSync(join(dir, '.design-system-engine-out/library-losses', f), 'utf8'));
  assert.deepEqual([read('library-renames.json').renames, read('library-losses.json').findings.length], [[], 2]);
  assert.equal((await run('--answer', 'Button/property/Label=Caption')).code, 2);
  assert.deepEqual(read('library-renames.json').answers, {}, 'a wrong answer is not kept');
  assert.equal((await run('--answer', 'Button/property/Label')).code, 2);
  await run('--answer', 'Button/property/Label=Text');
  await run();
  assert.deepEqual(read('library-renames.json').renames.map((x) => [x.from, x.to, x.by]), [['Label', 'Text', 'the team']], 'kept for the next run');
  assert.match(readFileSync(join(dir, '.design-system-engine-out/library-losses/library-losses.md'), 'utf8'), /\| Button \| the property Label is gone \|/);
  assert.deepEqual(productFiles({ productFiles: [{ name: 'A', figma: APP, screens: ['1-2'] }] }), [{ name: 'A', fileKey: APP, screens: ['1:2'] }]);
});

test('the command in a terminal, with no token: one script at a time, and a file nobody opens is said', { timeout: budget(120000) }, async () => {
  const dir = tempDir('losses-cli-'), out = join(dir, '.design-system-engine-out/library-losses');
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ figmaFileKey: LIB, productFiles: [{ name: 'Shop', figma: APP }, { name: 'Admin', figma: OTHER }] }));
  const env = { ...process.env, NO_COLOR: '1', DESIGN_SYSTEM_ENGINE_FIGMA_CLI: 'none' }; delete env.FIGMA_TOKEN; delete env.FIGMA_ACCESS_TOKEN;
  const run = (...args) => { const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--library-losses', ...args], { cwd: dir, encoding: 'utf8', env }); return { code: r.status, out: r.stdout + r.stderr }; };
  const answer = '.design-system-engine-out/library-losses/answer.json';
  const reply = async (figma) => { mkdirSync(out, { recursive: true }); writeFileSync(join(out, 'answer.json'), await inFigma(readFileSync(join(out, 'read.js'), 'utf8'), figma)); return run(answer); };
  const now = library(); dropProp(button(now), 'Label#1:1');
  assert.deepEqual([run().code, run('--published', '2026-11-30').code, run(answer).code], [2, 2, 2]);
  assert.match(run('--published').out, /the library as it was just published/);
  assert.match((await reply(pluginFigma(library(), library(), false))).out, /The published library is kept: 4 components/);
  assert.ok(existsSync(join(dir, 'src/figma-library-published.snapshot.json')));
  assert.match(run().out, /what the designs of Shop set/);
  assert.match((await reply(pluginFigma(product(), library(), true))).out, /✓ Read: Shop, 3 screens\.[\s\S]*what the designs of Admin set/);
  assert.match(run('--compare').out, /the library as it is now/);
  const last = await reply(pluginFigma(now, now, false));
  assert.equal(last.code, 0, last.out);
  assert.match(last.out, /This update loses 2 settings[\s\S]*Checkout[\s\S]*the words "Pay now" in Label[\s\S]*Not read, so not counted as safe:\n {2}• Admin: no reading of it was given/);
});
