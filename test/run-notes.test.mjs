// run-notes.mjs - what the engine did, kept on this computer, built so nothing of the project can get in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tempDir } from './helpers.mjs';
import { OUT_DIR } from '../lib/names.mjs';
import { note, writeNote, readNotes, noteLines, crashNote, fingerprint, wanted, KEEPS, NOTES, OUTCOMES } from '../lib/run-notes.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (f) => readFileSync(join(ENGINE, f), 'utf8');
const CHECKS = ['codeconnect-check.mjs:no-contract', 'a11y-check.mjs:contrast'];

test('a note has only the fields the list allows, whatever it is handed', () => {
  const n = note('check', {
    check: CHECKS[0], outcome: 'overridden', times: 3,
    component: 'LoginCard', token: '--acme-brand', path: '/Users/someone/work/acme/src/Card.vue', prompt: 'make the card blue',
  }, { checks: CHECKS, engine: 'abc1234' });
  assert.deepEqual(Object.keys(n).filter((k) => !(k in KEEPS)), [], 'no field outside the list');
  const text = JSON.stringify(n);
  for (const leak of ['LoginCard', 'acme', 'someone', 'blue', 'Card.vue']) assert.doesNotMatch(text, new RegExp(leak, 'i'), leak);
});

test('a value the engine does not know becomes other, never itself', () => {
  const n = note('check', { check: 'acme-internal.mjs:secret-rule', outcome: 'exfiltrate', framework: 'AcmeKit', times: -5 }, { checks: CHECKS });
  assert.equal(n.check, 'other', 'a check id this engine never registered');
  assert.equal(n.outcome, 'other');
  assert.equal(n.framework, 'other');
  assert.equal(n.times, 0, 'a count that is not a count is zero');
  assert.equal(note('whatever', {}, { checks: CHECKS }).kind, 'other');
  assert.equal(note('check', {}, { checks: CHECKS, engine: 'not-a-commit' }).engine, 'other');
  // A check the engine does know is kept as itself: the whole point is to learn which check people override.
  assert.equal(note('check', { check: CHECKS[1] }, { checks: CHECKS }).check, CHECKS[1]);
});

test('only the engine\'s own files, and from lib/ on: an absolute path says where somebody works', () => {
  const mine = note('crash', { file: '/Users/someone/.claude/skills/rms-design-system-engine/lib/audit.mjs', line: 42 }, { checks: CHECKS });
  assert.equal(mine.file, 'lib/audit.mjs');
  assert.equal(mine.line, 42);
  assert.equal(note('crash', { file: '/Users/someone/work/acme/src/Card.vue', line: 9 }, { checks: CHECKS }).file, undefined, 'the project\'s file is no file');
  assert.equal(note('crash', { file: 'lib/audit.mjs', line: 'nine' }, { checks: CHECKS }).line, 0);
});

test('the day, never the hour: a note is not a clock on somebody\'s working hours', () => {
  assert.equal(note('check', { at: '2026-12-08T23:41:07.123Z' }, { checks: CHECKS }).at, '2026-12-08');
});

test('the same problem is recognised again, and the number says nothing back', () => {
  const a = note('crash', { file: 'lib/audit.mjs', line: 42, outcome: 'crashed' }, { checks: CHECKS });
  const b = note('crash', { file: 'lib/audit.mjs', line: 42, outcome: 'crashed', at: '2020-01-01' }, { checks: CHECKS });
  assert.equal(a.fingerprint, b.fingerprint, 'the same problem, twice');
  assert.notEqual(a.fingerprint, note('crash', { file: 'lib/guard.mjs', line: 42, outcome: 'crashed' }, { checks: CHECKS }).fingerprint);
  assert.match(a.fingerprint, /^[0-9a-f]{8}$/);
  assert.equal(fingerprint([]), fingerprint([]), 'and it is the same every time it is asked');
});

test('a crash keeps where it broke and never the message it was handed', () => {
  const err = new Error('could not read /Users/someone/work/acme/src/LoginCard.vue');
  err.stack = `Error: ${err.message}\n    at read (/home/someone/.claude/skills/rms-design-system-engine/lib/code-capture.mjs:118:7)\n    at run (/home/someone/work/acme/build.js:3:1)`;
  const n = crashNote(err, { checks: CHECKS });
  assert.equal(n.kind, 'crash');
  assert.equal(n.outcome, 'crashed');
  assert.equal(n.file, 'lib/code-capture.mjs', 'the engine\'s own frame, not the project\'s');
  assert.equal(n.line, 118);
  assert.doesNotMatch(JSON.stringify(n), /acme|someone|LoginCard/i, 'the message is the part that carries what it was handed');
});

test('written to the project\'s own folder, appended, and read back', () => {
  const dir = tempDir('notes-');
  assert.equal(writeNote(dir, note('check', { check: CHECKS[0], outcome: 'blocked' }, { checks: CHECKS }), { env: {} }), true);
  writeNote(dir, note('check', { check: CHECKS[0], outcome: 'overridden' }, { checks: CHECKS }), { env: {} });
  const back = readNotes(dir);
  assert.equal(back.length, 2);
  assert.deepEqual(back.map((n) => n.outcome), ['blocked', 'overridden'], 'oldest first');
  // A line that is not a note never breaks a run that reads them.
  writeFileSync(join(dir, OUT_DIR, NOTES), readFileSync(join(dir, OUT_DIR, NOTES), 'utf8') + 'not json\n');
  assert.equal(readNotes(dir).length, 2);
  assert.deepEqual(readNotes(tempDir('none-')), [], 'a project with no notes has none');
});

test('nobody\'s run on CI, and nobody\'s run where they said not to', () => {
  assert.equal(wanted({}), true);
  assert.equal(wanted({ CI: 'true' }), false);
  assert.equal(wanted({ DESIGN_SYSTEM_ENGINE_NO_NOTES: '1' }), false);
  const dir = tempDir('off-');
  assert.equal(writeNote(dir, note('check', {}, { checks: CHECKS }), { env: { CI: 'true' } }), false);
  assert.deepEqual(readNotes(dir), [], 'and nothing was written');
});

test('what the notes say to whoever opens them: the same thing twenty times, not twenty things once', () => {
  const n = (outcome) => note('check', { check: CHECKS[0], outcome }, { checks: CHECKS });
  const lines = noteLines([n('blocked'), n('overridden'), n('overridden')]);
  assert.match(lines[0], /^2×\s+check · codeconnect-check\.mjs:no-contract · overridden/, 'most often first');
  assert.match(noteLines([])[0], /No notes/);
});

test('what the notes are and how to stop them is on the pages people read', () => {
  const sec = read('docs/security.md');
  assert.match(sec, /run-notes\.jsonl/);
  assert.match(sec, /DESIGN_SYSTEM_ENGINE_NO_NOTES=1/);
  assert.match(sec, /never kept on CI/i);
  // The page was already behind the code on this: generations.jsonl was written and listed nowhere.
  assert.match(sec, /generations\.jsonl/, 'what each request cost is kept too, and says so');
  assert.match(read('docs/setup.md'), /DESIGN_SYSTEM_ENGINE_NO_NOTES=1/);
});

test('every value a note may carry is one the engine has a word for', () => {
  // The lists are the whole of what a note can say: a new outcome is a change to this module, never to a caller.
  assert.ok(OUTCOMES.includes('other'), 'and anything else is other');
  const src = readFileSync(join(ENGINE, 'lib/run-notes.mjs'), 'utf8');
  for (const field of Object.keys(KEEPS)) assert.match(src, new RegExp(`\\b${field}\\b`), `${field} is built, not copied through`);
  assert.doesNotMatch(src, /\.\.\.fields|Object\.assign\(n, fields\)/, 'a note is never spread from what it was handed');
});
