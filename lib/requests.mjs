// requests.mjs - what teams ask the system for, and what the system's team decided.
//
// A prototype that needs something the system lacks says so (a Missing box, a gap: prototype-pieces.mjs), and the
// check keeps every prototype's gaps (gaps.json). They reached the team only as documentation drafts, text to approve,
// while a gap is a decision to make: build it, use something the system has, or say no. So each need becomes a
// request, one however many prototypes ask for it (its key is the kind and the need, as mergeGaps groups them), with
// who asked and what it uses meanwhile, and the team's decision beside it.
//
// The decisions are the team's, kept in design-system-engine-requests.json (committed): kept out of the system,
// accepted in the product, accepted for now (with a day to look again), or brought into the system. A request brought
// in is Built by itself once no prototype lacks it any more. One kept out is a decision agents are told
// (decisions.mjs), so nobody asks again.
//
// A team's tracker is never talked to: the tie is an exchange. The open requests are written out with their keys
// (.design-system-engine-out/requests/requests.json), and a file of answers the team's own tooling writes is read back
// (design-system-engine-requests.answers.json: each key with its state, the ticket's link, and a reason), so the
// matching against the tracker and the ticket are that tooling's. A request leaves the open list by whichever comes
// first: the tracker closes or declines it, or the checks stop finding the gap.
//
//   requestKey(gap)                         → the key a request keeps however many prototypes ask for it
//   DECISIONS                               → the decisions a request takes, by their key in the file
//   readDecisions(ROOT), readAnswers(ROOT)  → the team's decisions, the tracker's answers (its file, and GitHub's or GitLab's)
//   requestsFrom({ merged, decisions, answers, today }) → the rows, open first
//   decideRequest(ROOT, key, decision, opts) → writes the decision, by the person who gave it
//   exportRequests(ROOT, rows)              → { file, open }: the open requests, for a team's tracker
//   requestLines(rows)                      → the report a terminal prints
//   notePageGaps(ROOT, rel, found, text)    → keeps the gaps the edit check found on a product's page, so Requests
//                                             fills from every way a team works, not only from the prototype check
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { projectPath, OUT_DIR } from './names.mjs';
import { saveDecision } from './decision-home.mjs';

const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
export const requestKey = (g) => `${g?.kind ?? 'component'}|${norm(g?.need)}`;

export const DECISIONS = {
  out: { said: 'kept out of the system', rules: true },
  product: { said: 'accepted in the product', rules: false },
  'for-now': { said: 'accepted for now', rules: false },
  system: { said: 'brought into the system', rules: false },
};

const json = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; } };
export const readDecisions = (ROOT) => json(resolve(ROOT, projectPath(ROOT, 'requests')), {}).requests ?? {};
// The tracker's answers: the team's own file, and what the engine read itself from a GitHub or GitLab project
// (request-issues.mjs, kept in TRACKER_ANSWERS), the team's file first where both answer one key.
export const TRACKER_ANSWERS = join(OUT_DIR, 'requests', 'tracker-answers.json');
export const readAnswers = (ROOT, cfg = {}) => ({ ...(json(join(ROOT, TRACKER_ANSWERS), {}).answers ?? {}), ...(json(resolve(ROOT, cfg.requests?.answers ?? projectPath(ROOT, 'requestAnswers')), {}).answers ?? {}) });

// What the prototypes the project has lack (gaps.json, by prototype). The engine's folder keeps what every draw found,
// a prototype since deleted among them: a request it alone asked for is nobody's now. Where the project has a prototypes
// folder, only the prototypes in it (or with a check kept there) count. → { name: gaps }
export async function gapsNow(ROOT, cfg = {}) {
  let byPrototype = json(join(ROOT, OUT_DIR, 'prototypes', 'gaps.json'), {}).byPrototype ?? {};
  const dir = cfg.prototype?.dir ?? 'prototypes';
  let protoOf = () => null;
  if (existsSync(join(ROOT, dir))) {
    const { prototypeFiles } = await import('./prototype-pages.mjs');
    const files = prototypeFiles(ROOT, { dir });
    const byFile = new Map(Object.entries(files).filter(([, f]) => f.file).map(([n, f]) => [f.file, n]));
    protoOf = (rel) => byFile.get(rel) ?? null;
    byPrototype = Object.fromEntries(Object.entries(byPrototype).filter(([n]) => n in files));
  }
  // The pages the edit check found a gap on, while the page is still there: each asks under its own path, and a
  // prototype's page under the prototype's name, beside what its own check found, so one page is never two askers.
  const out = { ...byPrototype };
  for (const [rel, list] of Object.entries(json(join(ROOT, PAGE_GAPS), {}).byPage ?? {})) {
    if (!list?.length || !existsSync(resolve(ROOT, rel))) continue;
    const at = protoOf(rel) ?? rel;
    out[at] = [...(out[at] ?? []), ...list];
  }
  return out;
}

// The gaps the edit check finds on a product's page (error-or-gap.mjs), kept by page. The edit check reads only the
// lines an edit adds, so a page's list is what it held before, less each need its text no longer has, plus what this
// edit found: a gap leaves when its value leaves the page, as a prototype's does when it stops lacking it.
export const PAGE_GAPS = join(OUT_DIR, 'requests', 'page-gaps.json');
export function notePageGaps(ROOT, rel, found = [], text = '') {
  const file = join(ROOT, PAGE_GAPS);
  const all = json(file, {}).byPage ?? {};
  const had = all[rel] ?? [];
  const now = found.filter((f) => f.ds === 'gap' && f.gap?.need).map((f) => ({ kind: f.gap.kind, need: f.gap.need, closest: null, used: null, note: f.text }));
  if (!had.length && !now.length) return false;
  const kept = had.filter((g) => String(text).includes(g.need) && !now.some((n) => requestKey(n) === requestKey(g)));
  const list = [...kept, ...now];
  if (list.length) all[rel] = list; else delete all[rel];
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ byPage: all }, null, 1) + '\n');
  return true;
}

// What the askers wrote beside a need: why nothing fits, what they looked at, and the style values it lacks.
const DETAIL = ['reasons', 'searched', 'values'];

// merged: the gaps of every prototype as mergeGaps groups them. decisions, answers: by key. today: YYYY-MM-DD.
// answered: key → the decision taken on the need this request is part of (needs.mjs), for one nobody decided here.
// status: new (nobody decided) · decided · look again (accepted for now and its day has come) · built (brought in and no
// prototype lacks it) · closed (the tracker closed or declined it) · merged (the tracker says it is another's duplicate).
export function requestsFrom({ merged = [], decisions = {}, answers = {}, answered = () => null, today = new Date().toISOString().slice(0, 10) } = {}) {
  const rows = new Map();
  for (const g of merged) {
    const key = requestKey(g), was = rows.get(key);
    const asked = [...new Set([...(was?.asked ?? []), ...(g.prototypes ?? [])])];
    rows.set(key, { key, need: was?.need ?? g.need, kind: g.kind ?? 'component', asked, count: asked.length, closest: was?.closest ?? g.closest ?? null, used: was?.used ?? g.used ?? null, ...Object.fromEntries(DETAIL.map((k) => [k, [...new Set([...(was?.[k] ?? []), ...(g[k] ?? [])])]]).filter(([, l]) => l.length)), found: true });
  }
  // A request decided before whose gap no prototype has now: still a row, so a request brought in is seen as Built.
  for (const [key, d] of Object.entries(decisions)) if (!rows.has(key) && d?.need) rows.set(key, { key, need: d.need, kind: d.kind ?? key.split('|')[0], asked: [], count: 0, closest: null, used: null, found: false });
  const out = [];
  for (const r of rows.values()) {
    const a = answers[r.key] ?? null, d = decisions[r.key] ?? (a?.state === 'declined' ? null : answered(r.key));
    const row = { ...r, decision: d?.decision ?? null, why: d?.why ?? null, by: d?.by ?? null, at: d?.at ?? null, lookAgain: d?.lookAgain ?? null, ticket: a?.link ?? null };
    if (a?.state === 'duplicate' && a.of) { row.status = 'merged'; row.of = a.of; }
    else if (a?.state === 'closed' || a?.state === 'declined') { row.status = 'closed'; row.closedBy = a.state; row.reason = a.reason ?? null; }
    else if (!r.found && d?.decision === 'system') row.status = 'built';
    else if (!r.found && !d) continue;                                   // nobody asks any more and nobody decided: gone
    else if (d?.decision === 'for-now' && d.lookAgain && d.lookAgain <= today) row.status = 'look again';
    else row.status = d ? 'decided' : 'new';
    // A request declined in the tracker is a decision too: kept out, with the tracker's reason.
    if (a?.state === 'declined' && !d) { row.decision = 'out'; row.why = a.reason ?? 'declined in the team\'s tracker'; }
    out.push(row);
  }
  const order = { new: 0, 'look again': 1, decided: 2, built: 3, merged: 4, closed: 5 };
  return out.sort((x, y) => order[x.status] - order[y.status] || y.count - x.count || x.need.localeCompare(y.need));
}

// What a decision needs to be one: a known answer, its day when it is only for now, its reason when it keeps a need out.
export function checkDecision(decision, { why = null, lookAgain = null, what = 'a request' } = {}) {
  if (!DECISIONS[decision]) throw new Error(`${what} is decided ${Object.keys(DECISIONS).join(', ')}, not "${decision}"`);
  if (decision === 'for-now' && !lookAgain) throw new Error('accepted for now needs a day to look again (--look-again YYYY-MM-DD)');
  if (decision === 'out' && !why) throw new Error('kept out of the system needs its reason (--why "…"): it is what agents are told');
}

// A decision is a person's: written with their name and the day, kept with the need so the row outlives the gap.
// asks: the need it is part of (needs.mjs), so the other lists read the same answer. through: 'need' when the decision
// was taken on the need itself.
export function decideRequest(ROOT, key, decision, { why = null, by = null, lookAgain = null, need = null, kind = null, asks = null, through = null, at = new Date().toISOString() } = {}) {
  checkDecision(decision, { why, lookAgain });
  const file = resolve(ROOT, projectPath(ROOT, 'requests'));
  const all = json(file, { requests: {} });
  all.requests ??= {};
  all.requests[key] = { decision, ...(why ? { why } : {}), ...(by ? { by } : {}), at: at.slice(0, 10), ...(lookAgain ? { lookAgain } : {}), need: need ?? all.requests[key]?.need ?? key.split('|').slice(1).join('|'), kind: kind ?? all.requests[key]?.kind ?? key.split('|')[0], ...(asks ? { asks } : {}), ...(through ? { through } : {}) };
  // Saved in the intent layer too, as a decision record, and pointed at from here.
  const r = all.requests[key];
  r.record = saveDecision(ROOT, { source: 'request', key, reads: { out: 'Ruled out', system: 'Choice' }[decision] ?? 'Exception',
    title: { out: `${r.need} stays out of the system`, product: `${r.need} stays in the product only`, 'for-now': `${r.need} is accepted for now`, system: `${r.need} comes into the system` }[decision],
    chosen: `${/^[aeiou]/i.test(r.kind) ? 'An' : 'A'} ${r.kind} for "${r.need}": ${DECISIONS[decision]?.said ?? decision}`, ruledOut: decision === 'out' ? [`asking the system for ${r.need}`] : [], why, by, at, until: lookAgain }).file;
  writeFileSync(file, JSON.stringify(all, null, 2) + '\n');
  return { file, decision: all.requests[key] };
}

// The open requests, for whatever bridges them to the team's tracker: the key it answers by, and what a ticket needs.
export function exportRequests(ROOT, rows = []) {
  const open = rows.filter((r) => ['new', 'decided', 'look again'].includes(r.status))
    .map((r) => ({ key: r.key, need: r.need, kind: r.kind, asked: r.asked, count: r.count, closest: r.closest, ...Object.fromEntries(DETAIL.filter((k) => r[k]?.length).map((k) => [k, r[k]])), decision: r.decision, why: r.why, ticket: r.ticket }));
  const file = join(ROOT, OUT_DIR, 'requests', 'requests.json');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ about: 'The open requests to the design system, by key. A tool that bridges them to a tracker writes its answers to design-system-engine-requests.answers.json: { "answers": { "<key>": { "state": "open|closed|declined|duplicate", "link": "<ticket>", "reason": "…", "of": "<key>" } } }.', requests: open }, null, 2) + '\n');
  return { file, open: open.length };
}

const STATUS_SAID = { new: 'New', 'look again': 'Look again', decided: 'Decided', built: 'Built', merged: 'Merged into another', closed: 'Closed' };
export function requestLines(rows = []) {
  if (!rows.length) return ['No requests: no prototype lacks anything the system has to decide.'];
  const out = [`REQUESTS  ${rows.filter((r) => r.status === 'new').length} new · ${rows.filter((r) => ['decided', 'look again'].includes(r.status)).length} decided · ${rows.filter((r) => r.status === 'built').length} built · ${rows.filter((r) => ['closed', 'merged'].includes(r.status)).length} closed`];
  for (const r of rows) {
    const d = r.decision ? ` · ${DECISIONS[r.decision].said}${r.why ? `: ${r.why}` : ''}${r.lookAgain ? ` (look again ${r.lookAgain})` : ''}` : '';
    out.push(`   ${STATUS_SAID[r.status]}  ${r.kind} "${r.need}"${r.count ? `, asked by ${r.count} (${r.asked.slice(0, 3).join(', ')}${r.asked.length > 3 ? ', …' : ''})` : ''}${r.closest ? `, nearest: ${r.closest}` : ''}${d}${r.ticket ? ` · ${r.ticket}` : ''}${r.of ? ` · duplicate of ${r.of}` : ''}${r.reason && r.status === 'closed' ? ` · ${r.reason}` : ''}`);
    out.push(`      key: ${r.key}`);
  }
  return out;
}
