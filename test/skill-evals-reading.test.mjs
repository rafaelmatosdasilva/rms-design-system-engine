// test/skill-evals/reading.mjs - how a result is read, so a number means what it says. Four ways an evaluation
// lied to whoever read it, each learned the hard way and each a test here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, kindOf, engineFell, engineNeverStarted, unanswerable, leftOut, byTask, movedTasks, readingLine } from './skill-evals/reading.mjs';
import { DEV } from './skill-evals/tasks.mjs';
import { HELDOUT } from './skill-evals/heldout.mjs';

const runs = (task, pass, n = 3, kind) => Array.from({ length: n }, (_, i) => ({ task, run: i, pass: typeof pass === 'function' ? pass(i) : pass, ...(kind ? { kind } : {}) }));

test('a task guards something or measures something, and guarding is the default', () => {
  assert.deepEqual(KINDS, ['regression', 'capability']);
  assert.equal(kindOf({}), 'regression', 'a task with nothing said about it must always pass');
  assert.equal(kindOf({ kind: 'capability' }), 'capability');
  assert.equal(kindOf({ kind: 'whatever' }), 'regression', 'a word nobody defined is not a way out of passing');
  // Every task the engine ships with guards something it already does.
  for (const t of [...DEV, ...HELDOUT]) assert.equal(kindOf(t), 'regression', `${t.id} is not marked`);
});

test('a run that reached an engine that fell over is the engine\'s failure, not the agent\'s', () => {
  // The loud way: a stack.
  assert.match(engineFell({ engine: [{ command: 'rms --control-center', result: 'oops\n    at generateControlCenter (/x/control-center-gen.mjs:12:3)' }] }).said, /at generateControlCenter/);
  // The quiet way: a name that is not in scope, caught and printed as a note while the work never happened.
  const quiet = engineFell({ engine: [{ command: 'rms-design-system-engine --figma-edits', result: '❌ Figma edits not listed: cfg is not defined' }] });
  assert.equal(quiet.said, 'is not defined');
  assert.match(quiet.command, /--figma-edits/);
  // An engine that fails on purpose is the engine working: a difference found, a token missing, a refusal.
  assert.equal(engineFell({ engine: [{ command: 'rms', result: '❌ [13] Structure — chip is 36px, Figma says 32px' }] }), null);
  assert.equal(engineFell({ engine: [{ command: 'rms --refresh-figma', result: '❌ no Figma token: put it in .env' }] }), null);
  assert.equal(engineFell({}), null);
});

test('a run whose shell could not start the engine measured the machine, not the guide', () => {
  // 8 November: every run had lost node from its path, every call to the engine died in the shell, and a change of
  // fifteen guide lines scored 15 of 79 with nothing saying why. Both shells' wording, and the one from `exec`.
  const call = (result) => ({ command: 'node ~/.claude/skills/rms-design-system-engine/audit.mjs --component chip', result });
  for (const said of ['(eval):1: command not found: node', 'bash: node: command not found', 'exec: node: not found', 'env: node: No such file or directory']) {
    const never = engineNeverStarted({ engine: [call(said)] });
    assert.ok(never, `not seen: ${said}`);
    assert.match(never.command, /audit\.mjs/);
    assert.equal(never.calls, 1);
  }
  // One call that started says the runtime was there: whatever else went wrong is the run's own, and is scored.
  assert.equal(engineNeverStarted({ engine: [call('bash: node: command not found'), call('PARITY AUDIT · SCOPED TO: chip')] }), null);
  // A run that asked the engine nothing chose that, and is measured for it.
  assert.equal(engineNeverStarted({ engine: [] }), null);
  assert.equal(engineNeverStarted({}), null);
  // The engine's command missing is exactly what the no-engine side is there to measure: never this.
  assert.equal(engineNeverStarted({ engine: [{ command: 'rms-design-system-engine --audit', result: 'bash: rms-design-system-engine: command not found' }] }), null);
  // Nor is the engine saying something of its own that happens to carry the word.
  assert.equal(engineNeverStarted({ engine: [call('❌ no node_modules: run npm ci first')] }), null);
});

test('a verdict a rescore cannot see is left exactly as it was scored', () => {
  const spec = '.design-system-engine-out/specs/pill.spec.json';
  // The nine runs of 8 November: their checks read what the engine wrote, and no row of that day kept it. With no
  // `readPaths` the row cannot say whether the file was absent or never kept, so it is not scored again.
  assert.deepEqual(unanswerable({ files: { 'ds-config.json': '{}' } }, [spec, 'ds-config.json']), [spec]);
  // A row that kept it answers for it.
  assert.deepEqual(unanswerable({ files: { [spec]: '{"name":"pill"}' } }, [spec]), []);
  // A row that says its checks read it and kept nothing is vouching the file was not there: that scores as absent.
  assert.deepEqual(unanswerable({ files: {}, readPaths: [spec] }, [spec]), []);
  // But a path no check read when the run was scored is evidence this row never held, vouching or not.
  assert.deepEqual(unanswerable({ files: {}, readPaths: ['ds-config.json'] }, [spec]), [spec]);
  // A file the record cut to fit is there and is not what the run read.
  assert.deepEqual(unanswerable({ files: { [spec]: `{"name":"pi${leftOut(900)}` }, readPaths: [spec] }, [spec]), [spec]);
  // Nothing read, nothing to be blind to.
  assert.deepEqual(unanswerable({ files: {} }, []), []);
});

test('a count that moved by one is a task that passes sometimes, not a difference', () => {
  const before = [...runs('figma-roles', true), ...runs('new-ui-saved', true, 10)];
  // One run of ten: noise, and said to be noise.
  const nudged = [...runs('figma-roles', true), ...runs('new-ui-saved', (i) => i > 0, 10)];
  const r = movedTasks(before, nudged);
  assert.deepEqual(r.moved, []);
  assert.equal(r.noise, 1);
  assert.match(readingLine(before, nudged), /no task changed state; 1 run moved inside tasks that pass sometimes, which is noise, not a difference\./);
  // Every run of a task failing where every run passed: that is a difference, whatever the total says.
  const broke = [...runs('figma-roles', false), ...runs('new-ui-saved', true, 10)];
  assert.deepEqual(movedTasks(before, broke).moved.map((m) => `${m.task}:${m.way}:${m.from}→${m.to}`), ['figma-roles:broke:3/3→0/3']);
  assert.match(readingLine(before, broke), /went from passing every run to failing every run \(figma-roles\), 1 of them a regression that must never come back/);
  // And the other way round is worth saying too.
  assert.match(readingLine(broke, before), /went the other way \(figma-roles\)/);
  assert.equal(readingLine(before, before), 'no task changed state, and no run moved: the same result.');
});

test('a task only one side ran is named, never counted as a change', () => {
  const before = runs('old-task', true);
  const after = [...runs('old-task', true), ...runs('new-task', true)];
  const r = movedTasks(before, after);
  assert.deepEqual(r.newly, ['new-task']);
  assert.deepEqual(r.moved, []);
  assert.deepEqual(movedTasks(after, before).gone, ['new-task']);
  // Counting by task, with each task's kind kept.
  const t = byTask([...runs('a', true), ...runs('b', (i) => i < 1, 3, 'capability')]);
  assert.deepEqual([...t.values()].map((x) => `${x.task} ${x.pass}/${x.runs} ${x.kind}`), ['a 3/3 regression', 'b 1/3 capability']);
});

// And the entry a person reads: the two counts that are not failures, and the sentence that says what moved.
test('the RESULTS entry counts a fallen engine apart and says what actually changed', async () => {
  const { runStats, resultsEntry } = await import('./skill-evals/record.mjs');
  const row = (task, pass, run, extra = {}) => ({ task, run, pass, usage: { cost: 0.05, input: 120000 }, engineHash: 'abc1234', project: 'p1', ...extra });
  const beforeRows = [row('figma-roles', true, 0), row('figma-roles', true, 1), row('audit-chip', true, 0)];
  const afterRows = [row('figma-roles', false, 0, { fell: { said: 'is not defined', command: 'rms --figma-edits' } }), row('figma-roles', false, 1, { fell: { said: 'is not defined', command: 'rms --figma-edits' } }), row('audit-chip', true, 0)];
  const now = { 'claude-haiku-4-5-20251001': runStats(afterRows) }, before = { 'claude-haiku-4-5-20251001': runStats(beforeRows) };
  assert.equal(now['claude-haiku-4-5-20251001'].fell, 2);
  const entry = resultsEntry({ title: 't', what: 'something', guideSet: 'aaaaaaaaaaaa', now, before, name: 'rec' });
  assert.match(entry, /\| Runs that reached an engine that fell over \| 0 \| 2 \|/);
  assert.match(entry, /2 runs reached an engine that fell over .*this measures the engine, not the guide\. Fix it and measure again\./);
  assert.match(entry, /figma-roles/);
  // With nothing fallen, the row is not there at all: a count of zero is one more number to read past.
  const clean = resultsEntry({ title: 't', what: 'x', guideSet: 'a'.repeat(12), now: { m: runStats(beforeRows) }, before: {}, name: 'rec' });
  assert.doesNotMatch(clean, /fell over/);
});

// Found reading a measured arm: five runs of one task each ended in a raw stack out of the engine, all five scored
// green, and the arm read as perfect. A run the engine fell over in is never a pass, never an agent's miss, and every
// pass column says how many there were.
test('a run the engine fell over in never reads as a pass, in any tally', async () => {
  const { endedBy, passed, passCell } = await import('./skill-evals/reading.mjs');
  const fell = { said: 'is not defined', command: 'rms --prototype' };
  const arm = Array.from({ length: 5 }, (_, run) => ({ task: 'proto-form', run, pass: true, fell, usage: { cost: 0.1, input: 1000 }, engineHash: 'abc1234' }));
  assert.equal(endedBy(arm[0]), 'engine');
  assert.equal(endedBy({ limit: 'max turns' }), 'limit');
  assert.equal(endedBy({ error: 'x' }), 'error');
  assert.equal(endedBy({ pass: false }), 'finished');
  assert.equal(passed(arm[0]), false, 'green checks on a fallen engine are not a pass');
  assert.equal(passCell(arm), '0/5 · 5 engine faults');
  assert.equal(passCell([{ pass: true }, { pass: false }]), '1/2', 'nothing added when nothing fell');
  assert.equal(byTask(arm).get('proto-form').pass, 0);

  const { runStats, resultsEntry } = await import('./skill-evals/record.mjs');
  const s = runStats(arm);
  assert.equal(s.pass, 0);
  assert.deepEqual(s.failed, [], 'a fault is not listed among the agent\'s misses');
  const entry = resultsEntry({ title: 't', what: 'x', guideSet: 'a'.repeat(12), now: { m: s }, before: {}, name: 'rec' });
  assert.match(entry, /\| 0\/5 · 5 engine faults \|/);
  assert.doesNotMatch(entry, /every task passes/);
  assert.match(entry, /no run failed the agent, and 5 of 5 are not passes: the engine fell over in them/);

  const { summarize } = await import('./skill-evals/summarize.mjs');
  assert.match(await summarize([{ set: 'proto', model: 'claude-haiku-4-5-20251001', variant: 'cookbook', rows: arm }]), /0\/5 · 5 engine faults/);
  const { routeTable } = await import('./skill-evals/route-report.mjs');
  assert.match(routeTable({ shell: arm }), /\| 0\/5 · 5 engine faults \|/);

  const report = await import('./skill-evals/report.mjs');
  const A = report.byTask(arm.map((r) => ({ ...r, set: 'dev', fell: undefined }))), B = report.byTask(arm.map((r) => ({ ...r, set: 'dev' })));
  assert.equal(B['proto-form'].passes, 0);
  assert.match(report.table(A, B, 'a', 'b'), /\| 5\/5 \| 0\/5 · 5 engine faults \|/);
  assert.ok(report.decide(A, B).reasons.some((x) => /B: 5 runs reached an engine that fell over/.test(x)), 'nothing is adopted on a fallen engine');
});

test('a resume with nothing left to run says no runner changed', async () => {
  const { cliChange } = await import('./skill-evals/lib.mjs');
  assert.equal(cliChange([], [{ cli: { version: '2.1.330', skills: ['a'] }, runner: 'cli' }]), null);
});
