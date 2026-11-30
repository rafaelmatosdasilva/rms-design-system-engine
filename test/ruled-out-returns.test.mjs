// An option the team ruled out that is back in the system is a finding that quotes the decision, a decision about a
// component that is gone is said too, and an edit that writes a ruled-out value back is told so as it is made.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phrasesOf, ruledOutDecisions, returnsIn, goneSubjects, editValues, editReturns } from '../lib/ruled-out-returns.mjs';
import { editFindings } from '../lib/edit-check.mjs';
import { steeringTruth } from '../lib/steering-check.mjs';

const decision = (over) => ({ key: over.key ?? 'k', kind: 'answered', reads: 'ruledOut', status: 'holds', component: null, title: null, what: '', ruledOut: [], by: 'QA', at: '2026-11-02', ...over });
const view = (all) => ({ all });
const facts = {
  components: {
    cardTile: { file: 'src/components/CardTile.vue', props: { size: { options: ['small', 'medium', 'large'], from: 'the code' }, badge: { type: 'boolean', from: 'Figma' } }, tokens: ['card-tile/radius'] },
    ratingStars: { props: {} },
  },
};

test('what a decision ruled out is read as the thing itself', () => {
  assert.deepEqual(phrasesOf(decision({ ruledOut: ['Add a Large size'] })), ['large size']);
  assert.deepEqual(phrasesOf(decision({ title: 'Rating stars stays out of the system' })), ['rating stars']);
  assert.deepEqual(phrasesOf(decision({ title: "Don't add a badge prop" })), ['badge prop']);
});

test('only a decision that rules an option out and still holds counts', () => {
  const all = [decision({ key: 'a' }), decision({ key: 'b', status: 'replaced' }), decision({ key: 'c', reads: 'choice' }), decision({ key: 'd', kind: 'kept' }), decision({ key: 'e', kind: 'gap' })];
  assert.deepEqual(ruledOutDecisions(view(all)).map((d) => d.key), ['a']);
});

test('an option, a prop, a component and a token that are back are each a finding quoting the decision', () => {
  const found = returnsIn(view([
    decision({ key: 'size', component: 'cardTile', title: "Don't add a Large size", ruledOut: ['Add a Large size'] }),
    decision({ key: 'badge', component: 'cardTile', title: "Don't add a badge prop", ruledOut: ['a badge prop'] }),
    decision({ key: 'stars', kind: 'request', title: 'Rating stars stays out of the system' }),
    decision({ key: 'radius', component: 'cardTile', title: 'No card-tile/radius token', ruledOut: ['the card-tile/radius token'] }),
  ]), facts);
  const says = found.map((f) => f.says);
  assert.ok(says.some((s) => s.startsWith("cardTile's size takes large again in the code, which \"Don't add a Large size\" (2026-11-02, QA) ruled out")), says.join('\n'));
  assert.ok(says.some((s) => s.startsWith('cardTile has a badge prop again in Figma')));
  assert.ok(says.some((s) => s.startsWith('ratingStars is in the system again')));
  assert.ok(says.some((s) => s.startsWith('The token card-tile/radius is in the system again')));
  assert.ok(says.every((s) => s.endsWith('decide again: a new decision that replaces this one, or take it back out')));
});

test('a common word, a prop named with its value, and a replaced decision find nothing', () => {
  const found = returnsIn(view([
    decision({ component: 'cardTile', ruledOut: ['a size that is none'] }),
    decision({ component: 'cardTile', ruledOut: ['an Extra size'] }),
    decision({ component: 'cardTile', status: 'replaced', ruledOut: ['a Large size'] }),
  ]), { components: { cardTile: { props: { size: { options: ['none', 'small'], from: 'the code' } } } } });
  assert.deepEqual(found, []);
});

test('a decision about a component the system no longer has is said, so it is retired or moved on', () => {
  const gone = goneSubjects(view([decision({ component: 'oldTile', reads: 'choice', title: 'Keeps its border' }), decision({ component: 'cardTile', reads: 'choice' })]), facts);
  assert.equal(gone.length, 1);
  assert.match(gone[0].says, /^oldTile is no longer in the system, and "Keeps its border" \(2026-11-02, QA\) still stands for it/);
  assert.deepEqual(goneSubjects(view([decision({ component: 'oldTile' })]), { components: {} }), [], 'nothing is said before the system is read');
});

test('an edit that writes a ruled-out value back into its component, or declares a ruled-out token, is told so', () => {
  const values = editValues(view([
    decision({ component: 'cardTile', title: "Don't add a Large size", ruledOut: ['Add a Large size'] }),
    decision({ title: 'No legacy accent token', ruledOut: ['a legacy accent token'] }),
  ]), facts);
  assert.deepEqual(values.byFile['src/components/CardTile.vue'].map((v) => v.value), ['large']);
  assert.deepEqual(values.tokens.map((t) => t.token), ['legacy-accent']);
  const found = editReturns(["  size: { type: String, validator: (v) => ['small', 'medium', 'large'].includes(v) },", '  --legacy-accent: #c00;', "  const label = 'large print';"], 'src/components/CardTile.vue', values);
  assert.equal(found.length, 2);
  assert.match(found[0].text, /^cardTile's size gets large again, which "Don't add a Large size" .* Ask the person before writing it$/);
  assert.match(found[1].text, /^--legacy-accent is declared again/);
  assert.deepEqual(editReturns(["['large']"], 'src/components/Other.vue', values), [], 'only in the component\'s own file');
});

test('the edit check says it where the edit added it, and reads the decisions only for a component file or a token', () => {
  let reads = 0;
  const ruledOut = { files: new Set(['src/components/CardTile.vue']), values: () => { reads++; return editValues(view([decision({ component: 'cardTile', title: "Don't add a Large size", ruledOut: ['a Large size'] })]), facts); } };
  const truth = steeringTruth({ catalog: { components: {} }, cssVars: [] });
  const full = "<script>\nexport default { props: { size: { validator: (v) => ['small', 'large'].includes(v) } } }\n</script>";
  const found = editFindings(["export default { props: { size: { validator: (v) => ['small', 'large'].includes(v) } } }"], full, { ruledOut, truth }, { file: 'src/components/CardTile.vue', component: true });
  assert.ok(found.some((f) => f.kind === 'ruled-out' && f.line === 2 && /size gets large again/.test(f.text)), JSON.stringify(found));
  editFindings(['<div class="x"></div>'], '<div class="x"></div>', { ruledOut, truth }, { file: 'src/pages/Home.vue' });
  assert.equal(reads, 1, 'another file never reads the decisions');
});
