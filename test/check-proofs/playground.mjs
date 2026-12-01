// Try components in a playground (playground-check.mjs): a chip whose build drew its cases, each fault planted in its
// controls or its cases, and the same chip with it taken out.
import { playgroundFindings } from '../../lib/playground-check.mjs';

const SIZE = (extra = {}) => ({ label: 'size', type: 'VARIANT', default: 's', options: [{ label: 's' }, { label: 'l' }], ...extra });
const CASES = [
  { label: 'default', props: { size: 's', selected: false }, markup: '<span class="chip s">Chip</span>' },
  { label: 'size l', props: { size: 'l', selected: false }, markup: '<span class="chip l">Chip</span>' },
  { label: 'selected', props: { size: 's', selected: true }, markup: '<span class="chip s selected">Chip</span>' },
];
const SELECTED = { label: 'selected', type: 'BOOLEAN', default: false };
const chip = (controls, renders = CASES) => [{ name: 'chip', controls, renders }];
const kinds = (components) => playgroundFindings(components).map((f) => f.kind);

export const proofs = {
  'playground-check.mjs:option-not-drawn': {
    planted: () => kinds(chip([SIZE({ options: [{ label: 's' }, { label: 'l' }, { label: 'xl' }] }), SELECTED])),
    clean: () => kinds(chip([SIZE(), SELECTED])),
  },
  'playground-check.mjs:default-not-option': {
    planted: () => kinds(chip([SIZE({ default: 'm' }), SELECTED])),
    clean: () => kinds(chip([SIZE(), SELECTED])),
  },
  'playground-check.mjs:same-drawing': {
    planted: () => kinds(chip([SIZE(), SELECTED], CASES.map((c) => (c.label === 'size l' ? { ...c, markup: '<span class="chip s">Chip</span>' } : c)))),
    clean: () => kinds(chip([SIZE(), SELECTED])),
  },
};
