// A UI edit held until the agent has read what governs the components it places (read-first.mjs, guard.mjs): Vue,
// React, Angular and Web Components alike, in Claude Code (its transcript) and in Cursor and Codex (what the hooks saw).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeFixture } from './helpers.mjs';
import { placedComponents, sessionReads, governedBy, readFirstVerdict, tagIs, readCommand } from '../lib/read-first.mjs';
import { judge, otherToolHook } from '../lib/guard.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const catalog = { components: {
  OrbitCard: { description: 'A tile.', props: { tone: { type: 'enum', values: ['plain', 'loud'] } } },
  StatusPill: { description: 'A status.', selector: 'acme-status-pill', props: {} },
  Button: { description: 'An action.', props: { variant: { type: 'enum', values: ['primary', 'secondary'] } } },
} };
const project = () => makeFixture({ 'ds-config.json': { paths: {} }, 'contracts/catalog.json': catalog, 'src/pages/Home.vue': '<template>\n  <OrbitCard tone="plain" />\n</template>\n' });
const use = (name, input) => ({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', name, input }] } });
const said = (text) => ({ type: 'user', message: { role: 'user', content: text } });
let n = 0;
const transcript = (dir, entries) => { const t = join(dir, `t${n++}.jsonl`); writeFileSync(t, entries.map((e) => JSON.stringify(e)).join('\n') + '\n'); return t; };

test('what an edit places: the catalog\'s components by their tags, in every framework, never HTML\'s own', () => {
  const root = project();
  const write = (file, content) => ({ tool_name: 'Write', tool_input: { file_path: join(root, file), content } });
  assert.deepEqual(placedComponents(write('src/pages/New.vue', '<template><OrbitCard tone="loud" /></template>'), catalog, { root }), ['OrbitCard'], 'Vue');
  assert.deepEqual(placedComponents(write('src/pages/New.tsx', 'export const P = () => <><OrbitCard tone="loud" /><Button variant="primary">Go</Button></>;'), catalog, { root }), ['OrbitCard', 'Button'], 'React');
  assert.deepEqual(placedComponents(write('src/app/new.component.html', '<acme-orbit-card tone="loud"></acme-orbit-card>'), catalog, { root }), ['OrbitCard'], 'Angular');
  assert.deepEqual(placedComponents(write('src/new-page.ts', 'render() { return html`<acme-status-pill></acme-status-pill>`; }'), catalog, { root }), ['StatusPill'], 'Web Components (Lit), by the catalog\'s selector');
  assert.deepEqual(placedComponents(write('src/pages/New.html', '<button type="button">Go</button>'), catalog, { root }), [], 'HTML\'s own <button> is no component');
  assert.deepEqual(placedComponents(write('src/components/OrbitCard.vue', '<template><OrbitCard /></template>'), catalog, { root }), [], 'its own file is its definition');
  assert.deepEqual(placedComponents(write('src/pages/New.vue', '<template><Unknown /></template>'), catalog, { root }), [], 'only what the catalog knows');
  assert.deepEqual(placedComponents(write('notes.md', '<OrbitCard />'), catalog, { root }), [], 'not a UI file');
  // An edit that leaves the tag as it was places nothing; one that changes its props does.
  const ed = (o, n) => ({ tool_name: 'Edit', tool_input: { file_path: join(root, 'src/pages/Home.vue'), old_string: o, new_string: n } });
  assert.deepEqual(placedComponents(ed('<template>\n  <OrbitCard tone="plain" />', '<template>\n  <h1>Home</h1>\n  <OrbitCard tone="plain" />'), catalog, { root }), []);
  assert.deepEqual(placedComponents(ed('<OrbitCard tone="plain" />', '<OrbitCard tone="loud" />'), catalog, { root }), ['OrbitCard']);
  assert.equal(tagIs('button', 'Button'), false);
  assert.equal(tagIs('x-orbit-card', 'OrbitCard'), true);
});

test('what counts as having read it: its contract or page, the whole catalog, --query, the engine\'s MCP tools', () => {
  const reads = (entries, extra) => sessionReads(entries, extra);
  const has = (entries, extra = []) => governedBy('OrbitCard', reads(entries, extra), catalog.components.OrbitCard);
  assert.equal(has([use('Read', { file_path: '/p/contracts/OrbitCard.contract.json' })]), true, 'its contract');
  assert.equal(has([use('Read', { file_path: '/p/intent/components/orbit-card.md' })]), true, 'its page');
  assert.equal(has([use('Read', { file_path: '/p/contracts/catalog.json' })]), true, 'the whole catalog');
  assert.equal(has([use('Read', { file_path: '/p/contracts/llms.txt' })]), true);
  assert.equal(has([use('Bash', { command: 'rms-design-system-engine --query OrbitCard Button' })]), true, 'the query');
  assert.equal(has([use('Bash', { command: 'node ~/.claude/skills/rms-design-system-engine/audit.mjs --query "orbit card"' })]), true);
  assert.equal(has([use('Bash', { command: 'rms-design-system-engine --catalog' })]), true);
  assert.equal(has([use('Bash', { command: 'cat contracts/OrbitCard.contract.json' })]), true);
  assert.equal(has([use('mcp__rms-design-system-engine__query', { terms: ['OrbitCard'] })]), true, 'the MCP query');
  assert.equal(has([use('mcp__rms-design-system-engine__catalog', {})]), true);
  // What does not: another component's answer, its code, a Figma read, a query in the person's words.
  assert.equal(has([use('Bash', { command: 'rms-design-system-engine --query Button' })]), false);
  assert.equal(has([use('Read', { file_path: '/p/src/components/OrbitCard.vue' })]), false);
  assert.equal(has([use('mcp__figma__get_design_context', { nodeId: '1:2' })]), false);
  assert.equal(has([said('rms-design-system-engine --query OrbitCard')]), false);
  // What Cursor and Codex passed through the hooks.
  assert.equal(has([], [{ kind: 'shell', text: 'rms-design-system-engine --query OrbitCard' }]), true);
});

test('the verdict: held with the exact read, passed once it was read, and nothing asked with no session to read', () => {
  const root = project();
  const ev = (t) => ({ tool_name: 'Write', cwd: root, transcript_path: t, tool_input: { file_path: join(root, 'src/pages/New.vue'), content: '<template><OrbitCard tone="loud" /><Button variant="primary" /></template>' } });
  const t0 = transcript(root, [said('build the new page')]);
  const v = readFirstVerdict(ev(t0), { root, cfg: {}, entries: [said('build the new page')] });
  assert.equal(v.decision, 'deny');
  assert.match(v.reason, /places OrbitCard and Button in New\.vue before reading what governs them/);
  assert.ok(v.reason.includes(readCommand(['OrbitCard', 'Button'])), 'the one command that reads both');
  // Through the guard, from the transcript, as Claude Code runs it.
  assert.equal(judge(ev(t0), { cfg: {}, root, userText: 'build the new page' })?.decision, 'deny');
  const t1 = transcript(root, [said('build the new page'), use('Bash', { command: 'rms-design-system-engine --query OrbitCard Button' })]);
  assert.equal(judge(ev(t1), { cfg: {}, root, userText: 'build the new page' }), null, 'the second try passes');
  // No transcript and nothing remembered: the rule cannot be judged, so it does not apply. "hooks": false is off.
  assert.equal(readFirstVerdict(ev(undefined), { root, cfg: {}, entries: [] }), null);
  assert.equal(readFirstVerdict(ev(t0), { root, cfg: { hooks: false }, entries: [said('x')] }), null);
  // No catalog yet: nothing to hold to.
  const bare = makeFixture({ 'ds-config.json': {} });
  assert.equal(readFirstVerdict({ ...ev(t0), cwd: bare, tool_input: { file_path: join(bare, 'a.vue'), content: '<OrbitCard />' } }, { root: bare, cfg: {}, entries: [said('x')] }), null);
  // As a hook, the way Claude Code runs it.
  const run = (event) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'guard.mjs')], { input: JSON.stringify({ cwd: root, hook_event_name: 'PreToolUse', ...event }), encoding: 'utf8' }).stdout;
  assert.equal(JSON.parse(run(ev(t0))).hookSpecificOutput.permissionDecision, 'deny');
  assert.equal(run(ev(t1)), '');
});

test('Cursor and Codex: the shell commands the hooks saw are what the session read', async () => {
  const root = project();
  mkdirSync(join(root, 'src/app'), { recursive: true });
  const codex = (e) => ({ session_id: 's1', turn_id: 't1', cwd: root, model: 'm', ...e });
  const patch = `*** Begin Patch\n*** Add File: src/app/home.component.html\n+<acme-orbit-card tone="loud"></acme-orbit-card>\n*** End Patch`;
  await otherToolHook('codex', codex({ hook_event_name: 'UserPromptSubmit', prompt: 'Build the home page' }));
  const held = JSON.parse(await otherToolHook('codex', codex({ hook_event_name: 'PreToolUse', tool_name: 'apply_patch', tool_input: { command: patch } })));
  assert.equal(held.hookSpecificOutput.permissionDecision, 'deny');
  assert.match(held.hookSpecificOutput.permissionDecisionReason, /rms-design-system-engine --query OrbitCard/);
  await otherToolHook('codex', codex({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'rms-design-system-engine --query OrbitCard' } }));
  assert.equal(await otherToolHook('codex', codex({ hook_event_name: 'PreToolUse', tool_name: 'apply_patch', tool_input: { command: patch } })), '', 'read: it passes');
  // A new session has read nothing yet.
  await otherToolHook('codex', codex({ session_id: 's2', hook_event_name: 'UserPromptSubmit', prompt: 'Build the home page' }));
  assert.equal(JSON.parse(await otherToolHook('codex', codex({ session_id: 's2', hook_event_name: 'PreToolUse', tool_name: 'apply_patch', tool_input: { command: patch } }))).hookSpecificOutput.permissionDecision, 'deny');

  const cursor = (e) => ({ conversation_id: 'c1', generation_id: 'g1', cursor_version: '1.7.2', workspace_roots: [root], ...e });
  await otherToolHook('cursor', cursor({ hook_event_name: 'beforeSubmitPrompt', prompt: 'Build the home page' }));
  const write = cursor({ hook_event_name: 'preToolUse', tool_name: 'Write', tool_input: { file_path: 'src/pages/Home.tsx', contents: 'export default () => <Button variant="secondary">Go</Button>;' } });
  assert.equal(JSON.parse(await otherToolHook('cursor', write)).permission, 'deny');
  await otherToolHook('cursor', cursor({ hook_event_name: 'beforeShellExecution', command: 'rms-design-system-engine --query Button' }));
  assert.equal(JSON.parse(await otherToolHook('cursor', write)).permission, 'allow');
});
