// rules-list.mjs - what the engine holds a design system to, listed: the rules it gives an agent and the checks it runs.
//
//   rms-design-system-engine --rules [<word> …] [--json]
//
// Two lists, both read from where the engine keeps them, so this answer and the ones in the docs cannot drift:
//   the engine's own rules   the first tier an agent reads (agent-rules.mjs ENGINE_RULES); the team's rules are read
//                            after them and win where the two disagree (rule-tiers.mjs)
//   the checks               each part's checks, said as its docs say them (check-counts.mjs PARTS): the Figma
//                            library's rules, the accessibility checks, the guidelines' and the rest
// A word keeps what mentions it, in a part's name or in a rule or check, accents and case ignored; several words keep
// what mentions any of them. No match lists the parts a word can name, and exits 1, as a query that finds nothing does.
// The team's own rules, read against each other, are `--prototype --rules`; this lists what is held, not what clashes.
//
//   rms-design-system-engine --rules '<a question about the engine>'
//
// A question (it ends in a question mark, or runs to five words or more) is answered, not filtered by: first from the
// answers the engine keeps written down (engine-faq.mjs), found however the question is worded, each said in plain
// words with its docs link; and when none is written down, with the few checks that mention the question's own words.
// So "does the engine flag unused tokens?" is answered the same from a terminal, through MCP and by an agent, and never
// from memory.
// Nothing is written and nothing is measured: it reads the engine's own lists, so it needs no project.
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { ENGINE_RULES } from './agent-rules.mjs';
import { PARTS } from './check-counts.mjs';
import { faqAnswers, answerLines, askedWords, DOCS_BASE } from './engine-faq.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const plain = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const nameOf = (anchor) => anchor.replace(/-/g, ' ');

// The checks of each part, as { part, check }. A part that only counts its checks (parity's gates) has no line to say.
export function allChecks(root = ENGINE) {
  const out = [];
  for (const [part, p] of Object.entries(PARTS)) {
    let says = [];
    try { says = p.says ? p.says(root) : []; } catch { /* its docs are not here: it lists none */ }
    for (const check of says) out.push({ part, check: String(check) });
  }
  return out;
}

// → { engine: [rule], checks: [{ part, check }], parts: [part], matched: bool }
export function rulesList(words = [], root = ENGINE) {
  const asked = words.map(plain).filter(Boolean);
  const hit = (...texts) => !asked.length || asked.some((w) => texts.some((t) => plain(t).includes(w)));
  const all = allChecks(root);
  const engine = ENGINE_RULES.filter((r) => hit(r, 'engine'));
  const checks = all.filter((c) => hit(c.part, nameOf(c.part), c.check));
  return { engine, checks, parts: [...new Set(all.map((c) => c.part))], matched: engine.length + checks.length > 0 };
}

// A question, not words to filter by: it ends in a question mark, or runs to five words or more.
export const isQuestion = (words = []) => { const t = words.join(' ').trim(); return /\?/.test(t) || t.split(/\s+/).filter(Boolean).length >= 5; };

// How many checks a question's answer lists at most when no answer is written down: a reply, not the whole list.
const MOST = 6;

// → { asked: true, answers: [entry], engine: [], checks: [{ part, check }], parts, matched }
// The written answers first. Only when the question asks none of them, the checks that hold most of its own words,
// counting the words few checks use (a word in many of them, such as token or component, tells nothing apart).
export function askEngine(question, root = ENGINE) {
  const all = allChecks(root);
  const parts = [...new Set(all.map((c) => c.part))];
  const answers = faqAnswers(question);
  if (answers.length) return { asked: true, answers, engine: [], checks: [], parts, matched: true };
  const said = all.map((c) => new Set(askedWords(`${nameOf(c.part)} ${c.check}`)));
  const rare = askedWords(question).filter((w) => { const n = said.filter((t) => t.has(w)).length; return n > 0 && n <= Math.max(3, all.length * 0.08); });
  const score = said.map((t) => rare.filter((w) => t.has(w)).length);
  const top = Math.max(0, ...score);
  const checks = top ? all.filter((_, i) => score[i] === top).slice(0, MOST) : [];
  return { asked: true, answers: [], engine: [], checks, parts, matched: checks.length > 0 };
}

// What --rules answers: a question from the written answers, words from the rules that hold them. Words no rule holds may
// still name something answered ("near duplicates"), so those are looked for before saying that nothing matches.
export function rulesFor(words = [], root = ENGINE) {
  if (isQuestion(words)) return askEngine(words.join(' '), root);
  const list = rulesList(words, root);
  if (list.matched) return list;
  const asked = askEngine(words.join(' '), root);
  return asked.answers.length ? asked : list;
}

const NEXT_ANSWER = 'NEXT: give the person this answer in a few plain sentences, in these words, with its link. Say what is checked, what is left alone, and whether a finding fails a check or is only advice. Add nothing these lines do not say.';
const NEXT_CHECKS = 'NEXT: no answer to this is written down, so say that, then what these checks say, in plain words. Add nothing they do not say.';
const NEXT_NONE = `NEXT: say the engine has no written answer to this and no check that mentions it, and give the docs: ${DOCS_BASE}README.md. Never answer it from memory.`;

function formatAsked(list) {
  if (list.answers.length) return [...list.answers.map((f) => answerLines(f).join('\n')), NEXT_ANSWER].join('\n\n');
  if (!list.matched) return ['No answer to this is written down, and no check mentions its words.', `The parts that hold checks: ${list.parts.join(', ')}.`, '', NEXT_NONE].join('\n');
  const lines = ['No answer to this is written down. The checks that mention its words:', ''];
  const byPart = new Map();
  for (const c of list.checks) byPart.set(c.part, [...(byPart.get(c.part) ?? []), c.check]);
  for (const [part, says] of byPart) lines.push(nameOf(part).toUpperCase(), ...says.map((x) => `- ${x}`), `Read more: ${DOCS_BASE}${PARTS[part].docs}`, '');
  return [...lines, NEXT_CHECKS].join('\n');
}

export function format(list) {
  if (list.asked) return formatAsked(list);
  if (!list.matched) return [`Nothing matches. The parts that hold checks: ${list.parts.join(', ')}.`, 'Ask again with one of them, or with a word from a rule.'].join('\n');
  const lines = [];
  if (list.engine.length) lines.push("THE ENGINE'S OWN RULES (read first; the team's rules win where they disagree)", ...list.engine.map((r, i) => `${i + 1}. ${r}`), '');
  const byPart = new Map();
  for (const c of list.checks) byPart.set(c.part, [...(byPart.get(c.part) ?? []), c.check]);
  for (const [part, says] of byPart) lines.push(`${nameOf(part).toUpperCase()} (${says.length} checks)`, ...says.map((s) => `- ${s}`), '');
  return lines.join('\n').trimEnd();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2).filter((a) => a !== '--rules');
  const json = args.includes('--json');
  const words = args.filter((a) => a !== '--json');
  const list = rulesFor(words);
  const answers = (list.answers ?? []).map((f) => ({ question: f.q, answer: f.a, more: f.more ?? [], doc: `${DOCS_BASE}${f.doc}` }));
  console.log(json ? JSON.stringify({ engine: list.engine, checks: list.checks, ...(list.asked ? { answers } : {}) }, null, 2) : format(list));
  process.exit(list.matched ? 0 : 1);
}
