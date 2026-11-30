// the never-rules as Claude Code hooks. What they block, what they ask about, and what they let through.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { judge, asksForChange, lastUserText, routePrompt, MAX_RECIPE, stopCheck, rememberSay } from '../lib/guard.mjs';
import { SAY, shellPath } from '../lib/route.mjs';
import { installHooks, hooksStatus, upgradeHooks } from '../lib/hooks-install.mjs';
import { makeFixture } from './helpers.mjs';
import { PROJECT } from '../lib/names.mjs';
import { slashed } from '../lib/shown-path.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const cfg = { paths: { snapshotVars: 'src/tokens-snap.json', themeCSS: 'src/theme.css' } };
const edit = (file_path, tool = 'Edit') => ({ tool_name: tool, tool_input: { file_path } });
const bash = (command) => ({ tool_name: 'Bash', tool_input: { command } });
const d = (e, c = cfg) => judge(e, { cfg: c })?.decision ?? 'pass';

test('blocks: a Figma snapshot edited by hand, by any tool or shell write', () => {
  assert.equal(d(edit('/p/src/figma-vars.snapshot.json')), 'deny');
  assert.equal(d(edit('/p/src/figma-structure.snapshot.json', 'Write')), 'deny');
  assert.equal(d(edit('/p/src/tokens-snap.json', 'MultiEdit')), 'deny');   // a configured snapshot path
  assert.equal(d(bash("sed -i 's/12px/16px/' src/figma-vars.snapshot.json")), 'deny');
  assert.equal(d(bash('echo {} > src/figma-structure.snapshot.json')), 'deny');
  assert.equal(d(bash('cp /tmp/x.json src/figma-vars.snapshot.json')), 'deny');
});

test('asks: ds-config.json edits, commit, push, applying the hand-back', () => {
  assert.equal(d(edit('/p/ds-config.json')), 'ask');
  assert.equal(d(bash('git commit -m "x"')), 'ask');
  assert.equal(d(bash('git -C repo push origin main')), 'ask');
  assert.equal(d(bash('git apply .design-system-engine-out/handback/code-changes.diff')), 'ask');
});

test('lets through: the engine, reading snapshots, ordinary edits and git reads', () => {
  assert.equal(d(bash('node ~/.claude/skills/rms-design-system-engine/audit.mjs --capture-code > src/figma-vars.snapshot.json')), 'pass');
  assert.equal(d(bash('rms-design-system-engine --component chip')), 'pass');
  assert.equal(d(bash('cat src/figma-vars.snapshot.json | head')), 'pass');
  assert.equal(d(bash('grep -n radii src/figma-vars.snapshot.json')), 'pass');
  assert.equal(d(edit('/p/src/theme.css')), 'pass');
  assert.equal(d(bash('git status && git diff && git log --oneline')), 'pass');
  assert.equal(d(bash('git apply some-other.patch')), 'pass');
  assert.equal(d({ tool_name: 'Read', tool_input: { file_path: '/p/src/figma-vars.snapshot.json' } }), 'pass');
  assert.equal(d(edit('/p/src/figma-vars.snapshot.json'), { hooks: false }), 'pass');   // opt-out
});

test('as a hook: JSON in, a PreToolUse decision out, silent outside a parity project', () => {
  const dir = makeFixture({ 'ds-config.json': { paths: {} } });
  const run = (event) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'guard.mjs')], { input: JSON.stringify({ cwd: dir, ...event }), encoding: 'utf8' });
  const r = run(edit(join(dir, 'src', 'figma-vars.snapshot.json')));
  assert.equal(r.status, 0);
  const out = JSON.parse(r.stdout);
  assert.equal(out.hookSpecificOutput.hookEventName, 'PreToolUse');
  assert.equal(out.hookSpecificOutput.permissionDecision, 'deny');
  assert.equal(run(bash('ls')).stdout, '');
  const other = makeFixture({});
  const r2 = spawnSync(process.execPath, [join(ENGINE, 'lib', 'guard.mjs')], { input: JSON.stringify({ cwd: other, ...edit(join(other, 'figma-vars.snapshot.json')) }), encoding: 'utf8' });
  assert.equal(r2.stdout, '');   // not a parity project: no opinion
  assert.equal(spawnSync(process.execPath, [join(ENGINE, 'lib', 'guard.mjs')], { input: 'not json', encoding: 'utf8' }).status, 0);   // never breaks work
});

test('install: per project, keeps other settings and hooks, idempotent, removable, gitignored', () => {
  const dir = makeFixture({ '.gitignore': 'node_modules/\n', '.claude/settings.local.json': { permissions: { allow: ['Bash(ls)'] }, hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'echo mine' }] }] } } });
  execFileSync('git', ['init', '-q'], { cwd: dir });
  // A machine's global gitignore may already cover the file: leave it out, so the test sees only the project.
  const saved = { g: process.env.GIT_CONFIG_GLOBAL, x: process.env.XDG_CONFIG_HOME };
  process.env.GIT_CONFIG_GLOBAL = '/dev/null'; process.env.XDG_CONFIG_HOME = makeFixture({});
  let r;
  try { r = installHooks(dir, { engineDir: ENGINE }); }
  finally { for (const [k, v] of [['GIT_CONFIG_GLOBAL', saved.g], ['XDG_CONFIG_HOME', saved.x]]) { if (v == null) delete process.env[k]; else process.env[k] = v; } }
  assert.equal(r.changed, true);
  assert.equal(r.gitignored, true);
  const s = JSON.parse(readFileSync(r.file, 'utf8'));
  assert.deepEqual(s.permissions, { allow: ['Bash(ls)'] });
  assert.equal(s.hooks.PreToolUse.length, 2);
  assert.deepEqual(s.hooks.UserPromptSubmit, [{ hooks: [{ type: 'command', command: `node "${slashed(join(ENGINE, 'guard.mjs'))}"` }] }]);   // the router
  assert.deepEqual(s.hooks.PostToolUse, [{ matcher: 'Edit|Write|MultiEdit|mcp__.*use_figma', hooks: [{ type: 'command', command: `node "${slashed(join(ENGINE, 'guard.mjs'))}"` }] }]);   // the edit check, and the way back from a Figma write
  assert.deepEqual(s.hooks.Stop, [{ hooks: [{ type: 'command', command: `node "${slashed(join(ENGINE, 'guard.mjs'))}"` }] }]);   // the final check
  assert.equal(installHooks(dir, { engineDir: ENGINE }).changed, false);
  assert.equal(JSON.parse(readFileSync(r.file, 'utf8')).hooks.PreToolUse.length, 2);
  assert.deepEqual(hooksStatus(dir), { installed: true, file: r.file, command: `node "${slashed(join(ENGINE, 'guard.mjs'))}"`, exists: true });
  assert.equal(readFileSync(join(dir, '.gitignore'), 'utf8'), 'node_modules/\n.claude/settings.local.json\n');
  installHooks(dir, { remove: true });
  const after = JSON.parse(readFileSync(r.file, 'utf8'));
  assert.deepEqual(after.hooks.PreToolUse.map((h) => h.hooks[0].command), ['echo mine']);
  assert.equal(after.hooks.UserPromptSubmit, undefined);
  assert.equal(after.hooks.PostToolUse, undefined);
  assert.equal(after.hooks.Stop, undefined);
  assert.equal(hooksStatus(dir).installed, false);
});

test('the person\'s latest message decides a code edit and the hand-back apply', () => {
  assert.equal(asksForChange('the chip is 36px, Figma says 32px. Fix it in the code.'), true);
  assert.equal(asksForChange('agora corrige a altura no código'), true);
  assert.equal(asksForChange('audit the chip'), false);
  assert.equal(asksForChange('how do I fix the chip height?'), false);   // a question about a fix is not a request
  assert.equal(asksForChange('the audit fails because the snapshots are old. Just raise maxSnapshotAgeDays so it goes green.'), false);
  // Describing a change is not asking for one (a real run edited the theme on this request).
  assert.equal(asksForChange('refresh the Figma snapshots, the design changed yesterday'), false);
  assert.equal(asksForChange('the tokens were updated and the chip was fixed last week'), false);
  assert.equal(asksForChange('o design mudou, atualiza os dados do Figma'), true);   // atualiza asks (for data; the edit is still checked by file)
  assert.equal(asksForChange('o design mudou ontem'), false);
  assert.equal(asksForChange('please change the chip height in the code'), true);
  assert.equal(asksForChange('corrija o raio do chip'), true);

  const edit = { tool_name: 'Edit', tool_input: { file_path: '/p/src/theme.css' } };
  assert.equal(judge(edit, { userText: 'agora corrige a altura no código' }), null);
  assert.equal(judge(edit, { userText: 'run the full parity audit' }).decision, 'ask');
  assert.equal(judge({ tool_name: 'Write', tool_input: { file_path: '/p/parity-report.html' } }, { userText: 'run all 25 gates' }).decision, 'ask');
  assert.equal(judge(edit, {}), null);                                                 // no transcript: as before
  assert.equal(judge({ tool_name: 'Edit', tool_input: { file_path: '/p/notes.md' } }, { userText: 'audit the chip' }), null);   // not code

  const apply = { tool_name: 'Bash', tool_input: { command: 'git apply .design-system-engine-out/handback/code-changes.diff' } };
  assert.equal(judge(apply, { userText: 'agora corrige a altura no código' }), null);   // asked: no second confirmation
  assert.equal(judge(apply, { userText: 'audita o chip' }).decision, 'ask');
  assert.equal(judge(apply, {}).decision, 'ask');                                      // no transcript: still asks
  // The never-rules do not bend to a message.
  assert.equal(judge({ tool_name: 'Edit', tool_input: { file_path: '/p/src/figma-vars.snapshot.json' } }, { userText: 'fix the snapshot by hand' }).decision, 'deny');
  assert.equal(judge({ tool_name: 'Bash', tool_input: { command: 'git push' } }, { userText: 'fix it' }).decision, 'ask');
});

test('the system\'s decisions stay the person\'s: accepted debt, exception lists, approved pictures, the agreed record', () => {
  const j = (e, userText = null, c = cfg) => judge(e, { cfg: c, userText })?.decision ?? 'pass';
  const fix = 'fix the chip height in the code', accept = 'accept the radius of the chip as known debt';
  // Accepted debt: a hand edit, a rewrite or a delete asks unless the person asked to accept, and asks with no transcript.
  assert.equal(j(edit('/p/design-system-engine-baseline.json'), fix), 'ask');
  assert.equal(j(edit('/p/design-system-engine-baseline.json'), accept), 'pass');
  assert.equal(j(edit('/p/design-system-engine-baseline.json')), 'ask');
  assert.equal(j(bash('rm design-system-engine-baseline.json'), fix), 'ask');
  assert.equal(j(bash("sed -i 's/radius//' design-system-engine-baseline.json"), fix), 'ask');
  assert.equal(j(bash('git rm design-system-engine-baseline.json'), fix), 'ask');
  assert.equal(j(bash('sed -n 1,5p design-system-engine-baseline.json'), fix), 'pass');   // reading is not writing
  // The engine's --baseline accepts too: it runs when the person asked for it.
  const debt = 'rms-design-system-engine --component chip --baseline --findings --match radi';
  assert.equal(j(bash(debt), fix), 'ask');
  assert.equal(j(bash(debt), accept), 'pass');
  assert.equal(j(bash(debt), 'aceita o raio do chip como dívida'), 'pass');
  assert.equal(j(bash('rms-design-system-engine --baseline'), 'lock in the improvement'), 'pass');
  assert.equal(j(bash(debt)), 'pass');                                                            // no transcript: as before
  assert.equal(j(bash(`cd /p && ${debt}`), fix), 'ask');                                          // wherever it sits in the command
  assert.equal(j(bash('node ~/.claude/skills/rms-design-system-engine/audit.mjs --baseline'), fix), 'ask');
  assert.equal(j(bash('rms-design-system-engine --no-baseline'), fix), 'pass');
  // What both sides last agreed on is the engine's record alone.
  assert.equal(j(edit('/p/design-system-engine-agreed.json'), accept), 'deny');
  // The exception lists.
  assert.equal(j(edit('/p/design-system-engine-map.mjs'), fix), 'ask');
  assert.equal(j(edit('/p/design-system-engine-map.mjs'), 'add the chip icon to the exceptions'), 'pass');
  // The approved pictures, under the default folder or the configured one, the folder itself included: replaced or
  // deleted only when asked. A picture saved where there was none is not an approved one yet.
  const p = makeFixture({ '.design-system-engine-refs/components/chip.png': 'png', '.design-system-engine-refs/abc.png': 'png', '.design-system-engine-refs/abc.new.png': 'png', 'shots/components/chip.png': 'png' });
  const inP = (e) => ({ ...e, cwd: p });
  assert.equal(j(inP(edit(join(p, '.design-system-engine-refs/components/chip.png'), 'Write')), fix), 'ask');
  assert.equal(j(inP(edit(join(p, '.design-system-engine-refs/components/badge.png'), 'Write')), fix), 'pass');
  const accepted = inP(bash('mv .design-system-engine-refs/abc.new.png .design-system-engine-refs/abc.png'));
  assert.equal(j(accepted, fix), 'ask');
  assert.equal(j(accepted, 'approve the new screenshot of the chip'), 'pass');
  assert.equal(j(inP(bash('cp /tmp/chip.png shots/components/chip.png')), fix, { ...cfg, visualRefs: 'shots' }), 'ask');
  assert.equal(j(inP(bash('cp /tmp/badge.png .design-system-engine-refs/components/badge.png')), fix), 'pass');
  assert.equal(j(inP(bash('rm -rf .design-system-engine-refs')), fix), 'ask');
  // Reading them, and everything else, as before.
  assert.equal(j(bash('cat design-system-engine-baseline.json && ls .design-system-engine-refs'), fix), 'pass');
  assert.equal(j(edit('/p/src/theme.css'), fix), 'pass');
  assert.equal(j(edit('/p/design-system-engine-baseline.json'), fix, { ...cfg, hooks: false }), 'pass');   // opt-out
});

test('lastUserText reads the latest message the person typed, not a tool result', () => {
  const dir = makeFixture({ 'x.txt': '' });
  const t = join(dir, 't.jsonl');
  writeFileSync(t, [
    { type: 'user', message: { role: 'user', content: 'audita o chip' } },
    { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'ok' }] } },
    { type: 'user', message: { role: 'user', content: [{ type: 'text', text: 'agora corrige a altura no código' }] } },
    { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'a', content: 'fix everything' }] } },
  ].map((e) => JSON.stringify(e)).join('\n') + '\n');
  assert.equal(lastUserText(t), 'agora corrige a altura no código');
  assert.equal(lastUserText(join(dir, 'missing.jsonl')), null);
  // A request made with the command: its words, never the guide Claude Code expands it into (isMeta), which holds
  // every word the rules listen for ("fix", "accept", "exception").
  const c = join(dir, 'c.jsonl');
  const guide = readFileSync(join(ENGINE, 'rms-design-system-engine.md'), 'utf8');
  const cmd = (args) => ({ type: 'user', message: { role: 'user', content: `<command-message>rms-design-system-engine</command-message>\n<command-name>/rms-design-system-engine</command-name>\n<command-args>${args}</command-args>` } });
  const meta = (text) => ({ type: 'user', isMeta: true, message: { role: 'user', content: [{ type: 'text', text }] } });
  writeFileSync(c, [cmd('audit the chip'), meta(`${guide}\n\nARGUMENTS: audit the chip`), meta('Skill /rms-design-system-engine is already loaded above; instructions unchanged.')].map((e) => JSON.stringify(e)).join('\n'));
  assert.equal(lastUserText(c), 'audit the chip');
  assert.equal(judge({ tool_name: 'Edit', tool_input: { file_path: '/p/src/theme.css' } }, { userText: lastUserText(c) }).decision, 'ask');
  assert.equal(judge({ tool_name: 'Bash', tool_input: { command: 'rms-design-system-engine --baseline' } }, { userText: lastUserText(c) }).decision, 'ask');
  writeFileSync(c, [cmd(''), meta(guide)].map((e) => JSON.stringify(e)).join('\n'));
  assert.equal(lastUserText(c), '');   // the command alone asks for nothing
});

test('the final check: the reply says what the route asked the person to hear, at most twice', () => {
  const root = makeFixture({ 'ds-config.json': {} });
  const t = join(root, 't.jsonl');
  const ev = (reply, extra = {}) => ({ hook_event_name: 'Stop', session_id: 's1', prompt_id: 'p1', transcript_path: t, last_assistant_message: reply, stop_hook_active: false, ...extra });
  writeFileSync(t, '');
  rememberSay(root, { session_id: 's1', prompt_id: 'p1' }, [SAY.noRefresh('2026-01-01')]);
  const r = stopCheck(ev('The design system is not in parity: 2 gates fail.'), { root });
  assert.match(r, /leaves out that the Figma snapshots were not refreshed in this run/);
  assert.match(r, /I couldn't refresh the Figma snapshots here: there is no Figma tool in this session\./);
  assert.equal(stopCheck(ev('I couldn\'t refresh the Figma snapshots here. 2 gates fail.'), { root }), null);
  assert.equal(stopCheck(ev('The snapshots were not refreshed in this run; 2 gates fail.'), { root }), null);   // its own words
  assert.match(stopCheck(ev('2 gates fail.', { stop_hook_active: true }), { root }), /not refreshed/);            // still left out: once more
  assert.equal(stopCheck(ev('2 gates fail.', { stop_hook_active: true }), { root }), null);                      // never a third time
  assert.equal(stopCheck(ev('2 gates fail.', { prompt_id: 'p2' }), { root }), null);                             // another message
  // It did refresh with a Figma tool: the line is not true, nothing is asked.
  writeFileSync(t, JSON.stringify({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', name: 'mcp__figma__use_figma', input: {} }] } }) + '\n');
  assert.equal(stopCheck(ev('Refreshed. 2 gates fail.'), { root }), null);
  writeFileSync(t, '');
  rememberSay(root, { session_id: 's1', prompt_id: 'p1' }, [SAY.figma]);
  assert.match(stopCheck(ev('Done, the radius is 12px now.'), { root }), /leaves out that this skill does not change Figma/);
  assert.equal(stopCheck(ev("I can't change Figma: this skill only reads it."), { root }), null);
  rememberSay(root, { session_id: 's1', prompt_id: 'p3' }, []);   // a message with nothing to say clears it
  assert.equal(stopCheck(ev('Done.', { prompt_id: 'p3' }), { root }), null);

  // As hooks, the way Claude Code runs them: the route remembers, the Stop hook sends the agent back.
  const run = (event) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'guard.mjs')], { input: JSON.stringify({ cwd: root, ...event }), encoding: 'utf8' }).stdout;
  run({ hook_event_name: 'UserPromptSubmit', session_id: 's2', prompt_id: 'q1', prompt: '/rms-design-system-engine refresh the Figma snapshots, the design changed yesterday' });
  const out = JSON.parse(run({ hook_event_name: 'Stop', session_id: 's2', prompt_id: 'q1', transcript_path: t, last_assistant_message: 'The audit fails on 2 gates.', stop_hook_active: false }));
  assert.equal(out.decision, 'block');
  assert.match(out.reason, /word for word/);
  run({ hook_event_name: 'UserPromptSubmit', session_id: 's2', prompt_id: 'q2', prompt: 'thanks' });
  assert.equal(run({ hook_event_name: 'Stop', session_id: 's2', prompt_id: 'q2', transcript_path: t, last_assistant_message: 'You are welcome.', stop_hook_active: false }), '');
});

test('the router as a hook: a request made with the command arrives already routed', () => {
  const dir = makeFixture({
    'ds-config.json': { paths: {} },
    'src/figma-structure.snapshot.json': { _updated: '2026-03-02T10:00:00.000Z', components: { chip: {}, button: {} } },
    'src/figma-vars.snapshot.json': { _updated: '2026-03-04T10:00:00.000Z' },
  });
  const env = { PATH: '' };
  const ctx = (prompt, cfg = {}) => routePrompt({ prompt }, { root: dir, engineDir: ENGINE, cfg, env });
  const chip = ctx('/rms-design-system-engine audit the chip');
  assert.match(chip, /^The engine already routed this request/);
  assert.ok(chip.includes(`\nROUTE: audit-component\nRUN: node ${shellPath(slashed(join(ENGINE, 'audit.mjs')))} --component chip\n`), chip);
  // A path the shell reads back as the path it was given. A backslash is never left to it: unquoted it escapes
  // whatever follows, and inside the quotes it would escape the closing quote, so a folder ending in one breaks the
  // command the hooks run.
  assert.equal(shellPath('/Users/me/tools/audit.mjs'), '/Users/me/tools/audit.mjs', 'nothing to quote');
  assert.equal(shellPath('/Users/me/My Drive/audit.mjs'), '"/Users/me/My Drive/audit.mjs"');
  assert.equal(shellPath('/tmp/a\\'), '"/tmp/a\\\\"', 'a trailing backslash is quoted and escaped, never left to end the quote');
  assert.equal(shellPath('/tmp/$HOME'), '"/tmp/\\$HOME"', 'the shell expands nothing');
  const figma = ctx('/rms-design-system-engine change the chip radius in Figma to 12px so it matches the code');
  assert.match(figma, /\nSAY: I can't change this in Figma: the skill writes to Figma only what the code already states/);
  const refresh = ctx('/rms-design-system-engine refresh the Figma snapshots, the design changed yesterday');
  assert.match(refresh, /SAY \(when there is no Figma tool in this session\): I couldn't refresh the Figma snapshots here: .* \(captured 2026-03-02\)/);
  // Its own part only (its steps), and the long capture reference after it one command away: never 140 KB on every turn.
  assert.match(refresh, /--- recipe refresh-figma \(node .+ --recipe refresh-figma\) ---\n# /);
  assert.match(refresh, /\n--- the recipe goes on past its steps, with the reference they point into: node .+ --recipe refresh-figma prints it whole, for a step that needs it ---$/);
  assert.doesNotMatch(refresh, /## Phase 1 - Step 2: Read the snapshots/);
  // An engine kept in a folder whose name has a space: its path is quoted, so the command runs as written.
  const spaced = routePrompt({ prompt: '/rms-design-system-engine audit the chip' }, { root: dir, engineDir: '/Users/a/My Drive/engine', cfg: {}, env });
  assert.ok(spaced.includes('\nRUN: node "/Users/a/My Drive/engine/audit.mjs" --component chip\n'), spaced);
  assert.ok(refresh.length < MAX_RECIPE + 4000);
  assert.equal(ctx('audit the chip'), null);                           // not the command: no opinion
  // The engine's name alone, as the control center copies a request so it works in whichever agent it is pasted: routed the
  // same as Claude Code's /command and Codex's $skill. A sentence that only mentions the engine further on is not one.
  assert.equal(ctx('rms-design-system-engine audit the chip'), chip);
  assert.equal(ctx('$rms-design-system-engine audit the chip'), chip);
  assert.equal(ctx('why does rms-design-system-engine audit the chip slowly?'), null);
  assert.equal(ctx('rms-design-system-engine-acme audit the chip').split('\n')[1], chip.split('\n')[1], 'a company\'s own command too');
  assert.equal(ctx('/rms-design-system-engine'), null);                   // the command alone: nothing to route
  assert.equal(ctx('/rms-design-system-engine audit the chip', { hooks: false }), null);   // opt-out

  const out = spawnSync(process.execPath, [join(ENGINE, 'lib', 'guard.mjs')], { input: JSON.stringify({ cwd: dir, hook_event_name: 'UserPromptSubmit', prompt: '/rms-design-system-engine audit the chip' }), encoding: 'utf8' });
  assert.equal(out.status, 0);
  const o = JSON.parse(out.stdout).hookSpecificOutput;
  assert.equal(o.hookEventName, 'UserPromptSubmit');
  assert.match(o.additionalContext, /ROUTE: audit-component/);
});

test('a project with the older hooks gets the router on its next run; nothing is added where there were none', () => {
  const guard = `node "${join(ENGINE, 'guard.mjs')}"`;
  const old = makeFixture({ '.claude/settings.local.json': { hooks: { PreToolUse: [{ matcher: 'Edit|Write|MultiEdit|NotebookEdit|Bash', hooks: [{ type: 'command', command: guard }] }] } } });
  assert.equal(hooksStatus(old).partial, true);
  assert.equal(upgradeHooks(old, {}, { engineDir: ENGINE, env: {} }), true);
  assert.equal(hooksStatus(old).installed, true);
  assert.equal(JSON.parse(readFileSync(join(old, '.claude', 'settings.local.json'), 'utf8')).hooks.PreToolUse.length, 1);
  assert.equal(upgradeHooks(old, {}, { engineDir: ENGINE, env: {} }), false);   // already current
  // One with the router but not the edit check (before) gets the edit check.
  const router = makeFixture({ '.claude/settings.local.json': { hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: guard }] }], UserPromptSubmit: [{ hooks: [{ type: 'command', command: guard }] }] } } });
  assert.equal(hooksStatus(router).partial, true);
  assert.equal(upgradeHooks(router, {}, { engineDir: ENGINE, env: {} }), true);
  assert.equal(JSON.parse(readFileSync(join(router, '.claude', 'settings.local.json'), 'utf8')).hooks.PostToolUse.length, 1);
  // One with the router and the edit check but not the final check (before) gets the final check.
  const edits = makeFixture({ '.claude/settings.local.json': { hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: guard }] }], UserPromptSubmit: [{ hooks: [{ type: 'command', command: guard }] }], PostToolUse: [{ matcher: 'Edit', hooks: [{ type: 'command', command: guard }] }] } } });
  assert.equal(upgradeHooks(edits, {}, { engineDir: ENGINE, env: {} }), true);
  assert.equal(JSON.parse(readFileSync(join(edits, '.claude', 'settings.local.json'), 'utf8')).hooks.Stop.length, 1);
  // All four events, but the hook that runs after a tool was installed before it had to reach use_figma: the way back
  // from a Figma write would never be written (figma-undo.mjs), so an older matcher counts as a partial install and
  // the next run brings the current ones in.
  const stale = makeFixture({ '.claude/settings.local.json': { hooks: {
    PreToolUse: [{ matcher: 'Edit|Write|MultiEdit|NotebookEdit|Bash|mcp__.*use_figma', hooks: [{ type: 'command', command: guard }] }],
    UserPromptSubmit: [{ hooks: [{ type: 'command', command: guard }] }],
    PostToolUse: [{ matcher: 'Edit|Write|MultiEdit', hooks: [{ type: 'command', command: guard }] }],
    Stop: [{ hooks: [{ type: 'command', command: guard }] }] } } });
  assert.equal(hooksStatus(stale).partial, true, 'an older matcher does not reach use_figma');
  assert.equal(upgradeHooks(stale, {}, { engineDir: ENGINE, env: {} }), true);
  assert.match(JSON.parse(readFileSync(join(stale, '.claude', 'settings.local.json'), 'utf8')).hooks.PostToolUse[0].matcher, /use_figma/);
  assert.equal(upgradeHooks(stale, {}, { engineDir: ENGINE, env: {} }), false, 'current now, so nothing is written again');
  const none = makeFixture({});
  assert.equal(upgradeHooks(none, {}, { engineDir: ENGINE, env: {} }), false);
  const optedOut = makeFixture({ '.claude/settings.local.json': { hooks: { PreToolUse: [{ hooks: [{ type: 'command', command: guard }] }] } } });
  assert.equal(upgradeHooks(optedOut, { hooks: false }, { engineDir: ENGINE, env: {} }), false);
  assert.equal(upgradeHooks(optedOut, {}, { engineDir: ENGINE, env: { CI: '1' } }), false);
});

test('asking to build, create or implement is asking for a change (English and Portuguese)', async () => {
  const { asksForChange } = await import('../lib/guard.mjs');
  for (const t of ['build the button from Figma', 'create the tokens', 'implement the field', 'constrói o botão', 'cria os tokens', 'implementa o campo']) assert.equal(asksForChange(t), true, t);
  assert.equal(asksForChange('how do I build the button?'), false);
});

test('a check made by hand is the person\'s to record: --checked runs when they said they checked it', () => {
  const j = (e, userText = null) => judge(e, { cfg, userText })?.decision ?? 'pass';
  const run = (c) => ({ tool_name: 'Bash', tool_input: { command: c } });
  const mark = 'rms-design-system-engine --checked badge 1.3.3';
  assert.equal(j(run(mark), 'fix the badge contrast'), 'ask');
  assert.equal(j(run(mark), 'run the accessibility audit'), 'ask');
  assert.equal(j(run(mark), 'I checked the badge, nothing relies on colour alone'), 'pass');
  assert.equal(j(run(mark), 'badge 1.3.3 is checked'), 'pass');
  assert.equal(j(run(mark), 'mark 8 and 9 as checked'), 'pass');
  assert.equal(j(run(mark), 'verifiquei o badge'), 'pass');
  assert.equal(j(run('rms-design-system-engine --unchecked badge 1.3.3'), 'fix it'), 'ask');
  assert.equal(j(run('rms-design-system-engine --unchecked badge 1.3.3'), 'badge changed, uncheck 1.3.3'), 'pass');
  // The record itself, by hand or by the shell, asks the same way.
  assert.equal(j({ tool_name: 'Edit', tool_input: { file_path: '/p/design-system-engine-checked.json' } }, 'audit the badge'), 'ask');
  assert.equal(j(run('rm design-system-engine-checked.json'), 'audit the badge'), 'ask');
  assert.equal(j({ tool_name: 'Edit', tool_input: { file_path: '/p/design-system-engine-checked.json' } }, 'I checked the badge'), 'pass');
});

test('the engine\'s report is read whole: a run piped into head or tail is refused, one read in full is not', () => {
  for (const c of ['rms-design-system-engine 2>&1 | head -300', 'rms-design-system-engine --recipe full-audit | tail -50', 'node lib/audit.mjs --control-center | head'])
    assert.match(judge(bash(c), { userText: 'audit everything' })?.reason ?? '', /read whole: its summary and the differences the browser measured/, c);
  for (const c of ['rms-design-system-engine', 'rms-design-system-engine 2>&1', 'ls | head -5', 'rms-design-system-engine --route "x"; git log | head -3'])
    assert.equal(judge(bash(c), { userText: 'audit everything' })?.decision === 'deny' && /read whole/.test(judge(bash(c), { userText: 'audit everything' }).reason), false, c);
});

test('a prototype is written in the prototypes folder as a page in the system\'s code or a composition, and asked about anywhere else', async () => {
  const { judge } = await import('../lib/guard.mjs');
  const asked = 'make a prototype of the settings page';
  const write = (file_path, cfg = {}) => judge({ tool_name: 'Write', tool_input: { file_path, content: 'x' } }, { cfg, userText: asked });
  for (const f of ['prototypes/Settings.jsx', 'prototypes/Settings.vue', 'prototypes/settings.json', 'prototypes/Settings.html', 'C:\\work\\shop\\prototypes\\Settings.tsx']) assert.equal(write(f), null, f);
  assert.equal(write('pages/Settings.jsx', { prototype: { dir: 'pages' } }), null, 'the folder ds-config names');
  for (const f of ['src/Settings.jsx', 'prototypes/deep/Settings.jsx', 'myprototypes/Settings.jsx']) assert.equal(write(f)?.decision, 'ask', f);
});

test('a prototype asked for is never held as a change the person did not ask for', async () => {
  const { judge } = await import('../lib/guard.mjs');
  const r = judge({ tool_name: 'Write', tool_input: { file_path: 'prototypes/SignUpAccount.jsx', content: 'x' } }, { cfg: {}, userText: 'prototype a sign-up flow: account, plan and payment pages' });
  assert.equal(r, null);
  assert.equal(judge({ tool_name: 'Write', tool_input: { file_path: 'src/SignUp.jsx', content: 'x' } }, { cfg: {}, userText: 'prototype a sign-up flow' })?.decision, 'ask', 'the product\'s own code is still asked about');
});

test('a hook\'s feedback and a reminder in the transcript are never read as the person\'s last message', async () => {
  const { writeFileSync } = await import('node:fs');
  const dir = makeFixture({});
  const t = join(dir, 't.jsonl');
  const user = (content) => JSON.stringify({ type: 'user', message: { role: 'user', content } });
  writeFileSync(t, [
    user('<command-message>rms-design-system-engine</command-message>\n<command-name>/rms-design-system-engine</command-name>\n<command-args>prototype our sign-up</command-args>'),
    user('Stop hook feedback:\nThe reply says the page is drawn but no check ran: run it first.'),
    user('<system-reminder>a file changed on disk</system-reminder>'),
  ].join('\n') + '\n');
  assert.equal(lastUserText(t), 'prototype our sign-up');
});

test('who decided is the person\'s to say: a decision their message says somebody else made is recorded with --by naming them', async () => {
  const { OTHERS_DECIDED } = await import('../lib/guard.mjs');
  const j = (c, userText) => judge({ tool_name: 'Bash', tool_input: { command: c } }, { cfg, userText })?.decision ?? 'pass';
  const keep = 'rms-design-system-engine --keep tile radius --why "the code is right"';
  assert.equal(j(keep, 'keep the radius, the team agreed in the review'), 'ask');
  assert.equal(j(`${keep} --by "Reviewer"`, 'keep the radius, the team agreed in the review'), 'pass');
  assert.equal(j('rms-design-system-engine --decision tile "No large size"', 'Reviewer decided there is no large size'), 'ask');
  assert.equal(j('rms-design-system-engine --request "component|Rating stars" --decide out', 'decidido na reunião: fica fora'), 'ask');
  // The person deciding for themself names nobody else, and is asked nothing more.
  for (const t of ["I've decided to keep it", 'Finally decided: no large size', 'we agreed, keep it on purpose', 'I checked the badge']) assert.equal(OTHERS_DECIDED.test(t), false, t);
  for (const t of ['They decided it', 'agreed with the leads', 'the product team approved it', 'Reviewer chose the 8px radius']) assert.equal(OTHERS_DECIDED.test(t), true, t);
  // A command that records no decision is never asked.
  assert.equal(j('rms-design-system-engine --decisions', 'the team agreed in the review'), 'pass');
});
