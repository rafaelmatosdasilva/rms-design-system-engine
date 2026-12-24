// A suite run that failed only because a job never got a machine is run again, up to MAX_ATTEMPTS in all (unstarted.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { unstartedOnly, inSetup, cutOff, run, sweep, sweepVerdict, waitingFor, MAX_ATTEMPTS, PAUSE_MINUTES, SWEEP_MOST, SLOW_AFTER, GITHUB_RERUNS } from '../lib/unstarted.mjs';

const job = (name, conclusion, steps = 3) => ({ name, conclusion, steps: Array.from({ length: steps }, (_, i) => ({ number: i + 1 })) });
// The run of 24 November 2026: every quarter and two Playwright jobs passed, the macOS one never started.
const NO_MACHINE = [job('suite 1/4', 'success'), job('suite 2/4', 'success'), job('playwright ubuntu-latest', 'success'),
  job('playwright macos-latest', 'cancelled', 0), job('test', 'failure'), job('badge', 'skipped', 0)];

test('a run red only for a job that never got a machine is run again', () => {
  assert.deepEqual(unstartedOnly(NO_MACHINE), { rerun: true, unstarted: ['playwright macos-latest'], unreachable: [], failed: [] });
});

test('a job that ran and failed is a result: never run again, even beside one that never started', () => {
  const v = unstartedOnly([...NO_MACHINE, job('suite 3/4', 'failure')]);
  assert.equal(v.rerun, false);
  assert.deepEqual(v.failed, ['suite 3/4']);
  assert.equal(unstartedOnly([job('playwright windows-latest', 'cancelled', 5), job('test', 'failure')]).rerun, false, 'cancelled after it started is not a missing machine');
  assert.equal(unstartedOnly([job('suite 1/4', 'success'), job('test', 'success')]).rerun, false, 'a green run has nothing to run');
});

test('a run that got no machine is tried again up to its last attempt, the later tries after a pause', () => {
  // 21 December 2026: GitHub was short of macOS arm64 machines, and #1114's macOS job got none on attempts 1 and 2.
  const asked = [], paused = [];
  const opts = { jobs: NO_MACHINE, rerun: (id) => asked.push(id), pause: (m) => paused.push(m) };
  assert.equal(MAX_ATTEMPTS, 4);
  assert.equal(run(1, 1, opts).ran, true, 'the first try goes at once');
  assert.deepEqual(paused, []);
  assert.equal(run(1, 2, opts).ran, true);
  assert.equal(run(1, 3, opts).ran, true);
  assert.deepEqual(paused, [PAUSE_MINUTES, PAUSE_MINUTES], 'each try after the second waits first');
  assert.equal(run(1, MAX_ATTEMPTS, opts).ran, false, 'on the last attempt a machine that never came leaves the run red');
  assert.deepEqual(asked, [1, 1, 1]);
  asked.length = 0;
  // Run again by hand first (10 December 2026): GitHub refuses a second, which is the run in hand, not a broken helper.
  const byHand = (id) => { const e = new Error('Command failed: gh run rerun'); e.stderr = `run ${id} cannot be rerun; This workflow is already running\n`; throw e; };
  assert.deepEqual([run(1, 1, { jobs: NO_MACHINE, rerun: byHand })].map((r) => [r.ran, r.already]), [[false, true]]);
  assert.throws(() => run(1, 1, { jobs: NO_MACHINE, rerun: () => { throw new Error('HTTP 403: Resource not accessible by integration'); } }), /403/, 'any other refusal still fails the run');
  assert.deepEqual(asked, [], 'neither refusal ran it again');
});

test('the workflow runs it after the suite fails, on every attempt but the last, with the right to run jobs again', () => {
  const wf = readFileSync(new URL('../.github/workflows/rerun-unstarted.yml', import.meta.url), 'utf8');
  assert.match(wf, /workflows: \[Tests, Windows\]/, 'the Windows run too, where the WSL job is');
  assert.match(wf, /conclusion == 'failure' && github\.event\.workflow_run\.run_attempt < 4/);
  assert.match(wf, /actions: write/);
  assert.match(wf, /node lib\/unstarted\.mjs/);
});

// The WSL job of 29 November 2026: Vampire/setup-wsl's apt could not reach Ubuntu's archive, before a step of ours ran.
const step = (name, conclusion) => ({ name, conclusion });
const WSL = { name: 'wsl', conclusion: 'failure', steps: [step('Set up job', 'success'), step('Run actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1', 'success'),
  step('Run Vampire/setup-wsl@4c48163d9f981914dd8caa0fc335fe19cca5bff4', 'failure'), step('Node in WSL', 'skipped')],
log: 'E: Failed to fetch http://archive.ubuntu.com/ubuntu/dists/noble-backports/InRelease  Connection failed [IP: 172.66.152.176 80]\n##[error]The process failed with exit code 100' };
const QUARTERS = [job('windows 1/4', 'success'), job('windows 2/4', 'success'), job('install', 'success')];

test('a job cut off from the internet while it was set up is run again', () => {
  assert.equal(inSetup(WSL), true);
  assert.equal(cutOff(WSL, WSL.log), true);
  assert.deepEqual(unstartedOnly([...QUARTERS, WSL]), { rerun: true, unstarted: [], unreachable: ['wsl'], failed: [] });
  const asked = [];
  assert.equal(run(7, 1, { jobs: [...QUARTERS, WSL], rerun: (id) => asked.push(id) }).ran, true);
  assert.equal(run(7, MAX_ATTEMPTS, { jobs: [...QUARTERS, WSL], rerun: (id) => asked.push(id), pause: () => {} }).ran, false, 'cut off on the last attempt stays red');
  assert.deepEqual(asked, [7]);
});

test('only the setup, and only the network: a step of ours that fails is a result, whatever its log says', () => {
  const ours = { ...WSL, steps: [step('Set up job', 'success'), step('Run Vampire/setup-wsl@4c48163d9f981914dd8caa0fc335fe19cca5bff4', 'success'), step('Node in WSL', 'failure')] };
  assert.equal(inSetup(ours), false, 'a run: step of ours');
  assert.equal(unstartedOnly([...QUARTERS, ours]).rerun, false);
  const broken = { ...WSL, log: 'E: Unable to locate package xz-utils' };
  assert.equal(cutOff(broken, broken.log), false, 'a setup that failed for its own reasons is a result too');
  assert.equal(unstartedOnly([...QUARTERS, broken]).rerun, false);
  assert.equal(unstartedOnly([...QUARTERS, WSL, job('windows 3/4', 'failure')]).rerun, false, 'never beside a job that ran and failed');
  for (const l of ['curl: (6) Could not resolve host: nodejs.org', 'npm error code ECONNRESET', 'npm error errno EAI_AGAIN', 'curl: (22) The requested URL returned error: 503']) {
    assert.equal(cutOff(WSL, l), true, l);
  }
});

test('the WSL job asks apt for nothing the image already has, and retries what it fetches', () => {
  const wf = readFileSync(new URL('../.github/workflows/windows.yml', import.meta.url), 'utf8');
  const wsl = wf.slice(wf.indexOf('\n  wsl:'));
  assert.doesNotMatch(wsl, /additional-packages:/, 'the action no longer runs apt on every run');
  assert.match(wsl, /command -v "\$c"/);
  assert.match(wsl, /azure\.archive\.ubuntu\.com/);
  assert.match(wsl, /Acquire::Retries=/);
  for (const c of wsl.match(/curl -fsSL[^\n]*nodejs\.org[^\n]*/g) ?? []) assert.match(c, /--retry \d+ --retry-all-errors/, c);
});

// 23 and 24 December 2026: the action that sets WSL up never ended, and the job was cancelled at its 20 minutes.
test('setting WSL up has five minutes and a second try, and the second try is the one that can fail the job', () => {
  const wf = readFileSync(new URL('../.github/workflows/windows.yml', import.meta.url), 'utf8');
  const wsl = wf.slice(wf.indexOf('\n  wsl:'));
  const tries = wsl.split(/\n      - uses: Vampire\/setup-wsl@[0-9a-f]{40}[^\n]*\n/).slice(1).map((x) => x.split(/\n      (?:- |# )/)[0]);
  assert.equal(tries.length, 2);
  for (const x of tries) { assert.match(x, /timeout-minutes: 5\n/); assert.match(x, /distribution: Ubuntu-24\.04/); }
  assert.match(tries[0], /id: wsl\n/);
  assert.match(tries[0], /continue-on-error: true\n/);
  assert.match(tries[1], /if: steps\.wsl\.outcome != 'success'\n/);
  assert.doesNotMatch(tries[1], /continue-on-error/, 'a second try that fails still fails the job');
  assert.equal(new Set(wsl.match(/Vampire\/setup-wsl@[0-9a-f]{40}/g)).size, 1, 'both tries use the same pinned action');
});

// 23 December 2026: the shortage of macOS machines outlasted the four tries, and two pull requests stayed red.
const NOW = new Date('2026-12-23T20:00:00Z');
const ago = (minutes) => new Date(NOW.getTime() - minutes * 60_000).toISOString();
const MAC = NO_MACHINE.map((j) => ({ ...j, labels: [j.name === 'playwright macos-latest' ? 'macos-latest' : 'ubuntu-latest'] }));
const RED = { status: 'completed', conclusion: 'failure', attempt: 4, createdAt: ago(300), updatedAt: ago(90) };

test('the sweep takes a run the four tries gave up on, and never one that ran and failed', () => {
  assert.equal(sweepVerdict(RED, MAC, new Set(), NOW).rerun, true);
  assert.equal(sweepVerdict(RED, [...MAC, job('suite 3/4', 'failure')], new Set(), NOW).rerun, false);
  for (const r of [{ status: 'in_progress', conclusion: null }, { conclusion: 'success' }, { conclusion: 'cancelled' }]) assert.equal(sweepVerdict({ ...RED, ...r }, MAC, new Set(), NOW).rerun, false);
  assert.equal(sweepVerdict({ ...RED, updatedAt: ago(PAUSE_MINUTES) }, MAC, new Set(), NOW).rerun, false, 'one the quick tries may still hold');
});

test('the sweep adds nothing to a queue already waiting for the same machines', () => {
  const waiting = waitingFor([{ status: 'queued', created_at: ago(12), labels: ['macos-latest'] }, { status: 'queued', created_at: ago(1), labels: ['ubuntu-latest'] },
    { status: 'completed', created_at: ago(60), labels: ['windows-latest'] }], NOW);
  assert.deepEqual([...waiting], ['macos-latest'], 'a job queued a moment ago is no shortage');
  assert.equal(sweepVerdict(RED, MAC, waiting, NOW).rerun, false);
  assert.equal(sweepVerdict(RED, MAC, new Set(['ubuntu-latest']), NOW).rerun, true, 'only the kind the lost job needs');
});

test('GitHub\'s own limits: 50 runs again within 30 days, spread so that they last', () => {
  const at = (attempt, hours, days = 1) => sweepVerdict({ ...RED, attempt, createdAt: ago(days * 1440), updatedAt: ago(hours * 60) }, MAC, new Set(), NOW);
  assert.equal(at(SLOW_AFTER - 1, 1).rerun, true);
  assert.equal(at(SLOW_AFTER, 1).rerun, false);
  assert.equal(at(SLOW_AFTER, 19).rerun, true);
  assert.equal(at(GITHUB_RERUNS, 19).rerun, true, 'attempt 51 is the fiftieth run again');
  assert.deepEqual([at(GITHUB_RERUNS + 1, 19).rerun, at(GITHUB_RERUNS + 1, 19).spent], [false, true]);
  assert.deepEqual([at(20, 19, 31).rerun, at(20, 19, 31).spent], [false, true]);
});

// GitHub as the sweep asks it: each pull request's newest run, and what is queued.
const github = (prs, main = null, queued = []) => (path) => {
  if (path.startsWith('pulls?')) return prs.map((p) => ({ number: p.number, draft: Boolean(p.draft), head: { sha: `sha${p.number}` } }));
  if (path.includes('/jobs?')) return { jobs: queued };
  if (path.startsWith('actions/runs?')) return { workflow_runs: queued.length && path.includes('status=queued') ? [{ id: 999 }] : [] };
  assert.match(path, /&per_page=1$/, 'only the newest run');
  if (path.includes('windows.yml')) return { workflow_runs: [] };
  if (path.includes('branch=main&event=push')) return { workflow_runs: main ? [main] : [] };
  const n = Number(path.match(/head_sha=sha(\d+)&event=pull_request/)[1]);
  const p = prs.find((o) => o.number === n);
  assert.ok(!p.draft, 'a draft is never asked about');
  return { workflow_runs: [{ id: n, name: 'Tests', status: 'completed', conclusion: 'failure', run_attempt: 4, created_at: ago(300), updated_at: ago(p.idle ?? 90) }] };
};

test('the sweep reads every open pull request that is no draft, and main, the longest waiting first', () => {
  const asked = [];
  const opts = { now: NOW, jobs: () => MAC, rerun: (id) => asked.push(id) };
  const main = { id: 500, name: 'Tests', status: 'completed', conclusion: 'failure', run_attempt: 4, created_at: ago(400), updated_at: ago(200) };
  assert.deepEqual(sweep({ ...opts, ask: github([{ number: 1 }, { number: 2, draft: true }, { number: 3, idle: 120 }], main) }).ran, [500, 3, 1]);
  assert.deepEqual(asked, [500, 3, 1]);
  const many = Array.from({ length: SWEEP_MOST + 2 }, (_, i) => ({ number: i + 1 }));
  assert.equal(sweep({ ...opts, ask: github(many) }).ran.length, SWEEP_MOST);
  assert.deepEqual(sweep({ ...opts, ask: github([{ number: 1 }], null, [{ status: 'queued', created_at: ago(9), labels: ['macos-latest'] }]) }).ran, []);
});

test('one run GitHub refuses costs the others nothing, and is said', () => {
  const refuse = (id) => { if (id === 1) throw new Error('HTTP 403'); if (id === 2) throw new Error('This workflow is already running'); };
  const got = sweep({ now: NOW, jobs: () => MAC, rerun: refuse, ask: github([{ number: 1 }, { number: 2 }, { number: 3 }]) });
  assert.deepEqual(got, { ran: [3], refused: [1] });
});

test('the sweep runs on a schedule, by hand and after a suite passes, one at a time', () => {
  const wf = readFileSync(new URL('../.github/workflows/rerun-unstarted.yml', import.meta.url), 'utf8');
  assert.match(wf, /schedule:\n\s+- cron: '\d+,\d+ \* \* \* \*'/);
  assert.match(wf, /^ {2}workflow_dispatch:/m);
  const job = wf.slice(wf.indexOf('\n  sweep:'));
  assert.match(job, /if: github\.event_name != 'workflow_run' \|\| github\.event\.workflow_run\.conclusion == 'success'/);
  assert.match(job, /concurrency:\n\s+group: rerun-unstarted-sweep/);
  assert.match(job, /actions: write\n\s+pull-requests: read/);
  assert.match(job, /node lib\/unstarted\.mjs sweep/);
});
