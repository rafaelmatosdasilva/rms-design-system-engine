// The pictures a component's build drew by the address its own dev server gave them (/src/components/tile.png), which
// answers only while that server runs: read from the project and written in the drawing, so the page shows them too.
// The page's files then hold each once (control-center-files.mjs).
import { readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';

const TYPES = { png: 'png', jpg: 'jpeg', jpeg: 'jpeg', webp: 'webp', gif: 'gif', svg: 'svg+xml' };
const AT = /(\s(?:src|poster)=")(\/[^"?#]+\.(png|jpe?g|webp|gif|svg))(?:[?#][^"]*)?(")/gi;
const MOST = 2 * 1024 * 1024;   // a picture past this stays an address: a page is not the place for it

// r: what a harness drew ({ markup, cases, aside }), changed in place; every picture inside the project only.
export function withPictures(ROOT, r) {
  if (!r?.markup) return r;
  const known = new Map();
  let root = ROOT; try { root = realpathSync(ROOT); } catch { /* as given */ }
  const dataOf = (url, ext) => {
    if (known.has(url)) return known.get(url);
    let out = null;
    try {
      const path = decodeURIComponent(url), served = path.startsWith('/@fs/');
      for (const p of served ? [path.slice(4)] : [join(root, path), join(root, 'public', path)]) {
        let file; try { file = realpathSync(p); } catch { continue; }
        const from = relative(root, file);
        if (from.startsWith('..') || isAbsolute(from)) continue;
        const b = readFileSync(file);
        if (b.length <= MOST) out = `data:image/${TYPES[ext.toLowerCase()]};base64,${b.toString('base64')}`;
        break;
      }
    } catch { /* not a path it can read */ }
    known.set(url, out);
    return out;
  };
  const drawn = (m) => (typeof m === 'string' && /\.(?:png|jpe?g|webp|gif|svg)/i.test(m) ? m.replace(AT, (all, a, url, ext, z) => { const d = dataOf(url, ext); return d ? a + d + z : all; }) : m);
  for (const n of Object.keys(r.markup)) r.markup[n] = drawn(r.markup[n]);
  for (const by of [r.cases, r.aside]) for (const list of Object.values(by ?? {})) for (const c of list ?? []) if (c?.markup) c.markup = drawn(c.markup);
  return r;
}
