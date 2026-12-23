// primitive-rule.mjs - whether a component of this system may use a raw colour (a primitive) at all.
//
// The construction rule colour-no-primitive (construction-grammar.mjs) is on unless the team turned it off, answered in
// the authored contract (construction). While it is on, no colour proposal offers a primitive (contrast-fix.mjs): a
// failing colour is answered by the component's own, a semantic or another component's variable, or by nothing.
//
//   NO_PRIMITIVE                    the rule's id
//   primitivesAllowed(answers)      → true only when the answers (the authored contract's construction) turned it off
//   primitivesAllowedIn(ROOT, cfg) → the same, read from the project's authored contract
// Kept apart from the grammar so the accessibility run, which signs the files it imports, does not import it all.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const NO_PRIMITIVE = 'colour-no-primitive';
export const primitivesAllowed = (answers) => answers?.[NO_PRIMITIVE] === false;

export function primitivesAllowedIn(ROOT, cfg = {}) {
  try { return primitivesAllowed(JSON.parse(readFileSync(resolve(ROOT, cfg?.contracts?.authored ?? 'contract.authored.json'), 'utf8'))?.construction); }
  catch { return false; }
}
