// decisions-join.mjs - two copies of the team's decisions joined, and which decisions a page was built from.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { joinJSON, joinFiles, keysOf, missingDecisions } from '../lib/decisions-join.mjs';

test('joined: every key of either, lists without repeats, an answer given two ways keeps mine', () => {
  const j = joinJSON({ a: 1, list: ['x', 'y'], deep: { p: true, q: 1 } }, { b: 2, list: ['y', 'z'], deep: { p: false } });
  assert.deepEqual(j.value, { b: 2, list: ['y', 'z', 'x'], deep: { p: false, q: 1 }, a: 1 });
  assert.deepEqual(j.conflicts, ['deep.p']);
  assert.equal(joinFiles(Buffer.from('not json'), Buffer.from('{}')), null, 'a file that is not JSON is not joined');
});

test('the decisions a page was built from: where each is, not how it was answered; notes are not decisions', () => {
  const a = keysOf({ _note: 'x', construction: { r1: true, r2: false }, guards: [{ kind: 'value', value: '#fff' }] });
  assert.equal(a.length, 3);
  assert.deepEqual(keysOf({ construction: { r1: false, r2: true }, guards: [{ kind: 'value', value: '#fff' }] }), a, 'answered again: the same decisions');
  assert.deepEqual(missingDecisions({ 'contract.authored.json': a }, { 'contract.authored.json': a.slice(1) }), { 'contract.authored.json': 1 });
  assert.deepEqual(missingDecisions({ 'contract.authored.json': a.slice(1) }, { 'contract.authored.json': a }), {}, 'more decisions here is fine');
});
