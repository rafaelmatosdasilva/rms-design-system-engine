// decisions.mjs - one log of what the team decided, so nobody proposes a rejected option twice.
//
// The engine already records every decision a person makes, but each in its own file and each for its own reason: a
// difference kept on purpose with why, a proposal answered yes or no, a difference accepted as debt, a component
// checked by hand, a need the system lacks with what was looked at and why none of it fitted. Nothing gathered them,
// so a decision was only ever seen by whoever ran the command that made it.
//
// Gathered here, two things follow. A person reads one page per component beside its Changelog, instead of four
// files. And an agent is told what was already ruled out and why, which is the part that pays: an agent that does
// not know a thing was considered and rejected proposes it again, confidently, every time it is asked. The log
// answers that before the question is asked.
//
// Never written to by this module: every decision is made where it is made, by a person, and this reads them.
// A DECISIONS.md the team wrote by hand is read as one more source and never overwritten - what a person wrote
// about their own system is not the engine's to rewrite.
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { projectPath } from './names.mjs';
import { readIntentLayer, systemNames, matchComponents, pageOwners, codeFilesOf } from './intent-layer.mjs';
import { projectLessons, lessonDecisions } from './lessons.mjs';
import { systemFacts, decisionsToReview } from './intent-truth.mjs';
import { readSignOffs, whoSaid, SIGN_OFFS } from './sign-off.mjs';
import { readRecords, recordDecisions } from './decision-records.mjs';
import { needsAsRequests } from './needs.mjs';
import { recordsHome } from './decision-home.mjs';
import { readChecked } from './checked.mjs';
import { said, a, plainCheck } from './check-words.mjs';
import { readKept } from './kept.mjs';
import { noteFired } from './check-fires.mjs';

// What each kind of decision is called where a person reads it, and whether it rules an option out for an agent.
export const KINDS = {
  kept: { said: 'kept on purpose', rules: true },
  answered: { said: 'answered', rules: true },
  gap: { said: 'nothing fitted', rules: true },
  debt: { said: 'accepted for now', rules: false },
  checked: { said: 'checked by hand', rules: false },
  written: { said: 'written by the team', rules: true },
  layer: { said: 'written in the intent layer', rules: true },
  lesson: { said: 'learned from a correction', rules: true },
  rule: { said: 'a rule from repeated findings', rules: false },
  proposed: { said: 'proposed from repeated findings', rules: false },
  signed: { said: 'signed off', rules: false },
  request: { said: 'decided as a request', rules: true },
  record: { said: 'a decision record', rules: true },
  overruled: { said: 'overruled by a later record', rules: false },
};

// The four kinds a person reads, whatever file a decision came from: what the team chose, what it ruled out, what
// differs on purpose or for now, and what was checked and still holds. A rule or a proposal found from repeated
// findings is none of them until a person says yes to it: it is a suggestion, kept in History and off the Decisions page.
export const READS = {
  choice: { said: 'Choice', says: 'We do it this way' },
  ruledOut: { said: 'Ruled out', says: 'We don\'t do this' },
  exception: { said: 'Exception', says: 'This differs on purpose, or for now' },
  confirmed: { said: 'Confirmed', says: 'Checked, and still holds' },
};
// Where a decision stands now, in the words the page says: Current (in force today), Recheck (in force, but its
// component changed since it was decided) or Replaced (a later decision overruled it).
export const STANDS = { holds: 'Current', review: 'Recheck', replaced: 'Replaced' };
// Each internal kind's reading where one answer fits every decision of it. The rest are read per decision below.
const READ_OF = { kept: 'exception', debt: 'exception', gap: 'ruledOut', checked: 'confirmed', signed: 'confirmed', written: 'choice', layer: 'choice', record: 'choice', overruled: 'ruledOut', request: 'ruledOut' };

const trim = (s, n = 300) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : t; };
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const capital = (s) => { const t = String(s ?? ''); return t ? t[0].toUpperCase() + t.slice(1) : t; };
// A proposal answered no, said as the decision it is: "Add a Large size" → "Don't add a Large size".
const dont = (t) => (/^(add|use|make|remove|rename|keep|move|write|split|merge|give|set|change|create|drop|delete|replace|turn)\b/i.test(String(t)) ? `Don't ${String(t)[0].toLowerCase()}${String(t).slice(1)}` : `Declined: ${t}`);

// An answer on a rule of the intent layer (rule-checks.mjs → ruleProposals), read back from the proposal's words.
// Its title says what holds, subject first, so a row reads on its own and says what it affects (the owner's, 15
// December 2026: "Always has a state" said whose state nowhere): "tile always has its label set". A check the
// engine cannot say so is titled by its token ("Border hover color token") or the rule's own first words. No outcome
// in it ("Not checked: …", the owner's, 14 December 2026): the outcome is its own field (RULE_OUTCOME), which the
// Outcome column says and every other reader of the data reads. part: the exact part of a component the check is
// about (checkPart), for the card's Affects.
// → { ruleKind: 'guard' | 'rewrite', rule, proposed, title, part, decided } | null (a key or words of another shape)
const ruleAnswer = (key, text, answer) => {
  const kind = /^guard:/.test(key) ? 'guard' : /^rewrite:/.test(key) ? 'rewrite' : null;
  const m = kind === 'guard' ? /^Hold the rule “([\s\S]*)” as a check: ([\s\S]*)$/.exec(String(text)) : kind === 'rewrite' ? /^Rewrite the rule “([\s\S]*)” as: ([\s\S]*)$/.exec(String(text)) : null;
  if (!m) return null;
  const rule = m[1].trim(), proposed = m[2].trim().replace(/[.]$/, '');
  const token = tokenTitle(rule, key);
  const part = kind === 'guard' ? checkPart(proposed) : null;
  return { ruleKind: kind, rule, proposed, title: (kind === 'guard' && checkStatement(proposed)) || (token ? `${token} token` : checkTitle(proposed) || ruleName(rule)), ...(part ? { part } : {}), decided: ruleDecided(kind, answer, proposed) };
};
// The part of a component a check is about, read from the check's own words (rule-checks.mjs writes them).
// → { component, type: 'prop' | 'token' | 'component', name, value? } | null
export const checkPart = (text) => {
  const t = String(text ?? '').trim().replace(/[.]$/, '');
  let m;
  if ((m = /^(--[\w-]+) is never written on (\S+?)(?:; use --[\w-]+)?$/.exec(t))) return { component: m[2], type: 'token', name: m[1] };
  if ((m = /^(\S+) never takes (\w+)="([^"]*)"/.exec(t))) return { component: m[1], type: 'prop', name: m[2], value: m[3] };
  if ((m = /^(\S+) never contains (\S+)$/.exec(t))) return { component: m[1], type: 'component', name: m[2] };
  if ((m = /^(\S+) always has `?(\w+)`?$/.exec(t))) return { component: m[1], type: 'prop', name: m[2] };
  return null;
};
// A token's own words, without its component's at their start: --advanced-chip-border-hover-color on chip → border hover color.
const tokenWords = (token, on) => said(token).replace(/^advanced /, '').replace(new RegExp(`^${said(on)} `), '');
// A check said as what holds, its components by the names the system gives them, so the row names what it affects.
// → string ('' for a check it does not know)
const checkStatement = (text) => {
  const t = String(text ?? '').trim().replace(/[.]$/, '');
  let m;
  if ((m = /^(--[\w-]+) is never written on (\S+?)(?:; use --[\w-]+)?$/.exec(t))) return `${m[2]} never sets its ${tokenWords(m[1], m[2])} token by hand`;
  if ((m = /^(\S+) never takes (\w+)="([^"]*)" with (\w+)="([^"]*)"$/.exec(t))) return `${m[1]} is never given the ${said(m[3])} ${said(m[2])} while its ${said(m[4])} is ${said(m[5])}`;
  if ((m = /^(\S+) never takes (\w+)="([^"]*)"$/.exec(t))) return `${m[1]} is never given the ${said(m[3])} ${said(m[2])}`;
  if ((m = /^(\S+) never contains (\S+)$/.exec(t))) return m[1] === m[2] ? `${m[1]} is never put inside another ${m[1]}` : `${m[2]} is never put inside ${m[1]}`;
  if ((m = /^(\S+) always has `?(\w+)`?$/.exec(t))) return `${m[1]} always has its ${said(m[2])} set`;
  if ((m = /^At most (\d+) (\S+) on one screen$/.exec(t))) return `At most ${m[1] === '1' ? 'one' : m[1]} ${m[2]} on one screen`;
  return '';
};
// What a yes does in practice: what is flagged from then on, in the same names. → string ('' for a check it does not know)
const checkFlags = (text) => {
  const t = String(text ?? '').trim().replace(/[.]$/, '');
  let m;
  if ((m = /^(--[\w-]+) is never written on (\S+?)(?:; use (--[\w-]+))?$/.exec(t))) return `any code that sets ${m[2]}'s ${tokenWords(m[1], m[2])} token by hand is flagged${m[3] ? `: it uses ${tokenWords(m[3], m[2])} instead` : ''}`;
  if ((m = /^(\S+) never takes (\w+)="([^"]*)"(?: with (\w+)="([^"]*)")?$/.exec(t))) return `any code or prototype that gives ${m[1]} the ${said(m[3])} ${said(m[2])}${m[4] ? ` while its ${said(m[4])} is ${said(m[5])}` : ''} is flagged`;
  if ((m = /^(\S+) never contains (\S+)$/.exec(t))) return `any code or prototype that puts ${m[2]} inside ${m[1]} is flagged`;
  if ((m = /^(\S+) always has `?(\w+)`?$/.exec(t))) return `any code or prototype that uses ${m[1]} without its ${said(m[2])} is flagged`;
  if ((m = /^Never import from (\S+?); import from (\S+)$/.exec(t))) return `any code that imports from ${m[1]} is flagged: it imports from ${m[2]}`;
  if ((m = /^At most (\d+) (\S+) on one screen$/.exec(t))) return `any screen with more than ${m[1] === '1' ? 'one' : m[1]} ${m[2]} is flagged`;
  return '';
};
// What became of the rule, in the words of the Decisions page's Outcome column (DEC_RULE_KIND in the template).
export const RULE_OUTCOME = { guard: { yes: 'Checked on every change', no: 'Not checked automatically' }, rewrite: { yes: 'Rewritten', no: 'Not rewritten' } };
// What was decided, in words a person reads without the code (the owner's, 14 December 2026: the card's decision was
// the same line on every one, and the check it named was code). The check is said as a sentence (plainCheck), and the
// outcome around it: what the engine does from now on, or does not.
const ruleDecided = (kind, answer, proposed) => {
  if (kind === 'rewrite') return answer === 'no' ? `The rule stays as it was written. The team turned down a clearer wording: “${proposed}”.` : `The rule is to be reworded as: “${proposed}”. The new wording waits on its page for the team to approve it.`;
  // What it does to the component, said once the title has said what holds: what gets flagged, or that nothing does.
  const flags = checkFlags(proposed);
  if (flags) return answer === 'no' ? 'Nobody checks this automatically: the rule is left to the people and agents who follow it.' : `The engine checks this on every change: ${flags}.`;
  const what = plainCheck(proposed);
  return answer === 'no' ? `Nothing checks this automatically. The rule says ${what}, and it is left to the people and agents who read it.` : `Checked on every change from now on: ${what}. A change that breaks it is flagged.`;
};
// A code name said as words: camelCase spaced, a token's dashes and the dot or slash of a path made spaces.
// A rule that describes one token is titled by that token, said as words, without the name of what it is on:
// "Token descriptions: `--advanced-chip-border-hover-color`: …" on Chip → "Border hover color".
const tokenTitle = (rule, key) => {
  const m = /^\s*(?:[^:`]{0,40}:\s*)?`(--[\w-]+)`\s*:/.exec(String(rule ?? ''));
  if (!m) return '';
  const on = said(String(key ?? '').split(':')[1] || '');
  let t = said(m[1]).replace(/^advanced /, '');
  // The page's own words at its start go, as far as they match: "chip group …" on Chip Group General.
  const pw = on.split(' '), tw = t.split(' '); let k = 0; while (k < pw.length && k < tw.length - 1 && pw[k] === tw[k]) k++; t = tw.slice(k).join(' ');
  t = t.replace(/\b(\w+(?: \w+)?) \1\b/g, '$1');   // "drop down drop down" said once
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
};
// A short title for an answer on a rule (the owner's, 14 December 2026: the rule's own first words were still long and
// technical): what the check is about, in a few plain words, without the name of what it is on, which the Affects
// column says. A check it does not know is titled by the rule's first words instead.
const checkTitle = (text) => {
  const t = String(text ?? '').trim().replace(/[.]$/, '');
  const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
  let m;
  if ((m = /^(--[\w-]+) is never written on (\S+?)(?:; use --[\w-]+)?$/.exec(t))) { const own = said(m[1]).replace(/^advanced /, '').replace(new RegExp(`^${said(m[2])} `), ''); return cap(`${own} not set by hand`); }
  if ((m = /^(\S+) never takes (\w+)="([^"]*)"(?: with (\w+)="([^"]*)")?$/.exec(t))) {
    const one = (p, v) => (v === 'true' ? said(p) : v === 'false' ? `without ${said(p)}` : `${said(v)} ${said(p)}`);
    return cap(`never ${one(m[2], m[3])}${m[4] ? ` with ${one(m[4], m[5])}` : ''}`);
  }
  if ((m = /^(\S+) never contains (\S+)$/.exec(t))) return m[1] === m[2] ? 'Never inside itself' : cap(`no ${said(m[2])} inside`);
  if ((m = /^(\S+) always has `?(\w+)`?$/.exec(t))) return cap(`always has ${a(said(m[2]))}`);
  if ((m = /^Never import from (\S+?); import from (\S+)$/.exec(t))) return cap(`taken from ${said(m[2])}`);
  if ((m = /^At most (\d+) (\S+) on one screen$/.exec(t))) return cap(`at most ${m[1] === '1' ? 'one' : m[1]} ${said(m[2])} per screen`);
  return '';
};
// A rule's name, for a person to read (the owner's, 14 December 2026: "too technical, with : and --"): its first real
// sentence, in the team's words. A heading before it ("Token descriptions:", "Contract:") and a bare code name
// (`--tile-gap`:) are left out, "Don't:" is said with what it forbids, a token's name is said as words, and it stops
// at its first full stop or semicolon. It never names what the rule is on: the table's own
// column says that. parts: how many of its sentences it takes, so two rules that open alike are told apart by the next.
const ruleName = (rule, parts = 1) => {
  // Code said as words (the owner's, 14 December 2026: "(lastSavedAt.timestamp)" in a title is too technical): a
  // token's name and a camelCase name are spelled out, a file's ending and the dot before a class go, and a prop set to
  // a value (state="alert") is said as the two words. Only the title: the card keeps the rule as the team wrote it.
  const words = (t) => t.replace(/--[A-Za-z][\w-]*/g, (x) => x.slice(2).replace(/-+/g, ' '))
    .replace(/\.(vue|tsx?|jsx?|s?css)\b/g, '').replace(/(^|\s)\.(?=[A-Za-z])/g, '$1').replace(/\s*=\s*"?([^"\s,]+)"?/g, ' $1')
    .replace(/\b[A-Za-z][a-z0-9]*(?:[A-Z][a-z0-9]*)+\b/g, (x) => { const w = x.replace(/([a-z0-9])([A-Z])/g, '$1 $2'); return /^[a-z]/.test(x) ? w.toLowerCase() : w; });
  // A first letter is made a capital, or small after a comma, only on a plain word: a code name keeps its case.
  const first = (t, up) => (/^[A-Za-z][a-z']*(?=[\s,]|$)/.test(t) ? `${up ? t[0].toUpperCase() : t[0].toLowerCase()}${t.slice(1)}` : t);
  // What stands in brackets is an aside, and most often a code name: the title goes without it.
  const plain = String(rule).replace(/`/g, '').replace(/\|/g, ' ').replace(/(^|\s)-{3,}(?=\s|$)/g, ' ').replace(/\s*\([^()]*\)/g, '').replace(/\s+/g, ' ').replace(/\s+([,.;:])(?=\s|$)/g, '$1').trim();
  const said = [];
  let dont = false;
  for (const sentence of plain.split(/(?<=[.!?;])\s+/)) {
    const clauses = sentence.replace(/[.!?;]+$/, '').split(/:\s+/).map((x) => x.trim()).filter(Boolean);
    while (clauses.length > 1) {
      const head = clauses[0];
      if (/^(don't|do not|never)$/i.test(head)) dont = true;
      else if (!/^do$/i.test(head) && !/^\S+$/.test(head) && !/^what its documentation does not say$/i.test(head) && head.split(/\s+/).length > 3) break;
      clauses.shift();
    }
    let t = clauses.map((c, k) => first(words(c), k === 0)).join(', ');
    // Short (the owner's, 14 December 2026: the title is smaller, and the card says the rest): its first clause, when
    // that names something by itself (four words or more), never cut in the middle of one.
    if (parts === 1) { const bits = t.split(/,\s+|\s+-\s+/); let lead = bits.shift(); while (bits.length && lead.split(/\s+/).length < 4) lead += `, ${bits.shift()}`; t = lead; }
    // And at most eight words, ended on a word that closes a phrase, with no "…": "Whether the border of a hovered day".
    if (parts === 1) { let w = t.split(/\s+/); if (w.length > 8) { w = w.slice(0, 8); while (w.length > 3 && /^(of|the|a|an|with|when|while|and|or|to|in|on|for|by|is|are|its|that|which|from|at|as|not)$/i.test(w[w.length - 1].replace(/[,.]$/, ''))) w.pop(); t = w.join(' ').replace(/[,;:]$/, ''); } }
    if (!t) continue;
    if (dont && !said.length && !/^(don't|do not|never)\b/i.test(t)) t = `Don't ${first(t, false)}`;
    // Whole, never cut with "…" (the owner's, 14 December 2026: a sentence cut short said nothing): a long one wraps.
    said.push(t);
    if (said.length >= parts) break;
  }
  return said.join('. ') || words(plain);
};
// Two rules of one page that open alike are told apart by their next sentence. The same rule written on two pages
// keeps one name: the table's Affects column says which is which, and the title never repeats it.
const tellApart = (list) => {
  const rules = list.filter((d) => d.ofRule && d.rule);
  const twins = () => rules.filter((d) => rules.some((x) => x !== d && x.title === d.title && (x.page ?? null) === (d.page ?? null)));
  // A check proposed on two rules of one page: each is titled by its own rule's first words.
  for (const d of twins()) d.title = ruleName(d.rule);
  // Still alike: up to five words from where the two rules part, within that sentence, small words left out.
  const seen = twins().map((d) => [d, d.title]);
  for (const [d, was] of seen) {
    const other = rules.find((x) => x !== d && (x.page ?? null) === (d.page ?? null) && seen.some(([y, t]) => y === x && t === was));
    if (!other) continue;
    const own = ruleName(d.rule, 3).split(/\s+/);
    const theirs = ruleName(other.rule, 3).split(/\s+/);
    let k = 0; while (k < own.length && own[k] === theirs[k]) k++;
    const rest = own.slice(k).join(' ').split(/(?<=[.;])\s/)[0].replace(/[.;]$/, '').split(/\s+/).filter((w) => !/^(while|when|it|is|the|a|an|on|its)$/i.test(w)).slice(0, 5);
    while (rest.length > 3 && /^(of|the|a|an|with|when|while|and|or|to|in|on|for|by|is|are|its|that|which|from|at|as|not)$/i.test(rest[rest.length - 1].replace(/[,.]$/, ''))) rest.pop();
    if (rest.length) d.title = `${d.title}, ${rest.join(' ').replace(/[,;:.]$/, '')}`;
  }
};

// Every decision in one shape, whatever file it came from.
// → { component, kind, what, ruledOut: [string], why, by, at, from, said } (said: the decision as the person gave it)
// stale: { key: { note } } for each answered proposal to review again (intent-truth.mjs → decisionsToReview): said
// beside it, for a person and for agents.
// pages: { name: { component, about } } for each page of the intent layer (layerPages): an answer on a page is about
// the component that page documents, else what the page is (a pattern, a foundation).
// Words kept with an answer that are only the other answer ("Yes, as proposed" kept with a no): they say the opposite
// of what was decided, so they are never shown, and --intent-decide refuses them (audit.mjs). Words that say more
// than a bare yes or no are the person's own, kept whatever they open with.
export function saysOtherAnswer(said, answer) {
  const m = /^\s*(yes|no)\b[\s,.!:;-]*(?:as proposed|to (?:it|them|both|all|this|that))?[\s.!]*$/i.exec(String(said ?? ''));
  return !!m && (answer === 'yes' || answer === 'no') && m[1].toLowerCase() !== answer;
}

// place(name) → where the system's own data has a name a check uses (namePlaces): each part's names say where they
// are, and one the system has nowhere is said (namesNothing), since that check can never flag anything.
export function decisionsFrom({ kept = [], answered = {}, gaps = [], debt = [], checked = [], written = [], layer = [], lessons = [], stale = {}, signed = [], requests = {}, records = [], pages = {}, place = null } = {}) {
  const out = [];
  // An answer about a page of the layer is about what that page documents (the owner's, 15 December 2026: rule
  // answers said "System", each on one component's page). → { component?, about? }, said as add() takes it
  const onPage = (p, component = null) => { const o = p ? pages?.[p] : null; const c = component ?? o?.component ?? null; return { component: c, ...(p ? { page: pageSaid(p) } : {}), ...(!c && o?.about ? { about: o.about } : {}) }; };
  // why and said are listed first to keep their place in the record, then set again after the spread, cleaned.
  // savedIn: the decision record it was saved as in the intent layer (decision-home.mjs), where it has one.
  // eslint-disable-next-line no-dupe-keys
  const add = (d) => { if (d.what) out.push({ component: null, ruledOut: [], why: null, by: null, at: null, said: null, ...d, what: trim(d.what), why: d.why ? trim(d.why) : null, said: d.said && !(d.kind === 'answered' && saysOtherAnswer(d.said, { ruledOut: 'no', choice: 'yes' }[d.reads])) ? trim(d.said, 600) : null, ...(d.savedIn ? {} : { savedIn: null }) }); };

  // A request the system's team answered (requests.mjs). Kept out of the system is the one an agent must hear: the need
  // is not to be asked for again, and the reason is why.
  for (const [key, r] of Object.entries(requests ?? {})) {
    if (!r?.decision) continue;
    const need = r.need ?? key.split('|').slice(1).join('|'), kind = r.kind ?? key.split('|')[0];
    const said = { out: 'kept out of the system', product: 'accepted in the product', 'for-now': 'accepted for now', system: 'brought into the system' }[r.decision] ?? r.decision;
    add({ component: null, kind: r.decision === 'out' ? 'request' : 'debt', reads: { out: 'ruledOut', system: 'choice' }[r.decision] ?? 'exception', ...(r.lookAgain ? { until: r.lookAgain } : {}), saysRuledOut: true,
      title: { out: `${need} stays out of the system`, product: `${need} stays in the product only`, 'for-now': `${need} is accepted for now`, system: `${need} comes into the system` }[r.decision] ?? `${need}: ${said}`, what: `${/^[aeiou]/i.test(kind) ? 'an' : 'a'} ${kind} for "${need}": ${said}${r.lookAgain ? ` (look again ${r.lookAgain})` : ''}`, ruledOut: r.decision === 'out' ? [`asking the system for ${need}`] : [], why: r.why ?? null, by: r.by ?? null, at: r.at ?? null, from: 'the requests', savedIn: r.record ?? null });
  }
  // A difference the team decided to keep: the side it did not take is ruled out, and the reason is why.
  for (const k of kept) {
    const side = k.truth === 'figma' ? "the code's value" : k.truth === 'code' ? "Figma's value" : null;
    add({ component: k.component ?? null, kind: 'kept', saysRuledOut: true, title: `Keeps ${k.truth === 'figma' ? "Figma's" : k.truth === 'code' ? "the code's" : 'its own'} ${k.what ?? k.key}`, what: `${k.check ? `${k.check}: ` : ''}${k.what ?? k.key}`, ruledOut: side ? [side] : [], why: k.reason, by: k.by, at: k.at, said: k.said, from: 'the kept differences', savedIn: k.record ?? null });
  }
  // A proposal the engine made and a person answered. A no is the sharpest thing in this file: it is an option
  // somebody looked at and did not want, and it is exactly what an agent proposes again.
  // An answer about the documentation itself (a page for a component, a part documented in another's page, a page moved,
  // a line of a page kept, a page checked again) is the Documentation page's, not a decision about the system: it stays
  // in History and is told to agents, and the Decisions page leaves it out (reads: null).
  const aboutDocs = (k) => /^(?:add|move|fix|review):/.test(String(k).replace(/^recheck:/, ''));
  for (const [key, a] of Object.entries(answered ?? {})) {
    const text = a?.proposal ?? key;
    // A page confirmed after its component changed, or sent back to be edited: a review, never an option ruled out.
    const review = /^review:(.+)$/.exec(key);
    if (review) { add({ ...onPage(review[1]), kind: 'answered', reads: null, area: 'Documentation', title: a?.answer === 'no' ? `${pageSaid(review[1])}'s page is to be edited since its component changed` : `${pageSaid(review[1])}'s page still holds after its component changed`, what: a?.answer === 'no' ? `${pageSaid(review[1])}'s page is to be edited: its component changed` : `${pageSaid(review[1])}'s page confirmed: it still holds after its component changed`, why: a?.why ?? null, by: a?.by, at: a?.at, said: a?.said, from: 'the answered proposals' }); continue; }
    // A decision reviewed again after its component changed: confirmed, or withdrawn (and asked again).
    const again = /^recheck:(.+)$/.exec(key);
    if (again) { const was = answered[again[1]]?.proposal ?? again[1]; add({ ...onPage(pageOf(again[1]), componentOf(again[1])), kind: 'answered', reads: aboutDocs(again[1]) ? null : a?.answer === 'no' ? 'ruledOut' : 'confirmed', withdraws: a?.answer === 'no' ? again[1] : null, area: /^(?:guard|rewrite):/.test(again[1]) ? 'Rules' : 'Documentation', title: a?.answer === 'no' ? `Withdrawn: ${was}` : `Still holds: ${was}`, what: a?.answer === 'no' ? `Withdrawn once its component changed: ${was}` : `Confirmed after its component changed: ${was}`, why: a?.why ?? null, by: a?.by, at: a?.at, said: a?.said, from: 'the answered proposals' }); continue; }
    // Withdrawn since: it rules nothing out any more.
    const gone = withdrawnFrom(answered, key);
    // The page of the intent layer it is about (fix:, move:, review:), named in its words and under Affects: "Keep its
    // page" alone says nothing of which one.
    const page = pageOf(key);
    // A name of a page kept or rewritten (fix:<page>:<name>) is said where the proposal says "it": "Keep it" said nothing
    // of what was kept.
    const named = /^fix:/.test(key) ? key.slice(key.lastIndexOf(':') + 1) : null;
    const said = (page ? String(text).replace(/\bits page\b/i, `${pageSaid(page)}'s page`) : String(text)).replace(/^(Keep|Remove|Rename|Drop) it\b/, (m, v) => (named ? `${v} ${named}` : m));
    // Such an answer said so a person can read it (the owner's, 14 December 2026: "Declined: Hold the rule “a whole
    // paragraph” as a check: …" told nobody what was decided): its title is the rule's first words
    // (ruleAnswer), and the rule and what was proposed for it are kept apart (rule, proposed, ruleKind) for the card
    // to say each on a line of its own. what and ruledOut stay the proposal's
    // own words: they are what agents are told.
    const onRule = ruleAnswer(key, text, a?.answer);
    if (onRule?.part && place) {
      const names = onRule.part.type === 'component' ? [onRule.part.name, onRule.part.component] : [onRule.part.component];
      onRule.part.places = Object.fromEntries(names.map((n) => [n, place(n)]));
      const none = names.filter((n) => onRule.part.places[n].none);
      if (none.length) onRule.namesNothing = none;
    }
    // ofRule: an answer on a rule of the intent layer itself (held as a check, or rewritten). It quotes the rule, so
    // it names whatever the rule names, and is about none of it: a token the rule cites never shows it as its own. It
    // is about the component whose page the rule is written on.
    add({ ...onPage(page, componentOf(key)), kind: 'answered', reads: aboutDocs(key) ? null : a?.answer === 'no' ? 'ruledOut' : 'choice', answerKey: key, ...(/^(?:guard|rewrite):/.test(key) ? { ofRule: true, ...(onRule ?? {}) } : {}), ...(gone ? { replaced: true } : {}), saysRuledOut: true, title: onRule ? onRule.title : a?.answer === 'no' ? dont(said) : capital(said), ...(onRule ? { outcome: RULE_OUTCOME[onRule.ruleKind][a?.answer === 'no' ? 'no' : 'yes'] } : {}), what: `${a?.answer === 'no' ? 'No' : 'Yes'}: ${said}${gone ? ' (withdrawn since)' : ''}`, ruledOut: a?.answer === 'no' && !gone ? [trim(text)] : [], why: a?.why ?? null, by: a?.by, at: a?.at, said: a?.said, from: 'the answered proposals', savedIn: a?.record ?? null, ...(stale[key]?.note && !gone ? { review: stale[key].note, ...(stale[key].truth ? { changed: stale[key].truth } : {}) } : {}) });
  }
  // A need nothing in the system fitted: what was looked at is what was ruled out, with why in the team's own words.
  for (const g of gaps) {
    const looked = (Array.isArray(g.searched) ? g.searched : String(g.searched ?? '').split(/[,;]\s*/)).map((x) => String(x).trim()).filter(Boolean);
    if (!g.why && !looked.length) continue;
    add({ component: null, kind: 'gap', title: `Nothing in the system fits "${g.need}"`, what: `nothing fitted "${g.need}"`, ruledOut: looked, why: g.why, at: g.at ?? null, from: 'the prototypes\' gap list' });
  }
  for (const d of debt) add({ component: d.component ?? null, kind: 'debt', what: d.label ?? d.what ?? d.key, why: d.reason ?? null, by: d.by, at: d.at, from: 'the accepted differences' });
  // A WCAG criterion a person checked by hand (checked.mjs): their word, until the component changes.
  for (const c of checked) add({ component: c.component ?? c.name ?? null, kind: 'checked', ...(c.sc ? { sc: c.sc } : {}), title: c.sc ? `Meets ${c.sc}, checked by hand` : c.what ? null : 'Matches its design, checked by hand', what: c.what ?? (c.sc ? `${c.component ?? c.name} checked by hand for WCAG ${c.sc}${c.using ? `, in ${c.using}` : ''}` : `${c.component ?? c.name} checked against its design`), why: c.reason ?? null, by: c.by, at: c.at, from: 'the checks made by hand', savedIn: c.record ?? null });
  for (const w of written) add({ ...w, kind: 'written', from: w.from ?? 'DECISIONS.md' });
  // The team's decision records (decision-records.mjs): an accepted one stands, and one a later record superseded is
  // kept as overruled, with the record that overruled it, so an agent is told which decision holds now.
  for (const r of records) add({ component: componentOf(`${r.what}:`) ?? null, kind: r.overruledBy?.length || r.status !== 'accepted' ? 'overruled' : 'record', what: r.what,
    ruledOut: r.overruledBy?.length ? [] : r.ruledOut ?? [], why: r.overruledBy?.length ? `overruled by ${r.overruledBy.join(' · ')}` : r.why, at: r.at, from: r.from, savedIn: r.from, ...(r.context && !r.overruledBy?.length ? { context: r.context } : {}),
    // A record the engine saved says its kind a person reads (Kind: Exception), and keeps it once read from the record.
    ...(r.reads && !r.overruledBy?.length && r.status === 'accepted' ? { reads: r.reads } : {}), ...(r.by ? { by: r.by } : {}),
    ...(r.overruledBy?.length || r.status !== 'accepted' ? { replaced: true, ...(r.overruledBy?.length ? { replacedByWhat: r.overruledBy } : {}) } : {}) });
  // Written on the page of the intent layer it is about, under its Decisions heading (the team's own record).
  for (const l of layer) add({ ...l, kind: 'layer', from: l.from ?? 'the intent layer' });
  // What people corrected in what agents made, and the rules repeated findings propose (lessons.mjs), each with what it
  // became: a correction rules out the mistake it corrected, so an agent is told it before it makes it again.
  for (const l of lessons) add({ ...l, kind: KINDS[l.kind] ? l.kind : 'lesson', from: l.from ?? 'the lessons', reads: (l.kind === 'lesson' || l.kind === 'rule') && (/^Became\b/.test(String(l.became ?? '')) || l.secondLook) ? 'choice' : null });
  // A change to the system itself, signed off (sign-off.mjs): who made it and who reviewed it, never the same one.
  for (const x of signed) add({ component: x.component ?? null, kind: 'signed', title: `${capital(x.what)} added to the system`, what: `Added to the system: ${x.what}`, by: whoSaid(x.reviewer) ?? x.by ?? null, at: x.at ?? null, author: whoSaid(x.author), reviewer: whoSaid(x.reviewer) ?? x.by ?? null, from: 'the sign-offs', savedIn: x.record ?? null });

  const all = standing(oneCheckOnce(out).sort((a, b) => String(b.at ?? '').localeCompare(String(a.at ?? ''))));
  // An answered proposal marked to look at again is counted under that check (check-fires.mjs).
  noteFired('decisions.mjs', all.filter((d) => d.review), { kinds: ['look-again'], kindOf: () => 'look-again' });
  return all;
}

// The same check answered the same way on more than one page is one decision (the owner's, 15 December 2026: two rows
// said "emptyNote is never put inside tileFrame"): the first answer, with every other rule it came from (also: each
// rule, its page, who answered and when, and its own words, which agents are told too). Answered differently, or
// withdrawn, each stays its own: they do not say the same thing.
export function oneCheckOnce(list) {
  const first = new Map(), out = [];
  for (const d of [...list].sort((a, b) => String(a.at ?? '').localeCompare(String(b.at ?? '')))) {
    const k = d.kind === 'answered' && d.ofRule && d.ruleKind === 'guard' && d.proposed && !d.replaced ? `${norm(d.proposed)}|${d.reads}` : null;
    const head = k && first.get(k);
    if (!head) { if (k) first.set(k, d); out.push(d); continue; }
    (head.also ??= []).push({ rule: d.rule ?? null, page: d.page ?? null, by: d.by ?? null, at: d.at ?? null, what: d.what });
  }
  return out;
}

// Each decision's kind a person reads, where it stands, its key and what replaced it. A decision withdrawn once its
// component changed is replaced by the withdrawal, and a record a later record overruled by that record.
// → the same list, each with { reads, status, key, replacedBy? } (reads null: a suggestion, not yet a decision)
function standing(list) {
  const seen = {};
  for (const d of list) {
    if (d.reads === undefined) d.reads = READ_OF[d.kind] ?? null;
    d.status = d.replaced ? 'replaced' : d.review ? 'review' : 'holds';
    const base = `${d.kind}-${String(d.at ?? '').slice(0, 10)}-${norm(d.component ?? d.page ?? '')}-${norm(d.what).slice(0, 40)}`;
    seen[base] = (seen[base] ?? 0) + 1;
    d.key = seen[base] > 1 ? `${base}-${seen[base]}` : base;
  }
  for (const d of list) {
    if (d.status !== 'replaced') continue;
    const by = d.answerKey ? list.find((x) => x.withdraws === d.answerKey) : d.replacedByWhat ? list.find((x) => x.kind === 'record' && d.replacedByWhat.includes(x.what)) : null;
    if (by) d.replacedBy = by.key;
  }
  for (const d of list) d.area = areaOf(d);
  for (const d of list) { delete d.replaced; delete d.replacedByWhat; delete d.answerKey; delete d.withdraws; }
  tellApart(list);
  return list;
}

// The area a decision answers to, so a person can see every decision about one (the owner's, 15 December 2026: "all the
// decisions we made regarding accessibility"): the page of the control center where its question was asked, else
// where the team wrote it. Only from where it came from, never guessed from its words.
export const AREAS = ['Rules', 'Documentation', 'Accessibility', 'Components', 'Prototypes', 'Requests', 'Team records'];
export function areaOf(d) {
  const k = String(d.answerKey ?? '').replace(/^recheck:/, '');
  if (d.area) return d.area;   // said where it was made (a recheck: the area of what it rechecks)
  if (d.kind === 'answered') return /^(?:guard|rewrite):/.test(k) ? 'Rules' : /^(?:add|fix|move|review):/.test(k) ? 'Documentation' : 'Components';
  if (d.kind === 'checked') return d.sc ? 'Accessibility' : 'Components';
  if (d.kind === 'gap' || d.kind === 'lesson' || d.kind === 'rule' || d.kind === 'proposed') return 'Prototypes';
  if (d.kind === 'request') return 'Requests';
  if (d.kind === 'kept' || d.kind === 'debt' || d.kind === 'signed') return 'Components';
  if (d.kind === 'layer') return 'Documentation';
  return 'Team records';
}

// The component a proposal's key is about, where its key names one (`chip:purpose` → chip).
// The intent layer's own proposals (intent-proposals.mjs) name their kind first: add:<component>, and fix:, move: and
// review: a page, never a component of that name.
function componentOf(key) {
  const k = String(key ?? '');
  if (/^add:/.test(k)) return k.slice(4) || null;
  if (/^recheck:/.test(k)) return componentOf(k.slice(8));
  if (/^(fix|move|review|guard|rewrite):/.test(k)) return null;
  // An answer to an open question is about its component (open-questions.mjs: question:<name>:<id>).
  if (/^question:/.test(k)) return k.split(':')[1] || null;
  const m = /^([A-Za-z][\w-]*)\s*[:/]/.exec(k);
  return m ? m[1] : null;
}

// The intent layer page a proposal's key is about: fix:<page>:<name>, move:<page>, review:<page>. → its name | null
export function pageOf(key) {
  const k = String(key ?? '');
  if (/^recheck:/.test(k)) return pageOf(k.slice(8));
  // A rule's guard or rewrite is about the page it is written on (rule-checks.mjs: guard:<page>:<id>, rewrite:<page>:<id>).
  // The page's name runs to the key's last colon: a name may hold one of its own ("Product Page: Garden").
  const m = /^(?:fix|guard|rewrite):(.+):[^:]*$/.exec(k) ?? /^(?:move|review):(.+)$/.exec(k);
  return m ? m[1] : null;
}
// A page's name as a person reads it: a last word said twice, as a layer that names a page by its folder and its file
// does ("Select Plain Plain" from selects/plain/Plain), said once. The key keeps the layer's own name.
export const pageSaid = (name) => String(name ?? '').replace(/^(.+ (\S+)) \2$/i, '$1');

// A decision a person withdrew once its component changed (a no to recheck:<key>, given after it).
const withdrawnFrom = (answered, key) => { const r = answered?.[`recheck:${key}`], d = answered?.[key]; return r?.answer === 'no' && !!r.at && !!d?.at && Date.parse(r.at) >= Date.parse(d.at); };

// The whole log, and the same decisions by component. → { all, byComponent, general, total, ruledOut }
export function decisionView(all = []) {
  const byComponent = {};
  const general = [];
  for (const d of all) {
    if (d.component) (byComponent[d.component] ??= []).push(d);
    else general.push(d);
  }
  return { all, byComponent, general, total: all.length, ruledOut: all.filter((d) => d.ruledOut.length && KINDS[d.kind]?.rules).length };
}

// Everything the engine and the team recorded, read from where each is kept. cfg is read for nothing but the paths.
export function gatherDecisions(ROOT, { gaps = null, writtenFile = 'DECISIONS.md', stale = null } = {}) {
  const json = (p, fallback) => { try { return JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')); } catch { return fallback; } };
  // The kept differences as kept.mjs keeps them (a list under `decisions`): read before as if the file were the list
  // itself, so not one difference a team kept on purpose ever reached the decisions.
  const kept = readKept(ROOT);
  const answered = json(projectPath(ROOT, 'intentDecisions'), {});
  const base = json(projectPath(ROOT, 'baseline'), {});
  const debt = Array.isArray(base?.findings) ? base.findings : Array.isArray(base?.accepted) ? base.accepted : [];
  // The checks made by hand, as checked.mjs keeps them (a list under `checks`): read before from a `components` field
  // that file never had, so no check made by hand ever reached the decisions.
  const checked = readChecked(ROOT);
  const merged = gaps ?? json(join('.design-system-engine-out', 'prototypes', 'gaps.json'), {}).merged ?? [];
  const written = existsSync(resolve(ROOT, writtenFile)) ? writtenDecisions(readFileSync(resolve(ROOT, writtenFile), 'utf8'), writtenFile) : [];
  let lessons = [];
  try { lessons = lessonDecisions(projectLessons(ROOT)); } catch { /* no lessons yet */ }
  let signed = []; try { signed = readSignOffs(ROOT); } catch { /* none signed off */ }
  // The requests' decisions, and the ones taken on a need no request is part of (needs.mjs), kept in the same file.
  const asked = json(projectPath(ROOT, 'requests'), {}), requests = { ...needsAsRequests(asked), ...(asked.requests ?? {}) };
  let records = [];
  try {
    let cfg = {}; try { cfg = JSON.parse(readFileSync(resolve(ROOT, 'ds-config.json'), 'utf8')); } catch { /* defaults */ }
    // A record the engine saved (decision-home.mjs) is the same decision as the entry pointing at it: read once, from
    // the entry, while the engine's file is there. Once it is gone (the team took its documentation elsewhere), the
    // records are the decisions, read as the team's own are.
    const there = { kept: projectPath(ROOT, 'kept'), answered: projectPath(ROOT, 'intentDecisions'), request: projectPath(ROOT, 'requests'), signed: SIGN_OFFS, checked: projectPath(ROOT, 'checked') };
    records = recordDecisions(readRecords(ROOT, cfg, { home: recordsHome(ROOT, cfg) })).filter((r) => !r.saved || !existsSync(resolve(ROOT, there[r.saved.source] ?? '')));
  } catch { /* no records */ }
  return decisionView(decisionsFrom({ records, kept: Array.isArray(kept) ? kept : [], answered, gaps: merged, debt, checked, written, layer: layerDecisions(ROOT), lessons, requests, stale: stale ?? staleAnswers(ROOT, answered), signed, pages: layerPages(ROOT), place: projectPlaces(ROOT) }));
}

// The answered proposals whose component changed since (intent-truth.mjs → decisionsToReview), read from the project:
// an Add only while its component still has no page of its own (then its page is what is reviewed). → { key: { note } }
function staleAnswers(ROOT, answered) {
  if (!Object.entries(answered ?? {}).some(([k, a]) => a?.at && /^(add|fix|move):/.test(k))) return {};
  try {
    const cfg = JSON.parse(readFileSync(resolve(ROOT, 'ds-config.json'), 'utf8'));
    const snap = readIntentLayer(ROOT, cfg);
    const facts = systemFacts(ROOT, cfg, { record: false });
    const matched = snap ? matchComponents([...new Set([...systemNames(ROOT, cfg), ...Object.keys(facts.components)])], snap.entities, codeFilesOf(ROOT, cfg)) : new Map();
    const byPage = new Map([...matched].map(([n, e]) => [e.name, n]));
    const hasPage = new Set(matched.keys());
    return decisionsToReview(answered, facts.changed, { pageComponent: (p) => byPage.get(p) ?? null, only: (k) => !(/^add:/.test(k) && hasPage.has(k.slice(4))) });
  } catch { return {}; }
}

// A DECISIONS.md the team wrote: each `## <heading>` a decision, the component when the heading names one, and a
// line opening "Ruled out:" or "Instead of:" naming what was not taken. Read as written, never rewritten.
export function writtenDecisions(text, from = 'DECISIONS.md') {
  const out = [];
  const parts = String(text ?? '').split(/^##\s+/m).slice(1);
  for (const p of parts) {
    const [head, ...rest] = p.split('\n');
    const body = rest.join('\n').trim();
    const ruled = [...body.matchAll(/^\s*(?:ruled out|instead of|not)\s*:\s*(.+)$/gim)].flatMap((m) => m[1].split(/[,;]\s*/).map((x) => x.trim()).filter(Boolean));
    const why = /^\s*(?:why|because)\s*:\s*(.+)$/im.exec(body)?.[1] ?? body.split('\n').find((l) => l.trim() && !/^\s*(ruled out|instead of|not|why|because)\s*:/i.test(l)) ?? null;
    out.push({ component: componentOf(`${head.trim()}:`) ?? null, what: head.trim(), ruledOut: ruled, why, from });
  }
  return out;
}

// What an agent is told about one component before it proposes anything: what was ruled out, and why. Only the kinds
// that rule something out, newest first; a decision with no reason is still said, because "somebody decided against
// this" is already more than the agent knew.
export function ruledOutLines(view, name, { most = 4 } = {}) {
  const key = norm(name);
  const mine = (view.byComponent?.[name] ?? Object.entries(view.byComponent ?? {}).find(([n]) => norm(n) === key)?.[1] ?? [])
    .filter((d) => d.ruledOut.length && KINDS[d.kind]?.rules);
  // A general decision that names this component rules it out everywhere, not only on its own page.
  const named = (view.general ?? []).filter((d) => d.ruledOut.some((x) => norm(x).includes(key)) || norm(d.what).includes(key));
  const list = [...mine, ...named].slice(0, most);
  // One to review again (its component changed since) still stands, with the note beside it.
  const lines = list.map((d) => `decided against: ${d.ruledOut.join(', ') || d.what}${d.why ? ` - ${d.why}` : ''} (${KINDS[d.kind].said}${d.by ? `, ${d.by}` : ''}${d.at ? `, ${String(d.at).slice(0, 10)}` : ''})${d.holdsSaid ? ` It holds ${d.holdsSaid}.` : ''}${d.lapsed ? ` Its reason no longer holds: ${d.lapsed}. It stands until the team decides again.` : ''}${d.review ? ` ${d.review}` : ''}`);
  // A decision record a later one overruled: said as no longer holding, with what overruled it, so an agent follows the
  // record that holds now and never the old one.
  const all = [...(view.byComponent?.[name] ?? []), ...(view.general ?? [])].filter((d) => d.kind === 'overruled' && (d.component ? norm(d.component) === key : norm(d.what).includes(key)));
  // Each decision shown to the component asked about is counted under that check (check-fires.mjs).
  return noteFired('decisions.mjs', [...lines, ...all.slice(0, most).map((d) => `no longer holds: ${d.what} - ${d.why}`)], { kinds: ['ruled-out-shown'], kindOf: () => 'ruled-out-shown' });
}

// The log a person reads: the decisions about each component, then the ones about the system as a whole.
export function decisionsMarkdown(view, { title = 'Decisions' } = {}) {
  const lines = [`# ${title}`, '',
    `> Gathered by rms-design-system-engine from where each decision was made: the kept differences, the answered proposals, the accepted differences, the checks made by hand, the prototypes' gap list, the lessons, the sign-offs, and a DECISIONS.md the team wrote. Nothing here is written by the engine, and nothing here is rewritten by it.`, ''];
  if (!view.total) { lines.push('Nothing decided yet.'); return lines.join('\n') + '\n'; }
  lines.push(`${view.total} decision${view.total === 1 ? '' : 's'}, ${view.ruledOut} of them ruling an option out.`, '');
  const one = (d) => `- **${d.what}**${d.ruledOut.length && d.kind !== 'lesson' ? ` — ruled out: ${d.ruledOut.join(', ')}` : ''}${d.review ? `  \n  ${d.review}` : ''}${d.why ? `  \n  Why: ${d.why}` : ''}${d.became ? `  \n  ${d.became}` : ''}${d.holdsSaid ? `  \n  Holds ${d.holdsSaid}` : ''}${d.back ? `  \n  🔁 ${capital(d.back)}` : ''}${d.author ? `  \n  Made by ${d.author}, reviewed by ${d.reviewer ?? d.by}` : ''}  \n  *${KINDS[d.kind].said}${d.by ? `, ${d.by}` : ''}${d.at ? `, ${String(d.at).slice(0, 10)}` : ''}, from ${d.from}*${(d.also ?? []).map((x) => `  \n  Also answered${x.page ? ` on the ${x.page} page` : ''}: ${x.what}${x.by ? ` (${x.by}${x.at ? `, ${String(x.at).slice(0, 10)}` : ''})` : ''}`).join('')}`;
  for (const name of Object.keys(view.byComponent).sort()) {
    lines.push(`## ${name}`, '', ...view.byComponent[name].map(one), '');
  }
  if (view.general.length) lines.push('## The system as a whole', '', ...view.general.map(one), '');
  return lines.join('\n') + '\n';
}

// ── Decisions written in the intent layer ──────────────────────────────────────────────────────────────────────────
// A page of the layer (a component's, a pattern's, a template's, a foundation's, the system's own) holds what the team
// decided about it under a Decisions heading, one line each, in words a person reads as they are:
//
//   - Chip has no Large size. Ruled out: a Large size. Why: no screen needs it. Decided by Rafael on 27 Oct 2026.
//
// --decision writes such a line on its page (through the layer's own review), and every reader here takes it.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayOf = (iso) => { const d = new Date(iso); return isNaN(d) ? null : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const isoOf = (day) => { const d = new Date(String(day ?? '').trim() + ' UTC'); return isNaN(d) ? null : d.toISOString().slice(0, 10); };
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').replace(/^[\s.;]+|[\s.;]+$/g, '').trim();
export const DECISIONS_TITLE = /^(decisions?|decided|design decisions)$/i;

// One line split at its markers, whatever their order: what was decided, then Ruled out, Why and Decided by.
export function parseDecision(text) {
  let t = String(text ?? '').trim(), by = null, at = null;
  const who = /\s*\bDecided(?: by (.+?))?(?: on (\d{1,2} \w+ \d{4}|\d{4}-\d{2}-\d{2}))?\.?\s*$/i.exec(t);
  if (who && who.index > 0 && (who[1] || who[2])) { by = clean(who[1]) || null; at = who[2] ? (/^\d{4}-/.test(who[2]) ? who[2] : isoOf(who[2])) : null; t = t.slice(0, who.index); }
  const marks = [['ruledOut', /\bRuled out:\s*/i], ['why', /\bWhy:\s*/i]].map(([k, re]) => { const m = re.exec(t); return m ? { k, at: m.index, len: m[0].length } : null; }).filter(Boolean).sort((a, b) => a.at - b.at);
  const parts = {};
  marks.forEach((m, i) => { parts[m.k] = t.slice(m.at + m.len, i + 1 < marks.length ? marks[i + 1].at : t.length); });
  return { what: clean(t.slice(0, marks.length ? marks[0].at : t.length)), ruledOut: clean(parts.ruledOut ?? '').split(/\s*(?:;|,? or )\s*/).map(clean).filter(Boolean), why: clean(parts.why ?? '') || null, by, at };
}

// The line parseDecision reads back.
export function decisionLine({ what, ruledOut = [], why = null, by = null, at = null, said = null }) {
  const end = (x) => (/[.!?]$/.test(x) ? x : x + '.');
  return [end(clean(what)), ruledOut.length ? end(`Ruled out: ${ruledOut.map(clean).join('; ')}`) : '', why ? end(`Why: ${clean(why)}`) : '',
    by || at ? end(`Decided${by ? ` by ${clean(by)}` : ''}${at ? ` on ${dayOf(at)}` : ''}`) : '', said ? `As given: \`${clean(said)}\`` : ''].filter(Boolean).join(' ');
}

// What a page is about, in the words the History page filters by.
const ABOUT = { components: 'Components', patterns: 'Patterns', templates: 'Templates', foundations: 'Foundations' };
// Every decision the layer's pages hold. snap: the layer (intent-layer.mjs readIntentLayer); componentOf(entity) → the
// component a component's page is about, by the system's own name. → [{ component, about, page, file, url, what, … }]
export function layerDecisionsOf(snap, componentOf = () => null) {
  const out = [];
  const lines = (text) => String(text ?? '').split('\n').map((l) => l.replace(/^\s*(?:[-*•+]|\d+[.)])\s+/, '').trim()).filter(Boolean);
  const add = (base, line) => { if (/^\*\*Draft:\*\*/i.test(line)) return; const d = parseDecision(line); if (d.what) out.push({ ...base, ...d }); };
  for (const e of snap?.entities ?? []) {
    if (e.kind === 'token') continue;
    for (const line of e.decisions ?? []) add({ component: componentOf(e), about: ABOUT[e.layer] ?? 'Other', page: e.name, file: e.file ?? null, url: e.url ?? null }, line);
  }
  for (const s of snap?.system?.sections ?? []) if (DECISIONS_TITLE.test(String(s.title ?? '').trim())) for (const line of lines(s.text)) add({ component: null, about: 'System', page: 'The system', file: snap._source?.entry ?? null, url: null }, line);
  return out;
}
// Each page of the layer as last read, with the component it documents (matched as layerDecisions matches them) and
// what it is about. → { name: { component, about } }
export function layerPagesOf(snap, componentOf = () => null) {
  const out = {};
  for (const e of snap?.entities ?? []) if (e.kind !== 'token' && e.name && !out[e.name]) out[e.name] = { component: componentOf(e), about: ABOUT[e.layer] ?? null };
  return out;
}
// Where the system's own data has a name a check uses, never guessed from a name that only looks alike, each place
// it is found: a component of the system; a page of the layer by its name, or by its name without its kind ("Drawer
// Template" for Drawer), else the page whose code file ds-config.json → componentFiles (or the code capture)
// gives the name; tokens of its own (--advanced-tileShell-…). A part (toolbar/Search) found nowhere is its
// component's. The page links to the first that has a page of its own; none at all is said (namesNothing).
// → (name) => { component?, page?, file?, tokens? } | { none: true }
export function namePlaces({ components = [], entities = [], codeFiles = {}, tokens = [] } = {}) {
  const comps = new Map(components.map((n) => [norm(n), n]));
  const pages = entities.filter((e) => e.kind !== 'token' && e.name);
  const kindWord = (e) => norm(String(e.name).replace(new RegExp(`\\s+${e.kind}$`, 'i'), ''));
  const byFile = new Map(pages.filter((e) => e.code).map((e) => [String(e.code), e]));
  const one = (n) => {
    const k = norm(n), out = {};
    if (comps.has(k)) out.component = comps.get(k);
    const e = pages.find((x) => norm(x.name) === k || norm(String(x.id ?? '').replace(/^[a-z]+[-_:]/i, '')) === k) ?? pages.find((x) => kindWord(x) === k) ?? (codeFiles[n] ? byFile.get(String(codeFiles[n])) : null);
    if (e) { out.page = e.name; if (e.file) out.file = e.file; }
    if (tokens.some((t) => String(t).toLowerCase().startsWith(`--advanced-${String(n).toLowerCase()}-`))) out.tokens = true;
    return Object.keys(out).length ? out : null;
  };
  return (n) => one(n) ?? (String(n).includes('/') ? one(String(n).split('/')[0]) : null) ?? { none: true };
}
function projectPlaces(ROOT) {
  try {
    const cfg = JSON.parse(readFileSync(resolve(ROOT, 'ds-config.json'), 'utf8'));
    const snap = readIntentLayer(ROOT, cfg);
    const entities = snap?.entities ?? [];
    return namePlaces({ components: systemNames(ROOT, cfg), entities, codeFiles: codeFilesOf(ROOT, cfg), tokens: entities.filter((e) => e.kind === 'token').map((e) => e.name) });
  } catch { return null; }
}
function layerPages(ROOT) {
  try {
    const cfg = JSON.parse(readFileSync(resolve(ROOT, 'ds-config.json'), 'utf8'));
    const snap = readIntentLayer(ROOT, cfg);
    if (!snap) return {};
    const forEntity = pageOwners(matchComponents(systemNames(ROOT, cfg), snap.entities, codeFilesOf(ROOT, cfg)));
    return layerPagesOf(snap, (e) => forEntity.get(e) ?? null);
  } catch { return {}; }
}
// The same, read from the project: its layer as last read, each component page matched to its component.
function layerDecisions(ROOT) {
  try {
    const cfg = JSON.parse(readFileSync(resolve(ROOT, 'ds-config.json'), 'utf8'));
    const snap = readIntentLayer(ROOT, cfg);
    if (!snap) return [];
    const forEntity = pageOwners(matchComponents(systemNames(ROOT, cfg), snap.entities, codeFilesOf(ROOT, cfg)));
    return layerDecisionsOf(snap, (e) => forEntity.get(e) ?? null);
  } catch { return []; }
}
