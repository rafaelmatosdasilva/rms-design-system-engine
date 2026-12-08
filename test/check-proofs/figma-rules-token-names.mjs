// Check your Figma library rules: the grammar of a system's token names (token-grammar.mjs). Each fault planted in a
// small invented set of tokens, and the same set with it mended.
import { nameRules } from '../../lib/token-grammar.mjs';

// A rule finds its fault when one of its items does not fit.
const found = (tokens) => nameRules({ tokens }).filter((r) => r.items.some((i) => !i.fits)).map((r) => r.id);
const t = (name, value = '#000') => ({ name, collection: 'Theme', kind: typeof value === 'number' ? 'FLOAT' : 'COLOR', values: { Light: typeof value === 'number' ? `${value}px` : value } });
const moded = (name, modes) => ({ name, collection: 'Theme', kind: 'COLOR', values: Object.fromEntries(modes.map((m) => [m, '#000'])) });

// camelCase roles with their states, and sizes on s, m, l: one of each fault can be planted.
const system = ({ kebab = false, pressed = false, words = false, unordered = false, noHover = false } = {}) => [
  t('buttonPrimary/textColor/default'), t('buttonPrimary/textColor/hover'), t('buttonPrimary/textColor/press'),
  t('chipFilter/textColor/default'), t('chipFilter/textColor/hover'), t('chipFilter/textColor/press'),
  t('cardTile/borderColor/default'), t('cardTile/borderColor/hover'), t('cardTile/borderColor/press'),
  t('tagStatus/fillColor/default'), t('tagStatus/fillColor/hover'), t('tagStatus/fillColor/press'),
  t('linkInline/textColor/default'), ...(noHover ? [] : [t('linkInline/textColor/hover')]), t(`linkInline/textColor/${pressed ? 'pressed' : 'press'}`),
  t(kebab ? 'tabItem/text-color/default' : 'tabItem/textColor/default'),
  t('space/gap/s', 4), t('space/gap/m', 8), t('space/gap/l', 16),
  t('space/inset/s', 4), t('space/inset/m', unordered ? 12 : 8), t('space/inset/l', unordered ? 8 : 12),
  t(words ? 'space/stack/medium' : 'space/stack/m', 8), t(words ? 'space/stack/large' : 'space/stack/l', 16),
];

// Roles at rest and on hover, in Light and Dark: one hover with no Dark value.
const modes = (gap) => [
  moded('buttonPrimary/fill/default', ['Light', 'Dark']), moded('buttonPrimary/fill/hover', ['Light', 'Dark']),
  moded('cardTile/fill/default', ['Light', 'Dark']), moded('cardTile/fill/hover', gap ? ['Light'] : ['Light', 'Dark']),
];

// Spacing and radius values on a 4px scale, one between its steps.
const spacing = (xl) => [t('space/gap/s', 4), t('space/gap/m', 8), t('space/gap/l', 16), t('space/gap/xl', xl), t('radius/s', 4), t('radius/m', 8)];

// Surfaces with the text that sits on them, one with none.
const surfaces = (bare) => [
  t('cardTile/fillColor/default'), t('cardTile/textColor/default'), t('menuList/fillColor/default'), t('menuList/textColor/default'),
  t('sheetPanel/fillColor/default'), ...(bare ? [] : [t('sheetPanel/textColor/default')]),
];

const P = 'token-grammar.mjs:';
export const proofs = {
  [`${P}token-name-case`]: { planted: () => found(system({ kebab: true })), clean: () => found(system()) },
  [`${P}token-one-name`]: { planted: () => found(system({ pressed: true })), clean: () => found(system()) },
  [`${P}token-one-scale`]: { planted: () => found(system({ words: true })), clean: () => found(system()) },
  [`${P}token-scale-order`]: { planted: () => found(system({ unordered: true })), clean: () => found(system()) },
  [`${P}token-states`]: { planted: () => found(system({ noHover: true })), clean: () => found(system()) },
  [`${P}token-states-modes`]: { planted: () => found(modes(true)), clean: () => found(modes(false)) },
  [`${P}token-segment-order`]: {
    planted: () => found(['buttonPrimary/fill/hover', 'chipFilter/fill/hover', 'cardTile/fill/hover', 'tagStatus/hover/fill'].map((n) => t(n))),
    clean: () => found(['buttonPrimary/fill/hover', 'chipFilter/fill/hover', 'cardTile/fill/hover', 'tagStatus/fill/hover'].map((n) => t(n))),
  },
  [`${P}token-category-order`]: {
    planted: () => found(['buttonPrimary/fill/color', 'chipFilter/fill/color', 'cardTile/fill/color', 'color/tagStatus/fill'].map((n) => t(n))),
    clean: () => found(['buttonPrimary/fill/color', 'chipFilter/fill/color', 'cardTile/fill/color', 'tagStatus/fill/color'].map((n) => t(n))),
  },
  [`${P}token-property-order`]: {
    planted: () => found(['buttonPrimary/background/hover', 'chipFilter/background/hover', 'cardTile/text/hover', 'tagStatus/hover/background'].map((n) => t(n))),
    clean: () => found(['buttonPrimary/background/hover', 'chipFilter/background/hover', 'cardTile/text/hover', 'tagStatus/background/hover'].map((n) => t(n))),
  },
  [`${P}token-variant-order`]: {
    planted: () => found(['buttonPrimary/text/primary', 'chipFilter/text/negative', 'cardTile/background/brand', 'tagStatus/positive/text'].map((n) => t(n))),
    clean: () => found(['buttonPrimary/text/primary', 'chipFilter/text/negative', 'cardTile/background/brand', 'tagStatus/text/positive'].map((n) => t(n))),
  },
  [`${P}token-on-scale`]: { planted: () => found(spacing(18)), clean: () => found(spacing(20)) },
  [`${P}token-on-colour`]: { planted: () => found(surfaces(true)), clean: () => found(surfaces(false)) },
};
