// Check your Figma library rules (construction-grammar.mjs grammarOf): the rules the grammar judges itself, each break
// planted in a few invented components and the same components with it mended. A run gives the ids of the rules that
// have a component to fix. The rules it takes from the other rule modules are proved with those modules.
import { grammarOf } from '../../lib/construction-grammar.mjs';

// The family shape rule is named after the family it holds (family-button for the buttons here): one check whatever the
// family is, so it is said here by the name it has for every system.
const broken = (inputs, answers = {}) => grammarOf(inputs, { answers }).figma.rules.filter((r) => r.toFix.length).map((r) => (r.id === 'family-button' ? 'family-shape' : r.id));
const pair = (planted, clean) => ({ planted: () => broken(planted), clean: () => broken(clean) });

// ── Names, read from the properties alone ──
const NAMES = ['cardTile', 'chipFilter', 'listRow', 'tagStatus'];
// Four components, each with one property of a kind, the last one named as given.
const onePropEach = (type, names, extra = {}) => ({ props: Object.fromEntries(NAMES.map((c, i) => [c, { properties: { [`${names[i]}${type === 'VARIANT' ? '' : `#${i}:0`}`]: { type, ...extra } } }])) });
const kindProofs = (id, type, extra = {}) => ({
  [`construction-grammar.mjs:${id}-property-case`]: pair(onePropEach(type, ['showIcon', 'showLabel', 'showDot', 'Show Image'], extra), onePropEach(type, ['showIcon', 'showLabel', 'showDot', 'showImage'], extra)),
  [`construction-grammar.mjs:${id}-property-prefix`]: pair(onePropEach(type, ['showIcon', 'showLabel', 'showDot', 'hasImage'], extra), onePropEach(type, ['showIcon', 'showLabel', 'showDot', 'showImage'], extra)),
  [`construction-grammar.mjs:${id}-property-suffix`]: pair(onePropEach(type, ['labelContent', 'titleContent', 'textContent', 'headline'], extra), onePropEach(type, ['labelContent', 'titleContent', 'textContent', 'headlineContent'], extra)),
});
const variant = (options) => ({ type: 'VARIANT', variantOptions: options });
const withOptions = (sets) => ({ props: Object.fromEntries(NAMES.slice(0, sets.length).map((c, i) => [c, { properties: { state: variant(sets[i]) } }])) });
const conceptProps = (list) => ({ props: Object.fromEntries(NAMES.slice(0, list.length).map((c, i) => [c, { properties: { [list[i][0]]: list[i][1] } }])) });
const described = (last) => ({ props: {
  cardTile: { properties: {}, description: 'Opens one item from a grid, showing its picture and title.' },
  chipFilter: { properties: {}, description: 'Narrows a list to what matches a filter, turned on and off.' },
  listRow: { properties: {}, description: 'Holds one entry in a scrolling list with its details beside it.' },
  tagStatus: { properties: {}, description: last },
} });

// ── Structure, read from the structure capture ──
const laid = (extra = {}) => ({ layout: 'HORIZONTAL', box: { layout: 'HORIZONTAL' }, ...extra });
const structureOf = (last) => ({ structure: { cardTile: laid({ childFrameGaps: [{ name: 'copyBlock' }] }), chipFilter: laid({ childFrameGaps: [{ name: 'headerRow' }] }), listRow: laid({ childFrameGaps: [{ name: 'footerRow' }] }), tagStatus: laid(last) } });
const colours = (last) => ({ structure: { cardTile: laid({ colors: { fill: { token: 'surface/base' } } }), chipFilter: laid({ colors: { fill: { token: 'surface/subtle' } } }), listRow: laid({ colors: { fill: { token: 'surface/base' } } }), tagStatus: laid({ colors: { fill: { token: last } } }) } });
const gaps = (last) => ({ structure: { cardTile: laid({ gapVar: 'spacing/gap/s' }), chipFilter: laid({ gapVar: 'spacing/gap/m' }), listRow: laid({ gapVar: 'spacing/gap/s' }), tagStatus: laid({ gapVar: last }) } });
const padding = (last) => ({ structure: { cardTile: laid({ paddingVar: { tb: 'spacing/pad/s' } }), chipFilter: laid({ paddingVar: { tb: 'spacing/pad/s' } }), listRow: laid({ paddingVar: { tb: 'spacing/pad/m' } }), tagStatus: laid(last) } });
// A yes/no variant: its two variants differ by a layer shown, and by their fill unless the last only shows one.
const yesNo = (lastRestyles) => {
  const pairOf = (restyles) => ({ variants: { 'active=true': { layers: ['label', 'dot'], colors: { fill: 'surface/strong' } }, 'active=false': { layers: ['label'], colors: { fill: restyles ? 'surface/base' : 'surface/strong' } } } });
  return { props: Object.fromEntries(NAMES.slice(0, 3).map((c) => [c, { properties: { active: variant(['false', 'true']) } }])),
    structure: { cardTile: laid(pairOf(true)), chipFilter: laid(pairOf(true)), listRow: laid(pairOf(lastRestyles)) } };
};

// ── How each is built inside, read from the skeleton ──
const tree = (c, extra = {}) => ({ t: 'COMPONENT', n: 'Default', layout: { dir: 'HORIZONTAL' }, c, ...extra });
const sk = (t, extra = {}) => ({ trees: [t], variants: [['Default', 0]], page: 'Components', section: 'Parts', dev: ['https://example.com/code'], ...extra });
const label = (extra = {}) => ({ t: 'TEXT', n: 'label', styles: { text: 'Body/M' }, wired: { characters: 'labelContent' }, ...extra });
// Three components alike, the last one given its own tree or skeleton fields.
const three = (good, last, props = null) => ({ skeleton: { cardTile: good(), chipFilter: good(), listRow: last }, props: props ?? Object.fromEntries(['cardTile', 'chipFilter', 'listRow'].map((n) => [n, { properties: {} }])) });
const plain = (extra = {}) => sk(tree([label()]), extra);
const withKid = (kid) => sk(tree([label(), kid]));
const icon = (extra = {}) => ({ t: 'INSTANCE', n: 'icon', of: { name: 'iconArrow' }, wired: { mainComponent: 'icon' }, ...extra });
const ordered = (roots) => sk(tree(roots.map((n) => ({ t: 'FRAME', n }))));
const buttons = (lastPage, lastKids) => ({ props: {}, skeleton: {
  buttonPrimary: sk(tree([icon(), label()]), { page: 'Buttons' }),
  buttonSecondary: sk(tree([icon(), label()]), { page: 'Buttons' }),
  buttonGhost: sk(tree(lastKids), { page: lastPage }),
} });

// ── Which token each layer binds ──
const bound = (rest, disabled) => ({ trees: [tree([{ t: 'TEXT', n: 'label' }])], variants: [['State=Default', 0], ['State=Disabled', 0]], binds: { 'State=Default': rest, 'State=Disabled': disabled } });
const BIND_NAMES = ['color/button/text/default', 'color/button/text/disabled', 'color/chip/text/default', 'color/chip/text/disabled', 'color/button/bg', 'color/chip/bg', 'color/surface/default', 'color/on-surface'];
const varNames = Object.fromEntries(BIND_NAMES.map((name, i) => [`VariableID:${i}`, { name }]));
const bindings = ({ secondaryDisabled = 'color/button/text/disabled', chipBg = 'color/chip/bg', cardText = 'color/on-surface' } = {}) => ({ props: {}, varNames, skeleton: {
  buttonPrimary: bound({ '0': { fills: 'color/button/text/default' } }, { '0': { fills: 'color/button/text/disabled' } }),
  buttonSecondary: bound({ '0': { fills: 'color/button/text/default' } }, { '0': { fills: secondaryDisabled } }),
  chip: bound({ '': { fills: chipBg }, '0': { fills: 'color/chip/text/default' } }, { '': { fills: chipBg }, '0': { fills: 'color/chip/text/disabled' } }),
  card: bound({ '0': { fills: cardText } }, { '0': { fills: cardText } }),
} });
// Against the token layers: primitives, semantic tokens pointing at them, component tokens pointing at those.
const token = (collection, name, to) => ({ name, collection, kind: 'COLOR', values: { Light: '#000' }, ...(to ? { aliases: { Light: to } } : {}) });
const layered = ({ ghostFill = 'prim/blue', ghostRadius = 'sem/radius/s', cardStroke = 'sem/lonely', unused = true } = {}) => {
  const tokens = { collections: [], tokens: [
    token('Primitives', 'prim/blue'), token('Primitives', 'prim/gray'), token('Primitives', 'prim/r4'), token('Primitives', 'prim/r8'),
    token('Semantic', 'sem/action', 'prim/blue'), token('Semantic', 'sem/text', 'prim/gray'), token('Semantic', 'sem/radius/m', 'prim/r8'),
    token('Semantic', 'sem/radius/s', 'prim/r4'), token('Semantic', 'sem/surface', 'prim/gray'), token('Semantic', 'sem/lonely', 'prim/blue'),
    token('Component', 'button/bg', 'sem/action'), token('Component', 'chip/bg', 'sem/action'), ...(unused ? [token('Component', 'button/unused', 'sem/action')] : []),
  ] };
  const comp = (root) => ({ trees: [tree([{ t: 'TEXT', n: 'label' }])], variants: [['State=Default', 0]], binds: { 'State=Default': { '': root, '0': { fills: 'sem/text' } } } });
  return { props: {}, tokens, skeleton: {
    buttonPrimary: comp({ fills: 'button/bg', topLeftRadius: 'sem/radius/m' }),
    buttonSecondary: comp({ fills: 'button/bg', topLeftRadius: 'sem/radius/m' }),
    buttonGhost: comp({ fills: ghostFill, topLeftRadius: ghostRadius }),
    chip: comp({ fills: 'chip/bg', strokes: 'sem/surface' }),
    card: comp({ fills: 'sem/surface', strokes: cardStroke }),
  } };
};
const mendedLayers = { ghostFill: 'button/bg', ghostRadius: 'sem/radius/m', cardStroke: 'sem/surface', unused: false };

export const proofs = {
  'construction-grammar.mjs:component-name-case': pair({ props: { cardTile: { properties: {} }, chipFilter: { properties: {} }, listRow: { properties: {} }, 'Promo Banner': { properties: {} } } },
    { props: { cardTile: { properties: {} }, chipFilter: { properties: {} }, listRow: { properties: {} }, promoBanner: { properties: {} } } }),
  'construction-grammar.mjs:one-prop-name': pair(conceptProps([['label#1:0', { type: 'TEXT' }], ['label#2:0', { type: 'TEXT' }], ['text#3:0', { type: 'TEXT' }]]),
    conceptProps([['label#1:0', { type: 'TEXT' }], ['label#2:0', { type: 'TEXT' }], ['label#3:0', { type: 'TEXT' }]])),
  'construction-grammar.mjs:one-prop-values': pair(conceptProps([['size', variant(['s', 'm', 'l'])], ['size', variant(['s', 'm', 'l'])], ['size', variant(['s', 'm', 'xl'])]]),
    conceptProps([['size', variant(['s', 'm', 'l'])], ['size', variant(['s', 'm', 'l'])], ['size', variant(['s', 'm', 'l'])]])),
  ...kindProofs('boolean', 'BOOLEAN'),
  ...kindProofs('text', 'TEXT'),
  ...kindProofs('instance-swap', 'INSTANCE_SWAP'),
  ...kindProofs('slot', 'SLOT'),
  ...kindProofs('variant', 'VARIANT', { variantOptions: ['small', 'large'] }),
  'construction-grammar.mjs:variant-option-case': pair(withOptions([['default', 'inProgress'], ['default', 'onHold'], ['default', 'Very Busy']]), withOptions([['default', 'inProgress'], ['default', 'onHold'], ['default', 'veryBusy']])),
  'construction-grammar.mjs:variant-boolean-options': pair(withOptions([['false', 'true'], ['false', 'true'], ['False', 'True']]), withOptions([['false', 'true'], ['false', 'true'], ['false', 'true']])),
  'construction-grammar.mjs:layers-named': pair(structureOf({ childFrameGaps: [{ name: 'Frame 12' }] }), structureOf({ childFrameGaps: [{ name: 'sideRow' }] })),
  'construction-grammar.mjs:layer-name-case': pair(structureOf({ childFrameGaps: [{ name: 'Side Panel' }] }), structureOf({ childFrameGaps: [{ name: 'sidePanel' }] })),
  'construction-grammar.mjs:auto-layout': pair(structureOf({ layout: 'NONE', box: { layout: 'NONE' } }), structureOf({})),
  'construction-grammar.mjs:colour-variables': pair(colours('advanced/tagStatus/background'), colours('surface/base')),
  'construction-grammar.mjs:spacing-variables': pair(gaps('advanced/tagStatus/gap'), gaps('spacing/gap/s')),
  'construction-grammar.mjs:colour-no-primitive': pair(colours('grey/900'), colours('surface/subtle')),
  'construction-grammar.mjs:padding-where': pair(padding({ childFramePadding: [{ name: 'content' }] }), padding({ paddingVar: { tb: 'spacing/pad/s' } })),
  'construction-grammar.mjs:yes-no-variant-restyles': pair(yesNo(false), yesNo(true)),
  'construction-grammar.mjs:description': pair(described(''), described('Marks an item with its status in a short coloured word.')),

  'construction-grammar.mjs:text-styles': pair(three(plain, withKid({ t: 'TEXT', n: 'hint', wired: { characters: 'hint' } })), three(plain, withKid(label({ n: 'hint', wired: { characters: 'hint' } })))),
  'construction-grammar.mjs:effect-styles': pair(three(() => withKid({ t: 'FRAME', n: 'card', effects: [{ type: 'DROP_SHADOW' }], styles: { effect: 'Shadow/M' } }), withKid({ t: 'FRAME', n: 'card', effects: [{ type: 'DROP_SHADOW' }] })),
    three(() => withKid({ t: 'FRAME', n: 'card', effects: [{ type: 'DROP_SHADOW' }], styles: { effect: 'Shadow/M' } }), withKid({ t: 'FRAME', n: 'card', effects: [{ type: 'DROP_SHADOW' }], styles: { effect: 'Shadow/M' } }))),
  'construction-grammar.mjs:hidden-layers-wired': pair(three(plain, withKid({ t: 'FRAME', n: 'badge', hidden: true })), three(plain, withKid({ t: 'FRAME', n: 'badge', hidden: true, wired: { visible: 'showBadge' } }))),
  'construction-grammar.mjs:properties-wired': (() => {
    const props = Object.fromEntries(['cardTile', 'chipFilter', 'listRow'].map((n) => [n, { properties: { 'labelContent#1:0': { type: 'TEXT' } } }]));
    return pair(three(plain, sk(tree([label({ wired: {} })])), props), three(plain, plain(), props));
  })(),
  'construction-grammar.mjs:texts-are-properties': pair(three(plain, sk(tree([label({ wired: undefined })]))), three(plain, plain())),
  'construction-grammar.mjs:icons-swappable': pair(three(() => withKid(icon()), withKid(icon({ wired: undefined }))), three(() => withKid(icon()), withKid(icon()))),
  'construction-grammar.mjs:icons-are-instances': pair(three(plain, withKid({ t: 'VECTOR', n: 'arrow' })), three(plain, withKid(icon()))),
  'construction-grammar.mjs:no-absolute-layers': pair(three(plain, withKid({ t: 'FRAME', n: 'badge', absolute: true })), three(plain, withKid({ t: 'FRAME', n: 'badge' }))),
  'construction-grammar.mjs:no-copies': pair(three(plain, withKid({ t: 'FRAME', n: 'Card Tile', c: [] })), three(plain, withKid({ t: 'FRAME', n: 'body', c: [] }))),
  'construction-grammar.mjs:nested-from-this-file': pair(three(() => withKid(icon()), withKid(icon({ of: { name: 'iconArrow', library: 'Another library' } }))), three(() => withKid(icon()), withKid(icon()))),
  'construction-grammar.mjs:variables-from-this-file': pair(three(plain, plain({ library: [{ name: 'brand/blue' }] })), three(plain, plain())),
  'construction-grammar.mjs:no-pinned-modes': pair(three(plain, sk(tree([label()], { modes: { Theme: 'Dark' } }))), three(plain, plain())),
  'construction-grammar.mjs:variants-one-structure': (() => {
    const two = (b) => ({ ...sk(tree([label()])), trees: [tree([label()]), tree(b)], variants: [['size=s', 0], ['size=m', 1]] });
    return pair(three(() => two([label()]), two([label(), icon()])), three(() => two([label()]), two([label()])));
  })(),
  'construction-grammar.mjs:states-interactive': (() => {
    const states = (reactions) => ({ ...plain(), variants: [['state=default', 0], ['state=hover', 0]], ...(reactions ? { reactions: { 'state=default': [{ on: 'ON_HOVER', do: ['CHANGE_TO state=hover'] }] } } : {}) });
    return pair(three(() => states(true), states(false)), three(() => states(true), states(true)));
  })(),
  'construction-grammar.mjs:swaps-preferred': pair(three(() => plain({ swaps: { icon: { type: 'INSTANCE_SWAP', preferred: ['iconArrow'] } } }), plain({ swaps: { icon: { type: 'INSTANCE_SWAP', preferred: [] } } })),
    three(() => plain({ swaps: { icon: { type: 'INSTANCE_SWAP', preferred: ['iconArrow'] } } }), plain({ swaps: { icon: { type: 'INSTANCE_SWAP', preferred: ['iconArrow'] } } }))),
  'construction-grammar.mjs:in-a-section': pair(three(plain, plain({ section: undefined })), three(plain, plain())),
  'construction-grammar.mjs:links-to-code': pair(three(plain, plain({ dev: [] })), three(plain, plain())),
  'construction-grammar.mjs:layer-order': pair(three(() => ordered(['background', 'content']), ordered(['content', 'background'])), three(() => ordered(['background', 'content']), ordered(['background', 'content']))),
  'construction-grammar.mjs:family-page': pair(buttons('Misc', [icon(), label()]), buttons('Buttons', [icon(), label()])),
  'construction-grammar.mjs:family-shape': pair(buttons('Buttons', [label()]), buttons('Buttons', [icon(), label()])),

  'construction-grammar.mjs:state-tokens': pair(bindings({ secondaryDisabled: 'color/button/text/default' }), bindings()),
  'construction-grammar.mjs:own-tokens': pair(bindings({ chipBg: 'color/button/bg' }), bindings()),
  'construction-grammar.mjs:text-colour-tokens': pair(bindings({ cardText: 'color/surface/default' }), bindings()),
  'construction-grammar.mjs:no-base-tokens': pair(layered(), layered({ ghostFill: 'button/bg' })),
  'construction-grammar.mjs:family-radius': pair(layered(), layered({ ghostRadius: 'sem/radius/m' })),
  'construction-grammar.mjs:shared-tokens-shared': pair(layered(), layered(mendedLayers)),
  'construction-grammar.mjs:own-tokens-used': pair(layered(), layered({ unused: false })),
};
