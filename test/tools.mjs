// The build tools the suite's tests use (test/.<name>-tools), installed once per computer and copied into each checkout.
//
// Every worktree started with none of them, so each session ran npm ci thirteen times before its first test, for the
// very versions the last session had already installed. Each folder's committed lockfile says exactly what it holds, so
// one install per lockfile is enough: it is made once in a cache outside the repository, then each checkout gets a
// copy-on-write copy of it (a clone on macOS' APFS and on Linux file systems that clone, a plain copy elsewhere), which
// takes seconds and no extra disk. A copy, not a link: the build tools find their files where they sit, as an
// install has them. A lockfile that moves is a new key, so a stale copy is replaced, never trusted.
//
//   node test/tools.mjs            the folders the suite needs (GATE)
//   node test/tools.mjs vue react  those folders only (.vue-tools, .react-tools)
//   node test/tools.mjs --all      every folder with a lockfile
//
// The cache is RMS_TEST_TOOLS_CACHE, else ~/.cache/rms-design-system-engine/test-tools. CI installs from the lockfiles
// itself (tests.yml) and never reads it.
import { readFileSync, existsSync, readdirSync, writeFileSync, mkdirSync, rmSync, renameSync, cpSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

// The folders the suite's gate needs, by name (test/.<name>-tools).
export const GATE = ['ci', 'lint', 'vue', 'vue-cli', 'nuxt', 'react', 'next', 'next16', 'cra', 'cra19', 'lit', 'svelte', 'angular', 'storybook', 'storybook11', 'wordpress', 'style-dictionary'];
const MARK = '.installed-from';

export const cacheRoot = (env = process.env) => env.RMS_TEST_TOOLS_CACHE || join(homedir(), '.cache', 'rms-design-system-engine', 'test-tools');

// Every folder that has a lockfile, by name.
export const allTools = (dir = HERE) => readdirSync(dir).map((f) => /^\.(.+)-tools$/.exec(f)?.[1]).filter((n) => n && existsSync(join(dir, `.${n}-tools`, 'package-lock.json'))).sort();

// What one install is: the folder, its lockfile and package.json, and the Node and system it is built for (a native
// module built for one does not load in another).
export function keyOf(name, lock, pkg, node = process.versions.node.split('.')[0], plat = `${process.platform}-${process.arch}`) {
  return `${name}-${createHash('sha256').update(`${pkg}\n${lock}\n${node}\n${plat}`).digest('hex').slice(0, 16)}`;
}

// A copy that shares the file's blocks where the file system can.
function cloneTree(from, to) {
  rmSync(to, { recursive: true, force: true });
  mkdirSync(dirname(to), { recursive: true });
  if (process.platform === 'darwin') return execFileSync('cp', ['-cR', from, to]);
  if (process.platform === 'linux') return execFileSync('cp', ['-R', '--reflink=auto', from, to]);
  cpSync(from, to, { recursive: true, verbatimSymlinks: true });
}

export function install(name, { dir = HERE, cache = cacheRoot(), log = console.log } = {}) {
  const folder = join(dir, `.${name}-tools`);
  const lock = readFileSync(join(folder, 'package-lock.json'), 'utf8');
  const pkg = readFileSync(join(folder, 'package.json'), 'utf8');
  const key = keyOf(name, lock, pkg);
  const here = join(folder, 'node_modules');
  if (existsSync(join(here, MARK)) && readFileSync(join(here, MARK), 'utf8').trim() === key) return log(`  .${name}-tools: already ${key}`), 'kept';
  const kept = join(cache, key);
  let how = 'copied';
  if (!existsSync(join(kept, 'node_modules', MARK))) {
    // Installed beside the cache, then renamed into it, so a half-made install is never taken for a whole one.
    const work = `${kept}.${process.pid}`;
    rmSync(work, { recursive: true, force: true });
    mkdirSync(work, { recursive: true });
    copyFileSync(join(folder, 'package.json'), join(work, 'package.json'));
    copyFileSync(join(folder, 'package-lock.json'), join(work, 'package-lock.json'));
    log(`  .${name}-tools: installing ${key} into the cache (once for this lockfile)`);
    execFileSync('npm', ['ci', '--no-audit', '--no-fund', '--prefix', work], { stdio: ['ignore', 'ignore', 'inherit'], shell: process.platform === 'win32' });
    writeFileSync(join(work, 'node_modules', MARK), `${key}\n`);
    rmSync(kept, { recursive: true, force: true });
    renameSync(work, kept);
    how = 'installed';
  }
  cloneTree(join(kept, 'node_modules'), here);
  log(`  .${name}-tools: ${how === 'installed' ? 'installed and copied' : 'copied from the cache'}`);
  return how;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const argv = process.argv.slice(2);
  const names = argv.includes('--all') ? allTools() : argv.filter((a) => !a.startsWith('--')).map((a) => a.replace(/^\.|-tools$/g, ''));
  const list = names.length ? names : GATE;
  const unknown = list.filter((n) => !existsSync(join(HERE, `.${n}-tools`, 'package-lock.json')));
  if (unknown.length) { console.log(`✗ no test/.<name>-tools with a lockfile for: ${unknown.join(', ')} (there are ${allTools().join(', ')})`); process.exit(2); }
  console.log(`Test tools from ${cacheRoot()}:`);
  let failed = 0;
  for (const n of list) {
    try { install(n); } catch (e) { failed++; console.log(`  ✗ .${n}-tools: ${String(e.message).split('\n')[0]}`); }
  }
  process.exit(failed ? 1 : 0);
}
