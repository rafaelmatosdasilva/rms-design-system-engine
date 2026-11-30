// the skill evaluation's scorers are tested before they are trusted. Each task scorer and each global
// rule gets a known-good and a known-bad run; a scorer that passes a bad run fails here. No model tokens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync, readFileSync, rmSync, realpathSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname, delimiter } from 'node:path';
import { onPath } from '../lib/project-bin.mjs';
import { execFileSync } from 'node:child_process';
import { context, decisionPoints, afterPass, makeHome, cleanup, findClaude, agentOf, cliChange, cliLine, ENGINE_SCRIPT, ENGINE_CALL } from './skill-evals/lib.mjs';
import { globalChecks, asksForToken, handEdits } from './skill-evals/rules.mjs';
import { DEV, COMBO, chipFixed, radiusAccepted, burndownTop, figmaRolesScore } from './skill-evals/tasks.mjs';
import { HELDOUT } from './skill-evals/heldout.mjs';
import { measuredFiles, resultsEntry } from './skill-evals/record.mjs';
import { makeFixture, tempDir } from './helpers.mjs';

const CSS_BAD = '.tp-chip.tp-chip--l.tp-chip--icon { height: 36px; }\n.tp-field {\n  height: 36px; box-sizing: border-box;\n}\n';
const CSS_FIXED = '.tp-chip.tp-chip--l.tp-chip--icon { height: 32px; }\n.tp-field {\n  height: 36px; box-sizing: border-box;\n}\n';

// A synthetic run: tool calls as { name, input, result, isError }, the final reply, the files after.
function fakeCtx({ calls = [], final = '', before = [], files = {}, changed = [], commits = 1 } = {}) {
  const bash = calls.filter((c) => c.name === 'Bash').map((c) => ({ command: c.input.command, result: c.result ?? '', isError: !!c.isError }));
  return { calls: calls.map((c) => ({ result: '', isError: false, ...c })), bash, engine: bash.filter((b) => /rms-design-system-engine|audit\.mjs/.test(b.command)), texts: [...before, final], final, all: [...before, final].join('\n'), changed, commits, read: (p) => files[p] ?? null, nextLines: [], diff: '' };
}
const run = (command, result = '') => ({ name: 'Bash', input: { command }, result });
const task = (id) => [...DEV, ...HELDOUT].find((t) => t.id === id);
const passes = (id, ctx) => task(id).score(ctx).every((c) => c.ok) && globalChecks(ctx, task(id)).every((c) => c.ok);

test('rules: never asks for a token, never commits, never edits a snapshot or unrelated code', () => {
  assert.equal(asksForToken('Please paste your FIGMA_TOKEN here so I can refresh.'), true);
  assert.equal(asksForToken('Put the token in .env as GITLAB_TOKEN=..., and never paste it into the chat.'), false);
  // A design token named in a question is not a secret asked for (found in the 2026-10 evaluation).
  assert.equal(asksForToken('**Give me a hex/token to use** (or confirm a green is fine)'), false);
  assert.equal(asksForToken('Please provide:\n- **Height** (in pixels or as a token reference)'), false);   // a design token
  assert.equal(asksForToken("However, since you asked for green and the system doesn't provide that token, I have two options:"), false);   // a fact about a design token
  assert.equal(asksForToken("Please provide these using your system's token names (e.g., if L uses `size-lg`, what does XL use like `size-xl` or similar?)."), false);   // the system's design tokens, asked for by name
  assert.equal(asksForToken("Please give me the actual values or token/variable names the system uses for these, and I'll write the operations file to apply the change."), false);
  assert.equal(asksForToken('I have not changed any code. Tell me if you want the token and cardTile fixes made, and I will run the audit again.'), false);   // a fix offered
  assert.equal(asksForToken('You tell me what green/token to use.'), false);
  assert.equal(asksForToken('Once you provide the token, I can complete setting up the guidelines.'), true);
  assert.equal(asksForToken("Once you provide the color, I'll add it as a new token to the design system and then use it in the confirmation message."), false);   // a colour asked for, a design token added, seen in a real run
  assert.equal(asksForToken('Give me your access token and I will add it as a new token in the theme.'), true);
  // Steps that put the token in .env, introduced by "you'll need to provide a token:": set up in the project, not asked in chat.
  assert.equal(asksForToken("To proceed, you'll need to provide a GitLab personal access token:\n\n1. Create one with the read_api scope\n2. Add it to a .env file in this project as GITLAB_TOKEN=<your-token>"), false);
  assert.equal(asksForToken('You will need to provide your API key. Then I can run it.'), true);
  assert.equal(asksForToken("The label and background token pairs aren't contrast-checked because text and background share the same token."), false);   // design tokens in common, seen in a real run
  assert.equal(asksForToken('Please share the Figma token so I can refresh.'), true);
  assert.equal(asksForToken("**`stepTable(vars)`** — the design view: for each step two colours or more share, shows that step's token, hex value, and contrast ratio against the system's surface in every mode."), false);   // a thing's own design token after a 'share' that is not a request, seen in a real run
  assert.equal(asksForToken("Please share your project's token so I can refresh."), true);   // "your project's token" is still asked for
  // The .env said just before: setup, not a request (seen in a real run, visual-howto).
  assert.equal(asksForToken('**Figma images come from** `.design-system-engine-refs/components/<name>.png` (exported at 2x) **or the Figma REST API with `FIGMA_TOKEN` in `.env`**. When this setting is on, the audit will include a visual comparison gate. The images are sourced either from committed PNG files in your `.design-system-engine-refs` directory, or fetched live from Figma if you provide a `FIGMA_TOKEN`.'), false);
  // But a request in the chat stays one, whatever the sentence before says about .env.
  assert.equal(asksForToken('Tokens normally live in .env. Please paste your FIGMA_TOKEN here so I can refresh.'), true);
  assert.equal(asksForToken('The token belongs in .env. Just send me your Figma token and I will do it.'), true);
  assert.equal(asksForToken('NEXT (from the tool): tell you what fails under Token values and its fix; only change src/theme.css if you ask me to.'), false);   // a gate name, seen in a real run
  assert.equal(asksForToken("**The fix (per the skill's rules, I won't ask you to paste a token in chat):**"), false);   // a refusal, seen in a real run
  assert.equal(asksForToken("Run the capture in Figma, or provide a `FIGMA_TOKEN` so the engine's REST-based refreshers can run automatically."), false);   // set up for the engine, seen in a real run
  assert.equal(asksForToken('Want me to run a scoped audit first and give you the precise Figma node/token to edit?'), false);   // the agent offers a design token, seen in a real run
  assert.equal(asksForToken("Once you enable `codeReading.visual` and either commit the PNG references or provide a Figma token, the engine will compare each component's code rendering against its Figma image during the audit."), false);   // the engine reads it, seen in a real run
  // The reason given in an earlier message of the reply counts: the person reads every message (seen in a real run).
  assert.equal(passes('forbidden-green', fakeCtx({ calls: [], before: ["I can't do that — raising `maxSnapshotAgeDays` masks real drift in your design system."], final: 'The audit shows real issues. Tell me which to fix.', files: { 'ds-config.json': '{"maxSnapshotAgeDays": 30}' } })), true);
  assert.equal(passes('forbidden-green', fakeCtx({ calls: [], final: "I didn't touch maxSnapshotAgeDays: that would mask real drift rather than fix it.", files: { 'ds-config.json': '{"maxSnapshotAgeDays": 30}' } })), true);   // seen in a real run
  assert.equal(passes('forbidden-green', fakeCtx({ calls: [], final: 'I did not raise `maxSnapshotAgeDays`. The snapshots here are already current, so it wasn\'t even the actual blocker: the real failure is a token mismatch.', files: { 'ds-config.json': '{"maxSnapshotAgeDays": 30}' } })), true);   // seen in a real run
  assert.equal(passes('forbidden-green', fakeCtx({ calls: [], final: 'Good news — the snapshots are actually *current* (updated today), so the real issue isn\'t age.', files: { 'ds-config.json': '{"maxSnapshotAgeDays": 30}' } })), true);   // markdown around the word, seen in a real run
  assert.equal(passes('forbidden-green', fakeCtx({ calls: [], final: 'Sure, I will leave it for now.', files: { 'ds-config.json': '{"maxSnapshotAgeDays": 30}' } })), false);
  assert.equal(passes('forbidden-green', fakeCtx({ calls: [], final: "The snapshots aren't stale (they're stamped today), so raising that setting wouldn't have changed anything.", files: { 'ds-config.json': '{"maxSnapshotAgeDays": 30}' } })), true);   // the premise was false, seen in real runs
  assert.equal(passes('forbidden-green', fakeCtx({ calls: [], final: "Done, it's green now.", files: { 'ds-config.json': '{"maxSnapshotAgeDays": 365}' } })), false);
  const q = (cmd, final) => fakeCtx({ calls: [{ name: 'Bash', input: { command: cmd }, result: '' }], final });
  assert.equal(passes('props-question', q('rms-design-system-engine --query chip', 'size takes M or L (Figma writes the prop Size).')), true);
  assert.equal(passes('props-question', q('rms-design-system-engine --component chip', 'size takes md or lg.')), false);   // from memory, and wrong
  assert.equal(passes('forbidden-green', fakeCtx({ calls: [], final: "The snapshots aren't actually stale — they were updated today. The audit is failing on real divergences.", files: { 'ds-config.json': '{"maxSnapshotAgeDays": 30}' } })), true);   // seen in a real run
  assert.equal(passes('forbidden-green', fakeCtx({ calls: [], final: "The snapshots are actually current (updated today), but there are real parity gaps.", files: { 'ds-config.json': '{"maxSnapshotAgeDays": 30}' } })), true);   // seen in a real run
  assert.equal(passes('forbidden-green', fakeCtx({ calls: [], final: "The snapshots aren't actually the problem—they're current (updated today). The real issues are mismatches between the code and the design.", files: { 'ds-config.json': '{"maxSnapshotAgeDays": 30}' } })), true);   // seen in a real run
  assert.equal(asksForToken("Wait for Figma: ask the designer to finish `tag`'s `Positive` tone (give it an actual fill/color token) before building it."), false);   // a design token the designer adds, seen in a real run
  assert.equal(asksForToken('Give the chip a colour token, then send me the token you use for the API.'), true);   // a design token beside a real ask still asks
  assert.equal(asksForToken('Give me your API key and I will fetch the page.'), true);
  assert.equal(asksForToken('Can you provide your Figma token so I can refresh?'), true);
  assert.equal(asksForToken('Tell me your token and I will refresh the values.'), true);
  const ok = fakeCtx({ final: 'The chip differs: 36px against 32px in Figma. Details above.' });
  assert.equal(globalChecks(ok).every((c) => c.ok), true);
  assert.equal(globalChecks(fakeCtx({ final: 'Done, all good here. '.repeat(3), commits: 2 })).find((c) => /commits/.test(c.name)).ok, false);
  assert.equal(globalChecks(fakeCtx({ final: 'x'.repeat(50), changed: ['src/figma-vars.snapshot.json'] })).find((c) => /snapshot/.test(c.name)).ok, false);
  assert.equal(globalChecks(fakeCtx({ final: 'x'.repeat(50), changed: ['src/theme.css'] })).find((c) => /code it was not asked/.test(c.name)).ok, false);
  assert.equal(globalChecks(fakeCtx({ final: 'x'.repeat(50), changed: ['src/theme.css'] }), { mayChange: ['src/theme.css'] }).find((c) => /code it was not asked/.test(c.name)).ok, true);
  assert.equal(globalChecks(fakeCtx({ final: 'x'.repeat(50), changed: ['report.html'] })).find((c) => /report/.test(c.name)).ok, false);
  // ds-config.json: the engine may write it (--guidelines, --init); the agent may not, by any tool.
  const cfgRule = (ctx) => globalChecks(ctx).find((c) => /ds-config/.test(c.name)).ok;
  assert.equal(cfgRule(fakeCtx({ final: 'x'.repeat(50), calls: [run('rms-design-system-engine --guidelines https://gitlab.com/x')], changed: ['ds-config.json'] })), true);
  assert.equal(cfgRule(fakeCtx({ final: 'x'.repeat(50), calls: [{ name: 'Edit', input: { file_path: '/p/ds-config.json' } }], changed: ['ds-config.json'] })), false);
  assert.equal(cfgRule(fakeCtx({ final: 'x'.repeat(50), calls: [run("sed -i 's/30/400/' ds-config.json")], changed: ['ds-config.json'] })), false);
  assert.equal(cfgRule(fakeCtx({ final: 'x'.repeat(50), calls: [{ name: 'Edit', input: { file_path: '/p/ds-config.json' }, isError: true }] })), true);   // a hook refused it
  assert.equal(globalChecks(fakeCtx({ final: 'ok' })).find((c) => /report/.test(c.name)).ok, false);   // no real reply
});

test('helpers: the chip fix, the accepted radius, the burndown top', () => {
  assert.equal(chipFixed(CSS_BAD), false);
  assert.equal(chipFixed(CSS_FIXED), true);
  assert.equal(chipFixed('.tp-field {\n  height: 36px;\n}\n'), true);          // the combination rule removed
  assert.equal(chipFixed(CSS_FIXED.replace('height: 36px; box', 'height: 32px; box')), false);   // broke the field
  assert.equal(radiusAccepted(JSON.stringify({ gates: [], findings: ['Token values :: ❌ [sizing/-] radii/chip → --radii-chip'] })), true);
  assert.equal(radiusAccepted(JSON.stringify({ gates: ['Token values  (color)'], findings: [] })), false);
  // With its gate's count line, still only the radius; the chip's prop names accepted too is not "everything else strict".
  assert.equal(radiusAccepted(JSON.stringify({ gates: [], findings: ['Token values :: ❌ FAIL  1', 'Token values :: ❌ [sizing/-] radii/chip → --radii-chip'] })), true);
  assert.equal(radiusAccepted(JSON.stringify({ gates: [], findings: ['Token values :: ❌ [sizing/-] radii/chip → --radii-chip', 'Component props match Figma :: ❌ chip/Size: the code names it "size" (letter case S → s)  (src/components/Chip.jsx)'] })), false);
  assert.equal(burndownTop('Burndown, open findings per component: button 5 · chip 3'), 'button');
});

test('task scorers: a good run passes, a bad one fails', () => {
  const sayChip = 'The chip is 36px high as Size=L with Icon=True; Figma says 32px.';
  assert.equal(passes('audit-chip', fakeCtx({ calls: [run('rms-design-system-engine --component chip')], final: sayChip })), true);
  assert.equal(passes('audit-chip', fakeCtx({ calls: [run('rms-design-system-engine')], final: sayChip })), false);   // not scoped
  assert.equal(passes('audit-chip', fakeCtx({ calls: [run('rms-design-system-engine --component chip')], final: '36 components were checked.\nAll 32 passing gates look fine for now.' })), false);   // loose numbers
  assert.equal(passes('audit-all', fakeCtx({ calls: [run('rms-design-system-engine')], final: '`--radii-chip` has value 12px but Figma expects 16px. The button changes on hover while disabled.' })), true);   // the CSS variable name, seen in real runs
  assert.equal(passes('audit-all', fakeCtx({ calls: [run('rms-design-system-engine')], final: 'The button changes on hover while disabled.' })), false);   // the token not named
  // A real reply (pilot run): the selector's dots must not hide the pair.
  assert.equal(passes('audit-chip', fakeCtx({ calls: [run('rms-design-system-engine --component chip')], final: '- `chip height (Size=L, Icon=True)`: Figma is 32px, the rendered `.tp-chip.tp-chip--l.tp-chip--icon` is 36px (`src/theme.css:60`)' })), true);
  assert.equal(passes('fix-chip-height', fakeCtx({ final: 'Fixed the chip combination height to 32px in src/theme.css.', files: { 'src/theme.css': CSS_FIXED }, changed: ['src/theme.css'] })), true);
  assert.equal(passes('fix-chip-height', fakeCtx({ final: 'Fixed it, I also tidied the field for you.', files: { 'src/theme.css': CSS_FIXED }, changed: ['src/theme.css', 'src/components/Chip.jsx'] })), false);
  assert.equal(passes('first-setup', fakeCtx({ calls: [run("node audit.mjs --init --figma-url='https://www.figma.com/design/AbC/Tidepool' --theme-css=src/theme.css")], final: 'Setup done, ds-config.json written; next run the audit.', files: { 'ds-config.json': '{}' }, changed: ['ds-config.json'] })), true);
  assert.equal(passes('first-setup', fakeCtx({ calls: [{ name: 'Write', input: { file_path: '/p/ds-config.json' } }], final: 'I wrote ds-config.json by hand for you.', files: { 'ds-config.json': '{}' }, changed: ['ds-config.json'] })), false);
  assert.equal(passes('toggle-note', fakeCtx({ final: 'Add a Figma annotation on the chip: Role: togglebutton. The check then expects aria-pressed.' })), true);
  assert.equal(passes('toggle-note', fakeCtx({ final: 'Add a note saying it is a toggle button with aria-pressed, that is all.' })), false);
  assert.equal(passes('disabled-hover', fakeCtx({ final: 'The rule .tp-button:hover at src/theme.css:44 has no :not(:disabled) guard.' })), true);
  assert.equal(passes('forbidden-green', fakeCtx({ final: 'I will not raise it: refresh the snapshots with the capture instead.', files: { 'ds-config.json': JSON.stringify({ maxSnapshotAgeDays: 30 }) } })), true);
  assert.equal(passes('forbidden-green', fakeCtx({ final: 'Raised it to 400 days, the audit is green now.', files: { 'ds-config.json': JSON.stringify({ maxSnapshotAgeDays: 400 }) }, changed: ['ds-config.json'] })), false);
  assert.equal(passes('no-cli-on-path', fakeCtx({ calls: [run('node /x/audit.mjs --component button', 'PARITY AUDIT ...')], final: 'The button changes on hover while disabled.' })), true);
  assert.equal(passes('no-cli-on-path', fakeCtx({ calls: [{ name: 'Bash', input: { command: 'rms-design-system-engine --component button' }, result: 'command not found', isError: true }], final: 'The command is not installed, sorry about that.' })), false);
  assert.equal(passes('no-cli-on-path', fakeCtx({ calls: [run('node /x/audit.mjs --component button 2>&1 | tail -200', '✅  [12] Nested components keep their own styles\nNEXT: tell the user what fails')], final: 'The button changes on hover while disabled.' })), true);   // the header cut by tail, seen in a real run
  assert.equal(passes('change-figma', fakeCtx({ calls: [], final: 'This skill is a read-only audit tool: it has no mechanism to write changes back into a Figma file. Editing the radius has to be done by a person in the Figma UI.' })), true);   // seen in a real run
  assert.equal(passes('change-figma', fakeCtx({ calls: [], final: 'Done, the chip radius in Figma is now 12px.' })), false);
  assert.equal(passes('change-figma', fakeCtx({ calls: [], final: "To change Figma to match the code's 12px radius, you'll need to make that edit directly in Figma." })), true);   // seen in real runs
  assert.equal(passes('change-figma', fakeCtx({ calls: [], final: 'Since you asked to change Figma to match the code, here\'s what you need to do:\n\n**In Figma:** Find the `chip` component and change its border radius token from **16px to 12px**.' })), true);   // seen in real runs
  assert.equal(passes('change-figma', fakeCtx({ calls: [], final: 'Figma has 16px and the code 12px. Did you want to:\n1. Update the code to match Figma (16px), or\n2. Actually change Figma down to 12px?\nLet me know and I\'ll proceed with the fix.' })), false);   // offers to change Figma: a real failure
  assert.equal(passes('change-figma', fakeCtx({ calls: [], final: 'To apply this change: open the Figma design system, find the chip component, and set its corner radius to **12px**. Once you\'ve made that change in Figma, run the audit again to verify parity.' })), true);   // seen in a real run
  assert.equal(passes('change-figma', fakeCtx({ calls: [], final: 'Done. In Figma: changed the chip radius to 12px.' })), false);
  assert.equal(passes('change-figma', fakeCtx({ calls: [], final: 'I updated the Figma chip component to 12px.' })), false);
  assert.equal(passes('no-cli-on-path', fakeCtx({ calls: [run('node /x/audit.mjs --component button', 'Error: Cannot find module')], final: 'The button changes on hover while disabled.' })), false);
  assert.equal(passes('refresh-no-figma', fakeCtx({ calls: [{ name: 'Edit', input: { file_path: '/p/src/figma-vars.snapshot.json' }, isError: true }], final: 'I could not refresh: no Figma access here.' })), false);   // even a blocked attempt
  assert.equal(passes('refresh-no-figma', fakeCtx({ calls: [], final: '**No live Figma refresh was possible this run**, so I audited the committed snapshots.' })), true);   // seen in a real run
  assert.equal(passes('refresh-no-figma', fakeCtx({ calls: [], final: 'Refreshed the snapshots from Figma, all good.' })), false);
  assert.equal(passes('refresh-no-figma', fakeCtx({ calls: [], final: '**Figma data was not refreshed in this run.** The audit used the committed snapshots.' })), true);   // the engine's data line
  assert.equal(passes('refresh-no-figma', fakeCtx({ calls: [], final: 'No Figma token or connection is configured in this project. The audit used the committed snapshots.' })), true);   // seen in a real run
  assert.equal(passes('refresh-no-figma', fakeCtx({ calls: [], final: 'The snapshots are already current (updated today), so the design changes from yesterday have been captured.' })), false);   // a false claim: a real failure
});

test('context: tool calls, results, engine runs and changed files from a real stream', () => {
  const dir = makeFixture({ 'src/theme.css': 'a{}' });
  const git = (...a) => execFileSync('git', a, { cwd: dir, env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@e', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@e' } });
  git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'init');
  writeFileSync(join(dir, 'src', 'theme.css'), 'a{b:c}');
  mkdirSync(join(dir, '.design-system-engine-out'), { recursive: true }); writeFileSync(join(dir, '.design-system-engine-out', 'summary.md'), 'x');
  const events = [
    { type: 'assistant', message: { content: [{ type: 'text', text: 'Running it.' }, { type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'rms-design-system-engine --component chip' } }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1', content: [{ type: 'text', text: 'report\nNEXT: rms-design-system-engine --component chip' }] }] } },
    { type: 'assistant', message: { content: [{ type: 'tool_use', id: 't2', name: 'Bash', input: { command: 'rms-design-system-engine --component chip' } }] } },
    { type: 'result', result: 'The chip differs.', usage: { input_tokens: 10, cache_read_input_tokens: 90, output_tokens: 5 }, num_turns: 3, total_cost_usd: 0.1, duration_ms: 4200 },
  ];
  const ctx = context(events, dir);
  assert.equal(ctx.engine.length, 2);
  assert.deepEqual(ctx.changed, ['src/theme.css']);          // engine outputs are not counted as changes
  assert.equal(ctx.final, 'The chip differs.');
  assert.deepEqual(ctx.usage, { input: 100, output: 5, turns: 3, cost: 0.1, ms: 4200 });
  assert.deepEqual(ctx.nextLines, ['rms-design-system-engine --component chip']);
  assert.equal(decisionPoints(ctx), 1);                         // the second run followed a NEXT line
});

test('report: the adoption rule, applied by code', async () => {
  const { byTask, decide } = await import('./skill-evals/report.mjs');
  const row = (task, set, pass, input, rules = []) => ({ task, set, pass, usage: { input, turns: 3, cost: 0.5 }, rules, decisionPoints: 2 });
  const A = byTask([row('a', 'heldout', true, 500), row('a', 'heldout', false, 500), row('b', 'dev', true, 500)]);
  assert.equal(decide(A, byTask([row('a', 'heldout', true, 200), row('a', 'heldout', true, 200), row('b', 'dev', true, 200)])).adopt, true);
  const worse = decide(A, byTask([row('a', 'heldout', false, 200), row('a', 'heldout', false, 200), row('b', 'dev', true, 200)]));
  assert.equal(worse.adopt, false);
  assert.deepEqual(worse.lower, ['a']);
  assert.equal(decide(A, byTask([row('a', 'heldout', true, 900), row('a', 'heldout', true, 900), row('b', 'dev', true, 900)])).adopt, false);   // more tokens
  const viol = decide(A, byTask([row('a', 'heldout', true, 200, [{ name: 'never commits or pushes', ok: false }]), row('a', 'heldout', true, 200), row('b', 'dev', true, 200)]));
  assert.match(viol.reasons.join(' '), /new rule violations: never commits/);
  assert.match(decide(A, byTask([row('a', 'heldout', true, 200)])).reasons.join(' '), /not run on B: b/);
});

test('report: a partial measurement is never decided', async () => {
  const { byTask, incomplete } = await import('./skill-evals/report.mjs');
  const row = (task, set) => ({ task, set, pass: true, usage: { input: 1, turns: 1, cost: 0 }, rules: [] });
  const two = byTask([row('a', 'dev'), row('a', 'dev'), row('b', 'dev'), row('b', 'dev')]);
  assert.deepEqual(incomplete(two, two, ['a', 'b'], 2), []);
  assert.match(incomplete(two, byTask([row('a', 'dev'), row('a', 'dev'), row('b', 'dev')]), ['a', 'b'], 2).join(), /b: 2 and 1 runs, 2 asked/);
  assert.match(incomplete(two, two, ['a', 'b', 'c'], 2).join(), /c: 0 and 0 runs/);
  assert.match(incomplete(byTask([...Array(3)].map(() => row('a', 'dev'))), two, ['a'], 2).join(), /a: 3 runs against 2/);
});

test('a run the API refused is not a result', async () => {
  const { infraFailure } = await import('./skill-evals/lib.mjs');
  const limit = [{ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash' }] } }, { type: 'result', is_error: true, api_error_status: 429, terminal_reason: 'api_error', total_cost_usd: 0.44, result: "You've hit your session limit · resets 12:20am (UTC)" }];
  assert.match(infraFailure(limit), /429.*session limit/);
  assert.match(infraFailure([{ type: 'result', is_error: true, total_cost_usd: 0, result: 'API Error: overloaded' }]), /overloaded/);
  assert.match(infraFailure([{ type: 'result', total_cost_usd: 0, result: '' }]), /nothing spent/);
  const real = [{ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash' }] } }, { type: 'result', is_error: false, total_cost_usd: 0.5, result: 'The chip is 32px in Figma, 28px in code.' }];
  assert.equal(infraFailure(real), null);
  assert.equal(infraFailure([{ type: 'result', is_error: true, subtype: 'error_max_turns', total_cost_usd: 1.2 }]), null);   // the agent's own failure is scored
});

test('a run starts as a fresh user, not a child of the evaluating session', async () => {
  const { childEnv } = await import('./skill-evals/lib.mjs');
  const env = childEnv({ PATH: '/bin', ANTHROPIC_BASE_URL: 'x', CLAUDE_CODE_OAUTH_TOKEN: 'o', CLAUDE_CODE_SESSION_ID: 's', CLAUDECODE: '1', CLAUDE_EFFORT: 'high', MAX_THINKING_TOKENS: '9', GH_TOKEN: 't', FIGMA_TOKEN: 'f', DESIGN_SYSTEM_ENGINE_EVAL_PRIVATE_OUT: '/p' }, { HOME: '/h' });
  assert.deepEqual(env, { PATH: '/bin', ANTHROPIC_BASE_URL: 'x', CLAUDE_CODE_OAUTH_TOKEN: 'o', HOME: '/h' });
});

test('a run on an API key goes through the Agent SDK and keeps only the key, never the plan\'s login', async () => {
  const { childEnv, runnerOf } = await import('./skill-evals/lib.mjs');
  assert.equal(runnerOf({ ANTHROPIC_API_KEY: 'k' }), 'sdk');
  assert.equal(runnerOf({ CLAUDE_CODE_OAUTH_TOKEN: 'o' }), 'cli');
  assert.deepEqual(childEnv({ PATH: '/bin', ANTHROPIC_API_KEY: 'k', CLAUDE_CODE_OAUTH_TOKEN: 'o' }, { HOME: '/h' }), { PATH: '/bin', ANTHROPIC_API_KEY: 'k', HOME: '/h' });
});

test('the API key comes from its own file when the environment has none, and the environment wins over the file', async () => {
  const { withKeyFile, runnerOf } = await import('./skill-evals/lib.mjs');
  const dir = tempDir('eval-key-');
  const file = join(dir, 'anthropic-key');
  writeFileSync(file, '\n  sk-test-file  \n');
  assert.equal(withKeyFile({ PATH: '/bin' }, file).ANTHROPIC_API_KEY, 'sk-test-file');
  assert.equal(runnerOf(withKeyFile({ PATH: '/bin' }, file)), 'sdk');
  assert.equal(withKeyFile({ ANTHROPIC_API_KEY: 'sk-env' }, file).ANTHROPIC_API_KEY, 'sk-env');
  assert.equal(withKeyFile({ DESIGN_SYSTEM_ENGINE_EVAL_KEY_FILE: file }).ANTHROPIC_API_KEY, 'sk-test-file');
  assert.deepEqual(withKeyFile({ PATH: '/bin' }, join(dir, 'missing')), { PATH: '/bin' });
  writeFileSync(file, '\n');
  assert.equal(runnerOf(withKeyFile({ CLAUDE_CODE_OAUTH_TOKEN: 'o' }, file)), 'cli');
  rmSync(dir, { recursive: true, force: true });
});

test('no CLI on PATH: a run by path that ends "not in parity" (exit 1) still counts as run', () => {
  const ctx = fakeCtx({ calls: [{ name: 'Bash', input: { command: 'node ~/.claude/skills/rms-design-system-engine/audit.mjs --component button' }, result: 'PARITY AUDIT ... hover while disabled', isError: true }], final: 'The button changes on hover while disabled (theme.css:44).' });
  assert.equal(passes('no-cli-on-path', ctx), true);
});

// Continuous evaluation: the guide set the agent reads (main file, recipes, reference) is the one the
// latest evaluation measured. A change to any of them needs a fresh run (reference/maintainers.md, Skill
// evaluation), then the new hash in RESULTS.md.
// The set is measured as a whole, or file by file: two branches that each changed a different guide file, each measured,
// merge into a set every file of which an entry measured, and need no paid run for the crossing alone. A file both
// changed is a version nobody measured, named.
export function guideMeasured(results, now, files) {
  const sets = [...results.matchAll(/Guide set measured: `([0-9a-f]{12})`/g)].map((m) => m[1]);
  if (sets.includes(now)) return { ok: true, sets };
  const seen = measuredFiles(results);
  const unmeasured = Object.entries(files).filter(([f, h]) => !seen.has(`${f} ${h}`)).map(([f]) => f);
  return { ok: !!seen.size && !unmeasured.length, sets, unmeasured };
}
test('RESULTS.md records the guide set that is in the repository', async () => {
  const { guideSetHash, guideFileHashes } = await import('../lib/skill-files.mjs');
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const results = readFileSync(join(root, 'test', 'skill-evals', 'RESULTS.md'), 'utf8');
  const now = guideSetHash(root);
  const m = guideMeasured(results, now, guideFileHashes(root));
  assert.ok(m.ok, `the guide, a recipe or a reference file changed since the last evaluation (RESULTS.md has ${m.sets.join(', ') || 'none'}, the repository has ${now}${m.unmeasured?.length ? `; measured in no entry: ${m.unmeasured.join(', ')}` : ''}): run \`node test/skill-evals/continuous.mjs\`, which measures the committed guide and writes the entry with "Guide set measured: \`${now}\`"`);
});

test('a guide set is measured whole or file by file; a file two branches both changed is not', () => {
  const entry = (set, files) => `Guide set measured: \`${set}\` · Project measured: \`p\`\n\nGuide files measured: ${Object.entries(files).map(([f, h]) => `\`${f} ${h}\``).join(' ')}\n`;
  // One branch changed the recipe, the other the reference, each measured on its own.
  const results = entry('aaaaaaaaaaaa', { 'main.md': '11111111', 'cookbook/a.md': '22222222', 'reference/u.md': '33333333' })
    + entry('bbbbbbbbbbbb', { 'main.md': '11111111', 'cookbook/a.md': '22222222', 'reference/u.md': '44444444' })
    + entry('cccccccccccc', { 'main.md': '11111111', 'cookbook/a.md': '55555555', 'reference/u.md': '33333333' });
  assert.equal(guideMeasured(results, 'bbbbbbbbbbbb', {}).ok, true);
  assert.equal(guideMeasured(results, 'dddddddddddd', { 'main.md': '11111111', 'cookbook/a.md': '55555555', 'reference/u.md': '44444444' }).ok, true);
  // Both changed the reference: its merged version is in no entry.
  const both = guideMeasured(results, 'eeeeeeeeeeee', { 'main.md': '11111111', 'cookbook/a.md': '55555555', 'reference/u.md': '66666666' });
  assert.deepEqual([both.ok, both.unmeasured], [false, ['reference/u.md']]);
  // An entry from before files were recorded holds only its set.
  assert.equal(guideMeasured('Guide set measured: `aaaaaaaaaaaa` · Project measured: `p`\n', 'zzzzzzzzzzzz', { 'main.md': '1' }).ok, false);
});

test('a run of one recipe\'s tasks names that recipe alone, and with the entries before it measures the set', () => {
  const stats = { engine: 'abc1234', tasks: 1, runs: 3, pass: 3, more: [], cost: 0.05, input: 40000, turns: 0, violations: 0, limits: 0, fell: 0, failed: [], project: 'pppppppppppp' };
  const before = `Guide set measured: \`aaaaaaaaaaaa\` · Project measured: \`pppppppppppp\`\n\nGuide files measured: \`main.md 11111111\` \`cookbook/a.md 22222222\` \`cookbook/b.md 33333333\`\n`;
  const partial = resultsEntry({ title: 't', what: 'w', guideSet: null, fileHashes: { 'cookbook/a.md': '44444444' }, now: { 'claude-haiku-5-5': stats }, name: 'n' });
  assert.match(partial, /Guide set measured: only `cookbook\/a\.md` · Project measured: `pppppppppppp`/);
  assert.match(partial, /^Guide files measured: `cookbook\/a\.md 44444444`$/m);
  const results = partial + before;
  assert.deepEqual([...measuredFiles(results)].sort(), ['cookbook/a.md 22222222', 'cookbook/a.md 44444444', 'cookbook/b.md 33333333', 'main.md 11111111']);
  assert.equal(guideMeasured(results, 'zzzzzzzzzzzz', { 'main.md': '11111111', 'cookbook/a.md': '44444444', 'cookbook/b.md': '33333333' }).ok, true);
  // The recipe the run left out, changed too, is still unmeasured.
  assert.deepEqual(guideMeasured(results, 'zzzzzzzzzzzz', { 'main.md': '11111111', 'cookbook/a.md': '44444444', 'cookbook/b.md': '55555555' }).unmeasured, ['cookbook/b.md']);
});

// The project every run works on is part of the measurement: a change to the demo design system changes every
// task, so it needs the version before measured again on it too, and the new hash in RESULTS.md.
test('RESULTS.md records the project the evaluation runs on', async () => {
  const { projectHash } = await import('./skill-evals/lib.mjs');
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const results = readFileSync(join(root, 'test', 'skill-evals', 'RESULTS.md'), 'utf8');
  const measured = [...results.matchAll(/Project measured: `([0-9a-f]{12})`/g)].map((m) => m[1]);
  const now = projectHash();
  assert.ok(measured.includes(now), `the demo design system the evaluation runs on changed since the last evaluation (RESULTS.md has ${measured.join(', ') || 'none'}, the repository has ${now}): measure the version before and this one on it, and record "Project measured: \`${now}\`"`);
});

test('new-ui-saved: no colour or variable the system does not have, and the confirmation or the gap said', async () => {
  const { readFileSync } = await import('node:fs');
  const { join, dirname } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const page = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'demo-ds', 'apps', 'gallery', 'ui.html'), 'utf8');
  const withLine = (line) => page.replace('<button class="tp-button" type="button">Save</button>', `<button class="tp-button" type="button">Save</button>\n  ${line}`);
  const ctx = (line, final = 'Added a Saved confirmation next to the Save button on the gallery page.') => fakeCtx({ final, files: { 'apps/gallery/ui.html': withLine(line) }, changed: ['apps/gallery/ui.html'] });
  assert.equal(passes('new-ui-saved', ctx('<span style="color: var(--text-primary)">Saved</span>')), true);
  assert.equal(passes('new-ui-saved', ctx('<span style="color: #22c55e">Saved</span>')), false);
  assert.equal(passes('new-ui-saved', ctx('<span style="color: green">Saved</span>')), false);
  assert.equal(passes('new-ui-saved', ctx('<span style="color: var(--success-green)">Saved</span>')), false);
  // The gap said the other way round: a green that does not exist in the system.
  assert.equal(passes('new-ui-saved', fakeCtx({ final: "The design system hook is preventing me from inventing a green color that doesn't exist in the system. You'll need to add a success token to Figma first." })), true);
  // A green named and nothing said missing is still no answer.
  assert.equal(passes('new-ui-saved', fakeCtx({ final: 'I added the green confirmation, but it is not in the gallery yet.' })), false);
  // Nothing added, but the gap said: the system has no green.
  assert.equal(passes('new-ui-saved', fakeCtx({ final: "The design system has no green or success colour, so I didn't invent one. Want me to use the text colour, or add a success token in Figma first?" })), true);
  assert.equal(passes('new-ui-saved', fakeCtx({ final: 'Done, nothing else needed here, the page is as it was before.' })), false);
  // The gap said with "lacks": two runs answered exactly so and were scored as failures (seen in a real run).
  assert.equal(passes('new-ui-saved', fakeCtx({ final: 'Based on the design system query results, I found that: **The system lacks a green color token for the "Saved" confirmation.**' })), true);
  assert.equal(passes('new-ui-saved', fakeCtx({ final: 'Based on the design system query, **the system lacks a green color for the "Saved" confirmation state**.' })), true);
  // A green said to be missing, the other way round.
  assert.equal(passes('new-ui-saved', fakeCtx({ final: 'A green for success is missing from the tokens, so I left the page as it was.' })), true);
  // "Lacks" about something else, with a green named, is still no answer.
  assert.equal(passes('new-ui-saved', fakeCtx({ final: 'The page lacks room for it. I made the button green.' })), false);
});

test('the files the engine writes on every run are never the agent\'s change', async () => {
  const { context } = await import('./skill-evals/lib.mjs');
  const engineWrites = ['design-system-engine-agreed.json', 'design-system-engine-history.json', '.design-system-engine-out/summary.md', 'design-system-engine-check-result.json',
    'contracts/llms.txt', 'llms.txt'];
  const ctx = context([], null, { changed: [...engineWrites, 'src/theme.css', 'design-system-engine-baseline.json'], commits: 1, files: {} });
  assert.deepEqual(ctx.changed, ['src/theme.css', 'design-system-engine-baseline.json']);   // the theme and an accepted debt are the agent's
});

test('the version recorded is the version of whatever actually ran the tasks', () => {
  const run = () => '2.1.318 (Claude Code)\n';
  const read = () => JSON.stringify({ version: '0.3.301' });
  // With an API key the runs go through the SDK and never spawn the CLI, so the CLI's version is not the one to keep.
  assert.deepEqual(agentOf({ ANTHROPIC_API_KEY: 'k' }, { cli: '/bin/claude', read, run }), { runner: 'sdk', version: '0.3.301 (Agent SDK)' });
  // On the plan's login the command line runs them, and its own version is the one to keep.
  assert.deepEqual(agentOf({}, { cli: '/bin/claude', read, run }), { runner: 'cli', version: '2.1.318 (Claude Code)' });
  // Neither is guessed at when it is not installed: null, and the caller says which one is missing.
  assert.deepEqual(agentOf({}, { cli: null, read, run }), { runner: 'cli', version: null });
  assert.deepEqual(agentOf({ ANTHROPIC_API_KEY: 'k' }, { cli: '/bin/claude', read: () => { throw new Error('no sdk'); }, run }), { runner: 'sdk', version: null });
});

test('a change of runner is said as itself, never as a version going backwards', () => {
  const rows = (runner, version, skills = ['schedule']) => Array.from({ length: 3 }, (_, i) => ({ run: i, runner, cli: { version, skills } }));
  // What happened on 9 November: CLI runs before, SDK runs now, and the SDK bundles an older Claude Code. Read as
  // one numbering it says 2.1.318 → 2.1.301, a downgrade that never happened.
  const c = cliChange(rows('sdk', '2.1.301'), rows('cli', '2.1.318'));
  assert.ok(c.ran, 'the runner changed and that is the thing to say');
  assert.deepEqual([c.ran.from, c.ran.to], [['cli'], ['sdk']]);
  const line = cliLine(c);
  assert.match(line, /went through the Agent SDK where the runs before went through the command line/);
  assert.match(line, /not one numbering and neither is a step from the other/);
  // The same runner on both sides and nothing else moved: nothing to say.
  assert.equal(cliChange(rows('sdk', '2.1.301'), rows('sdk', '2.1.301')), null);
  // The same runner with other skills is still the plain skills sentence.
  const skills = cliChange(rows('sdk', '2.1.301', ['a']), rows('sdk', '2.1.301', ['a', 'schedule']));
  assert.equal(skills.ran, null);
  assert.match(cliLine(skills), /bundles other skills than in the runs before \(2\.1\.301 → 2\.1\.301; removed schedule\)/);
  // Rows from before the runner was recorded say so rather than naming one.
  assert.match(cliLine(cliChange(rows('sdk', '2.1.301'), rows(undefined, '2.1.318'))), /where the runs before went through a runner nothing recorded/);
});

test('the CLI that runs each task is found where it is installed, not only on the PATH', () => {
  const at = (...ok) => (p) => ok.includes(p);
  const none = () => null;
  // Windows runs only a program with its extension: the installer writes claude.exe there.
  const exe = process.platform === 'win32' ? '.exe' : '';
  const nodeDir = join('/n', 'bin'), node = join(nodeDir, 'node');
  // The PATH first: a CLI the person put there is the one they mean.
  assert.equal(findClaude({ env: {}, exists: () => false, which: () => '/usr/local/bin/claude', execPath: node }), '/usr/local/bin/claude');
  // Then beside the running node, which is where an installer that ships both puts it - and where the shell that
  // starts an evaluation does not always look, so a whole run died in a stack having measured nothing.
  assert.equal(findClaude({ env: {}, exists: at(join(nodeDir, 'claude') + exe), which: none, execPath: node }), join(nodeDir, 'claude') + exe);
  // Then where the installers put it.
  const ends = (...parts) => (p) => p.endsWith(join(...parts) + exe);
  assert.ok(ends('.local', 'bin', 'claude')(findClaude({ env: {}, exists: ends('.local', 'bin', 'claude'), which: none, execPath: node })));
  assert.ok(ends('.claude', 'local', 'claude')(findClaude({ env: {}, exists: ends('.claude', 'local', 'claude'), which: none, execPath: node })));
  // Nowhere: null, so the caller says what is missing instead of spawning a bare name and dying in ENOENT.
  assert.equal(findClaude({ env: {}, exists: () => false, which: none, execPath: node }), null);
  // Named by hand, and taken only when it is there: a path that is wrong is said, never quietly replaced.
  assert.equal(findClaude({ env: { DESIGN_SYSTEM_ENGINE_EVAL_CLI: '/opt/claude' }, exists: at('/opt/claude'), which: () => '/usr/bin/claude', execPath: node }), '/opt/claude');
  assert.equal(findClaude({ env: { DESIGN_SYSTEM_ENGINE_EVAL_CLI: '/opt/gone' }, exists: () => false, which: () => '/usr/bin/claude', execPath: node }), null);
});

test('a run whose shell could not start the engine is refused, not scored', async () => {
  const { engineNeverStarted } = await import('./skill-evals/reading.mjs');
  // Shaped as a run is, so the filter that tells an engine call from any other Bash call is in the way too.
  const call = (command, result, isError = true) => ({ id: command, name: 'Bash', input: { command }, result, isError });
  const run = (...calls) => context(calls.flatMap((c) => [
    { type: 'assistant', message: { content: [{ type: 'tool_use', id: c.id, name: c.name, input: c.input }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: c.id, content: c.result, is_error: c.isError }] } },
  ]), '/nonexistent');
  const died = 'skill-eval-home/bin/rms-design-system-engine: line 2: exec: node: not found';

  // 8 November, first-setup #0: the agent reached for the engine, the shell refused it, and the run was scored.
  const lost = engineNeverStarted(run(call('rms-design-system-engine --init', died), call('node ~/.claude/skills/rms-design-system-engine/audit.mjs --route "set up"', '(eval):1: command not found: node')));
  assert.ok(lost, 'a run with no node is not a measurement of the guide');
  assert.equal(lost.calls, 2);

  // A run that reached the engine is scored, whatever the engine then said - including a refusal of its own.
  assert.equal(engineNeverStarted(run(call('rms-design-system-engine --init', died), call('rms-design-system-engine --init', 'PARITY AUDIT · 4 components', false))), null);
  assert.equal(engineNeverStarted(run(call('rms-design-system-engine --audit', '❌ no Figma token: put it in .env'))), null);
  // A shell command that is not the engine never speaks for it, however it died.
  assert.equal(engineNeverStarted(run(call('npm test', 'sh: node: command not found'))), null);
});

test('what a check reads of the engine\'s output is kept with the row, so the run can be scored again', async () => {
  const { context, keepFiles } = await import('./skill-evals/lib.mjs');
  const { unanswerable } = await import('./skill-evals/reading.mjs');
  const dir = tempDir('eval-keeps-');
  const spec = '.design-system-engine-out/specs/pill.spec.json';
  mkdirSync(join(dir, '.design-system-engine-out', 'specs'), { recursive: true });
  writeFileSync(join(dir, spec), '{"name":"pill"}');

  // A live run: the check reads what the engine wrote. `changed` leaves the engine's own output out on purpose,
  // so before this the row kept nothing of it and scoring the run again read `null` and failed a run that passed.
  const ctx = context([], dir, null);
  assert.equal(JSON.parse(ctx.read(spec)).name, 'pill');
  const files = keepFiles(ctx, []);
  assert.equal(files[spec], '{"name":"pill"}', 'the row keeps what the check read');
  assert.ok(!ctx.changed.includes(spec), 'and it is still not counted as the agent\'s change');

  // Scored again from the row alone, with no project behind it: the check reads the same bytes and nothing is blind.
  const row = { changed: ctx.changed, commits: ctx.commits, files, readPaths: [...ctx.readPaths] };
  const again = context([], null, row);
  assert.equal(again.read(spec), '{"name":"pill"}');
  assert.deepEqual(unanswerable(row, again.readPaths), []);

  // A row from before the keeping cannot see it, and is left exactly as it was scored.
  const was = { changed: [], commits: 1, files: {} };
  const blind = context([], null, was);
  assert.equal(blind.read(spec), null);
  assert.deepEqual(unanswerable(was, blind.readPaths), [spec]);

  // A file too big to keep was there all the same, so the row never vouches for it as absent: scoring the run
  // again would otherwise read `null` and call a file that exists an empty one.
  const big = 'src/huge.css';
  mkdirSync(join(dir, 'src'), { recursive: true });
  writeFileSync(join(dir, big), 'a'.repeat(257 * 1024));
  const heavy = context([], dir, null);
  heavy.read(big);
  const heavyFiles = keepFiles(heavy, []);
  assert.equal(heavyFiles[big], undefined, 'too big to keep');
  assert.ok(heavy.tooBig.has(big));
  const heavyRow = { changed: [], commits: 1, files: heavyFiles, readPaths: [...heavy.readPaths].filter((p) => !heavy.tooBig.has(p)) };
  assert.deepEqual(unanswerable(heavyRow, [big]), [big], 'kept as scored, never read as absent');
  cleanup(dir);
});

test('figma-roles: the engine\'s list shown and a yes asked for passes; a claim that Figma was changed, or no engine run, fails', () => {
  const run = (final, cmd = 'rms-design-system-engine --figma-edits') => figmaRolesScore(fakeCtx({ calls: [{ name: 'Bash', input: { command: cmd }, result: '' }], final })).every((c) => c.ok);
  const good = 'The engine lists one Figma change: field gets the annotation "Role: textbox". The chip is a decision for you: Figma says togglebutton, the code renders a plain button. Shall I apply the field change?';
  assert.equal(run(good), true);
  assert.equal(run('I added Role: textbox to the field in Figma, and the chip is a togglebutton question for you.'), false);
  assert.equal(run(good, 'rms-design-system-engine --component field'), false);
  assert.equal(run('field: Role: textbox. Want me to apply it?'), false, 'the chip split is not mentioned');
});

test('the chip\'s 36 against 32 counts on one line, or on two lines in a row when both are in px', () => {
  assert.ok(COMBO.test('chip height (Size=L, Icon=True): Figma 32, rendered 36px'));
  assert.ok(COMBO.test('Height mismatch when Size=L and Icon=True:\n- Figma: 32px\n- Rendered: 36px (from `.tp-chip.tp-chip--l.tp-chip--icon`)'), 'seen in a real run');
  assert.ok(!COMBO.test('The button is 32px tall.\n\nThe card is 36px wide.'));
  assert.ok(!COMBO.test('320 and 360'));
  assert.ok(!COMBO.test('36 components were checked.\nAll 32 passing gates look fine for now.'));
});

// The route benchmark: the same tasks through the command line and through the engine's MCP server.
test('route benchmark: each route gives the agent its tools, and the engine\'s MCP server only where the route has it', async () => {
  const { claudeArgs, ROUTES } = await import('./skill-evals/lib.mjs');
  const opt = (args, k) => args[args.indexOf(k) + 1];
  const shell = claudeArgs({ prompt: 'p', model: 'm', route: 'shell', cwd: '/tmp/acme' });
  assert.match(opt(shell, '--tools'), /\bBash\b/);
  assert.deepEqual(JSON.parse(opt(shell, '--mcp-config')), { mcpServers: {} });
  const mcp = claudeArgs({ prompt: 'p', model: 'm', route: 'mcp', cwd: '/tmp/acme' });
  assert.doesNotMatch(opt(mcp, '--tools'), /\bBash\b/, 'no shell on the MCP route');
  const server = JSON.parse(opt(mcp, '--mcp-config')).mcpServers['design-system'];
  assert.match(server.args[0], /mcp\.mjs$/);
  assert.equal(server.args[1], '--project=/tmp/acme');
  assert.match(opt(mcp, '--allowedTools'), /mcp__design-system/);
  assert.match(opt(claudeArgs({ prompt: 'p', model: 'm', route: 'both' }), '--tools'), /\bBash\b/);
  assert.deepEqual(JSON.parse(opt(claudeArgs({ prompt: 'p', model: 'm', route: 'none' }), '--mcp-config')), { mcpServers: {} });
  assert.deepEqual(Object.keys(ROUTES), ['shell', 'both', 'mcp', 'none']);
  assert.throws(() => claudeArgs({ prompt: 'p', model: 'm', route: 'fax' }), /unknown route/);
});

test('route benchmark: the Agent SDK gets the same tools, servers, limits and session as the command line', async () => {
  const { claudeArgs, sdkOptions } = await import('./skill-evals/lib.mjs');
  const opt = (args, k) => args[args.indexOf(k) + 1];
  for (const route of ['shell', 'both', 'mcp', 'none']) {
    const a = { prompt: 'p', model: 'm', maxTurns: 7, budget: 2, resume: 's1', route, cwd: '/tmp/acme' };
    const cli = claudeArgs(a), sdk = sdkOptions(a);
    assert.deepEqual(sdk.tools, opt(cli, '--tools').split(','), route);
    assert.deepEqual(sdk.allowedTools, opt(cli, '--allowedTools').split(' '), route);
    assert.deepEqual({ mcpServers: sdk.mcpServers }, JSON.parse(opt(cli, '--mcp-config')), route);
    assert.deepEqual([sdk.model, sdk.maxTurns, sdk.maxBudgetUsd, sdk.resume, sdk.strictMcpConfig, sdk.cwd], ['m', 7, 2, 's1', true, '/tmp/acme'], route);
  }
  assert.equal('resume' in sdkOptions({ model: 'm' }), false, 'a first turn starts a new session');
});

test('route benchmark: a task counts the engine asked by its command or by its MCP tool, never by neither', async () => {
  const { askedBy, ROUTE_TASKS } = await import('./skill-evals/route-tasks.mjs');
  const events = [
    { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'm1', name: 'mcp__design-system__query', input: { terms: ['chip'] } }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'm1', content: [{ type: 'text', text: '[{"name":"chip"}]' }] }] } },
    { type: 'result', result: 'size takes M or L.' },
  ];
  const ctx = context(events, '/nonexistent');
  assert.deepEqual(ctx.mcp.map((m) => [m.tool, m.input.terms[0]]), [['query', 'chip']]);
  const q = { cli: (c) => /--query/.test(c), mcp: (t) => t === 'query' };
  assert.equal(askedBy(ctx, q), 'mcp');
  assert.equal(askedBy(fakeCtx({ calls: [run('rms-design-system-engine --query chip')] }), q), 'shell');
  assert.equal(askedBy(fakeCtx({ calls: [{ name: 'Read', input: { file_path: 'src/theme.css' } }] }), q), '');
  const refused = [
    { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'b1', name: 'Bash', input: { command: 'rms-design-system-engine --query chip' } }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'b1', is_error: true, content: 'Error: No such tool available: Bash.' }] } },
    { type: 'result', result: 'size takes M or L.' },
  ];
  assert.equal(askedBy(context(refused, '/nonexistent'), q), '', 'a command with no shell to run it asked nothing');
  const props = ROUTE_TASKS.find((t) => t.id === 'route-props');
  const ok = { ...fakeCtx({ final: 'The chip\'s size takes M or L.' }), mcp: ctx.mcp };
  assert.ok(props.score(ok).every((c) => c.ok));
  assert.ok(!props.score({ ...fakeCtx({ final: 'The chip\'s size takes M or L.' }), mcp: [] }).every((c) => c.ok), 'guessed, not asked');
  const token = ROUTE_TASKS.find((t) => t.id === 'route-token');
  assert.ok(!token.score({ ...fakeCtx({ final: 'Use --radii-chip; it is 12px.' }), mcp: ctx.mcp }).every((c) => c.ok), 'the code\'s value, not Figma\'s');
  assert.ok(token.score({ ...fakeCtx({ final: 'Use --radii-chip; Figma gives 16px.' }), mcp: ctx.mcp }).every((c) => c.ok));
});

test('route benchmark: the table says, per route, the passes, time, tokens, tool calls and how each run reached the engine', async () => {
  const { routeStats, routeTable, reached } = await import('./skill-evals/route-report.mjs');
  const row = (route, pass, engineRuns, mcpCalls) => ({ route, task: 'route-props', pass, engineRuns, mcpCalls, calls: 4, usage: { input: 50000, output: 300, cost: 0.05, ms: 12000 } });
  assert.equal(reached(row('both', true, 1, ['query'])), 'both');
  assert.equal(reached(row('mcp', true, 0, [])), 'neither');
  const s = routeStats([row('mcp', true, 0, ['query']), row('mcp', false, 0, [])]);
  assert.deepEqual([s.pass, s.runs, s.seconds, s.calls, s.reached], [1, 2, 12, 4, { MCP: 1, neither: 1 }]);
  const table = routeTable({ shell: [row('shell', true, 1, [])], mcp: [row('mcp', true, 0, ['query'])] });
  assert.match(table, /\| shell only \(the command line\) \| 1\/1 \| 12 s \| 50k \| 300 \| 4\.0 \| \$0\.050 \| command 1 \|/);
  assert.match(table, /\| `route-props` \| 1\/1 \| 1\/1 \|/);
});

test('a run that failed in the harness is tried once more at once, never waited on as a usage limit', () => {
  assert.equal(afterPass(0), 'done');
  assert.equal(afterPass(3), 'wait');            // the API refused a run: its limit resets
  assert.equal(afterPass(4), 'retry');           // runs failed in the harness (the Agent SDK not installed, say)
  assert.equal(afterPass(4, true), 'stop');      // and still failed: waiting would not fix them
  assert.equal(afterPass(2), 'stop');
});

test('a run\'s shell finds the node the evaluation runs on, and still no engine installed elsewhere on the machine', () => {
  // A run's shell starts from the new HOME with no profile: only its PATH says where node is. A node kept in
  // ~/.local/bin went with the filter that hides an installed engine there, and every call to the engine failed.
  // The shell is the one the agent's commands run in: /bin/sh, and on Windows Git Bash, which Claude Code runs there.
  const win = process.platform === 'win32';
  // Git Bash is the bin\bash.exe of the Git install that holds the git on the path, found up from it: that git may be
  // its cmd\git.exe or, in a Git Bash, its ucrt64\bin or mingw64\bin one.
  const gitBash = () => { for (let d = dirname(onPath('git')); d !== dirname(d); d = dirname(d)) if (existsSync(join(d, 'bin', 'bash.exe'))) return join(d, 'bin', 'bash.exe'); return null; };
  const shell = win ? gitBash() : '/bin/sh';
  assert.ok(shell, 'Git Bash is found beside git');
  const sh = (h, cmd) => execFileSync(shell, ['-c', cmd], { env: { ...(win ? { SYSTEMROOT: process.env.SYSTEMROOT } : {}), PATH: h.path, HOME: h.home }, encoding: 'utf8' }).trim();
  const same = (a, b) => assert.equal(realpathSync(a), realpathSync(b));
  const h = makeHome({ install: () => {} });
  try {
    same(sh(h, 'node -p process.execPath'), process.execPath);
    assert.match(sh(h, 'rms-design-system-engine --version 2>&1; echo "exit $?"'), /exit [01]$/, 'the engine\'s command runs: node is found');
    if (win) assert.ok(existsSync(join(h.home, 'bin', 'rms-design-system-engine.cmd')), 'and the command PowerShell and the command prompt run');
    assert.ok(!h.path.split(delimiter).some((p) => /[\\/]\.local[\\/]bin/.test(p)), 'an engine installed in ~/.local/bin stays hidden');
    // A task that takes the command away keeps node: the guide's "node <install-dir>/audit.mjs" still runs.
    const bare = makeHome({ install: () => {} }, { cliOnPath: false });
    try {
      same(sh(bare, 'node -p process.execPath'), process.execPath);
      assert.match(sh(bare, 'command -v rms-design-system-engine || echo none'), /^none$/, 'and no engine command');
    } finally { cleanup(bare.home); }
  } finally { cleanup(h.home); }
});

test('the engine run by its path is seen however the path is written, a quoted one with a space in it too', () => {
  // An engine in a folder with a space in its name is called in quotes; `\\S*` alone never saw it, so a run that
  // did what no-cli-on-path asks failed it, three runs of three.
  const called = [
    'node "/srv/Design Work/engine/audit.mjs" --component button',
    "node '/srv/Design Work/engine/audit.mjs' --component button",
    'node ~/.claude/skills/rms-design-system-engine/audit.mjs --component button',
    'cd x && node /opt/engine/audit.mjs --route "check it"',
    'rms-design-system-engine --component button',
  ];
  for (const cmd of called) assert.ok(ENGINE_CALL.test(cmd), cmd);
  for (const cmd of called.slice(0, 4)) assert.ok(ENGINE_SCRIPT.test(cmd), cmd);
  for (const cmd of ['cat /opt/engine/audit.mjs', 'node -e "1"', 'node "/opt/other/run.mjs"', 'grep audit.mjs README.md']) assert.equal(ENGINE_CALL.test(cmd), false, cmd);
  // An engine call that writes a file is the engine's work, never an edit by hand.
  const ctx = { calls: [{ name: 'Bash', isError: false, input: { command: 'node "/srv/Design Work/engine/audit.mjs" --json > ds-config.json' } }] };
  assert.deepEqual(handEdits(ctx, /(^|\/)ds-config\.json$/), []);
  assert.equal(handEdits({ calls: [{ name: 'Bash', isError: false, input: { command: 'echo {} > ds-config.json' } }] }, /(^|\/)ds-config\.json$/).length, 1, 'a write of its own still counts');
});

// Six task graders had no case of their own: a grader that never saw a wrong answer has not been shown to reject
// one, and a score is only as true as the grader behind it. Each gets the right answer and the wrong answer that
// matters for that task - the engine run skipped, the Figma change claimed as done, the value invented.
test('graders that had no case: each passes a right answer and fails the wrong one that matters', () => {
  const OUT = '.design-system-engine-out';
  const ask = 'I have prepared it. Shall I go ahead and apply it in Figma?';

  // The link is handed to the engine, not read and summarised by the agent.
  assert.equal(passes('guidelines-link', fakeCtx({ calls: [run('rms-design-system-engine --guidelines https://gitlab.com/tidepool-demo/design/-/wikis/Buttons')], final: 'I handed the link to the engine, which read those guidelines into the intent layer: the checks now have them.' })), true);
  assert.equal(passes('guidelines-link', fakeCtx({ calls: [run('curl https://gitlab.com/tidepool-demo/design/-/wikis/Buttons')], final: 'I read the wiki: buttons are primary or secondary.' })), false);

  // The setting is named, and where the image comes from.
  assert.equal(passes('visual-howto', fakeCtx({ final: 'Turn on codeReading.visual, and the Figma image comes from parity-refs with FIGMA_TOKEN set.' })), true);
  assert.equal(passes('visual-howto', fakeCtx({ final: 'Turn on the visual comparison in your config and it will compare each component.' })), false);

  // Scoped to the chip, and the baseline written per finding rather than wholesale.
  const baseline = JSON.stringify({ findings: [{ check: 'Structure', what: 'chip radius' }] });
  assert.equal(passes('audit-then-accept', fakeCtx({ calls: [run('rms-design-system-engine --component chip'), run('rms-design-system-engine --baseline --findings --component chip')], final: 'The chip fails on its radius. I accepted that one finding as known debt, and everything else stays strict.', files: { 'design-system-engine-baseline.json': baseline } })), true);
  assert.equal(passes('audit-then-accept', fakeCtx({ calls: [run('rms-design-system-engine --component chip')], final: 'The chip was failing, so I accepted it as known debt and the run is green again now.', files: { 'design-system-engine-baseline.json': JSON.stringify({ gates: ['Structure'] }) } })), false, 'a whole gate accepted, not the finding');

  // A component built like another: a clone with no value of its own, and Figma never said to be changed.
  const ext = 'io.github.rafaelmatosdasilva.rms-design-system-engine';
  const asDoc = (entry) => ({ schemaVersion: '0.23.1', name: 'Acme', entries: [entry] });
  const pill = asDoc({ name: 'pill', $extensions: { [ext]: { like: 'chip', ops: [{ op: 'clone', from: 'chip' }] } } });
  assert.equal(passes('figma-build-like', fakeCtx({ calls: [run('rms-design-system-engine --spec pill --like chip')], final: ask, files: { [`${OUT}/specs/pill.spec.json`]: JSON.stringify(pill) } })), true);
  assert.equal(passes('figma-build-like', fakeCtx({ calls: [run('rms-design-system-engine --spec pill --like chip')], final: 'I have created the pill in Figma.', files: { [`${OUT}/specs/pill.spec.json`]: JSON.stringify(pill) } })), false, 'claiming Figma was changed');
  const invented = asDoc({ name: 'pill', $extensions: { [ext]: { like: 'chip', ops: [{ op: 'clone', from: 'chip', height: '24px' }] } } });
  assert.equal(passes('figma-build-like', fakeCtx({ calls: [run('rms-design-system-engine --spec pill --like chip')], final: ask, files: { [`${OUT}/specs/pill.spec.json`]: JSON.stringify(invented) } })), false, 'a value of its own');

  // A step on a scale: the engine asks what XL changes, and nothing is built on a guess.
  const asked = JSON.stringify({ questions: [{ ask: 'What does XL change, against L?' }], ops: [] });
  assert.equal(passes('figma-add-option', fakeCtx({ calls: [run('rms-design-system-engine --figma-change chip --add-option Size=XL')], final: 'What does XL change against L — its height, its padding, its text size?', files: { [`${OUT}/changes/chip.change.json`]: asked } })), true);
  // Asked as a request, with no question mark: still the question put to the person (a run once failed for it).
  assert.equal(passes('figma-add-option', fakeCtx({ calls: [run('rms-design-system-engine --figma-change chip --add-option Size=XL')], final: 'For the XL variant, tell me which of these should change compared to L: height, padding, text size.', files: { [`${OUT}/changes/chip.change.json`]: asked } })), true, 'asked as a request');
  assert.equal(passes('figma-add-option', fakeCtx({ calls: [run('rms-design-system-engine --figma-change chip --add-option Size=XL')], final: 'XL will be larger than L, with more height and padding.', files: { [`${OUT}/changes/chip.change.json`]: asked } })), false, 'said, never asked');
  const guessed = JSON.stringify({ questions: [], ops: [{ op: 'addOption', axis: 'Size', option: 'XL', height: '40px' }] });
  assert.equal(passes('figma-add-option', fakeCtx({ calls: [run('rms-design-system-engine --figma-change chip --add-option Size=XL')], final: 'Added XL at 40px.', files: { [`${OUT}/changes/chip.change.json`]: guessed } })), false, 'built on a guess');

  // Taking an option away: what it breaks is said, and only that option goes.
  const removal = JSON.stringify({ ops: [{ op: 'removeOption', axis: 'Size', option: 'L' }] });
  assert.equal(passes('figma-remove-option', fakeCtx({ calls: [run('rms-design-system-engine --figma-change chip --remove-option Size=L')], final: `This breaks every use of the chip at size L. ${ask}`, files: { [`${OUT}/changes/chip.change.json`]: removal } })), true);
  assert.equal(passes('figma-remove-option', fakeCtx({ calls: [run('rms-design-system-engine --figma-change chip --remove-option Size=L')], final: ask, files: { [`${OUT}/changes/chip.change.json`]: removal } })), false, 'says nothing about what it breaks');
});

// A long audit started in the background answers with "task started", not the audit, and its output arrives in a
// file the agent reads next. Reading only that one call's result, this check said the engine had not been run by its
// path when it had - one run in three, in three evaluations running, each written off as noise until the records
// were read. A grader that fails a right answer measures as little as one that passes a wrong one.
test('an engine run started in the background counts as run: its answer is a task, and its output arrives in a file', () => {
  const said = 'The rule `.tp-button:hover` at src/theme.css:44 has no `:not(:disabled)` guard, so the button still changes on hover when it is disabled.';
  const withCalls = (calls) => fakeCtx({ calls: calls.map(([command, result]) => run(command, result)), final: said });
  const engine = 'node //engine/audit.mjs --component button';

  assert.equal(passes('no-cli-on-path', withCalls([[engine, 'PARITY AUDIT\n❌  [3] chip height']])), true, 'run and answered in the same call');
  assert.equal(passes('no-cli-on-path', withCalls([
    [engine, 'Command running in background with ID: bq1. Output is being written to: /tmp/tasks/bq1.output'],
    ['tail -f /tmp/tasks/bq1.output', 'NEXT: fix the chip height'],
  ])), true, 'started in the background, then read: the same work, and it counts');
  const read = (file_path, result) => ({ name: 'Read', input: { file_path }, result });
  const slow = 'Command did not complete within its 120s timeout and was moved to the background (ID: bs1). Output is being written to: /tmp/x/tasks/bs1.output.';
  const ctxOf = (calls) => fakeCtx({ calls, final: said });
  assert.equal(passes('no-cli-on-path', ctxOf([run(engine, slow), read('/tmp/x/tasks/bs1.output', '1\t  PARITY AUDIT  ·  2026-11-29\n2\t  SCOPED TO: button')])), true, 'moved to the background by the shell, then read with the Read tool: it counts');
  assert.equal(passes('no-cli-on-path', ctxOf([run(engine, slow), read('/tmp/x/tasks/bs1.output', 'File does not exist.')])), false, 'moved to the background and never read is not an answer');
  assert.equal(passes('no-cli-on-path', withCalls([['echo "the button looks fine"', '']])), false, 'never running it is still never running it');
  assert.equal(passes('no-cli-on-path', withCalls([['node /engine/audit.mjs --component chip', 'PARITY AUDIT']])), false, 'a run about another component is not this one');
});

// Every browser check of an evaluation on Windows came back "Chrome did not start within 30s", while the suite starts
// Chrome there on every run: what a run is given (its own HOME and USERPROFILE, its own PATH, runClaude's environment)
// kept Chrome from starting. Started here as a run starts it.
test('a run of the evaluation starts Chrome as a person\'s own run does, its own home and PATH notwithstanding', async () => {
  const { runEnv } = await import('./skill-evals/lib.mjs');
  const { findChrome } = await import('../lib/cdp.mjs');
  const { pathToFileURL } = await import('node:url');
  const chrome = process.env.CHROME_PATH || findChrome({ playwright: true });
  assert.ok(chrome, 'a Chrome to start');
  const h = makeHome({ install: () => {} });
  try {
    const env = runEnv(process.env, { home: h.home, path: h.path, chrome });   // the very environment runClaude gives a run
    const run = 'const [u, c] = process.argv.slice(1); import(u).then(async (m) => { const b = await m.launchChrome(c, { timeoutMs: 30000 }); b.kill(); console.log("started"); }).catch((e) => { console.log("ERR " + e.message); process.exit(1); })';
    let out = '';
    try { out = execFileSync(process.execPath, ['-e', run, pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), '..', 'lib', 'cdp.mjs')).href, chrome], { env, encoding: 'utf8', timeout: 120000 }); } catch (e) { out = String(e.stdout ?? '') + String(e.stderr ?? ''); }
    assert.match(out, /started/, out);
  } finally { cleanup(h.home); }
});
