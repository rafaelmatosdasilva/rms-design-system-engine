// A request held against the team's rules before anything is built (request-hold.mjs, guard.mjs): the rule a request
// breaks, its source and the three ways on, said when the request arrives, and an edit held until the person answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeFixture } from './helpers.mjs';
import { requestHolds, holdText, heldFor, noteHold } from '../lib/request-hold.mjs';
import { judge, holdPrompt, otherToolHook } from '../lib/guard.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const catalog = { components: {
  Button: { props: { variant: { type: 'enum', values: ['primary', 'secondary'] }, size: { type: 'enum', values: ['xs', 'm'] }, icon: { type: 'boolean' } },
    neverTogether: [{ props: { Size: 'XS', Icon: 'True' }, code: { size: 'xs', icon: 'true' }, from: 'figma' }] },
  Dialog: { props: {}, whenNotToUse: 'Never on small screens: use Sheet instead.' },
  Sheet: { props: {} },
  OrbitCard: { props: {}, neverCombineWith: ['OrbitCard'] },
  StatusPill: { props: {} },
} };
const authored = { guards: [{ kind: 'max', component: 'Button', props: { variant: 'primary' }, max: 1, rule: 'At most one primary Button per screen.' }] };
const layer = { entities: [
  { kind: 'pattern', name: 'Actions', file: 'patterns/actions.md', rules: ['Each screen has one primary action.'] },
  { kind: 'component', name: 'Dialog', file: 'components/dialog.md', whenNotToUse: ['On mobile, where a Sheet fits better.'] },
  { kind: 'component', name: 'StatusPill', file: 'components/status-pill.md', rules: ['Never put a StatusPill inside a Button.'] },
] };
const ctx = { catalog, authored, layer, owners: { Actions: 'Design lead' } };
const holds = (t) => requestHolds(t, ctx);

test('the rules a request breaks: a count, a screen size, a pair, a nesting, each with its source', () => {
  const two = holds('Add a second primary button to the checkout screen');
  assert.deepEqual(two.map((h) => h.what), ['more than 1 Button with variant="primary" on one screen', 'more than one main action on a screen']);
  assert.match(two[0].source, /contract\.authored\.json/);
  assert.equal(two[0].way, 'keep 1 Button with variant="primary" on the screen, and make the others variant="secondary"');
  const main = holds('Add another main action on the review page');
  assert.equal(main.length, 1);
  assert.match(main[0].source, /the Actions page of the intent layer \(patterns\/actions\.md\)/);
  assert.equal(main[0].decider, 'Design lead', 'whoever decides for the page');
  const dialog = holds('Show a Dialog on mobile to confirm the payment');
  assert.equal(dialog.length, 1, 'one hold, every rule that says it');
  assert.equal(dialog[0].rules.length, 2);
  assert.equal(dialog[0].way, 'use Sheet on a small screen instead of Dialog');
  assert.deepEqual(holds('Add an xs button with an icon').map((h) => h.what), ['Button with size="xs" and icon="true"']);
  assert.deepEqual(holds('Put a orbit card inside a orbit card').map((h) => h.what), ['OrbitCard inside OrbitCard']);
  assert.deepEqual(holds('Add a status pill inside the button').map((h) => h.what), ['StatusPill inside Button'], 'a rule on a page, read for what holds it');
  // In Portuguese too.
  assert.equal(holds('Adiciona um segundo botão primário no ecrã').length, 1);
});

test('precise before complete: what the request does not ask for is never held', () => {
  for (const t of ['Add more padding to the primary button', 'Add a Dialog to confirm deletion', 'Fix the button colour', 'Add a primary button', 'Put the orbit card next to another orbit card', 'Use the sheet on mobile']) assert.deepEqual(holds(t), [], t);
  assert.deepEqual(requestHolds('Add a second primary button', {}), [], 'nothing read yet: nothing to hold to');
});

test('the words the agent reads: which rule, where, and the three ways, with their commands', () => {
  const text = holdText(holds('Add another main action on the review page'));
  assert.match(text, /Stop before building: make no edit/);
  assert.match(text, /"Each screen has one primary action\." \(the Actions page/);
  assert.match(text, /1\. Keep to the rule: keep one main action on the screen/);
  assert.match(text, /2\. Make an exception for this screen: .*rms-design-system-engine --decision "Actions" "An exception for <the screen>: more than one main action on a screen" --why "<their reason>"/);
  assert.match(text, /3\. Propose changing the rule: Design lead, who decides for Actions .*rms-design-system-engine --draft "Actions" "Rules"/);
  assert.equal(holdText([]), null);
});

const project = () => makeFixture({ 'ds-config.json': { paths: {} }, 'contracts/catalog.json': catalog, 'contract.authored.json': authored });

test('as the request hook: said with the request, an edit held until the person answers, and their answer lets it through', async () => {
  const root = project();
  const ask = 'Add a second primary button to the checkout screen';
  const said = await holdPrompt({ prompt: ask, session_id: 's1' }, { root, cfg: {} });
  assert.match(said, /At most one primary Button per screen/);
  assert.ok(heldFor(root, { session: 's1', latest: ask }));
  const edit = { tool_name: 'Edit', session_id: 's1', cwd: root, tool_input: { file_path: join(root, 'src/Checkout.vue'), old_string: 'a', new_string: 'b' } };
  const v = judge(edit, { cfg: {}, root, userText: ask });
  assert.equal(v.decision, 'deny');
  assert.match(v.reason, /asked for what a rule of the team rules out/);
  assert.equal(judge({ ...edit, tool_input: { file_path: join(root, 'notes.md') } }, { cfg: {}, root, userText: ask }), null, 'only code waits');
  // The person answers: a new message, read when it arrives. Choosing the exception is no new hold.
  assert.equal(heldFor(root, { session: 's1', latest: 'Make it an exception, the checkout needs both' }), null);
  assert.equal(await holdPrompt({ prompt: 'Make an exception: two primary buttons on checkout, the payment needs both', session_id: 's1' }, { root, cfg: {} }), null);
  assert.equal(heldFor(root, { session: 's1' }), null, 'cleared');
  assert.equal(await holdPrompt({ prompt: 'Why are two primary buttons not allowed?', session_id: 's1' }, { root, cfg: {} }), null, 'a question asks to build nothing');
  assert.equal(await holdPrompt({ prompt: ask }, { root, cfg: { hooks: false } }), null);
  // A command's words are its arguments.
  assert.match(await holdPrompt({ prompt: `/rms-design-system-engine ${ask}`, session_id: 's2' }, { root, cfg: {} }), /Stop before building/);
  assert.ok(heldFor(root, { session: 's2', latest: ask }), 'the transcript keeps the command\'s words');
  noteHold(root, {});
});

test('as Claude Code runs it, and in Codex and Cursor', async () => {
  const root = project();
  const run = (event) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'guard.mjs')], { input: JSON.stringify({ cwd: root, ...event }), encoding: 'utf8' }).stdout;
  const out = JSON.parse(run({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: 'Add a second primary button to the checkout screen' }));
  assert.match(out.hookSpecificOutput.additionalContext, /The three ways, in the person's choice/);
  assert.equal(run({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: 'thanks' }), '');
  const t = join(root, 't.jsonl');
  writeFileSync(t, JSON.stringify({ type: 'user', message: { role: 'user', content: 'Add a second primary button to the checkout screen' } }) + '\n');
  run({ hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: 'Add a second primary button to the checkout screen' });
  const held = JSON.parse(run({ hook_event_name: 'PreToolUse', session_id: 's1', transcript_path: t, tool_name: 'Write', tool_input: { file_path: join(root, 'src/Checkout.tsx'), content: 'x' } }));
  assert.equal(held.hookSpecificOutput.permissionDecision, 'deny');

  const codex = (e) => ({ session_id: 'c1', turn_id: 't1', cwd: root, model: 'm', ...e });
  assert.match(await otherToolHook('codex', codex({ hook_event_name: 'UserPromptSubmit', prompt: 'Show a Dialog on mobile to confirm' })), /use Sheet on a small screen instead of Dialog/);
  const patch = `*** Begin Patch\n*** Update File: src/Pay.tsx\n@@\n-old\n+new\n*** End Patch`;
  assert.equal(JSON.parse(await otherToolHook('codex', codex({ hook_event_name: 'PreToolUse', tool_name: 'apply_patch', tool_input: { command: patch } }))).hookSpecificOutput.permissionDecision, 'deny');
  // Cursor adds nothing to a prompt: the hold reaches the agent with the edit it holds.
  const cursor = (e) => ({ conversation_id: 'k1', generation_id: 'g1', cursor_version: '1.7.2', workspace_roots: [root], ...e });
  await otherToolHook('cursor', cursor({ hook_event_name: 'beforeSubmitPrompt', prompt: 'Put a orbit card inside a orbit card on the home page' }));
  const c = JSON.parse(await otherToolHook('cursor', cursor({ hook_event_name: 'preToolUse', tool_name: 'Write', tool_input: { file_path: 'src/Home.vue', contents: '<div />' } })));
  assert.equal(c.permission, 'deny');
  assert.match(c.agent_message, /OrbitCard never contains OrbitCard/);
});
