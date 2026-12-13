// The documents match audit.mjs: the gates table every doc carries is the one sync-docs.mjs writes from the code. This was
// a job of its own (Sync docs, on every push and every pull request: 2,253 runs in 30 days, each a machine set up for a
// check of a second) until 13 December 2026; it is a test of the suite now, run on one of its machines with the rest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));

test('every doc is in sync with audit.mjs (node lib/sync-docs.mjs --check)', () => {
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'sync-docs.mjs'), '--check'], { cwd: ENGINE, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`.slice(-3000));
  assert.match(r.stdout, /All docs in sync\./, r.stdout.slice(-1500));
});
