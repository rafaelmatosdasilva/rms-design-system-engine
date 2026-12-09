// system-beside.mjs - a product in a repository of its own, checked out beside the system it installs.
//
// A team may give each piece of work a repository of its own (a prototype per feature), which installs the system as
// a package and sits beside the system's own project on the person's computer. The engine runs in the system's
// project, where everything it knows of the system is, and a product beside it is read as one of its products. Two
// things stopped that from working where the work happens:
//
//   - The agent works in the product's folder, and the hooks ran only in the system's: a hook given the product's
//     folder found no ds-config.json there and passed every edit unchecked.
//   - A product cloned after setup was no product until somebody listed it in ds-config.json.
//
// So a folder with no ds-config.json of its own is the system's product when a folder beside it is a system whose
// package it depends on (by the package's name, or by its repository), and the hooks are run against that system.
// What counts as a product beside the system is setup's own rule (setup-facts.mjs productsBeside), read the other way.
//
//   systemRootFor(dir)          → the system's folder for an agent working in dir (dir itself when it holds the
//                                 system, or when nothing beside it is one)
//   besideKinds(ROOT)           → { products, prototypes }: each folder beside the system, as one kind or the other
//   productDirsBeside(ROOT)     → { <folder name>: <absolute path> } the products beside the system, listed or not
//   prototypeDirsBeside(ROOT)   → the same for the prototypes beside it
//   dirsBeside(ROOT)            → both
//   projectOf(dir)              → the nearest folder up from dir with a package.json or a ds-config.json
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { productsBeside, MAX_SIBLINGS } from './setup-facts.mjs';
import { PIN_FILE } from './fixed-point.mjs';

const json = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };

// The nearest folder up from dir that holds a package.json or a ds-config.json: an agent may work in src/.
export function projectOf(dir) {
  let at = resolve(dir);
  for (;;) {
    if (existsSync(join(at, 'ds-config.json')) || existsSync(join(at, 'package.json'))) return at;
    const up = dirname(at);
    if (up === at) return resolve(dir);
    at = up;
  }
}

// Read each time, never kept: a product is cloned beside the system while the engine runs, and one folder is quick.
export function systemRootFor(dir) {
  const here = projectOf(dir);
  if (existsSync(join(here, 'ds-config.json'))) return here;
  let found = resolve(dir);
  const parent = dirname(here);
  let entries = [];
  try { entries = readdirSync(parent); } catch { /* no parent to read */ }
  if (existsSync(join(here, 'package.json')) && entries.length <= MAX_SIBLINGS) {
    for (const d of entries.sort()) {
      const sys = join(parent, d);
      if (sys === here || !existsSync(join(sys, 'ds-config.json'))) continue;
      try { if (!statSync(sys).isDirectory()) continue; } catch { continue; }
      // The system's own rule for a product beside it, so the two directions never disagree.
      if (productsBeside(sys).products.some((p) => resolve(sys, p.dir) === here)) { found = sys; break; }
    }
  }
  return found;
}

// What each folder beside the system is: a product, or a prototype (work that shows what to build, never what ships).
// Never guessed from a folder's name. In this order:
//   listed in ds-config.json (products, pluginDirs)          a product, as the team said
//   holds the engine's pin (design-system-pin.json)          a prototype: the work pinned the release it is built on
//   matches prototype.beside in ds-config.json ("proto-*")   a prototype, as the team said
//   anything else beside it that installs the system         a product
// → { products: { <folder>: <path> }, prototypes: { <folder>: <path> } }
const glob = (g) => new RegExp('^' + String(g).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
export function besideKinds(ROOT) {
  const root = resolve(ROOT), out = { products: {}, prototypes: {} };
  let found = [];
  try { found = productsBeside(root).products; } catch { return out; }
  const cfg = json(join(root, 'ds-config.json')) ?? {};
  const listed = new Set([...Object.values(cfg.pluginDirs ?? {}), ...Object.values(cfg.products && typeof cfg.products === 'object' ? cfg.products : {}).map((p) => p?.dir)]
    .filter((d) => typeof d === 'string' && d).map((d) => resolve(root, d)));
  const patterns = [cfg.prototype?.beside ?? []].flat().filter((x) => typeof x === 'string' && x).map(glob);
  for (const p of found) {
    const dir = resolve(root, p.dir), name = p.dir.replace(/^\.\.\//, '');
    const prototype = !listed.has(dir) && (existsSync(join(dir, PIN_FILE)) || patterns.some((re) => re.test(name)));
    out[prototype ? 'prototypes' : 'products'][name] = dir;
  }
  return out;
}
export const productDirsBeside = (ROOT) => besideKinds(ROOT).products;
export const prototypeDirsBeside = (ROOT) => besideKinds(ROOT).prototypes;
// Every folder beside the system, of either kind: each gets the hooks, and each is checked against the system.
export const dirsBeside = (ROOT) => { const k = besideKinds(ROOT); return { ...k.products, ...k.prototypes }; };
