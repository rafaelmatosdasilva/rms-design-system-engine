// token-maker.mjs - the engine's own token exports, as a script the control center runs.
//
//   makerSource(own)  → the text of a function's body that returns make(allVars, opts, own): exportFiles' answer
//                    (token-exports.mjs) and `faults`, what export-check.mjs finds wrong in those files
//                    and in the theme's values, beside the system's own list (own)
//                    make.own(ask, sheets) → the theme in the system's own files (own-offer.mjs), from what the build read of
//                    them: own, own-format-files.mjs ownData
//                    make.read(files, sys, o) → a tokens file a person chose, as a theme of this system (theme-from-file.mjs)
//
// The Tokens page's Export menu gives the values of the theme chosen in the page. A theme is CSS over the system's
// variables, some of it saved by a person in their own browser, so its values are only known where it is drawn. The page
// reads them there, and what turns them into files and checks them is the engine's own code, carried to the page as it is
// here, so there is one way of writing and of checking each format and never a second one kept in step by hand.
//
// Each module is read as text and becomes a function of its own, since two of them may name a thing alike: its imports
// are read from the ones before it and its exports handed on. Comment lines are taken off, which nobody reads there.
// Counting what a check finds is a file on this computer (check-fires.mjs), so in the page it counts nothing.
import { readFileSync } from 'node:fs';

const PARTS = ['css-values.mjs', 'dtcg.mjs', 'token-exports.mjs', 'export-check.mjs', 'css-blocks.mjs', 'theme-parts.mjs', 'own-values.mjs', 'own-sheet.mjs', 'own-json.mjs', 'own-format.mjs', 'own-cells.mjs', 'own-offer.mjs', 'theme-similar.mjs', 'theme-from-file.mjs'];
export function makerSource(own = null) {
  const parts = PARTS.map((file) => {
    const text = readFileSync(new URL(file, import.meta.url), 'utf8');
    const given = [...text.matchAll(/^export (?:const|function\*?) (\w+)/gm)].map((m) => m[1]);
    const body = text.replace(/^import (\{[^;]*\}) from '\.\/([\w-]+\.mjs)';[ \t]*$/gm, (_, names, from) => `const ${names} = M[${JSON.stringify(from)}];`)
      .replace(/^export (?=(const|function)\b)/gm, '').replace(/^\s*\/\/.*\n/gm, '').replace(/^\s*\n/gm, '');
    return `M[${JSON.stringify(file)}] = (function () {\n${body}\nreturn { ${given.join(', ')} };\n})();`;
  });
  return `'use strict';\nconst M = { 'check-fires.mjs': { noteFired: (module, found) => found } };\n${parts.join('\n')}\n`
    + `const { exportFaults, themeFaults } = M['export-check.mjs'];\nconst make = (allVars, opts, own) => { const out = M['token-exports.mjs'].exportFiles(allVars, opts); return { ...out, faults: [...themeFaults(allVars, own), ...exportFaults(allVars, out, opts).faults] }; };\nconst OWN = ${JSON.stringify(own)};\nmake.own = (ask, sheets) => M['own-offer.mjs'].ownFiles(OWN, ask, sheets);\nmake.read = M['theme-from-file.mjs'].readTheme;\nreturn make;`;
}
