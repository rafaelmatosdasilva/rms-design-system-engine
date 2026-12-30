// What is already on GitHub's main is not refused again in a branch that merges it, and what the branch adds still is:
// at the commit, at the push and over a range, on a repository made for it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CHECK = join(dirname(dirname(fileURLToPath(import.meta.url))), '.githooks', 'private-check.mjs');
const secret = (who) => ['', 'Users', who, 'Documents', 'work'].join('/');   // a path on someone's computer, never written whole here

test("main's own commits are not refused in a branch that merges them, and the branch's own are", () => {
  const dir = mkdtempSync(join(tmpdir(), 'public-main-'));
  try {
    const git = (...a) => execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', '-c', 'core.hooksPath=/dev/null', ...a], { cwd: dir, encoding: 'utf8' }).trim();
    const put = (file, text) => { writeFileSync(join(dir, file), text); git('add', '-A'); };
    const check = (args, input = '') => { const r = spawnSync(process.execPath, [CHECK, ...args], { cwd: dir, input, encoding: 'utf8', env: { ...process.env, CI: 'true', RMS_CHECK_ROOT: dir, RMS_PRIVATE_TERMS_DIR: join(dir, '.terms') } }); return { ok: r.status === 0, said: r.stdout + r.stderr }; };
    git('init', '-q', '-b', 'main'); put('a.txt', 'one\n'); git('commit', '-qm', 'one');
    git('checkout', '-qb', 'work'); put('b.txt', 'two\n'); git('commit', '-qm', 'two'); const pushed = git('rev-parse', 'HEAD');
    git('checkout', '-q', 'main'); put('m.txt', `kept in ${secret('morgan')}\n`); git('commit', '-qm', 'three');
    git('checkout', '-q', 'work'); git('merge', '-q', '--no-commit', '--no-ff', 'main');
    const push = () => check(['--push'], `refs/heads/work ${git('rev-parse', 'HEAD')} refs/heads/work ${pushed}\n`);

    assert.equal(check(['--staged']).ok, false, 'a main GitHub is not known to have is read whole');
    git('update-ref', 'refs/remotes/origin/main', 'main');
    assert.equal(check(['--staged']).ok, true, check(['--staged']).said);
    put('c.txt', `kept in ${secret('robin')}\n`);
    const mine = check(['--staged']); assert.equal(mine.ok, false); assert.match(mine.said, /c\.txt/); assert.doesNotMatch(mine.said, /m\.txt/);
    git('rm', '-qf', 'c.txt'); git('commit', '-qm', 'merge main');
    assert.equal(push().ok, true, push().said);
    assert.equal(check(['--range', `${pushed}..work`]).ok, true);

    put('d.txt', `kept in ${secret('robin')}\n`);
    assert.equal(check(['--staged']).ok, false, 'an ordinary commit is read as before');
    git('commit', '-qm', 'four');
    const sent = push(); assert.equal(sent.ok, false); assert.match(sent.said, /d\.txt/); assert.doesNotMatch(sent.said, /m\.txt/);
    assert.equal(check(['--range', `${pushed}..work`]).ok, false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
