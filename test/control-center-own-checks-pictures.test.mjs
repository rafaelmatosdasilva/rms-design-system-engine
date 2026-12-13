// A build with the browser pictures the control center's own pages in a folder that keeps its builds, and says so; a
// first build and a CI build picture nothing. Split from test/control-center-own-checks.test.mjs on 13 December 2026: its
// 15 minutes were the floor of a CI machine's time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { budget, tempDir } from './helpers.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const HARBOR = join(ENGINE, 'test', 'fixtures', 'harbor-ds');

test('a build with the browser pictures the guide\'s own pages in a folder that keeps its builds, and says so; a first build and a CI build do not', { timeout: budget(300000) }, async (t) => {
  const { findChrome } = await import('../lib/cdp.mjs');
  if (!findChrome({ playwright: true }) || typeof WebSocket === 'undefined') { t.skip('no Chrome'); return; }
  const dir = tempDir('cc-shots-build-');
  cpSync(HARBOR, dir, { recursive: true });
  // A first build in a folder: no guide before it, nothing pictured.
  const first = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-a11y-bake'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', CI: '' } });
  assert.equal(first.status, 0, first.stdout + first.stderr);
  assert.doesNotMatch(first.stdout, /📸|own pages not pictured/, 'a first build pictures nothing');
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', CI: '' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /📸 The control center's own pages pictured \(\d+\), for the next build to compare with: \.design-system-engine-out\/control-center-shots\/last\./);
  assert.match(r.stdout, /ℹ️ {2}The page and its files weigh [\d.]+ MB \(the largest: assets\//);
  // In CI the folder is thrown away after the run: nothing to compare with, so nothing pictured.
  const ci = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center'], { cwd: dir, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', CI: 'true' } });
  assert.equal(ci.status, 0, ci.stdout + ci.stderr);
  assert.doesNotMatch(ci.stdout, /📸|own pages not pictured/);
});
