// release-due.mjs - a version covers a week of work, and releasing stops silently because it
// runs on its own and every gate reports to nobody. This reads the state (work on main that no release covers, whether
// version yet and how long it has been one) rather than listening for a failure event, so one question catches a red
// run, a schedule that never fired, and a release nobody remembered.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { waiting, lastTag, issueBody, said, RELEASE_DAYS, OVERDUE_DAYS, ISSUE_TITLE } from '../lib/release-due.mjs';
import { tempDir } from './helpers.mjs';

const ENV = { GIT_AUTHOR_NAME: 'demo', GIT_AUTHOR_EMAIL: 'demo@example.com', GIT_COMMITTER_NAME: 'demo', GIT_COMMITTER_EMAIL: 'demo@example.com' };
// A repository whose commits and tags are laid down at the days given, so age is a fact and never the clock. Built in
// one `git fast-import`, never a git command per commit: with fifty commits that was over a hundred processes, and on a
// loaded machine one of them found the repository mid-write ("could not parse HEAD"). One process has nothing to
// interleave with, and the history it writes is the same: each commit its file, its message, its author and
// committer dates, and a lightweight tag where asked.
function repoAt(steps) {
  const d = tempDir('release-due-');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: d, env: { ...process.env, ...ENV }, stdio: 'ignore' });
  const who = (t) => `${ENV.GIT_AUTHOR_NAME} <${ENV.GIT_AUTHOR_EMAIL}> ${Math.floor(Date.parse(t) / 1000)} +0000`;
  const data = (text) => `data ${Buffer.byteLength(text)}\n${text}\n`;
  let stream = '';
  for (const [i, s] of steps.entries()) {
    stream += `commit refs/heads/main\nmark :${i + 1}\nauthor ${who(s.at)}\ncommitter ${who(s.at)}\n${data(s.msg ?? `c${i}`)}`;
    if (i) stream += `from :${i}\n`;
    stream += `M 100644 inline f${i}.txt\n${data(String(i))}\n`;
    if (s.tag) stream += `reset refs/tags/${s.tag}\nfrom :${i + 1}\n\n`;
  }
  execFileSync('git', ['fast-import', '--quiet'], { cwd: d, input: stream, env: { ...process.env, ...ENV }, stdio: ['pipe', 'ignore', 'pipe'] });
  execFileSync('git', ['checkout', '-q', '-f', 'main'], { cwd: d, stdio: 'ignore' });
  return d;
}
const day = (n) => new Date(Date.UTC(2026, 10, n)).toISOString();
const NOW = new Date(Date.UTC(2026, 10, 20));
const many = (n, at) => Array.from({ length: n }, () => ({ at }));

// The last version on day 1, work since day 2: a version is due on day 8, a week after the last.
const weekly = repoAt([{ at: day(1), tag: 'v1.0.0' }, ...many(3, day(2))]);
// A quiet week, then one change on day 12: due the day it lands, not five days before it existed.
const quiet = repoAt([{ at: day(1), tag: 'v1.0.0' }, { at: day(12) }]);

test('work inside the week is no version yet, and says when it will be', () => {
  const w = waiting(weekly, new Date(Date.UTC(2026, 10, 5)));
  assert.equal(w.tag, 'v1.0.0');
  assert.equal(w.commits, 3);
  assert.equal(w.days, 3, 'the oldest commit no release covers, not the newest');
  assert.equal(w.due, false, `fewer than ${RELEASE_DAYS} days since the last version is not a version`);
  assert.equal(w.dueDays, 0);
  assert.equal(w.overdue, false, 'nobody is told about work that is not a version yet');
  assert.equal(w.inDays, 3);
  assert.match(said(w), /a version is due in 3 days/);
});

test('a week after the last version, it is a version, whatever the count', () => {
  const w = waiting(weekly, new Date(Date.UTC(2026, 10, 1 + RELEASE_DAYS)));
  assert.equal(w.due, true);
  assert.equal(w.dueDays, 0);
  assert.equal(w.overdue, false, 'the daily run has not had its day yet');
  assert.match(said(w), /a version is due/);
});

test('after a quiet week the change that ends it is due the day it lands', () => {
  const w = waiting(quiet, new Date(Date.UTC(2026, 10, 13)));
  assert.equal(w.due, true);
  assert.equal(w.days, 1);
  assert.equal(w.dueDays, 1, 'due since day 12, not since day 8 when nothing was waiting');
  assert.equal(w.overdue, false);
});

test('the day the ceiling is crossed, and not the day before', () => {
  const at = (n) => waiting(weekly, new Date(Date.UTC(2026, 10, 1 + RELEASE_DAYS + n)));
  assert.equal(at(OVERDUE_DAYS - 1).overdue, false, `${OVERDUE_DAYS - 1} days due is still inside the ceiling`);
  assert.equal(at(OVERDUE_DAYS).overdue, true, `${OVERDUE_DAYS} days due is overdue`);
  assert.match(said(at(OVERDUE_DAYS)), /overdue, the ceiling is 2/);
});

test('a release that just went out leaves nothing waiting', () => {
  const covered = repoAt([{ at: day(1) }, { at: day(19), tag: 'v1.1.0' }]);
  assert.deepEqual(waiting(covered, NOW), { tag: 'v1.1.0', commits: 0, days: 0, due: false, dueDays: 0, overdue: false, inDays: 0 });
  assert.match(said(waiting(covered, NOW)), /nothing waiting: v1\.1\.0 covers main/);
});

test('the highest version, not the nearest tag by ancestry', () => {
  // The 5 November fault, as a repository: a higher version tagged earlier in the history than a lower one.
  const d = repoAt([{ at: day(1), tag: 'v2.0.0' }, { at: day(2), tag: 'v3.4.0' }, { at: day(3), tag: 'v2.1.0' }, { at: day(4) }]);
  assert.equal(lastTag(d), 'v3.4.0', 'a release must never compute a version below one already published');
  assert.equal(waiting(d, NOW).tag, 'v3.4.0');
});

test('a repository with no tag at all is every commit waiting, and its first version is due', () => {
  const d = repoAt([{ at: day(1) }, { at: day(2) }]);
  const w = waiting(d, NOW);
  assert.equal(w.tag, '');
  assert.equal(w.commits, 2);
  assert.equal(w.due, true);
});

test('the issue names what is waiting, the rule it is measured against, and the three things it can be', () => {
  const body = issueBody({ tag: 'v3.4.0', commits: 62, days: 9, dueDays: 4 }, 'acme/engine');
  assert.match(body, /62 commits on `main` are in no release, and the oldest has waited 9 days/);
  assert.match(body, new RegExp(`A version goes out every ${RELEASE_DAYS} days, so this one has been due for 4 days`));
  assert.match(body, /`v3\.4\.0`/);
  assert.match(body, /A run went red/);
  assert.match(body, /The schedule did not fire/);
  assert.match(body, /Nothing is wrong and this is noise/, 'the number being wrong is an answer too');
  assert.match(body, new RegExp(`a version every ${RELEASE_DAYS} days is the wrong number`));
  assert.match(body, /acme\/engine\/actions\/workflows\/release\.yml/);
  assert.doesNotMatch(body, /\$\{|`\$/, 'the text is written here, never built in a shell');
});

test('the gate the release workflow reads answers yes or no in its first word', () => {
  const node = process.execPath;
  const cli = fileURLToPath(new URL('../lib/release-due.mjs', import.meta.url));
  const out = (cwd) => execFileSync(node, [cli, 'due'], { cwd, encoding: 'utf8' }).trim();
  // Read against the real clock: a tag written today is inside its week, one from 2026's start is long past it.
  const fresh = repoAt([{ at: new Date(Date.now() - 86400000).toISOString(), tag: 'v1.0.0' }, { at: new Date().toISOString() }]);
  assert.match(out(fresh), /^no /, 'work inside the week releases nothing');
  assert.match(out(weekly), /^yes /, 'a week past the last version is a release');
});

test('the workflow reads the state on every push and daily, and writes only an issue', () => {
  const wf = readFileSync(new URL('../.github/workflows/release-due.yml', import.meta.url), 'utf8');
  // A push is an event that certainly happens here; a schedule is the thing being checked, so it cannot be the
  // only trigger - that is how the silence lasted four days.
  assert.match(wf, /push:\s*\n\s*branches: \[main\]/);
  assert.match(wf, /cron: '\d?[1-9] 8 \* \* \*'/, 'daily, and never at the top of the hour');
  assert.match(wf, /workflow_dispatch:/);
  assert.match(wf, /issues: write/);
  assert.match(wf, /concurrency:\n\s*group: release-due/, 'one run at a time; a run in progress is never cancelled, by the default');
  assert.match(wf, /release-due\.mjs check/);
  // Tags, releases and main itself are the release workflow's to write, never this one's.
  assert.doesNotMatch(wf, /git (tag|push)|gh release create|npm publish/);
  // Every tag has to be there for the highest to be found.
  assert.match(wf, /fetch-depth: 0/);
  assert.equal(ISSUE_TITLE, 'Releasing has stopped');
});
