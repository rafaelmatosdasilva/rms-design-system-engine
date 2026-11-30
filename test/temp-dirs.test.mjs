// The folders tests make are deleted when the test process ends, and a run stopped before that is swept by the next.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, existsSync, readFileSync, readdirSync, writeFileSync, realpathSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { tempDir, sweepTempRoots } from './helpers.mjs';

const TEST_DIR = dirname(fileURLToPath(import.meta.url));

test('a test folder sits under one root named for its process', () => {
  const a = tempDir('one-'), b = tempDir('two-');
  assert.equal(dirname(a), dirname(b));
  assert.match(basename(dirname(a)), new RegExp(`^rms-test-${process.pid}-`));
  assert.equal(dirname(dirname(a)), realpathSync.native(tmpdir()), 'under the system\'s temporary folder, by its real path');
});

test('the root is deleted when the process ends', () => {
  const r = spawnSync(process.execPath, ['--input-type=module', '-e',
    `import { tempDir } from ${JSON.stringify(pathToFileURL(join(TEST_DIR, 'helpers.mjs')).href)}; const d = tempDir('gone-'); console.log(d);`], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const made = r.stdout.trim();
  assert.ok(made, 'the child printed its folder');
  assert.ok(!existsSync(made) && !existsSync(dirname(made)), `${dirname(made)} was left behind`);
});

test('a root left by a process that is gone is swept; a live one and folders of other kinds are kept', () => {
  const base = tempDir('sweep-');
  const gone = spawnSync(process.execPath, ['-e', 'console.log(process.pid)'], { encoding: 'utf8' }).stdout.trim();
  for (const n of [`rms-test-${gone}-abc123`, `rms-test-${process.pid}-def456`, 'rms-test-notapid', 'gate-ghi789']) {
    mkdirSync(join(base, n, 'fixture'), { recursive: true });
    writeFileSync(join(base, n, 'fixture', 'a.json'), '{}');
  }
  assert.equal(sweepTempRoots(base), 1);
  assert.deepEqual(readdirSync(base).sort(), ['gate-ghi789', `rms-test-${process.pid}-def456`, 'rms-test-notapid']);
});

test('no test writes in the system temp folder itself, only through tempDir', () => {
  const offenders = readdirSync(TEST_DIR).filter((f) => f.endsWith('.test.mjs') && f !== 'temp-dirs.test.mjs')
    .filter((f) => /\btmpdir\(\)/.test(readFileSync(join(TEST_DIR, f), 'utf8')));
  assert.deepEqual(offenders, [], 'use tempDir() from helpers.mjs, so what a test writes is deleted when it ends');
});

// A run that printed no JSON is said as that. Read by JSON.parse alone it came back as "Unexpected end of JSON input",
// which names the parser and never the process that was killed at its time limit or never started - the shape of
// several Windows failures, where six suites share a machine and the browser is starved first.
test('the JSON a run printed, and what is said when it printed none', async () => {
  const { jsonFrom } = await import('./helpers.mjs');
  assert.deepEqual(jsonFrom('some noise first\n{"ran":["a"]}\n'), { ran: ['a'] }, 'the JSON, after whatever came before it');
  assert.deepEqual(jsonFrom('{"a":1}'), { a: 1 });
  assert.throws(() => jsonFrom('', 'the accessibility check'), /the accessibility check printed no JSON, and nothing else - it was stopped before it could print/);
  assert.throws(() => jsonFrom('Chrome did not start within 30s\n', 'the check'), /the check printed no JSON: Chrome did not start within 30s/, 'what it did say instead');
  assert.throws(() => jsonFrom('{"a": ', 'the check'), /the check printed JSON that does not parse/, 'output cut off mid-write is its own thing again');
});
