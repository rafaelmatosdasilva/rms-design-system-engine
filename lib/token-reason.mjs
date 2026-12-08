// token-reason.mjs - why a token holds the value it holds, put in front of an agent before it changes it.
//
// A token's value outlives every migration; its reason does not. Somebody darkens a border to clear 4.5:1, writes why
// in the commit, and a year later an agent tidying the palette moves it back to the step it looks like it belongs to.
// Nothing was hidden - the reason was in a commit message, or in the variable's own description in Figma, or in a
// decision on an intent-layer page - and none of it was anywhere the agent looked at the moment it typed the value.
//
// The engine already carries all three: decisions reach agents through the contracts and the index, read at the start
// of a task; Figma's variables carry descriptions; and git knows who last changed a line and what they said about it.
// What was missing is the moment in between, when the edit is about to happen.
//
//   tokensIn(before, after)          the custom properties whose value this edit changes
//   reasonsFor(name, { decisions, descriptions, lastChange })   every reason known for one token, component or rule
//   reasonLines(found)               what the agent is given, or [] when nothing is known
//   reasonVerdict(found)             'ask' when something here was set on purpose, else null: a value with a
//                                    recorded reason is changed with the person's yes, not by an agent alone
//   reasonsInHistory(entries)        a reason somebody wrote in a commit, a pull request or a Figma comment, offered
//                                    as a decision for a person to accept, so it stops living only in history
//
// It speaks only where nothing else already held the edit: a value on a token the system shares waits for a named
// person's sign-off first (guard.mjs valueHold), whatever anybody once wrote about it. What this catches is the case
// that rule lets through on purpose - a token one component is drawn with - where the reason is the only thing left
// that should stop an agent.
//
// Only a value that moves counts: a token renamed, reordered or merely mentioned is not a value change, and an agent
// warned about those would learn to skip the warning. A token nobody ever wrote a reason for says nothing at all -
// silence is the common case and must stay cheap.
//
// Pure: the decisions, the descriptions and the last change are given, so nothing is read here.

const DECL = /(--[\w-]+)\s*:\s*([^;}\n]+)/g;
const norm = (s) => String(s ?? '').trim().toLowerCase();

const FILLER = new Set(['update', 'updates', 'updated', 'fix', 'fixes', 'fixed', 'chore', 'wip', 'token', 'tokens',
  'value', 'values', 'style', 'styles', 'theme', 'themes', 'the', 'a', 'to', 'of', 'and', 'css', 'colour', 'color']);
const onlyFiller = (line) => { const w = String(line).toLowerCase().match(/[a-z]+/g) ?? []; return !w.length || w.every((x) => FILLER.has(x)); };

// Every custom property this edit gives a different value to. → [{ name, was, now }]
export function tokensIn(before = '', after = '') {
  const read = (t) => { const m = new Map(); for (const [, name, value] of String(t ?? '').matchAll(DECL)) m.set(name, value.trim()); return m; };
  const was = read(before), now = read(after), out = [];
  for (const [name, value] of now) {
    const old = was.get(name);
    // A token this edit introduces has no value to move away from, and no reason to have been given yet.
    if (old === undefined || norm(old) === norm(value)) continue;
    out.push({ name, was: old, now: value });
  }
  return out;
}

// What is known about why one token holds its value.
//   decisions:    [{ what, why, by, at, where }] - the decisions that name this token
//   descriptions: { <token name>: <its description in Figma> }
//   lastChange:   { <token name>: { by, at, said } } - the commit that last moved this value
// → [{ from, said }], the strongest first: a decision somebody made, then Figma's own words, then the commit.
export function reasonsFor(name, { decisions = [], descriptions = {}, lastChange = {} } = {}) {
  const key = norm(name), out = [];
  for (const d of decisions) {
    const names = [d.what, ...(d.ruledOut ?? []), ...(d.about ?? [])].map(norm).join(' ');
    if (!names.includes(key)) continue;
    out.push({ from: 'a decision', said: `${d.what}${d.why ? ` - ${d.why}` : ''}${d.by ? ` (${d.by}${d.at ? `, ${String(d.at).slice(0, 10)}` : ''})` : ''}` });
  }
  const said = descriptions[name];
  if (said && String(said).trim()) out.push({ from: 'its description in Figma', said: String(said).trim() });
  const last = lastChange[name];
  // A commit message made only of filler says what changed and never why ("update tokens", "fix styles"), and is not
  // worth an agent's turn. Judged on the whole line, not its first word: "update" alone and "update tokens" are the
  // same empty sentence.
  if (last?.said && !onlyFiller(String(last.said).split('\n')[0])) {
    out.push({ from: 'the last change to it', said: `${String(last.said).split('\n')[0].trim()}${last.by ? ` (${last.by}${last.at ? `, ${String(last.at).slice(0, 10)}` : ''})` : ''}` });
  }
  return out;
}

// What the agent is told, once, before it writes. Empty when nothing is known: a token nobody wrote a reason for
// stops nothing and says nothing.
export function reasonLines(found = []) {
  const withReason = found.filter((t) => t.reasons.length);
  if (!withReason.length) return [];
  const out = ['This edit changes a token that somebody set on purpose. Read why before you change it, and say what you are bending if you go ahead.'];
  for (const t of withReason) {
    out.push(`${t.name}: ${t.was} → ${t.now}`);
    for (const r of t.reasons) out.push(`   ${r.from}: ${r.said}`);
  }
  return out;
}

// A value somebody set on purpose is not an agent's to change alone. The hook asks; the person answers; and the
// agent, if it goes ahead, says what it is bending. A value nobody explained is nobody's to defend and passes.
export function reasonVerdict(found = []) {
  const withReason = found.filter((t) => t.reasons.length);
  if (!withReason.length) return null;
  const names = withReason.map((t) => t.name).join(', ');
  const said = withReason.flatMap((t) => [`${t.name}: ${t.was} → ${t.now}`, ...t.reasons.map((r) => `${r.from}: ${r.said}`)]).join(' · ');
  return { decision: 'ask', reason: `${names} ${withReason.length === 1 ? 'holds its value' : 'hold their values'} for a recorded reason. ${said}. Confirm this change, and say what it bends.` };
}

// ── The other way round: a reason that lives only in history ──
// Somebody writes why in a commit message, a pull request or a Figma comment, and it stays there: the next agent
// reads the contracts and the index, never the log. Each is offered as a decision for a person to accept, in the
// kinds the decisions log already keeps (decisions.mjs KINDS), and is never recorded on the engine's own say.
//
//   entries: [{ about, said, by, at, from }]   from: 'a commit' | 'a pull request' | 'a Figma comment'
// → [{ about, why, by, at, from, kind }], only the ones that carry a reason rather than a description of the change.
export function reasonsInHistory(entries = []) {
  const out = [];
  for (const e of entries ?? []) {
    const line = String(e?.said ?? '').split('\n').map((x) => x.trim()).filter(Boolean)[0] ?? '';
    if (!line || onlyFiller(line) || !String(e?.about ?? '').trim()) continue;
    // A reason answers why, so it is the half of the sentence that gives a cause. A message with none describes the
    // change and is left in history where it belongs.
    const why = /\b(because|since|so that|so it|to clear|to meet|to keep|to pass|for contrast|per |required by|a11y|wcag|accessib)/i.exec(line) ? line : null;
    if (!why) continue;
    out.push({ about: String(e.about).trim(), why, by: e.by ?? null, at: e.at ?? null, from: e.from ?? 'the history', kind: 'kept' });
  }
  return out;
}

// What a person is asked, once: each reason found, and that accepting it writes a decision. Never written here.
export function historyLines(found = []) {
  if (!found.length) return [];
  return ['', `📌 A REASON THAT LIVES ONLY IN THE HISTORY  ${found.length}:`,
    ...found.map((f) => `   • ${f.about}: ${f.why} (${f.from}${f.by ? `, ${f.by}` : ''}${f.at ? `, ${String(f.at).slice(0, 10)}` : ''})`),
    '   Accept each one you still stand behind and it becomes a decision agents read before they change it.'];
}

// ── What the hook asks, from what the project already keeps ──
// The decisions the log holds (decisions.mjs), the descriptions the Figma capture kept, and the commit behind each
// changed line (change-reason.mjs). Each reader is given, so this stays pure and a reader that is not there is simply
// one source fewer rather than a failure: the hook must never be the thing that stops an edit by breaking.
//
//   whyThisEdit({ file, before, after }, { decisions, descriptions, blame })
//     blame(file, line) → { author, summary, date, text } | null, text being the line it answers about
// → { found, lines, verdict }
export function whyThisEdit({ file = null, before = '', after = '' } = {}, { decisions = [], descriptions = {}, blame = null } = {}) {
  const moved = tokensIn(before, after);
  if (!moved.length) return { found: [], lines: [], verdict: null };
  // Where each changed token sits in the file as it was, so its line can be blamed for what the last person said.
  const lastChange = {};
  if (blame && file) {
    const at = String(before).split('\n');
    for (const t of moved) {
      const i = at.findIndex((l) => l.includes(`${t.name}:`));
      const b = i < 0 ? null : blame(file, i + 1);
      // A blame read for an older version of the file answers about a line this token has since left.
      // Where it says what that line held, it is only this token's reason when it still declares it.
      if (!b || (b.text != null && !String(b.text).includes(`${t.name}:`))) continue;
      lastChange[t.name] = { by: b.author ?? null, at: b.date ?? null, said: b.subject ?? b.summary ?? '' };
    }
  }
  const found = moved.map((t) => ({ ...t, reasons: reasonsFor(t.name, { decisions, descriptions, lastChange }) }));
  return { found, lines: reasonLines(found), verdict: reasonVerdict(found) };
}
