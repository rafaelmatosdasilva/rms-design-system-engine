// token-maker.mjs - the engine's own token exports, as a script the control center runs.
//
//   makerSource()  → the text of a function's body that returns exportFiles (token-exports.mjs)
//
// The Tokens page's Export menu gives the values of the theme chosen in the page. A theme is CSS over the system's
// variables, some of it saved by a person in their own browser, so its values are only known where it is drawn. The page
// reads them there, and what turns them into files is the engine's own code, carried to the page as it is here, so there
// is one way of writing each format and never a second one kept in step by hand.
//
// Both modules are read as text, their imports and exports taken off (they import only each other) and their comment
// lines too, which nobody reads there.
import { readFileSync } from 'node:fs';

const PARTS = ['dtcg.mjs', 'token-exports.mjs'];
export function makerSource() {
  const text = PARTS.map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')
    .replace(/^import [^;]*;[ \t]*$/gm, '').replace(/^export (?=(const|function)\b)/gm, '').replace(/^\s*\/\/.*\n/gm, '').replace(/^\s*\n/gm, '')).join('\n');
  return `'use strict';\n${text}\nreturn exportFiles;`;
}
