// The decisions, check_guidelines and audit tools: the same commands as at the terminal, said as tools, and the audit and
// the guidelines check refuse (and say why) in a project that is not set up, since setup asks questions an agent cannot answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { callTool, forMcp, TOOLS } from '../lib/mcp.mjs';
import { makeFixture } from './helpers.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const tool = (n) => TOOLS.find((t) => t.name === n);

test('MCP: each tool runs the command its terminal twin runs', () => {
  assert.deepEqual(tool('decisions').run({}), ['audit.mjs', '--decision-records']);
  assert.deepEqual(tool('check_guidelines').run({}), ['audit.mjs', '--check-intent']);
  assert.deepEqual(tool('check_guidelines').run({ file: 'docs/intent/button.json' }), ['audit.mjs', '--check-intent', 'docs/intent/button.json']);
  assert.deepEqual(tool('audit').run({}), ['audit.mjs']);
  assert.deepEqual(tool('audit').run({ only: '3,5', offline: true }), ['audit.mjs', '--only', '3,5', '--offline']);
  assert.deepEqual(tool('audit').run({ only: 'a11y' }), ['audit.mjs', '--only', 'a11y'], 'the accessibility check alone, as --only a11y runs it at the terminal');
  assert.deepEqual(tool('audit').run({ offline: 'yes' }), ['audit.mjs'], 'only a true boolean means offline');
  for (const n of ['decisions', 'check_guidelines', 'audit']) assert.equal(tool(n).inputSchema.type, 'object');
});

test('MCP: decisions answers as the terminal does, in a project with no records', () => {
  const dir = makeFixture({ 'x.txt': '' });
  const cli = spawnSync(process.execPath, [join(ROOT, 'lib', 'audit.mjs'), '--decision-records'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(cli.status, 0, cli.stderr);
  const t = callTool('decisions', {}, { dir });
  assert.equal(t.isError, false);
  assert.equal(t.content[0].text, forMcp(cli.stdout.trim()).trim());
  assert.match(t.content[0].text, /No decision records found/);
});

test('MCP: the audit and the guidelines check say a project must be set up first, and run nothing', () => {
  const dir = makeFixture({ 'x.txt': '' });
  let ran = 0;
  const spawn = () => { ran += 1; return { status: 0, stdout: '' }; };
  for (const n of ['audit', 'check_guidelines']) {
    const r = callTool(n, {}, { dir, spawn });
    assert.equal(r.isError, true);
    assert.match(r.content[0].text, /not set up: no ds-config\.json.*ask the person to run/);
  }
  assert.equal(ran, 0, 'nothing is spawned for a project with no ds-config.json');
  const set = makeFixture({ 'ds-config.json': {} });
  callTool('audit', { only: '3' }, { dir: set, spawn });
  assert.equal(ran, 1, 'a set-up project runs it');
});

test('MCP: the commands an answer says to run are said as these tools', () => {
  const C = 'rms-design-system-engine';
  assert.equal(forMcp(`then run ${C} --decision-records`), 'then call the decisions tool');
  assert.equal(forMcp(`${C} --check-intent docs/intent/button.json before it joins`), 'the check_guidelines tool (file: docs/intent/button.json) before it joins');
  assert.equal(forMcp(`run ${C} --check-intent.`), 'call the check_guidelines tool.');
});
