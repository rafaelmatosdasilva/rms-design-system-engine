// products-beside.mjs - the products checked out beside a design system, as setup reads them (setup-facts.mjs re-exports
// it). A module of its own with nothing but Node's own imports: code-roots.mjs reads it on every run through
// system-beside.mjs, and loading the setup's modules there tied the code capture into an import cycle it never finished.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';

const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const readText = (p) => { try { return readFileSync(p, 'utf8'); } catch { return ''; } };

// The file a prototype pins the system's release in (fixed-point.mjs).
export const PIN_FILE = 'design-system-pin.json';

// The products checked out beside the system: a folder next to this one whose package.json depends on the system's
// package (by its name, or by its repository). Each is keyed by its folder's name without the prefix every product
// folder shares, or by the product a captured screen names when the folder's name ends with it, and its UI source
// (ui.src.html) is read as product code. A product the system lists (products.json) that is not checked out beside it
// is said, so the person can clone it. A parent folder holding more than maxSiblings entries is not a folder of projects
// (a temporary or home folder): it is not read, which would take minutes, and the count is returned as crowded.
export const MAX_SIBLINGS = 2000;
export function productsBeside(root, { screenKeys = [], maxSiblings = MAX_SIBLINGS } = {}) {
  const pkg = readJson(join(root, 'package.json')) ?? {};
  const name = pkg.name ?? null;
  const repoUrl = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url ?? '';
  const gitConfig = readText(join(root, '.git', 'config'));
  const remote = /url\s*=\s*(\S+)/.exec(gitConfig)?.[1] ?? '';
  const repo = (/github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(remote) ?? /github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(repoUrl) ?? /^github:([\w.-]+\/[\w.-]+)/.exec(repoUrl))?.[1] ?? null;
  const here = resolve(root);
  const parent = dirname(here);
  const found = [];
  let entries = [];
  try { entries = readdirSync(parent); } catch { /* no parent to read */ }
  if (entries.length > maxSiblings) return { products: [], missing: [], crowded: entries.length };
  for (const d of entries.sort()) {
    const dir = join(parent, d);
    if (dir === here) continue;
    try { if (!statSync(dir).isDirectory()) continue; } catch { continue; }
    const p = readJson(join(dir, 'package.json'));
    if (!p) continue;
    const deps = { ...p.dependencies, ...p.devDependencies, ...p.peerDependencies };
    const uses = Object.entries(deps).some(([k, v]) => (name && k === name) || (repo && String(v).toLowerCase().includes(repo.toLowerCase())));
    if (uses) found.push(d);
  }
  // The prefix every product folder shares (rms-figma-…), when there are two or more, is not part of a product's name.
  let prefix = '';
  if (found.length > 1) {
    prefix = found.reduce((a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i); });
    prefix = prefix.slice(0, prefix.lastIndexOf('-') + 1);
  }
  const products = found.map((d) => {
    const key = screenKeys.find((k) => d === k || d.endsWith(`-${k}`)) ?? (d.slice(prefix.length) || d);
    const ui = ['ui.src.html', 'src/ui.src.html'].map((f) => `../${d}/${f}`).find((f) => existsSync(join(root, f))) ?? null;
    return { key, dir: `../${d}`, ui };
  });
  // Listed by the system and not beside it: said, never guessed.
  const listed = (readJson(join(root, 'products.json'))?.products ?? []).map((x) => String(x.repo ?? '')).filter(Boolean);
  // One the engine fetched itself (product-repos.mjs, in its own output folder) is not missing.
  const missing = listed.filter((r) => !found.includes(r.split('/').pop()) && !existsSync(join(root, '.design-system-engine-out', 'products', r.split('/').pop(), '.git')));
  return { products, missing };
}
