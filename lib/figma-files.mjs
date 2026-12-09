// figma-files.mjs - every Figma file a project names for its system, and whether they are one file.
//
// The checks read the Figma file ds-config.json names (figmaFileKey). An agent may build from another one: the file
// its rules name (AGENTS.md, CLAUDE.md, Cursor's rules), the file a contract or an intent-layer page says a component
// lives in, or a link written in the layer as the system's. Nothing compared them, so an agent could build from one
// file for weeks while every check read the other, and the first sign was a difference nobody could explain.
//
// What counts as naming the system's file, so a link to a product's screens is never taken for it:
//   ds-config.json   figmaFileKey (the file the checks read), figmaSourceKey (its upstream, the same system on purpose)
//   agent rules      every Figma link in the instruction files agents read, and in their MCP settings
//   contracts        source.figma.file of each contract, here and in the intent layer's store
//   intent layer     a link to a whole file (no node named), and the file a page's own source names
// A link to a node from a page is a frame shown as an example, often a product's, and is left out.
//
//   figmaFilesNamed(ROOT, cfg, { layer })  → [{ key, main, where, line?, role }]
//   otherFigmaFiles(named)                 → { reads, others: [{ key, main, where: [..] }] }  the files the checks do not read
//   figmaFilesLines(result)                → the lines a run prints, [] when every file is the same
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { RULE_FILES } from './agent-rules.mjs';
import { figmaFileKeyOf } from './figma-link.mjs';

const LINK = /https?:\/\/(?:www\.)?figma\.com\/(?:design|file|proto)\/([A-Za-z0-9]{10,})(?:\/branch\/([A-Za-z0-9]{10,}))?[^\s)"'<>\]`]*/g;
// Agents' MCP settings, where a Figma server may be pointed at one file.
const MCP_FILES = ['.mcp.json', '.cursor/mcp.json', '.vscode/mcp.json', '.codex/config.toml'];

const read = (p) => { try { return readFileSync(p, 'utf8'); } catch { return null; } };

// Each Figma link in a text, with its line: { key (the branch when it is one), main (the file a branch is of), node }.
export function linksIn(text) {
  const out = [];
  String(text ?? '').split('\n').forEach((l, i) => {
    for (const m of l.matchAll(LINK)) {
      let node = null;
      try { node = new URL(m[0].replace(/[.,;:]+$/, '')).searchParams.get('node-id'); } catch { /* not a URL after all */ }
      out.push({ key: m[2] ?? m[1], main: m[2] ? m[1] : null, node, line: i + 1 });
    }
  });
  return out;
}

// The instruction files agents read here, Cursor's rules folder among them.
function ruleFiles(ROOT) {
  const files = [...RULE_FILES, ...MCP_FILES];
  try { for (const f of readdirSync(join(ROOT, '.cursor', 'rules'))) if (/\.mdc?$/.test(f)) files.push(`.cursor/rules/${f}`); } catch { /* no Cursor rules */ }
  return files.filter((f) => existsSync(join(ROOT, f)));
}

function contractFiles(ROOT, cfg) {
  const dir = resolve(ROOT, cfg?.paths?.contracts ?? 'contracts');
  try { if (!statSync(dir).isDirectory()) return []; } catch { return []; }
  return readdirSync(dir).filter((f) => f.endsWith('.contract.json')).map((f) => join(dir, f));
}

export function figmaFilesNamed(ROOT, cfg = {}, { layer = null } = {}) {
  const named = [];
  const add = (key, where, role, more = {}) => { if (key) named.push({ key, main: more.main ?? null, where, role, ...(more.line ? { line: more.line } : {}) }); };
  const reads = figmaFileKeyOf(cfg.figmaFileKey || cfg.figma?.fileKey || '');
  add(reads, 'ds-config.json → figmaFileKey', 'reads');
  add(figmaFileKeyOf(cfg.figmaSourceKey || ''), 'ds-config.json → figmaSourceKey', 'upstream');
  for (const f of ruleFiles(ROOT)) for (const l of linksIn(read(join(ROOT, f)))) add(l.key, f, 'agent', l);
  for (const p of contractFiles(ROOT, cfg)) {
    let c = null; try { c = JSON.parse(read(p)); } catch { /* not a contract */ }
    const file = c?.source?.figma?.file;
    if (file) add(figmaFileKeyOf(file), `${(cfg?.paths?.contracts ?? 'contracts').replace(/\/$/, '')}/${p.split(/[\\/]/).pop()}`, 'contract');
  }
  for (const c of layer?.contracts ?? []) {
    const file = c?.source?.figma?.file;
    if (file) add(figmaFileKeyOf(file), `the intent layer's contract ${c.name ?? c.component ?? c.id ?? ''}`.trim(), 'contract');
  }
  for (const e of layer?.entities ?? []) {
    const page = e.file ?? e.title ?? e.name ?? 'a page';
    const own = e.source?.figma?.file ?? e.figma?.file;
    if (own && typeof own === 'string') add(figmaFileKeyOf(own), `the intent layer's ${page}`, 'layer');
    for (const s of e.sections ?? []) for (const l of linksIn(s.text)) if (!l.node) add(l.key, `the intent layer's ${page}${s.title ? ` (${s.title})` : ''}`, 'layer', { main: l.main });
  }
  return named;
}

// The files named that are not the one the checks read. A branch of the read file, the read file's own branch, and
// the upstream source the config names are the same system. With no file read, every file past the first is other.
export function otherFigmaFiles(named = []) {
  const reads = named.find((n) => n.role === 'reads')?.key ?? null;
  const same = new Set([reads, ...named.filter((n) => n.role === 'upstream').map((n) => n.key)].filter(Boolean));
  const isSame = (n) => same.has(n.key) || (n.main && same.has(n.main));
  const first = reads ?? named[0]?.key ?? null;
  const byKey = new Map();
  for (const n of named) {
    if (n.role === 'reads' || n.role === 'upstream' || isSame(n) || n.key === first) continue;
    const at = n.line ? `${n.where}:${n.line}` : n.where;
    const k = byKey.get(n.key) ?? { key: n.key, main: n.main, where: [] };
    if (!k.where.includes(at)) k.where.push(at);
    byKey.set(n.key, k);
  }
  const firstWhere = reads ? null : named.filter((n) => n.key === first).map((n) => (n.line ? `${n.where}:${n.line}` : n.where));
  return { reads, first, firstWhere, others: [...byKey.values()] };
}

export function figmaFilesLines({ reads, first, firstWhere, others } = {}) {
  if (!others?.length) return [];
  const one = others.length === 1;
  const lines = [reads
    ? `⚠️  ${one ? 'Another Figma file is' : `${others.length} other Figma files are`} named for this system: the checks read ${reads} (ds-config.json → figmaFileKey), and an agent told to use ${one ? 'it' : 'one of them'} builds from a file the checks never read.`
    : `⚠️  ${others.length + 1} Figma files are named for this system, and ds-config.json names none: ${first} (${firstWhere.join(', ')}) and ${one ? 'another' : 'others'}.`];
  for (const o of others) lines.push(`   ${o.key}${o.main ? ` (a branch of ${o.main})` : ''}: ${o.where.join(', ')}`);
  lines.push(`   Settle which file is the system's, then point every place above at it${reads ? '' : ' and add it to ds-config.json (figmaFileKey)'}. A file kept apart on purpose (a product's, an archive) is best linked to its frames, which this leaves out.`);
  return lines;
}
