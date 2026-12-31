// replacement-gaps.mjs - what a retired component's replacement cannot do yet, said before a product is asked to move.
// Run from project root:  rms-design-system-engine --replacement-gaps [<component>] [--json]
//
// A component that is retired names what replaces it (its contract's status). Here the two contracts are set side by
// side: each option, value, slot, event and state of the old one is the same in the new one, renamed, or not there.
// Then every use in the products is held to that (replacement-patch.mjs): one whose every part has an equivalent gets a
// patch, and the others are listed with the part that holds them back, the one most uses wait on first.
//
// Only the same name is taken for the same thing. Two that merely sound alike are a question for the team, with the
// place its answer goes: contract.authored.json, components.<the retired one>.equivalents:
//
//   "equivalents": {
//     "options": { "kind": { "to": "tone", "values": { "ghost": "quiet" } },      its name there, and what a value becomes
//                  "primary": { "values": { "true": { "tone": "strong" } } },     a value that is another option there
//                  "dense": null,                                                 nothing does this there
//                  "legacy": { "drop": true },                                    nothing does, and a use may lose it
//                  "wide": { "to": null, "instead": "Put it in a full-width row" } },
//     "slots": { "header": "top" }, "events": { "close": "dismiss" }, "states": { "busy": "loading" },
//     "needs": { "label": "Details" }                                             what the new one asks for and the old never had
//   }
//
//   partsOf(contract)                    → { code, options, slots, events, states } a contract's parts, by the code's names
//   compareContracts(old, next, answers) → { parts: [{ kind, name, state, to?, why?, … }], needs, wrong }
//   replacementGaps(ROOT, cfg)           → { pairs: [{ from, to, parts, uses, holds, … }], noReplacement, patches }
//   gapsLines(result), gapsMarkdown(result), answersStub(pair)
//
// The same contracts and code give the same answer every time. It writes nothing outside the hand-back folder: a patch
// is for a person to apply.
import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { join, resolve, relative, basename, dirname } from 'node:path';
import { slashed } from './shown-path.mjs';
import { rootOf } from './migrations.mjs';
import { linesDiff } from './rename-sweep.mjs';
import { readUses, applySplices } from './replacement-patch.mjs';

// What `--help` says of it (help.mjs).
export const GAPS_HELP = `rms-design-system-engine --replacement-gaps [<component>] [--json]   # what a retired component's replacement cannot do yet: each option, slot, event and state of the two side by side, a patch for every use that can move, and what holds the others back`;

const fold = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

// ── A contract's parts ──────────────────────────────────────────────────────────
// What kind of value an option takes: a list, a yes or no, a number, words, or its type as written. null: not read.
export function kindOf(o) {
  if (o?.options?.length) return o.options.every((x) => /^(true|false)$/i.test(String(x))) ? 'yes or no' : 'list';
  const t = String(o?.type ?? '').trim();
  if (/^bool(ean)?$/i.test(t) || typeof o?.default === 'boolean') return 'yes or no';
  if (/^number$/i.test(t) || (!t && typeof o?.default === 'number')) return 'number';
  if (/^string$/i.test(t) || (!t && typeof o?.default === 'string')) return 'words';
  return t || null;
}

export function partsOf(contract) {
  const options = new Map(), slots = new Map(), events = new Map(), states = new Map();
  for (const p of contract?.props ?? []) { const b = p.bindings?.code; if (b?.prop && !b.key) options.set(b.prop, { ...b, name: b.prop }); }
  for (const p of contract?.codeOnly ?? []) if (p?.name && !options.has(p.name)) options.set(p.name, p);
  for (const e of contract?.events ?? []) if (e?.name) { events.set(e.name, { ...e, ...(options.get(e.name)?.required ? { required: true } : {}) }); options.delete(e.name); }
  // React's children is the content placed inside it, and an option that takes content is a place of its own.
  for (const s of contract?.codeSlots ?? []) {
    if (!s?.name) continue;
    const name = s.name === 'children' ? 'default' : s.name, o = options.get(s.name);
    slots.set(name, { ...slots.get(name), ...s, name, ...(o ? { asOption: true } : {}), ...(o?.required ? { required: true } : {}) });
    options.delete(s.name);
  }
  for (const s of contract?.states ?? []) if (s?.name) states.set(s.name, s);
  return { code: !!(options.size || slots.size || events.size), options, slots, events, states, propList: contract?.propList ?? null, neverTogether: contract?.neverTogether ?? [] };
}

// ── The two side by side ────────────────────────────────────────────────────────
const isObject = (x) => x && typeof x === 'object' && !Array.isArray(x);
// An answer as the team wrote it, a bare name or null among them. undefined: nobody answered ("?" is no answer).
function answerOf(answers, group, name) {
  const at = [group, 'options', 'slots', 'events', 'states'].find((g) => answers?.[g] && Object.hasOwn(answers[g], name));
  if (!at) return undefined;
  const a = answers[at][name];
  if (a === '?' || a?.to === '?') return isObject(a) && (a.values || a.instead) ? { ...a, to: undefined } : undefined;
  return isObject(a) ? a : { to: a };
}
const plain = (v) => (v === undefined || v === null || v === '' ? null : v);

// One option of the old against the one it is in the new. confirmed: the team said it is that one.
function optionPair(o, n, ans, confirmed) {
  const was = kindOf(o), is = kindOf(n), said = isObject(ans?.values) ? ans.values : {};
  const taken = (n?.options ?? []).map(String), open = Array.isArray(n?.open) && n.open.length > 0;
  // What a value becomes: { same } | { write: { option: value } } | { none | ask: why }
  const becomes = (v) => {
    const s = String(v);
    if (Object.hasOwn(said, s)) {
      const to = said[s];
      if (to === null) return { none: `nothing in the new one does ${o.name} ${JSON.stringify(s)}` };
      if (to === '?') return { ask: `what ${o.name} ${JSON.stringify(s)} is there` };
      if (isObject(to)) return { write: to };
      if (!n) return { ask: `the answer gives ${o.name} ${JSON.stringify(s)} a value and no option it belongs to` };
      if (is === 'list' && !open && !taken.includes(String(to))) return { ask: `the answer says ${n.name} ${JSON.stringify(String(to))}, which it does not take` };
      return n.name === o.name && String(to) === s ? { same: true } : { write: { [n.name]: to } };
    }
    // A yes or no written as the no it already is without it: nothing to write.
    if (!n && was === 'yes or no' && s === 'false' && !o.default) return { write: {} };
    if (!n) return { ask: `what ${o.name} ${JSON.stringify(s)} is there` };
    if (is === 'list') {
      if (taken.includes(s)) return { same: true };
      const free = taken.filter((x) => !(o.options ?? []).map(String).includes(x) && !Object.values(said).map(String).includes(x));
      return free.length || open ? { ask: `${n.name} has no ${JSON.stringify(s)}${free.length ? `, and has ${list(free.map((x) => JSON.stringify(x)))}` : ''}` } : { none: `${n.name} has no ${JSON.stringify(s)}` };
    }
    if (is === 'yes or no' && !/^(true|false)$/.test(s)) return { ask: `${n.name} is a yes or no there, and this is ${JSON.stringify(s)}` };
    return { same: true };
  };
  const values = (was === 'yes or no' ? ['true', 'false'] : was === 'list' ? o.options.map(String) : []).map((v) => [v, becomes(v)]);
  const remapped = Object.keys(said).length > 0;
  // A value nobody can see in the code still goes across when every one it can be is the same there.
  const carries = !!n && !remapped && (was === 'list' ? !o.open?.length || is === 'words' || open ? values.every(([, b]) => b.same) : false : was === is || (confirmed && is !== 'list' && is !== 'yes or no'));
  return { becomes, values, carries };
}

// What a use that leaves the option out has to write, so it stays as it was. → {} | { write } | { ask }
function leftOutOf(o, n, ans, becomes) {
  if (ans && Object.hasOwn(ans, 'leftOut')) return ans.leftOut === null ? {} : ans.leftOut === '?' ? { ask: `what to write where ${o.name} is left out` } : { write: { [n?.name ?? o.name]: ans.leftOut } };
  if (!n) return {};
  const boolean = kindOf(o) === 'yes or no', was = plain(o.default ?? (o.defaultExpression ? undefined : boolean ? false : null)), is = plain(n.default ?? (n.defaultExpression ? undefined : kindOf(n) === 'yes or no' ? false : null));
  if (o.defaultExpression || n.defaultExpression) return o.defaultExpression === n.defaultExpression && was === is ? {} : { ask: `whether ${o.name} left out is the same there: its default is worked out in the code` };
  if (was === null) return is === null ? {} : { ask: `what ${n.name} is where ${o.name} was left out: the new one takes ${JSON.stringify(is)}, the old one had no default` };
  const b = becomes(was);
  if (b.none || b.ask) return { ask: b.none ?? b.ask, value: String(was) };
  const write = b.same ? { [n.name]: was } : b.write;
  if (Object.keys(write).length === 1 && Object.hasOwn(write, n.name) && String(write[n.name]) === String(is)) return {};
  return { write };
}

// old, next: partsOf. answers: the team's (contract.authored.json, equivalents).
export function compareContracts(old, next, answers = {}) {
  const parts = [], wrong = [], paired = { options: new Set(), slots: new Set(), events: new Set(), states: new Set() };
  const GROUPS = [['options', 'option'], ['slots', 'slot'], ['events', 'event'], ['states', 'state']];
  const all = (c, name) => c.options.has(name) || c.slots.has(name) || c.events.has(name) || c.states.has(name);
  for (const [g, one] of GROUPS) for (const k of Object.keys(answers?.[g] ?? {})) if (!all(old, k)) wrong.push(`${g}.${k}: the old one has no such ${one}`);
  for (const k of Object.keys(answers?.needs ?? {})) if (!next.options.has(k)) wrong.push(`needs.${k}: the new one has no such option`);
  // First what each is paired with, so what is left over in the new one is known when a question is asked.
  const target = (g, name) => {
    const ans = answerOf(answers, g, name), said = typeof ans?.to === 'string';
    if (said) return { ans, to: next[g].has(ans.to) ? ans.to : null, missing: next[g].has(ans.to) ? null : ans.to, confirmed: true };
    return { ans, to: ans && ans.to === null ? null : next[g].has(name) ? name : null, confirmed: false };
  };
  const targets = new Map();
  for (const [g] of GROUPS) for (const name of old[g].keys()) { const t = target(g, name); targets.set(`${g} ${name}`, t); if (t.to) paired[g].add(t.to); }
  // An event that only says an option changed goes where its option goes (update:open, openChange).
  const optionOf = (name) => { const base = /^update:(.+)$/.exec(name)?.[1] ?? /^(.+)Change$/.exec(name)?.[1]; return base && old.options.has(base) ? base : null; };
  for (const [g, kind] of GROUPS) for (const [name, o] of old[g]) {
    const t = targets.get(`${g} ${name}`), { ans } = t, free = [...next[g].keys()].filter((n) => !paired[g].has(n));
    const part = { kind, name, ...(ans?.instead ? { instead: ans.instead } : {}) };
    parts.push(part);
    // A state that is an option's follows it, and is written at a use as that option.
    const axis = kind === 'state' ? [...old.options.keys()].find((k) => fold(k) === fold(name.split('=')[0])) : null;
    if (axis && !ans) { const via = parts.find((p) => p.kind === 'option' && p.name === axis); Object.assign(part, { state: via.state, follows: axis, ...(via.to ? { to: via.to } : {}), ...(via.why ? { why: via.why } : {}) }); continue; }
    if (ans?.drop) { Object.assign(part, { state: 'dropped' }); continue; }
    if (t.missing) { Object.assign(part, { state: 'question', why: `the answer says ${t.missing}, and the new one has no such ${kind}` }); continue; }
    if (kind === 'event' && !t.to && !ans && optionOf(name)) {
      const base = optionOf(name), to = targets.get(`options ${base}`).to, follows = to && (name.startsWith('update:') ? `update:${to}` : `${to}Change`);
      if (follows && next.events.has(follows)) { paired.events.add(follows); Object.assign(part, { state: 'renamed', to: follows, follows: base }); continue; }
    }
    if (ans && ans.to === null && !ans.values) { Object.assign(part, { state: 'none', why: 'the team says nothing there does this' }); continue; }
    if (!t.to && !ans?.values) {
      Object.assign(part, free.length ? { state: 'question', why: `the new one has no ${kind} of this name`, free } : { state: 'none', why: `the new one has no ${kind} of this name, and none left over that could be it` });
      continue;
    }
    const n = t.to ? next[g].get(t.to) : null;
    Object.assign(part, { state: t.to === name ? 'same' : 'renamed', ...(t.to ? { to: t.to } : {}) });
    if (kind === 'option') {
      const was = kindOf(o), is = n ? kindOf(n) : null;
      if (n && !t.confirmed && was !== is) { Object.assign(part, { state: 'question', why: was && is ? `the same name takes ${takes(o)} in the old one and ${takes(n)} in the new one` : `the same name, and what it takes in the ${was ? 'new' : 'old'} one could not be read` }); continue; }
      const { becomes, values, carries } = optionPair(o, n, ans, t.confirmed), leftOut = leftOutOf(o, n, ans, becomes);
      const off = values.filter(([, b]) => !b.same).map(([value, b]) => ({ value, ...(b.write ? { state: 'renamed', write: b.write } : b.none ? { state: 'none', why: b.none } : { state: 'question', why: b.ask }) }));
      Object.assign(part, { becomes, carries, leftOut, ...(off.length ? { values: off } : {}) });
      if (leftOut.ask && !leftOut.value) part.asksLeftOut = leftOut.ask;
    } else if (kind === 'event') {
      const gone = (o.payload ?? []).length && JSON.stringify(o.payload) !== JSON.stringify(n.payload ?? []) && !t.confirmed;
      if (gone) Object.assign(part, { state: 'question', why: `it hands on ${list(o.payload)}, and the new one ${n.payload?.length ? `hands on ${list(n.payload)}` : 'is not read to hand on anything'}` });
    } else if (kind === 'slot') {
      const gone = (o.props ?? []).filter((p) => !(n.props ?? []).includes(p));
      if (gone.length) part.notHanded = gone;
    }
  }
  // What the new one asks for: an option, a slot or an event it must be given.
  const needs = [...next.options.values()].filter((n) => n.required && n.default == null && !n.defaultExpression).map((n) => ({ name: n.name, ...(answers?.needs && Object.hasOwn(answers.needs, n.name) && answers.needs[n.name] !== '?' ? { write: answers.needs[n.name] } : {}) }))
    .concat([...next.slots.values(), ...next.events.values()].filter((n) => n.required).map((n) => ({ name: n.name, content: true })));
  return { parts, needs, wrong };
}
const takes = (o) => { const k = kindOf(o); return k === 'list' ? `one of ${o.options.join(', ')}` : k === 'yes or no' ? 'a yes or no' : k === 'number' ? 'a number' : k ?? 'something not read'; };

// ── The project ─────────────────────────────────────────────────────────────────
const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };

// The retired components, each with the one that replaces it. authored first, as its status is read everywhere.
export function retiredPairs(contracts, authored = {}) {
  const find = (n) => Object.keys(contracts).find((k) => k === n) ?? Object.keys(contracts).find((k) => fold(k) === fold(n)) ?? null;
  const statusOf = (name) => {
    const a = authored[name] ?? authored[Object.keys(authored).find((k) => fold(k) === fold(name))] ?? {}, st = isObject(a.status) ? a.status : { state: a.status };
    const c = contracts[name]?.status ?? {}, by = st.supersededBy ?? a.supersededBy ?? c.supersededBy ?? null;
    return { state: st.state ?? (st.supersededBy ?? a.supersededBy ? 'deprecated' : c.state) ?? null, by };
  };
  return Object.keys(contracts).sort().filter((n) => statusOf(n).state === 'deprecated').map((from) => {
    const by = statusOf(from).by, to = by ? find(by) : null;
    return { from, named: by, to, ...(to && statusOf(to).state === 'deprecated' ? { retiredToo: true } : {}) };
  });
}

export async function replacementGaps(ROOT, cfg = {}, { only = null } = {}) {
  const dir = resolve(ROOT, cfg.contracts?.out ?? 'contracts'), contracts = {};
  if (existsSync(dir)) for (const f of readdirSync(dir).sort()) if (f.endsWith('.contract.json')) { const c = readJson(join(dir, f)); if (c) contracts[f.replace(/\.contract\.json$/, '')] = c; }
  if (!Object.keys(contracts).length) return { contracts: 0, pairs: [], noReplacement: [], patches: [] };
  const authored = readJson(resolve(ROOT, cfg.contracts?.authored ?? 'contract.authored.json'))?.components ?? {};
  const entryOf = (name) => authored[name] ?? authored[Object.keys(authored).find((k) => fold(k) === fold(name))] ?? {};
  const every = retiredPairs(contracts, authored), found = only ? every.filter((p) => fold(p.from) === fold(only)) : every;
  const out = { contracts: Object.keys(contracts).length, known: Object.keys(contracts), pairs: [], noReplacement: found.filter((p) => !p.to).map((p) => ({ name: p.from, named: p.named })), patches: [] };
  const todo = found.filter((p) => p.to);
  if (!todo.length) return out;
  const { codeComponents } = await import('./component-source.mjs'), { importLinker } = await import('./import-uses.mjs');
  const { productResolver } = await import('./usage-map.mjs'), { sourceFiles } = await import('./code-roots.mjs'), { loadLocator } = await import('./component-locator.mjs');
  const definedIn = Object.fromEntries(codeComponents(ROOT, cfg).map((k) => [k.name, slashed(relative(ROOT, resolve(ROOT, k.file)))]));
  const systemFiles = Object.values(definedIn), productOf = productResolver(ROOT, cfg, { systemFiles });
  const linker = importLinker(ROOT, cfg, { systemFiles, definedIn, productOf });
  const locator = await loadLocator(ROOT, cfg).catch(() => null);
  const files = sourceFiles(ROOT, cfg).sort((a, b) => (a.file < b.file ? -1 : 1));
  const byProduct = (file) => productOf(resolve(ROOT, file)) ?? (rootOf(file) === '.' ? 'This system' : basename(rootOf(file)));
  const splices = new Map();
  for (const p of todo) {
    const old = partsOf(contracts[p.from]), next = partsOf(contracts[p.to]), answers = entryOf(p.from).equivalents ?? {};
    const pair = { from: p.from, to: p.to, ...(p.retiredToo ? { retiredToo: true } : {}) };
    out.pairs.push(pair);
    // A contract with no code half says nothing a product writes: nothing is compared, rather than everything missing.
    const blind = [[p.from, old], [p.to, next]].filter(([, c]) => !c.code).map(([n]) => n);
    if (blind.length) { Object.assign(pair, { unread: blind, parts: [], needs: [], wrong: [], uses: { ready: [], held: [], person: [] }, holds: [] }); continue; }
    Object.assign(pair, compareContracts(old, next, answers));
    let cls = null; try { cls = locator?.classFor(p.from) ?? null; } catch { /* no class known */ }
    const read = readUses({ from: p.from, to: p.to, old, next, ...pair }, { ROOT, files, linker, definedIn, cls });
    const stay = p.retiredToo;
    for (const u of [...read.ready, ...read.held, ...read.person]) u.product = byProduct(u.file);
    pair.uses = { ready: read.ready, held: read.held, person: read.person };
    if (!stay) for (const [file, s] of read.splices) splices.set(file, [...(splices.get(file) ?? []), ...s]);
    // What holds uses back, the one most of them wait on first.
    const by = new Map();
    for (const u of read.held) for (const h of u.by) { const k = `${h.kind} ${h.name} ${h.value ?? ''}`; if (!by.has(k)) by.set(k, { ...h, uses: [] }); by.get(k).uses.push({ file: u.file, line: u.line, product: u.product, ...(u.by.length === 1 ? { alone: true } : {}) }); }
    pair.holds = [...by.values()].sort((a, b) => b.uses.length - a.uses.length || (`${a.kind} ${a.name} ${a.value ?? ''}` < `${b.kind} ${b.name} ${b.value ?? ''}` ? -1 : 1));
  }
  // One patch per folder a patch is applied in: the system's own, then each product's beside it.
  const roots = new Map();
  for (const f of files) {
    if (!splices.has(f.file)) continue;
    const entry = applySplices(f.text, splices.get(f.file)), root = rootOf(f.file);
    if (!roots.has(root)) roots.set(root, new Map());
    roots.get(root).set(root === '.' ? f.file : f.file.slice(root.length + 1), entry);
  }
  out.patches = [...roots].map(([root, map]) => ({ root, diff: linesDiff(map), files: map.size }));
  return out;
}

// The patches and the list, in the hand-back folder: only what is still open stands there. Each patch is tried in its
// own folder first (patch-proof.mjs), and one that does not apply is said and not written. → the lines a run says of it
export async function writeGaps(ROOT, result, dir) {
  const said = [], at = join(ROOT, dir);
  if (existsSync(at)) for (const f of readdirSync(at)) if (/^replacements(-[\w.-]+)?\.(md|diff)$/.test(f)) unlinkSync(join(at, f));
  if (!result.pairs.length) return said;
  mkdirSync(at, { recursive: true });
  const { offered } = await import('./patch-proof.mjs');
  for (const p of result.patches) {
    const file = slashed(join(dir, p.root === '.' ? 'replacements.diff' : `replacements-${basename(p.root)}.diff`));
    const o = offered(resolve(ROOT, p.root), p.diff, { what: file });
    if (o.line) said.push(o.line);
    if (o.offer) { p.file = file; writeFileSync(join(ROOT, file), p.diff); }
  }
  writeFileSync(join(at, 'replacements.md'), gapsMarkdown(result));
  result.file = slashed(join(dir, 'replacements.md'));
  return said;
}

// ── What a person reads ─────────────────────────────────────────────────────────
const value = (v) => (typeof v === 'string' ? `"${v}"` : String(v));
const writeText = (w) => (!Object.keys(w).length ? 'as nothing' : Object.entries(w).map(([k, v]) => `${k} ${value(v)}`).join(' and '));
const partName = (p) => (p.kind === 'slot' && p.name === 'default' ? 'the content inside it' : `the ${p.kind} ${p.name}`);
const holdName = (h) => (h.kind === 'needs' ? `${h.name}, which the new one asks for` : `${partName(h)}${h.value != null ? ` ${value(h.value)}` : ''}`);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const place = (u) => `${u.file}:${u.line}`;

// The questions of a pair as the team would write their answers, "?" where the answer goes. null when none is open.
export function answersStub(pair) {
  const out = {};
  const put = (g, k, v) => { (out[g] ??= {})[k] = v; };
  for (const p of pair.parts) {
    if (p.follows) continue;
    const g = `${p.kind}s`;
    if (p.state === 'question') { put(g, p.name, '?'); continue; }
    const open = (p.values ?? []).filter((v) => v.state === 'question');
    if (open.length || p.asksLeftOut) put(g, p.name, { ...(p.to ? { to: p.to } : {}), ...(open.length ? { values: Object.fromEntries(open.map((v) => [v.value, '?'])) } : {}), ...(p.asksLeftOut ? { leftOut: '?' } : {}) });
  }
  for (const h of pair.holds) if (h.kind === 'needs' && !h.content) put('needs', h.name, '?');
  return Object.keys(out).length ? { components: { [pair.from]: { equivalents: out } } } : null;
}
const openCount = (pair) => { const s = answersStub(pair)?.components[pair.from].equivalents ?? {}; return Object.values(s).reduce((k, g) => k + Object.keys(g).length, 0); };

function partLine(p) {
  const name = `\`${p.name}\``, extra = p.instead ? ` Do without it: ${p.instead}` : '';
  const more = [...(p.values ?? []).map((v) => `\`${v.value}\` ${v.state === 'renamed' ? `is written ${writeText(v.write)}` : `${v.state === 'none' ? 'has no equivalent' : 'is a question'}: ${v.why}`}`),
    ...(p.leftOut?.write ? [`left out, it is written ${writeText(p.leftOut.write)}, so it stays as it was`] : []), ...(p.asksLeftOut ? [`a question: ${p.asksLeftOut}`] : []),
    ...(p.notHanded ? [`it does not hand its content ${list(p.notHanded)}`] : [])];
  const head = p.state === 'same' ? `${name}: the same` : p.state === 'renamed' ? (p.to ? `${name}: called \`${p.to}\`` : `${name}: written another way`) : p.state === 'dropped' ? `${name}: goes, the team says a use may lose it`
    : p.state === 'none' ? `${name}: no equivalent, ${p.why}` : `${name}: a question, ${p.why}${p.free?.length ? `. Left over there: ${p.free.slice(0, 8).map((x) => `\`${x}\``).join(', ')}${p.free.length > 8 ? ` and ${p.free.length - 8} more` : ''}` : ''}`;
  return `- ${head}${p.follows && p.state !== 'same' ? ` (it follows \`${p.follows}\`)` : ''}.${extra}${more.length ? `\n${more.map((m) => `  - ${m}.`).join('\n')}` : ''}`;
}

function pairMarkdown(pair) {
  const out = [`## ${pair.from}, replaced by ${pair.to}`, ''];
  if (pair.unread) return [...out, `Not compared: the contract of ${list(pair.unread)} holds nothing read from its code. Run the full check with its code in place, then ask again.`, ''];
  const { ready, held, person } = pair.uses, all = ready.length + held.length + person.length;
  if (pair.retiredToo) out.push(`${pair.to} is being retired too, so no patch is written: name the component that comes after it.`, '');
  out.push(all ? `${count(all, 'use')}: ${ready.length} can move${pair.retiredToo ? '' : ' with the patch'}, ${held.length} held back, ${person.length} for a person to look at.` : 'No use is left in the code read.', '');
  if (pair.holds.length) {
    out.push('### What holds uses back', '', 'For each: add it to the replacement, retire it, or say how to do without.', '');
    for (const h of pair.holds) {
      out.push(`- **${cap(holdName(h))}**: ${count(h.uses.length, 'use')} (${h.uses.filter((u) => u.alone).length} held back by this alone). ${cap(h.why)}.${h.instead ? ` Do without it: ${h.instead}` : ''}`);
      for (const u of h.uses.slice(0, 25)) out.push(`  - ${u.product}: ${place(u)}`);
      if (h.uses.length > 25) out.push(`  - and ${h.uses.length - 25} more`);
    }
    out.push('');
  }
  if (person.length) out.push('### For a person to look at', '', ...person.map((u) => `- ${u.product}: ${place(u)}. ${cap(u.why)}.`), '');
  const noted = ready.filter((u) => u.note);
  if (ready.length) out.push('### Can move', '', ...ready.map((u) => `- ${u.product}: ${place(u)}${u.note ? `. ${cap(u.note)}` : ''}`), '');
  if (noted.length) out.push(`${count(noted.length, 'use')} above says what else to do for its patch to work.`, '');
  const stub = answersStub(pair);
  if (stub) out.push('### Questions for the team', '', 'Two parts are never taken for the same because they sound alike. Write what each `?` is in `contract.authored.json`: its name in the new one, or `null` when nothing there does it.', '', '```json', JSON.stringify(stub, null, 2), '```', '');
  if (pair.wrong.length) out.push('### Answers that point at nothing', '', ...pair.wrong.map((w) => `- ${w}`), '');
  out.push('### Side by side', '');
  for (const kind of ['option', 'slot', 'event', 'state']) { const of = pair.parts.filter((p) => p.kind === kind); if (of.length) out.push(`**${cap(kind)}s**`, '', ...of.map(partLine), ''); }
  if (pair.parts.some((p) => p.kind === 'state' && !p.follows && ['none', 'question'].includes(p.state))) out.push('A state no option turns on is not written at any use, so it holds no patch back.', '');
  return out;
}

export function gapsMarkdown(result) {
  const out = ['# What each replacement cannot do yet', '', 'Each retired component beside the one that replaces it, and every use in the code held to that. Markdown pages are not read.', ''];
  for (const p of result.pairs) out.push(...pairMarkdown(p));
  if (result.noReplacement.length) out.push('## With no replacement', '', ...result.noReplacement.map((n) => `- ${n.name}${n.named ? `: it names ${n.named}, which has no contract` : ''}`), '');
  if (result.patches.length) out.push('## Patches', '', 'Each is applied in its own folder (`git apply`) when the team asks. The engine applies none.', '', ...result.patches.map((p) => `- ${p.root === '.' ? 'This folder' : basename(p.root)}: ${p.file ? `${p.file} (${count(p.files, 'file')})` : 'no patch, since it did not apply to the code as it is now'}`), '');
  return out.join('\n');
}

export function gapsLines(result) {
  const out = [];
  for (const p of result.pairs) {
    out.push(`${p.from} → ${p.to}`);
    if (p.unread) { out.push(`   ⏭  not compared: the contract of ${list(p.unread)} holds nothing read from its code`); continue; }
    const { ready, held, person } = p.uses, all = ready.length + held.length + person.length;
    if (p.retiredToo) out.push(`   ⚠️  ${p.to} is being retired too, so no patch is written: name the component that comes after it`);
    out.push(all ? `   ${count(all, 'use')}: ${ready.length} can move, ${held.length} held back, ${person.length} for a person to look at` : '   no use is left in the code read');
    for (const h of p.holds.slice(0, 5)) out.push(`   • ${holdName(h)}: ${count(h.uses.length, 'use')}. ${cap(h.why)}`);
    if (p.holds.length > 5) out.push(`   • and ${p.holds.length - 5} more`);
    const q = openCount(p);
    if (q) out.push(`   ${count(q, 'question')} for the team, with where to write the answer`);
    for (const w of p.wrong) out.push(`   ⚠️  contract.authored.json, equivalents.${w}`);
  }
  for (const n of result.noReplacement) out.push(`${n.name}: ${n.named ? `it names ${n.named} as its replacement, which has no contract` : 'retired, and names nothing that replaces it'}`);
  return out;
}

// What --json prints: the same facts, without what only the reading needs.
export const gapsJson = (result) => ({ pairs: result.pairs.map((p) => ({ ...p, parts: p.parts.map(({ becomes, carries, asksLeftOut, ...x }) => x) })), noReplacement: result.noReplacement, patches: result.patches.map(({ diff, ...p }) => p) });
