// The words behind a name the code uses in place of them: a prop's default written TILE_SIZE.LARGE, its type an enum, a
// tag begun with a prefix (`${prefix}-tile`), each said in another file. Followed through the project's own imports and
// re-exports, by reading, never by running.
//
//   namedValues(file, text, name) → { values: { KEY: 'words' } } an enum or an object of words, { value: 'words' } a word
//                                   by itself, { options: [] } a type that lists its words, or null
import { readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const plain = (t) => String(t ?? '').replace(/\/\*[\s\S]*?\*\/|(^|[\s;{,])\/\/[^\n]*/g, '$1');
const WORD = /^(['"`])((?:\\.|(?!\1)[^\\$])*)\1$/;
// Each KEY = 'words' or KEY: 'words' in a body; null when one is anything else, since a part of a list is not the list.
function wordsIn(body, sep) {
  const out = {};
  for (const one of body.split(/,(?=(?:[^'"`]|'[^']*'|"[^"]*"|`[^`]*`)*$)/).map((x) => x.trim()).filter(Boolean)) {
    const m = new RegExp(`^(?:['"]([^'"]+)['"]|([A-Za-z_$][\\w$]*))\\s*${sep}\\s*([\\s\\S]+)$`).exec(one), w = m && WORD.exec(m[3].trim());
    if (!w) return null;
    out[m[1] ?? m[2]] = w[2];
  }
  return Object.keys(out).length ? out : null;
}

export function namedValues(file, text, name, { read = null, depth = 6, seen = new Set() } = {}) {
  if (!name || depth < 0 || !file) return null;
  const n = esc(name), t = plain(text), reader = read ?? ((p) => readFileSync(p, 'utf8'));
  const list = new RegExp(`\\benum\\s+${n}\\s*\\{([^}]*)\\}`).exec(t);
  if (list) { const values = wordsIn(list[1], '='); return values && { values }; }
  const object = new RegExp(`\\b(?:const|let|var)\\s+${n}\\s*(?::[^=]+)?=\\s*(?:Object\\.freeze\\(\\s*)?\\{([^{}]*)\\}`).exec(t);
  if (object) { const values = wordsIn(object[1], ':'); return values && { values }; }
  const word = new RegExp(`\\b(?:const|let|var)\\s+${n}\\s*(?::[^=]+)?=\\s*('[^']*'|"[^"]*"|\`[^\`$]*\`)`).exec(t);
  if (word) return { value: word[1].slice(1, -1) };
  const type = new RegExp(`\\btype\\s+${n}\\s*=\\s*([^;]+?)\\s*(?:;|\\n\\s*\\n|\\n(?=export|import|const|type|interface|class|function)|$)`).exec(t);
  if (type) {
    const parts = type[1].split('|').map((x) => x.trim()).filter(Boolean), said = parts.map((x) => WORD.exec(x)?.[2]);
    if (said.length && said.every((x) => x != null)) return { options: said };
    const of = /^\(?\s*typeof\s+([\w$]+)\s*\)?\s*\[\s*keyof\s+typeof\s+\1\s*\]$/.exec(type[1].trim());
    return of ? namedValues(file, text, of[1], { read, depth: depth - 1, seen }) : null;
  }
  // Brought in from another file of the project, or handed on by this one, under this name or another.
  const from = [];
  for (const m of t.matchAll(/\b(?:import|export)\s+(?:type\s+)?(?:[\w$]+\s*,\s*)?\{([^}]*)\}\s*from\s*['"](\.[^'"]*)['"]/g)) {
    for (const one of m[1].split(',')) {
      const x = /^\s*(?:type\s+)?([\w$]+)(?:\s+as\s+([\w$]+))?\s*$/.exec(one);
      if (x && (x[2] ?? x[1]) === name) from.push([m[2], x[1]]);
    }
  }
  if (!from.length) for (const m of t.matchAll(/\bexport\s*\*\s*from\s*['"](\.[^'"]*)['"]/g)) from.push([m[1], name]);
  const at = isAbsolute(String(file)) ? String(file) : resolve(process.cwd(), String(file));
  for (const [spec, as] of from) {
    const stem = resolve(dirname(at), spec), bare = stem.replace(/\.(js|mjs|ts|mts)$/, '');
    for (const p of [`${bare}.ts`, `${bare}.tsx`, `${bare}.js`, `${bare}.jsx`, `${bare}.mts`, `${bare}.mjs`, join(stem, 'index.ts'), join(stem, 'index.js')]) {
      let src = null; try { src = reader(p); } catch { /* not this one */ }
      if (!src || seen.has(`${p}#${as}`)) continue;
      seen.add(`${p}#${as}`);
      const hit = namedValues(p, src, as, { read, depth: depth - 1, seen });
      if (hit) return hit;
      break;
    }
  }
  return null;
}
