// A Dependabot pull request's privacy check, run again on the trimmed description (privacy-again.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { again, isTrimmed, toRunAgain } from '../lib/privacy-again.mjs';

const read = (name) => readFileSync(new URL(`../.github/workflows/${name}.yml`, import.meta.url), 'utf8');
const failed = { id: 7, status: 'completed', conclusion: 'failure', run_attempt: 1 };
const QUOTED = 'Bumps x from 1.0.0 to 1.0.1.\n<details>\n<summary>Commits</summary>\na name\n</details>\n';

test('only a first attempt that failed is run again: a second read the trimmed words', () => {
  assert.deepEqual(toRunAgain([failed, { ...failed, id: 8, run_attempt: 2 }, { ...failed, id: 9, conclusion: 'success' }, { ...failed, id: 10, status: 'in_progress', conclusion: null }]), [7]);
});

test('a description is trimmed when nothing is left to cut', () => {
  assert.equal(isTrimmed(QUOTED), false);
  assert.equal(isTrimmed('Bumps x.\r\n\r\nUpdates `x` from 1 to 2\n'), true, 'GitHub may hand back its own line endings');
  assert.equal(isTrimmed(null), true);
});

// GitHub, with the pull request's description and its privacy runs as given.
const github = (body, runs, login = 'dependabot[bot]') => (path) => (path.startsWith('pulls?')
  ? [{ number: 1, body, head: { sha: 'abc' }, user: { login } }] : { workflow_runs: runs });

test('whichever of the trim and the check ends last runs the check again, and only one of them does', () => {
  const asked = [];
  const go = (branch, body, runs, login) => again('abc', branch, { repo: 'acme/x', ask: github(body, runs, login), rerun: (id) => asked.push(id) });
  const going = { ...failed, status: 'in_progress', conclusion: null };
  // The trim ends first: the check is still going, and its failure, once it comes, finds the description trimmed.
  assert.deepEqual(go('', 'Bumps x.', [going]), []);
  assert.deepEqual(go('dependabot/x', 'Bumps x.', [failed]), [7]);
  // The check ends first: the description still has its quotes, and the trim's last step runs it again.
  assert.deepEqual(go('dependabot/x', QUOTED, [failed]), []);
  assert.deepEqual(go('', 'Bumps x.', [failed]), [7]);
  assert.deepEqual(go('dependabot/x', 'Bumps x.', [failed], 'someone'), [], 'only Dependabot\'s own pull requests');
  assert.deepEqual(asked, [7, 7]);
});

test('a check already running again is in hand, and any other refusal is not hidden', () => {
  const opts = (why) => ({ ask: github('', [failed]), rerun: () => { throw new Error(why); } });
  assert.deepEqual(again('abc', '', opts('This workflow is already running')), []);
  assert.throws(() => again('abc', '', opts('HTTP 403')), /403/);
});

test('the privacy check reads the title and description as they are now, and fails when it cannot', () => {
  const wf = read('privacy');
  assert.doesNotMatch(wf, /github\.event\.pull_request\.(title|body)/, 'the event keeps the old words when a run is started again');
  assert.match(wf, /gh pr view "\$PR" --repo "\$GITHUB_REPOSITORY" --json title,body/);
  assert.match(wf, /nothing vouches for them"; exit 1/);
  assert.match(wf, /private-check\.mjs --text "\$RUNNER_TEMP\/pr\.txt"/);
});

test('the trim and the failed check each hand over to it, with the right to run a job again', () => {
  const trim = read('dependabot-auto-merge');
  assert.ok(trim.indexOf('gh pr edit') < trim.indexOf('node lib/privacy-again.mjs "$HEAD_SHA"'), 'after the trim');
  assert.match(trim, /actions: write/);
  assert.match(trim, /types: \[opened, reopened, synchronize, edited\]/);
  const wf = read('privacy-again');
  assert.match(wf, /workflows: \[Privacy\]/);
  assert.match(wf, /conclusion == 'failure' && github\.event\.workflow_run\.event == 'pull_request' && github\.event\.workflow_run\.run_attempt == 1/);
  assert.match(wf, /actions: write/);
  assert.doesNotMatch(wf, /ref:/, 'main is checked out, never the pull request');
  assert.match(wf, /node lib\/privacy-again\.mjs "\$HEAD_SHA" "\$BRANCH"/);
});
