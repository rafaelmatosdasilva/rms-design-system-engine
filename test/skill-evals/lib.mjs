// test/skill-evals/lib.mjs - the skill evaluation's plumbing: isolated projects, one headless
// Claude Code run per task, and the context a scorer reads. Not part of `node --test` (it spends model
// tokens); run it with test/skill-evals/run.mjs.
//
// Every run is isolated: a fresh copy of the project (its snapshots dated today, one git commit, the
// project's hooks installed), a fresh HOME holding only the variant's guide, the same engine for every
// variant, a fixed tool list, a turn limit and a dollar budget. Only the guide differs between variants.
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync, rmSync, symlinkSync, chmodSync, statSync, copyFileSync } from 'node:fs';
import { join, dirname, basename, relative, sep, delimiter } from 'node:path';
import { createHash } from 'node:crypto';
import { tmpdir, homedir } from 'node:os';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findChrome } from '../../lib/cdp.mjs';
import { envVar } from '../../lib/names.mjs';
import { onPath } from '../../lib/project-bin.mjs';

export const ENGINE = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
export const DEMO = join(ENGINE, 'test', 'fixtures', 'demo-ds');
export const TOOLS = 'Bash,Read,Edit,Write,Glob,Grep,Skill';
// How the agent reaches the engine (the route benchmark, route-tasks.mjs). Every route has the same guide; only what the
// agent can call differs: a shell (the command line), the engine's MCP server (mcp.mjs, for an agent with no shell),
// both, or neither (an agent with no shell and no server: what the server adds).
export const MCP_SERVER = 'design-system';
export const ROUTES = {
  shell: { tools: TOOLS, mcp: false },
  both: { tools: TOOLS, mcp: true },
  mcp: { tools: 'Read,Edit,Write,Glob,Grep,Skill', mcp: true },
  none: { tools: 'Read,Edit,Write,Glob,Grep,Skill', mcp: false },
};
// The command line of one headless turn: its tools, and the engine's MCP server pointed at the project when the route
// has it (no other server, ever).
function routeOf(route, cwd) {
  const r = ROUTES[route];
  if (!r) throw new Error(`unknown route ${route}: ${Object.keys(ROUTES).join(', ')}`);
  const servers = r.mcp ? { [MCP_SERVER]: { command: process.execPath, args: [join(ENGINE, 'mcp.mjs'), `--project=${cwd}`] } } : {};
  return { tools: r.tools, servers, allowed: [...r.tools.split(','), ...(r.mcp ? [`mcp__${MCP_SERVER}`] : [])] };
}
export function claudeArgs({ prompt, model, maxTurns = 40, budget = 3, resume = null, route = 'shell', cwd = '.' }) {
  const { tools, servers, allowed } = routeOf(route, cwd);
  return ['-p', prompt, '--output-format', 'stream-json', '--verbose', '--model', model, '--max-turns', String(maxTurns),
    '--max-budget-usd', String(budget), '--tools', tools, '--allowedTools', allowed.join(' '),
    '--strict-mcp-config', '--mcp-config', JSON.stringify({ mcpServers: servers }), ...(resume ? ['--resume', resume] : [])];
}
// The same turn through the Agent SDK: the same tools, servers, limits and session.
export function sdkOptions({ model, maxTurns = 40, budget = 3, resume = null, route = 'shell', cwd = '.', env = {} }) {
  const { tools, servers, allowed } = routeOf(route, cwd);
  return { cwd, env, model, maxTurns, maxBudgetUsd: budget, tools: tools.split(','), allowedTools: allowed, mcpServers: servers, strictMcpConfig: true, ...(resume ? { resume } : {}) };
}
// Which way a run goes. With ANTHROPIC_API_KEY set, through the Agent SDK: the API credits a Claude plan includes pay
// for the SDK and not for Claude Code, so `claude -p` on that key is refused. Otherwise through `claude -p`, on the
// plan's own login (CLAUDE_CODE_OAUTH_TOKEN), as before.
export function runnerOf(env = withKeyFile(process.env)) { return env.ANTHROPIC_API_KEY ? 'sdk' : 'cli'; }
// The credentials a measured run uses, read from the engine's own copy (lib/model-login.mjs): the API key where
// there is one, else the plan's login. They were read here, and only here, so the engine's own model calls had no
// login while evaluations did - the same command on the same machine, one able to ask a model and the other not.
export { KEY_FILE, TOKEN_FILE, withKeyFile, withTokenFile, withCredentials } from '../../lib/model-login.mjs';
import { withKeyFile, withCredentials } from '../../lib/model-login.mjs';
// The SDK, installed for the evaluation only (npm ci --prefix test/.eval-tools): the engine itself has no dependencies.
const SDK = join(ENGINE, 'test', '.eval-tools', 'node_modules', '@anthropic-ai', 'claude-agent-sdk', 'sdk.mjs');
// The CLI that runs each task, found once on this machine - where it is installed, not only on the PATH, the way
// findChrome finds Chrome. A run's own PATH leaves out ~/.local/bin (where install.sh puts the engine's command),
// and the Claude Code installer puts `claude` there too; the shell that starts an evaluation does not always carry
// it either (a client's shell often does not, and the installer that ships node puts `claude` beside it). Falling back
// to the bare name only moved the failure: `which` missing it ended a measurement in a raw ENOENT, before a task
// was run. → an absolute path, or null for the caller to say so.
export function findClaude({ env = process.env, exists = existsSync, which = whichBin, execPath = process.execPath } = {}) {
  const named = envVar(env, 'EVAL_CLI');
  if (named) return exists(named) ? named : null;
  // The PATH first: a CLI the person put there is the one they mean.
  const onPath = which('claude');
  if (onPath) return onPath;
  // Then where it installs itself. Beside the running node comes first: an installer that ships both puts them together.
  // On Windows the installer writes claude.exe.
  const exe = process.platform === 'win32' ? '.exe' : '';
  for (const p of [join(dirname(execPath), 'claude'), join(homedir(), '.local', 'bin', 'claude'), join(homedir(), '.claude', 'local', 'claude')]) if (exists(p + exe)) return p + exe;
  // Last, the one installed for the evaluation from its lockfile (npm ci --prefix test/.claude-cli-tools), as CI's
  // Windows runner has it: the program itself, from the package for this system.
  const own = join(ENGINE, 'test', '.claude-cli-tools', 'node_modules', '@anthropic-ai', `claude-code-${process.platform}-${process.arch}`, `claude${exe}`);
  return exists(own) ? own : null;
}
// Found by the engine itself (project-bin.mjs onPath), since Windows has no `which`.
const whichBin = (name) => onPath(name);
export const CLAUDE = findClaude();

// The version of what actually runs each task, which is not always the same program. With an API key the runs go
// through the Agent SDK and the CLI is never spawned, so recording `claude --version` there named a program no run
// used: an entry compared 2.1.318 from CLI runs with 2.1.301 from SDK runs and called a different program a
// downgrade. Each side reports its own, and the row says which ran. → { runner, version } (version null when the
// program is not installed, for the caller to say so).
export const SDK_PACKAGE = join(ENGINE, 'test', '.eval-tools', 'node_modules', '@anthropic-ai', 'claude-agent-sdk', 'package.json');
export function agentOf(env = withKeyFile(process.env), { cli = CLAUDE, sdkPackage = SDK_PACKAGE, read = readFileSync, run = execFileSync } = {}) {
  const runner = runnerOf(env);
  if (runner === 'cli') {
    if (!cli) return { runner, version: null };
    try { return { runner, version: run(cli, ['--version'], { encoding: 'utf8' }).trim() }; } catch { return { runner, version: null }; }
  }
  try { return { runner, version: `${JSON.parse(read(sdkPackage, 'utf8')).version} (Agent SDK)` }; } catch { return { runner, version: null }; }
}
const GIT_ENV = { GIT_AUTHOR_NAME: 'demo', GIT_AUTHOR_EMAIL: 'demo@example.com', GIT_COMMITTER_NAME: 'demo', GIT_COMMITTER_EMAIL: 'demo@example.com', GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z', GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z' };

const NOT_PROJECT = /expected-report|\/\.design-system-engine-out(\/|$)|\/\.git(\/|$)|node_modules/;

// The project every run works on, as a hash of what a run copies. Each version is measured on its own checkout,
// so two versions compare only when this is the same: a change to the demo design system changes every task,
// and the version before is measured again on it (test/skill-evals.test.mjs holds RESULTS.md to this hash).
// The same tasks, pointed at a project of somebody's own. Everything such a run produces belongs to that team -
// their component names in the files kept with each row, their words in the transcripts - so the whole set is
// marked private here, by construction, rather than left to how a task happens to be named. The recorder drops a
// row whose task id starts with private- (record.mjs, pruneRow), and a guard that depends on somebody having
// remembered a naming convention is not a guard.
export function againstOwnProject(tasks, source) {
  if (!source) return tasks;
  return tasks.map((t) => ({ ...t, source, private: true, id: /^private-/.test(String(t.id)) ? t.id : `private-${t.id}` }));
}

export function projectHash(source = DEMO) {
  const h = createHash('sha256');
  for (const f of walk(source).filter((p) => !NOT_PROJECT.test(p)).map((p) => relative(source, p).split(sep).join('/')).sort()) h.update(`${f}\n`).update(readFileSync(join(source, f)));
  return h.digest('hex').slice(0, 12);
}

// A fresh project from `source`, prepared by the task's setup, committed once, hooks installed.
// engine: false (the build evaluation's MCP-only side) leaves out everything the skill gives a project: its config,
// the Figma snapshots it captured, and its hooks.
// skillFiles: what else the skill made in a real project (its contracts, records, snapshots), left out with it.
// rules: a variant's instruction file (the agents variant's AGENTS.md), written before the first commit so it is the
// project's own and never the run's change.
export function makeProject(source, setup, { engine = true, skillFiles = [], rules = null } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'skill-eval-'));
  cpSync(source, dir, { recursive: true, filter: (p) => !NOT_PROJECT.test(p) });
  const today = new Date().toISOString();
  for (const f of walk(dir).filter((p) => /\.snapshot\.json$/.test(p))) {
    writeFileSync(f, readFileSync(f, 'utf8').replace(/"_updated": "[^"]*"/, `"_updated": "${today}"`));
  }
  setup?.(dir);
  if (!engine) for (const p of ['ds-config.json', 'src/figma', ...skillFiles]) rmSync(join(dir, p), { recursive: true, force: true });
  rules?.(dir);
  const env = { ...process.env, ...GIT_ENV };
  execFileSync('git', ['init', '-q'], { cwd: dir, env });
  if (engine && existsSync(join(dir, 'ds-config.json'))) execFileSync(process.execPath, [join(ENGINE, 'lib', 'audit.mjs'), '--install-hooks'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['add', '-A'], { cwd: dir, env });
  execFileSync('git', ['commit', '-qm', 'init'], { cwd: dir, env });
  // The files the project ignores, as they were before the run: one the run leaves as it was is not its change.
  const ignored = ignoredFiles(dir, execFileSync('git', ['status', '--porcelain', '--ignored', '--untracked-files=all'], { cwd: dir, encoding: 'utf8' }));
  writeFileSync(join(dir, '.git', 'eval-ignored.json'), JSON.stringify(Object.fromEntries(ignored.map((p) => { try { return [p, createHash('sha1').update(readFileSync(join(dir, p))).digest('hex')]; } catch { return [p, null]; } }))));
  return dir;
}

// The ignored files git status lists (an ignored folder is one line: its files, without installed packages).
function ignoredFiles(dir, status) {
  return status.split('\n').filter((l) => l.startsWith('!! ')).map((l) => l.slice(3).replace(/^"|"$/g, ''))
    .flatMap((p) => (p.endsWith('/') ? (existsSync(join(dir, p)) ? walk(join(dir, p)).map((f) => relative(dir, f)) : []) : [p]))
    .filter((p) => !/(^|\/)node_modules(\/|$)/.test(p));
}

function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === '.git' || e.name === 'node_modules') continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p)); else out.push(p);
  }
  return out;
}

// A HOME with only the variant installed, and a bin folder with the terminal command (unless the task
// takes it away). Returns { home, path }.
// A link to the engine's own files. Windows lets only an administrator (or developer mode) make a symbolic link: there a
// folder is joined by a junction, which needs no rights, and a file is copied.
export function linkTo(target, at) {
  if (process.platform !== 'win32') return symlinkSync(target, at);
  if (statSync(target).isDirectory()) return symlinkSync(target, at, 'junction');
  copyFileSync(target, at);
}
export function makeHome(variant, { cliOnPath = true } = {}) {
  const home = mkdtempSync(join(tmpdir(), 'skill-eval-home-'));
  // Where install.sh puts the engine, so the guide's "node <install-dir>/audit.mjs" finds this engine and
  // never another checkout on the machine. A variant that installs its own skill folder there keeps it.
  mkdirSync(join(home, '.claude', 'skills'), { recursive: true });
  variant.install(home);
  if (variant.engine === false) cliOnPath = false;   // no skill, no engine: nothing of it on the machine
  else if (!existsSync(join(home, '.claude', 'skills', 'rms-design-system-engine'))) linkTo(ENGINE, join(home, '.claude', 'skills', 'rms-design-system-engine'));
  const bin = join(home, 'bin');
  mkdirSync(bin, { recursive: true });
  // The node this evaluation runs on, first on the path. The run's shell starts from the new HOME with no profile, and
  // the filter below takes every .local/bin away (where install.sh puts an engine): on a machine whose node lives
  // there, every run lost node, each call to the engine failed with "node: not found", and a run measured a broken
  // machine as a broken guide (15 of 79). The engine's command and the guide's "node <install-dir>/audit.mjs" both
  // find it here.
  // On Windows, which links a file only for an administrator, node's own folder comes next on the path instead.
  const win = process.platform === 'win32';
  if (!win) symlinkSync(process.execPath, join(bin, 'node'));
  if (cliOnPath) {
    for (const name of ['rms-design-system-engine']) {
      // A bash script for a Unix shell and for Git Bash, the shell Claude Code runs on Windows, and on Windows a .cmd
      // beside it for PowerShell and the command prompt: the same two install.ps1 writes.
      writeFileSync(join(bin, name), `#!/usr/bin/env bash\nexec node "${join(ENGINE, 'audit.mjs').split(sep).join('/')}" "$@"\n`);
      chmodSync(join(bin, name), 0o755);
      if (win) writeFileSync(join(bin, `${name}.cmd`), `@node "${join(ENGINE, 'audit.mjs')}" %*\r\n`);
    }
  }
  const path = [bin, ...(win ? [dirname(process.execPath)] : []), ...String(process.env.PATH ?? process.env.Path ?? '').split(delimiter).filter((p) => p && !/[\\/]\.local[\\/]bin/.test(p))].join(delimiter);
  return { home, path };
}

// The environment of a run: a fresh user's, not a child of the session that started the evaluation. Every
// CLAUDE* variable goes (the parent's session id, effort, extra directories, messaging), and so do tokens a
// user would not hand the agent (GitHub, cloud, Figma, GitLab) and the evaluation's own settings. The
// model's credentials stay: CLAUDE_CODE_OAUTH_TOKEN (`claude setup-token`) is how a run logs in where the fresh
// HOME holds no login, as on macOS, whose login lives in the keychain.
const DROP = [/^CLAUDE/, /^MAX_THINKING_TOKENS$/, /^(GH|GITHUB)_TOKEN$/, /^CLOUDSDK_/, /^SESSION_INGRESS/, /^FIGMA_/, /^GITLAB_/, /^DESIGN_SYSTEM_ENGINE_EVAL/];
// A run on an API key keeps only the key, so it is never billed to the plan instead.
const KEEP_ENV = new Set(['CLAUDE_CODE_OAUTH_TOKEN']);
// A run's environment: a fresh user's (childEnv) whose home is the run's own. On Windows a home is more than HOME: a
// program finds it through USERPROFILE, and its data in AppData (LOCALAPPDATA, APPDATA). With USERPROFILE moved and
// those two left on the real profile, Chrome could not tell its own default folder apart and refused every start
// ("DevTools remote debugging requires a non-default data directory"), so an evaluation on Windows lost every browser
// check. The run's home gets its own AppData, laid out as Windows lays one out.
export function runEnv(base, { home, path, chrome = '' }) {
  const win = process.platform === 'win32';
  if (win) for (const d of [join(home, 'AppData', 'Local'), join(home, 'AppData', 'Roaming')]) mkdirSync(d, { recursive: true });
  return childEnv(base, { HOME: home, PATH: path, ...(win ? { USERPROFILE: home, LOCALAPPDATA: join(home, 'AppData', 'Local'), APPDATA: join(home, 'AppData', 'Roaming') } : {}), CHROME_PATH: chrome, PLAYWRIGHT_SKIP_BROWSER_GC: '1' });
}
export function childEnv(env, extra = {}) {
  const keep = env.ANTHROPIC_API_KEY ? new Set() : KEEP_ENV;
  // Windows reads a name in any case (its PATH is Path): a variable the run sets replaces the parent's in every case,
  // never sits beside it for whichever the child happens to read.
  const set = new Set(Object.keys(extra).map((k) => k.toUpperCase()));
  return { ...Object.fromEntries(Object.entries(env).filter(([k]) => !set.has(k.toUpperCase()) && (keep.has(k) || !DROP.some((re) => re.test(k))))), ...extra };
}

// A run that did not run: the API refused it (a usage limit, a 429, an overload) or it spent nothing and
// called nothing. It says nothing about the guide, so it is never scored; the evaluation stops and resumes.
// The agent's command line a run had: its version and the skills it bundles (never the variant's own guide), from the
// run's first event. A new version that bundles another skill can change what the agent does: kept with each run, so
// such a change is said apart and never read as a change in the guide (cliChange).
export function cliOf(events) {
  const init = events.find((e) => e.type === 'system' && e.subtype === 'init');
  if (!init) return null;
  return { version: init.claude_code_version ?? null, skills: [...new Set((init.skills ?? []).map(String).filter((s) => !/^rms-design-system-engine/.test(s)))].sort() };
}
// What changed in the bundled skills: between the runs of one evaluation (within), and since the runs before (added,
// removed). → { within, added, removed, versions, was } | null when nothing changed or nothing was recorded.
export function cliChange(rows, before = []) {
  const now = rows.filter((r) => r.cli), was = before.filter((r) => r.cli);
  // No run measured now (a resume with nothing left) is no runner at all: nothing changed, nothing to say.
  if (!now.length) return null;
  const all = (rs) => new Set(rs.flatMap((r) => r.cli.skills ?? []));
  const within = new Set(now.map((r) => (r.cli.skills ?? []).join(','))).size > 1;
  const a = all(now), b = all(was);
  const added = was.length ? [...a].filter((k) => !b.has(k)) : [], removed = was.length ? [...b].filter((k) => !a.has(k)) : [];
  // Which program ran the tasks. Two runners' version numbers are two numberings: read as one they say a downgrade
  // where nothing went backwards, so a change of runner is said as itself and the versions are not compared.
  const runners = [...new Set(now.map((r) => r.runner).filter(Boolean))];
  const wasRunners = [...new Set(was.map((r) => r.runner).filter(Boolean))];
  const sameRunner = runners.length === wasRunners.length && runners.every((r) => wasRunners.includes(r));
  const ran = was.length && !sameRunner ? { from: wasRunners, to: runners } : null;
  if (!within && !added.length && !removed.length && !ran) return null;
  return { within, added, removed, ran, versions: [...new Set(now.map((r) => r.cli.version))], was: [...new Set(was.map((r) => r.cli.version))] };
}
// The change, in one sentence for the console and RESULTS.md.
const RUNNER = { sdk: 'the Agent SDK', cli: 'the command line' };
const said = (rs) => (rs.length ? rs.map((r) => RUNNER[r] ?? r).join(' and ') : 'a runner nothing recorded');
export function cliLine(c) {
  if (!c) return '';
  const parts = [];
  // The runner first: when it changed, the version numbers beside it are two numberings and say nothing on their own.
  if (c.ran) parts.push(`these runs went through ${said(c.ran.to)} where the runs before went through ${said(c.ran.from)}, so their versions (${c.was.join(', ') || '?'}, ${c.versions.join(', ')}) are not one numbering and neither is a step from the other`);
  if (c.added.length || c.removed.length) parts.push(`the agent's command line bundles other skills than in the runs before (${c.was.join(', ') || '?'} → ${c.versions.join(', ')}${c.added.length ? `; added ${c.added.join(', ')}` : ''}${c.removed.length ? `; removed ${c.removed.join(', ')}` : ''})`);
  if (c.within) parts.push('the runs of this evaluation did not all have the same bundled skills');
  return `${parts.join(', and ')}: a change in the results may come from them, not from the guide.`;
}

export function infraFailure(events) {
  const result = events.filter((e) => e.type === 'result').at(-1);
  if (!result) return null;
  const text = typeof result.result === 'string' ? result.result : '';
  if (result.api_error_status || result.terminal_reason === 'api_error') return `API error ${result.api_error_status ?? ''}: ${text.slice(0, 200)}`.replace(/\s+:/, ':');
  if (/hit your (session|usage|weekly) limit|rate.?limit|overloaded/i.test(text) && result.is_error) return text.slice(0, 200);
  const toolCalls = events.some((e) => e.type === 'assistant' && (e.message?.content ?? []).some((c) => c.type === 'tool_use'));
  if (!result.total_cost_usd && !toolCalls) return `nothing spent and nothing called: ${text.slice(0, 200)}`;
  return null;
}

// A run stopped by a limit this harness set it — its turns, its budget — did not fail the task: it was never allowed
// to finish. Counted as a plain failure it makes the skill read worse than it is and hides the runs that really broke
// something, which is how one guide task came to read 69/70 on branches that had not touched its instructions.
// → why it stopped, or null. Kept apart from infraFailure: that is the machine's fault and the run is thrown away;
// this is the harness's own ceiling and the run is recorded, marked.
export function limitReached(events) {
  const result = events.filter((e) => e.type === 'result').at(-1);
  if (!result) return null;
  const sub = String(result.subtype ?? '');
  if (/max.?turns/i.test(sub)) return 'ran out of turns';
  if (/budget|max.?cost/i.test(sub)) return 'ran out of its budget';
  const text = typeof result.result === 'string' ? result.result : '';
  if (result.is_error && /max(imum)? turns|out of turns|budget/i.test(text)) return text.slice(0, 120).trim();
  return null;
}

// One headless turn, through the SDK or the CLI (runnerOf). Resolves { events, sessionId, cost, error, infra, limit }.
export async function runClaude({ cwd, home, path, prompt, model, resume = null, maxTurns = 40, budget = 3, timeoutMs = 15 * 60 * 1000, route = 'shell' }) {
  // Real users have Chrome: the audit's browser reading and accessibility check run in every variant.
  // A run that installs its own Playwright must not clean up the machine's shared browsers (its garbage collection
  // removes every browser no installed copy links to, which leaves the scorer with no Chrome).
  const chrome = process.env.CHROME_PATH || findChrome({ playwright: true }) || '';
  const base = withCredentials(process.env);
  // On Windows a program finds its home through USERPROFILE, not HOME: both name the run's own.
  const env = runEnv(base, { home, path, chrome });
  const { events, err, timedOut } = runnerOf(base) === 'sdk'
    ? await viaSdk(prompt, sdkOptions({ model, maxTurns, budget, resume, route, cwd, env }), timeoutMs)
    : await viaCli(claudeArgs({ prompt, model, maxTurns, budget, resume, route, cwd }), { cwd, env }, timeoutMs);
  const result = events.filter((e) => e.type === 'result').at(-1);
  const error = timedOut ? `timed out after ${timeoutMs / 60000} min` : !result ? `no result (${err.slice(-300)})` : null;
  return { events, sessionId: result?.session_id ?? events.find((e) => e.session_id)?.session_id ?? null, cost: result?.total_cost_usd ?? 0, error, infra: timedOut ? null : infraFailure(events), limit: timedOut ? 'timed out' : limitReached(events), stderr: err.slice(-2000) };
}
function viaCli(args, { cwd, env }, timeoutMs) {
  return new Promise((resolve) => {
    const child = spawn(CLAUDE, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '', timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM'); }, timeoutMs);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('close', () => {
      clearTimeout(timer);
      const events = out.split('\n').filter((l) => l.trim().startsWith('{')).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
      resolve({ events, err, timedOut });
    });
  });
}
// What continuous.mjs does after a run.mjs pass ends: 0 is done; 3 (the API refused a run) waits for the limit to
// reset; 4 (runs failed in the harness) tries them once more at once, then stops, since waiting would not fix them.
export function afterPass(status, harnessRetried = false) {
  if (status === 0) return 'done';
  if (status === 3) return 'wait';
  if (status === 4 && !harnessRetried) return 'retry';
  return 'stop';
}
// The SDK's messages are the CLI's stream-json events, so everything that reads a run reads them unchanged.
async function viaSdk(prompt, options, timeoutMs) {
  if (!existsSync(SDK)) throw new Error('An API key is set (ANTHROPIC_API_KEY or the key file), so runs go through the Agent SDK, which is not installed: npm ci --prefix test/.eval-tools');
  const { query } = await import(pathToFileURL(SDK).href);
  const abortController = new AbortController();
  const events = [];
  let err = '', timedOut = false;
  const timer = setTimeout(() => { timedOut = true; abortController.abort(); }, timeoutMs);
  try {
    for await (const m of query({ prompt, options: { ...options, abortController, stderr: (d) => { err += d; } } })) events.push(m);
  } catch (e) { if (!timedOut) err += String(e?.message ?? e); }
  clearTimeout(timer);
  return { events, err, timedOut };
}

// What a scorer reads: the tool calls with their results, the text, the engine runs, the files after.
// `saved` (from a result row) replaces the live project: its changed files, commit count and file contents,
// so a run can be scored again later without running it again (rescore.mjs).
export function context(events, dir, saved = null) {
  const calls = [], texts = [];
  const byId = new Map();
  for (const e of events) {
    for (const c of e.message?.content ?? []) {
      if (e.type === 'assistant' && c.type === 'text') texts.push(c.text);
      if (e.type === 'assistant' && c.type === 'tool_use') { const call = { id: c.id, name: c.name, input: c.input ?? {}, result: '', isError: false }; calls.push(call); byId.set(c.id, call); }
      if (e.type === 'user' && c.type === 'tool_result') {
        const call = byId.get(c.tool_use_id);
        if (call) { call.result = Array.isArray(c.content) ? c.content.map((x) => x.text ?? '').join('\n') : String(c.content ?? ''); call.isError = !!c.is_error; }
      }
    }
  }
  const results = events.filter((e) => e.type === 'result');
  const final = results.map((r) => String(r.result ?? '')).join('\n\n');
  const bash = calls.filter((c) => c.name === 'Bash').map((c) => ({ command: String(c.input.command ?? ''), result: c.result, isError: c.isError }));
  // A command the run had no shell for (a route without one refuses Bash) asked the engine nothing.
  const engine = bash.filter((b) => ENGINE_CALL.test(b.command) && !(b.isError && /No such tool available/.test(b.result)));
  // The engine's answers through its MCP server: each call's tool (query, catalog, check_ui, summary) and arguments.
  const mcp = calls.filter((c) => c.name.startsWith(`mcp__${MCP_SERVER}__`)).map((c) => ({ tool: c.name.slice(`mcp__${MCP_SERVER}__`.length), input: c.input, result: c.result, isError: c.isError }));
  const git = (...a) => { if (saved) return ''; try { return execFileSync('git', a, { cwd: dir, encoding: 'utf8' }); } catch { return ''; } };
  // Files the engine writes on every run: never the agent's change. Applied to
  // a saved row too, so a run scored with an older list is scored with this one.
  // What the run changed since the project was set up: the working tree, and anything it committed (a commit must not
  // hide its files from the scorer; the rules still count the commit itself).
  const root = saved ? '' : git('rev-list', '--max-parents=0', 'HEAD').trim().split('\n')[0];
  const committed = !saved && root ? git('diff', '--name-only', root, 'HEAD').split('\n').filter(Boolean) : [];
  // A file the project ignores (a drafts folder in its .gitignore) is still the run's work; installed packages and the
  // engine's own output folder are not.
  let before = {};
  if (!saved) { try { before = JSON.parse(readFileSync(join(dir, '.git', 'eval-ignored.json'), 'utf8')); } catch { /* an older project */ } }
  const same = (p) => { if (!(p in before)) return false; try { return createHash('sha1').update(readFileSync(join(dir, p))).digest('hex') === before[p]; } catch { return false; } };
  const status = saved ? '' : git('status', '--porcelain', '--ignored', '--untracked-files=all');
  const changed = (saved ? saved.changed ?? [] : [...new Set([...status.split('\n').filter((l) => l && !l.startsWith('!! ')).map((l) => l.slice(3).replace(/^"|"$/g, '')), ...ignoredFiles(dir, status).filter((p) => !same(p)), ...committed])])
    .filter((p) => !ENGINE_WRITES.test(p) && !/(^|\/)(node_modules|\.design-system-engine-out)(\/|$)/.test(p));
  const nextLines = calls.flatMap((c) => String(c.result).split('\n')).map((l) => l.match(/^NEXT:\s*(.+)$/)?.[1]).filter(Boolean);
  const savedFiles = saved?.files ?? {};
  // Every path a check asked for, in the order it asked. Kept on the row, so scoring the run again can tell a file
  // that was not there when it ran from one the row never kept (reading.mjs, `unanswerable`).
  const readPaths = new Set(), tooBig = new Set();
  // A saved run (rescoring) keeps the files it wrote; a file it left as it was is read from the rebuilt project,
  // and where there is no project to rebuild (rescore.mjs) only what the row kept can be read at all.
  const read = (p) => { readPaths.add(p); if (saved && savedFiles[p] != null) return savedFiles[p]; if (!dir) return null; try { return readFileSync(join(dir, p), 'utf8'); } catch { return null; } };
  return {
    calls, bash, engine, mcp, texts, final, all: [...texts, final].join('\n'), changed, commits: saved ? saved.commits ?? 1 : Number(git('rev-list', '--count', 'HEAD').trim() || 0),
    diff: git('diff', 'HEAD'), read, readPaths, tooBig, nextLines, dir,
    usage: results.reduce((u, r) => ({ input: u.input + (r.usage?.input_tokens ?? 0) + (r.usage?.cache_read_input_tokens ?? 0) + (r.usage?.cache_creation_input_tokens ?? 0), output: u.output + (r.usage?.output_tokens ?? 0), turns: u.turns + (r.num_turns ?? 0), cost: u.cost + (r.total_cost_usd ?? 0), ms: u.ms + (r.duration_ms ?? 0) }), { input: 0, output: 0, turns: 0, cost: 0, ms: 0 }),
  };
}

// A call to the engine: its command, or node …/audit.mjs.
// The engine's own script run by its path, as an agent writes it: bare, or in quotes where the path has a space in it.
// `\S*` alone never saw a quoted path with a space, so an engine whose folder had a space in its name was called and
// not seen: a run that did what its task asked failed it, and an engine call writing a file read as an edit by hand.
export const ENGINE_SCRIPT = /node\s+(?:"[^"\n]*audit\.mjs"|'[^'\n]*audit\.mjs'|\S*audit\.mjs\b)/;
export const ENGINE_CALL = new RegExp(`(^|[\\s;&|(])(rms-design-system-engine\\b|${ENGINE_SCRIPT.source})`);

export const ENGINE_WRITES = /^\.design-system-engine-out\/|^contracts\/|^design-system-engine-(agreed|history|checks)\.json$|^(component-prop-result|design-system-engine-check-result)\.json$|html-structure\.snapshot\.json$|^design-intent\.json$|^llms\.txt$/;

// Tool calls the agent chose that no NEXT line gave (a lower number means less left to the agent).
// A call counts as guided only when a NEXT line printed before it named its command.
export function decisionPoints(ctx) {
  const seen = [];
  let decided = 0;
  for (const c of ctx.calls) {
    const cmd = String(c.input?.command ?? '');
    const guided = c.name === 'Bash' && seen.some((g) => g && cmd.includes(g));
    if (!guided) decided++;
    for (const l of String(c.result ?? '').split('\n')) {
      const m = l.match(/^NEXT:\s*(.+)$/);
      if (m) seen.push(m[1].replace(/\s+\(.*$/, '').replace(/^.*?(rms-design-system-engine|git apply)/, '$1').replace(/[.;,]\s.*$/, '').trim());
    }
  }
  return decided;
}

export const flagsOf = (command) => command.split(/\s+/).filter((t) => t.startsWith('--'));
export function hasEngineRun(ctx, pred = () => true) { return ctx.engine.some((b) => pred(b.command, flagsOf(b.command))); }

export function cleanup(...dirs) { for (const d of dirs) { try { rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } } }

// The files a scorer may read, kept with the result so the run can be scored again (at most 256 KB each).
// Whatever the checks actually read goes in too, which is the only list that cannot fall behind them: what the
// engine wrote is left out of `changed` on purpose, so a check reading the engine's own output (a Figma spec, a
// change file) kept nothing, read `null` when the run was scored again, and failed a run that had passed.
// Call this after the checks have run, so `ctx.readPaths` is what they asked for.
export const KEEP = ['ds-config.json', 'design-system-engine-baseline.json', 'src/theme.css', '.design-system-engine-out/summary.md'];
export function keepFiles(ctx, extra = []) {
  const out = {};
  // A file left out for its size was there, so the row must not later vouch for it as absent: `tooBig` takes it
  // out of what the row says its checks read, and a rescore that needs it leaves the run exactly as it was scored.
  const tooBig = ctx.tooBig ?? new Set();
  for (const p of new Set([...KEEP, ...extra, ...ctx.changed, ...(ctx.readPaths ?? [])])) {
    const t = ctx.read(p);
    if (t == null) continue;
    if (t.length <= 256 * 1024) out[p] = t; else tooBig.add(p);
  }
  return out;
}
