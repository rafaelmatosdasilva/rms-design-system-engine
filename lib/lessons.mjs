// lessons.mjs - a correction becomes the strongest guard that holds it.
//
// When a person corrects what an agent made, the correction is usually said once, in a chat, and lost. The next agent
// makes the same mistake, and the person says it again. A lesson is that correction kept: what was wrong, why, who
// said it and when, in one file beside the other decisions (design-system-engine-lessons.json, committed).
//
// A lesson kept as words still has to be remembered by whoever reads it. So each one is proposed in the strongest
// form that can hold it, in this order:
//   1. a check, when the engine can measure it from what it already reads: a component put inside another one, a
//      prop combination on a component, a value written by hand, an import. A check holds it on every edit;
//   2. else a step in the agent's rules, the file agents read before they work (agent-rules.mjs);
//   3. else a written rule for the guidelines: one sentence a reviewer can check, drafted on a page of the intent
//      layer through the layer's own review.
// The person says yes or no. A yes writes it where it belongs, and the lesson links to what it became. Nothing is
// written on the engine's own say.
//
// Where corrections come from:
//   • said: a person records one (--lesson "<what was wrong>" --why "<reason>");
//   • an edit: a line an agent wrote that somebody else changed or took out since. The hook sees every edit an agent
//     makes, so a line that went without an agent's edit taking it went by a person's hand. It is held as a
//     correction to confirm, never a lesson until the person gives why;
//   • a finding marked wrong (wrong.mjs), a page-review finding among them: the person corrected the engine. Its guard
//     is already written: the case its check must pass.
// And from findings that repeat: the same page-review finding on three screens, the same decision a model judged
// broken on three screens (page-judgment.mjs), or the same edit-check finding in three edits, is proposed as one
// checkable sentence. Only kinds that should be decided the same way every time are
// named; a judgement (which section matters most) never is.
//
// A lesson that comes back after its guard was written is said, with the guard that did not hold.
//
// A proposal names its evidence before anyone approves it: each case it was seen in (the screen, file or edit, and
// when) and the guard it would write (its form and place). One with no case recorded cannot be approved, and the
// refusal says what is missing. A no can say what would turn it into a yes (more cases, a case of a kind not seen yet,
// or a narrower wording): the proposal is then held until that is there, and comes back saying what changed since the
// no. It never comes back unchanged, and a no that says nothing is final.
//
// Where a lesson holds. A correction is about the case in front of the person who made it, so it starts there: the
// component it was said of, or the file the line was in, or the place given with --where. A yes needs that place and the
// nearest case where the rule must not hold (--except), and one leaving either out is refused. A step or a rule goes to
// every agent only once the same case comes back or a person widens it. Before a yes writes anything, what it asks is
// held to everything kept already (lesson-clash.mjs): two that ask the opposite for the same place are shown side by
// side, and a person keeps one, narrows one or joins them. A one-off guards nothing. A lesson nothing matched for half a
// year is offered for retirement, and a retired one is kept, off, and comes back for a second look when its case does.
//
//   design-system-engine-lessons.json (committed): { lessons: [lesson], answers: { id: answer }, back: [event] }
//   answer: { answer, form, text, place, evidence: { count, wheres, kinds, text }, wouldAccept?: { need, said?,
//   wording? }, turnedDown?: { at, by, wouldAccept, evidence }, by, at, … }
//   .design-system-engine-out/lessons-seen.json (the engine's own record): the lines agents wrote, the corrections not
//   confirmed yet, how often each finding repeated, and each time a guard saw its lesson again.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve, dirname, basename, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { PROJECT, OUT_DIR } from './names.mjs';
import { readWrong } from './wrong.mjs';
import { slashed } from './shown-path.mjs';
import { holdsFrom, holdsSaid, isWide, appliesAt } from './holds-where.mjs';
import { placementsInFile } from './side-by-side.mjs';
import { asksOf, keptAsks, clashWith, clashLines } from './lesson-clash.mjs';

export const LESSONS_FILE = PROJECT.lessons.now;
export const lessonsPath = (ROOT) => join(ROOT, LESSONS_FILE);
export const SEEN_FILE = `${OUT_DIR}/lessons-seen.json`;
const seenPath = (ROOT) => join(ROOT, SEEN_FILE);

// The forms a lesson can take, strongest first.
export const FORMS = {
  check: { said: 'a check', rank: 1 },
  agent: { said: 'a step in the agent rules', rank: 2 },
  guideline: { said: 'a written rule for the guidelines', rank: 3 },
};

const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const words = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9#-]+/g, ' ').trim();
const hash = (s) => createHash('sha1').update(String(s)).digest('hex').slice(0, 8);
const end = (s) => { const t = flat(s); return !t || /[.!?]$/.test(t) ? t : `${t}.`; };
const capital = (s) => { const t = flat(s); return t ? t[0].toUpperCase() + t.slice(1) : t; };
const day = (at) => String(at ?? '').slice(0, 10);

// ── The file ─────────────────────────────────────────────────────────────────────────────────────────────────────
export function readLessonsFile(ROOT) {
  try {
    const j = JSON.parse(readFileSync(lessonsPath(ROOT), 'utf8'));
    return { lessons: Array.isArray(j.lessons) ? j.lessons.filter((l) => l && l.id && l.what) : [], answers: j.answers && typeof j.answers === 'object' ? j.answers : {}, back: Array.isArray(j.back) ? j.back : [] };
  } catch { return { lessons: [], answers: {}, back: [] }; }
}
function writeLessonsFile(ROOT, doc) {
  writeFileSync(lessonsPath(ROOT), JSON.stringify({ version: 1,
    $description: 'What people corrected in what agents made, each with why, who and when, and the guard it became once a person said yes (a check, a step in the agent rules, or a rule for the guidelines). Written by rms-design-system-engine --lesson and --lesson-answer; commit it.',
    lessons: doc.lessons, answers: doc.answers, back: doc.back }, null, 1) + '\n');
}
export function readSeen(ROOT) {
  try { const j = JSON.parse(readFileSync(seenPath(ROOT), 'utf8')); return { agentLines: j.agentLines ?? {}, corrections: j.corrections ?? [], repeats: j.repeats ?? {}, editSeen: j.editSeen ?? [], sightings: j.sightings ?? [] }; }
  catch { return { agentLines: {}, corrections: [], repeats: {}, editSeen: [], sightings: [] }; }
}
function writeSeen(ROOT, seen) {
  mkdirSync(dirname(seenPath(ROOT)), { recursive: true });
  writeFileSync(seenPath(ROOT), JSON.stringify({ $description: 'What the engine saw that lessons are made from: the lines agents wrote, corrections not confirmed yet, findings that repeat, and each time a guard saw its lesson again. The engine\'s own record; never edited by hand.', ...seen }, null, 1) + '\n');
}

// ── Recording a lesson ───────────────────────────────────────────────────────────────────────────────────────────
// What was wrong and why, both required: a lesson without why tells the next person nothing about where it holds.
// The same lesson recorded again is not a second lesson: it is the first one coming back, said with its guard.
// → { lesson, back: boolean }
export function recordLesson(ROOT, { what, why, component = null, source = 'said', from = null, rule = null, edit = null, holds = null } = {}, { by = null, at = new Date().toISOString() } = {}) {
  if (!flat(what)) throw new Error('a lesson needs what was wrong');
  if (!flat(why)) throw new Error('a lesson needs why it was wrong');
  const doc = readLessonsFile(ROOT);
  const same = doc.lessons.find((l) => words(l.what) === words(what) && norm(l.component) === norm(component));
  if (same) {
    doc.back.push({ id: same.id, at, by: by || null, why: flat(why) });
    writeLessonsFile(ROOT, doc);
    return { lesson: same, back: true };
  }
  const n = Math.max(0, ...doc.lessons.map((l) => Number(/^L(\d+)$/.exec(l.id)?.[1] ?? 0))) + 1;
  const lesson = { id: `L${n}`, what: flat(what), why: flat(why), component: component ? flat(component) : null, source, from: from ?? null, ...(rule ? { rule: flat(rule) } : {}), ...(edit ? { edit } : {}), ...(holds ? { holds } : {}), by: by || null, at };
  doc.lessons.push(lesson);
  writeLessonsFile(ROOT, doc);
  return { lesson, back: false };
}

// Take lessons back (the ones test(lesson) picks), with their answers. → the lessons removed.
export function dropLessons(ROOT, test) {
  const doc = readLessonsFile(ROOT);
  const gone = doc.lessons.filter(test);
  if (!gone.length) return [];
  const ids = new Set(gone.map((l) => l.id));
  writeLessonsFile(ROOT, { lessons: doc.lessons.filter((l) => !ids.has(l.id)), answers: Object.fromEntries(Object.entries(doc.answers).filter(([k]) => !ids.has(k))), back: doc.back.filter((b) => !ids.has(b.id)) });
  return gone;
}

// ── The strongest form that holds it ────────────────────────────────────────────────────────────────────────────
// Every component the lesson names, in the order it names them: by the system's own names, however the text spells
// them (cardTile, CardTile, <card-tile>, card tile).
export function mentions(text, components = []) {
  const byKey = new Map(components.map((c) => [norm(c), c]).filter(([k]) => k.length > 2));
  const toks = [...String(text ?? '').matchAll(/<?\/?([A-Za-z][\w-]*)/g)].map((m) => ({ w: m[1], at: m.index }));
  const out = [];
  for (let i = 0; i < toks.length; i++) {
    for (const span of [2, 1]) {
      const part = toks.slice(i, i + span);
      if (part.length < span) continue;
      const hit = byKey.get(norm(part.map((t) => t.w).join('')));
      if (hit) { out.push({ name: hit, at: part[0].at, end: part[span - 1].at + part[span - 1].w.length }); i += span - 1; break; }
    }
  }
  return out;
}
const INSIDE = /\b(inside|within|into|in|under|nested in)\b/i;
const HOLDS = /\b(contains?|containing|holds?|held|holding|wraps?|wrapping|around)\b/i;
const POSITIVE = /\b(should|must|always|needs? to)\b(?!\s+(?:not|never))/i;
const NEGATIVE = /\b(never|not|no|don'?t|avoid|wrong|instead|mistake)\b|n't\b/i;
const VALUE = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch)\([^)]*\)|var\(--[\w-]+\)|(?<![\w.-])\d*\.?\d+(?:px|rem)\b/g;
const PROPS = /(?<![\w-])([a-zA-Z][\w-]*)\s*=\s*\{?\s*["'`]([\w-]+)["'`]/g;
const IMPORT = /\bfrom\s+["'`]([^"'`]+)["'`]|\bimport(?:ed|s|ing)?\b[^"'`]*["'`]([@\w./-]+)["'`]/i;
// A step of the agent's own way of working (before it writes, what it asks, what it runs), not a property of the page.
const AGENT = /\b(?:before (?:writing|adding|editing|changing|committing|you|it|making|building)|ask(?:ed|ing|s)? (?:the person|first|before)|without asking|run(?:s|ning)? (?:the |rms-)|query|look(?:ed)? up|commit(?:ted|ting)?|first check|check with|wait(?:ed)? for)\b|(?:^|\s)--[a-z][\w-]+/i;
const IMPERATIVE = /^(never|always|use|do not|don't|each|every|only|keep|put|give|write|ask|run|no)\b/i;

// The sentence a lesson becomes: the one the person gave (--rule), else the lesson's own words when they already read
// as a rule, else its why when that does, else the lesson said as what not to do again.
export function ruleSentence(lesson = {}) {
  if (flat(lesson.rule)) return end(capital(lesson.rule));
  if (IMPERATIVE.test(flat(lesson.what))) return end(capital(lesson.what));
  if (/\b(must|never|always|only|should)\b/i.test(flat(lesson.why))) return end(capital(lesson.why));
  return end(`Never again: ${flat(lesson.what).replace(/\.$/, '')}${lesson.why ? ` (${flat(lesson.why).replace(/\.$/, '')})` : ''}`);
}

// The strongest form that can hold one lesson, and the guard it would write. components: the system's names.
// → { form, kind, text, place, guard? }
//   check · pairing  a component inside another   → contract.authored.json, components.<parent>.neverCombineWith
//   check · props    a prop combination on one    → contract.authored.json, guards (read by the edit check)
//   check · value    a value written by hand      → contract.authored.json, guards
//   check · import   an import, and what replaces → ds-config.json, imports.replaced
//   agent            a step of the agent's work   → the agent rules
//   guideline        anything else                → a drafted line in the intent layer
export function proposeGuard(lesson = {}, { components = [], authored = 'contract.authored.json' } = {}) {
  const text = `${lesson.what ?? ''}`;
  const sentence = ruleSentence(lesson);
  const said = POSITIVE.test(text) && !NEGATIVE.test(text);   // "X should go inside Y" is a rule to follow, not a mistake to forbid
  const named = mentions(text, components);
  const component = lesson.component ? (components.find((c) => norm(c) === norm(lesson.component)) ?? lesson.component) : null;
  // A component put inside another one.
  if (!said && named.length >= 2) {
    const [a, b] = named;
    const between = text.slice(a.end, b.at);
    const before = text.slice(0, a.at);
    let pair = null;
    if (INSIDE.test(between)) pair = { parent: b.name, child: a.name };
    else if (HOLDS.test(between)) pair = { parent: a.name, child: b.name };
    else if (/\b(put|place|nest)\b/i.test(before) && /\b(in|inside|into|within)\b/i.test(between + ' in')) pair = { parent: b.name, child: a.name };
    if (pair && pair.parent !== pair.child) {
      return { form: 'check', kind: 'pairing', ...pair, text: `${pair.parent} never contains ${pair.child}.`, place: `${authored} → ${pair.parent}.neverCombineWith`, guard: { kind: 'pairing', ...pair } };
    }
  }
  // An import, when the lesson names what replaces it.
  const imp = IMPORT.exec(text);
  const instead = /\b(?:use|instead|replace\w* (?:with|by))\b[^"'`]*["'`]([@\w./-]+)["'`]/i.exec(text.slice(imp ? imp.index + imp[0].length : 0));
  if (!said && imp && instead) {
    const old = imp[1] ?? imp[2];
    return { form: 'check', kind: 'import', from: old, to: instead[1], text: `Never import from ${old}; import from ${instead[1]}.`, place: 'ds-config.json → imports.replaced', guard: { kind: 'import', from: old, to: instead[1] } };
  }
  // A prop combination on one component.
  const props = Object.fromEntries([...text.matchAll(PROPS)].map((m) => [m[1], m[2]]).filter(([k]) => !/^(class|style|id|key|href|src)$/i.test(k)));
  const on = component ?? named[0]?.name ?? null;
  if (!said && on && Object.keys(props).length) {
    const list = Object.entries(props).map(([k, v]) => `${k}="${v}"`).join(' with ');
    return { form: 'check', kind: 'props', component: on, props, text: `${on} never takes ${list}.`, place: `${authored} → guards`, guard: { kind: 'props', component: on, props } };
  }
  // A value written by hand: the one before "instead of" or after "not" is the wrong one; the other is what to use.
  const values = [...text.matchAll(VALUE)].map((m) => ({ v: m[0], at: m.index }));
  if (!said && values.length) {
    const io = /\binstead of\b/i.exec(text), not = /\bnot\b/i.exec(text);
    let wrong = values[0], right = values[1] ?? null;
    if (io) { wrong = values.filter((x) => x.at < io.index).pop() ?? values[0]; right = values.find((x) => x.at > io.index) ?? null; }
    else if (not && values.some((x) => x.at > not.index) && values.some((x) => x.at < not.index)) { right = values.filter((x) => x.at < not.index).pop(); wrong = values.find((x) => x.at > not.index); }
    if (right && right.v === wrong.v) right = null;
    const where = component ? ` on ${component}` : '';
    return { form: 'check', kind: 'value', value: wrong.v, ...(right ? { use: right.v } : {}), ...(component ? { component } : {}), text: `${wrong.v} is never written${where}${right ? `; use ${right.v}` : ''}.`, place: `${authored} → guards`, guard: { kind: 'value', value: wrong.v, ...(right ? { use: right.v } : {}), ...(component ? { component } : {}) } };
  }
  if (AGENT.test(`${text} ${lesson.why ?? ''} ${lesson.rule ?? ''}`)) return { form: 'agent', kind: 'step', text: sentence, place: 'the agent rules (between the engine\'s markers in the agents\' instruction file)' };
  return { form: 'guideline', kind: 'rule', text: sentence, place: component ? `the intent layer, ${component}'s page, under Rules, as a draft` : 'the intent layer, the System page, under Rules, as a draft' };
}

// ── Corrections an agent's edit received ────────────────────────────────────────────────────────────────────────
// A line counts when it says something: not a bracket, not a blank, not a lone tag end.
const MEANS = (l) => { const t = l.trim(); return t.length >= 6 && /[A-Za-z0-9#]/.test(t) && !/^[\s{}()[\];,<>/]*$/.test(t); };
const MAX_LINES = 200, MAX_FILES = 200, MAX_CORRECTIONS = 100;
// Most of a file's agent lines gone at once is a file rewritten or reformatted, not a line corrected: nothing to ask.
const rewritten = (gone, all) => gone.length > 10 && gone.length > all.length / 2;
const likeness = (a, b) => { const x = new Set(words(a).split(' ').filter(Boolean)), y = new Set(words(b).split(' ').filter(Boolean)); if (!x.size || !y.size) return 0; let s = 0; for (const w of x) if (y.has(w)) s++; return s / Math.max(x.size, y.size); };
// What the line reads now, when it was changed rather than taken out: the line of the file most like it, that no agent wrote.
function nowReads(text, fileText, agentWrote) {
  let best = null, score = 0.4;
  for (const l of String(fileText ?? '').split('\n')) {
    const t = l.trim();
    if (!t || agentWrote.has(t)) continue;
    const s = likeness(text, t);
    if (s > score) { score = s; best = t; }
  }
  return best;
}

const CAME_BACK = 'its case came back after it was retired';
// After an agent's edit (the PostToolUse hook): the lines it wrote are remembered; a line an agent wrote earlier that
// is gone, without this edit taking it, went by another hand, and is kept as a correction to confirm. The agent's own
// edits take their lines with them: an Edit by the text it replaced, a Write by everything it rewrote.
// event: Claude Code's tool call; added: the lines the edit added (edit-check addedLines). → the corrections found.
export function noteAgentEdit(ROOT, event, added = [], { now = new Date().toISOString() } = {}) {
  const file = event?.tool_input?.file_path;
  if (!file) return [];
  const rel = slashed(relative(resolve(ROOT), resolve(ROOT, file)));
  if (!rel || rel.startsWith('..')) return [];
  let text; try { text = readFileSync(resolve(ROOT, rel), 'utf8'); } catch { return []; }
  const seen = readSeen(ROOT);
  const lines = new Set(text.split('\n').map((l) => l.trim()));
  const input = event.tool_input ?? {};
  const took = new Set((event.tool_name === 'Edit' ? [input.old_string] : event.tool_name === 'MultiEdit' ? (input.edits ?? []).map((e) => e.old_string) : []).join('\n').split('\n').map((l) => l.trim()));
  const rewrote = event.tool_name === 'Write';
  const before = seen.agentLines[rel] ?? [];
  const found = [];
  const kept = [];
  for (const l of before) {
    if (lines.has(l.text)) { kept.push(l); continue; }
    if (rewrote || took.has(l.text)) continue;   // the agent took it itself
    found.push({ file: rel, text: l.text, wrote: l.at, seen: now });
  }
  if (rewritten(found, before)) found.length = 0;
  // The agent writing again what a person took out: a lesson made from that correction came back.
  const lessons = readLessonsFile(ROOT).lessons.filter((x) => x.edit?.text);
  for (const t of added.map((l) => l.trim())) for (const x of lessons) if (x.edit.text === t) seen.sightings.push({ id: x.id, at: now, where: rel, how: 'an agent wrote the corrected line again' });
  // A retired lesson is off, and its case is still looked for: seen again, the lesson is offered for a second look.
  let authored = {}; try { const c = JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')); authored = JSON.parse(readFileSync(join(ROOT, c.contracts?.authored ?? 'contract.authored.json'), 'utf8')); } catch { try { authored = JSON.parse(readFileSync(join(ROOT, 'contract.authored.json'), 'utf8')); } catch { /* none kept */ } }
  const off = retiredGuards(authored).filter((g) => g.lesson);
  if (off.length) {
    const wrote = new Set(added), at = new Set(text.split('\n').flatMap((l, i) => (wrote.has(l) ? [i + 1] : [])));
    for (const id of new Set(guardFindings(text, at, off, { file: rel }).map((f) => f.lesson))) if (!seen.sightings.some((s) => s.id === id && s.where === rel && s.how === CAME_BACK)) seen.sightings.push({ id, at: now, where: rel, how: CAME_BACK });
  }
  const fresh = added.map((l) => l.trim()).filter(MEANS).filter((t) => !kept.some((k) => k.text === t)).map((t) => ({ text: t, at: now }));
  seen.agentLines[rel] = [...kept, ...fresh].slice(-MAX_LINES);
  const files = Object.keys(seen.agentLines);
  if (files.length > MAX_FILES) for (const f of files.slice(0, files.length - MAX_FILES)) delete seen.agentLines[f];
  const writtenByAgent = new Set(seen.agentLines[rel].map((l) => l.text));
  for (const c of found) c.now = nowReads(c.text, text, writtenByAgent);
  seen.corrections = [...seen.corrections, ...found].slice(-MAX_CORRECTIONS);
  writeSeen(ROOT, seen);
  return found;
}

// At a run: every line an agent wrote that is gone from its file since, with no agent edit taking it. → the new ones.
export function sweepCorrections(ROOT, { now = new Date().toISOString() } = {}) {
  const seen = readSeen(ROOT);
  const found = [];
  let changed = false;
  for (const [rel, list] of Object.entries(seen.agentLines)) {
    let text; try { text = readFileSync(join(ROOT, rel), 'utf8'); } catch { delete seen.agentLines[rel]; changed = true; continue; }   // a file taken away is no correction of a line
    const lines = new Set(text.split('\n').map((l) => l.trim()));
    const gone = list.filter((l) => !lines.has(l.text));
    if (!gone.length) continue;
    seen.agentLines[rel] = list.filter((l) => lines.has(l.text));
    const mine = new Set(seen.agentLines[rel].map((l) => l.text));
    changed = true;
    if (rewritten(gone, list)) continue;
    for (const l of gone) found.push({ file: rel, text: l.text, wrote: l.at, seen: now, now: nowReads(l.text, text, mine) });
  }
  if (found.length) seen.corrections = [...seen.corrections, ...found].slice(-MAX_CORRECTIONS);
  if (found.length || changed) writeSeen(ROOT, seen);
  return found;
}

// The corrections waiting for the person, numbered as --lesson --edit <n> names them. → [{ n, file, text, now, … }]
export const pendingCorrections = (ROOT) => readSeen(ROOT).corrections.map((c, i) => ({ n: i + 1, ...c }));
// One correction taken off the list: confirmed as a lesson, or not a correction after all. → the correction, or null.
export function takeCorrection(ROOT, n) {
  const seen = readSeen(ROOT);
  const c = seen.corrections[Number(n) - 1];
  if (!c) return null;
  seen.corrections.splice(Number(n) - 1, 1);
  writeSeen(ROOT, seen);
  return c;
}
export const correctionWhat = (c) => `An agent wrote \`${c.text}\` in ${c.file}${c.now ? `; a person changed it to \`${c.now}\`` : '; a person took it out'}`;

// ── Findings that repeat ────────────────────────────────────────────────────────────────────────────────────────
// Only decisions that should be the same every time. A page with every section at one weight is a judgement of which
// matters most, so it is never named; nor is an accessibility finding, which the system's floor already decides.
export const REPEAT_RULES = {
  'page:primary': { form: 'guideline', text: 'Each screen has one primary action in view, and every other action is secondary.' },
  'page:destructive': { form: 'guideline', text: 'A destructive action is never the primary one: the safe action is.' },
  'page:nested': { form: 'guideline', text: 'A card never sits inside another card: one surface, its parts laid out inside it.' },
  'page:heading': { form: 'guideline', text: 'Each page has one main heading, and no heading level is skipped.' },
  'page:placeholder': { form: 'guideline', text: 'Every field has a label that stays when someone types: a placeholder is never its only label.' },
  'page:alerts': { form: 'guideline', text: 'A page shows one alert at a time: the one that matters now.' },
  'page:empty': { form: 'guideline', text: 'Every list shows what it holds when it is empty.' },
  'page:error': { form: 'guideline', text: 'Every field that takes input shows what is wrong at the field, in words.' },
  'page:loading': { form: 'guideline', text: 'A page that loads its data shows it loading.' },
  // A decision a model judged broken, read on the screenshot as well as the code (page-judgment.mjs).
  'judge:component': { form: 'guideline', text: 'Each part of a screen uses the component made for what it does, as its intent says, and never one made for something else.' },
  'judge:primary': { form: 'guideline', text: 'Each screen shows one main action that reads first, and every other action looks secondary.' },
  'judge:destructive': { form: 'guideline', text: 'A destructive action never looks more prominent than the main decision: not in colour, size or place.' },
  'judge:layout': { form: 'guideline', text: 'Each screen is arranged as its brief says: what matters most comes first, grouped as the brief groups it.' },
  // A decision a model judged broken on a whole prototype flow, against the request that asked for it
  // (prototype-judgment.mjs). Kept apart from judge: above, which is one screen of the control center: a flow and a
  // screen are judged on different things, and a rule proposed from one should never cite the other as evidence.
  'proto:asked': { form: 'guideline', text: 'A prototype carries out the thing its request describes, from its first page to its last.' },
  'proto:whole': { form: 'guideline', text: 'Every control a person reaches for in a prototype leads somewhere or changes something: nothing is drawn and dead.' },
  'proto:honest': { form: 'guideline', text: 'Where the system has no component for something, a prototype shows it as a gap, and never fakes it with one made for something else.' },
  'proto:shown': { form: 'guideline', text: 'A prototype is fit to put in front of someone as it is, with no part of it needing to be explained away.' },
  // The case this is most worth having for: a default an agent keeps adding unasked (a shadow on every card).
  // Written down as a constraint, it stops; left unnamed, every prototype gets it again and somebody takes it out.
  'proto:unasked': { form: 'guideline', text: 'A prototype holds only what was asked for and what the system\'s documentation says a page of its kind has: nothing is added on top.' },
  'edit:colour': { form: 'agent', text: 'Write every colour as one of the system\'s colour tokens (var(--…)), and never write a colour by hand.' },
  'edit:size': { form: 'agent', text: 'Write every padding, margin, gap, radius and font size as one of the system\'s size tokens, and never in px or rem by hand.' },
  'edit:variable': { form: 'agent', text: 'Use only the CSS variables the theme declares, and ask with rms-design-system-engine --query <name> before using one.' },
  'edit:prop': { form: 'agent', text: 'Write a component\'s props and values as its contract names them (rms-design-system-engine --query <component>).' },
  'edit:tailwind': { form: 'agent', text: 'Use the theme\'s Tailwind utilities, and never a value in brackets.' },
  'edit:token': { form: 'agent', text: 'Never add a token of your own: use the system\'s, or tell the person the system has no such value.' },
  'edit:silencer': { form: 'agent', text: 'Never switch a check off with a comment: fix what it reports, or ask the person.' },
  'edit:import': { form: 'agent', text: 'Import from the system\'s public entry only: never from a library it replaced, nor from inside its package.' },
  'edit:nesting': { form: 'agent', text: 'Put a component inside another only the way the system does (rms-design-system-engine --query <component> says what it holds).' },
  'edit:copy': { form: 'agent', text: 'Never write a class that copies a system component: use the component, or ask the person.' },
  'edit:pair': { form: 'agent', text: 'Put a text or icon colour only on the surface it was made for.' },
  'edit:primitive': { form: 'agent', text: 'Use the system\'s component instead of an element styled to look like it.' },
};
const repeatPlace = (form) => (form === 'agent' ? 'the agent rules (between the engine\'s markers in the agents\' instruction file)' : 'the intent layer, the System page, under Rules, as a draft');

// The kind of an edit-check finding, from its own kind or its words.
export function editKind(f = {}) {
  if (f.kind && f.kind !== 'a11y' && f.kind !== 'lesson') return f.kind;
  if (f.kind) return null;
  const t = String(f.text ?? '');
  if (/is not a (spacing value|radius|font size) of the design system|^(padding|margin|gap|row-gap|column-gap|[\w-]*radius|font-size|fontSize|[a-z]+(Top|Left|Right|Bottom))\b[^;]*: .* is written by hand/i.test(t)) return 'size';
  if (/is not a design-system colour|is written by hand; use var\(/.test(t)) return 'colour';
  if (/is not a declared CSS variable/.test(t)) return 'variable';
  if (/is not a value this prop takes|is not the prop's name/.test(t)) return 'prop';
  if (/is outside the theme/.test(t)) return 'tailwind';
  if (/is a new token Figma has no variable for/.test(t)) return 'token';
  if (/styled by hand is the system's/.test(t)) return 'primitive';
  return null;
}

const MAX_HITS = 50, MAX_EDIT_SEEN = 1000;
const bump = (seen, sig, source, place, now) => {
  const r = seen.repeats[sig] ?? { source, times: 0, places: {}, hits: [], first: now };
  r.times += 1; r.places[place] = true; r.last = now;
  r.hits = [...(r.hits ?? []), now].slice(-MAX_HITS);
  r.cases = [...(r.cases ?? []), { where: place, at: now }].slice(-MAX_HITS);   // each case, where and when: the evidence a proposal names
  seen.repeats[sig] = r;
};

// A run's page reviews: each screen's finding kinds. A finding counts once per screen while it stays: a screen fixed
// and then made the same way again counts again, because that is the mistake made twice.
// screens: [{ place, kinds: [kind] }]. prefix: 'page' for the page review, 'judge' for a model's judgment of the page
// (each kept apart, so a screen judged is never counted twice for the same review).
export function noteReview(ROOT, screens = [], { now = new Date().toISOString(), prefix = 'page' } = {}) {
  const seen = readSeen(ROOT);
  const present = new Map();
  for (const s of screens) for (const k of new Set(s.kinds ?? [])) { const sig = `${prefix}:${k}`; if (!present.has(sig)) present.set(sig, new Set()); present.get(sig).add(s.place); }
  const reviewed = new Set(screens.map((s) => s.place));
  for (const [sig, r] of Object.entries(seen.repeats)) {
    if (!sig.startsWith(`${prefix}:`)) continue;
    for (const p of Object.keys(r.places)) if (reviewed.has(p) && !present.get(sig)?.has(p)) r.places[p] = false;
  }
  for (const [sig, places] of present) for (const p of places) if (!seen.repeats[sig]?.places?.[p]) bump(seen, sig, prefix, p, now);
  writeSeen(ROOT, seen);
}

// An edit's findings (the edit check): each one a mistake made once, counted by kind. The same line found again (the
// check run once more over a file) is the same mistake, never a second one. A finding of a lesson's own guard is the
// lesson coming back: kept as a sighting of that guard.
export function noteEdit(ROOT, rel, found = [], { now = new Date().toISOString() } = {}) {
  if (!found.length) return;
  const seen = readSeen(ROOT);
  const known = new Set(seen.editSeen);
  let changed = false;
  for (const f of found) {
    const key = hash(`${rel}|${String(f.text).replace(/:\d+\b/g, '')}`);
    if (known.has(key)) continue;
    known.add(key); seen.editSeen.push(key); changed = true;
    if (f.kind === 'lesson' && f.lesson) { seen.sightings.push({ id: f.lesson, at: now, where: rel, how: 'the edit check caught it' }); continue; }
    const k = editKind(f);
    if (k) bump(seen, `edit:${k}`, 'edit', rel, now);
  }
  seen.editSeen = seen.editSeen.slice(-MAX_EDIT_SEEN);
  if (changed) writeSeen(ROOT, seen);
}

// ── Evidence ────────────────────────────────────────────────────────────────────────────────────────────────────
// A proposal names what it rests on before anyone is asked to approve it: each case it was seen in (where, when, and
// how it was seen) and the guard it would write (its form and place). A proposal with no case recorded cannot be
// approved: nobody can check a rule against nothing.
const SEEN_BY = { page: 'the page review', judge: 'a model judging the page', edit: 'the edit check' };
// The kind of a case: for a file, its type (a case in a .tsx file is new beside cases in .vue files); for a screen,
// the screen itself.
export function caseKind(where, source) {
  const w = String(where ?? '');
  if (source === 'edit') { const ext = /\.([A-Za-z0-9]+)$/.exec(w)?.[1]; return ext ? `.${ext.toLowerCase()} files` : `files in ${dirname(w) === '.' ? 'the project root' : dirname(w)}`; }
  return w ? `the ${w} screen` : null;
}
// The cases a repeat rests on. Older records kept no date per case: their places stand for them, undated.
const repeatCases = (r, source) => {
  const list = Array.isArray(r?.cases) && r.cases.length ? r.cases : Object.keys(r?.places ?? {}).map((where) => ({ where, at: null }));
  return list.map((c) => ({ where: c.where, at: c.at ?? null, kind: caseKind(c.where, source), how: SEEN_BY[source] ?? 'a check' }));
};
// The cases a lesson rests on: the correction itself, each time a person corrected it again, and each time a guard
// saw it again.
const lessonCases = (l, doc, seen) => [
  { where: l.from ?? l.component ?? null, at: l.at ?? null, by: l.by ?? null, kind: l.source === 'edit' ? 'a line a person changed' : 'a correction a person said', how: l.source === 'edit' ? 'a person changed a line an agent wrote' : 'a person said it' },
  ...doc.back.filter((b) => b.id === l.id).map((b) => ({ where: l.from ?? l.component ?? null, at: b.at ?? null, by: b.by ?? null, kind: 'a correction a person said', how: 'a person corrected it again' })),
  ...seen.sightings.filter((s) => s.id === l.id).map((s) => ({ where: s.where ?? null, at: s.at ?? null, kind: s.how, how: s.how })),
];
// → { cases: [{ where, at, kind, how, by? }], count }. count: how many times it was seen (a repeat's own count).
export function evidenceOf(ROOT, id, { doc = readLessonsFile(ROOT), seen = readSeen(ROOT) } = {}) {
  const lesson = doc.lessons.find((l) => l.id === id);
  if (lesson) { const cases = lessonCases(lesson, doc, seen); return { cases, count: cases.length }; }
  const m = /^R-(page|edit|judge)-(\w+)$/.exec(String(id));
  if (!m) return { cases: [], count: 0 };
  const r = seen.repeats[`${m[1]}:${m[2]}`];
  const cases = r ? repeatCases(r, r.source ?? m[1]) : [];
  return { cases, count: cases.length ? Math.max(Number(r?.times) || 0, cases.length) : 0 };
}
// The cases as people read them: where, and when when it is known. → a string
export function evidenceSaid(cases = [], { most = 4 } = {}) {
  const one = (c) => `${c.where ?? c.how}${c.at ? ` (${day(c.at)})` : ''}`;
  const shown = cases.slice(-most).map(one);
  return `${shown.join(' · ')}${cases.length > most ? ` · and ${cases.length - most} more` : ''}`;
}
// What an approval still lacks, in plain words. → [what is missing] (none: it can be approved)
export function missingEvidence(evidence, proposal) {
  const out = [];
  if (!evidence?.cases?.length) out.push('the cases it was seen in (the screens, files or edits it repeated in)');
  if (!flat(proposal?.place)) out.push('where a yes would write it');
  return out;
}

// ── A proposal turned down, and what would get it accepted ─────────────────────────────────────────────────────
// A no can say what would change it: more cases than it had, a case of a kind not seen yet, or a narrower wording.
// The proposal is then held, and comes back only once that is there, saying what changed since the no. A no that
// says nothing is final: the proposal is not made again.
export const WOULD_ACCEPT = {
  more: { said: 'more cases than when it was turned down' },
  new: { said: 'a case of a kind not seen yet' },
  narrower: { said: 'a narrower wording' },
};
// What changed since a no, as the person asked for it. → [line] (none: still held). a: the answer kept for the no.
export function changedSinceNo(a, evidence, text) {
  const w = a?.wouldAccept, then = a?.evidence;
  if (a?.answer !== 'no' || !w || !WOULD_ACCEPT[w.need] || !then) return [];
  const known = new Set(then.wheres ?? []), kinds = new Set(then.kinds ?? []);
  const fresh = (evidence?.cases ?? []).filter((c) => !c.at || !a.at || String(c.at) > String(a.at));
  if (w.need === 'more') {
    const more = (evidence?.count ?? 0) - (then.count ?? 0);
    return more > 0 ? [`${more} more case${more === 1 ? '' : 's'} since it was turned down (${then.count} then, ${evidence.count} now): ${evidenceSaid(fresh.length ? fresh : evidence.cases)}`] : [];
  }
  if (w.need === 'new') {
    const added = [...new Set((evidence?.cases ?? []).map((c) => c.kind).filter((k) => k && !kinds.has(k)))];
    if (!added.length) return [];
    const where = (evidence.cases ?? []).filter((c) => added.includes(c.kind) && !known.has(c.where));
    return [`a case of a kind not seen when it was turned down: ${added.join(' · ')}${where.length ? `, in ${evidenceSaid(where)}` : ''}`];
  }
  return flat(text) && words(text) !== words(then.text) ? [`the wording is narrower now: it read "${flat(then.text).replace(/\.$/, '')}", and now reads "${flat(text).replace(/\.$/, '')}"`] : [];
}
// A turned-down proposal that is due again: what the no asked for, and what changed since. → { at, by, need, since } | null
function againOf(a, evidence, text) {
  const since = changedSinceNo(a, evidence, text);
  return since.length ? { at: a.at ?? null, by: a.by ?? null, need: a.wouldAccept.need, asked: WOULD_ACCEPT[a.wouldAccept.need].said, ...(a.wouldAccept.said ? { because: a.wouldAccept.said } : {}), since } : null;
}
// What a turned-down proposal waits for, in words. → a string, or null when the no was final
export function heldUntil(a) {
  const w = a?.wouldAccept;
  if (a?.answer !== 'no' || !w || !WOULD_ACCEPT[w.need]) return null;
  return `${WOULD_ACCEPT[w.need].said}${w.wording ? ` ("${flat(w.wording).replace(/\.$/, '')}")` : ''}${w.said ? `, because ${flat(w.said).replace(/\.$/, '')}` : ''}`;
}
// The text a turned-down proposal comes back with: the wording the person gave with their no, else its own.
const textAfterNo = (a, text) => (a?.answer === 'no' && a.wouldAccept?.wording ? end(capital(a.wouldAccept.wording)) : text);

// The rules the repeats propose: a kind found at least `least` times, that should be decided the same way every
// time, with no answer yet, or turned down with what would get it accepted and that is there now (again says what
// changed since). → [{ id, form, text, place, times, places, source, evidence, again? }]
export function proposedRules(ROOT, { least = 3, answers = readLessonsFile(ROOT).answers } = {}) {
  const out = [];
  const seen = readSeen(ROOT), doc = readLessonsFile(ROOT);
  for (const [sig, r] of Object.entries(seen.repeats)) {
    const rule = REPEAT_RULES[sig];
    if (!rule || r.times < least) continue;
    const id = `R-${sig.replace(':', '-')}`;
    const evidence = evidenceOf(ROOT, id, { doc, seen });
    const text = textAfterNo(answers[id], rule.text);
    const again = answers[id] ? againOf(answers[id], evidence, text) : null;
    if (answers[id] && !again) continue;
    out.push({ id, form: rule.form, text, place: repeatPlace(rule.form), times: r.times, places: Object.keys(r.places), source: r.source, kind: sig, last: r.last ?? null, evidence: evidence.cases, ...(again ? { again } : {}) });
  }
  return out.sort((a, b) => b.times - a.times || a.id.localeCompare(b.id));
}

// ── Answers ─────────────────────────────────────────────────────────────────────────────────────────────────────
// The proposal a lesson or a repeated finding stands for, by its id. → { id, lesson?, repeat?, proposal } | null
// evidence: the cases it rests on (evidenceOf). A proposal turned down with a wording of the person's comes back in it.
export function proposalFor(ROOT, id, { components = [], authored } = {}) {
  const doc = readLessonsFile(ROOT), seen = readSeen(ROOT);
  const evidence = evidenceOf(ROOT, id, { doc, seen });
  const lesson = doc.lessons.find((l) => l.id === id);
  if (lesson) {
    const p = proposeGuard(lesson, { components, authored });
    const text = textAfterNo(doc.answers[id], p.text);
    return { id, lesson, evidence, proposal: text !== p.text && p.form !== 'check' ? { ...p, text } : p };
  }
  const m = /^R-(page|edit|judge)-(\w+)$/.exec(String(id));
  const rule = m && REPEAT_RULES[`${m[1]}:${m[2]}`];
  if (rule) {
    const r = seen.repeats[`${m[1]}:${m[2]}`] ?? { times: 0, places: {} };
    return { id, evidence, repeat: { kind: `${m[1]}:${m[2]}`, times: r.times, places: Object.keys(r.places ?? {}) }, proposal: { form: rule.form, kind: 'rule', text: textAfterNo(doc.answers[id], rule.text), place: repeatPlace(rule.form) } };
  }
  return null;
}

// Write a check's guard where it belongs. Pure: given the files as read, → { authored?, config? } as they become.
// rule: the team's rule the guard holds (rule-checks.mjs), kept with it so the guard says which rule it is; its id is
// then the rule's own key, never a lesson's.
// holds: where it holds. A pairing or an import has a place of its own in those files, which says nothing of where, so
// one the edit check can see a place or an exception of is kept as a guard instead, with it.
const seenPlace = (h) => !!h && [...(h.in ?? []).filter((p) => p.kind !== 'component'), ...(h.except ?? [])].some((p) => p.kind !== 'words' && p.kind !== 'everywhere');
export function withGuard(guard, { authored = {}, config = {}, id = null, say = null, rule = null, holds = null } = {}) {
  const placed = seenPlace(holds);
  if (guard.kind === 'pairing' && !placed) {
    const comps = { ...(authored.components ?? {}) };
    const at = Object.keys(comps).find((n) => norm(n) === norm(guard.parent)) ?? guard.parent;
    const entry = { ...(comps[at] ?? {}) };
    const list = Array.isArray(entry.neverCombineWith) ? entry.neverCombineWith : [];
    if (!list.some((x) => norm(x) === norm(guard.child))) entry.neverCombineWith = [...list, guard.child];
    comps[at] = entry;
    return { authored: { ...authored, components: comps } };
  }
  if (guard.kind === 'import' && !placed) return { config: { ...config, imports: { ...(config.imports ?? {}), replaced: { ...(config.imports?.replaced ?? {}), [guard.from]: guard.to } } } };
  const guards = (Array.isArray(authored.guards) ? authored.guards : []).filter((g) => (rule ? g?.key !== id : g?.lesson !== id));
  const { kind, ...rest } = guard;
  return { authored: { ...authored, guards: [...guards, rule ? { key: id, rule: flat(rule), kind, ...rest } : { lesson: id, kind, ...rest, ...(say ? { say } : {}), ...(holds ? { holds } : {}) }] } };
}

// A check turned off (a no after a yes): the guard taken back out of where withGuard wrote it. → { authored } | { config }
export function withoutGuard(guard, { authored = {}, config = {}, id = null } = {}) {
  const listed = (Array.isArray(authored.guards) ? authored.guards : []).some((g) => g?.key === id || (id && g?.lesson === id));
  if (guard.kind === 'pairing' && !listed) {
    const comps = { ...(authored.components ?? {}) };
    const at = Object.keys(comps).find((n) => norm(n) === norm(guard.parent));
    if (!at) return { authored };
    const entry = { ...comps[at] }, list = (Array.isArray(entry.neverCombineWith) ? entry.neverCombineWith : []).filter((x) => norm(x) !== norm(guard.child));
    if (list.length) entry.neverCombineWith = list; else delete entry.neverCombineWith;
    if (Object.keys(entry).length) comps[at] = entry; else delete comps[at];
    return { authored: { ...authored, components: comps } };
  }
  if (guard.kind === 'import' && !listed) { const replaced = { ...(config.imports?.replaced ?? {}) }; delete replaced[guard.from]; return { config: { ...config, imports: { ...(config.imports ?? {}), replaced } } }; }
  return { authored: { ...authored, guards: (Array.isArray(authored.guards) ? authored.guards : []).filter((g) => g?.key !== id && !(id && g?.lesson === id)) } };
}

// A person's answer to a proposal, recorded with who and when. A yes to a check writes its guard here, into the
// engine's own file (the authored contract) or the project's config (an import), where writes.engine lets it; a step
// or a rule is written by the command that writes that place (the agent rules, the intent layer's draft), which the
// caller runs. A yes needs the proposal's evidence: with no case recorded it is refused, saying what is missing.
// A no keeps what would get it accepted (wouldAccept: more, new or narrower, WOULD_ACCEPT), the person's reason
// (because) and, for a narrower wording, the words they would accept (rule), with the evidence it had then.
// → { answer, proposal, evidence, wrote: [file] | [], next: null | 'agent-rules' | 'draft', blocked?: why, wouldAccept? }
// where and except: the place it holds in and the nearest cases where it must not, in the person's words. A yes needs
// both (the place may already be known: the component or the file it was said of). insteadOf: a kept lesson this one
// replaces, retired. join: a kept lesson this one is joined with, rule being the one rule that says both. oneOff: with a
// no, kept as the exception it was, never proposed again. facts, decisions: what the comparison reads the kept ones by.
// tried: what a trial of it over the screens already built would have flagged (tryGuard), kept with the answer.
export function answerProposal(ROOT, id, answer, { components = [], cfg = {}, by = null, at = new Date().toISOString(), rule = null, may = 'yes', wouldAccept = null, because = null, where = null, except = null, insteadOf = null, join: joined = null, oneOff = false, facts = null, decisions = [], tried = null } = {}) {
  if (!['yes', 'no'].includes(answer)) throw new Error('an answer is yes or no');
  if (wouldAccept && (answer !== 'no' || !WOULD_ACCEPT[wouldAccept])) throw new Error(answer !== 'no' ? 'what would get a proposal accepted goes with a no' : `what would get it accepted is one of ${Object.keys(WOULD_ACCEPT).join(', ')}`);
  const authoredFile = cfg.contracts?.authored ?? 'contract.authored.json';
  const p = proposalFor(ROOT, id, { components, authored: authoredFile });
  if (!p) throw new Error(`no lesson or proposed rule is called ${id}`);
  const doc = readLessonsFile(ROOT);
  const others = [insteadOf, joined].filter(Boolean);
  for (const o of others) if (doc.answers[o]?.answer !== 'yes' || doc.answers[o].retired || o === id) throw new Error(`${o} is not a lesson kept now, so ${id} cannot take its place`);
  if (joined && !flat(rule)) throw new Error('joining two lessons needs the one rule that says both: --rule "<the sentence>"');
  const proposal = joined && answer === 'yes' ? proposeGuard({ ...(p.lesson ?? {}), what: rule, rule }, { components, authored: authoredFile })
    : rule && answer === 'yes' && p.proposal.form !== 'check' ? { ...p.proposal, text: end(capital(rule)) } : p.proposal;
  const holds = placeOfProposal({ lesson: p.lesson, proposal, where, except, components, before: doc.answers[id]?.holds ?? null });
  const read = (f) => { try { return JSON.parse(readFileSync(join(ROOT, f), 'utf8')); } catch { return {}; } };
  if (answer === 'yes') {
    const missing = missingEvidence(p.evidence, proposal);
    if (missing.length) { const e = new Error(`${id} cannot be approved yet, because it names no evidence. Missing: ${missing.join(' and ')}. Run the review or the check that finds it again, and answer once its cases are kept`); e.missing = missing; throw e; }
    const unsaid = missingPlace(holds);
    if (unsaid.length) { const e = new Error(`${id} cannot be approved yet, because a rule says where it holds and the nearest case where it must not. Missing: ${unsaid.join(' and ')}. Ask the person, and answer again with their words`); e.missing = unsaid; throw e; }
    const system = facts ?? { components: Object.fromEntries(components.map((c) => [c, { props: {} }])) };
    const asks = keptAsks({ lessons: doc.lessons, answers: doc.answers, authored: read(authoredFile), config: read('ds-config.json'), decisions, facts: system });
    const clash = clashWith(asks, { claims: asksOf({ guard: proposal.guard, text: proposal.text, component: p.lesson?.component ?? null, holds }, system), not: [id, ...others] });
    if (clash.length) { const e = new Error(clashLines({ id, text: proposal.text, holds, by, at }, clash).join('\n')); e.clash = clash; throw e; }
  }
  const before = doc.answers[id]?.answer === 'no' ? doc.answers[id] : null;
  const evidence = { count: p.evidence.count, wheres: [...new Set(p.evidence.cases.map((c) => c.where).filter(Boolean))], kinds: [...new Set(p.evidence.cases.map((c) => c.kind).filter(Boolean))], text: proposal.text };
  const accept = answer === 'no' && wouldAccept ? { need: wouldAccept, ...(flat(because) ? { said: flat(because) } : {}), ...(wouldAccept === 'narrower' && flat(rule) ? { wording: flat(rule) } : {}) } : null;
  const wrote = [];
  let next = null, blocked = null;
  const write = (made) => {
    if (made.authored) { writeFileSync(join(ROOT, authoredFile), JSON.stringify(made.authored, null, 2) + '\n'); wrote.push(authoredFile); }
    if (made.config) { writeFileSync(join(ROOT, 'ds-config.json'), JSON.stringify(made.config, null, 2) + '\n'); wrote.push('ds-config.json'); }
  };
  if (answer === 'yes' && proposal.form === 'check') {
    if (may === 'no') blocked = 'this project does not let the engine write its own files (ds-config.json → writes.engine): the guard is a task for whoever owns them';
    else write(withGuard(proposal.guard, { authored: read(authoredFile), config: read('ds-config.json'), id, say: p.lesson ? `${p.lesson.why}` : null, holds }));
  }
  // A step or a rule for one place stays with it: every agent is given it once it is widened, or its case comes back.
  const narrow = answer === 'yes' && proposal.form !== 'check' && !isWide(holds);
  if (answer === 'yes' && proposal.form === 'agent') next = narrow ? 'narrow' : 'agent-rules';
  if (answer === 'yes' && proposal.form === 'guideline') next = narrow ? 'narrow' : 'draft';
  // The no it was turned down with stays beside the new answer: what was asked for, and what came of it.
  const turnedDown = before ? { at: before.at ?? null, by: before.by ?? null, ...(before.wouldAccept ? { wouldAccept: before.wouldAccept } : {}), ...(before.evidence ? { evidence: before.evidence } : {}) } : null;
  doc.answers[id] = { answer, form: proposal.form, text: proposal.text, place: proposal.place, ...(proposal.guard ? { guard: proposal.guard } : {}), ...(answer === 'yes' ? { holds } : {}), ...(answer === 'no' && oneOff ? { oneOff: true } : {}), ...(tried && answer === 'yes' ? { tried: { files: tried.files, flagged: tried.hits.length } } : {}), ...(others.length && answer === 'yes' ? { [joined ? 'joins' : 'insteadOf']: joined ?? insteadOf } : {}), ...(p.repeat ? { repeat: p.repeat } : {}), ...(blocked ? { blocked } : {}), evidence, ...(accept ? { wouldAccept: accept } : {}), ...(turnedDown ? { turnedDown } : {}), by: by || null, at };
  writeLessonsFile(ROOT, doc);
  const retired = [];
  if (answer === 'yes') for (const o of others) { const x = retireLesson(ROOT, o, { cfg, by, at, may, why: joined ? `joined into ${id}` : `replaced by ${id}` }); wrote.push(...x.wrote.filter((f) => !wrote.includes(f))); retired.push(o); }
  return { answer, proposal, evidence: p.evidence, holds: answer === 'yes' ? holds : null, wrote: [...new Set(wrote)], next, retired, ...(blocked ? { blocked } : {}), ...(accept ? { wouldAccept: accept } : {}), ...(answer === 'no' && oneOff ? { oneOff: true } : {}), lesson: p.lesson ?? null, repeat: p.repeat ?? null };
}

// Where a proposal holds: the place the person gave, else the one the lesson was kept with, else the case it was said of
// (its component, the component its guard is on, the file the line was in). Never everywhere unless a person said so.
export function placeOfProposal({ lesson = null, proposal = null, where = null, except = null, components = [], before = null } = {}) {
  const given = holdsFrom({ where: where ?? [], except: except ?? [] }, components);
  const had = before ?? lesson?.holds ?? null;
  const said = where != null && [where].flat().some((x) => flat(x));
  let place = said ? given.in : had?.in ?? [], wide = said ? !given.in.length : !!had?.wide || (!lesson && !had?.in?.length);   // a finding that repeats came back already
  if (!said && !place.length && !wide) {
    const g = proposal?.guard, on = lesson?.component ?? g?.component ?? g?.parent ?? null;
    place = holdsFrom({ where: on ? [on] : lesson?.edit?.file ? [lesson.edit.file] : [] }, on ? [...components, on] : components).in;
  }
  return { in: place, except: given.except.length ? given.except : had?.except ?? [], ...(wide ? { wide: true } : {}) };
}
export function missingPlace(holds) {
  const out = [];
  if (!holds?.in?.length && !holds?.wide) out.push('where it holds (--where "<a component, a screen, a folder, a product, below 600px, the dark theme, or everywhere>")');
  if (!holds?.except?.length) out.push('the nearest case where it must not hold (--except "<that case>")');
  return out;
}

// Change where a kept lesson holds: narrowed, given another exception, or widened to everywhere. Its guard is written
// again with the new place, and the new place is held to the others kept, as a yes is. → { holds, wrote, wide }
export function placeLesson(ROOT, id, { where = null, except = null, components = [], cfg = {}, by = null, at = new Date().toISOString(), may = 'yes', facts = null, decisions = [] } = {}) {
  const doc = readLessonsFile(ROOT), a = doc.answers[id];
  if (a?.answer !== 'yes' || a.retired) throw new Error(`${id} is not a lesson kept now, so it has no place to change`);
  const lesson = doc.lessons.find((l) => l.id === id) ?? null;
  const more = [except ?? []].flat().filter((x) => flat(x));
  const fresh = placeOfProposal({ lesson, proposal: a, where, except: more.length ? more : null, components, before: a.holds ?? { in: [], except: [], wide: true } });
  // An exception given beside those it has is one more, never instead of them.
  const holds = { ...fresh, except: [...(a.holds?.except ?? []), ...fresh.except].filter((p, i, all) => all.findIndex((q) => q.said === p.said) === i) };
  const unsaid = missingPlace(holds);
  if (unsaid.length) { const e = new Error(`${id} needs both its place and its nearest exception. Missing: ${unsaid.join(' and ')}`); e.missing = unsaid; throw e; }
  const file = cfg.contracts?.authored ?? 'contract.authored.json';
  const read = (f) => { try { return JSON.parse(readFileSync(join(ROOT, f), 'utf8')); } catch { return {}; } };
  const system = facts ?? { components: Object.fromEntries(components.map((c) => [c, { props: {} }])) };
  const clash = clashWith(keptAsks({ lessons: doc.lessons, answers: doc.answers, authored: read(file), config: read('ds-config.json'), decisions, facts: system }), { claims: asksOf({ guard: a.guard, text: a.text, component: lesson?.component ?? null, holds }, system), not: [id] });
  if (clash.length) { const e = new Error(clashLines({ id, text: a.text, holds, by, at }, clash).join('\n')); e.clash = clash; throw e; }
  const wrote = [];
  if (a.guard && !a.blocked && may !== 'no') {
    const out = withoutGuard(a.guard, { authored: read(file), config: read('ds-config.json'), id });
    const back = withGuard(a.guard, { authored: out.authored ?? read(file), config: out.config ?? read('ds-config.json'), id, say: lesson?.why ?? null, holds });
    const authored = back.authored ?? out.authored, config = back.config ?? out.config;
    if (authored) { writeFileSync(join(ROOT, file), JSON.stringify(authored, null, 2) + '\n'); wrote.push(file); }
    if (config) { writeFileSync(join(ROOT, 'ds-config.json'), JSON.stringify(config, null, 2) + '\n'); wrote.push('ds-config.json'); }
  }
  doc.answers[id] = { ...a, holds, placed: { by: by || null, at } };
  writeLessonsFile(ROOT, doc);
  return { holds, wrote, wide: isWide(holds), form: a.form, text: a.text, lesson };
}

// Take a lesson out of use without losing it: its guard goes off and stays beside the others marked retired, so the case
// it held is still seen when it returns, and the lesson is offered for a second look. → { wrote }
export function retireLesson(ROOT, id, { cfg = {}, by = null, at = new Date().toISOString(), why = null, may = 'yes' } = {}) {
  const doc = readLessonsFile(ROOT), a = doc.answers[id];
  if (a?.answer !== 'yes' || a.retired) throw new Error(`${id} is not a lesson kept now, so there is nothing to retire`);
  const wrote = [];
  if (a.guard && !a.blocked && may !== 'no') {
    const file = cfg.contracts?.authored ?? 'contract.authored.json';
    const read = (f) => { try { return JSON.parse(readFileSync(join(ROOT, f), 'utf8')); } catch { return {}; } };
    const out = withoutGuard(a.guard, { authored: read(file), config: read('ds-config.json'), id });
    if (out.config) { writeFileSync(join(ROOT, 'ds-config.json'), JSON.stringify(out.config, null, 2) + '\n'); wrote.push('ds-config.json'); }
    const authored = out.authored ?? read(file);
    authored.guards = [...(Array.isArray(authored.guards) ? authored.guards : []), { lesson: id, ...a.guard, ...(a.holds ? { holds: a.holds } : {}), retired: day(at) }];
    writeFileSync(join(ROOT, file), JSON.stringify(authored, null, 2) + '\n'); wrote.push(file);
  }
  const { keptOn, ...rest } = a;
  doc.answers[id] = { ...rest, retired: { at, by: by || null, why: flat(why) || null } };
  writeLessonsFile(ROOT, doc);
  return { wrote };
}
// The person keeps a lesson that was offered for retirement: the wait starts again from today.
export function keepLesson(ROOT, id, { by = null, at = new Date().toISOString() } = {}) {
  const doc = readLessonsFile(ROOT), a = doc.answers[id];
  if (a?.answer !== 'yes' || a.retired) throw new Error(`${id} is not a lesson kept now, so there is nothing to retire`);
  doc.answers[id] = { ...a, keptOn: { at, by: by || null } };
  writeLessonsFile(ROOT, doc);
}

// What a guard would have flagged on the screens and prototypes already built, before anyone says yes to it.
// files: usage-map.mjs productFiles ([{ file, text, productName, prototype }]). → { files, hits: [{ file, line, text }] }
export function tryGuard(guard, files = [], { holds = null } = {}) {
  const hits = [];
  if (!guard) return { files: 0, hits };
  for (const f of files) {
    const lines = String(f.text ?? '').split('\n').length;
    for (const x of guardFindings(f.text, new Set(Array.from({ length: lines }, (_, i) => i + 1)), [{ lesson: null, ...guard, ...(holds ? { holds } : {}) }], { file: f.file, product: f.productName ?? null, quiet: true })) hits.push({ file: f.file, line: x.line, text: x.text, prototype: !!f.prototype });
  }
  return { files: files.length, hits };
}
export function triedLines(tried, { most = 5 } = {}) {
  if (!tried?.files) return ['   Tried on what is already built: no screen or prototype to try it on yet.'];
  const n = tried.hits.length;
  return [`   Tried on the ${tried.files} screen${tried.files === 1 ? '' : 's'} and prototypes already built: ${n ? `it would have flagged ${n} place${n === 1 ? '' : 's'}` : 'it would have flagged nothing'}.`,
    ...tried.hits.slice(0, most).map((h) => `     ${h.file}:${h.line}`), ...(n > most ? [`     and ${n - most} more`] : [])];
}
// Where a yes was written beyond the file itself: the draft made for a rule, or the agent files updated.
export function noteWritten(ROOT, id, where) {
  const doc = readLessonsFile(ROOT);
  if (!doc.answers[id]) return;
  doc.answers[id] = { ...doc.answers[id], written: [...new Set([...(doc.answers[id].written ?? []), ...[where].flat()])] };
  writeLessonsFile(ROOT, doc);
}

// A step's or a rule's words with where they hold: the exception always, and the place when it is not everywhere.
export const placedText = (a) => (a?.holds ? `${end(a.text)} It ${isWide(a.holds) ? `does not hold ${holdsSaid({ in: [], except: a.holds.except }).replace(/^everywhere, but not /, '')}` : `holds ${holdsSaid(a.holds)}`}.` : a?.text ?? '');
// Whether a lesson's words go to every agent: it holds everywhere, or the same case came back since it was kept.
export const forEveryone = (id, a, { back = [], sightings = [] } = {}) => !a.holds || isWide(a.holds) || [...back, ...sightings].some((x) => x.id === id && String(x.at) > String(a.at));
// The steps in the agent rules that lessons became: every yes to a step still in use, in the order said. One kept for a
// single place joins them once its case comes back or a person widens it.
export function agentSteps(ROOT) {
  const doc = readLessonsFile(ROOT), { sightings } = readSeen(ROOT);
  return Object.entries(doc.answers).filter(([id, a]) => a.answer === 'yes' && !a.retired && a.form === 'agent' && forEveryone(id, a, { back: doc.back, sightings })).sort(([, a], [, b]) => String(a.at).localeCompare(String(b.at))).map(([, a]) => placedText(a));
}
// The guards a yes wrote into the authored contract, as the edit check reads them.
// A team's rule held as a check adds two kinds (rule-checks.mjs): a prop or slot a component always has (requires), and
// how many of a component one screen holds at most (max).
// How two components sit together (placement) is read from the page's order (side-by-side.mjs).
// A pairing or an import is one too where it has a place of its own (withGuard). A retired one holds nothing.
export const GUARD_KINDS = ['props', 'value', 'requires', 'max', 'pairing', 'import', 'placement'];
const listedGuards = (authored) => (Array.isArray(authored?.guards) ? authored.guards.filter((g) => g && GUARD_KINDS.includes(g.kind)) : []);
export const guardsOf = (authored = {}) => listedGuards(authored).filter((g) => !g.retired);
export const retiredGuards = (authored = {}) => listedGuards(authored).filter((g) => g.retired);

// ── The edit check reads the guards ─────────────────────────────────────────────────────────────────────────────
// Each opening tag of a component, with the lines it spans and its props as written. Props across several lines
// count: a tag written one prop per line is the same tag. attrs: every attribute it writes, with a value or without
// (dense, :rows, label={x}); spread: it passes props it does not name ({...rest}, v-bind="x"); body: what is between it
// and its closing tag ('' when it closes itself).
export function tagsOf(text, component) {
  const k = norm(component);
  const out = [];
  const re = /<([A-Za-z][\w.-]*)\b((?:[^>"'{}]|"[^"]*"|'[^']*'|\{[^{}]*\})*)\/?>/g;
  let m;
  while ((m = re.exec(text))) {
    const tag = m[1];
    // An Angular component may be an attribute on a plain element (<button acme-button>): its name with the same prefix.
    const prefixed = (n) => n.includes('-') && norm(n).endsWith(k) && /^[a-z]{1,4}$/.test(norm(n).slice(0, -k.length));
    if (norm(tag) !== k && !prefixed(tag) && !m[2].replace(/"[^"]*"|'[^']*'|\{[^{}]*\}/g, ' ').split(/\s+/).some((n) => /^[a-z][\w-]*$/.test(n) && prefixed(n))) continue;
    const from = text.slice(0, m.index).split('\n').length;
    const to = from + m[0].split('\n').length - 1;
    // A value written as itself, in each framework's way: size="large", size={'large'}, :size="'large'", [size]="'large'",
    // .size=${'large'}. A bound name (:size="chosen") is a variable, and what it holds is not known here.
    const props = {};
    for (const x of m[2].matchAll(/(?:^|\s)(:|\.|\?|v-bind:|\[)?([\w-]+)\]?\s*=\s*(\$?\{\s*)?(?:"\s*'([^']*)'\s*"|'\s*"([^"]*)"\s*'|(["'`])([^"'`]*)\6)/g)) {
      const bound = x[1] === ':' || x[1] === 'v-bind:' || x[1] === '[';
      if (bound && x[7] !== undefined && !/^(?:true|false|\d+)$/.test(x[7].trim())) continue;
      props[x[2].toLowerCase()] = x[4] ?? x[5] ?? x[7];
    }
    const bare = m[2].replace(/"[^"]*"|'[^']*'|\{[^{}]*\}/g, ' ');
    const attrs = new Set([...bare.matchAll(/(?:^|\s)(?:[:@#.?]|v-bind:|v-slot:|\[\(?|\()?([\w-]+)/g)].map((x) => x[1].toLowerCase()));
    const spread = /\{\s*\.\.\./.test(m[2]) || /(?:^|\s)v-bind\s*=/.test(m[2]);
    let body = '';
    if (!m[0].endsWith('/>')) {
      // Its closing tag, past any of the same component inside it.
      const close = new RegExp(`<(/?)${tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[\\s>/])`, 'g');
      close.lastIndex = m.index + m[0].length;
      let depth = 1, c;
      while ((c = close.exec(text))) { depth += c[1] ? -1 : 1; if (!depth) { body = text.slice(m.index + m[0].length, c.index); break; } }
      if (depth) body = text.slice(m.index + m[0].length);
    }
    out.push({ from, to, last: to + body.split('\n').length - 1, props, attrs, spread, body });
  }
  return out;
}
// Whether a tag gives a slot its content: a named template (#header, v-slot:header), an element placed in it
// (slot="header"), or a prop of that name (React passes a slot as a prop).
const fillsSlot = (t, slot) => {
  const s = String(slot).toLowerCase(), esc = s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return t.attrs.has(s) || new RegExp(`(?:#|v-slot:)${esc}\\b|\\bslot\\s*=\\s*["']${esc}["']`, 'i').test(t.body);
};
// Whether a line of a file is about a component: its tag, its class, or the component's own file.
const about = (line, component, file) => {
  const k = norm(component);
  return norm(basename(String(file ?? '')).replace(/\.[^.]+$/, '')) === k
    || [...String(line).matchAll(/<\/?([A-Za-z][\w.-]*)|\.([A-Za-z][\w-]*)/g)].some((m) => norm(m[1] ?? m[2]) === k);
};
// → [{ line, text, kind: 'lesson', lesson }] for the lines the edit added. added: the lines' numbers (a Set).
// Each finding is one its guard's place covers (holds-where.mjs): a spot outside it, or in a case it leaves out, is none,
// and where the engine cannot see which, the finding says the place for whoever reads it to check.
// entryOf(component) → its catalog entry, for the names and defaults of the props a placement turns on.
export function guardFindings(fullText, added, guards = [], { file = null, product = null, entryOf = undefined } = {}) {
  const found = guards.flatMap((g) => {
    const list = findingsOf(fullText, added, [g], { file, entryOf });
    if (!g.holds) return list;
    const insideOf = (line) => (c) => tagsOf(String(fullText ?? ''), c).some((t) => line > t.from && line <= t.last);
    return list.flatMap((f) => {
      const at = appliesAt({ in: g.holds.in.filter((p) => p.kind !== 'component'), except: g.holds.except }, { file, product, text: fullText, line: f.line, css: g.kind === 'value', component: g.component ?? g.parent ?? null, insideOf: insideOf(f.line) });
      return at.yes ? [{ ...f, ...(at.unsure.length ? { text: `${f.text}. Check the place first: ${at.unsure.join(' and ')}` } : {}) }] : [];
    });
  });
  return found;
}
function findingsOf(fullText, added, guards, { file, entryOf }) {
  const out = [];
  const lines = String(fullText ?? '').split('\n');
  const why = (g) => (g.rule ? ` (the team's rule: "${flat(g.rule).replace(/\.$/, '')}")` : g.say ? ` (a lesson: ${flat(g.say).replace(/\.$/, '')})` : ' (a lesson)');
  const ruled = (g) => (g.rule ? 'is what a rule of the team rules out' : 'is what a lesson ruled out');
  const source = (g) => (g.rule ? 'a rule of the team' : 'a lesson');
  const quote = (g) => (g.rule ? ` ("${flat(g.rule).replace(/\.$/, '')}")` : g.say ? ` (${flat(g.say).replace(/\.$/, '')})` : '');
  const touched = (t) => { for (let i = t.from; i <= t.to; i++) if (added.has(i)) return true; return false; };
  const withProps = (g) => Object.entries(g.props ?? {}).map(([k, v]) => [k.toLowerCase(), String(v)]);
  const said = (want) => want.map(([k, v]) => `${k}="${v}"`).join(' and ');
  for (const g of guards) {
    // A prop or a slot the component always has: each tag the edit touched, with neither, and no props passed on unnamed.
    if (g.kind === 'requires' && g.component && (g.prop || g.slot)) {
      for (const t of tagsOf(String(fullText ?? ''), g.component)) {
        if (!touched(t) || t.spread) continue;
        const has = g.prop ? t.attrs.has(String(g.prop).toLowerCase()) : fillsSlot(t, g.slot);
        if (has) continue;
        out.push({ line: t.from, kind: 'lesson', lesson: g.lesson ?? null, ...(g.key ? { rule: g.key } : {}), text: `${g.component} without ${g.prop ? `\`${g.prop}\`` : `its ${g.slot} slot`}: ${source(g)} says it always has it${quote(g)}; ${g.prop ? `set ${g.prop}` : `give it the ${g.slot} slot`}` });
      }
    }
    // How many of a component (with these props) one screen holds at most: the file is the screen.
    if (g.kind === 'max' && g.component && Number.isFinite(Number(g.max))) {
      const want = withProps(g);
      const all = tagsOf(String(fullText ?? ''), g.component).filter((t) => want.every(([k, v]) => t.props[k] === v));
      const mine = all.filter(touched);
      if (all.length > Number(g.max) && mine.length) out.push({ line: mine[0].from, kind: 'lesson', lesson: g.lesson ?? null, ...(g.key ? { rule: g.key } : {}), text: `${all.length} ${g.component}${want.length ? ` with ${said(want)}` : ''} on one screen: ${source(g)} allows ${g.max} at most${quote(g)}; keep ${g.max}, and make the others another kind` });
    }
    if (g.kind === 'props' && g.component && g.props && Object.keys(g.props).length) {
      const want = Object.entries(g.props).map(([k, v]) => [k.toLowerCase(), String(v)]);
      for (const t of tagsOf(String(fullText ?? ''), g.component)) {
        let touched = false; for (let i = t.from; i <= t.to; i++) if (added.has(i)) touched = true;
        if (!touched || !want.every(([k, v]) => t.props[k] === v)) continue;
        out.push({ line: t.from, kind: 'lesson', lesson: g.lesson ?? null, ...(g.key ? { rule: g.key } : {}), text: `${g.component} with ${want.map(([k, v]) => `${k}="${v}"`).join(' and ')} ${ruled(g)}${why(g)}: write it another way, or ask the person` });
      }
    }
    if (g.kind === 'placement' && file) for (const f of placementsInFile(file, fullText, [g], { entryOf, touched: added })) out.push({ line: f.line, kind: 'lesson', lesson: g.lesson ?? null, ...(g.key ? { rule: g.key } : {}), text: f.message });
    // A component inside another, where the pairing has a place of its own.
    if (g.kind === 'pairing' && g.parent && g.child) {
      const inner = tagsOf(String(fullText ?? ''), g.child).filter(touched), outer = tagsOf(String(fullText ?? ''), g.parent);
      for (const t of inner) if (outer.some((o) => o.body && t.from >= o.from && t.to <= o.last && !(t.from === o.from && t.to === o.to && norm(g.parent) === norm(g.child)))) out.push({ line: t.from, kind: 'lesson', lesson: g.lesson ?? null, ...(g.key ? { rule: g.key } : {}), text: `${g.child} inside ${g.parent} ${ruled(g)}${why(g)}: put the ${g.child} beside it` });
    }
    if (g.kind === 'import' && g.from) lines.forEach((l, i) => {
      if (added.has(i + 1) && [...l.matchAll(/\b(?:from|import|require)\s*\(?\s*["'`]([^"'`]+)["'`]/g)].some((m) => m[1] === g.from || m[1].startsWith(`${g.from}/`))) out.push({ line: i + 1, kind: 'lesson', lesson: g.lesson ?? null, ...(g.key ? { rule: g.key } : {}), text: `an import from ${g.from} ${ruled(g)}${why(g)}${g.to ? `; import from ${g.to}` : ''}` });
    });
    if (g.kind === 'value' && g.value) {
      const v = String(g.value).toLowerCase();
      lines.forEach((l, i) => {
        if (!added.has(i + 1) || !l.toLowerCase().includes(v)) return;
        if (g.component && !about(l, g.component, file)) return;
        out.push({ line: i + 1, kind: 'lesson', lesson: g.lesson ?? null, ...(g.key ? { rule: g.key } : {}), text: `${g.value} ${ruled(g)}${g.component ? ` on ${g.component}` : ''}${why(g)}${g.use ? `; use ${g.use}` : ''}` });
      });
    }
  }
  return out;
}

// ── The view ────────────────────────────────────────────────────────────────────────────────────────────────────
// The system's component names, from what the last run wrote: the catalog, and Figma's components.
export function componentNamesOf(ROOT, cfg = null) {
  const json = (p) => { try { return JSON.parse(readFileSync(join(ROOT, p), 'utf8')); } catch { return {}; } };
  const c = cfg ?? json('ds-config.json');
  return [...new Set([...Object.keys(json(join(c.contracts?.out ?? 'contracts', 'catalog.json')).components ?? {}), ...Object.keys(json(c.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json').components ?? {})])].filter((n) => !n.startsWith('_'));
}

// Every lesson, what it became or what it is proposed to become, and whether it came back; the rules the repeats
// propose; the corrections waiting for a person. wrong: the findings marked wrong (wrong.mjs readWrong).
// → { lessons, proposed, corrections, counts }
// A lesson nothing matched for this many days is offered for retirement: half a year.
export const RETIRE_DAYS = 180;
export function lessonsView(ROOT, { components = componentNamesOf(ROOT), wrong = [], authored, now = new Date().toISOString() } = {}) {
  const doc = readLessonsFile(ROOT);
  const seen = readSeen(ROOT);
  const backOf = (id, since) => {
    const said = doc.back.filter((b) => b.id === id && (!since || String(b.at) > String(since))).map((b) => ({ at: b.at, how: `a person corrected it again${b.by ? ` (${b.by})` : ''}` }));
    const sighted = seen.sightings.filter((s) => s.id === id && (!since || String(s.at) > String(since))).map((s) => ({ at: s.at, how: s.how, where: s.where }));
    return [...said, ...sighted].sort((a, b) => String(a.at).localeCompare(String(b.at)));
  };
  // The last time anything matched a kept lesson: its yes, the day a person kept it on, or when its case was seen.
  const lastSeen = (id, a) => [a.at, a.keptOn?.at, ...backOf(id, a.at).map((b) => b.at)].filter(Boolean).sort().pop() ?? null;
  const placeOf = (id, a) => {
    if (a?.answer !== 'yes') return a?.oneOff ? { oneOff: true } : {};
    const since = lastSeen(id, a), idle = since ? Math.floor((Date.parse(now) - Date.parse(since)) / 86400000) : 0;
    return { ...(a.holds ? { holds: a.holds, holdsSaid: holdsSaid(a.holds) } : {}), ...(a.guard ? { guard: a.guard } : {}), ...(a.tried ? { tried: a.tried } : {}),
      ...(a.form !== 'check' && !a.retired ? { everyone: forEveryone(id, a, { back: doc.back, sightings: seen.sightings }) } : {}),
      ...(a.retired ? { retired: a.retired, ...(backOf(id, a.retired.at).length ? { secondLook: backOf(id, a.retired.at) } : {}) } : idle >= RETIRE_DAYS ? { retireOffer: { since, days: idle } } : {}) };
  };
  const one = (l) => {
    const evidence = evidenceOf(ROOT, l.id, { doc, seen });
    // Turned down, and what the no asked for is there now: proposed again, saying what changed since.
    if (doc.answers[l.id]?.answer === 'no') {
      const fresh = proposeGuard(l, { components, authored });
      const text = fresh.form === 'check' ? fresh.text : textAfterNo(doc.answers[l.id], fresh.text);
      const again = againOf(doc.answers[l.id], evidence, text);
      if (again) return { ...l, proposal: { ...fresh, text }, answer: null, answered: null, became: null, blocked: null, back: [], held: null, evidence: evidence.cases, again };
    }
    const a = doc.answers[l.id] ?? null;
    const proposal = a ? { form: a.form, text: a.text, place: a.place } : proposeGuard(l, { components, authored });
    const yes = a?.answer === 'yes';
    const back = yes ? backOf(l.id, a.at) : [];
    return { ...l, proposal, answer: a?.answer ?? null, answered: a ? { by: a.by, at: a.at } : null, became: yes && !a.blocked && !a.retired ? { form: a.form, place: a.place, text: a.text, at: a.at, written: a.written ?? [] } : null, blocked: a?.blocked ?? null, back, held: back.length ? back.every((b) => /check caught/.test(b.how)) : null, evidence: evidence.cases, ...(a?.answer === 'no' ? { heldUntil: heldUntil(a) } : {}), ...placeOf(l.id, a) };
  };
  const lessons = doc.lessons.map(one);
  // A finding marked wrong is a correction of the engine itself, and its guard is already written: the case its check
  // must pass (wrong.mjs). Shown with the others so the count is every correction.
  for (const w of wrong) lessons.push({ id: `W-${hash(w.key)}`, what: `${w.check} raised: ${w.what}`, why: w.why, component: w.component ?? null, source: 'wrong', from: w.check, by: w.by ?? null, at: w.at ?? null,
    proposal: { form: 'check', text: `a case ${w.check} must pass`, place: 'design-system-engine-wrong.json' }, answer: 'yes', answered: null,
    became: { form: 'check', place: 'design-system-engine-wrong.json', text: `a case ${w.check} must pass: it must stop raising this`, at: w.at ?? null, written: [] }, back: [], held: null });
  const proposed = proposedRules(ROOT, { answers: doc.answers });
  // The repeats a person said yes to, as lessons of their own: what they became, and whether the finding came back.
  for (const [id, a] of Object.entries(doc.answers)) {
    if (!id.startsWith('R-') || !a.repeat) continue;
    if (proposed.some((x) => x.id === id)) continue;   // turned down, and due again: it is a proposal, not a lesson
    const r = seen.repeats[a.repeat.kind];
    const after = a.answer === 'yes' ? (r?.hits ?? []).filter((h) => String(h) > String(a.at)).map((at) => ({ at, how: a.form === 'agent' ? 'the edit check found it again' : String(a.repeat.kind).startsWith('judge:') ? 'a model judging the page found it again' : String(a.repeat.kind).startsWith('proto:') ? 'a model judging a prototype against its request found it again' : 'the page review found it again' })) : [];
    lessons.push({ id, what: a.text, why: `found ${a.repeat.times} times${a.repeat.places?.length ? ` (${a.repeat.places.slice(0, 4).join(', ')}${a.repeat.places.length > 4 ? ` +${a.repeat.places.length - 4}` : ''})` : ''}`, component: null, source: 'repeat', from: a.repeat.kind, by: a.by, at: a.at,
      proposal: { form: a.form, text: a.text, place: a.place }, answer: a.answer, answered: { by: a.by, at: a.at },
      became: a.answer === 'yes' && !a.retired ? { form: a.form, place: a.place, text: a.text, at: a.at, written: a.written ?? [] } : null, back: after, held: after.length ? false : null, evidence: repeatCases(r, r?.source), ...(a.answer === 'no' ? { heldUntil: heldUntil(a) } : {}), ...placeOf(id, a) });
  }
  const corrections = seen.corrections.map((c, i) => ({ n: i + 1, ...c }));
  const counts = {
    lessons: lessons.length,
    held: lessons.filter((l) => l.became).length,
    byForm: Object.fromEntries(Object.keys(FORMS).map((f) => [f, lessons.filter((l) => l.became?.form === f).length])),
    waiting: lessons.filter((l) => !l.answer).length,
    back: lessons.filter((l) => l.back.length).length,
    proposed: proposed.length,
    retired: lessons.filter((l) => l.retired).length,
    retire: lessons.filter((l) => l.retireOffer).length,
    again: lessons.filter((l) => l.secondLook).length,
    corrections: corrections.length,
  };
  return { lessons, proposed, corrections, counts };
}

// The guard a lesson that came back had, in words: which one did not hold. A check that caught it held; the agent was
// still not told before it wrote.
export function backSaid(l) {
  if (!l.back?.length) return null;
  const last = l.back[l.back.length - 1];
  const guard = l.became ? `${FORMS[l.became.form].said} (${l.became.place})` : 'no guard yet';
  const held = l.became?.form === 'check' && l.back.every((b) => /check caught/.test(b.how));
  return `came back ${l.back.length} time${l.back.length === 1 ? '' : 's'}, last on ${day(last.at)}${last.where ? ` in ${last.where}` : ''} (${last.how}): ${held ? `${guard} held and caught it; the agent was not told before it wrote` : `${guard} did not hold`}`;
}

// The run's one line. → a string, or null when there is nothing to say.
export function lessonsLine(view) {
  const c = view?.counts;
  if (!c || (!c.lessons && !c.proposed && !c.corrections)) return null;
  const forms = Object.entries(c.byForm).filter(([, n]) => n).map(([f, n]) => `${n} ${f === 'check' ? (n === 1 ? 'check' : 'checks') : f === 'agent' ? (n === 1 ? 'agent step' : 'agent steps') : (n === 1 ? 'guideline' : 'guidelines')}`);
  const parts = [`${c.lessons} lesson${c.lessons === 1 ? '' : 's'}${c.held ? ` (${c.held} held: ${forms.join(', ')})` : ''}`];
  if (c.waiting) parts.push(`${c.waiting} waiting for a yes`);
  if (c.proposed) parts.push(`${c.proposed} rule${c.proposed === 1 ? '' : 's'} proposed from repeated findings`);
  if (c.corrections) parts.push(`${c.corrections} correction${c.corrections === 1 ? '' : 's'} of an agent's edit to confirm`);
  if (c.again) parts.push(`${c.again} retired, and ${c.again === 1 ? 'its case' : 'their cases'} came back`);
  if (c.retire) parts.push(`${c.retire} to retire, matched by nothing for half a year`);
  if (c.back) { const b = view.lessons.filter((l) => l.back.length && !l.held); parts.push(`${c.back} came back${b.length ? ` (${[...new Set(b.map((l) => (l.became ? FORMS[l.became.form].said : 'no guard')))].join(', ')} did not hold)` : ''}`); }
  return `Lessons: ${parts.join(' · ')}. rms-design-system-engine --lessons lists them.`;
}

// Every lesson as people read it, for --lessons. → lines
export function lessonsLines(view) {
  const out = [];
  // A proposal back after a no: when it was turned down, what was asked for, and what changed since.
  const again = (g) => {
    if (!g) return;
    out.push(`      turned down${g.by ? ` by ${g.by}` : ''}${g.at ? ` on ${day(g.at)}` : ''} until there was ${g.asked}${g.because ? `, because ${flat(g.because).replace(/\.$/, '')}` : ''}`);
    for (const c of g.since) out.push(`      changed since: ${c}`);
  };
  const lesson = (l) => {
    out.push(`  ${l.id}  ${l.component ? `${l.component}: ` : ''}${l.what}`);
    if (l.why) out.push(`      why: ${l.why}${l.by ? ` (${l.by}${l.at ? `, ${day(l.at)}` : ''})` : l.at ? ` (${day(l.at)})` : ''}`);
    if (l.became) out.push(`      became ${FORMS[l.became.form].said}: ${l.became.text} → ${l.became.place}${l.became.written?.length ? ` (${l.became.written.join(', ')})` : ''}`);
    else if (l.retired) out.push(`      retired${l.retired.by ? ` by ${l.retired.by}` : ''} on ${day(l.retired.at)}${l.retired.why ? `: ${flat(l.retired.why)}` : ''}. Kept, and it guards nothing`);
    else if (l.oneOff) out.push(`      a one-off${l.answered?.by ? `, said ${l.answered.by}` : ''}: it guards nothing and is not proposed again`);
    else if (l.answer === 'no') out.push(`      not made a guard (answered no${l.answered?.by ? ` by ${l.answered.by}` : ''})${l.heldUntil ? `. Held until there is ${l.heldUntil}` : ''}`);
    else if (l.blocked) out.push(`      a yes, not written: ${l.blocked}`);
    else {
      out.push(`      proposed${l.again ? ' again' : ''} as ${FORMS[l.proposal.form].said}: ${l.proposal.text} → ${l.proposal.place}`);
      again(l.again);
      if (l.evidence?.length && l.source !== 'wrong') out.push(`      seen in: ${evidenceSaid(l.evidence)}`);
    }
    if (l.became && l.holdsSaid) out.push(`      holds ${l.holdsSaid}${l.everyone === false ? `. Agents elsewhere are not given it until its case comes back or a person widens it: --lesson-place ${l.id} --where everywhere` : ''}`);
    if (l.secondLook) out.push(`      👀 its case came back on ${day(l.secondLook[l.secondLook.length - 1].at)}: keep it again with --lesson-answer ${l.id} yes, or leave it retired`);
    if (l.retireOffer) out.push(`      💤 nothing matched it since ${day(l.retireOffer.since)}: retire it with --retire ${l.id}, or keep it with --retire ${l.id} no`);
    const b = l.retired ? null : backSaid(l);
    if (b) out.push(`      🔁 ${b}`);
  };
  if (view.lessons.length) { out.push(`🧠 ${view.lessons.length} lesson${view.lessons.length === 1 ? '' : 's'} (${LESSONS_FILE}):`); view.lessons.forEach(lesson); }
  if (view.proposed.length) {
    out.push(`📏 ${view.proposed.length} rule${view.proposed.length === 1 ? '' : 's'} proposed from findings that repeat:`);
    for (const r of view.proposed) {
      out.push(`  ${r.id}  ${r.text}${r.again ? ' (proposed again)' : ''}`, `      found ${r.times} times (${r.places.slice(0, 4).join(', ')}${r.places.length > 4 ? ` +${r.places.length - 4}` : ''}) → ${FORMS[r.form].said}, in ${r.place}`);
      again(r.again);
      out.push(r.evidence?.length ? `      seen in: ${evidenceSaid(r.evidence)}` : '      seen in: no case is recorded, so it cannot be approved yet. Run the review or the check that finds it again');
    }
  }
  if (view.corrections.length) {
    out.push(`✏️  ${view.corrections.length} line${view.corrections.length === 1 ? '' : 's'} an agent wrote that a person changed since (a correction to confirm):`);
    for (const c of view.corrections.slice(0, 20)) out.push(`  ${c.n}. ${c.file}: \`${c.text}\`${c.now ? ` → now \`${c.now}\`` : ' → taken out'}`);
  }
  return out;
}

// The lessons and the proposed rules as decisions (decisions.mjs), so they show where decisions already show: beside
// each component's Changelog, on the History page, in DECISIONS.md, and to an agent as what was ruled out. A finding
// marked wrong rules nothing out for an agent (the engine was the one wrong), so it is shown and never told.
export function lessonDecisions(view) {
  const out = [];
  for (const l of view?.lessons ?? []) {
    if (l.answer === 'no' && l.source === 'repeat') continue;
    const became = l.became ? `Became ${FORMS[l.became.form].said}: ${l.became.text} (${l.became.place})` : l.retired ? `Retired on ${day(l.retired.at)}` : l.oneOff ? 'Kept as a one-off, and it guards nothing' : l.answer === 'no' ? 'Not made a guard' : `Proposed as ${FORMS[l.proposal.form].said}: ${l.proposal.text}`;
    // One said of no component is about the one its check guards.
    out.push({ component: l.component ?? (l.became ? l.guard?.component ?? l.guard?.parent : null) ?? null, kind: l.source === 'repeat' ? 'rule' : 'lesson', what: l.source === 'repeat' ? l.what : `Lesson: ${l.what}`,
      // In force, it is named by what holds, never by the mistake it came from.
      ...(l.source !== 'repeat' && l.became?.text ? { title: String(l.became.text).replace(/\.$/, '') } : {}), ruledOut: l.source === 'repeat' || l.source === 'wrong' || l.retired ? [] : [l.what], why: l.why ?? null, by: l.by ?? null, at: l.at ?? null,
      from: l.source === 'wrong' ? 'the findings marked wrong' : 'the lessons', became, ...(backSaid(l) && !l.retired ? { back: backSaid(l) } : {}), lessonId: l.id, ...(l.became && l.guard ? { guard: l.guard } : {}), ...(l.holds ? { holds: l.holds, holdsSaid: l.holdsSaid } : {}), ...(l.tried ? { tried: l.tried } : {}), ...(l.everyone === false ? { narrow: true } : {}), ...(l.retired ? { retired: l.retired } : {}), ...(l.secondLook ? { secondLook: l.secondLook[l.secondLook.length - 1].at } : {}), ...(l.retireOffer ? { retireOffer: l.retireOffer } : {}), ...(l.oneOff ? { oneOff: true } : {}) });
  }
  for (const r of view?.proposed ?? []) out.push({ component: null, kind: 'proposed', what: r.text, ruledOut: [], why: `found ${r.times} times (${r.places.slice(0, 4).join(', ')})`, by: null, at: r.last ?? null, from: 'the findings that repeat', became: `Proposed as ${FORMS[r.form].said}, waiting for a yes: rms-design-system-engine --lesson-answer ${r.id} yes|no` });
  return out;
}

// Gathered from the project as every reader takes it.
export function projectLessons(ROOT, cfg = null) {
  return lessonsView(ROOT, { components: componentNamesOf(ROOT, cfg), wrong: readWrong(ROOT), authored: cfg?.contracts?.authored });
}
