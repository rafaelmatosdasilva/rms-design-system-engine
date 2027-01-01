// hooks-install.mjs - puts guard.mjs in a project's Claude Code hooks, or takes it out.
//
// Written to <project>/.claude/settings.local.json: per machine (it holds this engine's absolute path) and
// per project (only parity projects get it, never the person's global settings). Other settings and other
// hooks in the file are kept. Idempotent. The file is added to .gitignore when the project has one and
// does not ignore it yet, so a machine path is never committed by accident.
import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync, chmodSync, unlinkSync, realpathSync } from 'node:fs';
import { join, dirname, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { slashed } from './shown-path.mjs';
import { DESIGN_TOOLS } from './design-read.mjs';

import { dirsBeside } from './system-beside.mjs';
const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));   // the engine's folder: its modules are in lib/
const MARK = 'guard.mjs';
// mcp__.*use_figma: a write to Figma goes through the engine's own script (figma-edits.mjs), once the person said yes.
const MATCHER = 'Edit|Write|MultiEdit|NotebookEdit|Bash|mcp__.*use_figma';
// After the tool ran: a UI edit is checked, and a Figma write the engine made gets its way back written from what the
// run reported (figma-undo.mjs), which only the run itself could see.
const EDIT_MATCHER = 'Edit|Write|MultiEdit|mcp__.*use_figma';

export function guardCommand(engineDir = ENGINE) {
  return `node "${slashed(join(engineDir, 'guard.mjs'))}"`;
}

function readSettings(file) {
  if (!existsSync(file)) return {};
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { throw new Error(`${file} is not valid JSON; fix it, then run --install-hooks again`); }
}

// ── The project's git hooks: a commit warns, a push refuses (git-check.mjs); after a change, the local control center is
// built again (git-rebuild.mjs) ──
// Written into the repository's own hooks folder (.git/hooks): per machine like the settings above, never committed.
// A hooks folder in the working tree (core.hooksPath to a committed folder) and a hook of the project's own are the
// project's files: never written or changed, the line to add to it is said instead.
const GIT_MARK = '# rms-design-system-engine';
// Each hook: the engine's command it runs, and what for. post-rewrite is told by git whether it was an amend or a rebase.
const GIT_HOOKS = {
  'pre-commit': { flag: '--git-check', stage: 'commit' },
  'pre-push': { flag: '--git-check', stage: 'push' },
  'post-commit': { flag: '--git-rebuild', stage: 'commit' },
  'post-merge': { flag: '--git-rebuild', stage: 'merge' },
  'post-rewrite': { flag: '--git-rebuild', stage: 'rewrite', args: ' "$1"' },
};
const sq = (p) => `'${String(p).replace(/'/g, `'\\''`)}'`;
export function gitHookLine(stage, engineDir = ENGINE) {
  return `node ${sq(join(engineDir, 'audit.mjs'))} --git-check ${stage}`;
}
const hookLine = (h, engineDir) => `node ${sq(join(engineDir, 'audit.mjs'))} ${h.flag} ${h.stage}${h.args ?? ''}`;
const WHAT = { commit: 'warns about', push: 'refuses' };
// sub: the project's folder from the top of the repository, where git starts its hooks ('' when it is the top). Never
// an absolute path: worktrees of one repository share its hooks.
function gitHookScript(h, sub, engineDir) {
  // A commit is never stopped, whatever happens; a push is refused only by the check's own answer; after a change,
  // nothing git does waits on the build. An engine or a node that is gone stops nothing.
  const rebuild = h.flag === '--git-rebuild';
  return ['#!/bin/sh', rebuild
    ? `${GIT_MARK} ${h.flag} ${h.stage}: builds your local control center again with the change; git goes on at once.`
    : `${GIT_MARK} ${h.flag} ${h.stage}: ${WHAT[h.stage]} the design system's findings in what the change uses.`,
    '# Written by rms-design-system-engine --install-hooks; --remove-hooks takes it out.',
    `[ -f ${sq(join(engineDir, 'audit.mjs'))} ] && command -v node >/dev/null 2>&1 || exit 0`,
    ...(sub ? [`cd ${sq(sub)} || exit 0`] : []),
    h.stage === 'push' ? `exec ${hookLine(h, engineDir)}` : `${hookLine(h, engineDir)}\nexit 0`, ''].join('\n');
}
function gitHooksDir(ROOT) {
  const git = (args) => { try { return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };
  const dir = git(['rev-parse', '--git-path', 'hooks']), common = git(['rev-parse', '--git-common-dir']), top = git(['rev-parse', '--show-toplevel']);
  if (!dir || !common || !top) return null;
  const abs = resolve(ROOT, dir), base = resolve(ROOT, common), rel = slashed(relative(base, abs));
  // git answers with the real path (/private/var on macOS for /var): the project's own is compared the same way.
  let real = ROOT; try { real = realpathSync(ROOT); } catch { /* kept as given */ }
  return { dir: abs, ours: !rel.startsWith('..') && !isAbsolute(rel), sub: relative(top, real).split('\\').join('/') };
}
// → { dir, sub, hooks: { 'pre-commit': 'ours' | 'added' | 'theirs' | 'none', 'pre-push': … }, writable } or null outside a git
// repository. 'added': the project's own hook, with the check's line in it.
export function gitHooksStatus(ROOT) {
  const d = gitHooksDir(ROOT);
  if (!d) return null;
  const hooks = {};
  for (const [name, h] of Object.entries(GIT_HOOKS)) {
    const f = join(d.dir, name);
    let text = null; try { text = readFileSync(f, 'utf8'); } catch { /* none */ }
    hooks[name] = text === null ? 'none' : text.includes(`${GIT_MARK} ${h.flag}`) ? 'ours' : text.includes(`${h.flag} ${h.stage}`) ? 'added' : 'theirs';
  }
  return { dir: d.dir, sub: d.sub, hooks, writable: d.ours };
}
// Does one person work alone in this repository? No remote to share it through and at most one author in its history: a
// designer's own project, where hooks that warn a team before a commit or a push only add weight. Such a project is set
// up with the guard alone (Claude Code's hooks); the git hooks come in by themselves on the first run after it gains a
// remote or a second author (upgradeHooks), and --install-hooks adds them at any time. null outside a git repository.
export function worksAlone(ROOT) {
  const git = (args) => { try { return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };
  const remotes = git(['remote']);
  if (remotes === null) return null;
  if (remotes) return false;
  const authors = new Set((git(['log', '-n', '500', '--format=%ae']) ?? '').split('\n').filter(Boolean));
  return authors.size <= 1;
}

// → { dir, written: [names], kept: [{ name, line }] } (kept: the project's own hook, or a hooks folder it commits), or null.
export function installGitHooks(ROOT, { engineDir = ENGINE, remove = false } = {}) {
  const st = gitHooksStatus(ROOT);
  if (!st) return null;
  const written = [], kept = [];
  for (const [name, h] of Object.entries(GIT_HOOKS)) {
    const f = join(st.dir, name);
    if (remove) { if (st.hooks[name] === 'ours') { try { unlinkSync(f); written.push(name); } catch { /* gone already */ } } continue; }
    if (st.hooks[name] === 'added') continue;
    if (st.hooks[name] === 'theirs' || !st.writable) { kept.push({ name, line: `${st.sub ? `(cd ${sq(st.sub)} && ` : ''}${hookLine(h, engineDir)}${st.sub ? ')' : ''}${h.stage === 'push' ? ' || exit 1' : ''}` }); continue; }
    const script = gitHookScript(h, st.sub, engineDir);
    let now = null; try { now = readFileSync(f, 'utf8'); } catch { /* none */ }
    if (now !== script) { mkdirSync(st.dir, { recursive: true }); writeFileSync(f, script); written.push(name); }
    try { chmodSync(f, 0o755); } catch { /* a file system without modes */ }
  }
  return { dir: st.dir, written, kept };
}

// ── The guard in Cursor and Codex (agent-hooks.mjs) ──
// Each tool's own hooks file, in the project: Cursor's .cursor/hooks.json, Codex's .codex/hooks.json (the layout of
// Claude Code's own hooks). The command says which tool runs it (guard.mjs --tool …). Hooks a person wrote there are
// kept, and the file is ignored by git like Claude Code's: it holds this machine's path to the engine.
const AGENT_HOOKS = {
  cursor: { file: '.cursor/hooks.json', events: [['beforeSubmitPrompt'], ['beforeShellExecution'], ['beforeMCPExecution'], ['afterMCPExecution'], ['preToolUse', 'Write|Delete'], ['postToolUse', 'Write'], ['afterAgentResponse'], ['stop']] },
  // The shell's after-edit check is an entry of its own, after the one first installed, never folded into its matcher:
  // Codex trusts each hook by its place and a fingerprint of it, and quietly skips one that changed until it is
  // trusted again (seen in Codex CLI 0.171.0). So a new check is added beside the trusted ones, which stay as they were.
  codex: { file: '.codex/hooks.json', events: [['UserPromptSubmit'], ['PreToolUse', 'Bash|apply_patch|mcp__.*use_figma'], ['PostToolUse', 'apply_patch|mcp__.*use_figma'], ['PostToolUse', 'Bash'], ['PostToolUse', DESIGN_TOOLS], ['Stop']] },
};
// The tools a project uses besides Claude Code, by their own folders.
export const agentTools = (ROOT) => Object.keys(AGENT_HOOKS).filter((t) => existsSync(join(ROOT, `.${t}`)));

export function installAgentHooks(ROOT, tool, { engineDir = ENGINE, remove = false } = {}) {
  const spec = AGENT_HOOKS[tool];
  if (!spec) throw new Error(`no hooks for ${tool}: the guard runs in ${Object.keys(AGENT_HOOKS).join(' and ')} besides Claude Code`);
  const file = join(ROOT, spec.file);
  const doc = readSettings(file);
  const before = JSON.stringify(doc);
  const command = `${guardCommand(engineDir)} --tool ${tool}`;
  const ours = (h) => String(h?.command ?? '').includes(MARK) || (h?.hooks ?? []).some((x) => String(x?.command ?? '').includes(MARK));
  if (tool === 'cursor') doc.version = doc.version ?? 1;
  doc.hooks = { ...(doc.hooks ?? {}) };
  const entry = (matcher) => tool === 'cursor' ? { command, ...(matcher ? { matcher } : {}) } : { ...(matcher ? { matcher } : {}), hooks: [{ type: 'command', command }] };
  for (const event of [...new Set(spec.events.map(([e]) => e))]) {
    const want = spec.events.filter(([e]) => e === event).map(([, m]) => entry(m));
    const list = Array.isArray(doc.hooks[event]) ? doc.hooks[event] : [];
    // Ours stay where they are, the person's around them: an entry that moves is one Codex no longer trusts.
    const next = [];
    let i = 0;
    for (const h of list) { if (!ours(h)) next.push(h); else if (!remove && i < want.length) next.push(want[i++]); }
    if (!remove) next.push(...want.slice(i));
    if (next.length) doc.hooks[event] = next; else delete doc.hooks[event];
  }
  if (!Object.keys(doc.hooks).length) delete doc.hooks;
  const empty = !doc.hooks && Object.keys(doc).every((k) => k === 'version');
  const changed = JSON.stringify(doc) !== before;
  if (changed) {
    if (remove && empty) { try { unlinkSync(file); } catch { /* gone already */ } }
    else { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(doc, null, 2) + '\n'); }
  }
  const gi = join(ROOT, '.gitignore');
  // Already ignored when a line of .gitignore is the file's path as it is: compared line by line, never built into a pattern.
  if (!remove && existsSync(gi) && !readFileSync(gi, 'utf8').split(/\r?\n/).some((l) => l.trim() === spec.file)) {
    const text = readFileSync(gi, 'utf8');
    appendFileSync(gi, `${text.endsWith('\n') || !text ? '' : '\n'}${spec.file}\n`);
  }
  return { tool, file, changed };
}

// Returns { file, changed, gitignored, git, agents, alone }. git: true writes the git hooks too (--install-hooks); 'auto'
// (a first setup) writes them only where people share the repository, and says alone: true where one person works alone.
export function installHooks(ROOT, { engineDir = ENGINE, remove = false, tools = null, git: withGit = true, beside = true } = {}) {
  const file = join(ROOT, '.claude', 'settings.local.json');
  const settings = readSettings(file);
  const before = JSON.stringify(settings);
  settings.hooks = { ...(settings.hooks ?? {}) };
  // PreToolUse holds the never-rules; UserPromptSubmit routes a request made with the command;
  // PostToolUse checks each UI edit when it is made; Stop checks the reply says what the route asked.
  for (const [event, entry] of [['PreToolUse', { matcher: MATCHER }], ['UserPromptSubmit', {}], ['PostToolUse', { matcher: EDIT_MATCHER }], ['Stop', {}]]) {
    const list = Array.isArray(settings.hooks[event]) ? settings.hooks[event] : [];
    const others = list.filter((h) => !(h?.hooks ?? []).some((x) => String(x?.command ?? '').includes(MARK)));
    const next = remove ? others : [...others, { ...entry, hooks: [{ type: 'command', command: guardCommand(engineDir) }] }];
    if (next.length) settings.hooks[event] = next; else delete settings.hooks[event];
  }
  if (!Object.keys(settings.hooks).length) delete settings.hooks;
  const changed = JSON.stringify(settings) !== before;
  if (changed) { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(settings, null, 2) + '\n'); }
  let gitignored = false;
  const gi = join(ROOT, '.gitignore');
  if (!remove && existsSync(gi)) {
    let ignored = false;
    try { execFileSync('git', ['check-ignore', '-q', '.claude/settings.local.json'], { cwd: ROOT, stdio: 'ignore' }); ignored = true; } catch { /* not ignored, or not a repo */ }
    if (!ignored && !/^\.claude\/settings\.local\.json\s*$/m.test(readFileSync(gi, 'utf8'))) {
      const text = readFileSync(gi, 'utf8');
      appendFileSync(gi, `${text.endsWith('\n') || !text ? '' : '\n'}.claude/settings.local.json\n`);
      gitignored = true;
    }
  }
  let git = null;
  const alone = !remove && withGit === 'auto' && worksAlone(ROOT) === true;
  if (!alone) { try { git = installGitHooks(ROOT, { engineDir, remove }); } catch { /* the Claude Code hooks stand on their own */ } }
  // The same guard in the other tools the project uses (their folders), or in those asked for (--tool).
  const agents = [];
  for (const t of tools ?? agentTools(ROOT)) { try { agents.push(installAgentHooks(ROOT, t, { engineDir, remove })); } catch { /* a tool's hooks stand on their own */ } }
  // Each product checked out beside the system (system-beside.mjs) gets the same agent hooks: an agent works in the
  // product's own folder, and only hooks there run. The product's git hooks stay its own team's.
  const products = [];
  if (beside && existsSync(join(ROOT, 'ds-config.json'))) {
    for (const [name, dir] of Object.entries(dirsBeside(ROOT))) {
      try { const r = installHooks(dir, { engineDir, remove, tools: [...new Set([...(tools ?? agentTools(ROOT)), ...agentTools(dir)])], git: false, beside: false }); products.push({ name, dir, file: r.file, changed: r.changed }); } catch { /* one product's hooks stand on their own */ }
    }
  }
  return { file, changed: changed || !!git?.written.length || agents.some((a) => a.changed) || products.some((x) => x.changed), gitignored, git, agents, alone, products };
}

// Is the guard installed, and does its command point at an engine that exists? For --doctor.
export function hooksStatus(ROOT) {
  const file = join(ROOT, '.claude', 'settings.local.json');
  let s = {};
  try { s = JSON.parse(readFileSync(file, 'utf8')); } catch { return { installed: false, file }; }
  const find = (event) => (s.hooks?.[event] ?? []).flatMap((h) => h?.hooks ?? []).map((x) => String(x?.command ?? '')).find((c) => c.includes(MARK));
  const cmd = find('PreToolUse');
  if (!cmd || !find('UserPromptSubmit') || !find('PostToolUse') || !find('Stop')) return { installed: false, file, ...(cmd ? { partial: true } : {}) };
  // Installed with an earlier matcher: the events are all there, but one of them no longer reaches every tool it has
  // to (use_figma after the run, for the way back). Counts as partial, so the next run installs the current ones.
  const matcher = (event) => (s.hooks?.[event] ?? []).find((h) => (h?.hooks ?? []).some((x) => String(x?.command ?? '').includes(MARK)))?.matcher ?? '';
  if (matcher('PreToolUse') !== MATCHER || matcher('PostToolUse') !== EDIT_MATCHER) return { installed: true, file, partial: true, command: cmd, exists: !!cmd.match(/"([^"]+guard\.mjs)"/)?.[1] && existsSync(cmd.match(/"([^"]+guard\.mjs)"/)[1]) };
  const path = cmd.match(/"([^"]+guard\.mjs)"/)?.[1];
  return { installed: true, file, command: cmd, exists: !!path && existsSync(path) };
}

// A tool's hooks file that holds the guard, and fewer of its entries for an event than there are now. None at all is a
// project that did not ask for that tool's hooks: left alone.
export function agentHooksOlder(ROOT, tool) {
  const spec = AGENT_HOOKS[tool];
  let hooks; try { hooks = JSON.parse(readFileSync(join(ROOT, spec.file), 'utf8')).hooks ?? {}; } catch { return false; }
  const ours = (event) => (Array.isArray(hooks[event]) ? hooks[event] : []).filter((h) => JSON.stringify(h).includes(MARK)).length;
  const want = {}; for (const [event] of spec.events) want[event] = (want[event] ?? 0) + 1;
  return Object.keys(hooks).some((e) => ours(e)) && Object.entries(want).some(([e, n]) => ours(e) < n);
}

// A project that installed the hooks before the router, the edit check or the final check existed gets them on its next run, so
// an update reaches every project that opted in. Never installs hooks where there were none, never on
// CI, never with "hooks": false. Hooks whose engine is gone (an install that moved) point at this
// one again. Returns true when it upgraded.
export function upgradeHooks(ROOT, cfg = {}, { engineDir = ENGINE, env = process.env } = {}) {
  if (cfg.hooks === false || env.CI) return false;
  const h = hooksStatus(ROOT);
  // Installed before the git hooks existed, or set up while one person worked alone and now shared: they come in where
  // the repository's own hooks folder has room for them. Never while one person still works alone in it.
  let g = null; try { g = h.installed ? gitHooksStatus(ROOT) : null; } catch { /* not a repository */ }
  const gitMissing = !!g?.writable && Object.values(g.hooks).some((x) => x === 'none') && worksAlone(ROOT) !== true;
  // Partial (installed before the router or the edit check), or pointing at an engine that moved.
  // A product cloned beside the system since the hooks went in has none of its own yet.
  let productMissing = false; try { productMissing = h.installed && Object.values(dirsBeside(ROOT)).some((d) => !hooksStatus(d).installed); } catch { /* none */ }
  // Cursor's or Codex's hooks, put in before an event the guard now listens to: the missing entries come in beside them.
  const older = h.installed ? Object.keys(AGENT_HOOKS).filter((t) => agentHooksOlder(ROOT, t)) : [];
  if (!h.partial && !(h.installed && h.exists === false) && !gitMissing && !productMissing) {
    for (const t of older) { try { installAgentHooks(ROOT, t, { engineDir }); } catch { /* a tool's hooks stand on their own */ } }
    return older.length > 0;
  }
  try { installHooks(ROOT, { engineDir }); return true; } catch { return false; }
}
