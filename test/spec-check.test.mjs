// spec-check.mjs - a spec the engine wrote, held to the component it was written from and the tokens the system
// declares now. A spec is true on the day it is written and nothing looked at it again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { specDrift, specDriftLines, tokensIn, lineOfText } from '../lib/spec-check.mjs';

const doc = {
  name: 'chipFilter',
  props: { size: { type: 'enum', options: ['s', 'm', 'l'] }, showIcon: { type: 'boolean' }, tone: { type: 'enum', options: ['quiet'] } },
  elements: { root: { styles: { padding: '{space.m}', fill: '{surface.raised}' } }, label: { styles: { color: '{text.gone}' } } },
};
const text = JSON.stringify(doc, null, 2);
const contract = { name: 'chipFilter', props: [{ name: 'size', options: ['s', 'm'] }, { name: 'showIcon' }] };
const tokens = new Set(['space/m', 'surface/raised']);

test('a prop, an option and a token the system no longer has, each at the spec\'s own line', () => {
  const found = specDrift(doc, { contract, tokens, text });
  assert.deepEqual(found.map((f) => [f.kind, f.what]), [
    ['gone-option', 'size=l'], ['gone-prop', 'tone'], ['gone-token', 'text.gone'],
  ]);
  for (const f of found) assert.ok(f.line > 0 && text.split('\n')[f.line - 1], `${f.kind} is on a line of the file`);
  assert.match(found[0].says, /the spec says size takes l, which it does not any more \(it takes s, m\)/);
  assert.match(found[1].says, /chipFilter does not take any more/);
  assert.match(found[2].says, /which the system does not declare any more/);
  // A prop the component gained is the generator's to write, never a fault of the spec: only what the spec says is read.
  const grown = { ...contract, props: [...contract.props, { name: 'elevated' }] };
  const behind = { name: 'chipFilter', props: { showIcon: { type: 'boolean' } }, elements: { root: { styles: { padding: '{space.m}' } } } };
  assert.deepEqual(specDrift(behind, { contract: grown, tokens, text: JSON.stringify(behind, null, 2) }), []);
});

test('the component itself gone is one finding, not one for every prop it had', () => {
  const found = specDrift(doc, { contract: null, text });
  assert.deepEqual(found.map((f) => f.kind), ['gone-component']);
  assert.match(found[0].says, /the spec is for chipFilter, which the system has no component for any more/);
});

test('a token is read in the spellings a system declares it in, and no tokens means none are checked', () => {
  assert.deepEqual(tokensIn(doc).map((t) => t.token), ['space.m', 'surface.raised', 'text.gone']);
  // The format writes a.b.c; a system declares a/b/c or --a-b-c, and either is the same token.
  for (const spelling of ['space/m', '--space-m', 'space.m']) {
    assert.deepEqual(specDrift({ name: 'x', elements: { root: { styles: { padding: '{space.m}' } } } },
      { contract: { name: 'x' }, tokens: new Set([spelling]), text: '{}' }), [], spelling);
  }
  // A system whose tokens were not read leaves every token alone rather than calling them all gone.
  assert.deepEqual(specDrift(doc, { contract, tokens: null, text }).map((f) => f.kind), ['gone-option', 'gone-prop']);
});

test('what the run says, and nothing at all when every spec still matches', () => {
  const lines = specDriftLines(specDrift(doc, { contract, tokens, text }).map((f) => ({ ...f, file: 'specs/chip-filter.json' })));
  assert.match(lines[1], /A SPEC THAT NO LONGER MATCHES ITS COMPONENT {2}3:/);
  assert.match(lines[2], /^ {3}• specs\/chip-filter\.json:\d+ the spec says size takes l/);
  assert.match(lines.at(-1), /Write the specs again/);
  assert.deepEqual(specDriftLines([]), []);
  assert.equal(lineOfText(text, 'nothing-here'), null);
});
