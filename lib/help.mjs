// help.mjs - what `rms-design-system-engine --help` prints: the commands, each with what it does in a line.
//
// The list is the commands of reference/usage.md, where each is written with what it does beside it, so a new one shows
// here the day it is documented and nothing keeps a second list by hand.
//
//   commandsIn(text)     → [{ command, does }] of the lines `rms-design-system-engine --x … # what it does`
//   helpText(text?)      → the whole answer
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAPS_HELP } from './replacement-gaps.mjs';

const USAGE = join(dirname(dirname(fileURLToPath(import.meta.url))), 'reference', 'usage.md');
const LONGEST = 110;

// The first thing a comment says, cut at a word when it runs on.
function firstWords(comment) {
  const said = comment.split(/(?<=\w)(?: \(|; |: |\. )/)[0].trim();
  return said.length <= LONGEST ? said : `${said.slice(0, LONGEST).replace(/\s+\S*$/, '')}…`;
}

export function commandsIn(text) {
  const seen = new Set(), out = [];
  for (const line of String(text).split('\n')) {
    const m = line.match(/^rms-design-system-engine (--.+?)\s+# (.+)$/);
    if (!m || seen.has(m[1])) continue;
    seen.add(m[1]);
    out.push({ command: m[1], does: firstWords(m[2]) });
  }
  return out;
}

export function helpText(text = readFileSync(USAGE, 'utf8')) {
  return [
    'rms-design-system-engine                     check the whole design system in this folder',
    'rms-design-system-engine "<what you want>"   ask in your own words, as in "check the button"',
    '',
    'Options:',
    '',
    // One a module says itself comes after them, until usage.md has it.
    ...commandsIn(`${text}\n${GAPS_HELP}`).flatMap(({ command, does }) => [`  ${command}`, `      ${does}`]),
    '',
    'Each one in full: rms-design-system-engine --reference usage',
  ].join('\n');
}
