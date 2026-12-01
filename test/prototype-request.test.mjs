// keptRequest - the request the prompt hook kept for a prototype, read only when it has the shape the hook writes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tempDir } from './helpers.mjs';
import { keptRequest } from '../lib/prototype.mjs';
import { OUT_DIR } from '../lib/names.mjs';

const NOW = Date.parse('2026-11-30T12:00:00Z');
const ago = (min) => new Date(NOW - min * 60000).toISOString();

function project(content) {
  const root = tempDir('kept-request-');
  if (content !== undefined) {
    mkdirSync(join(root, OUT_DIR, 'prototypes'), { recursive: true });
    writeFileSync(join(root, OUT_DIR, 'prototypes', 'request.json'), typeof content === 'string' ? content : JSON.stringify(content));
  }
  return root;
}
const read = (content) => { const root = project(content); try { return keptRequest(root, NOW); } finally { rmSync(root, { recursive: true, force: true }); } };

test('what the hook writes, from the last hour, is the request', () => {
  assert.deepEqual(read({ at: ago(10), text: 'A sign-up page', by: 'QA' }), { text: 'A sign-up page', by: 'QA', at: ago(10) });
  assert.deepEqual(read({ at: ago(10), text: 'A sign-up page' }), { text: 'A sign-up page', by: null, at: ago(10) });
});

test('no file, a file that is not JSON, or one an hour old is no request', () => {
  assert.equal(read(undefined), null);
  assert.equal(read('{ not json'), null);
  assert.equal(read({ at: ago(60), text: 'Old' }), null);
});

test('a file of another shape is no request, never handed on as one', () => {
  for (const bad of [null, [], 'text', 42,
    { at: ago(1), text: { toString: 'x' } }, { at: ago(1), text: ['a'] }, { at: ago(1), text: '  ' }, { at: ago(1) },
    { at: 'yesterday', text: 'A page' }, { at: 12345, text: 'A page' }, { at: ago(-30), text: 'From the future' },
    { __proto__: { polluted: true }, at: ago(1), text: 5 }]) {
    assert.equal(read(bad), null, JSON.stringify(bad));
  }
  assert.equal(read({ at: ago(1), text: 'A page', by: { name: 'x' } }).by, null, 'a name that is not a string is left out');
  assert.equal({}.polluted, undefined);
});
