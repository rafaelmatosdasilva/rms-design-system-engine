// library-entry.mjs - the files a library publishes: those its entry (src/index.ts) exports, straight or through the
// index files it exports from. What says a component is the library's own and public, where its class says nothing (one
// put together while it runs, `${prefix}--tile`).
//
//   publicFiles(root, read)   → Set of absolute file paths, empty when there is no entry to read
//
// An export a team commented out is not published, so comments are left out before reading.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

// A name as a pattern reads it: each sign a pattern takes as its own, written plain.
const patternOf = (x) => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const EXT = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.mts', '.vue'];
const isFile = (f) => { try { return statSync(f).isFile(); } catch { return false; } };
const uncommented = (t) => String(t).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

// './components/Tile' → its file: as written, with an extension, or the folder's own index.
function fileOf(from, spec) {
  const base = resolve(dirname(from), spec);
  return [base, ...EXT.map((e) => base.replace(/\.m?jsx?$/, '') + e), ...EXT.map((e) => join(base, 'index' + e))].find(isFile) ?? null;
}

export function publicFiles(root, read = (f) => readFileSync(f, 'utf8')) {
  let source = null; try { source = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).source ?? null; } catch { /* no package.json */ }
  const entry = [typeof source === 'string' ? join(root, source) : null, ...EXT.map((e) => join(root, 'src', 'index' + e))].find((f) => f && existsSync(f) && isFile(f));
  const out = new Set();
  if (!entry) return out;
  const walk = (file, top) => {
    if (out.has(file)) return;
    if (!top) out.add(file);
    const text = uncommented(read(file)), index = top || /(^|[\\/])index\.\w+$/.test(file);
    // `export type { … }` publishes a type, never a component.
    for (const m of text.matchAll(/\bexport\s+(?!type\b)(?:\*(?:\s+as\s+[\w$]+)?|\{[^}]*\}|[\w$]+)\s*from\s*['"](\.[^'"]+)['"]/g)) { const f = fileOf(file, m[1]); if (f) walk(f, false); }
    // import Tile from './Tile'; export default Tile; - how an index file hands on what it read.
    if (index) for (const m of text.matchAll(/\bimport\s+(?!type\b)([^'";]+?)\s+from\s*['"](\.[^'"]+)['"]/g)) {
      const names = [...m[1].matchAll(/[A-Za-z_$][\w$]*/g)].map((x) => x[0]).filter((n) => n !== 'as' && n !== 'type');
      const handed = names.some((n) => new RegExp(`\\bexport\\s+default\\s+${patternOf(n)}\\b|\\bexport\\s*\\{[^}]*\\b${patternOf(n)}\\b[^}]*\\}`).test(text));
      const f = handed && fileOf(file, m[2]); if (f) walk(f, false);
    }
  };
  walk(entry, true);
  return out;
}
