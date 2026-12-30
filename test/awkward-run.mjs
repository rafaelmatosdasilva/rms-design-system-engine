// The awkward library's runs, shared by its test files: a copy of a framework's fixture with its packages, a build of
// its control center, and a run under the limit Node 24 has. Three files, not one, so each has CI's per-file time to
// itself: on a slow Windows machine the whole library's builds together passed fifteen minutes.
import assert from 'node:assert/strict';
import { cpSync, symlinkSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findChrome } from '../lib/cdp.mjs';
import { budget, tempDir } from './helpers.mjs';
import { NODE24_LIMIT } from './awkward.mjs';

export const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
export const CHROME = findChrome({ playwright: true });
export const tools = (kind) => join(ENGINE, 'test', `.${kind}-tools`, 'node_modules');
export const ready = (kind, ...pkgs) => (CHROME && typeof WebSocket !== 'undefined' && pkgs.every((p) => existsSync(join(tools(kind), p))) ? false
  : `no Chrome, or no ${kind} build tools (npm ci --prefix test/.${kind}-tools)`);
// A copy of a framework's fixture with its packages installed.
export const copy = (fixture, kind, prefix) => {
  const dir = tempDir(prefix);
  cpSync(join(ENGINE, 'test', 'fixtures', fixture), dir, { recursive: true });
  symlinkSync(tools(kind), join(dir, 'node_modules'), 'dir');
  return dir;
};
// Run under the limit Node 24 has: the connection closes on a larger message.
export const underLimit = async (limit, fn) => {
  const was = process.env.DESIGN_SYSTEM_ENGINE_CDP_MAX_MESSAGE;
  process.env.DESIGN_SYSTEM_ENGINE_CDP_MAX_MESSAGE = String(limit);
  try { return await fn(); } finally { if (was === undefined) delete process.env.DESIGN_SYSTEM_ENGINE_CDP_MAX_MESSAGE; else process.env.DESIGN_SYSTEM_ENGINE_CDP_MAX_MESSAGE = was; }
};
// A build that stalls is stopped before CI stops the whole file (25 minutes on Windows), and says what it had done: cut
// with its file, it left no word of where it stood (four runs on 29 December 2026).
export const LONGEST_BUILD = 20 * 60000;
export const build = (dir, env = {}, longest = LONGEST_BUILD) => {
  const r = spawnSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--control-center', '--no-publish', '--no-a11y-bake'],
    { cwd: dir, encoding: 'utf8', timeout: Math.min(budget(900000), longest), maxBuffer: 64 * 1024 * 1024, env: { ...process.env, NO_COLOR: '1', CHROME_PATH: CHROME, ...env } });
  assert.notEqual(r.error?.code, 'ETIMEDOUT', `the build was still going when its time ended. What it had said:\n${(r.stdout ?? '').slice(-3000)}\n${(r.stderr ?? '').slice(-3000)}`);
  return r;
};
// What a harness answered: every component drawn, nothing broke, and more than the limit carried.
export const drawnWhole = (r, names) => {
  assert.equal(r.broke, undefined, r.why);
  assert.equal(r.why, undefined, r.why);
  assert.deepEqual(Object.keys(r.markup).sort(), [...names].sort(), 'every component drawn from its code');
  const size = Buffer.byteLength(JSON.stringify({ cases: r.cases, css: r.css, sheets: r.sheets }));
  assert.ok(size > NODE24_LIMIT, `the answer passes the limit (${size} bytes), so it came in slices`);
};
