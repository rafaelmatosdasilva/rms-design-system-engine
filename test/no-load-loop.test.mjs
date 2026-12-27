// No file of the engine waits, as it loads, for one that leads back to it. Run by itself, such a file (its command at
// its foot, awaited there) waits for what it reads, which waits for it: Node 22 ends the run with nothing read (exit
// 13), and a later Node may get past it, so a run on one computer does not show it. It is read from the files instead.
// The way out is the command in a function of its own, called and never awaited (main(), as query.mjs has it).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const LIB = join(dirname(fileURLToPath(import.meta.url)), '..', 'lib');
const found = (from, text, re) => [...text.matchAll(re)].map((m) => resolve(dirname(from), m[1])).filter((f) => existsSync(f));
// What a file brings in as it loads, and what it reads later, as it works.
export const facts = (path, text) => ({
  loads: found(path, text, /^(?:import|export)\s[^'"]*?from\s*['"](\.[^'"]+\.mjs)['"]/gm),
  later: found(path, text, /import\(\s*['"](\.[^'"]+\.mjs)['"]\s*\)/g),
  // Awaited in the block a file runs when it is the command (a script it holds for Figma awaits too, and is not its own).
  waits: /^if \([^\n]*import\.meta\.url[^\n]*\{\n(?:[ \t}][^\n]*\n|\n)*?[ \t]+[^\n/]*\bawait\b/m.test(text),
});
export function loops(files) {
  const loadsOf = (from) => { const seen = new Set(), next = [from]; while (next.length) { const f = next.pop(); if (seen.has(f) || !files.has(f)) continue; seen.add(f); next.push(...files.get(f).loads); } return seen; };
  const out = [];
  for (const [path, f] of files) {
    if (!f.waits) continue;
    const loaded = loadsOf(path);
    for (const later of new Set([...loaded].flatMap((x) => files.get(x).later))) if (!loaded.has(later) && loadsOf(later).has(path)) out.push(`${basename(path)} waits for ${basename(later)}, which leads back to it`);
  }
  return out;
}

test('a command awaited as its file loads, reading a file that leads back to it, is found, and one in a function is not', () => {
  const at = (n) => join(LIB, n), command = (body) => `import { x } from './names.mjs';\n${body}\n`;
  const files = (body) => new Map([[at('query.mjs'), facts(at('query.mjs'), command(body))], [at('names.mjs'), { loads: [], later: [], waits: false }], [at('code-grammar.mjs'), { loads: [at('query.mjs')], later: [], waits: false }]]);
  assert.deepEqual(loops(files("if (process.argv[1] === fileURLToPath(import.meta.url)) {\n  const { y } = await import('./code-grammar.mjs');\n}")), ['query.mjs waits for code-grammar.mjs, which leads back to it']);
  assert.deepEqual(loops(files("async function main() {\n  const { y } = await import('./code-grammar.mjs');\n}\nif (process.argv[1] === fileURLToPath(import.meta.url)) main();")), []);
});

test('no file of the engine waits, as it loads, for one that leads back to it', () => {
  const files = new Map(readdirSync(LIB).filter((n) => n.endsWith('.mjs')).map((n) => [join(LIB, n), facts(join(LIB, n), readFileSync(join(LIB, n), 'utf8'))]));
  assert.deepEqual(loops(files), []);
});
