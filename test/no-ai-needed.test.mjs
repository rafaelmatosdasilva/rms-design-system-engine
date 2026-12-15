// The README's "No AI needed": checks, answers and the visual control center run from the engine's own command with
// no agent and no model. Each agent the engine knows is put on the PATH as a stand-in that leaves a mark when it is
// called, every model key is taken away, and the engine is run on a fictional system (Harbor) the way a person types
// it: a check, a question, then the control center. Each must work, and no stand-in may have been called. On Windows
// the stand-ins are .cmd files, the name the engine looks for there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, writeFileSync, chmodSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync, execFileSync } from 'node:child_process';
import { tempDir, budget } from './helpers.mjs';

const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const AGENTS = ['claude', 'codex', 'cursor-agent', 'cursor'];

test('no AI needed: a check, an answer and the control center run with no agent and no model key', { timeout: budget(600000) }, () => {
  const root = tempDir('no-ai-');
  const ds = join(root, 'ds');
  cpSync(join(ENGINE, 'test', 'fixtures', 'harbor-ds'), ds, { recursive: true, filter: (p) => !/expected-report/.test(p) });
  for (const a of [['init', '-q'], ['add', '-A'], ['-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qm', 'i']]) execFileSync('git', a, { cwd: ds });

  // Every agent the engine could hand a step to, present and ready, so a call to one cannot go unseen.
  const bin = join(root, 'bin');
  const marks = join(root, 'called');
  mkdirSync(bin);
  mkdirSync(marks);
  const win = process.platform === 'win32';
  for (const a of AGENTS) {
    const f = join(bin, win ? `${a}.cmd` : a);
    writeFileSync(f, win ? `@echo %* > "${join(marks, a)}"\r\n@exit /b 1\r\n` : `#!/bin/sh\necho "$@" > "${join(marks, a)}"\nexit 1\n`);
    if (!win) chmodSync(f, 0o755);
  }
  // Windows names the variable Path: the stand-ins go first on whichever name the system uses, and only once.
  const pathKey = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
  const env = { ...process.env, NO_COLOR: '1', CI: '1', [pathKey]: [bin, process.env[pathKey]].join(delimiter) };
  for (const k of Object.keys(env)) if (/^(ANTHROPIC|OPENAI|CLAUDE|CODEX|CURSOR)_|^DESIGN_SYSTEM_ENGINE_AGENT$/.test(k)) delete env[k];
  const run = (...args) => spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), ...args], { cwd: ds, encoding: 'utf8', input: '', env, timeout: budget(300000) });

  // A check that finds something to fix ends with 1, as it does in CI: what it says is what is held here.
  const check = run('check the button');
  assert.match(check.stdout, /SCOPED TO: button/, `the check ran\n${check.stdout.slice(-2000)}\n${check.stderr}`);

  const answer = run('what does the button do');
  assert.equal(answer.status, 0, `${answer.stdout.slice(-2000)}\n${answer.stderr}`);
  assert.match(answer.stdout, /button/i, 'the answer is about the button');

  const page = run('--control-center', '--quick');
  assert.equal(page.status, 0, `${page.stdout.slice(-2000)}\n${page.stderr}`);
  const built = join(ds, '.design-system-engine-out');
  assert.ok(existsSync(built) && JSON.stringify(readdirSync(built, { recursive: true })).includes('index.html'), 'the control center was built');

  assert.deepEqual(readdirSync(marks), [], 'no agent was called');
});
