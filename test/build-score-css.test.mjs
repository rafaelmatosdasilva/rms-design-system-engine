// How the build scorer reads a project's CSS variables (skill-evals/build-score.mjs): the stylesheets are linked in one
// order on every machine, and a page that applied none says so instead of reporting every token wrong.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findChrome } from '../lib/cdp.mjs';
import { cssVariables, walk } from './skill-evals/build-score.mjs';
import { budget, tempDir } from './helpers.mjs';

const CHROME = findChrome({ playwright: true });
const skip = CHROME ? false : 'no Chrome available';

// A project of nothing but the stylesheets a case needs: the page the scorer serves supplies the rest.
function project(files) {
  const dir = tempDir('build-score-css-');
  for (const [p, text] of Object.entries(files)) {
    mkdirSync(join(dir, p, '..'), { recursive: true });
    writeFileSync(join(dir, p), text);
  }
  return dir;
}

test('the variables a project declares are read, in light and in dark', { skip, timeout: budget(120000) }, async () => {
  const dir = project({ 'src/styles/tokens.css': ':root { --chip-background: #e8eef9; --radii-chip: 16px; }\n[data-theme="dark"] { --chip-background: #243049; }\n' });
  const v = await cssVariables(dir, ['--chip-background', '--radii-chip'], (d) => d['--chip-background'] === '#243049');
  assert.equal(v.light['--chip-background'], '#e8eef9');
  assert.equal(v.light['--radii-chip'], '16px');
  assert.equal(v.dark['--chip-background'], '#243049', 'the dark value, found by the way this project says dark');
});

// The page links the stylesheets in the order this returns, so which of two declarations wins rests on it. Read in the
// file system's own order that was the disk's to decide, and the same project could answer differently on another
// machine or another day. Written here against files made in the reverse of their names, since a file system that
// hands entries back sorted (APFS does) would let an unsorted walk pass by luck.
test('the project\'s files come back by name, whatever order they were made in', () => {
  const dir = project({ 'src/styles/02-theme.css': 'b\n', 'src/styles/01-base.css': 'a\n', 'src/components/zz.css': 'z\n', 'src/components/aa.css': 'a\n' });
  const names = walk(dir).map((p) => p.slice(dir.length + 1).split(/[\\/]/).join('/'));
  assert.deepEqual(names, [...names].sort(), 'sorted, so the cascade is the same everywhere');
  assert.deepEqual(names, ['src/components/aa.css', 'src/components/zz.css', 'src/styles/01-base.css', 'src/styles/02-theme.css']);
});

// And the cascade that order decides: the later name wins, on this machine and any other.
test('two stylesheets declaring the same variable cascade by name', { skip, timeout: budget(120000) }, async () => {
  const dir = project({ 'src/styles/01-base.css': ':root { --chip-background: #111111; }\n', 'src/styles/02-theme.css': ':root { --chip-background: #222222; }\n' });
  const v = await cssVariables(dir, ['--chip-background']);
  assert.equal(v.light['--chip-background'], '#222222');
});

// What `update-chip` reported on a Windows runner: every token check failed, "no other token moved" among them, because
// a page that measured nothing reads exactly like a system whose every value is wrong.
test('a page that applied no CSS says so, and is never read as every token being wrong', { skip, timeout: budget(120000) }, async () => {
  const dir = project({ 'README.md': 'no stylesheet here\n' });
  await assert.rejects(cssVariables(dir, ['--chip-background', '--radii-chip']), /applied no CSS.*answered nothing for any of its 2 variables/);
});
