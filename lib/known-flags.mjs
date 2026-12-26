// known-flags.mjs - the options the engine has, read from its own code, and what to say of one it does not have.
//
// Nothing keeps a list by hand: an option is known when a module of the engine names it in quotes, which is how every one
// is read, so a new one is known the day it is written.
//
//   knownFlags()               → Set of every option a module names
//   unknownFlagLines(args)     → a line for each option given that none names, with the nearest one it may stand for
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export function knownFlags(dir = HERE) {
  const out = new Set(['--help', '--version']);
  for (const f of readdirSync(dir)) {
    if (!/\.m?js$/.test(f)) continue;
    for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/['"`](--[a-z][a-z0-9]*(?:-[a-z0-9]+)*)(?=['"`= ])/g)) out.add(m[1]);
  }
  return out;
}

// How many letters to change, add or take out to turn one word into the other.
function apart(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

export function unknownFlagLines(args = [], known = null) {
  const given = [...new Set(args.filter((a) => /^--[a-z]/i.test(a)).map((a) => a.split('=')[0]))];
  if (!given.length) return [];
  const have = known ?? knownFlags();
  return given.filter((f) => !have.has(f)).map((f) => {
    const near = [...have].map((k) => [k, apart(f, k)]).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))[0];
    return `⚠️  ${f} is not an option of the engine, so it changes nothing in this run.${near && near[1] <= Math.max(2, Math.floor(f.length / 5)) ? ` Did you mean ${near[0]}?` : ''} Its options: rms-design-system-engine --help`;
  });
}
