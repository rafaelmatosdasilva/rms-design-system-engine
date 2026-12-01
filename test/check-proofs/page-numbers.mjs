// Publish a living control center (numbers-check.mjs): a figure the page shows, counted again from the files the
// engine wrote. The fault is planted on the view, with the facts left as they are.
import { recount, numbersFindings } from '../../lib/numbers-check.mjs';

const facts = {
  '.design-system-engine-out/differences.json': { total: 7, kept: [{ a: 1 }] },
  '.design-system-engine-out/a11y.json': { verdict: { blockers: 3 } },
};
const counted = recount((p) => facts[p] ?? null);
const view = (total) => ({ differences: { total, kept: 1 }, components: [{ a11y: { checked: { issues: [{ blockers: 3 }] } } }] });
const run = (v) => numbersFindings(v, counted).map(() => 'figure');

export const proofs = {
  'numbers-check.mjs:figure': {
    planted: () => run(view(5)),   // the page would show 5 where the differences file says 7
    clean: () => run(view(7)),
  },
};
