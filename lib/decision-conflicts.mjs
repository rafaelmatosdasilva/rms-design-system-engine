// decision-conflicts.mjs - two decisions still in force that ask the opposite of each other.
//
// One decision chooses a Large size, and another, made months apart by somebody else, ruled it out. Both stand, so a
// person or an agent that reads one follows it in good faith, and whoever reads the other undoes it. Each pair is said
// side by side, with who decided each and when, so a person keeps one, narrows one to where it holds, or makes a new
// one that replaces both. Read with the one comparison the lessons use too (decision-claims.mjs): what one chooses and
// the other rules out, or two values for something that can have only one.
//
// A decision that says where it holds never contradicts the wider one it leaves: that is what an exception is for.
//
//   conflicts(view, facts) → [{ kind: 'contradicts', decision, other, component, about, what, says }] newest first in each
import { noteFired } from './check-fires.mjs';
import { decisionClaims, clashes, claimSaid } from './decision-claims.mjs';
import { decisionSaid } from './ruled-out-returns.mjs';

const ASK = 'keep one, say where one of them holds, or make a new decision that replaces both';
const verb = (c) => (c.stance === 'no' ? 'rules out' : 'chooses');

export function conflicts(view, facts) {
  const standing = (view?.all ?? []).filter((d) => d.status !== 'replaced' && d.reads);
  const read = standing.map((d) => ({ d, claims: decisionClaims(d, facts) })).filter((x) => x.claims.length);
  const out = [];
  for (let i = 0; i < read.length; i++) for (let j = i + 1; j < read.length; j++) {
    const [x, y] = [read[i], read[j]];
    // An exception on one component is a case the rule for the whole system leaves.
    const leaves = (a, b) => a.d.reads === 'exception' && a.d.component && !b.d.component;
    if (leaves(x, y) || leaves(y, x)) continue;
    // A kept correction says its own exceptions, so a wide one covers the narrower place.
    const said = [x.d, y.d].some((d) => d.guard && d.holds);
    const hit = clashes(x.claims, y.claims, { narrow: !said })[0];
    if (!hit) continue;
    const [a, b] = String(y.d.at ?? '') > String(x.d.at ?? '') ? [{ ...y, c: hit.b }, { ...x, c: hit.a }] : [{ ...x, c: hit.a }, { ...y, c: hit.b }];
    const what = `${decisionSaid(a.d)} ${verb(a.c)} ${claimSaid(a.c)}, and ${decisionSaid(b.d)} ${b.c.stance === a.c.stance ? `${verb(b.c)} ${claimSaid(b.c)}` : b.c.stance === 'no' ? 'rules it out' : 'chooses it'}`;
    out.push({ kind: 'contradicts', decision: a.d, other: b.d, component: a.d.component ?? b.d.component ?? a.c.component ?? b.c.component ?? null, about: claimSaid(a.c), what, says: `${what}: ${ASK}` });
  }
  return noteFired('decision-conflicts.mjs', out);
}
