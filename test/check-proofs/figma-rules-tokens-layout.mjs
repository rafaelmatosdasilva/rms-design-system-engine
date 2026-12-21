// Check your Figma library rules: how the tokens are layered (token-layers.mjs), what a component's boxes say
// (layout-faults.mjs), the code's layout names on auto-layout frames (layout-names.mjs) and the library readings
// (library-rules.mjs), variant options among them. Each fault planted in a small invented library, and the same library with it mended.
import { tokenRules } from '../../lib/token-layers.mjs';
import { layoutRules } from '../../lib/layout-faults.mjs';
import { layoutNameRules } from '../../lib/layout-names.mjs';
import { libraryRules } from '../../lib/library-rules.mjs';
import { familyOf, shapeOf } from '../../lib/construction-grammar.mjs';
import { KEEPS } from '../../lib/capture-waits.mjs';

// A rule finds its fault when one of its items does not fit.
// token-layers.mjs names two of its rules after the collection they hold (token-layer-component, token-base-primitives):
// each is one check whatever the collection is called, so it is said here by the name it has for every system.
const found = (rules) => rules.filter((r) => r.items.some((i) => !i.fits)).map((r) => r.id.replace(/^token-layer-.+$/, 'token-layer').replace(/^token-base-.+$/, 'token-base'));

// Tokens: Primitives hold values, Semantic points at them, Component points at Semantic.
const tok = (collection, name, to) => ({ name, collection, kind: 'COLOR', values: { Light: '#000' }, ...(to ? { aliases: { Light: to } } : {}) });
const system = ({ skip = false, up = false, loop = false, misnamed = false, across = false, borrowed = false } = {}) => ({
  collections: [{ name: 'Primitives', modes: ['Light'] }, { name: 'Semantic', modes: ['Light'] }, { name: 'Component', modes: ['Light'] }],
  tokens: [
    tok('Primitives', 'primitives/blue/500'), tok('Primitives', 'primitives/blue/700'), tok('Primitives', 'primitives/gray/100'), tok('Primitives', 'primitives/gray/900'),
    ...(up ? [tok('Primitives', 'primitives/brand', 'semantic/action/default')] : []),
    tok('Semantic', 'semantic/action/default', 'primitives/blue/500'), tok('Semantic', 'semantic/action/hover', 'primitives/blue/700'),
    tok('Semantic', 'semantic/surface', 'primitives/gray/100'), tok('Semantic', 'semantic/text', 'primitives/gray/900'),
    ...(loop ? [tok('Semantic', 'semantic/loop/a', 'semantic/loop/b'), tok('Semantic', 'semantic/loop/b', 'semantic/loop/a')] : []),
    ...(misnamed ? [tok('Semantic', 'primitives/oops')] : []),
    tok('Component', 'buttonPrimary/bg', 'semantic/action/default'), tok('Component', 'buttonPrimary/bg-hover', 'semantic/action/hover'),
    tok('Component', 'cardTile/bg', 'semantic/surface'), tok('Component', 'chipFilter/text', skip ? 'primitives/gray/900' : 'semantic/text'),
    ...(across ? [tok('Component', 'chipFilter/bg', 'cardTile/bg')] : []),
    // A label that reads the text colour in Light and borrows the surface's in Dark.
    { ...tok('Component', 'chipFilter/label'), aliases: { Light: 'semantic/text', Dark: borrowed ? 'semantic/surface' : 'semantic/text' } },
  ],
});
const tokens = (faults) => found(tokenRules(system(faults), { components: ['buttonPrimary', 'cardTile', 'chipFilter'] }));

// Boxes: an icon and a label side by side, or the label run under the icon.
const chip = (labelAt) => ({
  variants: [['size=s', 0]],
  trees: [{ t: 'COMPONENT', n: 'chipFilter', c: [{ t: 'INSTANCE', n: 'Icon' }, { t: 'TEXT', n: 'Label' }] }],
  looks: { 'size=s': { '': { box: [120, 32] }, 0: { at: [8, 8, 16, 16] }, 1: { at: labelAt } } },
});
const boxes = (labelAt) => found(layoutRules({ skeleton: { chipFilter: chip(labelAt), cardTile: chip([28, 8, 80, 16]) } }));

// Layout names: the code's Stack and Cluster, and a card whose column frame may be nameless and its gap loose.
const LAYOUTS = [{ name: 'Stack', class: 'l-stack', dir: 'VERTICAL', wrap: false, gap: null }, { name: 'Cluster', class: 'o-cluster', dir: 'HORIZONTAL', wrap: true, gap: '8px', align: 'CENTER' }];
const card = ({ frame = 'Content stack', bound = true } = {}) => ({ cardTile: {
  variants: [['State=Default', 0]],
  trees: [{ t: 'COMPONENT', n: 'cardTile', layout: { dir: 'VERTICAL', gap: 8 }, c: [
    { t: 'FRAME', n: frame, layout: { dir: 'VERTICAL', gap: 8 }, c: [{ t: 'TEXT', n: 'title' }] },
    { t: 'FRAME', n: 'Tag cluster', layout: { dir: 'HORIZONTAL', gap: 8, wrap: true, cross: 'CENTER' }, c: [] },
  ] }],
  binds: { 'State=Default': { 1: { itemSpacing: 'space/s' }, ...(bound ? { 0: { itemSpacing: 'space/s' } } : {}) } },
} });
const layoutNames = (o) => found(layoutNameRules({ skeleton: card(o), layouts: LAYOUTS }));

// Library readings.
const fns = { familyOf, shapeOf };
const comp = (layers, properties) => ({ skeleton: { trees: [{ layout: { dir: 'HORIZONTAL', w: 'HUG', h: 'HUG' }, c: layers }], variants: [['State=Default', 0]] }, props: { properties } });
const B = { type: 'BOOLEAN', defaultValue: true }, T = { type: 'TEXT', defaultValue: 'Go' };
const lib = (entries) => ({ skeleton: Object.fromEntries(entries.map(([n, c]) => [n, c.skeleton])), props: Object.fromEntries(entries.map(([n, c]) => [n, c.props])) });
const library = (x) => found(libraryRules(x, fns));
const tagged = (prop) => lib([
  ['chipFilter', comp([{ t: 'INSTANCE', n: 'Icon', of: { name: 'iconGeneric' }, wired: { visible: 'showIcon' } }, { t: 'TEXT', n: 'Label', wired: { characters: 'labelContent' } }], { 'showIcon#1:0': B, 'labelContent#1:1': T })],
  ['tagStatus', comp([{ t: 'INSTANCE', n: 'Dot', of: { name: 'dot' }, wired: { visible: prop } }, { t: 'TEXT', n: 'Label', wired: { characters: 'labelContent' } }], { [`${prop}#2:0`]: B, 'labelContent#2:1': T })],
]);
const badge = (options) => comp([{ t: 'TEXT', n: 'Label', wired: { characters: 'labelContent' } }], { 'labelContent#1:0': T, 'Size#1:1': { type: 'VARIANT', variantOptions: options } });
const tierTok = (name, to) => ({ name, collection: 'Theme', kind: 'COLOR', values: { Light: '#000' }, ...(to ? { aliases: { Light: to } } : {}) });
const TIERS = [{ name: 'primitive', match: '^primitive/' }, { name: 'semantic', match: '^semantic/', mayReference: ['primitive'] }, { name: 'component', match: '^component/', mayReference: ['semantic'] }];
const tiered = (chipTo) => ({ tokens: { tokens: [tierTok('primitive/blue'), tierTok('semantic/action', 'primitive/blue'), tierTok('component/button', 'semantic/action'), tierTok('component/chip', chipTo)] }, tiers: TIERS });
// A chip whose Hover binds the fill its Default binds, or one of its own: every value bound, its label a text property's.
const alike = (hover) => ({
  skeleton: { _keeps: KEEPS, chipFilter: { trees: [{ t: 'COMPONENT', layout: { dir: 'HORIZONTAL', w: 'HUG', h: 'HUG' }, c: [{ t: 'TEXT', n: 'Label', wired: { characters: 'captionText' } }] }],
    variants: [['State=Default', 0], ['State=Hover', 0]], binds: { 'State=Default': { '': { fills: 'action/rest' } }, 'State=Hover': { '': { fills: hover } } } } },
  props: { chipFilter: { properties: { 'captionText#1:0': T, State: { type: 'VARIANT', variantOptions: ['Default', 'Hover'], defaultValue: 'Default' } } } },
  values: { chipFilter: { hygiene: { rawCount: 0 } } },
});
const nest = (exposed) => ({ trees: [{ c: [{ t: 'INSTANCE', n: 'Badge', of: { name: 'badgeInfo' }, with: { Tone: 'Info' }, ...(exposed ? { exposed: true } : {}) }] }], variants: [['x', 0]] });

export const proofs = {
  'token-layers.mjs:token-layer': {
    planted: () => tokens({ skip: true, across: true }),
    clean: () => tokens(),
  },
  'token-layers.mjs:token-base': {
    planted: () => tokens({ up: true }),
    clean: () => tokens(),
  },
  'token-layers.mjs:token-alias-chains': {
    planted: () => tokens({ loop: true }),
    clean: () => tokens(),
  },
  'token-layers.mjs:token-role': {
    planted: () => tokens({ borrowed: true }),
    clean: () => tokens(),
  },
  'token-layers.mjs:token-name-collection': {
    planted: () => tokens({ misnamed: true }),
    clean: () => tokens(),
  },
  'layout-faults.mjs:layout-faults': {
    planted: () => boxes([20, 8, 80, 16]),
    clean: () => boxes([28, 8, 80, 16]),
  },
  'layout-names.mjs:layouts-named': {
    planted: () => layoutNames({ frame: 'Frame 47' }),
    clean: () => layoutNames(),
  },
  'layout-names.mjs:layout-gap-bound': {
    planted: () => layoutNames({ bound: false }),
    clean: () => layoutNames(),
  },
  'library-rules.mjs:property-names-say-layer': {
    planted: () => library(tagged('showExtra')),
    clean: () => library(tagged('showDot')),
  },
  'library-rules.mjs:no-twins': {
    planted: () => library(lib([['badgeInfo', badge(['s', 'm'])], ['badgeNote', badge(['s', 'm'])]])),
    clean: () => library(lib([['badgeInfo', badge(['s', 'm'])], ['badgeNote', badge(['s', 'm', 'l'])]])),
  },
  'library-rules.mjs:declared-tiers': {
    planted: () => library(tiered('primitive/blue')),
    clean: () => library(tiered('semantic/action')),
  },
  'library-rules.mjs:nested-exposed': {
    planted: () => library({ skeleton: { cardA: nest(true), cardB: nest(true), cardC: nest(false) } }),
    clean: () => library({ skeleton: { cardA: nest(true), cardB: nest(true), cardC: nest(true) } }),
  },
  'library-rules.mjs:variant-more-than-one': {
    planted: () => library(lib([['badgeInfo', badge(['m'])]])),
    clean: () => library(lib([['badgeInfo', badge(['s', 'm'])]])),
  },
  'library-rules.mjs:variant-option-draws-alike': {
    planted: () => library(alike('action/rest')),
    clean: () => library(alike('action/hover')),
  },
};
