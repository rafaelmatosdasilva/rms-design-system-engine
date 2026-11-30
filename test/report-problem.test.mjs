// A run that stops on an error the engine did not expect says where to report it, and sends nothing itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPORT_URL, reportProblemLines } from '../lib/report-problem.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test('the line points at the bug form this repository has', () => {
  const template = new URL(REPORT_URL).searchParams.get('template');
  assert.ok(existsSync(join(ROOT, '.github', 'ISSUE_TEMPLATE', template)), `${template} is not an issue form here`);
  assert.ok(reportProblemLines().join(' ').includes(REPORT_URL));
});

test('it says nothing is sent, and what to keep out of a public report', () => {
  const said = reportProblemLines().join(' ');
  assert.match(said, /Nothing is sent/);
  assert.match(said, /Leave out your project's names, paths\s+and code/);
});

test('the audit says it after an error no gate caught', () => {
  const audit = readFileSync(join(ROOT, 'lib', 'audit.mjs'), 'utf8');
  const tail = audit.slice(audit.lastIndexOf('The audit stopped'));
  assert.match(tail, /reportProblemLines\(\)/);
  assert.ok(tail.indexOf('reportProblemLines') < tail.indexOf('process.exit(1)'));
});
