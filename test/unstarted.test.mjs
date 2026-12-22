// A suite run that failed only because a job never got a machine is run again, up to MAX_ATTEMPTS in all (unstarted.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { unstartedOnly, inSetup, cutOff, run, MAX_ATTEMPTS, PAUSE_MINUTES } from '../lib/unstarted.mjs';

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
