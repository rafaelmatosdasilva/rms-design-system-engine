// update-behind.mjs - the pull request at the front of the queue, brought up to date so it can merge.
//
// A pull request here merges only once it is up to date with main (the branch rules, engine #838), so its checks ran
// on what it will land on. The cost nobody had accounted for: when main moves, every open pull request goes BEHIND,
// and auto-merge simply waits. It does not fail, it raises nothing, and the pull request keeps its green tick, so
// from outside it is indistinguishable from one merging in a minute. Five sat for hours that way in one afternoon,
// and what found them was somebody asking why nothing had landed.
//
// So the branch is brought up to date by the thing that put it behind: a merge into main runs this.
//
//   nextBehind(prs) → the one to update now, or null
//   run(mode)       → say what it would do (report), or do it (update)
//
// One at a time, on purpose. Updating every behind pull request at once starts a full run of the suite for each, and
// only one of them can merge: the merge puts the rest behind again, and their runs are thrown away. So the oldest
// goes first, it merges, and its own merge starts the next. A queue, at one run apiece instead of one run each time
// anybody else lands.
//
// Bringing a branch up to date is not the end of it. The update is a merge commit pushed with this workflow's own
// GITHUB_TOKEN, and GitHub starts no workflow from that push: the branch was current and carried no checks at all, so
// auto-merge waited on required checks that were never coming (#863, 2 December 2026, until somebody closed and
// reopened it). A workflow_dispatch is the one start that token is allowed, the way overrides.yml and dsds-release.yml
// already start theirs, and its runs land on the branch's newest commit, where the branch rules look. So the run that
// updates a branch starts its checks, and any open pull request found current but missing a workflow's checks (stranded)
// gets the missing ones started too - which is also how one updated before this change is picked up.
//
// Never touched: a draft (it is waiting on its author), one with auto-merge off (it is waiting on a person, and
// merge-stalled.mjs says so), and one whose checks have failed - rebasing that one only runs the same failure again
// on newer code.

// GitHub answers UNKNOWN while it works out whether a branch can merge, which is not an answer: a caller asks again.
export const UNKNOWN = 'UNKNOWN';
const failed = (pr) => (pr.statusCheckRollup ?? []).some((c) => /FAILURE|TIMED_OUT|ERROR|ACTION_REQUIRED/.test(c.conclusion ?? ''));

// Whether this pull request is one the queue may move.
export function movable(pr = {}) {
  if (pr.isDraft || !pr.autoMergeRequest) return false;
  if (pr.mergeStateStatus !== 'BEHIND') return false;
  return !failed(pr);
}

// The workflows a pull request's checks come from, by the name GitHub reports them under, and the file that starts each.
// Tests, Privacy and CodeQL carry the checks the branch rules require (test, privacy, analyze); Windows goes with them,
// since every pull request runs it and a branch updated here should be no less checked than one a person pushed.
// Matched by workflow, not by check: a workflow shows on the commit the moment its first job is queued, where the
// required test check is a last job that appears only after the suite, and asking by it would start a second run
// every quarter of an hour while the first was still going.
export const WORKFLOWS = { Tests: 'tests.yml', Windows: 'windows.yml', Privacy: 'privacy.yml', CodeQL: 'codeql.yml' };

// The workflows to start on a pull request whose newest commit has none of their runs: none for one that has them
// all, in whatever state, so a run already queued is never started twice. Only a branch of this repository can be
// started here; a fork's is its author's.
export function missingStarts(pr = {}) {
  if (pr.isDraft || !pr.autoMergeRequest || pr.isCrossRepository) return [];
  const has = new Set((pr.statusCheckRollup ?? []).map((c) => c.workflowName).filter(Boolean));
  return Object.entries(WORKFLOWS).filter(([name]) => !has.has(name)).map(([, file]) => file);
}

// Current with main, waiting to merge, and missing a workflow's checks: it waits on something nobody started.
export function stranded(pr = {}) {
  return pr.mergeStateStatus !== 'BEHIND' && pr.mergeStateStatus !== 'DIRTY' && missingStarts(pr).length > 0;
}

// The one to bring up to date now: the oldest behind, so the queue keeps the order they were opened in.
export function nextBehind(prs = []) {
  const can = prs.filter(movable);
  if (!can.length) return null;
  return can.sort((a, b) => Date.parse(a.createdAt ?? 0) - Date.parse(b.createdAt ?? 0))[0];
}

// What a run says about every open pull request, so a person reading the log sees the whole queue and not only the
// one that moved.
export function queueLines(prs = [], picked = null) {
  if (!prs.length) return ['No open pull request.'];
  const why = (pr) => (pr.isDraft ? 'a draft, waiting on its author'
    : !pr.autoMergeRequest ? 'auto-merge is off, so it waits for a person'
      : failed(pr) ? 'a check failed: rebasing would only run the same failure on newer code'
        : pr.mergeStateStatus === 'BEHIND' ? 'behind main'
          : stranded(pr) ? `current, but ${missingStarts(pr).join(', ')} never started: started now`
            : `${pr.mergeStateStatus ?? 'unknown'}, nothing to do here`);
  return prs.map((pr) => `#${pr.number} ${pr.number === picked?.number ? '→ brought up to date' : why(pr)}: ${String(pr.title ?? '').slice(0, 60)}`);
}

// ── Asking GitHub ────────────────────────────────────────────────────────────────
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const gh = (args) => { try { return execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch { return ''; } };
const FIELDS = 'number,title,isDraft,autoMergeRequest,mergeStateStatus,createdAt,statusCheckRollup,headRefName,headRefOid,isCrossRepository';

// GitHub works out a branch's merge state only when it is asked, and answers UNKNOWN until it has. Asking for one
// pull request starts that work, so the list is asked again once each unknown has been touched.
export function openPulls(repo, { wait = (ms) => execFileSync(process.execPath, ['-e', `setTimeout(()=>{}, ${ms})`]) } = {}) {
  const list = () => { try { return JSON.parse(gh(['pr', 'list', '--repo', repo, '--state', 'open', '--json', FIELDS]) || '[]'); } catch { return []; } };
  let prs = list();
  if (!prs.some((p) => (p.mergeStateStatus ?? UNKNOWN) === UNKNOWN)) return prs;
  for (const p of prs) gh(['pr', 'view', String(p.number), '--repo', repo, '--json', 'mergeStateStatus']);
  try { wait(6000); } catch { /* the second ask is worth making either way */ }
  return list();
}

// The branch's newest commit, asked until the update has landed there: update-branch returns before GitHub has made
// the merge commit, and a run started earlier would check the old one.
const headOf = (repo, n) => gh(['pr', 'view', String(n), '--repo', repo, '--json', 'headRefOid', '-q', '.headRefOid']);
const sleep = (ms) => { try { execFileSync(process.execPath, ['-e', `setTimeout(()=>{}, ${ms})`]); } catch { /* go on */ } };

export function run(mode = 'report', {
  repo = process.env.GITHUB_REPOSITORY ?? '',
  prs = null,
  update = (n) => gh(['pr', 'update-branch', String(n), '--repo', repo]),
  start = (wf, ref) => gh(['workflow', 'run', wf, '--repo', repo, '--ref', ref]),
  landed = (n, before) => { for (let i = 0; i < 12; i++) { const now = headOf(repo, n); if (now && now !== before) return true; sleep(5000); } return false; },
} = {}) {
  const open = prs ?? openPulls(repo);
  const picked = nextBehind(open);
  const lost = open.filter(stranded);
  for (const l of queueLines(open, picked)) console.log(l);
  if (mode !== 'update') {
    console.log(picked ? `Would bring #${picked.number} up to date, and start its checks.` : 'Nothing to bring up to date.');
    for (const pr of lost) console.log(`Would start ${missingStarts(pr).join(', ')} on #${pr.number}.`);
    return picked;
  }
  for (const pr of lost) {
    const files = missingStarts(pr);
    for (const wf of files) start(wf, pr.headRefName);
    console.log(`#${pr.number} was current with no run of ${files.join(', ')}: started.`);
  }
  if (!picked) { console.log('Nothing to bring up to date: no pull request is behind main and able to move.'); return null; }
  const before = picked.headRefOid ?? headOf(repo, picked.number);
  update(picked.number);
  if (picked.isCrossRepository) { console.log(`#${picked.number} brought up to date; a fork's checks are started by its own push.`); return picked; }
  // Not landed within a minute: the next pass finds it current and checkless, and starts them then.
  if (!landed(picked.number, before)) { console.log(`#${picked.number} asked to update; its checks start on the next pass once the update lands.`); return picked; }
  for (const wf of Object.values(WORKFLOWS)) start(wf, picked.headRefName);
  console.log(`#${picked.number} brought up to date and its checks started (${Object.values(WORKFLOWS).join(', ')}): the update's own push starts none. Its merge starts the next.`);
  return picked;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2] ?? 'report';
  if (!['report', 'update'].includes(mode)) { console.error('usage: node lib/update-behind.mjs [report | update]'); process.exit(2); }
  run(mode, { repo: process.env.GITHUB_REPOSITORY || 'rafaelmatosdasilva/rms-design-system-engine' });
}
