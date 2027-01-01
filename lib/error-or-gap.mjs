// error-or-gap.mjs - whether a finding on a product's page is an error or a gap in the system.
//
// A team that decides a handoff from the findings needs one word on each: an error (the system has the answer, so
// the page is to fix, and the finding names what to use) or a gap (the system has nothing for it, so it is a request
// to the system's team, not a fix). The prototype check already sorts the gaps it finds into requests; the edit check
// and the full run said neither, and a team that never runs the prototype check had to guess.
//
// The word is read from the finding's own wording, which every check writes the same way: "use var(--x)", "write …",
// "the system has …" name the answer; "Figma has no variable for", "is not a design-system value" with nothing near
// say there is none. A finding that is only nearly answered (the system has the component, not this value; the
// nearest colour, if it is the one meant) is neither, and is said as such: unsure, with the nearest to use if it is
// the one meant. Never forced into one, since a wrong "error" makes an agent "fix" what the system lacks, and a wrong
// "gap" sends the system's team a request for something it already has.
//
//   errorOrGap(text, kind)  → { ds: 'error' | 'gap' | 'unsure', use?, gap?: { kind, need } }
//   DS_WORD                 → the word each takes, in a sentence a person reads

export const DS_WORD = {
  error: 'an error: the system has the answer',
  gap: 'a gap: the system has nothing for it, so it is a request',
  unsure: 'unsure: the system has something near, not this',
};

const clean = (s) => String(s ?? '').replace(/[.;,:)]+$/, '').trim();

// Kinds that are the page's own fault whatever the system holds: a check switched off, a loop of variables, a rule
// the team wrote down, a colour put on the wrong surface, an accessibility failure, an import or a nesting the system
// never writes, a need the team already kept out of the system.
const PAGE_FAULT = new Set(['silencer', 'var loop', 'lesson', 'pair', 'a11y', 'import', 'nesting', 'state token', 'format', 'ruled-out', 'not-chosen', 'breakpoint', 'copy', 'own-behaviour']);

export function errorOrGap(text = '', kind = null) {
  const t = String(text);
  let m;
  // The system's answer, named: an error, and what to use.
  if ((m = /was renamed to (var\(--[\w-]+\)) in the system/.exec(t))) return { ds: 'error', use: m[1] };
  if ((m = /is written by hand; use (var\(--[\w-]+\))/.exec(t))) return { ds: 'error', use: m[1] };
  if ((m = /is on its way out and not for new work; use (\S+)/.exec(t))) return { ds: 'error', use: clean(m[1]).replace(/^(var\(--[\w-]+)$/, '$1)') };
  if ((m = /is not a declared CSS variable; the system has (\S+)/.exec(t))) return { ds: 'error', use: clean(m[1]) };
  if ((m = /is not the prop's name as the code writes it; write ([\w-]+)=/.exec(t))) return { ds: 'error', use: m[1] };
  if ((m = /is not a value this prop takes; write (\S+)/.exec(t))) return { ds: 'error', use: clean(m[1]) };
  if ((m = /is outside the theme; write (\S+)/.exec(t))) return { ds: 'error', use: clean(m[1]) };
  if ((m = /styled by hand is the system's (.+?); use the component/.exec(t))) return { ds: 'error', use: m[1] };
  if ((m = /nearly copies the system's (\S+)/.exec(t))) return { ds: 'error', use: clean(m[1]) };
  if ((m = /by hand \(read from [^)]*\), and the system's (\S+) is for that/.exec(t))) return { ds: 'error', use: m[1] };
  if ((m = /; use (\S+) \(\d+px\) if it is the one meant/.exec(t))) return { ds: 'error', use: m[1] };
  if ((m = /where the system has a token for that state: write (var\(--[\w-]+\))/.exec(t))) return { ds: 'error', use: m[1] };
  if ((m = /is not a component of the system; write <([\w.-]+)>/.exec(t))) return { ds: 'error', use: m[1] };
  if ((m = /= is not a prop <[\w.-]+> takes; it takes (.+)$/.exec(t))) return { ds: 'unsure', use: `one of ${clean(m[1])}` };
  // Near, not the same: the component without this value, a colour or a size beside one of the system's.
  if ((m = /^(\S+) is not a value this prop takes; it takes (.+)$/.exec(t))) return { ds: 'unsure', use: `one of ${clean(m[2])}` };
  if ((m = /the nearest is (var\(--[\w-]+\))/.exec(t))) return { ds: 'unsure', use: m[1] };
  if ((m = /is not a (?:spacing value|[\w ]+?) of the design system; (?:the nearest is |use )(var\(--[\w-]+\))/.exec(t))) return { ds: 'unsure', use: m[1] };
  // Nothing in the system for it: a gap, and the need it becomes.
  if ((m = /^(--[\w-]+) is a new token Figma has no variable for/.exec(t))) return { ds: 'gap', gap: { kind: 'token', need: m[1] } };
  if ((m = /\[?([^\s\]]+)\]? is not a design-system value/.exec(t)) || (m = /; (\S+) is not a design-system value/.exec(t))) return { ds: 'gap', gap: { kind: 'token', need: clean(m[1]) } };
  if ((m = /^(\S+) is not a design-system colour; use one of its colour tokens/.exec(t))) return { ds: 'gap', gap: { kind: 'token', need: m[1] } };
  if ((m = /^(?:[\w-]+: )?(\S+) is not a (?:spacing value|[\w ]+?) of the design system$/.exec(t))) return { ds: 'gap', gap: { kind: 'token', need: m[1] } };
  // A variable nobody declared and nothing near: a typo, or a token the system lacks. Not a guess either way.
  if (/is not a declared CSS variable$/.test(t)) return { ds: 'unsure' };
  if (PAGE_FAULT.has(kind)) { const u = /\b(?:use|write) (var\(--[\w-]+\)|[A-Z][\w.-]+|<[\w-]+>)/.exec(t); return { ds: 'error', ...(u ? { use: u[1] } : {}) }; }
  // Any other finding that names what to use is answered by the system.
  if ((m = /;\s*(?:use|write) (var\(--[\w-]+\)|[\w.-]+)/.exec(t))) return { ds: 'error', use: clean(m[1]) };
  return { ds: 'unsure' };
}
