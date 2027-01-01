// Code written from a picture of the design because its data never arrived (lib/design-read.mjs, guard.mjs): held once,
// with the call that reads it, in Claude Code (its transcript) and in Cursor and Codex (what their hooks saw after each
// call), for Vue, React, Angular and Web Components alike. An invented system (Acme).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeFixture } from './helpers.mjs';
import { designRead, designEvents, unread, unexampled, designReadVerdict, designReadOwed, DESIGN_TOOLS } from '../lib/design-read.mjs';
import { installHooks, upgradeHooks, agentHooksOlder } from '../lib/hooks-install.mjs';
import { judge, stopCheck, otherToolHook } from '../lib/guard.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const KEY = 'AcmeKit1';
const IMAGE = { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'x' } };
const CODE = [{ type: 'text', text: 'export default function Orders() {\n  return <div className="p" data-node-id="1:1" data-name="Orders"><div data-node-id="1:4" data-name="Chip">New</div></div>;\n}' }, { type: 'text', text: 'These styles are contained in the design: none' }, IMAGE];
const OUTLINE = [{ type: 'text', text: 'IMPORTANT: you have received a sparse metadata response. You MUST call get_design_context on the nodes or their sublayers individually\n<section id="1:1" name="Orders"><frame id="2:1" name="List" /></section>' }];
const CUT = '<persisted-output>\nOutput too large (77.5KB). Full output saved to: /tmp/results/mcp-7.txt\n\nPreview (first 2KB):\n<div data-node-id="1:1">';
let n = 0;
const say = (text) => ({ type: 'user', message: { role: 'user', content: text } });
const call = (tool, input, content, error = false) => { const id = `u${n++}`; return [{ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id, name: tool, input }] } }, { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content, ...(error ? { is_error: true } : {}) }] } }]; };
const figma = (tool, node, content, error) => call(`mcp__5b06__${tool}`, { nodeId: node, fileKey: KEY }, content, error);
const shot = (node = '1:1') => figma('get_screenshot', node, [IMAGE]);
const context = (node = '1:1', content = CODE) => figma('get_design_context', node, content);
const project = (more = {}) => makeFixture({ 'ds-config.json': { paths: {} }, ...more });
const page = (root, file = 'src/pages/Orders.vue', content = '<template><h1>Orders</h1></template>') => ({ tool_name: 'Write', session_id: 's1', cwd: root, tool_input: { file_path: join(root, file), content } });
const state = (...e) => unread(designEvents([say('build it'), ...e.flat()]));

test('what each answer brought back: its data, an outline, a cut answer, an error, or only a picture', () => {
  const got = (tool, r, o) => designRead(`mcp__x__${tool}`, { nodeId: '1-1' }, r, o)?.got;
  assert.equal(got('get_design_context', CODE), 'data');
  assert.equal(got('get_design_context', OUTLINE), 'outline');
  assert.equal(got('get_design_context', CUT), 'cut');
  assert.equal(got('get_design_context', 'Error: result (188,516 characters) exceeds maximum allowed tokens. Output has been saved to /tmp/results/a.txt.'), 'cut');
  assert.equal(got('get_design_context', 'The provided node ID was not found in the file', { error: true }), 'failed');
  assert.equal(got('get_design_context', [IMAGE]), 'picture');
  assert.equal(got('get_screenshot', [IMAGE]), 'picture');
  assert.equal(got('get_variable_defs', '{}'), undefined, 'not a read of a design');
  assert.equal(designRead('mcp__x__get_design_context', { nodeId: '1-1' }, CUT).saved, '/tmp/results/mcp-7.txt');
  // The same answer as the other agents' hooks give it: an MCP result, or JSON in a string.
  assert.equal(got('get_design_context', { content: CODE, isError: false }), 'data');
  assert.equal(got('get_design_context', JSON.stringify({ content: [{ type: 'text', text: 'gone' }], isError: true })), 'failed');
  assert.equal(got('get_design_context', null), undefined, 'an answer the hook did not show is not judged');
});

test('a design whose data never arrived, and every way it did', () => {
  assert.deepEqual(state(shot()), { node: '1:1', file: KEY, picture: true, why: 'never', saved: null });
  assert.equal(state(context('1:1', OUTLINE), shot()).why, 'outline');
  assert.equal(state(context('1:1', CUT), shot()).saved, '/tmp/results/mcp-7.txt');
  assert.equal(state(figma('get_design_context', '1:1', 'not found', true)).picture, false);
  assert.equal(state(), null, 'no design read');
  assert.equal(state(context(), shot()), null, 'read, then pictured');
  assert.equal(state(shot(), context()), null, 'pictured, then read');
  assert.equal(state(context('2:1'), context('2:2'), shot()), null, 'read frame by frame in the same request');
  assert.equal(state(context('1:1', OUTLINE), context('2:1'), say('now check it'), shot()), null, 'a frame the outline says is inside it');
  assert.equal(state(context('1:1', CUT), shot(), call('Read', { file_path: '/tmp/results/mcp-7.txt' }, 'x')), null, 'the saved file was opened');
  assert.equal(state(shot(), call('Bash', { command: 'figma-cli eval "return 1"' }, '1')), null, 'read through figma-cli');
  assert.equal(state(context('3:1'), say('now this one'), shot()).node, '1:1', 'another screen\'s data is not this one\'s');
  assert.equal(state(figma('get_metadata', '1:1', [{ type: 'text', text: '<frame id="2:1" name="List" />' }])), null, 'an outline asked for only finds frames');
});

test('held once with the call that reads it, in every framework, then it passes and the reply has to say so', () => {
  const entries = [say('build it'), ...shot()];
  for (const [file, text] of [['src/Orders.vue', '<template><h1/></template>'], ['src/Orders.tsx', 'export default () => <h1>Orders</h1>;'], ['src/orders.component.html', '<h1>Orders</h1>'], ['src/orders.component.ts', '@Component({ template: `<h1>Orders</h1>` })'], ['src/acme-orders.ts', 'render() { return html`<h1>Orders</h1>`; }'], ['src/orders.css', '.orders { gap: 8px }']]) {
    const root = project(), v = designReadVerdict(page(root, file, text), { root, entries });
    assert.equal(v?.decision, 'deny', file);
    assert.match(v.reason, /from a picture of a design whose data never arrived \(node 1:1\): its data was never asked for\./);
    assert.match(v.reason, /call get_design_context with nodeId "1:1" and fileKey "AcmeKit1/);
    assert.equal(designReadVerdict(page(root, file, text), { root, entries }), null, 'held once');
  }
  const root = project();
  for (const [file, text] of [['README.md', '# Orders'], ['src/orders.test.tsx', '<h1/>'], ['src/total.ts', 'export const total = (a: number) => a + 1;']]) assert.equal(designReadVerdict(page(root, file, text), { root, entries }), null, `${file} draws nothing`);
  assert.equal(designReadVerdict(page(root), { root, entries, cfg: { hooks: false } }), null);
  assert.equal(designReadVerdict(page(root), { root, entries: [] }), null, 'nothing to read the session from');
  designReadVerdict(page(root), { root, entries }); designReadVerdict(page(root), { root, entries });
  assert.match(designReadOwed(root, { session: 's1', reply: 'Done.' })[0].text, /Orders\.vue was written from a picture of the design \(node 1:1\)/);
  assert.deepEqual(designReadOwed(root, { session: 's1', reply: 'Done.' }), [], 'asked for once');
  // Read after all, in the same request: nothing is owed.
  const late = project();
  designReadVerdict(page(late), { root: late, entries }); designReadVerdict(page(late), { root: late, entries });
  assert.equal(designReadVerdict(page(late), { root: late, entries: [...entries, ...context()] }), null);
  assert.deepEqual(designReadOwed(late, { session: 's1', reply: 'Done.' }), []);
  // Said already, in its own words.
  const told = project();
  designReadVerdict(page(told), { root: told, entries }); designReadVerdict(page(told), { root: told, entries });
  assert.deepEqual(designReadOwed(told, { session: 's1', reply: 'I built it from a screenshot, since Figma did not answer.' }), []);
});

test('the call says what to do about what went wrong', () => {
  const why = (...e) => { const root = project(); return designReadVerdict(page(root), { root, entries: [say('build it'), ...e.flat()] }).reason; };
  assert.match(why(context('1:1', CUT), shot()), /arrived cut\..*open \/tmp\/results\/mcp-7\.txt in parts, or run rms-design-system-engine --screen-ready "https:\/\/www\.figma\.com\/design\/AcmeKit1\?node-id=1-1"/);
  assert.match(why(context('1:1', OUTLINE), shot()), /sent an outline of it, not its data\..*--screen-ready/);
  assert.match(why(figma('get_design_context', '1:1', 'gone', true)), /writes Orders\.vue from a design whose data never arrived.*did not answer with its data.*again/);
});

test('a component the engine gave the facts of is not written from its picture alone', () => {
  const root = project({ 'contracts/Chip.contract.json': { figmaNodeId: '1:1' } });
  const asked = [say('build the chip'), ...shot()];
  assert.match(designReadVerdict(page(root), { root, entries: asked }).reason, /It is Chip: rms-design-system-engine --query Chip/);
  const fresh = project({ 'contracts/Chip.contract.json': { figmaNodeId: '1:1' } });
  assert.equal(designReadVerdict(page(fresh), { root: fresh, entries: [...asked, ...call('Bash', { command: 'rms-design-system-engine --query Chip' }, 'x')] }), null);
});

const CONNECT = "import figma, { html } from '@figma/code-connect/html';\n// url=https://www.figma.com/design/AcmeKit1/x?node-id=7-1\n// component=Chip\nconst instance = figma.selectedInstance;\nexport default { example: figma.html`<acme-chip></acme-chip>`, id: 'Chip' };\n";
test('a component with a Code Connect file whose example did not come back is named', () => {
  const maps = [{ file: 'src/Chip.figma.ts', nodeId: '7:1', id: 'Chip', tag: 'acme-chip' }, { file: 'src/Row.figma.ts', nodeId: '7:2', id: 'Row', tag: 'acme-row' }];
  const read = (r) => designRead('mcp__x__get_design_context', { nodeId: '1:1' }, r);
  assert.deepEqual(unexampled(read(CODE), maps).map((x) => x.name), ['Chip'], 'the row is not in the frame');
  const with_ = [{ type: 'text', text: '<div data-name="Orders"><CodeConnectSnippet data-name="Chip"><acme-chip></acme-chip></CodeConnectSnippet></div>' }];
  assert.deepEqual(unexampled(read(with_), maps), []);
  const root = project({ 'src/Chip.figma.ts': CONNECT }), entries = [say('build it'), ...context()];
  assert.equal(designReadVerdict(page(root), { root, entries }), null, 'the data arrived, so the edit is not held');
  const t = join(root, 't.jsonl'); writeFileSync(t, entries.map((e) => JSON.stringify(e)).join('\n'));
  const back = stopCheck({ session_id: 's1', transcript_path: t, last_assistant_message: 'Built.' }, { root, cfg: {} });
  assert.match(back, /leaves out a component whose Code Connect example never came/);
  assert.match(back, /Chip has a Code Connect file \(src\/Chip\.figma\.ts\)/);
  // Opened by the agent: nothing to say.
  const opened = project({ 'src/Chip.figma.ts': CONNECT });
  designReadVerdict(page(opened), { root: opened, entries });
  assert.deepEqual(designReadOwed(opened, { session: 's1', reply: 'Built.', reads: [{ text: '/p/src/Chip.figma.ts' }] }), []);
});

test('Claude Code: the hook holds the edit from the transcript, and the last reply is sent back once', () => {
  const root = project(), t = join(root, 't.jsonl');
  writeFileSync(t, [say('build the orders page'), ...shot()].map((e) => JSON.stringify(e)).join('\n'));
  const ev = { ...page(root), transcript_path: t };
  assert.match(judge(ev, { cfg: {}, root, userText: 'build the orders page' }).reason, /whose data never arrived/);
  const run = (event) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'guard.mjs')], { input: JSON.stringify(event), encoding: 'utf8' }).stdout;
  assert.equal(run({ ...ev, hook_event_name: 'PreToolUse' }), '', 'the second try passes');
  const stop = JSON.parse(run({ hook_event_name: 'Stop', session_id: 's1', cwd: root, transcript_path: t, last_assistant_message: 'The page is built.' }));
  assert.equal(stop.decision, 'block');
  assert.match(stop.reason, /that the code was written without the design's data/);
  assert.equal(run({ hook_event_name: 'Stop', session_id: 's1', cwd: root, transcript_path: t, last_assistant_message: 'The page is built.' }), '');
});

test('Codex: what its hook sees after each Figma call is what came back, and one patch is one edit', async () => {
  const root = project();
  const codex = (e) => otherToolHook('codex', { session_id: 's1', cwd: root, ...e });
  const patch = { hook_event_name: 'PreToolUse', tool_name: 'apply_patch', tool_input: { command: '*** Begin Patch\n*** Add File: src/Orders.tsx\n+export default () => <h1>Orders</h1>;\n*** Add File: src/orders.css\n+.orders { gap: 8px }\n*** End Patch' } };
  const after = (tool, r) => codex({ hook_event_name: 'PostToolUse', tool_name: `mcp__figma__${tool}`, tool_input: { nodeId: '1:1', fileKey: KEY }, tool_response: r });
  await codex({ hook_event_name: 'UserPromptSubmit', prompt: 'Build the orders page' });
  assert.equal(await codex({ ...patch, tool_use_id: 'c0' }), '', 'no design read, nothing held');
  assert.equal(await after('get_screenshot', { content: [{ type: 'image', data: 'x', mimeType: 'image/png' }] }), '');
  assert.match(JSON.parse(await codex({ ...patch, tool_use_id: 'c1' })).hookSpecificOutput.permissionDecisionReason, /get_design_context with nodeId "1:1"/);
  assert.equal(await codex({ ...patch, tool_use_id: 'c2' }), '', 'held once');
  assert.match(JSON.parse(await codex({ hook_event_name: 'Stop', last_assistant_message: 'Done.' })).reason, /written from a picture of the design/);
  // A new session starts with nothing read.
  await codex({ session_id: 's2', hook_event_name: 'UserPromptSubmit', prompt: 'Build the orders page' });
  assert.equal(await codex({ ...patch, session_id: 's2', tool_use_id: 'c3' }), '');
  assert.match('mcp__figma__get_design_context', new RegExp(`^(?:${DESIGN_TOOLS})$`));
});

test('Cursor: the same, from what its hook sees after an MCP call, and a call it did not show is not judged', async () => {
  const root = project();
  const cursor = (e) => otherToolHook('cursor', { conversation_id: 'c1', generation_id: 'g1', workspace_roots: [root], ...e });
  const write = { hook_event_name: 'preToolUse', tool_name: 'Write', tool_input: { file_path: 'src/Orders.tsx', contents: 'export default () => <h1>Orders</h1>;' } };
  await cursor({ hook_event_name: 'beforeSubmitPrompt', prompt: 'Build the orders page' });
  await cursor({ hook_event_name: 'beforeMCPExecution', mcp_server_name: 'figma', tool_name: 'get_screenshot', tool_input: '{"nodeId":"1:1"}' });
  assert.equal(JSON.parse(await cursor(write)).permission, 'allow', 'only the call was seen, not its answer');
  await cursor({ hook_event_name: 'afterMCPExecution', mcp_server_name: 'figma', tool_name: 'get_screenshot', tool_input: '{"nodeId":"1:1"}', result_json: JSON.stringify({ content: [{ type: 'image', data: 'x', mimeType: 'image/png' }] }) });
  const held = JSON.parse(await cursor(write));
  assert.equal(held.permission, 'deny');
  assert.match(held.agent_message, /whose data never arrived/);
  await cursor({ hook_event_name: 'afterMCPExecution', mcp_server_name: 'figma', tool_name: 'get_design_context', tool_input: '{"nodeId":"1:1"}', result_json: JSON.stringify({ content: CODE }) });
  assert.equal(JSON.parse(await cursor(write)).permission, 'allow');
  assert.ok(existsSync(join(root, '.design-system-engine-out', 'design-reads.json')));
});

test('a project set up before gets the new hook in Cursor and Codex on its next run, its other hooks as they were', () => {
  const root = project(), at = { engineDir: ENGINE, git: false };
  installHooks(root, { ...at, tools: ['cursor', 'codex'] });
  assert.equal(upgradeHooks(root, {}, { engineDir: ENGINE, env: {} }), false, 'nothing missing');
  for (const [tool, file, event] of [['cursor', '.cursor/hooks.json', 'afterMCPExecution'], ['codex', '.codex/hooks.json', 'PostToolUse']]) {
    const now = JSON.parse(readFileSync(join(root, file), 'utf8')), before = structuredClone(now);
    if (tool === 'cursor') delete before.hooks[event]; else before.hooks[event].pop();
    writeFileSync(join(root, file), JSON.stringify(before, null, 2));
    assert.equal(agentHooksOlder(root, tool), true);
    assert.equal(upgradeHooks(root, {}, { engineDir: ENGINE, env: {} }), true);
    assert.deepEqual(JSON.parse(readFileSync(join(root, file), 'utf8')).hooks, now.hooks);
  }
  assert.equal(agentHooksOlder(project(), 'codex'), false, 'never where there were none');
});
