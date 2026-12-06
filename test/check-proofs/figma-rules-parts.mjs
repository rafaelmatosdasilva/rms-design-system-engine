// The Figma library's rules on parts, uses, shapes, need and words (part-rules.mjs, use-rules.mjs, shape-rules.mjs,
// need-rules.mjs, content-rules.mjs), each as the construction grammar calls it: a library where one component is the
// odd one out, and the same library with it built like the others. A rule finds its fault when an item does not fit.
import { partRules } from '../../lib/part-rules.mjs';
import { useRules } from '../../lib/use-rules.mjs';
import { shapeRules } from '../../lib/shape-rules.mjs';
import { needRules } from '../../lib/need-rules.mjs';
import { contentRules } from '../../lib/content-rules.mjs';
import { familyOf } from '../../lib/construction-grammar.mjs';

const faults = (rules) => rules.filter((r) => r.items.some((i) => !i.fits)).map((r) => r.id);

// part-rules: a family of buttons with an icon and a label, and a chip.
const icon = (n = 'Icon', of = 'iconGeneric') => ({ t: 'INSTANCE', n, of: { name: of } });
const label = { t: 'TEXT', n: 'Label' };
const comp = (...c) => ({ trees: [{ layout: { dir: 'HORIZONTAL' }, c }], variants: [['Size=s', 0]] });
const parts = (odd = {}) => faults(partRules({ skeleton: {
  buttonPrimary: comp(icon(), label), buttonSecondary: comp(icon(), label), buttonGhost: comp(icon(), label),
  buttonFlip: comp(icon(), label), buttonUser: comp(icon(), label), chip: comp(icon(), label), ...odd,
} }, { familyOf }));
const iconRow = (size) => comp({ t: 'INSTANCE', n: 'Icon', of: { name: `arrow-${size}` } }, { t: 'TEXT', n: 'Label', styles: { text: 'label/m' } });
const iconRows = (last) => faults(partRules({ skeleton: { rowA: iconRow('m'), rowB: iconRow('m'), rowC: iconRow('m'), rowD: iconRow(last) } }, { familyOf }));

// use-rules: buttons used enabled, a card holding buttons, words in Sentence case.
const V = (options, def = options[0]) => ({ type: 'VARIANT', defaultValue: def, variantOptions: options });
const use = (p, texts = []) => ({ props: p, texts, items: [] });
const uses = ({ sheetPrefers = [], buttonStarts = 'disabled', tabTexts = ['Home Page', 'My Account'] } = {}) => faults(useRules({
  props: {
    button: { properties: { 'State#1:0': V(['disabled', 'default'], buttonStarts), 'Size#1:1': V(['s', 'm'], 's') } },
    card: { properties: { 'Size#2:0': V(['s', 'm']) } }, chip: { properties: {} }, tab: { properties: {} },
  },
  skeleton: {
    card: { trees: [{}], swaps: { 'Content#2:1': { type: 'SLOT', preferred: ['chip'] } } },
    sheet: { trees: [{}], swaps: { 'Body#3:0': { type: 'SLOT', preferred: sheetPrefers } } },
    dialog: { trees: [{}], swaps: { 'Icon#4:0': { type: 'INSTANCE_SWAP', default: 'icon', preferred: ['icon'] } } },
  },
  examples: { components: {
    button: [use({ State: 'default', Size: 's' }, ['Send money'])],
    card: [{ props: { Size: 's' }, texts: ['Your account'], items: [{ component: 'button', ...use({ State: 'default', Size: 's' }, ['Pay now']) }, { component: 'button', ...use({ State: 'default', Size: 'm' }, ['Pay later']) }] }],
    chip: [use({}, ['New items']), use({}, ['Two words'])],
    tab: [use({}, [tabTexts[0]]), use({}, [tabTexts[1]])],
  } },
}));

// shape-rules: cards whose shadow changes on their own effect, chips whose icon and label share one gap.
const layer = (more = {}) => ({ t: 'FRAME', n: 'Box', ...more });
const byEffect = () => ({ trees: [{ c: [layer({ effects: 1, styles: { effect: 'shadow/s' } })] }, { c: [layer({ effects: 1, styles: { effect: 'shadow/l' } })] }], variants: [['State=default', 0], ['State=hover', 1]] });
const byShadowLayer = () => ({ trees: [{ c: [layer({ n: 'Shadow', effects: 1 })] }, { c: [layer({ n: 'Shadow', effects: 1, hidden: true })] }], variants: [['State=default', 0], ['State=hover', 1]] });
const swaps = (type) => ({ 'Icon#1:0': { type } });
const row = (gap) => ({ trees: [{ c: [{ t: 'FRAME', n: 'Row', c: [{ t: 'INSTANCE', n: 'Icon' }, { t: 'TEXT', n: 'Label' }] }] }], variants: [['Size=m', 0]], binds: { 'Size=m': { 0: { itemSpacing: gap } } } });
const shapes = ({ cardD = { ...byEffect(), swaps: swaps('INSTANCE_SWAP') }, chipD = row('space/xs') } = {}) => faults(shapeRules({ skeleton: {
  cardA: { ...byEffect(), swaps: swaps('INSTANCE_SWAP') }, cardB: { ...byEffect(), swaps: swaps('INSTANCE_SWAP') }, cardC: { ...byEffect(), swaps: swaps('INSTANCE_SWAP') }, cardD,
  chipA: row('space/xs'), chipB: row('space/xs'), chipC: row('space/xs'), chipD,
} }));
const byFill = () => ({ trees: [{ c: [] }], variants: [['State=default', 0], ['State=hover', 0]], binds: { 'State=default': { '': { fills: 'button/fill' } }, 'State=hover': { '': { fills: 'button/fill/hover' } } } });
const byStateLayer = () => ({ trees: [{ c: [{ t: 'FRAME', n: 'stateLayer', hidden: true }] }, { c: [{ t: 'FRAME', n: 'stateLayer' }] }], variants: [['State=default', 0], ['State=hover', 1]] });
const states = (d) => faults(shapeRules({ skeleton: { buttonA: byFill(), buttonB: byFill(), buttonC: byFill(), buttonD: d } }));
const sized = (h, size) => ({ trees: [{ limits: { minHeight: h }, c: [{ t: 'INSTANCE', n: 'Icon', of: { name: `arrow-${size}` } }] }], variants: [['Size=s, State=default', 0]] });
const scale = (d) => faults(shapeRules({ skeleton: { inputA: sized(40, 's'), inputB: sized(40, 's'), inputC: sized(40, 's'), inputD: d } }));

// need-rules: a button with sizes, a card holding a chip and placing a large button, and a tag placed nowhere.
const needs = ({ drop = [], usage = null, tagPlaced = false } = {}) => {
  const props = { button: { properties: { 'Size#1:0': V(['small', 'large']) } }, buttonLarge: { properties: {} }, card: { properties: {} }, chip: { properties: {} }, tag: { properties: {} } };
  for (const n of drop) delete props[n];
  return faults(needRules({
    props,
    skeleton: { card: { trees: [{ c: [{ t: 'INSTANCE', n: 'Chip', of: { name: 'chip' } }] }] } },
    examples: { components: { button: [use({})], card: [{ props: {}, texts: [], items: [{ component: 'buttonLarge', props: {} }, ...(tagPlaced ? [{ component: 'tag', props: {} }] : [])] }] } },
    usage,
  }));
};
const product = (name, own = false) => ({ products: [{ name, own }] });

// content-rules: a chip and a tag whose labels run long, a stat, and an icon button whose label hides.
const T = (def) => ({ type: 'TEXT', defaultValue: def });
const text = (prop, more = {}) => ({ t: 'TEXT', n: 'Label', wired: { characters: `${prop}#x` }, ...more });
const words = ({ statStarts = '42%', tagTruncates = false, iconLabel = 'Label' } = {}) => {
  const ex = (p, texts = Object.values(p).filter((v) => typeof v === 'string')) => ({ props: p, texts });
  return faults(contentRules({
    props: {
      chip: { properties: { 'labelContent#1:1': T('Label') } },
      stat: { properties: { 'amountText#1:2': T(statStarts) } },
      tag: { properties: { 'labelContent#1:3': T('Label') } },
      iconButton: { properties: { 'labelContent#1:4': T('Label'), 'showLabel#1:5': { type: 'BOOLEAN', defaultValue: true }, 'icon#1:6': { type: 'INSTANCE_SWAP' } } },
    },
    skeleton: {
      chip: { trees: [{ c: [text('labelContent', { text: { resize: 'WIDTH_AND_HEIGHT', truncate: 'ENDING' } })] }] },
      tag: { trees: [{ c: [text('labelContent', { text: { resize: 'WIDTH_AND_HEIGHT', ...(tagTruncates ? { truncate: 'ENDING' } : {}) } })] }] },
      stat: { trees: [{ c: [text('amountText', { text: { resize: 'WIDTH_AND_HEIGHT' } })] }] },
      iconButton: { trees: [{ c: [{ t: 'INSTANCE', n: 'Icon' }, text('labelContent', { wired: { characters: 'labelContent#1:4', visible: 'showLabel#1:5' } })] }] },
    },
    examples: { components: {
      chip: [ex({ labelContent: 'Savings accounts in the north region' }), ex({ labelContent: 'Loans' }), ex({ labelContent: 'Cards' })],
      tag: [ex({ labelContent: 'New' }), ex({ labelContent: 'Credit accounts of the central office' }), ex({ labelContent: 'Old' })],
      stat: [ex({ amountText: '12%' }), ex({ amountText: '40%' }), ex({ amountText: '3%' })],
      iconButton: [ex({ showLabel: false, labelContent: 'Close' }, []), ex({ showLabel: false, labelContent: iconLabel }, []), ex({ showLabel: true, labelContent: 'Save' })],
    } },
  }));
};

export const proofs = {
  'part-rules.mjs:part-one-name': {
    planted: () => parts({ buttonGhost: comp(icon('Glyph'), label) }),
    clean: () => parts(),
  },
  'part-rules.mjs:part-order': {
    planted: () => parts({ buttonFlip: comp(label, icon()) }),
    clean: () => parts(),
  },
  'part-rules.mjs:family-holds': {
    planted: () => parts({ buttonUser: comp(icon(), label, icon('Avatar', 'avatarSmall')) }),
    clean: () => parts(),
  },
  'part-rules.mjs:icon-with-label': {
    planted: () => iconRows('s'),
    clean: () => iconRows('m'),
  },
  'use-rules.mjs:swap-preferred': {
    planted: () => uses(),
    clean: () => uses({ sheetPrefers: ['chip'] }),
  },
  'use-rules.mjs:default-in-use': {
    planted: () => uses(),
    clean: () => uses({ buttonStarts: 'default' }),
  },
  'use-rules.mjs:words-case': {
    planted: () => uses(),
    clean: () => uses({ tabTexts: ['Home page', 'My account'] }),
  },
  'shape-rules.mjs:shadow-one-way': {
    planted: () => shapes({ cardD: { ...byShadowLayer(), swaps: swaps('INSTANCE_SWAP') } }),
    clean: () => shapes(),
  },
  'shape-rules.mjs:slot-or-swap': {
    planted: () => shapes({ cardD: { ...byEffect(), swaps: swaps('SLOT') } }),
    clean: () => shapes(),
  },
  'shape-rules.mjs:part-gap': {
    planted: () => shapes({ chipD: row('space/m') }),
    clean: () => shapes(),
  },
  'shape-rules.mjs:state-one-way': {
    planted: () => states(byStateLayer()),
    clean: () => states(byFill()),
  },
  'shape-rules.mjs:size-scale-height': {
    planted: () => scale(sized(32, 's')),
    clean: () => scale(sized(40, 's')),
  },
  'shape-rules.mjs:size-scale-icon': {
    planted: () => scale(sized(40, 'm')),
    clean: () => scale(sized(40, 's')),
  },
  'need-rules.mjs:component-used': {
    planted: () => needs(),
    clean: () => needs({ tagPlaced: true }),
  },
  'need-rules.mjs:no-option-twins': {
    planted: () => needs(),
    clean: () => needs({ drop: ['buttonLarge'] }),
  },
  'need-rules.mjs:component-in-products': {
    planted: () => needs({ usage: { button: product('appA'), card: product('appB'), chip: product('appA'), tag: product('docsSite', true) } }),
    clean: () => needs({ usage: { button: product('appA'), card: product('appB'), chip: product('appA'), tag: product('appB') } }),
  },
  'content-rules.mjs:props-given': {
    planted: () => words(),
    clean: () => words({ statStarts: 'Amount' }),
  },
  'content-rules.mjs:text-room': {
    planted: () => words(),
    clean: () => words({ tagTruncates: true }),
  },
  'content-rules.mjs:icon-only-named': {
    planted: () => words(),
    clean: () => words({ iconLabel: 'Search' }),
  },
};
