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
// try lands after the shortage rather than inside it. A run on its last attempt is left as it is, so a machine that
// never comes still leaves the run red and main-red.mjs's streak counts it.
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
//   node lib/unstarted.mjs <run id> <attempt>   (the workflow passes the run that finished)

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

const gh = (args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

export function run(id, attempt, { repo = process.env.GITHUB_REPOSITORY ?? '', jobs = null, rerun = (r) => gh(['run', 'rerun', String(r), '--failed', '--repo', repo]), pause = sleep } = {}) {
  const got = jobs ?? JSON.parse(gh(['api', `repos/${repo}/actions/runs/${id}/attempts/${attempt}/jobs`, '--jq', '.jobs'])).map((j) => {
    const one = { name: j.name, conclusion: j.conclusion, steps: j.steps };
    // Only a job that failed in its setup has its log read: one that failed in our own steps is a result whatever it says.
    if (inSetup(one)) { try { one.log = gh(['api', `repos/${repo}/actions/jobs/${j.id}/logs`]); } catch { one.log = ''; } }
    return one;
  });
  const v = unstartedOnly(got);
  const lost = [...v.unstarted.map((n) => `${n} never got a machine`), ...v.unreachable.map((n) => `${n} could not reach the internet while it was set up`)].join('; ');
  if (!v.rerun) {
    console.log(v.failed.length ? `Left as it is: ${v.failed.join(', ')} ran and failed, which is a result.` : 'Nothing that never started, or was cut off, to run again.');
    return { ...v, ran: false };
  }
  if (Number(attempt) >= MAX_ATTEMPTS) {
    console.log(`Left as it is on attempt ${attempt} of ${MAX_ATTEMPTS} too (${lost}), so the run stays red and says so.`);
    return { ...v, ran: false };
  }
  if (Number(attempt) > 1) {
    console.log(`Attempt ${attempt} got no machine either (${lost}): waiting ${PAUSE_MINUTES} minutes before the next try.`);
    pause(PAUSE_MINUTES);
  }
  console.log(`Every job that ran passed. ${lost}, so the failed jobs run again (attempt ${Number(attempt) + 1} of ${MAX_ATTEMPTS}).`);
  // Someone may have run it again by hand already: GitHub then refuses a second one, and the run is in hand, not broken.
  try { rerun(id); } catch (e) {
    const why = String(e?.stderr ?? e?.message ?? e);
    if (/already running/i.test(why)) { console.log('Already running again (someone ran it by hand): nothing more to do.'); return { ...v, ran: false, already: true }; }
    throw e;
  }
  return { ...v, ran: true };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [id, attempt] = process.argv.slice(2);
  if (!id || !attempt) { console.error('usage: node lib/unstarted.mjs <run id> <attempt>'); process.exit(2); }
  run(id, attempt);
}
