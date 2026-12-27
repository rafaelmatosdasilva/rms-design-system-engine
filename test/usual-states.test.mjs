// A state a component's kind usually has and this one has nowhere: asked, never failed, until the team says yes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { usualStates, usualSays, stateRuleId } from '../lib/usual-states.mjs';
import { codeGrammarOf } from '../lib/code-grammar.mjs';

const of = (name, ...states) => ({ name, has: (s) => states.includes(s) });
const seen = (list) => usualStates(list).map((u) => [u.kind, u.state, u.from, u.items.filter((i) => !i.fits).map((i) => i.component)]);

test('what its kind usually needs is asked of the one that lacks it, and nothing of one that has it', () => {
  assert.deepEqual(seen([of('Button', 'disabled')]), [['button', 'loading', 'usual', ['Button']]]);
  assert.deepEqual(seen([of('Button', 'disabled', 'loading')]), []);
  assert.deepEqual(seen([of('Breadcrumb'), of('Halo')]), [], 'a kind with no usual state is left alone');
});

test('a state most of the same kind have in this system is said to come from the system', () => {
  assert.deepEqual(seen([of('Button', 'disabled', 'loading'), of('IconButton', 'disabled', 'loading'), of('SplitButton', 'disabled')]), [['button', 'loading', 'system', ['SplitButton']]]);
});

test('in the code it is a question, a rule once the team says yes, and gone once it says no', () => {
  const component = { name: 'Button', file: 'src/Button.tsx', text: 'export function Button({ disabled }) { return <button disabled={disabled} className="btn" />; }', api: { props: { disabled: { type: 'boolean' } } } };
  const id = stateRuleId('code', 'button', 'loading');
  const read = (answers = {}) => { const g = codeGrammarOf({ components: [component] }, { answers }); return { rule: g.code.rules.find((r) => r.id === id), asks: g.questions.filter((q) => q.id === id).length }; };
  const open = read();
  assert.deepEqual([open.rule.status, open.rule.says, open.asks], ['decide', 'A button has a loading state', 1]);
  assert.deepEqual(open.rule.toFix.map((x) => x.component), ['Button']);
  assert.equal(read({ [id]: true }).rule.status, 'fix');
  assert.equal(read({ [id]: false }).rule, undefined);
  assert.equal(usualSays({ kind: 'upload', state: 'error' }), 'An upload has an error state');
});

test('in Figma the same question is asked of its properties', async () => {
  const { grammarOf } = await import('../lib/construction-grammar.mjs');
  const bool = { type: 'BOOLEAN' }, id = stateRuleId('figma', 'text input', 'error');
  const read = (properties, answers = {}) => grammarOf({ props: { TextField: { properties } } }, { answers }).figma.rules.find((r) => r.id === id);
  assert.deepEqual([read({ Disabled: bool }).status, read({ Disabled: bool }).says], ['decide', 'A text input has an error state']);
  assert.equal(read({ State: { type: 'VARIANT', variantOptions: ['Default', 'Disabled', 'Error'] } }), undefined);
  assert.equal(read({ Disabled: bool }, { [id]: false }), undefined);
});
