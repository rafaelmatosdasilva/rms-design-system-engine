// Whether anything in a project leads its agents to the design system: the health report and the list of agent layers
// read it in one place, so each case here is asked of both.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { MCP_FILES, agentReach, namesSystem, reaches, serverSetUp } from '../lib/agent-reach.mjs';
import { harnessOf } from '../lib/harness.mjs';
import { health, readEvidence } from '../lib/system-health.mjs';
import { figmaFilesNamed } from '../lib/figma-files.mjs';
import { rulesSection } from '../lib/agent-rules.mjs';
import { makeFixture } from './helpers.mjs';

const CONTRACTS = { 'contracts/llms.txt': 'x', 'contracts/button.contract.json': {}, 'contracts/catalog.json': { components: { Button: {}, Tab: {} } } };
const entry = (file, server) => {
  if (file.endsWith('.toml')) return `[mcp_servers.design-system]\n${Object.entries(server).map(([k, v]) => `${k} = ${JSON.stringify(v)}`).join('\n')}\n`;
  return { [file.startsWith('.vscode') ? 'servers' : 'mcpServers']: { 'design-system': server } };
};
const node = (path, more = {}) => ({ command: 'node', args: [path, '--project=.'], ...more });
// Both answers on one project, and that they agree.
async function both(files) {
  const dir = makeFixture({ ...CONTRACTS, ...files });
  const learn = health(await readEvidence(dir)).find((r) => r.id === 'learn');
  const [, mcp, rules] = harnessOf(dir, {}, { engineDir: '/e' }).find((l) => l.layer === 'A way to ask').parts;
  const said = learn.evidence.join('\n');
  assert.equal(/an MCP server set up \(/.test(said), mcp.on, said);
  assert.equal(/agent instructions that name the system \(/.test(said), rules.on, said);
  assert.equal(learn.rating, mcp.on || rules.on ? 'good' : 'mixed', said);
  return { dir, learn, said, mcp, rules, servers: agentReach(dir).servers };
}

test('a server whose file is there is found in each of the five setup files, by a relative path and a whole one', async () => {
  assert.equal(MCP_FILES.length, 5);
  for (const file of MCP_FILES) {
    const r = await both({ 'tools/mcp.mjs': '', [file]: entry(file, node('./tools/mcp.mjs')) });
    assert.equal(r.mcp.on, true, file);
    assert.ok(r.mcp.what.includes(`(${file})`), r.mcp.what);
    assert.deepEqual(r.servers.map((s) => [s.file, s.state]), [[file, 'there']]);
    const whole = makeFixture({ [file]: entry(file, node(join(r.dir, 'tools', 'mcp.mjs'))) });
    assert.equal(agentReach(whole).servers[0].state, 'there', file);
  }
});

test('a server whose file is not there is not set up, and both say which file names it', async () => {
  for (const file of MCP_FILES) {
    const r = await both({ [file]: entry(file, node('gone/mcp.mjs')) });
    assert.equal(r.mcp.on, false, file);
    for (const text of [r.mcp.what, r.said]) assert.ok(text.includes(`${file} names gone/mcp.mjs, and no file is there`), text);
    assert.match(r.said, /nothing leads an agent to it: no MCP server that can start/);
    assert.ok(r.mcp.fix.includes(file), r.mcp.fix);
  }
  // A folder of that name is no server.
  const dir = makeFixture({ '.mcp.json': entry('.mcp.json', node('tools/mcp.mjs')) });
  mkdirSync(join(dir, 'tools', 'mcp.mjs'), { recursive: true });
  assert.equal(agentReach(dir).servers[0].state, 'missing');
});

test('a server the files cannot answer for is said as not checked, never as missing', async () => {
  const cases = [
    [{ command: 'npx', args: ['-y', 'rms-design-system-engine', 'mcp'] }, /it runs from a package \(npx\)/],
    [{ url: 'https://tools.example.com/mcp' }, /it runs on another address/, 'rms-design-system-engine'],
    [{ command: 'docker', args: ['run', 'acme/design-system-engine'] }, /it is started by another program \(docker\)/],
    [{ command: 'sh', args: ['-c', 'node /e/mcp.mjs'] }, /it is started by another program \(sh\)/],
    [node('${ENGINE_HOME}/mcp.mjs'), /its path holds a variable/],
  ];
  for (const [server, why, name = 'ds'] of cases) {
    const r = await both({ '.mcp.json': { mcpServers: { [name]: server } } });
    assert.equal(r.mcp.on, true, r.mcp.what);
    assert.match(r.mcp.what, why);
    assert.match(r.learn.unseen.join('\n'), why);
    assert.doesNotMatch(r.said, /cannot start|nothing leads/);
  }
});

test('the workspace folder, a working folder and a file with comments are read as the tools read them', () => {
  const at = (files) => agentReach(makeFixture({ 'tools/mcp.mjs': '', ...files })).servers.map((s) => s.state);
  assert.deepEqual(at({ '.vscode/mcp.json': entry('.vscode/mcp.json', node('${workspaceFolder}/tools/mcp.mjs')) }), ['there']);
  assert.deepEqual(at({ '.codex/config.toml': entry('.codex/config.toml', node('mcp.mjs', { cwd: 'tools' })) }), ['there']);
  assert.deepEqual(at({ '.vscode/mcp.json': '{\n  // the engine\n  "servers": { "ds": { "command": "node", "args": ["tools/mcp.mjs",], "url": "http://x//y" }, },\n}\n' }), ['there']);
  assert.deepEqual(at({ '.mcp.json': '{ "mcpServers": { "ds": { "args": ["tools/mcp.mjs"' }), ['not checked']);
});

test('another server, or the engine only mentioned, is not the engine\'s server', () => {
  const dir = makeFixture({
    '.mcp.json': { mcpServers: { figma: { url: 'https://mcp.example.com' }, files: { command: 'npx', args: ['-y', 'files-server', '/work/rms-design-system-engine'] }, other: { command: 'node', args: ['server.js'] } } },
    '.codex/config.toml': '[projects."/work/rms-design-system-engine"]\ntrust_level = "trusted"\n# [mcp_servers.ds]\n# args = ["mcp.mjs"]\n',
  });
  assert.deepEqual(agentReach(dir).servers, []);
});

test('an instruction file that says nothing of the system leads nobody there, and both say so', async () => {
  const r = await both({ 'AGENTS.md': 'Use tabs. Write tests.\n' });
  assert.equal(r.rules.on, false);
  assert.match(r.rules.what, /AGENTS\.md: nothing about it/);
  assert.match(r.said, /agent instructions that say nothing of the system: AGENTS\.md/);
  assert.match(r.said, /nothing leads an agent to it: no MCP server set up, and no agent instructions that name the system/);
  assert.match(r.learn.unseen.join('\n'), /only on a person's own computer/);
  assert.equal(reaches(agentReach(r.dir)), false);
});

test('an instruction file that names the system counts, wherever the agent tool keeps it', async () => {
  for (const file of ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', '.cursor/rules/ui.mdc', '.github/copilot-instructions.md']) {
    const r = await both({ [file]: 'Use tabs.\nBuild the UI with our design system.\n' });
    assert.equal(r.rules.on, true, file);
    assert.ok(r.rules.what.includes(`(${file})`), r.rules.what);
  }
  const ctx = { components: ['Button', 'Tab'], packageName: '@acme/ui' };
  for (const text of [rulesSection(), 'Read contracts/llms.txt first.', 'Look in `contracts/catalog.json`.', 'Actions are a <Button>.', "import { Button } from '@acme/ui'"]) assert.equal(namesSystem(text, ctx), true, text);
  for (const text of ['', 'Use tabs. Write tests.', 'Press the button to deploy.', '# @acme/ui\nRun npm test.', 'API contracts/ live in the server.', '<Suspense>']) assert.equal(namesSystem(text, ctx), false, text);
});

test('the reading takes any folder, with the system\'s own names given', () => {
  const product = makeFixture({ 'CLAUDE.md': 'Actions are a <Button>.\n' });
  assert.deepEqual(agentReach(product).rules, []);
  assert.deepEqual(agentReach(product, { components: ['Button'] }).rules, ['CLAUDE.md']);
  assert.deepEqual(serverSetUp(agentReach(product)), []);
});

test('a Figma file named in any of the same files is compared with the one the checks read', () => {
  const key = 'BBBBBBBBBBBBBBBBBBBBBB', url = `https://www.figma.com/design/${key}/Acme`;
  for (const file of [...MCP_FILES, 'GEMINI.md']) assert.deepEqual(figmaFilesNamed(makeFixture({ [file]: `"${url}"\n` })).map((n) => [n.key, n.where]), [[key, file]], file);
});
