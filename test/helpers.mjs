// test/helpers.mjs - shared fixture builder + gate runner for the regression tests.
//
// Each gate is an independent script that reads ds-config.json + snapshots + CSS from its
// working directory. runGate() builds a throwaway project from a { path: content } map and
// runs the gate against it (cwd = fixture), returning { code, out, dir }. `content` is written
// verbatim when it is a string, otherwise as pretty JSON.
import { mkdtempSync, writeFileSync, mkdirSync, cpSync, readdirSync, readFileSync, statSync, symlinkSync, existsSync, rmSync, realpathSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { tmpdir, availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const SCRIPTS_DIR = fileURLToPath(new URL('../lib/', import.meta.url));

// Where the tests that read a Props type find their TypeScript: TS_FOR_TESTS when set, else the test tools' own folder
// (test/.ci-tools, installed from its lockfile, the TypeScript CI reaches through NODE_PATH) once it holds one, else the
// folder they run in. The engine has no dependencies of its own, so without this a machine with that folder installed
// still skipped them, and what ran on GitHub did not run on the computer whose run is the gate.
export function typescriptRoot(env = process.env) {
  if (env.TS_FOR_TESTS) return env.TS_FOR_TESTS;
  const tools = fileURLToPath(new URL('./.ci-tools/', import.meta.url));
  return existsSync(join(tools, 'node_modules', 'typescript', 'package.json')) ? tools : process.cwd();
}

// The TypeScript compiler itself, from the same place: the test tools' own folder first, then the PATH. Read from
// the PATH alone it was not found on the computer whose run is the gate, where the engine has no dependencies of its
// own and nothing installs a tsc globally - so the one test that type-checks a generated Props type skipped there and
// ran on GitHub, which is the half of a gate nobody notices. → the path to run, or null when there is none.
// tsc as the engine runs a project's tools (project-bin.mjs): the package's own script through this node, which works on
// every system, where node_modules/.bin/tsc is a shell script Windows cannot start. → [file, ...args] or null.
export function tscBin(env = process.env) {
  const own = join(typescriptRoot(env), 'node_modules', 'typescript', 'bin', 'tsc');
  if (existsSync(own)) return [process.execPath, own];
  const found = spawnSync('which', ['tsc'], { encoding: 'utf8' }).stdout?.trim();
  return found ? [found] : null;
}

// The JSON a run printed, out of output that may carry its own lines first.
//
// A run that printed none was read by JSON.parse of an empty string, which says "Unexpected end of JSON input" and
// nothing whatever about a process that was killed at its time limit or died before it could start - the failure then
// reads as a broken parser rather than a run that never happened. Seen on GitHub's Windows runners, where six suites
// share a machine and a browser is the first thing to be starved. A check that could not run and a check that failed
// are different things, and must not look the same.
export function jsonFrom(out, what = 'the run') {
  const s = String(out ?? ''), at = s.indexOf('{');
  if (at < 0) {
    const said = s.trim() ? `: ${s.trim().split('\n').slice(-6).join(' | ').slice(0, 800)}` : ', and nothing else - it was stopped before it could print (its time limit, or a browser that never started)';
    throw new Error(`${what} printed no JSON${said}`);
  }
  try { return JSON.parse(s.slice(at)); } catch (e) { throw new Error(`${what} printed JSON that does not parse (${e.message}): ${s.slice(at, at + 400)}`); }
}

// A time limit in a test is there to stop a hang, never to measure how fast this computer is. The full suite starts
// many browser tests at once, so one that finishes in two minutes on its own can take far longer while the others
// compete for the same cores: the limit is then reached by a busy machine and the run reads as a broken engine.
// Every limit is scaled by how many files the runner may run together, and RMS_TEST_TIME_SCALE sets it by hand for a
// machine that needs more still. A limit made longer only delays a real hang; it never lets a failing test pass.
export const TIME_SCALE = Math.max(1, Number(process.env.RMS_TEST_TIME_SCALE) || Math.min(4, Math.round(availableParallelism() / 3)));
export const budget = (ms) => Math.round(ms * TIME_SCALE);

// Every folder a test makes goes through tempDir(), under one root for its process that is deleted when the process
// ends, so a full run leaves nothing behind (left alone, the suite filled a disk with gigabytes of fixtures). A run
// stopped before its exit handler ran leaves its root; the next process to make a folder sweeps every root whose
// process is gone. The root carries the pid, so two suites running at once never sweep each other's.
const TEMP_ROOT_PREFIX = 'rms-test-';
let tempRoot = null;

const alive = (pid) => {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
};

export function sweepTempRoots(base = tmpdir()) {
  let swept = 0;
  for (const n of readdirSync(base)) {
    const m = n.startsWith(TEMP_ROOT_PREFIX) && /^rms-test-(\d+)-/.exec(n);
    if (!m || Number(m[1]) === process.pid || alive(Number(m[1]))) continue;
    try { rmSync(join(base, n), { recursive: true, force: true }); swept++; } catch { /* another process got there first */ }
  }
  return swept;
}

// Git with no way out, for a test that must answer the same with no network: every transport refused at once, whatever
// the remote is, so nothing waits on a server. What git reads on this computer still works.
export const NO_NETWORK_GIT = { GIT_ALLOW_PROTOCOL: 'none' };

export function tempDir(prefix = 'tmp-') {
  if (!tempRoot) {
    const base = tmpdir();
    sweepTempRoots(base);
    // The real, long path (a symlinked temp folder, or Windows' short RUNNER~1 names, never), as git and the engine read
    // the folders made in it: a test compares what the engine prints with these paths.
    tempRoot = realpathSync.native(mkdtempSync(join(base, `${TEMP_ROOT_PREFIX}${process.pid}-`)));
    process.on('exit', () => { try { rmSync(tempRoot, { recursive: true, force: true, maxRetries: 3 }); } catch { /* the next run sweeps it */ } });
  }
  return mkdtempSync(join(tempRoot, prefix));
}

export function makeFixture(files = {}) {
  const dir = tempDir('gate-');
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  }
  return dir;
}

export function runGate(gateFile, files = {}, args = []) {
  const dir = makeFixture(files);
  try {
    const out = execFileSync('node', [join(SCRIPTS_DIR, gateFile), ...args], { cwd: dir, encoding: 'utf8' });
    return { code: 0, out, dir };
  } catch (e) {
    return { code: e.status ?? 1, out: (e.stdout || '') + (e.stderr || ''), dir };
  }
}

// A minimal design-system-engine-map.mjs. Most gates import it optionally; a few read specific exports.
export const EMPTY_ENGINE_MAP =
  'export const EXPLICIT={};export const SKIP_TOKENS=new Set();' +
  'export const COVERED=new Set();export const COVERED_PREFIX=[];';

// A crash in a gate surfaces as a Node stack trace on stderr - the marker every
// "array config must not crash" test asserts against.
export function crashed(out) {
  return /TypeError|ERR_INVALID_ARG_TYPE|\bat \S+ \(/.test(out);
}

// ── A fixture design system audited end to end (demo-ds, harbor-ds) ─────────────────────────
// A fresh copy of the fixture, every snapshot dated today, committed once so git blame has a commit to name.
// `overlay`: a folder laid over the copy (test/fixtures/demo-primitives), its ds-config.patch.json merged into
// ds-config.json, so a test can add to a fixture the skill evaluation runs on without changing it.
export function fixtureProject(fixture, prefix = 'ds-', { overlay = null } = {}) {
  const dir = tempDir(prefix);
  cpSync(fixture, dir, { recursive: true, filter: (p) => !/expected-report/.test(p) });
  if (overlay) {
    cpSync(overlay, dir, { recursive: true, filter: (p) => !p.endsWith('ds-config.patch.json') });
    const patch = join(overlay, 'ds-config.patch.json');
    if (existsSync(patch)) {
      const cfg = join(dir, 'ds-config.json');
      writeFileSync(cfg, JSON.stringify({ ...JSON.parse(readFileSync(cfg, 'utf8')), ...JSON.parse(readFileSync(patch, 'utf8')) }, null, 2) + '\n');
    }
  }
  const today = new Date().toISOString();
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) { if (n !== '.git') walk(p); }
      else if (n.endsWith('.json')) writeFileSync(p, readFileSync(p, 'utf8').replace(/"_updated": "[^"]*"/, `"_updated": "${today}"`));
    }
  };
  walk(dir);
  // Git does nothing in the background here: after a commit it can start its own upkeep and leave it running (git 2.47
  // and later), still writing in .git/objects while a test copies the folder it was just handed (14 December 2026, on
  // CI: ENOENT on .git/objects, 71 ms into the copy).
  const env = { ...process.env, GIT_AUTHOR_NAME: 'demo', GIT_AUTHOR_EMAIL: 'demo@example.com', GIT_COMMITTER_NAME: 'demo', GIT_COMMITTER_EMAIL: 'demo@example.com', GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z', GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z',
    GIT_CONFIG_COUNT: '2', GIT_CONFIG_KEY_0: 'gc.auto', GIT_CONFIG_VALUE_0: '0', GIT_CONFIG_KEY_1: 'maintenance.auto', GIT_CONFIG_VALUE_1: 'false' };
  for (const args of [['init', '-q'], ['add', '-A'], ['commit', '-qm', 'init']]) execFileSync('git', args, { cwd: dir, env });
  return dir;
}

// A PATH with only git and which, and DESIGN_SYSTEM_ENGINE_CHROME=none, so a run meant to be without Chrome cannot find
// one (a Mac's Chrome in /Applications included); and no TypeScript but the project's own (no NODE_PATH,
// DESIGN_SYSTEM_ENGINE_TYPESCRIPT=project), so a machine that has one installed for every project runs the same as one
// that has none.
export function bareEnv() {
  const bin = tempDir('demo-bin-');
  for (const name of ['git', 'which']) {
    const p = spawnSync('which', [name], { encoding: 'utf8' }).stdout.trim();
    if (p) symlinkSync(p, join(bin, name));
  }
  const { CHROME_PATH, NODE_PATH, ...rest } = process.env;
  return { ...rest, PATH: bin, PLAYWRIGHT_BROWSERS_PATH: join(bin, 'none'), DESIGN_SYSTEM_ENGINE_TYPESCRIPT: 'project', DESIGN_SYSTEM_ENGINE_CHROME: 'none' };
}

// Dates, durations, ages, commit hashes and the temporary directory change from run to run; so does the share of a
// visual diff that counts the text, which follows the fonts the machine has (the share outside the text does not).
export function normalise(text, dir) {
  return text.split(dir).join('<DIR>')
    .replace(/\x1b\[[0-9;]*m/g, '')
    .replace(/(% of pixels differ outside text, )[\d.]+% with it/g, '$1<N>% with it')
    // How much of a picture differs, and its size, move with the fonts the machine has (a label 1px wider): the
    // tests say which side of the limit each one is on, never the exact share.
    .replace(/(🖼 {2}\S+ {2}[\w/-]+: )[\d.]+(% of pixels differ outside text)/g, '$1<N>$2')
    .replace(/, Figma \d+×\d+ and code \d+×\d+ px/g, '')
    .replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/g, '<TS>')
    .replace(/PARITY AUDIT {2}· {2}[\d-]+/, 'PARITY AUDIT  ·  <DATE>')
    .replace(/\b\d+(\.\d+)?m?s\b/g, '<DUR>')
    .replace(/\(([0-9a-f]{7})\)/g, '(<HASH>)')
    .replace(/\d+h (old|ago)/g, '<AGE>h $1')
    .replace(/\d+ ?(day|days|hour|hours) ago/g, '<AGE> ago')
    // The once-a-day update notice, with the blank line it prints before itself (audit.mjs): which run of the suite
    // gets it depends on which audit runs first on a machine, so a report never carries either.
    .replace(/\n?^.*newer version of the engine.*\n/gm, '')
    // The facts under the truth question (truth-clues.mjs) read git, which bareEnv links only where `which` finds it
    // (not on Windows): the block is one placeholder here, and its facts are proved in truth-clues and first-seen tests.
    .replace(/^🔎 What the audit shows about each side[^\n]*\n(?: {3}[^\n]*\n)*/gm, '<CLUES>\n')
    // Why the tokens were not compared with a release, where git is not linked (the same bareEnv on Windows): the
    // reasons themselves are proved in token-removals.test.mjs.
    .replace('not compared, since this folder is no git checkout.', 'not compared, since it has no version tag.');
}

// The whole audit on a fresh copy, its output normalised.
export function auditFixture(fixture, env, prefix, args = []) {
  const dir = fixtureProject(fixture, prefix);
  const r = spawnSync(process.execPath, [join(SCRIPTS_DIR, 'audit.mjs'), ...args], { cwd: dir, encoding: 'utf8', env: { ...env, NO_COLOR: '1', FORCE_COLOR: '0', CI: '1' }, timeout: 300000 });
  return { dir, code: r.status, out: normalise((r.stdout ?? '') + (r.stderr ?? ''), dir) };
}

// The report compared with a committed golden. UPDATE_GOLDEN=1 rewrites it.
export function golden(fixture, name, out) {
  const p = join(fixture, name);
  if (process.env.UPDATE_GOLDEN === '1' || !existsSync(p)) { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, out); return; }
  const want = readFileSync(p, 'utf8');
  if (out === want) return;
  const actual = join(tempDir('ds-actual-'), name);
  writeFileSync(actual, out);
  // Where they first part, in the message itself: on CI the run's file is gone with the machine.
  const a = want.split('\n'), b = out.split('\n');
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const near = (lines) => lines.slice(Math.max(0, i - 2), i + 6).join('\n');
  assert.fail(`the report differs from ${name} at line ${i + 1} (this run: ${actual}); if the change is intended, rerun with UPDATE_GOLDEN=1 and review the diff\n--- expected\n${near(a)}\n--- this run\n${near(b)}`);
}

// A program that stands in for a browser (or any command the engine starts by its path), written as a Node script so
// every system runs the same one. macOS and Linux start it through a shell script. Windows starts only a real program,
// never a script, so there it is a small launcher, compiled once with the C# compiler every Windows has, that runs the
// script with this Node, passes its arguments and exit code through, and takes the script down when it is stopped: the
// launcher and the script share a job that ends with the launcher. → the path to start.
const LAUNCHER_CS = String.raw`using System; using System.Diagnostics; using System.IO; using System.Runtime.InteropServices; using System.Text;
class StandIn {
  [StructLayout(LayoutKind.Sequential)] struct Basic { public long a, b; public uint Flags; public UIntPtr c, d; public uint e; public UIntPtr f; public uint g, h; }
  [StructLayout(LayoutKind.Sequential)] struct Io { public ulong a, b, c, d, e, f; }
  [StructLayout(LayoutKind.Sequential)] struct Extended { public Basic B; public Io I; public UIntPtr p, j, pp, jp; }
  [DllImport("kernel32.dll")] static extern IntPtr CreateJobObject(IntPtr a, string n);
  [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr j, int c, ref Extended i, int l);
  [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr j, IntPtr p);
  static string Q(string s) {
    if (s.Length > 0 && s.IndexOfAny(new[] { ' ', '\t', '"' }) < 0) return s;
    var b = new StringBuilder("\""); int n = 0;
    foreach (char ch in s) { if (ch == '\\') { n++; continue; } if (ch == '"') { b.Append('\\', n * 2 + 1); b.Append('"'); } else { b.Append('\\', n); b.Append(ch); } n = 0; }
    b.Append('\\', n * 2); b.Append('"'); return b.ToString();
  }
  static int Main(string[] args) {
    var job = CreateJobObject(IntPtr.Zero, null);
    var info = new Extended(); info.B.Flags = 0x2000;
    SetInformationJobObject(job, 9, ref info, Marshal.SizeOf(typeof(Extended)));
    AssignProcessToJobObject(job, Process.GetCurrentProcess().Handle);
    var run = File.ReadAllLines(Path.ChangeExtension(Process.GetCurrentProcess().MainModule.FileName, ".run"));
    var line = new StringBuilder(Q(run[1]));
    foreach (var a in args) line.Append(' ').Append(Q(a));
    var p = Process.Start(new ProcessStartInfo(run[0], line.ToString()) { UseShellExecute = false });
    p.WaitForExit();
    return p.ExitCode;
  }
}`;
let launcherExe = null;
function launcher() {
  if (launcherExe && existsSync(launcherExe)) return launcherExe;
  const dir = join(tmpdir(), `rms-stand-in-${createHash('sha256').update(LAUNCHER_CS).digest('hex').slice(0, 12)}`);
  const exe = join(dir, 'stand-in.exe');
  if (!existsSync(exe)) {
    mkdirSync(dir, { recursive: true });
    const src = join(dir, `stand-in-${process.pid}.cs`), out = join(dir, `stand-in-${process.pid}.exe`);
    writeFileSync(src, LAUNCHER_CS);
    const csc = join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
    execFileSync(csc, ['/nologo', '/optimize', `/out:${out}`, src], { stdio: 'pipe' });
    try { renameSync(out, exe); } catch { if (!existsSync(exe)) throw new Error('the stand-in launcher was not built'); }
  }
  return (launcherExe = exe);
}
export function standIn(dir, name, script) {
  const js = join(dir, `${name}.cjs`);
  writeFileSync(js, script);
  if (process.platform !== 'win32') {
    const sh = join(dir, name);
    writeFileSync(sh, `#!/bin/sh\nexec "${process.execPath}" "${js}" "$@"\n`, { mode: 0o755 });
    return sh;
  }
  // The launcher is the same for every stand-in, so one already in place stays: a script swapped in later goes in the
  // .cjs and the .run, read at each start. Copying over it again failed, since Windows keeps the image of a launcher
  // just stopped locked for a moment.
  const exe = join(dir, `${name}.exe`);
  if (!existsSync(exe)) cpSync(launcher(), exe);
  writeFileSync(join(dir, `${name}.run`), `${process.execPath}\r\n${js}\r\n`);
  return exe;
}

// ── Storybook, at each major the suite proves ──────────────────────────────────────────────
// Storybook 10 and Storybook 11 side by side, since teams move to a new major at their own pace: the same stories built
// with each, from its own test tools folder (installed as CI installs it: npm ci --prefix <folder>).
export const STORYBOOKS = [
  { name: 'Storybook 10', folder: 'test/.storybook-tools' },
  { name: 'Storybook 11', folder: 'test/.storybook11-tools' },
].map((s) => {
  const tools = join(SCRIPTS_DIR, '..', s.folder, 'node_modules');
  const ready = existsSync(join(tools, 'storybook')) && existsSync(join(tools, '@storybook', 'vue3-vite'));
  return { ...s, tools, missing: ready ? false : `no Storybook build tools for ${s.name} (npm ci --prefix ${s.folder})` };
});

// A value written into a script a test runs in the page, its signs written so that none ends the script.
export const inPage = (v) => JSON.stringify(v).replace(/[<>\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
