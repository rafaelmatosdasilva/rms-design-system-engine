// A patch the engine hands back is tried before it is offered (patch-proof.mjs): applied with git to a scratch copy of
// the files it touches, and, where its finding's own check can run on text, checked again on the patched copy. One that
// does not apply, or applies and leaves its finding in place, is not offered, and the run says why.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { filesOf, provePatch, offered } from '../lib/patch-proof.mjs';
import { codePatch, codePatchProof, writeHandback, handbackScope } from '../lib/handback.mjs';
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

test('a patch that applies and fixes its own finding, but breaks another check on the styles it touches, is not offered', () => {
  const dir = project();
  writeFileSync(join(dir, 'src/theme.css'), ':root {\n  --acme-text: #222222;\n  --acme-edge: var(--acme-text);\n}\n');
  // The patch makes a loop of CSS variables the theme did not have.
  const loop = '--- a/src/theme.css\n+++ b/src/theme.css\n@@ -1,4 +1,4 @@\n :root {\n-  --acme-text: #222222;\n+  --acme-text: var(--acme-edge);\n   --acme-edge: var(--acme-text);\n }\n';
  const l = offered(dir, loop, { what: 'the patch' });
  assert.equal(l.offer, false);
  assert.match(l.line, /breaks another check: a loop of CSS variables, --acme-(text|edge) → --acme-(edge|text) → --acme-(text|edge)/);
  // The patch writes a colour by hand the census finds, given the project's settings.
  const byHand = '--- a/src/tile.css\n+++ b/src/tile.css\n@@ -1,4 +1,4 @@\n .tile {\n   color: #333333;\n-  padding: 8px;\n+  padding: 8px; background: #222222;\n }\n';
  const cfg = { paths: { themeCSS: 'src/theme.css' } };
  const h = offered(dir, byHand, { what: 'the patch', cfg });
  assert.equal(h.offer, false);
  assert.match(h.line, /src\/tile\.css: background: #222222 is written by hand; use var\(--acme-text\)/);
  // The same patch without the settings is offered: the census needs the project's theme to read.
  assert.equal(offered(dir, byHand, { what: 'the patch' }).offer, true);
  // And a clean patch still is, with the settings.
  assert.equal(offered(dir, DIFF, { cfg }).offer, true);
});

test('a run scoped to some components hands back only theirs', () => {
  assert.equal(handbackScope({}), null, 'not scoped: every component');
  assert.deepEqual([...handbackScope({ DESIGN_SYSTEM_ENGINE_HANDBACK_SCOPE: 'iconButton,Chip' })], ['iconbutton', 'chip']);
  const items = [{ d: { component: 'chip', field: 'height', figma: '32px', code: '36px' }, moved: 'code-moved' }];
  const dir = tempDir('handback-scope-');
  const other = writeHandback(dir, 'out', { codeDiffs: [], figmaItems: items, linkFor: () => null, scope: new Set(['button']) });
  assert.equal(other.figma, null, 'the chip was not asked about in a run of the button');
  assert.equal(existsSync(join(dir, 'out', 'handback', 'figma-changes.md')), false);
  const own = writeHandback(dir, 'out', { codeDiffs: [], figmaItems: items, linkFor: () => null, scope: new Set(['chip']) });
  assert.match(readFileSync(join(dir, own.figma), 'utf8'), /## chip/);
});
