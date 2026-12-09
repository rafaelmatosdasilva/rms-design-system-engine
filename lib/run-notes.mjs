// run-notes.mjs - what the engine did, kept on this computer, built so that nothing of the project can get in.
//
// The engine cannot get better at what people actually hit until it knows how it behaved in their runs: which check
// blocked somebody and whether they overrode it, which model judgement they disagreed with, which lesson became a
// guard that did not hold, where it crashed. None of that is about their project, and all of it is about the engine.
//
// ── Built, never cleaned up ──────────────────────────────────────────────────────
//
// The usual way to keep something like this is to collect what happened and then strip the private parts out of it.
// That is the wrong way round: stripping is a filter, a filter has holes, and the holes are found by whoever is
// harmed. So a note here is assembled instead. Every field is on a fixed list, and every value comes from one of the
// engine's own lists - a check id it registered, a finding kind it declared, a framework it supports, an outcome it
// has a word for, a file and line of its own. A value that is not on its list becomes `other`, never itself. A
// project's component names, token values, paths, requests, Figma ids and lessons have no field to land in, so there
// is nothing to strip and nothing to leak. `test/run-notes-leak.test.mjs` runs the engine over a project marked in
// every name and fails if one marker reaches a note.
//
// Nothing is sent. The notes sit in the project's own output folder, readable at any time, and Q303 is what asks a
// person whether to send one.
//
//   KEEPS                        every field a note may have, and where its values come from
//   note(kind, fields, lists)    one note, built: anything off the list becomes 'other'
//   writeNote(root, n, { env })  append it to the out folder's notes; false when notes are off
//   readNotes(root)              the notes kept, oldest first
//   noteLines(notes)             what they say, for a person reading them
//   crashNote(err, { engineDir }) a crash as a note: its kind, and the engine's own file and line
//   wanted(env)                  whether this run keeps notes at all
import { readFileSync, appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { OUT_DIR } from './names.mjs';

export const NOTES = 'run-notes.jsonl';
const dir = (root) => join(root, OUT_DIR);

// The only fields a note may have, and what each one is. A field not here cannot be written, whatever is passed.
export const KEEPS = {
  at: 'when, to the day: a note is never a clock on somebody\'s working hours',
  kind: 'what sort of note it is',
  engine: 'the engine\'s own commit',
  node: 'the major version of Node it ran on',
  os: 'the operating system family',
  framework: 'which of the frameworks the engine supports this project is built in',
  check: 'the check it is about, as lib/feature-checks.mjs names it',
  outcome: 'what happened, in the engine\'s own words',
  times: 'how many times, a whole number',
  file: 'a file of the engine\'s own, never the project\'s',
  line: 'a line in that file',
  fingerprint: 'the same problem, recognised again: a hash of the kind, the file and the line',
};

// Every value a note may carry, by field. Anything else becomes 'other'.
export const OUTCOMES = ['blocked', 'warned', 'overridden', 'agreed', 'disagreed', 'held', 'did-not-hold', 'crashed', 'other'];
export const KINDS = ['check', 'judgement', 'lesson', 'crash', 'other'];
export const FRAMEWORKS = ['vue', 'react', 'angular', 'lit', 'web-components', 'svelte', 'other'];
export const SYSTEMS = ['darwin', 'linux', 'win32', 'other'];

const OTHER = 'other';
const oneOf = (v, list) => (list.includes(String(v)) ? String(v) : OTHER);
const whole = (v) => { const n = Number(v); return Number.isInteger(n) && n >= 0 && n < 1e7 ? n : 0; };
const day = (at) => String(at ?? new Date().toISOString()).slice(0, 10);
// A path of the engine's own is kept from `lib/` on: an absolute path says who the person is and where they work.
const ownFile = (f) => { const m = /(?:^|[\\/])(lib[\\/][\w.-]+\.mjs)$/.exec(String(f ?? '').replace(/\\/g, '/')); return m ? m[1] : null; };

// A small, stable hash: the same problem gives the same number wherever it happens, and the number says nothing back.
export function fingerprint(parts = []) {
  let h = 2166136261;
  for (const ch of parts.filter(Boolean).join('|')) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

// One note, assembled. `lists` gives the ids this engine actually knows (checks, lessons), so a check id it never
// registered is `other` rather than whatever a caller passed.
export function note(kind, fields = {}, { checks = [], now = () => new Date().toISOString(), env = process.env, engine = null } = {}) {
  const f = ownFile(fields.file);
  const n = {
    at: day(fields.at ?? now()),
    kind: oneOf(kind, KINDS),
    engine: /^[0-9a-f]{7,40}$/.test(String(engine ?? '')) ? String(engine).slice(0, 12) : OTHER,
    node: whole(String(process.versions?.node ?? '').split('.')[0]),
    os: oneOf(env.DESIGN_SYSTEM_ENGINE_OS ?? process.platform, SYSTEMS),
  };
  if (fields.framework !== undefined) n.framework = oneOf(fields.framework, FRAMEWORKS);
  if (fields.check !== undefined) n.check = checks.includes(String(fields.check)) ? String(fields.check) : OTHER;
  if (fields.outcome !== undefined) n.outcome = oneOf(fields.outcome, OUTCOMES);
  if (fields.times !== undefined) n.times = whole(fields.times);
  if (f) { n.file = f; if (fields.line !== undefined) n.line = whole(fields.line); }
  n.fingerprint = fingerprint([n.kind, n.check, n.outcome, n.file, n.line]);
  return n;
}

// Notes are off on CI, which is nobody's run, and off wherever a person or a company says so.
export function wanted(env = process.env) {
  if (env.DESIGN_SYSTEM_ENGINE_NO_NOTES === '1') return false;
  if (env.CI && env.CI !== 'false' && env.CI !== '0') return false;
  return true;
}

// Appended, never rewritten: a note is what happened, and what happened does not change.
export function writeNote(root, n, { env = process.env } = {}) {
  if (!wanted(env) || !n) return false;
  try { mkdirSync(dir(root), { recursive: true }); appendFileSync(join(dir(root), NOTES), JSON.stringify(n) + '\n'); return true; } catch { return false; }
}

export function readNotes(root) {
  try {
    return readFileSync(join(dir(root), NOTES), 'utf8').split('\n').filter(Boolean)
      .map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
}

// A crash, as a note: what kind of error it was, and where in the engine's own code. The message is never kept - it
// is the one part of an error that carries whatever it was handed, which is the project's.
export function crashNote(err, { checks = [], engine = null, env = process.env } = {}) {
  const stack = String(err?.stack ?? '');
  const at = /(?:^|[\s(])((?:[^\s()]*[\\/])?lib[\\/][\w.-]+\.mjs):(\d+)/.exec(stack);
  return note('crash', {
    outcome: 'crashed',
    check: `${err?.name ?? 'Error'}`,
    file: at ? at[1] : null,
    line: at ? at[2] : undefined,
  }, { checks, engine, env });
}

// What the notes say, for whoever opens them. Grouped by what happened, most often first, since one note is noise
// and twenty of the same note is the thing worth knowing.
export function noteLines(notes = []) {
  if (!notes.length) return ['No notes: nothing this run did was worth keeping.'];
  const by = new Map();
  for (const n of notes) {
    const key = [n.kind, n.check, n.outcome].filter(Boolean).join(' · ');
    const was = by.get(key) ?? { key, times: 0, at: n.at, file: n.file, line: n.line };
    was.times += n.times || 1; was.at = n.at > was.at ? n.at : was.at;
    by.set(key, was);
  }
  return [...by.values()].sort((a, b) => b.times - a.times)
    .map((g) => `${g.times}×  ${g.key}${g.file ? `  (${g.file}${g.line ? `:${g.line}` : ''})` : ''}  last ${g.at}`);
}
