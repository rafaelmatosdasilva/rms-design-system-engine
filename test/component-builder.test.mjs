// A component built in Figma the system's way (figma-ops.mjs, component-spec.mjs, component-diff.mjs): the component as
// the capture read it, each operation checked against the system (its variables, components, layers and names), the
// spec of a new one from the component it is like, how it differs, and the Figma script run on a stand-in for Figma.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tempDir } from './helpers.mjs';
import { modelOf, predict, ground, opsScript } from '../lib/figma-ops.mjs';
import { specOf, specLines, likeOf, nameOf, askedOf, sharedOf, primitiveTest, EXT, partOf } from '../lib/component-spec.mjs';
import { diffModels, diffLines } from '../lib/component-diff.mjs';
import { grammarOf } from '../lib/construction-grammar.mjs';
import { route } from '../lib/route.mjs';

const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '..');

// A small invented system: three chips and an icon, built one way.
const chip = (n, more) => ({
  nodeId: `1:${n.length}`, description: `Narrows a list to the items a person picks; use it above results.`,
  properties: { size: { type: 'VARIANT', variantOptions: ['s', 'l'], defaultValue: 's' }, 'showIcon#1:2': { type: 'BOOLEAN', defaultValue: true }, [`${more}#1:4`]: { type: 'BOOLEAN', defaultValue: false }, 'labelContent#1:3': { type: 'TEXT', defaultValue: 'Label' } },
});
const props = { chipFilter: chip('chipFilter', 'showCount'), chipChoice: chip('chipChoice', 'showCheck'), chipInput: chip('chipInput', 'showClose'), icon: { nodeId: '9:1', description: 'A symbol beside a label, never alone as a button.', properties: {} } };
const tree = { layout: { dir: 'HORIZONTAL' }, c: [{ t: 'FRAME', n: 'Content', layout: { dir: 'HORIZONTAL' }, c: [{ t: 'INSTANCE', n: 'icon', of: { name: 'icon' }, wired: { visible: 'showIcon' } }, { t: 'TEXT', n: 'Label', wired: { characters: 'labelContent' }, styles: { text: 'label/m' } }] }] };
const skel = () => ({ trees: [tree], variants: [['size=s', 0], ['size=l', 0]], page: 'Chips', section: 'Chips' });
const skeleton = { chipFilter: skel(), chipChoice: skel(), chipInput: skel() };
const varNames = { 'V:1': { name: 'chipFilter/label/color' }, 'V:2': { name: 'text/default' }, 'V:3': { name: 'spacing/s' }, 'V:4': { name: 'surface/danger' } };
const values = { chipFilter: { hygiene: { rawCount: 2, binds: { 'V:1': { TEXT_FILL: 'size=s/Content/Label' }, 'V:3': { GAP: 'size=s/Content' } } } } };
const captures = { props, skeleton, values, varNames };
const structure = Object.fromEntries(['chipFilter', 'chipChoice', 'chipInput'].map((n) => [n, { layout: 'HORIZONTAL' }]));
const grammar = grammarOf({ props, structure, values, varNames, skeleton });

test('the component as the capture read it: axes, properties, layers by path, every variable bound on each', () => {
  const m = modelOf('chipFilter', captures);
  assert.deepEqual(m.axes.map((a) => [a.name, a.options.map((o) => o.name)]), [['size', ['s', 'l']]]);
  assert.deepEqual(m.properties.map((p) => [p.name, p.kind]), [['showIcon', 'BOOLEAN'], ['showCount', 'BOOLEAN'], ['labelContent', 'TEXT']]);
  assert.deepEqual(Object.values(m.layers).map((l) => l.path), ['Content', 'Content/icon', 'Content/Label']);
  assert.deepEqual(m.binds, { 'Content/Label|fill': ['chipFilter/label/color'], 'Content|gap': ['spacing/s'] });
  assert.equal(modelOf('nothing', captures), null);
});

test('every operation is checked against the system: a value, an unknown variable, layer or component is a question', () => {
  const g = ground([
    { op: 'bind', layer: 'Content/Label', field: 'fill', variable: '#ff0000' },
    { op: 'bind', layer: 'Content/Label', field: 'fill', variable: 'text/defualt' },
    { op: 'bind', layer: 'Content/Missing', field: 'fill', variable: 'text/default' },
    { op: 'addLayer', parent: 'Content', layer: { type: 'instance', of: 'avatar', name: 'avatar' } },
    { op: 'addLayer', parent: 'Content', layer: { type: 'text', name: 'Count' } },
    { op: 'bind', layer: 'Content/Label', field: 'fill', variable: 'text/default' },
  ], { captures, grammar, target: 'chipFilter' });
  assert.equal(g.questions.length, 5);
  assert.match(g.questions[0].ask, /#ff0000 is a value, not one of the system's variables/);
  assert.match(g.questions[1].ask, /no variable text\/defualt.*text\/default/);
  assert.match(g.questions[2].ask, /no layer Content\/Missing: its layers are Content, Content\/icon, Content\/Label/);
  assert.match(g.questions[3].ask, /no component avatar/);
  assert.match(g.questions[4].ask, /text styles/);
  assert.deepEqual(g.ops.map((o) => o.op), ['bind']);
});

test('new names are written the way the system writes them; what adds to the system is held, what removes is breaking', () => {
  const g = ground([
    { op: 'addOption', axis: 'size', option: 'XL', like: 'l' },
    { op: 'addProperty', name: 'show label', kind: 'boolean', default: false, layer: 'Content/Label' },
    { op: 'removeProperty', name: 'labelContent' },
    { op: 'rename', what: 'layer', from: 'Content/Label', to: 'Text' },
    { op: 'bind', layer: 'Content', field: 'gap', variable: 'spacing/s', where: { size: 'XL' } },
  ], { captures, grammar, target: 'chipFilter' });
  assert.deepEqual(g.questions, []);
  assert.deepEqual(g.ops.map((o) => o.option ?? o.name ?? o.to), ['xl', 'showLabel', 'labelContent', 'Text', undefined]);
  assert.deepEqual(g.named.map((n) => `${n.from} → ${n.to}`), ['XL → xl', 'show label → showLabel']);
  assert.deepEqual(g.held.map((h) => h.what), ['a new option, size=xl, on chipFilter', 'a new boolean property, showLabel, on chipFilter']);
  assert.match(g.breaking[0].what, /property labelContent removed/);
  // A layer the person did not name the system's way would be; an option it is like must exist.
  assert.match(ground([{ op: 'addOption', axis: 'size', option: 'm', like: 'xs' }], { captures, grammar, target: 'chipFilter' }).questions[0].ask, /like \(s, l\)/);
});

test('the difference between two reads: a renamed layer is renamed, a moved binding changed, a new option added', () => {
  const a = modelOf('chipFilter', captures);
  const b = predict(a, [{ op: 'rename', what: 'layer', from: 'Content/Label', to: 'Text' }, { op: 'addOption', axis: 'size', option: 'xl', like: 'l' }, { op: 'rebind', from: 'chipFilter/label/color', to: 'text/default' }], captures);
  const d = diffModels(a, b);
  assert.deepEqual(d.skeleton, [{ change: 'renamed', what: 'layer', from: 'Content/Label', to: 'Content/Text' }]);
  assert.deepEqual(d.architecture.map((x) => x.change + ' ' + x.what), ['added option size=xl', 'changed variants']);
  assert.deepEqual(d.variables, [{ change: 'changed', what: 'Content/Text fill', from: 'chipFilter/label/color', to: 'text/default' }]);
  assert.ok(diffLines(d).some((l) => /↻ layer: Content\/Label → Content\/Text/.test(l)));
});

test('a spec from a description: the component it is like, its name, and what it cannot ground asked', () => {
  assert.deepEqual(likeOf('a tag like the chipChoice, called tag', Object.keys(props)), { like: 'chipChoice', candidates: [] });
  assert.deepEqual(likeOf('a smaller chip for filters', Object.keys(props)).candidates.slice(0, 1), ['chipFilter']);
  assert.equal(nameOf('a tag like the chip, called tag'), 'tag');
  assert.equal(nameOf('make a pill like the chip in Figma'), 'pill');
  assert.equal(nameOf('make a pill in Figma, like the chip'), 'pill');
  assert.equal(nameOf('create a new component like the chip'), null);
  const { spec } = specOf({ description: 'a tag like chipFilter', like: 'chipFilter', name: 'Tag', captures, grammar });
  const x = partOf(spec);
  assert.equal(spec.name, 'tag');
  assert.equal(spec.kind, 'component');
  assert.deepEqual(spec.traits.map((t) => t.id), ['size', 'showIcon', 'showCount']);
  assert.deepEqual(spec.uses, [{ to: 'icon' }]);
  assert.deepEqual(x.held.map((h) => h.what), ['a new component, tag, built like chipFilter']);
  // The like's own variable is the new component's to choose; every component here carries a description.
  assert.ok(x.questions.some((q) => /chipFilter binds 1 variable made for it \(chipFilter\/label\/color\)/.test(q.ask)));
  assert.ok(x.questions.some((q) => /description/.test(q.ask)));
  assert.ok(x.notes.some((n) => /2 values bound to no variable/.test(n)));
  // A copy that changes nothing of how it is built is a twin, which this system's chips show it does not allow.
  assert.ok(x.questions.some((q) => /tag would be built the same as chipFilter and take the same properties: a twin, which this system's rules do not allow \(no-twins\)/.test(q.ask)));
  const answered = specOf({ description: 'a tag', like: 'chipFilter', name: 'tag', captures, grammar, ops: [{ op: 'rebind', from: 'chipFilter/label/color', to: 'text/default' }, { op: 'removeProperty', name: 'showCount' }, { op: 'describe', text: 'A tag.' }] }).spec;
  assert.deepEqual(partOf(answered).questions, []);
  assert.ok(specLines(answered).some((l) => /How it differs from chipFilter/.test(l)));
});

test('a step on a scale copied from another is asked what it changes; a boolean named for a part goes on that part', () => {
  const xl = ground([{ op: 'addOption', axis: 'size', option: 'xl', like: 'l' }], { captures, grammar, target: 'chipFilter' });
  assert.match(xl.questions[0].ask, /xl would be a copy of l and look the same as it: what does xl change\?/);
  assert.deepEqual(xl.ops, [], 'nothing built on a guess');
  // An option that is no step on a scale (a tone, a kind) is a copy to start from, as before.
  assert.deepEqual(ground([{ op: 'addAxis', axis: 'tone', options: ['neutral', 'brand'] }, { op: 'addOption', axis: 'tone', option: 'danger', like: 'brand' }], { captures, grammar, target: 'chipFilter' }).questions, []);
  const badge = ground([{ op: 'addProperty', name: 'showBadge', kind: 'boolean', default: false, layer: 'Content' }], { captures, grammar, target: 'chipFilter' });
  assert.match(badge.questions[0].ask, /showBadge would show or hide Content, and chipFilter has no badge for it to show: add one first/);
  // The part the name says, when the component has it, is proposed.
  assert.match(ground([{ op: 'addProperty', name: 'hasIcon', kind: 'boolean', default: false, layer: 'Content/Label' }], { captures, grammar, target: 'chipFilter' }).questions[0].ask, /hasIcon would show or hide Content\/Label, which is not the icon: Content\/icon is/);
  // A state names no part (isActive), and a part added in the same change is the part (an addLayer first).
  assert.deepEqual(ground([{ op: 'addLayer', parent: 'Content', layer: { type: 'instance', name: 'badge', of: 'icon' } }, { op: 'addProperty', name: 'showBadge', kind: 'boolean', default: false, layer: 'Content/Badge' }], { captures, grammar, target: 'chipFilter' }).questions, []);
});

test('an option or axis named loosely is the one the component has: "L", "large" and "Size" are l and size', () => {
  const g = ground([
    { op: 'addOption', axis: 'Size', option: 'XL', like: 'L' },
    { op: 'removeOption', axis: 'size', option: 'small' },
    { op: 'bind', layer: 'Content', field: 'gap', variable: 'spacing/s', where: { Size: 'large' } },
    { op: 'bind', layer: 'Content', field: 'gap', variable: 'spacing/s', where: { Size: 'XL' } },
  ], { captures, grammar, target: 'chipFilter' });
  assert.deepEqual(g.questions, []);
  assert.deepEqual(g.ops.map((o) => [o.axis ?? null, o.like ?? o.option ?? o.where?.size]), [['size', 'l'], ['size', 's'], [null, 'l'], [null, 'xl']]);
  // An option it has already is not added again.
  assert.match(ground([{ op: 'addOption', axis: 'size', option: 'large', like: 's' }], { captures, grammar, target: 'chipFilter' }).questions[0].ask, /already has l/);
});

test('a property is never put on a layer another property already drives, and one left driving nothing goes with its layer', () => {
  const g = ground([{ op: 'addProperty', name: 'showBadge', kind: 'boolean', layer: 'Content/icon' }], { captures, grammar, target: 'chipFilter' });
  assert.match(g.questions[0].ask, /Content\/icon is already shown or hidden by showIcon/);
  const r = ground([{ op: 'removeLayer', layer: 'Content/icon' }], { captures, grammar, target: 'chipFilter' });
  assert.deepEqual(r.ops.map((o) => o.op + ' ' + (o.layer ?? o.name)), ['removeLayer Content/icon', 'removeProperty showIcon']);
  assert.equal(r.breaking.length, 2);
});

test('what the description asks beyond the copy is read as a change, and what is not read is asked, never dropped', () => {
  const m = modelOf('chipFilter', captures);
  assert.deepEqual(askedOf('a tag like chipFilter, called tag', m), { ops: [], unread: [] });
  assert.deepEqual(askedOf('a tag like chipFilter with a size XL like L, called tag', m).ops, [{ op: 'addOption', axis: 'size', option: 'XL', like: 'L' }]);
  assert.deepEqual(askedOf('a tag like chipFilter without the icon', m).ops, [{ op: 'removeLayer', layer: 'Content/icon' }]);
  assert.deepEqual(askedOf('a tag like chipFilter with the description "A tag."', m).ops, [{ op: 'describe', text: 'A tag.' }]);
  assert.deepEqual(askedOf('a tag like chipFilter with sparkles', m).unread, ['add sparkles']);
  const { spec } = specOf({ description: 'a tag like chipFilter with sparkles', like: 'chipFilter', name: 'tag', unread: ['add sparkles'], captures, grammar });
  assert.ok(partOf(spec).questions.some((q) => /not read: "add sparkles"/.test(q.ask)));
});

test('the like\'s own variables: the shared one each points at is proposed, from the alias chain', () => {
  const withAliases = { ...captures, aliases: { 'chipFilter/label/color': ['text/default', 'neutral/900'] } };
  const { spec } = specOf({ description: 'a tag', like: 'chipFilter', name: 'tag', captures: withAliases, grammar });
  assert.deepEqual(partOf(spec).shared, [{ op: 'rebind', from: 'chipFilter/label/color', to: 'text/default' }]);
  assert.ok(partOf(spec).questions.some((q) => /chipFilter\/label\/color → text\/default \(--shared binds it\)/.test(q.ask)));
  // None to point at: a rebind for each, as before.
  assert.ok(partOf(specOf({ description: 'a tag', like: 'chipFilter', name: 'tag', captures, grammar }).spec).questions.some((q) => /None points at no shared variable/.test(q.ask)));
});

test('the shared variable is never a primitive, nor another component\'s own: the same value is not the same purpose', () => {
  const vn = (names) => Object.fromEntries(names.map((n, i) => [`V:${i}`, { name: n, scopes: ['TEXT_FILL'] }]));
  const names = ['ds/chipFilter/label/color', 'ds/chipFilter/badge/color', 'ds/chipFilter/dot/color', 'ds/button/label/color', 'text/label/color', 'overlay/scrim/color', 'border/strong/color', 'border/subtle/color', 'primitives/grey900', 'primitives/grey100'];
  const aliasesByMode = {
    light: { 'ds/chipFilter/label/color': ['primitives/grey900'], 'ds/chipFilter/badge/color': ['ds/button/label/color', 'primitives/grey900'], 'ds/chipFilter/dot/color': ['primitives/grey100'], 'ds/button/label/color': ['primitives/grey900'], 'text/label/color': ['primitives/grey900'], 'overlay/scrim/color': ['primitives/grey900'], 'border/strong/color': ['primitives/grey100'], 'border/subtle/color': ['primitives/grey100'] },
  };
  const cap = { props: { chipFilter: {}, button: {} }, varNames: vn(names), aliases: aliasesByMode.light, aliasesByMode, isPrimitive: primitiveTest() };
  // Only a primitive in the chain: the shared one for the same thing, by its name, resolving to the same in every mode.
  assert.deepEqual(sharedOf('ds/chipFilter/label/color', { like: 'chipFilter', captures: cap }), { to: 'text/label/color', via: 'primitives/grey900' });
  // Another component's own variable in the chain is skipped, as it would be in the same layer.
  assert.deepEqual(sharedOf('ds/chipFilter/badge/color', { like: 'chipFilter', captures: cap }), { primitive: 'primitives/grey900', options: ['text/label/color', 'overlay/scrim/color'] });
  // Several for the same value and none plainly for the same thing: asked, never proposed.
  assert.deepEqual(sharedOf('ds/chipFilter/dot/color', { like: 'chipFilter', captures: cap }), { primitive: 'primitives/grey100', options: ['border/strong/color', 'border/subtle/color'] });
  // A project's declared tiers say what a primitive is.
  const tiers = [{ name: 'core', match: '^core/', layer: 1 }, { name: 'rest', match: '.' }];
  assert.equal(primitiveTest({ tiers })('core/blue'), true);
  assert.equal(primitiveTest({ tiers })('primitives/blue'), false);
});

// ── The script, run on a stand-in for Figma ──
function fakeFigma() {
  const reg = new Map(); let seq = 0;
  class N {
    constructor(type, name, extra = {}) { this.type = type; this.name = name; this.id = `n${++seq}`; this.children = []; this.parent = null; this.x = 0; this.y = 0; this.width = 100; this.height = 40; this.fills = []; this.strokes = []; this.boundVariables = {}; this.description = ''; Object.assign(this, extra); reg.set(this.id, this); }
    appendChild(c) { if (c.parent) c.parent.children.splice(c.parent.children.indexOf(c), 1); c.parent = this; this.children.push(c); }
    insertChild(i, c) { if (c.parent) c.parent.children.splice(c.parent.children.indexOf(c), 1); c.parent = this; this.children.splice(i, 0, c); }
    remove() { this.parent.children.splice(this.parent.children.indexOf(this), 1); reg.delete(this.id); }
    clone() { const c = this.cloneAll(); if (this.type === 'COMPONENT' && this.parent?.type === 'COMPONENT_SET') { const drop = (n) => { n.componentPropertyReferences = null; n.children.forEach(drop); }; c.children.forEach(drop); } return c; }
    cloneAll() { const c = new N(this.type, this.name, { componentPropertyDefinitions: this.componentPropertyDefinitions ? JSON.parse(JSON.stringify(this.componentPropertyDefinitions)) : undefined, componentPropertyReferences: this.componentPropertyReferences ? { ...this.componentPropertyReferences } : undefined, fills: JSON.parse(JSON.stringify(this.fills)), boundVariables: { ...this.boundVariables }, description: this.description, mainComponent: this.mainComponent }); for (const k of this.children) c.appendChild(k.cloneAll()); return c; }
    findAll(f) { const out = []; const walk = (n) => { for (const k of n.children) { if (f(k)) out.push(k); walk(k); } }; walk(this); return out; }
    findOne(f) { return this.findAll(f)[0] ?? null; }
    setBoundVariable(f, v) { this.boundVariables[f] = { type: 'VARIABLE_ALIAS', id: v.id }; }
    addComponentProperty(name, type, def) { const k = `${name}#${++seq}`; this.componentPropertyDefinitions[k] = { type, defaultValue: def }; return k; }
    editComponentProperty(k, { name, defaultValue }) { const d = this.componentPropertyDefinitions[k]; delete this.componentPropertyDefinitions[k]; if (defaultValue !== undefined) d.defaultValue = defaultValue; this.componentPropertyDefinitions[name ? `${name}#${k.split('#')[1] ?? ''}` : k] = d; }
    deleteComponentProperty(k) { delete this.componentPropertyDefinitions[k]; }
    resizeWithoutConstraints(w, h) { this.width = w; this.height = h; }
    resize(w, h) { this.width = w; this.height = h; this.primaryAxisSizingMode = 'FIXED'; this.counterAxisSizingMode = 'FIXED'; }
    get defaultVariant() { return this.children[0]; }
    createInstance() { return new N('INSTANCE', this.name, { mainComponent: this }); }
    async loadAsync() {}
  }
  const page = new N('PAGE', 'Chips'), section = new N('SECTION', 'Chips');
  page.appendChild(section);
  const vars = [{ id: 'V:1', name: 'chipFilter/label/color' }, { id: 'V:2', name: 'text/default' }];
  const variant = (vn) => { const v = new N('COMPONENT', vn); const content = new N('FRAME', 'Content'); const label = new N('TEXT', 'Label', { fills: [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 }, boundVariables: { color: { type: 'VARIABLE_ALIAS', id: 'V:1' } } }], fontName: { family: 'Inter', style: 'Regular' }, characters: 'Label' }); content.appendChild(new N('INSTANCE', 'icon', { componentPropertyReferences: { visible: 'showIcon#1:2' } })); content.appendChild(label); v.appendChild(content); return v; };
  const set = new N('COMPONENT_SET', 'chipFilter', { componentPropertyDefinitions: { size: { type: 'VARIANT' }, 'showIcon#1:2': { type: 'BOOLEAN', defaultValue: true } } });
  set.appendChild(variant('size=s')); set.appendChild(variant('size=l'));
  section.appendChild(set);
  const figma = {
    mixed: Symbol('mixed'), root: { children: [page] }, currentPage: page,
    getNodeByIdAsync: async (id) => reg.get(id) ?? null,
    getLocalTextStylesAsync: async () => [], loadFontAsync: async () => {},
    variables: { getLocalVariablesAsync: async () => vars, setBoundVariableForPaint: (p, f, v) => ({ ...p, boundVariables: { [f]: { type: 'VARIABLE_ALIAS', id: v.id } } }) },
  };
  return { figma, set, section };
}
const run = (script, figma) => new (Object.getPrototypeOf(async () => {}).constructor)('figma', script)(figma);

test('the build script copies the component, adds an option, a property, moves a binding and writes its description', async () => {
  const { figma, set, section } = fakeFigma();
  const ops = [
    { op: 'clone', from: 'chipFilter', name: 'tag' },
    { op: 'addOption', axis: 'size', option: 'xl', like: 'l' },
    { op: 'addProperty', name: 'showBadge', kind: 'boolean', default: false, layer: 'Content' },
    { op: 'rebind', from: 'chipFilter/label/color', to: 'text/default' },
    { op: 'describe', text: 'A tag.' },
  ];
  const out = await run(opsScript(ops, { nodes: { chipFilter: set.id } }), figma);
  assert.deepEqual(out.missing, []);
  const tag = section.children.find((n) => n.name === 'tag');
  assert.ok(tag && tag !== set);
  assert.deepEqual(tag.children.map((v) => v.name), ['size=s', 'size=l', 'size=xl']);
  assert.equal(tag.description, 'A tag.');
  const key = Object.keys(tag.componentPropertyDefinitions).find((k) => k.startsWith('showBadge#'));
  assert.ok(key);
  for (const v of tag.children) assert.equal(v.children[0].componentPropertyReferences.visible, key);
  // The variant copied for xl keeps what its layers were wired to, which Figma drops when a variant is cloned.
  assert.deepEqual(tag.children[2].children[0].children[0].componentPropertyReferences, { visible: 'showIcon#1:2' });
  for (const v of tag.children) assert.equal(v.children[0].children[1].fills[0].boundVariables.color.id, 'V:2');
  // The component it is a copy of is not touched.
  assert.equal(set.children.length, 2);
  assert.equal(set.children[0].children[0].children[1].fills[0].boundVariables.color.id, 'V:1');
  assert.equal(out.node, tag.id);
});

test('a set with auto layout and a fixed height grows to hold its variants, and keeps how each axis is sized', async () => {
  const { figma, set } = fakeFigma();
  Object.assign(set, { layoutMode: 'HORIZONTAL', primaryAxisSizingMode: 'AUTO', counterAxisSizingMode: 'FIXED', paddingRight: 20, paddingBottom: 20, width: 260, height: 40 });
  set.children.forEach((v, i) => Object.assign(v, { x: 20 + i * 120, y: 20 }));
  const out = await run(opsScript([{ op: 'describe', text: 'A chip.' }, { op: 'bind', layer: '', field: 'fill', variable: 'text/default' }], { target: set.id, what: 'figma-change' }), figma);
  assert.deepEqual(out.missing, []);
  assert.deepEqual([set.width, set.height, set.primaryAxisSizingMode, set.counterAxisSizingMode], [260, 80, 'AUTO', 'FIXED']);
});

test('a property whose layer is not there is not made', async () => {
  const { figma, set } = fakeFigma();
  const out = await run(opsScript([{ op: 'addProperty', name: 'showBadge', kind: 'boolean', layer: 'Content/Badge' }], { target: set.id, what: 'figma-change' }), figma);
  assert.deepEqual(out.missing, ['property showBadge (no layer Content/Badge)']);
  assert.deepEqual(Object.keys(set.componentPropertyDefinitions), ['size', 'showIcon#1:2']);
});

// A product file uses the system's variables from its published library. Run through the Figma MCP, figma.teamLibrary
// lists none of them, so each is imported by the key search_design_system gives (--keys).
test('a library\'s variable is imported by its key; with no key and a library that lists none, it is named missing', async () => {
  const { figma, set } = fakeFigma();
  const imported = [];
  figma.teamLibrary = { getAvailableLibraryVariableCollectionsAsync: async () => [], getVariablesInLibraryCollectionAsync: async () => [] };
  figma.variables.importVariableByKeyAsync = async (key) => { imported.push(key); return { id: `VariableID:${key}/1:2`, name: 'Background/Brand/Default', remote: true }; };
  const ops = [{ op: 'bind', layer: '', field: 'fill', variable: 'Background/Brand/Default' }, { op: 'bind', layer: '', field: 'stroke', variable: 'Border/Brand/Default' }];
  const out = await run(opsScript(ops, { target: set.id, what: 'figma-change', keys: { 'Background/Brand/Default': 'k1' } }), figma);
  assert.deepEqual(imported, ['k1']);
  assert.deepEqual(out.missing, ['variable Border/Brand/Default']);
  for (const v of set.children) assert.equal(v.fills[0].boundVariables.color.id, 'VariableID:k1/1:2');
  // The file's own variable comes first, whatever key is given.
  imported.length = 0;
  const own = await run(opsScript([{ op: 'bind', layer: '', field: 'fill', variable: 'text/default' }], { target: set.id, what: 'figma-change', keys: { 'text/default': 'k2' } }), figma);
  assert.deepEqual([own.missing, imported], [[], []]);
});

test('a name read from Figma can never become code in the script that changes it', () => {
  // Every name in an operation comes from the team's own Figma file, and the script is run in Figma: a layer named
  // with a line separator or a closing script tag would otherwise end the string it sits in.
  const hostile = '</script><script>figma.root.children[0].remove()</script>\u2028</SCRIPT><SCRIPT>x</SCRIPT>';
  const ops = [{ op: 'rename', what: 'layer', from: hostile, to: hostile }, { op: 'bind', layer: hostile, field: 'fill', variable: hostile }];
  for (const script of [
    opsScript(ops, { target: hostile, what: 'figma-change', nodes: { [hostile]: hostile }, keys: { [hostile]: hostile } }),
    opsScript([], { what: 'figma-binds', groups: [{ component: hostile, target: hostile, ops }] }),
  ]) {
    assert.doesNotMatch(script, /\u2028/, 'a line separator is escaped too: it ends a line inside a string');
    // Case-insensitive on purpose: a name could carry </SCRIPT> as well, and the escaping has to cover both.
    assert.doesNotMatch(script, /<\/script>/i, 'the characters that could end the script are written as escapes');
    assert.doesNotMatch(script, /<script>/i);
    assert.ok(script.includes('\\u003c'), 'written as an escape instead');
    assert.doesNotThrow(() => new Function('figma', `return (async () => {${script}})`), 'and the script still parses');
  }
});

test('a change script names what it could not find, and changes nothing else', async () => {
  const { figma, set } = fakeFigma();
  const out = await run(opsScript([{ op: 'rename', what: 'layer', from: 'Content/Nope', to: 'Text' }, { op: 'removeOption', axis: 'size', option: 's' }], { target: set.id, what: 'figma-change' }), figma);
  assert.deepEqual(out.missing, ['layer Content/Nope']);
  assert.deepEqual(set.children.map((v) => v.name), ['size=l']);
});

test('--spec and --figma-build: asked, held for sign-off, then the script the guard lets run', () => {
  const root = tempDir('builder-');
  mkdirSync(join(root, 'src'), { recursive: true });
  writeFileSync(join(root, 'ds-config.json'), JSON.stringify({ figmaFileKey: 'KEY', writes: { figma: 'ask' }, paths: { compPropsSnapshot: 'src/props.json', snapshotStructure: 'src/structure.json', snapshotVars: 'src/vars.json', snapshotSkeleton: 'src/skeleton.json' } }));
  writeFileSync(join(root, 'src/props.json'), JSON.stringify(props));
  writeFileSync(join(root, 'src/structure.json'), JSON.stringify({ components: structure }));
  writeFileSync(join(root, 'src/vars.json'), JSON.stringify({ variableScopes: varNames, aliases: { light: { 'chipFilter/label/color': ['text/default'] } } }));
  writeFileSync(join(root, 'src/skeleton.json'), JSON.stringify(skeleton));
  writeFileSync(join(root, 'component-values.snapshot.json'), JSON.stringify(values));
  const cli = (...args) => { try { return execFileSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, CI: '' } }); } catch (e) { return String(e.stdout ?? '') + String(e.stderr ?? ''); } };
  assert.match(cli('--spec', 'something for filters'), /Which of the system's components is it like\? .*chipFilter/s);
  const first = cli('--spec', 'a tag like chipFilter, called tag');
  assert.match(first, /tag: a spec built like chipFilter, 2 variants/);
  assert.match(first, /To answer before it is built \(3\)/);
  assert.match(first, /a twin, which this system's rules do not allow/);
  assert.match(cli('--figma-build', 'tag'), /not built while something is unanswered/);
  assert.match(cli('--spec', 'a tag like chipFilter with sparkles, called sparkle'), /What was asked and not read: "add sparkles"/);
  assert.match(cli('--spec', 'a tag like chipFilter, called shared', '--shared'), /every binding of chipFilter\/label\/color moved to text\/default/);
  const opsFile = join(root, 'ops.json');
  writeFileSync(opsFile, JSON.stringify([{ op: 'rebind', from: 'chipFilter/label/color', to: 'text/default' }, { op: 'removeProperty', name: 'showCount' }, { op: 'describe', text: 'A tag.' }]));
  assert.match(cli('--spec', '--name', 'tag', '--ops', opsFile), /--figma-build tag --signed-off/);
  assert.match(cli('--figma-build', 'tag'), /waits for someone to sign it off/);
  assert.ok(!existsSync(join(root, '.design-system-engine-out/handback/figma-apply.js')));
  const built = cli('--figma-build', 'tag', '--signed-off', 'the system owner');
  assert.match(built, /Building tag in Figma \(4 steps\), signed off by the system owner/);
  assert.match(built, /only when they say yes, run the script .*use_figma \(fileKey KEY\)/);
  const script = readFileSync(join(root, '.design-system-engine-out/handback/figma-apply.js'), 'utf8');
  assert.match(script, /"op": "clone"/);
  // A variable the file does not have is a library's: its key, from search_design_system, is given with --keys.
  assert.match(built, /search_design_system .*--figma-build tag --keys <file>/);
  const keysFile = join(root, 'keys.json');
  writeFileSync(keysFile, JSON.stringify({ 'Background/Brand/Default': 'abc123' }));
  cli('--figma-build', 'tag', '--keys', keysFile);
  // Every value goes into the script through figma-undo's lit, which writes a slash as an escape, so a name read from
  // Figma can never close the script it sits in (as figma-edits.mjs has always written them).
  assert.match(readFileSync(join(root, '.design-system-engine-out/handback/figma-apply.js'), 'utf8'), /"Background\\u002fBrand\\u002fDefault": "abc123"/);
  writeFileSync(keysFile, '{ not json');
  assert.match(cli('--figma-build', 'tag', '--keys', keysFile), /❌ --keys /);
  const spec = JSON.parse(readFileSync(join(root, '.design-system-engine-out/specs/tag.spec.json'), 'utf8'));
  assert.equal(partOf(spec).signedOff.by, 'the system owner');
});

test('a new component asked for in Figma routes to its spec; Figma\'s roles and construction fixes keep their own', () => {
  const c = { components: ['chip', 'button', 'tag'] };
  assert.deepEqual([route('make a pill like the chip in Figma', c).recipe, route('make a pill like the chip in Figma', c).run], ['build-component-figma', ['rms-design-system-engine --spec "make a pill like the chip in Figma"']]);
  assert.equal(route('cria um novo componente no Figma, como o chip', c).recipe, 'build-component-figma');
  assert.equal(route('add the roles in Figma', c).recipe, 'figma-edits');
  assert.equal(route('fix the construction of the chip in Figma', c).recipe, 'figma-edits');
  assert.equal(route('build the chip from Figma', c).recipe, 'build-from-figma');
});

test('a new component like one of a family ("like the secondary one") routes to its spec, and the spec starts from that one', () => {
  const c = { components: ['buttonPrimary', 'buttonSecondary', 'linkSecondary', 'chip'] };
  for (const ask of ['create a danger button in Figma, like the secondary one', 'make a danger button in Figma like the secondary one']) {
    assert.deepEqual([route(ask, c).recipe, route(ask, c).run], ['build-component-figma', [`rms-design-system-engine --spec ${JSON.stringify(ask)}`]], ask);
    assert.deepEqual(likeOf(ask, c.components), { like: 'buttonSecondary', candidates: [] }, ask);
  }
  // A word two families share, with neither family named, is not a component to build like.
  assert.notEqual(route('create a danger one in Figma, like the secondary one', c).recipe, 'build-component-figma');
  assert.equal(likeOf('create a danger one like the secondary one', c.components).like, null);
  // An option of the component changed stays a change.
  assert.equal(route('add a size XL to the chip in Figma like L', c).recipe, 'change-component-figma');
});

// A spec is said to be in DSDS's shape, and the code side reads it later. Said is not enough: DSDS's own tools read
// what its schema accepts, and until now the spec marked itself with a field DSDS renamed in 0.20, kept the engine's
// part at the top level where no entry may carry it, and wrote an enum's values as bare strings. So it is held to the
// schema itself, as the DSDS view is.
test('the spec is a DSDS document its own schema accepts, with the engine\'s part where DSDS keeps what is not its own', async () => {
  const { specOf, specDocument, partOf, entryOf, EXT } = await import('../lib/component-spec.mjs');
  const { validate } = await import('../lib/json-schema.mjs');
  const { fixtureDir } = await import('../lib/dsds-release.mjs');
  const { DSDS_VERSION, DSDS_SCHEMA } = await import('../lib/contract-dsds.mjs');
  const schema = JSON.parse(readFileSync(join(fixtureDir(), 'dsds.bundled.schema.json'), 'utf8'));

  const { spec } = specOf({ description: 'a tag like chipFilter', like: 'chipFilter', name: 'Tag', captures, grammar });
  const doc = specDocument(spec, { system: 'Acme' });

  const r = validate(schema, doc);
  assert.equal(r.valid, true, JSON.stringify(r.errors ?? r).slice(0, 600));

  assert.equal(doc.schemaVersion, DSDS_VERSION, 'the version is the document\'s, under the name DSDS gives it');
  assert.equal(doc.$schema, DSDS_SCHEMA);
  assert.equal(doc.entries.length, 1, 'one spec is one entry');
  assert.equal(spec.dsdsVersion, undefined, 'the name DSDS dropped in 0.20 is not written');
  assert.equal(spec[EXT], undefined, 'and nothing of the engine sits at the entry\'s top level');

  assert.ok(partOf(doc).ops, 'the engine\'s own part is read back out of the document');
  assert.deepEqual(partOf(doc), entryOf(doc).$extensions[EXT], 'from under $extensions, by a key namespaced to the engine');

  const enums = (spec.traits ?? []).filter((t) => t.kind === 'enum');
  for (const t of enums) for (const v of t.values) {
    assert.equal(typeof v, 'object', `${t.id}'s values are values, never bare strings`);
    assert.ok(v.id && v.description, `${t.id}'s ${v.id} says what it is`);
  }
});
