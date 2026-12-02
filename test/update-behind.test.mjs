// update-behind.mjs - the pull request at the front of the queue, brought up to date so it can merge. A pull request
// here merges only once it is up to date with main, so when main moves every open one goes behind and auto-merge
// waits: it does not fail and raises nothing, which is how five sat for hours in one afternoon.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nextBehind, movable, queueLines, run, missingStarts, stranded, WORKFLOWS } from '../lib/update-behind.mjs';
import { stalled, BEHIND_HOURS } from '../lib/merge-stalled.mjs';

const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '..');
// Every workflow's run on its newest commit, as a pull request a person pushed has: the ordinary case.
const ran = (...names) => names.map((w) => ({ workflowName: w, name: w.toLowerCase(), status: 'COMPLETED', conclusion: 'SUCCESS' }));
const ALL = ran('Tests', 'Windows', 'Privacy', 'CodeQL');
const pr = (n, o = {}) => ({ number: n, title: `t${n}`, headRefName: `b${n}`, createdAt: `2026-12-01T0${n}:00:00Z`, autoMergeRequest: {}, mergeStateStatus: 'BEHIND', statusCheckRollup: ALL, ...o });
const quiet = { start: () => assert.fail('nothing to start'), landed: () => true };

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
  run('update', { prs, update: (n) => asked.push(n), start: () => {}, landed: () => true });
  assert.deepEqual(asked, [1]);
  // Nothing behind, nothing asked of GitHub.
  run('update', { prs: [pr(9, { mergeStateStatus: 'CLEAN' })], update: () => assert.fail('must not update'), ...quiet });
  // And a report says what it would do without doing it.
  run('report', { prs: [...prs, pr(8, { mergeStateStatus: 'BLOCKED', statusCheckRollup: [] })], update: () => assert.fail('report must change nothing'), start: () => assert.fail('report must start nothing') });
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

// The update is a merge commit pushed with the workflow's own GITHUB_TOKEN, and GitHub starts no workflow from that
// push: #863 sat current, checkless and unmergeable until somebody closed and reopened it (2 December 2026).
test('a branch it brings up to date gets its checks started, on that branch, once the update has landed', () => {
  const started = [];
  run('update', { prs: [pr(1)], update: () => {}, landed: () => true, start: (wf, ref) => started.push(`${wf}@${ref}`) });
  assert.deepEqual(started, Object.values(WORKFLOWS).map((wf) => `${wf}@b1`));
  assert.deepEqual(Object.values(WORKFLOWS).sort(), ['codeql.yml', 'privacy.yml', 'tests.yml', 'windows.yml'],
    'the three the branch rules require (test, privacy, analyze), and Windows, which every pull request runs');
  // Not landed within the wait: started now they would check the old commit, so the next pass starts them instead.
  run('update', { prs: [pr(1)], update: () => {}, landed: () => false, start: () => assert.fail('not on the old commit') });
  // A fork's branch is not this repository's to start.
  run('update', { prs: [pr(1, { isCrossRepository: true })], update: () => {}, ...quiet });
});

test('one found current with a workflow that never ran gets that workflow started, and nothing already running twice', () => {
  const lost = pr(5, { mergeStateStatus: 'BLOCKED', statusCheckRollup: [] });
  assert.equal(stranded(lost), true);
  assert.deepEqual(missingStarts(lost), ['tests.yml', 'windows.yml', 'privacy.yml', 'codeql.yml']);
  // Matched by workflow, not by the required test check: that one is the suite's last job and is absent while the
  // suite runs, so asking by it would start a second run every quarter of an hour.
  const running = pr(6, { mergeStateStatus: 'BLOCKED', statusCheckRollup: [{ workflowName: 'Tests', name: 'suite 1/4', status: 'IN_PROGRESS' }, ...ran('Windows', 'Privacy', 'CodeQL')] });
  assert.equal(stranded(running), false, 'a run in progress is a run');
  assert.deepEqual(missingStarts(pr(7, { mergeStateStatus: 'BLOCKED', statusCheckRollup: ran('Tests', 'Windows', 'Privacy') })), ['codeql.yml']);
  // Still never: a draft, auto-merge off, a conflict, or one that is behind (the queue's own work).
  assert.equal(stranded(pr(1, { isDraft: true, statusCheckRollup: [] })), false);
  assert.equal(stranded(pr(1, { autoMergeRequest: null, statusCheckRollup: [] })), false);
  assert.equal(stranded(pr(1, { mergeStateStatus: 'DIRTY', statusCheckRollup: [] })), false);
  assert.equal(stranded(pr(1, { statusCheckRollup: [] })), false);
  const started = [];
  run('update', { prs: [lost, running], update: () => assert.fail('nothing is behind'), start: (wf, ref) => started.push(`${wf}@${ref}`), landed: () => true });
  assert.deepEqual(started, ['tests.yml@b5', 'windows.yml@b5', 'privacy.yml@b5', 'codeql.yml@b5']);
  assert.match(queueLines([lost]).join(), /current, but tests\.yml, windows\.yml, privacy\.yml, codeql\.yml never started: started now/);
});

test('the workflow may start other workflows, the one start its token is allowed', () => {
  const yml = readFileSync(join(ENGINE, '.github', 'workflows', 'update-behind.yml'), 'utf8');
  assert.match(yml, /actions: write/);
  for (const wf of Object.values(WORKFLOWS)) {
    const other = readFileSync(join(ENGINE, '.github', 'workflows', wf), 'utf8');
    assert.match(other, /^ {2}workflow_dispatch:/m, `${wf} can be started by workflow_dispatch`);
    assert.match(other, new RegExp(`^name: ${Object.keys(WORKFLOWS).find((k) => WORKFLOWS[k] === wf)}$`, 'm'), `${wf} reports under the name matched here`);
  }
});
