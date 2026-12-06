// Check your Figma library rules: an alias that goes nowhere, and one that comes back on itself, in any mode
// (token-layers.mjs aliasRules). A small invented set of tokens with each fault planted, and the same set mended.
import { aliasRules } from '../../lib/token-layers.mjs';

const found = (tokens, broken = null) => aliasRules({ tokens }, broken).filter((r) => r.items.some((i) => !i.fits)).map((r) => r.id);
const t = (name, aliases) => ({ name, collection: 'Theme', ...(aliases ? { aliases } : {}) });
// surface points at blue in Light and at ink in Dark, and ink holds its value: plant a Dark loop or a deleted target.
const set = ({ loop = false, gone = false } = {}) => [
  t('blue'), t('ink', loop ? { Light: 'blue', Dark: 'surface' } : undefined),
  t('surface', { Light: 'blue', Dark: 'ink' }), t('text', { Light: gone ? 'grey' : 'ink', Dark: 'ink' }),
];

export const proofs = {
  'token-layers.mjs:token-alias-gone': {
    planted: () => [...found(set({ gone: true })), ...found(set(), [{ name: 'surface', mode: 'Dark', target: 'VariableID:9:9' }])],
    clean: () => found(set()),
  },
  'token-layers.mjs:token-alias-loop': { planted: () => found(set({ loop: true })), clean: () => found(set()) },
};
