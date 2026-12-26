// Follow your team's activity (ruled-out-returns.mjs, and its reading in edit-check.mjs): an option a standing decision
// ruled out that is back, a decision about a component that is gone, and an edit that writes a ruled-out value back,
// each given a fault planted on purpose and the same input with the fault taken out.
import { ruledOutFindings, editValues, editReturns } from '../../lib/ruled-out-returns.mjs';

const decision = (over) => ({ key: 'k', kind: 'answered', reads: 'ruledOut', status: 'holds', component: 'cardTile', title: "Don't add a Large size", what: '', ruledOut: ['Add a Large size'], by: 'QA', at: '2026-11-02', ...over });
const tile = (options) => ({ components: { cardTile: { file: 'src/CardTile.vue', props: { size: { options, from: 'the code' } } } } });
const kinds = (found) => found.map((f) => f.kind);
const EDIT = ["  size: { validator: (v) => ['small', 'medium', 'large'].includes(v) },"];
const edited = (lines) => editReturns(lines, 'src/CardTile.vue', editValues({ all: [decision()] }, tile(['small', 'medium']))).map(() => 'ruled-out');

export const proofs = {
  'ruled-out-returns.mjs:returned': {
    planted: async () => kinds(ruledOutFindings({ all: [decision()] }, tile(['small', 'medium', 'large']))),
    clean: async () => kinds(ruledOutFindings({ all: [decision()] }, tile(['small', 'medium']))),
  },
  'ruled-out-returns.mjs:gone': {
    planted: async () => kinds(ruledOutFindings({ all: [decision({ component: 'oldTile', reads: 'choice' })] }, tile(['small']))),
    clean: async () => kinds(ruledOutFindings({ all: [decision({ reads: 'choice' })] }, tile(['small']))),
  },
  'edit-check.mjs:ruled-out': {
    planted: async () => edited(EDIT),
    clean: async () => edited(["  size: { validator: (v) => ['small', 'medium'].includes(v) },"]),
  },
};
