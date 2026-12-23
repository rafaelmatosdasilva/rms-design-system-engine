// needs.mjs - everything the products ask of the system, in one list, the need most of them share first.
// Run from project root:  rms-design-system-engine --needs
//
// Three parts of the engine each find something the system owes its products: the requests (what prototypes and pages
// lack, requests.mjs), the proposals (the same override or detach in two products or more, proposals.mjs) and the
// adoption plans (a value typed by hand with no token, answered Ask the system, adoption-plan.mjs). One need can stand
// in all three. Here each becomes one need, with every product that has it, whether it was seen in its design or its
// code, and in how many places.
//
// Joined only on evidence the engine can name, never on words that sound alike:
//   a value     the same value of the same kind (colour #ff6600, spacing 13px), however it is written. A request whose
//               text does not say what kind of size it is stays on its own.
//   an option   the same component's same property. A request joins only when its words are that component and that
//               property and nothing else ("padding on Button").
//   a detach    the same component taken apart in the screens.
//   a duplicate the team's tracker says one request is another's.
// An override in several products joins a value only when every product sets the same one and the requests or the plans
// already ask for it. Anything else stays apart, and nobody is asked to settle it.
//
// A decision taken on a need answers it in all three lists. It is kept in design-system-engine-requests.json (needs, by
// the need's id), and written on the requests and the proposals that are part of it. One taken on a request, or on the
// proposal that is the whole need, counts for the need too. One on a proposal that only shares the value answers that
// proposal alone, since an option on one component is not the token everybody asked for.
//
// A new source of needs is one more reader that returns entries in the shape below, its own word in SEEN where it is
// seen in neither the design nor the code. Nothing else here changes.
//   entry: { id, what, short, kind, on, product | null, as?, seen, places: [{ file, n }], list, ref, starts }
//     starts: false for what adds to a need already asked and never makes one (a product that has it in fewer places)
//
//   valueNeed(kind, value), requestNeed(gap, components)      → the id, or null when nothing names it
//   requestIds(byAsker, { components, answers })              → { requestKey: id }
//   needsFrom({ entries, decided, parts, today })             → [need], open first, then the most shared
//   decidedNeeds(ROOT, cfg)                                   → { id: { decision, why, by, at, lookAgain, due } }
//   answerProposals(list, decided)                            → the proposals, each undecided one answered by its need
//   projectNeeds(ROOT, cfg)                                   → { needs, unseen }
//   decideNeed(ROOT, need, decision, { why, by, lookAgain })  → writes it in every list
//   needLines(needs), needsMarkdown(needs)

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { projectPath, OUT_DIR } from './names.mjs';
import { colorHex, timeMs } from './css-values.mjs';
import { sizeKind } from './raw-census.mjs';

const CMD = 'rms-design-system-engine';
export const SEEN = { design: 'its design', code: 'its code' };
const LISTS = { requests: 'the requests', proposals: 'the proposals', plans: 'the adoption plans' };
const json = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; } };
const squash = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const uniq = (l) => [...new Set(l)];
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const today0 = () => new Date().toISOString().slice(0, 10);

// ── what names a need ──
const SIZES = new Set(['spacing', 'radius', 'font size', 'breakpoint']);
const px = (v) => { const m = /^(-?\d*\.?\d+)(px|rem|em)$/i.exec(String(v).trim()); return m ? +(Number(m[1]) * (/em$/i.test(m[2]) ? 16 : 1)).toFixed(3) : null; };
const canon = (kind, value) => {
  if (kind === 'colour') return colorHex(value);
  if (SIZES.has(kind)) { const n = px(value); return n == null ? null : `${n}px`; }
  if (kind === 'duration') { const ms = timeMs(value); return ms == null ? null : `${ms}ms`; }
  return String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ') || null;
};
// The id of a value the system has no token for, the same however the value is written, or null when it cannot be read.
export function valueNeed(kind, value) { const v = kind ? canon(kind, value) : null; return v ? `value:${kind}:${v}` : null; }

// The value an override sets, by the kind its property holds as the census counts it (raw-census.mjs).
const overrideValue = (property, value) => valueNeed(colorHex(value) ? 'colour' : sizeKind(property), value);

// The kind of size a request is about, where the check that found it said so: "padding: 13px is not a spacing value of
// the design system", or a utility class ("p-[13px] is outside the theme").
const UTILITY = [[/(?:^|[\s:"'])-?(?:[mp][trblxyse]?|gap(?:-[xy])?|space-[xy])-\[/, 'spacing'], [/(?:^|[\s:"'])rounded(?:-[trblse]{1,2})?-\[/, 'radius'], [/(?:^|[\s:"'])text-\[/, 'font size']];
const saidKind = (note) => { const n = String(note ?? ''); const m = / is not a (spacing value|radius|font size|duration) of the design system/.exec(n); return m ? m[1].replace(' value', '') : UTILITY.find(([re]) => re.test(n))?.[1] ?? null; };

// A property a request may name in words, and the words that say nothing about which.
const PROPERTY = /^(color|background(-color)?|border(-(color|width|radius))?|box-shadow|padding|margin|font-(size|weight|family)|line-height|letter-spacing|opacity|width|height|gap)$/;
const EMPTY = new Set(['a', 'an', 'the', 'of', 'on', 'for', 'in', 's', 'option', 'prop', 'property']);
const words = (t) => String(t ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().replace(/\bcolour\b/g, 'color').split(/[^a-z0-9]+/).filter((w) => w && !EMPTY.has(w));

export const optionNeed = (component, property) => `override:${component}:${property}`;
export const detachNeed = (component) => `detach:${component}`;

// The need a request names: a value, a token by its name, or a component's property. null when its words name nothing
// the engine can hold to another list. components: the system's names.
export function requestNeed(g, components = []) {
  const need = String(g?.need ?? '').trim();
  if (g?.kind === 'token') {
    if (/^--[\w-]+$/.test(need)) return `token:${need}`;
    if (colorHex(need)) return valueNeed('colour', need);
    if (timeMs(need) != null) return valueNeed('duration', need);
    const kind = saidKind(g.note);
    return kind ? valueNeed(kind, need) : null;
  }
  if (g?.kind !== 'option' && g?.kind !== 'component') return null;
  const all = words(need).join(' ');
  for (const c of [...components].sort((a, b) => b.length - a.length)) {
    const name = words(c).join(' ');
    if (!name) continue;
    const rest = all.startsWith(`${name} `) ? all.slice(name.length + 1) : all.endsWith(` ${name}`) ? all.slice(0, -name.length - 1) : null;
    const property = rest?.replace(/ /g, '-');
    if (property && PROPERTY.test(property)) return optionNeed(c, property);
  }
  return null;
}

// Each request's need, by its key. Askers who mean different things by the same words (13px of padding, 13px of a
// corner) leave it with none. A request the tracker calls another's duplicate takes that one's.
export function requestIds(byAsker = {}, { components = [], answers = {}, keyOf } = {}) {
  const said = new Map();
  for (const g of Object.values(byAsker).flatMap((l) => l ?? [])) { const k = keyOf(g); said.set(k, [...(said.get(k) ?? []), requestNeed(g, components)]); }
  const own = Object.fromEntries([...said].map(([k, ids]) => [k, uniq(ids).length === 1 ? ids[0] : null]));
  const at = (k, seen = new Set()) => { const a = answers[k]; if (a?.state !== 'duplicate' || !a.of || seen.has(k)) return own[k] ?? `request:${k}`; seen.add(k); return at(a.of, seen); };
  return Object.fromEntries(uniq([...Object.keys(own), ...Object.keys(answers)]).map((k) => [k, at(k)]));
}

// ── the three lists, each as entries ──
const VALUE_SAID = { colour: 'the colour', spacing: 'the spacing', radius: 'the corner radius', 'font size': 'the font size', duration: 'the duration', 'z-index': 'the layer', shadow: 'the shadow', breakpoint: 'the breakpoint' };
const saidOf = (id) => {
  const [, kind, value] = /^value:([^:]+):(.*)$/s.exec(id) ?? [];
  if (kind) return { kind: 'token', short: `${VALUE_SAID[kind] ?? kind} ${value}`, what: `A token for ${VALUE_SAID[kind] ?? kind} ${value}`, on: `${VALUE_SAID[kind] ?? kind} ${value}` };
  const o = /^override:(.+):([^:]+)$/.exec(id);
  if (o) return { kind: 'option', short: `${o[1]}'s ${o[2]}`, what: `An option for ${o[1]}'s ${o[2]}, or another ${o[2]} for all`, on: `${o[1]}'s ${o[2]}` };
  if (id.startsWith('detach:')) return { kind: 'component', short: `what ${id.slice(7)} lacks`, what: `What ${id.slice(7)} lacks, since designers detach it`, on: `${id.slice(7)} detached` };
  if (id.startsWith('token:')) return { kind: 'token', short: `the token ${id.slice(6)}`, what: `The token ${id.slice(6)}`, on: `the token ${id.slice(6)}` };
  return null;
};
// What the id names wins over the words of the list it came from, so a need reads the same whichever list found it.
const entry = (id, e) => ({ id, starts: true, on: 'the same request', ...e, ...(saidOf(id) ?? {}) });

// rows: requestsFrom's. byAsker: gapsNow's. askerOf(name) → { product | null, seen, file? }.
export function requestEntries(rows = [], { ids = {}, askerOf = () => ({ product: null, seen: 'design' }) } = {}) {
  const out = [];
  for (const r of rows) {
    if (['built', 'closed'].includes(r.status) && r.closedBy !== 'declined') continue;
    const id = ids[r.key] ?? `request:${r.key}`;
    for (const name of r.asked) {
      const { product, seen, file } = askerOf(name);
      out.push(entry(id, { kind: r.kind, short: r.need, what: `${/^[aeiou]/i.test(r.kind) ? 'An' : 'A'} ${r.kind}: ${r.need}`, product, as: name, seen, places: [{ file: file ?? name, n: 1 }], list: 'requests', ref: r.key }));
    }
  }
  return out;
}

// One value every product of a proposal sets, as a need's id, else null.
export function proposalValue(p) {
  if (p.kind !== 'override') return null;
  const ids = uniq((p.seen ?? []).map((s) => overrideValue(p.property, s.value)));
  return ids.length === 1 ? ids[0] : null;
}
const perFile = (list, fileOf) => { const by = new Map(); for (const x of list) by.set(fileOf(x), (by.get(fileOf(x)) ?? 0) + 1); return [...by].map(([file, n]) => ({ file, n })); };
const byProduct = (list) => { const by = new Map(); for (const x of list) by.set(x.product, [...(by.get(x.product) ?? []), x]); return [...by]; };
const lineless = (at) => String(at).replace(/:\d+$/, '');

// list: the proposals. overrides, detaches: every one read, so a product alone with one adds to a need another list
// already asks. asked: the ids of the values the requests and the plans ask for.
export function proposalEntries(list = [], { overrides = [], detaches = [], asked = new Set() } = {}) {
  const out = [], drafted = new Set();
  for (const p of list) {
    if (p.kind !== 'override' && p.kind !== 'detach') continue;   // the way back is the system's question to a product
    const value = proposalValue(p), id = value && asked.has(value) ? value : p.id;
    drafted.add(p.id);
    for (const [product, seen] of byProduct(p.seen)) out.push(entry(id, { product, seen: p.kind === 'detach' ? 'design' : 'code', places: perFile(seen, (s) => (p.kind === 'detach' ? s.at : lineless(s.at))), list: 'proposals', ref: p.id }));
  }
  const alone = (l, idOf, seen, fileOf) => { for (const id of uniq(l.map(idOf))) if (!drafted.has(id)) for (const [product, xs] of byProduct(l.filter((x) => idOf(x) === id))) out.push(entry(id, { product, seen, places: perFile(xs, fileOf), list: 'proposals', ref: null, starts: false })); };
  alone(overrides, (o) => optionNeed(o.component, o.property), 'code', (o) => o.file);
  alone(detaches, (d) => detachNeed(d.component), 'design', (d) => d.screen);
  return out;
}

// plans: [{ product, items }], adoptionPlan's, each value with no token carrying its need's id. A value a product
// types in few places adds to a need another one asks.
export function planEntries(plans = []) {
  return plans.flatMap((p) => (p.items ?? []).filter((i) => i.need).map((i) => entry(i.need, { product: p.product, seen: 'code', places: perFile(i.places, lineless), list: 'plans', ref: p.product, starts: i.asks === true })));
}

// ── one list ──
// parts: { ref: decision } a decision that answers one line and not the need. The places of one file are counted once,
// whichever lists saw them: the most any of them counted there.
export function needsFrom({ entries = [], decided = {}, parts = {}, today = today0() } = {}) {
  const by = new Map();
  for (const e of entries) by.set(e.id, [...(by.get(e.id) ?? []), e]);
  const out = [];
  for (const [id, list] of by) {
    if (!list.some((e) => e.starts)) continue;
    const holders = new Map(), askers = new Map();
    for (const e of list) {
      const into = e.product ? holders : askers, key = squash(e.product ?? e.as);
      const h = into.get(key) ?? { name: e.product ?? e.as, seen: {} };
      const files = (h.seen[e.seen] ??= new Map());
      const mine = (h.from ??= new Map()), list0 = `${e.seen}|${e.list}`;
      for (const p of e.places) { const k = `${list0}|${p.file}`; mine.set(k, (mine.get(k) ?? 0) + p.n); files.set(p.file, Math.max(files.get(p.file) ?? 0, mine.get(k))); }
      into.set(key, h);
    }
    const flat = (m) => [...m.values()].map(({ name, seen }) => ({ name, seen: Object.fromEntries(Object.entries(seen).map(([k, f]) => [k, [...f.values()].reduce((a, b) => a + b, 0)])), at: uniq(Object.values(seen).flatMap((f) => [...f.keys()])) })).map((h) => ({ ...h, places: Object.values(h.seen).reduce((a, b) => a + b, 0) })).sort((a, b) => b.places - a.places || a.name.localeCompare(b.name));
    const products = flat(holders), others = flat(askers);
    const lists = Object.fromEntries(Object.keys(LISTS).map((l) => [l, uniq(list.filter((e) => e.list === l && e.ref).map((e) => e.ref))]));
    const d = decided[id] ?? null;
    const { kind, short, what, on } = list.find((e) => e.starts);
    out.push({ id, kind, short, what, on, products, others, places: [...products, ...others].reduce((a, h) => a + h.places, 0), lists,
      joined: Object.values(lists).flat().length > 1 ? on : null, decision: d,
      parts: lists.proposals.filter((r) => parts[r] && r !== id).map((r) => ({ ref: r, ...parts[r] })),
      research: !d && parts[id]?.verdict === 'research' ? parts[id] : null,
      status: !d ? 'open' : d.lookAgain && d.lookAgain <= today ? 'look again' : 'decided' });
  }
  const order = { 'look again': 0, open: 0, decided: 1 };
  return out.sort((a, b) => order[a.status] - order[b.status] || b.products.length - a.products.length || b.others.length - a.others.length || b.places - a.places || a.id.localeCompare(b.id));
}

// ── decisions ──
const FROM_VERDICT = { accepted: 'system', rejected: 'out', product: 'product', 'for-now': 'for-now' };
const TO_VERDICT = { system: 'accepted', out: 'rejected', product: 'product', 'for-now': 'for-now' };
const asVerdict = (d, id) => ({ verdict: TO_VERDICT[d.decision], ...(d.why ? { reason: d.why } : {}), by: d.by, at: d.at, ...(d.lookAgain ? { lookAgain: d.lookAgain } : {}), need: id });
const pick = (d) => ({ decision: d.decision, why: d.why ?? null, by: d.by ?? null, at: d.at ?? null, lookAgain: d.lookAgain ?? null });
const stored = (ROOT) => json(resolve(ROOT, projectPath(ROOT, 'requests')), {});
export const readNeeds = (ROOT) => stored(ROOT).needs ?? {};
const figmaNames = (ROOT, cfg) => Object.keys(json(resolve(ROOT, cfg.paths?.snapshotStructure ?? 'figma-structure.snapshot.json'), {}).components ?? {}).filter((n) => !n.startsWith('_'));

// Every need somebody decided. The one kept on the need, unless a request that is part of it, or the proposal that is
// the whole of it, was decided by itself since: deciding the need writes over both, so a decision there that does not
// say it came from the need is the later one.
export async function decidedNeeds(ROOT, cfg = {}, { today = today0() } = {}) {
  const rq = await import('./requests.mjs'), pr = await import('./proposals.mjs');
  const file = stored(ROOT), out = Object.fromEntries(Object.entries(file.needs ?? {}).map(([id, d]) => [id, pick(d)]));
  for (const [id, d] of Object.entries(pr.readDecided(ROOT))) if (/^(override|detach):/.test(id) && !d.need && FROM_VERDICT[d.verdict]) out[id] = pick({ ...d, decision: FROM_VERDICT[d.verdict], why: d.reason });
  const answers = rq.readAnswers(ROOT, cfg), decisions = file.requests ?? {};
  const components = figmaNames(ROOT, cfg);
  const ids = requestIds(await rq.gapsNow(ROOT, cfg), { components, answers, keyOf: rq.requestKey });
  for (const [key, a] of Object.entries(answers)) if (a?.state === 'declined' && !decisions[key]) out[ids[key]] = pick({ decision: 'out', why: a.reason ?? 'declined in the team\'s tracker' });
  for (const [key, d] of Object.entries(decisions)) if (d?.decision && d.through !== 'need') out[d.asks ?? ids[key] ?? requestNeed({ kind: d.kind, need: d.need }, components) ?? `request:${key}`] = pick(d);
  for (const d of Object.values(out)) d.due = !!d.lookAgain && d.lookAgain <= today;
  return out;
}

// The proposals, each one nobody decided answered by the need it is part of. A day to look again that has come opens it.
export function answerProposals(list = [], decided = {}, { today = today0() } = {}) {
  return list.map((p) => {
    if (p.decision) return p.decision.lookAgain && p.decision.lookAgain <= today ? { ...p, decision: null } : p;
    const id = decided[p.id] ? p.id : proposalValue(p), d = id ? decided[id] : null;
    return d && !d.due ? { ...p, decision: asVerdict(d, id) } : p;
  });
}

// The requests' own ids and the answers their needs give them, for requestsFrom's answered.
export async function requestAnswers(ROOT, cfg, byAsker) {
  const rq = await import('./requests.mjs');
  const ids = requestIds(byAsker, { components: figmaNames(ROOT, cfg), answers: rq.readAnswers(ROOT, cfg), keyOf: rq.requestKey });
  const decided = await decidedNeeds(ROOT, cfg);
  return { ids, answered: (key) => decided[ids[key]] ?? null };
}

export async function decideNeed(ROOT, need, decision, { why = null, by = null, lookAgain = null, at = new Date().toISOString(), rows = [] } = {}) {
  const rq = await import('./requests.mjs'), pr = await import('./proposals.mjs');
  rq.checkDecision(decision, { why, lookAgain, what: 'a need' });
  if (!by) throw new Error('a decision says who made it (--by "<who>")');
  for (const key of need.lists.requests) { const r = rows.find((x) => x.key === key); rq.decideRequest(ROOT, key, decision, { why, by, lookAgain, at, need: r?.need ?? null, kind: r?.kind ?? null, asks: need.id, through: 'need' }); }
  // A proposal a person answered by itself keeps that answer.
  const alone = new Set((need.parts ?? []).map((p) => p.ref));
  for (const id of need.lists.proposals) if (!alone.has(id)) pr.recordDecision(ROOT, id, { verdict: TO_VERDICT[decision], reason: why, by, at, lookAgain, need: need.id });
  const file = resolve(ROOT, projectPath(ROOT, 'requests')), all = stored(ROOT);
  all.requests ??= {};
  all.needs ??= {};
  const d = all.needs[need.id] = { decision, ...(why ? { why } : {}), by, at, ...(lookAgain ? { lookAgain } : {}), need: need.short, kind: need.kind };
  // A need with a request is saved as that request's record. One with none has a record of its own.
  if (!need.lists.requests.length) {
    const { saveDecision } = await import('./decision-home.mjs');
    const s = need.short, title = { out: `${s} stays out of the system`, product: `${s} stays in the products only`, 'for-now': `${s} is accepted for now`, system: `${s} comes into the system` }[decision];
    d.record = saveDecision(ROOT, { source: 'request', key: need.id, reads: { out: 'Ruled out', system: 'Choice' }[decision] ?? 'Exception', title: title[0].toUpperCase() + title.slice(1), chosen: `${need.what}: ${rq.DECISIONS[decision].said}`, ruledOut: decision === 'out' ? [`asking the system for ${s}`] : [], why, by, at, until: lookAgain }).file;
  }
  writeFileSync(file, JSON.stringify(all, null, 2) + '\n');
  return { file, decision: d };
}

// The decisions taken on a need no request is part of, as the decisions log reads a request's (decisions.mjs).
export function needsAsRequests(file = {}) {
  const told = new Set(Object.values(file.requests ?? {}).filter((r) => r.through === 'need').map((r) => r.asks));
  return Object.fromEntries(Object.entries(file.needs ?? {}).filter(([id]) => !told.has(id) && !Object.values(file.requests ?? {}).some((r) => r.asks === id)));
}

// ── the whole reading ──
export async function projectNeeds(ROOT, cfg = {}) {
  const rq = await import('./requests.mjs'), pr = await import('./proposals.mjs'), ap = await import('./adoption-plan.mjs');
  const { mergeGaps } = await import('./prototype-pieces.mjs'), { prototypeFiles } = await import('./prototype-pages.mjs'), { productResolver } = await import('./usage-map.mjs');
  const byAsker = await rq.gapsNow(ROOT, cfg);
  const { ids, answered } = await requestAnswers(ROOT, cfg, byAsker);
  const rows = rq.requestsFrom({ merged: mergeGaps(byAsker), decisions: rq.readDecisions(ROOT), answers: rq.readAnswers(ROOT, cfg), answered });
  const protos = prototypeFiles(ROOT, { dir: cfg.prototype?.dir ?? 'prototypes' }), productOf = productResolver(ROOT, cfg);
  const pages = new Set(Object.keys(json(join(ROOT, rq.PAGE_GAPS), {}).byPage ?? {}));
  const askerOf = (name) => (!protos[name] && pages.has(name) && existsSync(resolve(ROOT, name)) ? { product: productOf(resolve(ROOT, name)), seen: 'code', file: name } : { product: protos[name]?.product ?? null, seen: 'design' });
  const inputs = await ap.readPlanInputs(ROOT, cfg, OUT_DIR);
  const plans = inputs.products.map((p) => ({ product: (p.dir && productOf(p.dir)) || p.name, items: ap.adoptionPlan({ product: p.name, departure: p.departure, census: p.census }).items }));
  const unseen = [...inputs.unseen, ...inputs.products.filter((p) => !p.census).map((p) => `${p.name}'s styles`)];
  let read = { list: [], overrides: [], detaches: [], screensRead: true };
  if (cfg.proposals !== false) read = await pr.projectProposals(ROOT, cfg);
  if (!read.screensRead) unseen.push(`detaches in Figma (${CMD} --figma-screens captures the screens)`);
  const first = [...requestEntries(rows, { ids, askerOf }), ...planEntries(plans)];
  const entries = [...first, ...proposalEntries(read.list, { ...read, asked: new Set(first.filter((e) => e.starts).map((e) => e.id)) })];
  const parts = Object.fromEntries(Object.entries(pr.readDecided(ROOT)).filter(([, d]) => !d.need));
  return { needs: needsFrom({ entries, decided: await decidedNeeds(ROOT, cfg), parts }), rows, unseen };
}

// ── said ──
const seenSaid = (h) => Object.entries(h.seen).sort(([, a], [, b]) => b - a).map(([k, n]) => `${plural(n, 'place')} in ${SEEN[k] ?? k}`).join(', ');
const decidedSaid = (d, DECISIONS) => `${DECISIONS[d.decision]?.said ?? d.decision}${d.by ? ` by ${d.by}` : ''}${d.at ? ` on ${String(d.at).slice(0, 10)}` : ''}${d.lookAgain ? ` (look again ${d.lookAgain})` : ''}${d.why ? `: ${d.why}` : ''}`;
const whereSaid = (n) => Object.entries(n.lists).filter(([, r]) => r.length).map(([l, r]) => `${LISTS[l]} (${r.join(' · ')})`).join(', ');
const PART = { accepted: 'accepted', rejected: 'rejected', research: 'asked for research' };

export function needLines(needs = [], { DECISIONS = {}, most = 12 } = {}) {
  if (!needs.length) return ['✓ The products ask nothing of the system: no request, no workaround two of them share, no value they repeat with no token.'];
  const open = needs.filter((n) => n.status !== 'decided'), done = needs.filter((n) => n.status === 'decided');
  const out = [`NEEDS  ${open.length} open · ${done.length} decided, the need most products share first`];
  open.slice(0, most).forEach((n, i) => {
    out.push(`   ${i + 1}. ${n.what} (${n.products.length ? plural(n.products.length, 'product') : 'no product named'}, ${plural(n.places, 'place')})${n.status === 'look again' ? ' · its day to look again has come' : ''}`);
    for (const h of n.products) out.push(`      · ${h.name}: ${seenSaid(h)}`);
    if (n.others.length) out.push(`      · with no product named: ${n.others.slice(0, 4).map((o) => o.name).join(' · ')}${n.others.length > 4 ? ` · and ${n.others.length - 4} more` : ''}`);
    out.push(`      Found in ${whereSaid(n)}${n.joined ? `, one need because each is about ${n.joined}` : ''}`);
    if (n.research) out.push(`      Research asked for by ${n.research.by}`);
    for (const p of n.parts) out.push(`      ${p.ref} on its own: ${PART[p.verdict] ?? p.verdict}${p.by ? ` by ${p.by}` : ''}${p.reason ? `: ${p.reason}` : ''}`);
    out.push(`      id: ${n.id}`);
  });
  if (open.length > most) out.push(`   and ${open.length - most} more in the file`);
  for (const n of done.slice(0, most)) out.push(`   Decided  ${n.short}: ${decidedSaid(n.decision, DECISIONS)}`);
  if (done.length > most) out.push(`   and ${done.length - most} more decided in the file`);
  return out;
}

export function needsMarkdown(needs = [], { DECISIONS = {}, at = null, unseen = [] } = {}) {
  const out = ['# What the products ask of the system', '', `One entry a need, the one most products share first${at ? ` (${at})` : ''}. It gathers the requests, the proposals and the adoption plans, and a decision taken on a need answers it in all three.`, ''];
  for (const n of needs) {
    out.push(`## ${n.what}`, '');
    if (n.decision) out.push(`**${n.status === 'look again' ? 'Look again: ' : ''}${decidedSaid(n.decision, DECISIONS)}**`, '');
    for (const h of n.products) out.push(`- ${h.name}: ${seenSaid(h)}`, ...h.at.map((f) => `  - \`${f}\``));
    for (const o of n.others) out.push(`- ${o.name}, no product named`);
    out.push('', `Found in ${whereSaid(n)}${n.joined ? `. One need because each is about ${n.joined}` : ''}.`, '');
    for (const p of n.parts) out.push(`${p.ref} on its own: ${PART[p.verdict] ?? p.verdict}${p.reason ? `, because ${p.reason}` : ''}.`, '');
    out.push(`Decide it: \`${CMD} --need "${n.id}" --decide out|product|for-now|system --by "<who>"\``, '');
  }
  if (unseen.length) out.push('## Not seen', '', ...unseen.map((u) => `- ${u}`), '');
  return out.join('\n');
}
