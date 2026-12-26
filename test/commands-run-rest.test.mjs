// Every command the engine has, run on a real project: the half commands-run.test.mjs leaves (commands-run-suite.mjs).
import { test } from 'node:test';
import { budget } from './helpers.mjs';
import { commandsRun } from './commands-run-suite.mjs';

test('no command of the engine ever answers with a stack trace: the other half', { timeout: budget(240000) }, commandsRun(1));
