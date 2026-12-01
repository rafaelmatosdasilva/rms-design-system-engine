// Write component specs (spec-check.mjs): a spec the engine wrote, held to the component it was written from. Each
// fault is planted on a spec that was true when it was written, against a system that has moved since.
import { specDrift } from '../../lib/spec-check.mjs';

const doc = (more = {}) => ({ name: 'chipFilter', props: { size: { type: 'enum', options: ['s', 'm'] } },
  elements: { root: { styles: { padding: '{space.m}' } } }, ...more });
const contract = { name: 'chipFilter', props: [{ name: 'size', options: ['s', 'm'] }] };
const tokens = new Set(['space/m']);
const run = (d, more = {}) => specDrift(d, { contract, tokens, text: JSON.stringify(d, null, 2), ...more }).map((f) => f.kind);

export const proofs = {
  'spec-check.mjs:gone-component': {
    planted: () => run(doc(), { contract: null }),
    clean: () => run(doc()),
  },
  'spec-check.mjs:gone-prop': {
    planted: () => run(doc({ props: { size: { options: ['s', 'm'] }, tone: { type: 'enum', options: ['quiet'] } } })),
    clean: () => run(doc()),
  },
  'spec-check.mjs:gone-option': {
    planted: () => run(doc({ props: { size: { type: 'enum', options: ['s', 'm', 'l'] } } })),
    clean: () => run(doc()),
  },
  'spec-check.mjs:gone-token': {
    planted: () => run(doc({ elements: { root: { styles: { padding: '{space.gone}' } } } })),
    clean: () => run(doc()),
  },
};
