// self-update.mjs - the installed skill keeps itself current: at most once a day, before an audit, a clean
// install on main is fast-forwarded to the remote. The run then restarts on the new code, so it never mixes
// versions. Never on CI, never with local changes or on another branch, never when DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE=1;
// a failure (offline, no remote) leaves the install as it was and the run goes on.
//
// An install holds the engine and never its own tests: test/ is most of the repository (266 MB of 286 on 1 January
// 2027) and nothing a person runs reads it. The installers clone without it, and an install made before that drops it
// at its next update (leaveOutTests). Two parts of git keep it so on every update: a partial clone (blob:none), where
// a file is downloaded only when it is written out, and a sparse checkout that never writes test/ out.
//   node lib/self-update.mjs --bring-forward    → what the installers run on an engine already installed
import { readFileSync, writeFileSync, mkdirSync, lstatSync, realpathSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { envVar, SKILL } from './names.mjs';

const DAY = 24 * 3600 * 1000;

function git(dir, args, timeout = 20000) {
  const r = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8', timeout, stdio: ['ignore', 'pipe', 'pipe'] });
  return r.status === 0 ? r.stdout.trim() : null;
}

// Where the installers put the engine (install.sh, install.ps1): the only checkout whose tests are ever left out.
export const installDir = (home = homedir()) => join(home, '.claude', 'skills', SKILL);
// What an install writes out: everything but the tests. The installers write these same two lines.
export const INSTALL_PATTERNS = '/*\n!/test/\n';
// In the install's own git config once its tests are left out, by the installers or here. It is done once: a person who
// brings them back (git sparse-checkout disable) keeps them.
export const LEFT_OUT_KEY = 'rmsDse.testsLeftOut';

const real = (p) => { try { const r = realpathSync.native(p); return process.platform === 'linux' ? r : r.toLowerCase(); } catch { return null; } };
const isLink = (p) => { try { return lstatSync(p).isSymbolicLink(); } catch { return false; } };

// Why this checkout keeps its tests, or null when it is an install nobody works in. An install is one branch with
// nothing of a person's in it: another branch, a worktree, a stash, a commit of their own, hooks of its own or a change
// says somebody develops the engine there.
function keepsTests(dir, home) {
  const top = git(dir, ['rev-parse', '--show-toplevel']);
  if (!top) return 'not a git checkout';
  if (isLink(installDir(home)) || !real(top) || real(top) !== real(installDir(home))) return 'not the installed engine';
  if (git(top, ['config', '--get', LEFT_OUT_KEY]) !== null) return 'already left out';
  const changes = git(top, ['status', '--porcelain', '--untracked-files=no']);
  if (changes === null || changes || git(top, ['ls-files', '--others', '--exclude-standard', '--', 'test'])) return 'local changes';
  const lines = (args) => (git(top, args) ?? '').split('\n').filter(Boolean);
  if (lines(['for-each-ref', '--format=%(refname)', 'refs/heads']).length !== 1
    || lines(['worktree', 'list', '--porcelain']).filter((l) => l.startsWith('worktree ')).length > 1
    || git(top, ['rev-parse', '--verify', '--quiet', 'refs/stash']) !== null
    || git(top, ['config', '--get', 'core.hooksPath']) !== null
    || git(top, ['rev-list', '--count', '@{upstream}..HEAD']) !== '0') return 'somebody works in it';
  return null;
}

// The tests left out of an engine installed before the installers did it, once. Nothing changes when it cannot be done
// (offline, a git with no partial clone): the next update asks again. → { changed: true } or { changed: false, why }
export function leaveOutTests(engineDir, { home = homedir() } = {}) {
  const why = keepsTests(engineDir, home);
  if (why) return { changed: false, why };
  const top = git(engineDir, ['rev-parse', '--show-toplevel']);
  // From this fetch on, git asks the remote for a file only when it writes it out.
  if (git(top, ['fetch', '--quiet', '--filter=blob:none', 'origin'], 120000) === null) return { changed: false, why: 'git could not' };
  const patterns = resolve(top, git(top, ['rev-parse', '--git-path', 'info/sparse-checkout']));
  let had = null;
  try { had = readFileSync(patterns, 'utf8'); } catch { /* an install has none */ }
  try { mkdirSync(dirname(patterns), { recursive: true }); writeFileSync(patterns, INSTALL_PATTERNS); } catch { return { changed: false, why: 'git could not' }; }
  git(top, ['config', 'core.sparseCheckout', 'true']);
  git(top, ['config', 'core.sparseCheckoutCone', 'false']);
  if (git(top, ['read-tree', '-m', '-u', 'HEAD'], 120000) === null) {
    git(top, ['config', '--unset', 'core.sparseCheckout']);
    git(top, ['config', '--unset', 'core.sparseCheckoutCone']);
    try { writeFileSync(patterns, had ?? '/*\n'); } catch { /* read only while sparse checkout is on */ }
    return { changed: false, why: 'git could not' };
  }
  git(top, ['config', 'merge.stat', 'false']);   // a pull by hand counts no changed lines, which would download the tests
  git(top, ['config', LEFT_OUT_KEY, 'true']);
  git(top, ['gc', '--quiet'], 120000);           // the first partial fetch keeps a second copy of what was there
  return { changed: true };
}

// The checkout fast-forwarded to its remote. Every file it needs is downloaded before any is written: in a partial
// clone git would otherwise download them halfway through the merge, and a connection lost there leaves files deleted
// and an install with changes, which never updates itself again. → null, or git's own words on what failed.
export function bringForward(dir, { from = [], target = '@{upstream}' } = {}) {
  const tests = git(dir, ['config', '--get', 'core.sparseCheckout']) === 'true' ? [':(top,exclude)test'] : [];
  for (const [args, timeout] of [
    [['fetch', '--quiet', ...from], 20000],
    [['diff', '--shortstat', '--no-renames', '--no-ext-diff', '--no-textconv', 'HEAD', target, '--', ':/', ...tests], 120000],
    [['merge', '--ff-only', '--no-stat', '--quiet', target], 120000],
  ]) {
    const r = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8', timeout, stdio: ['ignore', 'pipe', 'pipe'] });
    if (r.status !== 0) return (r.stderr || r.error?.message || `git ${args[0]} failed`).trim();
  }
  return null;
}

// Said once, on the update that leaves the tests out.
export const TESTS_LEFT_OUT = 'ℹ️  The engine\'s own tests were taken out of this install: nothing you run uses them.';

// Returns { updated: true, from, to } or { updated: false, why }, with testsLeftOut: true on the one run that did it.
export function autoUpdate(engineDir, { env = process.env, now = Date.now(), home = env.HOME || homedir(), stamp = join(home, '.claude', '.rms-design-system-engine-auto-update') } = {}) {
  if (env.CI) return { updated: false, why: 'CI' };
  if (envVar(env, 'NO_AUTO_UPDATE') === '1') return { updated: false, why: 'turned off' };
  let last = 0;
  try { last = Number(readFileSync(stamp, 'utf8').trim()) || 0; } catch { /* first time */ }
  if (now - last < DAY) return { updated: false, why: 'checked today' };
  try { mkdirSync(dirname(stamp), { recursive: true }); writeFileSync(stamp, String(now)); } catch { /* the stamp is optional */ }
  if (git(engineDir, ['rev-parse', '--abbrev-ref', 'HEAD']) !== 'main') return { updated: false, why: 'not on main' };
  const dirty = git(engineDir, ['status', '--porcelain', '--untracked-files=no']);
  if (dirty === null) return { updated: false, why: 'not a git checkout' };
  if (dirty) return { updated: false, why: 'local changes' };
  const left = leaveOutTests(engineDir, { home }).changed ? { testsLeftOut: true } : {};
  const from = git(engineDir, ['rev-parse', 'HEAD']);
  if (bringForward(engineDir, { from: ['origin', 'main'], target: 'FETCH_HEAD' }) !== null) return { updated: false, why: 'pull failed', ...left };
  const to = git(engineDir, ['rev-parse', 'HEAD']);
  return from && to && from !== to ? { updated: true, from, to, ...left } : { updated: false, why: 'already current', ...left };
}

// The one line a run prints after an update.
export function updatedLine({ from, to }, date = '') {
  return `ℹ️  The engine updated itself (${from.slice(0, 7)} → ${to.slice(0, 7)}${date ? `, ${date}` : ''}). Turn this off with DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE=1.`;
}

export const REPO_URL = `https://github.com/rafaelmatosdasilva/${SKILL}`;

if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url)) && process.argv.includes('--bring-forward')) {
  const dir = dirname(dirname(fileURLToPath(import.meta.url)));
  if (leaveOutTests(dir).changed) console.log(TESTS_LEFT_OUT);
  const failed = bringForward(dir);
  if (failed) { console.error(failed); process.exit(1); }
}
