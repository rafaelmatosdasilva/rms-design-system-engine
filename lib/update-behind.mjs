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
        : pr.mergeStateStatus === 'BEHIND' ? 'behind main' : `${pr.mergeStateStatus ?? 'unknown'}, nothing to do here`);
  return prs.map((pr) => `#${pr.number} ${pr.number === picked?.number ? '→ brought up to date' : why(pr)}: ${String(pr.title ?? '').slice(0, 60)}`);
}

// ── Asking GitHub ────────────────────────────────────────────────────────────────
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const gh = (args) => { try { return execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch { return ''; } };
const FIELDS = 'number,title,isDraft,autoMergeRequest,mergeStateStatus,createdAt,statusCheckRollup';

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

// Said when the update is made with the default token: the branch moves, but its checks wait on an approval and the
// pull request cannot merge until someone closes and reopens it or pushes to it (update-behind.yml says why).
export const NO_OWN_TOKEN = 'UPDATE_BEHIND_TOKEN is not set, so this update was made with the default token: the pull request\'s checks wait for an approval and it will not merge until someone reopens it or pushes to it. Add the secret (update-behind.yml says which token).';

export function run(mode = 'report', { repo = process.env.GITHUB_REPOSITORY ?? '', prs = null, update = (n) => gh(['pr', 'update-branch', String(n), '--repo', repo]), ownToken = process.env.UPDATE_BEHIND_OWN_TOKEN !== 'false' } = {}) {
  const open = prs ?? openPulls(repo);
  const picked = nextBehind(open);
  for (const l of queueLines(open, picked)) console.log(l);
  if (!picked) { console.log('Nothing to bring up to date: no pull request is behind main and able to move.'); return null; }
  if (mode !== 'update') { console.log(`Would bring #${picked.number} up to date.`); return picked; }
  update(picked.number);
  if (!ownToken) console.log(`::warning title=Update behind::#${picked.number}: ${NO_OWN_TOKEN}`);
  console.log(`#${picked.number} brought up to date. Its checks run again on what it will land on, and its own merge starts the next.`);
  return picked;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const mode = process.argv[2] ?? 'report';
  if (!['report', 'update'].includes(mode)) { console.error('usage: node lib/update-behind.mjs [report | update]'); process.exit(2); }
  run(mode, { repo: process.env.GITHUB_REPOSITORY || 'rafaelmatosdasilva/rms-design-system-engine' });
}
