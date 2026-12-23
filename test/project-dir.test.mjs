// Where the project is: the folder the engine runs in, or one it is told (a folder or a git link), remembered there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hasCode, projectFor, POINTER, codeCheckedLine } from '../lib/project-dir.mjs';
import { budget, tempDir, NO_NETWORK_GIT } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('a folder holds code when it has a manifest or a stylesheet, page or script of its own', () => {
  const d = tempDir('pd-');
  assert.equal(hasCode(d), false);
  mkdirSync(join(d, 'node_modules', 'x'), { recursive: true }); writeFileSync(join(d, 'node_modules', 'x', 'a.css'), '');
  writeFileSync(join(d, 'notes.md'), '# notes');
  assert.equal(hasCode(d), false, 'a dependency or a note is not the project\'s code');
  mkdirSync(join(d, 'src', 'styles'), { recursive: true }); writeFileSync(join(d, 'src', 'styles', 'theme.css'), ':root{}');
  assert.equal(hasCode(d), true);
});

test('a git link is cloned beside where the engine runs, once; owner/repo is GitHub; a folder is itself', () => {
  const from = tempDir('pd-from-');
  const calls = [];
  const git = (args) => { calls.push(args); mkdirSync(join(args[2], '.git'), { recursive: true }); return { status: 0 }; };
  assert.deepEqual(projectFor('acme/ui-kit', from, { git }), { dir: join(from, 'ui-kit'), url: 'https://github.com/acme/ui-kit.git', cloned: true });
  assert.deepEqual(calls, [['clone', 'https://github.com/acme/ui-kit.git', join(from, 'ui-kit')]]);
  assert.deepEqual(projectFor('https://github.com/acme/ui-kit.git', from, { git }), { dir: join(from, 'ui-kit'), url: 'https://github.com/acme/ui-kit.git' }, 'already cloned: used as it is');
  assert.equal(calls.length, 1);
  assert.deepEqual(projectFor('../elsewhere', from), { dir: join(dirname(from), 'elsewhere') });
  assert.equal(projectFor('git@x.example:a/b.git', from, { git: () => ({ status: 128 }) }).error, 'could not clone git@x.example:a/b.git');
});

test('told where the project is, the engine works there and remembers it for the next run from the same folder', { timeout: budget(120000) }, () => {
  const from = tempDir('pd-run-');
  const project = tempDir('pd-proj-');
  execFileSync('git', ['init', '-q'], { cwd: project });
  mkdirSync(join(project, 'src'), { recursive: true }); writeFileSync(join(project, 'src', 'theme.css'), ':root { --a: #fff; }');
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--init', '--figma-url=https://www.figma.com/design/AbCdEf123456XyZ/X', '--no-hooks', `--project=${project}`], { cwd: from, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(existsSync(join(project, 'ds-config.json')), 'set up in the project');
  assert.ok(!existsSync(join(from, 'ds-config.json')), 'not where it ran from');
  assert.equal(readFileSync(join(from, POINTER), 'utf8').trim(), project);
  const again = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--version'], { cwd: from, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', ...NO_NETWORK_GIT } });
  assert.match(again.stderr, new RegExp(`Project: ${project.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
});

test('a profile that cannot be read is said, and the run carries on with the setup already there', { timeout: budget(60000) }, () => {
  const project = tempDir('pd-prof-');
  mkdirSync(join(project, 'src'), { recursive: true }); writeFileSync(join(project, 'src', 'theme.css'), ':root { --a: #fff; }');
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--version', `--profile=${join(project, 'not-here.json')}`], { cwd: project, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', ...NO_NETWORK_GIT } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stderr, /Profile not read: no file at/);
  assert.doesNotMatch(r.stdout + r.stderr, /TypeError/, 'a profile with nothing in it is never read for where the project is');
});

test('asked for its version with no answer from the remote, it says the one installed and ends well, and fails only when it has none to say', { timeout: budget(60000) }, () => {
  const run = (flag, env) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), flag], { cwd: tempDir('pd-ver-'), encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE: '1', ...env } });
  const here = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ENGINE, encoding: 'utf8' }).slice(0, 7);
  for (const flag of ['--version', '--check-update']) {
    const r = run(flag, NO_NETWORK_GIT);
    assert.match(r.stdout, new RegExp(`Could not reach the remote to check for updates \\(offline\\?\\)\\. You are on ${here}\\.`), flag);
    assert.equal(r.status, 0, r.stdout + r.stderr);
  }
  const none = run('--version', { GIT_DIR: join(tempDir('pd-nogit-'), 'none') });
  assert.match(none.stdout, /Version check unavailable/);
  assert.equal(none.status, 1);
});

// The summary closes on the commit it checked, under the host it was read from: a GitHub project once said GitLab.
test('the closing line names the host the code was read from', () => {
  const at = { path: 'acme/ui-kit', ref: 'main', sha: 'a62fbcfb1234567890', committedAt: '2026-11-17T12:00:00Z' };
  assert.equal(codeCheckedLine({ ...at, host: 'GitHub' }), '\nCode checked: GitHub acme/ui-kit @ main a62fbcfb (2026-11-17)\n');
  assert.equal(codeCheckedLine({ ...at, host: 'GitLab' }), '\nCode checked: GitLab acme/ui-kit @ main a62fbcfb (2026-11-17)\n');
  assert.match(codeCheckedLine({ ...at, host: 'GitHub', stale: true }), /GitHub was not reached/);
  assert.equal(codeCheckedLine(null), '', 'a project in a folder has no such line');
});
