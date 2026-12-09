// figma-console.mjs - Figma read through a console bridge: Figma Console MCP (the figma-console-mcp package, MIT),
// when an MCP config (the project's, or the person's own) sets it up.
//
// That server runs code in Figma's plugin context through its Desktop Bridge plugin (figma_execute) and answers with
// what the code returned. The capture takes a runner, run(code) → the text the script gave back, so this is one more
// runner and nothing else: the engine starts the server an MCP config names, as its own short-lived
// process over stdio, waits for the Desktop Bridge plugin to find it (the plugin probes ports 9223-9232 every few
// seconds, so a second server beside the one the agent's session runs is picked up on its own), runs each capture
// script unchanged and stops the server. No API token, no figma-cli and no copying chunk by chunk. Only reads: every
// script it runs is one of the engine's own read-only capture scripts.
//
// figma_execute is the only tool it calls. From the server's version 2 on, most tools are off until a toolset is
// switched on, and figma_execute is one of the few always on, so nothing has to be switched on for the engine. What
// does matter is the version: before 1.42.1 a script was stopped after 30 s, and a real file's components take
// longer, so an older server is refused at the start with what to do, never left to stop half-way through a read.
//
// Used only where an MCP config names the server, never installed or fetched by the engine: the project's (.mcp.json,
// .cursor/mcp.json, .vscode/mcp.json, .codex/config.toml) or the person's own, where Claude Code, Cursor and Codex keep
// a server set up for every project (~/.claude.json, user or local scope; ~/.cursor/mcp.json; ~/.codex/config.toml).
// DESIGN_SYSTEM_ENGINE_FIGMA_CONSOLE=none switches it off, as DESIGN_SYSTEM_ENGINE_FIGMA_CLI does figma-cli.
import { readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { spawn as spawnChild } from 'node:child_process';
import { slashed } from './shown-path.mjs';

export const CONSOLE_PACKAGE = 'figma-console-mcp';
export const MCP_FILES = ['.mcp.json', '.cursor/mcp.json', '.vscode/mcp.json', '.codex/config.toml'];
// The person's own configs, as each tool keeps them in the home folder (CODEX_HOME moves Codex's, as Codex reads it).
export const USER_MCP_FILES = ['~/.claude.json', '~/.cursor/mcp.json', '~/.codex/config.toml'];
// Every place the server can be set up, for the line that says it was found in none.
export const CONSOLE_PLACES = `this project's ${MCP_FILES.slice(0, -1).join(', ')} or ${MCP_FILES.at(-1)}, or your own ~/.claude.json (user or local scope), ~/.cursor/mcp.json or ~/.codex/config.toml`;
export const CONSOLE_MIN_VERSION = '1.42.1';
// The newest version a real run has proven the engine with (Figma Desktop, a real file read in full). The weekly
// watch asks npm for the newest (lib/pinned-standards.mjs) and keeps an issue open while this is behind it: moving
// it is a run on the new version, then this line. 2.5.1: a 203-page file, its variables in 10 checked chunks and 216
// components with 740 variants in 73, through its Desktop Bridge, in 6 minutes (2 December 2026; 2.4.1 read the same
// file in 26 minutes on 30 November).
export const CONSOLE_PROVEN = '2.5.1';
export const figmaConsoleOff = (env = process.env) => env.DESIGN_SYSTEM_ENGINE_FIGMA_CONSOLE === 'none';

// Codex's config.toml → its MCP servers, { name: { command, args, env } }: the [mcp_servers.<name>] tables (and their
// .env tables), with strings, arrays of strings and inline tables of strings, which is all an entry holds. Not a
// whole TOML reader: anything else is passed over.
export function codexMcpServers(text) {
  const servers = {};
  const str = (v) => { v = v.trim(); if (v.startsWith("'")) return v.slice(1, v.indexOf("'", 1)); if (v.startsWith('"')) { try { return JSON.parse(v.match(/^"(?:[^"\\]|\\.)*"/)[0]); } catch { return null; } } return null; };
  const items = (v) => [...v.matchAll(/"(?:[^"\\]|\\.)*"|'[^']*'/g)].map((m) => str(m[0]));
  const key = (k) => str(k) ?? k.trim();
  let at = null;
  const lines = String(text ?? '').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].trim();
    if (!line || line.startsWith('#')) continue;
    const head = /^\[\s*mcp_servers\s*\.\s*("(?:[^"\\]|\\.)*"|'[^']*'|[\w-]+)\s*(\.\s*env\s*)?\]\s*(#.*)?$/.exec(line);
    if (head) { const s = (servers[key(head[1])] ??= { env: {} }); at = head[2] ? s.env : s; continue; }
    if (line.startsWith('[')) { at = null; continue; }
    if (!at) continue;
    const kv = /^("(?:[^"\\]|\\.)*"|'[^']*'|[\w-]+)\s*=\s*(.*)$/.exec(line);
    if (!kv) continue;
    const k = key(kv[1]);
    let v = kv[2];
    if (v.startsWith('[')) { while (!/\]\s*(#.*)?$/.test(v) && i + 1 < lines.length) v += ' ' + lines[++i].trim(); at[k] = items(v); }
    else if (v.startsWith('{')) at[k] = Object.fromEntries([...v.matchAll(/("(?:[^"\\]|\\.)*"|[\w-]+)\s*=\s*("(?:[^"\\]|\\.)*"|'[^']*')/g)].map((m) => [key(m[1]), str(m[2])]));
    else if (str(v) != null) at[k] = str(v);
  }
  return servers;
}

// The server in one config's list of servers → its entry, or null. A stdio entry only (a command to start): an entry
// by URL is a server some other process runs, which this read does not reach.
function consoleIn(servers, file) {
  for (const [name, s] of Object.entries(servers && typeof servers === 'object' ? servers : {})) {
    if (!s || typeof s.command !== 'string') continue;
    const args = Array.isArray(s.args) ? s.args.map(String) : [];
    if (![s.command, ...args].some((a) => a.includes(CONSOLE_PACKAGE))) continue;
    return { file, name, command: s.command, args, env: s.env && typeof s.env === 'object' ? s.env : {} };
  }
  return null;
}

// The server's entry in an MCP config: { file, name, command, args, env } or null. In the order Claude Code itself
// prefers them: its local scope (this project's entry in ~/.claude.json), then the project's own files, then the
// person's (~/.claude.json, ~/.cursor/mcp.json, ~/.codex/config.toml), so Claude Code, Cursor and Codex find the same
// server wherever it was set up. file says where, with the home folder written ~ (never a person's own path).
export function findFigmaConsole(ROOT, { read = (p) => readFileSync(p, 'utf8'), home = homedir(), env = process.env } = {}) {
  const json = (p) => { try { return JSON.parse(read(p)); } catch { return null; } };
  const listOf = (c) => c?.mcpServers ?? c?.servers;
  const claude = json(join(home, '.claude.json'));
  // Claude Code keys a project by its full path, as the folder it was opened in: the path as given, or its real one.
  const norm = (p) => slashed(p).replace(/\/+$/, '');
  const here = new Set([resolve(ROOT), (() => { try { return realpathSync(ROOT); } catch { return resolve(ROOT); } })()].map(norm));
  const local = Object.entries(claude?.projects ?? {}).find(([p]) => here.has(norm(p)))?.[1];
  const codexHome = env.CODEX_HOME || join(home, '.codex');
  const codex = (p) => { try { return codexMcpServers(read(p)); } catch { return null; } };
  const places = [
    () => consoleIn(local?.mcpServers, '~/.claude.json (local scope, this project)'),
    ...MCP_FILES.map((f) => () => consoleIn(f.endsWith('.toml') ? codex(join(ROOT, f)) : listOf(json(join(ROOT, f))), f)),
    () => consoleIn(claude?.mcpServers, '~/.claude.json'),
    () => consoleIn(listOf(json(join(home, '.cursor', 'mcp.json'))), '~/.cursor/mcp.json'),
    () => consoleIn(codex(join(codexHome, 'config.toml')), env.CODEX_HOME ? '$CODEX_HOME/config.toml' : '~/.codex/config.toml'),
  ];
  for (const at of places) { const s = at(); if (s) return s; }
  return null;
}

// Whether version a ('2.3.1', 'v1.40.9-beta') is older than b. A version that does not parse is never older: a build
// from source or a stand-in says nothing about the limit, so it is not refused for it.
export function olderThan(a, b) {
  const p = (v) => /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(v ?? ''))?.slice(1).map(Number);
  const x = p(a), y = p(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i];
  return false;
}

// A small MCP client over stdio (newline-delimited JSON-RPC, as the protocol's stdio transport is). → { call(tool,
// args) → the tool's text, close(), server: the name and version it gave }. The server's own log goes to its stderr and is kept for the error.
export async function stdioMcp({ command, args = [], env = {}, cwd }, { spawn = spawnChild, initTimeoutMs = 60000 } = {}) {
  const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
  let buf = '', err = '', next = 1, gone = null;
  const waiting = new Map();
  const fail = (why) => { gone = why; for (const w of waiting.values()) w.reject(new Error(why)); waiting.clear(); };
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d) => {
    buf += d;
    for (let i; (i = buf.indexOf('\n')) >= 0;) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line) continue;
      let m; try { m = JSON.parse(line); } catch { continue; }
      const w = m.id != null && waiting.get(m.id);
      if (!w) continue;
      waiting.delete(m.id);
      if (m.error) w.reject(new Error(m.error.message ?? JSON.stringify(m.error))); else w.resolve(m.result);
    }
  });
  child.stderr?.setEncoding?.('utf8');
  child.stderr?.on('data', (d) => { err = (err + d).slice(-4000); });
  const lastErr = () => err.trim().split('\n').map((l) => l.trim()).filter(Boolean).slice(-1)[0];
  child.on('error', (e) => fail(`${command} did not start: ${e.message}`));
  child.on('exit', (code) => fail(`${command} stopped (exit ${code})${lastErr() ? `: ${lastErr()}` : ''}`));
  const send = (msg) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n');
  const request = (method, params, timeoutMs) => new Promise((resolve, reject) => {
    if (gone) { reject(new Error(gone)); return; }
    const id = next++;
    const timer = setTimeout(() => { waiting.delete(id); reject(new Error(`${method} got no answer in ${Math.round(timeoutMs / 1000)} s`)); }, timeoutMs);
    waiting.set(id, { resolve: (v) => { clearTimeout(timer); resolve(v); }, reject: (e) => { clearTimeout(timer); reject(e); } });
    send({ id, method, params });
  });
  const close = () => { try { child.stdin.end(); } catch { /* closed */ } try { child.kill(); } catch { /* gone */ } };
  let init;
  try {
    init = await request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'rms-design-system-engine', version: '1' } }, initTimeoutMs);
  } catch (e) { close(); throw e; }
  send({ method: 'notifications/initialized' });
  return {
    server: { name: init?.serverInfo?.name ?? null, version: init?.serverInfo?.version ?? null },
    async call(name, args, timeoutMs = 330000) {
      const r = await request('tools/call', { name, arguments: args }, timeoutMs);
      const text = (r?.content ?? []).filter((c) => c?.type === 'text').map((c) => c.text).join('\n');
      return { text, isError: !!r?.isError };
    },
    close,
  };
}

// What figma_execute's answer holds → the text the script gave back, as figma-cli prints it, or an Error.
export function executeAnswer({ text, isError }) {
  let a = null;
  try { a = JSON.parse(text); } catch { /* not JSON */ }
  if (isError || !a || a.success === false || a.error) {
    const why = a?.error ?? (String(text ?? '').trim() || 'no answer');
    return new Error(`figma_execute failed: ${why}${a?.hint ? ` (${a.hint})` : ''}`);
  }
  return typeof a.result === 'string' ? a.result : JSON.stringify(a.result ?? null);
}

// The runner: starts the server, waits for the Desktop Bridge plugin to answer, and runs each script with
// figma_execute in the design system's file (figmaFileKey, when ds-config names it, so another file open in Figma is
// never read). → { run(code) → text, close(), file }. waitMs: how long the plugin has to find the server. timeout: each
// script's, the most the server allows (300 s): Figma cannot stop a script once it runs, and one read of a real file's
// components took over 120 s, so a shorter limit only ends a read that would have finished.
export async function figmaConsoleRunner(ROOT, cfg = {}, { server = findFigmaConsole(ROOT), connect = (s) => stdioMcp({ ...s, cwd: ROOT }), waitMs = 30000, pause = (ms) => new Promise((r) => setTimeout(r, ms)), timeout = 300000 } = {}) {
  if (!server) throw new Error(`Figma Console MCP is not set up in any MCP config: ${CONSOLE_PLACES}`);
  const mcp = await connect(server);
  const version = mcp.server?.version ?? null;
  if (olderThan(version, CONSOLE_MIN_VERSION)) {
    mcp.close();
    throw new Error(`Figma Console MCP ${version} stops every script after 30 s, which a read of a real file's components outlasts: update it to ${CONSOLE_MIN_VERSION} or later (\`npx -y ${CONSOLE_PACKAGE}@latest\` in ${server.file ?? 'its MCP config'}) and import its Desktop Bridge plugin again`);
  }
  const fileKey = cfg.figmaFileKey ? (await import('./figma-link.mjs')).figmaFileKeyOf(cfg.figmaFileKey) || undefined : undefined;   // a link or a key, as ds-config holds it
  // key: the file a call runs in (another than the design system's, for a screen or the brands' file), else fileKey.
  const exec = async (code, ms, key = fileKey) => executeAnswer(await mcp.call('figma_execute', { code, timeout: ms, ...(key ? { fileKey: key } : {}) }, ms + 30000));
  // The plugin finds a new server on its next probe (every 3 s with none connected, 10 s with one): asked again until then.
  try {
    for (const start = Date.now(); ;) {
      const r = await exec('return 1', 10000);
      if (!(r instanceof Error) && r.trim() === '1') break;
      if (Date.now() - start >= waitMs) {
        const why = r instanceof Error ? r.message : `it answered ${r}`;
        throw new Error(`the Desktop Bridge plugin did not answer in ${Math.round(waitMs / 1000)} s (is it open in Figma Desktop${fileKey ? ' on the design system\'s file' : ''}?): ${why}`);
      }
      await pause(2000);
    }
  } catch (e) { mcp.close(); throw e; }
  return {
    server,
    version,
    // run(code, { fileKey }): fileKey names another open file for this call (null: the file active in Figma).
    async run(code, { fileKey: key } = {}) { const r = await exec(code, timeout, key === undefined ? fileKey : key || undefined); if (r instanceof Error) throw r; return r; },
    close: () => mcp.close(),
  };
}

// Whether the bridge answers: configured, switched on, and the plugin reachable. → { ok, why }.
export async function figmaConsoleAnswers(ROOT, cfg = {}, { env = process.env, server = findFigmaConsole(ROOT), runner = (s) => figmaConsoleRunner(ROOT, cfg, { server: s, waitMs: 15000 }) } = {}) {
  if (figmaConsoleOff(env) || !server) return { ok: false };
  try { const r = await runner(server); r.close(); return { ok: true, version: r.version ?? null, why: `Figma Console MCP${r.version ? ` ${r.version}` : ''} is configured in ${server.file} and its Desktop Bridge plugin answers` }; }
  catch (e) { return { ok: false, why: String(e.message).split('\n')[0] }; }
}
