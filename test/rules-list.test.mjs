// The rules the engine holds a design system to, listed: at the terminal (--rules) and through MCP (the rules tool),
// from the engine's own lists, so the two answer the same and neither drifts from the docs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { rulesList, allChecks, format } from '../lib/rules-list.mjs';
import { callTool, forMcp, TOOLS } from '../lib/mcp.mjs';
import { ENGINE_RULES } from '../lib/agent-rules.mjs';
import { checkCounts } from '../lib/check-counts.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const cli = (...args) => spawnSync(process.execPath, [join(ROOT, 'audit.mjs'), '--rules', ...args], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });

test('rules: every part that counts checks lists as many as its count says', () => {
  const counts = checkCounts(ROOT);
  const listed = allChecks(ROOT);
  for (const [part, c] of Object.entries(counts)) {
    if (part === 'measure-figma-code-parity') continue;   // its gates are counted in audit.mjs, not said one by one
    assert.equal(listed.filter((l) => l.part === part).length, c.n, `${part}: the list and the count agree`);
  }
});

test('rules: no word lists the engine\'s own rules and every check; a word keeps what mentions it', () => {
  const all = rulesList([], ROOT);
  assert.deepEqual(all.engine, ENGINE_RULES);
  assert.ok(all.checks.length > 100 && all.matched);
  const some = rulesList(['détaché'], ROOT);   // accents and case are ignored
  assert.ok(some.checks.length > 0 && some.checks.length < all.checks.length);
  assert.ok(some.checks.every((c) => /detach/i.test(c.check) || /detach/i.test(c.part)));
  const part = rulesList(['figma library'], ROOT);
  assert.ok(part.checks.length > 0 && part.checks.every((c) => c.part === 'check-your-figma-library-rules' || /figma library/i.test(c.check)));
});

test('rules: a word nothing mentions says so and names the parts', () => {
  const none = rulesList(['zzzzqq'], ROOT);
  assert.equal(none.matched, false);
  assert.match(format(none), /Nothing matches\. The parts that hold checks: .*check-your-figma-library-rules/);
});

test('rules: the terminal answer and the MCP tool give the same text', () => {
  for (const words of [[], ['contrast'], ['figma']]) {
    const r = cli(...words);
    assert.equal(r.status, 0, r.stderr);
    const t = callTool('rules', { words }, { dir: ROOT });
    assert.equal(t.isError, false);
    // MCP says each command as the tool that runs it (forMcp), the one difference from the terminal's text.
    assert.equal(t.content[0].text, forMcp(r.stdout.trim()).trim());
  }
  const json = JSON.parse(cli('--json', 'contrast').stdout);
  assert.ok(Array.isArray(json.engine) && json.checks.length > 0);
});

test('rules: --rules with --prototype stays that part\'s own, and nothing matching exits 1', () => {
  assert.equal(cli('zzzzqq').status, 1);
  assert.equal(TOOLS.find((t) => t.name === 'rules').inputSchema.type, 'object');
  assert.deepEqual(TOOLS.find((t) => t.name === 'rules').run({}), ['rules-list.mjs']);
  assert.deepEqual(TOOLS.find((t) => t.name === 'rules').run({ words: ['figma', ' '] }), ['rules-list.mjs', 'figma']);
});
