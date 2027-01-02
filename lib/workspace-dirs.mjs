// workspace-dirs.mjs - the folders a workspace names, one * a level deep, as npm, yarn and pnpm write them.
//
//   workspaceDirs(ROOT, pkg, io) → [folder]   pkg: ROOT's own package.json, read · io: where files are read from
import { readFileSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import { slashed } from './shown-path.mjs';

const clean = (p) => posix.normalize(slashed(String(p))).replace(/^\.\//, '');
export const foldersIn = (d) => { try { return readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory() || e.isSymbolicLink()).map((e) => e.name); } catch { return []; } };
const DISK = { read: (p) => readFileSync(p, 'utf8'), folders: foldersIn };

export function workspaceDirs(ROOT, pkg, { read, folders } = DISK) {
  let globs = Array.isArray(pkg?.workspaces) ? pkg.workspaces : pkg?.workspaces?.packages ?? [];
  try {
    const block = /^packages:\s*\n((?:[ \t]*(?:-[^\n]*|#[^\n]*)?\n?)+)/m.exec(read(join(ROOT, 'pnpm-workspace.yaml')))?.[1] ?? '';
    globs = [...globs, ...[...block.matchAll(/^\s*-\s*['"]?([^'"\n#]+?)['"]?\s*(?:#.*)?$/gm)].map((m) => m[1])];
  } catch { /* not a pnpm workspace */ }
  const out = new Set();
  for (const g of globs) {
    if (typeof g !== 'string' || g.startsWith('!')) continue;
    const at = clean(g).replace(/\/$/, ''), star = at.indexOf('*');
    if (star === -1) { out.add(join(ROOT, at)); continue; }
    const base = join(ROOT, at.slice(0, star));
    for (const n of folders(base)) if (n !== 'node_modules' && !n.startsWith('.')) out.add(join(base, n));
  }
  // An Angular workspace names its libraries in angular.json, and its package.json may name no workspace.
  let angular = {};
  try { angular = JSON.parse(read(join(ROOT, 'angular.json')))?.projects ?? {}; } catch { /* not an Angular workspace */ }
  for (const p of Object.values(angular)) if (p?.projectType === 'library' && typeof p.root === 'string' && p.root) out.add(join(ROOT, clean(p.root)));
  return [...out];
}
