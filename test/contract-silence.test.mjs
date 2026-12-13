// The decisions a contract leaves to whoever builds from it: each place two builders would settle alone, read from what
// the contract and its code say, never asked of anyone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { silences, silenceLines, silenceTotals, silenceKind } from '../lib/contract-silence.mjs';

const kinds = (list) => list.map((s) => `${s.kind}:${s.at}`);

test('a prop with options and no default, and one that takes any text, are left open', () => {
  const c = { props: [{ name: 'Size', options: ['S', 'M', 'L'], bindings: { figma: {}, code: { prop: 'size' } } }] };
  const api = { size: { options: ['s', 'm', 'l'] }, gap: { type: 'string' }, label: { type: 'string' }, tone: { options: ['calm', 'loud'], default: 'calm' }, mode: { options: ['a', 'b'], required: true }, className: { type: 'string' } };
  const k = kinds(silences(c, { api }));
  assert.ok(k.includes('no-default:size'), 'no default');
  assert.ok(k.includes('open-value:gap'), 'any text, and not content');
  assert.ok(!k.some((x) => /:label$|:tone$|:mode$|:className$/.test(x) && /^(no-default|open-value)/.test(x)), 'content, a default, a required prop, a styling input are not');
});

test('a state its role is built with, a behaviour not said, a text with no limit', () => {
  const c = { semantics: { role: 'button' }, states: [{ name: 'hover', selector: ':hover' }], slots: [{ name: 'default' }], openQuestions: [{ key: 'question:button:loading', ask: 'Is there a loading state?' }] };
  const k = kinds(silences(c, { api: {} }));
  assert.ok(k.includes('state-unlisted:focus') && k.includes('state-unlisted:disabled'));
  assert.ok(k.includes('behaviour:loading'), 'counted once from the open questions');
  assert.ok(k.includes('no-limit:default'));
  const said = kinds(silences({ ...c, states: [{ name: 'focus' }, { name: 'disabled' }], description: 'Its label wraps to two lines at most.' }, { api: {} }));
  assert.ok(!said.some((x) => x.startsWith('state-unlisted') || x.startsWith('no-limit')), 'listed and said');
});

test('an option nothing written explains, and a rule with no reason', () => {
  const c = { description: 'Use ghost on dark surfaces.', props: [{ name: 'Variant', options: ['Solid', 'Ghost', 'Link'], default: 'Solid', bindings: { figma: {}, code: {} } }], intent: { rules: ['Never put two primary buttons in a row (must)', 'Keep one per form, so the next step is clear.'] } };
  const list = silences(c, { api: null });
  assert.deepEqual(list.filter((s) => s.kind === 'option-unsaid').map((s) => s.said), ['Variant: nothing written says when to pick Solid, Link']);
  assert.deepEqual(list.filter((s) => s.kind === 'rule-unsaid').map((s) => s.said), ['"Never put two primary buttons in a row" gives no reason and points at no decision']);
});

test('the agent is told to decide nothing silently, and the run counts each kind', () => {
  const list = [{ kind: 'no-default', at: 'size', said: 'size takes s, m and says none is the default' }];
  assert.match(silenceLines(list)[0], /^left open \(1, decide nothing silently: say which you chose\): size takes/);
  assert.deepEqual(silenceLines([]), []);
  assert.deepEqual(silenceTotals([['acmeWidget', list], ['acmeBadge', []]]), { components: 1, silences: 1, byKind: { 'no-default': 1 } });
  assert.equal(silenceKind('rule-unsaid'), 'rule without a reason');
});
