// intent-layer.mjs - the team's written documentation of the system (why each piece exists and how it is meant to be
// used), from every documentation source a project names, matched to the system's components, and what of it reaches
// the agents.
//
// A documentation source is an adapter (SOURCES below): { id, label, configKey, configured(cfg), read(ROOT, cfg),
// sync(ROOT, cfg, opts), describe(result) }. sync reads the source where it lives (read-only) into a snapshot in the
// project; read returns that snapshot: { _source: { id, label, url, ... }, system, boilerplate, entities }, each entity
// { kind, layer, name, id, status, file, url, code, purpose[], whenToUse[], whenNotToUse[], mistakes[], limitations[],
// rules[{ text, level }], sections[{ title, text }], facts[], repeated }. Everything below, and every reader of it
// (intent-gen, contract-gen, prototype-context, the control center, the guidance rating), takes only that shape, so
// another source (another documentation format, a design tool's own specs) is one adapter added to SOURCES, nothing
// else changed. The first: DSDS pages in a GitLab project (doc-source-dsds.mjs). The second: a Figma library's own
// guideline files, read through an agent with Figma's MCP server (doc-source-figma.mjs).

import { pageOwners } from './page-owners.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { codeSnapshotPath } from './names.mjs';
import { codeComponents } from './component-source.mjs';
import * as dsds from './doc-source-dsds.mjs';
import * as figmaGuidelines from './doc-source-figma.mjs';

// The DSDS adapter's own parts, for the tests and the callers that read DSDS directly.
export const { DEFAULT_OUT, intentLayerConfig, layerOf, keyOfTitle, itemsOf, entityView, readDsds, dropBoilerplate, syncIntentLayer, fileUrl } = dsds;

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

// ── The documentation sources ───────────────────────────────────────────────────────────────────────────────────────
// In this order: where two sources document the same component, the first one's page is its own.
export const SOURCES = [dsds.source, figmaGuidelines.source];
// Another adapter, at the end (or first: { first: true }). Returns a function that takes it out again.
export function addSource(adapter, { first = false } = {}) {
  if (first) SOURCES.unshift(adapter); else SOURCES.push(adapter);
  return () => { const i = SOURCES.indexOf(adapter); if (i >= 0) SOURCES.splice(i, 1); };
}
export const configuredSources = (cfg) => SOURCES.filter((s) => { try { return s.configured(cfg); } catch { return false; } });

// Every configured source read again where it lives (each says when nothing moved). → [{ source, result, line }]
export async function syncSources(ROOT, cfg, opts = {}) {
  const out = [];
  for (const s of configuredSources(cfg)) {
    let result; try { result = await s.sync(ROOT, cfg, opts); } catch (e) { result = { error: e.message }; }
    out.push({ source: s, result, line: s.describe ? s.describe(result) : '' });
  }
  return out;
}

// Every configured source's snapshot as one: each entity keeps its source ({ id, label, url, ref }), and a link of its
// own when its source gives one. null when no source has a snapshot.
export function readIntentLayer(ROOT, cfg) {
  const snaps = [];
  for (const s of configuredSources(cfg)) { let x = null; try { x = s.read(ROOT, cfg); } catch { /* unreadable */ } if (x?.entities) snaps.push({ s, x }); }
  if (!snaps.length) return null;
  const src = (s, x) => ({ id: s.id, label: s.label, ...(x._source ?? {}) });
  const first = src(snaps[0].s, snaps[0].x);
  return {
    _source: first,
    _sources: snaps.map(({ s, x }) => src(s, x)),
    system: snaps.find(({ x }) => x.system)?.x.system ?? null,
    boilerplate: snaps.reduce((t, { x }) => t + (x.boilerplate ?? 0), 0),
    entities: snaps.flatMap(({ s, x }) => x.entities.map((e) => ({ ...e, source: src(s, x), url: e.url ?? dsds.fileUrl(x._source, e.file) }))),
    // The component contracts kept beside the layer (shared-contracts.mjs): their links and what each lists.
    contracts: snaps.flatMap(({ x }) => x.contracts ?? []),
    // Every file of the layer, by path: what a page may point to (its generated tokens file, its contracts).
    layerFiles: snaps.flatMap(({ x }) => x.layerFiles ?? []),
    // Every change read from each source, newest first: the control center's History lists them.
    changes: snaps.flatMap(({ x }) => x.changes ?? []).sort((a, b) => String(b.at ?? '').localeCompare(String(a.at ?? ''))),
  };
}

// ── Matching entities to the system's components ────────────────────────────────────────────────────────────────────
// By name (its words, case and spacing aside: "Button Main" is buttonMain), by identifier without its kind
// ("component-button-primary"), else by the code file the entity names and the engine found for the component.
// A code file says whose page it is only when one page alone names it: a stylesheet every component is a class of is
// on every page, so it picks none. Components drawn from one file (the states of one, kept apart in Figma) share the
// page that names it, and whose page it is first is pageOwners' to say.
// A page named for a family is each of its variants' that has no page of its own: Figma writes them after a dash or a
// slash ("Shelf - Fluid", "Shelf/Fluid"), and the closest one wins ("Shelf - Folding" before "Shelf").
// names: the components; codeFiles: { name: file }. → Map(name → entity)
const familyOf = (name) => /^(.*\S)\s*(?:\s[-–—]\s|\/)\s*\S[^/]*?$/.exec(name)?.[1] ?? null;
export function matchComponents(names, entities, codeFiles = {}) {
  const comps = entities.filter((e) => e.layer === 'components');
  const clean = (f) => String(f).replace(/^\.?\//, '');
  const byName = new Map(), byCode = new Map();
  for (const e of comps) {
    for (const k of [norm(e.name), norm(String(e.id ?? '').replace(/^(component|element)[-_:]?/i, ''))]) if (k && !byName.has(k)) byName.set(k, e);
    if (e.code) byCode.set(clean(e.code), [...(byCode.get(clean(e.code)) ?? []), e]);
  }
  const out = new Map();
  for (const name of names) {
    let e = byName.get(norm(name));
    const file = codeFiles[name] ? clean(codeFiles[name]) : null;
    if (!e && file) {
      const pages = byCode.get(file) ?? [...byCode].find(([p]) => file.endsWith('/' + p) || p.endsWith('/' + file))?.[1] ?? [];
      if (pages.length === 1) e = pages[0];
    }
    for (let family = name; !e && (family = familyOf(family));) e = byName.get(norm(family));
    if (e) out.set(name, e);
  }
  return out;
}

export { pageOwners };

// The components the agents get, as the design intent has them: Figma's (its structure snapshot), else, with no
// Figma data, the code's own. Read from the sources, never from a saved design-intent.json that may not be there.
// Where those names come from, said in the advice: 'Figma', or 'the code' for a system with no Figma data.
export function namesFrom(ROOT, cfg = {}) {
  try { if (Object.keys(JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.snapshotStructure || 'figma-structure.snapshot.json'), 'utf8'))?.components ?? {}).length) return 'Figma'; } catch { /* none */ }
  return 'the code';
}
export function systemNames(ROOT, cfg = {}) {
  try {
    const s = JSON.parse(readFileSync(resolve(ROOT, cfg.paths?.snapshotStructure || 'figma-structure.snapshot.json'), 'utf8'));
    const names = Object.keys(s?.components ?? {}).filter((n) => !/^[_.]/.test(n));
    if (names.length) return names;
  } catch { /* no Figma data */ }
  try { return codeComponents(ROOT, cfg).map((k) => k.name); } catch { return []; }
}

// The code file of each component the engine knows: ds-config.json → componentFiles, then the code capture's.
export function codeFilesOf(ROOT, cfg = {}) {
  const out = {};
  try {
    const snap = JSON.parse(readFileSync(resolve(ROOT, codeSnapshotPath(cfg)), 'utf8'));
    for (const [n, a] of Object.entries(snap?.api ?? {})) if (a?.file) out[n] = a.file;
  } catch { /* no code capture yet */ }
  for (const [n, f] of Object.entries(cfg?.componentFiles ?? {})) if (typeof f === 'string') out[n] = f;
  // The components the code has, by their files (a project with no code capture, or no Figma).
  try { for (const k of codeComponents(ROOT, cfg)) out[k.name] ??= k.file; } catch { /* no code read */ }
  // A system whose components are classes in its stylesheet (no file a component): the stylesheet that defines the class
  // is its code, so a page can still be started for it, its Source that file.
  const names = [...new Set([...Object.keys(out), ...contractNames(ROOT, cfg)])].filter((n) => !out[n] && !n.includes('/'));
  if (names.length) {
    for (const f of [cfg?.paths?.themeCSS ?? []].flat().filter(Boolean)) {
      let css; try { css = readFileSync(resolve(ROOT, f), 'utf8'); } catch { continue; }
      for (const n of names) if (!out[n] && new RegExp(`\\.${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`, 'i').test(css)) out[n] = f;
    }
  }
  return out;
}
// The components the contracts name (contracts/<name>.contract.json), for a system with no code capture.
function contractNames(ROOT, cfg = {}) {
  try { return readdirSync(resolve(ROOT, cfg?.paths?.contracts ?? 'contracts')).filter((f) => f.endsWith('.contract.json')).map((f) => f.replace(/\.contract\.json$/, '')); } catch { return []; }
}

// The note an agent reads beside a page whose component changed after it was written: what changed and since when.
export const reviewNote = (f) => `To review again: ${f.truth} Where it disagrees with the component's contract, follow the contract.`;

// What a component carries from the layer, for the design intent, the contracts and the control center. wrong: what the
// content check found on its page (intent-truth.mjs): the lines it says are wrong are left out, and it is listed.
const FAMILY_POINTER = /^use the family spec\b/i;
// for: who reads it. 'agents' (the default: the contracts, the design intent, the checks) get every line, as DSDS says
// an agent reads everything, with a note on a page a tool or model wrote that no person reviewed. 'people' (the style
// guide's pages) get every line but those of a section written for agents alone (DSDS for: agent).
export function componentIntent(e, src, wrong = [], { for: reader = 'agents' } = {}) {
  const bad = new Set(wrong.filter((f) => (f.kind === 'name' || f.kind === 'claim') && f.line).map((f) => norm(f.line)));
  const ok = (t) => !bad.size || ![...bad].some((b) => b && norm(t).includes(b));
  if (bad.size) e = { ...e, purpose: e.purpose.filter(ok), whenToUse: e.whenToUse.filter(ok), whenNotToUse: e.whenNotToUse.filter(ok), mistakes: e.mistakes.filter(ok), limitations: e.limitations.filter(ok), rules: e.rules.filter((r) => ok(r.text ?? r)), sections: e.sections.filter((x) => ok(x.text)) };
  if (reader === 'people') {
    const agents = new Set(e.agentOnly ?? []), mine = (t) => !agents.has(String(t));
    e = { ...e, purpose: e.purpose.filter(mine), whenToUse: e.whenToUse.filter(mine), whenNotToUse: e.whenNotToUse.filter(mine), mistakes: e.mistakes.filter(mine), limitations: e.limitations.filter(mine), rules: e.rules.filter((r) => !r?.forAgents), sections: e.sections.filter((x) => !x?.forAgents) };
  }
  const list = (a) => (a.length ? a : null);
  // Its component changed after the page was written: every line still reaches the agents, with a note to check it
  // against the component as it is now (its contract), until a person edits the page or confirms it.
  const stale = wrong.find((f) => f.kind === 'stale');
  return {
    ...(wrong.length ? { wrong: wrong.map(({ kind, where, line, truth, fix }) => ({ kind, where, line, truth, fix })) } : {}),
    ...(stale ? { review: { since: stale.since ?? null, at: stale.at ?? null, changed: stale.changed ?? [], note: reviewNote(stale) } } : {}),
    name: e.name, ...(e.kind ? { kind: e.kind } : {}), file: e.file, url: e.url ?? fileUrl(src, e.file), status: e.status ?? null, source: e.source?.label ?? src?.label ?? 'the intent layer',
    // A split page's first line only points to its family's spec: what the component is for is the line after it.
    purpose: e.purpose.find((x) => !FAMILY_POINTER.test(x)) ?? null, whenToUse: list(e.whenToUse), whenNotToUse: list(e.whenNotToUse),
    mistakes: list(e.mistakes), limitations: list(e.limitations),
    rules: list(e.rules.map((r) => (r.level ? `${r.text} (${r.level})` : r.text))),
    sections: list(e.sections),
    // What was left out of its page: the sections that are facts (by title), the lines repeated on every page.
    facts: list(e.facts ?? []), repeated: e.repeated ?? 0,
    ...(e.defined && Object.keys(e.defined).length ? { defined: e.defined } : {}),
    // The questions its page leaves open ([open], TBD): never guidance; a prototype that needs one asks the person.
    ...(e.open?.length ? { open: e.open } : {}),
    // Where its words came from (DSDS origin and reviews), and for an agent, how much to lean on a page a tool or model
    // wrote that no person has reviewed.
    ...(e.origin ? { origin: e.origin } : {}),
    ...(reader === 'agents' && dsds.unreviewed(e.origin) ? { weigh: UNREVIEWED } : {}),
  };
}
// What an agent is told of a page a tool or model wrote that no person reviewed.
export const UNREVIEWED = 'A tool or model wrote this page and no person has reviewed it: where Figma, the code or a page a person wrote says otherwise, follow them.';

// Each component's page as text the guidance rating reads ("When to use: …" lines), so a component documented only in
// the intent layer is rated on it. names: the components; → { name: text }
export function intentWords(snap, names, codeFiles = {}) {
  const out = {};
  if (!snap) return out;
  for (const [name, e] of matchComponents(names, snap.entities, codeFiles)) {
    const lines = [...e.purpose.slice(0, 1), ...e.whenToUse.map((x) => `When to use: ${x}`), ...e.whenNotToUse.map((x) => `When not to use: ${x}`),
      ...e.mistakes.map((x) => `Common mistake: ${x}`), ...e.limitations.map((x) => `Limitation: ${x}`), ...e.rules.map((r) => r.text), ...e.sections.map((x) => `${x.title}: ${x.text}`)];
    if (lines.length) out[name] = lines.join('\n');
  }
  return out;
}

// One line of an index: its first sentence, at most n characters.
export function short(text, n = 160) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim();
  const first = /^(.+?[.!?])(\s|$)/.exec(t)?.[1] ?? t;
  return first.length > n ? first.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : first;
}

// The pages that are not components, for llms.txt: { name, kind, layer, purpose }.
export function layerPages(snap) {
  return (snap?.entities ?? []).filter((e) => e.layer !== 'components').map((e) => ({ name: e.name, kind: e.kind, layer: e.layer, purpose: e.purpose[0] ?? null }));
}

// ── What reaches the agents ─────────────────────────────────────────────────────────────────────────────────────────
// Where each kind of line of a page goes, as the readers above and in contract-gen, prototype-context and the style
// guide take it. The usage report below is built from this table, so it says what is true of the readers.
export const REACH = {
  components: {
    purpose: ['its contract (its description too, unless contract.authored.json writes one)', 'llms.txt', 'the prototype context', 'its documentation in the control center'],
    whenToUse: ['its contract', 'the prototype context', 'its documentation in the control center'],
    whenNotToUse: ['its contract', 'llms.txt (the first line)', 'the prototype context and its checks', 'its documentation in the control center'],
    mistakes: ['its contract', 'the prototype context', 'its documentation in the control center'],
    limitations: ['its contract', 'the prototype context', 'its documentation in the control center'],
    rules: ['its contract', 'the prototype context', 'its documentation in the control center'],
  },
  other: {
    purpose: ['llms.txt', 'the prototype context'],
    whenToUse: ['the prototype context'],
    whenNotToUse: ['the prototype context'],
    mistakes: ['the prototype context'],
    limitations: ['the prototype context'],
    rules: ['the prototype context'],
    sections: ['the prototype context (when a request matches it)'],
  },
};
// Why a part of a page does not reach the agents, what to do so it does, and whether to remove it (and what it is
// still for when it stays). One entry per reason; the usage report and the control center say them as written here.
export const NOT_USED = {
  noComponent: {
    why: 'Its name matches no component of the system, nor does the code file it names, so the engine cannot tell which component it is about.',
    fix: 'Give the page the component\'s name as Figma has it, or as the code has it when there is no Figma file. Or point it at the component\'s code file.',
    remove: 'Only if the component no longer exists. Otherwise keep it: once it is named, the whole page reaches the agents.',
  },
  unknownTitle: {
    why: 'The engine sorts a component page by the title of each section, and this title is not one it knows, so no agent is given it.',
    fix: 'If it says when or how to use the component, call it Intent, When to use, When not to use, Common mistakes or Limitations.',
    remove: 'No. It stays on the page for people and in design-intent.json, which a person or an agent can open.',
  },
  noReader: {
    why: 'No agent reads this kind of line on a page of this layer yet.',
    fix: 'Nothing to change on the page. The engine has to learn to read it first.',
    remove: 'No. It stays on the page for people.',
  },
  morePurpose: {
    why: 'Only the first line of what it is for is read: it is the one-line summary agents see.',
    fix: 'Put the sentence that matters most first.',
    remove: 'No. The rest stays on the page for people.',
  },
  facts: {
    why: 'The engine reads these from Figma and the code themselves, which are the source; a copy here is not read so that it can never contradict them.',
    fix: 'Nothing to change. Agents get these from the contracts, which come from Figma and the code.',
    remove: 'Yes, unless a script writes them from the code on every change: a copy written by hand goes out of date.',
  },
  repeated: {
    why: 'The same sentence is on every page of its kind with only the name changed, so it says nothing about this one.',
    fix: 'Write only what is true of this piece, like when to use it and what not to do with it, or leave it out.',
    remove: 'Yes: change whatever writes it on every page.',
  },
};
const notUsedItem = (what, reason) => ({ what, reason, ...NOT_USED[reason] });

const KIND_WORDS = { purpose: 'what it is for', whenToUse: 'when to use', whenNotToUse: 'when not to use', mistakes: 'common mistakes', limitations: 'limitations', rules: 'rules', sections: 'other sections' };

// For every page of the layer: what the agents get from it and where, what they do not get (why, what to do so they
// do, whether to remove it: NOT_USED), and a verdict.
//   used:     what it is for and when (or when not) to use it reach the agents
//   thin:     some of it reaches them, but not what it is for together with when to use it
//   not used: nothing of it reaches them
// matched: Map(component → entity) from matchComponents. → { pages: [...], counts: { used, thin, notUsed } }
// opts: { names: the system's components, codeExists(file): is that code file in the project }.
// wrongOf(entity) → [finding]: what on the page the system contradicts (intent-truth.mjs → checkedLayer).
export function useReport(snap, matched = new Map(), { names = [], codeExists = null, from = 'Figma', wrongOf = () => [] } = {}) {
  const forEntity = pageOwners(matched);
  const pages = [];
  for (const e of snap?.entities ?? []) {
    const comp = e.layer === 'components';
    const component = forEntity.get(e) ?? null;
    const reach = comp ? REACH.components : REACH.other;
    const gets = [], notUsed = [];
    if (comp && !component) {
      notUsed.push({ what: 'the whole page', ...orphanAdvice(e, { entities: snap.entities, forEntity, names, codeExists, from }) });
    } else {
      for (const k of ['purpose', 'whenToUse', 'whenNotToUse', 'mistakes', 'limitations', 'rules']) {
        const n = (e[k] ?? []).length; if (!n) continue;
        const to = reach[k];
        // Only the first line of what it is for is read.
        const lines = k === 'purpose' ? 1 : n;
        if (to) gets.push({ what: KIND_WORDS[k], lines, to });
        else notUsed.push(notUsedItem(`${KIND_WORDS[k]} (${n} line${n === 1 ? '' : 's'})`, 'noReader'));
        if (k === 'purpose' && n > 1) notUsed.push(notUsedItem(`${n - 1} more line${n === 2 ? '' : 's'} of what it is for`, 'morePurpose'));
      }
    }
    // Sections written for people by their nature (where a fact was confirmed, examples, links to other pages, notes on
    // tokens the contracts carry): they stay on the page as they are, never retitled.
    // A section titled with a component's name is an example of it in use: for people too.
    const isName = (t) => names.some((n) => norm(n) === norm(t));
    // A component's lines that only describe (doc-source-dsds.mjs → PRESCRIBES) are for people as well.
    const forAgents = (e.sections ?? []).filter((x) => { const t = String(x.title).replace(/^\d+(\.\d+)*[.)]?\s+/, '').trim(); return !x.described && !FOR_PEOPLE.test(t) && !isExample(x.text) && !isName(t) && !isName(t.split(/\s+/)[0]); });
    if (e.sections?.length && reach.sections && !(comp && !component)) gets.push({ what: `${KIND_WORDS.sections} (${e.sections.map((x) => x.title).slice(0, 4).join(', ')}${e.sections.length > 4 ? ', …' : ''})`, lines: e.sections.length, to: reach.sections });
    else if (forAgents.length) notUsed.push(notUsedItem(`${forAgents.length} section${forAgents.length === 1 ? '' : 's'} (${forAgents.map((x) => x.title).slice(0, 4).join(', ')}${forAgents.length > 4 ? ', …' : ''})`, 'unknownTitle'));
    if (e.facts?.length) notUsed.push(notUsedItem(e.facts.join(', '), 'facts'));
    if (e.repeated) notUsed.push(notUsedItem(`${e.repeated} repeated line${e.repeated === 1 ? '' : 's'}`, 'repeated'));
    // A page that names no component: nothing else on it matters until it is named.
    if (comp && !component) notUsed.splice(1);
    const has = (k) => gets.some((g) => g.what.startsWith(KIND_WORDS[k]));
    // A component's page is used when it says what the piece is for and when (or when not) to use it; a token's when it
    // says what it is for (that one line is all a token's page has to say); any other page when it says what it is for
    // and gives a rule or a section to compose by.
    const how = has('whenToUse') || has('whenNotToUse') || (!comp && (e.kind === 'token' || has('rules') || has('sections') || has('mistakes')));
    const verdict = !gets.length ? 'not used' : has('purpose') && how ? 'used' : 'thin';
    const wrong = wrongOf(e) ?? [];
    const drafts = e.drafts ?? [];
    const about = comp && !component ? notUsed[0]?.about ?? null : null;
    const page = { ...(about ? { about } : {}), name: e.name, kind: e.kind, layer: e.layer, file: e.file, url: e.url ?? fileUrl(snap._source, e.file), source: e.source?.label ?? null, component, verdict, gets, notUsed, ...(e.code ? { code: e.code } : {}), ...(e.spec ? { spec: e.spec, specUrl: e.specUrl ?? null, ...(e.specShared ? { specShared: true } : {}) } : {}), ...(e.updatedAt ? { updatedAt: e.updatedAt } : {}), ...(wrong.length ? { wrong } : {}), ...(drafts.length ? { drafts } : {}), ...(e.open?.length ? { open: e.open } : {}) };
    Object.assign(page, decide(page, e, { comp, has }));
    pages.push(page);
  }
  const counts = { used: 0, thin: 0, notUsed: 0 };
  for (const p of pages) counts[p.verdict === 'used' ? 'used' : p.verdict === 'thin' ? 'thin' : 'notUsed']++;
  const actions = Object.fromEntries(ACTIONS.map(([k]) => [k, pages.filter((p) => p.action === k).length]));
  return { pages, counts, actions };
}

// ── One decision per page, and the changes it takes ─────────────────────────────────────────────────────────────────
// What the team does with each page, most urgent first, in one word (its row says each change): [key, the decision].
export const ACTIONS = [
  ['delete', 'Delete'], ['move', 'Move'], ['rename', 'Rename'], ['name', 'Name'],
  ['fix', 'Fix'], ['review', 'Review'], ['write', 'Write'], ['improve', 'Improve'], ['keep', 'Keep'],
];
// Section titles written for people, and examples (doc-source-dsds.mjs): never asked to be retitled.
export const { FOR_PEOPLE, isExample } = dsds;
const ORPHAN_ACTION = { emptyPage: 'delete', codeGone: 'delete', partSaid: 'delete', copy: 'delete', subPartAlone: 'delete', part: 'move', subPart: 'move', rename: 'rename', noComponent: 'name' };
// → { action, decision, todo: [each change, as an instruction] }
function decide(page, e, { comp, has }) {
  const label = (k) => ACTIONS.find(([x]) => x === k)[1];
  if (comp && !page.component) {
    const o = page.notUsed[0];
    const action = ORPHAN_ACTION[o.reason] ?? 'name';
    return { action, decision: label(action), todo: [o.fix] };
  }
  const todo = [];
  if (!has('purpose')) todo.push(comp ? 'Add a section that says what it is for, and call it Intent or Overview.' : 'Add a section that says what it is for, and call it Overview.');
  if (comp && !has('whenToUse') && !has('whenNotToUse')) todo.push('Add two sections called When to use and When not to use.');
  // Any other page that says what it is for but not how to compose by it: what to add (never Improve with nothing to do).
  if (!comp && page.verdict === 'thin' && has('purpose')) todo.push('Add a section that says how to use it, and call it When to use, When not to use or Common mistakes.');
  for (const n of page.notUsed) {
    if (n.reason === 'unknownTitle') todo.push(`Retitle ${n.what.replace(/^\d+ sections? \((.*)\)$/, '$1')} to When to use, When not to use, Common mistakes or Limitations if they say how to use it. Leave the others as they are, they are for people.`);
    if (n.reason === 'facts') todo.push(`Remove ${n.what}. The engine already reads them from Figma and the code, and a copy here goes out of date.`);
    if (n.reason === 'repeated') todo.push(`Remove the ${n.what.replace(/ repeated lines?$/, '')} lines that are the same on every page, where they are generated.`);
    if (n.reason === 'morePurpose') todo.push('Start what it is for with the sentence that matters most, because agents only read that one.');
  }
  // What on it the system contradicts, first: fix it before anything is added to it.
  // A copied list is not wrong, only bound to go stale: it is a change to make, not a fix (below).
  // A component that changed after its page was written is not wrong yet: a person reviews the page again (Review).
  // A link to nothing (intent-truth.mjs linkFindings) names the link and what it points at, so the person finds it.
  const linkFix = (f) => `Point the link ${f.line ? `\`${f.line}\` ` : ''}at what \`${String(f.says).replace(/^dsds:/, '')}\` is called now, or take the link out.`;
  const fix = (page.wrong ?? []).filter((f) => f.kind !== 'copy' && f.kind !== 'stale').map((f) => (f.kind === 'name' ? `${f.says} is not a name the system has. ${f.fix}` : f.kind === 'claim' ? `The page says ${f.says}. ${f.fix}` : f.kind === 'link' ? linkFix(f) : f.fix));
  const again = (page.wrong ?? []).filter((f) => f.kind === 'stale').map((f) => `Review it again: ${f.truth} Edit what is no longer true, or confirm it still holds.`);
  for (const f of page.wrong ?? []) if (f.kind === 'copy') todo.push(`${f.fix} ${f.truth}`);
  if (fix.length) return { action: 'fix', decision: label('fix'), todo: [...fix, ...again, ...todo] };
  // Lines drafted for it, not the team's word yet: each read, edited as needed, its marker removed (or the line deleted).
  const drafts = page.drafts ?? [];
  // Questions the team left open on it ([open], TBD): a person settles each, writing the answer in its place. Until
  // then no agent reads the line, and a prototype that needs it asks.
  const open = (page.open ?? []).map((q) => `Answer the open question${q.where ? ` under ${q.where}` : ''} "${q.text}". Write the answer in its place and remove the [open] or TBD marker. Agents skip it until then.`);
  if (drafts.length || open.length || again.length) return { action: 'review', decision: label('review'), todo: [...again, ...open, ...(drafts.length ? [drafts.length === 1 ? 'Review its draft below. Approve it, change it or drop it, then send your decision to your agent. Agents won\'t use it until you decide.' : `Review these ${drafts.length} drafts. Approve, change or drop each one, then copy your decisions and paste them into Claude Code. Agents won't use them until you decide.`] : []), ...todo] };
  // A page that exists and says something: one decision, improve it, its changes listed one by one (what to add,
  // retitle or remove); keep it only when there is nothing to change.
  const action = page.verdict === 'not used' ? 'write' : todo.length || page.verdict === 'thin' ? 'improve' : 'keep';
  return { action, decision: label(action), todo };
}


// What the agents read from a page, word for word, by kind (what the readers above take): what it is for (its first
// line), when (not) to use it, its mistakes, limitations and rules, and, on a page of another layer, its other sections.
// The lines the content check found wrong and the drafts are not in it: no agent gets them. wrong: its findings.
export function agentText(e, src, wrong = []) {
  const ci = componentIntent(e, src, wrong);
  const out = { purpose: ci.purpose ? [ci.purpose] : [], whenToUse: ci.whenToUse ?? [], whenNotToUse: ci.whenNotToUse ?? [], mistakes: ci.mistakes ?? [], limitations: ci.limitations ?? [], rules: ci.rules ?? [], review: ci.review ? [ci.review.note] : [] };
  if (e.layer !== 'components') out.sections = (ci.sections ?? []).map((x) => `${x.title}: ${x.text}`);
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v.length));
}

// The components a page is to be written for: those the code has (a code file) and no page names. One only in Figma
// is not built yet: its page waits until it is (the Parity shows it as not built). With no code read at all, every one.
export function pagesToWrite(names, documented, codeFiles = {}) {
  const built = Object.keys(codeFiles).length ? (n) => !!codeFiles[n] : () => true;
  return names.filter((n) => !documented(n) && built(n));
}

// ── A page that names no component: what to do with it ──────────────────────────────────────────────────────────────
// One decision, said plainly, from what the page is: nothing of its own once filler and facts are out (delete it); the
// page of a code file that is gone (delete it); a component's name with a generic word added, for a component no page
// documents yet (rename it); the page of a part of a component that has its own page (fold it into that page, or
// delete it when that page already says it); the same words as a component's page (delete it); else name it as Figma
// does, or add the component to Figma. A decision is said only when the page shows it; else the plain one.
const linesOf = (e) => [...e.purpose, ...e.whenToUse, ...e.whenNotToUse, ...e.mistakes, ...e.limitations, ...e.rules.map((r) => r.text ?? r), ...e.sections.map((x) => `${x.title}: ${x.text}`)]
  .map((t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()).filter(Boolean);
const wordsOfName = (n) => String(n ?? '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const shares = (a, b) => { const B = new Set(b); return a.length ? a.filter((x) => B.has(x)).length / a.length : 0; };
const pageOf = (x) => `${x.name} (${x.file})`;
// from: where the system's component names come from ('Figma', or 'the code' with no Figma data), as the advice says it.
export function orphanAdvice(e, { entities = [], forEntity = new Map(), names = [], codeExists = null, from = 'Figma' } = {}) {
  // about: the component the page turns out to be about (its parent, for a part; its own, under another name).
  const say = (reason, why, fix, remove, about = null) => ({ reason, why, fix, remove, ...(about ? { about } : {}) });
  const mine = linesOf(e);
  if (!mine.length) return say('emptyPage', 'It names no component of the system and, once the lines written on every page alike and the facts the engine reads from Figma and the code are left out, says nothing of its own.',
    'Delete this page.', 'Yes.');
  if (e.code && codeExists && !codeExists(e.code)) return say('codeGone', `It is the page of ${e.code}, which is no longer in the code.`, 'Delete this page.', 'Yes.');
  const dir = (f) => String(f ?? '').split('/').slice(0, -1).join('/');
  const others = entities.filter((x) => x !== e && x.layer === 'components');
  const twins = others.filter((x) => !forEntity.has(x) && shares(mine, linesOf(x)) >= 0.8).map((x) => x.name);
  const twinNote = twins.length ? ` The same text is on ${twins.length === 1 ? twins[0] : `${twins.length} other pages (${twins.slice(0, 3).join(', ')}${twins.length > 3 ? ', …' : ''})`} too.` : '';
  // A component's name with a generic word added ("Panel General" for panel), for a component no page documents
  // yet: the same component, under another name. Only one such component, or none is said.
  const documented = new Set(forEntity.values());
  const GENERIC = /^(general|generic|base|default|main|standard|component|basic|primary)$/;
  const pageKey = norm(e.name);
  const close = names.filter((n) => !documented.has(n) && norm(n).length >= 4 && pageKey.includes(norm(n)))
    .filter((n) => wordsOfName(e.name).filter((w) => !norm(n).includes(w)).every((w) => GENERIC.test(w)));
  if (close.length === 1) {
    const target = close[0];
    // A part of another component (table/Header is table's): not one agents place on its own, so no page of its own.
    // What it says goes on its parent's page when that page exists (or is this layer's, under another name); else it
    // is deleted.
    if (target.includes('/')) {
      const parentName = target.split('/')[0];
      const parentPage = [...forEntity].find(([, n]) => n === parentName)?.[0]
        ?? others.find((x) => !forEntity.has(x) && norm(x.name).includes(norm(parentName)) && wordsOfName(x.name).filter((w) => !norm(parentName).includes(w)).every((w) => GENERIC.test(w)));
      return parentPage
        ? say('subPart', `It is about ${target}, a part of ${parentName}, not a component agents place on its own.${twinNote}`, `Copy anything about ${target} that ${pageOf(parentPage)} doesn't say yet into that page, then delete this one.`, 'Yes, once that is moved.', { partOf: parentName })
        : say('subPartAlone', `It is about ${target}, a part of ${parentName}, not a component agents place on its own, and no page documents ${parentName}.${twinNote}`, 'Delete this page. If what it says matters, turn it into the page for ' + parentName + ' first.', 'Yes.', { partOf: parentName });
    }
    return say('rename', `It names no component of the system as ${from} names it; ${target} is that component, under its own name, and no page documents ${target} yet.${twinNote}`, `Rename this page to ${target}, the component's name in ${from}.`, 'No.', { is: target });
  }
  // A part of a component: its code file beside that component's, and its name (or its file's) holding the component's
  // name (PointListItem beside pointList). Its page belongs in that component's page.
  const ownKey = [norm(e.name), norm(String(e.code ?? '').split('/').pop().replace(/\.[^.]+$/, ''))];
  const parent = e.code ? others.filter((x) => forEntity.has(x) && x.code && dir(x.code) === dir(e.code))
    .filter((x) => { const k = norm(forEntity.get(x).split('/').pop()); return k.length >= 4 && ownKey.some((o) => o !== k && o.includes(k)); })
    .sort((a, b) => forEntity.get(b).length - forEntity.get(a).length)[0] : null;
  if (parent) {
    const said = shares(mine, linesOf(parent));
    const short = e.code.split('/').pop();
    return said >= 0.8
      ? say('partSaid', `${short} is a part of ${forEntity.get(parent)} (its file is beside it), not a component of its own in ${from}, and its page already says what this one says.${twinNote}`, 'Delete this page.', 'Yes.', { partOf: forEntity.get(parent) })
      : say('part', `${short} is a part of ${forEntity.get(parent)} (its file is beside it), not a component of its own in ${from}, so no agent is given this page.${twinNote}`,
        `Copy anything about this part that ${pageOf(parent)} doesn't say yet into that page, then delete this one.`, 'Yes, once that is moved.', { partOf: forEntity.get(parent) });
  }
  // The same words as a component's page.
  const copy = others.find((x) => forEntity.has(x) && shares(mine, linesOf(x)) >= 0.8);
  if (copy) return say('copy', `It names no component of the system, and what it says is on the page of ${forEntity.get(copy)} (${copy.file}).${twinNote}`, 'Delete this page.', 'Yes.');
  return say('noComponent', `Its name matches no component of the system, nor does the code file it names, so no agent is given it.${twinNote}`,
    from === 'Figma'
      ? 'Name it as its component is named in Figma (the names are in the Components list of the control center). If the component is not in Figma yet, add it there; if it is not meant to be used, delete this page.'
      : 'Name it as its component is named in the code (its file\'s name, as in the Components list of the control center). If no component in the code is the one it describes, delete this page.', 'Only if the component is not meant to be used.');
}

// One line for the person, from a source's sync result (the DSDS adapter's words, the default).
export const describeSync = dsds.describeSync;
