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
//   productDirsBeside(ROOT)     → { <folder name>: <absolute path> } the products beside the system, listed or not
//   projectOf(dir)              → the nearest folder up from dir with a package.json or a ds-config.json
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { productsBeside, MAX_SIBLINGS } from './setup-facts.mjs';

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

export function productDirsBeside(ROOT) {
  try { return Object.fromEntries(productsBeside(resolve(ROOT)).products.map((p) => [p.dir.replace(/^\.\.\//, ''), resolve(ROOT, p.dir)])); } catch { return {}; }
}
