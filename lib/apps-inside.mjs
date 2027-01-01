// apps-inside.mjs - an app inside the system's own repository that nobody listed, known by what it installs.
//
// A product beside the system is known by its package.json, which depends on the system (products-beside.mjs). One in a
// folder of the same repository is known the same way, with one thing more to tell apart: a system's own packages
// install each other too (a Vue package on a core package). So a folder is an app only when all of this holds:
//   it installs the system          the project's own package, or a package of the repository that holds components
//                                   (never only its tools or its tokens: those are what a package of it installs too)
//   it runs by itself               a page of its own (index.html), or a script that starts it
//   nothing can import it           its package.json names no entry, its index exports nothing, ng-packagr builds
//                                   no package of it, and no other package of the repository installs it
//   it is not about the system      a docs site or a Storybook shows the system, and stays the system's
// In doubt it stays the system's: a component too many in a list is seen, and one that is gone is not.
//
//   appsInside(ROOT) → { <folder name>: <absolute path> }, a second folder of one name under its path (web/shop)
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, extname, join, relative, resolve } from 'node:path';
import { slashed } from './shown-path.mjs';
import { isStoryFile, isTestFile, isTestFolder } from './test-files.mjs';

const DEEPEST = 3;   // apps/<group>/<app>
const SKIP = /^(node_modules|dist|build|coverage|out|src|public)$|^\./;
const list = (dir) => { try { return readdirSync(dir, { withFileTypes: true }); } catch { return []; } };
const json = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const inside = (e) => e.isDirectory() && !SKIP.test(e.name) && !isTestFolder(e.name);

function packagesIn(root) {
  const out = [];
  const walk = (dir, depth) => {
    for (const e of list(dir)) {
      if (!inside(e)) continue;
      const at = join(dir, e.name), pkg = json(join(at, 'package.json'));
      if (pkg && typeof pkg === 'object') out.push({ dir: at, pkg });
      if (depth < DEEPEST) walk(at, depth + 1);
    }
  };
  walk(root, 1);
  return out;
}

const installs = (pkg) => Object.keys({ ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies });

const ENTRY = ['exports', 'module', 'types', 'typings', 'style', 'svelte', 'files', 'bin', 'publishConfig', 'ngPackage'];
// An app's index starts it, a package's exports what it holds.
const handsOn = (dir) => [dir, join(dir, 'src')].some((d) => list(d).some((e) => {
  if (!/^(index|public[-_]api)\.[mc]?[jt]sx?$/.test(e.name)) return false;
  try { return /^\s*export\b|^\s*module\.exports\b/m.test(readFileSync(join(d, e.name), 'utf8')); } catch { return false; }
}));
function imported({ dir, pkg }) {
  // "index.js" is what npm init writes in any package.json: an entry only where the file is there.
  const main = pkg.main && !(/^(\.\/)?index\.js$/.test(pkg.main) && !existsSync(join(dir, 'index.js')));
  return !!main || ENTRY.some((k) => pkg[k] != null) || existsSync(join(dir, 'ng-package.json')) || handsOn(dir);
}

const DOCS_RUN = /\b(storybook|vitepress|vuepress|docusaurus|histoire|ladle|styleguidist|compodoc)\b/i;
const DOCS_KIT = /^(nextra|@astrojs\/starlight|fumadocs-ui)$/;
const DOCS_NAME = /^(docs?|documentation|storybook|style-?guide)$/i;
// What builds a package again as its code changes, and starts nothing.
const BUILDS = /\b(tsc|vue-tsc|tsup|rollup|babel|unbuild|microbundle|ng-packagr|esbuild|sass)\b|\bvite build\b/;
const starts = (pkg) => Object.entries(pkg.scripts ?? {}).filter(([k, v]) => /^(start|dev|serve|preview)$/.test(k) && typeof v === 'string').map(([, v]) => v);
const aboutTheSystem = ({ dir, pkg }) => {
  const run = starts(pkg);
  return installs(pkg).some((d) => DOCS_KIT.test(d)) || [basename(dir), String(pkg.name ?? '').split('/').pop()].some((n) => DOCS_NAME.test(n)) || (run.length > 0 && run.every((s) => DOCS_RUN.test(s)));
};
const runs = ({ dir, pkg }) => ['index.html', 'src/index.html', 'public/index.html'].some((f) => existsSync(join(dir, f))) || starts(pkg).some((s) => !DOCS_RUN.test(s) && !BUILDS.test(s));

// Whether a package holds components, in any framework. Its own packages inside it answer for themselves.
const WRITTEN = /@Component\s*\(|@customElement\s*\(|\bcustomElements\.define\s*\(|\bextends\s+(?:LitElement|HTMLElement)\b/;
function holdsComponents(dir) {
  return list(dir).some((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return (e.name === 'src' || inside(e)) && !existsSync(join(p, 'package.json')) && holdsComponents(p);
    if (!/^\.(vue|svelte|[mc]?[jt]sx?)$/.test(extname(e.name)) || isTestFile(p) || isStoryFile(p)) return false;
    if (/^\.(vue|svelte|tsx|jsx)$/.test(extname(e.name))) return true;
    try { return WRITTEN.test(readFileSync(p, 'utf8')); } catch { return false; }
  });
}

export function appsInside(ROOT) {
  const root = resolve(ROOT), all = packagesIn(root), system = json(join(root, 'package.json'))?.name, out = {};
  if (!all.length) return out;
  const installed = new Set(all.flatMap((p) => installs(p.pkg)));
  const byName = new Map(all.filter((p) => p.pkg.name).map((p) => [p.pkg.name, p])), held = new Map();
  const ofTheSystem = (name) => {
    if (system && name === system) return true;
    if (!held.has(name)) held.set(name, byName.has(name) && holdsComponents(byName.get(name).dir));
    return held.get(name);
  };
  for (const p of all) {
    if ((p.pkg.name && installed.has(p.pkg.name)) || !runs(p) || aboutTheSystem(p) || imported(p) || !installs(p.pkg).some(ofTheSystem)) continue;
    const name = basename(p.dir);
    out[out[name] ? slashed(relative(root, p.dir)) : name] = p.dir;
  }
  return out;
}
