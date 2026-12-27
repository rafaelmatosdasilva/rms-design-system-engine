// One idea under one word in the props and another in the tokens behind them, paired by use alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { propTokenWords } from '../lib/prop-token-words.mjs';
import { codeGrammarOf } from '../lib/code-grammar.mjs';

const TOKENS = ['--acme-ink', '--acme-line', '--acme-ink-sunken', '--acme-line-sunken', '--acme-space'];
const part = (name, prop = 'inset', type = 'boolean') => ({
  name, props: { [prop]: { type } },
  styles: [`.${name}{color:var(--acme-ink);padding:var(--acme-space)} .${name}--${prop}{color:var(--acme-ink-sunken);border-color:var(--acme-line-sunken);padding:var(--acme-space)}`],
});

test('a prop and the word of the tokens only it turns on are paired once several components show it', () => {
  const r = propTokenWords(['tile', 'note', 'chip'].map((n) => part(n)), TOKENS);
  assert.deepEqual(r.pairs, [{ prop: 'inset', word: 'sunken', components: ['tile', 'note', 'chip'], tokens: 2 }]);
  assert.ok(r.items.every((i) => !i.fits && /inset, where the tokens say sunken/.test(i.value)));
  assert.equal(propTokenWords(['tile', 'note'].map((n) => part(n)), TOKENS), null, 'two could be chance');
  assert.equal(propTokenWords(['tile', 'note', 'chip'].map((n) => part(n, 'inset', undefined)), TOKENS).pairs.length, 1, 'a type that was not read');
});

test('one word on both sides, or a word the other rules read as much, is no pair', () => {
  assert.equal(propTokenWords(['tile', 'note', 'chip'].map((n) => part(n, 'sunken')), TOKENS), null);
  const plain = (n) => ({ ...part(n), styles: [`.${n}{color:var(--acme-ink-sunken)} .${n}--inset{border-color:var(--acme-line-sunken)}`] });
  assert.equal(propTokenWords(['tile', 'note', 'chip'].map(plain), TOKENS), null);
});

test('an old name kept beside the new one is an alias, never a finding', () => {
  const both = { ...part('card'), props: { inset: { type: 'boolean' }, sunken: { type: 'boolean' } } };
  const r = propTokenWords([...['tile', 'note', 'chip'].map((n) => part(n)), both], TOKENS);
  assert.deepEqual(r.aliases, [{ prop: 'inset', word: 'sunken', components: ['card'] }]);
  assert.equal(r.items.find((i) => i.component === 'card').fits, true);
});

test('in the code it is asked, and a rule to follow only once the team says yes', () => {
  const components = ['tile', 'note', 'chip'].map((n) => { const p = part(n); return { name: n, file: `src/${n}.js`, text: '', api: { props: p.props }, styles: [{ file: `src/${n}.css`, text: p.styles[0] }] }; });
  const read = (answers = {}) => codeGrammarOf({ components, themeVars: TOKENS }, { answers }).code.rules.find((r) => r.id === 'code-prop-token-word');
  assert.equal(read().status, 'decide');
  assert.match(read().detail, /3 components say inset, and 2 tokens say sunken\./);
  assert.equal(read({ 'code-prop-token-word': true }).status, 'fix');
});
