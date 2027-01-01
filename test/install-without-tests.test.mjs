// What people install is the engine without its own tests: install.sh run whole into a home of its own, from a
// repository that stands for the engine's, and nothing a run reads looks into test/. On Windows install.sh
// runs in Git Bash, and install.ps1 has its own job (.github/workflows/windows.yml).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { execFile, execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { makeFixture } from './helpers.mjs';

const ENGINE = join(import.meta.dirname, '..');
const read = (f) => readFileSync(join(ENGINE, f), 'utf8');
// Git Bash is the bin\bash.exe of the Git install that holds the git on the path, found up from it.
const gitBash = () => { for (let d = dirname(execFileSync('where', ['git'], { encoding: 'utf8' }).split(/\r?\n/)[0]); d !== dirname(d); d = dirname(d)) if (existsSync(join(d, 'bin', 'bash.exe'))) return join(d, 'bin', 'bash.exe'); throw new Error('no Git Bash'); };
const BASH = process.platform === 'win32' ? gitBash() : 'bash';
// The installer, with a stand-in folder first on the path when one is given. It is put there from inside the shell:
// Git Bash puts its own git ahead of whatever path it is started with.
const RUN = 'export REAL_GIT="$(command -v git)"; if [ -n "$SHIM" ]; then PATH="$(cygpath -u "$SHIM" 2>/dev/null || echo "$SHIM"):$PATH"; fi; exec bash "$0"';
const ID = ['-c', 'user.name=t', '-c', 'user.email=t@example.com'];
const git = (dir, ...a) => execFileSync('git', ['-C', dir, ...ID, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

// The engine's repository in small: its real update code, and stand-ins for what the installer calls after the clone.
function origin({ filters = true } = {}) {
  const dir = makeFixture({
    '.gitattributes': read('.gitattributes'),   // what keeps an install clean where git writes Windows line endings
    'rms-design-system-engine.md': 'guide\n', 'audit.mjs': '', 'lib/codex-skill.mjs': '', 'lib/a11y-check.mjs': '', 'lib/web-features-data.mjs': '',
    'lib/project-typescript.mjs': 'export const usableTypeScript = () => true;\n', 'lib/names.mjs': read('lib/names.mjs'), 'lib/self-update.mjs': read('lib/self-update.mjs'),
    'test/a.test.mjs': '// v1\n', 'test/fixtures/big.json': '{}\n',
  });
  git(dir, 'init', '-q', '-b', 'main');
  if (filters) { git(dir, 'config', 'uploadpack.allowFilter', 'true'); git(dir, 'config', 'uploadpack.allowAnySHA1InWant', 'true'); }
  git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'v1');
  return dir;
}
// A home whose git turns line endings into Windows' own, as Git for Windows is set up, on every system.
const home = () => { const dir = makeFixture({ '.gitconfig': '[core]\n\tautocrlf = true\n' }); return { dir, engine: join(dir, '.claude/skills/rms-design-system-engine') }; };
async function install(from, at, { shim = '', ref = '' } = {}) {
  const env = { ...process.env, HOME: at.dir, USERPROFILE: at.dir, SHIM: shim, CI: '1', RMS_DSE_REPO: pathToFileURL(from).href, RMS_DSE_REF: ref, CODEX_HOME: join(at.dir, '.codex') };
  const { stdout, stderr } = await promisify(execFile)(BASH, ['-c', RUN, join(ENGINE, 'install.sh')], { env, encoding: 'utf8' });
  return stdout + stderr;
}
const holds = (dir, id) => git(dir, 'cat-file', '--batch-all-objects', '--batch-check=%(objectname)').includes(id);
const whole = (at) => {
  assert.equal(existsSync(join(at.engine, 'test')), false, 'no test/');
  assert.ok(existsSync(join(at.engine, 'lib/self-update.mjs')) && existsSync(join(at.engine, 'audit.mjs')), 'the engine is whole');
  assert.equal(git(at.engine, 'status', '--porcelain'), '', 'clean, so it updates itself');
};

test('a new install neither downloads the tests nor writes them, and the installer run again keeps it so', async () => {
  const from = origin(), at = home();
  const out = await install(from, at);
  whole(at);
  assert.match(out, /The engine, in one folder, without its own tests/);
  assert.equal(holds(at.engine, git(from, 'rev-parse', 'HEAD:test/a.test.mjs')), false, 'not downloaded');
  writeFileSync(join(from, 'test/a.test.mjs'), '// v2 of the test\n'); writeFileSync(join(from, 'audit.mjs'), '// v2\n');
  git(from, 'commit', '-qam', 'v2');
  await install(from, at);
  whole(at);
  assert.equal(readFileSync(join(at.engine, 'audit.mjs'), 'utf8'), '// v2\n');
  assert.equal(holds(at.engine, git(from, 'rev-parse', 'HEAD:test/a.test.mjs')), false);
});

test('a version by its tag, and a host that refuses filters, install without the tests too', async () => {
  const from = origin(), at = home(), refuses = origin({ filters: false }), there = home();
  git(from, 'tag', 'v1.0.0');
  await Promise.all([install(from, at, { ref: 'v1.0.0' }), install(refuses, there)]);
  whole(at); whole(there);
});

test('a git that knows no filter gets the plain clone', async () => {
  const from = origin(), at = home();
  const bin = makeFixture({ git: `#!/bin/sh\nfor a in "$@"; do case "$a" in --filter*) echo "error: unknown option \\\`filter'" >&2; exit 129;; esac; done\nexec "$REAL_GIT" "$@"\n` });
  chmodSync(join(bin, 'git'), 0o755);
  const out = await install(from, at, { shim: bin });
  assert.match(out, /plain clone/);
  whole(at);
});

test('the installer run over an older install, or one stopped before its files were written, leaves it whole', async () => {
  const from = origin(), old = home(), stopped = home();
  for (const at of [old, stopped]) execFileSync('git', ['clone', '-q', '--depth', '1', ...(at === stopped ? ['--no-checkout'] : []), pathToFileURL(from).href, at.engine]);
  assert.ok(existsSync(join(old.engine, 'test')));
  rmSync(join(stopped.engine, '.git', 'index'), { force: true });
  await Promise.all([install(from, old), install(from, stopped)]);
  whole(old); whole(stopped);
});

// Windows PowerShell 5.1 drops the double quotes inside an argument it hands to a program: the Node check written with
// them refused every Node there.
test('the Windows installer hands no program an argument with double quotes inside', () => {
  for (const l of read('install.ps1').split('\n')) if (/^\s*[^#]*\b(?:node|git)\s+-/.test(l)) assert.doesNotMatch(l, /\b(?:node|git)\s[^|;]*'[^']*"[^']*'/, l);
});

// The modules that open a file under test/: each is a command of this repository's own work, run by hand or by its
// workflows. Nothing a person's run loads may be one of them, or import one.
const MAINTAINERS = ['act-rules', 'dsds-release', 'override-fix', 'wp-schema'];
test('nothing a person runs reads test/', () => {
  const mods = readdirSync(join(ENGINE, 'lib')).filter((f) => f.endsWith('.mjs'));
  const code = Object.fromEntries(mods.map((f) => [f.slice(0, -4), read(`lib/${f}`).split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n')]));
  const opens = Object.keys(code).filter((m) => /(?:join|resolve)\([^)\n]*['"`]test['"`/]|\.\.\/test\//.test(code[m]));
  assert.deepEqual(opens, MAINTAINERS);
  for (const [m, text] of Object.entries(code)) for (const x of MAINTAINERS) {
    if (m !== x) assert.doesNotMatch(text, new RegExp(`(?:from|import\\()\\s*['"]\\./${x}\\.mjs`), `${m} loads ${x}, which reads test/`);
  }
  for (const f of ['audit.mjs', 'guard.mjs', 'mcp.mjs']) assert.doesNotMatch(read(f), /test\//);
});
