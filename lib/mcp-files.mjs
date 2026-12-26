// mcp-files.mjs - the files agent tools keep their MCP servers in, and how each kind is read. One list and one reading,
// for every part that looks for a server: whether agents reach the system (agent-reach.mjs), the Figma files a project
// names (figma-files.mjs) and Figma Console MCP (figma-console.mjs).

// Where each agent tool keeps its MCP servers, in the project: the one list.
export const MCP_FILES = ['.mcp.json', '.cursor/mcp.json', '.vscode/mcp.json', '.gemini/settings.json', '.codex/config.toml'];

// These files may hold comments and trailing commas (VS Code's and Gemini CLI's do), which JSON.parse refuses.
export function looseJson(text) {
  const plain = String(text).replace(/^\uFEFF/, '')
    .replace(/"(?:[^"\\]|\\.)*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m) => (m[0] === '"' ? m : ' '))
    .replace(/"(?:[^"\\]|\\.)*"|,(?=\s*[}\]])/g, (m) => (m[0] === '"' ? m : ''));
  try { return JSON.parse(plain); } catch { return null; }
}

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
