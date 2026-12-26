// Whether the contracts are behind the code or the Figma scan they are written from (contracts-behind.mjs): only a
// change to what they are written from counts, never any commit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, mkdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tempDir } from './helpers.mjs';
import { contractsBehind } from '../lib/contracts-behind.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const git = (d, ...a) => execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...a], { cwd: d, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const BUTTON = 'components/HbButton.vue';
const READ = '2026-01-01T00:00:00.000Z';
// A file's own time, set rather than waited for.
const touch = (d, f, at) => utimesSync(join(d, f), new Date(at), new Date(at));
const WRITTEN = '2026-06-01T10:00:00.000Z', BEFORE = '2026-06-01T09:00:00Z', AFTER = '2026-06-01T11:00:00Z';

function project({ ignore = true } = {}) {
  const d = tempDir('contracts-behind-');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), d, { recursive: true });
  const cfg = JSON.parse(readFileSync(join(d, 'ds-config.json'), 'utf8'));
  git(d, 'init', '-q'); git(d, 'add', '-A'); git(d, 'commit', '-qm', 'one');
  mkdirSync(join(d, 'contracts'));
  writeFileSync(join(d, 'contracts', 'button.contract.json'), '{}');
  if (ignore) writeFileSync(join(d, 'contracts', '.gitignore'), '*\n');
  const stamp = (more = {}) => writeFileSync(join(d, 'contracts', 'built.json'), JSON.stringify({ _built: { code: git(d, 'rev-parse', 'HEAD'), figma: null, figmaRead: READ, engine: null, at: WRITTEN, ...more } }));
  const change = (f, at) => { appendFileSync(join(d, f), '\n'); touch(d, f, at); };
  const commit = () => { git(d, 'add', '-A'); git(d, 'commit', '-qm', 'more'); };
  return { d, cfg, stamp, change, commit, older: (built = { figmaRead: READ }) => contractsBehind(d, cfg, built)?.older };
}

test('a commit that changes nothing the contracts are written from leaves them current', () => {
  const p = project(); p.stamp();
  assert.equal(p.older(), null);
  writeFileSync(join(p.d, 'NOTES.md'), 'a note\n'); p.change('pages/index.html', AFTER); p.commit();
  assert.equal(p.older(), null, 'docs and a page are not what they are written from');
  writeFileSync(join(p.d, 'components', 'HbButton.test.js'), "import { test } from 'node:test';\ntest('x', () => {});\n"); p.commit();
  assert.equal(p.older(), null, 'nor is a component\'s test');
});

test('a component or a token file changed after they were written makes them old, committed or not', () => {
  for (const f of [BUTTON, 'styles/tokens.css']) {
    const p = project(); p.stamp();
    p.change(f, AFTER);
    assert.equal(p.older(), 'code', `${f}, not committed yet`);
    p.commit();
    assert.equal(p.older(), 'code', f);
  }
  const p = project(); p.stamp();
  writeFileSync(join(p.d, 'components', 'HbNew.vue'), '<template><i/></template>\n');
  assert.equal(p.older(), 'code', 'a new component too');
});

test('an edit they were written with, committed afterwards, is no change', () => {
  const p = project(); p.change(BUTTON, BEFORE); p.stamp({ dirty: true });
  assert.equal(p.older(), null);
  p.commit();
  assert.equal(p.older(), null);
});

test('a later Figma scan makes them old', () => {
  const p = project(); p.stamp();
  assert.equal(p.older({ figmaRead: '2026-02-01T00:00:00.000Z' }), 'figma');
});

test('contracts a team commits, with no stamp: compared with the commit that last changed them', () => {
  const p = project({ ignore: false }); p.commit();
  assert.equal(p.older(), null);
  p.change(BUTTON, AFTER); p.commit();
  assert.equal(p.older(), 'code');
});

test('no contracts, or nothing that says when they were written: nothing is said', () => {
  const p = project();
  assert.equal(contractsBehind(p.d, p.cfg, {}), null, 'kept out of git, with no stamp');
  assert.equal(contractsBehind(tempDir('contracts-none-'), {}, {}), null);
});
