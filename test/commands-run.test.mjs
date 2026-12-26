// Every command the engine has, run on a real project (commands-run-suite.mjs says why): the first half of them, and that
// the two halves are the whole list. The other half is commands-run-rest.test.mjs's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { budget } from './helpers.mjs';
import { COMMANDS, HALVES, half, commandsRun } from './commands-run-suite.mjs';

test('the two halves are every command, each in one', () => {
  assert.equal(HALVES, 2, 'a file for each half');
  assert.deepEqual([...half(0), ...half(1)].sort(), [...COMMANDS].sort());
  assert.ok(COMMANDS.includes('--update'), 'whose link in the home of its own is checked');
});

test('no command of the engine ever answers with a stack trace', { timeout: budget(240000) }, commandsRun(0));
