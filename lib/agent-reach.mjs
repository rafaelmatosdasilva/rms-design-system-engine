// agent-reach.mjs - whether anything in a project leads its agents to the design system, read one way everywhere: the
// health report (system-health.mjs) and the list of agent layers (harness.mjs) both ask here, so they never disagree.
//
// Two things lead an agent there, and each is read for what it does, never for being there:
//   the engine's MCP server   set up in a file an agent tool reads, and its own file where that entry names it. One run
//                             from a package, in a container or on another address is said as not checked: whether it
//                             starts cannot be told from the project's files, and it is never said to be missing.
//   an instruction file       one that names the system: the engine, its contracts, the design system in words, or one
//                             of its components in code. A file that says only "use tabs" leads nobody there.
// The folder is given, so the same reading serves any project. Pure reads: no server is started.
//
//   agentReach(dir, { cfg, components, packageName })  → { servers: [{ file, name, state, path?, why? }], rules, silent }
//   reaches(reach)                                     → whether anything leads there (a server not checked counts)
//   serverSays(server)                                 → that server in words
import { readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, isAbsolute } from 'node:path';
import { instructionFiles, START } from './agent-rules.mjs';
import { codexMcpServers } from './figma-console.mjs';
import { mandateOf, usesComponent } from './steering-check.mjs';

// Where each agent tool keeps its MCP servers, in the project: the one list.
export const MCP_FILES = ['.mcp.json', '.cursor/mcp.json', '.vscode/mcp.json', '.gemini/settings.json', '.codex/config.toml'];

const read = (p) => { try { return readFileSync(p, 'utf8'); } catch { return ''; } };
const isFile = (p) => { try { return statSync(p).isFile(); } catch { return false; } };
const baseOf = (p) => String(p).split(/[\\/]/).pop();
const ENGINE = /design-system-engine/i;
const isEngineFile = (p) => baseOf(p) === 'mcp.mjs' || ENGINE.test(p);
// A program that runs the file it is given, so that file can be looked for. Any other (npx, docker, a shell) finds what
// it runs its own way.
const RUNNER = /^(node|nodejs|bun|deno|tsx)(\.exe)?$/i;
const PACKAGE_RUNNER = /^(npx|bunx|pnpx|npm|pnpm|yarn|uvx)(\.cmd|\.exe)?$/i;
const pathLike = (a) => /(^|=)([./~\\]|[A-Za-z]:[\\/])/.test(a);

// These files may hold comments and trailing commas (VS Code's and Gemini CLI's do), which JSON.parse refuses.
function looseJson(text) {
  const plain = String(text).replace(/^\uFEFF/, '')
    .replace(/"(?:[^"\\]|\\.)*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m) => (m[0] === '"' ? m : ' '))
    .replace(/"(?:[^"\\]|\\.)*"|,(?=\s*[}\]])/g, (m) => (m[0] === '"' ? m : ''));
  try { return JSON.parse(plain); } catch { return null; }
}

// A path as an entry writes it → where it is, or null when it holds a variable only the tool can fill.
function placeOf(path, dir, cwd) {
  const fill = (p) => String(p).replace(/\$\{(workspaceFolder|CLAUDE_PROJECT_DIR)(:-[^}]*)?\}/g, () => dir).replace(/\$\{userHome\}/g, () => homedir());
  const full = fill(path), from = cwd ? fill(cwd) : dir;
  if (/\$\{|\$\w|%\w+%/.test(full)) return null;
  if (isAbsolute(full) || /^[A-Za-z]:[\\/]/.test(full)) return full;
  return /\$\{|\$\w|%\w+%/.test(from) ? null : resolve(dir, from, full);
}

// One entry of a tool's list → what is known of it, or null when it is some other server.
function engineServer(name, s, dir) {
  if (!s || typeof s !== 'object') return null;
  const named = ENGINE.test(name);
  const url = [s.url, s.httpUrl, s.serverUrl].find((u) => typeof u === 'string');
  if (typeof s.command !== 'string') return url && (named || ENGINE.test(url)) ? { state: 'not checked', why: 'it runs on another address' } : null;
  const args = Array.isArray(s.args) ? s.args.map(String) : [];
  const command = baseOf(s.command);
  const words = args.filter((a) => !a.startsWith('-'));
  const inPackage = PACKAGE_RUNNER.test(command) || (/^bun(\.exe)?$/i.test(command) && words[0] === 'x');
  if (inPackage) return named || args.some((a) => ENGINE.test(a) && !pathLike(a)) ? { state: 'not checked', why: `it runs from a package (${command})` } : null;
  const runs = RUNNER.test(command);
  const file = runs ? words.find((a) => baseOf(a) === 'mcp.mjs') ?? words.find((a) => a !== 'run') : pathLike(s.command) && /\.[cm]?js$/i.test(command) ? s.command : null;
  if (file) {
    if (!named && !isEngineFile(file)) return null;
    const at = placeOf(file, dir, typeof s.cwd === 'string' ? s.cwd : null);
    if (!at) return { state: 'not checked', path: file, why: `its path holds a variable (${file})` };
    return { state: isFile(at) ? 'there' : 'missing', path: file };
  }
  return named || [s.command, ...args].some((a) => /(^|[\\/\s])mcp\.mjs(\s|$)/.test(a) || (ENGINE.test(a) && !a.startsWith('-'))) ? { state: 'not checked', why: `it is started by another program (${command})` } : null;
}

function serversIn(dir, file) {
  const text = read(join(dir, file));
  if (!text) return [];
  let list;
  if (file.endsWith('.toml')) list = codexMcpServers(text);
  else {
    const c = looseJson(text);
    if (!c) return ENGINE.test(text) || /mcp\.mjs/.test(text) ? [{ file, name: null, state: 'not checked', why: 'the file could not be read as JSON' }] : [];
    list = { ...c.servers, ...c.mcpServers };
  }
  return Object.entries(list).flatMap(([name, s]) => { const e = engineServer(name, s, dir); return e ? [{ file, name, ...e }] : []; });
}

// Whether an instruction file leads to the system. The components count only as code writes them (<Tabs>): in a sentence
// "use tabs" is about indentation.
export function namesSystem(text, { components = [], contractsDir = 'contracts', packageName = null } = {}) {
  const t = String(text ?? '');
  if (t.includes(START) || ENGINE.test(t) || /\bllms\.txt\b/.test(t)) return true;
  const quoted = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (new RegExp(`(^|[^\\w-])${quoted(contractsDir.replace(/^\.\//, '').replace(/\/+$/, ''))}/(catalog\\.json|[\\w.*<>{}-]*\\.contract\\.json)`).test(t)) return true;
  if (packageName && new RegExp(`\\bfrom\\s+[\`'"]*${quoted(packageName)}(?![\\w-])`).test(t)) return true;
  return mandateOf(t).about || usesComponent(t, components);
}

export function agentReach(dir, { cfg = {}, components = null, packageName = null } = {}) {
  const contractsDir = cfg.contracts?.out ?? 'contracts';
  const own = components ?? Object.keys(looseJson(read(resolve(dir, contractsDir, 'catalog.json')))?.components ?? {});
  const ctx = { components: own, contractsDir, packageName: packageName ?? looseJson(read(join(dir, 'package.json')))?.name ?? null };
  const files = instructionFiles(dir);
  const rules = files.filter((f) => namesSystem(read(join(dir, f)), ctx));
  return { servers: MCP_FILES.flatMap((f) => serversIn(dir, f)), rules, silent: files.filter((f) => !rules.includes(f)) };
}

export const serverSetUp = (reach) => (reach?.servers ?? []).filter((s) => s.state !== 'missing');
export const reaches = (reach) => serverSetUp(reach).length > 0 || (reach?.rules?.length ?? 0) > 0;
export const serverSays = (s) => (s.state === 'there' ? s.file : s.state === 'missing' ? `${s.file} names ${s.path}, and no file is there` : `${s.file}, not checked: ${s.why}`);
