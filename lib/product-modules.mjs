// A component of a product's, read from the copy the engine keeps of its repository (product-repos.mjs), is drawn by the
// design system's own Vite, whose @/ is the design system's src. What such a file asks for by @/ (or ~/) is its own
// product's, so it is looked for there first, in every framework.
import { existsSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, normalize, relative, resolve, sep } from 'node:path';

const EXTS = ['', '.vue', '.tsx', '.ts', '.jsx', '.js', '.mjs', '.svelte', '.json', '/index.vue', '/index.tsx', '/index.ts', '/index.jsx', '/index.js'];
const under = (dir, file) => { const r = relative(dir, file); return r && !r.startsWith('..') && !isAbsolute(r) ? r : null; };

// The file of the product `importer` belongs to that `source` names, or null when it is not a product's to answer.
// source: as written (@/store/menu), or as the design system's alias already made it (its own src/store/menu).
export function productFile(root, out, source, importer) {
  if (!importer || /^\0/.test(source)) return null;
  const home = join(root, out ?? '.design-system-engine-out', 'products'), from = resolve(String(importer).split('?')[0]), inHome = under(home, from);
  if (!inHome) return null;
  const product = join(home, inHome.split(sep)[0]), [path] = String(source).split('?'), src = join(root, 'src');
  const rel = /^[@~]\//.test(path) ? path.slice(2) : isAbsolute(path) ? under(src, path) : /^\.\.?\//.test(path) ? under(src, resolve(dirname(from), path)) : null;
  if (!rel) return null;
  for (const base of [join(product, 'src'), join(product, 'app'), product]) for (const x of EXTS) {
    const file = normalize(join(base, rel) + x);
    if (existsSync(file) && statSync(file).isFile()) return file;
  }
  return null;
}

// The Vite plugin every harness adds. → a plugin
export function productPlugin(root, out) {
  return { name: 'dse-products', enforce: 'pre', resolveId(source, importer) {
    const file = productFile(root, out, source, importer), query = String(source).includes('?') ? '?' + String(source).split('?').slice(1).join('?') : '';
    return file ? this.resolve(file + query, importer, { skipSelf: true }) : null;
  } };
}
