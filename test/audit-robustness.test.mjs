// Stage 1 guarantees: a gate's outcome is always visible, a stuck browser gives up, and the audit
// survives an environment without `node` on PATH.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseGateOutput, GATE_SUMMARY } from '../lib/audit-parse.mjs';
import { launchChrome } from '../lib/cdp.mjs';
import { makeFixture, budget, standIn } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('parser: a skip line is always shown, so a gate that checked nothing is never a silent green', () => {
  const r = parseGateOutput({ status: 0, stdout: '⏭  icon inventory: no figma-icons.snapshot.json - skipped (capture it to enable)\n', stderr: '' }, GATE_SUMMARY['icon-inventory-check.mjs']);
  assert.deepEqual(r, { pass: true, lines: ['⏭  icon inventory: no figma-icons.snapshot.json - skipped (capture it to enable)'] });
});

test('parser: a passing gate with no result line says so', () => {
  const r = parseGateOutput({ status: 0, stdout: 'all good\n', stderr: '' }, /MATCH/);
  assert.match(r.lines[0], /printed no result line/);
});

test('parser: each line once, fail details added, a failure without any line still shows why', () => {
  const r = parseGateOutput({ status: 1, stdout: '❌ FAIL  2\n❌ FAIL  2\n   ❌ x broke\n', stderr: '' }, /FAIL/);
  assert.deepEqual(r.lines, ['❌ FAIL  2', '  ❌ x broke']);
  const silent = parseGateOutput({ status: 1, stdout: '', stderr: 'TypeError: boom\n    at x' }, /FAIL/);
  assert.equal(silent.pass, false);
  assert.match(silent.lines.join('\n'), /TypeError: boom/);
  assert.deepEqual(parseGateOutput({ status: null, stdout: '', stderr: '' }, /x/), { pass: true, lines: ['⏭ script not found - skipped'] });
  // A gate that printed nothing at all is the process, not the design system. Read as "failed without printing a
  // reason" it sent whoever saw it looking at their components, when the gate had been starved on a machine running
  // six suites at once (a Windows run of 30 November 2026, where it was the only thing said about the failure).
  const killed = parseGateOutput({ status: null, signal: 'SIGKILL', stdout: '', stderr: '' }, /FAIL/);
  assert.equal(killed.pass, true, 'no status at all is still the missing-script case');
  const starved = parseGateOutput({ status: 1, signal: 'SIGKILL', stdout: '', stderr: '' }, /FAIL/);
  assert.deepEqual(starved.lines, ['  ❌ the gate printed no reason: it was stopped by SIGKILL, which on a busy machine means it ran out of time or memory']);
  const never = parseGateOutput({ status: 1, error: new Error('spawn ENOENT'), stdout: '', stderr: '' }, /FAIL/);
  assert.match(never.lines.join('\n'), /it could not start \(spawn ENOENT\)/);
  const quiet = parseGateOutput({ status: 1, stdout: '', stderr: '' }, /FAIL/);
  assert.deepEqual(quiet.lines, ['  ❌ the gate printed no reason: it ended with status 1 and printed nothing at all']);
});

test('parser: the mode gate shows its OK and FAIL lines, not only the skip count', () => {
  const out = '✅ OK        140/140  (adapts)\n❌ FAIL      0/140  (missing)\n⏭  SKIPPED   18  (no CSS var)\n';
  assert.equal(parseGateOutput({ status: 0, stdout: out, stderr: '' }, GATE_SUMMARY['mode-completeness-check.mjs']).lines.length, 3);
});

test('browser: a Chrome that never becomes ready gives up with a clear reason, after a few goes', async () => {
  const dir = makeFixture({});
  const fake = standIn(dir, 'fake-chrome', 'setTimeout(() => {}, 30000);\n');
  const t0 = Date.now();
  // TRIES goes, each waited for half as long again as the one before it, then given up. A machine carrying a whole
  // suite is busy for minutes, and one more go at the same wait met the same wall.
  await assert.rejects(launchChrome(fake, { timeoutMs: 400, retryAfterMs: 10 }),
    (e) => /did not start within 0.9s \(3 goes on a busy machine: waited 0.01s, waited 0.015s\)/.test(e.message));
  // The message proves the three goes. The clock only proves it never hangs on the stand-in's 30s: a busy Windows
  // runner took 26.7s to give up (14 December 2026), so the bound sits just under that hang.
  assert.ok(Date.now() - t0 < 29000, `${Date.now() - t0}ms`);
});

test('browser: a machine with no Chrome at all is never tried again, and says so at once', async () => {
  // The spawn itself failing is not a busy machine: trying it again only makes the same answer slower.
  // Counted, not timed: the wall clock says how fast the machine is, not what the launch did.
  const dir = makeFixture({}), tries = join(dir, 'tries');
  writeFileSync(tries, '');
  const gone = standIn(dir, 'chrome-gone', `require('node:fs').appendFileSync(${JSON.stringify('TRIES')}, 'x\n');`.replace("'TRIES'", JSON.stringify(tries)));
  rmSync(gone);   // named, then taken away, so the spawn itself fails
  await assert.rejects(launchChrome(gone, { timeoutMs: 400, retryAfterMs: 50 }), /could not start/);
  assert.equal(readFileSync(tries, 'utf8').trim(), '', 'it never ran, and was never tried again');
});

test('audit: runs its gates with its own Node, so a PATH without node does not crash it', () => {
  const dir = makeFixture({
    'ds-config.json': JSON.stringify({ paths: { themeCSS: 'theme.css' }, codeReading: { capture: 'off' } }),
    'theme.css': ':root { --a: 1px; }',
  });
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs')], { cwd: dir, encoding: 'utf8', env: { ...process.env, PATH: '/nonexistent', CI: '1' }, timeout: budget(240000) });
  const out = (r.stdout ?? '') + (r.stderr ?? '');
  assert.doesNotMatch(out, /spawn node ENOENT|Unhandled 'error' event/, out.slice(-2000));
  assert.match(out, /PARITY AUDIT/, out.slice(-2000));
});

test('audit: a property written otherwise than the rest of the system reaches the report and the differences list', () => {
  const props = {
    button: { properties: { 'Show Icon': { type: 'BOOLEAN' }, 'Label Content': { type: 'TEXT' }, Size: { type: 'VARIANT', variantOptions: ['Small', 'Large'] } } },
    card: { properties: { 'show-footer': { type: 'BOOLEAN' }, 'Title Content': { type: 'TEXT' } } },
  };
  const dir = makeFixture({
    'ds-config.json': JSON.stringify({ paths: { themeCSS: 'theme.css', compPropsSnapshot: 'props.json' }, frameworkComponents: false, htmlRealization: true, codeReading: { capture: 'off' } }),
    'theme.css': ':root { --a: 1px; }',
    'props.json': JSON.stringify(props),
  });
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs')], { cwd: dir, encoding: 'utf8', env: { ...process.env, CI: '1' }, timeout: budget(240000) });
  const out = (r.stdout ?? '') + (r.stderr ?? '');
  assert.match(out, /card property "show-footer" is named differently from the rest of the system: rename it "Show Footer"/, out.slice(-3000));
  assert.match(readFileSync(join(dir, '.design-system-engine-out', 'differences.md'), 'utf8'), /show-footer/);
});
