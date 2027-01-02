// The installed skill keeps itself current: once a day, only a clean install on main, never on CI or when
// turned off, and a failure changes nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, existsSync, readFileSync, renameSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { autoUpdate, updatedLine, leaveOutTests, bringForward, installDir, INSTALL_PATTERNS } from '../lib/self-update.mjs';
import { makeFixture } from './helpers.mjs';

const ENV = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@e', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@e' };
const git = (dir, ...a) => execFileSync('git', a, { cwd: dir, env: { ...process.env, ...ENV }, encoding: 'utf8' }).trim();

// A remote with one commit on main, and an install cloned from it; then a new commit lands on the remote.
function setup() {
  const origin = makeFixture({ 'guide.md': 'v1\n' });
  git(origin, 'init', '-q', '-b', 'main'); git(origin, 'add', '-A'); git(origin, 'commit', '-qm', 'v1');
  const install = join(makeFixture({}), 'skill');
  execFileSync('git', ['clone', '-q', '--depth', '1', `file://${origin}`, install]);
  writeFileSync(join(origin, 'guide.md'), 'v2\n'); git(origin, 'commit', '-qam', 'v2');
  const stamp = join(makeFixture({}), 'stamp');
  return { origin, install, stamp, v2: git(origin, 'rev-parse', 'HEAD') };
}

test('a clean install on main is brought up to date, once a day', () => {
  const { install, stamp, v2 } = setup();
  const r = autoUpdate(install, { env: {}, stamp, now: 1e12 });
  assert.equal(r.updated, true);
  assert.equal(git(install, 'rev-parse', 'HEAD'), v2);
  assert.match(updatedLine(r), /^ℹ️  The engine updated itself \([0-9a-f]{7} → [0-9a-f]{7}\)\. Turn this off with DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE=1\.$/);
  assert.deepEqual(autoUpdate(install, { env: {}, stamp, now: 1e12 + 3600e3 }), { updated: false, why: 'checked today' });
  assert.deepEqual(autoUpdate(install, { env: {}, stamp, now: 1e12 + 25 * 3600e3 }), { updated: false, why: 'already current' });
});

test('never with local changes, on another branch, on CI, or when turned off', () => {
  let { install, stamp } = setup();
  const head = git(install, 'rev-parse', 'HEAD');
  writeFileSync(join(install, 'guide.md'), 'my edit\n');
  assert.deepEqual(autoUpdate(install, { env: {}, stamp, now: 1e12 }), { updated: false, why: 'local changes' });
  assert.equal(git(install, 'rev-parse', 'HEAD'), head);

  ({ install, stamp } = setup());
  git(install, 'checkout', '-q', '-b', 'my-work');
  assert.deepEqual(autoUpdate(install, { env: {}, stamp, now: 1e12 }), { updated: false, why: 'not on main' });

  ({ install, stamp } = setup());
  assert.deepEqual(autoUpdate(install, { env: { CI: 'true' }, stamp, now: 1e12 }), { updated: false, why: 'CI' });
  assert.deepEqual(autoUpdate(install, { env: { DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE: '1' }, stamp, now: 1e12 }), { updated: false, why: 'turned off' });
  assert.equal(existsSync(stamp), false);   // an off switch does not even count as a check
});

test('no remote or not a git checkout: nothing changes, the run goes on', () => {
  const { install, stamp } = setup();
  git(install, 'remote', 'set-url', 'origin', 'file:///nowhere/at/all');
  assert.deepEqual(autoUpdate(install, { env: {}, stamp, now: 1e12 }), { updated: false, why: 'pull failed' });
  const plain = makeFixture({ 'guide.md': 'x\n' });
  assert.equal(autoUpdate(plain, { env: {}, stamp: join(plain, 's'), now: 1e12 }).updated, false);
});

// ── An install holds the engine without its own tests ───────────────────────────
// The engine's repository with its tests, as a host that answers partial clones, and a full clone of it where the
// installers put it: an install made before they left the tests out.
function oldInstall() {
  const origin = makeFixture({ 'guide.md': 'v1\n', 'lib/a.mjs': 'export {}\n', 'lib/gone.mjs': 'export {}\n', 'test/a.test.mjs': '// a\n', 'test/fixtures/big.json': '{"big":1}\n', 'docs/test/kept.md': 'kept\n' });
  git(origin, 'init', '-q', '-b', 'main'); git(origin, 'config', 'uploadpack.allowFilter', 'true'); git(origin, 'config', 'uploadpack.allowAnySHA1InWant', 'true');
  git(origin, 'add', '-A'); git(origin, 'commit', '-qm', 'v1');
  const home = makeFixture({}), install = installDir(home);
  execFileSync('git', ['clone', '-q', '--depth', '1', `file://${origin}`, install]);
  return { origin, home, install, stamp: join(home, 'stamp') };
}
// A commit on the remote that changes the engine and its tests. → the id of the test file only that commit has.
function moveOn(origin, v) {
  writeFileSync(join(origin, 'guide.md'), `${v}\n`); writeFileSync(join(origin, 'test', 'a.test.mjs'), `// ${v}\n`); rmSync(join(origin, 'lib', 'gone.mjs'), { force: true });
  git(origin, 'add', '-A'); git(origin, 'commit', '-qm', v);
  return git(origin, 'rev-parse', 'HEAD:test/a.test.mjs');
}
// Whether the install holds that file's content, asked without letting git download it.
const holds = (install, id) => execFileSync('git', ['-C', install, 'cat-file', '--batch-all-objects', '--batch-check=%(objectname)'], { encoding: 'utf8' }).includes(id);

test('an older install drops the tests at its next update, and no update downloads them again', () => {
  const { origin, home, install, stamp } = oldInstall();
  const second = moveOn(origin, 'v2');
  const r = autoUpdate(install, { env: {}, home, stamp, now: 1e12 });
  assert.equal(r.updated, true); assert.equal(r.testsLeftOut, true, 'said on the run that did it');
  assert.equal(existsSync(join(install, 'test')), false);
  assert.ok(existsSync(join(install, 'lib', 'a.mjs')) && existsSync(join(install, 'docs', 'test', 'kept.md')), 'only the test/ at the top goes');
  assert.equal(readFileSync(join(install, 'guide.md'), 'utf8').trim(), 'v2');
  assert.equal(holds(install, second), false, 'the update that left them out did not download them');
  assert.equal(git(install, 'status', '--porcelain'), '', 'clean, so it goes on updating itself');

  const third = moveOn(origin, 'v3');
  const next = autoUpdate(install, { env: {}, home, stamp, now: 1e12 + 25 * 3600e3 });
  assert.equal(next.updated, true); assert.equal(next.testsLeftOut, undefined, 'once');
  const fourth = moveOn(origin, 'v4');
  git(install, 'pull', '-q', '--ff-only');
  assert.equal(readFileSync(join(install, 'guide.md'), 'utf8').trim(), 'v4');
  assert.equal(existsSync(join(install, 'test')), false);
  for (const id of [third, fourth]) assert.equal(holds(install, id), false, 'neither its own update nor a pull by hand');
});

test('tests a person brings back by hand stay, and go on being updated', () => {
  const { origin, home, install } = oldInstall();
  assert.deepEqual(leaveOutTests(install, { home }), { changed: true });
  git(install, 'sparse-checkout', 'disable');
  assert.deepEqual(leaveOutTests(install, { home }), { changed: false, why: 'already left out' });
  moveOn(origin, 'v2');
  assert.equal(bringForward(install), null);
  assert.equal(readFileSync(join(install, 'test', 'a.test.mjs'), 'utf8').trim(), '// v2');
});

test('a checkout somebody develops in, or one with changes, keeps its tests', () => {
  const kept = (why, make) => {
    const { home, install } = oldInstall();
    const at = make(install, home) ?? {};
    assert.deepEqual(leaveOutTests(at.dir ?? install, { home: at.home ?? home }), { changed: false, why });
    assert.ok(existsSync(join(install, 'test', 'a.test.mjs')), why);
    assert.equal(existsSync(join(install, '.git', 'info', 'sparse-checkout')), false, 'nothing of it was written');
  };
  kept('not the installed engine', () => ({ home: makeFixture({}) }));
  kept('not the installed engine', (install) => {   // the install folder is a link to where the engine is developed
    const home = makeFixture({ '.claude/skills/x': '' });
    symlinkSync(install, installDir(home), 'junction');
    return { home, dir: installDir(home) };
  });
  kept('local changes', (i) => writeFileSync(join(i, 'guide.md'), 'my edit\n'));
  kept('local changes', (i) => writeFileSync(join(i, 'test', 'mine.test.mjs'), '// mine\n'));
  kept('somebody works in it', (i) => { git(i, 'branch', 'my-work'); });
  kept('somebody works in it', (i) => { git(i, 'worktree', 'add', '-q', '--detach', join(makeFixture({}), 'beside')); });
  kept('somebody works in it', (i) => { git(i, 'config', 'core.hooksPath', '.githooks'); });
  kept('somebody works in it', (i) => { git(i, 'commit', '-q', '--allow-empty', '-m', 'mine'); });
  kept('somebody works in it', (i) => { writeFileSync(join(i, 'guide.md'), 'later\n'); git(i, 'stash', '-q'); });
  kept('git could not', (i) => { git(i, 'remote', 'set-url', 'origin', 'file:///nowhere/at/all'); });
  assert.deepEqual(leaveOutTests(makeFixture({ 'x.md': 'x\n' })), { changed: false, why: 'not a git checkout' });
});

// git downloads a partial clone's files as it writes them: a connection lost there would leave files deleted, an
// engine that cannot run and an install with changes, which never updates itself again.
test('a connection lost halfway through an update changes nothing, and the next one goes through', () => {
  const { origin, home, install } = oldInstall();
  leaveOutTests(install, { home });
  moveOn(origin, 'v2');
  git(install, 'fetch', '-q', 'origin');   // the commits arrived, and the files did not
  const away = `${origin}-away`;
  renameSync(origin, away);
  const failed = bringForward(install, { from: [], target: 'origin/main' });
  assert.ok(failed, 'said');
  assert.ok(existsSync(join(install, 'lib', 'gone.mjs')), 'no file was deleted');
  assert.equal(git(install, 'status', '--porcelain', '--untracked-files=no'), '');
  renameSync(away, origin);
  assert.equal(bringForward(install), null);
  assert.equal(existsSync(join(install, 'lib', 'gone.mjs')), false);
  // With every file downloaded first, writing them asks nothing of the remote.
  moveOn(origin, 'v3');
  git(install, 'fetch', '-q', 'origin');
  git(install, 'diff', '--shortstat', '--no-renames', 'HEAD', 'origin/main', '--', ':/', ':(top,exclude)test');
  renameSync(origin, away);
  git(install, 'merge', '-q', '--ff-only', '--no-stat', 'origin/main');
  assert.equal(readFileSync(join(install, 'guide.md'), 'utf8').trim(), 'v3');
});

test('the installers leave out what the update does', () => {
  const read = (f) => readFileSync(join(import.meta.dirname, '..', f), 'utf8');
  assert.ok(read('install.sh').includes(`printf '${INSTALL_PATTERNS.replaceAll('\n', '\\n')}'`));
  assert.ok(read('install.ps1').includes(`"${INSTALL_PATTERNS.replaceAll('\n', '`n')}"`));
  for (const f of ['install.sh', 'install.ps1']) for (const want of ['--filter=blob:none', 'rmsDse.testsLeftOut true', 'merge.stat false', '--bring-forward']) assert.ok(read(f).includes(want), `${f}: ${want}`);
});
