// checked-files.mjs - a browser check's pass, tied to the files it read. "The checks ran" is a claim; a record tied
// to the files is proof.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keepPass, passFor, unproven, unprovenText, contentHash, PASSED, MOVED, NEVER } from '../lib/checked-files.mjs';
import { gitCheck, gitCheckText } from '../lib/git-check.mjs';

let files = { 'src/Chip.vue': 'v1', 'src/theme.css': 't1', 'README.md': 'r1' };
const read = (p) => files[p] ?? null;
const rec = () => keepPass({}, 'accessibility', ['src/Chip.vue', 'src/theme.css'], read);

test('a pass is kept with every file it read, by content', () => {
  files = { 'src/Chip.vue': 'v1', 'src/theme.css': 't1', 'README.md': 'r1' };
  const r = rec();
  assert.deepEqual(Object.keys(r.accessibility.files), ['src/Chip.vue', 'src/theme.css'], 'named, and in one order');
  assert.equal(r.accessibility.files['src/Chip.vue'], contentHash('v1'));
  assert.ok(r.accessibility.at, 'and when it passed');
  // A file that could not be read is not pretended to have been seen.
  assert.deepEqual(Object.keys(keepPass({}, 'rendered', ['gone.vue'], read).rendered.files), []);
});

test('the pass holds for that content, and for no other', () => {
  files = { 'src/Chip.vue': 'v1', 'src/theme.css': 't1', 'README.md': 'r1' };
  const r = rec();
  assert.equal(passFor(r, 'accessibility', ['src/Chip.vue', 'src/theme.css'], read), PASSED);
  files['src/Chip.vue'] = 'v2';
  assert.equal(passFor(r, 'accessibility', ['src/Chip.vue'], read), MOVED, 'the file moved since it passed');
  assert.equal(passFor(r, 'accessibility', ['README.md'], read), NEVER, 'a file it never read is not its to prove');
  assert.equal(passFor(r, 'rendered', ['src/Chip.vue'], read), NEVER, 'a check that never ran holds nothing');
});

test('a push is held only for a file a check is about, changed since that check passed', () => {
  files = { 'src/Chip.vue': 'v1', 'src/theme.css': 't1', 'README.md': 'r1' };
  const r = rec();
  files['src/Chip.vue'] = 'v2';
  assert.deepEqual(unproven(r, ['src/Chip.vue', 'src/theme.css', 'README.md'], read),
    [{ rel: 'src/Chip.vue', check: 'accessibility', state: MOVED }], 'the unchanged one and the unread one go free');
  // Put back as it was, and the pass covers it again: it is the content that is held, never the file's name or date.
  files['src/Chip.vue'] = 'v1';
  assert.deepEqual(unproven(r, ['src/Chip.vue', 'README.md'], read), []);
  // A project where no check has ever passed holds nothing at all.
  assert.deepEqual(unproven({}, ['src/Chip.vue'], read), []);
});

test('what the hook says, and that it says nothing when there is nothing to say', () => {
  files = { 'src/Chip.vue': 'v2', 'src/theme.css': 't1' };
  const text = unprovenText(unproven(rec(), ['src/Chip.vue'], (p) => ({ 'src/Chip.vue': 'v3' })[p] ?? files[p] ?? null));
  assert.match(text, /push refused: 1 file changed since the check that passed on it/);
  assert.match(text, /accessibility: src\/Chip\.vue/);
  assert.match(text, /no hook can run it for you/);
  assert.equal(unprovenText([]), '');
});

test('the push hook refuses it, and a commit never does', () => {
  // The hook reads the record a run left behind: nothing here opens a browser.
  const r = { stage: 'push', edits: [], audit: [], unproven: [{ rel: 'src/Chip.vue', check: 'accessibility', state: MOVED }] };
  assert.match(gitCheckText(r), /push refused/);
  assert.equal(gitCheckText({ stage: 'commit', edits: [], audit: [], unproven: [] }), '');
  assert.equal(typeof gitCheck, 'function');
});
