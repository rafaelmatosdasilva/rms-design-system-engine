// The rules the engine holds a design system to, listed: at the terminal (--rules) and through MCP (the rules tool),
// from the engine's own lists, so the two answer the same and neither drifts from the docs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { rulesList, allChecks, format, askEngine, isQuestion, rulesFor } from '../lib/rules-list.mjs';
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

test('rules: a question is answered, not filtered by; a word or a part\'s name still filters', () => {
  assert.equal(isQuestion(['contrast']), false);
  assert.equal(isQuestion(['figma library']), false);
  assert.equal(isQuestion(['figma', 'contrast', 'variant']), false);
  assert.equal(isQuestion(['unused tokens?']), true);
  assert.equal(isQuestion(['does', 'the', 'engine', 'flag', 'duplicates']), true);   // unquoted at the terminal
});

test('rules: a question with no written answer lists the few checks that mention its words, and one nothing mentions says so', () => {
  const some = askEngine('does the engine check contrast?', ROOT);
  assert.equal(some.answers.length, 0);
  assert.ok(some.matched && some.checks.length > 0 && some.checks.length <= 6);
  assert.ok(some.checks.every((c) => /contrast/i.test(c.check)));
  assert.match(format(some), /^No answer to this is written down\. The checks that mention its words:\n/);
  assert.match(format(some), /\nRead more: https:\/\/\S+\/docs\/\S+#\S+\n/);
  assert.match(format(some), /\nNEXT: no answer to this is written down, so say that/);
  const none = cli('does the engine bake bread?');
  assert.equal(none.status, 1);
  assert.match(none.stdout, /^No answer to this is written down, and no check mentions its words\./);
  assert.match(none.stdout, /\nNEXT: say the engine has no written answer to this .* Never answer it from memory\./);
});

test('rules: a question gets the same answer through the MCP tool', () => {
  const q = 'does the engine flag near duplicates?';
  const t = callTool('rules', { words: [q] }, { dir: ROOT });
  assert.equal(t.isError, false);
  assert.equal(t.content[0].text, forMcp(cli(q).stdout.trim()).trim());
  assert.equal(forMcp("Run rms-design-system-engine --rules 'does it flag what nobody'\\''s using?'"), "Call the rules tool (words: does it flag what nobody's using?)");
});

test('words no rule holds, but a written answer does, get that answer rather than "Nothing matches"', () => {
  for (const words of [['near duplicates'], ['near', 'duplicates'], ['duplicates'], ['near duplicate colours']]) assert.match(format(rulesFor(words)), /^Does it flag near duplicates\?\nFor colours, yes/, words.join(' '));
  assert.match(format(rulesFor(['zzzz'])), /^Nothing matches\./, 'words nothing answers still say so');
  assert.ok(!rulesFor(['contrast']).asked, 'words a rule holds still list the rules');
});
