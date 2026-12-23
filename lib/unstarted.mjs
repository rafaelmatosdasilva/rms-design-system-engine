// unstarted.mjs - a run that failed only because a job never got a machine, or got one that could not reach the
// internet while it was being set up, is run again.
//
// On 24 November 2026 main's suite went red, and the README's tests badge with it, with not one test failing: the
// macOS Playwright job waited 25 minutes for a runner, was cancelled with no step run, and the `test` job that adds up
// the results counted it as a failure, as it must, since nothing was checked on macOS. Two other runs that hour failed
// the same way. A run that was never started says nothing about the code, and the badge and the checks a pull request
// waits on read it as if it did.
//
// So when the suite finishes failing, this reads its jobs: when every job that ran passed, and the only red is a job
// that never started (no step) and the jobs that only add the others up, the failed jobs are run again. A job that ran
// and failed is never run again here, whatever it was: that is a result. Once was not enough: on 21 December 2026
// GitHub said macOS arm64 runners were short ("Due to capacity constraints"), and the macOS Playwright job of #1114 got
// no machine on its first attempt nor on its second, each cancelled after about fifteen minutes with every test passed.
// So a run is tried up to MAX_ATTEMPTS times, and before each try after the second this waits PAUSE_MINUTES, so the
// try lands after the shortage rather than inside it.
//
// Four were not enough either: on 23 December 2026 the shortage outlasted them, and #1138 and #1141 sat red on attempt
// 4 with no test failed and nothing left to try them. So a sweep asks the state, not the event: every half hour it
// reads the newest Tests and Windows run of each open pull request that is no draft, on its current head, and of main
// (whose badge a run like that turns red until the next merge), and runs again the ones red for this alone, for as long
// as the pull request is open. It never takes a run that finished within SETTLE_MINUTES, which the tries above may
// still hold. It adds nothing to a queue that is already waiting: when a job has waited QUEUED_MINUTES for the same
// kind of machine, the run is left for the next sweep. And it starts at most SWEEP_MOST runs, the one that has waited
// longest first. GitHub runs one run again at most 50 times, and only within 30 days of its start
// (docs.github.com/en/actions/reference/limits), so after SLOW_AFTER attempts the tries go SLOW_HOURS apart, which
// makes the 50 last about as long as the 30 days. A run past either limit is said, as a warning on the sweep: only a
// new commit starts a new one, and merge-stalled.mjs's issue names the pull request.
//
// One more kind is no result either: a job cut off from the internet while it was still being set up. On 29 November
// 2026 the WSL job failed twice in two minutes in Vampire/setup-wsl, its apt "Connection failed" to Ubuntu's archive,
// before one of this repository's own steps had run. Such a job is run again too, and only when both hold: the step
// that failed is the job's setup (GitHub's own, or an action's `uses:` step, never a `run:` step of ours), and its log
// says the network failed. A test that fails while it fetches something is still a result.
//
//   unstartedOnly(jobs)            → { rerun: boolean, unstarted: [name], unreachable: [name], failed: [name] }
//   inSetup(job)                   → the job failed in a setup step, so its log is worth reading
//   cutOff(job, log)               → it failed there because the network did
//   sweepVerdict(run, jobs, queued, now) → { rerun: boolean, why }
//   node lib/unstarted.mjs <run id> <attempt>   (the workflow passes the run that finished)
//   node lib/unstarted.mjs sweep                (every open pull request, and main)

// The jobs that only add the others up or draw from them: red when one above them is, never a result of their own.
export const ROLL_UPS = new Set(['test', 'badge']);
// How many attempts a run gets in all, and how long to wait before each try after the second.
export const MAX_ATTEMPTS = 4;
export const PAUSE_MINUTES = 10;
const sleep = (minutes) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, minutes * 60_000);

const done = (c) => c === 'success' || c === 'skipped' || c === 'neutral';
const neverStarted = (j) => (j.conclusion === 'cancelled' || j.conclusion === 'failure') && !(j.steps ?? []).length;

// What a step is called on GitHub when it is no step of ours: the job's own setting up, or an action used by its ref.
const SETUP = /^(Set up job|Run [\w.-]+\/[\w./-]+@[\w.-]+)$/;
// What a machine says when it cannot reach a server: apt, curl, git, npm and Node each in its own words.
export const NETWORK = /Connection failed \[IP|Failed to fetch https?:|Could not resolve host|Temporary failure resolving|Could not connect to|ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|getaddrinfo|socket hang up|The requested URL returned error: 50[234]/;

export function inSetup(j = {}) {
  if (j.conclusion !== 'failure') return false;
  const failedStep = (j.steps ?? []).find((s) => s.conclusion === 'failure');
  return Boolean(failedStep && SETUP.test(failedStep.name ?? ''));
}
export const cutOff = (j, log = '') => inSetup(j) && NETWORK.test(String(log ?? ''));

export function unstartedOnly(jobs = []) {
  const unstarted = [], unreachable = [], failed = [];
  for (const j of jobs) {
    if (done(j.conclusion) || ROLL_UPS.has(j.name)) continue;
    if (neverStarted(j)) unstarted.push(j.name);
    else if (cutOff(j, j.log)) unreachable.push(j.name);
    else failed.push(j.name);
  }
  return { rerun: unstarted.length + unreachable.length > 0 && failed.length === 0, unstarted, unreachable, failed };
}

// ── Asking GitHub ─────────────────────────────────────────────────────────────────
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const gh = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }).trim();

const rerunFailed = (repo) => (id) => gh(['run', 'rerun', String(id), '--failed', '--repo', repo]);
export const alreadyRunning = (e) => /already running/i.test(String(e?.stderr ?? e?.message ?? e));

function jobsOf(repo, id, attempt) {
  return JSON.parse(gh(['api', `repos/${repo}/actions/runs/${id}/attempts/${attempt}/jobs?per_page=100`, '--jq', '.jobs'])).map((j) => {
    const one = { name: j.name, conclusion: j.conclusion, steps: j.steps, labels: j.labels };
    // Only a job that failed in its setup has its log read: one that failed in our own steps is a result whatever it says.
    if (inSetup(one)) { try { one.log = gh(['api', `repos/${repo}/actions/jobs/${j.id}/logs`]); } catch { one.log = ''; } }
    return one;
  });
}

export function run(id, attempt, { repo = process.env.GITHUB_REPOSITORY ?? '', jobs = null, rerun = rerunFailed(repo), pause = sleep } = {}) {
  const v = unstartedOnly(jobs ?? jobsOf(repo, id, attempt));
  const lost = [...v.unstarted.map((n) => `${n} never got a machine`), ...v.unreachable.map((n) => `${n} could not reach the internet while it was set up`)].join('; ');
  if (!v.rerun) {
    console.log(v.failed.length ? `Left as it is: ${v.failed.join(', ')} ran and failed, which is a result.` : 'Nothing that never started, or was cut off, to run again.');
    return { ...v, ran: false };
  }
  if (Number(attempt) >= MAX_ATTEMPTS) {
    console.log(`Left as it is on attempt ${attempt} of ${MAX_ATTEMPTS} too (${lost}), so the sweep takes it from here.`);
    return { ...v, ran: false };
  }
  if (Number(attempt) > 1) {
    console.log(`Attempt ${attempt} got no machine either (${lost}): waiting ${PAUSE_MINUTES} minutes before the next try.`);
    pause(PAUSE_MINUTES);
  }
  console.log(`Every job that ran passed. ${lost}, so the failed jobs run again (attempt ${Number(attempt) + 1} of ${MAX_ATTEMPTS}).`);
  // Someone may have run it again by hand already: GitHub then refuses a second one, and the run is in hand, not broken.
  try { rerun(id); } catch (e) {
    if (alreadyRunning(e)) { console.log('Already running again (someone ran it by hand): nothing more to do.'); return { ...v, ran: false, already: true }; }
    throw e;
  }
  return { ...v, ran: true };
}

// ── The sweep: for as long as the pull request is open ──────────────────────────────
export const SUITES = ['tests.yml', 'windows.yml'];
export const SETTLE_MINUTES = 30;
export const QUEUED_MINUTES = 5;
export const SWEEP_MOST = 3;
export const SLOW_AFTER = 15;
export const SLOW_HOURS = 18;
// GitHub's own: 50 runs again beside the first, within 30 days of the first.
export const GITHUB_RERUNS = 50;
export const GITHUB_DAYS = 30;

const minutesSince = (iso, now) => (now.getTime() - Date.parse(iso)) / 60_000;
const settledRed = (r) => r?.status === 'completed' && r.conclusion === 'failure';

/**
 * Whether the sweep runs this one again.
 *
 * @param {object} r        the newest run of a suite on a head: { status, conclusion, attempt, createdAt, updatedAt }
 * @param {object[]} jobs   its last attempt's jobs, as unstartedOnly reads them, each with its labels
 * @param {Set<string>} queued  the kinds of machine (a job's labels) that some job has been waiting for
 */
export function sweepVerdict(r, jobs = [], queued = new Set(), now = new Date()) {
  if (!settledRed(r)) return { rerun: false, why: 'not red' };
  const v = unstartedOnly(jobs);
  if (!v.rerun) return { rerun: false, why: v.failed.length ? `${v.failed.join(', ')} ran and failed, which is a result` : 'no job that never started' };
  const lost = [...v.unstarted, ...v.unreachable];
  if (r.attempt > GITHUB_RERUNS) return { rerun: false, spent: true, why: `GitHub runs one again at most ${GITHUB_RERUNS} times, and this one has had them` };
  if (minutesSince(r.createdAt, now) >= GITHUB_DAYS * 24 * 60) return { rerun: false, spent: true, why: `GitHub runs one again only within ${GITHUB_DAYS} days` };
  const wait = r.attempt >= SLOW_AFTER ? SLOW_HOURS * 60 : SETTLE_MINUTES;
  if (minutesSince(r.updatedAt, now) < wait) return { rerun: false, why: `attempt ${r.attempt} finished less than ${wait >= 60 ? `${wait / 60} hours` : `${wait} minutes`} ago` };
  const busy = jobs.filter((j) => lost.includes(j.name)).flatMap((j) => j.labels ?? []).find((l) => queued.has(l));
  if (busy) return { rerun: false, why: `jobs are already waiting for ${busy}` };
  return { rerun: true, why: `${lost.join(', ')} never started` };
}

// The kinds of machine a job has been waiting for, in any run of the repository.
export const waitingFor = (jobs = [], now = new Date()) => new Set(jobs
  .filter((j) => j.status === 'queued' && minutesSince(j.created_at, now) >= QUEUED_MINUTES).flatMap((j) => j.labels ?? []));

export function sweep({ repo = process.env.GITHUB_REPOSITORY ?? '', now = new Date(), ask = (path) => JSON.parse(gh(['api', `repos/${repo}/${path}`])),
  jobs = (r) => jobsOf(repo, r.id, r.attempt), rerun = rerunFailed(repo) } = {}) {
  const heads = [{ who: 'main', query: 'branch=main&event=push' }];
  for (let page = 1; ; page++) {
    const prs = ask(`pulls?state=open&per_page=100&page=${page}`);
    for (const p of prs) if (!p.draft) heads.push({ who: `#${p.number}`, query: `head_sha=${p.head.sha}&event=pull_request` });
    if (prs.length < 100) break;
  }
  const red = [];
  for (const { who, query } of heads) for (const suite of SUITES) {
    const [r] = ask(`actions/workflows/${suite}/runs?${query}&per_page=1`).workflow_runs;
    // Only the newest: an older run on the same head says nothing the newest does not.
    if (settledRed(r) && !red.some((o) => o.id === r.id)) red.push({ who: `${who} ${r.name}`, id: r.id, status: r.status, conclusion: r.conclusion, attempt: r.run_attempt, createdAt: r.created_at, updatedAt: r.updated_at });
  }
  if (!red.length) { console.log('No open pull request, nor main, has a red run of the suite.'); return { ran: [], refused: [] }; }
  const active = ['queued', 'in_progress'].flatMap((s) => ask(`actions/runs?status=${s}&per_page=100`).workflow_runs);
  const queued = waitingFor(active.flatMap((r) => ask(`actions/runs/${r.id}/jobs?per_page=100`).jobs), now);
  const ran = [], refused = [];
  for (const r of red.sort((a, b) => Date.parse(a.updatedAt) - Date.parse(b.updatedAt))) {
    const v = sweepVerdict(r, jobs(r), queued, now);
    if (!v.rerun) { console.log(`${v.spent ? '::warning::' : ''}${r.who} (${r.id}) left as it is: ${v.why}.${v.spent ? ' Only a new commit starts another.' : ''}`); continue; }
    if (ran.length >= SWEEP_MOST) { console.log(`${r.who} (${r.id}) waits for the next sweep: this one started ${SWEEP_MOST}.`); continue; }
    try { rerun(r.id); ran.push(r.id); console.log(`${r.who} (${r.id}): ${v.why}, so its failed jobs run again (attempt ${r.attempt + 1}).`); } catch (e) {
      if (alreadyRunning(e)) { console.log(`${r.who} (${r.id}) is already running again.`); continue; }
      // One GitHub refuses never costs the others their try, and the sweep still ends red for it.
      refused.push(r.id); console.log(`::error::${r.who} (${r.id}) could not be run again: ${String(e?.stderr || e?.message || e).trim()}`);
    }
  }
  return { ran, refused };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [id, attempt] = process.argv.slice(2);
  if (id === 'sweep') process.exit(sweep().refused.length ? 1 : 0);
  if (!id || !attempt) { console.error('usage: node lib/unstarted.mjs <run id> <attempt> | sweep'); process.exit(2); }
  run(id, attempt);
}
