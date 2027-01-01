// code-roots.mjs - every folder a project's code lives in: the project itself, then the folders ds-config.json names
// outside it. A design system whose products live in sibling repositories (checked out beside it) names them in
// pluginDirs ({ "gallery": "../gallery-app" }), products ({ "gallery": { "dir": "../gallery-app" } }) or codeRoots
// (["../some-app"]), or checks them out beside it, where they are found with nothing listed (system-beside.mjs).
// Every source scan then reads their code as the project's own, so a variable or a class only a product uses is not "unused", and a hard-coded
// value in a product is still found. Folders inside the project are already walked; a missing folder is skipped.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, relative, isAbsolute, join, dirname } from 'node:path';
import { ENGINE_DIRS, defaultPage } from './names.mjs';
import { leftOutOfGit, madeIn } from './made-pages.mjs';
import { controlCenterOf } from './old-names.mjs';
import { slashed } from './shown-path.mjs';
import { dirsBeside } from './system-beside.mjs';
import { appsInside } from './apps-inside.mjs';
import { fetchedProductDirs } from './product-repos.mjs';
import { isTestFile, isTestFolder, isStoryFile } from './test-files.mjs';

// The folders a Storybook build is written to, which hold Storybook's own bundled code and never the team's: the
// default and the one ds-config.json names. Every reader of the project's code passes over them, as it does dist.
export const storybookBuildDirs = (cfg = {}) => [...new Set(['storybook-static', String(cfg?.storybook?.static ?? '').split('/').filter(Boolean).pop()].filter(Boolean))];

const cache = new Map();

export function codeRoots(ROOT, cfg = null) {
  const root = resolve(ROOT);
  if (!cfg && cache.has(root)) return cache.get(root);
  let c = cfg;
  if (!c) { try { c = JSON.parse(readFileSync(resolve(root, 'ds-config.json'), 'utf8')); } catch { c = {}; } }
  const outside = (p) => { const r = slashed(relative(root, p)); return r === '..' || r.startsWith(`..${'/'}`) || r.startsWith('..\\') || isAbsolute(r); };
  // A product or a prototype checked out beside the system is read whether or not anybody listed it (system-beside.mjs).
  const extra = [...(Array.isArray(c.codeRoots) ? c.codeRoots : []), ...Object.values(c.pluginDirs ?? {}), ...Object.values(c.products ?? {}).map((p) => p?.dir), ...Object.values(dirsBeside(root))]
    .filter((p) => typeof p === 'string' && p).map((p) => resolve(root, p)).filter((p) => outside(p) && existsSync(p));
  // A product the engine fetched from its repository is read as one beside the system, though its copy is in the
  // engine's own folder inside the project (product-repos.mjs).
  const fetched = Object.values(fetchedProductDirs(root)).filter((p) => existsSync(p));
  const roots = [root, ...new Set([...extra, ...fetched])];
  if (!cfg) cache.set(root, roots);
  return roots;
}

// Whether a file is a product's or a prototype's: one fetched from its repository, checked out beside the system, or in a
// folder ds-config.json names as one (pluginDirs, products, codeRoots), beside the system or inside its repository, or in
// an app of that repository nobody named, known by what it installs (apps-inside.mjs). What
// a product makes for itself is never one of the system's components, however many it has: the one rule every list of
// them goes by (component-source.mjs codeComponents). What the team itself names as the system's stays the system's: a
// file of componentFiles, a folder of componentSrcDirs that is inside a product's, and a folder that holds its theme.
export function ofAProduct(ROOT, cfg = null) {
  const root = resolve(ROOT), within = (f, d) => f === d || f.startsWith(`${d}/`), at = (d) => slashed(resolve(root, d));
  let c = cfg;
  if (!c) { try { c = JSON.parse(readFileSync(resolve(root, 'ds-config.json'), 'utf8')); } catch { c = {}; } }
  const text = (list) => list.filter((d) => typeof d === 'string' && d).map(at);
  const named = text([...Object.values(c.pluginDirs ?? {}), ...Object.values(c.products && typeof c.products === 'object' ? c.products : {}).map((p) => p?.dir), ...(Array.isArray(c.codeRoots) ? c.codeRoots : []), ...(Array.isArray(c.paths?.plugins) ? c.paths.plugins : []).filter((p) => typeof p === 'string').map((p) => appDir(c, p))]);
  const theme = text([c.paths?.themeCSS ?? []].flat());
  const dirs = [...new Set([...Object.values(fetchedProductDirs(root)).map(at), ...Object.values(dirsBeside(root)).map(at), ...[...named, ...Object.values(appsInside(root)).map(at)].filter((d) => !theme.some((t) => within(t, d)))])].filter((d) => !within(slashed(root), d));
  const own = text(Array.isArray(c.componentSrcDirs) ? c.componentSrcDirs : []), files = new Set(text(Object.values(c.componentFiles ?? {})));
  return (f) => { const p = at(f); return !files.has(p) && dirs.some((d) => within(p, d) && !own.some((o) => within(o, d) && within(p, o))); };
}

// Whether a file is in the engine's own copy of a product (product-repos.mjs). It is read to see how the system is used;
// what is wrong inside it is that product's to fix, in its own repository, never one of the system's faults.
export function inFetchedCopy(ROOT) {
  const root = resolve(ROOT), dirs = Object.values(fetchedProductDirs(root)).map((d) => slashed(resolve(root, d)) + '/');
  return (f) => { const at = slashed(resolve(root, String(f ?? ''))); return dirs.some((d) => at.startsWith(d)); };
}

// The folder an app of the design system lives in: ds-config.json pluginDirs names it (a sibling repository, a folder
// of its own), else apps/<app>.
export function appDir(cfg, app) {
  const d = cfg?.pluginDirs?.[app];
  return typeof d === 'string' && d ? d.replace(/\/+$/, '') : `apps/${app}`;
}

// Every UI source file of every root (styles, markup, scripts, Vue and Svelte), as { file (from ROOT), text }: no
// dependencies, builds, tests, stories, minified files, the engine's own output or the control center app.
const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', '.git', '.next', 'out', ...ENGINE_DIRS.map((d) => d.split('/')[0]), ...storybookBuildDirs()]);
const UI = /\.(html?|jsx|tsx|js|ts|mjs|vue|svelte|css|scss|less)$/i;
export function sourceFiles(ROOT, cfg = null, { docs = false } = {}) {
  const out = [];
  const own = new Set(storybookBuildDirs(cfg ?? {}));   // a Storybook build where ds-config.json says it is
  // What the engine writes inside the project, never read back as its code: the control center's folder (where it is
  // configured, the project's own template's, the engine's) and the contracts' folder. Read as code, a page built
  // beside the apps had its own styles taken for the project's on the next build, and the build changed with nothing
  // changed (test/same-run-twice). It once skipped apps/style-guide alone, the page's folder before its name.
  const written = new Set([controlCenterOf(cfg)?.out, defaultPage(ROOT, { own: true }), defaultPage(ROOT), 'apps/style-guide/index.html', 'apps/styleguide/index.html']
    .filter(Boolean).map((rel) => dirname(resolve(ROOT, rel))));
  written.add(resolve(ROOT, cfg?.contracts?.out ?? 'contracts'));
  const want = docs ? /\.(html?|jsx|tsx|js|ts|mjs|vue|svelte|css|scss|less|md|mdx)$/i : UI;
  const walk = (dir, built) => {
    let list;
    try { list = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    const made = madeIn(dir, list);
    for (const e of list) {
      if (made.has(e.name)) continue;
      const p = join(dir, e.name);
      if (built.has(p)) continue;
      if (e.isDirectory()) { if (!SKIP.has(e.name) && !isTestFolder(e.name) && !own.has(e.name) && !e.name.startsWith('.') && !written.has(p)) walk(p, built); }
      else if (want.test(p) && !isTestFile(p) && !isStoryFile(p) && !/\.min\./.test(p) && !/(^|\/)CHANGELOG\.md$/i.test(p)) { try { out.push({ file: slashed(relative(ROOT, p)), text: readFileSync(p, 'utf8') }); } catch { /* unreadable */ } }
    }
  };
  // A product's own repository says what it builds; the project itself is read whole, as before.
  codeRoots(ROOT, cfg).forEach((r, i) => walk(r, i ? leftOutOfGit(r) : new Set()));
  return out;
}

// The names a token should never carry: each product's (products.json, pluginDirs, the folders codeRoots names),
// the brands ds-config.json declares (brands), and the system's own package scope (@acme/ds → acme).
export function brandNames(ROOT, cfg = {}) {
  const read = (p) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return null; } };
  const products = read('products.json');
  const list = [...(Array.isArray(products?.products) ? products.products : Array.isArray(products) ? products : []).flatMap((p) => [p?.name, String(p?.repo ?? '').split('/').pop()]),
    ...Object.keys(cfg.pluginDirs ?? {}), ...[cfg.brands ?? []].flat()];
  const scope = /^@([^/]+)\//.exec(read('package.json')?.name ?? '');
  if (scope) list.push(scope[1]);
  return [...new Set(list.filter((x) => typeof x === 'string' && x.trim()))];
}

// Each product's own built page, for the products ds-config.json lists (paths.plugins): beside its source in
// paths.pluginCSS (ui.src.html → ui.html), else <its folder>/ui.html. Only the pages that exist. → [{ product, file }]
export function productPages(ROOT, cfg = {}) {
  const plugins = cfg?.paths?.plugins ?? [], src = cfg?.paths?.pluginCSS ?? [];
  return plugins.map((p, i) => ({ product: p, file: resolve(ROOT, src[i] && /\.html?$/i.test(src[i]) ? src[i].replace(/\.src\.(html?)$/i, '.$1') : `${appDir(cfg, p)}/ui.html`) })).filter((x) => existsSync(x.file));
}
