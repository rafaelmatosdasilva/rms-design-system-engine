// windows-steady.mjs - whether Windows is steady enough on main for its six checks to be required.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { steadyFrom, WINDOW, MOST_FAILED, SIX } from '../lib/windows-steady.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const green = (n) => Array.from({ length: n }, () => ({ conclusion: 'success', jobs: [] }));
const red = (name, times = 1) => Array.from({ length: times }, () => ({ conclusion: 'failure', jobs: [{ name, conclusion: 'failure' }] }));

test('the window allows one failure and no more', () => {
  assert.equal(steadyFrom(green(WINDOW)).steady, true, 'a clean window');
  assert.equal(steadyFrom([...red('windows 1/6'), ...green(WINDOW - 1)]).steady, true, 'one failure is allowed');
  const two = steadyFrom([...red('windows 1/6'), ...red('windows 4/6'), ...green(WINDOW - 2)]);
  assert.equal(two.steady, false, 'two different checks failing is two failures');
  assert.equal(two.failed, 2);
  assert.match(two.why, new RegExp(`at most ${MOST_FAILED} is allowed`));
});

test('a check that fails twice holds the six back, however few runs failed', () => {
  // Two failures is already over the rate, so make the point where the rate alone would not: one run short of the
  // window, with the same check failing in both of a pair that the rate would still refuse. The rule's own half is
  // what is read here: the named check, twice.
  const s = steadyFrom([...red('windows 3/6', 2), ...green(WINDOW - 2)]);
  assert.equal(s.steady, false);
  assert.deepEqual(s.twice, [{ name: 'windows 3/6', times: 2 }]);
  assert.match(s.why, /windows 3\/6 failed 2 times/);
  assert.match(s.why, /it would hold every merge/);
});

test('a cancelled run is not a failure, and a run still going is not an answer', () => {
  const s = steadyFrom([{ conclusion: 'cancelled', jobs: [] }, { conclusion: null, jobs: [] }, ...green(WINDOW - 2)]);
  assert.equal(s.steady, true, 'neither counts against the window');
  assert.equal(s.cancelled, 1);
  assert.equal(s.running, 1);
  assert.equal(s.finished, WINDOW - 1, 'a run still going is left out of what was read');
});

test('nothing finished says so, instead of reading as ready', () => {
  const s = steadyFrom([{ conclusion: null, jobs: [] }]);
  assert.equal(s.steady, false);
  assert.match(s.why, /nothing to read/i);
  assert.equal(steadyFrom([]).steady, false, 'an empty window is never steady');
});

test('only the six count: install and wsl run in the same workflow and are not among them', () => {
  const s = steadyFrom([
    { conclusion: 'failure', jobs: [{ name: 'wsl', conclusion: 'failure' }, { name: 'install', conclusion: 'failure' }] },
    { conclusion: 'failure', jobs: [{ name: 'wsl', conclusion: 'failure' }] },
    ...green(WINDOW - 2),
  ]);
  assert.deepEqual(s.twice, [], 'wsl failing twice is not one of the six failing twice');
  assert.deepEqual(SIX, ['windows 1/6', 'windows 2/6', 'windows 3/6', 'windows 4/6', 'windows 5/6', 'windows 6/6']);
});

test('the six it names are the six the workflow runs, and the documentation says so', () => {
  const wf = readFileSync(join(ENGINE, '.github/workflows/windows.yml'), 'utf8');
  assert.match(wf, /name: windows \$\{\{ matrix\.shard \}\}\/6/, 'the job is named by its shard');
  assert.match(wf, /shard: \[1, 2, 3, 4, 5, 6\]/, 'and there are six of them');
  // A reader looking for which checks gate a merge must find the same answer wherever they look.
  const says = (f) => readFileSync(join(ENGINE, f), 'utf8');
  assert.match(says('CLAUDE.md'), /`windows 1\/6` to `windows 6\/6`\)? are required on `main`/);
  for (const f of ['docs/development.md', 'docs/setup.md']) assert.match(says(f), /required|all six must pass/i, f);
  // No page still counts the required checks as three.
  const stale = [];
  for (const f of ['docs/governance.md', 'docs/security.md', 'docs/development.md', '.github/SECURITY.md'])
    if (/\b(all three|the three checks)\b/i.test(says(f))) stale.push(f);
  assert.deepEqual(stale, [], 'a page still says three checks gate a merge');
});

test('no page or module still says main lets a branch merge behind it', () => {
  const stale = [];
  for (const dir of ['docs', 'lib']) {
    for (const f of readdirSync(join(ENGINE, dir)).filter((x) => /\.(md|mjs)$/.test(x))) {
      const t = readFileSync(join(ENGINE, dir, f), 'utf8');
      if (/strict is off/i.test(t)) stale.push(`${dir}/${f}`);
    }
  }
  assert.deepEqual(stale, [], 'main requires a branch to be up to date since 1 December 2026');
});
