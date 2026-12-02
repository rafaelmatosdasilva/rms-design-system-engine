// checked-files.mjs - a browser check's pass, tied to the files it read.
//
// "The checks ran" is a claim. A record tied to the files is proof.
//
// The checks a push leans on - the accessibility run, the rendered page checks - open a browser, so no hook can run
// them: a push reads what the last run left behind. That left a hole anybody could walk through without meaning to.
// Change a component, push before the check has seen the change, and the push reads a pass that was about the file as
// it used to be. Nothing was lying: the record was true when it was written, and nobody tied it to what it was true of.
//
// So a check that passes writes down which files it read and what was in them, and a push holds the files it sends
// against that:
//
//   keepPass(record, check, files, read)   the files a check read and their content, as it passed
//   passFor(record, check, files, read)    'passed' | 'moved' | 'never', for exactly this content
//   unproven(record, changed, read)        the changed files no passing record covers, with which check is missing
//
// A file no browser check ever reads is nobody's to prove and is never held: this refuses a change to the files a
// check is about, never a change to anything else. A check that never ran is said as never run, not as failed, so a
// project that has not started is never stopped by a record it has had no chance to write.
//
// Pure: `read` is given (a path → its text, or null), so nothing is read here.

import { createHash } from 'node:crypto';

// One file's content, as the freshness record hashes a build's (build-freshness.mjs): short, and enough to tell two
// contents apart.
export const contentHash = (text) => (text == null ? null : createHash('sha256').update(String(text)).digest('hex').slice(0, 16));

export const PASSED = 'passed', MOVED = 'moved', NEVER = 'never';
// Where the record is kept, beside everything else a run leaves behind.
export const CHECKED_FILE = 'checked-files.json';

// What a check writes when it passes: every file it read, by content. A check that failed writes nothing - a record
// is a proof of passing, and an absent one is what makes a push ask.
export function keepPass(record = {}, check, files = [], read, { at = new Date().toISOString() } = {}) {
  const seen = {};
  for (const rel of [...new Set(files)].sort()) { const h = contentHash(read(rel)); if (h) seen[rel] = h; }
  return { ...record, [check]: { at, files: seen } };
}

// Whether this check passed on exactly this content.
export function passFor(record = {}, check, files = [], read) {
  const kept = record?.[check];
  if (!kept?.files) return NEVER;
  for (const rel of files) {
    const was = kept.files[rel];
    if (was === undefined) return NEVER;          // this file was not among the ones it read
    if (was !== contentHash(read(rel))) return MOVED;
  }
  return PASSED;
}

// The files a push sends that no passing record covers. → [{ rel, check, state }]
// A file several checks read must be covered by each of them: one check passing says nothing about another's.
export function unproven(record = {}, changed = [], read, { checks = Object.keys(record ?? {}) } = {}) {
  const out = [];
  for (const rel of changed) {
    for (const check of checks) {
      // Only the files that check is about: one it never read is not its to prove.
      if (record?.[check]?.files?.[rel] === undefined) continue;
      const state = passFor(record, check, [rel], read);
      if (state !== PASSED) out.push({ rel, check, state });
    }
  }
  return out;
}

// What the hook prints. A push is refused only for a file a check is about whose content has moved since it passed.
export function unprovenText(found = [], { stage = 'push' } = {}) {
  if (!found.length) return '';
  const by = new Map();
  for (const f of found) { if (!by.has(f.check)) by.set(f.check, []); by.get(f.check).push(f.rel); }
  const lines = [`rms-design-system-engine: ${stage} refused: ${found.length} file${found.length === 1 ? '' : 's'} changed since the check that passed on ${found.length === 1 ? 'it' : 'them'}.`];
  for (const [check, rels] of by) {
    lines.push(`  ${check}: ${rels.slice(0, 8).join(', ')}${rels.length > 8 ? ` and ${rels.length - 8} more` : ''}`);
  }
  lines.push('That check opens a browser, so no hook can run it for you: run it again and push once it passes.');
  lines.push('Only a file one of these checks reads is held this way, and a check that never ran holds nothing.');
  return lines.join('\n');
}
