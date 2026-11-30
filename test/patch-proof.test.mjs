// A patch the engine hands back is tried before it is offered (patch-proof.mjs): applied with git to a scratch copy of
// the files it touches, and, where its finding's own check can run on text, checked again on the patched copy. One that
// does not apply, or applies and leaves its finding in place, is not offered, and the run says why.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { filesOf, provePatch, offered } from '../lib/patch-proof.mjs';
import { codePatch, codePatchProof } from '../lib/handback.mjs';
import { tempDir } from './helpers.mjs';

const project = () => {
  const dir = tempDir('patch-proof-');
  mkdirSync(join(dir, 'src'), { recursive: true });
  writeFileSync(join(dir, 'src/tile.css'), '.tile {\n  color: #333333;\n  padding: 8px;\n}\n');
  return dir;
};
const DIFF = '--- a/src/tile.css\n+++ b/src/tile.css\n@@ -1,3 +1,3 @@\n .tile {\n-  color: #333333;\n+  color: var(--acme-text);\n   padding: 8px;\n';

test('a patch that applies is offered, and the project itself is never touched', () => {
  const dir = project();
  assert.deepEqual(filesOf(DIFF), ['src/tile.css']);
  const p = provePatch(dir, DIFF);
  assert.deepEqual([p.tried, p.applies, p.fixed], [true, true, true]);
  assert.match(readFileSync(join(dir, 'src/tile.css'), 'utf8'), /#333333/, 'only a scratch copy was patched');
  assert.deepEqual(offered(dir, DIFF), { offer: true, line: null, proof: p });
});

test('a patch that no longer applies to the code as it is now is not offered, and says why', () => {
  const dir = project();
  writeFileSync(join(dir, 'src/tile.css'), '.tile {\n  color: #444444;\n  padding: 8px;\n}\n');
  const o = offered(dir, DIFF, { what: 'code-changes.diff' });
  assert.equal(o.offer, false);
  assert.match(o.line, /✗ code-changes\.diff is not offered: it does not apply to the code as it is now \(.+\)\. The findings it was for stand as they are\./);
});

test('a patch that applies and leaves its finding in place is not offered either', () => {
  const dir = project();
  const o = offered(dir, DIFF, { what: 'the patch', recheck: (read) => (/#333333/.test(read('src/tile.css')) ? [] : ['src/tile.css:3 still writes 8px']) });
  assert.equal(o.offer, false);
  assert.match(o.line, /it applies, and leaves what it was for in place: src\/tile\.css:3 still writes 8px/);
});

test('a patch reaching outside the project, or an empty one, is never offered', () => {
  const dir = project();
  const out = provePatch(dir, DIFF.replace(/src\/tile\.css/g, '../elsewhere.css'));
  assert.equal(out.applies, false);
  assert.match(out.why, /outside the project/);
  assert.equal(provePatch(dir, '').applies, false);
});

test('the code patch is offered when each line it changes then holds its token, and its differences go back by hand when not', () => {
  const dir = project();
  const diffs = [{ at: 'src/tile.css:2', field: 'color', expectedVar: '--acme-text', rule: '.tile', component: 'tile' }];
  const p = codePatch(dir, diffs);
  assert.equal(p.patched, 1);
  assert.deepEqual(codePatchProof(dir, p), { offer: true, line: null, manual: [] });
  // The file moved on after the patch was made: it no longer applies, and the difference is one to fix by hand.
  writeFileSync(join(dir, 'src/tile.css'), '.tile {\n  color: #444444;\n  padding: 8px;\n}\n');
  const late = codePatchProof(dir, p, 'code-changes.diff');
  assert.equal(late.offer, false);
  assert.deepEqual(late.manual, diffs);
  assert.match(late.line, /code-changes\.diff is not offered/);
});
