// The Figma library's rules (family-rules.mjs familyRules, build-rules.mjs buildRules): each one planted in a small
// library where one component (or one text style) is built unlike the rest, and the same library with it removed or
// made like the others. A rule finds its fault when one of its items does not fit.
import { familyRules } from '../../lib/family-rules.mjs';
import { buildRules } from '../../lib/build-rules.mjs';
import { familyOf } from '../../lib/construction-grammar.mjs';
import { variantAxisRules } from '../../lib/variant-axes.mjs';

const offIds = (rules) => rules.filter((r) => r.items.some((i) => !i.fits)).map((r) => r.id);
const family = (skeleton, props = {}) => offIds(familyRules({ skeleton, props }, { familyOf }));
const without = (o, ...names) => Object.fromEntries(Object.entries(o).filter(([n]) => !names.includes(n)));

// Buttons of a size and a state axis, three alike, one on another scale, one short of a variant.
const V = (options, def = options[0]) => ({ type: 'VARIANT', defaultValue: def, variantOptions: options });
const B = { type: 'BOOLEAN', defaultValue: true };
const grid = (axes, leaveOut = []) => {
  let combos = [[]];
  for (const [k, opts] of Object.entries(axes)) combos = combos.flatMap((c) => opts.map((o) => [...c, `${k}=${o}`]));
  return combos.map((c) => c.join(', ')).filter((vn) => !leaveOut.includes(vn)).map((vn) => [vn, 0]);
};
const labelTree = (w, h, text) => ({ layout: { dir: 'HORIZONTAL', w, h }, c: [{ t: 'TEXT', n: 'Label', ...(text ? { text } : {}) }] });
const button = ({ size = ['s', 'm'], sizeDefault, states = ['default', 'hover', 'press'], order = ['showIcon', 'label'], w = 'HUG', text = { resize: 'WIDTH_AND_HEIGHT' }, leaveOut = [] } = {}) => ({
  props: { properties: { Size: V(size, sizeDefault), State: V(states), ...Object.fromEntries(order.map((k) => [`${k}#1:0`, k === 'label' ? { type: 'TEXT', defaultValue: 'Go' } : B])) } },
  skeleton: { trees: [labelTree(w, 'HUG', text)], variants: grid({ Size: size, State: states }, leaveOut) },
});
const buttons = (odd = {}) => {
  const c = { buttonPrimary: button(), buttonSecondary: button(), buttonTertiary: button(), ...odd };
  return family(Object.fromEntries(Object.entries(c).map(([n, x]) => [n, x.skeleton])), Object.fromEntries(Object.entries(c).map(([n, x]) => [n, x.props])));
};

// Cards of a title and a body, padded on one variable.
const card = ({ main = 'MIN', grow = 'Body', pad = 'space/m' } = {}) => ({
  trees: [{ layout: { dir: 'VERTICAL', main, cross: 'MIN' }, c: [{ t: 'TEXT', n: 'Title', ...(grow === 'Title' ? { grow: 1 } : {}) }, { t: 'FRAME', n: 'Body', ...(grow === 'Body' ? { grow: 1 } : {}) }] }],
  variants: [['Size=m', 0]], binds: { 'Size=m': { '': { paddingTop: pad, paddingRight: pad, paddingBottom: pad, paddingLeft: pad } } },
});
const cards = (odd = {}) => family({ cardA: card(), cardB: card(), cardF: card(), ...odd });

// Chips with a minimum height.
const chip = (limits) => ({ trees: [{ ...(limits ? { limits } : {}), c: [{ t: 'TEXT', n: 'Label' }] }], variants: [['Size=m', 0]] });
const chips = (odd = {}) => family({ chipA: chip({ minHeight: 32 }), chipB: chip({ minHeight: 32 }), chipC: chip({ minHeight: 32 }), ...odd });

// Buttons of an icon and a label at two sizes; Size changes the padding.
const sizedTree = (pad, { iconHidden = false, wired = true, style = 'label/m' } = {}) => ({ layout: { dir: 'HORIZONTAL', pad, gap: 8 },
  c: [{ t: 'INSTANCE', n: 'Icon', ...(iconHidden ? { hidden: true } : {}), ...(wired ? { wired: { visible: 'showIcon' } } : {}) }, { t: 'TEXT', n: 'Label', styles: { text: style } }] });
const sized = ({ m = [8, 16, 8, 16], wired = true, sStyle = 'label/m' } = {}) => ({
  trees: [sizedTree([4, 8, 4, 8], { wired, style: sStyle }), sizedTree(m, { wired }), sizedTree(m, { wired, iconHidden: !wired })],
  variants: [['Size=s, State=default', 0], ['Size=m, State=default', 1], ['Size=m, State=hover', 2]],
});
const sizedButtons = (odd = {}) => family({ buttonA: sized(), buttonB: sized(), buttonC: sized(), ...odd });

// Cards binding a fill token of their own.
const filled = (fill) => ({ trees: [{ c: [{ t: 'TEXT', n: 'Title' }] }], variants: [['Type=primary', 0]], binds: { 'Type=primary': { '': fill ? { fills: fill } : {} } } });
const fills = (odd = {}) => family({ cardA: filled('card/background/primary'), cardB: filled('card/background/secondary'), cardC: filled('cardC/fill'), ...odd });

// Tabs carrying an Accessibility annotation.
const noted = (notes) => ({ trees: [{ c: [] }], variants: [['x', 0]], ...(notes ? { looks: { x: { '': { notes } } } } : {}) });
const tabs = (odd = {}) => family({ tabA: noted(['Accessibility']), tabB: noted(['Accessibility', 'Content']), tabC: noted(['Accessibility']), tabE: noted(['Accessibility']), ...odd });

// What a component is built with: corners, opacity, borders, and the file's text styles.
const R = (v) => Object.fromEntries(['topLeftRadius', 'topRightRadius', 'bottomRightRadius', 'bottomLeftRadius'].map((k) => [k, v]));
const box = (binds, looks = {}, style = 'body/m') => ({ trees: [{ c: [{ t: 'FRAME', n: 'Box', c: [{ t: 'TEXT', n: 'Label', styles: { text: style } }] }] }], variants: [['State=default', 0]], binds: { 'State=default': binds }, looks: { 'State=default': looks } });
const border = (align = 'INSIDE') => ({ border: { w: 1, align } });
const boxA = () => box({ '': R('radius/m'), 0: { strokeWeight: 'border/thin', opacity: 'opacity/muted' } }, { 0: { ...border(), opacity: 0.5 } });
const boxLike = (style) => box({ '': R('radius/m'), 0: { strokeWeight: 'border/thin' } }, { 0: border() }, style);
const library = (d) => ({ a: boxA(), b: boxLike(), c: box({ '': R('radius/s'), 0: { strokeWeight: 'border/thin' } }, { 0: border() }), d });
const oddBox = () => box({ '': { ...R('radius/m'), topLeftRadius: 'radius/l' } }, { 0: { ...border('OUTSIDE'), opacity: 0.4 } });
const TYPE = { 'body/m': {}, 'body/s': {}, 'title/l': {}, 'title/m': {} };
const META = { 'body/m': { description: 'Running text' }, 'body/s': { description: 'Captions' }, 'title/l': { description: 'Page titles' } };
const build = (skeleton, vars = { typography: TYPE, textStyleMeta: META }) => offIds(buildRules({ skeleton, vars }));
// Text styles whose descriptions name the components set in them.
const text = (style) => ({ trees: [{ c: [{ t: 'TEXT', n: 'Label', styles: { text: style } }] }], variants: [['x', 0]] });
const named = (titleSays) => build(
  { chipFilter: text('label/strong'), chipInput: text('label/m'), sideSheetLeft: text('body/m'), sideSheetRight: text('body/m'), statusPill: text('body/m'), panelFooter: text('body/m'), toolbarTop: text('title/l'), toolbarBottom: text('body/m') },
  { typography: { 'label/strong': {}, 'body/m': {}, 'title/l': {} }, textStyleMeta: { 'label/strong': { description: 'For example: Chip Labels' }, 'body/m': { description: 'For example: Side Sheet Texts, Panel Footer Text' }, 'title/l': { description: titleSays } } },
);

// Variant axes: four components, the last one's axis asking two questions, or its axes making many variants.
const axesLib = (last) => offIds(variantAxisRules({ props: {
  buttonPrimary: { properties: { Size: V(['s', 'm', 'l']), State: V(['rest', 'hover', 'disabled']) } },
  chipFilter: { properties: { Size: V(['s', 'm']), State: V(['rest', 'selected']) } },
  tagStatus: { properties: { Tone: V(['info', 'danger']) } },
  panelQuokka: { properties: last },
} }));

export const proofs = {
  'variant-axes.mjs:axis-one-question': {
    planted: () => axesLib({ Type: V(['primary', 'secondary', 'disabled']) }),
    clean: () => axesLib({ Type: V(['primary', 'secondary']), State: V(['rest', 'disabled']) }),
  },
  'variant-axes.mjs:variants-few': {
    planted: () => axesLib({ Size: V(['s', 'm', 'l']), State: V(['rest', 'hover', 'pressed', 'disabled']), Type: V(['primary', 'secondary', 'ghost']) }),
    clean: () => axesLib({ Size: V(['s', 'm', 'l']), State: V(['rest', 'hover', 'disabled']) }),
  },
  'family-rules.mjs:variant-grid': {
    planted: () => buttons({ buttonQuiet: button({ leaveOut: ['Size=m, State=press'] }) }),
    clean: () => buttons({ buttonQuiet: button() }),
  },
  'family-rules.mjs:family-axis-options': {
    planted: () => buttons({ buttonGhost: button({ size: ['s', 'm', 'l'] }) }),
    clean: () => buttons({ buttonGhost: button() }),
  },
  'family-rules.mjs:family-defaults': {
    planted: () => buttons({ buttonQuiet: button({ sizeDefault: 'm' }) }),
    clean: () => buttons({ buttonQuiet: button() }),
  },
  'family-rules.mjs:family-property-order': {
    planted: () => buttons({ buttonGhost: button({ order: ['label', 'showIcon'] }) }),
    clean: () => buttons({ buttonGhost: button() }),
  },
  'family-rules.mjs:family-sizing': {
    planted: () => buttons({ buttonGhost: button({ w: 'FILL' }) }),
    clean: () => buttons({ buttonGhost: button() }),
  },
  'family-rules.mjs:family-states': {
    // Most is four in five: one short of press among four is too few to say.
    planted: () => buttons({ buttonQuiet: button(), buttonGhost: button({ states: ['default', 'hover'] }) }),
    clean: () => buttons({ buttonQuiet: button(), buttonGhost: button() }),
  },
  'family-rules.mjs:family-text-fit': {
    planted: () => buttons({ buttonGhost: button({ text: { truncate: 'ENDING', maxLines: 1 } }) }),
    clean: () => buttons({ buttonGhost: button() }),
  },
  'family-rules.mjs:family-align': {
    planted: () => cards({ cardC: card({ main: 'CENTER' }) }),
    clean: () => cards({ cardC: card() }),
  },
  'family-rules.mjs:family-stretch': {
    planted: () => cards({ cardD: card({ grow: 'Title' }) }),
    clean: () => cards({ cardD: card() }),
  },
  'family-rules.mjs:family-padding': {
    planted: () => cards({ cardE: card({ pad: 'space/l' }) }),
    clean: () => cards({ cardE: card() }),
  },
  'family-rules.mjs:family-limits': {
    planted: () => chips({ chipD: chip({ minHeight: 40 }) }),
    clean: () => chips({ chipD: chip({ minHeight: 32 }) }),
  },
  'family-rules.mjs:family-fill': {
    planted: () => fills({ cardD: filled('surface/default') }),
    clean: () => fills({ cardD: filled('cardD/fill') }),
  },
  'family-rules.mjs:family-annotated': {
    planted: () => tabs({ tabD: noted(null) }),
    clean: () => tabs({ tabD: noted(['Accessibility']) }),
  },
  'family-rules.mjs:family-size-steps': {
    planted: () => sizedButtons({ buttonD: sized({ m: [10, 16, 10, 16] }) }),
    clean: () => sizedButtons({ buttonD: sized() }),
  },
  'family-rules.mjs:family-parts-shown': {
    planted: () => sizedButtons({ buttonE: sized({ wired: false }) }),
    clean: () => sizedButtons({ buttonE: sized() }),
  },
  'family-rules.mjs:family-property-changes': {
    planted: () => sizedButtons({ buttonF: sized({ sStyle: 'label/s' }) }),
    clean: () => sizedButtons({ buttonF: sized() }),
  },
  'build-rules.mjs:corners-one-variable': {
    planted: () => build(library(oddBox())),
    clean: () => build(library(boxLike())),
  },
  'build-rules.mjs:opacity-bound': {
    planted: () => build(library(oddBox())),
    clean: () => build(library(boxLike())),
  },
  'build-rules.mjs:border-bound': {
    planted: () => build(library(oddBox())),
    clean: () => build(library(boxLike())),
  },
  'build-rules.mjs:border-align': {
    planted: () => build(library(oddBox())),
    clean: () => build(library(boxLike())),
  },
  'build-rules.mjs:text-style-described': {
    planted: () => build(library(boxLike())),
    clean: () => build(library(boxLike()), { typography: TYPE, textStyleMeta: { ...META, 'title/m': { description: 'Section titles' } } }),
  },
  'build-rules.mjs:text-style-used': {
    planted: () => build(library(boxLike())),
    clean: () => build({ ...library(boxLike()), e: boxLike('body/s'), f: boxLike('title/l'), g: boxLike('title/m') }),
  },
  'build-rules.mjs:text-style-as-described': {
    planted: () => named('For example: Toolbar Titles, Status Pill Titles'),
    clean: () => named('For example: Toolbar Titles'),
  },
};
