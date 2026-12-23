// Write component specs (authored-shape.mjs): the team's own contract file held to its closed shape. Each fault is one
// slip a person makes writing it by hand, planted in a file that is otherwise right.
import { authoredShape } from '../../lib/authored-shape.mjs';

const known = { components: ['acmePanel', 'badge'], figmaProps: { acmePanel: { Size: ['S', 'M'], Media: ['true', 'false'] } }, purposes: ['list'], behaviours: ['keys-toggle'] };
const entry = (more = {}) => ({ whenNotToUse: 'for a single line of text', useInstead: ['badge'], neverTogether: [{ props: { Size: 'S', Media: 'true' }, why: 'no room' }], ...more });
const run = (e) => authoredShape({ components: { acmePanel: e } }, known).map((f) => f.kind);

export const proofs = {
  'authored-shape.mjs:authored-unknown-key': {
    planted: () => run(entry({ useInsted: ['badge'] })),
    clean: () => run(entry()),
  },
  'authored-shape.mjs:authored-shape': {
    planted: () => run(entry({ whenNotToUse: ['for a single line of text'] })),
    clean: () => run(entry()),
  },
  'authored-shape.mjs:authored-unknown-name': {
    planted: () => run(entry({ useInstead: ['badgee'] })),
    clean: () => run(entry()),
  },
};
