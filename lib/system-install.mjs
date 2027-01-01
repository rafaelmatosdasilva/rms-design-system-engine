// system-install.mjs - what a package.json asks for when it names no version: a folder, a package of the same
// repository, or whatever is newest. Read as a version, `file:../ds` sorted as the oldest there is.
//
//   installOf(spec, { dir, system })  → null when the spec names a version or a range, else { kind, spec, live? }
//       kind  path       a folder or an archive outside the product's repository (file:, link:, portal:, ../ds)
//             workspace  a package of the same repository (workspace:, or a path that stays inside it)
//             moving     whatever is newest on the day it installs (latest, next, any tag, *)
//             shared     the version its workspace's catalog sets (catalog:)
//       dir   the folder the package.json is in. system: the system's folder; live: it is that very folder
//   installShort(i) → a few words, for a cell · installSays(i) → a sentence's end, "it is installed …" · readyToShip(i)
import { existsSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';

const PATH = /^(?:file|link|portal):|^\.{1,2}(?:[\\/]|$)|^~[\\/]|^[\\/]|^[A-Za-z]:[\\/]/i;
// A dist-tag is any word that is not a version: latest, next, beta, canary-2. An alias, an address and a repository are not one.
const TAG = /^(?!v?\d)(?!x(?:\.|$))[a-z][\w.-]*$/i;

const repoOf = (dir) => { for (let d = resolve(dir); ; d = dirname(d)) { if (existsSync(join(d, '.git'))) return d; if (dirname(d) === d) return null; } };
const inside = (p, d) => p === d || p.startsWith(d.endsWith(sep) ? d : d + sep);

export function installOf(spec, { dir = null, system = null } = {}) {
  const s = String(spec ?? '').trim().replace(/^npm:@?[^@]+@?/, '');
  const sys = system ? resolve(system) : null, out = (kind, live) => ({ kind, spec: String(spec ?? '').trim(), ...(live ? { live: true } : {}) });
  if (PATH.test(s)) {
    const to = s.replace(/^(?:file|link|portal):(?:\/\/(?=[\\/]))?/i, '').replace(/\\/g, '/');
    if (!dir || /^~|^[A-Za-z]:/.test(to)) return out('path');
    const at = resolve(dir, to), home = repoOf(dir) ?? resolve(dir);
    return inside(at, home) ? out('workspace', at === sys) : out('path');
  }
  if (/^workspace:/i.test(s)) { const home = dir && repoOf(dir); return out('workspace', !!(home && sys && repoOf(sys) === home)); }
  if (/^catalog:/i.test(s)) return out('shared');
  if (/^[*x]?$/i.test(s) || TAG.test(s)) return out('moving');
  return null;
}

export const readyToShip = (i) => i?.kind !== 'path';
const code = (i) => `\`${i.spec}\``;
const any = (i) => /^(?:npm:@?[^@]+@?)?[*x]?$/i.test(i.spec);
export const installShort = (i) => ({ path: 'A copy on one computer', workspace: 'Same repository', moving: any(i) ? 'Whatever is newest' : `Whatever is ${i.spec}`, shared: 'Set by its workspace' })[i.kind];
export const installSays = (i) => ({
  path: `from a copy on one computer (${code(i)}), so it installs nowhere else and is not ready to ship`,
  workspace: `as a package of the same repository (${code(i)}), so it has no version of its own to fall behind`,
  moving: `as ${any(i) ? 'any version' : code(i)}, whatever is newest on the day it installs, so which version it gets is not known`,
  shared: `at the version its workspace sets (${code(i)}), which was not found`,
})[i.kind];
