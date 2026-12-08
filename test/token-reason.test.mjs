// token-reason.mjs - why a token holds the value it holds, put in front of an agent before it changes it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { tempDir } from './helpers.mjs';
import { tokenReasonVerdict } from '../lib/guard.mjs';
import { writeTokenUses } from '../lib/sign-off.mjs';
import { tokensIn, reasonsFor, reasonLines, reasonVerdict, reasonsInHistory, historyLines } from '../lib/token-reason.mjs';

const ctx = {
  decisions: [{ what: '--border-strong darkened', why: 'to clear 4.5:1 on the raised surface', by: 'QA', at: '2026-03-04T00:00:00Z' }],
  descriptions: { '--border-strong': 'Never lighten: it is the only border that passes AA on grey.' },
  lastChange: { '--border-strong': { by: 'QA', at: '2026-03-04', said: 'darker border for contrast' }, '--space-m': { said: 'update tokens' } },
};

test('only a value that moves counts', () => {
  const before = ':root { --border-strong: #767676; --space-m: 16px; }';
  assert.deepEqual(tokensIn(before, ':root { --border-strong: #9e9e9e; --space-m: 16px; }'),
    [{ name: '--border-strong', was: '#767676', now: '#9e9e9e' }]);
  // A token this edit introduces has no value to move away from, and nobody has had a chance to explain it.
  assert.deepEqual(tokensIn(before, `${before.slice(0, -1)} --new: 4px; }`), []);
  // The same value written another way is the same value.
  assert.deepEqual(tokensIn(before, ':root { --border-strong:  #767676 ; --space-m: 16px; }'), []);
  assert.deepEqual(tokensIn('', ''), []);
});

test('every reason known, the strongest first', () => {
  const found = reasonsFor('--border-strong', ctx);
  assert.deepEqual(found.map((r) => r.from), ['a decision', 'its description in Figma', 'the last change to it']);
  assert.match(found[0].said, /to clear 4\.5:1 on the raised surface \(QA, 2026-03-04\)/);
  // A commit message that only says what changed carries no reason, and is not worth an agent's turn.
  assert.deepEqual(reasonsFor('--space-m', ctx), []);
  assert.deepEqual(reasonsFor('--never-mentioned', ctx), []);
});

test('a token nobody explained says nothing at all', () => {
  const quiet = [{ name: '--x', was: '1px', now: '2px', reasons: reasonsFor('--x', ctx) }];
  assert.deepEqual(reasonLines(quiet), [], 'silence is the common case and stays cheap');
  assert.deepEqual(reasonLines([]), []);

  const loud = [{ name: '--border-strong', was: '#767676', now: '#9e9e9e', reasons: reasonsFor('--border-strong', ctx) }];
  const lines = reasonLines(loud).join('\n');
  assert.match(lines, /^This edit changes a token that somebody set on purpose/);
  assert.match(lines, /say what you are bending if you go ahead/);
  assert.match(lines, /--border-strong: #767676 → #9e9e9e/);
  assert.match(lines, /a decision: .*4\.5:1/);
  // A quiet token beside a loud one is not listed: only what has a reason is said.
  assert.doesNotMatch(reasonLines([...loud, ...quiet]).join('\n'), /--x/);
});

test('a value set on purpose is the person\'s to change, not the agent\'s', () => {
  const reasons = reasonsFor('--border-strong', ctx);
  const v = reasonVerdict([{ name: '--border-strong', was: '#767676', now: '#9e9e9e', reasons }]);
  assert.equal(v.decision, 'ask', 'the hook asks rather than denying: the person may still have a good reason');
  assert.match(v.reason, /holds its value for a recorded reason/);
  assert.match(v.reason, /a decision: .*4\.5:1/);
  assert.match(v.reason, /say what it bends/);
  assert.doesNotMatch(v.reason, / {2}/, 'said on one line, with no indentation carried in');
  // A value nobody explained is nobody's to defend, and passes without a word.
  assert.equal(reasonVerdict([{ name: '--x', was: '1px', now: '2px', reasons: [] }]), null);
  assert.equal(reasonVerdict([]), null);
});

test('a reason that lives only in the history is offered as a decision, never recorded alone', () => {
  const found = reasonsInHistory([
    { about: '--border-strong', said: 'darker border so it clears 4.5:1 on grey', by: 'QA', at: '2026-03-04', from: 'a commit' },
    { about: '--space-m', said: 'update tokens', from: 'a commit' },
    { about: 'chipFilter', said: 'moved the icon left because the label wrapped at 320px', from: 'a pull request' },
    { about: '', said: 'because of contrast', from: 'a Figma comment' },
  ]);
  assert.deepEqual(found.map((f) => f.about), ['--border-strong', 'chipFilter'],
    'a component counts as well as a token, and a message about nothing is dropped');
  assert.equal(found[0].kind, 'kept', 'offered in a kind the decisions log already keeps');
  // A message that describes the change rather than giving a cause stays in the history where it belongs.
  assert.deepEqual(reasonsInHistory([{ about: '--a', said: 'renamed the border tokens', from: 'a commit' }]), []);

  const lines = historyLines(found).join('\n');
  assert.match(lines, /A REASON THAT LIVES ONLY IN THE HISTORY {2}2:/);
  assert.match(lines, /chipFilter: moved the icon left because the label wrapped at 320px \(a pull request\)/);
  assert.match(lines, /Accept each one you still stand behind/, 'a person accepts it; the engine never records it alone');
  assert.deepEqual(historyLines([]), []);
});

test('end to end: the hook asks before an agent moves a value a commit explained', async () => {
  const dir = tempDir('why-'), theme = 'theme.css';
  writeFileSync(join(dir, theme), ':root {\n  --border-strong: #767676;\n}\n');
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ paths: { themeCSS: theme } }));
  execFileSync('git', ['init', '-q'], { cwd: dir });
  execFileSync('git', ['config', 'user.email', 'qa@example.com'], { cwd: dir });
  execFileSync('git', ['config', 'user.name', 'QA'], { cwd: dir });
  execFileSync('git', ['add', '-A'], { cwd: dir });
  execFileSync('git', ['commit', '-qm', 'darker border so it clears 4.5:1 on grey'], { cwd: dir });

  const edit = (content) => ({ hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: theme, content } });
  const cfg = { paths: { themeCSS: theme } };
  const asked = await tokenReasonVerdict(edit(':root {\n  --border-strong: #9e9e9e;\n}\n'), { root: dir, cfg });
  assert.equal(asked?.decision, 'ask', 'the value moved, and a person wrote why');
  assert.match(asked.reason, /the last change to it: darker border so it clears 4\.5:1 on grey/);
  assert.match(asked.reason, /say what it bends/);

  // The same file, a value nobody explained: nothing is asked.
  writeFileSync(join(dir, theme), ':root {\n  --border-strong: #767676;\n  --space-m: 16px;\n}\n');
  execFileSync('git', ['commit', '-qam', 'update tokens'], { cwd: dir });
  const quiet = await tokenReasonVerdict(edit(':root {\n  --border-strong: #767676;\n  --space-m: 20px;\n}\n'), { root: dir, cfg });
  assert.equal(quiet, null, 'a filler commit message is no reason, and the edit passes');

  // A file that is not the system's own values is never held this way.
  const other = await tokenReasonVerdict({ ...edit('x'), tool_input: { file_path: 'src/App.vue', content: 'x' } }, { root: dir, cfg });
  assert.equal(other, null);
});

// ── Every agent the engine supports is held the same way (CLAUDE.md: the same features in Claude Code, Codex, Cursor) ──
test('the hook asks in each agent, through its own protocol', async () => {
  const dir = tempDir('hooks-'), theme = 'theme.css';
  writeFileSync(join(dir, theme), ':root {\n  --border-strong: #767676;\n}\n');
  writeFileSync(join(dir, 'ds-config.json'), JSON.stringify({ paths: { themeCSS: theme } }));
  execFileSync('git', ['init', '-q'], { cwd: dir });
  execFileSync('git', ['config', 'user.email', 'qa@example.com'], { cwd: dir });
  execFileSync('git', ['config', 'user.name', 'QA'], { cwd: dir });
  execFileSync('git', ['add', '-A'], { cwd: dir });
  execFileSync('git', ['commit', '-qm', 'darker border so it clears 4.5:1 on grey'], { cwd: dir });
  // One component uses it, so the sign-off rule steps aside (guard.mjs valueHold): a token one component is drawn
  // with is that component's to change. What holds it then is its reason, and nothing else would.
  writeTokenUses(dir, { '--border-strong': ['Card'] });
  const moved = { file_path: theme, content: ':root {\n  --border-strong: #9e9e9e;\n}\n' };

  // Claude Code: the hook itself, over stdin, as its setting runs it.
  const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
  const r = spawnSync(process.execPath, [join(ENGINE, 'guard.mjs')], {
    input: JSON.stringify({ hook_event_name: 'PreToolUse', cwd: dir, tool_name: 'Write', tool_input: moved }),
    cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', CI: '1' }, timeout: 120000,
  });
  assert.equal(r.status, 0, 'a hook always exits 0');
  assert.match(r.stdout, /--border-strong/);
  assert.match(r.stdout, /clears 4\.5:1 on grey/);
  assert.match(r.stdout, /say what it bends/);

  // Codex and Cursor: the same verdict, each through its own event (agent-hooks.mjs normalize). Neither honours
  // "ask" before a file edit, so each is held with how to go on, which is what the engine does everywhere.
  const { otherToolHook } = await import('../lib/guard.mjs');
  const codex = await otherToolHook('codex', { hook_event_name: 'PreToolUse', cwd: dir, tool_name: 'Write', tool_input: moved }, { root: dir });
  assert.match(String(codex ?? ''), /clears 4\.5:1 on grey/, 'Codex is held the same way');
  const cursor = await otherToolHook('cursor', { hook_event_name: 'preToolUse', workspace_roots: [dir], tool_name: 'Write', tool_input: { file_path: theme, contents: moved.content } }, { root: dir });
  assert.match(String(cursor ?? ''), /clears 4\.5:1 on grey/, 'Cursor is held the same way');
});
