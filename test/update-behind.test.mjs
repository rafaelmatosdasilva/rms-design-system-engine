// update-behind.mjs - the pull request at the front of the queue, brought up to date so it can merge. A pull request
// here merges only once it is up to date with main, so when main moves every open one goes behind and auto-merge
// waits: it does not fail and raises nothing, which is how five sat for hours in one afternoon.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nextBehind, movable, queueLines, run, NO_OWN_TOKEN } from '../lib/update-behind.mjs';
import { stalled, BEHIND_HOURS } from '../lib/merge-stalled.mjs';

const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const pr = (n, o = {}) => ({ number: n, title: `t${n}`, createdAt: `2026-12-01T0${n}:00:00Z`, autoMergeRequest: {}, mergeStateStatus: 'BEHIND', statusCheckRollup: [], ...o });

test('the oldest behind goes first, so the queue keeps the order they were opened in', () => {
  assert.equal(nextBehind([pr(3), pr(1), pr(2)]).number, 1);
  assert.equal(nextBehind([]), null);
  assert.equal(nextBehind([pr(1, { mergeStateStatus: 'CLEAN' })]), null, 'one that can already merge is not the queue\'s');
});

test('what the queue never touches', () => {
  assert.equal(movable(pr(1, { isDraft: true })), false, 'a draft waits on its author');
  assert.equal(movable(pr(1, { autoMergeRequest: null })), false, 'auto-merge off waits on a person');
  assert.equal(movable(pr(1, { statusCheckRollup: [{ conclusion: 'FAILURE', name: 'test' }] })), false,
    'rebasing a failing one only runs the same failure again on newer code');
  assert.equal(movable(pr(1, { mergeStateStatus: 'DIRTY' })), false, 'a conflict is a person\'s to resolve');
  assert.equal(movable(pr(1)), true);
});

test('one at a time, and the whole queue is said so a log reads as the state of things', () => {
  const prs = [pr(3), pr(1), pr(2, { isDraft: true })];
  const lines = queueLines(prs, nextBehind(prs));
  assert.match(lines.find((l) => l.startsWith('#1')), /→ brought up to date/);
  assert.match(lines.find((l) => l.startsWith('#3')), /behind main/);
  assert.match(lines.find((l) => l.startsWith('#2')), /a draft/);
  // Updating them all would start a run of the suite for each, and only one can merge: the rest go behind again.
  const asked = [];
  run('update', { prs, update: (n) => asked.push(n) });
  assert.deepEqual(asked, [1]);
  // Nothing behind, nothing asked of GitHub.
  run('update', { prs: [pr(9, { mergeStateStatus: 'CLEAN' })], update: () => assert.fail('must not update') });
  // And a report says what it would do without doing it.
  run('report', { prs, update: () => assert.fail('report must change nothing') });
});

test('being behind for an hour is the queue working; being behind for half a day is it not', () => {
  const now = new Date('2026-12-02T00:00:00Z');
  const behind = (updatedAt) => ({ number: 1, title: 't', autoMergeRequest: {}, mergeable: 'MERGEABLE', mergeStateStatus: 'BEHIND', statusCheckRollup: [], updatedAt });
  assert.deepEqual(stalled([behind('2026-12-01T22:00:00Z')], now), [], 'two hours behind is the queue doing its work');
  const [found] = stalled([behind('2026-12-01T00:00:00Z')], now);
  assert.match(found.why, /behind main for 24 hours, so the queue that brings a branch up to date \(update-behind\.yml\) is not moving it/);
  assert.ok(BEHIND_HOURS > 6, 'longer than the other causes: the queue is given time to work first');
});

test('the workflow runs on the thing that puts a branch behind, and asks GitHub for the right rights', () => {
  const yml = readFileSync(join(ENGINE, '.github', 'workflows', 'update-behind.yml'), 'utf8');
  assert.match(yml, /on:\n {2}push:\n {4}branches: \[main\]/, 'a merge into main is what puts the others behind');
  // Asked often, not daily: GitHub starts no workflow from a push made with the default GITHUB_TOKEN, and the
  // automated merges here are made with exactly that, so the push trigger never fires for them.
  assert.match(yml, /- cron: '\*\/15 \* \* \* \*'/, 'it asks the state every quarter of an hour, whoever did the merging');
  assert.match(yml, /pull-requests: write/);
  assert.match(yml, /cancel-in-progress: false/, 'a run that has asked GitHub to update a branch finishes saying so');
  assert.match(yml, /node lib\/update-behind\.mjs update/);
});

test('the queue asks the state, because the merge that matters never arrives as an event', () => {
  // dependabot-auto-merge.yml merges with the default token, and GitHub starts no workflow from a push made with it.
  // Hung off the push alone this ran once, when a person merged, and never again (1 December 2026).
  const yml = readFileSync(join(ENGINE, '.github', 'workflows', 'update-behind.yml'), 'utf8');
  assert.match(yml, /GITHUB_TOKEN/, 'the reason is written where the next person will read it');
  assert.match(yml, /- cron: '\*\/15 \* \* \* \*'/);
  assert.match(yml, /push:\n {4}branches: \[main\]/, 'and the push trigger stays, because it is immediate when it fires');
});

test('the queue also wakes when a pull request\'s checks pass, because the cron runs hours late', () => {
  // A scheduled run starts when GitHub has room: here once every six to eight hours, and a Dependabot merge at 07:45
  // left two green pull requests behind until 08:41 (7 December 2026). The checks' own runs do start this.
  const yml = readFileSync(join(ENGINE, '.github', 'workflows', 'update-behind.yml'), 'utf8');
  assert.match(yml, /workflow_run:\n {4}workflows: \[Tests, Windows, Privacy, Sync docs, CodeQL\]\n {4}types: \[completed\]/);
  for (const f of ['tests', 'windows', 'privacy', 'sync-docs', 'codeql']) {
    const name = readFileSync(join(ENGINE, '.github', 'workflows', `${f}.yml`), 'utf8').match(/^name: (.+)$/m)?.[1];
    assert.ok(/workflows: \[([^\]]+)\]/.exec(yml)[1].split(', ').includes(name), `${f}.yml is named ${name}, and the trigger names it so`);
  }
  assert.match(yml, /github\.event\.workflow_run\.conclusion == 'success'/, 'a failed check wakes nothing');
  assert.match(yml, /if: github\.event_name == 'workflow_run'\n {8}run: sleep 90/, 'the merge is given a moment to land first');
});

// Made with the default GITHUB_TOKEN, the update is the bot's push: the pull request's runs wait for an approval, and
// runs started any other way are not counted by the branch rules (#863, 2 December 2026, green and unmergeable).
test('the update is made as the owner, and says so plainly when it cannot be', () => {
  const yml = readFileSync(join(ENGINE, '.github', 'workflows', 'update-behind.yml'), 'utf8');
  assert.match(yml, /GH_TOKEN: \$\{\{ secrets\.UPDATE_BEHIND_TOKEN \|\| github\.token \}\}/, 'the owner\'s token first, the default only as a fallback');
  assert.match(yml, /UPDATE_BEHIND_OWN_TOKEN: \$\{\{ secrets\.UPDATE_BEHIND_TOKEN != '' \}\}/);
  assert.match(yml, /Contents and Pull\n?# ?requests read and write/, 'which token, written where the next person reads it');
  assert.doesNotMatch(yml, /actions: write/, 'it starts no workflow itself: runs it starts are not counted');
  const said = [];
  const log = console.log;
  console.log = (l) => said.push(l);
  try {
    run('update', { prs: [pr(1)], update: () => {}, ownToken: false });
    run('update', { prs: [pr(2)], update: () => {}, ownToken: true });
  } finally { console.log = log; }
  assert.ok(said.some((l) => l.startsWith('::warning') && l.includes('#1') && l.includes(NO_OWN_TOKEN)), 'without the secret the run says the branch will wait');
  assert.ok(!said.some((l) => l.startsWith('::warning') && l.includes('#2')), 'with it, nothing to warn of');
});
