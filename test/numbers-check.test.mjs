// numbers-check.mjs - every figure the control center shows, counted again from the facts before it is published.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recount, shownBy, numbersFindings, numbersLines, wholeSystem } from '../lib/numbers-check.mjs';

const facts = {
  '.design-system-engine-out/differences.json': { total: 7, kept: [{ a: 1 }, { b: 2 }] },
  '.design-system-engine-out/a11y.json': { verdict: { blockers: 3 } },
  '.design-system-engine-out/findings.json': { gates: [{ ok: true }, { ok: false }, { ok: false }] },
};
const read = (p) => facts[p] ?? null;

test('the facts counted on their own terms, each figure from the file the engine wrote', () => {
  assert.deepEqual(recount(read), { differences: 7, keptDifferences: 2, a11yBlockers: 3, gatesFailed: 2 });
  // A figure the engine has nothing to read for is left out, never guessed and never counted as agreeing.
  assert.deepEqual(recount(() => null), {});
  assert.deepEqual(recount((p) => (p.endsWith('a11y.json') ? { verdict: { blockers: 0 } } : null)), { a11yBlockers: 0 });
});

test('what the page will show, read from the view the build assembled', () => {
  const view = { differences: { total: 7, kept: 2 }, gates: [{ ok: false }, { ok: false }],
    components: [{ a11y: { checked: { issues: [{ blockers: 2 }] } } }, { a11y: { checked: { issues: [{ blockers: 1 }] } } }] };
  assert.deepEqual(shownBy(view), { differences: 7, keptDifferences: 2, a11yBlockers: 3, gatesFailed: 2 });
  // A component whose accessibility was never read adds nothing, and a view with none says nothing about blockers.
  assert.equal(shownBy({ components: [{ a11y: { checked: { notRead: true, issues: [{ blockers: 9 }] } } }] }).a11yBlockers, undefined);
  assert.deepEqual(shownBy({}), {});
});

test('a figure the page shows that the facts do not bear out, named both ways round', () => {
  const view = { differences: { total: 5, kept: 2 }, gates: [{ ok: false }, { ok: false }],
    components: [{ a11y: { checked: { issues: [{ blockers: 2 }] } } }] };
  const found = numbersFindings(view, recount(read));
  assert.deepEqual(found.map((f) => [f.figure, f.shown, f.counted]), [['differences', 5, 7], ['a11yBlockers', 2, 3]]);
  assert.match(found[0].says, /the page shows 5 for the differences between Figma and the code, and the facts say 7/);
  // Every figure agreeing is no finding at all, and a figure only one side has is nobody's to judge.
  const same = { differences: { total: 7, kept: 2 }, gates: [{ ok: false }, { ok: false }], components: [{ a11y: { checked: { issues: [{ blockers: 3 }] } } }] };
  assert.deepEqual(numbersFindings(same, recount(read)), []);
  assert.deepEqual(numbersFindings({}, recount(read)), []);
});

test('what the run says, and that a page nobody could check never reads as checked', () => {
  const found = numbersFindings({ differences: { total: 5, kept: 2 } }, recount(read));
  const lines = numbersLines(found, { checked: 4 }).join('\n');
  assert.match(lines, /A FIGURE THE PAGE SHOWS IS NOT WHAT THE FACTS SAY {2}1:/);
  assert.match(lines, /Run the audit again before publishing it/);
  assert.deepEqual(numbersLines([], { checked: 4 }), [], 'every figure agreeing says nothing at all');
  // Nothing to read is not a pass: it is said, so a page's figures never stand unchecked in silence.
  assert.match(numbersLines([], { checked: 0 }).join('\n'), /NO FIGURE COULD BE COUNTED AGAIN/);
});

test('a page built for some components only is never held against the whole system\'s facts', () => {
  // Found by this check's own first run: a one-component page was compared with the system's accessibility results
  // and read as 0 against 2. A false alarm here would make the check worse than no check at all.
  const scoped = { scope: { asked: ['button'] }, differences: { total: 1, kept: 0 },
    components: [{ a11y: { checked: { issues: [{ blockers: 0 }] } } }] };
  assert.equal(wholeSystem(scoped), false);
  assert.deepEqual(numbersFindings(scoped, { differences: 7, a11yBlockers: 2 }), []);
  assert.equal(wholeSystem({ components: [] }), true);
});

test('blockers are added up only when every component on the page was checked', () => {
  // One component whose accessibility was never read holds blockers nobody counted, so the sides would differ for a
  // reason that is not a fault: the figure is left out rather than compared.
  const partly = { components: [{ a11y: { checked: { issues: [{ blockers: 2 }] } } }, { a11y: { checked: { notRead: true } } }] };
  assert.equal(shownBy(partly).a11yBlockers, undefined);
  assert.deepEqual(numbersFindings(partly, { a11yBlockers: 9 }), []);
  const all = { components: [{ a11y: { checked: { issues: [{ blockers: 1 }] } } }, { a11y: { checked: { issues: [{ blockers: 1 }] } } }] };
  assert.equal(shownBy(all).a11yBlockers, 2);
  assert.deepEqual(numbersFindings(all, { a11yBlockers: 3 }).map((f) => f.figure), ['a11yBlockers']);
});

test('a page whose issues carry no count of blockers shows no such figure, and nothing is compared for it', () => {
  // The control center groups a component's issues by kind ({ kind, fix, details }), with no blockers on them.
  const view = { components: [{ a11y: { checked: { issues: [{ kind: 'name', details: ['<button>'] }] } } }, { a11y: { checked: { issues: [] } } }] };
  assert.equal(shownBy(view).a11yBlockers, undefined);
  assert.deepEqual(numbersFindings(view, { a11yBlockers: 13 }), []);
});
