// decision-check.mjs - every check on the team's decisions, in one place, for every reader of them.
//
// The audit, --decisions, --keep and the control center ask the same question: which decisions no longer hold as they
// were made? Four answers, each quoting the decision with who and when, and each a person's to settle: an option it
// ruled out is back or its component is gone (ruled-out-returns.mjs), the choice is not followed (choices-followed.mjs),
// its reason stopped being true (decision-reasons.mjs), or another decision in force says the opposite
// (decision-conflicts.mjs). One a person looked at and kept as it is, with --keep, is told apart, and is open again
// when what was measured changes. A decision that names nothing the engine can check is counted, never guessed.
//
//   checkDecisions(ROOT, cfg, { view, facts, measures })  → { found, kept, notCheckable, view }
//   decisionCheckLines(result)                            the lines the audit and --decisions print
//   markDecisions(result)                                 sets lapsed on each decision whose reason stopped being true
import { gatherDecisions } from './decisions.mjs';
import { systemFacts } from './intent-truth.mjs';
import { ruledOutFindings } from './ruled-out-returns.mjs';
import { notFollowed } from './choices-followed.mjs';
import { lapsedReasons } from './decision-reasons.mjs';
import { conflicts } from './decision-conflicts.mjs';
import { decisionClaims } from './decision-claims.mjs';
import { readMeasures } from './decision-measures.mjs';
import { readKept, keptKey } from './kept.mjs';

export const KEPT_CHECK = 'Decisions';
// A finding's own short name, from its words, so a person or a button names it without quoting them: D-1f3a9c.
const idOf = (what) => { let h = 5381; for (const c of String(what)) h = ((h * 33) ^ c.codePointAt(0)) >>> 0; return `D-${h.toString(16).padStart(8, '0').slice(-6)}`; };
const ORDER = ['contradicts', 'returned', 'gone', 'not-followed', 'reason-lapsed'];

export function checkDecisions(ROOT, cfg = {}, { view = gatherDecisions(ROOT), facts = systemFacts(ROOT, cfg, { record: false }), measures = null, keptNow = null } = {}) {
  if (!view?.all?.length) return { found: [], kept: [], notCheckable: [], view };
  const m = measures ?? readMeasures(ROOT, cfg, { facts });
  const reasons = lapsedReasons(view, facts, m);
  const all = [...conflicts(view, facts), ...ruledOutFindings(view, facts), ...notFollowed(view, facts, m), ...reasons.found]
    .map((f) => ({ ...f, check: KEPT_CHECK, what: f.what ?? f.says.replace(/: [^:]*$/, '') }))
    .map((f) => ({ ...f, id: idOf(f.what) }))
    .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  const byKey = new Map((keptNow ?? readKept(ROOT)).map((k) => [k.key, k]));
  const found = [], kept = [];
  for (const f of all) { const k = byKey.get(keptKey(`${KEPT_CHECK} :: ${f.what}`)); if (k) kept.push({ ...f, keptWhy: k.reason, keptBy: k.by ?? null, keptAt: k.at ?? null }); else found.push(f); }
  // A choice or a ruled-out option that names nothing here, and whose reason states no fact that could be measured.
  const said = new Set(all.map((f) => f.decision));
  const notCheckable = view.all.filter((d) => d.status !== 'replaced' && ['choice', 'ruledOut'].includes(d.reads) && !d.ofRule && !d.guard && d.kind !== 'lesson' && !said.has(d) && !decisionClaims(d, facts).length && !reasons.facts.has(d));
  return { found, kept, notCheckable, view };
}

const HEAD = { contradicts: ['contradicts another', 'contradict each other'], returned: ['ruled out something that is back', 'ruled out something that is back'], gone: ['is about a component that is gone', 'are about components that are gone'], 'not-followed': ['is not followed', 'are not followed'], 'reason-lapsed': ['rests on a reason that stopped being true', 'rest on reasons that stopped being true'] };
export function decisionCheckLines({ found = [], kept = [], notCheckable = [] } = {}) {
  const out = [];
  for (const kind of ORDER) {
    const mine = found.filter((f) => f.kind === kind);
    if (!mine.length) continue;
    const n = kind === 'contradicts' ? new Set(mine.flatMap((f) => [f.decision, f.other])).size : new Set(mine.map((f) => f.decision)).size;
    out.push({ warn: true, text: `⚠️  ${n} decision${n === 1 ? '' : 's'} ${HEAD[kind][n === 1 ? 0 : 1]}:` }, ...mine.map((f) => ({ warn: true, text: `   ${f.says} (${f.id})` })));
  }
  if (kept.length) out.push({ text: `   ✋ ${kept.length} kept as ${kept.length === 1 ? 'it is' : 'they are'}, on purpose (--keep lists them)` });
  if (notCheckable.length) out.push({ text: `   ${notCheckable.length} decision${notCheckable.length === 1 ? ' names' : 's name'} nothing the engine can check, so whether ${notCheckable.length === 1 ? 'it is' : 'they are'} followed is a person's to say` });
  return out;
}

// What agents are told beside a decision: its reason stopped being true, though the decision still stands.
export function markDecisions({ found = [] } = {}) {
  for (const f of found) if (f.kind === 'reason-lapsed') f.decision.lapsed = f.short;
}

// Each decision's own checks, as its card in the control center says them. A contradiction is on both of its decisions.
// → Map(decision → [{ kind, short, says, match, other?: key, where?: [side] }])
export function forDecision({ found = [] } = {}) {
  const out = new Map();
  const put = (d, x) => { if (!out.has(d)) out.set(d, []); out.get(d).push(x); };
  for (const f of found) {
    const base = { kind: f.kind, short: f.short ?? f.what, says: f.what, id: f.id, ...(f.then ? { then: f.then, now: f.now, subject: f.subject } : {}), ...(f.where && Array.isArray(f.where) ? { where: f.where } : {}) };
    put(f.decision, { ...base, ...(f.other ? { other: f.other.key } : {}) });
    if (f.other) put(f.other, { ...base, other: f.decision.key });
  }
  return out;
}
