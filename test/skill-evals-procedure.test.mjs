// test/skill-evals/procedure.mjs - what following the guide cost a run before it did anything.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { procedureCost, procedureSummary, procedureLines, shellReads, shortPath } from './skill-evals/procedure.mjs';

// A transcript as the runner keeps it: assistant messages with their usage and tool calls, and the answers.
let n = 0;
const say = (input, ...calls) => ({ type: 'assistant', message: { id: `m${++n}`, usage: { input_tokens: 10, cache_read_input_tokens: input - 10 }, content: calls.map(([name, inp]) => ({ type: 'tool_use', id: `t${++n}`, name, input: inp })) } });
const answer = (ev, text) => ({ type: 'user', message: { content: ev.message.content.map((c) => ({ type: 'tool_result', tool_use_id: c.id, content: text })) } });
const P = '/private/var/folders/x/T/skill-eval-Ab12/';
const E = '/opt/agent/.claude/skills/rms-design-system-engine/';

test('a shell command\'s reads are the files it names, and a path is the project\'s or the engine\'s', () => {
  assert.deepEqual(shellReads('cat src/theme.css && head -n 40 "docs/a b.md" | grep x'), ['src/theme.css', 'docs/a b.md']);
  assert.deepEqual(shellReads("sed -n '1,80p' cookbook/prototype.md"), ['cookbook/prototype.md']);
  assert.deepEqual(shellReads('node audit.mjs --summary'), []);
  assert.equal(shortPath(`${P}src/theme.css`), 'src/theme.css');
  assert.equal(shortPath(`${E}cookbook/prototype.md`), '<engine>/cookbook/prototype.md');
  assert.equal(shortPath('D:\\a\\_temp\\skill-eval-9z\\src\\a.css'), 'src/a.css');
});

test('what a run read before its first write, how far in it came, and what it read twice', () => {
  const a = say(40000, ['Skill', { skill: 'rms-design-system-engine' }]);
  const b = say(50000, ['Read', { file_path: `${E}cookbook/prototype.md` }], ['Bash', { command: `cat ${P}src/theme.css` }]);
  const c = say(60000, ['Read', { file_path: `${E}cookbook/prototype.md` }]);
  const d = say(70000, ['Edit', { file_path: `${P}src/App.jsx` }]);
  const e = say(80000, ['Bash', { command: 'node audit.mjs --check-ui x.json 2>&1' }]);
  const cost = procedureCost([a, answer(a, 'x'.repeat(2048)), b, answer(b, 'y'.repeat(1024)), c, answer(c, 'y'.repeat(1024)), d, answer(d, 'ok'), e, answer(e, 'ok')]);
  assert.equal(cost.startTokens, 40000);
  assert.equal(cost.calls, 6);
  assert.equal(cost.firstWrite, 5);
  assert.equal(cost.beforeWrite.calls, 4);
  assert.equal(cost.beforeWrite.reads, 4);
  assert.deepEqual(cost.beforeWrite.guideReads, ['<engine>/rms-design-system-engine.md', '<engine>/cookbook/prototype.md']);
  assert.equal(cost.beforeWrite.guideBytes, 2048 + 1024 + 1024);
  assert.equal(cost.beforeWrite.tokens, 40000 + 50000 + 60000 + 70000);
  assert.deepEqual(cost.readTwice, ['<engine>/cookbook/prototype.md']);
});

test('a write through the shell is a write, a stream sent to /dev/null is not, and a run that writes nothing is measured to its end', () => {
  const r = say(1000, ['Bash', { command: 'node audit.mjs > /dev/null 2>&1' }]);
  const w = say(2000, ['Bash', { command: 'echo "{}" > prototypes/home.json' }]);
  assert.equal(procedureCost([r, w]).firstWrite, 2);
  const only = procedureCost([r]);
  assert.equal(only.firstWrite, null);
  assert.equal(only.beforeWrite.tokens, 1000);
  // A message streamed in two parts carries its usage twice: counted once.
  const part = say(5000, ['Read', { file_path: 'a' }]);
  assert.equal(procedureCost([part, { ...part, message: { ...part.message, content: [] } }]).beforeWrite.tokens, 5000);
});

test('the summary is per model, over the rows that carry the measure, and says it', () => {
  const p = (calls, firstWrite, twice = []) => ({ startTokens: 40000, calls: 9, firstWrite, beforeWrite: { calls, reads: 2, guideReads: [], bytes: 0, guideBytes: 3072, tokens: calls * 1000 }, readTwice: twice });
  const rows = [
    { model: 'm1', procedure: p(4, 5, ['src/theme.css']) }, { model: 'm1', procedure: p(6, 7) }, { model: 'm1', procedure: p(9, null) },
    { model: 'm1' },   // an older row, without the measure
  ];
  const s = procedureSummary(rows);
  assert.deepEqual(s.m1, { runs: 3, startTokens: 40000, wrote: 2, callsBefore: 5, tokensBefore: 5000, guideBytesBefore: 3072, readTwiceRuns: 1, readTwice: [['src/theme.css', 1]] });
  assert.equal(procedureLines(s)[0], 'm1: 40,000 input tokens handed over before the first call · the first write came at call 5 (median of the 2 runs that wrote), 5,000 input tokens in · 3.0 KB of the guide read before it · 1 of 3 runs read a file twice (src/theme.css ×1)');
  assert.match(procedureLines(procedureSummary([{ model: 'm2', procedure: p(3, null) }]))[0], /no run wrote anything/);
});

// When the agent's model changes, the guidance that stopped working is named by the recipe it follows, never left
// as a pass count that moved.
test('a model change lists the guidance that stopped working, by recipe, with faults counted on neither side', async () => {
  const { modelChange, modelChangeLines, recipesOf } = await import('./skill-evals/model-change.mjs');
  const row = (model, task, run, pass, extra = {}) => ({ model, task, run, pass, checks: pass ? [] : [{ name: 'the audit ran on the component', ok: false }], ...extra });
  const old = 'claude-haiku-4-5-20251001', neu = 'claude-haiku-5-5';
  const before = [0, 1, 2].flatMap((i) => [row(old, 'audit-chip', i, true), row(old, 'accept-radius', i, i > 0), row(old, 'toggle-note', i, true)]);
  const after = [0, 1, 2].flatMap((i) => [row(neu, 'audit-chip', i, i !== 1), row(neu, 'accept-radius', i, true), row(neu, 'toggle-note', i, true, i === 0 ? { fell: { said: 'is not defined', command: 'rms' } } : {})]);
  const recipes = { 'audit-chip': 'audit-component', 'accept-radius': 'accept-debt', 'toggle-note': 'a11y-notes' };
  const c = modelChange(before, after, recipes);
  assert.deepEqual(c.stopped.map((s) => `${s.recipe} ${s.task} ${s.from}→${s.to}`), ['audit-component audit-chip 3/3→2/3']);
  assert.deepEqual(c.started.map((s) => s.task), ['accept-radius']);
  assert.deepEqual(c.faults, { before: 0, after: 1 });
  const text = modelChangeLines(c).join('\n');
  assert.match(text, /claude-haiku-4-5-20251001 to claude-haiku-5-5/);
  assert.match(text, /Guidance that stopped working \(1 task\):\n {2}audit-component\n {4}audit-chip: 3\/3 → 2\/3 · fails the audit ran on the component \(1\)/);
  assert.match(text, /1 run reached an engine that fell over/);
  assert.doesNotMatch(text, /toggle-note/, 'a task whose only miss was the engine falling over did not stop working');
  // The recipe is asked of the router, as a run is handed it.
  assert.deepEqual(await recipesOf([{ id: 'x', prompt: 'audit the chip' }]), { x: 'audit-component' });
});

// What each recipe is worth: its tasks run without it and read beside the whole guide's record.
test('a recipe taken out reads as earning its place, adding nothing measured, or saving reading', async () => {
  const { cutRecipe, pruneVerdicts, pruneLines } = await import('./skill-evals/prune.mjs');
  assert.equal(cutRecipe('# Accept a difference as debt\n\n1. Run the audit.\n2. Ask.\n'), '# Accept a difference as debt\n');
  const row = (task, pass, input, extra = {}) => ({ task, pass, usage: { input }, ...extra });
  const record = [row('accept-radius', true, 80000), row('accept-radius', true, 80000), row('toggle-note', true, 60000), row('visual-howto', true, 50000)];
  const v = pruneVerdicts({
    'accept-debt': { tasks: ['accept-radius'], rows: [row('accept-radius', false, 90000), row('accept-radius', true, 85000)] },
    'a11y-notes': { tasks: ['toggle-note'], rows: [row('toggle-note', true, 61000), row('toggle-note', true, 59000, { fell: { said: 'x', command: 'rms' } })] },
    'visual-diff': { tasks: ['visual-howto'], rows: [row('visual-howto', true, 90000)] },
  }, record);
  assert.deepEqual(Object.fromEntries(v.map((x) => [x.recipe, x.verdict])), { 'accept-debt': 'earns', 'a11y-notes': 'adds nothing measured', 'visual-diff': 'costs reading' });
  const a11y = v.find((x) => x.recipe === 'a11y-notes');
  assert.deepEqual([a11y.without.pass, a11y.without.runs, a11y.without.fell], [1, 1, 1], 'a fallen engine counts on neither side');
  assert.match(pruneLines(v).join('\n'), /\| `a11y-notes` \| `toggle-note` \| 1\/1 \| 1\/1 · 1 engine fault \| 60k → 61k \| adds nothing measured \|/);
});
